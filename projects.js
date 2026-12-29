const node=(tag,text='',cls='')=>{
 const n=document.createElement(tag)
 n.textContent=text
 if(cls)n.className=cls
 return n
}
function group(cls,...children){
 const g=node('div','',cls)
 g.append(...children);return g
}
const line=(...c)=>group('prLine',...c)
const label=(text,input)=>{const n=node('label',text);n.append(input);return n}
const money=n=>n==null?'未上报':'$'+n.toFixed(4)
const time=at=>new Date(at).toLocaleString('zh-CN')
const store='office-tickets-v1'
function cards(){return JSON.parse(localStorage.getItem(store)||'[]')}
function save(rows){
 localStorage.setItem(store,JSON.stringify(rows))
 window.dispatchEvent(new Event('office-cards'))
}
function select(items,value){
 const n=node('select')
 n.append(...items.map(([id,label])=>new Option(label,id)))
 if(value&&items.some(([id])=>id===value))n.value=value
 return n
}
function metric(label,value){return group('prMetric',node('small',label),node('strong',value))}
function input(id,placeholder,tag='input'){
 const n=node(tag);n.id=id;n.placeholder=placeholder
 if(tag==='textarea')n.maxLength=6000
 return n
}
const inProgress=t=>t.busy&&!['等待确认','出错','多个来源'].includes(t.status)
const tag=(t)=>[t.key,t.id,t.statusKey].join('/')
const tabs=['任务看板','员工简历','自动招聘','代码验收','项目设置']
export function openProjects(api,initial){
 if(document.getElementById('prCenter'))return
 if(!document.getElementById('prStyles')){
  const css=node('link');css.rel='stylesheet';css.href='/projects.css';css.id='prStyles';document.head.append(css)
 }
 const panel=node('dialog');panel.id='prCenter'
 const top=line(),nav=group('prTabs'),body=node('section'),foot=node('output')
 document.body.append(panel);panel.append(top,nav,body,foot)
 let key=initial.key,tab=initial.person?1:initial.ref?3:initial.tab??0,person=initial.person,ref=initial.ref
 let state,serial=0,sending=false,dragging=false,timer,overlay,signature='',edit='',draft=initial.draft||''
 const action=(name,data={})=>api('project',{...data,key,action:name})
 function tell(message){foot.textContent=message}
 function button(text,fn,cls=''){
  const b=node('button',text,cls);b.type='button'
  b.onclick=async()=>{
   if(sending)return
   try{tell('');await fn()}catch(e){tell(e.message)}
  }
  return b
 }
 async function submit(fn){
  if(sending)return
  sending=true
  panel.setAttribute('aria-busy','true')
  try{await fn()}finally{sending=false;panel.removeAttribute('aria-busy')}
 }
 function go(i){
  tab=i;overlay=null;signature='';edit='';tell('')
  return refresh()
 }
 function header(){
  const {projects,project,spent,prefs,tasks}=state
  const picker=select(projects.map(p=>[p.key,p.name+(projects.filter(q=>q.name===p.name).length>1?' / '+p.key.slice(0,5):'')]),key)
  picker.id='prScope';picker.setAttribute('aria-label','切换项目')
  picker.onchange=()=>{
   if(sending){picker.value=key;return}
   key=picker.value;ref=person=undefined;draft='';body.replaceChildren();go(0)
  }
  const floors=JSON.parse(localStorage.getItem('office-levels')||'[]')
  for(const p of projects)if(!floors.includes(p.key))floors.push(p.key)
  localStorage.setItem('office-levels',JSON.stringify(floors))
  const floor=(69+floors.indexOf(project.key))+'F'
  const trip=document.getElementById('officeMore')?button(floor+' · 前往楼层',()=>{
   panel.close();window.dispatchEvent(new CustomEvent('project-trip',{detail:key}))
  }):node('small',floor)
  const price=spent.cost||spent.estimate?money(spent.cost+spent.estimate)+(spent.estimate?' 含估算':''):spent.unknown||spent.unpriced?'费用未上报':money(0)
  top.replaceChildren(node('h2','项目'),picker,trip,node('small',tasks.length+' 人 · '+tasks.filter(inProgress).length+' 进行中 · '+tasks.filter(t=>t.status==='等待确认').length+' 等待授权'),
   node('small',(spent.over?'预算预警　':'今日 ')+price+(prefs.usd?' / $'+prefs.usd:'')+' · '+spent.tokens.toLocaleString()+' tokens',spent.over?'prWarn':''),
   button('关闭',()=>panel.close(),'prClose'))
  nav.replaceChildren(...tabs.map((title,i)=>button(title,()=>go(i),tab===i?'sel':'')))
  if(state.storageError)tell('本机履历文件不可用，本次改动仅保留到服务关闭。')
 }
 async function refresh(soft=false){
  const id=++serial
  try{
   const data=await api('projects',{key})
   if(id!==serial||!panel.open||soft&&(overlay||sending||dragging||panel.querySelector('select:focus,textarea:focus,input:focus')))return
   if(key&&key!==data.project.key){
    body.replaceChildren(node('p','该项目已离线，请返回会话列表重新选择。'),button('关闭',()=>panel.close()))
    top.replaceChildren();nav.replaceChildren();return
   }
   state=data;key=data.project.key
   const token=JSON.stringify([tab,key,data.tasks.map(t=>[t.id,t.ref,t.status,t.approvals?.map(a=>a.key)]),data.reports,data.jobs,data.spent,cards()])
   if(soft&&signature===token)return
   signature=token
   header()
   if(soft&&tab===2){if(!state.project.external)renderJobs();return}
   body.replaceChildren()
   if(tab===0)board()
   if(tab===1)resume()
   if(tab===2)recruit()
   if(tab===3)await review(id)
   if(tab===4)settings()
  }catch(e){tell(e.message)}
 }
 function sessionButton(t){
  return button('打开会话',()=>{
   panel.close()
   window.dispatchEvent(new CustomEvent('office-session',{detail:t.id}))
  })
 }
 function board(){
  const rows=cards().filter(c=>c.project===key)
  const list=state.tasks
  const editor=group('prEditor')
  const lanes=['待办','进行中','待审批','已完成'].map(s=>group('prLane',node('h3',s)))
  const members=group('prMembers',node('small','项目成员'))
  body.append(group('prTools',button('＋ 新建待办',()=>editCard(),'primary'),node('small','拖给空闲员工，或点「分配」。')),editor,members,group('prBoard',...lanes))
  function editCard(c,selected){
   overlay=true
   const text=input('prText','写下目标、范围和验收标准','textarea');text.value=c?.text||''
   const owner=select([['','稍后分配'],...list.filter(t=>t.canAssign).map(t=>[t.id,t.name])],selected||c?.owner)
   owner.id='prOwner'
   const commit=async send=>{
    if(!text.value.trim())throw Error('请填写任务')
    const t=list.find(t=>t.id===owner.value)
    if(send&&!t?.canAssign)throw Error('请选择空闲员工')
    if(send&&!confirm('将真实派单给 '+t.name+'，可能消耗额度或修改项目。继续？'))return
    const all=cards()
    const item=c?all.find(i=>i.id===c.id&&i.project===key&&i.lane===0):{id:crypto.randomUUID(),project:key,projectName:state.project.name,lane:0}
    if(!item)throw Error('这项待办已变更，请刷新')
    Object.assign(item,{owner:owner.value,text:text.value.trim()})
    if(!c)all.unshift(item)
    save(all)
    if(send){
     const sent=Date.now()
     await api('assign',{id:t.id,ref:t.ref,key,text:item.text})
     const latest=cards(),updated=latest.find(v=>v.id===item.id)
     if(updated){Object.assign(updated,{sent,lane:1,round:t.number?t.ref+1:null,label:t.name});save(latest)}
    }
    await go(0)
   }
   editor.replaceChildren(text,line(owner,button('保存待办',()=>submit(()=>commit(false))),button('确认派发',()=>submit(()=>commit(true)),'primary'),button('取消',()=>go(0))))
   text.focus()
  }
  for(const t of list){
   const b=button(t.name+' · '+(t.canAssign?'空闲':t.status),()=>{person=t.id;go(1)})
   b.dataset.agent=t.id;b.dataset.free=String(t.canAssign)
   if(t.canAssign){
    b.ondragover=e=>{e.preventDefault();b.classList.add('target')}
    b.ondragleave=()=>b.classList.remove('target')
    b.ondrop=e=>{
     e.preventDefault();dragging=false;b.classList.remove('target')
     const c=rows.find(c=>c.id===e.dataTransfer.getData('application/x-office-ticket')&&!c.lane)
     if(c)editCard(c,t.id)
    }
   }
   members.append(b)
  }
  if(!list.length)members.append(node('small','暂时没有会话。可以先保存待办，或使用自动招聘。'))
  function card(i,title,author,status,...buttons){
   const n=node('article')
   n.append(node('small',author),node('b',title||'未命名任务'),node('small',status,i===2?(status==='待验收'?'prSubmitted':'prNeed'):''),line(...buttons))
   lanes[i].append(n);return n
  }
  for(const c of rows.filter(c=>!c.nativeKey)){
   if(!c.lane){
    const n=card(0,c.text,list.find(t=>t.id===c.owner)?.name||'未分配','拖拽分配',button('分配',()=>editCard(c)),button('招聘',()=>{draft=c.text;edit=c.id;tab=2;refresh()}),button('删除',()=>{
     if(confirm('删除这项待办？')){save(cards().filter(v=>v.id!==c.id||v.lane!==0));go(0)}
    }))
    n.draggable=true;n.ondragstart=e=>{dragging=true;e.dataTransfer.setData('application/x-office-ticket',c.id)};n.ondragend=()=>{dragging=false}
    continue
   }
   const r=state.reports.find(r=>r.id===c.owner&&r.round===c.round)
   if(r||list.some(t=>t.id===c.owner&&(t.number?t.ref===c.round:!c.bound||c.bound===t.lastPrompt)))continue
   card(c.lane===3?3:2,c.text,c.label||'已离线',c.lane===3?'已验收':c.result||'原轮次已结束或不在线')
  }
  for(const t of list){
   const waiting=t.status==='等待确认'
   if(!t.busy&&!waiting&&t.number)continue
   const done=rows.find(c=>c.nativeKey===tag(t)&&c.lane===3)
   const n=card(waiting?2:inProgress(t)?1:done?3:2,t.title,t.name,waiting?'等待授权'+(t.approvals?.[0]?.title?' · '+t.approvals[0].title:''):done?'已验收':t.status==='已完成'?'待验收':t.status,sessionButton(t),button('简历',()=>{person=t.id;go(1)}))
   if(t.busy&&t.stop)n.lastChild.append(button('中断',()=>submit(async()=>{
    if(confirm('中断 '+t.name+'？')){await api('command',{action:'stop',id:t.id,ref:t.ref});await go(0)}
   })))
   if(!t.number&&!t.busy&&t.status==='已完成')n.lastChild.append(button(done?'撤回验收':'接受',()=>{
    if(done)save(cards().filter(c=>c.id!==done.id))
    else save([...cards(),{id:crypto.randomUUID(),owner:t.id,project:key,projectName:state.project.name,nativeKey:tag(t),lane:3}])
    go(0)
   }))
   if(waiting&&t.approvals?.length)n.lastChild.classList.add('prMinor')
   if(waiting&&!t.approvals?.length)n.append(node('small','请在原客户端审批'))
   for(const a of t.approvals||[]){
    const decide=choice=>submit(async()=>{
     if(!confirm(t.name+' · '+(choice==='allow'?'仅允许一次':'拒绝')+'\n'+a.detail))return
     await api('command',{id:t.id,ref:t.ref,action:'decision',text:JSON.stringify({key:a.key,action:choice})});await go(0)
    })
    const tools=group('prLine prDecide',button('拒绝',()=>decide('deny')))
    if(a.allow)tools.append(button('允许一次',()=>decide('allow'),'primary'))
    n.append(node('pre',a.detail),tools)
   }
  }
  for(const r of state.reports){
   const tracked=rows.find(c=>c.owner===r.id&&(c.round===r.round||c.nativeKey===key+'/'+r.ref))
   const ok=accepted(r,tracked)
   card(ok?3:2,tracked?.text||r.title,r.name+' · 第 '+r.round+' 轮',r.rolled?'已回滚':r.reworked?'已返工':ok?'已验收':r.status==='已完成'?'待验收':r.status,
    button('查看交付',()=>{ref=r.ref;go(3)}))
  }
  const hints=['还没有待办','当前没有运行中的任务','暂无授权或验收请求','验收后的任务会放在这里']
  lanes.forEach((lane,i)=>{
   const count=lane.childElementCount-1
   lane.firstChild.append(node('span',count))
   if(!count)lane.append(node('small',hints[i],'prEmpty'))
  })
 }
 function accepted(r,c){
  return !r.rolled&&!r.reworked&&(c?c.lane===3:!!r.accepted)
 }
 function resume(){
  const people=new Map(state.people.map(p=>[p.id,p]))
  for(const t of state.tasks)people.set(t.id,{...people.get(t.id),...t})
  if(!people.size){body.append(node('p','本项目尚无履历。'));return}
  const pick=select([...people.values()].map(p=>[p.id,p.name+(state.tasks.some(t=>t.id===p.id)?'':' · 已释放')]),person)
  pick.onchange=()=>{person=pick.value;go(1)}
  const p=people.get(pick.value),h=p.history||[],m=p.metrics||{}
  const n=(m.done||0)+(m.failed||0)
  const cost=p.usage?.cost??(p.usage?.total!=null&&state.prefs.rate?p.usage.total*state.prefs.rate/1e6:null)
  const skills=new Map()
  for(const row of h)if(row.status==='已完成')skills.set(row.skill,(skills.get(row.skill)||0)+1)
  body.append(line(pick,node('b',p.model||p.provider),node('small',p.status)),
   group('prMetrics',metric('成功率',n?Math.round(m.done/n*100)+'%':'—'),metric('完成 / 失败',m.done==null?'—':m.done+' / '+m.failed),
    metric('中断 / 返工',m.stopped==null?'—':m.stopped+' / '+m.rework),metric('累计成本',money(cost)+(cost!=null&&p.usage?.cost==null?' 估算':''))),
   node('h3','擅长方向 · 按最近成功轮次归类'),
   node('p',[...skills].sort((a,b)=>b[1]-a[1]).map(([s,n])=>s+' × '+n).join('　')||'暂无可归类的完成记录'),
   node('small','成功率按完成轮次除以完成与失败之和计算，不计中断。完成不代表已验收。'),
   node('h3','最近工作记录'))
  if(!h.length)body.append(node('p',p.title||'尚无已结束的轮次'))
  if(p.external||p.manual)body.append(node('small','外部会话仅记录办公室在线观察到的轮次。'))
  for(const r of h){
   const row=line(node('small',time(r.at)),node('b',r.skill),node('span',r.status),node('small',(r.ms/1000).toFixed(1)+' s · '+(r.total??'—')+' tokens · '+money(r.cost)))
   const id=p.id+'/'+r.round
   if(state.reports.some(i=>i.ref===id))row.append(button('查看交付',()=>{ref=id;go(3)}))
   body.append(row)
  }
 }
 let jobs
 function recruit(){
  const text=input('prGoal','例如，重构搜索模块，增加测试并复核兼容性','textarea')
  text.value=draft
  const detail=group('prBox')
  text.oninput=()=>{draft=text.value;detail.replaceChildren()}
  const preview=async()=>{
   const goal=text.value.trim()
   const members=await action('preview',{text:goal})
   if(text.value.trim()!==goal)return
   detail.replaceChildren(node('h3','预计新建 '+members.length+' 个真实会话'),
    node('p',members.map(m=>m.role+' · '+m.provider).join('　→　')),
    node('p','多人任务先分析，再执行和复核。每阶段结束释放临时会话。可能消耗额度和修改文件。'),
    button('确认招聘并启动',()=>submit(async()=>{
     if(text.value.trim()!==goal)throw Error('任务已变化，请重新预览')
     await action('recruit',{text:goal,members})
     if(edit)save(cards().filter(c=>c.id!==edit||c.lane!==0))
     draft='';edit='';await go(2)
    }),'primary'))
  }
  jobs=group('prJobs')
  if(state.project.external){
   body.append(node('p','自动发现的外部项目可在看板分配已有员工。请通过 --project 指定此项目的本地路径后再招聘。'))
   return
  }
  body.append(node('h3','按任务组建临时团队'),node('small','根据任务范围、子任务和测试要求安排 1 至 '+state.prefs.limit+' 人。只有执行者收到修改指令。'),
   text,line(button('预览人员方案',preview,'primary'),button('配置人员与预算',()=>go(4))),detail,jobs)
  renderJobs()
 }
 function renderJobs(){
  if(!jobs)return
  jobs.replaceChildren()
  for(const j of state.jobs){
   const card=group('prBox',line(node('b',j.text.slice(0,150)),node('small',j.status)))
   for(const m of j.members){
    const row=line(node('span',m.role+' · '+m.provider),node('small',state.tasks.find(t=>t.id===m.id)?.status||m.status||'待启动'))
    if(m.ref)row.append(button('查看交付',()=>{ref=m.ref;go(3)}))
    card.append(row)
   }
   if(j.running)card.append(button('停止团队',()=>submit(async()=>{
    if(confirm('停止这组临时员工？已有改动会保留。')){await action('cancel',{id:j.id});await refresh()}
   })))
   jobs.append(card)
  }
 }
 function mark(r,on){
  const all=cards(),nativeKey=key+'/'+r.ref
  const c=all.find(c=>c.owner===r.id&&(c.round===r.round||c.nativeKey===nativeKey))
  if(c&&c.nativeKey&&!on)all.splice(all.indexOf(c),1)
  else if(c)c.lane=on?3:2
  else if(on)all.unshift({id:crypto.randomUUID(),nativeKey,owner:r.id,project:key,projectName:state.project.name,lane:3})
  save(all)
 }
 async function review(stamp){
  if(!state.reports.length){body.append(node('p','暂无本次运行的交付。代码验收仅展示办公室会话实际回传的变更和执行结果。'));return}
  if(ref&&!state.reports.some(r=>r.ref===ref)){
   body.append(node('p','找不到这轮交付，请返回任务看板选择其他轮次。'),button('返回任务看板',()=>{ref=undefined;go(0)}));return
  }
  const picker=select(state.reports.map(r=>[r.ref,r.name+' · 第 '+r.round+' 轮 · '+r.title.slice(0,60)]),ref)
  picker.id='prReview'
  picker.onchange=()=>{ref=picker.value;go(3)}
  ref=picker.value
  const r=await action('read',{ref})
  if(serial!==stamp)return
  const card=cards().find(c=>c.owner===r.id&&(c.round===r.round||c.nativeKey===key+'/'+r.ref))
  const ok=accepted(r,card)
  const head=line(picker,node('b',ok?'已验收':r.rolled?'已回滚':r.reworked?'已返工':r.status==='已完成'?'待验收':r.status))
  if(r.status==='已完成'&&!r.rolled&&!r.reworked)head.append(button(ok?'撤回验收':'接受',()=>submit(async()=>{
   await action('accept',{ref,accepted:!ok});mark(r,!ok);await go(3)
  }),'primary'))
  body.append(head,node('p',r.title),node('h3','交付内容'),node('pre',r.text||'没有文本回复'),
   node('h3','运行结果'),node('pre',r.terminal||'执行器未回传命令输出，无法确认测试是否通过。'),node('h3','代码差异'))
  const live=state.tasks.find(t=>t.id===r.id)
  if(live)head.append(sessionButton(live))
  const free=!live||live.ref===r.round&&!live.busy
  if(!r.files.length)body.append(node('pre',r.patch||'没有本轮文件差异'))
  for(const f of r.files){
   const tools=line(node('strong',f.path))
   if(f.canUndo)tools.append(button('回滚此文件',()=>submit(async()=>{
    if(!confirm('仅撤销这份交付中的文件补丁？\n'+f.path+'\n不会执行 Git 重置。'))return
    await action('undo',{ref,file:f.key});mark(r,false);await go(3)
   }),'danger'))
   else tools.append(node('small',f.note))
   const diff=node('pre','','prDiff')
   for(const s of f.diff.split('\n'))diff.append(node('span',s+'\n',s.startsWith('+')?'plus':s.startsWith('-')?'minus':''))
   body.append(tools,diff)
  }
  if(free&&r.status==='已完成'&&!r.reworked){
   const text=input('prRevision','写下需要修改的地方','textarea');text.maxLength=4000
   body.append(node('h3','返工意见'),text,button(live?'提交返工':'新建会话返工',()=>submit(async()=>{
    if(!text.value.trim())throw Error('请填写意见')
    if(!confirm(live?'发送给原员工？':'原会话已释放，将新建真实会话并传入上次任务和交付摘要。继续？'))return
    await action('rework',{ref,text:text.value,newSession:!live});mark(r,false);await go(0)
   })))
  }
 }
 function settings(){
  const p=state.prefs,a=state.spent
  const fields=group('prFields'),inputs={}
  for(const [k,title] of [['usd','每日预算（美元）'],['tokens','每日 Token 上限'],['rate','估算每百万 Token 美元'],['limit','临时团队人数上限']]){
   const n=input('pr'+k,'');n.type='number';n.min=k==='limit'?1:0;n.step=k==='limit'||k==='tokens'?1:'any'
   if(k==='limit')n.max=4
   n.value=p[k];fields.append(label(title,n));inputs[k]=n
  }
  for(const [k,title] of [['provider','主执行器'],['reviewer','复核执行器']]){
   const n=select([['',k==='provider'?'首个可用执行器':'跟随主执行器'],...Object.keys(state.providers).filter(k=>state.providers[k]).map(k=>[k,k])],p[k])
   n.id='pr'+k;fields.append(label(title,n));inputs[k]=n
  }
  const alerts=node('input');alerts.type='checkbox';alerts.checked=state.alerts;alerts.id='prAlerts'
  const persist=()=>submit(async()=>{
   if(alerts.checked){
    const status=await api('status')
    if(!status.tray){
     if(!window.Notification||await Notification.requestPermission()!=='granted')throw Error('桌面通知未获授权，请允许浏览器通知或启用 Windows 托盘')
    }
   }
   const prefs=Object.fromEntries(Object.entries(inputs).map(([k,v])=>[k,v.type==='number'?v.valueAsNumber:v.value]))
   const result=await action('configure',{prefs,alerts:alerts.checked})
   await go(4)
   tell(result.saved?'已保存本项目的配置。':'当前仅在内存中生效。')
  })
  const count=state.reports.length
  const finished=state.reports.filter(r=>accepted(r,cards().find(c=>c.owner===r.id&&(c.round===r.round||c.nativeKey===key+'/'+r.ref)))).length
  body.append(group('prMetrics',metric('今日实报费用',!a.cost&&(a.unpriced||a.unknown)?'未上报':money(a.cost)),metric('估算费用',a.unpriced?(p.rate?money(a.estimate):'未设置费率'):'—'),metric('用量未知',a.unknown+' 轮'),metric('本次服务已验收',finished+' / '+count)),
   node('h3','预算与人员配置'),fields,node('p','0 表示不限预算或不估算。按本机日期汇总办公室会话用量，达到任一上限后暂停新一阶段自动招聘，运行中的任务和手动派单不受影响。'),
   label('本项目桌面通知　',alerts),node('p','完成、等待审批和出错时通知。Windows 托盘运行时可关闭页面，其他环境请保留一个本地办公室页面。'),
   button('保存项目配置',persist,'primary'))
 }
 panel.addEventListener('keydown',e=>e.stopPropagation())
 panel.onclose=()=>{clearInterval(timer);panel.remove()}
 panel.showModal()
 refresh()
 timer=setInterval(()=>{if(!document.hidden&&!overlay&&!dragging&&!sending&&[0,2].includes(tab))refresh(true)},2300)
}
