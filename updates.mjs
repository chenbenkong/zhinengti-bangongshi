import {execFile,spawn} from 'node:child_process'
import {promisify} from 'node:util'
import {existsSync,readFileSync} from 'node:fs'
import {mkdtemp,writeFile} from 'node:fs/promises'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {createHash} from 'node:crypto'

const repo='JimmyLu69/slave-your-agents',web='https://github.com/'+repo
const run=promisify(execFile)
const git=async (...args)=>(await run('git',args,{windowsHide:true,timeout:90000,env:{...process.env,GIT_TERMINAL_PROMPT:'0'}})).stdout.trim()
const semver=/^v?(\d+)\.(\d+)\.(\d+)$/
export function newer(tag,installed){
 if(!semver.test(tag)||!semver.test(installed))return false
 const a=tag.match(semver),b=installed.match(semver)
 for(let i=1;i<4;i++)if(+a[i]!==+b[i])return +a[i]>+b[i]
 return false
}
export async function fastForward(source,tag,stillIdle){
 if(!semver.test(tag))throw Error('版本号无效')
 async function clean(){
  if(await git('symbolic-ref','--short','HEAD')!=='main'||await git('status','--porcelain'))throw Error('仅更新无本地改动的 main 分支，请先保存自己的修改')
 }
 await clean()
 const ref='refs/office/releases/'+tag
 await git('fetch','--no-tags','--no-write-fetch-head',source,'refs/tags/'+tag+':'+ref)
 const target=await git('rev-parse','--verify',ref+'^{commit}')
 if(JSON.parse(await git('show',target+':package.json')).version!==tag.replace(/^v/,''))throw Error('版本信息不匹配')
 await git('merge-base','--is-ancestor','HEAD',target).catch(()=>{throw Error('当前历史与发布版分叉，未覆盖本地提交')})
 // Preserve untracked studio data, private assets and configuration even when ignored by Git.
 const paths=(await git('diff','--name-only','HEAD',target)).split('\n')
 if(paths.some(p=>/^(studio\/|\.env|assets\/operator\.glb|node_modules\/)/.test(p)))throw Error('更新涉及本地保留路径')
 await clean()
 if(!stillIdle())throw Error('请先关闭办公室管理的会话再更新')
 await git('merge','--ff-only','--no-overwrite-ignore',target)
}
export function updater(stillIdle){
 const installed=JSON.parse(readFileSync('package.json')).version
 const method=existsSync('.git')?'git':process.platform==='win32'&&existsSync('desktop.mjs')?'setup':'manual'
 let release,pending,busy=false
 async function check(force=false){
  if(!release||force||Date.now()-release.at>6*3600000){
   pending??=(async()=>{
    const response=await fetch('https://api.github.com/repos/'+repo+'/releases/latest',{redirect:'error',signal:AbortSignal.timeout(10000)})
    if(!response.ok)throw Error('GitHub 暂不可用 · '+response.status)
    const {tag_name:tag,draft,prerelease,assets}=await response.json()
    if(draft||prerelease||!semver.test(tag))throw Error('未找到正式版')
    const asset=assets?.find(a=>a.name==='Slave-Your-Agents-win-x64-Setup.exe')
    release={at:Date.now(),tag,digest:asset?.digest}
   })().finally(()=>{pending=null})
   await pending
  }
  return {installed,method,tag:release.tag,available:newer(release.tag,installed),url:web+'/releases/tag/'+release.tag}
 }
 async function install(tag){
  if(busy||!stillIdle())throw Error('正在更新，或仍有办公室会话。请先结束并关闭这些会话。')
  busy=true
  try{
   const latest=await check(true)
   if(!latest.available||tag!==latest.tag)throw Error('发布版本已变化，请重新检查')
   if(method==='git'){
    await fastForward(web+'.git',tag,stillIdle)
    return {message:'已更新到 '+tag+'。请退出办公室并用原启动器重新打开。'}
   }
   if(method!=='setup'||!/^sha256:[a-f0-9]{64}$/.test(release.digest))throw Error('请从官方发布页安装')
   const expected=release.digest
   const asset='Slave-Your-Agents-win-x64-Setup.exe'
   const result=await fetch(web+'/releases/download/'+tag+'/'+asset,{signal:AbortSignal.timeout(120000)})
   if(!result.ok)throw Error('安装包下载失败')
   const bytes=Buffer.from(await result.arrayBuffer())
   if('sha256:'+createHash('sha256').update(bytes).digest('hex')!==expected)throw Error('安装包校验失败')
   const file=join(await mkdtemp(join(tmpdir(),'office-release-')),asset)
   await writeFile(file,bytes,{flag:'wx'})
   if(!stillIdle())throw Error('已取消，出现新的办公室会话')
   const child=spawn(file,[],{detached:true,stdio:'ignore',windowsHide:true})
   await new Promise((ok,fail)=>child.once('spawn',ok).once('error',fail))
   child.unref()
   return {message:'已启动校验过的安装包。安装完成后从开始菜单打开新版。',exit:true}
  }finally{busy=false}
 }
 return {check,install,get busy(){return busy}}
}
