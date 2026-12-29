import {strict as assert} from 'node:assert'
import {createServer} from 'node:net'
import {once} from 'node:events'
import {mkdtemp,rm,mkdir,writeFile,appendFile} from 'node:fs/promises'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {randomUUID} from 'node:crypto'
import {activities,hash} from './activity.mjs'
import {desktopCodex} from './desktop-codex.mjs'

// Only a private test socket. Never bind Codex's own address.
export async function fixture(dir,handle){
 const path=process.platform==='win32'?'\\\\.\\pipe\\office-check-'+randomUUID():join(dir,'test.sock')
 const server=createServer(client=>{
  let bytes=Buffer.alloc(0)
  client.on('error',()=>{})
  client.on('data',part=>{
   bytes=Buffer.concat([bytes,part])
   while(bytes.length>=4){
    const n=bytes.readUInt32LE()
    if(bytes.length<4+n)return
    const request=JSON.parse(bytes.toString('utf8',4,n+4))
    bytes=bytes.subarray(n+4)
    Promise.resolve(handle(request)).then(fields=>{
     if(!fields)return client.destroy()
     const data=Buffer.from(JSON.stringify({type:'response',requestId:request.requestId,resultType:'success',...fields}))
     const header=Buffer.alloc(4)
     header.writeUInt32LE(data.length)
     client.write(header.subarray(0,2))
     client.write(Buffer.concat([header.subarray(2),data]))
    })
   }
  })
 })
 server.listen(path)
 await once(server,'listening')
 return {path,close:()=>server.close()}
}

async function verify(){
 const home=await mkdtemp(join(tmpdir(),'office-desktop-'))
 const dir=join(home,'.codex','sessions')
 await mkdir(dir,{recursive:true})
 const id=randomUUID(),other=randomUUID(),turn=randomUUID()
 const file=join(dir,'current.jsonl')
 const record=(type,payload)=>JSON.stringify({timestamp:new Date().toISOString(),type,payload})+'\n'
 const start=(id,turn_id)=>record('session_meta',{id,cwd:home,originator:'Codex Desktop'})+record('event_msg',{type:'task_started',turn_id})
 await writeFile(file,start(id,turn))
 await writeFile(join(dir,'other.jsonl'),start(other,randomUUID()))
 let owner='first',stops=0
 const ipc=await fixture(home,async m=>{
  if(m.method==='initialize')return {result:{clientId:'office'}}
  if(m.method==='thread-owner-discovery'){
   if(m.params.conversationId!==id)return {resultType:'error'}
   return {handledByClientId:owner}
  }
  assert.equal(m.targetClientId,'first')
  assert.equal(m.method,'thread-follower-interrupt-turn')
  assert.equal(m.version,4)
  assert.deepEqual(m.params,{conversationId:id,expectedTurnId:turn,mode:'user-stop'})
  stops++
  if(stops===1)return null
  await appendFile(file,record('event_msg',{type:'turn_aborted',turn_id:turn,reason:'interrupted'}))
  return {handledByClientId:owner,result:{ok:true,interruptedTurnId:turn}}
 })
 try{
  const activity=activities(home,home)
  const api=desktopCodex(activity,[ipc.path])
  const {agents}=await activity()
  const routes=await api.discover(agents)
  const key=hash('codex:'+id),route=routes.get(key)
  assert.equal(routes.size,1)
  assert(route)
  owner='second'
  await assert.rejects(api.stop(key,route))
  owner='first'
  assert.equal(stops,0)
  await appendFile(file,record('event_msg',{type:'task_started',turn_id:randomUUID()}))
  await assert.rejects(api.stop(key,route))
  assert.equal(stops,0)
  await writeFile(file,start(id,turn))
  await assert.rejects(api.stop(key,route),/未确认/)
  assert.equal(stops,1)
  await api.stop(key,route)
  assert.equal(stops,2)
  const latest=(await activity()).agents
  assert.equal(latest.find(a=>a.id===key).busy,false)
  assert.equal(latest.find(a=>a.id!==key).busy,true)
  assert.equal((await desktopCodex(activity,[ipc.path+'-missing']).discover(latest)).size,0)
  console.log('Desktop routing: missing transport, wrong owner, stale turn, disconnect and confirmed abort OK')
 }finally{
  ipc.close()
  await rm(home,{recursive:true,force:true,maxRetries:5})
 }
}
if(process.argv[1]?.endsWith('desktop-check.mjs'))await verify()
