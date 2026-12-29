import {operations} from './operations.mjs'
import {chromium} from 'playwright-core'
import assert from 'node:assert/strict'
import {mkdtemp,mkdir,rm,writeFile,readFile} from 'node:fs/promises'
import {once} from 'node:events'
import {createServer} from 'node:net'
import {spawn} from 'node:child_process'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {setTimeout as wait} from 'node:timers/promises'

{
 const key='e'.repeat(20),ops=operations({projects:[],available:{},fixture:true})
 ops.init({has:()=>false,snapshot:()=>({tasks:[]})},()=>{})
 const update=(status,busy,n)=>ops.observe({agents:[{id:'external',provider:'Codex',project:{key},status,busy,usage:{total:n},title:'修复界面'}]})
 update('已完成',false,80)
 assert.equal(ops.snapshot(key).people.length,0)
 update('工作中',true,80);update('工作中',true,91);update('已完成',false,95);update('已完成',false,95)
 const v=ops.snapshot(key)
 assert.equal(v.people[0].metrics.done,1)
 assert.equal(v.spent.tokens,15)
 assert.equal(v.people[0].history[0].skill,'修复排障')
 assert.equal(v.reports.length,0)
 console.log('PASS existing project and session discovery, external baseline and deduplicated outcomes')
}
const root=await mkdtemp(join(tmpdir(),'office-projects-'))
const dirs=['Maple','Harbor'].map(n=>join(root,n))
for(const d of dirs)await mkdir(d)
const file=join(dirs[0],'fixture-review.js'),original='// archived\nlet old = 1\n'
await writeFile(file,original)
const free=createServer().listen(0,'127.0.0.1')
await once(free,'listening')
const port=free.address().port
free.close()
const base='http://127.0.0.1:'+port
const server=spawn(process.execPath,['fixture.mjs',...dirs.map(p=>'--project='+p)],{env:{...process.env,SYA_REVIEW_FIXTURE:'1',SYA_PORT:port,SYA_ACTIVITY:'off'},windowsHide:true,stdio:['ignore','pipe','inherit']})
let browser,p
const photo=async name=>{
 if(process.env.SYA_TEST_SHOTS)await p.screenshot({path:join(process.env.SYA_TEST_SHOTS,'projects-'+name+'.jpg'),quality:90})
}
async function api(path,data={},code=200){
 const r=await fetch(base+'/desk/'+path,{method:'POST',headers:{'Content-Type':'text/plain',Origin:base},body:JSON.stringify(data)})
 const value=await r.json()
 assert.equal(r.status,code,JSON.stringify(value).slice(0,200))
 return value
}
try{
 await once(server.stdout,'data')
 {
  const key='d'.repeat(20),config={home:root,projects:[{key}],available:{Codex:true},fixture:false}
  const service=()=>{const ops=operations(config);ops.init({snapshot:()=>({tasks:[]})},()=>{});return ops}
  const first=service()
  await first.action({key,action:'configure',prefs:{usd:5,tokens:700,rate:4,limit:3,provider:'Codex',reviewer:''},alerts:true})
  const employee={project:{key},provider:'Codex',model:'example',id:'hired',number:1,startedAt:Date.now(),round:1}
  first.begin(employee,'编写文档 PRIVATE_TEXT')
  first.finish({...employee,endedAt:Date.now(),usage:{total:30,cost:0.12},answer:'PRIVATE_REPLY',metrics:{done:1},status:'已完成'})
  const restored=service().snapshot(key)
  assert.equal(restored.prefs.tokens,700)
  assert.equal(restored.people[0].amount,0.12)
  assert.equal(restored.people[0].history[0].skill,'文档写作')
  assert.equal(restored.alerts,true)
  assert.equal(restored.spent.tokens,30)
  assert(!JSON.stringify(restored).includes('PRIVATE_'))
  assert.equal(restored.reports.length,0)
  console.log('PASS persisted project preferences, spend and resume without private prompts or output')
 }
 browser=await chromium.launch({channel:process.env.SYA_BROWSER||'msedge'})
 p=await browser.newPage({viewport:{width:1320,height:840}})
 p.setDefaultTimeout(9000)
 const errors=[]
 p.on('pageerror',e=>{console.error(e.message);errors.push(e.message)})
 p.on('dialog',d=>d.accept())
 await p.addInitScript(()=>{
  window.notices=[]
  window.Notification=class {
   static permission='granted'
   static async requestPermission(){return 'granted'}
   constructor(label,options){window.notices.push(options.body)}
  }
 })
 const [{key:a},{key:b}]=(await api('snapshot')).projects
 const project=(action,data={},code=200)=>api('project',{key:a,action,...data},code)
 const run=async(text,key=a)=>(await api('command',{project:key,action:'run',provider:'Codex',text})).id
 const until=async test=>{
  for(let i=0;i<140;i++){
   const view=await api('projects',{key:a})
   if(test(view))return view
   await wait(60)
  }
  throw Error('Timed out '+test)
 }
 const panel=p.locator('#prCenter')
 const tab=name=>panel.getByRole('button',{name,exact:true}).first().click()
 await p.goto(base+'/manage')
 await p.click('#openProjects')
 await tab('项目设置')
 await p.fill('#prtokens','80')
 await p.fill('#prrate','3')
 await p.check('#prAlerts')
 await tab('保存项目配置')
 await panel.locator('output').filter({hasText:'已保存'}).waitFor()
 const other=await api('projects',{key:b})
 assert.equal(other.prefs.tokens,0)
 assert.equal(other.alerts,false)
 const worker=await run('实现搜索功能')
 await until(v=>v.reports.some(r=>r.id===worker))
 const second=await run('control',b)
 await api('assign',{key:a,id:second,ref:1,text:'must not send'},409)
 await tab('任务看板')
 await tab('＋ 新建待办')
 await p.fill('#prText','approval-check')
 await tab('保存待办')
 await panel.locator('article[draggable=true]').dragTo(panel.locator('[data-agent="'+worker+'"]'))
 assert.equal(await p.inputValue('#prOwner'),worker)
 await tab('确认派发')
 const requests=panel.locator('.prLane:nth-child(3)').getByText('允许一次')
 await requests.waitFor()
 assert.match(await panel.locator(':scope > .prLine').innerText(),/0 进行中 · 1 等待授权/)
 assert.equal(await panel.locator('.prLane:nth-child(2) article').count(),0)
 await photo('board')
 await project('preview',{text:'实现代码'},409)
 await requests.click()
 await until(v=>v.reports.some(r=>r.id===worker&&r.round===2))
 await run('error-check')
 await p.waitForFunction(()=>['任务完成','执行出错','等待审批'].every(s=>notices.some(n=>n.endsWith(s))))
 assert.equal(await p.evaluate(()=>notices.filter(n=>n.endsWith('等待审批')).length),1)
 await tab('员工简历')
 await panel.getByText('工程开发',{exact:false}).first().waitFor()
 assert((await panel.innerText()).includes('100%'))
 await photo('resume')
 console.log('PASS project scoping, budgets, drag to assign, approval, resume and desktop alert events')
 await tab('项目设置')
 await p.fill('#prtokens','0')
 await tab('保存项目配置')
 await panel.locator('output').filter({hasText:'已保存'}).waitFor()
 await tab('自动招聘')
 await p.fill('#prGoal','重构搜索模块，补齐测试并复核')
 await tab('预览人员方案')
 await tab('确认招聘并启动')
 const recruited=await until(v=>v.jobs[0]&&!v.jobs[0].running)
 assert.equal(recruited.jobs[0].members.length,4)
 assert.equal(recruited.jobs[0].status,'待验收')
 assert(recruited.jobs[0].members.every(m=>m.ref&&!recruited.tasks.some(t=>t.id===m.id)))
 assert(recruited.tasks.some(t=>t.id===worker))
 assert.equal((await api('projects',{key:b})).jobs.length,0)
 await panel.getByText('待验收',{exact:true}).waitFor()
 await photo('team')
 console.log('PASS background recruitment, independent planning roles, automatic release and retained reports')
 const solo=await project('preview',{text:'long'})
 assert.equal(solo.length,1)
 const single=await project('recruit',{members:solo,text:'long'})
 await until(v=>v.tasks.some(t=>t.tempJob===single.id))
 await project('cancel',{id:single.id})
 await until(v=>v.jobs[0].status==='已取消'&&!v.tasks.some(t=>t.tempJob===single.id))
 const name=await run('code-review-check')
 const view=await until(v=>v.reports.some(r=>r.id===name))
 const ref=name+'/1'
 const result=await project('read',{ref})
 assert(result.terminal.includes('1 test passed'))
 const patch=result.files[0]
 assert(patch.canUndo,JSON.stringify(patch))
 await project('undo',{ref,file:patch.key,key:b},409)
 const changed=await readFile(file,'utf8')
 await writeFile(file,changed+'// user work\n')
 await project('undo',{ref,file:patch.key},409)
 assert.equal(await readFile(file,'utf8'),changed+'// user work\n')
 await writeFile(file,changed)
 await tab('代码验收')
 await p.selectOption('#prReview',ref)
 await panel.getByText('回滚此文件',{exact:true}).waitFor()
 await photo('review')
 await tab('回滚此文件')
 await panel.getByText('已回滚',{exact:true}).first().waitFor()
 assert.equal(await readFile(file,'utf8'),original)
 await project('undo',{ref,file:patch.key},409)
 await p.selectOption('#prReview',worker+'/2')
 await tab('接受')
 await panel.getByText('撤回验收').waitFor()
 await p.fill('#prRevision','修复搜索结果')
 await tab('提交返工')
 await until(v=>v.reports.some(r=>r.id===worker&&r.round===3))
 await panel.locator('#prScope').selectOption(b)
 await panel.getByText('control',{exact:true}).waitFor()
 assert(!(await panel.innerText()).includes('approval-check'))
 await tab('关闭')
 await p.selectOption('#scope',b)
 await p.click('#people [data-id="'+second+'"]')
 await p.fill('#more','仅留在项目 B 的草稿')
 await p.selectOption('#scope',a)
 assert.equal(await p.inputValue('#more'),'')
 await p.selectOption('#scope',b)
 assert.equal(await p.inputValue('#more'),'仅留在项目 B 的草稿')
 await p.locator('#actions').getByRole('button',{name:'查看交付'}).click()
 await panel.getByText('待验收',{exact:true}).waitFor()
 assert.equal(await p.inputValue('#prScope'),b)
 assert.equal(await p.inputValue('#prReview'),second+'/1')
 await tab('打开会话')
 await p.waitForSelector('#people [data-id="'+second+'"][aria-pressed=true]')
 assert.equal(await p.inputValue('#scope'),b)
 assert.equal(await p.inputValue('#more'),'仅留在项目 B 的草稿')
 await p.click('#add')
 assert.equal(await p.inputValue('#project'),b)
 await p.fill('#task','新任务自动分工')
 await p.click('#makeTeam')
 await p.waitForSelector('#prGoal')
 assert.equal(await p.inputValue('#prGoal'),'新任务自动分工')
 assert.equal(await p.inputValue('#prScope'),b)
 await tab('关闭')
 await p.selectOption('#scope',a)
 await p.click('#add')
 assert.equal(await p.inputValue('#project'),a)
 assert.equal(await p.inputValue('#task'),'')
 await p.selectOption('#scope',b)
 await p.click('#add')
 assert.equal(await p.inputValue('#task'),'新任务自动分工')
 console.log('PASS project filters, isolated drafts, delivery round trip and team brief')
 if(process.argv.includes('--rooms')){
  p.setDefaultTimeout(65000)
  await p.click('#fullMode')
  await p.click('#enterOffice')
  await p.click('#openProjects')
  await panel.locator('#prScope').selectOption(b)
  await panel.getByText('control',{exact:true}).waitFor()
  await photo('3d')
  await panel.getByText('前往楼层',{exact:false}).click()
  await p.waitForFunction(()=>document.querySelector('#coFloor').textContent.includes('Harbor'))
  console.log('PASS 3D project panel and direct floor travel')
 }
 await p.close();p=null
 const background='OFFLINE_PIPELINE_background'
 const members=await project('preview',{text:background})
 const job=await project('recruit',{text:background,members})
 await until(v=>v.jobs[0].id===job.id&&!v.jobs[0].running&&v.jobs[0].status==='待验收'&&!v.tasks.some(t=>t.tempJob===job.id))
 console.log('PASS recruitment and release without an open page')
 assert.deepEqual(errors,[])
 console.log('PASS exact patch rollback, refusal after later edits, project and replay guards, acceptance and rework')
} catch(e){
 if(p)console.error((await p.locator('body').innerText()).slice(-650))
 throw e
} finally{
 await browser?.close();server.kill()
 await rm(root,{recursive:true,force:true,maxRetries:3})
}
