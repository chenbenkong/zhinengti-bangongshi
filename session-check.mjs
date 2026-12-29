import {strict as assert} from 'node:assert'
import {mkdtemp,rm} from 'node:fs/promises'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {office} from './sessions.mjs'
import {directory} from './activity.mjs'
import {liveCodex} from './live.mjs'
import {setTimeout as wait} from 'node:timers/promises'
const cwd=await mkdtemp(join(tmpdir(),'office-parallel-'))
const project={...await directory(cwd),cwd}
const env=process.env.DEEPSEEK_API_KEY,originalFetch=globalThis.fetch
const service=office([project],{DeepSeek:true},()=>{})
try{
 process.env.DEEPSEEK_API_KEY='fixture'
 const requests=[]
 globalThis.fetch=async(url,{body,signal})=>{
  const {messages}=JSON.parse(body)
  requests.push(messages)
  await wait(40,null,{signal})
  return Response.json({choices:[{message:{content:'reply '+messages.at(-1).content}}],usage:{prompt_tokens:15,completion_tokens:5,total_tokens:20},total_cost_usd:0.01})
 }
 const a=service.create(project.key,'DeepSeek','A')
 const b=service.create(project.key,'DeepSeek','B')
 await service.control(a,'steer','A2',1)
 await service.control(b,'steer','discard',1)
 await service.control(b,'stop','',1)
 const state=id=>service.snapshot().tasks.find(t=>t.id===id)
 async function until(test){
  for(let i=0;i<150;i++){if(test())return;await wait(12)}
  throw Error('timed out')
 }
 await until(()=>state(a).round===2&&state(a).canResume&&state(b).canResume)
 assert.equal(state(b).status,'已停止')
 assert.deepEqual(state(a).usage,{input:30,output:10,total:40,cost:.02})
 assert.equal(state(b).usage,undefined)
 assert.equal(state(a).delivery.round,2)
 assert.equal(state(b).queued,0)
 assert.equal(requests.length,3)
 assert.deepEqual(requests[2].map(m=>m.content),['A','reply A','A2'])
 await service.control(b,'continue','',1)
 await until(()=>state(b).canResume)
 assert.deepEqual(requests[3].map(m=>m.content),['B','继续干活'])
 assert.throws(()=>service.create('invalid','DeepSeek','test'))
 // Dismissal is scoped to the current round and drops unstarted work.
 assert.throws(()=>service.create(project.key,'DeepSeek','test',{model:'bad'}))
 assert.throws(()=>service.create(project.key,'DeepSeek','  '))
 const c=service.create(project.key,'DeepSeek','C',{name:'Chen'})
 await service.control(c,'steer','never run this',1)
 assert.equal(state(c).queued,1)
 await assert.rejects(service.control(c,'dismiss','',2))
 assert.equal(state(c).queued,1)
 await service.control(c,'dismiss','',1)
 await until(()=>!state(c))
 const entry=service.snapshot().departures.find(t=>t.id===c)
 assert.equal(entry.hireName,'Chen')
 assert.equal(entry.metrics.stopped,1)
 assert(!entry.messages&&!entry.log&&!entry.project.cwd)
 assert(!requests.some(messages=>messages.at(-1).content==='never run this'))
 await service.control(a,'rework','revise A',2)
 await assert.rejects(service.control(a,'dismiss','',2))
 await until(()=>state(a).canResume)
 assert.deepEqual(state(a).metrics,{done:3,rework:1,stopped:0,failed:0})
 assert.equal(state(b).metrics.rework,0)
 console.log('PASS: dismissal, queue discard, stale rounds and independent rework counters')
 // Exercise the same proxy protocol without reading or modifying real threads.
 const turns=new Map([['first','one'],['second','two']])
 const calls=[]
 const fake=()=>({
  initialize:async()=>{},close(){},
  async call(method,p){
   const turn=turns.get(p.threadId)
   if(method==='thread/loaded/list')return {data:[...turns.keys()]}
   if(method==='thread/read'){
    assert.equal(p.includeTurns,false)
    return {thread:{id:p.threadId,cwd,preview:'private',status:{type:turn==='broken'?'systemError':turn?'active':'idle',activeFlags:turn==='one'?['waitingOnApproval']:[]}}}
   }
   if(method==='thread/turns/list'){
    if(p.itemsView==='full')return {data:[{id:turn||'prior',items:[
     {type:'userMessage',content:[{type:'text',text:'show '+p.threadId}]},
     {type:'commandExecution',status:'inProgress',command:'npm test -- private'},
     {type:'reasoning',text:'private'},
     {type:'agentMessage',text:'reply to '+turn}
    ]}]}
    assert.equal(p.itemsView,'notLoaded')
    return {data:[{id:turn||'prior',status:turn==='broken'?'failed':turn?'inProgress':'interrupted'}]}
   }
   calls.push([method,p])
  }
 })
 const link=liveCodex(cwd,true,fake)
 const agents=await link.list()
 assert.equal(agents.length,2)
 assert(!JSON.stringify(agents).includes('private'))
 const [one,two]=agents
 assert.equal(one.status,'等待确认')
 assert.equal(one.canSteer,false)
 await assert.rejects(link.control(one.id,'steer','hello',one.version),/待确认/)
 if(process.env.SYA_PREVIEWS!=='off'){
  const detail=await link.details(two.id,two.version)
  assert.equal(detail.stage,'test')
  assert.equal(detail.messages.length,2)
  assert.equal(detail.messages[1].text,'reply to two')
  assert(!JSON.stringify(detail).includes('private'))
  assert.equal(await link.details(two.id,'wrong-version'),undefined)
 }
 await link.control(two.id,'steer','next',two.version)
 await link.control(one.id,'stop','',one.version)
 assert.equal(calls[0][1].expectedTurnId,'two')
 assert.equal(calls[1][1].turnId,'one')
 turns.set('first',null)
 await assert.rejects(link.control(one.id,'stop','',one.version))
 const idle=(await link.list()).find(a=>a.id===one.id)
 assert.equal(idle.busy,false)
 assert.equal(idle.status,'已停止')
 await link.control(idle.id,'continue','',idle.version)
 assert.equal(calls[2][0],'turn/start')
 assert.equal(calls[2][1].threadId,'first')
 turns.set('first','broken')
 const failed=(await link.list()).find(a=>a.id===one.id)
 assert.equal(failed.status,'出错')
 assert.equal(failed.busy,false)
 link.dispose()
 console.log('Parallel queues, cancellation, context isolation and live proxy routing OK')
}finally{
 service.dispose();globalThis.fetch=originalFetch
 if(env==null)delete process.env.DEEPSEEK_API_KEY
 else process.env.DEEPSEEK_API_KEY=env
 await rm(cwd,{recursive:true,force:true,maxRetries:8,retryDelay:80})
}
