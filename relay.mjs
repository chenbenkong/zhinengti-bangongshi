import {randomBytes} from 'node:crypto'
import {WebSocketServer,WebSocket} from 'ws'

// Cloud-side relay: authenticated browser requests are forwarded over an outbound
// WebSocket to the user's local connector, which talks to the local office service.
export function relayHub(){
 const devices=new Map(),pending=new Map(),inflight=new Map()
 let active=null,deviceName='',serial=0
 const wss=new WebSocketServer({noServer:true})

 function send(ws,message){
  if(ws.readyState===WebSocket.OPEN)ws.send(JSON.stringify(message))
 }
 function prune(){
  const now=Date.now()
  for(const [code,item] of pending)if(now-item.at>300000){
   clearTimeout(item.timer)
   pending.delete(code)
   item.ws.close(4003,'pair timeout')
  }
 }
 function replaceActive(ws){
  if(active&&active!==ws){try{active.close(4009,'replaced')}catch{}}
  active=ws
 }
 function status(){
  return {connected:alternateActive(),device:deviceName,pending:pending.size}
 }
 function alternateActive(){
  return !!(active&&active.readyState===WebSocket.OPEN)
 }
 function failInflight(ws,message){
  for(const [id,item] of inflight){
   if(item.ws!==ws)continue
   inflight.delete(id)
   if(item.res&&!item.res.writableEnded){
    if(!item.headersSent){
     item.res.writeHead(502,{'Content-Type':'text/plain;charset=utf-8'})
     item.res.end(message||'本机连接器已断开')
    }else item.res.end()
   }
  }
 }
 wss.on('connection',ws=>{
  let authorized=false,connectorId='',pairTimer=null,heartbeat=null
  ws.on('error',()=>ws.terminate())
  const authTimer=setTimeout(()=>{if(!authorized)ws.close(4008,'hello timeout')},15000)
  ws.on('close',()=>{
   clearTimeout(authTimer)
   if(pairTimer)clearTimeout(pairTimer)
   if(heartbeat)clearInterval(heartbeat)
   for(const [code,item] of pending)if(item.ws===ws){clearTimeout(item.timer);pending.delete(code)}
   if(active===ws){active=null;deviceName=''}
   failInflight(ws)
  })
  ws.on('message',data=>{
   let m
   try{m=JSON.parse(data.toString())}catch{return}
   if(!m||typeof m!=='object')return
   if(!authorized){
    if(m.type!=='hello')return
    clearTimeout(authTimer)
    connectorId=typeof m.connectorId==='string'&&/^[a-f0-9]{8,64}$/i.test(m.connectorId)?m.connectorId:''
    if(!connectorId)return ws.close(4000,'bad connector id')
    const name=typeof m.name==='string'?m.name.slice(0,80):''
    const token=typeof m.token==='string'?m.token:''
    if(token&&devices.get(connectorId)===token){
     authorized=true;replaceActive(ws);deviceName=name
     if(typeof m.pairCode==='string')pending.delete(m.pairCode)
     send(ws,{type:'ready'})
     heartbeat=setInterval(()=>send(ws,{type:'ping'}),25000)
     return
    }
    const code=typeof m.pairCode==='string'&&/^\d{6}$/.test(m.pairCode)?m.pairCode:''
    if(!code)return ws.close(4001,'pair code required')
    prune()
    const existing=pending.get(code)
    if(existing&&existing.ws!==ws)return ws.close(4002,'pair code in use')
    if(pairTimer)clearTimeout(pairTimer)
    pairTimer=setTimeout(()=>{
     const item=pending.get(code)
     if(item&&item.ws===ws&&!authorized){pending.delete(code);ws.close(4003,'pair timeout')}
    },300000)
    pending.set(code,{
     ws,connectorId,at:Date.now(),timer:pairTimer,wsAuthorized:()=>authorized,
     approve(deviceToken){
      authorized=true
      clearTimeout(pairTimer)
      pending.delete(code)
      replaceActive(ws);deviceName=name
      devices.set(connectorId,deviceToken)
      send(ws,{type:'authorized',deviceToken})
      heartbeat=setInterval(()=>send(ws,{type:'ping'}),25000)
     },
    })
    send(ws,{type:'pair_pending'})
    return
   }
   if(m.type==='res'||m.type==='chunk'||m.type==='end'||m.type==='error'){
    const item=inflight.get(m.id)
    if(!item)return
    const res=item.res
    if(m.type==='res'){
     if(res.destroyed||res.writableEnded){inflight.delete(m.id);return}
     const headers={}
     for(const [k,v] of Object.entries(m.headers||{})){
      if(typeof v==='string'&&!/^[:\s]/.test(k))headers[k]=v
     }
     res.writeHead(Number(m.status)||502,headers)
     item.headersSent=true
    }else if(m.type==='chunk'){
     if(res.destroyed||res.writableEnded){inflight.delete(m.id);return}
     if(typeof m.data==='string')res.write(Buffer.from(m.data,'base64'))
    }else if(m.type==='end'){
     inflight.delete(m.id)
     if(!res.writableEnded)res.end()
    }else if(m.type==='error'){
     inflight.delete(m.id)
     if(!item.headersSent&&!res.writableEnded){
      res.writeHead(502,{'Content-Type':'text/plain;charset=utf-8'})
      res.end('本机办公室不可用：'+(typeof m.message==='string'?m.message:'连接失败'))
     }else if(!res.writableEnded)res.end()
    }
   }
  })
 })
 function attach(server){
  server.on('upgrade',(req,socket,head)=>{
   let path
   try{path=new URL(req.url,'http://relay').pathname}catch{return socket.destroy()}
   if(path!=='/relay')return socket.destroy()
   wss.handleUpgrade(req,socket,head,ws=>wss.emit('connection',ws,req))
  })
 }
 function approve(code){
  prune()
  const item=pending.get(String(code||''))
  if(!item)return false
  const deviceToken=randomBytes(24).toString('hex')
  item.approve(deviceToken)
  return true
 }
 function proxy(req,res){
  if(!alternateActive()){
   res.writeHead(503,{'Content-Type':'text/plain;charset=utf-8'})
   res.end('本机连接器尚未连接，请先在本机运行 node connector.mjs')
   return
  }
  const id=String(++serial)
  const ws=active
  const headers={}
  for(const key of ['content-type','accept','accept-language','sec-fetch-site','sec-fetch-mode','sec-fetch-dest','user-agent']){
   if(req.headers[key])headers[key]=req.headers[key]
  }
  const chunks=[]
  let size=0,failed=false
  req.on('data',chunk=>{
   size+=chunk.length
   if(size>4*1024*1024){failed=true;req.destroy();return}
   chunks.push(chunk)
  })
  req.on('error',()=>{if(inflight.has(id))inflight.delete(id)})
  req.on('end',()=>{
   if(failed)return
   if(ws.readyState!==WebSocket.OPEN){
    if(!res.writableEnded){res.writeHead(503,{'Content-Type':'text/plain;charset=utf-8'});res.end('本机连接器已断开')}
    return
   }
   const item={ws,res,headersSent:false}
   inflight.set(id,item)
   res.on('close',()=>{
    if(inflight.has(id)&&!res.writableEnded){inflight.delete(id);send(ws,{type:'abort',id})}
   })
   send(ws,{type:'req',id,method:req.method,url:req.url,headers,body:Buffer.concat(chunks).toString('base64')})
  })
 }
 return {attach,approve,status,proxy}
}
