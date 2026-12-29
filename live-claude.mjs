import {execFile} from 'node:child_process'
import {promisify} from 'node:util'
import {setTimeout as wait} from 'node:timers/promises'
import {isAbsolute} from 'node:path'
import {resolveBinary} from './providers.mjs'
import {hash,directory} from './activity.mjs'

const exec=promisify(execFile)
const uuid=/^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/i
async function cli(args,cwd){
 const env={...process.env}
 delete env.DEEPSEEK_API_KEY
 const result=await exec(resolveBinary('Claude'),args,{cwd,env,windowsHide:true,timeout:12000,maxBuffer:4*1024*1024})
 return result.stdout
}

// A background worker must stop before --resume. Otherwise Claude can fork
// a copy. Never address an interactive terminal, a partial name or an OS PID.
export function liveClaude(enabled,managed,run=cli){
 const observed=new Set(),pending=new Set()
 let aliases=new Set(),known=new Map()
 async function records(){
  const items=JSON.parse(await run(['agents','--json','--all']))
  if(!Array.isArray(items))throw Error()
  const sessions=new Map(),workers=new Map()
  for(const r of items){
   sessions.set(r.sessionId,1+(sessions.get(r.sessionId)||0))
   workers.set(r.id,1+(workers.get(r.id)||0))
  }
  const result=new Map()
  for(const r of items){
   if(r.kind!=='background'||!uuid.test(r.sessionId)||!/^([a-f0-9]{8})$/i.test(r.id)||
    !r.cwd||!isAbsolute(r.cwd)||managed(r.sessionId)||sessions.get(r.sessionId)!==1||workers.get(r.id)!==1)continue
   const id=hash('claude-bg:'+r.sessionId)
   const running=Number.isSafeInteger(r.pid)&&r.pid>0
   if(!running&&(!observed.has(id)||!['stopped','done','failed'].includes(r.state)))continue
   const project=await directory(r.cwd)
   const waiting=running&&(r.status==='waiting'||!!r.waitingFor)
   const busy=running&&(waiting||r.status==='busy'||r.state==='working')
   const version=hash([id,r.id,r.pid,r.startedAt,r.state,r.status,waiting,project.key].join('/'))
   const status=waiting?'等待确认':busy?'工作中':r.state==='failed'?'出错':r.state==='done'?'已完成':running?'待命':'已停止'
   result.set(id,{...r,running,waiting,public:{id,...(running?{processId:r.pid}:{}),ref:r.id,version,project,provider:'Claude',
    control:true,mode:'background',busy,status,worker:running,canSteer:!waiting}})
  }
  return result
 }
 async function check(id,old){
  const now=(await records()).get(id)
  if(!now||now.id!==old.id||now.public.project.key!==old.public.project.key)throw Error('Claude 会话身份已变化，请刷新')
  return now
 }
 return {
  manages:id=>aliases.has(id),
  async list(){
   if(!enabled)return []
   try{known=await records()}catch{known.clear()}
   aliases=new Set()
   for(const [id,row] of known){
    observed.add(id)
    if(row.running)aliases.add(hash('claude:'+row.sessionId+':'+row.pid))
   }
   return [...known.values()].map(t=>t.public)
  },
  async control(id,action,text,version){
   const before=known.get(id)
   if(!before||before.public.version!==version||pending.has(id))throw Error('Claude 会话已变化')
   if(action==='continue')text='继续干活'
   else if(action!=='stop'&&(action!=='steer'||!text))throw Error('请填写追加指令')
   if(action!=='stop'&&(before.waiting||text.startsWith('-')))throw Error('请先在 Claude 处理确认，且指令不能以 - 开头')
   if(action==='continue'&&before.public.busy)throw Error('任务仍在运行')
   pending.add(id)
   try{
    let row=await check(id,before)
    if(row.public.version!==version)throw Error()
    if(row.running){
     await run(['stop',row.id],row.cwd)
     for(let i=0;i<12;i++){
      row=await check(id,before)
      if(!row.running)break
      await wait(200)
     }
     if(row.running)throw Error()
    }else if(action==='stop')throw Error()
    if(action==='stop')return
    row=await check(id,before)
    if(row.running)throw Error()
    await run(['--bg','--resume',row.sessionId,text],row.cwd)
    for(let i=0;i<16;i++){
     await wait(180)
     const current=await check(id,before)
     if(current.running)return
    }
    throw Error()
   }catch{throw Error('未能确认 Claude 原会话状态，请检查 claude agents 后再试')}
   finally{pending.delete(id)}
  },
  dispose(){}
 }
}
