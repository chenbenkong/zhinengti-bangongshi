import assert from 'node:assert/strict'
import {chromium} from 'playwright-core'
import {mkdtemp,mkdir,rm,writeFile,symlink} from 'node:fs/promises'
import {spawn} from 'node:child_process'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {createServer} from 'node:net'
import {createServer as httpServer} from 'node:http'
import {once,EventEmitter} from 'node:events'
import {checkExports,checkDesktopGame} from './exe-check.mjs'
import {nativeGames,nativeStatus,registerNativeGame,startNativeGame} from './native-wall.mjs'

// Browser requests can only select a host-provided, current build.
{
 let version='one',starts=0,ready,child
 registerNativeGame({id:'race',name:'Race',title:'Racing',inspect:()=>version,launch:(v,started)=>{
  assert.equal(v,version)
  starts++;ready=started
  return child=new EventEmitter()
 }})
 const old=nativeGames()[0].ticket
 version='two'
 assert.equal(startNativeGame(old),undefined)
 assert.equal(startNativeGame('other.exe'),undefined)
 const {ticket}=nativeGames()[0]
 const first=startNativeGame(ticket)
 assert.equal(first.phase,'starting')
 ready()
 assert.equal(nativeStatus().phase,'running')
 assert.equal(startNativeGame(ticket).id,first.id)
 assert.equal(starts,1)
 child.emit('close',0)
 assert.equal(nativeStatus().phase,'done')
 assert.notEqual(startNativeGame(ticket).id,first.id)
 child.emit('error',new Error('launch failed'))
 assert.equal(nativeStatus().phase,'failed')
 version=null
 assert.deepEqual(nativeGames(),[])
 assert.equal(startNativeGame(ticket),undefined)
 console.log('PASS native game registration, stale tickets, duplicate prevention and launch failure')
}

if(process.platform==='win32')await checkExports()
const root=await mkdtemp(join(tmpdir(),'office-wall-'))
const dirs=['Maple','Harbor'].map(n=>join(root,n))
const game=join(dirs[1],'dist')
const html='<meta charset="utf-8"><title>Arrow Race</title><link rel="stylesheet" href="/assets/style.css"><canvas width="640" height="360"></canvas><script type="module" src="/assets/game.js"></script>'
const logic=`
import {goal} from './level.js'
const canvas=document.querySelector('canvas'),ctx=canvas.getContext('2d')
let x=Number(localStorage.getItem('x')||0)
function draw(){
 ctx.fillStyle='#101822';ctx.fillRect(0,0,640,360)
 ctx.fillStyle='#f0a040';ctx.fillRect(goal,180,32,32)
 ctx.fillStyle='#40c8f0';ctx.fillRect(x,180,32,32)
 ctx.fillStyle='white';ctx.font='24px sans-serif';ctx.fillText(x===goal?'Finish':'Arrow keys to move',20,40)
 localStorage.setItem('x',x);canvas.dataset.x=localStorage.getItem('x')
}
onkeydown=e=>{x=Math.max(0,Math.min(goal,x+({ArrowRight:32,ArrowLeft:-32}[e.key]||0)));draw()}
draw()`
await mkdir(join(dirs[0],'play'),{recursive:true})
await writeFile(join(dirs[0],'play','index.html'),'<button onclick="this.textContent=1">Start</button>')
await mkdir(join(game,'assets'),{recursive:true})
await writeFile(join(game,'index.html'),html)
await writeFile(join(dirs[1],'private.json'),'{}')
await writeFile(join(game,'.env.json'),'{}')
await symlink(dirs[1],join(game,'escape'),process.platform==='win32'?'junction':'dir')
await writeFile(join(game,'assets','style.css'),'canvas{display:block;margin:auto;border:2px solid white}')
await writeFile(join(game,'assets','game.js'),logic)
await writeFile(join(game,'assets','level.js'),'export const goal=64')
const free=createServer().listen(0,'127.0.0.1')
await once(free,'listening')
const port=free.address().port
free.close()
const base='http://127.0.0.1:'+port
// A clean home keeps discovery away from the user's CLI sessions and sockets.
const env={OFFICE_TEST_SECRET:'do-not-inherit',HOME:root,USERPROFILE:root,CODEX_HOME:root,CLAUDE_CONFIG_DIR:join(root,'.claude'),
 SYA_PORT:port,SYA_CODEX_BIN:join(root,'missing'),SYA_CLAUDE_BIN:join(root,'missing'),SYA_AGY_BIN:join(root,'missing'),
 SystemRoot:process.env.SystemRoot,TEMP:root,TMP:root,PATH:''}
const server=spawn(process.execPath,['server.mjs',...dirs.map(p=>'--project='+p)],{env,windowsHide:true,stdio:['ignore','pipe','inherit']})
const preview=httpServer((req,r)=>{
 r.setHeader('Content-Type','text/html')
 r.end('<button onclick="parent.postMessage(\'exit-play\',\'*\')">Live server</button>')
})
let browser
try{
 await once(server.stdout,'data')
 browser=await chromium.launch({channel:process.env.SYA_BROWSER||'msedge'})
 const p=await browser.newPage({viewport:{width:1280,height:800}})
 const errors=[]
 p.on('pageerror',e=>{errors.push(e.message);console.error(e.message)})
 p.on('response',r=>{if(r.status()>=400&&!r.url().endsWith('/favicon.ico'))errors.push([r.url(),r.status()])})
 p.setDefaultTimeout(30000)
 const press=k=>p.keyboard.press(k)
 const buttons=p.locator('#destinations div:last-child button')
 const frame=p.frameLocator('#playback iframe')
 await p.goto(base)
 await p.waitForSelector('#welcome[open] #goBoard:enabled')
 await p.click('#enterOffice')
 await press('m')
 await buttons.first().waitFor()
 await buttons.filter({hasText:'Arrow Race'}).first().waitFor()
 console.log('Walls',await buttons.allTextContents())
 assert.equal((await fetch(base+'/build')).status,403)
 const sources=await p.evaluate(()=>fetch('/build').then(r=>r.json()))
 const url=sources.games.find(g=>g.name==='Harbor').url
 assert.equal((await fetch(new URL('/assets/game.js',url))).status,404)
 for(const rel of ['escape/private.json','.env.json','..%2fprivate.json','%2e%2e%5cprivate.json','%00.json']){
  assert.equal((await fetch(url+rel)).status,404,rel)
 }
 const enter=async name=>{
  await buttons.filter({hasText:name}).first().click({timeout:5000})
  if(name==='Maple')await p.waitForFunction(()=>!document.querySelector('#prompt').hidden&&document.querySelector('#prompt').textContent.includes('Maple'))
  await press('e')
  await p.waitForSelector('#playback[open]')
  assert.match(await p.locator('#playTitle').innerText(),name==='Harbor'?/Arrow Race/:/Maple/)
 }
 await enter('Maple')
 await frame.locator('button').click()
 assert.equal(await frame.locator('button').innerText(),'1')
 await p.click('#exitBuild')
 await press('m')
 await enter('Harbor')
 const canvas=frame.locator('canvas')
 await frame.locator('canvas[data-x="0"]').waitFor()
 assert.equal(await canvas.evaluate(c=>getComputedStyle(c).display),'block')
 await press('ArrowRight')
 assert.equal(await canvas.getAttribute('data-x'),'32')
 await press('ArrowRight')
 assert.equal(await canvas.getAttribute('data-x'),'64')
 await writeFile(join(game,'assets','level.js'),'export const goal=96')
 await p.click('#reloadBuild')
 await frame.locator('canvas[data-x="0"]').waitFor()
 for(let i=0;i<3;i++)await press('ArrowRight')
 assert.equal(await canvas.getAttribute('data-x'),'96')
 await press('Escape')
 await p.waitForSelector('#playback[open]',{state:'detached'})
 await mkdir(join(dirs[1],'build'))
 await writeFile(join(dirs[1],'build','index.html'),'<title>New game</title><button onclick="this.textContent=2">Start</button>')
 await press('e')
 await frame.locator('button').click()
 assert.equal(await frame.locator('button').innerText(),'2')
 assert.match(await p.locator('#playTitle').innerText(),/New game.*build\/index.html/)
 await p.click('#exitBuild')
 await press('i')
 await p.waitForSelector('#review[open]')
 assert.match(await p.locator('#buildSource').innerText(),/build\/index.html/)
 preview.listen(0,'127.0.0.1')
 await once(preview,'listening')
 await p.click('#binding summary')
 await p.fill('#buildURL','http://127.0.0.1:'+preview.address().port+'/play')
 await p.click('#saveBuild')
 await p.click('#playReport')
 await frame.getByText('Live server').click()
 await p.waitForFunction(()=>!document.querySelector('#playback').open&&document.activeElement.tagName==='CANVAS')
 await press('i')
 await p.waitForSelector('#review[open]')
 await p.click('#binding summary')
 await p.fill('#buildURL','')
 await p.click('#saveBuild')
 assert.match(await p.locator('#buildSource').innerText(),/build\/index.html/)
 await p.click('#leaveReview')
 console.log('PASS play, dist, build, input, exit, hot rebuild, project isolation, no active sessions')
 const other=join(root,'Orbit')
 await mkdir(join(other,'play'),{recursive:true})
 await writeFile(join(other,'play','index.html'),'<title>Orbit game</title><button>Land</button>')
 await mkdir(join(root,'sessions'))
 const line=(type,payload)=>JSON.stringify({timestamp:new Date().toISOString(),type,payload})+'\n'
 await writeFile(join(root,'sessions','test.jsonl'),line('session_meta',{cwd:other})+line('event_msg',{type:'task_started'}))
 await press('m')
 const orbit=buttons.filter({hasText:'Orbit'})
 await orbit.waitFor()
 assert.match(await orbit.innerText(),/设置试玩/)
 const before=await p.evaluate(()=>fetch('/build').then(r=>r.json()))
 assert.equal(before.games.length,2)
 await orbit.click()
 await p.waitForFunction(()=>document.querySelector('#prompt').textContent.includes('Orbit'))
 await press('i')
 await p.click('#linkBuild')
 await p.waitForFunction(()=>document.querySelector('#buildSource').textContent.includes('play/index.html'))
 await p.click('#playReport')
 assert.equal(await frame.locator('button').innerText(),'Land')
 await p.click('#exitBuild')
 await press('m')
 await buttons.filter({hasText:'Orbit game'}).first().waitFor()
 if(process.platform==='win32'){
  const unlinked=join(root,'Rocket')
  await mkdir(unlinked)
  await writeFile(join(root,'sessions','second.jsonl'),line('session_meta',{cwd:unlinked})+line('event_msg',{type:'task_started'}))
  await checkDesktopGame(p,root,unlinked,buttons)
 }
 assert.deepEqual(errors,[])
 console.log('PASS opt-in game from a discovered session, no CLI or user home')
}finally{
 await browser?.close()
 preview.close()
 server.kill()
 await once(server,'exit')
 await rm(root,{recursive:true,force:true})
}
