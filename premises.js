import * as T from '/three.module.js'

// The scene is shared by all floors. Only the selected roster and furnishing layout are mounted.
export function premises({renderer,scene,staff,cam,limits,box,oval,oakFloor,roomPaint,wall,bounce,ceilingLights,board,seats,doors,enter,updateSigns,free,checkTrip}){
 const load=(k,fallback)=>{try{return JSON.parse(localStorage.getItem(k))??fallback}catch{return fallback}}
 const floorIDs=load('office-levels',[])
 let current={key:'',num:68,name:'总部'},flight=null
 function floors(projects,leaders=[]){
  projects=[...projects,...leaders]
  for(const p of projects)if(!floorIDs.includes(p.key))floorIDs.push(p.key)
  localStorage.setItem('office-levels',JSON.stringify(floorIDs))
  return [{key:'',num:68,name:'总部'},...projects.map(p=>({...p,num:69+floorIDs.indexOf(p.key)}))]
 }
 function travel(f){
  if(flight||!checkTrip()||staff.exits.length)throw Error('请先结束会议、离职或设施互动。')
  flight=f
  enter()
  const curtain=document.getElementById('liftTrip')
  curtain.textContent=current.num+'F　 →　'+f.num+'F　'+f.name
  curtain.showModal()
  curtain.oncancel=e=>e.preventDefault()
  for(const d of doors)d.open=false
  setTimeout(()=>{
   current=f
   suite.visible=!!f.owner
   for(const {rect,w,d} of walls){
    rect[2]=suite.visible?w:0;rect[3]=suite.visible?d:0
   }
   board.scope(f.project||f.key,f.owner)
   install()
   updateSigns(f)
   curtain.textContent='到达　'+f.num+'F　'+f.name
   for(const d of doors)d.open=true
   setTimeout(()=>{flight=null;curtain.close()},600)
  },780)
 }
 // Physical pieces have the same collision rectangles on the map and in the navigation grid.
 const suite=new T.Group(),walls=[]
 suite.visible=false;scene.add(suite)
 const glass=new T.MeshStandardMaterial({color:0x80b3b4,opacity:.19,transparent:true,depthWrite:false})
 for(const [x,z,w,d] of [[-1.18,-1.3,.026,3.2],[1.18,-1.3,.026,3.2],[0,-2.9,2.36,.026],[-.995,.3,.37,.026],[.995,.3,.37,.026]]){
  const rect=[x,z,0,0,2.74]
  limits.push(rect);walls.push({rect,w:w/2+.24,d:d/2+.24})
  box(x,1.37,z,w,2.74,d,glass,0,suite)
  for(const h of [.05,1.01,2.7])box(x,h,z,w+.012,h===1.01?.014:.08,d+.012,h===1.01?0xc7ac78:0x253638,0,suite)
  for(const s of [-.5,.5])box(x+w*s,1.37,z+d*s,.036,2.74,.036,0x253638,0,suite)
 }
 box(0,2.69,.3,1.65,.1,.054,0x253638,0,suite)
 box(0,1.607,-2.507,1.27,.413,.05,0x162424,.014,suite)
 const canvas=document.createElement('canvas')
 canvas.width=1200;canvas.height=364
 const map=new T.CanvasTexture(canvas);map.colorSpace=T.SRGBColorSpace
 const display=new T.Mesh(new T.PlaneGeometry(1.236,.383),new T.MeshBasicMaterial({map}))
 display.position.set(0,1.607,-2.48);suite.add(display)
 let signature=''
 function dashboard(t,name){
  if(!suite.visible||current.owner!==t.id)return
  const team=board.all().filter(x=>x.project.key===t.project.key)
  const stamp=[name,t.project.key,t.status,t.round,team.length,team.filter(x=>x.busy).length,t.current].join('|')
  if(stamp===signature)return
  signature=stamp
  const g=canvas.getContext('2d')
  g.fillStyle='#142424';g.fillRect(0,0,1200,364)
  g.fillStyle='#e3c89e';g.font='bold 39px Manrope, Microsoft YaHei';g.fillText('主管   /   '+name+'      ·      '+t.project.name,48,73,1104)
  g.fillStyle='#f7f4ed';g.font='62px Microsoft YaHei';g.fillText(team.filter(x=>x.busy).length+' / '+team.length+' 工作中      '+t.status,48,187,1104)
  g.fillStyle='#95cebd';g.font='36px Microsoft YaHei';g.fillText(t.current||t.provider,48,302,1104)
  map.needsUpdate=true
 }
 const stock=[]
 function piece(name,x,z,w,d,h){
  const obj=new T.Group();scene.add(obj)
  const rect=[0,0,0,0,h]
  limits.push(rect)
  stock.push({name,obj,rect,home:{x,z,turn:0},w,d})
  return obj
 }
 const bench=piece('双人软凳',-9,-7.2,1.57,.68,.48)
 box(0,.158,0,1.48,.24,.57,0x72563e,.048,bench)
 box(0,.318,0,1.57,.27,.68,0xc7ad8f,.095,bench)
 box(0,.454,0,1.56,.016,.67,0xd6bea5,.007,bench)
 const tea=piece('胡桃木茶几',-7.7,-7,.91,.62,.46)
 for(const s of [-1,1])box(.31*s,.208,0,.095,.4,.44,0x705541,.03,tea)
 box(0,.427,0,.91,.067,.62,0x9c7759,.028,tea)
 for(let i=0;i<3;i++)box(.17,.48+i*.03,.03,.246,.027,.19,[0xa55c3f,0xe9e2cf,0x465552][i],.003,tea).rotation.y=.18*i
 const pot=piece('阔叶绿植',8,-7.2,.64,.64,1.25)
 box(0,.267,0,.53,.53,.53,0x989482,.045,pot)
 box(0,.537,0,.46,.022,.46,0x392e22,.008,pot)
 for(let i=0;i<15;i++){
  const a=i*2.4,r=.12+.05*Math.cos(i)
  const leaf=oval(Math.sin(a)*r,.8+.076*Math.sin(i),Math.cos(a)*r,.078,.38+.065*Math.cos(i),.037,i%2?0x426547:0x2f5039,pot)
  leaf.rotation.order='YXZ';leaf.rotation.set(.4+.25*Math.sin(i),a,0)
 }
 const lamp=piece('落地灯',10,-7.2,.57,.57,1.75)
 oval(0,.04,0,.239,.038,.239,0x3e3c38,lamp)
 box(0,.8,0,.032,1.52,.032,0xb39665,.008,lamp)
 box(0,1.48,0,.47,.4,.47,'#fff3d9',.085,lamp)
 const palettes={'地板':[['0','自然橡木'],['1','烟熏胡桃'],['2','浅白橡木']],'墙面':[['0','象牙白'],['1','鼠尾草绿'],['2','雾蓝灰']],'灯光':[['0','中性'],['1','暖光'],['2','日光']]}
 let layout
 const storage=()=>'office-decor:'+current.key
 function apply(){
  oakFloor.color.set([0xf2e6d5,0x996e54,0xfffafa][layout['地板']])
  roomPaint.color.set([0xeae9e3,0xb3c6b4,0xb0c4d5][layout['墙面']])
  wall.color.set([0xffffff,0xacc99c,0xc3d1f2][layout['墙面']])
  bounce.color.set([0xfff6eb,0xffca91,0xdbeaff][layout['灯光']])
  for(const l of ceilingLights)l.color.set([0xffedd7,0xffc18a,0xe1eeff][layout['灯光']])
  for(const [i,p] of stock.entries()){
   const v=layout.items[i]
   p.obj.visible=!!v
   p.rect[2]=p.rect[3]=0
   if(!v)continue
   p.obj.position.set(v.x,0,v.z);p.obj.rotation.y=v.turn*Math.PI/2
   const [w,d]=v.turn%2?[p.d,p.w]:[p.w,p.d]
   p.rect.splice(0,4,v.x,v.z,w/2+.24,d/2+.24)
  }
  staff.rebuild()
  renderer.shadowMap.needsUpdate=true
 }
 function allowed(i,v){
  const {x,z,turn}=v,p=stock[i],w=(turn%2?p.d:p.w)/2,d=(turn%2?p.w:p.d)/2
  if(!Number.isFinite(x+z+turn)||!free(x,z,true)||Math.abs(x)+w>24||z-d< -20.5||z+d>12.3)return false
  if(z>1.2&&z<5&&x>12.6&&x<16.6||Math.abs(z+7.5)<.83||Math.abs(z-.13)<.7)return false
  if([cam.position,...seats().map(s=>s.actor.position)].some(q=>Math.abs(q.x-x)<w+.43&&Math.abs(q.z-z)<d+.43))return false
  return !limits.some(r=>r!==p.rect&&r[2]&&r[3]&&Math.abs(r[0]-x)<r[2]+w&&Math.abs(r[1]-z)<r[3]+d)
 }
 function install(reset=false){
  const saved=!reset&&load(storage(),null)
  layout={'地板':String((current.num-68)%3),'墙面':String((current.num-68)%3),'灯光':'0',...saved,items:[]}
  for(const p of stock)p.rect[2]=p.rect[3]=0
  for(const [i,p] of stock.entries()){
   const first=saved?.items?.[i]||{...p.home,z:p.home.z+((current.num-68)%3-1)*.55}
   let v=first
   for(let j=0;j<250&&!allowed(i,v);j++){
    v={x:p.home.x+((j%11)-5)*.75,z:-9+Math.floor(j/11)*.55,turn:0}
   }
   layout.items.push(allowed(i,v)?v:null)
   if(layout.items[i])p.rect.splice(0,4,v.x,v.z,p.w/2+.24,p.d/2+.24)
  }
  apply()
 }
 function decorate(map,note){
  const g=map.getContext('2d'),scale=map.width/50
  const items=stock.map((p,i)=>[String(i),p.name]),undo=[]
  let selected=0,drag=false
  function draw(ghost){
   g.setTransform(1,0,0,1,0,0);g.fillStyle='#e9e5dc';g.fillRect(0,0,map.width,map.height)
   g.save();g.scale(scale,scale);g.translate(25,21)
   g.fillStyle='#d4cfc5'
   for(const [x,z,w,d] of limits)if(w&&d)g.fillRect(x-w,z-d,w*2,d*2)
   g.fillStyle='#746c5d';g.font='.74px sans-serif'
   for(const [text,x,z] of [['中庭',-1,-7.3],['电梯',13.6,4],['老板办公室',17,-18],['休息区',-6,8]])g.fillText(text,x,z)
   for(const t of seats()){
    const p=t.actor.position
    g.fillStyle='#3b756c';g.fillRect(p.x-.22,p.z-.22,.44,.44)
   }
   layout.items.forEach((v,i)=>{
    if(!v)return
    g.fillStyle=selected===i?'#b14a26':'#303333';g.beginPath();g.arc(v.x,v.z,.61,0,Math.PI*2);g.fill()
    g.fillStyle='#fff';g.fillText(String(i+1),v.x-.2,v.z+.25)
   })
   if(ghost){
    g.fillStyle=valid(ghost)?'#378967aa':'#bd4332aa'
    g.fillRect(ghost.x-.55,ghost.z-.55,1.1,1.1)
   }
   g.restore()
  }
  function valid(v){
   const r=stock[selected].rect,[,,w,d]=r
   r[2]=r[3]=0
   const ok=allowed(selected,v)
   r[2]=w;r[3]=d
   return ok
  }
  function save(){localStorage.setItem(storage(),JSON.stringify(layout));apply();draw()}
  function push(){undo.push(structuredClone(layout));if(undo.length>18)undo.shift()}
  function move(v){
   if(!valid(v)){note('这里与家具、人物或主通道冲突。');draw();return}
   push();layout.items[selected]=v;save();note('已保存 '+current.num+'F · '+stock[selected].name)
  }
  function position(e){
   const b=map.getBoundingClientRect()
   return {x:Math.round(((e.clientX-b.left)*50/b.width-25)*4)/4,z:Math.round(((e.clientY-b.top)/b.height*map.height/scale-21)*4)/4,turn:layout.items[selected]?.turn||0}
  }
  map.onpointerdown=e=>{
   const {x,z}=position(e)
   const i=layout.items.findIndex(v=>v&&Math.hypot(v.x-x,v.z-z)<.66)
   if(i>=0){selected=i;api.onSelect(String(i))}
   drag=true;map.setPointerCapture(e.pointerId);draw()
  }
  map.onpointermove=e=>{if(drag)draw(position(e))}
  map.onpointerup=e=>{if(drag)move(position(e));drag=false}
  map.onpointercancel=()=>{drag=false;draw()}
  const api={items,palettes,selected:title=>layout[title],select(i){selected=+i;draw()},
   rotate(i){selected=+i;const v=layout.items[i];if(v)move({...v,turn:(v.turn+1)%4})},
   theme(title,value){push();layout[title]=value;save()},
   undo(){if(undo.length){layout=undo.pop();save()}},
   reset(){push();install(true);save()},close(){}}
  draw();return api
 }
 let capture
 function camera(feeds){
  const w=416,h=234,view=new T.PerspectiveCamera(54,w/h,.09,92)
  const target=new T.WebGLRenderTarget(w,h);target.texture.colorSpace=T.SRGBColorSpace
  const bytes=new Uint8Array(w*h*4),frame=new ImageData(w,h)
  const views=[[-9,3.12,-7.5,2,1,-7.5],[.82,3,-8,0,1.15,-13],[-2,3,.51,1,.96,-3],[16,3,-15,20,1.07,-18]]
  let last=-Infinity,index=0
  capture=ms=>{
   if(ms-last<210||document.hidden)return
   last=ms
   const {screen,tag,menu}=feeds[index++%feeds.length]
   const person=seats().find(s=>s.id===menu.value)
   const t=person&&board.get(person.id)
   if(t){
    const p=person.actor.position
    const dir=person.d?.reverse?-1:1
    view.position.set(p.x+1.34*dir,2.16,p.z+1.66*dir)
    view.lookAt(p.x,1+p.y*.75,p.z)
   }else{
    const [x,y,z,a,b,c]=views[menu.selectedIndex]||views[0]
    view.position.set(x,y,z);view.lookAt(a,b,c)
   }
   const restore=renderer.getRenderTarget(),visible=[]
   try{
    for(const s of seats()){
     if(!s.actor.visible&&!s.m?.hidden){visible.push(s.actor);s.actor.visible=true}
    }
    renderer.setRenderTarget(target);renderer.render(scene,view)
    renderer.readRenderTargetPixels(target,0,0,w,h,bytes)
   }finally{
    renderer.setRenderTarget(restore)
    for(const actor of visible)actor.visible=false
   }
   for(let y=0;y<h;y++)frame.data.set(bytes.subarray((h-y-1)*w*4,(h-y)*w*4),y*w*4)
   screen.getContext('2d').putImageData(frame,0,0)
   tag.textContent=current.num+'F　'+(t?t.status+'　':'')+new Date().toLocaleTimeString()
  }
  return ()=>{capture=null;target.dispose()}
 }
 install()
 return {floors,travel,dashboard,floor:()=>current.key,camera,update:ms=>capture?.(ms),decorate,layout:()=>layout}
}
