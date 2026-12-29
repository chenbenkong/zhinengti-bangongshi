import {accessSync,constants,statSync} from 'node:fs'
import {join,isAbsolute,dirname} from 'node:path'
import {spawn} from 'node:child_process'
import {createInterface} from 'node:readline'
import {searchDirs} from './acp.mjs'

const win=process.platform==='win32'
// Headless needs a real executable, never a .cmd/.bat wrapper.
function executable(path){
 if(!isAbsolute(path)||/\.(cmd|bat|ps1)$/i.test(path))return false
 try{accessSync(path,constants.X_OK);return statSync(path).isFile()}catch{return false}
}
function file(path){
 try{return statSync(path).isFile()}catch{return false}
}
function desktop(exe){
 if(!executable(exe))return null
 const resources=join(dirname(exe),'resources')
 // The CLI lives inside app.asar, which ordinary fs.stat cannot inspect as a directory.
 if(!file(join(resources,'app.asar')))return null
 const cli=join(resources,'app.asar','dsh','node_modules','@deepseek-ai','dsh-desktop-host','lib','cli.js')
 return {command:exe,prefix:['--expose-internals',cli],env:{ELECTRON_RUN_AS_NODE:'1'}}
}
// Locate DeepSeek Harness's dsh launcher without invoking a shell.
export function resolveDsh(){
 const override=process.env.SYA_DSH_BIN
 if(override){
  if(!isAbsolute(override))return null
  return desktop(override)||(executable(override)?{command:override,prefix:[],env:{}}:null)
 }
 if(win&&process.env.LOCALAPPDATA){
  const found=desktop(join(process.env.LOCALAPPDATA,'Programs','DeepSeek Harness','DeepSeek Harness.exe'))
  if(found)return found
 }
 for(const dir of searchDirs()){
  const file=join(dir,'dsh'+(win?'.exe':''))
  if(executable(file))return {command:file,prefix:[],env:{}}
 }
 return null
}
export function dshArgs(resolved,sessionId){
 const args=[...resolved.prefix,'headless','--json','--approval-policy','never']
 if(sessionId)args.push('--session-id',sessionId)
 args.push('-')
 return args
}
// One headless process runs one task. Resume the same native Session with --session-id.
export function runDshProcess(argv,{prompt,cwd,signal,onText,onUsage,onChild,sessionId,env={}}){
 const [command,...args]=argv
 if(!command)return Promise.reject(Error('未找到 dsh，请先安装 DeepSeek Harness 或设置 SYA_DSH_BIN'))
 return new Promise((resolve,reject)=>{
  let settled=false,final=null,errorEvent='',resolvedId=sessionId||null,stderr=''
  const settle=(fn,value)=>{if(settled)return;settled=true;fn(value)}
  const child=spawn(command,args,{
   cwd,windowsHide:true,env:{...process.env,...env},stdio:['pipe','pipe','pipe'],signal,
  })
  onChild?.(child)
  child.on('error',e=>{if(e.name!=='AbortError')settle(reject,e)})
  child.stdin.on('error',()=>{})
  child.stderr.setEncoding('utf8').on('data',part=>{stderr=(stderr+part).slice(-2000)})
  createInterface({input:child.stdout}).on('line',line=>{
   if(!line.trim())return
   let event
   try{event=JSON.parse(line)}catch{return}
   if(!event||typeof event!=='object')return
   if(event.type==='session'&&typeof event.sessionId==='string')resolvedId=event.sessionId
   else if(event.type==='status'&&event.phase==='step_end'&&event.usage&&typeof event.usage==='object')onUsage?.(event.usage)
   else if(event.type==='error'&&typeof event.message==='string')errorEvent=event.message
   else if(event.type==='final')final=event
  })
  child.on('close',code=>{
   if(signal?.aborted)return settle(reject,Error('已停止'))
   if(errorEvent)return settle(reject,Error(errorEvent))
   if(!final){
    const message=stderr.trim().replace(/^dsh:\s*/,'')
    return settle(reject,Error(message||('DSH 退出 '+(code??'未知'))))
   }
   const reason=final.reason
   if(code!==0||reason?.kind!=='completed'){
    const detail=reason?.error?`${reason.error.code?reason.error.code+': ':''}${reason.error.message||''}`:''
    const message=detail||stderr.trim().replace(/^dsh:\s*/,'')||('DSH 未正常完成'+(code!=null?'（退出 '+code+'）':''))
    return settle(reject,Error(message))
   }
   if(typeof final.text==='string'&&final.text)onText?.(final.text)
   settle(resolve,typeof final.sessionId==='string'?final.sessionId:resolvedId)
  })
  child.stdin.end(prompt)
 })
}
export function runDsh(options){
 const resolved=resolveDsh()
 if(!resolved)return Promise.reject(Error('未找到 dsh，请先安装 DeepSeek Harness 或设置 SYA_DSH_BIN'))
 return runDshProcess([resolved.command,...dshArgs(resolved,options.sessionId)],{...options,env:resolved.env})
}
