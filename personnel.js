// The roster is a view of the session directory, never a separate population.
export function personnel(board,scene){
 const $=id=>document.getElementById(id)
 const dialog=$('people'),decision=$('hrDecision'),form=$('hireForm')
 const source=$('hireAgent'),project=$('hireProject'),filter=$('hrProject'),sort=$('hrSort')
 const cell=(tag,value)=>{
  const node=document.createElement(tag)
  node.textContent=value
  return node
 }
 const action=(label,click)=>{
  const b=cell('button',label)
  b.type='button';b.onclick=click
  return b
 }
 const note=text=>$('hrMessage').textContent=text
 const display=t=>[board.who(t)||t.hireName||t.provider,t.provider,t.number?'#'+t.number:t.ref||'外部'].join('  ·  ')
 const task=t=>t.current||t.title||t.messages?.findLast(m=>m.role==='user')?.text||''
 const version=t=>t.round||t.version||t.turnKey
 const fmt=n=>n==null?'—':n.toLocaleString('zh-CN')
 let tab='review',signature='',sending=false
 function fill(select,items,preferred){
  const prev=preferred||select.value
  if(items.length!==select.length||items.some(([value,label],i)=>select[i]?.value!==value||select[i]?.text!==label)){
   select.replaceChildren(...items.map(([value,label])=>new Option(label,value)))
  }
  if(items.some(([value])=>value===prev))select.value=prev
 }
 function recruit(){
  const providers=Object.entries(board.sources()).filter(([,enabled])=>enabled)
  fill(source,providers.map(([id])=>[id,id]))
  fill(project,board.projects().map(t=>[t.key,t.name]))
  const custom=source.value==='Codex'||source.value==='WorkBuddy'
  $('modelRow').hidden=!custom
  $('hireModel').disabled=!custom
  $('hireModel').placeholder=source.value==='WorkBuddy'?'留空用默认；输入或选择模型 ID':'留空使用本机默认模型'
  if($('hirePermRow'))$('hirePermRow').hidden=source.value!=='WorkBuddy'
  if(source.value==='WorkBuddy'&&!modelsLoaded){
   modelsLoaded=true
   if(typeof fetch==='function')fetch('/workbuddy/models').then(r=>r.json()).then(d=>{
    const list=$('wbModelList');if(!list)return
    list.replaceChildren(...(d.models||[]).map(m=>{const o=document.createElement('option');o.value=m.id;o.label=m.name;return o}))
   }).catch(()=>{modelsLoaded=false})
  }
  $('hirePath').textContent=board.projects().find(t=>t.key===project.value)?.cwd||''
  $('hireSend').disabled=sending||!source.value||!project.value||!board.connected()
  if(!providers.length)note('尚未检测到可用工具，请在接入诊断中检查本机配置。')
 }
 function draw(){
  if(!dialog.open)return
  if(tab==='hire')return recruit()
  const history=tab==='history',detached=board.detached()
  const list=history?[...detached,...board.departures()]:board.all()
  fill(filter,[['','所有项目'],...[...new Map(list.map(t=>[t.project.key,t.project.name]))]])
  const tasks=list.filter(t=>!filter.value||t.project.key===filter.value)
  const score=t=>sort.value==='token'?t.usage?.total??-1:board.record(t)[sort.value]
  if(sort.value!=='default')tasks.sort((a,b)=>score(b)-score(a))
  const stamp=JSON.stringify([tab,board.connected(),tasks.map(t=>[t.id,t.status,t.model,display(t),t.project.key,version(t),t.control,t.departing,t.usage?.total,board.record(t),task(t)])])
  if(signature===stamp)return
  signature=stamp
  const summary=$('hrSummary'),rows=$('hrRows')
  const sum=k=>tasks.reduce((n,t)=>n+board.record(t)[k],0)
  const tokens=tasks.filter(t=>t.usage?.total!=null)
  $('hrHeadline').textContent=history?'离职记录':'绩效考核'
  summary.replaceChildren()
  for(const [label,value] of [[history?'离职 / 移出':'当前员工',tasks.length],['完成轮次',sum('done')],['下发返工',sum('rework')],['已上报 Token',tokens.length?tokens.reduce((n,t)=>n+t.usage.total,0):null]]){
   const tile=cell('div','')
   tile.append(cell('small',label),cell('strong',fmt(value)))
   summary.append(tile)
  }
  rows.replaceChildren()
  for(const t of tasks){
   const tr=cell('tr',''),m=board.record(t)
   const who=cell('td',''),name=history?(t.hireName||t.provider):(board.who(t)||t.provider)
   who.append(cell('strong',name),cell('small',[t.provider,t.number?'#'+t.number:t.ref||'外部',t.model===t.provider?'':t.model].filter(Boolean).join(' · ')))
   who.title=task(t)
   const status=history?(t.number?(t.dismissed?'已裁员':'已关闭'):'已移出'):t.departing?'离职中':t.status
   tr.dataset.session=t.id
   tr.append(who,cell('td',t.project.name),cell('td',status))
   for(const n of [m.done,m.rework,m.failed,m.stopped,t.usage?.total])tr.append(cell('td',fmt(n)))
   const ops=cell('td','')
   if(t.number)ops.append(action('简历',()=>window.dispatchEvent(new CustomEvent('office-projects',{detail:{key:t.project.key,person:t.id}}))))
   if(history){
    if(!t.number)ops.append(action('重新接入',()=>{board.detach(t.id,false);show('review')}))
    else ops.append(cell('small',new Date(t.endedAt).toLocaleString('zh-CN')))
   }else{
    ops.append(action('会话',()=>{dialog.close();scene.show(t.id)}),action('巡视',()=>{
     const error=scene.visit(t.id)
     if(error)note(error)
     else dialog.close()
    }))
    if(t.number)ops.append(action('交接',()=>{dialog.close();scene.transfer(t.id)}))
    if(t.status==='已完成'&&!t.busy&&(t.number||t.control)&&!t.stopOnly&&!t.worker)
     ops.append(action('返工',()=>confirmAction(t,true)))
    const remove=action(t.number?'裁员':'移出',()=>confirmAction(t,false))
    remove.className='hrRemove';remove.disabled=!!t.departing||!board.connected()
    ops.append(remove)
   }
   tr.append(ops);rows.append(tr)
  }
  $('hrEmpty').hidden=!!tasks.length
  $('hrEmpty').textContent=history?'暂无离职记录。':'暂无员工。点「招聘」创建真实会话。'
  $('hrLegend').textContent=history?'最近 120 条办公室离职记录保留至服务重启。移出的外部会话仍在原客户端运行，在线时可重新接入。':
   '完成按成功结束的轮次统计，不代表验收通过。返工只计已提交的返工指令。办公室会话从创建起统计，外部会话仅计本页观察到的可识别轮次。Token 使用客户端累计值，未上报显示 —。'
 }
 function show(next){
  tab=next;signature='';note('')
  for(const b of dialog.querySelectorAll('[data-hr]'))b.setAttribute('aria-pressed',String(b.dataset.hr===tab))
  $('hrHire').hidden=tab!=='hire';$('hrRoster').hidden=tab==='hire'
  if(!dialog.open){scene.prepare();dialog.showModal()}
  draw()
 }
 function confirmAction(t,revision){
  const id=t.id,round=version(t)
  const text=$('hrRevision'),button=$('hrConfirm')
  $('hrTitle').textContent=revision?'退回返工':t.number?'确认裁员？':'从办公室移出？'
  $('hrPerson').textContent=display(t)+'　/　'+t.project.name+'\n'+task(t).slice(0,125)
  $('hrWarning').textContent=revision?'向同一真实会话发送修改要求，可能消耗额度或改动文件。':t.number?
   '将中断这名员工的当前工作，取消排队指令并关闭会话。关闭后不能在办公室继续该会话，已写入的文件不会回滚。':
   '仅在本浏览器隐藏。不会停止或删除外部会话，可在离职记录中重新接入。'
  text.hidden=!revision;text.value=''
  button.textContent=revision?'发送返工要求':t.number?'确认裁员':'确认移出'
  button.disabled=false
  button.onclick=async()=>{
   const current=board.get(id)
   if(!current||version(current)!==round){decision.close();note('会话已变化，请重新选择。');return}
   if(revision&&!text.value.trim()){text.focus();return}
   button.disabled=true
   try{
    if(revision)await board.send('rework',id,'请根据以下验收意见返工：\n'+text.value.trim())
    else if(t.number)await board.send('dismiss',id)
    else board.detach(id,true)
    note(revision?'已提交返工要求。':t.number?'已提交裁员，等待会话关闭。':'已移出，原客户端继续运行。')
    if(!revision&&t.number){dialog.close();scene.follow(id)}
   }catch(e){note(e.message)}
   finally{decision.close();draw()}
  }
  decision.showModal()
  ;(revision?text:$('hrCancel')).focus()
 }
 form.onsubmit=async e=>{
  e.preventDefault()
  if(sending||!$('hireTask').value.trim())return note('请先填写首份任务。')
  sending=true;recruit();note('正在创建会话…')
  try{
   const id=await board.hire(project.value,source.value,$('hireName').value.trim(),(source.value==='Codex'||source.value==='WorkBuddy')?$('hireModel').value.trim():'',$('hireTask').value.trim(),source.value==='WorkBuddy'&&$('hirePerm')?$('hirePerm').value:'')
   $('hireTask').value=$('hireName').value=''
   if(dialog.open){dialog.close();scene.show(id)}
  }catch(e){note(e.message)}
  finally{sending=false;recruit()}
 }
 $('hrCancel').onclick=()=>decision.close()
 dialog.querySelector('.exitStudio').onclick=()=>dialog.close()
 for(const b of dialog.querySelectorAll('[data-hr]'))b.onclick=()=>show(b.dataset.hr)
 $('openPeople').onclick=$('staffOffice').onclick=()=>show('review')
 source.onchange=project.onchange=recruit
 filter.onchange=sort.onchange=draw
 return {open:()=>show('review'),recruit:()=>show('hire'),sync:draw}
}
