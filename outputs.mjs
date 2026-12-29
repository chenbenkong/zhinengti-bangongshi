import {lstatSync,readFileSync,realpathSync,watch} from 'node:fs'
import {extname,isAbsolute,relative,resolve,sep} from 'node:path'
import {execFileSync} from 'node:child_process'

const formats={'.jpg':'jpeg','.jpeg':'jpeg','.png':'png','.webp':'webp','.gif':'gif'}
const text=/\.(md|txt|js|mjs|jsx|ts|tsx|css|html|py|rs|go|java|cpp|vue|svelte|sql|sh|json)$/i
export function outputs(cwd,notify,prefix='/output/'){
 let watcher,timer,started,version=0,run=0
 // Keep a bounded session archive. Repeated saves replace the same file within a task.
 const records=[]
 function remember(item){
  const index=records.findIndex(r=>r.run===run&&r.name===item.name&&r.kind===item.kind)
  if(index>=0)records.splice(index,1)
  records.unshift({...item,run,id:++version})
  let size=0
  const at=records.findIndex((r,i)=>(size+=r.bytes?.length||0)>32e6||i>=24)
  if(at>=0)records.length=at
 }
 const prior=new Map(),pending=new Set()
 function inspect(name){
  const file=resolve(cwd,name),local=relative(cwd,file)
  if(!local||isAbsolute(local)||local.split(sep).some(k=>k.startsWith('.')||['node_modules','vendor','coverage'].includes(k)))return
  const ext=extname(file).toLowerCase()
  if(!formats[ext]&&!text.test(file))return
  try{
   const st=lstatSync(file)
   if(!st.isFile()||st.nlink!==1||st.size<1||st.size>(formats[ext]?12e6:250000)||realpathSync(file)!==file)return
   return {file,local,ext,stamp:st.mtimeMs}
  }catch{}
 }
 function flush(){
  clearTimeout(timer);timer=null
  const changed=Array.from(pending,inspect).filter(Boolean).sort((a,b)=>a.stamp-b.stamp)
  pending.clear()
  const delta={}
  for(const {file,local,ext,stamp} of changed){
   if(stamp<started-5||prior.get(file)===stamp)continue
   try{
    const bytes=readFileSync(file)
    if(formats[ext]){
     const sig=bytes.subarray(0,4).toString('hex')
     if(!/^(89504e47|ffd8ff|52494646|47494638)/.test(sig))continue
     delta.image={name:local,url:prefix+(version+1),revision:version+1}
     remember({...delta.image,kind:'图片',stamp,bytes,type:'image/'+formats[ext]})
    }else{
     if(bytes.includes(0))continue
     delta.source={name:local,body:bytes.toString('utf8').slice(0,6000)}
    }
    if(!formats[ext])remember({...delta.source,kind:'文本',stamp})
    prior.set(file,stamp)
   }catch{}
  }
  if(Object.keys(delta).length)notify(delta)
 }
 function add(name){
  if(!name||pending.size>=512)return
  pending.add(name)
  timer??=setTimeout(flush,400)
 }
 return {
  start(){
   started=Date.now();run++;prior.clear()
   try{watcher=watch(cwd,{recursive:true},(_,name)=>add(name));watcher.on('error',()=>watcher?.close())}catch{}
  },
  add,
  finish(){
   watcher?.close()
   try{
    const paths=execFileSync('git',['ls-files','--modified','--others','--exclude-standard','-z'],{cwd,encoding:'utf8',windowsHide:true,timeout:2500,stdio:['ignore','pipe','ignore']})
    paths.split('\0').forEach(add)
   }catch{}
   flush()
  },
  summary(status,body,label='Codex'){
   if(body)remember({kind:'回复',name:label+' · '+status,body:body.slice(-16000),stamp:Date.now()})
  },
  get revision(){return version},
  history(){return records.map(({bytes,type,...meta})=>meta)},
  get(url){return records.find(r=>r.url===url)}
 }
}
