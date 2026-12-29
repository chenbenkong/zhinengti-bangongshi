import assert from 'node:assert/strict'
import {execFileSync} from 'node:child_process'
import {copyFile,mkdir,mkdtemp,rename,rm,symlink,writeFile,readFile} from 'node:fs/promises'
import {existsSync} from 'node:fs'
import {join} from 'node:path'
import {tmpdir} from 'node:os'
import {findExecutables} from './exe-games.mjs'
import {nativeGames,refreshExports,startNativeGame} from './native-wall.mjs'

// Compile a disposable Windows game. Its self-test drives one round offscreen
// without stealing the desktop's input, then reports the score in the game cwd.
async function compile(root){
 const code=join(root,'OrbitRun.cs'),exe=join(root,'Orbit Run.exe')
 await writeFile(code,`using System;
using System.Drawing;
using System.IO;
class OrbitRun {
 static int Main(string[] args) {
  if(args.Length!=0 || Environment.GetEnvironmentVariable("OFFICE_TEST_SECRET")!=null) return 2;
  using(var surface=new Bitmap(320,180))
  using(var g=Graphics.FromImage(surface)) {
   int x=0, score=0;
   for(int tick=0;tick<20;tick++){
    g.Clear(Color.Black);
    g.FillEllipse(Brushes.Gold,150,70,20,20);
    x+=10;
    if(surface.GetPixel(x,80).R>200) score++;
    g.FillRectangle(Brushes.Blue,x,80,8,8);
    System.Threading.Thread.Sleep(35);
   }
   File.WriteAllText("score.txt",score.ToString());
   return score>0?0:1;
  }
 }
}`)
 const csc=join(process.env.SystemRoot,'Microsoft.NET','Framework64','v4.0.30319','csc.exe')
 execFileSync(csc,['/nologo','/target:winexe','/r:System.Drawing.dll','/out:'+exe,code],{windowsHide:true})
 return exe
}

export async function checkExports(){
 const root=await mkdtemp(join(tmpdir(),'wall-exe-'))
 try{
  const source=await compile(root)
  const cwd=join(root,'Game Studio'),project={key:'example',cwd,name:'Game Studio'}
  const dir=join(cwd,'build','Windows')
  await mkdir(dir,{recursive:true})
  const game=join(dir,'Orbit Run.exe')
  await copyFile(source,game)
  for(const helper of ['UnityCrashHandler64.exe','setup.exe','Orbit Run.console.exe'])await copyFile(source,join(dir,helper))
  await symlink(root,join(cwd,'dist'),'junction')
  await writeFile(join(cwd,'build','demo.txt'),'ignore')
  assert.deepEqual(findExecutables(project).map(g=>g.entry),['build/Windows/Orbit Run.exe'])
  assert.equal(findExecutables(project,{publishedOnly:true}).length,0)
  await copyFile(source,join(dir,'Mystery.exe'))
  assert.equal(findExecutables(project).length,0)
  const file=join(dir,'game.json')
  for(const exe of ['../../../Orbit Run.exe','setup.exe',source,'/Orbit Run.exe']){
   await writeFile(file,JSON.stringify({exe}))
   assert.equal(findExecutables(project).length,0)
  }
  await writeFile(file,JSON.stringify({exe:'Orbit Run.exe',args:['anything']}))
  assert.equal(findExecutables(project).length,0)
  await writeFile(file,JSON.stringify({exe:'Orbit Run.exe',title:'Starlight'}))
  const scan=()=>{refreshExports(new Map([[project.key,project]]));return nativeGames().find(g=>g.projectKey===project.key)}
  const old=scan()
  assert.equal(old.title,'Starlight')
  assert.equal(scan().ticket,old.ticket)
  await rename(game,game+'.old')
  await copyFile(source,game)
  assert.notEqual(scan().ticket,old.ticket)
  assert.equal(startNativeGame(old.ticket),undefined)
  await writeFile(game,'not an executable')
  assert.equal(scan(),undefined)
  console.log('PASS discovery, nested exports, helper filtering, ambiguous entry, manifest, unsafe paths, invalid PE and stale launch')
 }finally{await rm(root,{recursive:true,force:true})}
}

export async function checkDesktopGame(p,root,project,buttons){
 const source=await compile(root)
 const dir=join(project,'play','Arcade')
 await mkdir(dir,{recursive:true})
 const exe=join(dir,'Orbit Run.exe')
 await copyFile(source,exe)
 const wall=buttons.filter({hasText:'Orbit Run'})
 await wall.waitFor()
 await rm(join(root,'sessions','second.jsonl'))
 await p.waitForFunction(async()=>{
  const status=await (await fetch('/activity')).json()
  return !status.agents.some(a=>a.project.name==='Rocket')
 },null,{polling:700})
 const delivered=await p.evaluate(()=>fetch('/build').then(r=>r.json()))
 assert(delivered.games.some(g=>g.native&&g.name==='Rocket'))
 await wall.click()
 await p.waitForFunction(()=>document.querySelector('#prompt').textContent.includes('EXE'))
 await p.keyboard.press('e')
 await p.waitForSelector('#confirmNative:visible')
 assert.match(await p.locator('#nativeSource').innerText(),/play\/Arcade\/Orbit Run.exe/)
 const score=join(dir,'score.txt')
 assert.equal(existsSync(score),false)
 await p.click('#leaveNative')
 assert.equal((await p.evaluate(()=>fetch('/native-status').then(r=>r.json()))).phase,'idle')
 await p.keyboard.press('e')
 await p.click('#confirmNative')
 await p.waitForSelector('#nativeGame[open]',{state:'detached'})
 assert.equal((await p.evaluate(()=>fetch('/native-status').then(r=>r.json()))).phase,'done')
 assert(Number(await readFile(score,'utf8'))>0)
 await p.keyboard.press('m')
 await wall.waitFor()
 await rm(exe)
 await wall.waitFor({state:'detached'})
 console.log('PASS auto-published Windows game after session exit, consent, cancellation, real game score, return and removal')
}
