import {execFile} from 'node:child_process'
import {promisify} from 'node:util'
import {localLinks} from './local-links.mjs'
import {editorLinks} from './editor-links.mjs'
import {activities,hash} from './activity.mjs'
import {codexBin} from './providers.mjs'
import {desktopCodex} from './desktop-codex.mjs'
import {liveCodex} from './live.mjs'
import {liveOpenCode} from './live-opencode.mjs'
import {liveClaude} from './live-claude.mjs'
import {websocketLink,localAddress} from './local-socket.mjs'

const exec=promisify(execFile)
const options={windowsHide:true,timeout:5000,maxBuffer:512*1024}
async function endpoints(configured){
 const found=new Map()
 function add({url,token}){
  const address=localAddress(url)
  found.set(address,{token,key:hash(address+' '+(token||''))})
 }
 if(configured.url)add(configured)
 for(const item of await localLinks('codex')){
  try{add(item)}catch{}
 }
 return found
}

export function externalSessions(cwd,available,managed){
 const enabled=process.env.SYA_ACTIVITY!=='off'&&!process.argv[1]?.endsWith('fixture.mjs')
 const configured={url:process.env.SYA_CODEX_WS,token:process.env.SYA_CODEX_TOKEN}
 delete process.env.SYA_CODEX_TOKEN
 if(enabled&&configured.url)localAddress(configured.url)
 const activity=activities(cwd,undefined,managed)
 const desktop=desktopCodex(activity)
 const proxy=liveCodex(cwd,enabled&&available.Codex)
 const claude=liveClaude(enabled&&available.Claude,managed)
 const oc=enabled&&process.env.SYA_OPENCODE_URL?liveOpenCode(process.env.SYA_OPENCODE_URL,process.env.OPENCODE_SERVER_USERNAME,process.env.OPENCODE_SERVER_PASSWORD):null
 const sourcesFixed=[proxy,claude,...(enabled?[editorLinks()]:[]),...(oc?[oc]:[])]
 const sockets=new Map(),pending=new Set()
 let routes=new Map(),owners=new Map(),busy=new Set(),polling
 const canQueue=enabled&&available.Codex&&exec(codexBin(),['queue','--help'],options)
  .then(({stdout})=>stdout.includes('--thread')&&stdout.includes('--message'),()=>false)
 const queue={
  async control(id,action,text,version){
   const route=routes.get(id)
   if(route){
    if(route.version!==version)throw Error('桌面会话已切换，请刷新')
    if(action==='stop')return desktop.stop(id,route)
    version=route.sourceVersion
   }
   if(action==='open'){
    const thread=await activity.recheck(id,version)
    if(!thread||!activity.target(id,version))throw Error('桌面会话已变化，请刷新')
    return 'codex://threads/'+thread
   }
   if(!await canQueue)throw Error('此版本不支持排队追加')
   if(action==='continue'&&!busy.has(id))text='继续干活'
   else if(action!=='steer'||!text)throw Error('此会话仅支持排队发送')
   const thread=await activity.recheck(id,version).catch(()=>null)
   if(!thread)throw Error('会话已变化，请刷新重试')
   try{await exec(codexBin(),['queue','--thread',thread,'--message='+text],options)}
   catch{throw Error('未能确认入队，请在原客户端核对')}
  }
 }
 async function refresh(){
  const active=enabled?await endpoints(configured):new Map()
  for(const [key,link] of sockets){
   if(![...active.values()].some(v=>v.key===key)){link.dispose();sockets.delete(key)}
  }
  for(const [url,{token,key}] of active)if(!sockets.has(key)){
   sockets.set(key,liveCodex(cwd,true,(_,notify,closed)=>websocketLink(url,token,notify,closed)))
  }
  const sources=[...sourcesFixed,...sockets.values()]
  const [snapshot,queueOK,...lists]=await Promise.all([activity(),canQueue,...sources.map(s=>s.list())])
  const agents=new Map(),next=new Map()
  const direct=new Set(lists.flat().map(t=>t.id))
  const found=await desktop.discover(snapshot.agents.filter(a=>!direct.has(a.id)))
  for(const a of snapshot.agents){
   if(claude.manages(a.id))continue
   const t={...a,busy:a.busy!==false,status:a.busy===false?(a.interrupted?'已停止':a.outcome==='error'?'出错':a.outcome==='done'?'已完成':'待命'):'工作中'}
   const route=found.get(a.id)
   const version=route?.version||queueOK&&activity.version(a.id)
   if(version){
    Object.assign(t,{version,control:true,mode:'queue',desktopStop:!!route,stopOnly:!queueOK})
    next.set(a.id,queue)
   }
   if(t.busy||version||a.desktop&&a.ref)agents.set(a.id,t)
  }
  lists.forEach((list,i)=>{
   for(const a of list){
    const prior=agents.get(a.id)
    if(next.has(a.id)&&next.get(a.id)!==queue){
     next.delete(a.id)
     agents.set(a.id,{...prior,control:false,status:'多个来源'})
     continue
    }
    agents.set(a.id,{...prior,...a,mode:a.mode||'live',stopOnly:false})
    if(a.control)next.set(a.id,sources[i])
   }
  })
  const unread=[...agents.values()].filter(a=>!a.messages?.length&&next.get(a.id)?.details)
  for(let i=0;i<unread.length;i+=4){
   await Promise.all(unread.slice(i,i+4).map(async a=>{
    const detail=await next.get(a.id).details(a.id,a.version).catch(()=>null)
    if(detail)Object.assign(a,detail)
   }))
  }
  routes=found
  owners=next
  busy=new Set([...agents.values()].filter(t=>t.busy).map(t=>t.id))
  return {local:snapshot.local,agents:[...agents.values()]}
 }
 return {
  list(){return polling??=refresh().finally(()=>{polling=null})},
  async control(id,action,text,version){
   const owner=owners.get(id)
   if(!owner||pending.has(id))throw Error('当前会话无法操作或上次操作尚未完成')
   pending.add(id)
   try{return await owner.control(id,action,text,version)}
   finally{pending.delete(id)}
  },
  dispose(){for(const link of [...sourcesFixed,...sockets.values()])link.dispose()}
 }
}
