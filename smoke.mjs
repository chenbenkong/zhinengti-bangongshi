import {strict as assert} from 'node:assert'
import {spawn} from 'node:child_process'
import {mkdtemp,rm,mkdir,writeFile} from 'node:fs/promises'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {setTimeout as wait} from 'node:timers/promises'
import {once} from 'node:events'
import {createServer} from 'node:net'
import {dispatch} from './providers.mjs'
const dir=await mkdtemp(join(tmpdir(),'sya-test-'))
const free=createServer().listen(0,'127.0.0.1')
await once(free,'listening')
const port=free.address().port
free.close()
await once(free,'close')
const office='http://127.0.0.1:'+port
const post=(path,body,origin=office)=>fetch(office+path,{method:'POST',headers:{Origin:origin,'Content-Type':'text/plain'},body})
const get=path=>fetch(office+path,{headers:{'Sec-Fetch-Site':'same-origin'}})
const alt=await mkdtemp(join(tmpdir(),'sya-other-'))
const server=spawn(process.execPath,['fixture.mjs','--project='+dir,'--project='+alt],{env:{...process.env,SYA_PORT:port,SYA_ACTIVITY:'off'},windowsHide:true})
try{
 await once(server.stdout,'data')
 assert.equal((await get('/')).status,200)
 assert.equal((await get('/.env')).status,404)
 const wardrobe=await get('/assets/office-wardrobe.bin')
 assert.equal(wardrobe.status,200)
 const {joints,hands,shoes,outfits}=await new Response(wardrobe.body.pipeThrough(new DecompressionStream('gzip'))).json()
 assert.equal(hands.length,2)
 assert.equal(shoes.length,2)
 assert.equal(outfits.length,3)
 for(const g of [...hands,...shoes,...outfits]){
  assert.equal(g.p.length,3*g.w.length)
  assert.equal(g.b.length,2*g.w.length)
  assert(g.i.every(k=>k>=0&&k<g.w.length))
  assert(g.b.every(k=>k>=0&&k<joints.length))
  assert(g.w.every(k=>k>=0&&k<=255))
 }
 assert(outfits.every(g=>g.w.length>10000))
 for(const asset of ['driver.glb','office-people.bin','driverNormal.jpg']){
  const response=await get('/assets/'+asset)
  assert.equal(response.status,200)
  await response.body.cancel()
 }
 assert.equal((await post('/run','bad','https://example.org')).status,403)
 assert.equal((await post('/run/Unknown','bad')).status,409)
 await mkdir(join(dir,'play'))
 await writeFile(join(dir,'play','index.html'),'<main>Test</main>')
 const build=await (await get('/build')).json()
 assert.notEqual(new URL(build.url).origin,office)
 const game=await fetch(build.url)
 assert.match(game.headers.get('content-security-policy'),/sandbox/)
 assert.equal(await game.text(),'<main>Test</main>')
 const reader=(await get('/events')).body.pipeThrough(new TextDecoderStream()).getReader()
 let buf=''
 async function until(pred){
 for(;;){
 const i=buf.indexOf('\n\n')
 if(i<0){const out=await reader.read();assert(!out.done);buf+=out.value;continue}
 const s=JSON.parse(buf.slice(6,i));buf=buf.slice(i+2)
 if(pred(s))return s
 }
 }
 const ready=await until(s=>s.tasks&&s.workspaces)
 assert.deepEqual(Object.keys(ready.providers).sort(),['Antigravity','Claude','Codex','DeepSeek'])
 assert.equal(ready.workspaces.length,2)
 const run=async (text,i=0)=>{
  const r=await post('/run/'+ready.workspaces[i].project.key+'/Codex',text)
  assert.equal(r.status,200);return r.text()
 }
 const first=await run('long'),second=await run('long'),other=await run('long',1)
 const states=new Map()
 const observe=async predicate=>{
  const matches=()=>predicate(states.get(first),states.get(second),states.get(other))
  if(matches())return
  await until(s=>{if(s.task)states.set(s.task.id,s.task);return matches()})
 }
 await observe((a,b,c)=>a?.canSteer&&b?.canSteer&&c?.canSteer)
 assert.equal(states.get(first).project.key,states.get(second).project.key)
 assert.notEqual(states.get(first).project.key,states.get(other).project.key)
 const send=async(action,id,body='',round=1)=>assert.equal((await post('/'+action+'/'+id+'/'+round,body)).status,200)
 await send('steer',second,'only B')
 await send('stop',first)
 await observe((a,b,c)=>a?.status==='已停止'&&b?.log.includes('fixture only B')&&c?.canSteer)
 assert(!states.get(first).log.includes('only B'))
 assert(!states.get(other).log.includes('only B'))
 assert.equal((await post('/stop','')).status,409)
 assert.equal((await post('/stop/invalid/1','')).status,409)
 await send('continue',first)
 await observe((a,b)=>a?.status==='已完成'&&a.round===2&&b.canSteer)
 assert.equal((await post('/stop/'+first+'/1','')).status,409)
 await send('steer',first,'preview',2)
 await observe((a,b)=>a?.round===3&&a.status==='已完成'&&b.canSteer)
 await send('stop',other)
 await send('stop',second)
 await observe((a,b,c)=>b?.status==='已停止'&&c?.status==='已停止')
 await send('close',other)
 assert.equal((await post('/continue/'+other+'/1','')).status,409)
 const reports=await (await get('/reports')).json()
 assert(reports.some(x=>x.name==='sample.md'))
 assert(!JSON.stringify(await (await get('/reports/'+ready.workspaces[1].project.key)).json()).includes('sample.md'))
 const review=await run('approval-check')
 const pending=(await until(s=>s.task?.id===review&&s.task.status==='等待确认')).task
 assert.equal(pending.usage.total,93)
 assert.equal(pending.busy,true)
 const key=pending.approvals[0].key,body=JSON.stringify({key,action:'allow'})
 assert.equal((await post('/decision/'+second+'/1',body)).status,409)
 assert.equal((await post('/decision/'+review+'/2',body)).status,409)
 assert.equal((await post('/steer/'+review+'/1','unrelated')).status,409)
 await send('decision',review,body)
 assert.equal((await post('/decision/'+review+'/1',body)).status,409)
 const done=(await until(s=>s.task?.id===review&&s.task.status==='已完成')).task
 assert.equal(done.delivery.answer,'decision accept')
 assert(done.elapsed>=0)
 await send('steer',review,'approval-check')
 const next=(await until(s=>s.task?.id===review&&s.task.status==='等待确认')).task
 assert.equal((await post('/decision/'+review+'/2',body)).status,409)
 await send('decision',review,JSON.stringify({key:next.approvals[0].key,action:'deny'}),2)
 await until(s=>s.task?.id===review&&s.task?.answer==='decision decline')
 console.log('PASS: approval ownership, stale and duplicate decisions, thread usage totals and delivery')
 await reader.cancel()
 console.log('Concurrent sessions, per-turn controls, isolated projects and outputs OK')
 // Use Node itself as a deterministic fake -p executable. Never run a live agent.
 for(const [provider,bin] of [['Claude','CLAUDE'],['Antigravity','AGY']]){
 process.env['SYA_'+bin+'_BIN']=process.execPath
 let answer=''
 await dispatch(provider,'40+2',dir,new AbortController().signal,t=>answer+=t)
 assert.equal(answer.trim(),'42')
 }
 process.env.DEEPSEEK_API_KEY='test-only'
 const real=globalThis.fetch
 globalThis.fetch=async(url,opts)=>{
 assert.equal(url,'https://api.deepseek.com/chat/completions')
 assert.deepEqual(JSON.parse(opts.body).messages,[{role:'user',content:'hello'}])
 return Response.json({choices:[{message:{content:'ok'}}]})
 }
 await dispatch('DeepSeek','hello',dir,new AbortController().signal,t=>assert.equal(t,'ok'))
 globalThis.fetch=real
 console.log('Loopback, game wall, dispatch and four provider fixtures passed')
}finally{
 server.kill()
 await Promise.race([once(server,'exit'),wait(1000)])
 await rm(alt,{recursive:true,force:true})
 await rm(dir,{recursive:true,force:true})
}
