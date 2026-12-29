// Snapshot design and preferences only. Never persist a task, command or pairing token here.
const fixed=new Set(['officeMusic','officeSky','officeAmbience','officeBlinds','officeQuality','officeFrameRate',
 'staffBadgeMode','officeFPS','officeDeskStyles','office-levels','officeTour'])
const accepted=k=>fixed.has(k)||k.startsWith('office-decor:')||k.startsWith('office-staff:')
const record=v=>v&&typeof v==='object'&&!Array.isArray(v)
const safeText=v=>typeof v==='string'&&v.length<=200
const company='office-company-v1',slots='office-design-saves-v1'
function check(save){
 if(save?.schema!==1||!record(save.settings)||!record(save.prefs)||!safeText(save.name))throw Error('无法读取此办公室存档')
 for(const [k,v] of Object.entries(save.settings)){
  if(!accepted(k)||k.length>240||typeof v!=='string'||v.length>250000)throw Error('不支持的设置')
  if(k==='office-levels'){
   const ids=JSON.parse(v)
   if(!Array.isArray(ids)||!ids.every(safeText))throw Error('楼层数据无效')
  }else if(k==='officeDeskStyles'||k.startsWith('office-staff:')){
   const pairs=JSON.parse(v)
   if(!record(pairs)||!Object.values(pairs).every(safeText))throw Error('员工设置无效')
  }else if(k.startsWith('office-decor:')){
   const room=JSON.parse(v)
   if(!record(room)||!['墙面','灯光','地板'].every(key=>['0','1','2'].includes(String(room[key])))||
    !Array.isArray(room.items)||!room.items.every(p=>p===null||record(p)&&[p.x,p.z].every(Number.isFinite)&&Number.isInteger(p.turn)&&p.turn>=0&&p.turn<4))
    throw Error('家具数据无效')
  }else if(v.length>120)throw Error('偏好设置无效')
 }
 if(Object.keys(save.prefs).some(k=>!['minutes','rate','tokens','usd'].includes(k)||!Number.isFinite(save.prefs[k])||save.prefs[k]<0))throw Error('管理偏好无效')
 return save
}
function snapshot(name){
 const settings=Object.fromEntries(Object.keys(localStorage).filter(accepted).map(k=>[k,localStorage.getItem(k)]))
 const prefs=JSON.parse(localStorage.getItem(company)||'{}').prefs||{}
 return check({schema:1,name:name.trim().slice(0,36)||'办公室',at:Date.now(),settings,
  prefs:Object.fromEntries(Object.entries(prefs).filter(([k])=>['minutes','rate','tokens','usd'].includes(k)))})
}
function list(){return JSON.parse(localStorage.getItem(slots)||'[]')}
export function saveDesign(name){
 const saves=list()
 const newest=snapshot(name)
 const out=[newest,...saves.filter(s=>s.name!==newest.name)]
 if(out.length>12)throw Error('已达到 12 份存档上限，请删除旧档')
 localStorage.setItem(slots,JSON.stringify(out))
}
function restore(save){
 check(save)
 const old=snapshot('当前')
 const book=JSON.parse(localStorage.getItem(company)||'{}')
 function write({settings,prefs}){
  for(const key of Object.keys(localStorage).filter(accepted))if(!Object.hasOwn(settings,key))localStorage.removeItem(key)
  for(const [key,v] of Object.entries(settings))localStorage.setItem(key,v)
  if(Object.keys(prefs).length||book.prefs){
   const previous={...book.prefs}
   for(const key of ['minutes','rate','tokens','usd'])delete previous[key]
   localStorage.setItem(company,JSON.stringify({...book,prefs:{...previous,minutes:10,...prefs}}))
  }
 }
 try{write(save)}catch(e){write(old);throw e}
 location.reload()
}
export function designs({node,button,body,run,group}){
 const input=node('input');input.maxLength=36;input.placeholder='存档名称'
 const file=node('input');file.type='file';file.accept='.json';file.hidden=true
 const load=save=>{if(confirm('恢复「'+save.name+'」并重新加载当前页面？未保存的布局更改将丢失。'))restore(save)}
 file.onchange=()=>run(async()=>{
  const f=file.files[0];file.value=''
  if(!f)return
  if(f.size>1000000)throw Error('导入文件过大')
  load(check(JSON.parse(await f.text())))
 })
 function download(s){
  const a=node('a');a.href=URL.createObjectURL(new Blob([JSON.stringify(s)],{type:'application/json'}))
  a.download=s.name+'.json';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),5000)
 }
 function draw(){
  body.replaceChildren(node('h3','办公室存档'),node('p','按楼层保留装修、家具坐标和朝向、工位样式、员工造型与偏好。员工按会话 ID 匹配，不恢复进程或聊天记录。'),
   group(input,button('保存当前',()=>{
    const name=input.value.trim()||new Date().toLocaleString()
    if(list().some(s=>s.name===name)&&!confirm('覆盖同名存档？'))return
    saveDesign(name);input.value='';draw()
   }),button('导入',()=>file.click()),file))
  for(const [i,s] of list().entries())body.append(group(node('strong',s.name),node('small',new Date(s.at).toLocaleString()),
   button('恢复',()=>load(s)),button('导出',()=>download(s)),button('删除',()=>{
    if(!confirm('删除「'+s.name+'」？'))return
    localStorage.setItem(slots,JSON.stringify(list().filter((_,n)=>n!==i)));draw()
   })))
  body.append(node('p','最多 12 份，保存在当前浏览器。更换电脑、浏览器或端口前请导出 JSON。'))
 }
 draw()
}
