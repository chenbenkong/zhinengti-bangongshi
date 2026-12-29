// Run from a fresh clone. Launch before importing Playwright so this also tests npm ci.
import assert from 'node:assert/strict'
import {spawn} from 'node:child_process'
import {createServer} from 'node:net'
import {createInterface} from 'node:readline'
import {once} from 'node:events'
import {existsSync} from 'node:fs'

assert(!existsSync('studio/play/index.html'),'Use a clean clone without an exported game')
const occupied=createServer()
try{
 occupied.listen(4322,'127.0.0.1')
 await once(occupied,'listening')
}catch(e){if(!['EADDRINUSE','EACCES'].includes(e.code))throw e}

let browser,child
async function launch(port){
 const env={...process.env,SYA_ACTIVITY:'off'}
 if(port)env.SYA_PORT=String(port)
 else delete env.SYA_PORT
 child=spawn(process.execPath,['launch.mjs','--no-open'],{env,windowsHide:true,stdio:['ignore','pipe','inherit']})
 for await(const line of createInterface({input:child.stdout})){
  console.log(line)
  const match=/^(http:\/\/127\.0\.0\.1:\d+) (.+)$/.exec(line)
  if(match){
   assert.match(match[2],/[\\/]studio$/)
   assert.notEqual(match[1],'http://127.0.0.1:4322')
   if(port)assert.equal(match[1],'http://127.0.0.1:'+port)
   return match[1]
  }
 }
 throw Error('Launcher exited before the server became ready')
}
async function stop(){
 if(child&&child.exitCode==null&&child.signalCode==null){
  const ended=once(child,'exit')
  child.kill()
  await ended
 }
}
try{
 const address=await launch()
 assert(existsSync('studio'))
 await stop()
 await launch(new URL(address).port)
 const {chromium}=await import('playwright-core')
 browser=await chromium.launch({channel:process.env.SYA_BROWSER||'msedge'})
 const page=await browser.newPage({viewport:{width:1360,height:850}})
 page.setDefaultTimeout(45000)
 const errors=[]
 page.on('pageerror',e=>errors.push(e.message))
 await page.route('**/*',r=>{
  if(r.request().method()==='POST'){
   const path=new URL(r.request().url()).pathname
   if(path!=='/media')errors.push('Unexpected POST '+path)
   return r.abort()
  }
  return r.continue()
 })
 await page.goto(address)
 await page.waitForSelector('#welcome[open] #goBoard:enabled')
 await page.keyboard.press('Tab')
 await page.waitForSelector('#deskAgent')
 assert.deepEqual(await page.locator('#deskAgent option').evaluateAll(opts=>opts.slice(0,4).map(o=>o.value)),['Codex','Claude','Antigravity','DeepSeek'])
 await page.click('#close')
 await page.keyboard.press('g')
 await page.waitForSelector('body.gathered')
 await page.keyboard.press('g')
 await page.waitForSelector('body:not(.gathered)')
 await page.keyboard.press('o')
 await page.waitForSelector('#company[open] [data-page="team"]')
 await page.click('#coExit')
 await page.keyboard.press('m')
 await page.locator('#destinations div:last-child button').first().click()
 await page.waitForFunction(()=>!document.querySelector('#prompt').hidden&&document.querySelector('#prompt').textContent.includes('试玩'))
 await page.keyboard.press('e')
 await page.waitForSelector('dialog[open] > canvas')
 await page.keyboard.press('Escape')
 assert.deepEqual(errors,[])
 console.log('PASS: legacy launch, default studio, port conflict, SYA_PORT, Tab providers, G meeting, O operations and game wall')
}finally{
 await browser?.close()
 await stop()
 if(occupied.listening)occupied.close()
}
