import http from 'node:http'
import {randomBytes,randomInt} from 'node:crypto'
import {mkdirSync,readFileSync,writeFileSync} from 'node:fs'
import {homedir} from 'node:os'
import {dirname,join} from 'node:path'
import {WebSocket} from 'ws'

const cloudArg=process.argv[2]||process.env.SYA_CLOUD_URL||'https://agent-office-3d-59118.app.workbuddy.host/?sharecode=PTNGCIMJN5'
const localArg=process.env.SYA_LOCAL_URL||'http://127.0.0.1:4322'
const statePath=process.env.SYA_CONNECTOR_STATE||join(homedir(),'.slave-your-agents','cloud-connector.json')
const localBase=new URL(localArg)
const cloudUrl=new URL(cloudArg)
if(!['http:','https:'].includes(cloudUrl.protocol))throw Error('云端地址需要是 http(s) 地址')
const wsUrl=new URL(cloudUrl.toString())
wsUrl.protocol=cloudUrl.protocol==='https:'?'wss:':'ws:'
wsUrl.pathname='/relay'

function loadState(){
 try{
  const data=JSON.parse(readFileSync(statePath,'utf8'))
  if(data&&/^[a-f0-9]{8,64}$/i.test(data.connectorId||''))return data
 }catch{}
 const state={connectorId:randomBytes(12).toString('hex'),token:''}
 saveState(state)
 return state
}
function saveState(state){
 mkdirSync(dirname(statePath),{recursive:true})
 writeFileSync(statePath,JSON.stringify({connectorId:state.connectorId,token:state.token||''},null,2),{mode:0o600})
}
let state=loadState()
let socket,connected=false,retry=2000,stopped=false
const active=new Map()

function log(line){console.log('['+new Date().toLocaleTimeString()+'] '+line)}

async function prepareCookie(){
 if(!cloudUrl.searchParams.has('sharecode'))return ''
 try{
  const res=await fetch(cloudUrl.toString(),{redirect:'manual'})
  const list=typeof res.headers.getSetCookie==='function'?res.headers.getSetCookie():[]
  return list.map(line=>line.split(';')[0]).filter(Boolean).join('; ')
 }catch{return ''}
}
async function connect(){
 if(stopped)return
 log('正在连接云端：'+cloudUrl.origin)
 const cookie=await prepareCookie()
 if(stopped)return
 const ws=new WebSocket(wsUrl.toString(),cookie?{headers:{Cookie:cookie}}:undefined)
 socket=ws
 ws.on('open',()=>{
  const pairCode=String(randomInt(100000,1000000))
  ws.pairCode=pairCode
  ws.send(JSON.stringify({type:'hello',connectorId:state.connectorId,token:state.token||undefined,pairCode,name:'本机办公室'}))
 })
 ws.on('message',data=>{
  let m
  try{m=JSON.parse(data.toString())}catch{return}
  if(!m||typeof m!=='object')return
  if(m.type==='ready'){
   connected=true;retry=2000
   log('已连接云端，本机办公室现在可以通过云端链接访问。保持此窗口运行。')
  }else if(m.type==='authorized'){
   connected=true;retry=2000
   state.token=typeof m.deviceToken==='string'?m.deviceToken:''
   saveState(state)
   log('云端配对成功，已连接本机办公室。保持此窗口运行。')
  }else if(m.type==='pair_pending'){
   log('==== 云端登录后，请在页面上输入配对码：'+ws.pairCode+' ====')
  }else if(m.type==='req'){
   if(connected)forward(ws,m)
  }else if(m.type==='abort'){
   const req=active.get(m.id)
   if(req){req.destroy();active.delete(m.id)}
  }
 })
 ws.on('close',()=>{
  if(socket===ws)socket=null
  if(connected||active.size){log('与云端的连接已断开，准备重连…')}
  connected=false
  for(const [id,req] of active){req.destroy();active.delete(id)}
  if(stopped)return
  setTimeout(connect,retry)
  retry=Math.min(retry+1000,15000)
 })
 ws.on('error',()=>{})
}
function filterResponse(headers){
 const out={}
 for(const [key,value] of Object.entries(headers)){
  if(/^(connection|keep-alive|proxy-|transfer-encoding|upgrade|trailer|set-cookie)$/i.test(key))continue
  if(typeof value==='string')out[key]=value
  else if(Array.isArray(value))out[key]=value.join(', ')
 }
 return out
}
function forward(ws,message){
 const id=message.id
 let target
 try{target=new URL(message.url,localBase)}catch{
  ws.send(JSON.stringify({type:'error',id,message:'请求地址无效'}));return
 }
 if(target.origin!==localBase.origin){
  ws.send(JSON.stringify({type:'error',id,message:'拒绝转发到本机办公室以外的地址'}));return
 }
 const headers={...(message.headers||{}),host:localBase.host,origin:localBase.origin,referer:localBase.origin+'/'}
 delete headers.cookie
 const body=typeof message.body==='string'?Buffer.from(message.body,'base64'):Buffer.alloc(0)
 if(body.length)headers['content-length']=String(body.length)
 else delete headers['content-length']
 const req=http.request({
  hostname:localBase.hostname,port:localBase.port||80,path:target.pathname+target.search,method:message.method||'GET',headers,
 },res=>{
  ws.send(JSON.stringify({type:'res',id,status:res.statusCode||502,headers:filterResponse(res.headers)}))
  res.on('data',chunk=>{
   if(ws.readyState===WebSocket.OPEN)ws.send(JSON.stringify({type:'chunk',id,data:chunk.toString('base64')}))
  })
  res.on('end',()=>{
   active.delete(id)
   if(ws.readyState===WebSocket.OPEN)ws.send(JSON.stringify({type:'end',id}))
  })
  res.on('error',e=>{
   active.delete(id)
   if(ws.readyState===WebSocket.OPEN)ws.send(JSON.stringify({type:'error',id,message:e.message}))
  })
 })
 req.on('error',e=>{
  active.delete(id)
  if(ws.readyState===WebSocket.OPEN)ws.send(JSON.stringify({type:'error',id,message:e.message}))
 })
 active.set(id,req)
 if(body.length)req.write(body)
 req.end()
}
process.on('SIGINT',()=>{stopped=true;socket?.close();process.exit(0)})
process.on('SIGTERM',()=>{stopped=true;socket?.close();process.exit(0)})
log('本机办公室：'+localBase.origin)
log('云端地址：'+cloudArg)
connect()
