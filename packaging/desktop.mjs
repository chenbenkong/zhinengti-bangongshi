import {mkdirSync} from 'node:fs'
import {join} from 'node:path'
import {homedir} from 'node:os'
import {spawn} from 'node:child_process'

const win=process.platform==='win32'
const root=win?process.env.LOCALAPPDATA:join(homedir(),'Library','Application Support')
const project=join(root,'智能体办公室','studio')
const port=Number(process.env.SYA_PORT||4322)
if(!Number.isInteger(port)||port<1||port>65535)throw Error('Invalid port')
const address='http://127.0.0.1:'+port
if(!process.argv.some(a=>a.startsWith('--project='))){
 mkdirSync(project,{recursive:true})
 process.argv.push('--project='+project)
}
// Opening the launcher a second time must not interrupt a running session.
const existing=await fetch(address+'/diagnostics',{headers:{'Sec-Fetch-Site':'same-origin'},redirect:'error',signal:AbortSignal.timeout(1600)}).then(r=>r.ok?r.json():null).catch(()=>null)
if(existing?.app==='slave-your-agents'){
 if(!process.argv.includes('--no-open'))spawn(win?'explorer.exe':'/usr/bin/open',[address+(process.argv.includes('--manage')?'/manage':'')],{stdio:'ignore',detached:true,windowsHide:true}).unref()
}else{
 if(!process.argv.includes('--no-open'))process.argv.push('--open')
 await import('./server.mjs')
}
