import {randomUUID} from 'node:crypto'

const count=n=>Number.isSafeInteger(n)&&n>=0?n:undefined
const amount=n=>Number.isFinite(Number(n))&&Number(n)>=0?Number(n):undefined
// An absent counter, especially price, is never treated as a reported zero.
export function counters(data,usd){
 const input=count(data?.inputTokens??data?.input_tokens??data?.prompt_tokens)
 const output=count(data?.outputTokens??data?.output_tokens??data?.completion_tokens)
 const total=count(data?.totalTokens??data?.total_tokens)??count(input+output)
 const cost=Number.isFinite(usd)&&usd>=0?usd:undefined
 const credit=amount(data?.credit??data?.credits)
 if(total==null&&input==null&&output==null&&cost==null&&credit==null)return
 return {input,output,total,cost,credit}
}
export function combine(a,b){
 const result={}
 for(const k of ['input','output','total','cost','credit']){
  if(a?.[k]!=null||b?.[k]!=null)result[k]=(a?.[k]??0)+(b?.[k]??0)
 }
 return result
}

// Pending callbacks stay private to the transport, never in an SSE payload.
// Each decision is bound to one outstanding request in one live turn.
export function approvals(state,publish){
 const waiting=new Map()
 function sync(){
  state.approvals=Array.from(waiting.values(),v=>v.view)
  if(state.status==='工作中'||state.status==='等待确认')state.status=waiting.size?'等待确认':'工作中'
  publish()
 }
 function put(source,info,resolve){
  const key=randomUUID()
  const view={key,at:Date.now(),...info}
  waiting.set(key,{source,view,resolve})
  sync()
 }
 function decide(body){
  let choice
  try{choice=JSON.parse(body)}catch{}
  const item=waiting.get(choice?.key)
  if(!item||!['allow','deny'].includes(choice.action)||choice.action==='allow'&&!item.view.allow)throw Error('请求已处理、过期或不支持该操作')
  waiting.delete(choice.key)
  item.resolve(choice.action==='allow')
  sync()
 }
 function clear(){
  const list=[...waiting.values()]
  waiting.clear();state.approvals=[]
  for(const item of list)item.resolve(false)
 }
 function resolved(source){
  for(const [key,item] of waiting)if(item.source===source){waiting.delete(key);sync();break}
 }
 return {put,decide,clear,resolved}
}
export function codexRequest(method,q,changes){
 const file=method==='item/fileChange/requestApproval'
 if(!file&&method!=='item/commandExecution/requestApproval')return
 // No session-wide grants, policy amendments or approval of hidden commands.
 const files=changes?.length&&changes.every(c=>typeof c.path==='string'&&c.path&&typeof c.diff==='string')?
  changes.map(c=>[c.path,c.diff].join('\n')).join('\n'):''
 const body=file?q.grantRoot||files||'缺少变更信息':q.command||''
 const detail=[body,!file&&q.cwd&&'目录　'+q.cwd,q.reason&&q.reason!==body&&q.reason].filter(Boolean).join('\n')
 const allow=detail.length<=12000&&(file?!q.grantRoot&&!!files:
  !!q.command&&(!q.kind||q.kind==='command')&&!q.networkApprovalContext&&!q.additionalPermissions)
 return {title:file?'文件修改':'运行命令',detail:detail.slice(0,12000),allow}
}
