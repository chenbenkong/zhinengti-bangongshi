import assert from 'node:assert/strict'
import {mkdtemp,readFile,rm,writeFile,unlink} from 'node:fs/promises'
import {tmpdir} from 'node:os'
import {join,resolve} from 'node:path'
import {setTimeout as wait} from 'node:timers/promises'
import {directory} from './activity.mjs'
import {acpSession,installed,command} from './acp.mjs'
import {diagnostics} from './providers.mjs'
import {localAddress} from './local-socket.mjs'
import {liveClaude} from './live-claude.mjs'
import {liveOpenCode} from './live-opencode.mjs'
import {editorLinks} from './editor-links.mjs'

for(const url of ['ws://example.org:4322','ws://user@127.0.0.1:7777','ws://127.0.0.1:4567/path','wss://127.0.0.1:4555'])assert.throws(()=>localAddress(url))
assert.throws(()=>liveOpenCode('http://example.org:4096'))
const cwd=await mkdtemp(join(tmpdir(),'office-bridge-'))
const project=await directory(cwd)
const fake=`
const send=packet=>console.log(JSON.stringify(packet))
let current
require('node:readline').createInterface({input:process.stdin}).on('line',line=>{
 const {method,id,params,result}=JSON.parse(line)
 if(id==='test-permission'){
  if(result.outcome.optionId!=='one')throw Error('Wrong permission scope')
  return send({id:current,result:{stopReason:'end_turn'}})
 }
 if(method==='initialize')send({id,result:{protocolVersion:1}})
 if(method==='session/new')send({id,result:{sessionId:'fixture'}})
 if(method==='session/cancel')send({id:current,result:{stopReason:'cancelled'}})
 if(method==='session/prompt'){
  current=id
  const text=params.prompt[0].text
  if(text==='permission')return send({id:'test-permission',method:'session/request_permission',params:{sessionId:'fixture',
   toolCall:{title:'Example tool'},options:[{kind:'allow_always',optionId:'all'},{kind:'allow_once',optionId:'one'}]}})
  require('node:fs').appendFileSync('messages.txt',text+'\\n')
  send({method:'session/update',params:{sessionId:'fixture',update:{sessionUpdate:'agent_message_chunk',content:{type:'text',text}}}})
  if(text!=='hold')send({id,result:{stopReason:'end_turn'}})
 }
})
`
process.env.SYA_ACP_BIN=process.execPath
process.env.SYA_ACP_ARGS=JSON.stringify(['-e',fake])
assert(installed().ACP)
const editor=acpSession('ACP',cwd,[process.execPath,resolve('acp-bridge.mjs'),'ACP'])
const links=editorLinks()
let seen=[]
async function until(condition){
 for(let i=0;i<120;i++){
  const row=(await links.list()).find(r=>r.project.key===project.key)
  if(row&&condition(row))return row
  await wait(35)
 }
 throw Error('Waiting for editor session')
}
try{
 const path=process.env.PATH
 for(const [name,bin,args] of [['Kiro','kiro-cli',['acp']],['Goose','goose',['acp']],['Vibe','vibe-acp',[]]]){
  const variable='SYA_'+name.toUpperCase()+'_BIN',previous=process.env[variable]
  const file=join(cwd,bin+(process.platform==='win32'?'.exe':''))
  try{
   await writeFile(file,'',{mode:0o755})
   process.env.PATH=cwd
   delete process.env[variable]
   assert.deepEqual(command(name),[file,...args])
   assert.equal(diagnostics(installed()).find(v=>v.name===name).status,'found')
   process.env[variable]='bad path'
   assert.equal(command(name),null)
   assert.equal(diagnostics(installed()).find(v=>v.name===name).status,'invalid')
  }finally{
   process.env.PATH=path
   if(previous==null)delete process.env[variable]
   else process.env[variable]=previous
   await unlink(file)
  }
  const adapter=acpSession(name,cwd,[process.execPath,'-e',fake])
  const output=[]
  try{
   await adapter.prompt(name,AbortSignal.timeout(5000),value=>output.push(value))
   assert.equal(output.join(''),name)
  }finally{adapter.close()}
 }
 await unlink(join(cwd,'messages.txt'))
 console.log('PASS: Kiro, Goose and Vibe search paths, invalid overrides and ACP fixtures')
 const direct=acpSession('ACP',cwd)
 let approved=false
 try{
  await direct.prompt('permission',AbortSignal.timeout(5000),()=>{},null,(id,info,resolve)=>{
   approved=info.allow;resolve(true)
  })
  assert(approved)
 }finally{direct.close()}
 const first=editor.prompt('hold',new AbortController().signal,s=>seen.push(s))
 const cancelled=assert.rejects(first,/取消/)
 const active=await until(r=>r.busy&&seen.length)
 assert(!JSON.stringify(active).includes(cwd))
 await links.control(active.id,'steer','discard',active.version)
 await assert.rejects(links.control(active.id,'stop','',active.version))
 const queued=await until(r=>r.queued===1)
 await links.control(active.id,'stop','',queued.version)
 await cancelled
 const idle=await until(r=>!r.busy)
 await links.control(idle.id,'continue','',idle.version)
 const resumed=await until(r=>!r.busy&&r.version!==idle.version)
 await links.control(resumed.id,'steer','finish',resumed.version)
 await until(r=>!r.busy&&r.version!==resumed.version)
 assert.deepEqual((await readFile(join(cwd,'messages.txt'),'utf8')).trim().split('\n'),['hold','继续干活','finish'])
 const job={kind:'background',sessionId:'abc12345-abcd-abcd-abcd-123456789012',id:'1234abcd',pid:42,cwd,status:'busy',state:'working'}
 const calls=[]
 const native=liveClaude(true,()=>false,async args=>{
  if(args[0]==='agents')return JSON.stringify([job,{kind:'interactive',sessionId:'ignored'}])
  calls.push(args)
  if(args[0]==='stop'){job.pid=null;job.state='stopped';job.status=null}
  if(args[0]==='--bg'){job.pid=44;job.state='working';job.status='busy'}
 })
 const [before]=await native.list()
 job.pid=43
 await assert.rejects(native.control(before.id,'stop','',before.version))
 assert.equal(calls.length,0)
 const [updated]=await native.list()
 await native.control(updated.id,'steer','new',updated.version)
 assert.deepEqual(calls,[['stop',job.id],['--bg','--resume',job.sessionId,'new']])
 console.log('ACP editor, cancel, queue isolation, Claude worker identity and endpoint checks OK')
}finally{
 editor.close()
 await wait(220)
 await rm(cwd,{recursive:true,force:true,maxRetries:6})
}
