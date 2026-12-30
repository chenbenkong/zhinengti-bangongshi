import {spawn} from 'node:child_process'
import {readdirSync,statSync,readFileSync,writeFileSync,renameSync} from 'node:fs'
import {join,isAbsolute,dirname} from 'node:path'
import {homedir} from 'node:os'
import {fileURLToPath} from 'node:url'
import {searchDirs} from './acp.mjs'

const win=process.platform==='win32'
const here=dirname(fileURLToPath(import.meta.url))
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
// A standalone CodeBuddy CLI with its own isolated WorkBuddy login (different
// account from the desktop app) can run alongside the desktop session.
function standaloneCli(){
 const root=process.env.SYA_WORKBUDDY_ROOT||join(dirname(here),'codebuddy-cli')
 const script=process.env.SYA_WORKBUDDY_STANDALONE_BIN||join(root,'node_modules','@tencent-ai','codebuddy-code','bin','codebuddy')
 const auth=process.env.SYA_WORKBUDDY_AUTH_FILE||join(root,'wb-auth.info')
 if(!file(script)||!file(auth))return null
 return {
  command:process.execPath,prefix:[script],standalone:true,authFile:auth,
  env:{
   CODEBUDDY_AUTH_FILE_PATH:auth,
   CODEBUDDY_CONFIG_DIR:process.env.SYA_WORKBUDDY_CONFIG_DIR||join(root,'wb-config'),
   CODEBUDDY_INTERNET_ENVIRONMENT:'internal',
  },
 }
}
// The standalone CLI pins token refresh to the session domain, while WorkBuddy
// refreshes through its API host with X-Domain. Refresh here first so the CLI
// starts with a just-renewed token and skips its own refresh cooldown.
let refreshChain=Promise.resolve()
function refreshAuth(authFile){
 const run=refreshChain.then(()=>doRefresh(authFile),()=>doRefresh(authFile))
 refreshChain=run.catch(()=>{})
 return run
}
async function doRefresh(authFile){
 let state
 try{state=JSON.parse(readFileSync(authFile,'utf8'))}catch{throw Error('WorkBuddy 独立账号凭证文件读取失败，请重新授权')}
 const auth=state.auth||{}
 if(!auth.accessToken)throw Error('WorkBuddy 独立账号缺少访问令牌，请重新授权')
 // Access tokens are long-lived; only renew shortly before they expire. Refreshing
 // on every task rotates the refresh token too often and can revoke the session.
 const expiresAt=Number(auth.expiresAt)||0
 if(expiresAt-Date.now()>24*3600*1000)return
 if(!auth.refreshToken)throw Error('WorkBuddy 独立账号缺少刷新令牌，请重新授权')
 let data
 try{
  const res=await fetch('https://copilot.tencent.com/v2/plugin/auth/token/refresh',{
   method:'POST',
   headers:{'Content-Type':'application/json',Accept:'application/json','User-Agent':'WorkBuddy/5.13.2','X-Refresh-Token':auth.refreshToken,'X-Auth-Refresh-Source':'plugin','X-Domain':auth.domain||'www.workbuddy.cn'},
   body:'{}',signal:AbortSignal.timeout(15000),
  })
  const json=await res.json().catch(()=>null)
  data=json?.data
  if(!res.ok||!data?.accessToken)throw Error('refresh rejected')
 }catch{
  throw Error('WorkBuddy 独立账号登录已失效，请在无痕窗口重新授权该账号')
 }
 const now=Date.now()
 state.auth={...auth,
  accessToken:data.accessToken,
  refreshToken:data.refreshToken||auth.refreshToken,
  expiresIn:data.expiresIn||auth.expiresIn,
  refreshExpiresIn:data.refreshExpiresIn||auth.refreshExpiresIn,
  tokenType:data.tokenType||'Bearer',
  sessionState:data.sessionState||auth.sessionState,
  domain:data.domain||auth.domain||'www.workbuddy.cn',
  lastRefreshTime:now,
  expiresAt:now+(data.expiresIn||auth.expiresIn||2419200)*1000,
  refreshExpiresAt:now+(data.refreshExpiresIn||auth.refreshExpiresIn||2591999)*1000,
 }
 const tmp=authFile+'.tmp'
 writeFileSync(tmp,JSON.stringify(state,null,2))
 renameSync(tmp,authFile)
}
// Locate WorkBuddy's bundled CLI without touching its login state.
export function resolveWorkbuddy(){
 const override=process.env.SYA_WORKBUDDY_BIN
 if(override){
  if(!isAbsolute(override)||/\.(cmd|bat|ps1)$/i.test(override)||!file(override))return null
  return /\.exe$/i.test(override)?{command:override,prefix:[]}:{command:process.execPath,prefix:[override]}
 }
 const standalone=standaloneCli()
 if(standalone)return standalone
 const script=cliScript()
 if(script)return {command:process.execPath,prefix:[script]}
 for(const dir of searchDirs()){
  const exe=join(dir,'codebuddy'+(win?'.exe':''))
  if(file(exe)&&/\.exe$/i.test(exe))return {command:exe,prefix:[]}
 }
 return null
}
// Do not leak the host WorkBuddy agent session or force it into this child.
function childEnv(resolved){
 const env={}
 for(const [key,value] of Object.entries(process.env)){
  if(/^(CODEBUDDY_|WORKBUDDY_|CBC_|SANDBOX_|WECOM_)/i.test(key))continue
  // Drop the host's Node/Bash preload shims; they inject unrelated sandbox rules.
  if(key==='NODE_OPTIONS'||key==='BASH_ENV')continue
  // The desktop host's local HTTP proxy is not meant for standalone CLI traffic.
  if(resolved?.standalone&&/^(HTTP_PROXY|HTTPS_PROXY|ALL_PROXY|NO_PROXY|NODE_EXTRA_CA_CERTS)$/i.test(key))continue
  env[key]=value
 }
 if(!resolved?.standalone){
  env.CODEBUDDY_FORCE_LITE_WB_BUNDLE='1'
  // Select the WorkBuddy desktop product profile so the CLI reads its existing login state.
  env.CODEBUDDY_HOST='workbuddy-desktop'
 }
 // WorkBuddy desktop login state is encrypted and only handed to its own processes;
 // allow an explicitly configured API key to authenticate the standalone CLI.
 const apiKey=process.env.CODEBUDDY_API_KEY?.trim()
 if(apiKey)env.CODEBUDDY_API_KEY=apiKey
 const authToken=process.env.CODEBUDDY_AUTH_TOKEN?.trim()
 if(authToken)env.CODEBUDDY_AUTH_TOKEN=authToken
 const envName=process.env.CODEBUDDY_INTERNET_ENVIRONMENT?.trim()
 if(envName)env.CODEBUDDY_INTERNET_ENVIRONMENT=envName
 if(resolved?.env)Object.assign(env,resolved.env)
 return env
}
function summary(stderr){
 const ansi=stderr.replace(/\x1b\[[0-9;]*m/g,'')
 const line=ansi.split(/\r?\n/).map(s=>s.trim()).find(Boolean)||''
 const text=line.replace(/\(proxy:[^)]*\)/g,'').slice(0,320)
 if(/Authentication required/i.test(text)){
  return 'WorkBuddy 登录已失效或无法读取（外部进程不能复用桌面端的加密登录态）。如已配置独立账号，请在无痕窗口重新授权后再试。详情：'+text
 }
 return text
}
export async function runWorkbuddy({prompt,cwd,signal,onText,onUsage,onChild,session,resume}){
 const resolved=resolveWorkbuddy()
 if(!resolved)throw Error('未找到 WorkBuddy CLI，请确认 WorkBuddy 已安装或设置 SYA_WORKBUDDY_BIN')
 if(resolved.standalone&&resolved.authFile)await refreshAuth(resolved.authFile)
 const args=[...resolved.prefix,'-p','--output-format','json']
 if(session)args.push(resume?'--resume':'--session-id',session)
 // This CLI bundle ignores short stdin prompts during startup; pass the task as the positional prompt.
 args.push(prompt)
 return new Promise((resolve,reject)=>{
  let settled=false,stdout='',stderr=''
  const settle=(fn,value)=>{if(settled)return;settled=true;fn(value)}
  const child=spawn(resolved.command,args,{
   cwd,env:childEnv(resolved),windowsHide:true,stdio:['ignore','pipe','pipe'],signal,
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
    let parsed
    try{parsed=JSON.parse(text)}catch{
     try{parsed=JSON.parse(text.split(/\r?\n/).findLast(line=>line.trim().startsWith('{'))||'')}catch{}
    }
    // The standalone CLI prints every event as an array; the bundled lite CLI
    // prints the final result object directly.
    if(Array.isArray(parsed))result=[...parsed].reverse().find(item=>item&&typeof item==='object'&&(item.type==='result'||item.subtype!==undefined))||parsed.at(-1)
    else result=parsed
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
