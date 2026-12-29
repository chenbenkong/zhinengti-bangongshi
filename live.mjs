import {itemStage} from './work-signals.mjs'
import {picture,preview,visibleText} from './conversation.mjs'
import {connect,input} from './codex-link.mjs'
import {hash,directory} from './activity.mjs'

// Resolve capabilities against the server that owns the turn. Never use a
// transcript PID as a control target or resume it in another app-server.
export function liveCodex(cwd,enabled,open=connect){
 let socket,retry=0,polling
 const known=new Map(),pending=new Set(),previews=new Map()
 async function read(link,threadId){
  const params={threadId,includeTurns:false}
  const {thread}=await link.call('thread/read',params)
  if(thread.id!==threadId||!thread.cwd)return
  const id=hash('codex:'+threadId),project=await directory(thread.cwd)
  const status=thread.status?.type
  if(!['active','idle','systemError'].includes(status))return
  if(status!=='active'&&!known.has(id)&&open===connect)return
  const {data}=await link.call('thread/turns/list',{threadId,limit:1,sortDirection:'desc',itemsView:'notLoaded'})
  const last=data[0]
  if(!last?.id||(status==='active')!==(last.status==='inProgress'))return
  const busy=status==='active'
  const waiting=busy&&Array.isArray(thread.status.activeFlags)&&thread.status.activeFlags.some(f=>f==='waitingOnApproval'||f==='waitingOnUserInput')
  const display=status==='systemError'?'出错':waiting?'等待确认':busy?'工作中':last.status==='completed'?'已完成':last.status==='failed'?'出错':last.status==='interrupted'?'已停止':'待命'
  const model=typeof thread.model==='string'&&/^[a-z0-9._:-]{2,64}$/i.test(thread.model)?{model:thread.model}:{}
  const version=hash([threadId,last.id,status,waiting,project.key].join('/'))
  return {threadId,turn:last.id,public:{id,project,...model,provider:'Codex',ref:threadId.slice(-8),control:true,busy,version,turnKey:hash(threadId+'/'+last.id),status:display,
   ...last.startedAt&&{startedAt:last.startedAt*1000},...last.completedAt&&{endedAt:last.completedAt*1000},...waiting&&{canSteer:false}}}
 }
 async function refresh(){
  if(!enabled||Date.now()<retry)return []
  try{
   if(!socket){
    const link=open(cwd,()=>{},()=>{if(socket===link){socket=null;retry=Date.now()+30000}},true)
    socket=link
    await link.initialize()
   }
   const link=socket,ids=[]
   let cursor
   do{
    const page=await link.call('thread/loaded/list',{limit:100,cursor})
    ids.push(...page.data);cursor=page.nextCursor
   }while(cursor&&ids.length<500)
   const records=[]
   for(let i=0;i<ids.length;i+=8){
    const batch=await Promise.all(ids.slice(i,i+8).map(id=>read(link,id).catch(()=>null)))
    records.push(...batch.filter(Boolean))
   }
   if(link!==socket)return []
   known.clear()
   for(const r of records)known.set(r.public.id,r)
   for(const id of previews.keys())if(!known.has(id))previews.delete(id)
   return records.map(r=>r.public)
  }catch{
   retry=Date.now()+30000;socket?.close();socket=null
   return []
  }
 }
 return {
  async list(){
   polling??=refresh().finally(()=>{polling=null})
   return polling
  },
  // Only for loaded threads without a readable local conversation. Keep
  // control checks independent of reading messages or provider support.
  async details(id,version){
   const saved=known.get(id),link=socket
   if(!link||!saved||saved.public.version!==version||process.env.SYA_PREVIEWS==='off')return
   const old=previews.get(id)
   if(old?.version===version&&(!saved.public.busy||old.until>Date.now()))return old.detail
   const {data}=await link.call('thread/turns/list',{threadId:saved.threadId,limit:1,sortDirection:'desc',itemsView:'full'})
   const turn=data?.[0]
   if(link!==socket||saved!==known.get(id)||turn?.id!==saved.turn||!Array.isArray(turn.items))return
   const messages=[]
   let image
   for(const item of turn.items){
    const user=item.type==='userMessage'
    if(!user&&item.type!=='agentMessage'&&item.type!=='imageGeneration')continue
    const at=item.completedAtMs||item.startedAtMs||(user?turn.startedAt:turn.completedAt||turn.startedAt)*1000||0
    const parts=user&&Array.isArray(item.content)?item.content:[]
    const text=visibleText(user?parts.filter(p=>p.type==='text').map(p=>p.text).join('\n'):item.text)
    const src=user?parts.findLast(p=>p.type==='image')?.url:item.type==='imageGeneration'?item.result:null
    const photo=src&&picture(id,src,at)
    if(photo)image=photo
    if(text||photo)messages.push({role:user?'user':'assistant',text,at,image:photo||undefined})
   }
   const current=turn.items.findLast(i=>i.status==='inProgress')
   if(!messages.length&&!current)return
   const detail=preview(messages,messages.at(-1)?.at,image)
   if(current&&saved.public.busy)detail.stage=itemStage(current)
   detail.messages=messages.slice(-16)
   previews.set(id,{version,until:Date.now()+2000,detail})
   return detail
  },
  async control(id,action,text,version){
   const saved=known.get(id),link=socket
   if(!link||!saved||pending.has(id)||saved.public.version!==version)throw Error('会话不可操作或已切换')
   pending.add(id)
   try{
    const now=await read(link,saved.threadId)
    if(!now||now.public.version!==version)throw Error('外部会话已变化，请重试')
    const threadId=now.threadId
    if(action==='stop'){
     if(!now.public.busy)throw Error('没有运行中的任务')
     await link.call('turn/interrupt',{threadId,turnId:now.turn})
    }else{
     if(now.public.canSteer===false)throw Error('请先在原客户端处理待确认请求')
     if(action==='continue')text='继续干活'
     else if(action!=='steer'||!text)throw Error('请填写追加指令')
     if(now.public.busy)await link.call('turn/steer',{threadId,expectedTurnId:now.turn,input:input(text)})
     else await link.call('turn/start',{threadId,input:input(text)})
    }
   }finally{pending.delete(id)}
  },
  dispose(){socket?.close()}
 }
}
