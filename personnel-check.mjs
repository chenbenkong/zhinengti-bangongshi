import {randomBytes} from 'node:crypto'
import {chromium} from 'playwright-core'
import assert from 'node:assert/strict'
import {mkdtemp,rm} from 'node:fs/promises'
import {once} from 'node:events'
import {createServer} from 'node:net'
import {spawn} from 'node:child_process'
import {tmpdir} from 'node:os'
import {join} from 'node:path'

// Opt in to two short replies and one interrupted turn. Never target discovered sessions.
const live=process.argv.includes('--live')
const free=createServer().listen(0,'127.0.0.1')
await once(free,'listening')
const port=free.address().port
free.close()
const tmp=await mkdtemp(join(tmpdir(),'office-hiring-'))
const server=spawn(process.execPath,[live?'server.mjs':'fixture.mjs','--project='+tmp],{
 env:{...process.env,SYA_PORT:port,SYA_ACTIVITY:'off'},windowsHide:true,stdio:['ignore','pipe','inherit']})
let browser,p
try{
 await once(server.stdout,'data')
 browser=await chromium.launch({channel:process.env.SYA_BROWSER||'msedge'})
 p=await browser.newPage({viewport:{width:1440,height:940}})
 const errors=[]
 p.on('pageerror',e=>{console.log(e.stack?.slice(0,390));errors.push(e.message)})
 p.on('response',async r=>{if(r.status()>=400)console.log(r.status(),r.url(),(await r.text()).slice(0,150))})
 p.setDefaultTimeout(25000)
 const photo=async name=>{
  if(process.env.SYA_TEST_SHOTS)await p.screenshot({path:join(process.env.SYA_TEST_SHOTS,name+'.jpg'),quality:87})
 }
 await p.route('**/room.js',async r=>{
  const res=await r.fetch()
  await r.fulfill({response:res,body:(await res.text()).replace('taskBoard=taskPanel(data=>{','window.qa={staff,drink,cam,drawRig,get board(){return taskBoard}};taskBoard=taskPanel(data=>{')})
 })
 await p.goto('http://127.0.0.1:'+port+'/')
 await p.waitForFunction(()=>window.qa&&document.querySelector('#workspace').options.length===1,null,{timeout:75000})
 await p.click('#enterOffice')
 assert.equal(await p.evaluate(()=>qa.board.all().length),0)
 const hire=async(name,task)=>{
  await p.click('[data-hr=hire]')
  await p.selectOption('#hireAgent','Codex')
  await p.fill('#hireName',name)
  await p.fill('#hireTask',task)
  if(name==='陈舟')await photo('hire')
  await p.click('#hireSend')
  await p.waitForFunction(n=>qa.board.all().some(t=>t.hireName===n),name)
  return p.evaluate(n=>qa.board.all().find(t=>t.hireName===n).id,name)
 }
 const finish=async(id,n,answer)=>{
  await p.waitForFunction(([id,n])=>{
   const t=qa.board.get(id)
   return t.round===n&&!t.busy
  },[id,n],{timeout:90000})
  const t=await p.evaluate(id=>qa.board.get(id),id)
  console.log('Round',n,t.provider,t.status,t.metrics,t.usage?.total,t.answer?.slice(0,80))
  assert.equal(t.status,'已完成',t.log?.slice(-120))
  assert(t.answer.includes(answer))
  if(live)assert(t.usage?.total>0,'Expected reported Codex usage')
  assert.equal(t.metrics.done,n)
  assert.equal(t.metrics.rework,n-1)
 }
 const row=id=>p.locator('#hrRows tr[data-session="'+id+'"]')
 const act=(id,name)=>row(id).getByRole('button',{name,exact:true}).click()
 const patrol=async id=>{
  await act(id,'巡视')
  await p.waitForFunction(id=>qa.drink.patrol===id,id)
  await p.waitForSelector('#patrol')
  assert.match(await p.innerText('#patrol'),/Codex/)
 }
 const dismiss=async id=>{
  await act(id,'裁员')
  await p.click('#hrConfirm')
  await p.waitForFunction(id=>!qa.board.get(id)&&qa.board.departures().some(t=>t.id===id&&t.dismissed),id)
 }
 await p.keyboard.press('k')
 const marker=randomBytes(3).toString('hex')
 const first=await hire('陈舟','不要调用任何工具或访问文件。记住校验码 '+marker+'。只回复 STAFF_OK')
 await finish(first,1,'STAFF_OK')
 await p.click('#deskMore summary')
 await p.click('#openPeople')
 await patrol(first)
 await photo('patrol')
 await p.keyboard.press('y')
 await p.click('#deskMore summary')
 await p.click('#openPeople')
 await act(first,'返工')
 await p.fill('#hrRevision','不要调用任何工具或访问文件。只回复 REVISION_OK 加一个空格，再加上一轮的校验码。')
 await p.click('#hrConfirm')
 await finish(first,2,live?'REVISION_OK '+marker:'REVISION_OK')
 await photo('review')
 await act(first,'裁员')
 await p.click('#hrCancel')
 assert(await p.evaluate(id=>!!qa.board.get(id),first))
 const second=await hire('许宁',live?'不要调用任何工具或访问文件。请输出 1 到 350 的英文单词，每行一个。':'long')
 await p.waitForFunction(id=>qa.board.get(id)?.canSteer,second)
 await p.click('#deskMore summary')
 await p.click('#openPeople')
 if(!live){
  await patrol(second)
  await p.keyboard.press('u')
  await p.waitForFunction(id=>qa.drink.patrol===id,first)
  await p.keyboard.press('k')
 }
 await dismiss(second)
 const departed=await p.evaluate(id=>qa.board.departures().find(t=>t.id===id),second)
 console.log('Interrupted',departed.status,departed.metrics)
 assert.equal(departed.metrics.stopped,1)
 assert(await p.evaluate(id=>qa.board.get(id).metrics.done===2,first))
 await p.waitForFunction(()=>qa.staff.exits.length===1)
 await p.waitForTimeout(1400)
 await photo('departure')
 await p.keyboard.press('Escape')
 await p.keyboard.press('k')
 await dismiss(first)
 await p.waitForFunction(()=>qa.staff.exits.some(e=>e.boarding),null,{timeout:100000})
 await photo('lift')
 await p.waitForFunction(()=>qa.staff.exits.length===0,null,{timeout:90000})
 await p.keyboard.press('k')
 await p.click('[data-hr=history]')
 assert.equal(await p.locator('#hrRows tr').count(),2)
 await photo('history')
 assert.equal(await p.evaluate(()=>qa.board.all().length),0)
 if(!live){
  const project=await p.evaluate(()=>qa.board.projects()[0])
  const agent={id:'outside',provider:'Codex',project,busy:false,status:'已完成',turnKey:'sample'}
  await p.route('**/activity',r=>r.fulfill({json:{agents:[agent]}}))
  await p.click('[data-hr=review]')
  await act('outside','移出')
  await p.click('#hrConfirm')
  await p.waitForFunction(()=>!qa.board.get('outside'))
  await p.click('[data-hr=history]')
  await act('outside','重新接入')
  await p.waitForFunction(()=>qa.board.get('outside'))
  assert.equal(await p.evaluate(()=>qa.board.record(qa.board.get('outside')).done),1)
  console.log('PASS: switching patrol targets, removing and restoring an external seat')
 }
 assert.deepEqual(errors,[])
 console.log(live?'Live Codex personnel checks passed':'Personnel browser checks passed')
} catch(error){
 if(p&&!p.isClosed())console.log(await p.evaluate(()=>[document.querySelector('#hrMessage')?.innerText,document.querySelector('dialog[open]')?.id,window.qa?.drink.patrol,window.qa?.board?.all().map(t=>[t.hireName,t.status,t.round]),window.qa?.staff.exits.map(e=>[e.age,e.path.length])]))
 throw error
} finally{
 await browser?.close()
 server.kill()
 await rm(tmp,{recursive:true,force:true,maxRetries:3})
}
