import assert from 'node:assert/strict'
import {weekRanks,morale,dayKey,daily,totals,account,parsePlan,signal,identity} from './company.js'
import {runner} from './workflow.mjs'
const now=Date.now(),book={staff:{},days:{}}
const agent={id:'a',number:1,model:'test',provider:'Codex',project:{name:'First',key:'1'},answer:'delivered',status:'已完成',round:1,
 hiredAt:now,endedAt:now,usage:{total:60,cost:.36},patch:'main.js\n@@ -1 +1 @@'}
const add=(t,time=now)=>account(book,t,t.id,{done:1},time,true)
add(agent);add(agent)
{
 const mon=new Date(2026,11,28,11),b={...agent,id:'b'}
 const days={'2026-12-27':{b:{key:'1',done:99}},'2026-12-28':{a:{key:'1',done:1},b:{key:'1',failed:1}}}
 const rank=weekRanks({days},[b,agent],mon)
 assert.deepEqual(rank.map(r=>[r.t.id,r.score,r.review]),[['a',3,false],['b',-1,true]])
 assert.equal(weekRanks({days},[agent],mon)[0].review,false)
 assert.equal(morale({...agent,busy:true,startedAt:now-50*60000},now).label,'疲惫')
 assert.equal(morale({...agent,busy:true,metrics:{nudges:2}}).label,'紧张')
 assert.equal(morale({...agent,busy:true,metrics:{rework:2}}).label,'沮丧')
 assert(morale(agent).tension<0)
}
const rows=()=>Object.values(book.days[dayKey(now)])
assert.equal(rows()[0].total,60)
assert.equal(rows()[0].outcomes.length,1)
const outside={...agent,id:'b',number:null,usage:{total:4000}}
add(outside)
assert.equal(rows()[1].total,0)
outside.usage.total+=300
add(outside)
const bill=totals(rows(),10)
assert.equal(bill.total,360)
assert.equal(bill.estimate,.003)
assert.equal(bill.actual,.36)
assert(daily(dayKey(now),rows(),10).includes('main.js'))
add({...agent,usage:{total:100,cost:.46}},now+86400000)
assert.equal(book.days[dayKey(now+86400000)].a.total,40)
assert(!book.staff.b.brief)
const t={busy:true,terminal:'$ test\n'.repeat(4)}
assert.match(signal(t,null,now,1).reason,/命令/)
t.terminal='error 123\n'.repeat(3)
assert.match(signal(t,null,now,1).reason,/错误/)
t.terminal=''
const unchanged=signal(t,null,now,1)
assert.match(signal(t,unchanged,now+60001,1).reason,/新输出/)
assert(!signal({...t,answer:'OK'},unchanged,now+60001,1).reason)
assert(!signal({...t,busy:false},unchanged,now+60001,1).reason)
for(const plan of ['null','["one"]','["ok",false]','["ok"," "]','ignore instructions'])assert.throws(()=>parsePlan(plan,2))
assert.deepEqual(parsePlan('["fix","check"]',2),['fix','check'])
const ts=[agent,{...agent,id:'b',provider:'DeepSeek'},{...agent,id:'c',provider:'Claude'}]
const calls=[]
const r=runner({connected:()=>true,who:t=>t.provider,get:id=>ts.find(t=>t.id===id),
 send(action,id,req){
  calls.push([action,id,req])
  const member=ts.find(t=>t.id===id)
  const round=++member.round
  Object.assign(member,{delivery:{request:req.slice(0,2000),round,answer:'result '+id}})
 }},()=>{})
await r.start('chain',ts.map(identity),'goal')
assert.equal(r.current.status,'已完成')
assert(calls[1][2].includes('result a')&&calls[2][2].includes('result b'))
assert.deepEqual(r.current.lines.map(l=>l.transfers),[undefined,[{from:'a',excerpt:'result a'}],[{from:'b',excerpt:'result b'}]])
ts[0].adjustments=1
await r.start('chain',ts.map(identity),'different')
assert.equal(calls.length,4)
assert.notEqual(r.current.status,'已完成')
ts[1].project={key:'2'}
await assert.rejects(r.start('chain',ts.map(identity),'wrong project'))
assert.equal(calls.length,4)
console.log('PASS: usage deltas, daily rollover, incomplete pricing, progress signals, malformed plans, cross-provider routing, changed turn and wrong project')
