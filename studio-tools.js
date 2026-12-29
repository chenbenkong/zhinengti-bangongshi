import {phaseName} from './task-panel.js'
import * as T from './three.module.js'
const $=id=>document.getElementById(id)
export function vinylDeck({scene,mesh,box,station,keys}){
 const unit=new T.Group(),disc=new T.Group(),arm=new T.Group()
 scene.add(unit);unit.add(disc,arm);unit.position.set(-5.735,.438,8)
 const metal=new T.MeshStandardMaterial({color:0xbab5ad,metalness:.62,roughness:.31})
 const black=0x171719
 const cylinder=(r,h,x,y,z,m,g=unit)=>mesh(new T.CylinderGeometry(r,r,h,64),m,x,y,z,g)
 const part=(x,y,z,w,h,d,m,r=0,g=unit)=>box(x,y,z,w,h,d,m,r,g)
 for(const x of [-.19,.19])for(const z of [-.14,.14])cylinder(.023,.02,x,.01,z,black)
 part(0,.048,0,.473,.063,.37,0x583623,.009)
 part(0,.082,0,.47,.009,.369,black,.004)
 disc.position.set(-.042,.09,0)
 cylinder(.163,.023,0,.006,0,metal,disc)
 cylinder(.153,.005,0,.02,0,0x0c0d0f,disc)
 for(let i=0;i<12;i++){
 const o=mesh(new T.TorusGeometry(.062+i*.008,.00038,4,80),0x303034,0,.0226,0,disc)
 o.rotation.x=Math.PI/2
 }
 cylinder(.049,.002,0,.0237,0,0xb3593b,disc)
 part(.005,.025,.023,.049,.001,.005,0xffecca,0,disc)
 cylinder(.003,.017,0,.03,0,metal,disc)
 arm.position.set(.172,.124,-.099)
 cylinder(.032,.049,0,-.017,0,metal,arm)
 part(0,.017,.1,.006,.007,.28,metal,.002,arm)
 part(0,.011,.223,.023,.016,.04,black,.003,arm)
 part(0,-.002,.234,.009,.01,.008,0xb45532,0,arm)
 cylinder(.021,.026,.185,.098,.14,metal)
 const light=new T.MeshBasicMaterial({color:0xe8a357})
 cylinder(.003,.002,.155,.087,.142,light)
 station('vinyl','操作黑胶唱片机',-5.735,8,1.58,null)
 const modal=$('vinyl'),client=$('playerApp'),gain=$('appGain'),toggle=$('vinylToggle')
 let playing=false,busy=false,refresh
 client.value=localStorage.officeMusic||'spotify'
 function lock(wait,connected=false){
 client.disabled=$('refreshMedia').disabled=wait
 for(const btn of modal.querySelectorAll('[data-media]'))btn.disabled=wait||!connected
 gain.disabled=true
 }
 async function command(action='status'){
 if(busy)return
 busy=true;lock(true)
 clearTimeout(refresh)
 const name=client.selectedOptions[0].textContent
 $('mediaStatus').textContent='正在读取 '+name+'…'
 try{
 const response=await fetch('/media',{method:'POST',headers:{'Content-Type':'text/plain'},body:JSON.stringify({client:client.value,action,level:Number(gain.value)})})
 if(!response.ok)throw Error()
 const data=await response.json()
 playing=!!data.playing
 $('song').textContent=data.title||name
 $('artist').textContent=data.artist||''
 toggle.dataset.media=playing?'pause':'play';toggle.textContent=playing?'暂停':'播放'
 lock(false,data.connected)
 gain.disabled=data.volume<0
 gain.value=Math.max(0,data.volume);$('gainText').textContent=data.volume<0?'—':data.volume+'%'
 $('mediaStatus').textContent=action!=='status'&&!data.accepted?'播放器未接受这项操作':!data.connected?'未发现该播放器的 Windows 媒体会话':data.volume<0?'已连接 · 暂无可控的应用音频通道':'已连接 · '+name
 }catch{
 playing=false;lock(false)
 $('mediaStatus').textContent='本地媒体服务不可用，请检查 Windows 客户端及服务版本。'
 }finally{
 busy=false
 if(modal.open)refresh=setTimeout(()=>command(),action==='status'?8500:450)
 }
 }
 function open(){
 keys.clear();document.exitPointerLock?.()
 if(!modal.open)modal.showModal()
 command()
 }
 modal.onclose=()=>clearTimeout(refresh)
 $('vinylOpen').onclick=open
 $('vinylClose').onclick=()=>modal.close()
 $('refreshMedia').onclick=()=>command()
 client.onchange=()=>{localStorage.officeMusic=client.value;command()}
 gain.oninput=()=>$('gainText').textContent=gain.value+'%'
 gain.onchange=()=>command('volume')
 for(const btn of modal.querySelectorAll('[data-media]'))btn.onclick=()=>command(btn.dataset.media)
 return {open,update(dt){
 if(playing)disc.rotation.y-=dt*3.49
 arm.rotation.y=T.MathUtils.damp(arm.rotation.y,playing?-.47:0,6,dt)
 light.color.set(playing?0x96d49f:0xe8a357)
 }}
}
export function fractures(scene,desks=[],limits=[]){
 const lines=[],chips=[]
 const glaze=new T.LineBasicMaterial({color:0xeffaff,opacity:.84,transparent:true,depthWrite:false})
 const shard=new T.BufferGeometry()
 shard.setAttribute('position',new T.Float32BufferAttribute([-.012,0,0,.013,.006,0,.007,.036,.003],3))
 const glint=new T.MeshBasicMaterial({color:0xb8d8e5,transparent:true,opacity:.76,side:T.DoubleSide})
 const normal=new T.Vector3(0,0,1)
 function breakAt(point,axis,quality,radius=.38,panel=null){
 const mark=new T.LineSegments(new T.BufferGeometry(),glaze)
 mark.position.copy(point).addScaledVector(axis,.003)
 mark.quaternion.setFromUnitVectors(normal,axis.clone().normalize())
 const v=[],rays=[]
 for(let n=0;n<13;n++){
 const angle=n*2*Math.PI/13+.26*Math.random(),reach=radius*(.51+.49*Math.random())
 const ray=[[0,0,0]]
 for(let i=1;i<=7;i++){
 const r=reach*i/7,a=angle+.22*(Math.random()-.5)
 const end=[r*Math.cos(a),r*Math.sin(a),0]
 v.push(...ray[i-1],...end);ray.push(end)
 if(i>1&&Math.random()<.55)v.push(...end,end[0]+.036*Math.cos(a+1),end[1]+.036*Math.sin(a+1),0)
 }
 rays.push(ray)
 }
 for(let j=0;j<13;j++)for(let k=1;k<6;k++)if(Math.random()>.135*k)v.push(...rays[j][k],...rays[(j+1)%13][k],)
 // Clip each segment in pane coordinates; clamping vertices would draw
 // false borders along the frame when struck near a corner.
 if(panel){
 const local=panel.clone().translate(point.clone().negate()).applyMatrix4(new T.Matrix4().makeRotationFromQuaternion(mark.quaternion.clone().invert()))
 let count=0
 for(let i=0;i<v.length;i+=6){
 let lo=0,hi=1
 for(let j=0;j<2;j++){
 const start=v[i+j],delta=v[i+j+3]-start
 const min=local.min.getComponent(j),max=local.max.getComponent(j)
 if(Math.abs(delta)<1e-8){if(start<min||start>max)hi=-1;continue}
 const u=(min-start)/delta,w=(max-start)/delta
 lo=Math.max(lo,Math.min(u,w));hi=Math.min(hi,Math.max(u,w))
 }
 if(lo>=hi)continue
 for(let j=0;j<3;j++){
 const start=v[i+j],delta=v[i+j+3]-start
 v[count+j]=start+delta*lo;v[count+j+3]=start+delta*hi
 }
 count+=6
 }
 v.length=count
 mark.name='PC / fracture';mark.renderOrder=5
 }
 mark.geometry.setAttribute('position',new T.Float32BufferAttribute(v,3))
 mark.raycast=()=>{};scene.add(mark);lines.push(mark)
 if(lines.length>22){const old=lines.shift();old.removeFromParent();old.geometry.dispose()}
 for(let n=0;n<8+quality*7&&chips.length<72;n++){
 const o=new T.Mesh(shard,glint);o.raycast=()=>{};scene.add(o)
 o.position.copy(point);o.scale.setScalar((panel?.45:1)*(.36+1.15*Math.random()))
 const speed=new T.Vector3(Math.random()-.5,Math.random(),Math.random()-.5).multiplyScalar(2.4).add(axis)
 chips.push({o,speed,t:0,near:nearBodies(point,desks,limits,3.5)})
 }
 }
 return {breakAt,update(dt){
 for(let i=chips.length-1;i>=0;i--){
 const c=chips[i];c.t+=dt
 dropBody(c.o,c.speed,c.near,dt,.012)
 if(c.t>1.85){c.o.removeFromParent();chips.splice(i,1)}
 }
 }}
}

// Project workbench and session monitors.
function el(tag,text,cls){
 const n=document.createElement(tag)
 if(cls)n.className=cls
 if(text!=null)n.textContent=text
 return n
}
function btn(title,action,cls){
 const b=el('button',title,cls)
 b.onclick=action
 return b
}
const running=t=>t.busy??['工作中','停止中'].includes(t.status)
const writable=t=>!!(t&&!t.tempJob&&(t.number||t.control)&&!t.stopOnly&&!t.worker&&!running(t)&&!['等待确认','多个来源','停止中'].includes(t.status))
const token=t=>t.round||t.turnKey||t.version||t.messages?.findLast(m=>m.role==='user')?.at||t.startedAt||t.title
const latest=t=>t.stream||t.messages?.at(-1)?.text||t.answer||t.current||t.title
const caption=t=>t.messages?.findLast(m=>m.role==='user')?.text||t.current||t.title||'未提供任务正文'
const stamp=t=>[t.project.key,t.id,token(t)].join('/')
export function monitorText(t){
 if(t.stream)return t.stream
 if(t.display==='patch'&&t.patch)return t.patch
 if(t.display==='terminal'&&t.terminal)return t.terminal
 return ''
}
export function projectTools(board,{binding,showSession,prepare,gather}){
 const plan=$('planning'),screen=$('liveDesk'),scope=$('planScope'),ticket=$('ticket')
 let key='',tab='',watch='',mode='',signature='',dragging=false,sending=false
 const roster=()=>board.all().filter(t=>t.project.key===key)
 const name=t=>[board.who(t),t.provider,t.ref||t.number&&'#'+t.number].filter(Boolean).join(' · ')
 const notice=text=>$('planStatus').textContent=text
 const store='office-tickets-v1'
 const rooms=new Map()
 let cards=[]
 try{const value=JSON.parse(localStorage.getItem(store));if(Array.isArray(value))cards=value}catch{}
 function save(){
  try{localStorage.setItem(store,JSON.stringify(cards))}
  catch{notice('浏览器存储不可用，改动只保留到本页关闭。')}
 }
 function reloadCards(){
  try{cards=JSON.parse(localStorage.getItem(store)||'[]');signature='';draw()}catch{}
 }
 window.addEventListener('office-cards',reloadCards)
 window.addEventListener('storage',e=>{if(e.key===store)reloadCards()})
 function projects(t){
  plan.close()
  window.dispatchEvent(new CustomEvent('office-projects',{detail:{key,ref:t?.number?t.id+'/'+t.round:''}}))
 }
 $('projectMore').onclick=()=>projects()
 const mine=()=>cards.filter(c=>c.project===key)
 const targets=()=>[...new Map([...board.projects(),...board.all().map(t=>t.project),...cards.map(c=>({key:c.project,name:c.projectName}))].map(p=>[p.key,p])).values()]
 function create(text,owner=''){
  return {id:crypto.randomUUID(),project:key,projectName:targets().find(p=>p.key===key)?.name,text,owner,lane:0}
 }
 function updateScope(){
  const ps=targets()
  const opts=ps.map(p=>new Option(p.name+(ps.filter(a=>a.name===p.name).length>1?' · '+p.key.slice(0,5):''),p.key))
  if(JSON.stringify(opts.map(o=>[o.text,o.value]))!==JSON.stringify([...scope.options].map(o=>[o.text,o.value])))scope.replaceChildren(...opts)
  scope.value=key
 }
 function open(view,projectKey){
  prepare()
  if(!sending)key=projectKey||board.project()?.key||targets()[0]?.key||''
  updateScope()
  if(!plan.open)plan.showModal()
  switchTab(view)
 }
 function switchTab(view){
  tab=view;signature='';notice('')
  $('planBoard').hidden=view!=='board'
  $('briefRoom').hidden=view!=='meeting'
  $('planTab').setAttribute('aria-pressed',view==='board')
  $('briefTab').setAttribute('aria-pressed',view==='meeting')
  if(view==='meeting')loadRoom()
  refresh()
 }
 $('openPlan').onclick=()=>open('board')
 $('openBrief').onclick=()=>open('meeting')
 $('planTab').onclick=()=>switchTab('board')
 $('briefTab').onclick=()=>switchTab('meeting')
 scope.onchange=()=>{key=scope.value;switchTab(tab)}
 for(const b of document.querySelectorAll('.exitStudio'))b.onclick=()=>b.closest('dialog').close()
 function viewSession(id){
  if(!board.get(id))return notice('该会话已离线')
  plan.close();screen.close();showSession(id)
 }
 // A user-created card belongs to one exact turn. A later turn on the
 // same seat must never resolve it. Only explicit user review closes it.
 function reconcile(){
  let changed=false
  for(const c of cards){
   if(c.lane!==1||c.pending)continue
   const t=board.get(c.owner)
   if(!t||t.project.key!==c.project)continue
   if(c.round!=null&&t.round!==c.round)continue
   if(!t.number){
    const user=t.messages?.findLast(m=>m.role==='user')
    if(!c.bound){
     if(!user||user.text?.trim()!==c.text.trim().slice(0,3000)||user.at<c.sent-2000)continue
     c.bound=user.at;changed=true
    }
    if(user?.at!==c.bound)continue
   }
   const state=t.status
   if(['已完成','已停止','出错'].includes(state)&&!running(t)){
    c.lane=2;c.result=state;changed=true
   }
  }
  if(changed)save()
 }
 function track(c,t){
  if(c.native){
   c={...create('',t.id),nativeKey:stamp(t),lane:3}
   cards.push(c)
  }else c.lane=3
  save();draw()
 }
 function remove(c){
  cards=cards.filter(o=>o!==c);save();draw()
 }
 function draw(){
  if(!plan.open||tab!=='board'||dragging)return
  const team=roster(),items=mine().filter(c=>!c.nativeKey)
  for(const t of team){
   if(items.some(c=>c.owner===t.id&&c.lane>0&&(t.number?c.round===t.round:c.bound&&c.bound===t.messages?.findLast(m=>m.role==='user')?.at)))continue
   if(!running(t)&&!['等待确认','已完成','出错','已停止'].includes(t.status))continue
   const done=mine().find(c=>c.nativeKey===stamp(t))
   items.push({native:true,text:caption(t),owner:t.id,lane:running(t)?1:done?3:2,result:t.status,done})
  }
  const token=JSON.stringify([key,items,team.map(t=>[name(t),t.id,phaseName(t),writable(t)]),board.connected()])
  if(signature===token)return
  signature=token
  const display=c=>c.lane===1&&team.find(t=>t.id===c.owner)?.status==='等待确认'?2:c.lane
  const columns=['待办','进行中','待审批','已完成'].map((label,i)=>{
   const lane=el('div',null,'lane'),head=el('div',label,'laneTitle')
   head.append(el('span',items.filter(c=>display(c)===i).length));lane.append(head)
   return lane
  })
  $('boardSummary').textContent=items.length+' 项任务　·　'+team.length+' 位成员'
  $('addTicket').disabled=!key
  for(const c of items){
   const t=team.find(t=>t.id===c.owner)
   const card=el('article'),actions=el('div',null,'ticketActions')
   const label=t?name(t):c.label|| (c.owner?'已离线':'尚未分配')
   const status=c.lane===0?'待办':c.lane===3?'已验收':c.lane===2?(c.result==='已完成'?'本轮结束':c.result):
    c.native?phaseName(t):c.pending?'正在发送':!t?'会话离线':!t.number&&!c.bound?'等待原会话回执':
    (t.number?t.round!==c.round:t.messages?.findLast(m=>m.role==='user')?.at!==c.bound)?'轮次已变化':phaseName(t)
  const title=el('div',c.text,'ticketText')
   title.title=c.text
   card.append(el('small',label),title,el('small',status,'ticketState'),actions)
   if(!c.lane){
    card.draggable=true
    card.ondragstart=e=>{dragging=true;e.dataTransfer.setData('application/x-office-ticket',c.id);e.dataTransfer.effectAllowed='move'}
    card.ondragend=()=>{dragging=false;draw()}
    actions.append(btn('编辑 / 分配',()=>edit(c)))
   }else{
    if(t)actions.append(btn('会话',()=>viewSession(t.id)),btn('屏幕',()=>watchDesk(t.id)))
    if(t?.number&&c.lane===2)actions.append(btn('代码验收',()=>projects(t)))
    if(c.lane===1&&display(c)===2)actions.append(btn('处理审批',()=>projects()))
    if(c.lane===2)actions.append(btn('验收',()=>track(c,t),'accept'),btn('返工',()=>edit({...create(c.text,c.owner),reworkFor:c.owner})))
    if(c.lane===3)actions.append(btn('撤销验收',()=>{if(c.native)return remove(c.done);c.lane=2;save();draw()}))
    if(!c.native&&!c.pending){
     if(c.lane===1&&(!t||!running(t)))actions.append(btn('手动送审',()=>{c.lane=2;c.result='手动送审';save();draw()}))
     actions.append(btn('移除',()=>{if(confirm('只移除本地卡片，已发送的任务会继续运行。'))remove(c)}))
    }
   }
   columns[display(c)].append(card)
  }
  for(const [i,lane] of columns.entries())if(lane.childElementCount===1)lane.append(el('small',['点击上方新建待办','等待派发','任务结束后在这里验收','验收后在这里归档'][i],'laneEmpty'))
  $('lanes').replaceChildren(...columns)
  $('recipients').replaceChildren(...team.map(t=>{
   const b=btn(name(t),()=>edit(create('',t.id)))
   b.append(el('small',writable(t)?'可分配':running(t)?phaseName(t):'不可派发'))
   b.disabled=!writable(t)
   b.ondragover=e=>{if(writable(t)){e.preventDefault();b.classList.add('over')}}
   b.ondragleave=()=>b.classList.remove('over')
   b.ondrop=e=>{
    e.preventDefault();b.classList.remove('over');dragging=false
    const c=mine().find(c=>c.id===e.dataTransfer.getData('application/x-office-ticket')&&c.lane===0)
    if(c&&writable(t))edit(c,t.id)
   }
   return b
  }))
  if(!team.length)$('recipients').append(el('small','还没有会话。可先建待办，或在工作台新建任务。'))
 }
 let editing,expected
 const owner=$('ticketOwner'),body=$('ticketBody')
 function edit(c,assigned=c.owner){
  editing=c;body.value=c.text
  owner.replaceChildren(new Option('稍后分配',''),...roster().filter(writable).map(t=>new Option(name(t),t.id)))
  owner.value=assigned||''
  if(!owner.value)owner.value=''
  $('deleteTicket').hidden=!cards.includes(c)
  $('ticketTitle').textContent=cards.includes(c)?'任务详情':'新建待办'
  owner.onchange()
  ticket.showModal();body.focus()
 }
 owner.onchange=()=>{
  const t=board.get(owner.value)
  expected=t&&stamp(t)
  $('ticketNote').textContent=t?'确认发送将调用该会话，可能修改项目或消耗额度。':'保存后可拖到空闲员工姓名上分配。'
  $('sendTicket').disabled=!t
 }
 $('addTicket').onclick=()=>edit(create(''))
 $('deleteTicket').onclick=()=>{remove(editing);ticket.close()}
 function write(){
  if(!body.value.trim()){body.focus();return}
  editing.text=body.value.trim();editing.owner=owner.value
  if(!cards.includes(editing))cards.unshift(editing)
  save();ticket.close();draw()
  return editing
 }
 $('saveTicket').onclick=write
 async function dispatch(c,t){
  if(!writable(t)||t.project.key!==key||t.id!==c.owner)throw Error('成员不可用，请重新分配')
  c.sent=Date.now();c.label=name(t);c.round=t.number?t.round+1:null
  c.lane=1;c.pending=true;draw()
  try{
   await board.send(c.reworkFor===t.id&&t.status==='已完成'?'rework':'steer',t.id,c.text)
  }catch(e){c.lane=0;throw e}
  finally{delete c.pending;save();reconcile();draw()}
 }
 $('sendTicket').onclick=async()=>{
  const t=board.get(owner.value)
  if(!writable(t)||stamp(t)!==expected||!board.connected())return $('ticketNote').textContent='会话状态已变化，请重新选择。'
  const c=write()
  if(!c)return
  try{await dispatch(c,t);notice('已提交给 '+name(t)+'，请以会话回执为准。')}
  catch(e){notice('提交失败，已保留待办。'+e.message)}
 }
 // Discussion drafts and replies are held in memory, never broadcast automatically.
 const agenda=$('agenda'),decision=$('decision'),members=$('briefMembers')
 let room
 function loadRoom(){
  if(!rooms.has(key))rooms.set(key,{topic:'',summary:'',members:new Map()})
  room=rooms.get(key)
  agenda.value=room.topic;decision.value=room.summary
  members.replaceChildren()
 }
 agenda.oninput=()=>room.topic=agenda.value
 decision.oninput=()=>room.summary=decision.value
 function chosen(){return roster().filter(t=>room.members.get(t.id)?.selected)}
 function participant(t,m){
  const row=el('article'),line=el('label'),check=el('input'),job=el('textarea')
  check.type='checkbox';check.checked=!!m.selected
  check.onchange=()=>{m.selected=check.checked;drawMeeting()}
  line.append(check,el('strong',name(t)),el('small'))
  job.rows=2;job.maxLength=6000;job.placeholder='单独分工 · 仅发给这位成员'
  job.value=m.job||'';job.oninput=()=>m.job=job.value
  const opinion=el('div',null,'opinion'),use=btn('加入结论',()=>{
   decision.value=(decision.value+'\n'+name(t)+' — '+m.reply).trim().slice(0,4000)
   decision.oninput();decision.focus()
  })
  row.append(line,el('small'),opinion,use,job)
  row.dataset.person=t.id
  members.append(row)
  return row
 }
 function drawMeeting(){
  const team=roster()
  for(const row of [...members.children])if(!team.some(t=>t.id===row.dataset.person))row.remove()
  for(const t of team){
   if(!room.members.has(t.id))room.members.set(t.id,{})
   const m=room.members.get(t.id)
   const row=[...members.children].find(r=>r.dataset.person===t.id)||participant(t,m)
   const [line,note,opinion,use,job]=row.children
   const ready=writable(t)
   line.firstChild.disabled=sending
   line.firstChild.checked=!!m.selected
   line.children[1].textContent=name(t)
   line.lastChild.textContent=ready?'可参与':running(t)?phaseName(t):'不可派发'
   job.disabled=sending||!m.selected||!ready
   if(!sending&&job.value!==(m.job||''))job.value=m.job||''
   if(m.question){
    const history=t.messages||[],index=history.findLastIndex(a=>a.role==='user'&&a.text?.trim()===m.question.slice(0,t.number?6000:3000).trim()&&a.at>=m.at-2000)
    if(index>=0){
     const replies=[]
     for(const msg of history.slice(index+1)){
      if(msg.role==='user')break
      if(msg.role==='assistant'&&msg.text)replies.push(msg.text)
     }
     if(replies.length)m.reply=replies.join('\n')
     if(m.wait)m.note=m.reply?'已收到建议':running(t)?'正在讨论…':'本轮结束，未提供文字建议'
    }
   }
   note.textContent=m.note||''
   opinion.textContent=m.reply||''
   use.hidden=!m.reply
  }
  if(!team.length)members.append(el('small','该项目暂无成员，请先从工作台派发任务。'))
  const n=chosen().length
  $('attendance').textContent='已选 '+n+' / '+team.length
  $('gatherTeam').disabled=!n||sending
  for(const id of ['assignTeam','consultTeam'])$(id).disabled=sending||!n||!board.connected()
  scope.disabled=agenda.disabled=decision.disabled=sending
 }
 $('gatherTeam').onclick=()=>{
  const ids=chosen().map(t=>t.id)
  if(!ids.length)return
  plan.close();gather(ids,scope.selectedOptions[0].textContent)
 }
 async function sendTeam(consult){
  if(sending)return
  const team=chosen(),topic=room.topic.trim(),summary=room.summary.trim()
  if(team.length<2&&consult)return notice('至少选择两位空闲成员进行讨论。')
  if(!team.length||team.some(t=>!writable(t)))return notice('请取消选择忙碌或不可写的会话。')
  if(!topic){agenda.focus();return notice('请先填写共同议题。')}
  const batch=team.map(t=>{
   const m=room.members.get(t.id),job=m.job?.trim()
   const text=consult?'项目讨论，请只回复建议，不执行命令、不改动文件。请简述需求、推荐分工和验收条件。\n'+topic+(summary?'\n供讨论的会议结论\n'+summary:''):
    '项目议题\n'+topic+(summary?'\n会议结论\n'+summary:'')+'\n你的任务\n'+job
   return {t,m,text,job}
  })
  if(!consult&&batch.some(x=>!x.job))return notice('请给每位选中成员填写单独分工。')
  if(consult&&batch.some(({text,t})=>text.length>(t.number?6000:3000)))return notice('议题与结论过长，无法可靠匹配回复。请缩短后重试。')
  const action=consult?'征求建议':'派发执行任务'
  if(!confirm(action+' · '+scope.selectedOptions[0].textContent+'\n'+batch.map(({t,job})=>name(t)+(consult?'':' — '+job.slice(0,60))).join('\n')+'\n将调用 '+team.length+' 条真实会话，可能消耗额度或修改文件。'))return
  sending=true;drawMeeting();notice('正在逐一提交…')
  let success=0
  await Promise.all(batch.map(async({t,m,text})=>{
   try{
    const now=board.get(t.id)
    if(!writable(now)||stamp(t)!==stamp(now))throw Error('会话状态已变化')
    m.note='提交中…'
    if(consult){
     Object.assign(m,{question:text,reply:'',at:Date.now(),wait:true})
     await board.send('steer',t.id,text)
     m.note='已提交，等待原会话回复'
    }else{
     const card=create(text,t.id)
     cards.unshift(card)
     await dispatch(card,t)
     Object.assign(m,{selected:false,job:'',note:'分工已提交 · 查看任务看板',wait:false})
    }
    success++
   }catch(e){m.wait=false;m.note='未提交 · '+e.message}
  }))
  sending=false
  notice(action+' · 已提交 '+success+' / '+team.length+'，提交不代表执行成功。')
  drawMeeting()
 }
 $('consultTeam').onclick=()=>sendTeam(true)
 $('assignTeam').onclick=()=>sendTeam(false)
 const code=$('liveText'),photo=$('livePhoto'),img=photo.firstChild,frame=screen.querySelector('iframe')
 function watchDesk(id){
  if(!board.get(id))return
  prepare();watch=id;mode='auto'
  screen.showModal();display()
 }
 $('watchDesk').onclick=()=>watchDesk(board.selected())
 $('jumpSession').onclick=()=>viewSession(watch)
 screen.onclose=()=>{watch='';frame.removeAttribute('src');img.removeAttribute('src');code.textContent='';photo.classList.remove('zoom')}
 for(const b of screen.querySelectorAll('[data-mode]'))b.onclick=()=>{mode=b.dataset.mode;display()}
 $('reloadPreview').onclick=()=>{if(frame.hasAttribute('src'))frame.src=frame.src}
 img.onclick=()=>photo.classList.toggle('zoom')
 function display(){
  const t=board.get(watch)
  const ws=t&&board.workspace(t.project.key)
  const page=t&&binding(t.project.key)
  const shared=ws?.source
  const picture=t?.image||ws?.image
  const stream=t&&monitorText(t)
  const show=mode==='auto'&&t?.image&&!stream&&(!t.image.stamp||t.image.stamp>=(t.messages?.at(-1)?.at||0))?'image':mode
  const showImage=show==='image'&&!!picture,web=show==='web'&&!!page
  $('screenName').textContent=t?name(t)+' / '+t.project.name:'会话已离线'
  $('screenPhase').textContent=t?board.connected()?phaseName(t):'服务离线':''
  $('jumpSession').disabled=!t
  for(const b of screen.querySelectorAll('[data-mode]'))b.setAttribute('aria-pressed',b.dataset.mode===mode)
  frame.hidden=!web;photo.hidden=!showImage;code.hidden=!!(web||showImage)
  $('reloadPreview').hidden=!web
  if(web&&frame.getAttribute('src')!==page)frame.src=page
  if(!web&&frame.hasAttribute('src'))frame.removeAttribute('src')
  if(showImage&&img.getAttribute('src')!==picture.url){photo.classList.remove('zoom');img.src=picture.url}
  if(!showImage)img.removeAttribute('src')
  let label='会话输出',text=''
  if(!t)text='该会话已离线，请返回工作台。'
  else if(show==='web'){
   label='项目共享 · '+(page?new URL(page).host:'未绑定')
   text='按 I 在项目成果中绑定本机网页，或在主项目导出 play/index.html。'
  }else if(show==='image'){
   label=t.image?'会话图片':'项目共享 · 图片'
   text='暂无可预览的图片'
  }else if(show==='terminal'){
   text=t.terminal||t.log||'当前连接未提供命令输出。'
   label=t.terminal?'会话终端':'会话日志'
  }else if(show==='patch'){
   text=t.patch||shared?.body||t.diff||'尚未收到代码改动。'
   label=t.patch?'会话补丁':'项目共享 · '+(shared?.name||'Git 改动')
  }else{
   text=stream||latest(t)||t.log||'该会话仅提供状态。'
   if(stream&&!t.stream)label=t.display==='patch'?'会话补丁':'会话终端'
  }
  $('displayInfo').textContent=label+'　·　'+(t?.updatedAt?new Date(t.updatedAt).toLocaleTimeString():'按可用事件刷新')
  if(code.textContent!==text){
   const follow=code.scrollHeight-code.scrollTop-code.clientHeight<55||code.dataset.view!==watch+mode
   code.dataset.view=watch+mode
   code.textContent=text
   if(follow)code.scrollTop=code.scrollHeight
  }
 }
 function refresh(){
  reconcile()
  if(plan.open){
   updateScope()
   if(tab==='board')draw()
   else drawMeeting()
  }
  if(screen.open)display()
 }
 function reviewedCard(t){
  return cards.find(c=>c.project===t.project.key&&c.owner===t.id&&c.lane>0&&
   (c.nativeKey?c.nativeKey===stamp(t):t.number?c.round===t.round:c.bound&&c.bound===t.messages?.findLast(m=>m.role==='user')?.at))
 }
 function reviewDelivery(t,accepted){
  const existing=reviewedCard(t)
  if(existing){
   if(!accepted&&existing.nativeKey)cards=cards.filter(c=>c!==existing)
   else existing.lane=accepted?3:2
  }else if(accepted)cards.push({id:crypto.randomUUID(),owner:t.id,project:t.project.key,projectName:t.project.name,nativeKey:stamp(t),lane:3})
  save();draw()
 }
 return {open,refresh,watchDesk,reviewDelivery,accepted:t=>reviewedCard(t)?.lane===3,rework(t,text){
  key=t.project.key
  edit({...create(text,t.id),reworkFor:t.id})
 }}
}

// Rain in facade coordinates. Stationary beads, running drops and far streaks
// have distinct scales, so the glass stays fixed as the viewer moves.
function wetWindow(scene){
 const glass=new T.Mesh(new T.PlaneGeometry(50,3.35),new T.ShaderMaterial({
  transparent:true,depthWrite:false,
  uniforms:{clock:{value:0},amount:{value:0},detail:{value:1}},
  vertexShader:`varying vec2 pane;
   void main(){pane=position.xy;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
  fragmentShader:`varying vec2 pane;
   uniform float clock,amount,detail;
   float hash(vec2 p){vec3 p3=fract(p.xyx*vec3(.1031,.1030,.0973));p3+=dot(p3,p3.yzx+33.33);return fract((p3.x+p3.y)*p3.z);}
   vec2 drop(vec2 p,float t){
    vec2 cell=floor(p);float k=hash(cell);
    vec2 q=fract(p)-.5;
    float a=fract(t*(.28+k*.66)+k*14.);
    q.x+=.72*(hash(cell+3.)-.5)+.023*sin(18.*p.y+k);
    q.y+=.74*(a*a-.5);
    q.y*=2.4;
    float shape=length(q);
    float edge=1.-smoothstep(.066,.105,shape);
    float shine=1.-smoothstep(.01,.049,length(q+vec2(.028,.044)));
    float trail=(1.-smoothstep(.0,.028,abs(q.x)))*smoothstep(.02,.12,q.y)*(1.-smoothstep(.12,.68,q.y));
    return vec2(edge*.45+trail*.16,shine+.21*trail)*smoothstep(.0,.17,a)*(1.-smoothstep(.69,1.,a));
   }
   void main(){
    float dist=distance(cameraPosition,vec3(pane.x,pane.y+1.8,-20.97));
    vec2 streak=pane*vec2(11.,2.4);
    streak+=vec2(-pane.y*.25,clock*9.);
    float line=(1.-smoothstep(.0,.025,abs(fract(streak.x)-.5)))*(1.-smoothstep(.0,.36,abs(fract(streak.y)-.5)))*step(.52,hash(floor(streak)));
    vec2 wet=vec2(0.);
    if(dist<12.){
     wet=drop(pane*vec2(13.,5.8),clock*.57);
     if(detail>.5&&dist<6.)wet+=drop(pane*vec2(31.,13.3),clock*.12);
     wet*=1.-smoothstep(3.,12.,dist);
    }
    float white=wet.y+.27*line;
    gl_FragColor=vec4(mix(vec3(.08,.17,.22),vec3(.90,.96,1.),smoothstep(.01,.21,white)),amount*min(.78,white+wet.x));
   }`
 }))
 glass.name='Rain / north glass'
 glass.position.set(0,1.8,-20.97);glass.visible=false;glass.renderOrder=3
 scene.add(glass)
 return (t,amount,detail)=>{
  glass.visible=amount>.005
  const u=glass.material.uniforms
  u.clock.value=t;u.amount.value=amount;u.detail.value=detail
 }
}

// One audio context shared with existing action effects. Short samples use the
// source position at impact. The listener follows either camera.
function soundscape(audio){
 let ctx,buffer,bus,traffic=[],rain=[],next=0,distance=0,steps=0
 const forward=new T.Vector3(),up=new T.Vector3()
 function source(x,y,z,hz,level,ref,life,filter='lowpass'){
  const n=ctx.createBufferSource(),f=ctx.createBiquadFilter(),g=ctx.createGain(),p=ctx.createPanner()
  n.buffer=buffer;n.loop=!life;n.playbackRate.value=.76+.42*Math.random()
  f.type=filter;f.frequency.value=hz;f.Q.value=.55
  p.panningModel='equalpower';p.distanceModel='inverse';p.refDistance=ref;p.rolloffFactor=1.28
  p.setPosition(x,y,z)
  n.connect(f).connect(g).connect(p).connect(bus)
  const now=ctx.currentTime
  if(life){
   g.gain.setValueAtTime(.00001,now)
   g.gain.linearRampToValueAtTime(level,now+.003)
   g.gain.exponentialRampToValueAtTime(.00001,now+life)
   n.onended=()=>{n.disconnect();f.disconnect();g.disconnect();p.disconnect()}

  }else g.gain.value=level
  n.start(now,Math.random()*.38)
  if(life)n.stop(now+life)
  return {g:g.gain,p,f}
 }
 function start(e){
  if(!e.isTrusted)return
  if(ctx){if(ctx.state==='suspended')ctx.resume();return}
  const {sound,noise}=audio()
  if(!sound)return
  ctx=sound;buffer=noise;bus=ctx.createGain();bus.gain.value=0;bus.connect(ctx.destination)
  for(const x of [-15,0,15]){
   source(x,3.2,0,260,.12,4)
   traffic.push(source(x,1,-26,400,0,7))
   rain.push(source(x,1.6,-21,1900,0,3,0,'bandpass'))
  }
 }
 for(const type of ['keydown','pointerdown'])window.addEventListener(type,start,true)
 document.addEventListener('visibilitychange',()=>{if(ctx&&document.hidden)bus.gain.setTargetAtTime(0,ctx.currentTime,.035)})
 function foot(x,z,k,fast){
  source(x,.07,z,k%2?189:152,fast?.94:.69,1.6,.16)
  source(x,.08,z,k%2?1260:960,.14,1.22,.094,'bandpass')
 }
 return (t,cam,amount,people,travel,volume,quality)=>{
  if(!ctx||ctx.state!=='running'||document.hidden)return
  const pos=cam.position,l=ctx.listener
  cam.getWorldDirection(forward);up.set(0,1,0).applyQuaternion(cam.quaternion)
  l.setPosition(pos.x,pos.y,pos.z);l.setOrientation(forward.x,forward.y,forward.z,up.x,up.y,up.z)
  if(travel<.45)distance+=travel
  if(t>=next){
   next=t+.08
   bus.gain.setTargetAtTime(volume,ctx.currentTime,.05)
   for(const [i,n] of traffic.entries()){
    const x=((t*7.3+i*18)%54)-27
    n.p.setPosition(x,1,-26)
    const passing=Math.exp(-((x-pos.x)**2)/42)
    n.f.frequency.setTargetAtTime(310+260*passing,ctx.currentTime,.08)
    n.g.setTargetAtTime((.15+.05*Math.sin(i+1.3*t))*Math.min(1,(27-Math.abs(x))/6),ctx.currentTime,.15)
    rain[i].g.setTargetAtTime(.085*amount,ctx.currentTime,.1)
   }
  }
  if(!volume)return
  if(distance>.72){distance%=.72;foot(pos.x,pos.z,steps++,travel>.14)}
  let budget=[2,5,8][quality]
  for(const entry of people){
   const {actor,m,d}=entry,a=actor.position
   if(!d||pos.distanceToSquared(a)>[25,56,100][quality])continue
   const pose=actor.userData.deskPose
   const key=actor.visible&&pos.distanceToSquared(a)<36?d.lastStrike:Math.floor((pose?.clock||0)*7.8)
   if(key!=null&&entry.lastKey!==key&&pose?.drive>.23&&key%23<18&&(!m||m.phase==='work')&&budget>0){
    source(d.x+(key%2?.13:-.13),.84,d.z,2400+(key%5)*370,.107,1.05,.052,'bandpass')
    source(d.x,.81,d.z,580,.21,1.05,.074)
    budget--
   }
   entry.lastKey=key
   if(entry.x!=null){
    const stride=Math.hypot(a.x-entry.x,a.z-entry.z)
    if(stride<.4)entry.travel=(entry.travel||0)+stride
    if(entry.travel>.68&&budget>0){foot(a.x,a.z,steps++,m?.speed>2.5);entry.travel=0;budget--}
   }
   entry.x=a.x;entry.z=a.z
  }
 }
}

// Cache local planes at release, not once per shard per animation frame.
// Navigation boxes include player clearance. Remove that padding for debris.
function nearBodies(p,desks,limits,radius){
 const tops=desks.filter(d=>d.pod.active&&Math.abs(d.x-p.x)<radius+1.2&&Math.abs(d.z-p.z)<radius+.6)
 const walls=limits.filter(([x,z,w,d,h])=>h>1.6&&Math.abs(p.x-x)<w+radius&&Math.abs(p.z-z)<d+radius)
 return {tops,walls}
}
function dropBody(o,v,near,dt,r){
 const p=o.position
 for(let left=dt;left>0;left-=1/90){
  const h=Math.min(left,1/90),old=p.y
  v.y-=9.81*h;p.addScaledVector(v,h)
  for(const [x,z,w,d,height] of near.walls){
   if(p.y>height)continue
   const dx=p.x-x,dz=p.z-z,sx=w-.24+r-Math.abs(dx),sz=d-.24+r-Math.abs(dz)
   if(sx<=0||sz<=0)continue
   if(sx<sz){p.x+=Math.sign(dx)*sx;v.x*=-.36}
   else {p.z+=Math.sign(dz)*sz;v.z*=-.36}
  }
  if(p.z< -20.97+r){p.z=-20.97+r;v.z=Math.abs(v.z)*.32}
  const table=old>=.787+r&&near.tops.some(d=>Math.abs(d.x-p.x)<1.17&&Math.abs(d.z-p.z)<.55)
  const y=r+(table?.788:0)
  if(p.y<=y&&v.y<0){
   p.y=y;v.y=Math.abs(v.y)>.37?-v.y*.34:0
   const friction=Math.exp(-h*8)
   v.x*=friction;v.z*=friction
  }
  o.rotateX(h*v.z/(r*3));o.rotateZ(-h*v.x/(r*3))
 }
}

function deskObjects({scene,limits,desks,chair,say,board}){
 const seats=new Map(),props=new Map()
 const sphere=new T.SphereGeometry(1,18,12),rim=new T.TorusGeometry(.041,.006,8,32)
 const brass=new T.MeshStandardMaterial({color:0xd6a55c,roughness:.31,metalness:.48})
 const jade=new T.MeshStandardMaterial({color:0x42746c,roughness:.22})
 const china=new T.MeshStandardMaterial({color:0xf0e2ca,roughness:.32})
 const red=new T.MeshStandardMaterial({color:0xc85732,roughness:.53})
 const tile=new T.BoxGeometry(),ink=new T.MeshStandardMaterial({color:0x20292e,roughness:.34})
 const lamps=[0x70deb6,0x8acbfd,0xffac66].map(color=>new T.MeshBasicMaterial({color}))
 function kit({id,style}){
  if(style.prop!=='auto')return style.prop
  const t=board.get(id)
  if(t?.status==='等待确认'||t?.status==='出错')return 'alert'
  if(t?.display==='image'||t?.behavior==='image'||t?.image&&!t.busy)return 'palette'
  if(t?.display==='terminal'||t?.terminal||t?.patch||['test','code','terminal'].includes(t?.behavior))return 'console'
  return 'journal'
 }
 function build(kind){
  const group=new T.Group()
  function part(geo,mat,x,y,z,a=1,b=a,c=a){
   const o=new T.Mesh(geo,mat)
   o.position.set(x,y,z);o.scale.set(a,b,c);group.add(o)
   return o
  }
  if(kind==='palette'){
   for(let i=0;i<4;i++){
    const a=.36*i-.54
    part(tile,[red,jade,brass,china][i],.057*Math.sin(a),-.043+i*.006,.002,.038,.005,.124).rotation.y=a
   }
   part(sphere,brass,0,-.02,-.045,.007)
  }else if(kind==='console'||kind==='alert'){
   part(tile,ink,0,-.042,0,.131,.012,.08)
   part(tile,ink,0,-.007,-.009,.124,.07,.018).rotation.x=-.19
   for(let i=0;i<10;i++){
    const h=kind==='alert'?.03:.014+.024*(.5+.5*Math.sin(i*1.6))
    part(tile,lamps[kind==='alert'?2:i%2],-.045+i*.01,-.027+h/2,.003,.006,h,.003).rotation.x=-.19
   }
   for(let k=-1;k<2;k++)part(sphere,brass,k*.035,-.035,.024,.006,.005,.006)
  }else if(kind==='journal'){
   part(tile,jade,0,-.038,0,.102,.022,.147)
   part(tile,china,.002,-.037,0,.1,.016,.146)
   part(tile,ink,.021,-.023,0,.009,.009,.126).rotation.y=.24
   part(sphere,brass,.033,-.022,.05,.005)
  }else if(kind==='orbit'){
   part(sphere,brass,0,0,0,.021)
   for(const a of [-1,1])part(rim,a>0?jade:brass,0,0,0).rotation.y=.89*a
  }else if(kind==='bird'){
   part(sphere,china,0,-.01,0,.046,.036,.036)
   part(sphere,china,.02,.016,0,.026)
   part(sphere,red,.048,.014,0,.013,.006,.008)
   for(const k of [-1,1]){
    part(sphere,jade,.03,.025,k*.023,.003)
    part(sphere,red,-.013,-.01,k*.031,.027,.014,.01).rotation.z=-.32
   }
  }else{
   part(sphere,jade,0,0,0,.047)
   part(rim,brass,0,0,0,1.12).rotation.x=.96
   part(rim,china,0,0,0,1.28).rotation.y=.51
  }
  group.name='Desk / '+kind;scene.add(group)
  return group
 }
 const home=p=>{p.o.position.copy(p.origin);p.o.rotation.set(0,p.sign===1?0:Math.PI,0);p.v=null}
 function sync(team){
  for(const [id,p] of props)if(!team.some(e=>e.id===id&&e.d===p.d&&kit(e)===p.kind)){
   p.o.removeFromParent();props.delete(id)
  }
  for(const {id,d,style} of team){
   if(!d||props.has(id)||style.prop==='none')continue
   const sign=d.reverse?-1:1,kind=kit({id,style})
   const p={d,kind,sign,o:build(kind),origin:new T.Vector3(d.x-.625*sign,.836,d.z+.315*sign)}
   home(p);props.set(id,p)
  }
 }
 function toss(p,dir){
  if(p.v)return home(p)
  p.v=dir.clone().multiplyScalar(1.24);p.v.y=.93
  p.age=0;p.near=nearBodies(p.o.position,desks,limits,3.5)
 }
 function nudge(d){
  const seat=d.real?chair:d.chair
  seats.set(d,{v:1.64,age:0,seat})
 }
 function push(cam){
  const ray=cam.getWorldDirection(new T.Vector3()),a=cam.position
  let best=Infinity,action=null
  function consider(b,fn,limit){
   const v=b.clone().sub(a),dist=v.length(),dot=v.normalize().dot(ray)
   if(dist>2.5||dot<limit||dist+7*(1-dot)>=best)return
   best=dist+7*(1-dot);action=fn
  }
  for(const p of props.values())consider(p.o.position,()=>{say(p.v?'摆件已归位':'轻推摆件');toss(p,new T.Vector3(ray.x*.35,0,p.sign))},.947)
  for(const d of desks){
   if(!d.pod.active||d.occupant||d.real||seats.has(d))continue
   consider(new T.Vector3(d.x,.69,d.z+(d.reverse?-.8:.8)),()=>{nudge(d);say('推开空椅')},.89)
  }
  if(action)action()
  else say('对准空椅或桌面摆件，按 Q 轻推')
 }
 function shock(q){
  for(const p of props.values())if(!p.v&&p.o.position.distanceTo(q)<3)toss(p,p.o.position.clone().sub(q).normalize())
 }
 function tick(dt,cam,quality){
  for(const p of props.values()){
   p.o.visible=p.o.position.distanceToSquared(cam.position)<[49,144,324][quality]
   if(!p.v)continue
   if((p.age+=dt)>12)home(p)
   else if(p.v.lengthSq()>.0001)dropBody(p.o,p.v,p.near,dt,.047)
  }
  for(const [d,r] of seats){
   r.age+=dt
   let z=r.seat.position.z*(d.reverse?-1:1)
   if(d.occupant||!d.pod.active){seats.delete(d);r.seat.position.z=0;continue}
   r.v*=Math.exp(-dt*3.7)
   if(r.age>2)r.v-=dt*5.1*z
   z=Math.min(.44,z+r.v*dt)
   if(z<.002&&r.age>2){seats.delete(d);z=0}
   r.seat.position.z=z*(d.reverse?-1:1)
  }
  for(const d of desks)if(d.chairLimit)d.chairLimit[1]=d.z+(d.reverse?-.8:.8)+d.chair.position.z
 }
 return {sync,shock,push,tick}
}

function workload(tasks){
 const groups=new Map()
 let busy=0,blocked=0,done=0
 for(const t of tasks){
  const {key,name}=t.project
  if(!groups.has(key))groups.set(key,{name,key,total:0,busy:0,done:0,blocked:0})
  const row=groups.get(key)
  row.total++
  if(['等待确认','出错','多个来源'].includes(t.status)){row.blocked++;blocked++}
  else if(running(t)){row.busy++;busy++}
  else if(t.status==='已完成'){row.done++;done++}
 }
 return {total:tasks.length,busy,blocked,done,rows:[...groups.values()].sort((a,b)=>b.busy-a.busy||b.total-a.total)}
}
function paintWall(screen,data,called,page){
 const g=screen.map.image.getContext('2d')
 const ink='#f6f3e9',muted='#a7b5af',green='#ade6ce',alert='#f5b87c'
 function text(s,x,y,size,tone=ink,bold=500,width=1480){
  g.fillStyle=tone;g.font=bold+' '+size+'px Manrope, "Microsoft YaHei", sans-serif'
  g.fillText(s,x,y,width)
 }
 g.fillStyle='#182621';g.fillRect(0,0,1600,800)
 text('项目进度',66,99,57,ink,650)
 text('OPERATIONS    /    '+String(page+1).padStart(2,'0'),1201,92,30,green)
 ;[['会话',data.total],['工作中',data.busy],['需处理',data.blocked],['本轮完成',data.done]].forEach(([label,num],i)=>{
  const x=66+i*382
  text(num,x,222,78,[ink,green,alert,ink][i],600)
  text(label,x+g.measureText(String(num)).width+18,219,29,muted)
 })
 if(!data.rows.length)text('等待本机项目接入',68,440,40,muted)
 data.rows.slice(page*5,page*5+5).forEach((r,i)=>{
  const y=276+i*84
  g.fillStyle='#3b4944';g.fillRect(68,y,1464,2)
  text(r.name,68,y+54,35,ink,600,545)
  let x=660
  for(const [n,c] of [[r.busy,green],[r.blocked,alert],[r.done,ink],[r.total-r.busy-r.blocked-r.done,'#485650']]){
   const w=n/r.total*491
   g.fillStyle=c;g.fillRect(x,y+33,w,15);x+=w
  }
  text(r.busy+' 工作中    '+r.done+' / '+r.total+' 完成',1200,y+53,28,muted,500,337)
 })
 g.fillStyle='#2a3d36';g.fillRect(0,708,1600,92)
 text('E    打开进度墙',66,767,31,green,600)
 text(called?'全员会议进行中':'工时与用量     /     项目会议     /     召集全员',885,767,29,ink,500,633)
 screen.map.needsUpdate=true
}

export function officeWorld(api){
 const {scene,board,screen,toolsUI,managerUI,meeting,toggle}=api
 const windowFX=wetWindow(scene),mix=soundscape(api.audio),objects=deskObjects(api)
 const dlg=el('dialog',null,'studioDialog floorCard'),bar=el('div',null,'studioBar')
 const title=el('strong'),body=el('div',null,'floorBody')
 const close=btn('×',()=>dlg.close())
 close.setAttribute('aria-label','关闭面板')
 bar.append(title,close);dlg.append(bar,body);document.body.append(dlg)
 function open(text,type){
  api.prepare();dlg.dataset.mode=type;dlg.setAttribute('aria-label',text)
  title.textContent=text;body.replaceChildren();dlg.showModal()
 }
 function field(label,control){
  const row=el('label',null,'floorField')
  row.append(el('span',label),control);return row
 }
 function selector(options,value){
  const select=el('select')
  for(const [v,name] of options)select.add(new Option(name,v))
  select.value=value;return select
 }
 const offset=new Date().getTimezoneOffset()*60000
 const modes=[['auto','自动 · 本机时间'],['manhattan','曼哈顿 · 实况天气'],['sun','晴朗'],['rain','下雨']]
 let mode=localStorage.officeSky||'auto',volume=Number(localStorage.officeAmbience??42)/100
 let rain=mode==='rain'?1:0,team=[],page=0,nextPage=0,stamp='',shownPage=-1,nextStats=0
 const weatherInfo=el('small')
 let forecast,refreshAt=0,fetching=false,cloud=0
 function reportWeather(){
  const live=mode==='manhattan'
  weatherInfo.textContent=live?(forecast?
   '曼哈顿 · '+forecast.temp+' °C　云量 '+forecast.cloud+'%　降水 '+forecast.mm+' mm　'+new Date(forecast.at).toLocaleTimeString()+' 更新':
   fetching?'正在查询曼哈顿天气…':'天气暂不可用，使用本机时段模拟。'):'自动天气按本机时段模拟。'
  weatherInfo.append('　实况模式每 15 分钟由本机服务查询固定的曼哈顿坐标，无需设备定位。天气数据来自 ')
  const credit=el('a','Open-Meteo')
  credit.href='https://open-meteo.com/';credit.target='_blank';credit.rel='noreferrer'
  weatherInfo.append(credit)
 }
 async function queryWeather(){
  if(fetching||document.hidden||mode!=='manhattan'||Date.now()<refreshAt)return
  fetching=true;reportWeather()
  try{
   const response=await fetch('/weather/manhattan')
   if(!response.ok)throw Error()
   forecast=await response.json();refreshAt=forecast.at+900000
  }catch{forecast=null;refreshAt=Date.now()+120000}
  finally{fetching=false;reportWeather()}
 }
 $('atmosphere').onclick=()=>{
  open('天气与声场','weather')
  const sky=selector(modes,mode),level=el('input'),output=el('output')
  sky.onchange=()=>{localStorage.officeSky=mode=sky.value;reportWeather();queryWeather()}
  reportWeather()
  level.type='range';level.min=0;level.max=100;level.value=Math.round(volume*100)
  level.oninput=()=>{localStorage.officeAmbience=level.value;volume=Number(level.value)/100;output.textContent=level.value+'%'}
  level.oninput()
  const audio=el('div',null,'mixLine');audio.append(level,output)
  const label=field('环境音量',audio)
  body.append(field('窗外天气',sky),label,weatherInfo)
 }
 const wardrobe=[['','原有服装'],['#25475a','深海蓝'],['#59674c','橄榄绿'],['#823f3b','砖红'],['#b69d81','沙岩'],['#302e33','墨黑'],['#e8ded0','暖白']]
 const hairColors=[['','原有发色'],['#191717','乌黑'],['#633e2e','栗棕'],['#967856','浅茶'],['#827f7c','银灰']]
 const props=[['auto','跟随任务 · 工作设备'],['orbit','黄铜双环'],['bird','陶瓷小鸟'],['sphere','青瓷星球'],['none','不放摆件']]
 const pref=id=>'office-staff:'+id
 function settings(id){
  let s
  try{s=JSON.parse(localStorage.getItem(pref(id)))}catch{}
  const valid=(list,v)=>list.some(([key])=>key===v)?v:list[0][0]
  return {name:typeof s?.name==='string'?s.name.slice(0,16):'',color:valid(wardrobe,s?.color),cut:['1','2'].includes(s?.cut)?s.cut:'0',
   hair:valid(hairColors,s?.hair),frames:s?.frames,prop:valid(props,s?.prop)}
 }
 function dress(entry,style){
  entry.style=style;entry.actor.userData.style(style)
  api.rename(entry,style.name||entry.name)
 }
 function sync(){
  let changed=false
  const people=api.people()
  team=people.map(e=>{
   const current=team.find(n=>n.actor===e.actor&&n.id===e.id)
   if(current){current.d=e.d;return current}
   dress(e,settings(e.id));changed=true
   return e
  })
  objects.sync(team)
  if(changed)board.redraw()
  stats()
 }
 $('customStaff').onclick=()=>{
  sync();open('员工与摆件','staff')
  if(!team.length){body.append(el('p','还没有员工。接入本机会话后，可在这里设置每位员工的外观。'));return}
  const list=selector(team.map(e=>[e.id,(e.style.name||e.name)+'   /   '+(board.get(e.id)?.project.name||'')]),team[0].id)
  const form=el('div',null,'floorForm')
  body.append(field('员工',list),form)
  function show(){
   const entry=team.find(e=>e.id===list.value)
   if(!entry){form.replaceChildren(el('p','会话已离开，请重新打开。'));return}
   const s=entry.style,name=el('input')
   name.value=s.name;name.placeholder=entry.name;name.maxLength=16
   const color=selector(wardrobe,s.color),cut=selector([['0','款式一'],['1','款式二'],['2','款式三']],s.cut)
   const hair=selector(hairColors,s.hair),frames=selector([['auto','跟随原造型'],['on','细框眼镜'],['off','无眼镜']],s.frames||'auto')
   const prop=selector(props,s.prop)
   cut.disabled=!color.value;color.onchange=()=>{cut.disabled=!color.value}
   const actions=el('div',null,'floorActions')
   function save(reset){
    if(!team.includes(entry))return show()
    if(reset)localStorage.removeItem(pref(entry.id))
    else localStorage.setItem(pref(entry.id),JSON.stringify({name:name.value.trim(),color:color.value,cut:cut.value,hair:hair.value,frames:frames.value,prop:prop.value}))
    dress(entry,settings(entry.id));objects.sync(team);board.redraw()
    dlg.close();api.say(reset?'已恢复默认造型':'已保存员工造型')
   }
   actions.append(btn('恢复默认',()=>save(true)),btn('保存造型',()=>save(false),'ink'))
   form.replaceChildren(field('显示名',name),field('衣服颜色',color),field('衣服版型',cut),field('发色',hair),field('眼镜',frames),field('工位摆件',prop),
    el('small','保存在当前浏览器，随会话换座。空手对准摆件或空椅按 Q 轻推。'),actions)
  }
  list.onchange=show;show()
 }

 function jump(fn){return ()=>{dlg.close();fn()}}
 function dashboard(){
  open('项目进度墙','wall')
  stats(true)
 }
 function stats(force=false){
  const data=workload(board.all()),called=meeting()
  const signature=JSON.stringify([data,called])
  if(page*5>=data.rows.length)page=0
  const update=force||signature!==stamp
  if(!update&&page===shownPage)return
  stamp=signature;shownPage=page
  paintWall(screen,data,called,page)
  if(!update||!dlg.open||dlg.dataset.mode!=='wall')return
  const totals=el('div',null,'floorMetrics')
  for(const [label,value] of [['本机会话',data.total],['工作中',data.busy],['需处理',data.blocked],['本轮完成',data.done]]){
   const metric=el('div');metric.append(el('small',label),el('strong',value));totals.append(metric)
  }
  const actions=el('div',null,'floorActions')
  actions.append(btn('工时与用量',jump(()=>managerUI.open('usage'))),btn('待处理',jump(()=>managerUI.open('issues'))),
   btn('交付记录',jump(()=>managerUI.open('deliveries'))),btn(called?'结束会议':'召集全员',jump(toggle),'ink'))
  const rows=el('div',null,'floorRows')
  for(const r of data.rows){
   const row=el('div',null,'wallRow'),project=el('div')
   project.append(el('strong',r.name),el('small',r.total+' 个会话　'+r.busy+' 工作中　'+r.blocked+' 需处理　'+r.done+' 本轮完成'))
   row.append(project,btn('看板',jump(()=>toolsUI.open('board',r.key))),btn('项目会议',jump(()=>toolsUI.open('meeting',r.key))))
   rows.append(row)
  }
  if(!data.total)rows.append(el('p','还没有接入的项目'))
  const top=body.scrollTop
  body.replaceChildren(totals,actions,rows,el('small','按会话当前状态统计。每个项目的任务进度与验收记录可在看板中查看。'))
  body.scrollTop=top
 }
 $('showWall').onclick=dashboard
 function tick(t,dt,cam,quality,travel){
  // Simulated weather, stable during each local two-hour interval.
  const slot=Math.floor((Date.now()-offset)/7200000)
  const live=mode==='manhattan'&&forecast
  if(mode==='manhattan'&&t>nextStats)queryWeather()
  const wet=live?(live.mm>0?Math.min(1,.34+live.mm*.66):0):
   Number(mode==='rain'||(mode==='auto'||mode==='manhattan')&&Math.sin(slot*57.43)>.72)
  rain=T.MathUtils.damp(rain,wet,1.32,dt)
  cloud=T.MathUtils.damp(cloud,live?live.cloud/100:0,.72,dt)
  api.weather(rain,cloud)
  windowFX(t,rain,quality)
  mix(t,cam,rain,team,travel,volume,quality)
  objects.tick(dt,cam,quality)
  if(t>nextStats){
   if(t>nextPage){page=(page+1)%Math.max(1,Math.ceil(new Set(board.all().map(t=>t.project.key)).size/5));nextPage=t+9}
   stats();nextStats=t+1
  }
 }
 return {sync,tick,dashboard,push:objects.push,shock:objects.shock}
}
