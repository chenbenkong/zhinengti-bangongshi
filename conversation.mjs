import {itemStage} from './work-signals.mjs'
import {counters} from './work-records.mjs'
import {open} from 'node:fs/promises'
import {createHash} from 'node:crypto'

// Only raster payloads embedded in the conversation. Never follow arbitrary
// links, paths or tool HTML provided in a transcript.
const media=new Map()
let memory=0
export function picture(id,src,stamp=Date.now()){
 if(typeof src!=='string'||src.length>16e6)return
 const b64=src.replace(/^data:image\/(?:png|jpeg|jpg|webp|gif);base64,/i,'')
 if(!b64||/[^a-zA-Z0-9+/=\r\n]/.test(b64))return
 const bytes=Buffer.from(b64,'base64')
 if(bytes.length<16)return
 const sig=bytes.subarray(0,8).toString('hex')
 const type=sig==='89504e470d0a1a0a'?'png':sig.startsWith('ffd8ff')?'jpeg':
  sig.startsWith('47494638')?'gif':sig.startsWith('52494646')&&bytes.toString('ascii',8,12)==='WEBP'?'webp':null
 if(!type)return
 const key=createHash('sha256').update(id).update(bytes).digest('hex').slice(0,32)
 const url='/conversation-image/'+key
 if(!media.has(url)){
  media.set(url,{bytes,type:'image/'+type})
  memory+=bytes.length
  while(memory>48e6||media.size>100){
   const first=media.keys().next().value
   memory-=media.get(first).bytes.length;media.delete(first)
  }
 }
 return {name:'会话图片',url,stamp}
}
export const conversationImage=url=>media.get(url)
export function visibleText(value){
 if(typeof value!=='string')return ''
 let text=value.trim()
 if(/^# Files mentioned by the user:/i.test(text))text=text.split('## My request:').at(1)?.trim()||''
 if(/^(?:<[a-z_:-]+(?:\s|>)|# AGENTS\.md instructions|# Instructions for|This is a summary of the conversation)/i.test(text))return ''
 return text.slice(0,3000)
  .replace(/data:image\/[a-z]+;base64,\S+/gi,'[图片]')
  .replace(/\b(?:sk-[\w-]{12,}|gh[pousr]_\w{12,}|github_pat_\w{12,}|Bearer\s+[\w.-]{10,})/gi,'[已隐藏]')
  .replace(/((?:password|secret|api[_-]?key|token|密码)\s*[:=]\s*)[^\s,;]+/gi,'$1[已隐藏]')
  .replace(/(?:[a-z]:[\\/]|\/(?:Users|home)\/)[^\r\n]*?[\\/](?=[^\s\\/]+(?:\s|$))/gi,'…/')
}
export function preview(messages,updatedAt,image){
 const last=messages.at(-1)
 const requests=messages.filter(m=>m.role==='user'&&m.text)
 const prompt=requests.findLast(m=>!/^(继续(干活|工作)?|好的?|可以|开始|go on|continue)[!！。.…\s]*$/i.test(m.text))||requests.at(-1)
 updatedAt=last?.at||updatedAt
 const title=(prompt?.text||last?.text||'').replace(/\s+/g,' ').slice(0,140)
 return {messages,updatedAt,title,image:image&&media.has(image.url)?image:undefined}
}
function readMessage(line,id){
 const header=line.toString('utf8',0,Math.min(260,line.length))
 if(!/"type":"(?:response_item|event_msg)","payload":\{"type":"(?:message|user_message|agent_message|image_generation_call|image_generation_end|task_complete)"/.test(header))return
 let data
 try{data=JSON.parse(line.toString())}catch{return}
 const p=data.payload,at=Date.parse(data.timestamp)||0
 let role,text='',image
 if(p.type==='message'){
  if(!['user','assistant'].includes(p.role)||!Array.isArray(p.content))return
  role=p.role
  for(const c of p.content){
   if(['input_text','output_text','text'].includes(c?.type)&&typeof c.text==='string')text+=(text?'\n':'')+c.text
   if(['input_image','output_image','image'].includes(c?.type))image=picture(id,c.image_url?.url||c.image_url||c.data,at)||image
  }
 }else if(p.type==='user_message'){
  role='user';text=p.message
  if(Array.isArray(p.images))image=picture(id,p.images.at(-1),at)
 }else{
  role='assistant'
  if(p.type.startsWith('image_generation'))image=picture(id,p.result,at)
  else text=p.type==='task_complete'?p.last_agent_message:p.message
 }
 text=visibleText(text)
 if(text||image)return {role,text,at,image}
}

// Scan back once, then only consume appended complete JSONL records. Large
// histories can contain hundreds of MB of tool output that never goes to UI.
async function tail(file,id,info,prev,active){
 const incremental=prev&&info.size>prev.size&&info.ino===prev.ino
 const messages=incremental?prev.messages.map(m=>({...m})):[]
 let image=incremental?prev.image:null
 const fd=await open(file,'r')
 const floor=Math.max(incremental?prev.offset:0,info.size-(active?96:16)*1024*1024)
 let end=info.size,offset=end,rest=Buffer.alloc(0),skip=false
 const latest=[]
 let stage
 let usage
 try{
  while(end>floor){
   const start=Math.max(floor,end-1024*1024)
   const bytes=Buffer.allocUnsafe(end-start)
   const {bytesRead}=await fd.read(bytes,0,bytes.length,start)
   if(bytesRead!==bytes.length)throw Error('changed while reading')
   const block=rest.length?Buffer.concat([bytes,rest]):bytes
   let right=block.length
   if(end===info.size){
    right=block.lastIndexOf(10)
    if(right<0)right=0
    offset=start+right+(block[right]===10?1:0)
   }
   while(right>0){
    const left=block.lastIndexOf(10,right-1)
    if(left<0&&!(start===0||incremental&&start===prev.offset))break
    const line=block.subarray(left+1,right)
    right=left
    if(skip){skip=false;continue}
    if(!usage&&line.length<65536&&line.includes('"type":"token_count"')){
     try{
      const event=JSON.parse(line.toString())
      if(event.type==='event_msg'&&event.payload?.type==='token_count')usage=counters(event.payload.info?.total_token_usage)
     }catch{}
    }
    if(active&&!stage){
     const head=line.toString('utf8',0,Math.min(180,line.length))
     if(/"type":"(?:response_item|event_msg)"/.test(head)){
      // A large result can end the current tool. Read its kind without
      // decoding a base64 image or megabytes of console output.
      if(line.length>=65536){
       const kind=head.match(/"payload":\{"type":"(\w+)"/)?.[1]
       stage=itemStage({type:kind})
      }else try{stage=itemStage(JSON.parse(line.toString()).payload)}catch{}
     }
    }
    if(line.length>17e6)continue
    if(latest.length>=16&&(!line.includes('image')||image&&(!incremental||image!==prev.image)))continue
    const m=readMessage(line,id)
    if(!m)continue
    if(!image||m.image?.stamp>image.stamp)image=m.image||image
    if(latest.length<16)latest.push(m)
   }
   if(latest.length>=16&&image&&(!incremental||image!==prev.image))break
   skip=skip||right>17e6
   rest=right>0&&!skip?Buffer.from(block.subarray(0,right)):Buffer.alloc(0)
   end=start
  }
 }finally{await fd.close()}
 for(const m of latest.reverse()){
  const last=messages.at(-1)
  if(last?.role===m.role&&last.text===m.text&&Math.abs(last.at-m.at)<60000){
   if(m.image)last.image=m.image
  }else messages.push(m)
 }
 return {size:info.size,time:info.mtimeMs,ino:info.ino,offset,messages:messages.slice(-16),image,usage:usage||incremental&&prev.usage||undefined,stage:stage||(incremental?prev.stage:undefined)}
}
export function conversations(){
 const cache=new Map()
 return {
  async read(file,id,info,active){
   if(process.env.SYA_PREVIEWS==='off')return {updatedAt:info.mtimeMs}
   let row=cache.get(id)
   if(!row||row.time!==info.mtimeMs||row.size!==info.size||row.ino!==info.ino){
    row=await tail(file,id,info,row,active)
    cache.set(id,row)
   }
   return {...preview(row.messages,info.mtimeMs,row.image),...row.usage&&{usage:row.usage},...active&&row.stage&&{stage:row.stage}}
  },
  prune(ids){for(const id of cache.keys())if(!ids.has(id))cache.delete(id)}
 }
}
