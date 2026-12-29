// Run the native CLI outside Office with its own authenticated app-server.
import {spawn} from 'node:child_process'
import {randomBytes} from 'node:crypto'
import {createServer} from 'node:net'
import {once} from 'node:events'
import {mkdir,rm,writeFile} from 'node:fs/promises'
import {setTimeout as wait} from 'node:timers/promises'
import {codexBin} from './providers.mjs'
import {advertise} from './local-links.mjs'
import {websocketLink,links} from './local-socket.mjs'

const listener=createServer().listen(0,'127.0.0.1')
await once(listener,'listening')
const url='ws://127.0.0.1:'+listener.address().port
listener.close()
const token=randomBytes(32).toString('hex')
const base=links+'/'+process.pid
await mkdir(links,{recursive:true,mode:0o700})
const auth=base+'.key'
let server,cli,unregister
try{
 await writeFile(auth,token,{mode:0o600,flag:'wx'})
 server=spawn(codexBin(),['app-server','--listen',url,'--ws-auth','capability-token','--ws-token-file',auth],{windowsHide:true,stdio:['ignore','ignore','inherit']})
 let failed=false
 server.on('error',()=>{failed=true})
 server.on('exit',()=>{failed=true;cli?.kill()})
 let ready=false
 for(let attempt=0;attempt<60&&!failed;attempt++){
  await wait(150)
  const probe=websocketLink(url,token,()=>{},()=>{})
  try{await probe.initialize();ready=true;break}catch{}finally{probe.close()}
 }
 if(!ready)throw Error('无法启动本地 Codex app-server，请检查 CLI 版本')
 await rm(auth,{force:true})
 unregister=await advertise('codex',{url,token})
 cli=spawn(codexBin(),['--remote',url,'--remote-auth-token-env','OFFICE_LOCAL_KEY',...process.argv.slice(2)],{
  stdio:'inherit',env:{...process.env,OFFICE_LOCAL_KEY:token}
 })
 process.on('SIGINT',()=>{}) // The terminal also delivers Ctrl+C to the TUI.
 process.once('SIGTERM',()=>cli.kill())
 process.exitCode=(await once(cli,'exit'))[0]??1
}finally{
 server?.kill()
 await unregister?.()
 await rm(auth,{force:true})
}
