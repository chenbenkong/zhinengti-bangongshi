import {Reflector} from './Reflector.js'
import * as T from './three.module.js'

// The annex is beyond the headquarters camera's far plane. All four rooms
// share one continuous floor, so door openings use the same collision system.
export const annexX=-166
export const destinations=[
 ['项目会议室',annexX-10,1.88,Math.PI,-.08],
 ['董事会室',annexX,1.92,Math.PI,-.075],
 ['服务器机房',annexX+10,2,Math.PI,-.08],
 ['屋顶花园',annexX,-2.9,0,-.12]
]
export function district({scene,box,mesh,panel,shade,timberMat,stone,carpet,walnut,graphite,inox,brassTube,station,board}){
 const group=new T.Group()
 group.name='Sky terrace';group.position.x=annexX;scene.add(group)
 group.visible=false
 const walls=[],screens=[],racks=[]
 const part=(x,y,z,w,h,d,c,r=0)=>box(x,y,z,w,h,d,c,r,group)
 function solid(x,z,w,d,top=3.55){
  walls.push([x+annexX,z,w/2+.24,d/2+.24,top])
 }
 const glass=new T.MeshStandardMaterial({color:0x9db7c2,roughness:.17,envMap:brassTube,envMapIntensity:.58,metalness:.35,transparent:true,opacity:.18,depthWrite:false})
 const deck=walnut.clone();deck.envMap=brassTube;deck.envMapIntensity=.25
 const warm='#fff4dd',trim=0xba9661,ivory=0xe4e1d8,green=0x23453c,slate=0x2a3338
 const flat=new T.PlaneGeometry(1,1)
 function shadow(x,z,w,d,y=.009){
  const o=mesh(flat,shade,x,y,z,group);o.scale.set(w,d,1);o.rotation.x=-Math.PI/2
 }
 function sign(x,y,z,w,h,mat,flip=false){
  const o=mesh(flat,mat,x,y,z,group)
  o.scale.set(w,h,1);o.rotation.y=flip?Math.PI:0
  return o
 }
 function label(x,y,z,w,text,flip=false){
  const mat=panel(960,96,g=>{
   g.fillStyle='#202c2d';g.fillRect(0,0,960,96);g.fillStyle='#efdfbf'
   g.font='600 44px Manrope, Microsoft YaHei';g.textAlign='center';g.fillText(text,480,64,900)
  })
  mat.transparent=false
  sign(x,y,z,w,w*.1,mat,flip)
 }
 function glassWall(x,z,w,d,h=3.5){
  part(x,h/2,z,w,h,d,glass);solid(x,z,w,d,h)
  for(const y of [.042,h-.03,Math.min(1.04,h-.16)])part(x,y,z,w+.016,y>1&&y<1.1?.012:.058,d+.016,y>1&&y<1.1?trim:graphite)
  for(const s of [-1,1])part(x+s*w*.5,h/2,z+s*d*.5,.046,h,.046,graphite)
 }
 function monitor(x,z,size,mode,name){
  const mat=panel(1024,480,()=>{});mat.transparent=false
  part(x,1.89,z,size+.092,size*.469+.09,.102,graphite,.032)
  sign(x,1.89,z-.053,size,size*.469,mat,true)
  screens.push({mat,mode})
  station('annex',name,annexX+x,z-.32,2.34,null,{mode})
 }
 function chair(x,z,side){
  part(x,.442,z,.526,.135,.502,0x8a6b54,.065)
  part(x+side*.237,.777,z,.095,.664,.526,0x634735,.046).rotation.z=-side*.115
  part(x,.231,z,.06,.355,.06,inox)
  for(const k of [-1,1]){
   part(x,.083,z,.515,.045,.05,graphite).rotation.y=k*.76
   part(x,.662,z+k*.256,.331,.043,.04,graphite,.017)
   part(x+side*.122,.55,z+k*.256,.025,.222,.027,inox)
  }
  shadow(x,z,1.2,1)
 }
 function table(x,n){
  const len=n*.95+.35
  part(x,.77,5.65,1.72,.099,len,walnut,.049)
  part(x,.71,5.65,1.66,.025,len-.055,trim,.011)
  part(x,.825,5.65,.224,.015,len-.45,graphite,.007)
  for(const s of [-1,1]){
   part(x,.35,5.65+s*(len*.5-.52),1.04,.71,.28,graphite,.09)
   for(let i=0;i<n;i++){
    const z=5.65+(i-(n-1)*.5)*.95
    chair(x+s*1.215,z,s)
    part(x+s*.555,.829,z,.36,.016,.265,green,.007)
    part(x+s*.555,.839,z,.32,.006,.247,ivory)
    part(x+s*.56,.846,z+.061,.168,.008,.011,trim).rotation.y=s*.16
    part(x+s*.455,.897,z+.27,.062,.154,.062,0x39554e,.028)
    part(x+s*.455,.986,z+.27,.037,.03,.037,inox,.01)
   }
  }
  solid(x,5.65,3.13,len,1.18);shadow(x,5.65,4.38,len+1.6)
  for(const s of [-1,1])part(x,3.12,5.65+s*len*.39,.009,.76,.009,graphite)
  part(x,2.735,5.65,.123,.083,len,graphite,.022)
  part(x,2.689,5.65,.093,.016,len-.03,warm)
 }
 function rack(x,z,i){
  part(x,1.135,z,.866,2.24,1.01,graphite,.035)
  part(x,1.15,z-.515,.802,2.156,.03,0x101a20)
  for(const s of [-1,1])part(x+s*.377,1.16,z-.55,.028,2.11,.047,inox)
  for(let j=0;j<15;j++){
   const y=.208+j*.133
   part(x,y,z-.552,.68,.104,.045,slate,.008)
   for(let k=0;k<9;k++)part(x-.287+k*.055,y,z-.578,.043,.069,.012,0x101619)
   part(x+.26,y,z-.58,.069,.011,.008,j%6?'#80d8b0':'#ffc57a')
  }
  const lamp=new T.MeshBasicMaterial({color:0x79edbf})
  part(x,2.155,z-.575,.52,.019,.008,lamp)
  racks.push(lamp)
  part(x,1.12,z-.602,.712,2.04,.012,glass)
  label(x,2.035,z-.622,.62,'NY  /  '+String(i+1).padStart(2,'0'),true)
  solid(x,z,.88,1.24,2.26);shadow(x,z,1.85,2.06)
 }
 function tree(x,z,s){
  const oak=0x65513d
  const trunk=new T.CylinderGeometry(.042,.092,1.82,10)
  mesh(trunk,oak,x,1.22,z,group)
  const leaf=new T.SphereGeometry(1,6,4)
  for(let i=0;i<10;i++){
   const a=i*2.4,r=.34+.29*Math.sin(i*1.3),y=1.24+i*.133
   const v=new T.Vector3(Math.sin(a)*r,.66,Math.cos(a)*r)
   const b=mesh(trunk,oak,x+v.x*.5,y,z+v.z*.5,group)
   b.scale.set(.36,v.length()/1.82,.36);b.quaternion.setFromUnitVectors(new T.Vector3(0,1,0),v.normalize())
   for(let k=0;k<38;k++){
    const angle=k*2.4+i,f=.48*Math.sqrt(k/38)
    const l=mesh(leaf,[0x365c38,0x658047,0x889951,0x4f723e][(k+s)%4],x+r*Math.sin(a)+f*Math.cos(angle),y+.28+.21*Math.cos(k*.82),z+r*Math.cos(a)+f*Math.sin(angle),group)
    l.scale.set(.154,.033,.081);l.rotation.set(k*.76,angle,.28+.44*Math.sin(k))
   }
  }
 }
 function garden(){
  for(let i=0;i<76;i++)part(0,-.044,-2.52-i*.099,30,.088,.096,deck)
  for(let i=-4;i<=4;i++)glassWall(i*3.33,-10,3.33,.046,1.32)
  for(const s of [-1,1]){
   glassWall(15*s,-6.23,.04,7.54,1.32)
   for(const x of [3.9,10.8]){
    const u=s*x
    part(u,.29,-6,2.3,.577,3.88,slate,.091)
    part(u,.587,-6,2.18,.03,3.76,0x433324,.014)
    part(u,.104,-6,2.318,.021,3.9,warm)
    solid(u,-6,2.3,3.88,2.9)
    shadow(u,-6,4.85,6.76)
    tree(u,-6.75,1);tree(u,-5.1,2)
    const sprig=new T.SphereGeometry(1,7,5)
    for(let k=0;k<425;k++){
     const leaf=mesh(sprig,[0x426038,0x688344,0x8a9d55,0x4f683c][k%4],u+Math.cos(k*2.4)*.91,.688+.083*Math.sin(k),-7.65+3.32*(k%29)/28,group)
     leaf.scale.set(.05,.121+.082*Math.cos(k*.94),.013)
     leaf.rotation.set(Math.sin(k),k,.74*Math.cos(k*.5))
    }
    part(u-s*1.389,.436,-6,.517,.115,3.4,walnut,.049)
    for(const dz of [-1.39,1.39])part(u-s*1.389,.2,-6+dz,.392,.406,.075,graphite)
    solid(u-s*1.389,-6,.517,3.4,.52)
    if(x===3.9)station('rest','屋顶花园 · 坐下休息',annexX+u-s*1.39,-6,1.54,[annexX+u-s*1.39,1.33,-6,s*1.57,-.04],{seatHeight:.5})
   }
   for(let i=0;i<7;i++){
    const u=s*(1.32+i*2)
    part(u,.292,-9.54,.087,.58,.087,graphite,.016)
    part(u,.619,-9.54,.077,.091,.077,warm)
   }
  }
 }
 function library(x,s){
  const u=x+s*4.68
  solid(u,5.62,.47,6.69,2.9)
  part(u,.428,5.62,.452,.854,6.69,walnut,.019)
  part(u,.883,5.62,.48,.062,6.72,stone,.014)
  for(let k=0;k<11;k++)part(u-s*.227,.468,2.63+k*.598,.017,.72,.586,0x564438)
  for(const k of [-1,1]){
   const z=5.62+k*2.52
   part(u+s*.18,1.97,z,.074,2.15,1.63,green)
   for(let i=0;i<4;i++){
    const y=.97+i*.53
    part(u,y,z,.39,.042,1.64,walnut)
    part(u-s*.13,y-.025,z,.018,.012,1.55,warm)
    if(i===3)continue
    for(let j=0;j<13;j++){
     const h=.243+.105*Math.sin(i*2+j*.42)**2
     part(u,y+.019+h/2,z-.7+.064*j+(i%2)*.535,.24,h,.058,[0x364844,0xc5b192,0x9d6141,0x24292b,0xebe5da][(j*7+i)%5])
    }
   }
  }
  for(let j=0;j<3;j++){
   const z=4.49+j*1.13
   part(u+s*.177,1.97,z,.054,1.66,.985,graphite)
   part(u+s*.14,1.97,z,.032,1.581,.92,ivory)
   for(let i=0;i<12;i++){
    const h=.5+.47*Math.sin(j*.76+i*.21)
    part(u+s*.11,1.51+h*.5,z-.36+i*.066,.031,h,.05,j===1?green:0xae664a)
   }
  }
  shadow(u-s*.18,5.62,1.61,8.6)
 }
 function build(){
  const floor=timberMat.clone()
  for(const name of ['map','normalMap']){floor[name]=floor[name].clone();floor[name].repeat.set(8,1.5)}
  part(0,-.06,3.75,30,.12,12.5,floor)
  part(0,3.574,3.75,30,.15,12.5,ivory)
  part(0,.002,-.7,30,.004,3.54,stone)
  for(const s of [-1,1])glassWall(s*15,3.75,.05,12.5)
  for(const x of [-5,5]){
   part(x,1.75,5.54,.15,3.5,8.92,ivory);solid(x,5.54,.15,8.92)
  }
  const rug=carpet.clone()
  rug.map=carpet.map.clone();rug.map.repeat.set(2,2);rug.bumpMap=rug.map
  rug.color.set(0x9eaba9)
  for(const [i,x] of [-10,0,10].entries()){
   for(const s of [-1,1]){
    glassWall(x+2.97*s,1.1,4.03,.042)
    glassWall(x+3.062*s,-2.48,3.87,.042)
    part(x+3.49*s,3.484,5.4,.048,.03,8,warm)
   }
   part(x,3.112,1.1,2,.776,.076,graphite)
   label(x,3.04,1.044,2.59,['01   /   项目会议室','02   /   董事会室','03   /   服务器机房'][i],true)
   part(x,1.75,10,10,3.5,.2,i===2?slate:green);solid(x,10,10,.2)
   if(i<2){
    for(let j=-47;j<=47;j++)part(x+j*.104,1.75,9.86,.069,3.49,.092,walnut)
    library(x,1)
    if(i===1)library(x,-1)
    const length=i?5.77:4.24
    part(x,.003,5.65,5.52,.009,length,rug)
    for(const side of [-1,1]){
     part(x+side*2.69,.008,5.65,.015,.001,length-.12,trim)
     part(x,.008,5.65+side*(length*.5-.063),5.4,.001,.015,trim)
    }
    table(x,i?4:2)
   }else{
    part(x,.003,5.51,9.78,.008,8.8,0x4c5356)
    for(let k=-8;k<=8;k++)part(x+k*.581,.007,5.51,.012,.001,8.8,0x353c41)
    for(let k=0;k<15;k++)part(x,.007,1.48+k*.58,9.78,.001,.012,0x353c41)
    for(const s of [-1,1])part(x+s*1.38,.008,5.51,.032,.002,8.8,trim)
    for(const s of [-1,1])for(let k=0;k<3;k++)for(let l=0;l<2;l++)rack(x+s*(2.28+k*.92),4.36+l*3.55,racks.length)
    for(const s of [-1,1])part(x+s*2.8,3.14,5.44,.39,.132,8.52,graphite)
   }
   monitor(x,9.69,i===2?3.42:4.95,['meeting','finance','overview'][i],['安排项目会议','查看经营与预算','查看运行会话'][i])
   for(const s of [-1,1])part(x+s*3.81,1.78,9.75,.021,2.86,.028,warm)
   part(x,3.46,-.66,9.5,.048,.055,warm)
  }
  garden()
  // Batch the repeated foliage, rack faces and millwork, keeping live displays independent.
  const bins=new Map()
  for(const o of group.children){
   if(o.material.transparent)continue
   const k=o.geometry.uuid+o.material.uuid
   if(!bins.has(k))bins.set(k,[])
   bins.get(k).push(o)
  }
  for(const items of bins.values())if(items.length>=3){
   const batch=new T.InstancedMesh(items[0].geometry,items[0].material,items.length)
   for(const [i,o] of items.entries()){
    o.updateMatrix();batch.setMatrixAt(i,o.matrix);o.removeFromParent()
   }
   group.add(batch)
  }
 }
 let last='',next=0
 function updateScreens(){
  const tasks=board.all(),running=tasks.filter(t=>t.busy),projects=board.projects()
  const data=[projects.length,running.length,tasks.length,board.jobs().filter(j=>j.running).length]
  const stamp=JSON.stringify([data,board.connected(),tasks.map(t=>[t.project.name,t.provider,t.status])])
  if(stamp===last)return
  last=stamp
  for(const [i,{mat}] of screens.entries()){
   const g=mat.map.image.getContext('2d')
   g.fillStyle=['#142f33','#292827','#152329'][i];g.fillRect(0,0,1024,480)
   const text=(str,x,y,size,color='#f3efe7',w=904)=>{
    g.fillStyle=color;g.font='500 '+size+'px Manrope, Microsoft YaHei';g.fillText(str,x,y,w)
   }
   text(['项目会议','董事会  /  经营简报','机房  /  会话负载'][i],54,78,44)
   text(board.connected()?'ONLINE':'OFFLINE',822,75,23,'#96cfb2')
   for(const [k,n] of data.entries()){
    const x=54+246*k
    text(['项目','工作中','会话总数','协作流程'][k],x,161,26,'#ceb998')
    text(String(n),x,249,75)
   }
   const rows=i===2?running:tasks
   if(!rows.length)text(i===2?'当前没有运行中的会话':'等待接入真实会话',54,332,30)
   for(const [j,t] of rows.slice(0,2).entries()){
    text(t.project.name,54,324+j*51,30,'#f4eee5',567)
    text(t.provider+'    '+t.status,673,324+j*51,26,'#b2d2c6',295)
   }
   text('E     '+['安排项目会议','查看经营与预算','查看运行会话'][i],54,445,25,'#e8cda2')
   mat.map.needsUpdate=true
  }
 }
 function prepare(){if(!screens.length)build()}
 function tick(t,view,level,rain){
  group.visible=view.position.x< -100
  if(!group.visible)return
  prepare()
  deck.roughness=.59-.4*rain
  if(t>next){
   next=t+.65;updateScreens()
   statusColor.set(!board.connected()?0xe49174:board.all().some(t=>t.busy)?0x72eec7:0x8396a7)
  }
  for(const [i,m] of racks.entries())m.color.setScalar(.7+.25*Math.sin(t*6.4+i*8)).multiply(statusColor)
  reflection.visible=level>0&&Math.abs(view.position.x-annexX)<5.1&&view.position.z>1.08
 }
 const statusColor=new T.Color(0x72eec7)
 const reflection=new Reflector(new T.PlaneGeometry(1.63,4.06),{color:0x9c9386,textureWidth:512,textureHeight:288,clipBias:.003,multisample:0})
 reflection.position.set(0,.821,5.65);reflection.rotation.x=-Math.PI/2
 reflection.material.transparent=true;reflection.material.opacity=.15
 reflection.material.fragmentShader=reflection.material.fragmentShader.replace(/gl_FragColor = vec4\( blendOverlay[^;]+;/,'$&\n gl_FragColor.a = .15;')
 reflection.visible=false;group.add(reflection)
 return {prepare,tick,walls,free(x,z){
  prepare()
  return Math.abs(x-annexX)<14.65&&Math.abs(z)<9.65&&!walls.some(([a,b,w,d])=>Math.abs(x-a)<w&&Math.abs(z-b)<d)
 }}
}

// A cross street below the north facade. Only update the vehicle instances
// near a window. Lane offsets remain tied to the street as the observer moves.
export function avenue({scene,box,panel}){
 const street=new T.Group()
 street.name='Midtown / traffic';scene.add(street)
 const part=(x,y,z,w,h,d,c)=>box(x,y,z,w,h,d,c,0,street)
 part(0,-.38,0,154,.72,11.5,0x444750)
 for(const s of [-1,1]){
  part(0,.03,s*5,151,.15,1.56,0x8a8683)
  part(0,.01,s*.076,151,.012,.051,0xe5ae4d)
 }
 const facade=panel(768,1024,g=>{
  for(let j=0;j<16;j++)for(let i=0;i<12;i++){
   const n=Math.sin(i*2.8+j*44.09)*.5+.5
   g.fillStyle=j%4?'#726e69':'#85827d';g.fillRect(i*64,j*64,64,64)
   g.fillStyle='#262b30';g.fillRect(i*64+6,j*64+7,52,47)
   g.fillStyle=n>.97?'#cba77a':n>.75?'#536274':'#404c58'
   g.fillRect(i*64+8,j*64+12,48,40)
   g.fillStyle='#31373c';g.fillRect(i*64+30,j*64+7,4,46)
   g.fillStyle='#99938b';g.fillRect(i*64+4,j*64+54,56,4)
  }
 })
 facade.transparent=false
 for(let i=-5;i<=5;i++){
  const x=i*16,h=13+6*Math.cos(i*6.81)+3*Math.sin(i*3)
  part(x,h*.5,-13.71,15.75,h,15.79,facade)
  part(x,h,-13.71,15.84,.49,15.82,0x615f5d)
  part(x,h+.26,-13.71,15.25,.15,15.23,0x414249)
  part(x+2,h+1.43,-16,6.62,2.24,4.18,0x817d7b)
  for(let k=0;k<3;k++){
   part(x-4,h+.91,-10.55-k*2.35,3.64,1.18,1.81,0x968e86)
   for(const s of [-1,1])part(x-4+s*.79,h+1.54,-10.55-k*2.35,1.14,.12,1.11,0x333937)
   part(x+2,h+.78,-9.21-k*.51,5,.58,.35,0xa3a4a3)
  }
  for(const s of [-1,1]){
   part(x,.015,4.12*s,15.35,.01,.101,0xc7c1aa)
   part(x,.61,5.02*s,1.01,1.22,.56,0x424749)
   part(x+3,2.42,4.7*s,.076,4.83,.076,0x4c5556)
   part(x+3,4.8,4.17*s,.118,.15,1.14,0x8f918d)
   part(x+3,4.86,3.72*s,.17,.17,.47,'#edd8ac')
  }
 }
 const bins=new Map()
 for(const o of street.children){
  if(!bins.has(o.material))bins.set(o.material,[])
  bins.get(o.material).push(o)
 }
 for(const [mat,items] of bins)if(items.length>1){
  const group=new T.InstancedMesh(items[0].geometry,mat,items.length)
  for(const [i,o] of items.entries()){
   o.updateMatrix();group.setMatrixAt(i,o.matrix);o.removeFromParent()
  }
  street.add(group)
 }
 const body=new T.BoxGeometry(),pose=new T.Object3D()
 const parts=[]
 function batch(x,y,z,w,h,d,color,paint=false){
  const mat=typeof color==='string'?new T.MeshBasicMaterial({color}):new T.MeshStandardMaterial({color})
  const o=new T.InstancedMesh(body,mat,32);o.frustumCulled=false
  street.add(o);parts.push({o,x,y,z,w,h,d})
  if(paint)for(let i=0;i<32;i++)o.setColorAt(i,new T.Color([0xd39b33,0x24272b,0xe1ddd7,0x565963,0xb3b9bd][i%5]))
 }
 batch(.24,.036,.091,3.97,.012,1.82,0x26272b)
 batch(0,.47,0,3.56,.67,1.53,0xffffff,true)
 batch(-.13,1,0,2.17,.52,1.37,0x273039)
 batch(-.16,1.29,0,1.65,.081,1.23,0xffffff,true)
 batch(-.51,1.34,0,.645,.017,.94,0x2d353d)
 for(const s of [-1,1]){
  batch(1.81,.52,s*.54,.065,.18,.31,'#fff6df')
  batch(-1.81,.55,s*.54,.062,.138,.27,'#f85b3f')
 }
 street.visible=false
 let last=-1
 return (t,view,level)=>{
  const p=view.position,roof=p.x< -100
  street.visible=(roof?p.z< -3:p.z< -13&&Math.abs(p.x)<26)&&view.getWorldDirection(direction).y<-.11
  if(!street.visible||t-last<[.09,.045,.03][level]&&street.position.x===(roof?annexX:0))return
  last=t
  street.position.set(roof?annexX:0,-54,roof?-31:-42)
  for(const {o,x,y,z,w,h,d} of parts){
   pose.scale.set(w,h,d)
   for(let i=0;i<32;i++){
    const dir=i<16?1:-1
    pose.position.set(dir*((i%16*9.4+Math.sin(i)*1.88+t*(dir>0?8.5:10.2))%150-75+x),y,dir*(2+z))
    pose.updateMatrix();o.setMatrixAt(i,pose.matrix)
   }
   o.instanceMatrix.needsUpdate=true
  }
 }
}
const direction=new T.Vector3()

// Visualize only acknowledged transfers. Never send a message from an animation.
export function exchanges({board,staff,lead,drink,camera,blocked}){
 const seen=new Set(),queue=[]
 const tag=document.createElement('div')
 tag.id='exchange';tag.hidden=true;document.body.append(tag)
 const title=document.createElement('strong'),quote=document.createElement('span')
 tag.append(title,quote)
 let current,next=0
 function collect(snapshot){
  const valid=new Set()
  for(const j of board.jobs())for(const line of j.lines)for(const item of line.transfers||[]){
   const key=[j.id,line.id,line.round,item.from].join('/')
   valid.add(key)
   if(seen.has(key))continue
   seen.add(key)
   if(snapshot||j.cancel)continue
   queue.push({key,job:j.id,project:j.key,from:item.from,to:line.id,text:item.excerpt,role:line.role,age:0})
  }
  for(const key of seen)if(!valid.has(key))seen.delete(key)
  while(queue.length>24)queue.shift()
 }
 const available=id=>board.get(id)?.project.key
 function finish(){
  const {visitor,host,a,b}=current
  tag.hidden=true;quote.textContent=title.textContent=''
  for(const person of [visitor,host]){
   delete person.actor.userData.peer;delete person.actor.userData.hosting
   if(person===lead)continue
   person.peer=null
   if(person.live!==a&&person.live!==b)continue
   if(person===visitor&&person.visiting)staff.dismiss(person)
   else if(!person.atWork&&!person.visiting&&!person.recalled)staff.rest(person,true)
  }
  current=null;next=0
 }
 function tick(dt,pause){
  next-=dt
  if(!current){
   if(pause||next>0||!queue.length)return
   next=.75
   const event=queue.shift()
   if(![event.from,event.to].every(id=>available(id)===event.project))return
   const [a,b]=event.from===board.lead()?[event.to,event.from]:[event.from,event.to]
   const visitor=staff.team.find(m=>m.live===a)
   const host=b===board.lead()?lead:staff.team.find(m=>m.live===b)
   if(!visitor||!host||[visitor,host].some(m=>m.visiting||m.destination||m.recalled||m.actor.userData.physics))return
   current={...event,a,b,visitor,host}
   visitor.peer=host;host.peer=visitor;host.actor.userData.hosting=true
   if(host===lead)lead.recall()
   else staff.work(host,host.liveTitle||'项目交接')
   if(visitor.use)drink.vacate(visitor)
  }
  const e=current,{visitor:v,host:h}=e
  e.age+=dt
  if(pause||e.age>50||v.live!==e.a||(h===lead?board.lead():h.live)!==e.b||
    !board.connected()||!board.jobs().some(j=>j.id===e.job&&!j.cancel)||
    [e.a,e.b].some(id=>available(id)!==e.project||['出错','已停止','等待确认'].includes(board.get(id).status))||
    v.recalled||h.recalled||v.destination||h.destination||v.actor.userData.physics||h.actor.userData.physics)return finish()
  if(h===lead?lead.away:h.phase!=='work')return
  if(!e.started){
   if(next>0)return
   next=.65
   const angle=(h.sign||1)>0?2.15:-.99
   if(!staff.report(v,h.at,angle,false))return
   e.started=true
  }
  if(!v.visiting)return finish()
  if(v.phase!=='break'||v.path.length)return
  e.time=(e.time||0)+dt
  if(e.time>6.5)return finish()
  v.actor.userData.peer={at:h.at,age:e.time,standing:true}
  h.actor.userData.peer={at:v.at,age:e.time}
  const view=camera()
  const point=v.at.clone().lerp(h.at,.38);point.y=2.08
  const range=point.distanceTo(view.position)
  const hide=range>10||blocked(view.position,point,.08,2.1)
  point.project(view)
  tag.hidden=hide||Math.abs(point.x)>.98||Math.abs(point.y)>.98||Math.abs(point.z)>1
  if(tag.hidden)return
  const width=Math.min(325,innerWidth-24)
  tag.style.transform='translate('+Math.round(T.MathUtils.clamp((1+point.x)*innerWidth/2-width/2,12,innerWidth-width-12))+'px,'+Math.max(64,Math.round((1-point.y)*innerHeight/2)-112)+'px)'
  if(!title.textContent){
   const name=id=>board.who(board.get(id))||board.get(id).hireName||board.get(id).provider
   title.textContent=name(e.from)+' → '+name(e.to)+' · '+e.role
   quote.textContent=e.text.replace(/\s+/g,' ').slice(0,96)
  }
 }
 return {collect,tick,has:id=>!!current&&(current.a===id||current.b===id),get current(){return current}}
}
