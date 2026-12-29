import assert from 'node:assert/strict'
import {frameGovernor,framePacer,hiddenByWall} from './performance.js'

for(const hz of [60,90,120,144,165,240]){
 for(const [mode,active,idle] of [['balanced',60,30],['quiet',30,20],['native',hz,hz]]){
  const p=framePacer()
  p.reset(0)
  function count(start,focused=true,playing=false,reading=false){
   let n=0
   for(let i=0;i<hz*3;i++)if(p.due(start+i*1000/hz,mode,focused,playing,reading))n++
   return n
  }
  assert.equal(count(0),active*3)
  assert.equal(p.capped,mode==='quiet')
  assert.equal(count(12000),idle*3)
  assert.equal(count(16000,true,true),active*3)
  assert.equal(count(20000,false),60)
  assert.equal(count(24000,true,false,true),60)
  assert(p.due(30000,mode,true,false,false))
  p.wake(30001)
  assert(p.due(30001,mode,true,false,false))
 }
}
console.log('PASS: 60–240 Hz frame pacing, idle, input, focus and reading limits')
const controller=frameGovernor()
let now=10,quality=1
function run(fps,seconds,paused=false){
 for(let i=0;i<seconds*fps;i++){
  const next=controller.sample(now+=1000/fps,quality,paused)
  if(next)quality=next.level
 }
 return quality
}
assert.equal(run(25,3),1)
assert.equal(run(25,2),0)
assert.equal(run(60,17),0)
assert.equal(run(60,4),1)
assert.equal(run(60,22),2)
assert.equal(run(15,10,true),2)
assert.equal(run(12,2),2)
assert.equal(run(25,4),1)
const walls=[{axis:'x',across:'z',plane:1,mid:9,half:4}]
const eye={x:0,y:1.6,z:9}
assert(hiddenByWall(walls,eye,{x:5,z:9},.8,2.2))
assert(!hiddenByWall(walls,eye,{x:1.3,z:9},.8,2.2))
assert(!hiddenByWall(walls,eye,{x:2,z:1},.8,2.2))
assert(!hiddenByWall([],eye,{x:5,z:9},.8,2.2))
console.log('PASS: automatic quality, cooldown, suspended samples and conservative wall bounds')
