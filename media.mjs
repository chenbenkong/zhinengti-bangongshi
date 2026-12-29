import {execFile} from 'node:child_process'
import {fileURLToPath} from 'node:url'
const script=fileURLToPath(new URL('./media.ps1',import.meta.url))
let pending=false
export function media(body,end){
 let args
 try{args=JSON.parse(body)}catch{return end(400)}
 if(!args||!['spotify','apple','netease','qq','soda'].includes(args.client)||
 !['status','play','pause','previous','next','volume'].includes(args.action))return end(400)
 const value=args.action==='volume'?args.level:-1
 if(!Number.isInteger(value)||value>100||value<(args.action==='volume'?0:-1))return end(400)
 if(process.platform!=='win32')return end(501)
 if(pending)return end(429)
 pending=true
 execFile('powershell.exe',['-NoProfile','-NonInteractive','-File',script,args.client,args.action,String(value)],
 {windowsHide:true,timeout:8500,maxBuffer:65536},(err,out)=>{
 pending=false
 if(err)return end(503)
 try{end(200,JSON.stringify(JSON.parse(out.trim())))}catch{end(502)}
 })
}
