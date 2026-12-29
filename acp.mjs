import {toolStage} from './work-signals.mjs'
import {spawn} from 'node:child_process'
import {createInterface} from 'node:readline'
import {readFileSync,accessSync,constants,statSync} from 'node:fs'
import {join,isAbsolute,delimiter,resolve,relative} from 'node:path'
import {homedir} from 'node:os'

// An ACP child is private to one Office conversation, including its approval
// policy, cancellation and output stream. Never invoke a command shell.
const registry={
 Gemini:['gemini',['--acp'],'@google/gemini-cli'],
 Copilot:['copilot',['--acp','--stdio'],'@github/copilot'],
 Cursor:['cursor-agent',['acp']],
 OpenCode:['opencode',['acp'],'opencode-ai'],
 Qwen:['qwen',['--acp'],'@qwen-code/qwen-code'],
 Kimi:['kimi',['acp']],
 Kiro:['kiro-cli',['acp']],
 Goose:['goose',['acp']],
 Vibe:['vibe-acp',[]],
 ACP:['acp',[]]
}
export const acpNames=Object.keys(registry)
export const acpLabel=name=>registry[name].slice(0,2).flat().join(' ')
export const isACP=name=>Object.hasOwn(registry,name)
const win=process.platform==='win32'
// Finder and Explorer may not inherit the shell PATH. Never search a
// project directory or evaluate login scripts to discover executables.
export function searchDirs(){
 const home=homedir()
 const dirs=[...(process.env.PATH||'').split(delimiter),join(home,'.local','bin'),join(home,'.opencode','bin'),join(home,'.kimi','bin'),join(home,'.antigravity','bin'),join(home,'.cargo','bin'),join(home,'.bun','bin')]
 if(win){
  if(process.env.APPDATA)dirs.push(join(process.env.APPDATA,'npm'))
  if(process.env.LOCALAPPDATA)dirs.push(join(process.env.LOCALAPPDATA,'Microsoft','WinGet','Links'),join(process.env.LOCALAPPDATA,'Programs','goose'))
 }else dirs.push('/opt/homebrew/bin','/usr/local/bin',join(home,'.npm-global','bin'))
 return [...new Set(dirs.filter(isAbsolute))]
}
function executable(path){
 if(!isAbsolute(path)||/\.(cmd|bat|ps1)$/i.test(path))return false
 try{accessSync(path,constants.X_OK);return statSync(path).isFile()}catch{return false}
}
export function command(name){
 const [bin,args,pkg]=registry[name]
 const override=process.env['SYA_'+name.toUpperCase()+'_BIN']
 if(override){
  if(!executable(override))return null
  if(name==='ACP'&&process.env.SYA_ACP_ARGS){
   try{
    const extra=JSON.parse(process.env.SYA_ACP_ARGS)
    if(Array.isArray(extra)&&extra.every(a=>typeof a==='string'))return [override,...extra]
   }catch{}
   return null
  }
  return [override,...args]
 }
 if(name==='ACP')return null
 for(const dir of searchDirs()){
  const file=join(dir,bin+(win?'.exe':''))
  if(executable(file))return [file,...args]
  if(name==='Cursor'&&/[\\/]cursor(?:[\\/]|$)/i.test(dir)){
   const agent=join(dir,'agent'+(win?'.exe':''))
   if(executable(agent))return [agent,...args]
  }
  if(!pkg||!win)continue
  // Resolve a known npm package's entry point directly, never run its .cmd.
  const base=join(dir,'node_modules',pkg)
  try{
   const meta=JSON.parse(readFileSync(join(base,'package.json'),'utf8'))
   if(meta.name!==pkg)continue
   const entry=resolve(base,typeof meta.bin==='string'?meta.bin:meta.bin[bin])
   const rel=relative(base,entry)
   if(isAbsolute(rel)||rel.startsWith('..')||!executable(entry))continue
   if(/\.[cm]?js$/i.test(entry)||pkg==='opencode-ai'&&rel.replaceAll('\\','/')==='bin/opencode')return [process.execPath,entry,...args]
   if(/\.exe$/i.test(entry))return [entry,...args]
  }catch{}
 }
}
export function installed(){
 return Object.fromEntries(Object.keys(registry).filter(k=>command(k)).map(k=>[k,true]))
}

export function acpSession(name,cwd,argv=command(name)){
 if(!argv)throw Error('未检测到 '+name)
 const [bin,...args]=argv,env={...process.env}
 delete env.DEEPSEEK_API_KEY
 delete env.SYA_CODEX_TOKEN
 delete env.OPENCODE_SERVER_PASSWORD
 const child=spawn(bin,args,{cwd,env,windowsHide:true,stdio:['pipe','pipe','pipe']})
 const pending=new Map()
 let serial=0,sessionId,dead=false,output,ready,stage,permission
 function close(){
  if(dead)return
  dead=true
  for(const p of pending.values()){clearTimeout(p.timer);p.reject(Error(name+' ACP 已断开，请检查版本与登录状态'))}
  pending.clear()
  child.stdin.end()
  if(child.exitCode===null){
   const timer=setTimeout(()=>{if(child.exitCode===null)child.kill()},700)
   timer.unref()
   child.once('exit',()=>clearTimeout(timer))
  }
 }
 function send(packet){
  if(!dead)child.stdin.write(JSON.stringify({jsonrpc:'2.0',...packet})+'\n')
 }
 function request(method,params,timeout=45000){
  return new Promise((resolve,reject)=>{
   if(dead)return reject(Error('ACP 会话已关闭'))
   const id=++serial
   const timer=timeout?setTimeout(close,timeout):undefined
   pending.set(id,{resolve,reject,timer})
   send({id,method,params})
  })
 }
 child.on('error',close);child.on('close',close)
 child.stdin.on('error',close)
 child.stderr.resume()
 createInterface({input:child.stdout}).on('line',line=>{
  let m
  try{m=JSON.parse(line)}catch{return}
  if(!m||dead)return
  if(m.method&&m.id!=null){
   if(m.method==='session/request_permission'){
    const {toolCall,options,sessionId:owner}=m.params||{}
    if(permission&&sessionId&&owner===sessionId&&Array.isArray(options)){
     const once=options.find(o=>o?.kind==='allow_once'&&typeof o.optionId==='string')
     const detail=[toolCall?.title,JSON.stringify(toolCall?.rawInput)].filter(Boolean).join('\n')
     const allow=!!once&&!!detail&&detail.length<=12000
     permission(m.id,{title:name+' · 工具请求',detail:detail.slice(0,12000),allow},yes=>{
      const outcome=yes&&allow?{outcome:'selected',optionId:once.optionId}:{outcome:'cancelled'}
      send({id:m.id,result:{outcome}})
     })
     return
    }
    output?.('\n未授予新的工具权限。\n')
    send({id:m.id,result:{outcome:{outcome:'cancelled'}}})
   }else send({id:m.id,error:{code:-32601,message:'Not supported'}})
   return
  }
  if(m.method==='session/update'&&sessionId&&m.params?.sessionId===sessionId){
   const u=m.params.update
   if(u?.sessionUpdate==='agent_thought_chunk')stage?.('think')
   if(['tool_call','tool_call_update'].includes(u?.sessionUpdate)){
    if(['completed','failed'].includes(u.status))stage?.('work')
    else if(u.kind)stage?.(toolStage(u.kind,u.rawInput?.command))
   }
   if(u?.sessionUpdate==='agent_message_chunk'&&u.content?.type==='text'&&typeof u.content.text==='string')output?.(u.content.text)
   return
  }
  const p=pending.get(m.id)
  if(!p)return
  pending.delete(m.id);clearTimeout(p.timer)
  if(m.error)p.reject(Error(name+' ACP '+m.error.code+'，请检查 CLI 登录、权限和模型配置'))
  else p.resolve(m.result)
 })
 async function init(){
  const hello=await request('initialize',{protocolVersion:1,clientCapabilities:{},clientInfo:{name:'office',version:'1.0.0'}})
  if(hello?.protocolVersion!==1)throw Error('不支持的 ACP 版本')
  const created=await request('session/new',{cwd,mcpServers:[]})
  if(typeof created?.sessionId!=='string'||!created.sessionId)throw Error('未收到 ACP 会话 ID')
  sessionId=created.sessionId
 }
 return {
  close,get pid(){return dead?null:child.pid},get dead(){return dead},
  async prompt(text,signal,append,onStage,onPermission){
   let timer
   function abort(){
    if(!sessionId)return close()
    send({method:'session/cancel',params:{sessionId}})
    timer=setTimeout(close,5000)
   }
   signal.throwIfAborted()
   signal.addEventListener('abort',abort,{once:true})
   output=append;stage=onStage;permission=onPermission
   try{
    ready??=init().catch(e=>{close();throw e})
    await ready
    signal.throwIfAborted()
    const result=await request('session/prompt',{sessionId,prompt:[{type:'text',text}]},0)
    if(result?.stopReason==='cancelled'&&!signal.aborted)throw Error('ACP 任务已取消')
   }finally{
    clearTimeout(timer);output=null;stage=null;permission=null;signal.removeEventListener('abort',abort)
   }
  }
 }
}
