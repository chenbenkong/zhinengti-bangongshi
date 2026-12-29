const $=id=>document.getElementById(id)
const remote=location.protocol==='https:',parked=location.pathname==='/park'
const el=(tag,text)=>{const n=document.createElement(tag);n.textContent=text;return n}
let token=remote?sessionStorage.officePair:'',model,filter=0,current,creating=false,working=false,request=0,notice
function say(text,error=false){
 clearTimeout(notice);$('info').className=error?'error':''
 $('info').textContent=text
 notice=setTimeout(()=>$('info').textContent='',5500)
}
function pair(){
 sessionStorage.removeItem('officePair');token='';model=null
 $('workspace').hidden=true;$('pair').hidden=false;$('connection').textContent='等待配对'
}
async function call(path,data={}){
 const response=await fetch((remote?'/':'/desk/')+path,{method:'POST',
  headers:{'Content-Type':remote?'application/json':'text/plain',...(token?{Authorization:'Bearer '+token}:{})},
  body:JSON.stringify(data),signal:AbortSignal.timeout(18000)})
 if(remote&&response.status===401)pair()
 const value=await response.json()
 if(!response.ok)throw Error(value.error||'未能完成操作')
 return value
}
function button(label,fn){
 const b=el('button',label);b.type='button';b.onclick=fn
 return b
}
function select(node,rows){
 if(node.dataset.list===JSON.stringify(rows))return
 node.dataset.list=JSON.stringify(rows)
 const old=node.value
 node.replaceChildren(...rows.map(([k,v])=>new Option(v,k)))
 if(rows.some(([k])=>k===old))node.value=old
}
function name(t){
 if(!remote)try{return JSON.parse(localStorage.getItem('office-staff:'+t.id))?.name||t.name}catch{}
 return t.name
}
const waiting=t=>t.status==='等待确认'
const issue=t=>['出错','多个来源'].includes(t.status)
const running=t=>t.busy&&!waiting(t)&&!issue(t)
const idle=t=>!t.busy&&!waiting(t)&&!issue(t)
const filters=[['全部',()=>true],['待审批',waiting],['异常',issue],['进行中',running],['已结束',idle]]
const priority=t=>waiting(t)?0:issue(t)?1:running(t)?2:3
const statusText=t=>waiting(t)?'待审批':t.status==='已完成'&&t.number?'已交付':t.status
function badge(t){
 const icon=el('i',t.provider==='Codex'?'':t.provider?.slice(0,1)||'·')
 icon.className='avatar'
 icon.setAttribute('aria-hidden','true')
 return icon
}
const drafts=new Map()
function switchTo(id){
 if(current===id)return
 if(current)drafts.set(current,$('more').value)
 current=id
 $('more').value=drafts.get(id)||''
}
function choose(id){
 switchTo(id);creating=false;paint()
 if(matchMedia('(max-width:720px)').matches)$('view').scrollIntoView({block:'start'})
}
function showBoard(detail){
 window.dispatchEvent(new CustomEvent('office-projects',{detail}))
}
const briefs=new Map()
function selectBrief(key){
 const old=$('project').value
 if(!key||old===key||!model.projects.some(p=>p.key===key))return
 if(old)briefs.set(old,$('task').value)
 $('project').value=key
 $('task').value=briefs.get(key)||''
}
function newTask(){
 const scope=$('scope').value
 const key=scope||model.tasks.find(t=>t.id===current)?.key
 selectBrief(key)
 creating=true;paint();$('task').focus()
}
function paint(){
 if(!model)return
 const {tasks,providers,projects,flows}=model
 const scopes=new Map(projects.map(p=>[p.key,p.name]))
 for(const t of tasks)scopes.set(t.key,t.project)
 const label=key=>{
  const name=scopes.get(key)
  return [...scopes.values()].filter(v=>v===name).length>1?name+' · '+key.slice(0,5):name
 }
 select($('scope'),[['','全部项目'],...[...scopes.keys()].map(k=>[k,label(k)])])
 const key=$('scope').value
 const q=$('find').value.trim().toLowerCase()
 const filtered=tasks.filter(t=>(!key||t.key===key)&&[t.project,name(t),t.provider,t.title,t.model].join(' ').toLowerCase().includes(q))
 const list=filtered.filter(filters[filter][1]).sort((a,b)=>priority(a)-priority(b))
 const t=list.find(t=>t.id===current)||list[0]
 if(!creating)switchTo(t?.id)
 $('openProjects').dataset.key=(creating&&$('project').value)||key||t?.key||projects[0]?.key||''
 $('filters').replaceChildren(...filters.map(([text,test],i)=>{
  const count=filtered.filter(test).length
  const b=button(text,()=>{filter=i;creating=false;paint()})
  b.append(el('span',count))
  if(i===filter)b.className='active'
  if(count&&[1,2].includes(i))b.classList.add('alert')
  b.setAttribute('aria-pressed',String(i===filter))
  return b
 }))
 const jobs=flows.filter(f=>f.running&&(!key||f.key===key))
 $('queue').hidden=!jobs.length
 $('queue').replaceChildren(...jobs.slice(-3).map(f=>el('p',(f.mode==='lead'?'主管分工':'接力')+' · '+(f.status||'进行中')+'　'+f.goal.slice(0,100))))
 select($('project'),projects.map(p=>[p.key,label(p.key)]))
 select($('provider'),Object.keys(providers).filter(k=>providers[k]).map(k=>[k,k]))
 const allowed=!!$('provider').value&&!!$('project').value
 $('startJob').disabled=working||!allowed
 $('hint').textContent=allowed?'使用本机权限，可能消耗额度或修改项目文件。':'未发现可用的 Agent。请先安装并登录，然后重启办公室。'
 $('makeTeam').hidden=remote||!allowed
 $('cancelCreate').hidden=!tasks.length
 $('add').hidden=creating
 const groups=new Map()
 for(const t of list){
  if(!groups.has(t.key))groups.set(t.key,[])
  groups.get(t.key).push(t)
 }
 const rows=[]
 for(const [project,entries] of groups){
  const heading=el('h3',label(project));heading.append(el('small',entries.length));rows.push(heading)
  for(const entry of entries){
   const b=button('',()=>choose(entry.id))
   const status=el('em',statusText(entry))
   status.className=['warn','error','running','idle'][priority(entry)]
   b.append(badge(entry),el('b',name(entry)),status,el('span',entry.title||entry.model||entry.provider))
   b.dataset.id=entry.id;b.title=entry.title||entry.name;rows.push(b)
  }
 }
 if(!rows.length)rows.push(el('p',tasks.length?'没有匹配的会话':'暂无会话。首次派发后，员工会出现在这里。'))
 const signature=JSON.stringify([rows.map(n=>[n.dataset.id,n.textContent]),current,creating])
 if($('people').dataset.sig!==signature){
  for(const b of rows)if(b.dataset.id)b.setAttribute('aria-pressed',String(b.dataset.id===current&&!creating))
  $('people').replaceChildren(...rows);$('people').dataset.sig=signature
 }
 $('create').hidden=!creating;$('view').hidden=creating||!t;$('empty').hidden=creating||!!t
 if(creating||!t)return
 const sig=JSON.stringify([t,name(t),label(t.key)])
 if($('detail').dataset.sig===sig)return
 $('detail').dataset.sig=sig
 const title=name(t)+' · '+label(t.key)
 const detail=$('detail'),ops=$('actions')
 const headline=el('div','');headline.className='headline'
 const identity=el('div','')
 const meta=el('small',[label(t.key),t.model||t.provider,t.tokens!=null?t.tokens+' tokens':''].filter((v,i)=>v&&!(i===1&&name(t).startsWith(v))).join('  ·  '))
 const state=el('em',statusText(t))
 state.className=['warn','error','running','idle'][priority(t)]
 const heading=el('h2',name(t))
 heading.append(state)
 identity.append(heading,meta)
 headline.append(badge(t),identity)
 if(!remote)headline.append(button('员工简历',()=>showBoard({key:t.key,person:t.id})))
 detail.replaceChildren(headline)
 if(t.title)detail.append(el('h3','当前任务'),el('p',t.title))
 if(t.background)detail.append(el('p','继续或追加会结束原后台进程并接续同一会话。'))
 for(const a of t.approvals||[]){
  const box=el('section','');box.className='review'
  const decide=action=>{
   if(confirm(title+'\n'+(action==='allow'?'仅允许本次操作？':'拒绝本次操作？')+'\n'+a.detail))
    execute({action:'decision',id:t.id,ref:t.ref,text:JSON.stringify({action,key:a.key})})
  }
  box.append(el('b','等待你的授权 · '+a.title),el('pre',a.detail),button('拒绝',()=>decide('deny')))
  if(a.allow){const yes=button('允许一次',()=>decide('allow'));yes.className='ink';box.append(yes)}
  detail.append(box)
 }
 if(waiting(t)&&!t.approvals?.length)detail.append(el('p','请在原客户端处理审批。'))
 if(!waiting(t)&&t.text){
  if(running(t)&&t.title?.trim()===t.text.trim())detail.append(el('small','正在执行，等待首次输出…'))
  else detail.append(el('h3',issue(t)?'异常信息':t.status==='已完成'?'本轮回复':'最新进度'),el('pre',t.text))
 }
 if(t.tempJob)detail.append(el('p','临时员工将在完成本阶段后自动释放。'))
 else if(t.manual&&!t.steer&&!t.stop&&!waiting(t))detail.append(el('p','这条会话仅供查看，请在原客户端操作。'))
 ops.replaceChildren()
 function op(label,action){
  const message=action==='continue'?'向此会话发送「继续干活」':action==='close'?'关闭此会话，后续无法在原会话中追加指令':label
  const item=button(label,()=>{if(confirm(message+' · '+title+'？'))execute({action,id:t.id,ref:t.ref})})
  item.dataset.action=action;ops.append(item)
 }
 if(!remote&&t.number&&t.status==='已完成'){
  const read=button('查看交付',()=>showBoard({key:t.key,ref:t.id+'/'+t.ref}))
  read.className='ink';read.title='查看代码差异、验收或返工';ops.append(read)
 }
 if(t.stop)op('中断','stop')
 if(!t.busy&&t.steer)op('继续','continue')
 if(!t.busy&&!remote&&!t.manual)op('关闭会话','close')
 $('send').hidden=!t.steer
 $('receiver').textContent='发送给 '+name(t)
 $('more').placeholder=t.busy?'追加指令或调整方向…':'继续这条会话，补充新要求…'
 $('send').onsubmit=e=>{
  e.preventDefault()
  if(!t.background||confirm('接续此后台会话？'))execute({action:'steer',id:t.id,ref:t.ref,text:$('more').value},$('more'))
 }
}
async function refresh(){
 if(parked||remote&&!token||document.hidden)return
 const key=++request
 try{
  const data=await call('snapshot')
  if(key!==request)return
  const first=!model
  model=data
  if(first)creating=!data.tasks.length
  else if(!data.tasks.length&&!$('find').value&&filter===0)creating=true
  $('workspace').hidden=false;$('pair').hidden=true
  $('connection').dataset.ok=String(!data.offline)
  $('connection').textContent=(remote?'手机遥控':'纯管理模式')+(data.offline?' · 外部发现不可用':' · 已连接')
  paint()
 }catch(e){
  $('connection').dataset.ok='false'
  $('connection').textContent='连接中断 · 重试中'
  if(!model)say(e.message,true)
 }
}
async function execute(data,input){
 if(working||!model)return
 working=true
 const controls=[...document.querySelectorAll('#workspace button:enabled,#workspace textarea:enabled,#workspace select:enabled,#workspace input:enabled')]
 for(const n of controls)n.disabled=true
 try{
  const {id}=await call('command',data)
  if(input)input.value=''
  if(data.action==='run'){
   briefs.delete(data.project)
   creating=false;filter=0;$('find').value=''
   if($('scope').value)$('scope').value=data.project
   switchTo(id)
  }
  if(data.action==='steer')drafts.delete(data.id)
  if(data.action==='close'){switchTo(null);drafts.delete(data.id)}
  say('操作已提交');await refresh()
 }catch(e){say(e.message,true);await refresh()}
 finally{working=false;for(const n of controls)n.disabled=false;paint()}
}
$('pairing').onsubmit=async e=>{
 e.preventDefault()
 try{
  const result=await call('pair',{pin:$('pin').value})
  $('pin').value='';token=sessionStorage.officePair=result.token
  await refresh()
 }catch(err){say(err.message,true)}
}
$('project').onchange=()=>{
 const key=$('project').value
 $('openProjects').dataset.key=key
 if($('scope').value)$('scope').value=key
 paint()
}
$('add').onclick=newTask
$('cancelCreate').onclick=()=>{creating=false;paint()}
$('scope').onchange=()=>{
 filter=0;$('find').value=''
 creating=!model.tasks.length
 if(!model.tasks.length)selectBrief($('scope').value)
 paint()
}
$('find').oninput=()=>{creating=false;paint()}
$('resetFilters').onclick=()=>{$('scope').value='';$('scope').onchange()}
$('makeTeam').onclick=()=>showBoard({key:$('project').value,tab:2,draft:$('task').value})
window.addEventListener('office-session',async e=>{
 await refresh()
 const target=model?.tasks.find(t=>t.id===e.detail)
 if(!target)return say('会话已离线',true)
 if($('scope').value)$('scope').value=target.key
 $('find').value=''
 if(!filters[filter][1](target))filter=0
 choose(target.id)
})
$('dispatch').onsubmit=e=>{
 e.preventDefault()
 execute({action:'run',provider:$('provider').value,project:$('project').value,text:$('task').value},$('task'))
}
if(!remote){
 const {install}=await import('/system.js')
 install(false)
 $('local').hidden=parked
 $('openProjects').hidden=parked
 if(parked){
  $('park').hidden=false;$('connection').textContent='已隐藏'
  $('resume').onclick=()=>location.replace('/manage')
 }else localStorage.officeMode='manage'
}else if(!token)pair()
if(!parked){
 let timer
 async function poll(){clearTimeout(timer);await refresh();clearTimeout(timer);timer=setTimeout(poll,remote?3800:2600)}
 document.addEventListener('visibilitychange',()=>{if(!document.hidden)poll()})
 poll()
}
