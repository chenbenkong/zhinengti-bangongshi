import {chromium} from 'playwright-core'
import assert from 'node:assert/strict'
import {mkdtemp,mkdir,rm} from 'node:fs/promises'
import {once} from 'node:events'
import {createServer} from 'node:net'
import {spawn} from 'node:child_process'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
const weather=process.argv.includes('--weather')
const root=await mkdtemp(join(tmpdir(),'immersion-check-'))
const dirs=['Maple','Harbor'].map(s=>join(root,s))
for(const dir of dirs)await mkdir(dir)
const free=createServer().listen(0,'127.0.0.1')
await once(free,'listening')
const port=free.address().port
free.close()
const server=spawn(process.execPath,['fixture.mjs',...dirs.map(dir=>'--project='+dir)],{env:{...process.env,SYA_PORT:port,SYA_ACTIVITY:'off'},windowsHide:true,stdio:['ignore','pipe','inherit']})
let p,browser
async function photo(name){
 if(process.env.SYA_TEST_SHOTS)await p.screenshot({path:join(process.env.SYA_TEST_SHOTS,'immersion-'+name+'.jpg'),quality:89})
}
try{
 await once(server.stdout,'data')
 browser=await chromium.launch({channel:process.env.SYA_BROWSER||'msedge'})
 p=await browser.newPage({viewport:{width:1280,height:800}})
 const errors=[]
 p.on('pageerror',e=>{console.error(e.stack?.slice(0,430));errors.push(e.message)})
 p.on('console',m=>{if(m.type()==='error'&&/GL_INVALID|VALIDATE_STATUS|Shader Error/.test(m.text()))errors.push(m.text().slice(0,200))})
 p.on('dialog',d=>d.accept())
 p.setDefaultTimeout(22000)
 await p.route('**/room.js',async r=>{
  const res=await r.fetch()
  await r.fulfill({response:res,body:(await res.text()).replace('taskBoard=taskPanel(data=>{','window.qa={pose(x,z,a,b){cam.position.set(x,1.58,z);yaw=a;pitch=b},get exchange(){return exchange},scene,annex,executive,staff,drink,cam,drawRig,get board(){return taskBoard},get ops(){return company}};taskBoard=taskPanel(data=>{')})
 })
 const ready=()=>p.waitForFunction(()=>window.qa&&qa.ops&&qa.board.connected()&&qa.board.projects().length===2,null,{timeout:85000})
 await p.goto('http://127.0.0.1:'+port+'/')
 await ready()
 await p.click('#enterOffice')
 const nav=async name=>{
  await p.keyboard.press('m')
  await p.locator('#floorPlan button').filter({hasText:name}).first().click()
  await p.waitForTimeout(500)
 }
 const pose=async(x,z,yaw,pitch=-.1)=>{
  await p.evaluate(args=>qa.pose(...args),[x,z,yaw,pitch]);await p.waitForTimeout(520)
 }
 for(const [i,name] of ['项目会议室','董事会室','服务器机房','屋顶花园'].entries()){
  await nav(name)
  assert(await p.evaluate(()=>qa.cam.position.x< -100))
  await photo(['project','directors','servers','roof'][i])
  if(i<3){
   const x=-176+10*i
   assert(await p.evaluate(([x,i])=>!qa.annex.free(x+(i===2?2.28:0),i===2?4.36:5.65),[x,i]))
   await pose(x,8.62,Math.PI)
   await p.keyboard.press('e')
   await p.waitForSelector(i===0?'#planning[open]':i===1?'#company[open][data-page=finance]':'#company[open][data-page=overview]')
   await p.keyboard.press('Escape')
  }
  console.log('PASS',name)
 }
 await pose(-166,-9.61,0,-1.15);await photo('avenue')
 await nav('老板办公室')
 await p.keyboard.press('e')
 await p.waitForSelector('#standUp')
 await p.keyboard.press('Tab')
 await p.keyboard.press('z')
 await p.waitForFunction(()=>qa.executive.slide===1)
 await p.keyboard.press('z')
 await p.waitForFunction(()=>qa.executive.slide===0)
 await photo('command')
 for(const [i,selector] of ['#ops[open]','#company[open]'].entries()){
  const [x,y]=await p.evaluate(i=>{
   const o=qa.executive.wings[i],v=o.position.clone()
   v.x=i?-.115:.115
   o.localToWorld(v).project(qa.drink.camera||qa.cam)
   return [(1+v.x)*innerWidth*.5,(1-v.y)*innerHeight*.5]
  },i)
  assert(x>0&&x<1280,'side monitor offscreen '+x)
  await p.mouse.click(x,y)
  await p.waitForSelector(selector)
  await p.keyboard.press('Escape')
 }
 await p.keyboard.press('Escape')
 console.log('PASS seated click surfaces and powered blinds')
 await p.click('#officeMore summary')
 await p.click('#atmosphere')
 if(!weather)await p.route('**/weather/manhattan',route=>route.fulfill({status:503,json:{}}))
 await p.selectOption('.floorCard select','manhattan')
 await p.waitForFunction(()=>document.querySelector('.floorCard').innerText.match(/°C|暂不可用/))
 const message=await p.innerText('.floorCard small')
 assert.match(message,weather?/°C/:/暂不可用/)
 console.log('PASS weather',message)
 await p.keyboard.press('Escape')
 await p.keyboard.press('o')
 await p.waitForSelector('#company[open]')
 const ids=await p.evaluate(async()=>{
  const key=qa.board.projects()[0].key
  const one=await qa.board.hire(key,'Codex','Alex','','alpha')
  const two=await qa.board.hire(key,'Codex','Lin','','beta')
  return [one,two]
 })
 await p.waitForFunction(()=>qa.board.all().length===2&&qa.board.all().every(t=>!t.busy&&t.status==='已完成'))
 await p.click('#coNav [data-page=chain]')
 await p.selectOption('#coProject',await p.evaluate(()=>qa.board.projects()[0].key))
 assert(await p.evaluate(()=>!!qa.scene.getObjectByName('Desk / journal')))
 await p.selectOption('#coLeader',ids[0]);await p.selectOption('#coReviewer',ids[1])
 await p.fill('#coGoal','请检查今天的界面刷新记录')
 await p.getByRole('button',{name:'开始接力',exact:true}).click()
 await p.waitForSelector('[data-job][data-state=ended]')
 assert.match(await p.innerText('#coBody'),/交接摘录/)
 await p.click('#coExit')
 await pose(1.48,.85,.56,-.16)
 await p.waitForFunction(()=>qa.exchange.current?.time>1.4,null,{timeout:48000}).catch(async e=>{
  console.log(await p.evaluate(()=>({cur:qa.exchange.current?.age,lead:qa.drawRig.status,rep:qa.drink.reporter,at:qa.staff.team.map(m=>[m.phase,m.visiting,m.activity,m.at,m.goal]),jobs:qa.board.jobs().map(j=>j.lines.length)})))
  throw e
 })
 const space=await p.evaluate(()=>{
  const {visitor:v,host:h}=qa.exchange.current
  const x=(v.at.x+h.at.x)/2,z=(v.at.z+h.at.z)/2
  qa.pose(x+2.61,z+2.08,.898,-.09)
  return v.at.distanceTo(h.at)
 })
 assert(space>.7&&space<2.2)
 await p.waitForSelector('#exchange:not([hidden])')
 await p.waitForTimeout(350)
 await photo('exchange')
 await p.waitForFunction(()=>!qa.exchange.current)
 console.log('PASS workflow delivery, physical desk visit, excerpt and return')
 await p.evaluate(id=>qa.board.send('steer',id,'approval-check'),ids[0])
 await p.waitForFunction(()=>qa.scene.getObjectByName('Desk / alert'))
 await p.keyboard.press('o')
 await p.selectOption('#coFilter','risk')
 await p.getByRole('button',{name:'查看审批',exact:true}).first().click()
 await p.locator('#opsDetail').getByText('允许一次',{exact:true}).click()
 await p.waitForFunction(()=>!qa.scene.getObjectByName('Desk / alert'))
 await p.keyboard.press('Escape')
 await p.evaluate(id=>qa.board.send('steer',id,'monitor-check'),ids[0])
 await p.waitForFunction(()=>qa.scene.getObjectByName('Desk / palette'))
 console.log('PASS automatic desk changes for text, approval and image delivery')
 for(const [i,name] of ['项目会议室','董事会室'].entries()){
  await nav(name)
  await p.keyboard.press('g')
  await p.waitForFunction(()=>qa.drink.conferenceSeat?.sit===1&&qa.staff.team[0].meeting?.sit===1)
  assert(await p.evaluate(()=>{
   const a=qa.drink.conferenceSeat,b=qa.staff.team[0].meeting
   return a.at.x< -100&&b.at.x< -100&&a.yaw===-b.yaw&&Math.abs(a.at.distanceTo(b.at)-2.43)<.01
  }))
  await photo(i?'board-session':'briefing')
  await p.keyboard.press('g')
  await p.waitForFunction(()=>!qa.drink.conferenceSeat)
 }
 console.log('PASS face-to-face seating, both conference rooms')
 assert.deepEqual(errors,[])
}finally{
 await browser?.close();server.kill()
 await rm(root,{recursive:true,force:true,maxRetries:5})
}
