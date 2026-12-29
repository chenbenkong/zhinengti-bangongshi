import {conversations} from './conversation.mjs'
import {readdir,stat,open,readFile,realpath} from 'node:fs/promises'
import {join,basename} from 'node:path'
import {homedir} from 'node:os'
import {createHash} from 'node:crypto'
export const hash=s=>createHash('sha256').update(s).digest('hex').slice(0,20)
// Retain the local path only on the server, for explicitly requested game exports.
const roots=new WeakMap()
export const projectRoot=project=>roots.get(project)
export async function directory(path){
 const cwd=await realpath(path).catch(()=>path)
 const project={key:hash(process.platform==='win32'?cwd.toLowerCase():cwd),name:basename(cwd)||cwd}
 roots.set(project,cwd)
 return project
}
async function files(path,depth,ext,found=[]){
 for(const entry of await readdir(path,{withFileTypes:true}).catch(()=>[])){
 const file=join(path,entry.name)
 if(entry.isDirectory()&&depth)await files(file,depth-1,ext,found)
 if(entry.isFile()&&entry.name.endsWith(ext))found.push(file)
 }
 return found
}
// Only publish short public model identifiers from structured metadata.
const modelTag=value=>typeof value==='string'&&/^[a-z0-9][a-z0-9._:-]{1,63}$/i.test(value)?{model:value}:{}
// Match only lifecycle event headers. Never forward transcript content or absolute paths.
async function codex(file,info,cache){
 const prior=cache.get(file)
 if(prior?.size===info.size&&prior.time===info.mtimeMs)return prior.value
 const fd=await open(file,'r')
 try{
 const read=async (offset,size)=>{
 const bytes=Buffer.alloc(size)
 const {bytesRead}=await fd.read(bytes,0,size,offset)
 return bytes.toString('utf8',0,bytesRead)
 }
 const head=await read(0,65536)
 const match=head.split('\n',1)[0].match(/"cwd"\s*:\s*("(?:[^"\\]|\\.)*")/)
 if(!match||!head.startsWith('{"timestamp"')||!head.includes('"session_meta"'))return
 const cwd=JSON.parse(match[1])
 const thread=head.split('\n',1)[0].match(/"id"\s*:\s*"([\w-]{1,100})"/)?.[1]
 const desktop=/"originator"\s*:\s*"Codex Desktop"/i.test(head.split('\n',1)[0])
 let active=prior?.value?.busy===true,turn=prior?.turn
 let startedAt=prior?.value?.startedAt,endedAt=prior?.value?.endedAt
 let model=prior?.value?.model
 const floor=Math.max(0,info.size-32*1024*1024,prior&&prior.size<info.size?prior.size-1024:0)
 for(let end=info.size;end>floor;){
 const start=Math.max(floor,end-512*1024)
 const block=await read(start,end-start)
 const context=[...block.matchAll(/(?:^|\n)\{"timestamp":[^\n]{1,120}?"type":"turn_context","payload":\{[^\n]{0,4096}?"model"\s*:\s*"([a-zA-Z0-9._:-]{2,64})"/g)].at(-1)
 if(context)model=context[1]
 const markers=[...block.matchAll(/(?:^|\n)\{"timestamp":[^\n]{1,120}?"type":"event_msg","payload":\{"type":"(task_started|task_complete|turn_aborted|turn_failed)"/g)]
 if(markers.length){
  const marker=markers.at(-1)
  active=marker[1]==='task_started'
  const line=block.slice(marker.index,marker.index+4096).trimStart().split('\n',1)[0]
  let sequence,kind=marker[1]
  try{
   const event=JSON.parse(line).payload
   if(kind==='task_complete'&&event.error)kind='turn_failed'
   sequence=event.turn_id||event.turn_attribution?.turn_id||event.root_turn_id
  }catch{
   sequence=line.match(/"turn_id"\s*:\s*"([a-f0-9-]{36})"/i)?.[1]
  }
  if(!/^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/i.test(sequence))sequence=undefined
  turn=sequence&&kind+sequence
  const timestamp=marker=>Date.parse(block.slice(marker.index,marker.index+96).match(/"timestamp":"([^"]+)"/)?.[1])||undefined
  if(active){startedAt=timestamp(marker);endedAt=undefined}
  else{
   endedAt=timestamp(marker)
   const start=markers.findLast(m=>m[1]==='task_started')
   if(start)startedAt=timestamp(start)
   else if(!sequence||prior?.turn!=='task_started'+sequence)startedAt=undefined
  }
  break
 }
 if(start===floor)break
 end=start+256
 }
 const retain=turn&&(prior?.thread===thread&&prior?.value||desktop&&thread&&await stat(cwd).then(d=>d.isDirectory(),()=>false))
 const value=active||retain?{busy:active,...desktop&&{desktop:true},id:thread?hash('codex:'+thread):hash(file),provider:'Codex',...modelTag(model),project:await directory(cwd)}:null
 if(value){if(startedAt)value.startedAt=startedAt;if(endedAt)value.endedAt=endedAt}
 cache.set(file,{value,thread,turn,time:info.mtimeMs,size:info.size})
 return value
 }finally{await fd.close()}
}
async function claude(file,managed){
 const data=JSON.parse(await readFile(file,'utf8'))
 if(!Number.isSafeInteger(data.pid)||data.pid<=0||!data.cwd||!['busy','working','running','active','thinking','executing'].includes(data.status))return
 if(managed(data.sessionId))return
 process.kill(data.pid,0)
 return {id:hash('claude:'+data.sessionId+':'+data.pid),processId:data.pid,provider:'Claude',...data.status==='thinking'&&{stage:'think'},...modelTag(data.model),project:await directory(data.cwd)}
}
export function activities(cwd,home=homedir(),managed=()=>false){
 const cache=new Map(),feed=conversations()
 let targets=new Map()
 let latest,until=0
 async function snapshot(){
 const local=await directory(cwd),agents=[]
 const next=new Map()
 const seen=new Set()
 if(process.env.SYA_ACTIVITY!=='off'&&!process.argv[1]?.endsWith('fixture.mjs')){
 for(const f of await files(join(home===homedir()&&process.env.CLAUDE_CONFIG_DIR||join(home,'.claude'),'sessions'),0,'.json')){
 try{const a=await claude(f,managed);if(a)agents.push(a)}catch{}
 }
 for(const f of await files(join(home===homedir()&&process.env.CODEX_HOME||join(home,'.codex'),'sessions'),3,'.jsonl')){
 try{
 const info=await stat(f)
 if(Date.now()-info.mtimeMs>60*60*1000)continue
 seen.add(f)
 const a=await codex(f,info,cache)
 if(a){
  const {thread,turn}=cache.get(f)
  if(turn&&/^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/i.test(thread)){
   const version=hash([thread,turn,a.project.key,'queue'].join('/'))
   next.set(a.id,{file:f,thread,turn,version,desktop:a.desktop})
   const detail=await feed.read(f,a.id,info,a.busy).catch(()=>({updatedAt:info.mtimeMs}))
   agents.push({...a,...detail,ref:thread.slice(-8),interrupted:turn.startsWith('turn_aborted'),outcome:turn.startsWith('task_complete')?'done':turn.startsWith('turn_failed')?'error':undefined})
  }else agents.push(a)
 }
 }catch{}
 }
 }
 for(const file of cache.keys())if(!seen.has(file))cache.delete(file)
 feed.prune(next)
 targets=next
 return {local,agents:agents.sort((a,b)=>a.id.localeCompare(b.id))}
 }
 const list=()=>{if(!latest||Date.now()>until){until=Date.now()+2200;latest=snapshot()}return latest}
 list.version=id=>targets.get(id)?.version
 list.target=(id,version)=>{
  const t=targets.get(id)
  if(t?.desktop&&t.version===version&&t.turn.startsWith('task_started'))return {...t,turnId:t.turn.slice('task_started'.length)}
 }
 list.outcome=async({file,thread,turnId})=>{
  try{
   await codex(file,await stat(file),cache)
   const row=cache.get(file)
   if(row?.thread===thread){
    if(row.turn==='task_started'+turnId)return 'active'
    if(row.turn==='turn_aborted'+turnId)return 'interrupted'
   }
   return 'changed'
  }finally{until=0}
 }
 list.recheck=async(id,version)=>{
  const entry=targets.get(id)
  if(!entry||entry.version!==version)return
  const {file,thread,turn}=entry,info=await stat(file)
  if(Date.now()-info.mtimeMs>60*60*1000)return
  const current=await codex(file,info,cache)
  if(current?.id===id&&turn===cache.get(file)?.turn&&hash([thread,turn,current.project.key,'queue'].join('/'))===version)return thread
  until=0
 }
 return list
}
