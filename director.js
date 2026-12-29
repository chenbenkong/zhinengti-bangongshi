import {weekRanks,morale,account,daily,dayKey,handover,identity,outputOf,promptOf,ready,signal,totals,version} from './company.js'
import {phaseName} from './task-panel.js'

const $=id=>document.getElementById(id)
function el(tag,text='',cls=''){
 const n=document.createElement(tag)
 n.className=cls;n.textContent=text
 return n
}
const fmt=n=>n==null?'—':n.toLocaleString('zh-CN')
const usd=n=>n==null?'—':'$'+n.toFixed(4)
function field(tag,id,value=''){
 const n=el(tag);n.id=id;n.value=value
 return n
}
function pick(id,items,selected){
 const n=field('select',id)
 for(const [v,name] of items)n.add(new Option(name,v))
 if(items.some(([v])=>v===selected))n.value=selected
 return n
}
function label(text,node){
 const n=el('label',text)
 n.append(node);return n
}
function area(id,placeholder,value=''){
 const n=field('textarea',id,value)
 n.rows=4;n.maxLength=3200;n.placeholder=placeholder
 return n
}
function line(...children){
 const n=el('div','','coLine');n.append(...children);return n
}
function block(...children){
 const n=el('div','','coBlock');n.append(...children);return n
}
function saveFile(name,text){
 const a=el('a');a.href=URL.createObjectURL(new Blob([text],{type:'text/markdown;charset=utf-8'}))
 a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(a.href),3000)
}
export function director(board,api){
 const dialog=$('company'),body=$('coBody'),project=$('coProject'),nav=$('coNav'),message=$('coStatus')
 const pages={overview:'今日简报',lead:'部门主管',chain:'协作接力',handoff:'交接与存档',watch:'进度预警',team:'晋升与周榜',finance:'财务与预算',radio:'全员广播',interview:'招聘面试',cctv:'监控室',decor:'自由装修',lift:'楼层目录',gallery:'成果展厅',report:'公司日报',phone:'工作手机'}
 const storage='office-company-v1'
 let book={staff:{},days:{},prefs:{minutes:10},roles:{},chiefs:{},rewards:{},interviews:[]}
 try{Object.assign(book,JSON.parse(localStorage.getItem(storage)||'{}'))}catch{}
 const signals=new Map(),fingerprints=new Map(),announced=new Set()
 let page='overview',key='',day=dayKey(),paint=()=>{},clean=()=>{},timer,chosen='',init=false
 const note=s=>message.textContent=s
 const taskName=t=>[board.who(t)||t.hireName||t.provider,t.provider,t.number?'#'+t.number:t.ref].filter(Boolean).join(' · ')
 const all=()=>board.all().filter(t=>!key||t.project.key===key)
 const workers=()=>all().filter(t=>t.number&&ready(t))
 const dayRows=(k=key,d=day)=>Object.values(book.days[d]||{}).filter(r=>!k||r.key===k)
 const problems=()=>all().filter(t=>signals.get(t.id)?.reason)
 function save(){
  clearTimeout(timer);timer=null
  for(const d of Object.keys(book.days).sort().reverse().slice(30))delete book.days[d]
  const former=Object.values(book.staff).filter(r=>!board.get(r.id)).sort((a,b)=>b.stamp-a.stamp)
  for(const r of former.slice(120)){delete book.staff[r.id];delete book.rewards[r.id]}
  try{localStorage.setItem(storage,JSON.stringify(book))}
  catch{note('本机存储空间不足，最新记录未能保存。')}
 }
 function action(text,fn,cls=''){
  const b=el('button',text,cls);b.type='button'
  b.onclick=async()=>{
   if(b.disabled)return
   b.disabled=true
   try{await fn()}catch(e){note(e.message)}
   finally{b.disabled=false}
  }
  return b
 }
 const inputs=(id,ts,selected)=>pick(id,ts.map(t=>[t.id,taskName(t)]),selected)
 const open=t=>action('会话',()=>{dialog.close();api.show(t.id)})
 function guard(ids){
  const refs=ids.map(id=>board.get(id))
  if(!board.connected()||refs.some(t=>!ready(t)||key&&t.project.key!==key))throw Error('成员忙碌、不可写或连接已变化，请刷新。')
  return refs
 }
 function required(a){const text=a.value.trim();if(!text)throw Error('请先填写内容。');return text}
 function confirmSend(text){return confirm(text+'\n\n会向真实会话发送指令，可能修改项目或消耗额度。')}
 function updateBook(){
  const now=Date.now(),today=dayKey(now)
  let changed=false
  for(const t of board.all()){
   const name=board.who(t)||t.hireName||t.provider
   const sig=signal(t,signals.get(t.id),now,book.prefs.minutes)
   if(sig.reason&&!signals.get(t.id)?.reason&&t.status!=='等待确认')api.say(name+' · '+sig.reason)
   if(['等待确认','出错'].includes(t.status)&&signals.get(t.id)?.status!==t.status)api.request(t.id)
   signals.set(t.id,{...sig,status:t.status})
   const m=board.record(t)
   const token=[today,name,t.updatedAt,t.round,t.version,t.status,t.usage?.total,t.usage?.cost,m.rework,t.stream?.length,book.prefs.private].join('/')
   if(fingerprints.get(t.id)===token)continue
   fingerprints.set(t.id,token)
   account(book,t,name,m,now,!book.prefs.private)
   changed=true
  }
  for(const id of signals.keys())if(!board.get(id)){signals.delete(id);fingerprints.delete(id)}
  if(changed){
   if(!timer)timer=setTimeout(()=>{timer=null;save()},600)
   const a=totals(dayRows('',today),book.prefs.rate)
   const over=book.prefs.usd>0&&a.amount>=book.prefs.usd||book.prefs.tokens>0&&a.total>=book.prefs.tokens
   if(over&&!announced.has(today)){announced.add(today);api.say('今日预算已达预警线 · O 查看财务')}
   $('coBadge').textContent=over?'预算预警':'公司运营'
  }
 }
 function alertCount(){
  const n=board.all().filter(t=>signals.get(t.id)?.reason).length
  $('coBadge').dataset.alert=n||''
  const active=board.jobs().filter(j=>j.running).length
  $('coRunning').hidden=!active;$('coRunning').textContent='后台协作 '+active
 }
 function sync(){
  updateBook();alertCount()
  for(const seat of api.seats()){
   const t=board.get(seat.id)
   if(t)api.style(seat,t,morale(t),book.chiefs[t.project.key]===t.id)
  }
  if(!document.hidden&&dialog.open)paint()
 }
 window.addEventListener('pagehide',save)
 document.addEventListener('visibilitychange',()=>{if(document.hidden)save();else sync()})
 window.addEventListener('office-closed',({detail:d})=>{
  const t=board.get(d.id)
  if(!t?.number)return
  const final={...t,...d,busy:false,status:d.dismissed?'已裁员':'已关闭'}
  account(book,final,book.staff[t.id]?.name||taskName(t),d.metrics,Date.now(),!book.prefs.private)
  save()
 })
 setInterval(()=>{if(!document.hidden&&board.connected())sync()},4000)
 const projects=()=>[...new Map([...board.projects(),...board.all().map(t=>t.project)].map(p=>[p.key,p])).values()]
 function reconcile(parent,nodes){
  const keep=new Set(nodes)
  for(const n of [...parent.children])if(!keep.has(n))n.remove()
  for(const [i,n] of nodes.entries())if(parent.children[i]!==n)parent.insertBefore(n,parent.children[i]||null)
 }
 const roster=(parent,ts,buttons)=>{
  if(!ts.length){
   if(!parent.querySelector('.coHint'))parent.replaceChildren(el('p','暂无符合条件的真实会话。','coHint'))
   return
  }
  // Keep unchanged rows (including focused controls) mounted during streaming updates.
  const rows=new Map([...parent.children].map(n=>[n.dataset.session,n]))
  reconcile(parent,ts.map(t=>{
   const name=taskName(t),phase=t.project.name+'　'+phaseName(t)
   const reason=signals.get(t.id)?.reason||''
   const sig=JSON.stringify([name,phase,reason,t.project.key,!!t.approvals?.length])
   let card=rows.get(t.id)
   if(card?.dataset.signature!==sig){
    const row=line(el('strong',name),el('small',phase),...buttons(t))
    card=block(row,el('p','','coExcerpt'))
    card.dataset.session=t.id;card.dataset.signature=sig
   }
   const detail=card.lastChild
   const text=(t.stream||t.current||promptOf(t)||t.title||'暂无任务').slice(0,132)
   if(detail.textContent!==text)detail.textContent=text
   return card
  }))
 }
 function tiles(pairs){
  const n=el('div','','coTiles')
  for(const [heading,num] of pairs)n.append(block(el('small',heading),el('b',String(num))))
  return n
 }
 const jobCache=new WeakMap()
 function jobCards(parent,detail=false){
  const list=board.jobs().filter(j=>(!key||j.key===key)&&(!detail||j.mode===page))
  // A workflow snapshot is replaced, never mutated, on each server update.
  const before=jobCache.get(parent),next=new Map()
  for(const [index,j] of list.entries()){
   const collapsed=index>0&&!j.running,previous=before?.get(j.id)
   const lines=detail?j.lines.map(item=>{
    const t=board.get(item.id)
    const stream=t?.round===item.round&&t.busy?(t.stream||t.terminal||'').slice(-420):''
    return {item,t,stream}
   }):[]
   const signature=JSON.stringify([collapsed,board.connected(),lines.map(({t,stream})=>[!!t,!!t?.approvals?.length,stream])])
   if(previous?.job===j&&previous.signature===signature){next.set(j.id,previous);continue}
   const completed=j.lines.filter(l=>l.state==='已完成').length
   const state=j.cancel?'已停止后续派发':j.status||(board.connected()?'后台执行中':'重新连接中')
   const row=line(el('strong',j.project+'　·　'+pages[j.mode]),el('small',new Date(j.startedAt).toLocaleTimeString()+'　'+completed+' / '+j.total+'　'+state))
   const live=j.lines.filter(l=>!l.endedAt&&j.running)
   const status=el('p',j.goal.slice(0,165),'coExcerpt')
   const card=block(row,status);card.dataset.job=j.id;card.dataset.state=j.running?'running':'ended'
   if(!detail){
    row.append(action('查看流程',()=>show(j.mode,j.key)))
    for(const l of live)card.append(el('p',l.role+' · '+l.name+'　'+l.state))
   }else{
    if(j.running&&!j.cancel)row.append(action('停止后续派发',async()=>{
     await board.workflow('stop',{id:j.id})
     note('已停止后续派发。需要中断已发送的工作，请打开对应会话。')
    }))
    for(const {item,t,stream} of lines){
     const head=line(el('strong',item.role+'　'+item.name),el('small','第 '+item.round+' 轮　'+item.state))
     if(t)head.append(open(t))
     if(t?.approvals?.length)head.append(action('查看审批',()=>{dialog.close();$('openOps').dispatchEvent(new CustomEvent('approval',{detail:item.id}))}))
     const part=block(head,el('p',item.result||stream));part.dataset.step=item.role
     for(const {from,excerpt} of item.transfers||[]){
      const source=j.lines.find(line=>line.id===from)
      const more=el('details')
      more.append(el('summary','交接摘录 · '+(source?.name||'上游会话')+' → '+item.name),el('p',excerpt))
      part.append(more)
     }
     card.append(part)
    }
   }
   let node=card
   if(collapsed){
    node=el('details');node.open=!!previous?.node.open
    node.append(el('summary',j.project+' · '+pages[j.mode]+' · '+new Date(j.startedAt).toLocaleString()+' · '+state),card)
   }
   next.set(j.id,{job:j,node,signature})
  }
  jobCache.set(parent,next)
  reconcile(parent,[...next.values()].map(entry=>entry.node))
 }
 function overview(){
  const cards=el('div'),list=el('div'),workflows=el('div')
  workflows.id='coJobs'
  const query=field('input','coSearch'),count=el('small')
  query.type='search';query.placeholder='员工、模型、项目或任务'
  query.setAttribute('aria-label','搜索会话')
  const filter=pick('coFilter',[['all','全部状态'],['risk','需关注'],['busy','运行中'],['idle','空闲']])
  filter.setAttribute('aria-label','会话状态')
  const bar=line(query,filter,count,action('发广播',()=>show('radio')),action('打开手机',()=>show('phone')))
  body.append(cards,workflows,bar,list)
  function search(){
   const q=query.value.trim().toLowerCase(),tasks=all()
   const matches=tasks.filter(t=>{
    const reason=signals.get(t.id)?.reason
    if(filter.value==='risk'&&!reason||filter.value==='busy'&&!t.busy||filter.value==='idle'&&(t.busy||reason))return false
    return !q||[taskName(t),t.model,t.project.name,t.title,t.current,promptOf(t)].some(s=>s?.toLowerCase().includes(q))
   })
   count.textContent=matches.length+' / '+tasks.length
   roster(list,matches,t=>{
    const buttons=[open(t),action('交接',()=>{chosen=t.id;show('handoff',t.project.key)})]
    const reason=signals.get(t.id)?.reason
    if(t.approvals?.length)buttons.unshift(action('查看审批',()=>{dialog.close();$('openOps').dispatchEvent(new CustomEvent('approval',{detail:t.id}))},'ink'))
    else if(reason)buttons.unshift(el('small',reason,'coRisk'))
    return buttons
   })
  }
  query.oninput=filter.onchange=search
  let previous
  paint=()=>{
   jobCards(workflows)
   const tasks=all(),a=totals(dayRows(key,dayKey()),book.prefs.rate)
   const stats=[['在线会话',tasks.length],['运行中',tasks.filter(t=>t.busy).length],['需关注',problems().length],['今日 Token',fmt(a.total)]]
   const stamp=JSON.stringify(stats)
   if(stamp!==previous){previous=stamp;cards.replaceChildren(tiles(stats))}
   search()
  }
 }
 function pipeline(){
  const lead=page==='lead',ts=workers(),run=el('div')
  const initial=lead?book.chiefs[key]||book.roles[key]:undefined
  const a=inputs('coLeader',ts,initial)
  const goal=area('coGoal',lead?'写清目标、允许修改的范围和验收标准':'写清实现、审查和测试要求')
  const options=el('div','','coOptions')
  const b=inputs('coReviewer',ts,ts[1]?.id)
  const c=pick('coTester',[['','不安排第三步'],...ts.map(t=>[t.id,taskName(t)])],ts[2]?.id)
  const adjust=()=>{
   options.replaceChildren()
   for(const t of ts.filter(t=>t.id!==a.value)){
    const input=field('input','',t.id);input.type='checkbox'
    options.append(label(taskName(t),input))
   }
  }
  a.onchange=adjust;adjust()
  const start=action(lead?'授权主管分工':'开始接力',async()=>{
   const text=required(goal)
   const ids=lead?[a.value,...[...options.querySelectorAll(':checked')].map(i=>i.value)]:[a.value,b.value,c.value].filter(Boolean)
   if(ids.length<2||new Set(ids).size!==ids.length)throw Error('至少选择两名不同的空闲员工。')
   if(ids.length>9)throw Error('单次分工最多选择 8 名下属。')
   const team=guard(ids)
   if(!confirmSend((lead?'授权主管自动派单并审核，员工之间会传递输出。':'将按顺序转交每一步的输出。')+'\n'+team.map(taskName).join(' → ')+'\n'+text))return
   if(lead){book.roles[key]=a.value;save()}
   const job=await board.workflow('start',{mode:page,refs:team.map(identity),goal:text})
   start.dataset.started=job
   note('本机服务已接手。可关闭浏览器，回来后按 O 查看进度。')
  },'ink')
  body.append(el('p',lead?'主管先拆解任务，再向选定员工并行派发，最后审核交付。每个项目记住一位主管。':'实现 → 审查 → 测试。上一轮成功后才传递结果，支持混合不同 Agent。','coHint'))
  if(ts.length>=2){
   body.append(label(lead?'部门主管':'01　负责实现',a))
   if(lead)body.append(el('h3','选定下属'),options)
   else body.append(line(label('02　负责审查',b),label('03　负责测试',c)))
   body.append(label('任务与权限范围',goal),line(start,el('small','由本机服务执行，关闭浏览器后继续。请保留办公室服务。')))
  }else body.append(el('p','本项目需要至少两名空闲的办公室员工。'),action('打开招聘',()=>{dialog.close();api.recruit()}))
  body.prepend(run)
  paint=()=>{
   const active=board.jobs().find(j=>j.key===key&&j.running)
   start.disabled=!!active||!board.connected()
   jobCards(run,true)
   if(active&&active.mode!==page)run.prepend(action('查看本项目正在执行的'+pages[active.mode],()=>show(active.mode,key)))
  }
 }
 function handoff(){
  const live=all(),former=Object.values(book.staff).filter(r=>r.managed&&!board.get(r.id)&&(!key||r.key===key))
  const src=pick('coFrom',[...live.map(t=>[t.id,taskName(t)]),...former.map(r=>[r.id,'存档 · '+r.name+' · '+r.status])],chosen)
  const to=pick('coTo',[]),text=area('coBrief','请填写交接摘要，确认内容后再发送。')
  chosen='';text.maxLength=6200;text.rows=10
  function fill(){
   const t=board.get(src.value),r=book.staff[src.value]
   text.value=t?handover(t):r?.brief||''
   to.replaceChildren(...workers().filter(w=>w.id!==src.value&&w.project.key===r?.key).map(w=>new Option(taskName(w),w.id)))
   const canRestore=r?.managed&&!t&&board.sources()[r.provider]&&board.projects().some(p=>p.key===r.key)
   restore.hidden=!canRestore
   send.disabled=!to.value
   stats.textContent=r?[r.project,r.provider,r.status,'完成 '+(r.counters.done||0)+' 轮',fmt(r.counters.total)+' Token'].join('　·　'):'暂无记录'
  }
  const stats=el('p','','coHint')
  const send=action('交给接班人',async()=>{
   const [t]=guard([to.value]),data=required(text)
   if(!confirmSend('发送给 '+taskName(t)+'，原会话保持不变。'))return
   await board.send('steer',t.id,data);note('交接已发送。')
  },'ink')
  const restore=action('凭存档重新入职',async()=>{
   const r=book.staff[src.value],data=required(text)
   if(!r||board.get(r.id)||!confirmSend('将使用摘要创建新会话，原进程与文件不会回滚。'))return
   const model=r.provider==='Codex'&&r.model!==r.provider&&/^[\w.-]{1,64}$/.test(r.model||'')?r.model:''
   const id=await board.hire(r.key,r.provider,r.name.slice(0,16),model,data)
   if(book.roles[r.key]===r.id){book.roles[r.key]=id;save()}
   dialog.close();api.show(id)
  })
  src.onchange=fill;fill()
  const privacy=field('input','coPrivate');privacy.type='checkbox';privacy.checked=!!book.prefs.private
  privacy.onchange=()=>{
   book.prefs.private=privacy.checked
   if(privacy.checked){
    for(const r of Object.values(book.staff))delete r.brief
    for(const d of Object.values(book.days))for(const r of Object.values(d)){delete r.task;r.files=[];r.outcomes=[]}
   }
   save();note(privacy.checked?'已清除存档和日报内的任务正文。':'已开启本地摘要。')
  }
  body.append(label('在职员工 / 历史存档',src),stats,label('可编辑交接单',text),line(label('接班人',to),send,restore),
   el('p','已有会话自动重新接入。已关闭的临时线程只能按摘要创建新会话。接班人需为空闲的同项目办公室员工。','coHint'),
   label('仅存统计，清除并停止记录工作摘要',privacy),el('small','本浏览器保存最近 120 份离线档案和 30 天日报。外部会话不自动保存正文。'))
 }
 function watch(){
  const mins=field('input','coDelay',book.prefs.minutes);mins.type='number';mins.min=1;mins.max=240
  const list=el('div')
  body.append(line(label('静默阈值（分钟）',mins),action('保存阈值',()=>{
   if(!mins.value||!mins.checkValidity())throw Error('请输入 1 到 240 分钟。')
   book.prefs.minutes=Number(mins.value);save();sync();note('已保存')
  })),el('p','连续重复命令、重复错误或长时间没有新输出时提示。静默可能是长任务或客户端没有上报，不自动催办。','coHint'),list)
  paint=()=>roster(list,problems(),t=>[el('strong',signals.get(t.id).reason,'coRisk'),open(t)])
 }

 function finance(){
  const cards=el('div'),table=el('div'),date=field('input','coDate',day)
  date.type='date';date.onchange=()=>{day=date.value||dayKey();paint()}
  body.append(line(label('本机日期',date),el('small','按本页观察到的用量增量统计。')),cards)
  if(page==='report'){
   const report=el('pre')
   body.append(line(action('下载 Markdown',()=>saveFile('office-'+day+'.md',report.textContent),'ink')),report)
   paint=()=>{
    const rows=dayRows()
    report.textContent=daily(day,rows,book.prefs.rate,day===dayKey()?problems().map(t=>taskName(t)+' · '+signals.get(t.id).reason):[])
   }
   return
  }
  const settings=line()
  const edits=[['tokens','每日 Token 上限'],['usd','每日美元预算'],['rate','估算美元 / 百万 Token']].map(([id,title])=>{
   const input=field('input','co'+id,book.prefs[id]||'');input.type='number';input.min=0;input.step='any';input.placeholder='不启用'
   settings.append(label(title,input));return [id,input]
  })
  settings.append(action('保存预算',()=>{
   for(const [,n] of edits)if(!n.checkValidity()||!Number.isFinite(+n.value))throw Error('请填写非负数字。')
   for(const [id,n] of edits)book.prefs[id]=Number(n.value)
   announced.delete(dayKey());fingerprints.clear();save();sync();note('已保存全公司预算，只预警，不中断任务。')
  },'ink'))
  body.append(settings,el('p','预算按全公司计算。对未上报费用且有 Token 记录的员工，使用自填综合单价估算。未知费用不计入合计。','coHint'),table)
  paint=()=>{
   const rows=dayRows(),a=totals(rows,book.prefs.rate),global=totals(dayRows(''),book.prefs.rate)
   const warn=book.prefs.tokens>0&&global.total>=book.prefs.tokens||book.prefs.usd>0&&global.amount>=book.prefs.usd
   cards.replaceChildren(tiles([['Token',fmt(a.total)],['实报费用',usd(a.actual)],['估算费用',usd(a.estimate)],['费用未知',a.unknown+' 人']]))
   if(warn)cards.append(el('strong','全公司当日用量达到预算预警线','coRisk'))
   table.replaceChildren()
   for(const k of new Set(rows.map(r=>r.key))){
    const group=rows.filter(r=>r.key===k),sub=totals(group,book.prefs.rate)
    table.append(line(el('h3',group[0].project),el('small',fmt(sub.total)+' Token · 已知及估算 '+usd(group.length===sub.unknown?null:sub.amount)+' · 人均 '+usd(group.length===sub.unknown?null:sub.amount/(group.length-sub.unknown)))))
    for(const r of group)table.append(block(line(el('strong',r.name+' · '+r.provider),el('span',fmt(r.total)+' Token'),el('small',r.cost!=null?'实报 '+usd(r.cost):r.total!=null&&book.prefs.rate?'估算 '+usd(totals([r],book.prefs.rate).estimate):'费用未知'))))
   }
   if(!rows.length)table.append(el('p','当天没有用量记录。'))
  }
 }
 function radio(){
  const list=el('div','','coOptions'),text=area('coBroadcast','输入广播内容，或点麦克风进行本地听写。'),output=el('div')
  const receivers=all().filter(t=>(t.number||t.control)&&!t.worker&&!t.stopOnly&&!t.departing&&t.canSteer!==false&&t.mode!=='background'&&t.status==='工作中'||ready(t)&&t.mode!=='background')
  const entries=receivers.map(t=>{
   const i=field('input','',t.id);i.type='checkbox'
   list.append(label(taskName(t)+' / '+t.project.name+' / '+t.status,i))
   return {i,ref:identity(t)}
  })
  const mic=action('麦克风',async()=>{
   const Speech=window.SpeechRecognition||window.webkitSpeechRecognition
   if(!Speech||!('processLocally' in Speech.prototype))throw Error('此浏览器不支持离线听写，可使用系统听写或键盘输入。')
   const rec=new Speech();rec.processLocally=true;rec.lang='zh-CN'
   rec.onresult=e=>{text.value+=e.results[0][0].transcript;note('听写已填入，请核对后发送。')}
   rec.onerror=()=>note('本地听写不可用，请检查语言包和麦克风权限。')
   clean=()=>rec.abort()
   rec.start();note('正在听写，不会自动发送。')
  })
  body.append(el('p','按项目选择收件人。排除只读和需要重启进程的会话，运行中的员工可能收到追加指令或排队任务。','coHint'),
   line(action('全选',()=>entries.forEach(e=>e.i.checked=true)),action('清空',()=>entries.forEach(e=>e.i.checked=false)),mic),list,text,
   action('发送广播',async()=>{
    const msg=required(text),selected=entries.filter(e=>e.i.checked)
    if(!selected.length)throw Error('请勾选收件人')
    if(!confirmSend('广播给 '+selected.length+' 人\n'+selected.map(e=>e.i.parentElement.textContent).join('\n')+'\n'+msg))return
    output.replaceChildren()
    for(const {i,ref} of selected){
     const t=board.get(ref.id)
     const status=el('p',i.parentElement.textContent+'　');output.append(status)
     if(!t||version(t)!==ref.stamp){status.append('状态已变化，已跳过');continue}
     try{await board.send('steer',ref.id,msg);i.checked=false;status.append('已提交')}
     catch(e){status.append(e.message)}
    }
   },'ink'),output)
 }
 function interview(){
  const agents=Object.keys(board.sources()).filter(p=>board.sources()[p])
  const choices=el('div','','coOptions'),question=area('coQuestion','给所有候选人同一道题，写清验收要求。'),list=el('div')
  const add=()=>{
   const row=line(pick('',agents.map(p=>[p,p])),field('input',''),action('移除',()=>row.remove()))
   const model=row.querySelector('input'),select=row.querySelector('select')
   model.placeholder='Codex 模型（默认可留空）'
   select.onchange=()=>model.disabled=select.value!=='Codex';select.onchange()
   choices.append(row)
   return select
  }
  add()
  const other=add()
  if(agents.length>1){other.selectedIndex=1;other.onchange()}
  const draw=()=>{
   list.replaceChildren()
   for(const batch of book.interviews.filter(b=>b.key===key)){
    list.append(el('h3',new Date(batch.time).toLocaleString()+' · '+(batch.winner?'已录用 '+batch.winner:'面试中')))
    for(const row of batch.rows){
     const t=board.get(row.id)
     const header=line(el('strong',row.name+' / '+(t?.model||row.provider)),el('small',row.error||t?.status||'已离线'))
     if(t)header.append(open(t))
     if(!batch.winner&&t?.status==='已完成')header.append(action('录用',async()=>{
      const [person]=guard([t.id])
      const first=prompt('将选中的真实会话转为正式工作，填写首份任务。其余候选人保留待处理。')
      if(!first?.trim()||!confirmSend(taskName(person)+'\n'+first))return
      await board.send('steer',t.id,first.trim());batch.winner=row.name;save();draw()
     },'ink'))
     list.append(block(header,el('p',t?.messages?.find(m=>m.role==='assistant')?.text||t?.stream||'')))
    }
   }
  }
  body.append(el('p','每名候选人都新建真实会话。可选择不同工具，或填写不同的 Codex 模型。录用后继续使用原会话，其他人可在人事面板移出。','coHint'),
   choices,action('增加候选人',()=>{if(choices.children.length<6)add()}),question,
   action('开始面试',async()=>{
    const q=required(question),k=key
    const rows=[...choices.children].map((n,i)=>{
     const provider=n.querySelector('select').value
     return {name:'候选人 '+(i+1),provider,model:provider==='Codex'?n.querySelector('input').value.trim():''}
    })
    if(!board.projects().some(p=>p.key===k)||rows.length<2||rows.some(r=>!r.provider))throw Error('需要已挂载项目和至少两名候选人。')
    if(!confirmSend('将创建 '+rows.length+' 个会话并询问同一道题：\n'+q))return
    const batch={time:Date.now(),key:k,rows}
    book.interviews=[batch,...book.interviews].slice(0,12)
    await Promise.all(rows.map(async row=>{
     try{row.id=await board.hire(k,row.provider,row.name,row.model,'面试题。只用文字作答，不读写文件，不调用工具。\n'+q)}
     catch(e){row.error=e.message}
    }))
    save();draw()
   },'ink'),list)
  paint=draw
 }
 function phone(){
  const selector=inputs('coContact',all(),board.selected())
  const feed=el('div','','coFeed'),msg=area('coChat','追加消息'),ops=el('div')
  const select=()=>board.get(selector.value)
  let stamp=''
  paint=()=>{
   const t=select(),sig=JSON.stringify([t?.id,t?.status,t?.round,t?.version,t?.stream,t?.messages?.at(-1),t?.approvals])
   if(sig===stamp)return
   const top=feed.scrollTop
   const follow=feed.dataset.session!==t?.id||feed.scrollHeight-feed.clientHeight-top<24
   feed.dataset.session=t?.id||''
   stamp=sig;feed.replaceChildren();ops.replaceChildren()
   if(!t){feed.textContent='未选择在线会话';return}
   const ref=version(t)
   const check=()=>{
    const cur=select()
    if(!cur||version(cur)!==ref)throw Error('会话已变化，请重新确认。')
   }
   feed.append(el('small',t.project.name+' · '+phaseName(t)))
   for(const m of (t.messages||[]).slice(-8))feed.append(el('p',(m.text||'').slice(-1200),m.role==='user'?'coMine':''))
   if(t.stream||!t.messages?.length)feed.append(el('p',(t.stream||outputOf(t)||promptOf(t)).slice(-1200)))
   for(const a of t.approvals||[]){
    const decide=async mode=>{
     check()
     if(confirm((mode==='allow'?'仅允许这一次操作':'拒绝请求')+'\n'+taskName(t)+'\n'+a.detail))await board.send('decision',t.id,JSON.stringify({key:a.key,action:mode}))
    }
    const row=line(action('拒绝',()=>decide('deny')))
    if(a.allow)row.append(action('允许一次',()=>decide('allow'),'ink'))
    feed.append(block(el('b',a.title),el('pre',a.detail),row))
   }
   if((t.number||t.control)&&!t.worker){
    if(t.busy)ops.append(action('中断',()=>{check();if(confirm('中断 '+taskName(t)+'？'))return board.send('stop',t.id)}))
    else if(ready(t))ops.append(action('继续',()=>{check();if(confirmSend('继续 '+taskName(t)+(t.mode==='background'?'（将停止原进程后接续）':'')))return board.send('continue',t.id)}))
    if(!t.stopOnly&&t.status!=='等待确认'&&(!t.busy||t.canSteer!==false))ops.append(action('发送',async()=>{
     check();const text=required(msg)
     if(!confirmSend(taskName(t)+(t.mode==='background'?'（将停止原进程后接续）':'')+'\n'+text))return
     await board.send('steer',t.id,text);msg.value='';note('已提交')
    },'ink'))
   }
   ops.append(open(t))
   feed.scrollTop=follow?feed.scrollHeight:top
  }
  selector.onchange=()=>{msg.value='';paint()}
  body.append(selector,feed,msg,ops)
 }

 function gallery(){
  const ts=all(),sel=inputs('coArtist',ts),detail=el('div')
  const stage=pick('coWall',Array.from({length:5},(_,i)=>[String(i),'中庭展位 '+(i+1)]))
  const preview=field('input','coURL')
  preview.placeholder='http://127.0.0.1:端口/';preview.type='url'
  const address=label('本机网站 / 游戏地址',preview),controls=line()
  body.append(line(sel,stage),detail,address,controls)
  let stamp,artist,dirty=false
  preview.oninput=()=>{dirty=true}
  paint=()=>{
   const t=board.get(sel.value)
   address.hidden=controls.hidden=!t
   if(!t){stamp=artist=null;detail.textContent='请接入真实会话后再查看。';return}
   const url=t.image?.url||t.delivery?.image?.url||t.messages?.findLast(m=>m.image)?.image?.url
   const link=api.binding(t.project.key)
   const state=[t.id,url,link,t.answer,t.patch,t.updatedAt,stage.value].join('|')
   if(stamp===state)return
   stamp=state
   const actions=line(open(t))
   // Discovery or new output can arrive while a local URL is being typed.
   if(artist!==t.id){dirty=false;artist=t.id}
   if(!dirty)preview.value=link||''
   detail.replaceChildren(actions)
   if(url){
    const img=el('img');img.src=url;img.alt='真实会话图片';detail.append(img)
   }
   detail.append(el('pre',outputOf(t)||t.patch||'暂无文字交付。'))
   actions.append(action('展示到墙上',()=>{
    api.pin(+stage.value,t.id,preview.value.trim())
    dirty=false;note('已更新中庭展位 '+(+stage.value+1)+'，按 E 打开成果。');stamp='';paint()
   },'ink'))
   controls.replaceChildren(action('预览网站 / 进入游戏',()=>{
    const link=preview.value.trim()
    if(!link)throw Error('请先输入其他端口的本机项目地址。')
    api.pin(+stage.value,t.id,link);dialog.close();api.play(+stage.value,t.project)
   }),action('撤下展位',()=>{api.pin(+stage.value,null);note('已撤下展示，原项目不变。')}))
  }
  sel.onchange=stage.onchange=paint
 }
 function cctv(){
  const screens=el('div','','coCams')
  body.append(el('p','实时轮巡当前楼层。点击画面放大，再点恢复。只渲染虚拟办公室。','coHint'),screens)
  const feeds=[]
  for(let i=0;i<4;i++){
   const n=el('div'),screen=el('canvas'),tag=el('span'),menu=el('select')
   screen.width=416;screen.height=234
   screen.onclick=()=>n.classList.toggle('coSolo')
   n.append(screen,tag,menu);screens.append(n)
   feeds.push({screen,tag,menu})
  }
  let stamp=''
  paint=()=>{
   const seats=api.seats().filter(s=>s.id&&(!key||board.get(s.id)?.project.key===key))
   const token=seats.map(s=>s.id).join('/')
   if(token===stamp&&feeds[0].menu.length)return
   stamp=token
   for(const [i,f] of feeds.entries()){
    const old=f.menu.value
    f.menu.replaceChildren(...['中庭','北侧办公区','南侧办公区','老板办公室'].map((s,j)=>new Option(s,'cam'+j)),...seats.map(s=>new Option(taskName(board.get(s.id)),s.id)))
    f.menu.value=[...f.menu.options].some(o=>o.value===old)?old:(seats[i]?.id||'cam'+i)
   }
  }
  clean=api.camera(feeds)
 }
  function suites(){
  return api.floors(projects(),board.all().filter(t=>book.chiefs[t.project.key]===t.id)
   .map(t=>({owner:t.id,project:t.project.key,key:'suite-'+t.id,name:taskName(t)+' · 主管办公室'})))
 }
 function team(){
  body.append(el('p','周一至今 · 完成 +3，失败和返工各 −1。仅统计本机记录，未参评和全员同分不标记末位。待复核不会自动裁员。','coHint'),
   el('p','奖金为年度游戏积分。每个项目可晋升一名主管，获得独立楼层、专属铭牌和多屏工作站。','coHint'))
  const list=el('div')
  body.append(list)
  let token
  paint=()=>{
   const year=new Date().getFullYear()
   const rows=weekRanks(book,all())
   const stamp=JSON.stringify(rows.map(({t,score,done,failed,rework})=>[year,t.id,taskName(t),score,done,failed,rework,morale(t).label,book.chiefs[t.project.key],book.rewards[t.id]]))
   if(stamp===token)return
   token=stamp
   list.replaceChildren()
   if(!rows.length)list.append(el('p','暂无在线会话。','coHint'))
   for(const [i,{t,eligible,score,review,done,failed,rework}] of rows.entries()){
    const k=t.project.key,chief=book.chiefs[k]===t.id
    const points=book.rewards[t.id]?.year===year?book.rewards[t.id].points:0
    const row=line(el('strong',(eligible?(i+1)+'　':'')+taskName(t)+(chief?' · 主管':'')),
     el('small',t.project.name+'　'+morale(t).label+'　'+(eligible?score+' 分':'未参评')+(review?' · 待复核':'')))
    const valid=()=>{
     if(board.get(t.id)?.project.key!==k||!board.connected())throw Error('会话已变化')
    }
    const tools=line(open(t),action('奖励 100 积分',()=>{
     valid();book.rewards[t.id]={year,points:points+100};save();sync()
    }))
    if(t.number)tools.append(action(chief?'撤任':'晋升主管',()=>{
     valid()
     if(api.floor().startsWith('suite-'))throw Error('请先乘电梯返回总部再调整主管。')
     if(!chief&&book.chiefs[k]&&board.get(book.chiefs[k])&&!confirm('替换本项目现任主管？'))return
     if(chief){
      delete book.chiefs[k]
      if(book.roles[k]===t.id)delete book.roles[k]
     }else book.roles[k]=book.chiefs[k]=t.id
     save();sync()
    }))
    if(chief)tools.append(action('去主管办公室',()=>{
     valid();const f=suites().find(f=>f.owner===t.id)
     if(f&&api.floor()!==f.key){api.travel(f);dialog.close()}
    },'ink'))
    const card=block(row,el('p','完成 '+done+'　失败 '+failed+'　返工 '+rework+'　年度奖金 '+points+' 积分','coExcerpt'),tools)
    card.dataset.member=t.id
    list.append(card)
   }
  }
 }
 function floors(){
  const list=suites()
  body.append(el('p','68F 为全员总部，每个项目另有独立楼层。到电梯内按 E 选层。装饰按楼层保存，切换楼层不会中断会话。','coHint'))
  body.append(line(el('strong','空中会所'),...api.destinations.map(d=>action(d.name,()=>{dialog.close();d.go()}))))
  for(const f of list){
   const ts=board.all().filter(t=>f.owner?t.id===f.owner:!f.key||f.key===t.project.key)
   body.append(block(line(el('strong',f.num+'F　'+f.name),el('small',ts.length+' 人 · '+ts.filter(t=>t.busy).length+' 人工作中'),
    action(api.floor()===f.key?'当前楼层':'乘电梯',()=>{
     if(api.floor()===f.key)return
     api.travel(f);dialog.close()
    },api.floor()===f.key?'':'ink'))))
  }
 }
 function decor(){
  const map=el('canvas','','coMap');map.width=920;map.height=610
  const scene=api.decorate(map,note)
  const target=pick('coItem',scene.items)
  const controls=line(target,action('旋转 90°',()=>scene.rotate(target.value)),action('撤销',()=>scene.undo()),action('恢复本层布局',()=>scene.reset()))
  const themes=line()
  for(const [title,values] of Object.entries(scene.palettes)){
   const select=pick('co'+title,values,scene.selected(title))
   select.onchange=()=>scene.theme(title,select.value)
   themes.append(label(title,select))
  }
  body.append(el('p','拖动地图上的家具，或选中后点空地放置。灰色为固定设施，红色表示位置冲突。','coHint'),themes,controls,map)
  target.onchange=()=>scene.select(target.value)
  scene.onSelect=id=>target.value=id
  clean=scene.close
 }
 function show(next,preferred){
  clean();clean=paint=()=>{};page=next;note('')
  const ps=projects()
  const any=!['lead','chain','interview','handoff'].includes(page)
  key=preferred??(init?project.value:api.floor())
  if(!ps.some(p=>p.key===key)){
   const eligible=['lead','chain'].includes(page)&&ps.find(p=>board.all().filter(t=>t.number&&ready(t)&&t.project.key===p.key).length>=2)
   key=any?'':eligible?.key||ps[0]?.key||''
  }
  init=true
  project.replaceChildren(...(any?[new Option('全公司','')]:[]),...ps.map(p=>new Option(p.name+(ps.filter(x=>x.name===p.name).length>1?' · '+p.key.slice(0,5):''),p.key)))
  project.value=key;project.hidden=['lift','decor'].includes(page)
  dialog.dataset.page=page
  for(const b of nav.children)b.setAttribute('aria-pressed',String(b.dataset.page===page))
  $('coTitle').textContent=pages[page]
  body.replaceChildren()
  if(!dialog.open){api.prepare();dialog.showModal()}
  const actions={overview,lead:pipeline,chain:pipeline,handoff,watch,team,finance,radio,interview,cctv,decor,lift:floors,gallery,report:finance,phone}
  actions[page]();paint();body.scrollTop=0
 }
 for(const [id,name] of Object.entries(pages)){
  const b=action(name,()=>show(id));b.dataset.page=id;nav.append(b)
 }
 project.onchange=()=>show(page,project.value)
 $('coRefresh').onclick=()=>show(page)
 $('coExit').onclick=()=>dialog.close()
 dialog.onclose=()=>{clean();clean=paint=()=>{};save()}
 $('coRunning').onclick=()=>show('overview','')
 $('coOpen').onclick=$('coMenu').onclick=()=>show('overview',api.floor())
 $('coMobile').onclick=()=>show('phone',api.floor())
 return {show,sync,transfer(id){chosen=id;show('handoff',board.get(id)?.project.key)}}
}
