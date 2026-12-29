// Explicit integration test only. Uses the local Codex login and may consume quota.
// Targets only a disposable thread created by this process, never an existing job.
import {spawn} from 'node:child_process'
import {tmpdir} from 'node:os'
import {mkdtemp,writeFile,rm} from 'node:fs/promises'
import {createServer} from 'node:net'
import {once} from 'node:events'
import {randomBytes} from 'node:crypto'
import {setTimeout as wait} from 'node:timers/promises'
import {join} from 'node:path'
import {websocketLink} from './local-socket.mjs'
import {codexBin} from './providers.mjs'
import {input} from './codex-link.mjs'
const free=createServer().listen(0,'127.0.0.1')
await once(free,'listening')
const url='ws://127.0.0.1:'+free.address().port
free.close()
const cwd=await mkdtemp(join(tmpdir(),'sya-external-'))
const token=randomBytes(32).toString('hex'),auth=join(cwd,'.token')
await writeFile(auth,token,{mode:0o600})
const daemon=spawn(codexBin(),['app-server','--listen',url,'--ws-auth','capability-token','--ws-token-file',auth],{cwd,windowsHide:true,stdio:['ignore','ignore','pipe']})
let external,server,turnLog=[],reply='',failure=''
daemon.stderr.resume()
async function ready(){
 for(let i=0;i<35;i++){
  await wait(200)
  if(daemon.exitCode!=null)throw Error('Codex app-server exited')
  external=websocketLink(url,token,(method,q)=>{
   if(method==='turn/completed'){turnLog.push(q.turn.status);console.log('turn',q.turn.status);if(q.turn.error)failure=q.turn.error.message.slice(0,160)}
   if(method==='item/completed'&&q.item.type==='agentMessage')reply=q.item.text
  },()=>{})
  try{await external.initialize();return}catch{}
 }
 throw Error('Could not connect to local Codex')
}
try{
 daemon.on('error',()=>{})
 await ready()
 console.log('connected')
 await rm(auth,{force:true})
 const {thread,model}=await external.call('thread/start',{cwd,ephemeral:false,approvalPolicy:'never',sandbox:'read-only',developerInstructions:'Connectivity test in a disposable empty workspace. Do not use tools, network or files. Only answer with text. When the user says 继续干活, reply exactly OFFICE_RESUMED.'})
 const threadId=thread.id
 console.log('external started',model)
 const start=text=>external.call('turn/start',{threadId,input:input(text)})
 const portProbe=createServer().listen(0,'127.0.0.1')
 await once(portProbe,'listening')
 const port=String(portProbe.address().port)
 portProbe.close()
 const origin='http://127.0.0.1:'+port
 const headers={'Sec-Fetch-Site':'same-origin',Origin:origin,'Content-Type':'text/plain'}
 const list=async()=> (await (await fetch(origin+'/activity',{headers})).json()).agents
 async function find(test){
  for(let i=0;i<70;i++){
   const item=(await list().catch(()=>[])).find(test)
   if(item)return item
   await wait(180)
  }
  throw Error('Could not detect expected session')
 }
 async function send(t,action,body='',expected=200){
  const r=await fetch(origin+'/'+action+'/'+t.id+'/'+t.version,{headers,method:'POST',body})
  if(r.status!==expected)throw Error(action+' HTTP '+r.status+' '+(await r.text()).slice(0,100))
  console.log(action,expected)
 }
 const {hash}=await import('./activity.mjs')
 const id=hash('codex:'+threadId)
 const current=busy=>find(a=>a.id===id&&a.control&&a.busy===busy&&a.mode==='live')
 await start('Count from 1 through 300, one number per line. This is a connection test.')
 server=spawn(process.execPath,['server.mjs','--project='+cwd],{env:{...process.env,SYA_PORT:port,SYA_CODEX_WS:url,SYA_CODEX_TOKEN:token},stdio:['ignore','ignore','inherit'],windowsHide:true})
 const t=await current(true)
 console.log('original active session detected')
 await send(t,'stop')
 async function result(n,status,marker){
  for(let i=0;i<140&&turnLog.length<n;i++)await wait(200)
  if(turnLog[n-1]!==status||marker&&!reply.includes(marker))throw Error('unexpected result '+n+' '+failure)
 }
 await result(1,'interrupted')
 const stopped=await current(false)
 await send(t,'steer','stale',409)
 await send(stopped,'continue')
 await result(2,'completed','OFFICE_RESUMED')
 await send(await current(false),'steer','Count from 1 through 200, one number per line.')
 await send(await current(true),'steer','Replace the counting request. Answer only OFFICE_STEERED.')
 await result(3,'completed','OFFICE_STEERED')
 console.log('PASS: external interrupt, stale rejection, continue and steer')
}finally{
 external?.close();server?.kill();daemon.kill()
 await wait(420)
 await rm(cwd,{recursive:true,force:true,maxRetries:6})
}