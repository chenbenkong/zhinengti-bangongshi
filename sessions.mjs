import {itemStage} from './work-signals.mjs'
import {approvals,codexRequest,counters,combine} from './work-records.mjs'
import {picture} from './conversation.mjs'
import {randomUUID} from 'node:crypto'
import {execFile} from 'node:child_process'
import {promisify} from 'node:util'
import {dispatch} from './providers.mjs'
import {connect,input} from './codex-link.mjs'
import {isACP,acpSession} from './acp.mjs'
import {outputs} from './outputs.mjs'

const exec=promisify(execFile)
async function changes(cwd){
 const git=async args=>(await exec('git',args,{cwd,encoding:'utf8',windowsHide:true,timeout:5000,maxBuffer:2000000})).stdout
 try{return ((await git(['status','--short','--','.']))+(await git(['diff','--no-ext-diff','--no-textconv','HEAD','--','.']))).slice(0,40000)||'没有 Git 改动'}
 catch{return '无法读取 Git 差异，请检查项目仓库和改动大小。'}
}
export function office(projects,available,emit,hooks={}){
 const tasks=new Map(),workspaces=new Map(),departures=[]
 let serial=0
 for(const project of projects){
  const workspace={project,running:0,revision:0}
  const changed=delta=>{
   Object.assign(workspace,delta,{revision:workspace.files.revision})
   emit({workspace:expose(workspace)})
  }
  workspace.files=outputs(project.cwd,changed,'/output/'+project.key+'/')
  workspace.changed=changed
  workspaces.set(project.key,workspace)
 }
 function expose({project,revision,image,source}){return {project,revision,image,source}}
 function create(projectKey,provider,text,hire={}){
  const {name='',model='',permission=''}=hire
  if(typeof name!=='string'||name.length>16||/[\x00-\x1f]/.test(name))throw Error('姓名最多 16 个字符')
  if(typeof model!=='string'||model&&(!['Codex','WorkBuddy'].includes(provider)||!/^[\w.-]{1,64}$/.test(model)))throw Error('模型名称无效')
  if(typeof permission!=='string'||permission&&!['acceptEdits','bypassPermissions','default','plan','dontAsk','auto'].includes(permission))throw Error('权限模式无效')
  if(typeof text!=='string'||!text.trim())throw Error('请填写首份任务')
  text=text.trim()
  const ws=workspaces.get(projectKey)
  if(!ws||!Object.hasOwn(available,provider)||!available[provider])throw Error('项目或 Agent 不可用')
  if(tasks.size>=60)throw Error('会话已满，请先关闭已结束的会话')
  const {project}=ws,cwd=project.cwd,id=randomUUID()
  const state={id,provider,tempJob:hire.tempJob,hireName:name.trim(),hiredAt:Date.now(),metrics:{done:0,failed:0,stopped:0,rework:0},model:model||(provider==='DeepSeek'?process.env.DEEPSEEK_MODEL||'deepseek-v4-flash':provider),permission:permission||(provider==='WorkBuddy'?'acceptEdits':''),
   number:++serial,project,round:0,log:'',messages:[],title:text.split(/\r?\n/)[0].slice(0,64),queued:0}
  let cli,acp,rpc,thread,turn,previousTurn,ctrl,running=false,disposed=false,lastRecall=0,stopTimer
  const queue=[],history=[]
  let writing=false,prompt,started=false,conversation
  let priorUsage,departing=false
  function close(){
   disposed=true;queue.length=0;acp?.close();rpc?.close();tasks.delete(id)
   const record={id,provider,model:state.model,number:state.number,project:{key:project.key,name:project.name},
    hireName:state.hireName,hiredAt:state.hiredAt,endedAt:Date.now(),elapsed:state.elapsed,usage:state.usage,
    metrics:state.metrics,status:state.status,dismissed:departing}
   departures.unshift(record)
   if(departures.length>120)departures.pop()
   emit({removed:id,departure:record})
  }
  const review=approvals(state,publish)
  function message(role,text,image){
   state.messages.push({role,text:text?.slice(-6000)||'',image,at:Date.now()})
   if(state.messages.length>16)state.messages.shift()
  }
  function publish(line=''){
   if(disposed)return
   state.updatedAt=Date.now()
   state.log=(state.log+line).slice(-50000)
   state.queued=queue.length
   state.busy=running
   state.canSteer=state.status==='工作中'&&(provider!=='Codex'||!!turn)
   state.canResume=!running
   if(state.approvals?.length)hooks.report?.(state)
   emit({task:state})
  }
  function finish(status,line=''){
   if(!running)return
   clearTimeout(stopTimer)
   running=false;ctrl=null;previousTurn=turn;turn=null
   state.metrics[status==='已完成'?'done':status==='已停止'?'stopped':'failed']++
   state.status=status;state.stage='';pendingTools.clear();review.clear()
   state.endedAt=Date.now()
   state.elapsed=(state.elapsed||0)+Math.max(0,state.endedAt-state.startedAt)
   if(status==='出错')state.problem=line||'任务执行失败'
   if(provider!=='Codex'&&state.answer)message('assistant',state.answer)
   state.stream=''
   if(status!=='已完成'&&queue.length){
    line+='\n未执行的排队指令已取消\n';queue.length=0
   }
   if(provider!=='Codex'){
    history.push({role:'user',content:prompt})
    if(state.answer)history.push({role:'assistant',content:state.answer})
    while(history.length>20||history.length>1&&history.reduce((n,h)=>n+h.content.length,0)>24000)history.shift()
    if(history[0]?.role==='assistant')history.shift()
   }
   if(--ws.running===0)ws.files.finish()
   if(status==='已完成'){
    const image=state.messages.findLast(m=>m.role==='assistant'&&m.at>=state.startedAt&&m.image)?.image
    state.delivery={round:state.round,at:state.endedAt,startedAt:state.startedAt,request:prompt.slice(0,2000),
     answer:state.answer?.slice(-6000),patch:state.patch,image,sharedImage:!image&&ws.revision>state.startRevision&&ws.image?.revision>state.startRevision?ws.image:undefined}
   }
   hooks.finish?.(state)
   ws.files.summary(status,state.answer,provider+' #'+state.number)
   ws.changed({})
   if(departing){close();return}
   publish(line)
   if(queue.length){start(queue.shift());return}
   const round=state.round
   changes(cwd).then(diff=>{
    if(!disposed&&state.round===round){state.diff=diff;publish()}
   })
  }
  const pendingTools=new Map(),commands=new Map(),fileReviews=new Map()
  function setStage(stage){
   if(!running||!stage||state.stage===stage)return
   state.stage=stage;publish()
  }
  function event(method,q){
   if(!running||!thread||q.threadId&&q.threadId!==thread)return
   if(method==='serverRequest/resolved'){review.resolved(q.requestId);return}
   const turnId=q.turnId||q.turn?.id
   if(turn&&turnId&&turnId!==turn)return
   if(!turn&&turnId&&previousTurn===turnId)return
   if(method==='turn/started'&&turnId){turn=turnId;publish()}
   if(method==='thread/tokenUsage/updated'&&q.threadId===thread){
    const usage=counters(q.tokenUsage?.total)
    if(usage){state.usage=combine(priorUsage,usage);publish()}
   }
   // Only this managed thread may populate its monitor. Never read arbitrary
   // paths from events, or attribute another worker's Git diff to this one.
   if(process.env.SYA_PREVIEWS!=='off'){
    const item=q.item,done=method==='item/completed',start=method==='item/started'
    const terminal=method==='item/commandExecution/outputDelta'
    const patch=method==='item/fileChange/outputDelta'
    if(terminal||patch){
     const key=terminal?'terminal':'patch'
     if(terminal)commands.set(q.itemId,true)
     state[key]=((state[key]||'')+String(q.delta||'')).slice(-12000)
     state.display=key;publish()
    }
    if((start||done)&&item?.type==='commandExecution'){
     if(start||!commands.has(item.id)){
      state.terminal=((state.terminal||'')+'\n$ '+(item.command||'')+'\n').slice(-12000)
      commands.set(item.id,false)
     }
     if(done){
      // Some clients only send a final buffer, others also stream it.
      const extra=commands.get(item.id)?'':item.aggregatedOutput||''
      commands.delete(item.id)
      state.terminal=(state.terminal+extra+'\n'+(item.exitCode!=null?'exit '+item.exitCode:item.status||'')+'\n').slice(-12000)
     }
     state.display='terminal';publish()
    }
    if((start||done)&&item?.type==='fileChange'&&item.changes?.length){
     state.patch=item.changes.slice(-12).map(c=>[c.path,c.diff?.slice(-12000)].filter(Boolean).join('\n')).join('\n').slice(-12000)
     state.display='patch';publish()
    }
   }
   if(method==='item/started'&&q.item){
    if(q.item.type==='fileChange'&&q.item.id&&Array.isArray(q.item.changes))fileReviews.set(q.item.id,q.item.changes)
    const stage=itemStage(q.item)||'work'
    if(q.item.id)pendingTools.set(q.item.id,stage)
    setStage(stage)
   }
   if(method==='item/agentMessage/delta'){
    state.stage='reply'
    state.stream=((state.stream||'')+q.delta).slice(-6000)
    publish(q.delta)
   }
   if(method==='item/completed'&&q.item){
    const i=q.item
    fileReviews.delete(i.id)
    pendingTools.delete(i.id)
    setStage([...pendingTools.values()].at(-1)||(i.type==='imageGeneration'?'review':'work'))
    if(i.type==='agentMessage'){
     state.display='';state.answer=i.text.slice(-8000);state.stream=''
     message('assistant',i.text)
    }
    if(i.type==='imageGeneration'){
     const image=picture(id,i.result)
     if(image){state.display='';state.image=image;message('assistant','',image);publish()}
    }
    for(const c of i.changes||[]){
     if(i.type==='fileChange'&&(!i.status||i.status==='completed')&&typeof c.path==='string')hooks.record?.(state,c)
     ws.files.add(c.path)
     if(typeof c.path==='string'&&!state.changed.includes(c.path)&&state.changed.length<32)state.changed.push(c.path)
    }
    const msg=i.command||i.changes?.map(c=>c.path).join(', ')||i.text
    if(msg)publish((i.text&&state.log.endsWith(i.text)?'':msg)+'\n')
   }
   if(method==='turn/completed'){
    const status=q.turn.status
    finish(status==='completed'?'已完成':status==='interrupted'?'已停止':'出错',q.turn.error?.message)
   }
  }
  async function codex(round,text){
   if(!rpc){
    priorUsage=state.usage
    const link=connect(cwd,event,reason=>{
     if(rpc!==link)return
     rpc=null;thread=null
     if(running)finish(state.status==='停止中'?'已停止':'出错',reason)
     else publish('\n连接已关闭，下次将根据本会话记录继续。\n')
    },false,(method,q,source,reply)=>{
     const info=codexRequest(method,q,fileReviews.get(q.itemId))
     if(!info)return false
     const resolve=yes=>reply({decision:yes?'accept':'decline'})
     if(!running||rpc!==link||state.status==='停止中'||!turn||q.turnId!==turn||!thread||q.threadId!==thread)resolve(false)
     else review.put(source,info,resolve)
     return true
    })
    rpc=link
    await link.initialize()
    const result=await link.call('thread/start',{cwd,...(model?{model}:{}),ephemeral:true,sandbox:hire.readOnly?'read-only':'workspace-write',approvalPolicy:hire.readOnly?'never':'on-request'})
    if(!running||state.round!==round||rpc!==link)return
    thread=result.thread.id
    if(typeof result.model==='string')state.model=result.model.slice(0,64)
    if(round>1)text='以下是同一任务的近期记录，请从中断处继续。\n'+state.log.slice(-12000)+'\n当前要求：'+text
   }
   const result=await rpc.call('turn/start',{threadId:thread,input:input(text)})
   if(running&&state.round===round){turn=result.turn.id;publish()}
  }
  function start(text){
   if(running||disposed)throw Error('此会话正在运行或已关闭')
   running=true;turn=null;prompt=text
   const round=++state.round
   commands.clear();fileReviews.clear()
   message('user',text)
   Object.assign(state,{stage:'work',adjustments:0,changed:[],stream:'',status:'工作中',answer:'',diff:'',current:text.slice(0,100),startedAt:Date.now(),
    patch:'',terminal:'',display:'',problem:'',endedAt:null,startRevision:ws.revision})
   hooks.begin?.(state,text)
   if(ws.running++===0)ws.files.start()
   publish((round===1?'› ':'\n↳ ')+text+'\n')
   if(provider==='Codex'){
    codex(round,text).catch(e=>{
     if(!running||round!==state.round)return
     finish('出错',e.message)
     rpc?.close()
    })
    return
   }
   ctrl=new AbortController()
   const signal=ctrl.signal
   const context=(isACP(provider)&&(!acp||acp.dead)||(provider==='Antigravity'||provider==='DSH')&&!conversation||(provider==='Claude'||provider==='WorkBuddy')&&!started)&&history.length?
    '本会话近期记录\n'+history.map(h=>h.role+' '+h.content).join('\n').slice(-11000)+'\n最新任务\n':''
   const append=part=>{
    if(!running||signal.aborted||state.round!==round)return
    state.stage='reply'
    state.answer=(state.answer+part).slice(-16000)
    state.stream=state.answer.slice(-6000)
    publish(part)
   }
   const run=async()=>{
    const valid=()=>running&&round===state.round&&!signal.aborted
    const usage=(u,price)=>{
     const value=counters(u,price)
     if(valid()&&value){state.usage=combine(state.usage,value);publish()}
    }
    if(!isACP(provider))return dispatch(provider,context+text,cwd,signal,append,{session:id,resume:started,history,conversation,usage,model:state.model,permission:state.permission,process:child=>{cli=child}})
    if(!acp||acp.dead)acp=acpSession(provider,cwd)
    return acp.prompt(context+text,signal,append,stage=>{if(valid())setStage(stage)},
     (source,info,resolve)=>valid()?review.put(source,info,resolve):resolve(false))
   }
   run().then(result=>{
    if((provider==='Antigravity'||provider==='DSH')&&result)conversation=result
    if(!signal.aborted)started=true
    finish(signal.aborted?'已停止':'已完成')
   },e=>finish(signal.aborted?'已停止':'出错',signal.aborted?'':e.message))
  }
  async function control(action,text,round){
   if(disposed||state.round!==round)throw Error('会话已切换，请刷新后重试')
   if(departing)throw Error('正在办理离职')
   if(state.tempJob&&!['decision','stop','close','dismiss'].includes(action))throw Error('临时员工由自动任务管理，请在交付后返工')
   if(action==='dismiss'){
    if(writing||state.status==='停止中')throw Error('请等待上一条操作完成')
    departing=state.departing=true
    queue.length=0
    if(!running)return close()
    // Wait for the actual interrupt or transport closure before removing this seat.
    action='stop'
   }
   if(action==='decision')return review.decide(text)
   if(state.status==='等待确认'&&action!=='stop')throw Error('请先处理审批请求')
   if(action==='close'){
    if(running)throw Error('请先中断正在运行的任务')
    return close()
   }
   if(action==='stop'){
    if(!running||state.status==='停止中')throw Error('没有运行中的任务')
    state.status='停止中';review.clear();publish()
    if(ctrl){ctrl.abort();return}
    const link=rpc,force=()=>{
     if(running&&state.round===round&&state.status==='停止中')link?.close('已断开此会话')
    }
    if(!turn){force();return}
    stopTimer=setTimeout(force,4500)
    link.call('turn/interrupt',{threadId:thread,turnId:turn}).catch(force)
    return
   }
   if(writing||state.status==='停止中')throw Error('正在处理上一条指令')
   if(action==='rework'){
    if(running||state.status!=='已完成'||!text)throw Error('仅可对已完成的轮次下发返工要求')
    state.metrics.rework++
    start(text);return
   }
   if(action==='continue'){
    if(Date.now()-lastRecall<1800)throw Error('刚刚已催办')
    lastRecall=Date.now()
    text='继续干活'
   }else if(action!=='steer'||!text)throw Error('请填写追加指令')
   const nudge=()=>{if(action==='continue')state.metrics.nudges=(state.metrics.nudges||0)+1}
   if(!running){nudge();start(text);return}
   if(provider!=='Codex'){
    if(queue.length>=12)throw Error('待执行指令已满')
    nudge();queue.push(text);publish('\n已排队 · '+text+'\n');return
   }
   if(!turn)throw Error('正在连接 Codex')
   writing=true
   try{
    await rpc.call('turn/steer',{threadId:thread,expectedTurnId:turn,input:input(text)})
    if(state.round===round){nudge();state.adjustments++;state.current=text.slice(0,100);message('user',text);publish('↳ '+text+'\n')}
   }finally{writing=false}
  }
  tasks.set(id,{state,control,pid:()=>rpc?.pid||acp?.pid||(cli?.exitCode===null&&!cli.signalCode?cli.pid:null),dispose(){disposed=true;queue.length=0;ctrl?.abort();acp?.close();rpc?.close()}})
  start(text)
  return id
 }
 return {
  create,workspaces,
  pid:id=>tasks.get(id)?.pid(),
  snapshot:()=>({providers:available,departures,workspaces:[...workspaces.values()].map(expose),tasks:[...tasks.values()].map(t=>t.state)}),
  control(id,action,text,round){
   const task=tasks.get(id)
   if(!task)throw Error('会话已关闭')
   return task.control(action,text,round)
  },
  get:id=>tasks.get(id)?.state,
  has:id=>tasks.has(id),
  dispose(){for(const task of tasks.values())task.dispose()}
 }
}
