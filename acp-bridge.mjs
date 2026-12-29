// An editor launches this in place of its ACP executable. Only the editor
// owns the transport. Office controls are scoped to sessions on this link.
import {visibleText} from './conversation.mjs'
import {spawn} from 'node:child_process'
import {createInterface} from 'node:readline'
import {createServer} from 'node:http'
import {randomBytes,randomUUID} from 'node:crypto'
import {once} from 'node:events'
import {isAbsolute} from 'node:path'
import {command,isACP} from './acp.mjs'
import {advertise} from './local-links.mjs'

const provider=process.argv[2]
const argv=isACP(provider)&&command(provider)
if(!argv)throw Error('未找到指定 ACP 工具')
const token=randomBytes(32).toString('hex')
const agent=spawn(argv[0],argv.slice(1),{stdio:['pipe','pipe','inherit'],windowsHide:true})
await once(agent,'spawn')
const sessions=new Map(),requests=new Map(),injected=new Map()
const send=msg=>agent.stdin.write(JSON.stringify({jsonrpc:'2.0',...msg})+'\n')
function change(row,status){
 row.version=randomUUID()
 row.status=status
}
function capture(row,role,text,chunk=false){
 if(!text||process.env.SYA_PREVIEWS==='off')return
 const messages=row.messages,last=messages.at(-1)
 row.updatedAt=Date.now()
 if(chunk&&last?.role===role)last.text=(last.text+text).slice(-3000)
 else messages.push({role,text:text.slice(-3000),at:row.updatedAt})
 if(messages.length>16)messages.shift()
}
function begin(row,id,own){
 row.current=id
 row.own=own
 change(row,'busy')
}
function prompt(row,text){
 const id='office-'+randomUUID()
 capture(row,'user',text)
 begin(row,id,true)
 injected.set(id,row)
 send({id,method:'session/prompt',params:{sessionId:row.sessionId,prompt:[{type:'text',text}]}})
}
function complete(row,id,msg){
 if(row.current!==id)return
 row.current=null
 row.own=false
 if(msg.error||msg.result?.stopReason==='cancelled')row.queue=[]
 change(row,msg.error?'error':'idle')
 if(row.queue.length)prompt(row,row.queue.shift())
}
const input=createInterface({input:process.stdin})
input.on('line',line=>{
 let msg
 try{msg=JSON.parse(line)}catch{return}
 const {method,id,params:p}=msg
 if(id!=null&&['session/new','session/load','session/resume'].includes(method))requests.set(id,{open:p})
 const row=sessions.get(p?.sessionId)
 if(row&&method==='session/prompt'&&id!=null){
  if(row.own){
   process.stdout.write(JSON.stringify({jsonrpc:'2.0',id,error:{code:-32000,message:'Office is running a prompt. Cancel it first.'}})+'\n')
   return
  }
  requests.set(id,{row})
  capture(row,'user',p.prompt?.filter(c=>c.type==='text').map(c=>c.text).join('\n'))
  begin(row,id,false)
 }
 if(row&&method==='session/cancel')row.queue=[]
 if(row&&method==='session/close')sessions.delete(row.sessionId)
 agent.stdin.write(line+'\n')
})
createInterface({input:agent.stdout}).on('line',line=>{
 let msg
 try{msg=JSON.parse(line)}catch{return}
 const {id,method,params}=msg
 if(method==='session/update'&&sessions.has(params?.sessionId)){
  const u=params.update
  if(u?.sessionUpdate==='agent_message_chunk'&&u.content?.type==='text')capture(sessions.get(params.sessionId),'assistant',u.content.text,true)
 }
 if(!method&&injected.has(id)){
  complete(injected.get(id),id,msg);injected.delete(id)
  return
 }
 if(!method&&requests.has(id)){
  const {row,open}=requests.get(id)
  requests.delete(id)
  if(row)complete(row,id,msg)
  else if(!msg.error&&isAbsolute(open?.cwd||'')){
   const sessionId=msg.result?.sessionId||open.sessionId
   if(typeof sessionId==='string'&&sessionId){
    const fresh={sessionId,cwd:open.cwd,id:randomUUID(),queue:[],messages:[]}
    change(fresh,'idle');sessions.set(sessionId,fresh)
   }
  }
 }
 // An Office prompt cannot borrow editor-side file, terminal or approval APIs.
 if(method&&id!=null&&(sessions.get(params?.sessionId)?.own||!params?.sessionId&&injected.size)){
  if(method==='session/request_permission')send({id,result:{outcome:{outcome:'cancelled'}}})
  else send({id,error:{code:-32601,message:'Client tools unavailable'}})
  return
 }
 process.stdout.write(line+'\n')
})

const server=createServer((req,res)=>{
 const end=(code,body)=>{res.writeHead(code,{'Cache-Control':'no-store'});res.end(body)}
 if(req.headers.origin||req.headers.authorization!=='Bearer '+token||req.url!=='/')return end(403)
 if(req.method==='GET')return end(200,JSON.stringify([...sessions.values()].map(({id,version,status,cwd,queue,messages,updatedAt})=>({id,version,status,cwd,queued:queue.length,updatedAt,messages:messages.map(m=>({...m,text:visibleText(m.text)}))}))))
 if(req.method!=='POST')return end(405)
 let buf=''
 req.setEncoding('utf8').on('data',s=>{if(buf.length<=100000)buf+=s}).on('end',()=>{
  try{
   const {id,version,action,text}=JSON.parse(buf)
   const row=[...sessions.values()].find(r=>r.id===id)
   if(!row||row.version!==version)return end(409)
   if(action==='stop'&&row.current!=null){
    row.queue=[]
    change(row,'stopping')
    send({method:'session/cancel',params:{sessionId:row.sessionId}})
   }else if(action==='steer'||action==='continue'&&row.current==null){
    const message=action==='continue'?'继续干活':text
    if(typeof message!=='string'||!message.trim()||message.length>16000||row.queue.length>=12||row.status==='stopping')return end(409)
    if(row.current!=null){row.queue.push(message);change(row,'busy')}
    else prompt(row,message)
   }else return end(409)
   end(204)
  }catch{end(400)}
 })
})
server.listen(0,'127.0.0.1')
await once(server,'listening')
const unregister=await advertise('editors',{provider,port:server.address().port,token})
let closing=false
async function shutdown(){
 if(closing)return
 closing=true
 server.close()
 input.close()
 agent.stdin.end()
 if(agent.exitCode===null)agent.kill()
 await unregister()
 process.exit(0)
}
input.on('close',shutdown)
agent.on('close',shutdown)
agent.stdin.on('error',shutdown)
process.stdout.on('error',shutdown)
process.once('SIGTERM',shutdown)
process.once('SIGINT',shutdown)
if(agent.exitCode!=null||input.closed)await shutdown()
