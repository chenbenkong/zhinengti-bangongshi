import {visibleText,preview} from './conversation.mjs'
import {isAbsolute} from 'node:path'
import {isACP} from './acp.mjs'
import {localLinks} from './local-links.mjs'
import {hash,directory} from './activity.mjs'

export function editorLinks(){
 let targets=new Map()
 return {
  async list(){
   const next=new Map(),items=[]
   await Promise.all((await localLinks('editors')).map(async({provider,port,token})=>{
    if(!isACP(provider)||!Number.isInteger(port)||port<1||port>65535)return
    const call=body=>fetch('http://127.0.0.1:'+port+'/',{redirect:'error',signal:AbortSignal.timeout(1800),
     method:body?'POST':'GET',body:body&&JSON.stringify(body),headers:{Authorization:'Bearer '+token}})
    try{
     const res=await call()
     if(!res.ok)return
     for(const r of await res.json()){
      if(!isAbsolute(r.cwd)||typeof r.id!=='string')continue
      const project=await directory(r.cwd),id=hash('editor:'+provider+':'+r.id)
      const version=hash([id,project.key,r.version].join('/'))
      next.set(id,{version,send:(action,text)=>call({id:r.id,version:r.version,action,text})})
      const status=({busy:'工作中',stopping:'停止中',idle:'待命',error:'出错'})[r.status]||'待命'
      const detail=process.env.SYA_PREVIEWS==='off'||!Array.isArray(r.messages)?{}:preview(r.messages.slice(-16)
       .filter(m=>['user','assistant'].includes(m.role)).map(m=>({role:m.role,text:visibleText(m.text),at:Number(m.at)})),Number(r.updatedAt))
      items.push({id,project,provider,version,...detail,control:true,mode:'editor',ref:id.slice(-8),status,
       busy:['busy','stopping'].includes(r.status),queued:r.queued})
     }
    }catch{}
   }))
   targets=next
   return items
  },
  async control(id,action,text,version){
   const target=targets.get(id)
   if(!target||target.version!==version||!(await target.send(action,text).catch(()=>null))?.ok)throw Error('编辑器会话已变化或断开，请刷新')
  },
  dispose(){}
 }
}
