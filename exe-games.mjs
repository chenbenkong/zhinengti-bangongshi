// Windows exports are data until the user requests a specific wall entry.
// The project can describe a relative EXE, but never a shell command or arguments.
import {closeSync,openSync,readSync,readdirSync,lstatSync,realpathSync,readFileSync} from 'node:fs'
import {join,relative,basename,dirname,extname} from 'node:path'
import {spawn} from 'node:child_process'
import {createHash} from 'node:crypto'

const folders=['play','dist','build','builds','export','exports','Windows','WindowsNoEditor','Win64']
const helper=/(?:^|[-_. ])(?:setup|installer|unins\d*|uninstall|update[r]?|patcher|bootstrapper|helper|editor|server|crashreportclient|crashpad_handler|unitycrashhandler\d*|vc_redist|ueprereqsetup|console|dxsetup)(?:[-_. ]|$)/i
const valid=s=>!!s&&!s.startsWith('.')&&!/[. ]$|[\\/:*?"<>|\x00-\x1f\u202a-\u202e\u2066-\u2069]/.test(s)&&!/^(?:con|prn|aux|nul|com\d|lpt\d)(?:\.|$)/i.test(s)
const exeName=s=>valid(s)&&/\.exe$/i.test(s)&&!helper.test(s)
const hash=s=>createHash('sha256').update(s).digest('hex').slice(0,24)

// Reject junctions at every level, even ones that resolve back into the export.
function local(root,parts,folder=false){
 let path=root,stat
 for(const part of parts){
  if(!valid(part))return
  path=join(path,part)
  stat=lstatSync(path,{bigint:true,throwIfNoEntry:false})
  if(!stat||stat.isSymbolicLink())return
 }
 if(!stat||(folder?!stat.isDirectory():!stat.isFile()||stat.nlink!==1n)||relative(path,realpathSync.native(path)))return
 return {path,stat}
}
function windowsApp(file){
 const fd=openSync(file.path,'r')
 try{
  const buf=Buffer.alloc(96)
  if(readSync(fd,buf,0,64,0)!==64||buf.readUInt16LE()!==0x5a4d)return false
  const offset=buf.readUInt32LE(60)
  if(offset<64||readSync(fd,buf,0,96,offset)!==96||buf.readUInt32LE()!==0x4550)return false
  const flags=buf.readUInt16LE(22)
  return (flags&0x2002)===2&&[0x10b,0x20b].includes(buf.readUInt16LE(24))&&
   [0x14c,0x8664,0xaa64].includes(buf.readUInt16LE(4))&&[2,3].includes(buf.readUInt16LE(92))
 }finally{closeSync(fd)}
}
function gameEnv(){
 const env={}
 for(const [k,v] of Object.entries(process.env)){
  if(/^(SystemRoot|windir|TEMP|TMP|ComSpec|PATH|PATHEXT|ProgramFiles(?:\(x86\))?|ProgramW6432|ProgramData|AppData|LocalAppData|USERPROFILE|USERNAME|COMPUTERNAME|HOMEDRIVE|HOMEPATH|PROCESSOR_ARCHITECTURE|NUMBER_OF_PROCESSORS|PUBLIC|SystemDrive|ALLUSERSPROFILE)$/i.test(k))env[k]=v
 }
 return env
}
function candidate(project,dir,exe,title){
 const parts=[...dir,...exe],root=project.cwd
 if(!exeName(exe.at(-1)))return
 function inspect(){
  const file=local(root,parts)
  if(!file||!windowsApp(file))return
  const s=file.stat
  return [s.dev,s.ino,s.size,s.ctimeNs,s.mtimeNs].join('-')
 }
 const version=inspect()
 if(!version)return
 const entry=parts.join('/'),id='export-'+hash(project.key+'/'+entry.toLowerCase())
 const stamp=lstatSync(join(root,...parts)).mtimeMs
 const info={id,projectKey:project.key,name:project.name,title:title||basename(entry,extname(entry)),entry,stamp}
 function cover(){
  const png=local(root,[...dir,'cover.png'])
  if(png&&png.stat.size<=12n*1024n*1024n)return readFileSync(png.path)
 }
 function launch(expected,started){
  if(process.platform!=='win32'||expected!==inspect())throw Error('Build changed')
  const path=join(root,...parts)
  const child=spawn(path,[],{cwd:dirname(path),shell:false,stdio:'ignore',env:gameEnv()})
  child.once('spawn',started)
  return child
 }
 return {...info,version,inspect,launch,cover:local(root,[...dir,'cover.png'])?cover:undefined}
}

export function findExecutables(project,{publishedOnly=false}={}){
 const found=[]
 if(process.platform!=='win32'||!/^[a-z]:[\\/]/i.test(project.cwd))return found
 let root
 try{
  if(relative(project.cwd,realpathSync(project.cwd)))return found
  root=realpathSync.native(project.cwd) // expand short Windows names before comparing asset paths
  if(!/^[a-z]:[\\/]/i.test(root))return found
  project={...project,cwd:root}
 }catch{return found}
 let remaining=48
 function scan(dir,nested=false){
  if(nested&&--remaining<0)return
  try{
   const folder=local(root,dir,true)
   if(!folder)return
   const listing=readdirSync(folder.path,{withFileTypes:true})
   const manifest=listing.find(f=>f.name.toLowerCase()==='game.json')
   if(manifest){
    const file=local(root,[...dir,manifest.name])
    if(!file||file.stat.size>8192n)return
    const config=JSON.parse(readFileSync(file.path,'utf8').replace(/^\uFEFF/,''))
    if(!config||typeof config.exe!=='string'||Object.keys(config).some(k=>!['exe','title'].includes(k)))return
    const parts=config.exe.split(/[\\/]/)
    if(parts.length>10||!parts.every(valid))return
    if(config.title!==undefined&&(typeof config.title!=='string'||!config.title.trim()||config.title.length>64||/[\x00-\x1f\u202a-\u202e\u2066-\u2069]/.test(config.title)))return
    const game=candidate(project,dir,parts,config.title)
    if(game)found.push(game)
    return // An invalid manifest never falls back to a guessed executable.
   }
   const apps=listing.filter(f=>f.isFile()&&exeName(f.name))
   if(apps.length===1){
    const game=candidate(project,dir,[apps[0].name])
    if(game)found.push(game)
   }
   if(nested||apps.length)return
   // One folder per game, or a platform folder produced by the engine.
   for(const child of listing){
    if(remaining<=0)break
    if(!child.isDirectory()||!valid(child.name)||/^(?:assets|engine|node_modules|redist|prereqs|tools|plugins|.*_Data)$/i.test(child.name))continue
    scan([...dir,child.name],true)
   }
  }catch{} // An in-progress build can disappear between directory reads.
 }
 for(const name of publishedOnly?['play']:folders)scan([name])
 return found
}
