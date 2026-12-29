import {randomBytes} from 'node:crypto'
import {spawn} from 'node:child_process'
import {phone} from './remote.mjs'
import {meters} from './meter.mjs'
import {updater} from './updates.mjs'

export function controls({url,manager,live,flows,fixture,shutdown,ops}){
 const stats=meters(),tabs=new Set()
 const idle=()=>!manager.snapshot().tasks.length&&!ops.busy()
 const updates=updater(idle)
 let scans,nextScan=0
 async function people(){
  if(!scans||Date.now()>nextScan){
   nextScan=Date.now()+6000
   scans=live.list().then(r=>r.agents,()=>null)
  }
  const agents=await scans
  const view=manager.snapshot()
  return {...view,offline:!agents,tasks:[...view.tasks,...(agents||[]).filter(t=>!manager.has(t.id))]}
 }
 function who(t){return t.hireName||t.provider+' · '+(t.number?'#'+t.number:t.ref?.slice(-6)||t.id.slice(-6))}
 async function snapshot(){
  const {tasks,providers,workspaces,offline}=await people()
  return {projects:workspaces.map(({project:{name,key}})=>({name,key})),providers,offline,
   flows:flows.list().slice(-12).map(({goal,status,mode,running,key})=>({goal,status,mode,running,key})),
   tasks:tasks.map(t=>({
    statusKey:t.round||t.turnKey||t.version||t.startedAt||t.title,lastPrompt:t.messages?.findLast(m=>m.role==='user')?.at,
    key:t.project.key,number:t.number,tempJob:t.tempJob,canAssign:!!(!t.busy&&!t.worker&&!t.tempJob&&!t.stopOnly&&(t.number||t.control)&&!['等待确认','多个来源','停止中'].includes(t.status)),
    id:t.id,name:who(t),provider:t.provider,model:t.model,project:t.project.name,ref:t.round??t.version,
    busy:t.busy,status:t.status,stage:t.stage,manual:!t.number,background:t.mode==='background',
    stop:!!((t.number||t.control)&&(t.busy||t.worker)&&(t.mode!=='queue'||t.desktopStop)),
    steer:!!(!t.tempJob&&(t.number||t.control)&&!t.stopOnly&&t.status!=='等待确认'&&(!t.busy||t.canSteer!==false)),
    title:t.current||t.title||t.prompt||'',text:(t.problem||t.stream||t.answer||t.terminal||t.messages?.at(-1)?.text||t.log||'').slice(-3500),
    approvals:t.number?t.approvals:[],tokens:t.usage?.total,updated:t.updatedAt||t.endedAt||t.startedAt
   }))}
 }
 async function command({action,id,ref,text='',project,provider}){
  if(updates.busy)throw Error('更新中，请稍后再试')
  if(typeof text!=='string'||text.length>12000)throw Error('指令无效')
  text=text.trim()
  if(action==='run')return {id:manager.create(project,provider,text)}
  if(!['steer','stop','continue','decision','close'].includes(action)||typeof id!=='string')throw Error('此操作不可用')
  if(manager.has(id))await manager.control(id,action,text,ref)
  else {
   if(['decision','close'].includes(action))throw Error('请使用原客户端')
   await live.control(id,action,text,ref)
   nextScan=0
  }
  return {id}
 }
 const mobile=phone({snapshot,command:(data)=>{
  if(data.action==='close')throw Error('请在本机关闭会话')
  return command(data)
 },test:fixture})
 let tray,ready=false
 const key=randomBytes(32).toString('hex')
 function startTray(){
  if(process.platform!=='win32'||fixture)throw Error('系统托盘仅支持 Windows 桌面')
  if(tray)return
  const child=spawn('powershell.exe',['-STA','-NoProfile','-NonInteractive','-File','tray.ps1'],{
   windowsHide:true,stdio:['pipe','ignore','ignore'],env:{SystemRoot:process.env.SystemRoot,PATH:process.env.PATH,
    ProgramFiles:process.env.ProgramFiles,'ProgramFiles(x86)':process.env['ProgramFiles(x86)'],TEMP:process.env.TEMP,TMP:process.env.TMP,LOCALAPPDATA:process.env.LOCALAPPDATA,USERPROFILE:process.env.USERPROFILE,
    OFFICE_URL:url,OFFICE_PID:String(process.pid),OFFICE_KEY:key}})
  child.stdin.on('error',()=>{})
  tray=child
  const clear=()=>{if(child===tray){tray=null;ready=false}}
  child.on('exit',clear);child.on('error',clear)
 }
 async function handle(path,data){
  switch(path){
   case 'snapshot':return snapshot()
   case 'projects':{
    const view=await snapshot()
    for(const t of view.tasks)if(!view.projects.some(p=>p.key===t.key))
     view.projects.push({key:t.key,name:t.project,external:true})
    const project=view.projects.find(p=>p.key===data.key)||view.projects[0]
    return {projects:view.projects,providers:view.providers,project,tasks:view.tasks.filter(t=>t.key===project.key),...ops.snapshot(project.key)}
   }
   case 'assign':{
    const t=(await snapshot()).tasks.find(t=>t.id===data.id)
    if(!t?.canAssign||t.key!==data.key||t.ref!==data.ref)throw Error('项目、轮次或人员状态已变化，请刷新')
    return command({...data,action:'steer'})
   }
   case 'project':
    if(updates.busy)throw Error('更新中')
    return ops.action(data)
   case 'command':return command(data)
   case 'meter':return stats.read((await people()).tasks.map(t=>({name:who(t),id:t.id,pid:manager.pid(t.id)||t.processId,provider:t.provider,busy:t.busy})))
   case 'status':return {mobile:mobile.status(),tray:ready,windows:process.platform==='win32'&&!fixture}
   case 'tray':
    startTray()
    for(let n=0;n<40&&tray&&!ready;n++)await new Promise(resolve=>setTimeout(resolve,150))
    if(!ready)throw Error('无法启动系统托盘，请检查 Windows PowerShell 设置')
    return {ok:true}
   case 'mobile-on':return mobile.start(data.ip)
   case 'mobile-off':mobile.stop();return mobile.status()
   case 'version':return updates.check(data.force===true)
   case 'update':{
    if(fixture)throw Error('测试服务不执行安装')
    const result=await updates.install(data.tag)
    if(result.exit)setTimeout(shutdown,500)
    return result
   }
   default:throw Error('未知操作')
  }
 }
 function notify(t,status){
  const message=[t.project.name,t.provider+(t.number?' #'+t.number:' · '+t.id.slice(-6)),status].join(' · ').replace(/[\r\n]/g,' ').slice(0,160)
  if(ready&&tray?.stdin.writable)tray.stdin.write(Buffer.from(message).toString('base64')+'\n')
  else for(const res of tabs)res.write('event: notice\ndata: '+JSON.stringify({id:randomBytes(12).toString('hex'),message})+'\n\n')
 }
 return {handle,startTray,notify,get busy(){return updates.busy},
  watch(res){
   res.writeHead(200,{'Content-Type':'text/event-stream'})
   res.write(': connected\n\n')
   tabs.add(res);res.on('close',()=>tabs.delete(res))
  },
  async trayAction(req,end){
   if(!tray||req.method!=='POST'||req.headers['x-office-key']!==key)return end(403)
   const cmd=req.url.slice(6)
   if(cmd==='ready'){ready=true;return end(200)}
   if(cmd==='exit'){
    if(updates.busy)return end(409,'正在更新')
    setTimeout(shutdown,200);return end(200)
   }
   if(cmd==='agents'){
    const {tasks}=await people()
    return end(200,JSON.stringify({active:tasks.filter(t=>t.busy).length,total:tasks.length,
     rows:tasks.filter(t=>t.busy).slice(0,15).map(t=>who(t)+' / '+t.project.name+' / '+t.status)}))
   }
   if(!['hide','manage','office'].includes(cmd))return end(404)
   for(const res of tabs)res.write('data: '+cmd+'\n\n')
   return end(200,String(tabs.size))
  },
  close(){mobile.stop();stats.close()}
 }
}
