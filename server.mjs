import {conversationImage} from './conversation.mjs'
import {detect,diagnostics} from './providers.mjs'
import {mkdirSync,existsSync} from 'node:fs'
import {playWall} from './play-wall.mjs'
import {nativeGames,nativeCover,nativeStatus,startNativeGame,refreshExports} from './native-wall.mjs'
import {media} from './media.mjs'
import {directory,projectRoot} from './activity.mjs'
import {office} from './sessions.mjs'
import {workflows} from './workflow.mjs'
import {externalSessions} from './external.mjs'
import http from 'node:http'
import {operations} from './operations.mjs'
import {controls} from './control.mjs'
import {spawn} from 'node:child_process'
import {readFileSync,realpathSync,createReadStream} from 'node:fs'
import {resolve,isAbsolute} from 'node:path'
import {fileURLToPath} from 'node:url'
import {randomBytes} from 'node:crypto'
import cloudConfig from './cloud-config.mjs'
import {relayHub} from './relay.mjs'
import {accountInfo,loginInfo,startLogin,cancelLogin} from './workbuddy-login.mjs'
import {billingInfo,checkinInfo,ensureCheckin,invalidateBilling} from './workbuddy-billing.mjs'
import {workbuddyModels} from './workbuddy.mjs'
process.chdir(fileURLToPath(new URL('.',import.meta.url)))
const port=Number(process.env.SYA_PORT||process.env.PORT||4322), host='127.0.0.1:'+port, url='http://'+host
const localHosts=new Set([host,'localhost:'+port])
const openDeployment=!!process.env.PORT&&!process.env.SYA_PORT
const bind=process.env.SYA_HOST||(openDeployment?'0.0.0.0':'127.0.0.1')
const cloud=relayHub()
const cloudSessions=new Map()
function cloudCookie(id,clear=false){
 const secure=process.env.SYA_CLOUD_INSECURE_COOKIE==='1'?'':'; Secure'
 return 'sya_cloud='+id+'; Path=/; HttpOnly; SameSite=Lax; Max-Age='+(clear?0:604800)+secure
}
function cloudSession(req){
 const match=/(?:^|;\s*)sya_cloud=([a-f0-9]{24,64})/.exec(req.headers.cookie||'')
 if(!match)return null
 const item=cloudSessions.get(match[1])
 if(!item||item.expires<Date.now()){cloudSessions.delete(match[1]);return null}
 return {...item,id:match[1]}
}
async function verifyCloudToken(token){
 const endpoint=process.env.SYA_CLOUD_AUTH_URL||(cloudConfig.endpoint.replace(/\/+$/,'')+'/.cloud/auth/v1/user/me')
 try{
  const res=await fetch(endpoint,{headers:{Authorization:'Bearer '+token,'x-wb-webapp-access-key':cloudConfig.publishableKey},signal:AbortSignal.timeout(10000)})
  if(!res.ok)return null
  const data=await res.json()
  const raw=data?.user||data?.data?.user||data?.data||data
  if(!raw||typeof raw!=='object')return null
  const uid=typeof raw.sub==='string'?raw.sub:typeof raw.uid==='string'?raw.uid:typeof raw.id==='string'?raw.id:''
  if(!uid||raw.is_anonymous===true||raw.isAnonymous===true)return null
  const name=raw.name||raw.nickname||raw.email||raw.phone_number||'WorkBuddy 用户'
  return {uid,name:String(name).slice(0,80)}
 }catch{return null}
}
function readCloudJson(req,limit=8192){
 return new Promise(resolve=>{
  let body=''
  req.setEncoding('utf8')
  req.on('data',part=>{if(body.length<=limit)body+=part})
  req.on('end',()=>{try{resolve(JSON.parse(body||'{}'))}catch{resolve(null)}})
  req.on('error',()=>resolve(null))
 })
}
function handleCloud(req,r,p){
 const q=p.indexOf('?'),pathname=q<0?p:p.slice(0,q),search=q<0?'':p.slice(q)
 const json=(code,value,headers={})=>{r.writeHead(code,{'Content-Type':'application/json;charset=utf-8','Cache-Control':'no-store',...headers});r.end(JSON.stringify(value))}
 const text=(code,value)=>{r.writeHead(code,{'Content-Type':'text/plain;charset=utf-8','Cache-Control':'no-store'});r.end(value)}
 const served=()=>{
  r.writeHead(200,{'Content-Type':'text/html;charset=utf-8','Cache-Control':'no-store','Content-Security-Policy':"default-src 'none'; script-src 'self' https://cdn.jsdelivr.net; style-src 'unsafe-inline'; connect-src 'self'; img-src 'self' data:; base-uri 'none'; form-action 'self'; frame-ancestors 'none'",'X-Content-Type-Options':'nosniff'})
  r.end(readFileSync('cloud.html'))
 }
 if(pathname==='/cloud-config.js'){
  if(req.method!=='GET')return text(405,'Method Not Allowed'),true
  r.writeHead(200,{'Content-Type':'text/javascript;charset=utf-8','Cache-Control':'no-store'})
  r.end('globalThis.SYA_CLOUD_CONFIG = '+JSON.stringify({endpoint:cloudConfig.endpoint,oauthRelayBaseUrl:cloudConfig.oauthRelayBaseUrl,publishableKey:cloudConfig.publishableKey,appName:cloudConfig.appName})+';')
  return true
 }
 if(pathname==='/cloud.js'){
  if(req.method!=='GET')return text(405,'Method Not Allowed'),true
  r.writeHead(200,{'Content-Type':'text/javascript;charset=utf-8','Cache-Control':'no-store'})
  r.end(readFileSync('cloud.js'))
  return true
 }
 if(pathname==='/cloud/status'){
  const session=cloudSession(req),state=cloud.status()
  return json(200,{loggedIn:!!session,connected:state.connected,device:state.device,pending:state.pending}),true
 }
 if(pathname==='/cloud/auth'||pathname==='/cloud/pair'||pathname==='/cloud/logout'){
  if(req.method!=='POST'||!sameOrigin(req))return text(403,'Forbidden'),true
  readCloudJson(req).then(async body=>{
   if(!body)return json(400,{error:'请求格式错误'})
   if(pathname==='/cloud/auth'){
    const token=typeof body.token==='string'?body.token.trim():''
    if(!token||token.length>4096)return json(400,{error:'缺少登录凭据'})
    const user=await verifyCloudToken(token)
    if(!user)return json(401,{error:'登录状态校验失败，请重新登录。'})
    const id=randomBytes(24).toString('hex')
    cloudSessions.set(id,{user,expires:Date.now()+7*86400000})
    return json(200,{ok:true,user:{name:user.name}},{'Set-Cookie':cloudCookie(id)})
   }
   const session=cloudSession(req)
   if(!session)return json(401,{error:'请先登录 WorkBuddy 账号'})
   if(pathname==='/cloud/pair'){
    const code=typeof body.code==='string'?body.code.trim():''
    if(!/^\d{6}$/.test(code))return json(400,{error:'请输入 6 位数字配对码'})
    if(!cloud.approve(code))return json(404,{error:'配对码不存在或已过期，请在本机重新运行连接器'})
    return json(200,{ok:true})
   }
   cloudSessions.delete(session.id)
   return json(200,{ok:true},{'Set-Cookie':cloudCookie('',true)})
  }).catch(()=>{try{json(500,{error:'服务暂时不可用'})}catch{}})
  return true
 }
 const session=cloudSession(req)
 const callback=/(?:^|&)(?:code|error)=/.test(search.slice(1))
 if(req.method==='GET'&&(pathname==='/login'||(pathname==='/'&&(callback||!session||!cloud.status().connected)))){
  served()
  return true
 }
 if(!session){
  if(req.method==='GET'&&(pathname==='/'||pathname==='/index.html')){r.writeHead(302,{Location:'/login'+search});r.end();return true}
  return text(401,'请先登录 WorkBuddy 账号'),true
 }
 if(!cloud.status().connected){
  if(req.method==='GET'&&pathname==='/'){r.writeHead(303,{Location:'/login'+search});r.end();return true}
  return text(503,'本机连接器尚未连接，请在本机运行 node connector.mjs'),true
 }
 cloud.proxy(req,r)
 return true
}
function sameOrigin(req){
 if(req.headers.origin===url||(!openDeployment&&req.headers.origin==='http://localhost:'+port))return true
 if(!openDeployment)return !req.headers.origin
 if(req.headers['sec-fetch-site']==='same-origin')return true
 if(!req.headers.origin)return true
 const proto=req.headers['x-forwarded-proto']?.split(',')[0].trim()||'https'
 const reqHost=req.headers['x-forwarded-host']?.split(',')[0].trim()||req.headers.host||''
 return req.headers.origin===proto+'://'+reqHost
}
if(!process.argv.some(a=>a.startsWith('--project=')))mkdirSync('studio',{recursive:true})
const cwd=realpathSync(resolve(process.argv.find(a=>a.startsWith('--project='))?.slice(10)||'studio'))
const files={'/':'index.html','/office.css':'office.css','/room.js':'room.js','/three.module.js':'node_modules/three/build/three.module.js','/three.core.js':'node_modules/three/build/three.core.js'}
const modules={'/Reflector.js':'objects/Reflector.js','/GLTFLoader.js':'loaders/GLTFLoader.js','/utils/BufferGeometryUtils.js':'utils/BufferGeometryUtils.js','/SkeletonUtils.js':'utils/SkeletonUtils.js'}
const types={css:'text/css;charset=utf-8',wav:'audio/wav',json:'application/json',glb:'model/gltf-binary',gltf:'model/gltf+json',jpg:'image/jpeg',bin:'application/octet-stream'}
for(const f of ["herringbone_parquetDiffuse.jpg","herringbone_parquetnor_gl.jpg","terrazzo_tilesDiffuse.jpg","terrazzo_tilesnor_gl.jpg","white_oak_veneerDiffuse.jpg","white_oak_veneernor_gl.jpg","manhattan.jpg","view9.jpg","view117.jpg","view28.jpg","view81.jpg","view70.jpg","view119.jpg","left.glb","right.glb","motion.json"])files['/assets/'+f]='assets/'+f
for(const file of ['theme.css','projects.js','projects.css','boot.js','manage.js','manage.css','system.js','system.css','saves.js'])files['/'+file]=file
files['/manage']=files['/park']='manage.html'
files['/qr.js']='node_modules/qrcode-generator/dist/qrcode.mjs'
files['/performance.js']='performance.js'
files['/welcome.js']='welcome.js'
files['/account.js']='account.js'
files['/wardrobe.js']='wardrobe.js'
for(const f of ['driver.glb', 'driver.jpg', 'driverBrow.jpg', 'driverEye.jpg', 'driverHair.jpg', 'driverIris.jpg', 'driverNormal.jpg', 'office-wardrobe.bin', 'office-people.bin'])files['/assets/'+f]='assets/'+f
for(const file of ['personnel.js','company.js','director.js','premises.js','immersion.js'])files['/'+file]=file
files['/task-panel.js']='task-panel.js'
files['/studio-tools.js']='studio-tools.js'
files['/hands.js']='hands.js'
files['/rig.js']='rig.js'
files['/keyboards.js']='keyboards.js'
files['/firearms.js']='firearms.js'
for(const font of ['fraunces','manrope'])files['/'+font+'.woff2']='node_modules/@fontsource-variable/'+font+'/files/'+font+'-latin-wght-normal.woff2'
const fixture=process.argv[1]?.endsWith('fixture.mjs')
const available=fixture?{Codex:true,Claude:false,Antigravity:false,DeepSeek:false}:detect()
const clients=new Set(),pending=new Map()
let timer
function write(r,data){
 if(!r.destroyed)r.write('data: '+JSON.stringify(data)+'\n\n')
}
// Coalesce token bursts separately for each conversation.
function publish(delta){
 const key=delta.task?.id||delta.removed||delta.flow?.id||delta.workspace.project.key
 pending.set(key,delta)
 timer??=setTimeout(()=>{
  timer=null
  for(const data of pending.values())for(const r of clients)write(r,data)
  pending.clear()
 },65)
}
const projects=[]
for(const path of [cwd,...process.argv.filter(a=>a.startsWith('--project=')).map(a=>realpathSync(resolve(a.slice(10))))]){
 const project=await directory(path)
 if(!projects.some(p=>p.key===project.key))projects.push({...project,cwd:path})
}
const games=new Map(projects.map(p=>[p.key,{key:p.key,name:p.name,cwd:p.cwd,read:playWall(p.cwd,url)}]))
const ops=operations({projects,available,fixture})
const manager=office(projects,available,publish,ops)
const flows=workflows(manager,flow=>publish({flow}))
const external=externalSessions(cwd,available,manager.has)
const live={...external,list:()=>external.list().then(ops.observe)}
const published=new Map()
async function discover(){
 const data=await live.list()
 // External sessions publish native games only through a dedicated play/
 // directory. Other exports require the user's existing project link.
 if(process.platform==='win32'&&process.env.SYA_PREVIEWS!=='off'){
  for(const {project} of data.agents){
   const cwd=projectRoot(project)
   if(cwd&&!games.has(project.key))published.set(project.key,{key:project.key,name:project.name,cwd,seen:Date.now()})
  }
 }
 return data
}
function scanGames(){
 // A short grace period catches an export written just as its agent exits.
 // Keep a delivered game until the file disappears or this service stops.
 const delivered=refreshExports(games,published.values())
 for(const [key,project] of published){
  if(games.has(key)||(!delivered.has(key)&&Date.now()-project.seen>30000))published.delete(key)
 }
}
const desk=controls({url,manager,live,flows,fixture,shutdown,ops})
ops.init(manager,desk.notify)
function shutdown(){desk.close();live.dispose();manager.dispose();process.exit(0)}
process.once('SIGINT',shutdown)
process.once('SIGTERM',shutdown)
// Only an explicit weather request contacts the fixed Manhattan forecast service.
let forecast,refreshWeather
async function manhattan(){
 if(forecast&&Date.now()-forecast.at<900000)return forecast
 if(!refreshWeather)refreshWeather=(async()=>{
  const response=await fetch('https://api.open-meteo.com/v1/forecast?latitude=40.758&longitude=-73.9855&current=temperature_2m,precipitation,cloud_cover,weather_code',{redirect:'error',signal:AbortSignal.timeout(6500)})
  if(!response.ok)throw Error('forecast unavailable')
  const {temperature_2m:temp,precipitation:mm,cloud_cover:cloud,weather_code:code}=(await response.json()).current
  if(![temp,mm,cloud,code].every(Number.isFinite))throw Error('invalid forecast')
  return forecast={temp,mm,cloud,code,at:Date.now()}
 })().finally(()=>{refreshWeather=null})
 return refreshWeather
}
const server=http.createServer((req,r)=>{
 const p=req.url
 if(openDeployment&&handleCloud(req,r,p))return
 r.setHeader('Cache-Control','no-store')
 r.setHeader('Content-Security-Policy',"default-src 'self'; img-src 'self' blob:; connect-src 'self' blob:; style-src 'self' 'unsafe-inline'; frame-src http://127.0.0.1:* http://localhost:*; frame-ancestors 'none'")
 function end(code,msg=''){r.writeHead(code);r.end(msg)}
 if((!openDeployment&&!localHosts.has((req.headers.host||'').toLowerCase()))||req.headers['sec-fetch-site']==='cross-site'||!sameOrigin(req))return end(403)
 if(p.startsWith('/tray/'))return desk.trayAction(req,end).catch(()=>end(503))
 if(p==='/window'&&req.method==='GET'&&req.headers['sec-fetch-site']==='same-origin')return desk.watch(r)
 function report(){
  r.setHeader('Content-Type','application/json;charset=utf-8')
  end(200,JSON.stringify({app:'slave-your-agents',node:process.versions.node,platform:process.platform,activity:!fixture&&process.env.SYA_ACTIVITY!=='off',projects:projects.length,providers:diagnostics(available)}))
 }
 if(req.method==='GET'){
  if(p==='/weather/manhattan'){
   if(req.headers['sec-fetch-site']!=='same-origin')return end(403)
   r.setHeader('Content-Type','application/json;charset=utf-8')
   return manhattan().then(data=>end(200,JSON.stringify(data)),()=>end(503,'{}'))
  }
  if(p==='/diagnostics'){
   if(req.headers['sec-fetch-site']!=='same-origin')return end(403)
   return report()
  }
  if(p==='/workbuddy/account'){
   if(req.headers['sec-fetch-site']!=='same-origin')return end(403)
   r.setHeader('Content-Type','application/json;charset=utf-8')
   const account=accountInfo()
   if(!account.loggedIn)return end(200,JSON.stringify({account,login:loginInfo(),billing:{available:false,reason:'尚未登录 WorkBuddy 账号'},checkin:{status:'not-logged-in'}}))
   return Promise.all([billingInfo().catch(()=>({available:false})),ensureCheckin().catch(()=>({status:'error'}))])
    .then(([billing,checkin])=>{
     if(billing&&billing.code===401)account.sessionExpired=true;
     return end(200,JSON.stringify({account,login:loginInfo(),billing:account.sessionExpired?{available:false}:billing,checkin}))
    })
  }
  if(p==='/workbuddy/models'){
   if(req.headers['sec-fetch-site']!=='same-origin')return end(403)
   r.setHeader('Content-Type','application/json;charset=utf-8')
   return end(200,JSON.stringify({models:workbuddyModels()}))
  }
  // Optional user-owned suit, kept out of the public asset bundle.
  if(p==='/assets/operator.glb'){
   if(req.headers['sec-fetch-site']!=='same-origin')return end(403)
   if(!existsSync('assets/operator.glb'))return end(204)
   r.setHeader('Content-Type',types.glb)
   return createReadStream('assets/operator.glb').on('error',()=>end(404)).pipe(r)
  }
  if(p.startsWith('/conversation-image/')){
   if(req.headers['sec-fetch-site']!=='same-origin'||req.headers['sec-fetch-dest']&&!['image','empty'].includes(req.headers['sec-fetch-dest']))return end(403)
   const image=conversationImage(p)
   if(!image)return end(404)
   r.setHeader('Content-Type',image.type)
   r.setHeader('X-Content-Type-Options','nosniff')
   r.setHeader('Cross-Origin-Resource-Policy','same-origin')
   return end(200,image.bytes)
  }
  const item=p.startsWith('/output/')&&manager.workspaces.get(p.split('/')[2])?.files.get(p)
  if(item){
   r.setHeader('Content-Type',item.type);r.setHeader('X-Content-Type-Options','nosniff')
   r.setHeader('Cross-Origin-Resource-Policy','same-origin');return end(200,item.bytes)
  }
  if(p==='/build-cover'||p.startsWith('/build-cover/')){
   if(req.headers['sec-fetch-site']!=='same-origin')return end(403)
   const game=games.get(p.split('/')[2]||projects[0].key)
   if(!game)return end(404)
   return game.read(true).then(file=>{
    if(!file)return end(404)
    r.setHeader('Content-Type','image/png');r.setHeader('X-Content-Type-Options','nosniff')
    createReadStream(file.path).on('error',()=>r.destroy()).pipe(r)
   }).catch(()=>end(503))
  }
  if(p.startsWith('/native-cover/')){
   if(req.headers['sec-fetch-site']!=='same-origin')return end(403)
   try{
    const image=nativeCover(p.slice('/native-cover/'.length))
    if(!image)return end(204)
    r.setHeader('Content-Type','image/png')
    r.setHeader('X-Content-Type-Options','nosniff')
    return end(200,image)
   }catch{return end(204)}
  }
  if(p==='/native-status'){
   if(req.headers['sec-fetch-site']!=='same-origin')return end(403)
   r.setHeader('Content-Type','application/json;charset=utf-8')
   return end(200,JSON.stringify(nativeStatus()))
  }
  if(p==='/build'){
   if(req.headers['sec-fetch-site']!=='same-origin')return end(403)
   r.setHeader('Content-Type','application/json;charset=utf-8')
   scanGames()
   return Promise.all([...games.values()].map(async ({key,name,read})=>({key,name,...await read()})))
    .then(list=>end(200,JSON.stringify({...list[0],games:[...list,...nativeGames()]}))).catch(()=>end(503))
  }
  if(p==='/reports'||p.startsWith('/reports/')){
   if(req.headers['sec-fetch-site']!=='same-origin')return end(403)
   r.setHeader('Content-Type','application/json;charset=utf-8')
   return end(200,JSON.stringify(manager.workspaces.get(p.split('/')[2]||projects[0].key)?.files.history()||[]))
  }
  if(p==='/activity'){
   if(req.headers['sec-fetch-site']!=='same-origin')return end(403)
   r.setHeader('Content-Type','application/json;charset=utf-8')
   return discover().then(data=>end(200,JSON.stringify(data)),()=>end(503))
  }
  if(p==='/events'){
   r.writeHead(200,{'Content-Type':'text/event-stream'})
   clients.add(r);r.on('close',()=>clients.delete(r));write(r,{...manager.snapshot(),flows:flows.list()});return
  }
  if(Object.hasOwn(modules,p)){
   r.setHeader('Content-Type','text/javascript')
   return end(200,readFileSync('node_modules/three/examples/jsm/'+modules[p],'utf8').replaceAll("from 'three'","from '/three.module.js'"))
  }
  if(!Object.hasOwn(files,p))return end(404)
  if(p.endsWith('.woff2')){r.setHeader('Content-Type','font/woff2');return end(200,readFileSync(files[p]))}
  if(p.startsWith('/assets/')||p.endsWith('.css')){
   r.setHeader('Content-Type',types[p.split('.').pop()])
   return end(200,readFileSync(files[p]))
  }
  r.setHeader('Content-Type',(files[p].endsWith('.html')?'text/html':'text/javascript')+';charset=utf-8')
  return end(200,readFileSync(files[p]))
 }
 if(req.method!=='POST'||!req.headers.origin||!sameOrigin(req)||req.headers['content-type']!=='text/plain')return end(403)
 let body=''
 req.setEncoding('utf8').on('data',s=>{if(body.length<=16000)body+=s}).on('end',()=>{
  if(p==='/native-play'){
   if(req.headers['sec-fetch-site']!=='same-origin'||req.headers['sec-fetch-dest']!=='empty')return end(403)
   scanGames()
   const run=startNativeGame(body)
   if(run===undefined)return end(404)
   if(!run)return end(409)
   r.setHeader('Content-Type','application/json;charset=utf-8')
   return end(200,JSON.stringify(run))
  }
  if(p==='/build-link'){
   if(req.headers['sec-fetch-site']!=='same-origin'||!/^[a-f0-9]{20}$/.test(body))return end(403)
   // The browser supplies only an existing session's project ID, never a path.
   return discover().then(({agents})=>{
    const project=agents.find(a=>a.project?.key===body)?.project
    const path=projectRoot(project)
    if(!path||!isAbsolute(path)||/^[\\/]{2}/.test(path))return end(404)
    if(!games.has(body))games.set(body,{key:body,name:project.name,cwd:path,read:playWall(path,url)})
    end(200)
   }).catch(()=>end(503))
  }
  if(p==='/rescan'){
   if(!fixture){
    const next=detect()
    for(const key of Object.keys(available))if(!Object.hasOwn(next,key))delete available[key]
    Object.assign(available,next)
    for(const client of clients)write(client,{providers:available})
   }
   return report()
  }
  if(p==='/workbuddy/login'||p==='/workbuddy/login/cancel'){
   r.setHeader('Content-Type','application/json;charset=utf-8')
   if(p.endsWith('/cancel'))return cancelLogin().then(cancelled=>end(200,JSON.stringify({cancelled,login:loginInfo()})))
   return startLogin().then(info=>end(200,JSON.stringify(info)),e=>end(409,JSON.stringify({error:e.message})))
  }
  if(p==='/media'){
   r.setHeader('Content-Type','application/json;charset=utf-8')
   return media(body,end)
  }
  if(body.length>16000)return end(413,'指令过长')
  if(p.startsWith('/desk/')){
   r.setHeader('Content-Type','application/json;charset=utf-8')
   return Promise.resolve().then(()=>desk.handle(p.slice(6),JSON.parse(body||'{}')))
    .then(value=>end(200,JSON.stringify(value)),e=>end(409,JSON.stringify({error:e.message})))
  }
  if(desk.busy)return end(409,'更新中，请稍后重试')
  const fields=p.split('/'),action=fields[1],id=fields[2],arg=fields[3]
  Promise.resolve().then(async()=>{
   if(p==='/workflow/start'||p==='/workflow/stop'){
    const data=JSON.parse(body)
    const job=p.endsWith('/start')?flows.start(data):flows.stop(data.id)
    return JSON.stringify(flows.list().find(j=>j.id===job))
   }
   if(fields.length!==4)throw Error('请指定会话和轮次')
   if(action==='hire'){
    const {name,model,permission,task}=JSON.parse(body)
    return manager.create(id,arg,task,{name,model,permission})
   }
   if(action==='dismiss'||action==='rework'){
    if(!manager.has(id))throw Error('只能操作办公室创建的会话')
    await manager.control(id,action,body.trim(),Number(arg))
    return id
   }
   if(action==='run'){
    if(!body.trim())throw Error('请填写任务')
    const model=String(req.headers['x-sya-model']||'').trim()
    const permission=String(req.headers['x-sya-permission']||'').trim()
    return manager.create(id,arg,body.trim(),{...(model?{model}:{}),...(permission?{permission}:{})})
   }
   if(action==='open'&&!manager.has(id))return live.control(id,action,'',arg)
   if(action==='decision'&&!manager.has(id))throw Error('请在原客户端审批')
   if(!['stop','steer','continue','close','decision'].includes(action))throw Error('不支持该操作')
   if(manager.has(id))await manager.control(id,action,body.trim(),Number(arg))
   else await live.control(id,action,body.trim(),arg)
   return id
  }).then(key=>end(200,key),e=>end(e.message==='刚刚已催办'?429:409,e.message))
 })
})
if(openDeployment)cloud.attach(server)
server.listen(port,bind,()=>{
 console.log(url,cwd)
 if(!fixture){
  ensureCheckin().catch(()=>{})
  setInterval(()=>{ensureCheckin().catch(()=>{})},60*60*1000).unref()
  setInterval(()=>{invalidateBilling()},5*60*1000).unref()
 }
 if(!fixture&&process.platform==='win32'&&(process.argv.includes('--open')||process.argv.includes('--tray')||process.argv[1]?.endsWith('Office-Host.mjs'))&&!process.argv.includes('--no-tray'))desk.startTray()
 if(process.argv.includes('--open')){
  const bin=process.platform==='win32'?'explorer.exe':process.platform==='darwin'?'open':'xdg-open'
  spawn(bin,[url+(process.argv.includes('--manage')?'/manage':'')],{detached:true,stdio:'ignore',windowsHide:true}).on('error',()=>console.log('Open '+url)).unref()
 }
})
