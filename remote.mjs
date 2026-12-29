import {createServer} from 'node:https'
import {generateKeyPair,randomBytes,randomInt,X509Certificate} from 'node:crypto'
import {promisify} from 'node:util'
import {networkInterfaces} from 'node:os'
import {readFileSync} from 'node:fs'

const privateIp=ip=>/^(10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.)/.test(ip)
export function addresses(){
 return Object.values(networkInterfaces()).flat().filter(n=>!n.internal&&n.family==='IPv4'&&privateIp(n.address)).map(n=>n.address)
}
async function certificate(ip){
 const forge=(await import('node-forge')).default
 const pair=await promisify(generateKeyPair)('rsa',{modulusLength:2048,
  publicKeyEncoding:{type:'spki',format:'pem'},privateKeyEncoding:{type:'pkcs8',format:'pem'}})
 const cert=forge.pki.createCertificate()
 cert.publicKey=forge.pki.publicKeyFromPem(pair.publicKey)
 cert.serialNumber='01'+randomBytes(15).toString('hex')
 cert.validity.notBefore=new Date(Date.now()-60000)
 cert.validity.notAfter=new Date(Date.now()+86400000)
 const name=[{name:'commonName',value:'Office LAN'}]
 cert.setSubject(name);cert.setIssuer(name)
 cert.setExtensions([{name:'subjectAltName',altNames:[{type:7,ip}]},{name:'basicConstraints',cA:false}])
 cert.sign(forge.pki.privateKeyFromPem(pair.privateKey),forge.md.sha256.create())
 return {key:pair.privateKey,cert:forge.pki.certificateToPem(cert),minVersion:'TLSv1.2'}
}
// Separate TLS listener. No proxy to the desktop server, no filesystem or settings routes.
export function phone({snapshot,command,test=false}){
 let session,starting=false
 function stop(){
  if(!session)return
  const s=session
  session=null
  clearTimeout(s.timer)
  s.server.close()
  s.server.closeAllConnections()
 }
 function status(){
  const s=session
  return {addresses:test?['127.0.0.1']:addresses(),...(s&&{url:s.url,pin:s.pin,until:s.until,paired:!!s.token,fingerprint:s.fingerprint})}
 }
 async function start(ip){
  if(starting||session||!status().addresses.includes(ip))throw Error('请选择可用的局域网地址，或先关闭已有连接')
  starting=true
  try{
   const tls=await certificate(ip)
   const s={pin:String(randomInt(10000000,100000000)),tries:0,fingerprint:new X509Certificate(tls.cert).fingerprint256}
   function expire(ms){
    clearTimeout(s.timer);s.until=Date.now()+ms
    s.timer=setTimeout(()=>{if(session===s)stop()},ms).unref()
   }
   const server=s.server=createServer({...tls,requestTimeout:10000,headersTimeout:8000},async(req,res)=>{
    function send(code,data,type='application/json; charset=utf-8'){
     res.writeHead(code,{'Content-Type':type,'Cache-Control':'no-store','X-Content-Type-Options':'nosniff',
      'Referrer-Policy':'no-referrer','Content-Security-Policy':"default-src 'self'; frame-ancestors 'none'; base-uri 'none'; object-src 'none'"})
     res.end(typeof data==='string'||Buffer.isBuffer(data)?data:JSON.stringify(data))
    }
    if(s!==session||Date.now()>=s.until||'https://'+req.headers.host!==s.url||
       (test?req.socket.remoteAddress!==ip:!privateIp(req.socket.remoteAddress)))return send(403,{})
    if(req.method==='GET'){
     if(req.url==='/manrope.woff2')return send(200,readFileSync('node_modules/@fontsource-variable/manrope/files/manrope-latin-wght-normal.woff2'),'font/woff2')
     const file=new Map([['/theme.css',['theme.css','text/css']],['/',['manage.html','text/html']],['/manage.css',['manage.css','text/css']],['/manage.js',['manage.js','text/javascript']]]).get(req.url)
     return file?send(200,readFileSync(file[0],'utf8'),file[1]+'; charset=utf-8'):send(404,{})
    }
    if(req.method!=='POST'||req.headers.origin!==s.url||req.headers['content-type']!=='application/json')return send(403,{})
    try{
     let body=''
     req.setEncoding('utf8')
     for await(const chunk of req){body+=chunk;if(body.length>16000)return send(413,{})}
     if(session!==s||Date.now()>=s.until)return send(401,{})
     const data=JSON.parse(body)
     if(req.url==='/pair'&&s.pin){
      if(data.pin!==s.pin){
       if(++s.tries>=5){s.pin=null;expire(1000)}
       return send(401,{error:'配对码错误或已失效'})
      }
      s.pin=null;s.token=randomBytes(32).toString('hex');expire(7200000)
      return send(200,{token:s.token})
     }
     if(!s.token||req.headers.authorization!=='Bearer '+s.token)return send(401,{error:'请在电脑上重新配对'})
     if(req.url==='/snapshot')return send(200,await snapshot())
     if(req.url==='/command')return send(200,await command(data))
     return send(404,{})
    }catch(e){return send(409,{error:e.message})}
   })
   server.maxConnections=12
   await new Promise((ok,fail)=>server.once('error',fail).listen(0,ip,ok))
   s.url='https://'+ip+':'+server.address().port
   session=s;expire(180000)
   return status()
  }finally{starting=false}
 }
 return {start,status,stop}
}
