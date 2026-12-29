import {chromium} from 'playwright-core'
import assert from 'node:assert/strict'
import {mkdtemp,rm,mkdir,writeFile} from 'node:fs/promises'
import {once} from 'node:events'
import {createServer} from 'node:net'
import {spawn} from 'node:child_process'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
const free=createServer().listen(0,'127.0.0.1')
await once(free,'listening')
const port=free.address().port
free.close()
const tmp=await mkdtemp(join(tmpdir(),'office-browser-'))
const dirs=['Maple','Harbor'].map(name=>join(tmp,name))
for(const dir of dirs)await mkdir(dir)
await mkdir(join(dirs[0],'play'))
await writeFile(join(dirs[0],'play','index.html'),'<p>Maple preview</p>')
const server=spawn(process.execPath,['fixture.mjs',...dirs.map(path=>'--project='+path)],{env:{...process.env,SYA_PORT:port,SYA_ACTIVITY:'off'},windowsHide:true})
let browser
try{
 await once(server.stdout,'data')
 browser=await chromium.launch({channel:process.env.SYA_BROWSER||'msedge'})
 const p=await browser.newPage({viewport:{width:1440,height:940}})
 p.setDefaultTimeout(18000)
 const errors=[]
 p.on('console',msg=>{
  if(msg.type()==='error'&&/Shader Error|VALIDATE_STATUS|GL_INVALID_OPERATION/.test(msg.text()))errors.push(msg.text().slice(0,600))
 })
 p.on('pageerror',e=>{console.log(e.stack?.slice(0,300));errors.push(e)})
 p.on('response',r=>{if(r.status()>=400)console.log(r.status(),r.url())})
 await p.route('**/room.js',async r=>{
  const res=await r.fetch()
  await r.fulfill({response:res,body:(await res.text()).replace('taskBoard=taskPanel(data=>{','window.qa={staff,pods,desks,get sound(){return sound},look(x,z,angle){cam.position.set(x,1.58,z);yaw=angle;pitch=-.12},routes,free,closest,executive,cam,converse,drawRig,pool,scene,hardware,trace,scar,drink,get meeting(){return meeting},get board(){return taskBoard},hit(id,kind){const m=staff.team.find(t=>t.live===id);if(!m&&id!==taskBoard.lead())throw Error("unbound");const object=m?.actor||drawRig.actor,hit={object,point:object.position.clone()};if(kind==="blast")react(hit,m,false,true);else hitResult(hit,kind==="ranged")}};taskBoard=taskPanel(data=>{')})
 })
 await p.goto('http://127.0.0.1:'+port+'/')
 const ready=()=>p.waitForFunction(()=>window.qa&&document.querySelector('#workspace').options.length===2,null,{timeout:60000})
 await ready()
 // Force detail transitions in a hidden employee rig. A detached neck,
 // missing PBR channel or non-finite skin weights must fail before play.
 const anatomy=await p.evaluate(()=>{
  const actor=qa.drawRig.actor,head=actor.userData.lip.mesh
  const body=actor.getObjectByName('Office_Body'),counts=[]
  for(const distance of [16,5,2.8,.6,16]){
   head.userData.animate(2,false,distance)
   actor.userData.detail(distance,2)
   const g=head.geometry,{position,finish}=g.attributes
   if(position.count!==finish.count||!position.array.every(Number.isFinite))return false
   let bottom=0
   for(let i=0;i<position.count;i++)bottom=Math.min(bottom,position.getY(i))
   if(bottom>-200)return false
   const {skinIndex,skinWeight,knuckle,color}=body.geometry.attributes
   if(knuckle.count!==skinIndex.count)return false
   const nails=new Set()
   for(let i=0;i<skinIndex.count;i++){
    let sum=0
    for(let j=0;j<4;j++)sum+=skinWeight.getComponent(i,j)
    if(!(Math.abs(1-sum)<.0001))return false
    if(color.getX(i)-color.getY(i)>.13)nails.add(skinIndex.getX(i))
   }
   if(distance<1&&nails.size!==10)return false
   counts.push([position.count,skinIndex.count])
  }
  return counts[3][0]>counts[2][0]&&counts[3][1]>counts[0][1]&&counts[4].every((n,i)=>n===counts[0][i])
 })
 assert(anatomy)
 console.log('PASS: continuous neck, material attributes, hand weights, nails and close-up LOD')
 const focusTest=await p.evaluate(()=>{
  const head=qa.drawRig.actor.userData.lip.mesh
  const {animate,gaze}=head.userData
  let closed=0,blinks=0
  const x=[],y=[]
  for(let i=0;i<720;i++){
   animate(i/60,false,.8,{stage:'code'})
   if(gaze.blink>.85&&!closed)blinks++
   closed=gaze.blink>.85
   if(!Number.isFinite(gaze.vergence)||Math.abs(gaze.yaw)>.38||Math.abs(gaze.pitch)>.31)return false
   x.push(gaze.yaw);y.push(gaze.pitch)
  }
  // Move the listener between two points in the portrait's local space.
  const track=sign=>{
   const target=head.localToWorld(head.position.clone().set(sign*200,75,910))
   for(let i=0;i<30;i++)animate(12+(sign===1?0:.5)+i/60,true,.8,null,{position:target})
   return gaze.yaw*sign>.14&&gaze.focus==='visitor'
  }
  const parts=head.geometry.attributes.part.array
  return blinks>=2&&Math.max(...x)-Math.min(...x)>.22&&Math.min(...y)<-.23&&
   parts.includes(5)&&parts.includes(6)&&track(1)&&track(-1)
 })
 assert(focusTest)
 console.log('PASS: close brow and lash geometry, reading, keyboard glances, blinks and binocular tracking')
 await p.click('#connectDetails summary')
 await p.waitForSelector('#welcome[open] #availableTools .toolEntry')
 await p.click('#recheck')
 await p.waitForSelector('#recheck:enabled')
 await p.click('#enterOffice')
 assert(await p.isHidden('#welcome'))
 assert(await p.evaluate(()=>qa.staff.team.length===0&&!qa.drawRig.actor.visible&&qa.pool.every(m=>!m.actor.visible)))
 // The route directory is grouped for reading. Each original destination
 // must still be reachable after the display order changes.
 await p.click('#officeMore summary')
 await p.waitForSelector('#graphics')
 await p.click('#styleDesk')
 await p.waitForSelector('#deskStyles[open]')
 await p.click('#cancelDesk')
 assert(await p.isHidden('#graphics'))
 await p.keyboard.press('Shift+Slash')
 await p.waitForSelector('#keysHelp .menu')
 await p.keyboard.press('Escape')
 await p.click('#map')
 assert(await p.evaluate(()=>document.querySelectorAll('#floorPlan button').length===qa.routes.length))
 assert.equal(await p.locator('#islands button').count(),5)
 await p.click('#hideMap')
 await p.keyboard.press('Tab')
 await p.click('#expandBoard')
 assert(await p.isVisible('aside.full'))
 await p.click('#expandBoard')
 await p.click('#close')
 console.log('PASS: HUD, keyboard guide, all navigation entries and workbench expansion')
 await p.click('#officeMore summary')
 await p.click('#atmosphere')
 await p.selectOption('.floorCard select','rain')
 await p.keyboard.press('Escape')
 await p.waitForFunction(()=>qa.scene.getObjectByName('Rain / north glass').visible&&qa.sound?.state==='running')
 await p.evaluate(()=>qa.look(22.1,-17.77,-Math.PI/2))
 await p.waitForFunction(()=>document.querySelector('#prompt').textContent.includes('进度墙'))
 await p.keyboard.press('e')
 await p.waitForSelector('.floorCard[open] .floorMetrics')
 assert.equal(await p.locator('.floorMetrics strong').first().textContent(),'0')
 await p.keyboard.press('Escape')
 await p.click('#officeMore summary')
 await p.click('#atmosphere')
 await p.selectOption('.floorCard select','sun')
 await p.keyboard.press('Escape')
 console.log('PASS: spatial audio startup, weather and executive wall from the floor')
 // Every map landing is walkable. Check the real map and E binding together.
 assert.deepEqual(await p.evaluate(()=>qa.routes.filter(([,x,z])=>!qa.free(x,z,true)).map(r=>r[0])),[])
 const sitAtDesk=async()=>{
  await p.keyboard.press('m')
  await p.getByRole('button',{name:'老板办公室'}).click()
  await p.waitForFunction(()=>!document.querySelector('#prompt').hidden&&document.querySelector('#prompt').textContent.includes('老板椅'))
  await p.keyboard.press('e')
  await p.waitForSelector('#standUp')
  assert(await p.evaluate(()=>qa.drink.action?.type==='executive'&&qa.drink.action.sit===1))
 }
 await sitAtDesk()
 await p.click('#deskLight')
 assert.equal(await p.getAttribute('#deskLight','aria-pressed'),'false')
 await p.keyboard.press('Tab')
 await p.waitForSelector('aside[hidden]',{state:'attached'})
 await p.keyboard.press('l')
 assert.equal(await p.getAttribute('#deskLight','aria-pressed'),'true')
 await p.keyboard.press('v')
 await p.waitForFunction(()=>qa.drink.third&&qa.drink.avatar.visible)
 assert(await p.evaluate(()=>{
  let hands=0
  qa.drink.avatar.traverse(o=>{
   if(o.isBone&&/^(Left|Right)Hand$/.test(o.name)&&o.matrixWorld.elements.every(Number.isFinite)&&o.matrixWorld.elements[13]>.84)hands++
  })
  return hands===2&&qa.drink.action?.type==='executive'
 }))
 await p.keyboard.press('v')
 await p.keyboard.press('e')
 await p.click('#standUp')
 assert(await p.evaluate(()=>!qa.drink.action&&qa.free(qa.cam.position.x,qa.cam.position.z,true)))
 // Exercise the real wall, seat, trigger and magazine bindings in the empty office.
 const travel=async name=>{
  await p.keyboard.press('m')
  await p.getByRole('button',{name,exact:true}).click()
 }
 for(const key of ['3','2']){
  await travel('武器墙')
  await p.waitForFunction(()=>document.querySelector('#prompt').textContent.includes('拿取'))
  await p.keyboard.press(key)
  await p.waitForFunction(id=>qa.drink.gear?.id===id,Number(key)-1)
  await travel('老板办公室')
  await p.waitForFunction(()=>document.querySelector('#prompt').textContent.includes('老板椅'))
  await p.keyboard.press('e')
  await p.waitForFunction(()=>qa.drink.action?.sit===1&&qa.drink.gear?.firearm)
  assert(await p.isHidden('aside'))
  await p.keyboard.press('v')
  await p.mouse.move(710,470)
  await p.mouse.down({button:'right'})
  await p.waitForFunction(()=>qa.drink.ads>.99&&qa.drink.camera&&qa.drink.avatar.visible)
  assert(await p.isVisible('#reticle'))
  const facing=await p.evaluate(()=>qa.cam.rotation.y)
  await p.mouse.move(650,450)
  await p.waitForFunction(y=>Math.abs(qa.cam.rotation.y-y)>.04,facing)
  await p.mouse.down()
  await p.waitForFunction(()=>qa.drink.gear.ammo<qa.drink.gear.capacity)
  await p.mouse.up()
  await p.mouse.up({button:'right'})
  await p.keyboard.press('r')
  await p.waitForFunction(()=>qa.drink.reload?.u>.33)
  assert(await p.evaluate(()=>{
   const {gear,avatar,action}=qa.drink
   const chair=qa.executive.seat
   return action?.sit===1&&avatar.visible&&avatar.position.distanceTo(chair.position)<.6&&
    ['LeftHand','RightHand','LeftForeArm','RightForeArm'].every(name=>{
     const joint=avatar.getObjectByName(name)
     const v=chair.worldToLocal(joint.getWorldPosition(avatar.position.clone()))
     return v.y>.76&&v.z<.08
    })&&gear.item.getObjectByName('magazine').visible
  }))
  await p.waitForFunction(()=>!qa.drink.reload&&qa.drink.gear.ammo===qa.drink.gear.capacity)
  await p.keyboard.press('v')
  await p.mouse.down({button:'right'})
  await p.waitForFunction(()=>qa.drink.scopeView&&qa.drink.ads>.99&&!qa.drink.camera)
  await p.mouse.up({button:'right'})
  await p.keyboard.press('Tab')
  await p.waitForSelector('aside:not([hidden])')
  await p.keyboard.press('Escape')
  assert(await p.evaluate(()=>qa.drink.action?.sit===1&&qa.drink.ads===0))
  await p.keyboard.press('q')
  await p.waitForFunction(()=>!qa.drink.gear&&qa.drink.action?.sit===1)
  await p.keyboard.press('Escape')
  assert(await p.evaluate(()=>!qa.drink.action))
 }
 console.log('PASS: seated pistol and rifle, swivel, third-person aim, fire, reload, first-person sights, panel and return')
 await p.keyboard.press('r')
 // Use the production raycast and impact path. A reversed desk swaps the
 // exposed faces, while LOD culling can reorder the GPU instances.
 await p.evaluate(()=>{
 const {hardware,scene,trace,scar,drink}=qa
 const jacket=drink.avatar.getObjectByName('Wolf3D_Outfit_Top')||drink.avatar.getObjectByName('Office_Outfit')
 if(!jacket?.isSkinnedMesh||(!drink.avatar.userData.coatVertices&&jacket.name==='Office_Outfit'))throw Error('Missing suit')
 for(const reverse of [false,true]){
 const id=hardware.units.findIndex(u=>u.d.pod.active&&!!u.d.reverse===reverse)
 if(id<0)throw Error('Missing desk orientation')
 for(const pane of hardware.casePanes.slice(id*2,id*2+2)){
 const {normal,panel}=pane.userData
 const target=pane.position.clone()
 target.y=panel.max.y-.012
 const hit=trace(target.clone().addScaledVector(normal,.18),normal.clone().negate(),.24)
 if(hit?.object!==pane)throw Error('Missed case glazing')
 scar(hit)
 const crack=scene.children.filter(c=>c.name==='PC / fracture').at(-1)
 crack.updateMatrixWorld()
 const points=crack.geometry.attributes.position
 for(let i=0;i<points.count;i++){
 const world=crack.localToWorld(target.fromBufferAttribute(points,i)).addScaledVector(normal,-.003)
 if(panel.distanceToPoint(world)>.0001)throw Error('Crack outside case')
 }
 }
 }
 })
 console.log('PASS: player suit and clipped front/side glass on both desk orientations')
 const sent=[]
 p.on('request',r=>{if(r.url().includes('/continue/'))sent.push(new URL(r.url()).pathname.split('/')[2])})
 const active=n=>p.waitForFunction(n=>document.querySelectorAll('#taskRows .running').length===n,n)
 await p.keyboard.press('Tab')
 await p.waitForSelector('aside:not([hidden])')
 const newJob=async(i,count)=>{
  await p.click('#newTask')
  await p.selectOption('#workspace',{index:i})
  await p.fill('aside textarea','long')
  await p.click('#run')
  await active(count)
  await p.waitForFunction(()=>document.querySelector('aside pre').textContent.includes('fixture long'))
 }
 await newJob(0,1)
 // The first occupant of the initially empty lead seat must animate physical keys.
 await p.waitForFunction(()=>qa.desks[14].lastStrike!=null&&qa.desks[14].keyboard.depth>0)
 await newJob(0,2)
 await newJob(1,3)
 const ids=await p.locator('#taskRows button').evaluateAll(bs=>bs.map(b=>b.dataset.task))
 const select=async n=>p.click('[data-task="'+ids[n]+'"]')
 const seats=await p.evaluate(()=>qa.staff.team.filter(m=>m.live).map(m=>[m.live,m.project.name,m.reserved.zone]))
 console.log('Seats:',seats.map(r=>r.slice(1)))
 assert.equal(seats.length,2)
 assert.equal(seats.find(r=>r[0]===ids[1])[2],2)
 assert.equal(seats.find(r=>r[0]===ids[2])[2],2)
 assert.equal(new Set(seats.map(r=>r[1])).size,2)
 await p.click('aside [data-meeting]')
 await p.waitForFunction(()=>qa.meeting?.count===3&&qa.meeting.seats.every(s=>s.sit===1))
 assert.equal(await p.evaluate(()=>new Set(qa.meeting.seats.map(s=>s.at.x)).size),3)
 assert.equal(sent.length,0)
 await p.keyboard.press('g')
 await p.waitForFunction(()=>!qa.meeting&&qa.staff.team.every(m=>!m.meeting))
 await sitAtDesk()
 assert.equal(await p.locator('#taskRows button').count(),3)
 await p.keyboard.press('Escape')
 const point=await p.evaluate(()=>{
  const {executive:{monitor,rows},cam}=qa
  const uv=monitor.position.clone().set((.52-.5)*1.794,(.5-240/560)*.785,0)
  const ndc=monitor.localToWorld(uv).project(cam)
  return [(1+ndc.x)*innerWidth/2,(1-ndc.y)*innerHeight/2,rows[1].id]
 })
 await p.mouse.click(point[0],point[1])
 await p.waitForSelector('#standUp')
 assert.equal(await p.getAttribute('#taskRows [aria-pressed=true]','data-task'),point[2])
 await select(0)
 await p.evaluate(([a,b,c])=>{qa.hit(b,'ranged');qa.hit(b,'ranged');qa.hit(c,'melee');qa.hit(a,'blast')},ids)
 await p.waitForFunction(ids=>ids.every(id=>qa.board.get(id)?.messages?.some(m=>m.text==='fixture 继续干活')),ids)
 assert.deepEqual(sent.slice().sort(),ids.slice().sort())
 console.log('PASS: empty office, meeting and isolated ranged, melee and blast recalls with burst suppression')
 await p.fill('aside textarea','draft for A')
 await select(1)
 assert.equal(await p.inputValue('aside textarea'),'')
 await p.fill('aside textarea','check only B')
 await p.click('#steer')
 await p.waitForFunction(()=>document.querySelector('aside pre').textContent.includes('fixture check only B'))

 await select(0)
 assert(!(await p.innerText('aside pre')).includes('only B'))
 assert.equal(await p.inputValue('aside textarea'),'draft for A')
 await p.fill('aside textarea','')
 await p.fill('#agentSearch','check only B')
 assert.equal(await p.locator('#taskRows button').count(),1)
 await p.fill('#agentSearch','不存在的过滤条件')
 assert.equal(await p.locator('#taskRows button').count(),0)
 await p.click('#revealSession')
 assert.equal(await p.inputValue('#agentSearch'),'')
 await p.fill('#agentSearch','')
 await p.waitForFunction(id=>qa.staff.team.find(m=>m.live===id)?.sessionView?.body.includes('check only B'),ids[1])
 await p.click('#stop')
 await active(2)
 await p.waitForTimeout(1900)
 await p.click('#resume')
 await p.waitForFunction(()=>document.querySelector('aside pre').textContent.includes('fixture 继续干活'))
 assert(await p.evaluate(()=>qa.drink.action?.type==='executive'))
 await p.keyboard.press('Escape')
 await p.waitForSelector('aside[hidden]',{state:'attached'})
 assert(await p.evaluate(()=>qa.drink.action?.type==='executive'))
 await p.keyboard.press('Escape')
 assert(await p.evaluate(()=>!qa.drink.action))
 console.log('PASS: chair, lamp, skeletal hand pose, seated task switching and controls, stand up')
 await p.reload();await ready();await active(2)
 await p.evaluate(id=>qa.converse(qa.staff.team.find(m=>m.live===id)),ids[2])
 await p.waitForFunction(id=>qa.drink.viewingSession===id,ids[2])
 assert.equal(await p.getAttribute('#taskRows [aria-pressed=true]','data-task'),ids[2])
 await p.click('#stop');await active(1)
 await select(1);await p.click('#stop');await active(0)
 await p.click('#deskMore summary')
 await p.click('#openPlan')
 await p.waitForSelector('#planning[open]')
 assert.equal(await p.locator('#recipients button').count(),2)
 await p.click('#addTicket')
 await p.fill('#ticketBody','monitor-check')
 await p.click('#saveTicket')
 await p.locator('#lanes [draggable=true]').dragTo(p.locator('#recipients button').first())
 assert.equal(await p.inputValue('#ticketOwner'),ids[0])
 await p.click('#sendTicket')
 const card=p.locator('.lane:nth-child(3) article').filter({hasText:'monitor-check'})
 await card.locator('button').filter({hasText:'屏幕'}).click()
 await p.click('[data-mode=terminal]')
 assert.equal((await p.innerText('#liveText')).split('1 test passed').length,2)
 await p.click('[data-mode=patch]')
 assert.match(await p.innerText('#liveText'),/const floor = 68/)
 await p.click('[data-mode=image]')
 await p.waitForFunction(()=>document.querySelector('#livePhoto img').naturalWidth>0)
 await p.click('#livePhoto img')
 assert(await p.isVisible('#livePhoto.zoom'))
 await p.click('[data-mode=web]')
 await p.frameLocator('#liveDesk iframe').getByText('Maple preview').waitFor()
 await p.click('#liveDesk .exitStudio')
 await card.locator('.accept').click()
 await p.waitForSelector('.lane:nth-child(4) article')
 await p.click('#briefTab')
 await p.fill('#agenda','测试项目分工')
 for(const box of await p.locator('#briefMembers input').all())await box.check()
 await p.click('#gatherTeam')
 await p.waitForFunction(()=>qa.meeting?.count===2&&qa.meeting.seats.every(s=>s.sit===1))
 assert(!await p.evaluate(id=>qa.meeting.ids.includes(id),ids[2]))
 await p.keyboard.press('g')
 await p.keyboard.press('Tab')
 await p.click('#deskMore summary')
 await p.click('#openBrief')
 p.once('dialog',d=>d.accept())
 await p.click('#consultTeam')
 await p.waitForFunction(()=>[...document.querySelectorAll('.opinion')].every(n=>n.textContent.includes('测试项目分工')))
 await p.locator('.opinion + button').first().click()
 assert.match(await p.inputValue('#decision'),/测试项目分工/)
 for(const [i,job] of (await p.locator('#briefMembers textarea').all()).entries())await job.fill('isolated-'+i)
 p.once('dialog',d=>d.accept())
 await p.click('#assignTeam')
 await p.waitForFunction(ids=>ids.slice(0,2).every((id,i)=>qa.board.get(id).answer.includes('isolated-'+i)&&!qa.board.get(id).answer.includes('isolated-'+(1-i))),ids)
 assert(!await p.evaluate(id=>qa.board.get(id).log.includes('测试项目分工'),ids[2]))
 await p.click('#planTab')
 await p.waitForFunction(()=>document.querySelectorAll('.lane:nth-child(3) article').length===2)
 await p.click('#planning .exitStudio')
 console.log('PASS: drag assignment, live terminal and patch, scoped seating, discussion, separate execution and review')
 for(const n of [0,1,2]){await select(n);await p.click('#closeTask')}
 await p.waitForFunction(()=>qa.staff.team.length===0&&!qa.drawRig.actor.visible)
 await p.click('#newTask')
 await p.selectOption('#workspace',{index:0})
 await p.fill('aside textarea','approval-check')
 await p.click('#run')
 await p.waitForSelector('#taskRows .problem')
 await p.locator('#taskNext button',{hasText:'查看并审批'}).click()
 await p.waitForSelector('#opsDetail .ink')
 assert.match(await p.innerText('#opsDetail'),/node --test/)
 await p.click('#ops .exitStudio')
 await p.click('#close')
 await p.waitForSelector('#officeReports .wait')
 await p.click('#officeMore summary')
 await p.click('#customStaff')
 await p.fill('.floorForm input','Office test')
 await p.locator('.floorForm select').first().selectOption({index:1})
 await p.locator('.floorForm select').last().selectOption('bird')
 await p.click('.floorForm .ink')
 await p.waitForFunction(()=>qa.board.who(qa.board.all()[0])==='Office test'&&qa.scene.getObjectByName('Desk / bird'))
 await p.click('#officeMore summary')
 await p.click('#customStaff')
 await p.click('.floorForm button:not(.ink)')
 await p.waitForFunction(()=>!qa.scene.getObjectByName('Desk / bird'))
 console.log('PASS: session appearance, name and prop selection and reset')
 await p.keyboard.press('j')
 await p.waitForSelector('#opsDetail .ink')
 assert.match(await p.innerText('#opsDetail'),/node --test/)
 await p.click('[data-ops=usage]')
 assert.match(await p.innerText('#opsDetail tfoot'),/93/)
 await p.click('[data-ops=issues]')
 p.once('dialog',d=>d.accept())
 await p.click('#opsDetail .ink')
 await p.waitForFunction(()=>qa.board.all()[0]?.answer==='decision accept')
 await p.click('[data-ops=deliveries]')
 await p.waitForSelector('#opsDetail .ink')
 assert.match(await p.innerText('#opsDetail'),/decision accept/)
 await p.click('#opsDetail .ink')
 await p.click('#ops .exitStudio')
 await p.keyboard.press('Tab')
 await p.locator('#taskNext button',{hasText:'查看交付'}).click()
 await p.waitForSelector('#prReview')
 assert.equal(await p.inputValue('#prReview'),await p.evaluate(()=>qa.board.all()[0].id+'/'+qa.board.all()[0].round))
 await p.locator('#prCenter').getByRole('button',{name:'打开会话'}).click()
 await p.waitForSelector('#taskRows [aria-pressed=true]')
 console.log('PASS inline action opens current approval and correct delivery round')
 await p.click('#deskMore summary')
 await p.click('#openPlan')
 assert.equal(await p.locator('.lane:nth-child(4) article').filter({hasText:'approval-check'}).count(),1)
 await p.click('#planning .exitStudio')
 await p.click('#closeTask')
 await p.waitForFunction(()=>qa.board.all().length===0)
 console.log('PASS: manager approval, reported tokens, delivery and board acceptance')
 for(const decision of ['allow','deny']){
  await p.click('#newTask')
  await p.fill('aside textarea','修复登录页的移动端布局')
  await p.click('#run')
  await p.waitForSelector('#inlineAllow:enabled')
  assert.match(await p.innerText('#inlineRequest code'),/node --test/)
  p.once('dialog',d=>d.accept())
  await p.click(decision==='allow'?'#inlineAllow':'#inlineDeny')
  await p.waitForFunction(()=>qa.board.all()[0]?.answer?.includes('decision '))
  assert.equal(await p.evaluate(()=>qa.board.all()[0].answer),decision==='allow'?'decision accept':'decision decline')
  await p.click('#closeTask')
  await p.waitForFunction(()=>qa.board.all().length===0)
 }
 console.log('PASS: inline allow-once and deny decisions on the current session')
 // External-only offices must also get six usable seats per island,
 // including the centre desk. No external commands go to these fixtures.
 let size=0
 const occupancy=route=>route.fulfill({json:{agents:Array.from({length:size},(_,i)=>({
  id:'layout-'+i,provider:i%2?'DeepSeek':'Codex',busy:true,status:'工作中',
  project:{key:'p'+Math.floor(i/3),name:'Project '+Math.floor(i/3)}
 }))}})
 await p.route('**/activity',occupancy)
 for(const count of [6,7,60,1,0]){
  size=count
  await p.waitForFunction(n=>qa.staff.team.length+Number(!!qa.drink.hasLead)===n,count)
  const result=await p.evaluate(()=>{
   const {pods,staff,desks,drink}=qa
   const seats=desks.filter(d=>d.real?drink.hasLead:d.occupant)
   return [pods.filter(p=>p.active).length,new Set(seats.map(d=>d.index)).size,
    pods.every(p=>p.active!==p.shared.visible&&p.objects.every(o=>o.visible===p.active)),
    staff.team.every(m=>m.reserved.occupant===m&&m.reserved.pod.active),
    seats.every(d=>seats.filter(o=>d.projectKey===o.projectKey).every(o=>o.pod===d.pod))]
  })
  assert.deepEqual(result,[Math.max(1,Math.ceil(count/6)),count,true,true,true])
 }
 await p.unroute('**/activity',occupancy)
 console.log('PASS: map, executive desk, external seat allocation and expansion to 60 then back to zero')
 // Only structured events drive gestures. Test both seat types and the
 // pointer-lock shortcut without speaking to any real agent.
 const studio={name:'Studio',key:'studio'}
 let finished=false
 const signals=route=>route.fulfill({json:{agents:[
  {id:'lead',provider:'Codex',project:studio,busy:!finished,status:finished?'已完成':'等待确认',answer:'Preview ready'},
  {id:'member',provider:'Claude',model:'fixture-sonnet',project:studio,busy:!finished,status:finished?'出错':'工作中',stage:'test'}
 ]}})
 await p.route('**/activity',signals)
 await p.waitForFunction(()=>qa.drawRig.actor.userData.deskPose?.wait>.65&&qa.staff.team[0]?.sessionView?.status==='运行测试')
 await p.click('#close')
 // A model name must not replace the harness badge. Look at the
 // actor rather than relying on any particular project allocation.
 await p.evaluate(()=>{
  const actor=qa.staff.team[0].actor
  const eye=actor.getWorldDirection(actor.position.clone()).multiplyScalar(-2.45).add(actor.position)
  qa.look(eye.x,eye.z,Math.atan2(eye.x-actor.position.x,eye.z-actor.position.z))
 })
 const badge=p.locator('#employeeLabels>div[data-provider="Claude"]:visible')
 await badge.waitFor()
 assert.equal(await badge.locator('strong').textContent(),'Claude')
 assert.equal(await badge.locator('small').textContent(),'fixture-sonnet')
 await p.waitForSelector('#officeReports .wait')
 assert.match(await p.textContent('#state'),/1 需关注/)
 await p.keyboard.press('j')
 await p.waitForSelector('[data-task="lead"][aria-pressed=true]')
 assert.equal(await p.locator('#officeReports .wait').count(),0)
 finished=true
 await p.waitForFunction(()=>qa.drink.workPhase==='report'&&qa.staff.team[0]?.behavior==='error')
 await p.click('#close')
 await p.click('#officeReports .error .reportOpen')
 await p.waitForSelector('[data-task="member"][aria-pressed=true]')
 assert.equal(await p.locator('#officeReports .done span').textContent(),'Preview ready')
 await p.unroute('**/activity',signals)
 console.log('PASS: waiting pose, live stage on desk, task-specific alerts and completion')
 // Simulate both desktop capability levels without addressing a real thread.
 const project={name:'Desktop fixture',key:'desktop-test'}
 let busy=true,stops=0
 await p.route('**/activity',route=>route.fulfill({json:{agents:[
  {id:'queue-fallback',provider:'Codex',project,control:true,desktop:true,mode:'queue',busy:true,version:'old',status:'工作中'},
  {id:'desktop-job',provider:'Codex',project,control:true,desktop:true,mode:'queue',busy,desktopStop:busy,version:busy?'one':'two',status:busy?'工作中':'已停止'}
 ]}}))
 await p.route('**/stop/desktop-job/one',route=>{busy=false;stops++;return route.fulfill({body:'desktop-job'})})
 await p.click('[data-task="queue-fallback"]')
 assert(await p.isHidden('#stop'))
 assert(await p.isVisible('#openDesktop'))
 await p.click('[data-task="desktop-job"]')
 await p.click('#stop')
 await p.waitForSelector('#resume:not([hidden])')
 assert.equal(stops,1)
 assert(await p.isHidden('#stop'))
 assert(await p.isHidden('#openDesktop'))
 assert(!errors.length)
 console.log('PASS: Tab x3, grouping, controls, refresh, seat dialogue, close and Desktop control states')
}finally{
 server.kill()
 await browser?.close()
 await rm(tmp,{recursive:true,force:true,maxRetries:8})
}
