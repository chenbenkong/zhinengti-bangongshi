const $=s=>document.querySelector(s)
const active=t=>t.busy??['工作中','停止中'].includes(t.status)
const stageNames={think:'思考中',code:'编辑代码',image:'生成图片',review:'查看图片',test:'运行测试',read:'查阅资料',terminal:'执行命令',reply:'正在回复',work:'工作中',wait:'等待确认',error:'出错',done:'本轮结束',report:'本轮汇报',idle:'待命',stop:'已停止',stopping:'停止中',conflict:'多个来源'}
export function phaseOf(t){
 if(!t)return 'idle'
 const terminal={'等待确认':'wait','多个来源':'conflict','出错':'error','已完成':'done','已停止':'stop','停止中':'stopping'}
 if(Object.hasOwn(terminal,t.status))return terminal[t.status]
 if(!active(t))return 'idle'
 return ['think','code','image','review','test','read','terminal','reply'].includes(t.stage)?t.stage:t.stream?'reply':'work'
}
export function phaseName(t){return stageNames[t?.behavior||phaseOf(t)]}
// Status history follows the conversation, including when it changes seats.
// A loaded archive is not a new completion, and an idle/disconnected worker
// does not imply success. Keep reports readable beyond the brief gesture.
export function workHistory(){
 const seen=new Map(),alerts=new Map()
 function update(tasks,now){
  const current=new Set()
  for(const t of tasks){
   const phase=phaseOf(t),old=seen.get(t.id)
   current.add(t.id)
   if(!old||old.phase!==phase){
    alerts.delete(t.id)
    const done=phase==='done'&&old?.running
    if(done||phase==='wait'||phase==='error')alerts.set(t.id,{phase,until:done?now+24000:Infinity})
    seen.set(t.id,{phase,running:!!active(t)&&phase!=='stopping',report:done?now+8500:0})
   }
   t.behavior=seen.get(t.id).report>now?'report':phase
   if(alerts.get(t.id)?.until<=now)alerts.delete(t.id)
  }
  for(const id of seen.keys())if(!current.has(id)){seen.delete(id);alerts.delete(id)}
  return [...alerts].sort((a,b)=>Number(a[1].phase==='done')-Number(b[1].phase==='done')).map(([id])=>id)
 }
 return {update,dismiss:id=>alerts.delete(id)}
}
function iconFor(node,provider){
 const id=({Codex:'code',DeepSeek:'wave',DSH:'wave',Claude:'spark',Antigravity:'orbit',WorkBuddy:'spark'})[provider]||(provider?'code':'plus')
 if(node.dataset.symbol===id)return
 node.dataset.symbol=id
 const ns='http://www.w3.org/2000/svg'
 const svg=document.createElementNS(ns,'svg'),use=document.createElementNS(ns,'use')
 svg.setAttribute('class','ico')
 svg.setAttribute('aria-hidden','true')
 use.setAttribute('href','#i-'+id)
 svg.append(use);node.replaceChildren(svg)
}
export function taskPanel(change,seatName){
 const picker=$('#deskAgent'),workspace=$('#workspace'),input=$('aside textarea'),rows=$('#taskRows'),modelRow=$('#deskModelRow'),modelPicker=$('#deskModel'),permRow=$('#deskPermRow'),permPicker=$('#deskPerm')
 const owned=new Map(),external=new Map(),projects=new Map(),drafts=new Map(),pending=new Set()
 const past=new Map(),hidden=new Set(),observed=new Map(),jobs=new Map()
 function remember(job){
  const before=jobs.get(job.id)
  if(before&&(!before.running||before.updatedAt>job.updatedAt))return
  jobs.set(job.id,job)
  const history=[...jobs.values()].filter(j=>!j.running).sort((a,b)=>b.endedAt-a.endedAt)
  for(const j of history.slice(24))jobs.delete(j.id)
 }
 async function workflow(action,payload){
  if(!online)throw Error('办公室服务未连接')
  const r=await fetch('/workflow/'+action,{method:'POST',headers:{'Content-Type':'text/plain'},body:JSON.stringify(payload)})
  if(!r.ok)throw Error(await r.text()||'后台请求失败')
  const job=await r.json()
  remember(job);sync()
  return job.id
 }
 const store='office-detached-v1'
 try{for(const id of JSON.parse(localStorage.getItem(store)||'[]'))hidden.add(id)}catch{}
 const record=t=>{
  if(t.metrics)return t.metrics
  if(!observed.has(t.id))observed.set(t.id,{done:0,stopped:0,failed:0,rework:0,seen:new Set()})
  const data=observed.get(t.id)
  const category=({'已完成':'done','出错':'failed','已停止':'stopped'})[t.status]
  const turn=t.turnKey||t.delivery?.round||t.startedAt||t.version||t.messages?.findLast(m=>m.role==='user')?.at
  if(category&&turn&&!data.seen.has(turn)){
   data.seen.add(turn);data[category]++
  }
  return data
 }
 function detach(id,remove){
  if(remove&&!external.has(id))throw Error('原会话已离线')
  if(pending.has(id))throw Error('操作处理中')
  if(remove){hidden.add(id);window.dispatchEvent(new CustomEvent('office-depart',{detail:id}))}
  else hidden.delete(id)
  try{localStorage.setItem(store,JSON.stringify([...hidden]))}catch{}
  if(remove&&selected===id)select()
  sync()
 }
 let modelsLoaded=false
 async function loadModels(){
  if(modelsLoaded||!modelPicker)return
  modelsLoaded=true
  try{
   const res=await fetch('/workbuddy/models')
   const data=await res.json()
   const list=data.models||[]
   const counts={}
   for(const m of list)counts[m.name]=(counts[m.name]||0)+1
   modelPicker.replaceChildren(new Option('自动（默认模型）',''),...list.map(m=>{
    const tag=m.credits?String(m.credits).replace(/^x([\d.]+).*$/,(s,n)=>Number(n)===0?' · 免费':' · 倍率 '+n):''
    const name=m.name+(counts[m.name]>1?'（'+m.id+'）':'')
    const option=new Option(name+tag,m.id)
    option.title=(m.description?m.description+' · ':'')+'模型 ID：'+m.id
    return option
   }))
  }catch{modelsLoaded=false}
 }
 async function hire(project,provider,name,model,task,permission){
  if(!online||!projects.has(project)||!providers[provider])throw Error('请确认项目和本机 Agent 可用')
  const r=await fetch('/hire/'+project+'/'+encodeURIComponent(provider),{method:'POST',headers:{'Content-Type':'text/plain'},body:JSON.stringify({name,model,task,permission})})
  const id=await r.text()
  if(!r.ok)throw Error(id||'招聘失败')
  return id
 }
 let selected='',providers={},online=false,lead='',lastRows='',view='messages'
 const get=id=>owned.get(id)||(!hidden.has(id)?external.get(id):undefined)
 const all=()=>[...owned.values(),...[...external.values()].filter(t=>!hidden.has(t.id))]
 const project=()=>get(selected)?.project||projects.get(workspace.value)?.project
 function select(id=''){
  if(selected!==id){
   drafts.set(selected,input.value)
   selected=id
   input.value=drafts.get(id)||''
   view='messages'
   $('#error').textContent=''
  }
  render()
  rows.querySelector('[aria-pressed=true]')?.scrollIntoView({block:'nearest'})
 }
 const feedback=new Map()
 let filter='all',firstScan=true,transcriptKey='',lastSelection='',syncProblem=false
 const group=t=>['等待确认','出错','多个来源'].includes(t.status)?'issue':active(t)?'work':'idle'
 const shortTime=at=>at?new Date(at).toLocaleTimeString('zh-CN',{hour:'2-digit',minute:'2-digit',hour12:false}):''
 const who=t=>seatName(t.id)||t.hireName||(t.id===lead?'Alex':null)
 const brief=t=>t.current||t.title||t.messages?.findLast(m=>m.text)?.text||t.answer||'此会话未提供正文'
 const mode=t=>t.number?'#'+t.number:t.mode==='editor'?'编辑器':t.desktopStop?'桌面':t.mode==='queue'?'队列':t.mode==='background'?'后台':t.control?'联动':'只读'
 const element=(name,cls,value)=>{
  const el=document.createElement(name)
  if(cls)el.className=cls
  if(value!=null)el.textContent=value
  return el
 }
 function list(){
  const items=all(),groups=new Map(),counts={all:0,work:0,idle:0,issue:0}
  const query=$('#agentSearch').value.trim().toLowerCase()
  for(const t of items){
   const kind=group(t)
   if(query&&![t.provider,t.project.name,t.model,t.ref,who(t),brief(t),t.answer,...(t.messages||[]).map(m=>m.text)].some(v=>v?.toLowerCase().includes(query)))continue
   counts.all++
   counts[kind]++
   if(filter!=='all'&&kind!==filter)continue
   if(!groups.has(t.project.key))groups.set(t.project.key,[])
   groups.get(t.project.key).push(t)
  }
  for(const b of document.querySelectorAll('#filters button')){
   const key=b.dataset.status
   b.textContent=({all:'全部',work:'工作中',idle:'空闲',issue:'需关注'})[key]+' '+counts[key]
   b.setAttribute('aria-pressed',String(key===filter))
  }
  const totalWork=items.filter(t=>group(t)==='work').length,totalIssues=items.filter(t=>group(t)==='issue').length
  $('#taskCount').textContent=!online?'服务离线':syncProblem?'外部会话同步失败':items.length+' 个会话　'+totalWork+' 工作中'+(totalIssues?'　'+totalIssues+' 需关注':'')
  const entries=[]
  for(const [key,tasks] of groups){
   const p=tasks[0].project
   const duplicate=[...groups.values()].filter(ts=>ts[0].project.name===p.name).length>1
   entries.push([null,p.name+(duplicate?' · '+key.slice(0,5):''),p.cwd,tasks.length])
   for(const t of tasks){
    const seat=who(t)
    const tag=[t.provider,mode(t),t.ref].filter(Boolean).join(' · ')
    entries.push([t.id,t.provider,brief(t).replace(/\s+/g,' ').slice(0,150),phaseName(t)+(t.queued?' +'+t.queued:''),tag,shortTime(t.updatedAt||t.startedAt),group(t),seat])
   }
  }
  $('#revealSession').hidden=!get(selected)||entries.some(([id])=>id===selected)
  const token=JSON.stringify(entries)+String(!!items.length)
  if(lastRows!==token){
   const top=rows.scrollTop
   lastRows=token
   rows.replaceChildren(...entries.map(([id,title,detail,status,tag,time,kind,seat])=>{
    if(!id){
     const label=element('small','projectTitle','')
     label.append(element('span','',title),element('em','',status))
     label.title=detail||title
     return label
    }
    const b=element('button',kind==='work'?'running':'')
    b.dataset.task=id;b.classList.toggle('problem',kind==='issue')
    if(kind==='issue')b.dataset.issue=get(id)?.status==='出错'?'error':'wait'
    const line=element('span','agentLine'),icon=element('span','agentIcon','')
    iconFor(icon,title)
    line.append(icon,element('strong','',seat||title),element('span','health',status))
    const meta=element('span','taskMeta')
    meta.append(element('span','',tag),element('time','',time))
    b.append(line,element('span','taskAbstract',detail),meta)
    b.title=detail;b.onclick=()=>select(id)
    return b
   }))
   if(!entries.length)rows.append(element('small','',items.length?'没有匹配的会话':'暂无会话'))
   rows.scrollTop=top
  }
  for(const b of rows.querySelectorAll('button'))b.setAttribute('aria-pressed',String(selected===b.dataset.task))
 }
 function transcript(task){
  const out=$('aside pre')
  out.hidden=$('#taskTabs').hidden=!task
  $('#emptyTask').hidden=!!task
  $('#log').hidden=$('#diff').hidden=$('#inspectAlex').hidden=!task?.number
  if(!task){transcriptKey='';lastSelection='';out.replaceChildren();return}
  for(const tab of ['messages','log','diff'])$('#'+tab).classList.toggle('active',view===tab)
  const messages=[...(task.messages||[])]
  if(task.stream)messages.push({role:'assistant',text:task.stream,at:task.updatedAt})
  if(!messages.length&&task.answer)messages.push({role:'assistant',text:task.answer})
  const content=view==='messages'?messages:task[view]||(view==='diff'?'任务结束后显示整个项目的 Git 改动。':'等待输出')
  const signature=JSON.stringify([task.id,view,content])
  if(signature===transcriptKey)return
  const reset=lastSelection!==selected+view
  const follow=reset||out.scrollHeight-out.scrollTop-out.clientHeight<75
  const scroll=out.scrollTop
  lastSelection=selected+view
  transcriptKey=signature
  out.classList.toggle('code',view!=='messages')
  if(view!=='messages')out.textContent=content
  else if(!messages.length)out.textContent=task.title||'当前连接只提供运行状态，未提供会话正文。'
  else out.replaceChildren(...messages.map(m=>{
   const user=m.role==='user'
   const line=element('span','bubble '+(user?'user':'assistant'))
   const byline=element('small','',user?'你':task.provider)
   byline.append(element('time','',shortTime(m.at)))
   line.append(byline)
   if(m.text)line.append(element('span','',m.text))
   if(m.image){
    const img=element('img')
    img.alt='会话图片';img.loading='lazy';img.src=m.image.url
    img.onclick=()=>showImage(m.image,m.text)
    img.onload=()=>{if(follow&&out.contains(img))out.scrollTop=out.scrollHeight}
    line.append(img)
   }
   return line
  }))
  out.scrollTop=follow&&view!=='diff'?out.scrollHeight:reset?0:scroll
 }
 function showImage(image,text){
  const img=$('#result')
  img.hidden=!image
  if(image)img.src=image.url
  else img.removeAttribute('src')
  $('#content').textContent=text||''
  $('#viewer').showModal()
 }
 function render(){
  list()
  const task=get(selected),newTask=!selected,readOnly=!newTask&&!task?.number&&!task?.control
  const working=task?.status==='工作中',busy=task&&active(task)
  const disabled=!online||pending.has(selected)
  if(modelRow){
   const show=newTask&&picker.value==='WorkBuddy'
   modelRow.hidden=!show
   if(permRow)permRow.hidden=!show
   if(show)loadModels()
  }
  const name=task?.provider||picker.value
  const available=providers[name]
  const queueOnly=task?.mode==='queue',background=task?.mode==='background'
  const queued=queueOnly||task?.mode==='editor'||task?.number&&name!=='Codex'
  $('#dispatch').hidden=!newTask
  $('#run').hidden=!newTask
  $('#run').disabled=disabled||!available||!workspace.value
  const waiting=task?.status==='等待确认'
  $('#steer').hidden=newTask||readOnly||!!task?.stopOnly||waiting||!!task?.tempJob
  $('#steer').disabled=disabled||busy&&(!working||task?.canSteer===false)
  $('#steer').textContent=(queueOnly||working&&queued)?'排队追加':background&&busy?'中断并追加':'发送消息'
  $('#stop').hidden=queueOnly&&!task?.desktopStop||readOnly||!(busy||task?.worker)
  $('#stop').textContent=task?.desktopStop&&pending.has(selected)?'处理中…':'中断'
  $('#openDesktop').hidden=!queueOnly||!task?.desktop||!busy||readOnly
  $('#openDesktop').disabled=disabled
  $('#stop').disabled=disabled||!working&&!task?.worker&&task?.status!=='等待确认'
  $('#resume').hidden=newTask||readOnly||busy
  $('#resume').textContent=queueOnly?'排队继续':'继续'
  $('#resume').disabled=disabled
  $('#closeTask').hidden=!task?.number||busy
  $('#closeTask').disabled=disabled
  input.hidden=readOnly||!!task?.stopOnly||waiting||!!task?.tempJob
  $('#urge').hidden=input.hidden||newTask
  input.placeholder=readOnly?'':newTask?'写下要交给 '+name+' 的任务…':working&&queued?'追加指令，将在本轮结束后发送…':'给 '+(who(task)||name)+' 发消息…'
  $('#taskTitle').textContent=task?who(task)||task.provider:newTask?'新任务':'会话已离线'
  $('#watchDesk').hidden=!task
  const phase=$('#taskPhase')
  phase.hidden=!task
  phase.textContent=task?phaseName(task):''
  phase.dataset.kind=task?group(task):''
  iconFor($('#taskIcon'),task?.provider)
  $('#taskIcon').hidden=!task&&!newTask
  $('#emptyTask span').textContent=newTask?'在下方写任务，发送后将新建一条 '+name+' 会话。':'请从左侧选择其他会话。'
  $('#planTeam').hidden=!newTask
  const next=$('#taskNext')
  next.hidden=true
  $('#inlineRequest').hidden=true
  function hint(title,text,action,fn,tone){
   next.hidden=false;next.dataset.tone=tone
   next.querySelector('strong').textContent=title
   next.querySelector('span').textContent=text
   const b=next.querySelector('button')
   b.hidden=!action;b.textContent=action||'';b.onclick=fn
  }
  if(waiting){
   const can=task.approvals?.length
   hint('等待你的授权',can?task.approvals[0].title+' · 确认后才能继续':'请在原客户端处理这次请求。',can?'查看并审批':'',()=>$('#openOps').dispatchEvent(new CustomEvent('approval',{detail:task.id})),'wait')
   if(can===1&&task.number){
    const request=task.approvals[0]
    const block=$('#inlineRequest')
    block.hidden=false
    const code=block.querySelector('code')
    if(code.textContent!==request.detail)code.textContent=request.detail
    const deny=$('#inlineDeny'),allow=$('#inlineAllow')
    deny.disabled=allow.disabled=disabled
    allow.hidden=!request.allow
    const decide=async action=>{
     if(!confirm((action==='allow'?'仅允许一次':'拒绝请求')+' · '+task.project.name+' / '+(who(task)||task.provider)+'\n'+request.detail))return
     const live=get(task.id)
     if(!live||live.round!==task.round||!live.approvals?.some(a=>a.key===request.key))return render()
     try{await send('decision',task.id,JSON.stringify({key:request.key,action}))}
     catch(e){$('#error').textContent=e.message}
    }
    deny.onclick=()=>decide('deny')
    allow.onclick=()=>decide('allow')
   }
  }else if(task?.status==='出错')hint('本轮出错',(task.problem||'查看记录，修改要求后重新发送。').slice(0,140),task.number?'查看日志':'',()=>$('#log').click(),'error')
  else if(task?.number&&task.status==='已完成')hint('本轮已交付','查看执行结果和代码差异，可接受或返工。','查看交付',()=>showProjects({ref:task.id+'/'+task.round}),'done')
  else if(task?.tempJob)hint('临时团队执行中','本阶段完成后会自动释放会话。','查看团队',()=>showProjects({tab:2}),'done')
  $('.sendHint').hidden=input.hidden
  $('.sendHint').textContent=(/Mac/.test(navigator.platform)?'⌘':'Ctrl')+' ↵'
  const permLabels={acceptEdits:'自动改文件',bypassPermissions:'完全放行',default:'默认权限',plan:'仅规划',dontAsk:'免询问',auto:'自动模式'}
  const path=task?[task.project.name,task.provider,task.model!==name?task.model:null,task.provider==='WorkBuddy'&&task.permission?permLabels[task.permission]||task.permission:null,mode(task),task.ref].filter(Boolean).join('  /  '):newTask?project()?.cwd:''
  $('#path').textContent=path||''
  $('#path').title=task?.project.cwd||path||''
  $('#composer').hidden=readOnly
  const note=feedback.get(selected)
  if(note&&task?.messages){
   const i=task.messages.findLastIndex(m=>m.role==='user'&&m.at>=note.at-1500&&m.text?.trim()===note.text.trim())
   if(i>=0)note.label=task.messages.slice(i+1).some(m=>m.role==='assistant')?'收到回复 · '+shortTime(task.messages.at(-1).at):'原会话已收到 · '+shortTime(task.messages[i].at)
  }
  $('#receipt').textContent=note?.label||''
  $('#agentInfo').textContent=!task&&!newTask?'':readOnly?'只读会话，请在原客户端操作。':
   task?.desktopStop?'追加指令会排队。中断只针对当前轮次，收到中断记录后才会更新状态。':
   queueOnly&&task.desktop&&busy?'桌面端未开放中断接口。可排队追加，或打开原会话手动停止。':
   queueOnly?'发送到原线程的队列。若原客户端已关闭，需在 Codex 中重新打开该会话。':
   background?(task.canSteer===false?'请在原客户端处理权限确认。':'使用 Claude Code 后台会话。追加或继续会先停止原进程，再用同一会话 ID 接续，回复在 Claude 中。'):
   task?.mode==='editor'?'通过 ACP 操作编辑器的原会话。执行中追加会排队，中断会清空待执行指令。':
   task?.mode==='opencode'?'向本机 OpenCode 服务的原会话发送请求，执行进度和回复见原客户端。':
   task?.control?'消息会直接发到原 Codex 会话。':
   !available?'未检测到 '+name+'，请检查本机 CLI 或 API 配置。':
   ({Codex:'可在执行中追加指令，中断后可继续。',Claude:'使用本机 Claude 会话，执行中追加的指令将排队。',Antigravity:'使用本机 agy，按会话 ID 继续。没有 ID 时使用近期记录。',DSH:'使用本机 DeepSeek Harness headless 模式，按会话 ID 继续；待人工审批的工具调用会被拒绝。',WorkBuddy:'使用本机 WorkBuddy CLI 的无界面模式，按会话继续；沿用本机 WorkBuddy 的登录与工具权限设置。',DeepSeek:'仅向 DeepSeek 发送此会话文字，按账户计费，无文件操作。'})[name]||'通过本机 ACP 会话执行。运行中追加会排队，授权请求请在「审批与异常」处理。'
  if(waiting||task?.tempJob)$('#agentInfo').textContent=''
  else if(task?.usage?.credit!=null)$('#agentInfo').textContent+=' 本会话累计消耗 '+(Math.round(task.usage.credit*100)/100).toLocaleString('zh-CN')+' 积分。'
  transcript(task)
  const image=task?.image
  $('#output').hidden=!image
  $('#output').textContent=image?'查看会话图片 ↗':''
  $('#output').onclick=()=>showImage(image,task?.answer||'')
 }
 const history=workHistory(),inbox=$('#officeReports')
 let noticeKey=''
 function reports(ids){
  const items=ids.slice(0,3).map(id=>{
   const task=get(id),phase=phaseOf(task)
   const headline=(who(task)||task.provider)+' · '+task.project.name
   const last=task.messages?.at(-1)
   const detail=phase==='done'?task.answer||(last?.role==='assistant'&&last.text)||'查看本轮产出':
   phase==='wait'?(task.approvals?.[0]?.title||'请在原客户端确认'):'查看会话与错误信息'
   return [id,phase,headline,detail.replace(/\s+/g,' ').slice(0,98)]
  })
  const token=JSON.stringify([items,ids.length])
  if(token===noticeKey)return
  noticeKey=token
  inbox.replaceChildren()
  for(const [id,phase,headline,detail] of items){
   const card=element('div',phase),open=element('button','reportOpen',''),close=element('button','reportDismiss','×')
   open.append(element('b','',stageNames[phase]),element('strong','',headline),element('span','',detail))
   open.onclick=()=>{
    if(!get(id))return
    $('#agentSearch').value='';filter='all'
    if(phase==='wait'&&get(id)?.approvals?.length)$('#openOps').dispatchEvent(new CustomEvent('approval',{detail:id}))
    else{$('#state').click();select(id)}
    history.dismiss(id);sync()
   }
   if(!inbox.childElementCount)open.append(element('kbd','','J'))
   close.setAttribute('aria-label','收起提醒')
   close.onclick=()=>{history.dismiss(id);sync()}
   card.append(open,close);inbox.append(card)
  }
  if(ids.length>3)inbox.append(element('small','','另有 '+(ids.length-3)+' 条提醒'))
 }
 let floorKey='',suiteOwner=''
 function sync(snapshot=false){
  for(const t of all())record(t)
  const notices=history.update(all(),performance.now())
  const home=projects.get(floorKey)||projects.values().next().value
  const here=all().filter(t=>suiteOwner?t.id===suiteOwner:!floorKey||t.project.key===floorKey)
  const tasks=here.filter(t=>t.number)
  const local=tasks.filter(t=>t.project.key===home?.project.key)
  const current=local.find(t=>t.id===lead)||local.find(active)||local.at(-1)
  // The centre seat belongs to a real session even when all jobs are external.
  const fallback=!current?(here.find(t=>t.id===lead)||here.find(active)||here[0]):null
  lead=current?.id||fallback?.id||''
  const state={status:'待命',...home,...(current||fallback),image:(current||fallback)?.image,source:(current||fallback)?.source,providers,conversation:lead,cwd:home?.project.cwd}
  change({online,state,snapshot,workspaces:[...projects.values()],local:home?.project,
   agents:here.filter(t=>t.id!==lead).sort((a,b)=>Number(active(b))-Number(active(a)))
    .map(t=>({id:t.id,project:t.project,provider:t.provider,model:t.model,title:t.current||t.title,number:t.number,
     control:t.control&&!t.stopOnly,busy:active(t),status:t.status,reporting:t.behavior==='report'})),
   total:all().length,count:all().filter(t=>group(t)==='work').length,issues:all().filter(t=>group(t)==='issue').length})
  reports(notices)
  render()
 }
 let pollVersion=0,scanning=0
 async function scan(){
  scanning++
  const v=++pollVersion
  try{
   const r=await fetch('/activity',{cache:'no-store'})
   if(!r.ok)throw Error()
   const data=await r.json()
   if(v!==pollVersion)return
   syncProblem=false
   external.clear()
   for(const a of data.agents)external.set(a.id,a)
   if(firstScan&&!selected&&!input.value&&!owned.size&&all().length)select((all().find(active)||all()[0]).id)
   firstScan=false
   sync()
  }catch{
   if(v===pollVersion){syncProblem=true;external.clear();sync()}
  }finally{scanning--}
 }
 async function send(action,id=selected,text=''){
  const task=get(id),create=action==='run'
  const externalRevision=action==='rework'&&!task?.number
  if(externalRevision)action='steer'
  if(!online||pending.has(id))throw Error('服务未连接或操作正在进行')
  if(!create&&(!task||!task.number&&!task.control))throw Error('此会话不可控制')
  let path=create?'/run/'+workspace.value+'/'+picker.value:'/'+action+'/'+id+'/'+(task.round||task.version)
  const sentAt=Date.now()
  pending.add(id);render()
  try{
   if(task?.turnKey&&action==='steer'&&active(task)){
    // An answer may have arrived since the last poll. Only follow the
    // busy -> idle transition of that exact turn, never a new turn.
    await scan()
    const current=get(id)
    if(current?.control&&current.turnKey===task.turnKey&&!active(current))path='/steer/'+id+'/'+current.version
   }
   const headers={'Content-Type':'text/plain'}
   if(create&&picker.value==='WorkBuddy'&&modelPicker&&modelPicker.value)headers['X-SYA-Model']=modelPicker.value
   if(create&&picker.value==='WorkBuddy'&&permPicker)headers['X-SYA-Permission']=permPicker.value
   const r=await fetch(path,{method:'POST',headers,body:text})
   const result=await r.text()
   if(!r.ok){
    if(task?.control&&r.status===409)await scan()
    throw Error(result||'操作失败')
   }
   if(action==='open')return result
   if(externalRevision)record(task).rework++
   if(!create){
    if(action==='steer'||action==='continue')feedback.set(id,{at:sentAt,text:action==='continue'?'继续干活':text,label:task.mode==='queue'?'已入队 · 等待原会话接收':active(task)&&task.number&&task.provider!=='Codex'?'已排队 · 本轮结束后发送':'已发送 · '+shortTime(sentAt)})
    else feedback.delete(id)
   }
   if(task?.control){
    await scan()
    if(task.mode!=='queue')for(const delay of [450,1400,2700])setTimeout(()=>{
     if(selected===id&&online&&!pending.has(id))scan()
    },delay)
   }
   return result
  }finally{pending.delete(id);render()}
 }
 $('#openDesktop').onclick=async()=>{
  const id=selected
  try{
   const url=await send('open',id)
   if(selected===id&&/^codex:\/\/threads\/[a-f0-9-]{36}$/i.test(url))location.href=url
  }catch(e){$('#error').textContent=e.message}
 }
 for(const action of ['run','steer','stop','resume','closeTask'])$('#'+action).onclick=async()=>{
  const id=selected,typed=input.value,needsText=['run','steer'].includes(action)
  if(needsText&&!typed.trim())return input.focus()
  $('#error').textContent=''
  try{
   const key=await send(({resume:'continue',closeTask:'close'})[action]||action,id,needsText?typed:'')
   if(needsText&&drafts.get(id)===typed)drafts.delete(id)
   if(needsText&&selected===id&&input.value===typed)input.value=''
   if(selected===id){
    if(action==='closeTask'){select();drafts.delete(id)}
    else if(action==='run')select(key)
    else{view='messages';render()}
   }
  }catch(e){$('#error').textContent=e.message}
 }
 function showProjects(extra={}){
  window.dispatchEvent(new CustomEvent('office-projects',{detail:{key:project()?.key,...extra}}))
 }
 $('#boardProjects').onclick=()=>showProjects()
 $('#planTeam').onclick=()=>showProjects({tab:2,draft:input.value})
 $('#newTask').onclick=()=>{
  const key=project()?.key
  if(projects.has(key))workspace.value=key
  select();input.focus()
 }
 picker.onchange=workspace.onchange=render
 $('#revealSession').onclick=()=>{
  $('#agentSearch').value='';filter='all';list()
  rows.querySelector('[aria-pressed=true]')?.scrollIntoView({block:'nearest'})
 }
 $('#agentSearch').oninput=list
 for(const b of document.querySelectorAll('#filters button'))b.onclick=()=>{filter=b.dataset.status;list()}
 $('#expandBoard').onclick=()=>{
  const full=$('aside').classList.toggle('full')
  $('#expandBoard').title=full?'还原工作台':'展开工作台'
  $('#expandBoard').setAttribute('aria-label',$('#expandBoard').title)
 }
 input.onkeydown=e=>{
  if((e.ctrlKey||e.metaKey)&&e.key==='Enter'&&!e.isComposing){
   e.preventDefault()
   const b=selected?$('#steer'):$('#run')
   if(!b.hidden&&!b.disabled)b.click()
  }
 }
 for(const id of ['messages','log','diff'])$('#'+id).onclick=()=>{view=id;render()}
 const events=new EventSource('/events')
 events.onmessage=e=>{
  const packet=JSON.parse(e.data)
  online=true
  if(packet.providers){
   providers=packet.providers
   for(const key of Object.keys(providers))if(![...picker.options].some(o=>o.value===key))picker.add(new Option(key,key))
   if(!providers[picker.value])picker.value=Object.keys(providers).find(k=>providers[k])||'Codex'
   const labels={DeepSeek:'DS · DeepSeek',DSH:'DSH · DeepSeek Harness',WorkBuddy:'WorkBuddy'}
   for(const o of picker.options)o.textContent=(labels[o.value]||o.value)+(providers[o.value]?'':' · 未检测到')
   if(!packet.tasks){render();return}
  }
  if(packet.tasks){
   jobs.clear();for(const job of packet.flows||[])remember(job)
   projects.clear();owned.clear();past.clear()
   for(const d of packet.departures||[])past.set(d.id,d)
   for(const t of packet.tasks)owned.set(t.id,t)
   for(const w of packet.workspaces)projects.set(w.project.key,w)
   const old=workspace.value
   workspace.replaceChildren(...packet.workspaces.map(({project:p})=>{
    const opt=new Option(p.name+(packet.workspaces.filter(w=>w.project.name===p.name).length>1?' · '+p.key.slice(0,5):''),p.key)
    opt.title=p.cwd;return opt
   }))
   if(projects.has(old))workspace.value=old
   if(!selected&&!input.value&&packet.tasks.length)select((packet.tasks.find(active)||packet.tasks.at(-1)).id)
   scan()
  }
  if(packet.flow)remember(packet.flow)
  if(packet.workspace)projects.set(packet.workspace.project.key,packet.workspace)
  if(packet.task)owned.set(packet.task.id,packet.task)
  if(packet.removed){
   const d=packet.departure
   if(d){
    if(d.dismissed&&owned.has(d.id))window.dispatchEvent(new CustomEvent('office-depart',{detail:d.id}))
    past.set(d.id,d)
    window.dispatchEvent(new CustomEvent('office-closed',{detail:d}))
    if(past.size>120)past.delete([...past.values()].sort((a,b)=>a.endedAt-b.endedAt)[0].id)
   }
   owned.delete(packet.removed);drafts.delete(packet.removed)
   if(selected===packet.removed)select()
  }
  sync(!!packet.tasks)
 }
 events.onerror=()=>{online=false;sync()}
 // The server keeps running workflows and streaming changes while the tab sleeps.
 const pollActivity=()=>{if(!document.hidden&&!scanning)scan()}
 setInterval(pollActivity,3000)
 document.addEventListener('visibilitychange',pollActivity)
 render()
 return {redraw:render,select,project,get,send,all,hire,detach,record,workflow,
  jobs:()=>[...jobs.values()].sort((a,b)=>Number(b.running)-Number(a.running)||b.startedAt-a.startedAt),scope(key,owner){floorKey=key;suiteOwner=owner;sync()},
  sources:()=>providers,departures:()=>[...past.values()].sort((a,b)=>b.endedAt-a.endedAt),
  detached:()=>[...external.values()].filter(t=>hidden.has(t.id)),lead:()=>lead,projects:()=>[...projects.values()].map(w=>w.project),
  selected:()=>selected,who,connected:()=>online,workspace:key=>projects.get(key)}
}

// This panel never requests new permissions. It displays callbacks held by
// office-owned transports, plus status-only notices from external clients.
export function management(board,tools,scene){
 const dialog=$('#ops'),scope=$('#opsProject'),list=$('#opsList'),detail=$('#opsDetail')
 let view='issues',selected='',signature='',initialized=false
 const last=new Map(),deliveries=new Map()
 const node=(tag,value,cls)=>{
  const el=document.createElement(tag)
  if(value!=null)el.textContent=value
  if(cls)el.className=cls
  return el
 }
 const btn=(text,click,cls)=>{
  const b=node('button',text,cls)
  b.onclick=click
  return b
 }
 const note=text=>$('#opsNote').textContent=text
 const identify=t=>[board.who(t),t.provider,t.ref||t.number&&'#'+t.number].filter(Boolean).join(' · ')
 const round=t=>t.round||t.turnKey||t.endedAt||t.version||t.messages?.findLast(m=>m.role==='user')?.at||t.startedAt||t.updatedAt
 const request=t=>t.messages?.findLast(m=>m.role==='user')?.text||t.current||t.title
 function collect(t,fresh){
  const d=t.delivery
  if(!d&&t.status!=='已完成')return
  const ref=d?.round??round(t)
  if(!ref)return
  const key=t.id+'/'+ref,previous=deliveries.get(key)
  if(previous){
   if(ref===round(t)&&t.diff)previous.diff=t.diff
   return
  }
  const reply=t.messages?.findLast(m=>m.role==='assistant')
  const at=d?.at||t.endedAt||t.updatedAt
  const record={key,id:t.id,ref,project:t.project,name:identify(t),at,
   request:d?d.request:request(t),answer:d?d.answer:t.answer||reply?.text,
   image:d?d.image:reply?.image,sharedImage:d?.sharedImage,
   patch:d?d.patch:t.patch,diff:ref===round(t)?t.diff:'',fresh}
  deliveries.set(key,record)
  if(fresh)scene.notify(t.id)
  if(deliveries.size>80)deliveries.delete(deliveries.keys().next().value)
 }
 function issues(tasks){
  return tasks.flatMap(t=>{
   if(t.approvals?.length)return t.approvals.map(a=>({id:t.id,key:a.key,t,a,title:a.title}))
   if(!['出错','等待确认','多个来源','已停止'].includes(t.status))return []
   return [{id:t.id,key:t.id+'/'+t.status,t,title:t.status}]
  })
 }
 const count=n=>n==null?'—':n.toLocaleString('zh-CN')
 const price=n=>n==null?'—':n===0?'$0':n<.0001?'<$0.0001':'$'+n.toFixed(4)
 function creditText(n){return n==null?'—':(Math.round(n*100)/100).toLocaleString('zh-CN')}
 function time(t){
  const a=t.startedAt,b=active(t)?Date.now():t.endedAt
  const delta=a&&b&&b>=a?b-a:null
  const ms=t.number&&t.elapsed!=null?t.elapsed+(active(t)?delta||0:0):delta
  if(ms==null)return null
  return Math.round(ms/1000)
 }
 function duration(v){
  if(v==null)return '—'
  const pad=n=>String(n).padStart(2,'0')
  return pad(Math.floor(v/3600))+':'+pad(Math.floor(v/60)%60)+':'+pad(v%60)
 }
 function usage(tasks){
  const table=node('table'),head=node('thead'),body=node('tbody')
  const row=(values,kind)=>{
   const tr=node('tr',null,kind)
   for(const value of values)tr.append(node(kind==='head'?'th':'td',value))
   return tr
  }
  head.append(row(['项目 / 员工','输入','输出','Token 总计','积分','运行时长','费用 USD'],'head'))
  const groups=new Map()
  for(const t of tasks){
   if(!groups.has(t.project.key))groups.set(t.project.key,[])
   groups.get(t.project.key).push(t)
  }
  const metrics=t=>[t.usage?.input,t.usage?.output,t.usage?.total,t.usage?.credit,time(t),t.usage?.cost]
  const format=[count,count,count,creditText,duration,price]
  function totals(set){
   return format.map((fmt,i)=>{
    const known=set.map(t=>metrics(t)[i]).filter(x=>x!=null)
    return known.length?fmt(known.reduce((a,b)=>a+b,0))+(known.length===set.length?'':' *'):'—'
   })
  }
  for(const [key,group] of groups){
   const project=group[0].project.name
   body.append(row([project+([...groups.values()].filter(g=>g[0].project.name===project).length>1?' · '+key.slice(0,5):''),...totals(group)],'subtotal'))
   for(const t of group){
    const tr=row(['',...metrics(t).map((x,i)=>format[i](x))])
    tr.firstChild.append(btn(identify(t),()=>go(t.id)),node('small',phaseName(t)+(t.number?'　累计时长':'　最近一轮')))
    body.append(tr)
   }
  }
  table.append(head,body)
  if(tasks.length){
   const foot=node('tfoot')
   foot.append(row(['合计',...totals(tasks)],'subtotal'));table.append(foot)
  }
  const hint=node('p','只统计当前接入会话。Token 与积分为客户端报告的会话累计值（积分来自 WorkBuddy 会话记录）。时长含等待审批的时间，并行任务分别累计。费用仅显示客户端上报的美元值。— 表示未提供，* 表示只汇总有数据的会话。')
  detail.replaceChildren(table,hint)
 }
 function go(id){
  if(!board.get(id))return note('会话已离线')
  dialog.close();scene.showSession(id)
 }
 function section(title,body){
  if(!body)return
  const box=node('div',null,'opsBlock')
  box.append(node('small',title),node('pre',body))
  detail.append(box)
 }
 function showIssue({t,a}){
  const actions=node('div',null,'ticketActions')
  if(a){
   section(a.title,a.detail||'客户端未提供请求内容')
   detail.append(node('p',a.allow?'允许只对本次请求生效。执行命令或修改文件前，请核对目标项目和内容。':'请求没有足够信息，或需要持续授权。这里仅可拒绝。'))
   const respond=async action=>{
    if(action==='allow'&&!confirm('允许这一次操作？\n'+identify(t)+' / '+t.project.name+'\n'+a.title))return
    for(const b of actions.children)b.disabled=true
    try{
     await board.send('decision',t.id,JSON.stringify({key:a.key,action}))
     note(action==='allow'?'已允许本次请求':'已拒绝本次请求')
    }catch(e){note(e.message);signature='';render()}
   }
   if(a.allow)actions.append(btn('允许一次',()=>respond('allow'),'ink'))
   actions.append(btn('拒绝',()=>respond('deny')))
  }else{
   section('当前状态',t.problem||({'出错':t.log?.slice(-1200)||'请检查原客户端的错误信息。','已停止':'可在会话中检查中断位置，并选择是否继续。','等待确认':'此连接没有提供可代办的授权。请返回原客户端确认。','多个来源':'有多个客户端报告了同一会话。请先在原客户端检查连接。'})[t.status])
   if(t.desktop&&t.mode==='queue'&&t.busy)actions.append(btn('打开原会话',()=>{go(t.id);$('#openDesktop').click()}))
  }
  actions.append(btn('查看会话',()=>go(t.id)))
  detail.append(actions)
  section('任务',request(t))
 }
 function showDelivery(r){
  const t=board.get(r.id),current=t&&round(t)===r.ref&&t.status==='已完成'
  const actions=node('div',null,'ticketActions')
  if(current){
   actions.append(btn(r.accepted?'撤销验收':'验收通过',()=>{
    const latest=board.get(r.id)
    if(!latest||round(latest)!==r.ref||latest.status!=='已完成')return note('会话轮次已更新')
    r.accepted=!r.accepted
    tools.reviewDelivery(latest,r.accepted)
    scene.dismiss(r.id);render()
   },'ink'))
   if((t.number||t.control)&&!t.stopOnly&&!t.worker&&!r.accepted)actions.append(btn('打回返工',()=>{
    const latest=board.get(r.id)
    if(!latest||round(latest)!==r.ref||latest.status!=='已完成')return note('会话轮次已更新')
    tools.rework(latest,'请根据以下验收意见返工：\n')
   }))
  }
  if(t)actions.append(btn('查看会话',()=>go(t.id)))
  if(!current)actions.append(node('small','历史交付 · 原会话已离线或已进入新一轮'))
  detail.append(actions)
  section('本轮汇报',r.answer||'客户端没有提供本轮回复。')
  const photo=r.image||r.sharedImage
  if(photo){
   const img=node('img')
   img.alt=r.image?'该会话的图片':'同项目共享图片'
   img.src=photo.url
   img.onerror=()=>img.replaceWith(node('p','图片缓存已过期，请查看原会话或项目成果。'))
   img.onclick=()=>img.classList.toggle('large')
   detail.append(node('small',img.alt+' · 点击缩放'),img)
  }
  section('本轮补丁',r.patch)
  section('项目共享 Git 改动 · 可能包含其他进程的修改',r.diff)
  section('原始任务',r.request)
 }
 function render(){
  if(!dialog.open)return
  const all=board.all(),items=[...deliveries.values()].sort((a,b)=>(b.at||0)-(a.at||0))
  const projects=new Map([...all,...items].map(t=>[t.project.key,t.project.name]))
  const options=[new Option('全部项目',''),...[...projects].map(([k,name])=>new Option(name+([...projects.values()].filter(x=>x===name).length>1?' · '+k.slice(0,5):''),k))]
  if(JSON.stringify([...scope.options].map(o=>[o.value,o.text]))!==JSON.stringify(options.map(o=>[o.value,o.text]))){
   const old=scope.value;scope.replaceChildren(...options);if(projects.has(old))scope.value=old
  }
  const fits=t=>!scope.value||t.project.key===scope.value
  const tasks=all.filter(fits)
  const rows=view==='usage'?tasks:view==='issues'?issues(tasks):items.filter(fits)
  $('#opsSummary').textContent=rows.length+({issues:' 项需处理',deliveries:' 份交付',usage:' 条会话'})[view]
  for(const b of dialog.querySelectorAll('[data-ops]'))b.setAttribute('aria-pressed',String(view===b.dataset.ops))
  $('#opsMain').classList.toggle('totals',view==='usage')
  if(view==='usage')return usage(tasks)
  const entry=rows.find(o=>o.key===selected)||rows[0]
  selected=entry?.key||''
  for(const r of rows)if(view==='deliveries'){
   const t=board.get(r.id)
   if(t&&round(t)===r.ref)r.accepted=tools.accepted(t)
  }
  const sig=JSON.stringify([view,selected,rows.map(r=>[r.key,r.title,r.fresh,r.accepted,r.name,r.t&&identify(r.t),r.diff?.length,board.get(r.id)?.status,board.get(r.id)&&round(board.get(r.id))])])
  if(signature===sig)return
  signature=sig
  list.replaceChildren();detail.replaceChildren()
  if(!entry){detail.append(node('p',view==='issues'?'当前没有待处理的请求。':'暂无交付。任务完成后会在这里汇报。'));return}
  for(const r of rows){
   const b=btn('',()=>{selected=r.key;note('');render()})
   b.setAttribute('aria-pressed',String(r===entry))
   b.append(node('strong',r.name||identify(r.t)),node('small',(r.project||r.t.project).name+'　·　'+(r.title||(r.accepted?'已验收':r.fresh?'新交付':'待查阅'))))
   if(r.request)b.append(node('span',r.request.slice(0,75)))
   list.append(b)
  }
  detail.append(node('h2',entry.name||identify(entry.t)),node('small',(entry.project||entry.t.project).name+(entry.at?'　·　'+new Date(entry.at).toLocaleString('zh-CN'):'')))
  if(view==='issues')showIssue(entry)
  else{
   entry.fresh=false;scene.dismiss(entry.id)
   showDelivery(entry)
  }
  detail.scrollTop=0
 }
 function open(next,id){
  scene.prepare();view=next;signature='';scope.value='';note('')
  selected=id?[...deliveries.values()].reverse().find(t=>t.id===id)?.key||'':''
  if(!dialog.open)dialog.showModal()
  dialog.querySelector('[data-ops="'+next+'"]').focus({preventScroll:true})
  render()
 }
 for(const b of dialog.querySelectorAll('[data-ops]'))b.onclick=()=>open(b.dataset.ops)
 $('#openOps').onclick=()=>open('issues')
 $('#openOps').addEventListener('approval',e=>{
  open('issues')
  selected=issues(board.all()).find(r=>r.id===e.detail)?.key
  render()
 })
 scope.onchange=()=>{selected='';signature='';render()}
 setInterval(()=>{if(!document.hidden&&dialog.open&&view==='usage')render()},1000)
 function sync(snapshot=false){
  const tasks=board.all()
  for(const t of tasks){
   const id=t.id,prior=last.get(id)
   const newDelivery=t.delivery&&t.delivery.round!==prior?.delivery
   const completed=!t.delivery&&t.status==='已完成'&&prior?.running
   const fresh=initialized&&(completed||newDelivery&&(!snapshot||prior?.running))
   collect(t,!!fresh)
   last.set(id,{running:active(t)&&t.status!=='停止中',delivery:t.delivery?.round})
  }
  for(const id of last.keys())if(!board.get(id))last.delete(id)
  initialized=true
  const count=issues(tasks).length
  $('#openOps').dataset.attention=String(count>0)
  $('#openOps').textContent='审批与异常'+(count?' · '+count:'')
  render()
 }
 return {open,sync,report:id=>open('deliveries',id)}
}
