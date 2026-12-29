import assert from 'node:assert/strict'
import {mkdtemp,rm} from 'node:fs/promises'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {randomBytes} from 'node:crypto'
import {once} from 'node:events'
import {createServer} from 'node:net'
import {spawn} from 'node:child_process'
import {setTimeout as wait} from 'node:timers/promises'
import {chromium} from 'playwright-core'
import {identity} from './company.js'

const live=process.argv.includes('--live')
const root=await mkdtemp(join(tmpdir(),'office-closed-browser-'))
const socket=createServer().listen(0,'127.0.0.1')
await once(socket,'listening')
const port=socket.address().port,origin='http://127.0.0.1:'+port
socket.close()
const server=spawn(process.execPath,[live?'server.mjs':'fixture.mjs','--project='+root],{
 env:{...process.env,SYA_ACTIVITY:'off',SYA_PORT:port},windowsHide:true,stdio:['ignore','pipe','inherit']})
const errors=[]
let browser,p
async function snapshot(){
 const response=await fetch(origin+'/events',{signal:AbortSignal.timeout(7000)})
 const decoder=new TextDecoder()
 let msg=''
 for await(const chunk of response.body){
  msg+=decoder.decode(chunk,{stream:true})
  if(msg.includes('\n\n'))return JSON.parse(msg.split('\n')[0].slice(6))
 }
 throw Error('Missing office snapshot')
}
async function until(test){
 const limit=Date.now()+150000
 while(Date.now()<limit){
  const s=await snapshot()
  if(s.tasks.some(t=>t.status==='出错'))throw Error('Agent error in test workspace')
  const value=test(s)
  if(value)return value
  await wait(220)
 }
 throw Error('Office did not reach the expected state')
}
async function post(path,body,expected=200){
 const r=await fetch(origin+path,{method:'POST',headers:{origin,'content-type':'text/plain'},body:JSON.stringify(body)})
 const text=await r.text()
 assert.equal(r.status,expected,text.slice(0,180))
 return text
}
async function open(){
 browser=await chromium.launch({channel:process.env.SYA_BROWSER||'msedge'})
 p=await browser.newPage({viewport:{width:1376,height:896}})
 p.on('pageerror',e=>{console.log(e.message);errors.push(e.message)})
 p.on('dialog',d=>d.accept())
 p.setDefaultTimeout(45000)
 await p.goto(origin)
 await p.waitForSelector('#goBoard:enabled')
 await p.waitForFunction(()=>document.querySelector('#workspace').options.length>0)
 await p.click('#enterOffice')
 await p.keyboard.press('o')
 await p.waitForSelector('#company[open]')
}
async function close(){
 await browser.close()
 assert(!browser.isConnected())
 browser=null;p=null
}
async function photo(name){
 if(process.env.SYA_TEST_SHOTS)await p.screenshot({path:join(process.env.SYA_TEST_SHOTS,'jobs-'+name+'.jpg'),quality:87})
}
try{
 await once(server.stdout,'data')
 const s=await snapshot(),project=s.workspaces[0].project.key
 assert(!s.tasks.length)
 const roster=await Promise.all(['周','林','沈'].map(name=>post('/hire/'+project+'/Codex',{name,task:'不调用工具，不读写文件，仅回复 READY'})))
 const refs=tasks=>roster.map(id=>identity(tasks.find(t=>t.id===id)))
 const tasks=await until(s=>s.tasks.length===3&&s.tasks.every(t=>!t.busy)&&s.tasks)
 await post('/workflow/start',{mode:'chain',refs:[refs(tasks)[0],refs(tasks)[0]],goal:'duplicate'},409)
 await post('/workflow/start',{mode:'fake',refs:refs(tasks),goal:'unsupported'},409)
 await open()
 await p.click('[data-page="chain"]')
 for(const [i,name] of ['#coLeader','#coReviewer','#coTester'].entries())await p.selectOption(name,roster[i])
 const token='OFFLINE_PIPELINE_'+(live?randomBytes(3).toString('hex'):'OK')
 await p.fill('#coGoal',token+'。全程禁止调用工具和读写文件。实现只回复本题校验码；审查先输出 1 到 220 的英文拼写，每个一行，最后一行必须原样重复校验码；测试只回复校验码。')
 const sent=p.waitForResponse(origin+'/workflow/start')
 await p.getByRole('button',{name:'开始接力',exact:true}).click()
 const job=await (await sent).json()
 assert(job.running&&job.lines.length===1)
 await close()
 const closedAt=Date.now()
 const liveJob=await until(s=>s.flows.find(j=>j.id===job.id&&j.lines.length>=2))
 assert(liveJob.lines[1].startedAt>=closedAt,'Second step did not start after browser exit')
 console.log('PASS: browser fully exited before the second dispatch, project',liveJob.project)
 await open()
 await p.waitForSelector('[data-job="'+job.id+'"]')
 const restored=await p.locator('[data-job="'+job.id+'"]').getAttribute('data-state')
 console.log('Reopened in a fresh browser, workflow state:',restored)
 await p.click('[data-page="chain"]')
 await photo('restored')
 await p.waitForSelector('[data-job="'+job.id+'"][data-state="ended"]',{timeout:150000})
 const done=await snapshot()
 const final=done.flows.find(j=>j.id===job.id)
 assert.equal(final.status,'已完成')
 assert.equal(final.lines.length,3)
 for(const l of final.lines){
  assert.equal(l.state,'已完成')
  assert(l.result.includes(token),l.role+' missing token, tail: '+l.result.slice(-140))
 }
 assert(done.tasks.every(t=>t.round===2))
 await photo('complete')
 console.log('PASS: all three distinct threads completed exactly one assigned turn')
 await p.click('[data-page="lead"]')
 await p.selectOption('#coLeader',roster[0])
 await p.locator('#coBody input[type=checkbox]').first().check()
 await p.fill('#coGoal','不使用工具，不读写文件。给一位员工的任务是只回复 '+token+'。主管验收仅需重复校验码。')
 const started=p.waitForResponse(origin+'/workflow/start')
 await p.getByRole('button',{name:'授权主管分工'}).click()
 const lead=await (await started).json()
 assert(lead.running)
 await close()
 const completed=await until(s=>s.flows.find(j=>j.id===lead.id&&!j.running))
 assert.equal(completed.status,'已完成')
 assert.deepEqual(completed.lines.map(l=>l.role),['拆解','执行 1','主管验收'])
 console.log('PASS: unattended supervisor dispatched and reviewed work with no browser')
 await post('/workflow/stop',{id:job.id},409)
 await post('/workflow/start',{mode:'chain',goal:'stale',refs:refs(tasks)},409)
 if(!live){
  const snapshot1=await snapshot()
  const args={mode:'chain',goal:'OFFLINE_PIPELINE_CANCEL',refs:refs(snapshot1.tasks)}
  const other=JSON.parse(await post('/workflow/start',args))
  await post('/workflow/start',args,409)
  await post('/workflow/stop',{id:other.id})
  await until(s=>s.flows.find(j=>j.id===other.id&&!j.running))
  await wait(1600)
  assert.equal((await snapshot()).flows.find(j=>j.id===other.id).lines.length,1)
  console.log('PASS: stale IDs, duplicate dispatch and cancellation during a turn')
 }
 assert.deepEqual(errors,[])
 console.log(live?'Live Codex background checks passed':'Background checks passed')
}finally{
 if(browser)await browser.close()
 server.kill()
 await rm(root,{recursive:true,force:true,maxRetries:4})
}
