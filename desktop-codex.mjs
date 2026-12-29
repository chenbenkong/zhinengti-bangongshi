import {createConnection} from 'node:net'
import {homedir,tmpdir} from 'node:os'
import {join} from 'node:path'
import {randomUUID} from 'node:crypto'
import {setTimeout as wait} from 'node:timers/promises'
import {hash} from './activity.mjs'

// Optional local follower transport on Desktop builds that publish it.
// Never start a router, claim a thread or fall back to an untargeted stop.
function paths(){
 if(process.platform==='win32')return ['\\\\.\\pipe\\codex-ipc']
 const home=process.env.CODEX_HOME||join(homedir(),'.codex')
 const uid=process.getuid?.()
 return [join(home,'ipc','ipc.sock'),join(tmpdir(),'codex-ipc',uid?'ipc-'+uid+'.sock':'ipc.sock')]
}
async function connect(path){
 const socket=createConnection(path)
 const pending=new Map()
 let client='initializing-client',bytes=Buffer.alloc(0)
 const fail=()=>Error('桌面控制连接不可用')
 function close(){
  socket.destroy()
  for(const entry of pending.values())entry.finish(null)
  pending.clear()
 }
 function send(message){
  const data=Buffer.from(JSON.stringify(message))
  const header=Buffer.alloc(4)
  header.writeUInt32LE(data.length)
  socket.write(Buffer.concat([header,data]))
 }
 socket.on('error',close).on('close',close)
 socket.setTimeout(3500,close)
 socket.on('data',part=>{
  bytes=Buffer.concat([bytes,part])
  while(bytes.length>=4){
   const size=bytes.readUInt32LE()
   if(!size||size>8*1024*1024)return close()
   if(bytes.length<size+4)return
   let msg
   try{msg=JSON.parse(bytes.toString('utf8',4,size+4))}catch{return close()}
   bytes=bytes.subarray(4+size)
   if(msg?.type==='response')pending.get(msg.requestId)?.finish(msg)
   if(msg?.type==='client-discovery-request'){
    send({type:'client-discovery-response',requestId:msg.requestId,response:{canHandle:false}})
   }
  }
 })
 function request(method,version,params,targetClientId){
  return new Promise((resolve,reject)=>{
   if(socket.destroyed)return reject(fail())
   const requestId=randomUUID(),timeoutMs=targetClientId?2500:1100
   const timer=setTimeout(()=>finish(null),timeoutMs)
   function finish(response){
    clearTimeout(timer)
    pending.delete(requestId)
    if(response?.resultType==='success')resolve(response)
    else reject(fail())
   }
   pending.set(requestId,{finish})
   send({type:'request',requestId,method,version,params,sourceClientId:client,targetClientId,timeoutMs})
  })
 }
 try{
  client=(await request('initialize',0,{clientType:'office'})).result?.clientId
  if(!client||typeof client!=='string')throw fail()
 }catch(e){close();throw e}
 return {
  close,
  async owner(conversationId){
   const reply=await request('thread-owner-discovery',1,{conversationId,hostId:'local'})
   const id=reply.handledByClientId
   if(!id||typeof id!=='string'||id===client)throw fail()
   return id
  },
  async stop(owner,conversationId,expectedTurnId){
   // Older versions cannot enforce expectedTurnId. Never downgrade.
   const reply=await request('thread-follower-interrupt-turn',4,{conversationId,expectedTurnId,mode:'user-stop'},owner)
   if(reply.handledByClientId!==owner||reply.result?.ok===false||
    reply.result?.interruptedTurnId&&reply.result.interruptedTurnId!==expectedTurnId)throw fail()
  }
 }
}

export function desktopCodex(activity,endpoints=paths()){
 async function open(){
  for(const endpoint of endpoints){
   try{return await connect(endpoint)}catch{}
  }
 }
 return {
  async discover(agents){
   const candidates=agents.filter(a=>a.busy&&a.desktop&&activity.version(a.id))
   const found=new Map()
   if(!candidates.length)return found
   const link=await open()
   if(!link)return found
   try{
    await Promise.all(candidates.map(async a=>{
     const version=activity.version(a.id)
     const target=activity.target(a.id,version)
     if(!target)return
     const owner=await link.owner(target.thread).catch(()=>null)
     if(owner)found.set(a.id,{owner,version:hash(version+'/'+owner),sourceVersion:version})
    }))
    return found
   }finally{link.close()}
  },
  async stop(id,route){
   const changed=()=>Error('桌面会话或轮次已变化，请刷新后核对')
   const v=route.sourceVersion,target=activity.target(id,v)
   if(!target)throw changed()
   const link=await open()
   if(!link)throw Error('桌面端的控制连接已关闭')
   let accepted=false
   try{
    if(await link.owner(target.thread)!==route.owner)throw changed()
    if(await activity.recheck(id,v)!==target.thread)throw changed()
    // An acknowledgement can get lost after delivery. Do not retry.
    accepted=await link.stop(route.owner,target.thread,target.turnId).then(()=>true,()=>false)
   }finally{link.close()}
   for(let i=0;i<24;i++){
    const state=await activity.outcome(target)
    if(state==='interrupted')return
    if(state!=='active')throw changed()
    await wait(125)
   }
   throw Error(accepted?'请求已送达，但未确认原轮次中断。请核对桌面端。':'桌面端未确认中断，可能不支持按轮次停止。')
  }
 }
}
