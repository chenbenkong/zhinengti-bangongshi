import {toolStage} from './work-signals.mjs'
import {picture,preview,visibleText} from './conversation.mjs'
import {hash,directory} from './activity.mjs'
import {isAbsolute} from 'node:path'

// Native OpenCode server. Only the local operator can select an endpoint.
// Do not probe ports or send credentials to a server guessed from a PID.
export function liveOpenCode(address,username,password){
 const base=new URL(address)
 if(base.protocol!=='http:'||!['127.0.0.1','[::1]'].includes(base.hostname)||!base.port||base.username||base.password||base.pathname!=='/'||base.search||base.hash)throw Error('SYA_OPENCODE_URL 需要本机 HTTP 地址和端口')
 const headers={'Content-Type':'application/json'}
 if(password)headers.Authorization='Basic '+Buffer.from((username||'opencode')+':'+password).toString('base64')
 async function api(path,body){
  const r=await fetch(new URL(path,base),{method:body?'POST':'GET',redirect:'error',headers,signal:AbortSignal.timeout(3600),body:body&&JSON.stringify(body)})
  if(!r.ok)throw Error('OpenCode HTTP '+r.status)
  return r.status===204?null:r.json()
 }
 let known=new Map()
 async function row(s,status){
  if(!/^ses_[a-z0-9_-]{5,100}$/i.test(s.id)||s.parentID||s.time?.archived||!Number.isFinite(s.time?.updated)||!isAbsolute(s.directory))return
  const type=status[s.id]?.type||'idle'
  if(!['busy','idle','retry'].includes(type))return
  const id=hash('opencode:'+base.origin+':'+s.id)
  const project=await directory(s.directory)
  const busy=type!=='idle'
  if(!busy&&!known.has(id)&&Date.now()-s.time.updated>900000)return
  return {session:s.id,dir:s.directory,public:{id,ref:s.id.slice(-8),provider:'OpenCode',project,busy,control:true,
   mode:'opencode',version:hash([id,project.key,s.time.updated,type].join('/')),status:busy?'工作中':'待命'}}
 }
 return {
  async list(){
   try{
    const [sessions,status]=await Promise.all([api('/session?limit=100'),api('/session/status')])
    const rows=await Promise.all(sessions.map(s=>row(s,status)))
    const next=new Map(rows.filter(Boolean).map(r=>[r.public.id,r]))
    if(process.env.SYA_PREVIEWS!=='off'){
     const work=[...next.values()]
     for(let i=0;i<work.length;i+=5)await Promise.all(work.slice(i,i+5).map(async r=>{
      const t=r.public,old=known.get(t.id)
      if(old?.detail&&old.public.version===t.version&&!t.busy)r.detail=old.detail
      else try{
       const items=await api('/session/'+r.session+'/message?limit=12&directory='+encodeURIComponent(r.dir))
       const messages=[]
       for(const {info,parts} of items){
        if(!['assistant','user'].includes(info.role))continue
        const at=info.time?.created
        const text=visibleText(parts.filter(p=>p.type==='text'&&!p.synthetic&&!p.ignored).map(p=>p.text).join('\n'))
        const file=parts.findLast(p=>p.type==='file'&&p.url?.startsWith('data:image/'))
        const image=file&&picture(t.id,file.url,at)
        if(text||image)messages.push({role:info.role,text,at,image})
       }
       r.detail=preview(messages,messages.at(-1)?.at,messages.findLast(m=>m.image)?.image)
       const last=items.at(-1)
       if(last?.info.role==='assistant'){
        const part=last.parts.at(-1)
        if(t.busy&&part?.type==='tool'&&part.state?.status==='running')r.detail.stage=toolStage(part.tool,part.state.input?.command)
        if(t.busy&&part?.type==='reasoning')r.detail.stage='think'
        if(!t.busy&&last.info.error)r.detail.status=last.info.error.name==='MessageAbortedError'?'已停止':'出错'
        else if(!t.busy&&last.info.finish==='stop')r.detail.status='已完成'
       }
      }catch{if(old?.public.version===t.version)r.detail=old.detail}
      Object.assign(t,r.detail)
     }))
    }
    known=next
   }catch{known.clear()}
   return [...known.values()].map(r=>r.public)
  },
  async control(id,action,text,version){
   const before=known.get(id)
   if(!before||before.public.version!==version)throw Error('OpenCode 会话已变化')
   const path='/session/'+before.session,scope='?directory='+encodeURIComponent(before.dir)
   try{
    const [session,status]=await Promise.all([api(path+scope),api('/session/status'+scope)])
    const now=await row(session,status)
    if(now?.public.version!==version)throw Error()
    if(action==='stop'){
     if(!now.public.busy||await api(path+'/abort'+scope,{})!==true)throw Error()
    }else{
     if(action==='continue'&&!now.public.busy)text='继续干活'
     else if(action!=='steer'||!text)throw Error()
     await api(path+'/prompt_async'+scope,{parts:[{type:'text',text}]})
    }
   }catch{throw Error('OpenCode 会话发生变化或请求未确认，请刷新并检查原客户端')}
  },
  dispose(){}
 }
}
