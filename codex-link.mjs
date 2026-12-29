import {spawn} from 'node:child_process'
import {codexBin} from './providers.mjs'

// One transport per managed conversation. A proxy only observes or controls
// threads that were already loaded by the user's own running daemon.
export function connect(cwd,notify,closed,proxy=false,request){
 const env={...process.env};delete env.DEEPSEEK_API_KEY
 const bin=process.argv[1]?.endsWith('fixture.mjs')?'codex':codexBin()
 const child=spawn(bin,['app-server',...(proxy?['proxy']:['--listen','stdio://'])],{cwd,env,windowsHide:true})
 const pending=new Map()
 let seq=0,buf='',err='',dead=false
 function send(m){
  if(!dead)child.stdin.write(JSON.stringify(m)+'\n')
 }
 function call(method,params){
  return new Promise((resolve,reject)=>{
   if(dead)return reject(Error('Codex 连接已关闭'))
   const id=++seq
   const timer=setTimeout(()=>{pending.delete(id);reject(Error('等待 Codex 超时'))},proxy?5000:30000)
   pending.set(id,m=>{
    clearTimeout(timer)
    if(m.error)reject(Error(m.error.message))
    else resolve(m.result)
   })
   send({id,method,params})
  })
 }
 function close(message='Codex 连接已关闭'){
  if(dead)return
  dead=true
  for(const complete of pending.values())complete({error:{message}})
  pending.clear()
  child.stdin.end()
  if(child.exitCode===null)child.kill()
  closed(message)
 }
 child.on('error',e=>close(e.message))
 child.on('close',()=>close(err||undefined))
 child.stdin.on('error',()=>close())
 child.stderr.setEncoding('utf8').on('data',s=>err=(err+s).slice(-1000))
 child.stdout.setEncoding('utf8').on('data',s=>{
  const lines=(buf+s).split('\n');buf=lines.pop()
  for(const line of lines){
   if(dead)break
   let m
   try{m=JSON.parse(line)}catch{continue}
   if(m.id!=null){
    if(m.method){
     if(!proxy&&request?.(m.method,m.params||{},m.id,result=>send({id:m.id,result})))continue
     send({id:m.id,error:{code:-32601,message:'Unsupported request'}})
    }
    else{pending.get(m.id)?.(m);pending.delete(m.id)}
   }else notify(m.method,m.params||{})
  }
 })
 async function initialize(){
  await call('initialize',{clientInfo:{name:'office',title:'Office',version:'1.1'}})
  send({method:'initialized'})
 }
 return {call,close,initialize,get pid(){return dead?null:child.pid}}
}
export const input=text=>[{type:'text',text,text_elements:[]}]
