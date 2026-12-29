import WebSocket from 'ws'
import {homedir} from 'node:os'
import {join} from 'node:path'
export const links=join(homedir(),'.slave-your-agents','codex')


// Only an explicitly configured loopback app-server can receive the token.
// Never accept endpoints or auth parameters from the browser.
export function localAddress(address){
 const u=new URL(address)
 if(u.protocol!=='ws:'||!['127.0.0.1','[::1]'].includes(u.hostname)||!u.port||u.username||u.password||u.pathname!=='/'||u.search||u.hash)throw Error('Codex 仅支持本机 ws://127.0.0.1:端口')
 return u.href
}
export function websocketLink(address,token,notify,closed){
 const socket=new WebSocket(localAddress(address),{
  headers:token?{Authorization:'Bearer '+token}:{},
  handshakeTimeout:4000,followRedirects:false,perMessageDeflate:false
 })
 let seq=0,dead=false
 const pending=new Map()
 function close(){
  if(dead)return
  dead=true
  for(const {reject,timer} of pending.values()){clearTimeout(timer);reject(Error('Codex 连接已断开'))}
  pending.clear()
  socket.terminate()
  closed()
 }
 socket.on('error',close)
 socket.on('close',close)
 function send(data){socket.send(JSON.stringify(data))}
 socket.on('message',message=>{
  let packet
  try{packet=JSON.parse(message)}catch{return}
  if(packet.id==null)return notify(packet.method,packet.params||{})
  if(packet.method)return send({id:packet.id,error:{code:-32601,message:'Unsupported request'}})
  const item=pending.get(packet.id)
  if(!item)return
  pending.delete(packet.id);clearTimeout(item.timer)
  if(packet.error)item.reject(Error(packet.error.message))
  else item.resolve(packet.result)
 })
 async function call(method,params){
  if(dead||socket.readyState!==WebSocket.OPEN)throw Error('Codex 未连接')
  const id=++seq
  return new Promise((resolve,reject)=>{
   const timer=setTimeout(()=>{pending.delete(id);reject(Error('等待 Codex 响应超时'))},10000)
   pending.set(id,{resolve,reject,timer})
   send({method,id,params})
  })
 }
 async function initialize(){
  if(socket.readyState!==WebSocket.OPEN)await new Promise((resolve,reject)=>{
   if(dead)return reject(Error('Codex 未连接'))
   socket.once('open',resolve);socket.once('close',()=>reject(Error('Codex 未连接')))
  })
  await call('initialize',{clientInfo:{name:'office_bridge',title:'Office Bridge',version:'1.2'}})
  send({method:'initialized'})
 }
 return {initialize,call,close}
}
