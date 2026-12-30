import {accessSync,constants,statSync} from 'node:fs'
import {join,isAbsolute} from 'node:path'
import {spawn} from 'node:child_process'
import {installed,searchDirs,acpNames,acpLabel} from './acp.mjs'
import {resolveDsh,runDsh} from './dsh.mjs'
import {resolveWorkbuddy,runWorkbuddy} from './workbuddy.mjs'

const names={Codex:'codex',Claude:'claude',Antigravity:'agy'}
export function resolveBinary(provider){
 const command=names[provider]
 if(!command)return
 const configured=process.env['SYA_'+command.toUpperCase()+'_BIN']
 const dirs=searchDirs()
 const suffix=process.platform==='win32'?'.exe':''
 const files=configured?[configured]:dirs.filter(isAbsolute).map(dir=>join(dir,command+suffix))
 for(const file of files){
 if(!isAbsolute(file)||/\.(cmd|bat|ps1)$/i.test(file))continue
 try{accessSync(file,constants.X_OK);if(statSync(file).isFile())return file}catch{}
 }
}
export function detect(){
 return {...Object.fromEntries(Object.keys(names).map(k=>[k,!!resolveBinary(k)])),DSH:!!resolveDsh(),DeepSeek:!!process.env.DEEPSEEK_API_KEY?.trim(),WorkBuddy:!!resolveWorkbuddy(),...installed()}
}
export function diagnostics(available){
 const labels={...names,'DSH':'dsh headless',DeepSeek:'DEEPSEEK_API_KEY',WorkBuddy:'codebuddy -p',...Object.fromEntries(acpNames.map(k=>[k,acpLabel(k)]))}
 return Object.entries(labels).map(([name,command])=>{
  const variable=name==='DeepSeek'?'DEEPSEEK_API_KEY':name==='DSH'?'SYA_DSH_BIN':'SYA_'+(names[name]||name).toUpperCase()+'_BIN'
  const configured=!!process.env[variable]?.trim()
  const status=available[name]?'found':configured?'invalid':'missing'
  return {name,command:name==='ACP'?variable:command,variable,status,kind:name==='DeepSeek'?'API':name==='DSH'||!acpNames.includes(name)?'CLI':'ACP'}
 })
}
export const codexBin=()=>resolveBinary('Codex')||'codex'
export async function dispatch(provider,prompt,cwd,signal,append,options={}){
 if(provider==='DSH'){
 return runDsh({prompt,cwd,signal,onText:append,onUsage:usage=>options.usage?.(usage),onChild:options.process,sessionId:options.conversation})
 }
 if(provider==='WorkBuddy'){
 return runWorkbuddy({prompt,cwd,signal,onText:append,onUsage:(usage,price)=>options.usage?.(usage,price),onChild:options.process,session:options.session,resume:options.resume,model:options.model,permission:options.permission})
 }
 if(provider==='DeepSeek'){
 const key=process.env.DEEPSEEK_API_KEY?.trim()
 if(!key)throw Error('请在服务器环境中设置 DEEPSEEK_API_KEY')
 const res=await fetch('https://api.deepseek.com/chat/completions',{method:'POST',redirect:'error',signal,
 headers:{Authorization:'Bearer '+key,'Content-Type':'application/json'},
 body:JSON.stringify({model:process.env.DEEPSEEK_MODEL||'deepseek-v4-flash',messages:[...(options.history||[]),{role:'user',content:prompt}]})})
 if(!res.ok)throw Error('DeepSeek HTTP '+res.status)
 const result=await res.json()
 options.usage?.(result.usage,result.total_cost_usd)
 const reply=result.choices?.[0]?.message?.content
 if(!reply)throw Error('DeepSeek 未返回内容')
 append(reply);return
 }
 if(!['Claude','Antigravity'].includes(provider))throw Error('未知 Agent')
 const bin=resolveBinary(provider)
 if(!bin)throw Error('未找到 '+names[provider]+'，请先安装并登录对应的 CLI')
 return new Promise((resolve,reject)=>{
 const env={...process.env}
 delete env.DEEPSEEK_API_KEY
 // Direct execution. User input never passes through a command interpreter.
 const args=['-p',prompt]
 if(provider==='Claude'&&options.session)args.unshift(options.resume?'--resume':'--session-id',options.session)
 const structured=options.session&&(provider==='Antigravity'||provider==='Claude'&&options.usage)
 if(structured){
  args.unshift('--output-format','json')
  if(options.conversation)args.unshift('--conversation',options.conversation)
 }
 const child=spawn(bin,args,{cwd,windowsHide:true,env,signal,stdio:['ignore','pipe','pipe']})
 options.process?.(child)
 let response=''
 child.stdout.setEncoding('utf8').on('data',part=>{if(structured)response+=part;else append(part)})
 let err=''
 child.stderr.setEncoding('utf8').on('data',s=>{err=(err+s).slice(-1000)})
 child.on('error',e=>{if(e.name!=='AbortError')reject(e)})
 child.on('close',code=>{
  if(signal.aborted)return reject(Error('已停止'))
  if(code!==0)return reject(Error(provider+' 退出 '+code+' '+err))
  if(!structured)return resolve()
  try{
   const result=JSON.parse(response)
   if(provider==='Claude'){
    if(typeof result.result!=='string'||result.is_error)throw Error('Claude 未返回有效回复')
    const u=result.usage
    options.usage?.(u&&{...u,input_tokens:u.input_tokens+(u.cache_creation_input_tokens||0)+(u.cache_read_input_tokens||0)},result.total_cost_usd)
    append(result.result);return resolve()
   }
   options.usage?.(result.usage,result.total_cost_usd)
   if(typeof result.response!=='string')throw Error('Antigravity 没有返回回复')
   append(result.response)
   resolve(typeof result.conversation_id==='string'?result.conversation_id:null)
  }catch(e){reject(Error(provider+' JSON 输出异常，请检查 CLI 版本'))}
 })
 })
}
