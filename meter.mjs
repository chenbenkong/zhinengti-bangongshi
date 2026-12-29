import os from 'node:os'
import {execFile,spawn} from 'node:child_process'
import {promisify} from 'node:util'
import {createInterface} from 'node:readline'

const pct=n=>Math.min(100,Math.max(0,Math.round(n*10)/10))
const cores=os.cpus().length
const cpu=()=>os.cpus().reduce((a,{times:t})=>[a[0]+t.idle,Object.values(t).reduce((s,n)=>s+n,a[1])],[0,0])
const ps=promisify(execFile)
async function unix(ids){
 const {stdout}=await ps('ps',['-p',ids.join(','),'-o','pid=,rss=,%cpu='],{timeout:3000})
 return {rows:stdout.trim().split('\n').map(line=>{
  const [id,kb,usage]=line.trim().split(/\s+/).map(Number)
  return {id,rss:kb*1024,cpu:pct(usage/os.cpus().length)}
 })}
}
export function meters(){
 let last,at,prior,queued,worker,timeout,cache
 function windows(ids){
  clearTimeout(timeout)
  if(!worker){
   // A long-lived reader avoids starting PowerShell every two seconds.
   const proc=spawn('powershell.exe',['-NoProfile','-NonInteractive','-File','meter.ps1'],{windowsHide:true,stdio:['pipe','pipe','ignore']})
   const lines=createInterface({input:proc.stdout})
   worker={proc,lines}
   proc.stdin.on('error',()=>{})
   proc.on('error',()=>lines.close())
   proc.on('exit',()=>{if(worker?.proc===proc)worker=null})
  }
  const {proc,lines}=worker
  timeout=setTimeout(()=>proc.stdin.end(),7500).unref()
  return new Promise((resolve,reject)=>{
   const fail=()=>{clearTimeout(limit);reject(Error('无法读取性能计数器'))}
   const limit=setTimeout(()=>{proc.kill();fail()},6000)
   lines.once('close',fail)
   lines.once('line',line=>{
    clearTimeout(limit);lines.off('close',fail)
    try{resolve(JSON.parse(line))}catch{fail()}
   })
   proc.stdin.write(ids.join(',')+'\n')
  })
 }
 async function sample(items){
  const ids=[...new Set([process.pid,...items.map(t=>t.pid).filter(n=>Number.isSafeInteger(n)&&n>0)])]
  const values=await (process.platform==='win32'?windows:unix)(ids).catch(()=>({rows:[]}))
  const next=cpu(),now=Date.now(),rows=new Map()
  for(const row of values.rows){
   const before=prior?.get(row.id)
   if(row.ms!=null&&before&&now>at)row.cpu=pct((row.ms-before.ms)*100/(now-at)/cores)
   if(row.gpu!=null)row.gpu=pct(row.gpu)
   rows.set(row.id,row)
  }
  const total=os.totalmem()
  cache={at:now,cpu:last&&next[1]>last[1]?pct(100*(1-(next[0]-last[0])/(next[1]-last[1]))):null,
   total,used:total-os.freemem(),gpu:values.gpu==null?null:pct(values.gpu),
   office:rows.get(process.pid)||{rss:process.memoryUsage().rss},
   agents:items.map(({name,id,pid,provider,busy})=>({name,id,provider,busy,usage:rows.get(pid)}))}
  prior=rows;last=next;at=now
  return cache
 }
 return {read(items){
  if(cache&&Date.now()-at<1250)return cache
  return queued??=sample(items).finally(()=>{queued=null})
 },close(){worker?.proc.kill();clearTimeout(timeout)}}
}
