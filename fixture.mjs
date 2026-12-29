import cp from 'node:child_process'
import {syncBuiltinESMExports} from 'node:module'
const spawn=cp.spawn
cp.spawn=(bin,args,opts)=>{
 if(bin==='powershell.exe'&&args.at(-1)==='meter.ps1')return spawn(bin,args,opts)
 if(bin!=='codex')throw Error(bin)
 return spawn(process.execPath,['-e',`
 const send=data=>console.log(JSON.stringify(data))
let current=0
const complete=status=>send({method:'turn/completed',params:{turn:{id:String(current),status}}})
require('node:readline').createInterface({input:process.stdin}).on('line',l=>{
 const {method,id,params,result}=JSON.parse(l)
 if(id==='permission'&&result){
  send({method:'item/completed',params:{item:{type:'agentMessage',text:'decision '+result.decision}}})
  return complete('completed')
 }
 if(method==='initialized')return
 const s=params.input?.[0].text
 if(method==='turn/start')current++
 if(method==='turn/steer'&&params.expectedTurnId!==String(current))throw Error('wrong turn')
 send({id,result:{thread:{id:'test'},turn:{id:String(current)}}})
 if(method==='turn/interrupt')return complete('interrupted')
 if(!s)return
 if(s.includes('OFFLINE_PIPELINE_')){
  const reply=s.startsWith('你是主管。')?'["OFFLINE_PIPELINE_OK"]':'OFFLINE_PIPELINE_OK'
  return setTimeout(()=>{
   send({method:'item/completed',params:{item:{type:'agentMessage',text:reply}}})
   complete('completed')
  },s.includes('职责是审查')?12500:1300)
 }
 if(s==='approval-check'||s==='修复登录页的移动端布局'){
  const turn={threadId:'test',turnId:String(current)}
  send({method:'turn/started',params:turn})
  for(const num of [60,93,93])send({method:'thread/tokenUsage/updated',params:{...turn,tokenUsage:{total:{inputTokens:70,outputTokens:23,totalTokens:num}}}})
  return send({id:'permission',method:'item/commandExecution/requestApproval',params:{...turn,command:'node --test',reason:s==='approval-check'?'test only':'验证登录页在窄屏下的布局'}})
 }
 if(s==='code-review-check'&&process.env.SYA_REVIEW_FIXTURE==='1'){
  const fs=require('node:fs'),path='fixture-review.js'
  if(fs.readFileSync(path,'utf8')!=='// archived\\nlet old = 1\\n')throw Error('not a review fixture')
  fs.writeFileSync(path,'// archived\\nlet old = 2\\n')
  send({method:'item/completed',params:{item:{type:'fileChange',id:'change1',changes:[{kind:{type:'update'},path,diff:'@@ -2 +2 @@\\n-let old = 1\\n+let old = 2\\n'}]}}})
  send({method:'item/completed',params:{item:{type:'commandExecution',id:'verify1',command:'node --test',aggregatedOutput:'1 test passed',exitCode:0}}})
 }
 if(s==='error-check')return complete('failed')
 if(s==='monitor-check'){
  const emit=(method,params)=>send({method,params})
  const cmd={type:'commandExecution',id:'mock-1',command:'node --test'}
  emit('item/started',{item:cmd})
  emit('item/commandExecution/outputDelta',{itemId:cmd.id,delta:'1 test passed'})
  emit('item/completed',{item:{...cmd,aggregatedOutput:'1 test passed',exitCode:0}})
  emit('item/completed',{item:{type:'fileChange',changes:[{path:'view.js',diff:'+ const floor = 68'}]}})
  emit('item/completed',{item:{type:'imageGeneration',result:require('node:fs').readFileSync(process.argv[1]).toString('base64')}})
 }
 if(String(s)==='preview'&&process.argv[1]){
 const fs=require('node:fs')
 fs.writeFileSync('sample.md','Midtown HQ')
 fs.copyFileSync(process.argv[1],'sample.jpg')
 fs.utimesSync('sample.jpg',new Date(),new Date())
 }
 send({method:'item/completed',params:{item:{type:'agentMessage',text:s.startsWith('你是主管。')?JSON.stringify(['TEAM_OK 1','TEAM_OK 2']):'fixture '+s}}})
 if(s!=='long'&&method!=='turn/steer')complete('completed')
})
`,process.cwd()+'/assets/terrazzo_tilesDiffuse.jpg'],opts)
}
syncBuiltinESMExports()
await import('./server.mjs')
