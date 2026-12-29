import * as T from './three.module.js'
import {mergeGeometries} from './utils/BufferGeometryUtils.js'

const V=T.Vector3, pi=Math.PI
const steel=(color,metalness=.51,roughness=.38)=>new T.MeshStandardMaterial({color,metalness,roughness})
const carbon=steel(0x252831,.37,.54),black=steel(0x11141a,.26,.65)
const edge=steel(0x68717a,.62,.31),alloy=steel(0x42494e),bronze=steel(0xb89259)
function canvasMap(w,h,draw){
 const c=document.createElement('canvas');c.width=w;c.height=h
 draw(c.getContext('2d'),w,h)
 const map=new T.CanvasTexture(c);map.colorSpace=T.SRGBColorSpace;map.anisotropy=8
 return map
}
// Low-resolution studio reflections for the equipment only. Keep room materials
// independent, even for shared trim and wood on the display wall.
const softBoxes=canvasMap(512,256,(g,w,h)=>{
 const grad=g.createLinearGradient(0,0,0,h)
 for(const [u,c] of [[0,'#b8c1ca'],[.4,'#313b49'],[.54,'#1b1a19'],[.8,'#584a40'],[1,'#1e1d19']])grad.addColorStop(u,c)
 g.fillStyle=grad;g.fillRect(0,0,w,h)
 for(let i=0;i<5;i++){
 g.fillStyle='#fffdf3';g.fillRect(28+96*i,44,51,11)
 g.fillStyle='#d3e3fa';g.fillRect(18+106*i,75,26,70)
 g.fillStyle='#cdbb91';g.fillRect(32+106*i,165,50,5)
 }
})
softBoxes.mapping=T.EquirectangularReflectionMapping
// One tile of bead blasting and hairline brushing, projected after batching.
const finishTile=canvasMap(512,512,g=>{
 let seed=761
 const rng=()=>((seed=seed*16807%2147483647)/2147483647)
 const image=g.createImageData(512,512)
 for(let y=0;y<512;y++){
 const brush=(rng()-.5)*22
 for(let x=0;x<512;x++){
 const i=(x+y*512)*4,v=127+brush+(rng()+rng()-1)*86
 image.data.set([v,v,v,255],i)
 }
 }
 g.putImageData(image,0,0)
})
finishTile.wrapS=finishTile.wrapT=T.RepeatWrapping
finishTile.colorSpace=T.NoColorSpace
const trim=new WeakMap(),weaponTrim=new WeakMap()
function coat(m){
 m.onBeforeCompile=s=>{
 s.uniforms.finishTile={value:finishTile}
 s.vertexShader='varying vec3 partPoint;\n'+s.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\npartPoint=position;')
 s.fragmentShader='varying vec3 partPoint;uniform sampler2D finishTile;\n'+s.fragmentShader.replace('#include <roughnessmap_fragment>',`#include <roughnessmap_fragment>
 vec2 texPos=partPoint.xy+partPoint.z*vec2(.43,.89);
 float grain=texture2D(finishTile,texPos*12.).r-.5;
 diffuseColor.rgb*=1.+grain*.54;
 roughnessFactor=clamp(roughnessFactor+grain*.36,.19,.91);
 `)
 }
}

export function dressGear(item){
 item.traverse(o=>{
 const source=o.material
 const firearm=item.name==='Glock 17'||item.name==='M4A1'
 if(!source?.isMeshStandardMaterial||!firearm&&source.metalness<.22)return
 const cache=firearm?weaponTrim:trim
 if(!cache.has(source)){
 const m=source.clone()
 if(source.metalness>=.22){m.envMap=softBoxes;m.envMapIntensity=firearm?.96:.78}
 if(firearm)coat(m)
 cache.set(source,m)
 }
  o.material=cache.get(source)
 })
}
function print(txt,color='#d7d3c3'){
 const map=canvasMap(384,80,g=>{
 g.textAlign='center';g.fillStyle=color;g.font='bold 59px Consolas';g.fillText(txt,192,59,375)
 })
 return new T.MeshBasicMaterial({map,transparent:true,depthWrite:false})
}
// Fold the static details into material batches. The slide animates separately.
function batch(group){
 const materials=new Map()
 for(const o of group.children.slice()){
 if(!o.isMesh||o.material.transparent)continue
 o.updateMatrix()
 const geom=o.geometry.index?o.geometry.toNonIndexed():o.geometry.clone()
 if(!materials.has(o.material))materials.set(o.material,[])
 materials.get(o.material).push(geom.applyMatrix4(o.matrix))
 group.remove(o)
 }
 for(const [m,list] of materials){
 const geometry=mergeGeometries(list)
 for(const part of list)part.dispose()
 group.add(new T.Mesh(geometry,m))
 }
}
export function finishModel(obj,id,box){
 const rifle=id===1,slide=obj.getObjectByName('slide')
 let parent=obj
 function add(geometry,material,x,y,z){
 const m=new T.Mesh(geometry,material);m.position.set(x,y,z);parent.add(m);return m
 }
 function slab(x,y,z,w,h,d,mat,r=.00075){
 return box(x,y,z,w,h,d,mat,Math.min(w*.45,h*.45,d*.45,r),parent)
 }
 function disk(x,y,z,r,h,m,axis='x',n=32){
 const o=add(new T.CylinderGeometry(r,r,h,n),m,x,y,z)
 if(axis==='x')o.rotation.z=pi/2
 if(axis==='z')o.rotation.x=pi/2
 return o
 }
 function ring(x,y,z,r,t,m){
 add(new T.TorusGeometry(r,t,8,64),m,x,y,z).rotation.y=-pi/2
 }
 function rear(txt,x,y,z,w,h){
 add(new T.PlaneGeometry(w,h),print(txt),x,y,z).rotation.y=-pi/2
 }
 function bolt(x,y,z,size){
 disk(x,y,z,size,.0012,edge)
 disk(x-.0007,y,z,size*.59,.00055,black,'x',6)
 }
 // The stock, rail and fore-end are profiles with open spaces between ribs.
 function plate(points,z,depth,material,bevel=.001,holes=[]){
 const shape=new T.Shape(points.map(([x,y])=>new T.Vector2(x,y)))
 shape.closePath()
 for(const [cx,cy,w,h] of holes){
 const r=Math.min(w,h)*.42,x=cx-w/2,y=cy-h/2
 const cut=new T.Path()
 cut.moveTo(x+r,y);cut.lineTo(x+w-r,y);cut.quadraticCurveTo(x+w,y,x+w,y+r)
 cut.lineTo(x+w,y+h-r);cut.quadraticCurveTo(x+w,y+h,x+w-r,y+h)
 cut.lineTo(x+r,y+h);cut.quadraticCurveTo(x,y+h,x,y+h-r)
 cut.lineTo(x,y+r);cut.quadraticCurveTo(x,y,x+r,y)
 shape.holes.push(cut)
 }
 const g=new T.ExtrudeGeometry(shape,{depth,bevelThickness:bevel,bevelSize:bevel,bevelSegments:3,curveSegments:5})
 return add(g,material,0,0,z-depth*.5)
 }
 const polymer=steel(0x222325,.06,.77), parkerized=steel(0x3b3d40,.45,.53)
 if(rifle){
 disk(-.142,.1,0,.017,.183,parkerized)
 for(const x of [-.083,-.068,-.063,-.055])disk(x,.099,0,.022,.004,black)
 // Keep the adjustable butt assembly separate from the fixed receiver tube.
 const stockGroup=new T.Group()
 stockGroup.name='telescopingStock'
 obj.add(stockGroup);parent=stockGroup
 disk(-.252,.099,0,.023,.151,polymer)
 const stock=[[-.331,.118],[-.186,.118],[-.173,.104],[-.173,.063],[-.201,.056],[-.22,.048],[-.307,-.004],[-.33,-.011]]
 plate(stock,0,.033,polymer,.002,[[-.307,.035,.009,.035]])
 slab(-.334,.051,0,.009,.131,.049,black,.002)
 for(let i=0;i<19;i++)slab(-.339,.111-i*.0065,0,.003,.002,.042,carbon)
 for(const s of [-1,1]){
 const face=.018*s
 plate([[-.320,.065],[-.234,.065],[-.318,.008]],face,.002,black,.0006,[[-.307,.035,.011,.036]])
 for(const y of [.077,.094,.11]){
 slab(-.254,y,s*.023,.141,.004,.003,carbon)
 for(let i=0;i<5;i++)slab(-.309+i*.027,y-.007,s*.023,.022,.006,.001,black,.0005)
 }
 slab(-.289,.060,face,.07,.005,.004,carbon)
 slab(-.253,.029,face,.111,.006,.004,carbon).rotation.z=.54
 plate([[-.255,.052],[-.201,.054],[-.176,.061],[-.184,.044],[-.227,.036]],s*.021,.006,parkerized)
 disk(-.212,.048,s*.025,.005,.003,black,'z')
 }
 batch(stockGroup);parent=obj
 for(const x of [.153,.164,.357,.366])disk(x,.096,0,.033,.007,parkerized)
 disk(.258,.096,0,.021,.19,black)
 for(let k=0;k<17;k++)disk(.174+.0107*k,.096,0,.022,.002,carbon)
 const cutouts=Array.from({length:8},(_,j)=>[.184+j*.022,.096,.014,.009])
 for(const s of [-1,1]){
 plate([[.166,.083],[.353,.083],[.353,.109],[.166,.109]],s*.024,.004,polymer,.0007,cutouts)
 for(const d of [-1,1]){
 const rail=slab(.259,.096+d*.019,s*.018,.19,.011,.022,carbon,.001)
 rail.rotation.x=s*d*.73
 }
 for(let j=0;j<16;j++){
 const x=.174+j*.01125
 slab(x,.096,s*.029,.006,.024,.006,parkerized,.001)
 slab(x,.096+s*.033,0,.006,.008,.03,parkerized,.001)
 }
 slab(.26,.096+s*.028,0,.19,.009,.021,carbon)
 }
 for(let j=0;j<16;j++)slab(-.052+.0127*j,.127,0,.007,.01,.032,parkerized)
 // Raised front post with a triangular opening, clear of the optic.
 plate([[.336,.117],[.342,.117],[.378,.157],[.372,.157]],0,.008,carbon)
 plate([[.371,.105],[.385,.105],[.38,.157],[.372,.157]],0,.015,parkerized)
 disk(.377,.096,0,.019,.016,carbon)
 for(const s of [-1,1])slab(.376,.156,s*.009,.011,.019,.003,carbon)
 slab(.376,.16,0,.004,.012,.003,black)
 for(const x of [.396,.449,.475,.481,.492,.521])disk(x,.096,0,x>.47?.016:.012,.004,parkerized)
 for(let i=0;i<6;i++){
 const a=pi*i/3
 slab(.506,.096+.015*Math.cos(a),.015*Math.sin(a),.022,.004,.006,black).rotation.x=a
 }
 }else{
 // Sculpted grip shoulders and flared base. The stippling is a relief map.
 const gripTex=canvasMap(256,512,(g,w,h)=>{
 g.fillStyle='#656565';g.fillRect(0,0,w,h)
 for(let y=3;y<h;y+=11)for(let x=3;x<w;x+=11){
 g.fillStyle='#393939';g.fillRect(x,y,8,8)
 g.fillStyle='#b8b8b8';g.fillRect(x,y,7,7)
 g.fillStyle='#858585';g.fillRect(x+1,y+1,6,6)
 }
 })
 const stipple=steel(0x343538,.05,.76)
 stipple.bumpMap=gripTex;stipple.bumpScale=.00055
 stipple.map=gripTex;stipple.color.set(0x56575a)
 for(const s of [-1,1]){
 const panel=plate([[-.032,-.05],[-.033,-.038],[-.025,-.006],[-.014,.017],[.015,.017],[.02,.005],[.006,-.05]],.017*s,.002,stipple,.001)
 const p=panel.geometry.attributes.position,uv=panel.geometry.attributes.uv
 for(let i=0;i<p.count;i++)uv.setXY(i,(p.getX(i)+.036)/.058,(p.getY(i)+.055)/.077)
 slab(-.008,-.018,s*.019,.018,.01,.001,polymer)
 slab(.016,.022,s*.017,.012,.006,.003,carbon).rotation.z=-.24
 for(let i=0;i<4;i++)slab(.012+i*.002,.022,s*.019,.0008,.005,.0006,alloy).rotation.z=-.24
 }
 plate([[-.036,-.049],[-.035,-.036],[-.021,.013],[-.024,.028],[-.035,.035],[-.033,.042],[.012,.042],[.005,.004],[-.002,-.049]],0,.03,polymer,.002)
 for(let k=0;k<14;k++)slab(-.035+.001*k,-.041+k*.0035,0,.0025,.002,.022,carbon).rotation.z=-.26
 slab(-.013,-.054,0,.054,.007,.039,polymer,.002)
 }
 if(rifle){
 // Hollow optic. The axis is +X, with the eye on the negative side.
 const y=.176
 const profile=[[.023,-.027],[.024,-.031],[.029,-.031],[.031,-.029],[.031,-.018],[.029,-.016],[.029,.042],[.032,.045],[.032,.061],[.03,.064],[.024,.064],[.023,.061],[.023,-.027]]
 const hood=new T.LatheGeometry(profile.map(([r,x])=>new T.Vector2(r,x)),80).rotateZ(-pi/2)
 const anodized=steel(0x35383d,.41,.44);anodized.side=T.DoubleSide
 add(hood,anodized,0,y,0)
 for(const [x,r,t,m] of [[-.031,.026,.0023,carbon],[-.032,.029,.0008,edge],[-.029,.023,.0011,black],[-.017,.029,.001,bronze],[.053,.031,.0016,alloy],[.064,.028,.0021,black]])ring(x,y,0,r,t,m)
 for(let i=0;i<7;i++)ring(-.026+i*.004,y,0,.0229,.0006,black)
 for(let i=0;i<60;i++){
 const a=i*pi/30
 slab(-.024,y+Math.cos(a)*.031,Math.sin(a)*.031,.01,.0014,.0016,i%5?carbon:alloy).rotation.x=a
 }
 const tint=canvasMap(512,512,(g,w,h)=>{
 const grad=g.createRadialGradient(256,256,0,256,256,258)
 for(const [p,c] of [[0,'#508daa0a'],[.67,'#3284881b'],[.88,'#7bbfc134'],[1,'#e2ae7866']])grad.addColorStop(p,c)
 g.fillStyle=grad;g.fillRect(0,0,w,h)
 g.fillStyle='#ddfeff11';g.beginPath();g.ellipse(126,92,190,34,-.57,0,2*pi);g.fill()
 })
 const glass=new T.MeshBasicMaterial({map:tint,transparent:true,depthWrite:false,side:T.DoubleSide})
 add(new T.CircleGeometry(.0227,72),glass,-.01,y,0).rotation.y=-pi/2
 // Dot is attached to the optical axis, never painted on an opaque cap.
 const dotMap=canvasMap(128,128,g=>{
 const grad=g.createRadialGradient(64,64,0,64,64,64)
 for(const [p,c] of [[0,'#fff0be'],[.17,'#ff622f'],[.22,'#ff2603'],[.28,'#ff280888'],[1,'#ff270000']])grad.addColorStop(p,c)
 g.fillStyle=grad;g.fillRect(0,0,128,128)
 })
 const dot=add(new T.PlaneGeometry(.006,.006),new T.MeshBasicMaterial({map:dotMap,transparent:true,depthWrite:false}),.042,y,0)
 dot.rotation.y=-pi/2;dot.renderOrder=5
 slab(.009,.14,0,.087,.016,.051,carbon,.002)
 slab(.011,.15,0,.053,.01,.035,black)
 for(const side of [-1,1]){
 bolt(-.035,.14,.019*side,.003)
 slab(-.062,.117,.027*side,.021,.009,.019,alloy)
 for(let i=0;i<6;i++)slab(-.073,.117,side*(.02+.003*i),.002,.008,.0012,black)

 
 }
 rear('RDS  /  1×',-.035,.14,0,.026,.0056)
 for(const top of [true,false]){
 for(const [off,r,h,m] of [[.03,.011,.012,alloy],[.036,.012,.002,bronze],[.04,.013,.007,carbon],[.044,.01,.002,black]]){
 disk(.011,y+(top?off:0),top?0:off,r,h,m,top?'y':'z')
 }
 for(let i=0;i<26;i++){
 const a=i*2*pi/26,u=.013*Math.cos(a),v=.013*Math.sin(a)
 const grip=slab(.011+u,y+(top?.04:v),top?v:.04,.0014,top?.006:.0014,top?.0014:.006,alloy)
 if(top)grip.rotation.y=-a;else grip.rotation.z=a
 }
 }
 // Receiver seams, charging handle, selector markings and serrated rails.
 slab(-.058,.117,0,.025,.009,.079,black,.002)
 slab(-.048,.11,0,.029,.013,.059,alloy)
 bolt(-.071,.116,0,.0034)
 for(let i=0;i<9;i++)slab(-.068,.101-i*.003,0,.002,.0014,.034,i===1?edge:carbon)
 for(const sign of [-1,1]){
 disk(-.023,.083,sign*.031,.008,.005,carbon,'z')
 slab(-.033,.084,sign*.034,.027,.006,.004,alloy).rotation.z=-.18
 disk(.052,.08,sign*.028,.004,.004,edge,'z',8)
 for(const [x,y,r] of [[.009,.077,.003],[.124,.06,.0042],[-.02,.083,.002],[.075,.064,.0026]]){
 disk(x,y,sign*.0278,r,.002,alloy,'z')
 disk(x,y,sign*.029,r*.5,.001,black,'z',6)
 }
 if(sign<0)slab(.021,.092,sign*.029,.068,.0016,.002,edge)
 slab(.087,.105,sign*.027,.009,.033,.003,alloy)
 slab(.066,.056,sign*.028,.038,.004,.003,carbon)
 for(let k=0;k<5;k++)slab(.068+.003*k,.057,sign*.03,.001,.006,.001,edge)
 for(let k=0;k<3;k++)disk(-.031+k*.009,.095,sign*.028,.0012,.001,k===1?bronze:edge,'z')
 for(const x of [-.283,-.232])disk(x,.068,sign*.03,.004,.003,alloy,'z',8)
 for(const x of [.165,.26,.343])disk(x,.081,sign*.032,.003,.002,edge,'z',6)
 }
 }else{
 parent=slide
 // Serrated back plate, bevels, sight notch and three luminous inserts.
 slab(-.0395,.066,0,.003,.03,.028,black,.003)
 for(let i=0;i<11;i++)slab(-.0412,.054+i*.0023,0,.001,.0011,.025,alloy)
 slab(-.025,.088,0,.017,.003,.033,black)
 for(const s of [-1,1]){
 slab(-.026,.093,s*.0105,.014,.01,.011,carbon,.0015)
 disk(-.0335,.094,s*.009,.0023,.001,black)
 disk(-.0342,.094,s*.009,.00145,.0005,new T.MeshBasicMaterial({color:0xe1efce}))
 slab(-.004,.086,s*.017,.064,.001,.002,alloy)
 slab(.105,.085,s*.016,.076,.0013,.002,alloy)
 slab(.054,.046,s*.018,.167,.0012,.001,alloy)
 slab(.099,.079,s*.0185,.024,.001,.001,edge)
 for(let i=0;i<5;i++)slab(-.031+i*.0037,.064,s*.0186,.002,.028,.0013,black).rotation.z=-.19
 }
 slab(.133,.093,0,.012,.01,.0048,black)
 disk(.1265,.094,0,.0019,.0007,new T.MeshBasicMaterial({color:0xff6929}))
 rear('17  •  9×19',-.042,.067,0,.02,.0048)
 batch(slide)
 parent=obj
 for(let s of [-1,1]){
 for(let i=0;i<7;i++)slab(.09+i*.006,.033,s*.014,.002,.006,.002,black)
 disk(-.008,.028,s*.018,.004,.003,alloy,'z',8)
 slab(.027,.037,s*.018,.014,.006,.003,edge)
 for(let j=0;j<4;j++)slab(.021+.003*j,.037,s*.02,.001,.005,.001,black)
 }

 }
 // The exposed carrier moves behind the aperture, independently of the sights.
 const carrier=new T.Group()
 carrier.name='carrier';obj.add(carrier)
 parent=carrier
 if(rifle){
 slab(.036,.103,.021,.072,.018,.008,alloy,.002)
 slab(.052,.105,.025,.027,.014,.002,edge)
 for(let k=0;k<5;k++)slab(.019+k*.003,.104,.025,.001,.012,.001,black)
 }else{
 slab(.048,.074,.008,.036,.026,.019,alloy,.002)
 slab(.048,.086,.008,.034,.003,.017,edge)
 slab(.048,.076,.018,.02,.002,.001,black)
 }
 batch(carrier)
 parent=obj
 if(rifle){
 slab(.035,.104,.015,.08,.023,.003,black)
 for(const y of [.091,.116])slab(.036,y,.029,.079,.003,.004,carbon)
 for(const x of [-.003,.075])slab(x,.104,.029,.004,.026,.004,carbon)
 slab(.036,.086,.036,.072,.003,.017,alloy,.001)
 disk(.034,.088,.029,.0024,.083,edge)
 for(const x of [.006,.058])disk(x,.088,.029,.003,.017,carbon)
 for(const x of [.012,.031,.05])slab(x,.086,.044,.012,.001,.001,edge)
 slab(-.013,.092,.031,.011,.015,.01,carbon,.002).rotation.y=.38
 for(const s of [-1,1]){
 }
 }else{
 slab(.037,.067,.005,.052,.019,.001,black)
 for(const x of [.03,.066])disk(x,.041,.017,.002,.003,alloy,'z')
 }
 // Separate moving parts stay outside the static receiver batches.
 const trigger=new T.Group()
 trigger.name='trigger'
 const reach=rifle?.028:.016
 trigger.position.set(rifle?.034:.039,rifle?.054:.035,0)
 obj.add(trigger)
 parent=trigger
 // Rounded concave face and a shorter safety blade on the pistol.
 const paddle=new T.Shape()
 paddle.moveTo(-.004,0)
 paddle.quadraticCurveTo(-.006,-reach*.58,-.002,-reach-.006)
 paddle.lineTo(.005,-reach-.006)
 paddle.quadraticCurveTo(.001,-reach*.6,.005,0)
 paddle.closePath()
 const body=new T.ExtrudeGeometry(paddle,{depth:.007,bevelEnabled:true,bevelSize:.00067,bevelThickness:.0006,bevelSegments:3,curveSegments:16})
 add(body,rifle?alloy:carbon,0,0,-.0035)
 if(!rifle)slab(.003,-.012,0,.003,.016,.002,edge).rotation.z=-.1
 parent=obj
 // Continuous guard with rounded front and lower corners.
 const rim=new T.Shape(),y=rifle?.053:.034,x=rifle?.064:.082
 rim.moveTo(.014,.003)
 rim.lineTo(x-.012,.003);rim.quadraticCurveTo(x,.003,x,.015)
 rim.lineTo(x,y);rim.lineTo(x-.006,y)
 rim.lineTo(x-.006,.017);rim.quadraticCurveTo(x-.006,.009,x-.015,.009)
 rim.lineTo(.014,.009);rim.closePath()
 const guard=new T.ExtrudeGeometry(rim,{depth:.012,bevelSize:.0012,bevelThickness:.001,bevelSegments:3,curveSegments:12})
 add(guard,black,0,rifle?.003:-.004,-.006)
 disk(rifle?.034:.039,y+.004,.018,.0028,.002,edge,'z')
 batch(obj)
 // The magazine has its own pivot at the mouth of the well.
 parent=new T.Group()
 parent.name='magazine'
 obj.add(parent)
 const w=rifle?.062:.029,d=rifle?.036:.024,h=rifle?.163:.114
 const shell=steel(rifle?0x606369:0x34373b,.46,.42)
 if(rifle){
 const rows=24
 const mag=new T.BoxGeometry(w,h,d,8,rows,3),p=mag.attributes.position
 for(let i=0;i<p.count;i++){
 const x=p.getX(i),y=p.getY(i),z=p.getZ(i)
 p.setX(i,x+Math.max(0,.5-y/h-.21)**2*.021)
 }
 mag.computeVertexNormals()
 add(mag,shell,0,-h*.5,0)
 }else slab(0,-h/2,0,w,h,d,shell,.004)
 slab(rifle?.013:0,-h,0,w+.007,.009,d+.006,black,.002)
 slab(rifle?.012:0,-h+.006,0,w+.003,.002,d+.003,alloy)
 for(const sign of [-1,1]){
 slab(0,-.006,sign*d/2,w-.002,.012,.002,carbon)
 if(rifle){
 for(let j=-1;j<=1;j++)for(let k=0;k<9;k++){
 const t=.25+k*.084
 const x=j*.016+.021*(t-.21)**2
 const angle=.042*(t-.21)/h
 slab(x,-h*t,sign*d/2,.009,h*.094,.0025,parkerized,.0008).rotation.z=angle
 slab(x+.004,-h*t,sign*(d/2+.001),.0008,h*.088,.001,edge).rotation.z=angle
 }
 }else for(let i=0;i<7;i++)disk(-.007,-.023-i*.012,sign*d/2,.002,.001,black,'z',12)
 }
 // Recessed floorplate, folded lips, witness strip and follower.
 const foot=rifle?.013:0
 slab(foot,-h-.004,0,w*.82,.0025,d*.84,carbon,.001)
 disk(foot-.004,-h-.0055,0,.0032,.0015,parkerized,'y',16)
 for(const s of [-1,1]){
 slab(-w*.09,.001,s*d*.415,w*.65,.0026,d*.23,parkerized)
 slab(foot,-h+.008,s*(d*.5+.001),w*.9,.001,.002,edge)
 for(let i=0;i<5;i++)slab(foot+(i-2)*.005,-h-.005,s*d*.33,.0013,.001,.003,alloy)
 }
 for(let i=0;i<6;i++){
 const f=.28+i*.111
 const x=-w*.5+(rifle?.021*(f-.21)**2:0)
 disk(x,-h*f,0,.0026,.0011,carbon)
 disk(x-.00045,-h*f,0,.00165,.001,bronze)
 }
 slab(0,-.002,0,w-.003,.004,d-.004,carbon)
 const ammo=new T.Group();ammo.name='followerRound';parent.add(ammo)
 const sleeve=parent;parent=ammo
 const round=rifle?.005:.0046
 disk(-w*.093,.002,0,round,w*.74,bronze)
 disk(-w*.445,.002,0,round+.0004,.0016,alloy)
 disk(w*.26,.002,0,round*.84,.003,bronze)
 const nose=add(new T.SphereGeometry(round*.78,16,10),steel(0xb96e48,.52,.37),w*.316,.002,0)
 nose.scale.x=rifle?2.25:1.35
 parent=sleeve
 batch(parent)
 positionMagazine(obj,rifle,0)
}
export function positionMagazine(item,rifle,u){
 const mag=item.getObjectByName('magazine')
 const ease=T.MathUtils.smootherstep
 // During the hidden exchange the incoming magazine is already in hand.
 // Finish the lateral alignment before the straight seating stroke.
 const out=u<.215?0:1-ease(u,.355,.593)
 const travel=u<.215?.18*ease(u,.14,.215):.53*(1-ease(u,.355,.594))+.47*(1-ease(u,.577,.721))
 mag.visible=u<.215||u>=.329
 mag.rotation.set(0,0,rifle?.17:-.26)
 mag.position.set(rifle?.089:.012,rifle?.066:.052,0)
 mag.translateY(-(rifle?.212:.243)*travel)
 mag.position.z-=(rifle?.147:.174)*out
 mag.position.x-=(rifle?.024:.046)*out
 mag.rotateX(-.28*out);mag.rotateZ(-.25*out);mag.rotateY(.18*out)
 const round=mag.getObjectByName('followerRound')
 if(round)round.visible=u>=.329&&u<.655
}



// Shared transient textures, with a fixed upper bound on live effects.
function sprayMap(blood){
 return canvasMap(256,256,(g,w)=>{
 const mid=w/2
 let seed=blood?313:1411
 const rand=()=>((seed=seed*16807%2147483647)/2147483647)
 for(let i=0;i<220;i++){
 const a=rand()*2*pi,r=rand()**2*111,x=mid+r*Math.cos(a),y=mid+r*Math.sin(a)
 if(blood){
 const l=(1-r/126)*(2+rand()*13)
 g.fillStyle=i%5?'#83111ada':'#480710ed'
 g.beginPath();g.ellipse(x,y,l,l*(.34+rand()*.59),a,0,2*pi);g.fill()
 }else{
 const l=rand()*44+4,grad=g.createRadialGradient(x,y,0,x,y,l)
 grad.addColorStop(0,'#ffffff22');grad.addColorStop(1,'#ffffff00')
 g.fillStyle=grad;g.fillRect(x-l,y-l,2*l,2*l)
 }
 }
 })
}
function flameMap(){
 return canvasMap(256,256,g=>{
 const glow=g.createRadialGradient(128,128,1,128,128,126)
 for(const [k,c] of [[0,'#ffffff'],[.13,'#fff9bd'],[.28,'#ffaf38e5'],[.68,'#f857073a'],[1,'#ff460000']])glow.addColorStop(k,c)
 g.fillStyle=glow;g.fillRect(0,0,256,256)
 for(let i=0;i<12;i++){
 g.save();g.translate(128,128);g.rotate(i*2.4)
 g.fillStyle=i%2?'#ffcb65c0':'#ffeead9a'
 g.beginPath();g.moveTo(-10,0);g.lineTo(2,63+53*Math.sin(i*74));g.lineTo(9,0);g.fill();g.restore()
 }
 })
}
// One atlas entry per surface and fracture pattern. Physical sizes are set in
// world space; the footprint is clipped to the struck triangles below.
const pits=new Map()
function fracture(kind,variant){
 const key=kind+variant
 if(pits.has(key))return pits.get(key)
 const hard=kind==='metal',wood=kind==='wood',glass=kind==='glass',soft=kind==='fabric'
 let seed=12823+variant*8191
 const random=()=>((seed=seed*16807%2147483647)/2147483647)
 const map=canvasMap(256,256,g=>{
 g.translate(128,128)
 const rim=(size,noise,fill)=>{
 g.beginPath()
 for(let j=0;j<96;j++){
 const a=j*pi/48,r=size*(1+noise*(random()-.5)+.075*Math.sin(a*7))
 g.lineTo(r*Math.cos(a),r*Math.sin(a))
 }
 g.closePath();g.fillStyle=fill;g.fill()
 }
 const dust=g.createRadialGradient(0,0,9,0,0,112)
 dust.addColorStop(0,'#110d09ef');dust.addColorStop(.5,'#2b211a6e');dust.addColorStop(1,'#20181000')
 g.fillStyle=dust;g.fillRect(-128,-128,256,256)
 if(!soft&&!hard){
 for(let j=0;j<(glass?19:12);j++){
 const a=random()*pi*2
 g.save();g.rotate(wood?(j%2?0:pi)+.28*(random()-.5):a)
 g.beginPath();g.moveTo(7,0)
 const end=65+random()*49
 for(let x=22;x<end;x+=9+random()*9)g.lineTo(x,(random()-.5)*(wood?4:16))
 g.strokeStyle=glass?'#ecf7ffd9':wood?'#351a0feb':'#352b24c2'
 g.lineWidth=glass?1.4:wood?3:1.7;g.stroke()
 g.translate(0,1.4);g.strokeStyle=glass?'#213144aa':'#ead8bfa8';g.lineWidth=.95;g.stroke()
 g.restore()
 }
 }
 if(!soft)rim(glass?32:hard?51:57,hard?.28:.54,hard?'#363539':wood?'#65412f':glass?'#ecfaffb3':'#b8aa93')
 const colors=hard?['#ededda','#4a4746','#a09377','#858c90']:wood?['#8d5029','#c38a4a','#f0c986','#583321']:glass?['#fafcff','#92bad2','#e1f9ff','#5a7581']:['#c4baaf','#8a7b6b','#f0e2ca','#7d6d60']
 // Broken facets at several scales. The falloff leaves isolated fine grains
 // beyond the crushed rim. Fibers fray along the weave instead.
 for(let i=0;i<(soft?190:1250);i++){
 const a=random()*pi*2,r=(glass?17:soft?29:36)+random()**2*(glass?33:soft?37:59)
 const w=(random()**3*.81+.19)*(100-r)*.118
 g.save();g.translate(r*Math.cos(a),r*Math.sin(a))
 if(soft){
 g.rotate((i%2)*pi*.5+random()*.28)
 g.strokeStyle=i%3?'#332824':'#ccb6a1';g.globalAlpha=.22+.53*random()
 g.lineWidth=.32+random()*1.6
 g.beginPath();g.moveTo(-w*2,0);g.quadraticCurveTo(0,-w,w*2,w*.3);g.stroke()
 }else{
 g.rotate(wood?random()*.18:a+random())
 g.globalAlpha=(.32+.67*random())*Math.min(1,(96-r)/36)
 g.fillStyle=colors[i%4]
 g.beginPath();g.moveTo(-w,0);g.lineTo(w*.52,-w*.53)
 g.lineTo(w*1.23,w*.06);g.lineTo(w*.3,w*(wood?.14:.72));g.fill()
 }
 g.restore()
 }
 const shade=g.createRadialGradient(0,0,glass?12:29,0,0,glass?40:61)
 shade.addColorStop(0,'#110a08fa');shade.addColorStop(.55,'#150d074d');shade.addColorStop(1,'#130e0800')
 g.fillStyle=shade;g.fillRect(-74,-74,148,148)
 const size=glass?14:hard?35:soft?30:32
 rim(size*1.29,.25,hard?'#d1d2c8':wood?'#422013':'#443a32')
 rim(size*1.12,.24,hard?'#515258':'#201a16')
 const pit=g.createRadialGradient(-4,-5,3,0,0,size)
 pit.addColorStop(0,'#010103');pit.addColorStop(.68,'#0c0909');pit.addColorStop(1,hard?'#413d38':'#2b211b')
 rim(size,.21,pit)
 const pixels=g.getImageData(0,0,256,256),p=pixels.data
 for(let i=0;i<p.length;i+=4){
 if(!p[i+3])continue
 const light=.72+.55*random()
 for(let k=0;k<3;k++)p[i+k]*=light
 }
 g.putImageData(pixels,0,0)
 })
 const m=new T.MeshStandardMaterial({map,bumpMap:map,bumpScale:.0016,
 transparent:true,alphaTest:.022,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-3,
 polygonOffsetUnits:-3,side:T.DoubleSide,metalness:hard?.43:.02,roughness:hard?.35:.81})
 pits.set(key,m)
 return m
}
export function pitMark(hit,dir,kind,rifle){
 const o=hit.object,src=o.geometry
 if(!hit.face||o.isSkinnedMesh||!src?.attributes?.position)return
 const world=o.matrixWorld.clone()
 if(hit.instanceId!=null){
 const instance=new T.Matrix4();o.getMatrixAt(hit.instanceId,instance);world.multiply(instance)
 }
 const n=hit.face.normal.clone().applyNormalMatrix(new T.Matrix3().getNormalMatrix(world))
 if(n.dot(dir)>0)n.negate()
 const dot=Math.abs(n.dot(dir))
 const x=dir.clone().projectOnPlane(n)
 if(x.lengthSq()<.00001)x.set(1,0,0).cross(n)
 if(x.lengthSq()<.00001)x.set(0,1,0).cross(n)
 x.normalize()
 if(dot>.96)x.applyAxisAngle(n,Math.random()*pi*2)
 const y=n.clone().cross(x)
 const size=({wood:.069,glass:.149,metal:.045,fabric:.053,stone:.072})[kind]*(rifle?1:.87)*(.94+Math.random()*.12)
 const pose=new T.Matrix4().makeBasis(x.multiplyScalar(size/Math.max(.51,dot)),y.multiplyScalar(size),n).setPosition(hit.point)
 const toLocal=pose.clone().invert().multiply(world)
 const points=[],uv=[]
 const index=src.index,verts=src.attributes.position,count=index?.count||verts.count
 // Sutherland-Hodgman clipping stops fragments floating past edges or crossing gaps.
 function clip(poly,axis,sign,bound){
 const list=[]
 for(let i=0;i<poly.length;i++){
 const a=poly[i],b=poly[(i+1)%poly.length]
 const da=bound-a[axis]*sign,db=bound-b[axis]*sign
 if(da>=0)list.push(a)
 if((da>=0)!==(db>=0))list.push(a.clone().lerp(b,da/(da-db)))
 }
 return list
 }
 const av=new V(),bv=new V(),cv=new V()
 function get(v,i){return v.fromBufferAttribute(verts,index?index.getX(i):i).applyMatrix4(toLocal)}
 for(let i=0;i<count;i+=3){
 get(av,i);get(bv,i+1);get(cv,i+2)
 if(Math.min(av.x,bv.x,cv.x)>.5||Math.max(av.x,bv.x,cv.x)<-.5||
 Math.min(av.y,bv.y,cv.y)>.5||Math.max(av.y,bv.y,cv.y)<-.5||
 Math.max(Math.abs(av.z),Math.abs(bv.z),Math.abs(cv.z))>.0016&&i!==hit.faceIndex*3)continue
 let poly=[av,bv,cv]
 for(const axis of ['x','y'])for(const sign of [1,-1])poly=clip(poly,axis,sign,.5)
 for(let j=1;j<poly.length-1;j++)for(const p of [poly[0],poly[j],poly[j+1]]){
 points.push(p.x,p.y,p.z+.00024);uv.push(p.x+.5,p.y+.5)
 }
 }
 if(!points.length)return
 const shape=new T.BufferGeometry()
 shape.setAttribute('position',new T.Float32BufferAttribute(points,3))
 shape.setAttribute('uv',new T.Float32BufferAttribute(uv,2))
 shape.computeVertexNormals()
 const mark=new T.Mesh(shape,fracture(kind,Math.floor(Math.random()*4)))
 mark.name='impact-'+kind;mark.raycast=()=>{}
 mark.matrixAutoUpdate=false
 mark.matrix.copy(o.matrixWorld).invert().multiply(pose)
 mark.renderOrder=2
 o.add(mark)
 return mark
}

export function createBallistics(fx,sound,limits,quality=()=>2){
 const smoke=sprayMap(false),stain=sprayMap(true),fire=flameMap()
 const quad=new T.PlaneGeometry(1,1),drop=new T.SphereGeometry(1,6,4)
 // One draw per casing, including rim, recessed primer, neck and dark bore.
 function brass(rifle){
 const h=rifle?22:10
 const section=[[0,-h+.68,.12],[.48,-h+.52,.18],[.71,-h+.22,.73],[1,-h+.27,.55],[1.88,-h+.15,.86],[2.03,-h+.43,.21],
 [2.18,-h,.84],[4.59,-h,1],[4.99,-h+.3,.92],[4.99,-h+1,1],[4.3,-h+1.23,.56],
 [4.3,-h+1.93,.49],[4.94,-h+2.59,.91],
 ...(rifle?[[4.52,13,.96],[3.19,16,.84]]:[])]
 const r=rifle?3.19:4.73
 section.push([r,h-.15,.94],[r-.13,h,1],[r-.47,h,.92],[r-.51,h-.47,.4],[r-.54,h-3,.081],[0,h-4,.035])
 const geo=new T.LatheGeometry(section.map(([x,y])=>new T.Vector2(x/1000,y/1000)),20)
 const colors=[]
 for(let i=0;i<geo.attributes.position.count;i++){
 const light=section[i%section.length][2]
 colors.push(light,.57*light,.195*light)
 }
 geo.setAttribute('color',new T.Float32BufferAttribute(colors,3))
 return geo
 }
 const longShell=brass(true),shortShell=brass(false),gold=steel(0xffffff,.51,.23)
 gold.vertexColors=true;gold.envMap=softBoxes;gold.envMapIntensity=1.18
 // Share the soft contact footprint and fade levels across all spent cases.
 const contactMap=canvasMap(64,64,g=>{
 const s=g.createRadialGradient(32,32,0,32,32,32)
 s.addColorStop(0,'#0d0906ff');s.addColorStop(.47,'#0d0906bf');s.addColorStop(1,'#0d090600')
 g.fillStyle=s;g.fillRect(0,0,64,64)
 })
 const shadows=Array.from({length:8},(_,i)=>new T.MeshBasicMaterial({
 map:contactMap,transparent:true,opacity:(i+1)*.091,depthWrite:false,side:T.DoubleSide
 }))
 const red=new T.MeshStandardMaterial({color:0x900c15,roughness:.27})
 const spark=new T.MeshBasicMaterial({color:0xffcc74}),up=new V(0,1,0)
 const live=[]
 const rand=()=>Math.random()-.5
 function discard(i){
 const {obj,owns}=live[i]
 obj.removeFromParent()
 if(owns)obj.material.dispose()
 live.splice(i,1)
 }
 function effect(obj,life,animate,owns=false){
 if(live.length>=196)discard(0)
 obj.raycast=()=>{}
 live.push({obj,life,age:0,animate,owns})
 return obj
 }
 function mist(at,size,dir,duration,color,opacity){
 const mat=new T.SpriteMaterial({map:smoke,color,transparent:true,depthWrite:false,rotation:rand()*6,opacity})
 const o=new T.Sprite(mat)
 fx.add(o);o.position.copy(at)
 o.scale.setScalar(size*.24)
 effect(o,duration,(u,dt)=>{
 o.scale.setScalar(size*(.24+.9*u))
 o.position.addScaledVector(dir,dt)
 mat.rotation+=dt*.6
 mat.opacity=opacity*(1-u)**2
 },true)
 }
 function launch(at,v,bloody){
 const o=new T.Mesh(drop,bloody?red:spark)
 o.position.copy(at)
 const r=bloody?.0025+Math.random()*.004:.0016
 o.scale.set(r,r*(bloody?2.2:8),r)
 fx.add(o)
 const life=bloody?.52+Math.random()*.21:.08+Math.random()*.12
 effect(o,life,(u,dt)=>{
 v.y-=dt*9.81
 o.position.addScaledVector(v,dt)
 o.quaternion.setFromUnitVectors(up,v.clone().normalize())
 if(o.position.y<.013){
 if(bloody&&live.length<196&&Math.random()<.42)splat(o.position,null,.045+.063*Math.random())
 return true
 }
 if(u>.6)o.scale.multiplyScalar(Math.exp(-dt*8))
 })
 }
 function splat(point,hit,size){
 const mat=new T.MeshBasicMaterial({map:stain,transparent:true,depthWrite:false,side:T.DoubleSide,polygonOffset:true,polygonOffsetFactor:-3})
 const o=new T.Mesh(quad,mat)
 fx.add(o);o.position.copy(point)
 if(hit){
 const mesh=hit.object
 const normal=hit.ray.clone().negate()
 o.quaternion.setFromUnitVectors(new V(0,0,1),normal)
 o.position.addScaledVector(normal,.005)
 let owner=mesh
 if(mesh.isSkinnedMesh&&hit.face){
 const skin=mesh.geometry.attributes.skinIndex
 owner=mesh.skeleton.bones[skin.getX(hit.face.a)]||mesh
 }
 owner.attach(o)
 }else{
 o.position.y=.016+Math.random()*.002;o.rotation.x=-pi/2
 }
 o.rotateZ(rand()*6)
 const base=o.scale.clone().multiplyScalar(size)
 o.scale.copy(base).multiplyScalar(.61)
 effect(o,hit?8:12,u=>{
 o.scale.copy(base).multiplyScalar(.61+.39*T.MathUtils.smoothstep(u,0,.08))
 mat.opacity=1-T.MathUtils.smoothstep(u,.67,1)
 },true)
 }
 function blood(hit,ray){
 const p=hit.point,v=ray.clone().negate()
 splat(p,{object:hit.object,face:hit.face,ray},.119)
 mist(p,.235,v.clone().multiplyScalar(.4),.25,0x92121a,.57)
 for(let i=0;i<17;i++){
 const vel=v.clone().multiplyScalar(.28+Math.random()*1.64).add(new V(rand()*2.1,rand()*2.2+.21,rand()*2.1))
 launch(p,vel,true)
 }
 }
 function impact(hit,dir,kind){
 const n=hit.face?.normal.clone()||dir.clone().negate()
 const world=hit.object.matrixWorld.clone()
 if(hit.instanceId!=null){
 const m=new T.Matrix4();hit.object.getMatrixAt(hit.instanceId,m);world.multiply(m)
 }
 n.applyNormalMatrix(new T.Matrix3().getNormalMatrix(world))
 if(n.dot(dir)>0)n.negate()
 const hard=kind==='metal'
 const p=hit.point.clone().addScaledVector(n,.012)
 mist(p,hard?.15:.24,n.clone().multiplyScalar(.34),.48,hard?0xb7c7cc:kind==='wood'?0xbb966e:0xdac8ac,kind==='fabric'?.19:.54)
 if(!hard&&kind!=='fabric'){
 const pieces=kind==='wood'?splinter:kind==='glass'?shard:grit
 for(let i=0;i<9;i++){
 const o=new T.Mesh(chip,pieces)
 const v=n.clone().multiplyScalar(.55+Math.random()*1.8).add(new V(rand()*2,rand()*2+.29,rand()*2))
 o.position.copy(p);o.scale.set(.07+Math.random()*.16,.11,kind==='wood'?.26+Math.random()*.37:.21)
 o.rotation.set(rand()*6,rand()*6,rand()*6)
 fx.add(o)
 effect(o,.21+Math.random()*.23,(u,dt)=>{
 v.y-=dt*9.81;o.position.addScaledVector(v,dt)
 o.rotateX(21*dt);o.rotateZ(16*dt)
 if(u>.49)o.scale.multiplyScalar(Math.exp(-dt*8))
 return o.position.y<.003
 })
 }
 }
 if(hard)for(let i=0;i<10;i++)launch(p,n.clone().multiplyScalar(2.8).add(new V(rand()*5,rand()*5,rand()*5)),false)
 }
 function discharge(item,rifle){
 const at=new V(rifle?.537:.174,rifle?.096:.071,0)
 const flare=new T.Sprite(new T.SpriteMaterial({map:fire,transparent:true,depthWrite:false,blending:T.AdditiveBlending,rotation:rand()*6}))
 flare.scale.setScalar((rifle?.21:.145)*(.84+Math.random()*.28))
 item.add(flare);flare.position.copy(at)
 effect(flare,.054,(u,dt)=>{flare.material.opacity=(1-u)**2;flare.scale.multiplyScalar(Math.exp(-dt*12))},true)
 const origin=item.localToWorld(at.clone())
 const drift=new V(.34,.36,rand()*.17).applyQuaternion(item.quaternion)
 mist(origin,.22,drift,.45,0xc8c6c0,.29)
 eject(item,rifle)
 return origin
 }
 function eject(item,rifle){
 const shell=new T.Mesh(rifle?longShell:shortShell,gold)
 shell.name=rifle?'spent-rifle':'spent-pistol'
 // Store the pose so switching weapons during extraction cannot teleport a case.
 const pose=item.quaternion.clone(),start=item.position.clone()
 const port=new V(rifle?.043:.025,rifle?.103:.078,rifle?.032:.024)
 const velocity=new V(rifle?.61+rand()*.68:-.26+rand()*.53,1.24+Math.random()*.81,1.72+Math.random()*.76)
 const spin=new V(.55+rand(),rand()*1.42,.31+rand()).normalize().applyQuaternion(pose)
 const twist=new T.Quaternion(),axis=new V(),delta=new V()
 const ray=new T.Ray(),aabb=new T.Box3(),point=new V(),normal=new V()
 const near=limits.filter(([x,z,w,d])=>Math.abs(x-start.x)<w+4&&Math.abs(z-start.z)<d+4)
 let speed=24+Math.random()*21,rest=false,bounces=0,time=0
 const delay=rifle?.019:.024,length=rifle?.017:.006
 const shadow=new T.Mesh(quad,shadows[0])
 shadow.visible=false;shell.add(shadow)
 const align=new T.Quaternion()
 shell.visible=false;fx.add(shell)
 effect(shell,11+Math.random()*4,(u,dt)=>{
 if(rest)return
 const last=time;time+=dt
 if(time<delay)return
 if(last<delay){
 shell.visible=true
 if(item.parent?.isScene){pose.copy(item.quaternion);start.copy(item.position)}
 shell.position.copy(port).applyQuaternion(pose).add(start)
 shell.quaternion.copy(pose);shell.rotateZ(-pi/2)
 velocity.applyQuaternion(pose)
 dt=time-delay
 }
 // Short swept segments stop thin desks or partitions being skipped at low FPS.
 const steps=Math.max(1,Math.ceil(dt*120))
 const h=dt/steps
 for(let step=0;step<steps;step++){
 velocity.y-=9.81*h
 shell.quaternion.premultiply(twist.setFromAxisAngle(spin,speed*h))
 axis.copy(up).applyQuaternion(shell.quaternion)
 const radius=.0053+length*Math.abs(axis.y)
 ray.origin.copy(shell.position)
 const distance=velocity.length()*h
 ray.direction.copy(velocity).normalize()
 let nearest=distance,raise=0
 normal.set(0,0,0)
 if(velocity.y<0&&ray.origin.y+velocity.y*h<radius){
 nearest=Math.max(0,(radius-ray.origin.y)/ray.direction.y);normal.copy(up)
 raise=Math.max(0,radius-ray.origin.y)
 }
 for(const bound of near){
 const [x,z,w,d,top]=bound
 if(top===1.45&&!bound.ledge)continue
 const y=bound.ledge?.h??top
 if(ray.origin.y>y+radius+nearest||Math.abs(ray.origin.x-x)>w||Math.abs(ray.origin.z-z)>d)continue
 const width=w-.234,depth=d-.234
 aabb.min.set(x-width,bound.ledge?y-.07:0,z-depth);aabb.max.set(x+width,y+radius,z+depth)
 // A rotating case can extend into the top plane between substeps.
 // Resolve this overlap before raycasting from within the expanded box.
 if(aabb.containsPoint(ray.origin)){
 if(ray.origin.y>=y&&velocity.y<0){
 normal.copy(up);nearest=0;raise=Math.max(raise,y+radius-ray.origin.y)
 }
 continue
 }
 if(!ray.intersectBox(aabb,point))continue
 const l=point.distanceTo(ray.origin)
 if(l>=nearest)continue
 nearest=l
 aabb.getParameter(point,delta).subScalar(.5)
 const face=Math.abs(delta.x)>.4999?'x':Math.abs(delta.y)>.4999?'y':'z'
 normal.set(0,0,0);normal[face]=Math.sign(delta[face])
 }
 shell.position.addScaledVector(ray.direction,nearest)
 if(normal.lengthSq()){
 shell.position.addScaledVector(normal,.0003+raise)
 const impact=-velocity.dot(normal)
 if(impact>.63&&bounces<3)sound(rifle,Math.min(1,impact*.24),shell.position)
 velocity.reflect(normal).multiplyScalar(.69)
 velocity.addScaledVector(normal,-velocity.dot(normal)*.51)
 speed*=-.59;bounces++
 if(normal.y>.9&&(bounces>3||Math.abs(velocity.y)<.29)){
 shell.position.y=Math.max(.0054,shell.position.y-radius+.0054)
 shell.quaternion.setFromAxisAngle(up,Math.atan2(axis.x,axis.z))
 shell.rotateX(Math.PI*.5)
 rest=true;break
 }
 }
 }
 // Follow the floor as the case tumbles. A settled case on a table uses
 // the contact plane of that tabletop, not the room floor.
 const height=rest?.0057:shell.position.y
 shadow.visible=height<.082
 if(shadow.visible){
 const spread=Math.max(0,height-.0057)
 shadow.material=shadows[Math.max(0,7-Math.floor(spread*100))]
 shadow.scale.set(.022+spread,(rifle?.062:.035)+spread,1)
 align.copy(shell.quaternion).invert()
 shadow.position.set(0,.00055-height,0).applyQuaternion(align)
 axis.copy(up).applyQuaternion(shell.quaternion)
 shadow.quaternion.setFromAxisAngle(up,Math.atan2(axis.x,axis.z)).premultiply(align)
 shadow.rotateX(pi*.5)
 }
 })
 }
 function update(dt){
 flashAge+=dt;blastLight.intensity=flashAge>.32?0:62*Math.exp(-22*flashAge)
 for(let i=live.length-1;i>=0;i--){
 const p=live[i];p.age+=dt
 if(p.age>=p.life||p.animate(p.age/p.life,dt))discard(i)
 }
 }
 // Build turbulent opacity and baked edge lighting once for the smoke billboards.
 let cloud
 function soot(){
 if(cloud)return cloud
 cloud=canvasMap(256,256,g=>{
 const data=g.createImageData(256,256)
 const tile=Float32Array.from({length:65536},Math.random)
 const at=(x,y)=>tile[(x&255)+256*(y&255)]
 function noise(x,y){
 const a=Math.floor(x),b=Math.floor(y),p=x-a,q=y-b
 return (at(a,b)*(1-p)+at(a+1,b)*p)*(1-q)+(at(a,b+1)*(1-p)+at(a+1,b+1)*p)*q
 }
 for(let y=0;y<256;y++)for(let x=0;x<256;x++){
 const j=4*(y*256+x),r=Math.hypot(x-128,y-128)/127
 let v=0
 for(let i=0;i<6;i++){
 const f=2**i/47
 v+=(noise(x*f,y*f)-.5)*.58**i
 }
 data.data[j]=data.data[j+1]=data.data[j+2]=174+v*100-y*.23
 data.data[j+3]=255*T.MathUtils.smoothstep(1-r+v*.55,.12,.79)
 }
 g.putImageData(data,0,0)
 })
 return cloud
 }
 const splinter=steel(0xb18a58,.01,.92),shard=steel(0xaed2dc,.45,.18)
 const chip=new T.IcosahedronGeometry(.013,0),grit=steel(0x47403b,.04,.91)
 const hot=new T.Color(0xff9836),ash=new T.Color(0x746962)
 // Keep the light count stable so a blast never invalidates all shader programs.
 const blastLight=new T.PointLight(0xffb16b,0,6);fx.add(blastLight)
 let flashAge=1
 soot()
 function explosion(p,ground){
 if(ground){
 const m=new T.MeshBasicMaterial({map:soot(),color:0x161312,transparent:true,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-4})
 const mark=new T.Mesh(quad,m);fx.add(mark)
 mark.rotation.x=-pi/2;mark.rotateZ(rand()*6)
 mark.position.copy(ground.point);mark.position.y+=.004
 mark.scale.setScalar(1.62)
 effect(mark,23,u=>{m.opacity=.94*(1-T.MathUtils.smoothstep(u,.68,1))},true)
 }
 blastLight.position.copy(p);blastLight.position.y+=.41;flashAge=0;blastLight.intensity=62
 const flare=new T.Sprite(new T.SpriteMaterial({map:fire,transparent:true,depthWrite:false,blending:T.AdditiveBlending,rotation:rand()*6}))
 fx.add(flare);flare.position.copy(p);flare.position.y+=.23;flare.scale.setScalar(2.62)
 effect(flare,.145,u=>{flare.material.opacity=(1-u)**2;flare.scale.setScalar(2.62+u)},true)
 const count=[10,18,29][quality()]
 for(let i=0;i<count;i++){
 const flame=i<count*.31,low=i>count*.67,a=i*2.4
 const mat=new T.SpriteMaterial({map:soot(),transparent:true,depthWrite:false,rotation:rand()*6,
 blending:flame?T.AdditiveBlending:T.NormalBlending,color:flame?0xffe49a:0x817968})
 const puff=new T.Sprite(mat);fx.add(puff)
 const dir=new V(Math.sin(a),low?.065:Math.random()*.96+.45,Math.cos(a)).normalize()
 const dist=low?1.5+rand()*.7:flame?.57+rand()*.6:.86+rand()*.9
 const size=flame?1.1:1.48+rand()*.86,spin=rand()*2
 puff.position.copy(p).addScaledVector(dir,.15)
 puff.scale.setScalar(flame?.55:.15)
 effect(puff,flame?.21+rand()*.11:low?1.21:2.73+rand(),(u,dt)=>{
 const spread=1-Math.exp(-u*(flame?3:12))
 puff.position.copy(p).addScaledVector(dir,dist*spread)
 puff.position.y+=low?.04:flame?.19:.16+u*.94
 puff.scale.setScalar(size*(.24+(flame?.8*spread:.6*spread+u*.65)))
 if(low)puff.scale.y*=.31
 mat.rotation+=spin*dt
 if(flame)mat.color.setRGB(3.2,1.65-u*1.6,.48*(1-u))
 else mat.color.copy(hot).lerp(ash,T.MathUtils.smoothstep(u,0,.065))
 mat.opacity=flame?(1-u)**1.5:low?.47*(1-u):.89*(1-u)**1.45
 },true)
 }
 for(let i=0;i<[18,36,66][quality()];i++){
 const glowing=i%5<3
 const o=new T.Mesh(glowing?drop:chip,glowing?spark:grit)
 const v=new V(rand(),Math.random()*.65+.065,rand()).normalize().multiplyScalar(2.6+Math.random()*7)
 fx.add(o);o.position.copy(p)
 if(glowing)o.scale.set(.006,.078,.006)
 else o.scale.setScalar(.55+Math.random()*1.2)
 effect(o,glowing?.18+Math.random()*.3:1.37,(u,dt)=>{
 v.multiplyScalar(Math.exp(-dt*2.2));v.y-=dt*9.81
 o.position.addScaledVector(v,dt)
 if(o.position.y<.025){
 if(glowing)return true
 o.position.y=.025;v.y=Math.abs(v.y)*.31;v.x*=.66;v.z*=.66
 }
 if(glowing)o.quaternion.setFromUnitVectors(up,v.clone().normalize())
 else{o.rotateX(dt*10);o.rotateY(dt*7)}
 if(u>.45)o.scale.multiplyScalar(Math.exp(-dt*(glowing?14:4)))
 })
 }
 }
 return {discharge,impact,blood,update,explosion}
}

