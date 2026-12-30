import './account.js'
const $=id=>document.getElementById(id)
const dialog=$('welcome'),summary=$('systemCheck')
let data,office,failed=false
function status(){
 if(failed)return
 const parts=[data?(data.providers.filter(p=>p.status==='found').map(p=>p.name).join('、')||'未发现可用工具'):'正在连接本机服务']
 if(data){
  parts.push(data.projects+' 个项目')
  if(!office)parts.push('正在加载场景…')
  if(office){
   const all=office.all()
   parts.push(all.length?all.length+' 个会话':'暂无会话')
  }
 }
 summary.textContent=parts.join('  ·  ')
 $('goBoard').disabled=!office
}
function render(){
 const list=$('availableTools'),other=$('notFound').querySelector('div')
 list.replaceChildren();other.replaceChildren()
 const sessions=office?.all()||[]
 for(const p of data.providers){
  const row=document.createElement('div'),name=document.createElement('strong'),desc=document.createElement('span')
  const attached=sessions.filter(t=>t.provider===p.name)
  const active=p.status==='found'
  row.className='toolEntry';row.dataset.state=p.status
  name.textContent=p.name+'  /  '+p.kind
  const found=p.kind==='API'?'已配置':'已找到'
  desc.textContent=(active?found:p.status==='invalid'?'配置无效，检查 '+p.variable:'未找到')+' · '+p.command
  if(attached.length)desc.textContent+=' · '+attached.length+' 个会话'
  row.append(name,desc)
  ;(active||p.status==='invalid'||attached.length?list:other).append(row)
 }
 $('notFound').hidden=!other.children.length
 $('notFound').querySelector('summary').textContent='其他支持的工具（'+other.children.length+'）'
 $('connectionTip').textContent=data.providers.some(p=>p.status==='found')?
  '在工作台点「新任务」，选择工具和工作区。发现的已有会话会单独标注可用操作。':
  '未找到可派单的工具。请先安装并登录 CLI，确认它在 PATH 中，再重新检测。修改环境变量后请重启服务。'
 if(!data.providers.some(p=>p.status==='found'))$('connectDetails').open=true
 if(!data.activity)$('connectionTip').textContent+=' 启用已有会话发现请移除 SYA_ACTIVITY=off 后重启。'
 status()
}
async function check(rescan=false){
 const button=$('recheck');button.disabled=true
 summary.textContent='正在检查本机服务…'
 try{
  const res=await fetch(rescan?'/rescan':'/diagnostics',rescan?{method:'POST',headers:{'Content-Type':'text/plain'},body:''}:{})
  if(!res.ok)throw Error()
  data=await res.json();failed=false;render()
 }catch{
  failed=true;summary.textContent='本机服务未响应。请检查启动窗口，确认端口与当前地址相同后重试。'
  $('availableTools').replaceChildren();$('notFound').hidden=true;$('connectionTip').textContent=''
 }finally{button.disabled=false}
}
function show(){
 if(dialog.open)return
 if(document.pointerLockElement)document.exitPointerLock()
 $('officeMore').open=false
 $('welcomeTitle').textContent=localStorage.officeTour?'接入诊断':'欢迎来到办公室'
 $('connectDetails').open=!!localStorage.officeTour
 $('goBoard').disabled=!office
 dialog.showModal();check()
}
// Only the initial focus target uses the legacy shortcut. Once a user
// interacts with the guide, keep normal keyboard traversal inside the dialog.
let pendingTab=false
function firstTask(){
 pendingTab=false
 dialog.close()
 office.open(true)
}
dialog.addEventListener('keydown',e=>{
 if(e.key!=='Tab'||e.shiftKey||e.altKey||e.ctrlKey||e.metaKey||localStorage.officeTour||e.target!==$('exitWelcome'))return
 e.preventDefault();e.stopPropagation()
 if(office)firstTask()
 else pendingTab=true
})
dialog.onclose=()=>{pendingTab=false;localStorage.officeTour='1'}
$('exitWelcome').onclick=$('enterOffice').onclick=()=>dialog.close()
$('goBoard').onclick=()=>{dialog.close();office.open()}
$('welcomeLite').onclick=()=>{dialog.close();location.replace('/manage')}
$('recheck').onclick=()=>check(true)
$('connectionHelp').onclick=show
window.addEventListener('office-ready',e=>{
 office=e.detail
 if(pendingTab&&dialog.open)firstTask()
 if(data)render()
 else status()
})
window.addEventListener('office-sessions',()=>{if(dialog.open&&data&&!failed)render()})
setTimeout(()=>{
 if(!office&&dialog.open&&!failed)summary.textContent+=' · 场景载入较慢，请检查 WebGL 2 和硬件加速，或刷新后重试。'
},30000)
if(!localStorage.officeTour)show()
