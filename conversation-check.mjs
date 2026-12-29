import {phaseOf,phaseName,workHistory} from './task-panel.js'
import {itemStage,toolStage} from './work-signals.mjs'
import assert from 'node:assert/strict'
import {mkdtemp,appendFile,stat,rm} from 'node:fs/promises'
import {join} from 'node:path'
import {tmpdir} from 'node:os'
import {conversations,picture,conversationImage} from './conversation.mjs'

const dir=await mkdtemp(join(tmpdir(),'sya-conversation-'))
const source=join(dir,'test.jsonl'),feed=conversations()
const png='data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII='
let clock=Date.now()
const line=payload=>JSON.stringify({timestamp:new Date(++clock).toISOString(),type:'response_item',payload})+'\n'
const msg=(role,text,extra=[])=>line({type:'message',role,content:[{type:'text',text},...extra]})
const read=async id=>feed.read(source,id,await stat(source),true)
delete process.env.SYA_PREVIEWS
try{
 await appendFile(source,msg('user','绘制界面',[{type:'input_image',image_url:png}])+msg('developer','private')+
  line({type:'reasoning',summary:['private']})+line({type:'function_call_output',output:'private'})+
  msg('user','<environment_context>private')+msg('assistant','完成 API_KEY=private'))
 const one=await read('first')
 assert.equal(one.messages.length,2)
 assert.equal(one.updatedAt,clock)
 assert(!JSON.stringify(one).includes('private'))
 assert.equal(conversationImage(one.image.url).type,'image/png')
 assert.notEqual((await read('second')).image.url,one.image.url)
 assert(!picture('first','https://localhost/image.png'))
 assert(!picture('first','data:image/svg+xml;base64,aaa'))
 const part=msg('user','继续干活')
 await appendFile(source,part.slice(0,20))
 assert.equal((await read('first')).messages.length,2)
 await appendFile(source,part.slice(20))
 const two=await read('first')
 assert.equal(two.title,'绘制界面')
 assert.equal(two.messages.length,3)
 assert.equal(two.messages.at(-1).text,'继续干活')
 await appendFile(source,msg('assistant','最新图片',[{type:'output_image',image_url:png}])+
  Array.from({length:22},(_,i)=>msg('assistant','progress '+i)).join(''))
 const three=await read('first')
 assert.equal(three.messages.length,16)
 assert(three.image.stamp>one.image.stamp)
 assert.equal(three.messages.at(-1).text,'progress 21')
 assert.equal(toolStage('exec_command','echo npm test'),'terminal')
 assert.equal(toolStage('bash','cd ui && npm run test:browser'),'test')
 assert.equal(itemStage({type:'commandExecution',command:'powershell -Command "pytest -q"'}),'test')
 // Real Codex exec envelopes carry a script. Only a literal call counts.
 const wrapped=input=>({type:'custom_tool_call',name:'exec',input})
 assert.equal(itemStage(wrapped('text(await tools.exec_command({cmd:"node --test office.test.cjs",yield_time_ms:20000}))')),'test')
 assert.equal(itemStage(wrapped('text(await tools.apply_patch(patch))')),'code')
 assert.equal(itemStage(wrapped('const result = await tools.image_gen__imagegen({prompt:"test"})')),'image')
 assert.equal(itemStage(wrapped('text("await tools.exec_command({cmd: node --test})")')),'work')
 assert.equal(itemStage(wrapped('await tools.exec_command({cmd:variable})')),'terminal')
 for(const [item,stage] of [
  [{type:'reasoning',text:'hidden thoughts'},'think'],
  [{type:'function_call',name:'exec_command',arguments:JSON.stringify({cmd:'npm test -- hidden'})},'test'],
  [{type:'function_call_output',output:'hidden'},'work'],
  [{type:'custom_tool_call',name:'apply_patch',input:'hidden'},'code'],
  [{type:'image_generation_begin'},'image'],
  [{type:'image_generation_call'},'review']
 ]){
  await appendFile(source,line(item))
  const data=await read('first')
  assert.equal(data.stage,stage)
  assert(!JSON.stringify(data).includes('hidden'))
 }
 assert.equal((await feed.read(source,'first',await stat(source),false)).stage,undefined)
 const tracker=workHistory()
 const t={id:'t',status:'已完成',stage:'test'},a={id:'a',status:'工作中'}
 assert.deepEqual(tracker.update([t,a],0),[])
 assert.equal(phaseName(t),'本轮结束')
 assert.equal(phaseOf(a),'work')
 t.status='工作中';a.status='等待确认';a.busy=true
 assert.deepEqual(tracker.update([t,a],100),['a'])
 assert.equal(t.behavior,'test')
 tracker.dismiss('a')
 assert.deepEqual(tracker.update([a,t],200),[])
 a.status='已停止';a.busy=false;t.status='已完成'
 assert.deepEqual(tracker.update([a,t],300),['t'])
 assert.equal(t.behavior,'report')
 assert.deepEqual(tracker.update([a,t],9000),['t'])
 assert.equal(t.behavior,'done')
 assert.deepEqual(tracker.update([a,t],24500),[])
 a.status='出错'
 assert.deepEqual(tracker.update([t,a],25000),['a'])
 assert.deepEqual(tracker.update([],26000),[])
 assert.deepEqual(tracker.update([t],27000),[])
 console.log('PASS: tool phases, privacy, task alerts and one-shot completion reports')
 const meter=n=>JSON.stringify({timestamp:new Date().toISOString(),type:'event_msg',payload:{type:'token_count',info:{total_token_usage:{total_tokens:n,input_tokens:n-1,output_tokens:1}}}})+'\n'
 await appendFile(source,meter(40)+meter(55))
 assert.equal((await read('first')).usage.total,55)
 await appendFile(source,msg('assistant','new message'))
 assert.equal((await read('first')).usage.total,55)
 process.env.SYA_PREVIEWS='off'
 assert.equal((await read('first')).usage,undefined)
 assert.equal((await read('first')).stage,undefined)
 assert.equal((await read('first')).messages,undefined)
 console.log('PASS: private roles, isolated images, appended messages, partial records, preview limits and opt-out')
}finally{await rm(dir,{recursive:true,force:true})}
