import {spawn} from 'node:child_process'
import {readdirSync,statSync} from 'node:fs'
import {join,isAbsolute,dirname} from 'node:path'
import {homedir} from 'node:os'
import {searchDirs} from './acp.mjs'

const win=process.platform==='win32'
function file(path){
 try{return statSync(path).isFile()}catch{return false}
}
function cliScript(){
 const candidates=[]
 const resources=process.env.WORKBUDDY_RESOURCES_PATH
 if(resources&&isAbsolute(resources))candidates.push(join(resources,'app.asar.unpacked','cli','bin','codebuddy'))
 const app=process.env.WORKBUDDY_APP_PATH
 if(app&&isAbsolute(app))candidates.push(join(dirname(app),'app.asar.unpacked','cli','bin','codebuddy'))
 const roots=[]
 if(win&&process.env.LOCALAPPDATA)roots.push(join(process.env.LOCALAPPDATA,'Programs','WorkBuddy'))
 if(win&&process.env.ProgramFiles)roots.push(join(process.env.ProgramFiles,'WorkBuddy'))
 for(const root of roots){
  candidates.push(join(root,'resources','app.asar.unpacked','cli','bin','codebuddy'))
  try{
   for(const version of readdirSync(join(root,'versions'))){
    candidates.push(join(root,'versions',version,'resources','app.asar.unpacked','cli','bin','codebuddy'))
   }
  }catch{}
 }
 const home=homedir()
 candidates.push('/Applications/WorkBuddy.app/Contents/Resources/app.asar.unpacked/cli/bin/codebuddy',join(home,'Applications','WorkBuddy.app','Contents','Resources','app.asar.unpacked','cli','bin','codebuddy'))
 for(const path of candidates)if(file(path))return path
 return null
}
// Locate WorkBuddy's bundled CLI without touching its login state.
export function resolveWorkbuddy(){
 const override=process.env.SYA_WORKBUDDY_BIN
 if(override){
  if(!isAbsolute(override)||/\.(cmd|bat|ps1)$/i.test(override)||!file(override))return null
  return /\.exe$/i.test(override)?{command:override,prefix:[]}:{command:process.execPath,prefix:[override]}
 }
 const script=cliScript()
 if(script)return {command:process.execPath,prefix:[script]}
 for(const dir of searchDirs()){
  const exe=join(dir,'codebuddy'+(win?'.exe':''))
  if(file(exe)&&/\.exe$/i.test(exe))return {command:exe,prefix:[]}
 }
 return null
}
// Do not leak the host WorkBuddy agent session or force it into this child.
function childEnv(){
 const env={}
 for(const [key,value] of Object.entries(process.env)){
  if(/^(CODEBUDDY_|WORKBUDDY_|CBC_|SANDBOX_|WECOM_)/i.test(key))continue
  // Drop the host's Node/Bash preload shims; they inject unrelated sandbox rules.
  if(key==='NODE_OPTIONS'||key==='BASH_ENV')continue
  env[key]=value
 }
 env.CODEBUDDY_FORCE_LITE_WB_BUNDLE='1'
 // Select the WorkBuddy desktop product profile so the CLI reads its existing login state.
 env.CODEBUDDY_HOST='workbuddy-desktop'
 // WorkBuddy desktop login state is encrypted and only handed to its own processes;
 // allow an explicitly configured API key to authenticate the standalone CLI.
 const apiKey=process.env.CODEBUDDY_API_KEY?.trim()
 if(apiKey)env.CODEBUDDY_API_KEY=apiKey
 const authToken=process.env.CODEBUDDY_AUTH_TOKEN?.trim()
 if(authToken)env.CODEBUDDY_AUTH_TOKEN=authToken
 const envName=process.env.CODEBUDDY_INTERNET_ENVIRONMENT?.trim()
 if(envName)env.CODEBUDDY_INTERNET_ENVIRONMENT=envName
 return env
}
function summary(stderr){
 const ansi=stderr.replace(/\x1b\[[0-9;]*m/g,'')
 const line=ansi.split(/\r?\n/).map(s=>s.trim()).find(Boolean)||''
 const text=line.replace(/\(proxy:[^)]*\)/g,'').slice(0,320)
 if(/Authentication required/i.test(text)){
  return 'WorkBuddy 未登录或外部 CLI 无法读取桌面登录态（WorkBuddy 只把加密凭据交给自己启动的进程）。请在启动办公室的环境中设置 CODEBUDDY_API_KEY 后重试。详情：'+text
 }
 return text
}
export function runWorkbuddy({prompt,cwd,signal,onText,onUsage,onChild,session,resume}){
 const resolved=resolveWorkbuddy()
 if(!resolved)return Promise.reject(Error('未找到 WorkBuddy CLI，请确认 WorkBuddy 已安装或设置 SYA_WORKBUDDY_BIN'))
 const args=[...resolved.prefix,'-p','--output-format','json']
 if(session)args.push(resume?'--resume':'--session-id',session)
 // This CLI bundle ignores short stdin prompts during startup; pass the task as the positional prompt.
 args.push(prompt)
 return new Promise((resolve,reject)=>{
  let settled=false,stdout='',stderr=''
  const settle=(fn,value)=>{if(settled)return;settled=true;fn(value)}
  const child=spawn(resolved.command,args,{
   cwd,env:childEnv(),windowsHide:true,stdio:['ignore','pipe','pipe'],signal,
  })
  onChild?.(child)
  child.on('error',e=>{if(e.name!=='AbortError')settle(reject,e)})
  child.stdout.setEncoding('utf8').on('data',part=>{if(stdout.length<2000000)stdout+=part})
  child.stderr.setEncoding('utf8').on('data',part=>{if(stderr.length<20000)stderr+=part})
  child.on('close',code=>{
   if(signal?.aborted)return settle(reject,Error('已停止'))
   if(settled)return
   let result
   const text=stdout.trim()
   if(text){
    try{result=JSON.parse(text)}catch{
     try{result=JSON.parse(text.split(/\r?\n/).findLast(line=>line.trim().startsWith('{'))||'')}catch{}
    }
   }
   if(!result){
    const message=summary(stderr)
    return settle(reject,Error(message||('WorkBuddy 未返回结果'+(code!=null?'（退出 '+code+'）':''))))
   }
   if(result.is_error||result.subtype&&result.subtype!=='success'){
    const message=typeof result.result==='string'&&result.result.trim()?result.result.trim():summary(stderr)||result.subtype||'任务执行失败'
    return settle(reject,Error(message.slice(0,500)))
   }
   if(typeof result.result==='string'&&result.result)onText?.(result.result)
   if(result.usage)onUsage?.(result.usage,result.total_cost_usd)
   settle(resolve,typeof result.session_id==='string'?result.session_id:undefined)
  })
 })
}
