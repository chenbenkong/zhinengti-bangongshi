import {district,avenue,annexX,destinations,exchanges} from './immersion.js'
import {frameGovernor,framePacer,hiddenByWall} from './performance.js'
import {director} from './director.js'
import {premises} from './premises.js'
import {personnel} from './personnel.js'
import {taskPanel,phaseName,management} from './task-panel.js'
import {officeWorld,vinylDeck,fractures,projectTools,monitorText} from './studio-tools.js'
import {mergeGeometries} from './utils/BufferGeometryUtils.js'
import {pitMark,finishModel,createBallistics,positionMagazine,dressGear} from './firearms.js'
import {makeKeyboard} from './keyboards.js'
import {weight} from './hands.js'
import {Reflector} from './Reflector.js'
import {furnish,tumbler} from './rig.js'
import * as T from './three.module.js'
const $=s=>document.querySelector(s),scene=new T.Scene(),cam=new T.PerspectiveCamera(66,1,.04,100),renderer=new T.WebGLRenderer({antialias:true})
document.body.append(renderer.domElement)
const profiles=[
 {label:'低',ratio:.73,pixels:920000,mirror:576,pc:6},
 {label:'中',ratio:1,pixels:1944000,mirror:1024,pc:15},
 {label:'高',ratio:1.35,pixels:3700000,mirror:1920,pc:23}
]
let world,weatherLevel=0,cloudLevel=0,dayLevel=1
const ceilingLights=[]
let quality=['0','1','2'].includes(localStorage.officeQuality)?Number(localStorage.officeQuality):1
let autoQuality=!['0','1','2'].includes(localStorage.officeQuality)
const governor=frameGovernor()
function scaleScene(){
 const p=profiles[quality]
 renderer.setPixelRatio(Math.min(devicePixelRatio,p.ratio,Math.sqrt(p.pixels/(innerWidth*innerHeight))))
 $('#graphics').textContent=(autoQuality?'自动画质 · ':'手动画质 · ')+p.label
}
function resize(){scaleScene();cam.aspect=innerWidth/innerHeight;cam.updateProjectionMatrix();renderer.setSize(innerWidth,innerHeight)}
onresize=resize;resize()
scene.background=new T.Color(0xbed2ef)
const hemi=new T.HemisphereLight(0xf1f6ff,0xfff2e3,2.16)
const bounce=new T.DirectionalLight(0xfff6eb,.56)
bounce.position.set(9,6,10);scene.add(hemi,bounce)
const sun=new T.DirectionalLight(0xfff6ee,1.36)
sun.position.set(2,7,1);scene.add(sun)
let seed=321
const rnd=()=>((seed=seed*16807%2147483647)/2147483647)
function panel(w,h,draw){
 const a=document.createElement('canvas');a.width=w;a.height=h
 draw(a.getContext('2d'))
 const map=new T.CanvasTexture(a);map.colorSpace=T.SRGBColorSpace;map.anisotropy=4
 return new T.MeshBasicMaterial({map,transparent:true})
}
function surface(color,scale,grain,wood=false){
 const map=panel(512,512,g=>{
 g.fillStyle=color;g.fillRect(0,0,512,512)
 const d=g.getImageData(0,0,512,512)
 for(let y=0;y<512;y++){
 let f=rnd()-.5
 for(let x=0;x<512;x++){
 const i=(y*512+x)*4
 const n=grain*(rnd()-.5+(wood?f:.17*Math.sin(x*1.6)))
 for(let j=0;j<3;j++)d.data[i+j]+=n
 }}
 g.putImageData(d,0,0)
 }).map
 map.wrapS=map.wrapT=T.RepeatWrapping;map.repeat.set(scale,scale)
 return new T.MeshStandardMaterial({map})
}
const carpet=surface('#887f76',11,48),oak=surface('#d3b18a',1,13,true),cloth=surface('#3c3b3a',2,22),wall=surface('#c1cbda',4,8),hair=surface('#261e1c',1,19)
const materials=new Map(),geo=new Map(),ball=new T.SphereGeometry(1,18,12),cube=new T.BoxGeometry()
function mesh(shape,c,x,y,z,parent=scene){
 if(typeof c!=='object'){
 if(!materials.has(c))materials.set(c,typeof c==='string'?new T.MeshBasicMaterial({color:c}):new T.MeshStandardMaterial({color:c}))
 c=materials.get(c)
 }
 const o=new T.Mesh(shape,c);parent.add(o);o.position.set(x,y,z);return o
}
function box(x,y,z,w,h,d,c,r=0,parent=scene){
 if(!r){const o=mesh(cube,c,x,y,z,parent);o.scale.set(w,h,d);return o}
 const key=[w,h,d,r].join()
 if(!geo.has(key)){
 // Small keycaps only need one bevel on each edge. Keep their broad top flat.
 const cuts=h===.017&&d===.026&&r===.002?3:6
 const a=new T.BoxGeometry(w,h,d,cuts,cuts,cuts),p=a.attributes.position,n=a.attributes.normal
 const m=new T.Vector3(w/2-r,h/2-r,d/2-r),l=m.clone().negate()
 for(let i=0;i<p.count;i++){
 const v=new T.Vector3().fromBufferAttribute(p,i)
 if(cuts===3)for(const axis of ['x','y','z'])if(Math.abs(v[axis])<m[axis])v[axis]=Math.sign(v[axis])*(m[axis]-.00001)
 const q=v.clone().clamp(l,m)
 v.sub(q).normalize();n.setXYZ(i,v.x,v.y,v.z);q.addScaledVector(v,r);p.setXYZ(i,q.x,q.y,q.z)
 }
 geo.set(key,a)
 }
 return mesh(geo.get(key),c,x,y,z,parent)
}
function oval(x,y,z,w,h,d,c,parent){const o=mesh(ball,c,x,y,z,parent);o.scale.set(w,h,d);return o}
function rod(a,b,r,c){
 const u=new T.Vector3(...a),v=new T.Vector3(...b),p=u.clone().lerp(v,.5)
 const id='rod'+r
 if(!geo.has(id))geo.set(id,new T.CylinderGeometry(r,r,1,10))
 const o=mesh(geo.get(id),c,p.x,p.y,p.z);o.scale.y=u.distanceTo(v)
 o.quaternion.setFromUnitVectors(new T.Vector3(0,1,0),v.sub(u).normalize());return o
}
const dark=0x171d26,black=0x0c1119,metal=new T.MeshStandardMaterial({color:0x8392a5,metalness:.35,roughness:.31})
const shade=panel(128,128,g=>{
 const f=g.createRadialGradient(64,64,0,64,64,64)
 f.addColorStop(0,'#251f19a1');f.addColorStop(.5,'#33292049');f.addColorStop(1,'#31261b00')
 g.fillStyle=f;g.fillRect(0,0,128,128)
})
shade.depthWrite=false
function shadow(x,y,z,w,d){const o=mesh(new T.PlaneGeometry(w,d),shade,x,y,z);o.rotation.x=-Math.PI/2}
await Promise.all([document.fonts.load('500 64px Fraunces'),document.fonts.load('600 48px Manrope')])
const icon=document.createElement('canvas')
icon.width=icon.height=64
const ink=icon.getContext('2d')
ink.fillStyle='#181f2a';ink.beginPath();ink.roundRect(0,0,64,64,15);ink.fill()
for(const y of [18,46]){
 const band=ink.createLinearGradient(20,y-10,42,y+8)
 band.addColorStop(0,'#8ff4ef');band.addColorStop(1,'#b385fd')
 ink.strokeStyle=band;ink.lineWidth=5;ink.beginPath();ink.arc(32,y,10,0,Math.PI*2);ink.stroke()
}
icon.toBlob(blob=>{
 if(!blob)return
 const link=document.createElement('link');link.rel='icon';link.href=URL.createObjectURL(blob)
 document.head.append(link)
})
const tex=new T.TextureLoader()
// Local clock hours, photograph, horizon and horizontal field of view in radians.
const views=[[0,9,.49,1.79],[5,117,.49,1.89],[8,28,.53,1.73],[11,52,.492,2.88],[16,81,.45,1.94],[18,70,.54,2.94],[20,119,.49,1.78],[22,9,.49,1.79]]
const currentView=()=>views.findLast(([hour])=>new Date().getHours()>=hour)
async function cityPhoto([,id]){
 const photo=await tex.loadAsync('/assets/'+(id===52?'manhattan':'view'+id)+'.jpg')
 photo.colorSpace=T.SRGBColorSpace
 photo.anisotropy=Math.min(8,renderer.capabilities.getMaxAnisotropy())
 return photo
}
let viewNow=currentView(),loadingView=false,retryView=0
let horizon=await cityPhoto(viewNow).catch(()=>{viewNow=views[3];retryView=performance.now()+60000;return cityPhoto(viewNow)})
function projection(view,map){
 return new T.Vector3(view[2],1/view[3],map.image.width/map.image.height/view[3])
}
async function updateView(){
 const next=currentView()
 if(next[1]===viewNow[1]||loadingView||performance.now()<retryView)return
 loadingView=true
 try{
 const map=await cityPhoto(next)
 const previous=sky.uniforms.photo.value
 sky.uniforms.photo.value=map;sky.uniforms.frame.value=projection(next,map)
 viewNow=next;horizon=map;previous.dispose()
 }catch{retryView=performance.now()+60000}
 finally{loadingView=false}
}
const sky=new T.ShaderMaterial({side:T.DoubleSide,depthWrite:false,
 uniforms:{rain:{value:0},photo:{value:horizon},frame:{value:projection(viewNow,horizon)}},
 vertexShader:`varying vec3 ray;void main(){ray=position; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
 fragmentShader:`varying vec3 ray; uniform float rain;uniform sampler2D photo;uniform vec3 frame;
 void main(){
 
 // Keep the skyline vertical. Intersect the view ray with a fixed cylindrical city.
 vec3 d=normalize(ray);
 vec2 v=normalize(d.xz+vec2(.000001));
 vec2 origin=cameraPosition.xz-vec2(-3.,-2.);
 if(cameraPosition.x < -100.)origin.x-= (${annexX.toFixed(1)});
 if(cameraPosition.x > 35.)origin.x-=54.;
 float b=dot(origin,v);
 float dist=sqrt(max(.01,b*b+2500.-dot(origin,origin)))-b;
 vec2 hit=origin+v*dist;
 float a=atan(hit.x,-hit.y);
 float ratio=d.y/max(.001,length(d.xz));
 float altitude=atan((cameraPosition.y-1.58+dist*ratio)/50.);
 float h=frame.x+altitude*frame.z;
 float u=.5+a*frame.y;
 // Mirror only beyond the panorama instead of stretching out the last column.
 float wrapped=1.-abs(mod(u,2.)-1.);
 float y=h;
 if(y<.14)y=.004+.136*exp((y-.14)/.136);
 if(y>.86)y=.996-.136*exp((.86-y)/.136);
 vec2 uv=vec2(wrapped,y);
 vec3 base=texture2D(photo,uv,-.38).rgb;
 float luma=dot(base,vec3(.2126,.7152,.0722));
 base=mix(base,vec3(.83,.93,1.)*(luma*.69+.014),rain*.59);
 gl_FragColor=vec4(base,1.);
 #include <colorspace_fragment>
 }`})
const vista=mesh(new T.SphereGeometry(74,64,32),sky,0,0,0)
vista.frustumCulled=false;vista.renderOrder=-100
vista.onBeforeRender=(_r,_s,c)=>{vista.matrixWorld.setPosition(c.position)}
const localClock=new Intl.DateTimeFormat('zh-CN',{hourCycle:'h23',hour:'2-digit',minute:'2-digit',second:'2-digit'})
const smooth=T.MathUtils.smoothstep
function daylight(){
 const now=new Date(),n=(Date.UTC(now.getFullYear(),now.getMonth(),now.getDate())-Date.UTC(now.getFullYear(),0,0))/86400000
 const a=2*Math.PI/365*(n-1),decl=.409*Math.sin(a-1.39),lat=.7106
 const eq=229.18*(.000075+.001868*Math.cos(a)-.032077*Math.sin(a)-.014615*Math.cos(2*a)-.040849*Math.sin(2*a))
 const hour=(now.getHours()*60+now.getMinutes()+now.getSeconds()/60+eq-720)*Math.PI/720
 const alt=Math.asin(Math.sin(lat)*Math.sin(decl)+Math.cos(lat)*Math.cos(decl)*Math.cos(hour))
 const day=smooth(alt,-.14,.17),gold=1-smooth(Math.abs(alt),.01,.21)
 
 updateView()
 dayLevel=day
 sky.uniforms.rain.value=Math.max(weatherLevel,cloudLevel*.52)
 sun.position.set(-18*Math.sin(hour),4+16*Math.max(0,Math.sin(alt)),-7-9*Math.cos(hour))
 for(const lamp of ceilingLights)lamp.intensity=2.3+(1-day)*2.4+weatherLevel*.84
 sun.color.set(0xfff9ed).lerp(new T.Color(0xffc295),gold*.72)
 sun.intensity=(.23+day*1.32)*(1-.77*Math.max(weatherLevel,cloudLevel*.82))
 // Maintain a neutral task light after dark. Keep window and screen textures independent.
 bounce.intensity=.61-day*.16
 hemi.intensity=2.03+day*.37
 hemi.groundColor.set(0xffead9).lerp(new T.Color(0xf0eeed),day)
 hemi.color.set(0xfff3eb).lerp(new T.Color(0xecf5ff),day)
 $('#clock').textContent=localClock.format(now)+'  ·  '+(alt<-.12?'夜间':alt<.18?Math.sin(hour)<0?'晨曦':'黄昏':'白天')
}
daylight();setInterval(daylight,1000)
const ledges=[],limits=[],spots=[],desks=[],chair=new T.Group()
scene.add(chair)
function solid(x,z,w,d,top=1.45){limits.push([x,z,w/2+.24,d/2+.24,top])}
const opaqueWalls=[]
const blocked=(eye,point,r,top)=>hiddenByWall(opaqueWalls,eye,point,r,top)
function block(x,y,z,w,h,d,c,r=0){
 solid(x,z,w,d,y+h/2)
 const o=box(x,y,z,w,h,d,c,r)
 if(o.material.transparent)limits.at(-1).transparent=true
 if(h>=3.5&&y-h/2<.04&&!o.material.transparent){
  const east=w<d
  opaqueWalls.push({axis:east?'x':'z',across:east?'z':'x',plane:east?x:z,mid:east?z:x,half:Math.max(w,d)/2-.012})
 }
 return o
}
// Printed enamel and desk inserts use scene lighting, including shadows.
function printSign(text,w,h,paper=false){
 const width=1024,height=Math.round(width*h/w)
 const {map}=panel(width,height,g=>{
 const gradient=g.createLinearGradient(0,0,width,height*.75)
 const colors=paper?['#efe8d7','#fffdf6','#eee5d6']:['#b69a6b','#eddbb1','#c7ac7d','#f5e4bc','#bda173']
 colors.forEach((c,i)=>gradient.addColorStop(i/(colors.length-1),c))
 g.fillStyle=gradient;g.fillRect(0,0,width,height)
 for(let i=0;i<height;i++){g.fillStyle='rgba(255,248,225,'+rnd()*.1+')';g.fillRect(0,i,width,1)}
 const tech=paper||w<1
 g.font=(tech?'600 ':'500 ')+Math.round(height*(tech?.43:.68))+'px '+(tech?'Manrope':'Fraunces')
 g.textAlign='center';g.textBaseline='alphabetic'
 const bounds=g.measureText(text),y=(height+bounds.actualBoundingBoxAscent-bounds.actualBoundingBoxDescent)/2
 g.fillStyle='#fffbde';g.fillText(text,width/2,y+2,width*.81)
 g.fillStyle='#211c16';g.fillText(text,width/2,y,width*.81)
 if(!tech){
 for(const x of [42,width-42]){
 g.fillStyle='#675239';g.beginPath();g.arc(x,height/2,7,0,2*Math.PI);g.fill()
 g.fillStyle='#fbeac1';g.fillRect(x-5,height/2-1,10,2)
 }
 }
 })
 map.anisotropy=renderer.capabilities.getMaxAnisotropy()
 map.minFilter=T.LinearMipmapNearestFilter
 return new T.MeshStandardMaterial({map,roughness:.54,metalness:.08,emissiveMap:map,emissive:0xffffff,emissiveIntensity:.23})
}
function label(text,x,y,z,w,h,flip=false){
 const m=display(x,y,z,w,h,printSign(text,w,h))
 if(flip)m.rotation.y=Math.PI
 m.receiveShadow=true
 return m
}
async function finish(name,x,y,roughness){
 const [map,normalMap]=await Promise.all(['Diffuse','nor_gl'].map(k=>tex.loadAsync('/assets/'+name+k+'.jpg')))
 for(const t of [map,normalMap]){
 t.wrapS=t.wrapT=T.RepeatWrapping;t.repeat.set(x,y);t.anisotropy=4
 }
 map.colorSpace=T.SRGBColorSpace
 return new T.MeshStandardMaterial({map,normalMap,normalScale:new T.Vector2(.29,.29),roughness})
}
const [timberMat,stone,veneer]=await Promise.all([finish('herringbone_parquet',12,3.43,.44),finish('terrazzo_tiles',14,1.18,.36),finish('white_oak_veneer',1,1,.48)])
const gallery=timberMat.clone()
gallery.map=timberMat.map.clone();gallery.map.repeat.set(13,.72);gallery.normalMap=timberMat.normalMap.clone();gallery.normalMap.repeat.copy(gallery.map.repeat)
const carpetTiles=panel(512,512,g=>{
 for(let j=0;j<4;j++)for(let k=0;k<4;k++){
 g.save();g.translate(j*128+64,k*128+64);if((j+k)%2)g.rotate(Math.PI/2)
 for(let i=0;i<128;i++){
 const h=Math.round(158+15*rnd()+2*Math.sin(i*.39)+2*Math.cos(j*3+k))
 g.fillStyle='rgb('+(h+11)+','+(h+6)+','+h+')';g.fillRect(i-64,-64,1,128)
 }
 g.restore()
 }
}).map
carpetTiles.repeat.set(21,7.5);carpetTiles.wrapS=carpetTiles.wrapT=T.RepeatWrapping;carpetTiles.anisotropy=4
carpet.map=carpet.bumpMap=carpetTiles;carpet.bumpScale=.0006;carpet.roughness=.96
const warm='#fff2db',walnut=veneer,felt=surface('#b8a999',3,19)
const ash=walnut.clone()
ash.color.set(0xfff7ed)
ash.emissive.set(0xbca489);ash.emissiveIntensity=.34
const acoustic=surface('#c6c9c8',3,16)
const millwork=surface('#a7acad',2,8)
const diffuser=panel(256,256,g=>{
 const glow=g.createRadialGradient(128,128,9,128,128,156)
 glow.addColorStop(0,'#fffef9');glow.addColorStop(.58,'#eeeee9');glow.addColorStop(1,'#dfdfda')
 g.fillStyle=glow;g.fillRect(0,0,256,256)
}).map
diffuser.wrapS=diffuser.wrapT=T.RepeatWrapping;diffuser.repeat.set(20,8.8)
const ceiling=new T.MeshStandardMaterial({map:diffuser,roughness:.97,emissive:0x605f59})

// North wing: two banks of studios, a cross aisle, and a continuous window gallery.
const studioWhite=new T.MeshStandardMaterial({color:0xeae9e3,emissive:0x3c4142,roughness:.86})
const trim=0x52585c
const roomPaint=studioWhite.clone()
const plaster=new T.MeshStandardMaterial({color:0xefece6,emissive:0x534f48,roughness:.91})
const oakFloor=timberMat.clone()
oakFloor.color.set(0xf2e6d5)
for(const key of ['map','normalMap']){
 oakFloor[key]=timberMat[key].clone()
 oakFloor[key].repeat.set(13,4.784)
 oakFloor[key].anisotropy=8
}
box(0,-.055,-8.2,50,.11,18.4,oakFloor)
box(0,-.055,-19.2,50,.11,3.6,gallery)
// Large honed slabs, staggered joints and inset metal thresholds.
const galleryTile=panel(1024,512,g=>{
 g.fillStyle='#c9c1b5';g.fillRect(0,0,1024,512)
 let seed=33
 const sample=()=>((seed=seed*16807%2147483647)/2147483647)
 for(let i=0;i<47000;i++){
 g.fillStyle=i%3?'#ffeec629':'#462d181c'
 g.fillRect(1024*sample(),512*sample(),sample()**5*7+1,2*sample())
 }
 for(let i=0;i<2;i++)for(let j=-1;j<2;j++){
 g.strokeStyle='#66584799';g.lineWidth=2
 g.strokeRect(512*j+256*i,i*256,512,256)
 g.fillStyle='#faf1dd12';if((i+j)%2)g.fillRect(512*j+i*256,256*i,512,256)
 }
}).map
galleryTile.repeat.set(12,2);galleryTile.wrapS=galleryTile.wrapT=T.RepeatWrapping;galleryTile.anisotropy=8
box(0,-.055,2.75,42,.11,3.5,new T.MeshStandardMaterial({map:galleryTile,roughness:.52}))
for(const z of [1.17,4.33])box(0,.001,z,42,.002,.022,0x9a8053)
box(0,-.055,8.75,42,.11,8.5,timberMat)
box(0,3.675,-15.1,50,.17,11.8,ceiling)
box(0,3.675,-1.82,50,.17,5.64,ceiling)
// A double-height commons between the two studio banks. Keep the through
// aisle at z=-7.5 and the existing window promenade free for staff.
const snow=new T.MeshStandardMaterial({color:0xe9ebea,roughness:.69})
const aluminum=new T.MeshStandardMaterial({color:0x939ea7,metalness:.32,roughness:.32})
const mullion=0x32383e
const guardGlass=new T.MeshPhysicalMaterial({color:0xb7d7e1,transparent:true,opacity:.19,roughness:.19,depthWrite:false,side:T.DoubleSide})
const roofMap=panel(512,256,g=>{
 const a=g.createLinearGradient(0,0,0,256)
 for(const [y,c] of [[0,'#d0e0ef'],[.46,'#eef7ff'],[1,'#ffffff']])a.addColorStop(y,c)
 g.fillStyle=a;g.fillRect(0,0,512,256)
}).map
const roofLight=new T.MeshBasicMaterial({map:roofMap,color:0xf6fbff})
const roofDusk=new T.Color(0x283953)
function roofTime(){
 const hour=new Date().getHours()
 const tint=hour<6||hour>=20?roofDusk:hour===6||hour===19?new T.Color(0xf1d9c4):new T.Color(0xf8fcff)
 roofLight.color.copy(tint).multiplyScalar(1-.32*weatherLevel)
}
roofTime();setInterval(roofTime,30000)
// Exposed bridge stringers and a continuous glazed roof lantern.
box(0,7.68,-6.95,50,.14,4.26,roofLight)
for(const side of [-1,1]){
 const z=-6.95+side*2.125
 box(0,7.62,z+side*1.76,50,.19,3.52,snow)
 box(0,7.37,z,50,.44,.185,snow)
 box(0,6.96,z+side*.08,50,.51,.066,roofLight)
 box(0,6.67,z,50,.086,.12,aluminum)
 box(0,6.52,z+side*1.92,50,.17,3.77,plaster)
 box(0,5.12,z+side*3.77,50,3.15,.12,roomPaint)
 const line=z+side*.17
 box(0,3.62,line,50,.31,.26,aluminum)
 box(0,3.505,line-side*.142,50,.023,.015,mullion)
 for(const [cx,len] of (side===1?[[-11.95,26.1],[13.56,22.88]]:[[0,50]])){
 box(cx,3.832,line,len,.14,.168,mullion)
 box(cx,4.392,line,len,1.01,.023,guardGlass)
 box(cx,4.915,line,len,.043,.052,mullion)
 }
 box(0,6.399,line+side*1.26,50,.037,.055,'#fffef8')
 for(let x=-25;x<=25;x+=2.5){
 box(x,4.385,line,.011,1.032,.03,aluminum)
 box(x,6.96,z+side*.08,.054,.61,.083,mullion)
 if(x%5)continue
 box(x,5.072,line+side*2.67,.26,2.85,.26,snow)
 box(x,5.086,line+side*2.89,.039,2.83,.067,mullion)
 box(x,5.089,line+side*2.917,4.97,2.81,.017,guardGlass)
 box(x,6.27,line+side*1.45,.2,.31,3.99,snow)
 }
 for(let x=-22;x<24;x+=8){
 box(x,4.06,line+side*2.29,3.31,.079,.74,ash)
 for(const dx of [-1.4,1.4])box(x+dx,3.926,line+side*2.29,.06,.47,.61,snow)
 for(const dx of [-.85,.45])box(x+dx,4.36,line+side*2.29,.58,.35,.055,mullion,.015)
 }
}
for(const s of [-1,1]){
 box(25*s,5.53,-6.95,.17,4.29,12.08,roomPaint)
 box(24.89*s,5.84,-6.95,.051,2.51,4.12,roofLight)
 for(let k=-2;k<=2;k++)box(24.85*s,5.84,-6.95+k*1.02,.077,2.54,.037,mullion)
}
for(let x=-25;x<=25;x+=2.5){
 box(x,7.53,-6.95,.074,.138,4.3,aluminum)
 if(x%5===0)box(x,6.651,-6.95,.208,.294,4.51,snow)
}
for(const x of [-16.9,6.7,20.1]){
 box(x,3.614,-6.95,1.87,.247,4.61,aluminum)
 box(x,3.482,-6.95,1.74,.034,4.62,plaster)
 for(const s of [-1,1]){
 box(x+s*.91,3.497,-6.95,.115,.116,4.62,mullion)
 box(x+s*.91,4.286,-6.95,.026,1.13,4.51,guardGlass)
 box(x+s*.91,4.875,-6.95,.06,.047,4.56,mullion)
 box(x+s*.714,3.46,-6.95,.037,.018,4.48,'#fffdf3')
 }
}
const boards=walnut.clone()
boards.map=veneer.map.clone();boards.map.repeat.set(13,3)
boards.normalMap=veneer.normalMap.clone();boards.normalMap.repeat.copy(boards.map.repeat)
boards.roughness=.46
boards.onBeforeCompile=shader=>{
 shader.fragmentShader=shader.fragmentShader.replace('#include <map_fragment>',`
 vec2 plankUV=vMapUv;
 float row=floor(plankUV.y*8.);
 plankUV.x+=fract(sin(row*79.31)*355.72);
 vec2 edge=abs(fract(plankUV*vec2(1.,8.))-.5);
 float seam=smoothstep(.488,.5,edge.y)+smoothstep(.498,.5,edge.x);
 vec3 grain=texture2D(map,plankUV.yx).rgb;
 float l=dot(grain,vec3(.28,.54,.18));
 diffuseColor.rgb*=vec3(.165,.118,.092)+l*vec3(.89,.774,.724);
 diffuseColor.rgb*=1.-.124*seam+.076*sin(row*42.7);
 `)
}
box(0,-.054,-6.97,50,.11,4.93,boards)
const brassTube=panel(512,256,g=>{
 const grad=g.createLinearGradient(0,0,0,256)
 for(const [u,c] of [[0,'#51575f'],[.21,'#f8fcff'],[.26,'#9ea5b3'],[.39,'#474751'],[.55,'#ddd9cf'],[.6,'#675e58'],[.8,'#a58e76'],[1,'#322d29']])grad.addColorStop(u,c)
 g.fillStyle=grad;g.fillRect(0,0,512,256)
 for(let i=0;i<15;i++){g.fillStyle=i%3?'#f7fbffe0':'#121a2399';g.fillRect(36*i,68,24,81)}
}).map
brassTube.mapping=T.EquirectangularReflectionMapping
const inox=new T.MeshStandardMaterial({color:0xd7d4d0,envMap:brassTube,envMapIntensity:.81,metalness:.91,roughness:.26})
// A rolled stainless steel tube with ring seams and a flared landing.
const slidePath=new T.CatmullRomCurve3([[1.62,4.37,-3.84],[1.62,4.33,-4.8],[1.78,3.91,-5.33],[2.58,2.85,-5.81],[3.17,1.36,-6.12],[3.56,.794,-6.29],[4.23,.541,-6.36],[4.94,.528,-6.37]].map(a=>new T.Vector3(...a)))
const slideBody=new T.TubeGeometry(slidePath,84,.468,48,false)
mesh(slideBody,inox,0,0,0)
const hoop=new T.TorusGeometry(.472,.015,10,56)
for(const t of [0,.148,.325,.537,.749,.922,1]){
 const p=slidePath.getPointAt(t)
 mesh(hoop,inox,...p.toArray()).quaternion.setFromUnitVectors(new T.Vector3(0,0,1),slidePath.getTangentAt(t))
}
const tubeLining=new T.MeshStandardMaterial({color:0x444144,side:T.BackSide,roughness:.51})
mesh(new T.TubeGeometry(slidePath,48,.458,36,false),tubeLining,0,0,0)
mesh(new T.CircleGeometry(.464,40),mullion,1.62,4.37,-3.84).rotation.y=Math.PI
solid(4.07,-6.36,1.86,1,1.22)
solid(2.859,-5.98,1.08,1.17,2.94)
shadow(3.81,.006,-6.19,4.85,1.67)
box(0,-.043,-22.16,50,.046,.12,metal)
box(0,3.675,7,42,.17,12,plaster)
box(0,1.8,13,42,3.6,.13,wall)
box(0,-.145,-21.57,50,.16,1.28,0x585555)
box(0,3.71,-21.54,50,.16,1.22,0x807971)
for(let x=-25;x<=25;x+=2.5){
 box(x,1.8,-21.37,.069,3.72,.64,0x5a5855)
 box(x,1.8,-21,.079,3.6,.15,trim)
}
// A clear collision surface at the facade keeps the skyline intact.
const facade=box(0,1.8,-21,50,3.48,.025,new T.MeshBasicMaterial({colorWrite:false,depthWrite:false,transparent:true,opacity:0}))
for(const y of [.09,3.48])box(0,y,-21,50,.18,.22,trim)
const vanityLight=new T.PointLight(0xffeddb,1.36,3.75,2)
vanityLight.position.set(11.99,2.18,8.36);scene.add(vanityLight)
for(const s of [-1,1]){
 box(21*s,1.8,7,.14,3.6,12,0x233038)
 for(let i=0;i<48;i++)box(20.9*s,1.8,1+i*.25,.11,3.6,.12,walnut)
 box(25*s,1.8,-10,.14,3.6,22,roomPaint)
 box(23*s,1.8,1,4.1,3.6,.14,roomPaint)
 // Align the end walls with the clear atrium lane.
 const signZ=-6.68
 box(24.9*s,1.79,signZ,.14,1.33,4.6,trim)
 label('智能体办公室',24.81*s,1.79,signZ,4.5,.81).rotation.y=-s*Math.PI/2
 box(24.9*s,.085,-10,.07,.17,22,trim)
}
for(const z of [-20.25,-17.1,1,4.35,12.63]){
 const w=z<0?50:42
 box(0,3.48,z,w,.16,.28,plaster)
 box(0,3.39,z,w,.018,.071,z<0?'#f3f8ff':warm)
}
for(const z of [1,4.49,-17.4])box(0,.003,z,z<0?50:42,.006,.017,0xb49c72)
for(const x of [-16,-8,0,8,16]){
 const l=new T.PointLight(0xffedd7,3.1,6,2);l.position.set(x,3.07,8);scene.add(l);ceilingLights.push(l)
 for(const z of [2.56,8.6,11.6])for(const k of [-2.75,0,2.75]){
 mesh(new T.CylinderGeometry(.109,.109,.061,20),0x30302e,x+k,3.547,z)
 mesh(new T.CylinderGeometry(.077,.077,.012,20),warm,x+k,3.511,z)
 }
}
// Continuous plaster ceiling with slim recessed lighting along the aisles.
const recess=0xa99880
for(const x of [-20,-10,0,10,20]){
 for(const s of [-1,1]){
 const a=x+s*3.51
 for(const [center,length] of [[-1.85,5.53],[-12.87,7.28]]){
 box(a,3.571,center,.106,.041,length,recess)
 box(a,3.547,center,.057,.009,length,'#fffefa')
 }
 }
  for(const z of [-4.3,-10.2,-14.3]){
 for(const s of [-1,1])for(let j=-1;j<=1;j++){
 const u=x+s*2.39+j*.179
 mesh(new T.CylinderGeometry(.059,.059,.022,20),0x8f806f,u,3.577,z)
 mesh(new T.CylinderGeometry(.042,.042,.009,20),'#fffaeb',u,3.563,z)
 }
 }
}
function podZ(zone,bay){
 return (bay?[-13.65,-12.55,-13.45,-12.68,-11.98]:[-2.52,-2.89,-2.9,-2.92,-2.51])[zone]
}
const officeStrips=new T.MeshBasicMaterial()
function officeLight(){
 const night=1-dayLevel
 officeStrips.color.set(0xdadfe0).lerp(new T.Color(0xffe0b7),night)
}
officeLight();setInterval(officeLight,1000)
// Low-profile suspended lights along the project tables. Recessed air returns over the aisle.
for(let x=-20;x<=20;x+=10){
 for(const z of [podZ(x/10+2,0),podZ(x/10+2,1)]){
 box(x,3.178,z,6.71,.072,.154,0x292b2a)
 box(x,3.139,z,6.623,.01,.118,officeStrips)
 for(const off of [-2.9,0,2.9])rod([x+off,3.208,z],[x+off,3.59,z],.005,black)
 }
 for(const z of [-15.99]){
 box(x,3.54,z,2.405,.026,.274,0x625e57)
 for(let j=-3;j<=3;j++)box(x,3.522,z+j*.035,2.37,.021,.019,0xc5c0b6)
 }
}
// Longitudinal oak baffles frame the concourse without lowering the doorway clearance.
for(const s of [-1,1])for(let k=0;k<7;k++){
 box(0,3.501,2.7+s*(.727+k*.105),41.7,.137,.063,walnut)
}
// Curved blades with a raised midrib, thin folded edges and paired lateral veins.
const leafPaint=panel(256,512,g=>{
 const shade=g.createLinearGradient(0,0,256,0)
 for(const [x,c] of [[0,'#a8b786'],[.35,'#d2daba'],[.49,'#869d6b'],[.5,'#eef1ba'],[.52,'#cad9ad'],[1,'#97a97b']])shade.addColorStop(x,c)
 g.fillStyle=shade;g.fillRect(0,0,256,512)
 for(const side of [-1,1])for(let j=0;j<26;j++){
 g.strokeStyle='rgba(244,238,181,.32)';g.lineWidth=1.4
 g.beginPath();g.moveTo(128,j*21+12);g.quadraticCurveTo(128+side*85,j*21-12,128+side*129,j*21-55);g.stroke()
 }
}).map
const greens=[0x487453,0x6e9659,0x305f47,0x789568,0x375f42].map(color=>new T.MeshStandardMaterial({map:leafPaint,color,side:T.DoubleSide,roughness:.47}))
function blade(broad){
 const geo=new T.PlaneGeometry(1,1,6,16),v=geo.attributes.position
 for(let i=0;i<v.count;i++){
 const u=2*v.getX(i),t=v.getY(i)+.5
 const w=Math.pow(Math.max(0,Math.sin(Math.PI*t)),broad?.62:.91)*(1.12-.29*t)
 v.setXYZ(i,u*w*.5+.075*Math.sin(t*5),t-.13*t*t,.09*w*Math.abs(u)+.025*w*Math.cos(6*u)+t*t*.28)
 }
 geo.computeVertexNormals();return geo
}
const frond=blade(false),sprig=blade(true)
// Independent potting mix texture, uneven surface and scattered bark/perlite.
let grainSeed=361
function grain(){grainSeed=grainSeed*16807%2147483647;return grainSeed/2147483647}
const compost=panel(512,512,g=>{
 g.fillStyle='#33251d';g.fillRect(0,0,512,512)
 for(let i=0;i<52000;i++){
 const shade=grain(),x=grain()*512,y=grain()*512,r=.6+grain()**4*5
 g.fillStyle=shade>.992?'#ae9880':shade>.82?'#705541':shade>.46?'#493325':shade>.18?'#38251b':'#201711'
 g.beginPath();g.ellipse(x,y,r*1.34,r*.64,grain()*Math.PI,0,Math.PI*2);g.fill()
 }
}).map
compost.wrapS=compost.wrapT=T.RepeatWrapping;compost.anisotropy=8
const grit=new T.DodecahedronGeometry(1,0),chips=[0x432c1f,0x261d17,0x67513b,0x886747,0xd0c4a9]
function soil(x,z,w){
 const map=compost.clone();map.repeat.set(w/.48,1)
 const surface=new T.PlaneGeometry(w-.048,.428,Math.ceil(w*35),16),v=surface.attributes.position
 for(let i=0;i<v.count;i++)v.setZ(i,.005*Math.sin(v.getX(i)*19+v.getY(i)*14)+.008*grain())
 surface.computeVertexNormals()
 mesh(surface,new T.MeshStandardMaterial({map,bumpMap:map,bumpScale:.004,roughness:1,side:T.DoubleSide}),x,.617,z).rotation.x=-Math.PI/2
 for(let i=0;i<185*w;i++){
 const n=grain(),r=.003+.009*grain(),k=n>.943?4:n>.81?3:n>.53?2:n>.23?1:0
 const a=mesh(grit,chips[k],x+(grain()-.5)*(w-.09),.622+grain()*.006,z+(grain()-.5)*.395)
 a.scale.set(r*(k===3?2.2:1),r*.64,r*.72);a.rotation.set(grain(),6*grain(),.46*grain())
 }
}
function planter(x,z,w=1.18){
 block(x,.302,z,w,.604,.49,0x272f2e,.022)
 for(const d of [-1,1]){
 box(x,.617,z+d*.231,w,.046,.028,0x252c29,.006)
 box(x+d*(w/2-.014),.617,z,.028,.046,.444,0x252c29,.006)
 }
 soil(x,z,w)
 for(const y of [.055,.594])box(x,y,z,w+.004,.009,.495,0x96876a,.004)
 const clumps=Math.ceil(w*3.2)
 for(let j=0;j<clumps;j++){
 const px=x+w*((j+.5)/clumps-.5),pz=z+.096*Math.cos(j*2.48+x)
 for(let k=0;k<9;k++){
 const a=k*2.4+x+j*1.6,layer=k/8,h=(.36+.55*layer)*(.77+.24*grain())
 const dx=Math.sin(a),dz=Math.cos(a),spread=(.137-.09*layer)
 const y=.623+h*.44
 rod([px,.61,pz],[px+dx*spread,y,pz+dz*spread],.0045,greens[(j+k)%5])
 const leaf=mesh(sprig,greens[(j*3+k)%5],px+dx*spread,y-.004,pz+dz*spread)
 leaf.scale.set(.098+.071*grain(),h*.79,h*.52)
 leaf.rotation.set(1.04-layer*.91+.17*grain(),a,.24*Math.sin(a),'YXZ')
 }
 }
 shadow(x,.012,z,w*1.75,1.45)
}
// The entire north edge is a pedestrian promenade.
for(const x of [-20,-10,10]){
 block(x,.49,-20.5,4.6,.98,.62,walnut,.045)
 box(x,1,-20.5,4.65,.074,.71,oak,.034)
 for(const k of [-1.4,0,1.4]){
 const u=x+k
 solid(u,-19.74,.44,.44)
 rod([u,.06,-19.74],[u,.65,-19.74],.046,metal)
 oval(u,.055,-19.74,.24,.035,.24,dark)
 oval(u,.66,-19.74,.23,.071,.23,felt)
 }
}
for(const x of [-15,5])planter(x,-20.57,1.6)
const ice=new T.MeshStandardMaterial({transparent:true,opacity:.17,color:0x98cdd5,roughness:.12,depthWrite:false})
function partition(x,z,w,d,mat=ice){
 block(x,1.78,z,w,3.56,d,mat)
 for(const y of [.052,3.505,1.25])box(x,y,z,w+.023,y===1.25?.028:.095,d+.023,y===1.25?metal:dark)
 for(const k of [-.5,0,.5])box(x+k*w,1.78,z+k*d,.075,3.56,.075,dark)
}
// West: open cafe sharing a serving counter with the lounge.
partition(-8,10.45,.1,5.1,walnut)
partition(-8,5.59,.1,1.32)
partition(1,9,.12,8,walnut)
partition(-18,5,6,.1)
partition(-9.65,5,3.3,.1)
partition(-.65,5,3.3,.1)
for(const [x,text] of [[-13,'Dining'],[-3.5,'Lounge'],[6.7,'Fitness'],[17.3,'Restrooms']]){
 box(x,2.94,4.95,1.86,.355,.12,dark)
 label(text,x,2.94,4.88,1.83,.34,true)
 for(const k of [-1,1])rod([x+k*.72,3.56,4.95],[x+k*.72,3.11,4.95],.012,metal)
}
// East: buffered gym entrance, separate washroom vestibule and privacy return.
partition(1.94,6,.12,2)
partition(3.77,6.96,3.69,.12)
partition(9.65,6.96,3.48,.12)
partition(11.4,9.72,.12,6.56,wall)
partition(13.77,5,4.75,.11,wall)
partition(19.9,5,2.2,.11,wall)
partition(11.4,5.79,.12,1.58,wall)
partition(16.37,6.58,4.97,.16,walnut)
function cutStone(u,v,tint){
 const m=stone.clone()
 for(const key of ['map','normalMap']){
 m[key]=stone[key].clone();m[key].repeat.set(u,v)
 }
 m.color.set(tint);return m
}
const limestone=cutStone(1.3,.53,0xf2ede2),brass=new T.MeshStandardMaterial({color:0xc09a66,roughness:.32,metalness:.46})
box(16.1,.011,9,9.2,.02,7.9,cutStone(3,2.6,0xe2e3df))
box(11.48,1.79,9.72,.037,3.53,6.55,cutStone(2.5,1.4,0xf1e9dc))
for(const y of [.09,3.39])box(11.51,y,9.72,.042,.072,6.52,brass)
for(const x of [13.5,16.28,19.06]){
 const start=x<15?11.42:x-1.39,end=x>18?21:x+1.39
 box((start+end)/2,1.78,12.89,end-start,3.56,.07,cutStone(1,1,0xcabca9))
 box(x,1.23,12.82,2.7,.043,.19,walnut,.012)
 box(x,1.196,12.77,2.64,.012,.04,warm)
 shadow(x,.024,11.82,1.24,1.88)
}
label('←   MEN       /       WOMEN   →',16.48,1.68,6.48,3.61,.42,true)
// Two separate entrances behind the privacy screen.
partition(17.67,10.43,.14,5.05,walnut)
partition(15.99,7.94,3.36,.12,walnut)
partition(18.18,7.94,.96,.12,walnut)
partition(20.37,7.94,1.2,.12,walnut)
partition(12.27,6.77,1.65,.09,walnut)
for(const [x,sign] of [[13.532,'MEN'],[19.212,'WOMEN']]){
 box(x,2.99,7.94,1.63,1.16,.145,walnut)
 label(sign,x,2.685,7.851,1.05,.291,true)
 box(x,2.42,7.84,1.15,.024,.025,warm)
}
// A continuous privacy screen with a pocket for each sliding panel.
for(const [left,right] of [[11.44,13.69],[14.73,16.47],[17.51,19.25],[20.29,21.02]]){
 const x=(left+right)*.5
 block(x,1.12,10.36,right-left,2.24,.09,walnut)
 box(x,.061,10.36,right-left,.096,.101,dark)
}
box(16.23,2.272,10.385,9.56,.108,.184,walnut)
box(16.23,2.937,10.36,9.56,1.254,.093,walnut)
box(16.23,2.223,10.384,9.56,.019,.189,brass)

for(const z of [6.6,8.65,10.7])planter(-20.2,z,.86)
for(const x of [-6.85,-.33])planter(x,12.42)
for(let i=0;i<51;i++)box(-7.6+i*.16,1.78,12.85,.075,3.56,.12,walnut)
box(-3.5,.023,9.4,8.3,.038,4.8,felt,.013)
for(const x of [-6.8,-.4]){
 rod([x,.04,11.87],[x,1.92,11.87],.025,metal)
 mesh(new T.CylinderGeometry(.25,.35,.43,24),warm,x,1.83,11.87)
}
label('智能体办公室',3.36,1.93,6.86,2.5,.45,true)
block(3.63,.52,5.5,3.15,1.04,.81,walnut,.066)
box(3.63,1.066,5.5,3.23,.056,.9,0xeee6d4,.024)
box(3.63,.92,5.08,3.05,.024,.023,warm)
planter(9.5,6.38,2.72)
planter(12.04,4.47,1.02)
// Dining tables, kitchen and pendant lights
for(const x of [-15.5,-10.5])for(const z of [7.1,10.3]){
 shadow(x,.005,z,4,3)
 block(x,.764,z,2.25,.09,1.08,walnut,.026)
 box(x,.712,z,2.19,.017,1.03,brass,.007)
 for(const d of [-1,1]){
 box(x+d*.61,.812,z,.627,.005,1.002,felt,.002)
 for(const side of [-1,1]){
 const a=x+d*.61,b=z+side*.28
 box(a-.213,.824,b,.074,.015,.222,0xe5d6bf,.006)
 rod([a-.213,.836,b-.068],[a-.213,.836,b+.05],.005,metal)
 for(let k=-1;k<=1;k++)rod([a-.213+k*.007,.836,b+.046],[a-.213+k*.007,.836,b+.091],.002,metal)
 shadow(a,.817,b,.48,.41)
 }
 }
 for(const d of [-1,1]) {
 const a=x+d*.252
 mesh(new T.CylinderGeometry(.032,.026,.085,24),d>0?0x363731:0xb49a74,a,.853,z)
 oval(a,.896,z,.031,.014,.031,brass)
 }
 for(const s of [-1,1]){
 box(x+s*.85,.36,z,.11,.72,.81,dark)
 block(x,.424,z+s*.91,2.12,.16,.45,0x92634a,.058)
 for(const k of [-1,1])box(x+k*.85,.18,z+s*.91,.1,.36,.35,dark)
 }
 rod([x,3.55,z],[x,2.32,z],.013,dark)
 mesh(new T.CylinderGeometry(.12,.35,.26,32),dark,x,2.25,z)
 oval(x,2.12,z,.24,.035,.24,'#fff0bc')
}
// Small static assemblies are culled by area. Moving parts and glass stay independent.
function fitOut(build){
 const start=scene.children.length
 build()
 const groups=new Map()
 for(const o of scene.children.slice(start)){
 if(!o.isMesh||o.material.transparent)continue
 if(!groups.has(o.material))groups.set(o.material,[])
 o.updateMatrix();groups.get(o.material).push(o.geometry.clone().applyMatrix4(o.matrix))
 scene.remove(o)
 }
 for(const [mat,parts] of groups){
 mesh(mergeGeometries(parts),mat,0,0,0)
 for(const part of parts)part.dispose()
 }
}
function turned(points,n=32){return new T.LatheGeometry(points.map(p=>new T.Vector2(...p)),n)}
function bend(path,r,c){
 return mesh(new T.TubeGeometry(new T.CatmullRomCurve3(path.map(p=>new T.Vector3(...p))),24,r,8),c,0,0,0)
}
function inset(x,y,z,w,h,mat){
 const o=display(x,y,z,w,h,mat);o.rotation.y=Math.PI;return o
}
const quartz=new T.MeshStandardMaterial({map:panel(768,384,g=>{
 g.fillStyle='#e0d7c8';g.fillRect(0,0,768,384)
 for(let j=0;j<18000;j++){
 g.fillStyle=j%3?'#fff8e524':'#6749371b'
 g.fillRect(768*grain(),384*grain(),grain()*3.5,grain()*2)
 }
}).map,roughness:.43})
const smoked=walnut.clone();smoked.color.set(0xfff9f1);smoked.emissive.set(0x695644)
const ceramic=new T.MeshStandardMaterial({color:0xf2ebd9,roughness:.21})
const celadon=new T.MeshStandardMaterial({color:0x739490,roughness:.26})
const graphite=new T.MeshStandardMaterial({color:0x25292b,metalness:.18,roughness:.32})
const nickel=new T.MeshStandardMaterial({color:0xb8b5ac,metalness:.42,roughness:.24})
// Soft reflected strips on convex metal edges, including the sink arch.
nickel.onBeforeCompile=shader=>{
 shader.fragmentShader=shader.fragmentShader.replace('#include <opaque_fragment>',`
 vec3 ray=reflect(-normalize(vViewPosition),normal);
 float glint=pow(abs(dot(ray,normalize(vec3(.85,.25,.45)))),12.);
 outgoingLight+=vec3(.54,.5,.43)*glint+.16*pow(abs(ray.y),8.);
 #include <opaque_fragment>`)
}
const bowlWare=turned([[.048,0],[.058,.005],[.095,.04],[.103,.074],[.101,.077],[.097,.076],[.09,.044],[.05,.014],[0,.014]])
const plateWare=turned([[.065,0],[.07,.004],[.122,.021],[.124,.024],[.12,.026],[.073,.012],[0,.012]])
const teaWare=turned([[.029,0],[.034,.004],[.041,.041],[.043,.092],[.042,.095],[.039,.095],[.037,.021],[.03,.009],[0,.009]],24)
const teaLoop=new T.TorusGeometry(.025,.005,6,20)
// Keep each vessel independent of static counter batching. Only a registered
// architectural pane may receive a full-size fracture pattern.
const cups=[],cupIndex=new WeakMap()
function breakable(root,center,material,machine=null){
 const record={root,center,material,machine,broken:0}
 cups.push(record);root.traverse(o=>cupIndex.set(o,record))
 return record
}
function teacup(x,y,z,c){
 const holder=new T.Group();scene.add(holder);holder.position.set(x,y,z)
 mesh(teaWare,c,0,0,0,holder)
 mesh(teaLoop,c,.046,.054,0,holder)
 breakable(holder,new T.Vector3(x,y+.048,z),c)
}
const backsplash=panel(1536,256,g=>{
 g.fillStyle='#6e6a61';g.fillRect(0,0,1536,256)
 for(let j=0;j<5;j++)for(let i=0;i<112;i++){
 g.fillStyle=['#c7bda9','#d0c9b6','#b5b4a6','#c0bcae'][Math.floor(grain()*4)]
 g.fillRect(i*14,j*54,13,53)
 g.fillStyle='#fff6d54d';g.fillRect(i*14,j*54,1.5,53)
 }
 const light=g.createLinearGradient(0,0,0,256)
 for(const [t,c] of [[0,'#241c16cc'],[.37,'#241e1abe'],[.405,'#fff2c3fb'],[.6,'#ffcc8375'],[.88,'#653a1626'],[1,'#24180da6']])light.addColorStop(t,c)
 g.fillStyle=light;g.fillRect(0,0,1536,256)
});backsplash.transparent=false
fitOut(()=>{
 block(-13,.48,12.35,9,.96,.85,graphite)
 box(-13,.98,12.35,9.1,.06,.96,quartz,.009)
 box(-13,.93,11.895,8.99,.013,.021,brass)
 inset(-13,1.8,12.846,9,1.58,backsplash)
 for(let i=0;i<12;i++){
 const x=-17.125+i*.75
 if(i!==1&&i!==2)for(const [y,h] of [[.307,.403],[.64,.241],[.854,.16]]){
 box(x,y,11.912,.742,h,.048,smoked,.005)
 box(x,y+h/2-.04,11.857,.32,.013,.018,brass)
 for(const d of [-1,1])box(x+d*.14,y+h/2-.04,11.878,.012,.012,.035,brass)
 }
 if(i>=4&&i<=7)continue
 box(x,2.447,12.642,.744,.954,.46,smoked,.009)
 box(x,2.461,12.391,.74,.918,.05,smoked,.008)
 box(x,1.957,12.597,.743,.011,.025,warm)
 }
 box(-13,2.454,12.811,3,.945,.08,smoked)
 for(const h of [1.991,2.455,2.904]){
 box(-13,h,12.585,3,.045,.449,smoked,.008)
 box(-13,h-.026,12.525,2.98,.008,.019,warm)
 }
 for(let j=0;j<2;j++)for(let i=0;i<9;i++){
 const x=-14.235+i*.309,y=2.014+j*.464
 const c=(i+j)%3?ceramic:celadon
 if(i<3+j)for(let k=0;k<5+i;k++)mesh(plateWare,c,x,y+k*.013,12.58)
 else if(i<6)for(let k=0;k<3;k++)mesh(bowlWare,c,x,y+.028*k,12.58)
 else for(const a of [-.07,.07])teacup(x+a,y,12.54,c)
 }
 // Black glass under-counter appliances and brushed control bezels.
 for(const x of [-16.375,-15.625]){
 box(x,.516,11.862,.734,.81,.068,graphite,.012)
 box(x,.473,11.825,.65,.564,.016,black,.007)
 for(let k=0;k<7;k++)box(x,.288+k*.046,11.815,.544,.005,.004,0x2d3135)
 box(x,.733,11.786,.578,.031,.041,nickel,.011)
 for(const s of [-1,1]){
 box(x+s*.26,.729,11.809,.028,.033,.05,nickel)
 mesh(new T.CylinderGeometry(.037,.037,.038,24),nickel,x+s*.237,.86,11.817).rotation.x=-Math.PI/2
 }
 inset(x,.858,11.825,.205,.065,panel(198,56,g=>{
 g.fillStyle='#10151a';g.fillRect(0,0,198,56);g.fillStyle='#fff1ce';g.font='32px monospace';g.fillText('180°',58,40)
 }))
 }
 box(-16,1.014,12.335,1.4,.008,.68,graphite)
 for(const x of [-16.48,-16,-15.52])for(const z of [12.19,12.49])
 mesh(new T.TorusGeometry(.124,.002,4,32),nickel,x,1.019,z).rotation.x=Math.PI/2
 box(-13,1.012,12.279,1.28,.014,.61,nickel,.006)
 for(const x of [-13.31,-12.69]){
 box(x,1.019,12.279,.598,.01,.562,graphite,.005)
 box(x,1.025,12.279,.55,.006,.519,0x12171a)
 }
 bend([[-13,1.01,12.643],[-13,1.35,12.643],[-13,1.459,12.58],[-13,1.46,12.445],[-13,1.39,12.381],[-13,1.29,12.381]],.021,nickel)
 rod([-13,1.01,12.643],[-13,1.16,12.643],.039,nickel)
 rod([-13,1.32,12.381],[-13,1.264,12.381],.031,graphite)
 rod([-13,1.097,12.643],[-12.88,1.152,12.643],.012,nickel)
 for(const [x,w,h,z] of [[-10.32,.44,.48,12.74],[-10,.31,.32,12.63],[-9.73,.37,.41,12.759]]){
 box(x,1.01+h/2,z,w,h,.067,oak,.033).rotation.x=.116
 box(x,1.038+h,z+.019,.084,.136,.051,oak,.022).rotation.x=.116
 }
 for(const [x,h] of [[-14.98,.25],[-14.71,.31],[-14.44,.18],[-9.29,.23],[-9.02,.184]]){
 mesh(turned([[.09,0],[.102,.014],[.102,h-.02],[.094,h],[0,h]]),x<-10?ceramic:celadon,x,1.01,12.56)
 rod([x,1.01+h,12.56],[x,1.041+h,12.56],.098,oak)
 }
 for(const x of [-11.47,-17.08]){
 mesh(bowlWare,ceramic,x,1.01,12.292).scale.set(2,1.47,2)
 for(let k=0;k<=6;k++){
 const a=k*Math.PI/3
 oval(x+(k===6?0:.11)*Math.cos(a),k===6?1.17:1.121,12.292+(k===6?0:.11)*Math.sin(a),.056,.052,.055,[0xec932f,0xb74e39,0xdcb13a][k%3])
 }
 }
})
// Soft seating, facing the city
const linen=panel(256,256,g=>{
 g.fillStyle='#d8d4ca';g.fillRect(0,0,256,256)
 for(let i=0;i<256;i+=4){
 g.fillStyle='#999689';g.fillRect(i,0,1,256);g.fillRect(0,i,256,1)
 for(let j=0;j<256;j+=4){g.fillStyle=(i+j)%8?'#f4ecda':'#b8b2aa';g.fillRect(i,j,2,2)}
 }
}).map
linen.wrapS=linen.wrapT=T.RepeatWrapping;linen.repeat.set(4,3)
function woven(color){return new T.MeshStandardMaterial({color,map:linen,bumpMap:linen,bumpScale:.0004,roughness:.94})}
const upholstery=woven(0xfffdfb),clay=woven(0xc38766),sand=woven(0xdbc398)
// Map the woven surface in object space so steep cushion sides retain
// their thread spacing and never stretch a single row into a stripe.
upholstery.bumpMap=null
upholstery.onBeforeCompile=s=>{
 s.vertexShader='varying vec3 cushionPos; varying vec3 cushionFace;\n'+s.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\ncushionPos=position;cushionFace=normal;')
 s.fragmentShader='varying vec3 cushionPos; varying vec3 cushionFace;\n'+s.fragmentShader.replace('#include <map_fragment>',`
 vec3 wt=pow(abs(cushionFace),vec3(4.));
 wt/=max(.001,wt.x+wt.y+wt.z);
 vec3 p=cushionPos*2.6;
 vec3 linen=texture2D(map,p.xy).rgb*wt.z+texture2D(map,p.xz).rgb*wt.y+texture2D(map,p.yz).rgb*wt.x;
 diffuseColor.rgb*=mix(vec3(.86,.841,.808),linen,.57)*(.85+.15*smoothstep(-.22,.14,cushionPos.y));
 `)
}
const piping=new T.MeshStandardMaterial({color:0xc4b9ae,roughness:.94})
function cushion(x,y,z,w,h,d,mat,rx=0,ry=0,rz=0){
 const geo=new T.SphereGeometry(1,56,36)
 const v=geo.attributes.position,pow=v=>Math.sign(v)*Math.pow(Math.abs(v),.31)
 for(let i=0;i<v.count;i++){
 const a=pow(v.getX(i)),b=pow(v.getY(i)),c=pow(v.getZ(i))
 const crease=.004*Math.sin(a*44+b*2)*Math.pow(Math.abs(b),9)*(1-Math.abs(a))
 geo.attributes.uv.setXY(i,.5+a*w*.5,.5+(h<d?c*d:b*h)*.5)
 v.setXYZ(i,a*w/2,b*h*.5*(1-.031*(1-a*a)*(1-c*c)),c*d/2+crease)
 }
 geo.computeVertexNormals()
 const obj=mesh(geo,mat,x,y,z);obj.rotation.set(rx,ry,rz)
 // Slim back cushions need the piping to run around the front face.
 const seam=[]
 for(let i=0;i<80;i++){
 const t=i*Math.PI/40,a=pow(Math.cos(t)),b=pow(Math.sin(t))
 seam.push(h<d?new T.Vector3(a*w*.499,.022,b*d*.499):new T.Vector3(a*w*.495,b*h*.495,Math.min(.009,d*.052)))
 }
 const cord=mesh(new T.TubeGeometry(new T.CatmullRomCurve3(seam,true),96,.0037,6,true),mat===upholstery?piping:mat,x,y,z)
 cord.rotation.copy(obj.rotation)
}
const glaze=new T.MeshPhysicalMaterial({color:0xb3a28b,roughness:.36,clearcoat:.32,clearcoatRoughness:.23})
const profile=new T.SplineCurve([[.055,0],[.064,.006],[.066,.015],[.093,.047],[.099,.099],[.081,.156],[.046,.186],[.032,.209],[.031,.251],[.033,.254],[.031,.257],[.026,.255],[.025,.241],[.026,.208],[.038,.184],[.063,.151]].map(a=>new T.Vector2(...a))).getPoints(80)
const pottery=new T.LatheGeometry(profile,96)
const vp=pottery.attributes.position
for(let i=0;i<vp.count;i++){
 const x=vp.getX(i),z=vp.getZ(i),y=vp.getY(i)
 const rib=1+.013*Math.cos(32*Math.atan2(x,z))*Math.sin(Math.PI*Math.min(1,y/.209))
 vp.setXYZ(i,x*rib,y,z*rib)
}
pottery.computeVertexNormals()
// Low islands use the lounge's stitched upholstery and share the seat height.
const atriumSeats=[[-6.62,-5.88,1.47,1],[-3.52,-5.9,1.85,1],[-1.56,-5.9,1.99,1],[.55,-5.9,2.15,1],[-.21,-8.733,2.36,-1],[-3.46,-8.733,1.89,-1],[11.9,-6.02,2.26,1],[-13.42,-6.02,2.26,1]]
for(const [x,z,width,dir] of atriumSeats){
 shadow(x,.004,z,width*1.6,2.54)
 shadow(x,.005,z,width*1.36,1.89)
 box(x,.068,z,width-.22,.111,.84,0x655e58,.039)
 solid(x,z,width,1.085,.558)
 cushion(x,.322,z,width,.498,1.11,upholstery)
 cushion(x,.736,z+dir*.257,width*.76,.397,.389,upholstery,-.082*dir)
}
for(const x of [-5.7,-1.3]){
 shadow(x,.006,10.6,4.2,3)
 block(x,.262,10.6,3.22,.323,1.056,upholstery,.083)
 ledges.push(limits.at(-1).ledge={x,z:10.6,d:-1,h:.606,sofa:true})
 box(x,.089,10.6,3.04,.087,.88,walnut,.026)
 shadow(x,.046,10.6,4.4,1.88)
 for(const side of [-1,1])for(const back of [-1,1])rod([x+side*1.45,.035,10.6+back*.399],[x+side*1.45,.162,10.6+back*.399],.032,brass)
 box(x, .76,11,3.22,.776,.286,upholstery,.11)
 for(const d of [-1,0,1])cushion(x+d*.944,.508,10.456,.948,.203,.829,upholstery)
 for(const d of [-1,1])box(x+d*1.535,.574,10.568,.244,.62,1.052,upholstery,.087)
 block(x,.39,8,2,.086,.84,quartz,.025)
 box(x,.341,8,1.94,.019,.77,brass,.009)
 shadow(x,.044,8,3.5,1.55)
 // Hardbacks with inset page blocks, cloth spines and printed jackets.
 const titles=x<-3?['SCALE','FORM','BAUHAUS']:['MONO','ATLAS','HUDSON']
 const jackets=x<-3?[0x253838,0xad8151,0xe6d5a7]:[0xab5639,0xd9bc96,0x233c46]
 shadow(x+.39,.434,8,.65,.465)
 fitOut(()=>{
 for(let j=0;j<3;j++){
 const a=(x<-3?.11:-.094)*j,b=x+.39+.011*j,y=.433+j*.036,w=.366-.016*j,d=.255-.008*j
 const ink=jackets[j]
 for(const h of [.002,.034])box(b,y+h,8,w,.004,d,ink).rotation.y=a
 box(b,y+.018,8,w-.009,.028,d-.009,0xf3e5c9).rotation.y=a
 const edge=d/2-.003
 box(b+edge*Math.sin(a),y+.018,8+edge*Math.cos(a),w,.036,.007,ink,.003).rotation.y=a
 if(j!==2)continue
 const cover=panel(672,480,g=>{
 const day=x<-3
 g.fillStyle=day?'#eadcb7':'#223d48';g.fillRect(0,0,672,480)
 g.fillStyle=day?'#212424':'#efdbc0';g.font='600 83px Manrope';g.fillText(titles[2],32,103)
 g.font='600 18px Manrope';g.fillText(day?'STUDIES IN COLOR AND SPACE':'A RIVER IN FOUR SEASONS',37,139)
 for(let k=0;k<3;k++){
 g.fillStyle=['#d1623e',day?'#242d32':'#608d99','#ce9b46'][k];g.beginPath()
 g.arc(131+k*201,312,99,0,Math.PI*2);g.fill()
 }
 g.fillStyle=day?'#1a2429':'#eedac0';g.fillRect(32,440,606,3)
 });cover.transparent=false
 display(b,y+.0364,8,w,d,cover).rotation.set(-Math.PI/2,Math.PI+a,0,'YXZ')
 }
 })
 const cx=x-.49
 mesh(pottery,glaze,cx,.433,8)
 shadow(cx,.434,8,.355,.321)
 oval(cx,.632,8,.029,.003,.029,0x302819)
 for(let j=0;j<7;j++){
 const a=j*2.4,height=.31+.163*Math.cos(j*3.8),span=.093+.014*j
 const path=new T.CatmullRomCurve3([new T.Vector3(cx,.61,8),new T.Vector3(cx+.014*Math.sin(a),.685,8+.013*Math.cos(a)),new T.Vector3(cx+.48*span*Math.sin(a),.684+.64*height,8+.47*span*Math.cos(a)),new T.Vector3(cx+span*Math.sin(a),.684+height,8+span*Math.cos(a))])
 mesh(new T.TubeGeometry(path,15,.0017,6,false),0x5f6240,0,0,0)
 for(let k=0;k<8;k++){
 const pt=path.getPoint(.47+k*.074),theta=a+(k%2?1:-1)*1.33
 const leaf=mesh(sprig,greens[(j+k)%5],...pt.toArray())
 leaf.rotation.set(.46+.54*Math.cos(k*3.8)**2,theta,.24*Math.sin(j+k),'YXZ')
 leaf.scale.set(.049-.0026*k,.097-.005*k,.068)
 }
 }
 for(const d of [-1,0,1]){
 cushion(x+d*.952,.883,10.818,.958,.591,.258,upholstery,.136)
 if(d)cushion(x+d*1.294,.805,10.57,.36,.43,.162,d*x<-3||d*x>0&&x>-2?clay:sand,.156,1.26*d,.12*d)
 }
 for(const d of [-1,1])box(x+d*.8,.18,8,.08,.36,.61,metal)
}
// Continuous Hudson river print, split across three recessed oak frames.
fitOut(()=>{
 for(let i=0;i<3;i++){
 const x=-3.5+(1-i)*1.39
 box(x,2.18,12.739,1.324,1.442,.089,smoked,.01)
 box(x,2.18,12.69,1.276,1.394,.011,ceramic)
 const art=panel(576,640,g=>{
 g.translate(-i*616,0)
 g.fillStyle='#eac598';g.fillRect(0,0,1808,640)
 g.fillStyle='#c55933';g.beginPath();g.arc(1131,209,153,0,Math.PI*2);g.fill()
 for(let j=0;j<3;j++){
 g.fillStyle=['#bd815b','#836556','#364955'][j]
 g.beginPath();g.moveTo(0,640)
 for(let k=0;k<=1808;k+=8)g.lineTo(k,242+j*65+51*Math.sin(k*.007+2*j)+22*Math.sin(k*.014+2)+5*Math.cos(k*.045+j))
 g.lineTo(1810,640);g.fill()
 }
 g.fillStyle='#718e92';g.fillRect(0,416,1808,224)
 let u=372
 for(let n=0;n<89;n++){
 u=u*16807%2147483647
 const px=u/2147483647*1808,h=32+u%117
 g.fillStyle=n%3?'#243a42':'#4e6064'
 g.fillRect(px,437-h,16+u%42,h)
 if(n%4===0)g.fillRect(px+7,420-h,3,h)
 }
 g.fillStyle='#20343b';g.fillRect(0,429,1808,19)
 for(let n=0;n<250;n++){
 u=u*16807%2147483647
 const px=u/2147483647*1808
 g.fillStyle=Math.abs(px-1100)<177?'#f4b474':'#d0b89677';g.fillRect(px,451+u%189,18+u%48,2)
 }
 g.fillStyle='#1c3036';g.beginPath();g.moveTo(0,500);g.quadraticCurveTo(810,516,880,640);g.lineTo(0,640);g.fill()
 });art.transparent=false
 inset(x,2.18,12.683,1.178,1.296,art)
 }
 for(const d of [-1,1]){
 for(const b of [.088,.118]){
 box(-3.5,.0426,9.4+d*(2.4-b),8.3-b*2,.001,.009,sand)
 box(-3.5+d*(4.15-b),.0426,9.4,.009,.001,4.8-b*2,sand)
 }
 }
})
const slides=[]
const facilities=new T.Group();scene.add(facilities)
const water=new T.MeshPhysicalMaterial({color:0x80c8dc,transparent:true,opacity:.68,roughness:.1,side:T.DoubleSide})
function movingMesh(shape,c,x,y,z){return mesh(shape,c,x,y,z,facilities)}
function wheel(x,y,z,r,c){
 const m=movingMesh(new T.TorusGeometry(r,.004,8,44),c,x,y,z)
 m.rotation.x=1.571;return m
}
function station(type,name,x,z,range,view,objects={}){
 const spot={type,name,x,z,range,view,...objects};spots.push(spot);return spot
}
function statusPanel(g,speed,distance,time){
 g.fillStyle='#101410';g.fillRect(0,0,768,228)
 g.textAlign='center';g.fillStyle='#cdb789';g.font='600 24px Manrope'
 ;['KM/H','DISTANCE   M','SEC'].forEach((v,i)=>g.fillText(v,134+i*249,67))
 g.fillStyle='#edf5e0';g.font='600 64px Manrope'
 ;[speed.toFixed(1),Math.floor(distance),Math.floor(time)].forEach((v,i)=>g.fillText(v,134+i*249,158))
}
box(6.2,.005,10,10,.01,5.85,cloth)
const beltLabels=new Map()
function beltLabel(delta){
 if(!beltLabels.has(delta)){
 const ink=panel(192,80,g=>{
 g.clearRect(0,0,192,80)
 g.fillStyle='#fff8e6';g.textAlign='center';g.textBaseline='middle'
 g.font='700 58px Manrope'
 g.fillText(delta?(delta>0?'+':'−')+Math.abs(delta):'STOP',96,42,180)
 })
 ink.transparent=true;ink.depthWrite=false
 beltLabels.set(delta,ink)
 }
 return beltLabels.get(delta)
}
for(const x of [2.65,4.45,6.25]){
 block(x,.14,10.5,1.15,.26,2.49,dark,.06)
 const rubber=panel(128,256,g=>{
 g.fillStyle='#292927';g.fillRect(0,0,128,256);g.fillStyle='#42423e'
 for(let i=0;i<256;i+=4)g.fillRect(0,i,128,1)
 g.fillStyle='#c79f64';g.fillRect(1,0,6,26);g.fillRect(121,0,6,26)
 })
 rubber.map.wrapT=T.RepeatWrapping;rubber.map.repeat.y=4
 const mat=new T.MeshStandardMaterial({map:rubber.map})
 box(x,.28,10.5,.86,.05,2.32,mat)
 for(const s of [-1,1]){
 rod([x+s*.46,.18,11.36],[x+s*.46,1.33,11.01],.049,metal)
 rod([x+s*.46,1.1,11.1],[x+s*.46,1.1,10.38],.036,dark)
 box(x+s*.494,.293,10.5,.083,.067,2.28,metal,.022)
 }
 box(x,1.35,11,1.1,.48,.19,dark,.055)
 const readout=panel(768,228,g=>statusPanel(g,0,0,0))
 display(x,1.39,10.897,.86,.254,readout).rotation.y=Math.PI
 const buttons=[]
 const machineKey=(cx,z,w,h,delta)=>{
 const o=display(cx,1.196,z,w,h,beltLabel(delta))
 o.rotation.y=Math.PI;o.userData.delta=delta;buttons.push(o)
 }
 box(x,1.196,10.88,.13,.06,.052,0xc34230,.016)
 machineKey(x,10.853,.117,.048,0)
 for(const d of [-1,1]){
 box(x+d*.313,1.196,10.899,.304,.062,.022,black,.01)
 for(let j=-1;j<=1;j++){
 const cx=x+d*.313+j*.091
 box(cx,1.196,10.883,.074,.039,.014,j===0?0xa88b62:0x57616a,.006)
 machineKey(cx,10.875,.074,.033,-d*2**(j*d))
 }
 rod([x+d*.46,1.10,10.47],[x+d*.46,1.10,10.64],.039,metal)
 for(let j=0;j<12;j++)box(x+d*.488,.329,9.6+j*.153,.073,.005,.018,dark)
 }
 shadow(x,.013,10.5,2,3.75)
 station('run','上跑步机',x,9.37,1.95,[x,1.89,9.91,Math.PI,-.49],{rubber,readout,buttons})
}
solid(8.46,9,.74,4)
for(const z of [7.18,9,10.82]){
 box(8.46,.065,z,.86,.10,.134,dark,.017)
 for(const d of [-1,1]){
 box(8.46+d*.31,.439,z,.072,.76,.082,metal,.011)
 box(8.46+d*.32,.352,z,.092,.065,.11,dark,.012)
 }
}
for(const y of [.34,.812]){
 box(8.46,y,9,.74,.068,4,dark,.02)
 for(const side of [-1,1])box(8.46+side*.365,y+.031,9,.016,.061,4,metal,.007)
}
shadow(8.46,.014,9,1.9,5.4)
for(let i=0;i<9;i++){
 const z=7.38+i*.4
 for(const sign of [-1,1]){
 const roll=mesh(new T.CylinderGeometry(.089,.089,.248,24),cloth,8.46+sign*.17,.463,z)
 roll.rotation.z=Math.PI/2
 for(const d of [-1,1])rod([8.46+sign*.17+d*.074,.462,z],[8.46+sign*.17+d*.081,.462,z],.091,brass)
 }
 const pair=new T.Group();facilities.add(pair)
 for(const s of [-1,1]){
 const bell=weight(4+i*2);bell.position.set(8.46+s*.17,.846+bell.radius,z);pair.add(bell)
 }
 station('lift','拿起哑铃  ·  '+(4+i*2)+' kg',8.46,z,1.7,[7.47,1.57,z,0,-.25],{pair,kg:4+i*2})
}
for(let j=0;j<53;j++)box(1.18+j*.19,1.78,12.84,.121,3.52,.134,walnut,.008)
box(6.1,1.178,12.743,9.96,.022,.038,warm)
box(6.1,.105,12.74,9.96,.21,.047,dark)
label('Fitness Studio',5.5,2.2,12.739,3.12,.485,true)
// Stationary lift at the east end of the main concourse.
const liftDoors=[],floorSigns=[]
for(const d of [-1,1]){
 block(14.52+d*1.29,1.78,3.73,.12,3.56,2.38,walnut)
 block(14.52+d*.935,1.78,2.54,.68,3.56,.16,limestone)
 box(14.52+d*.598,1.22,2.432,.045,2.44,.06,brass)
 box(14.52+d*1.203,1.01,3.73,.044,.049,1.93,brass,.011)
 const door=box(14.52+d*.295,1.21,2.666,.59,2.42,.065,metal,.008,facilities)
 solid(door.position.x,2.666,.59,.065,2.42)
 liftDoors.push(slide(door,'x',d*.609,limits.at(-1),0))
}
block(14.52,1.78,4.89,2.55,3.56,.09,walnut)
box(14.52,2.98,2.54,1.2,1.12,.16,limestone)
box(14.52,2.44,3.75,2.46,.05,2.18,warm)
box(14.52,.014,3.75,2.46,.028,2.18,limestone)
for(const [x,z,y] of [[14.52,2.449,2.73],[15.394,2.447,1.29],[14.52,4.83,1.46]]){
 box(x,y,z,.396,.251,.023,dark,.01)
 floorSigns.push(label(y>2?'▲  68':y>1.4?'68   HQ':'▼',x,y,z-.013,.36,.213,true))
}
station('elevator','呼叫电梯',14.52,2.39,1.88,null)
station('locked','电梯选层 · 项目楼层',14.52,4.54,1.65,null)
const porcelain=new T.MeshStandardMaterial({color:0xfcfaf4,roughness:.23})
for(const x of [13.5,16.28,19.06]){
 block(x,.25,11.84,.43,.45,.55,porcelain,.11)
 box(x,.643,12.22,.54,.72,.24,porcelain,.074)
 oval(x,.35,11.74,.25,.148,.353,porcelain)
 oval(x,.48,11.71,.204,.028,.273,0x739399)
 const basin=movingMesh(new T.CylinderGeometry(.187,.162,.015,44),water,x,.508,11.71)
 basin.scale.z=1.36
 const rim=wheel(x,.53,11.71,.222,porcelain);rim.scale.set(1,1.31,1);rim.geometry=new T.TorusGeometry(.222,.033,12,60)
 const swirls=[]
 for(let j=0;j<5;j++){
 const o=movingMesh(new T.TorusGeometry(.15,.008,7,28,3.84),0xe0faff,x,.525,11.71)
 o.rotation.x=1.57;o.visible=false;swirls.push(o)
 }
 box(x,.87,12.08,.21,.131,.04,metal,.015)
 const push=box(x,.87,12.053,.135,.073,.024,0xcdd2d2,.01,facilities)
 if(x<15)block(x+1.39,1.78,11.65,.09,3.56,2.7,walnut)
 // Staggered jambs overlap the leaf on both faces, including oblique sight lines.
 box(x+.175,1.12,10.407,.028,2.24,.014,graphite)
 box(x+1.266,1.12,10.43,.068,2.24,.118,walnut)
 box(x+1.235,1.12,10.43,.012,2.24,.083,graphite)
 box(x+.714,.025,10.43,1.1,.014,.057,graphite)
 const door=new T.Group();door.position.set(x-.54,0,10.43);facilities.add(door)
 box(0,1.126,0,1.205,2.206,.046,walnut,.004,door)
 for(const d of [-1,1])box(.533,1.056,d*.024,.046,.208,.004,brass,.001,door)
 solid(x-.54,10.43,1.205,.046,2.23)
 const gate=slide(door,'x',1.167,limits.at(-1),0)
 station('gate','关闭隔间门',x+.736,10.43,1.28,null,{gate})
 const roll=mesh(new T.CylinderGeometry(.076,.076,.123,40),porcelain,x-.438,.78,10.536)
 roll.rotation.z=Math.PI/2
 rod([x-.53,.78,10.535],[x-.342,.78,10.535],.018,brass)
 const tail=box(x-.438,.702,10.612,.12,.156,.003,porcelain,0,facilities)
 const waste=new T.Group();facilities.add(waste);waste.position.set(x,.522,11.71);waste.visible=false
 for(let k=0;k<5;k++)oval(.037*Math.cos(k*1.7),k*.007,.044*Math.sin(k*1.7),.039,.021,.069,0x684028,waste).rotation.y=k*1.7
 const paper=oval(.092,.024,.057,.044,.026,.055,0xf5f2e6,waste);paper.visible=false
 const tissue=box(x-.438,.636,10.61,.104,.13,.006,porcelain,.003,facilities)
 tissue.visible=false
 const stall={gate,waste,paper,tail,tissue}
 gate.device=station('flush',(x>18?'女厕':'男厕')+' · 冲水 · T 如厕',x,11.53,1.77,[x+.27,1.43,10.9,Math.PI-.27,-.81],{basin,swirls,push,stall})
}
block(12.03,.52,8.36,.9,.68,2.56,walnut)
box(12.035,.166,8.36,.84,.023,2.44,warm)
shadow(12.03,.024,8.36,1.66,4)
box(11.542,1.035,8.36,.081,.236,2.63,quartz,.012)
box(12.03,.88,8.36,.96,.065,2.62,quartz,.014)
for(let j=0;j<18;j++)box(12.484,.519,7.15+j*.14,.038,.642,.098,oak)
box(11.535,1.78,8.36,.06,1.34,2.69,metal)
const mirror=new Reflector(new T.PlaneGeometry(2.59,1.25),{color:0xc5c4c3,textureWidth:profiles[quality].mirror,textureHeight:profiles[quality].mirror*5/8,clipBias:.002,multisample:0})
mirror.getRenderTarget().texture.anisotropy=4
mirror.rotation.y=Math.PI/2;mirror.position.set(11.573,1.78,8.36);facilities.add(mirror)
for(const z of [7.02,9.7])box(11.58,1.78,z,.065,1.26,.036,warm)
// Shared soap tray, amber dispenser and folded hand towels.
const amber=new T.MeshPhysicalMaterial({color:0x673117,roughness:.21,clearcoat:.86,clearcoatRoughness:.16})
const terry=surface('#e4dccb',1,49);terry.bumpMap=terry.map;terry.bumpScale=.001
const soapPrint=panel(512,384,g=>{
 g.fillStyle='#ede6d4';g.fillRect(0,0,512,384)
 g.fillStyle='#332e23';g.textAlign='center';g.font='500 60px Fraunces';g.fillText('Cedar & Fig',256,102)
 g.fillRect(46,144,420,3);g.font='600 26px Manrope';g.fillText('H A N D    W A S H',256,211)
 g.font='500 24px Manrope';g.fillText('BOTANICAL   •   No. 04',256,269);g.fillText('350 mL    /    NEW YORK',256,337)
})
function vanityDetails(x,z,dir){
 const from=n=>x+n*dir
 box(x,.925,z,.394,.021,.263,walnut,.009)
 for(const d of [-1,1])box(x,.938,z+d*.125,.389,.015,.011,brass,.004)
 const a=from(-.085)
 const bottle=mesh(new T.LatheGeometry([[0,0],[.045,0],[.051,.006],[.052,.016],[.052,.139],[.051,.148],[.048,.158],[.038,.167],[.021,.171],[.018,.177],[.018,.192],[0,.192]].map(q=>new T.Vector2(...q)),64),amber,a,.937,z)
 shadow(a,.937,z,.164,.155)
 const paper=mesh(new T.CylinderGeometry(.0524,.0524,.077,48,1,true,-1,2),soapPrint,a,1.021,z)
 paper.rotation.y=dir*Math.PI/2
 for(const [y,h,r,mat] of [[1.119,.025,.022,brass],[1.133,.004,.0225,dark],[1.144,.021,.009,metal],[1.159,.011,.018,brass]]){
 mesh(new T.CylinderGeometry(r,r,h,40),mat,a,y,z)
 }
 box(from(-.063),1.16,z,.078,.012,.019,brass,.005)
 rod([from(-.028),1.16,z],[from(-.028),1.147,z],.005,brass)
 for(let j=0;j<3;j++){
 const tx=from(.087+.003*Math.sin(j*2)),ty=.951+j*.032,tz=z+(j-1)*.004
 box(tx,ty,tz,.149,.032,.195,terry,.014)
 box(tx,ty+.005,tz,.145,.021,.199,terry,.009)
 for(const dz of [-.077,.077])for(let k=0;k<2;k++)box(tx,ty+.0165,tz+dz+.004*k,.123,.001,.002,0xbeae94)
 rod([tx-.065,ty+.002,tz-.097],[tx+.065,ty+.002,tz-.097],.0016,0xc3b79f)
 }
}
vanityDetails(12.04,8.36,1)
// East washroom vanity with independent faucet and splash particles.
block(20.45,.515,9.14,.89,.71,1.92,walnut)
box(20.45,.88,9.14,.94,.065,1.96,quartz,.016)
box(20.862,1.78,9.14,.048,1.34,1.98,metal)
for(const z of [8.175,10.105])box(20.812,1.78,z,.036,1.27,.032,warm)
vanityDetails(20.47,9.66,-1)
const eastLight=vanityLight.clone();eastLight.position.set(20.35,2.1,9.13);scene.add(eastLight)
for(const z of [7.78,8.94,8.98]){
 const east=z===8.98,dir=east?-1:1,sink=east?20.407:12.08,tap=sink-.33*dir
 const bowl=mesh(new T.LatheGeometry([[0,0],[.087,.004],[.17,.056],[.222,.13],[.237,.13],[.21,.04],[.14,0],[0,0]].map(([x,y])=>new T.Vector2(x,y)),48),porcelain,sink,.921,z)
 bowl.scale.z=1.45;bowl.material.side=T.DoubleSide
 shadow(sink,.915,z,.79,1.02)
 oval(sink,.93,z,.042,.009,.042,metal)
 for(const r of [.023,.038])wheel(sink,.939,z,r,brass)
 fitOut(()=>{
 mesh(turned([[.05,0],[.052,.006],[.047,.012],[.03,.016],[.029,.111],[.026,.116],[.023,.116]]),nickel,tap,.9125,z)
 bend([[tap,1.024,z],[tap,1.212,z],[tap+.042*dir,1.317,z],[tap+.135*dir,1.357,z],[tap+.243*dir,1.347,z],[sink-.015*dir,1.298,z],[sink,1.245,z]],.0175,nickel)
 mesh(turned([[0,0],[.018,0],[.021,.003],[.021,.025],[.018,.029]]),nickel,sink,1.228,z)
 mesh(new T.CylinderGeometry(.017,.017,.004,28),graphite,sink,1.227,z)
 for(const d of [-1,1])rod([tap,.97,z+d*.028],[tap,.97,z+d*.033],.016,brass)
 rod([tap,.97,z+.034],[tap+.061*dir,1.048,z+.034],.006,nickel)
 })
 const jet=movingMesh(new T.CylinderGeometry(.006,.009,.291,16),water,sink,1.083,z)
 jet.visible=false
 const drops=Array.from({length:20},()=>movingMesh(new T.SphereGeometry(.006,6,5),water,sink,.95,z))
 drops.forEach(o=>o.visible=false)
 // Contactless soap nozzle beside the spout.
 fitOut(()=>{
 mesh(turned([[.037,0],[.038,.006],[.035,.011],[.02,.016],[.02,.139],[.016,.151]]),brass,tap,.913,z+.188)
 bend([[tap,1.058,z+.188],[tap+.054*dir,1.141,z+.171],[sink-.044*dir,1.294,z+.094],[sink+.077*dir,1.31,z+.072],[sink+.111*dir,1.281,z+.071]],.012,brass)
 rod([sink+.111*dir,1.287,z+.071],[sink+.111*dir,1.276,z+.071],.014,graphite)
 })
 const gel=movingMesh(new T.CylinderGeometry(.003,.005,.121,10),0xe4bc82,sink+dir*.111,1.214,z+.071)
 gel.visible=false
 const foam=Array.from({length:26},(_,i)=>oval(sink+.112*dir,1.134,z,.011,.011,.011,0xf7faf9,facilities))
 foam.forEach(o=>o.visible=false)
 station('wash','洗手液 · 开水洗手 · F 照镜子',sink,z,1.57,[sink+.546*dir,1.515,z,dir*Math.PI/2,-.545],{jet,drops,dir,foam,gel})
}
for(const x of [-15.5,-10.5])for(const z of [7.1,10.3])for(const s of [-1,1]){
 for(const k of [-.61,.61]){
 const dish=mesh(new T.LatheGeometry([[0,.011],[.103,.011],[.15,.028],[.163,.028],[.163,.022],[.105,.004],[.085,0],[0,0]].map(a=>new T.Vector2(...a)),40),porcelain,x+k,.816,z+s*.28)
 dish.material.side=T.DoubleSide
 wheel(x+k,.844,z+s*.28,.157,brass)
 rod([x+k+.214,.826,z+s*.16],[x+k+.214,.826,z+s*.4],.009,metal)
 }
 if(s===-1){
 const platter=mesh(new T.LatheGeometry([[0,.01],[.132,.01],[.166,.026],[.171,.021],[.131,.004],[0,0]].map(a=>new T.Vector2(...a)),48),porcelain,x,.81,z)
 shadow(x,.811,z,.49,.42)
 }
 station('eat','坐下用餐',x,z+s*.91,1.85,[x,1.19,z+s*.91,s===1?0:Math.PI,-.47])
}
for(const [x,z,w,d] of atriumSeats)station('rest','中庭 · 坐下休息',x,z-d*.427,1.32,[x,1.40,z-d*.255,d>0?0:Math.PI,-.045],{atrium:d,seatHeight:.571})
for(const x of [-5.7,-1.3])for(const k of [-1,0,1])station('rest','坐下休息',x+k,10.15,1.62,[x+k,1.44,10.36,0,-.08],{seatHeight:.61})
for(const x of [-20,-10,10])for(const k of [-1.4,0,1.4])station('rest','窗边就座',x+k,-19.74,1.4,[x+k,1.56,-19.74,0,.045],{seatHeight:.731})
station('directory','查看楼层导览',3.63,5.1,1.72,null)
const meal=new T.Group();facilities.add(meal);meal.visible=false
for(const y of [.009,.065]){
 box(0,y,0,.178,.022,.137,0xad6332,.01,meal)
 box(0,y+.003,0,.169,.022,.129,0xe9bc79,.01,meal)
}
for(let i=0;i<8;i++)oval(.072*Math.cos(i*.785),.028,.054*Math.sin(i*.785),.028,.009,.021,i%2?0x6f962f:0x4c7624,meal)
for(const d of [-1,1])oval(.043*d,.04,0,.047,.008,.056,0xb83f22,meal)
box(0,.05,0,.166,.009,.127,0xeac253,.004,meal).rotation.y=.12
for(let i=0;i<24;i++)oval(.07*Math.sin(38*i),.079,.051*Math.cos(i*7),.003,.001,.0014,0xf9dbab,meal).rotation.y=i*4
function closest(p){
 let score=Infinity,best
 for(const s of spots){
 if(s.type==='project'&&p.z<s.z)continue
 if(s.type==='executive'&&p.z<s.z-.38)continue
 if(s.atrium&&(p.z-s.z)*s.atrium>0)continue
 if(s.type==='gate'){
 if(Math.abs(p.z-10.43)>.73||Math.abs(p.x-s.x)>.94)continue
 s.name=s.gate.open?'打开隔间门':'关闭隔间门'
 }
 if(s.type==='locked'&&p.z<2.84)continue
 if(s.type==='elevator'){
 if(p.z>2.66)continue
 s.name=liftDoors[0].open?'关闭电梯门':'呼叫电梯'
 }
 if(s.type==='bin'){
 if(Math.abs(Math.sin(yaw)*(p.z-s.z)-Math.cos(yaw)*(p.x-s.x))>.39)continue
 if((p.z-s.z)*s.d<.47||Math.abs(p.x-s.x)>.51||pitch>-.32)continue
 const sight=p.y+Math.hypot(p.x-s.x,p.z-s.z)*Math.tan(pitch)
 if(s.n!==Number(sight>.39))continue
 s.name=(s.motion.open?'关闭':'打开')+(s.n?'上':'下')+'层抽屉'
 }
 const dx=s.x-p.x,dz=s.z-p.z,r=Math.hypot(dx,dz)
 if(r>s.range)continue
 const facing=-(dx*Math.sin(yaw)+dz*Math.cos(yaw))/Math.max(.01,r)
 if(facing<-.15&&(r>.69||s.type==='gate'))continue
 // Reject interactions through partitions; the last part of the ray may enter the fixture itself.
 if(s.type!=='bin'&&limits.some(([x,z,w,d,height])=>{
 if(s.type==='dashboard'&&height<1.55)return false
 if(Math.abs(s.x-x)<w&&Math.abs(s.z-z)<d)return false
 const steps=Math.ceil(r/.06)
 for(let i=1;i<steps;i++){
 if(Math.abs(p.x+dx*i/steps-x)<w-.21&&Math.abs(p.z+dz*i/steps-z)<d-.21)return true
 }
 return false
 }))continue
 if(s.type==='flush'&&p.z<10.7)continue
 const value=r+.46*(1-facing)
 if(value<score){score=value;best=s}
 }
 return best
}
const beltPanel=$('#beltPanel'),beltRange=$('#beltRange')
function setPace(speed){
 const a=drink.action
 if(a?.type!=='run')return
 a.targetSpeed=T.MathUtils.clamp(Math.round(speed*2)/2,2,18)
 beltRange.value=a.targetSpeed
 $('#beltSlower').disabled=a.targetSpeed===2
 $('#beltFaster').disabled=a.targetSpeed===18
 for(const b of beltPanel.querySelectorAll('[data-pace]'))b.setAttribute('aria-pressed',Number(b.dataset.pace)===a.targetSpeed)
 showPace(a)
}
function showPace(a){
 $('#beltSpeed').textContent=a.speed.toFixed(1)
 $('#beltTarget').textContent=Math.abs(a.speed-a.targetSpeed)>.05?'→ '+a.targetSpeed:''
 $('#beltInfo').textContent=Math.floor(a.distance)+' m  ·  '+Math.floor(a.age/60)+':'+String(Math.floor(a.age%60)).padStart(2,'0')
}
beltRange.oninput=()=>setPace(beltRange.valueAsNumber)
$('#beltFaster').onclick=()=>setPace(beltRange.valueAsNumber+.5)
$('#beltSlower').onclick=()=>setPace(beltRange.valueAsNumber-.5)
for(const b of beltPanel.querySelectorAll('[data-pace]'))b.onclick=()=>setPace(Number(b.dataset.pace))
$('#beltStop').onclick=()=>endAction()
// Both sides of the sliding door share the stall reservation.
let pendingUse=null
function deviceOf(s){return s?.machine||s?.gate?.device||s?.stall?.gate?.device||s}
function leadOn(d){
 const trip=d?.dock?d.name:d?.type==='rest'&&d.x===-1.3?'休息':''
 return trip&&drawRig.status===trip+'中'?trip:''
}
function priorityUse(s,start){
 const d=deviceOf(s),m=d?.occupant,lead=leadOn(d)
 if(!m&&!lead)return start()
 d.priority=performance.now()+3200
 if(m)drink.vacate(m)
 if(lead)drawRig.yieldDevice(lead,d)
 pendingUse={d,start,m,x:cam.position.x,z:cam.position.z}
 say((m?.name||drink.leadName||'Alex')+' 正在让出位置')
 resolveUse()
}
function resolveUse(){
 if(!pendingUse)return
 const {d,start,x,z}=pendingUse
 if(drink.action||!tour.hidden||!drawer.hidden||Math.hypot(cam.position.x-x,cam.position.z-z)>.78){
 pendingUse=null;return
 }
 if(d.occupant||leadOn(d)||pendingUse.m?.makeWay===d||d.leadClearing?.makeWay===d)return
 d.leadClearing=null
 pendingUse=null;d.priority=performance.now()+1900
 start()
}
function activate(s){
 unlock()
 if(s.type==='annex'){
  if(s.mode==='meeting')return toolsUI.open('meeting',building.floor())
  return company.show(s.mode,'')
 }
 if(s.type==='radio')return company.show('radio',building.floor())
 if(s.type==='dashboard')return world?.dashboard()
 if(s.type==='conference')return toggleMeeting()
 if(s.type==='blinds'){
 executive.closed=!executive.closed
 s.name=executive.closed?'升起百叶帘':'降下百叶帘'
 localStorage.officeBlinds=executive.closed?'down':'up'
 return
 }
 if(s.type==='vinyl')return recordPlayer.open()
 if(s.type==="project")return reviews.play(s.studio)
 const device=deviceOf(s)
 if(device.occupant||leadOn(device)){
 return priorityUse(s,()=>{
 if(s.gate){s.gate.open=false;return say('隔间已让出')}
 activate(s)
 })
 }
 if(s.type==='locked')return company.show('lift')
 if(s.type==='elevator'){
 if(cam.position.z>2.3)return say('请退后一步')
 for(const door of liftDoors)door.open=!door.open
 return say(liftDoors[0].open?'进入轿厢，面对内侧面板按 E 选层':'电梯已关闭')
 }
 if(s.gate){
 if(Math.abs(cam.position.z-10.43)<.32)return say('请先离开门轨')
 s.gate.open=!s.gate.open;return
 }
 if(s.motion){
 if(!s.motion.open&&(cam.position.z-s.z)*s.d<.54)return say('请后退一步，给抽屉留出空间')
 s.motion.open=!s.motion.open;return
 }
 if(s===rackSpot)return equip(chosen)
 const armed=drink.gear?.firearm&&(s.type==='executive'||s.type==='rest')
 if(armed){
 if(drink.reload)return say('换弹完成后再入座')
 finishLook();clearTrigger()
 }else stow()
 if(s.type==='directory')return $('#map').click()
 if(s.type==='rest'&&s.x===-1.3)drawRig.yieldDevice('休息')
 const a=drink.action={...s,age:0,speed:6,distance:0,stride:0,returnTo:[...cam.position.toArray(),yaw,pitch]}
 keys.clear()
 if(a.type==='executive'){
 freeMouse=false;pressed=aimHeld=false
 document.body.classList.add('atDesk')
 $('#standUp').hidden=false
 a.openOnArrival=!armed
 a.slide=armed?.32:-.246
 document.body.classList.toggle('armedSeat',!!armed)
 a.desk={x:s.x,z:executive.kb.root.position.z-.206,keyboard:executive.kb,rise:.04,stroke:0}
 }
 if(a.type==='run'){beltPanel.hidden=false;setPace(a.speed)}
 if(a.pair)a.pair.visible=false
 if(a.type==='eat'){meal.scale.setScalar(1);meal.visible=true;a.foodView=new T.Vector3();a.foodRotation=new T.Quaternion()}
}
function releaseAction(){
 const a=drink.action
 if(a?.type==='lift')a.releaseAt??=a.age
 else endAction()
}
function endAction(){
 const a=drink.action;if(!a)return
 if(armedSeat())clearTrigger()
 const [x,y,z,r,h]=a.returnTo
 cam.position.set(x,y,z);yaw=r;pitch=h;keys.clear()
 if(a.jet){a.gel.visible=false;a.foam.forEach(o=>o.visible=false);a.jet.visible=false;a.drops.forEach(o=>o.visible=false)}
 if(a.type==='toilet'){a.stall.tissue.visible=false;a.stall.tail.scale.y=.156;a.stall.tail.position.y=.702}
 if(a.basin&&a.type==='flush'){
 if(a.stall.waste.scale.x<1)a.stall.waste.visible=false
 a.stall.waste.scale.setScalar(1);a.basin.position.y=.508;a.swirls.forEach(o=>o.visible=false);a.push.position.z=12.053}
 if(a.type==='executive'){
 document.body.classList.remove('atDesk','armedSeat')
 $('#standUp').hidden=true
 openPanel(false)
 executive.kb.release()
 }
 if(a.type==='run')beltPanel.hidden=true
 if(a.pair)a.pair.visible=true
 if(a.readout){statusPanel(a.readout.map.image.getContext('2d'),0,a.distance,a.age);a.readout.map.needsUpdate=true}
 meal.visible=false;drink.action=null
 const msg={executive:'已离开老板椅',toilet:'已起身 · E 冲水',run:'跑步结束 · '+Math.floor(a.distance)+' 米',lift:'完成 '+Math.floor((a.releaseAt??a.age)/2)+' 次弯举',wash:'已关水',flush:'冲水结束',rest:'已起身',eat:a.age>=5?'用餐结束':'已离座'}
 say(msg[a.type])
}
function clearTrigger(){
 pressed=pending=false;resetSight();attack=drink.attack=null
}
function armedSeat(){
 return drink.gear?.firearm&&(atDesk()||drink.action?.type==='rest')
}
function seatReady(){
 return armedSeat()&&(atDesk()?drink.action.sit===1:drink.action.age>=.46)
}
function updateAction(dt){
 const a=drink.action
 if(!a)return ''
 const [x,y,z,r,h]=a.view
 const armed=armedSeat(),ready=seatReady()
 cam.position.set(x,y,z)
 if(ready){
 // The swivel chair turns freely. On a sofa only the upper body turns.
 if(!atDesk())yaw=T.MathUtils.clamp(yaw,r-.52,r+.52)
 pitch=T.MathUtils.clamp(pitch,a.seatHeight>.7?-.25:-.41,.62)
 }else{yaw=r;pitch=h}
 const controls='左键开火　·　右键瞄准　·　R 换弹　·　Q 归还'
 a.age+=dt
 const u=a.age
 const settle=T.MathUtils.smootherstep(u,0,.46)
 if(a.type==='executive'){
 const [px,py,pz,ry,rp]=a.returnTo
 // Finish the horizontal approach before lowering the eye into the seat.
 const turn=T.MathUtils.smootherstep(u,0,.47)
 const sit=T.MathUtils.smootherstep(u,.23,.72)
 if(!ready){
 const facing=armed?1.89:r
 yaw=facing+(1-turn)*Math.atan2(Math.sin(ry-facing),Math.cos(ry-facing))
 pitch+=(1-turn)*(rp-h)
 }
 // Keep the eyes just forward of the swivel axis, even facing backwards.
 const slide=a.slide*sit
 cam.position.set(px+(x-px)*turn-.094*Math.sin(yaw)*sit,py+(y-py)*sit,
 pz+(a.chairZ-.19-pz)*turn+.19*sit+slide-.094*Math.cos(yaw)*sit)
 a.sit=sit
 if(a.openOnArrival&&u>=.74){
 openExecutive()
 }
 if(armed)return controls
 return drawer.hidden?'老板椅　·　点击屏幕　/　Z 百叶帘　/　L 台灯　/　Tab 工作台　/　Esc 起身':''
 }
 if(a.type==='rest'&&ready)return controls+'　·　E 起身'
 if(['eat','rest','run','lift'].includes(a.type)){
 const [px,py,pz,ry,rp]=a.returnTo
 cam.position.lerp(new T.Vector3(px,py,pz),1-settle)
 yaw+=(1-settle)*Math.atan2(Math.sin(ry-r),Math.cos(ry-r))
 pitch+=(1-settle)*(rp-h)
 }
 if(a.type==='run'){
 const previous=a.speed
 a.speed+=T.MathUtils.clamp(a.targetSpeed-previous,-6*dt,5*dt)
 a.distance+=(previous+a.speed)*dt/7.2
 a.stride=2*Math.PI*(drink.avatar?.userData.gait?.phase||0)
 a.rubber.map.offset.y=-a.distance*1.71
 cam.position.y+=.017*Math.sin(a.stride*2);cam.position.x+=.015*Math.cos(a.stride)
 if(Math.floor(u*10)!==Math.floor((u-dt)*10)||previous!==a.speed&&a.speed===a.targetSpeed){
 showPace(a)
 statusPanel(a.readout.map.image.getContext('2d'),a.speed,a.distance,u);a.readout.map.needsUpdate=true
 }
 return '跑步机  ·  ↑ ↓ 调速　V 切换视角　E 结束'
 }
 if(a.type==='lift'){
 if(a.releaseAt!=null){
 a.lower=T.MathUtils.smootherstep(u-a.releaseAt,0,.44)
 if(a.lower===1)endAction()
 return '放下哑铃'
 }
 return a.kg+' kg  ·  弯举 '+Math.floor(u/2)+' 次'
 }
 if(a.type==='wash'){
 const ramp=T.MathUtils.smoothstep
 a.lather=ramp(u,1.42,1.9)*(1-ramp(u,3.85,4.38))
 cam.position.x-=a.dir*.086*a.lather
 a.gel.visible=u>.65&&u<1.45
 a.foam.forEach((o,i)=>{
 o.visible=u>1&&u<5
 const soap=1-T.MathUtils.smoothstep(u,1.35,1.89)
 o.position.set(a.x+a.dir*(.052+.054*soap+.059*Math.sin(i*7+u*3)),1.139+.041*Math.sin(i*4+u*5),a.z+.071*soap+.046*Math.cos(i*2+u*4))
 o.scale.setScalar(.012*Math.min(1,u-1,5-u))
 })
 a.jet.visible=true;a.jet.scale.x=1+.13*Math.sin(u*42)
 a.drops.forEach((o,i)=>{
 const t=(u*3+i*.173)%1
 o.visible=true;o.position.set(a.x+Math.sin(i*4)*t*.135,.95+.36*t*(1-t),a.z+Math.cos(i*4)*t*.15)
 })
 if(u>=6)endAction()
 return (u<1.7?'取洗手液':u<4?'揉搓起泡':'冲洗')+'  ·  '+Math.ceil(6-u)+' s'
 }
 if(a.type==='toilet'){
 const {waste,tail,paper}=a.stall
 if(u>1.3)waste.visible=true
 if(a.wipe!=null){
 const phase=Math.min(1,(u-a.wipe)/1.7)
 a.rub=Math.sin(phase*Math.PI)
 const sheet=a.stall.tissue,side=waste.position.x
 sheet.visible=phase<1
 sheet.position.set(side+.227,.76,11.78)
 sheet.position.lerp(new T.Vector3(side-.438,.636,10.61),1-T.MathUtils.smoothstep(phase,0,.36))
 sheet.position.lerp(new T.Vector3(side+.092,.554,11.76),T.MathUtils.smoothstep(phase,.69,1))
 sheet.rotation.set(phase*1.55,phase*2,phase*.45)
 tail.scale.y=.156+.146*a.rub;tail.position.y=.702-.073*a.rub
 if(phase===1){paper.visible=true;a.done=true}
 }
 return u<1.3?'如厕中…':a.done?'已擦拭 · E 起身':a.wipe!=null?'擦拭中…':'按 P 取纸擦拭 · E 起身'
 }
 if(a.type==='flush'){
 const waste=a.stall.waste
 waste.scale.setScalar(1-T.MathUtils.smoothstep(u,.4,1.95));waste.rotation.y=u*5
 if(u>2)waste.visible=false
 a.push.position.z=12.053-.017*Math.sin(Math.min(1,u*2)*Math.PI)
 a.basin.position.y=.508-.026*Math.sin(u/3*Math.PI)
 a.swirls.forEach((o,i)=>{o.visible=true;o.rotation.z=u*8+i*2;o.scale.setScalar(.98-(u*.81+i*.18)%1);o.position.y=a.basin.position.y+.015})
 if(u>=3)endAction()
 return '正在冲水'
 }
 if(a.type==='eat'){
 const smooth=T.MathUtils.smootherstep
 const pickup=smooth(u,.62,1.45)*(1-smooth(u,3.99,4.7))
 const bite=smooth(u,1.56,2.03)*(1-smooth(u,2.19,2.68))+smooth(u,2.96,3.39)*(1-smooth(u,3.55,3.99))
 a.grasp=smooth(u,.38,.84)*(1-smooth(u,4.45,4.92))
 meal.scale.z=1-.21*smooth(u,2,2.22)-.22*smooth(u,3.4,3.62)
 const direction=r?1:-1
 meal.position.set(x,.822+.117*pickup+.159*bite,z+direction*(.58-.15*pickup-.254*bite))
 meal.rotation.set(0,r,0)
 meal.rotateX(.12*pickup+.18*bite)
 pitch-=.115*pickup+.028*bite
 cam.rotation.set(pitch,yaw,0,'YXZ')
 cam.updateMatrixWorld()
 a.foodRotation.copy(cam.quaternion).invert().multiply(meal.quaternion)
 a.foodView.copy(meal.position).applyMatrix4(cam.matrixWorldInverse)
 if(u>=5)endAction()
 return '正在用餐'
 }
 return '休息中'
}
function display(x,y,z,w,h,mat){return mesh(new T.PlaneGeometry(w,h),mat,x,y,z)}
const historyPanel=panel(896,504,()=>{})
const screen=panel(768,384,()=>{})
const work=panel(1024,576,()=>{})

const weave=panel(256,256,g=>{
 g.fillStyle='#202631';g.fillRect(0,0,256,256)
 g.clearRect(0,0,256,256)
 for(let i=0;i<256;i+=4){
  g.fillStyle='#171f2a';g.fillRect(i,0,3,256)
  g.fillStyle='#313d4e';g.fillRect(0,i,256,2)
 }
})
weave.side=T.DoubleSide
const back=new T.PlaneGeometry(1,1,32,40)
function curve(u,v){
 const x=u*(.472+.048*Math.cos(v*6))
 return new T.Vector3(x,.815+v*.58,.246+.108*v-.85*x*x-.057*Math.exp(-((v+.21)**2)*29))
}
for(let i=0;i<back.attributes.position.count;i++){
 const p=back.attributes.position
 const a=curve(p.getX(i),p.getY(i));p.setXYZ(i,a.x,a.y,a.z)
}
back.computeVertexNormals()
const rim=[]
for(let i=0;i<4;i++)for(let k=0;k<13;k++){
 const f=k/13-.5
 rim.push(curve([f,.5,-f,-.5][i],[-.5,f,.5,-f][i]))
}
const edging=new T.TubeGeometry(new T.CatmullRomCurve3(rim,true),96,.016,8,true)
function slide(group,axis,delta,limit,idx){
 const start=group.position[axis],base=limit[idx]
 const unit={open:false,t:0,move(dt){
 this.t=T.MathUtils.damp(this.t,this.open?1:0,10,dt)
 group.position[axis]=start+delta*this.t;limit[idx]=base+delta*this.t
 }}
 slides.push(unit);return unit
}
const enamel=new T.MeshStandardMaterial({color:0xe0e7ee,roughness:.52,metalness:.1})
// The local +Z edge faces the operator on both sides of the bench.
// The clear knee bay, top height and drawer slides are common to every frame.
const deskFrames=new T.Group()
scene.add(deskFrames)
const powder=color=>new T.MeshStandardMaterial({color,metalness:.16,roughness:.46})
const sage=powder(0x64877b)
const cocoa=walnut.clone();cocoa.color.set(0x885438);cocoa.emissive.set(0x160a05)
const deskStyles=[
 {id:'snow',name:'云白',detail:'银灰升降架',tone:'#e4e4de',line:'#949fab',top:studioWhite,face:enamel,pull:metal,base:graphite,mat:cloth},
 {id:'oak',name:'浅橡',detail:'实木斜撑',tone:'#dab38a',line:'#fff6e6',top:oak,face:porcelain,pull:oak,base:porcelain,mat:felt},
 {id:'walnut',name:'胡桃',detail:'格栅与黄铜',tone:'#74432f',line:'#eac48c',top:cocoa,face:cocoa,pull:brass,base:graphite,mat:surface('#49372f',2,16)},
 {id:'ink',name:'曜黑',detail:'方管雪橇架',tone:'#29303a',line:'#c48b5c',top:graphite,face:graphite,pull:brass,base:graphite,mat:surface('#263749',2,22)},
 {id:'sage',name:'雾绿',detail:'岩板瀑布边',tone:'#72988b',line:'#faf4e7',top:quartz,face:sage,pull:porcelain,base:sage,mat:surface('#486861',2,17)}
]
const deskDialog=$('#deskStyles'),staffChoice=$('#deskStaff')
let deskPrefs={},deskDraft=null
try{
 const saved=JSON.parse(localStorage.officeDeskStyles||'{}')
 if(saved&&typeof saved==='object'&&!Array.isArray(saved))deskPrefs=saved
}catch{}
function defaultDesk(id){return deskStyles[id===14?0:(id+Math.floor(id/5))%deskStyles.length]}
function savedDesk(id){return deskStyles.find(s=>s.id===deskPrefs[id])||defaultDesk(id)}
function frameParts(style){
 const g=new T.Group(),{id,top,base,face,pull,mat}=style
 const part=(x,y,z,w,h,d,c,r=0)=>box(x,y,z,w,h,d,c,r,g)
 const thick=({snow:.038,oak:.055,walnut:.071,ink:.043,sage:.062})[id]
 part(0,.788-thick/2,0,2.31,thick,.98,top,.012)
 part(0,.779-thick,0,2.265,.018,.938,id==='walnut'||id==='ink'?brass:base,.004)
 part(0,.795,.19,1.02,.012,.41,mat,.005)
 part(.385,.635,-.381,1.24,.118,.049,face,.007)
 part(.765,.049,.14,.408,.071,.65,base,.008)
 part(.765,.39,-.206,.433,.642,.025,face)
 for(const y of [.077,.39,.704])part(.765,y,.14,.438,.029,.705,base)
 for(const k of [-1,1]){
 part(.765+.228*k,.39,.14,.022,.69,.71,face,.004)
 const x=1.067*k
 if(id==='snow'){
 part(x,.037,0,.084,.052,.804,metal,.013)
 part(x,.208,0,.073,.328,.146,base,.008)
 part(x,.548,0,.064,.369,.127,metal,.008)
 part(x,.365,0,.079,.012,.151,porcelain,.004)
 for(const f of [-1,1])part(x,.007,f*.336,.066,.014,.082,base)
 }else if(id==='oak'){
 for(const f of [-1,1]){
 part(x,.362,f*.241,.075,.75,.077,oak,.012).rotation.x=-f*.38
 part(x,.016,f*.379,.078,.032,.079,base,.005)
 }
 part(x,.486,0,.065,.053,.38,base,.006)
 part(x,.682,0,.089,.068,.581,base,.008)
 }else if(id==='walnut'){
 part(x,.36,0,.089,.678,.838,top,.009)
 part(x,.015,0,.063,.03,.802,base,.004)
 part(x,.054,0,.095,.012,.845,brass)
 for(let i=-4;i<=4;i++)part(x+i*.0095,.378,.42,.006,.631,.013,top)
 for(let i=-10;i<=10;i++)part(x-k*.049,.377,i*.038,.012,.634,.021,top)
 }else if(id==='ink'){
 for(const f of [-1,1])part(x,.377,f*.392,.064,.657,.056,base,.007)
 for(const y of [.031,.697])part(x,y,0,.065,.057,.843,base,.007)
 part(x,.365,0,.039,.038,.951,base,.004).rotation.x=k*.653
 part(x,.601,.421,.039,.095,.003,pull)
 }else{
 part(k*1.11,.371,0,.09,.71,.98,top,.012)
 part(k*1.051,.37,0,.03,.664,.9,face,.011)
 part(k*1.102,.018,0,.081,.036,.91,face,.006)
 }
 }
 if(id==='snow'||id==='ink'){
 part(-.821,.704,.455,.191,.048,.065,graphite,.01)
 for(let i=0;i<3;i++)part(-.816+i*.032,.704,.489,.02,.01,.004,metal)
 part(-.876,.704,.489,.047,.016,.003,'#a4dfed')
 }
 // Merge once per finish, then instance by employee placement.
 const batches=new Map()
 for(const o of g.children){
 o.updateMatrix()
 const geom=o.geometry.index?o.geometry.toNonIndexed():o.geometry.clone()
 if(!batches.has(o.material))batches.set(o.material,[])
 batches.get(o.material).push(geom.applyMatrix4(o.matrix))
 }
 return Array.from(batches,([material,parts])=>{
 const inst=new T.InstancedMesh(mergeGeometries(parts),material,roster.length)
 deskFrames.add(inst);return inst
 })
}
function refreshDesks(){
 if(deskDraft)deskDraft.rendered=false
 const transform=new T.Matrix4()
 for(const s of deskStyles){s.batches??=frameParts(s);s.count=0}
 for(const d of desks){
 const id=d.occupant?.profile.id??(d.real?14:60+d.index)
 const shared=!d.pod.active&&!deskPrefs[id]
 const s=deskDraft?.id===id?deskDraft.style:shared?deskStyles[1]:savedDesk(id)
 d.finish=s.id
 transform.makeRotationY(d.reverse?Math.PI:0).setPosition(d.x,0,d.z)
 for(const batch of s.batches)batch.setMatrixAt(s.count,transform)
 s.count++
 for(const [front,handle] of d.fittings){
 front.material=s.face;handle.material=s.pull
 handle.scale.x=({snow:1,oak:.62,walnut:1.37,ink:1.68,sage:.43})[s.id]
 }
 }
 for(const s of deskStyles)for(const batch of s.batches){
 batch.count=s.count;batch.instanceMatrix.needsUpdate=true
 batch.boundingBox=batch.boundingSphere=null
 }
}
function cabinet(desk){
 const {x,z}=desk,d=desk.reverse?-1:1
 desk.fittings=[]
 const cx=x+d*.765,front=z+d*.49
 for(const [n,y] of [.233,.547].entries()){
 const bin=new T.Group();facilities.add(bin);bin.position.set(cx,y,front)
 desk.fittings.push([box(0,0,0,.438,.282,.032,enamel,.008,bin),box(0,.062,d*.026,.215,.016,.028,trim,.006,bin)])
 box(0,-.125,-d*.29,.417,.016,.56,oak,0,bin)
 for(const k of [-1,1])box(.203*k,-.039,-d*.29,.012,.184,.56,oak,0,bin)
 box(0,-.04,-d*.565,.417,.18,.015,oak,0,bin)
 box(-.024,-.091,-d*.185,.238,.048,.265,n?0x375551:0xe6dec9,.006,bin)
 solid(cx,front,.438,.034,y+.14)
 const motion=slide(bin,'z',d*.39,limits.at(-1),1)
 station('bin','抽屉',cx,front+d*.12,1.28,null,{motion,n,d})
 }
}
// Fictional staff biographies. Alex owns the local dispatch seat.
const roster=`林知夏 女 应用数学 偏微分方程 比较两种网格步长下的热传导误差
陈柏舟 男 理论物理 量子力学 计算势阱宽度变化对能级的影响
周行远 男 计算数学 数值分析 检查迭代解的收敛阶
许澄 女 数学 拓扑学 验证曲面三角剖分的欧拉示性数
韩子衡 男 天文学 天体力学 比较行星轨道积分的长期偏差
何映雪 女 物理学 光学 估计双缝干涉条纹间距
沈予安 女 统计学 贝叶斯推断 检查后验预测区间的覆盖率
顾明哲 男 数学 概率论 估计随机游走的首次到达时间
吴秉谦 男 统计学 时间序列 分离日周期和长期趋势
江若宁 女 统计学 因果推断 检验对照组与处理组的协变量平衡
梁启明 男 数学 运筹学 求解带容量约束的最短路径
苏雨桐 女 地球物理学 信号分析 从地震波形中提取主频
唐云帆 男 计算机科学 形式化方法 验证任务状态转换的一致性
赵清越 女 计算数学 稀疏矩阵 对比矩阵分解的内存开销
陈致远 男 计算机科学 程序分析 审查并发任务的状态转换
郭嘉树 男 数学 图论 检查有向图中的强连通分量
陆可欣 女 计算机科学 编译原理 定位循环优化后的性能变化
高景行 男 应用数学 最优化 比较不同步长的梯度下降曲线
叶思齐 女 物理学 凝聚态物理 比较晶格振动的色散关系
张闻博 男 化学 物理化学 拟合反应速率与温度的关系
邵星遥 女 天文学 观测天文 校正光变曲线的背景噪声
程允之 男 物理学 流体力学 比较圆柱绕流的涡脱落频率
郑书妍 女 材料物理 晶体学 分析衍射峰与晶面间距
杨牧川 男 力学 连续介质力学 检验应力张量的对称性
秦霁月 女 地理科学 空间统计 比较空间插值的交叉验证误差
林峻 男 大气科学 边界层物理 估计风切变的垂直分布
徐嘉禾 女 海洋科学 物理海洋学 提取潮位观测的主要分潮
杜奕辰 男 地质学 地球化学 计算岩石样本的元素丰度比
宋南星 女 生态学 数理生态学 分析种群增长模型的平衡点
方景深 男 天体物理学 宇宙学 比较星系红移与距离的拟合残差
白沐宁 女 数学 数值几何 重建曲面的最短路径
胡昱辰 男 计算机科学 图形学 比较不同采样下的阴影偏差
杜承宇 男 物理学 凝聚态 计算晶格振动的频率分布
施可盈 女 统计学 生存分析 复核删失样本的置信区间
贺亦川 男 天文学 光谱学 拟合恒星光谱的吸收线
蒋望舒 女 化学 分析化学 检查标定曲线的线性范围
罗思遥 女 数学 组合数学 验证树的着色计数
梁松泽 男 计算机科学 编译原理 测试常量折叠的边界条件
金柏林 男 力学 流体力学 研究涡街的脱落频率
徐明月 女 地球物理 地震学 对齐相邻台站的震相
严知行 男 数学 微分几何 计算球面的测地曲率
蓝心怡 女 应用物理 光学 比较透镜组的成像误差
熊浩然 男 气象学 云物理 统计积云的日变化
丁佳音 女 计算机科学 数据库 评估聚合查询的执行计划
李庭轩 男 统计学 时间序列 分离观测数据的季节分量
孙文清 男 物理学 声学 模拟音乐厅的混响衰减
朱若溪 女 材料学 晶体学 标注衍射峰的晶面指数
谢启航 男 数学 运筹学 估算调度方案的等待时间
姚岚 女 海洋科学 海洋环流 对比不同水深的温度剖面
潘柏言 男 天文学 星系演化 统计星系形态的分布
傅秋桐 女 数学 概率论 计算随机游走的首次返回时间
王绍庭 男 计算机科学 可视化 生成三维等值面
林以晴 女 地理学 遥感 对齐多光谱地表影像
冯修远 男 力学 固体力学 估计梁的弯曲挠度
何书宁 女 统计学 回归分析 检验多元模型的残差
段泽 男 计算机科学 人机交互 比较两种导航方案的耗时
高雨薇 女 物理学 热力学 计算理想气体的循环效率
齐云舟 男 数学 实分析 核验积分序列的收敛条件
曾南乔 女 环境科学 水文学 绘制流域径流过程线
夏清和 男 应用数学 科学计算 比较自适应网格的精度`.split('\n').map((row,id)=>{
 const [name,gender,major,field,problem]=row.split(' ')
 return {name,gender,major,field,problem,background:'华裔',id}
})
let chairTemplate
const casterShape=new T.CylinderGeometry(.04,.04,.018,20)
const casterHub=new T.CylinderGeometry(.019,.019,.005,16)
const neckStitch=new T.TubeGeometry(new T.CatmullRomCurve3(Array.from({length:32},(_,k)=>{
 const a=k*Math.PI/16
 return new T.Vector3(.157*Math.sign(Math.cos(a))*Math.abs(Math.cos(a))**.56,.072*Math.sign(Math.sin(a))*Math.abs(Math.sin(a))**.56,0)
}),true),48,.0022,5,true)
const cableShape=new T.TubeGeometry(new T.CatmullRomCurve3([[0,1.1,-.043],[.049,1.016,-.095],[.038,.838,-.096],[.078,.796,-.146],[.098,.795,-.31]].map(v=>new T.Vector3(...v))),18,.004,6,false)
const deskPot=turned([[.036,0],[.041,.003],[.042,.009],[.05,.013],[.057,.075],[.057,.089],[.055,.091],[.051,.091],[.05,.089],[.048,.074],[.042,.017],[0,.017]],72)
const potEdges=deskPot.attributes.position
for(let i=0;i<potEdges.count;i++){
 const p=potEdges,y=p.getY(i)
 if(y<.012||y>.076)continue
 const r=1+.018*Math.cos(Math.atan2(p.getX(i),p.getZ(i))*36)
 p.setXYZ(i,p.getX(i)*r,y,p.getZ(i)*r)
}
deskPot.computeVertexNormals()
const deskSoil=new T.CylinderGeometry(.0498,.047,.006,32)
const loam=new T.MeshStandardMaterial({map:compost,bumpMap:compost,bumpScale:.0007,roughness:.98})
const potFoot=turned([[.042,0],[.056,.003],[.059,.007],[.06,.009],[.056,.009],[.052,.006],[.038,.005]],36)
const penHolder=new T.CylinderGeometry(.042,.038,.105,16)
const speakerRim=new T.TorusGeometry(.034,.003,6,32)
const speakerCone=new T.LatheGeometry([[0,.011],[.011,.009],[.014,.004],[.029,.011],[.032,.013],[.034,.01]].map(v=>new T.Vector2(...v)),32)
const coneFinish=new T.MeshStandardMaterial({color:0x414953,roughness:.38,metalness:.27,side:T.DoubleSide})
// Shared engineering reference cards. A curled lower edge casts off the divider.
const sheet=new T.PlaneGeometry(.157,.208,4,8)
for(let n=0;n<sheet.attributes.position.count;n++){
 const v=sheet.attributes.position
 v.setZ(n,.015*Math.pow(.5-v.getY(n)/.208,4)*(1+4*v.getX(n)))
}
sheet.computeVertexNormals()
const printouts=['OPTICS','WAVEFORM','TOPOLOGY','CONTROL','VECTOR'].map((label,k)=>{
 const paper=panel(256,336,g=>{
 g.fillStyle=['#f4ebd5','#e6e9e5','#f0e5d8','#f7efda','#e8eff2'][k];g.fillRect(0,0,256,336)
 g.fillStyle='#334552';g.font='800 20px Manrope';g.fillText(label,21,53)
 g.font='600 16px Manrope';g.fillText('0'+(k+1),211,53)
 g.fillRect(21,66,213,2)
 g.strokeStyle='#4258632e'
 for(let n=0;n<12;n++)g.strokeRect(24+n*17,86,17,132)
 for(let n=0;n<8;n++)g.strokeRect(24,86+n*16,204,16)
 for(let j=0;j<3;j++){
 g.strokeStyle=['#293d58','#d5784c','#438886'][j];g.lineWidth=2.5;g.beginPath()
 for(let a=0;a<204;a++){
 const t=a/204
 const y=k===0?(t-.5)*(j-1)*105:k===1?Math.sin(t*18+j)*46*(1-.65*t):k===2?Math.cos(j+t*7)*40:k===3?Math.tanh((t-.3-j*.13)*10)*44:Math.sin(t*Math.PI*(j+1))*49
 g.lineTo(24+a,152-y)
 }
 g.stroke()
 }
 g.fillStyle='#71818a'
 for(let j=0;j<5;j++)g.fillRect(23,246+j*12,194-(k*63+j*11)%65,4)
 })
 paper.transparent=false;return paper
})
// Real work is scoped to a conversation, not to the project's gallery.
function paintConversation(g,m,side=0){
 const view=m.sessionView
 if(!view||view.id!==m.live)return false
 const w=g.canvas.width,h=g.canvas.height
 g.save()
 g.scale(w/512,h/288)
 g.fillStyle='#101b1e';g.fillRect(0,0,512,288)
 g.fillStyle='#1b302f';g.fillRect(0,0,512,49)
 g.fillStyle='#83deac';g.beginPath();g.arc(21,24,5,0,Math.PI*2);g.fill()
 g.font='600 17px Manrope,Microsoft YaHei';g.fillStyle='#e6f1ed'
 g.fillText(view.name+'   /   '+view.provider,36,30,284)
 g.textAlign='right';g.fillStyle='#89d6b6'
 g.fillText(view.status+'  ·  '+view.time,492,30,156);g.textAlign='left'
 const photo=side===0&&!view.feed&&view.image
 const feed=side===-1?view.terminal:side===2?view.patch:side===0?view.feed:null
 const body=feed||(side===1?view.request:side===2?view.project:view.body)
 if(photo){
  const scale=Math.min(248/photo.width,184/photo.height)
  const width=photo.width*scale,height=photo.height*scale
  g.drawImage(photo,14+(248-width)/2,57+(184-height)/2,width,height)
 }
 const x=photo?280:20,area=492-x
 g.font='600 15px Manrope,Microsoft YaHei';g.fillStyle='#83cdb4'
 g.fillText(feed?(side===-1?'TERMINAL':side===2?'PATCH':view.label):side===1?'当前任务':side===2?'所属项目':view.label,x,78,area)
 g.font=feed?'16px Consolas,monospace':(photo?'16':'18')+'px Manrope,Microsoft YaHei';g.fillStyle='#e7edef'
 const lines=[]
 let line=''
 for(const char of (side===1?body.slice(0,650):body.slice(-650))){
  if(char==='\n'||g.measureText(line+char).width>area){
   if(line)lines.push(line)
   line=''
  }
  if(char!=='\n')line+=char
 }
 if(line)lines.push(line)
 const visible=side===1?lines.slice(0,6):lines.slice(-6)
 visible.forEach((text,i)=>{
  g.fillStyle=feed&&text.startsWith('+')?'#9de6b2':feed&&text.startsWith('-')?'#f49f82':'#e7edef'
  g.fillText(text,x,107+i*26,area)
 })
 g.fillStyle='#223432';g.fillRect(0,250,512,38)
 g.font='15px Manrope,Microsoft YaHei';g.fillStyle='#c6d9d1'
 g.fillText(view.project+'   ·   '+view.ref,20,275,photo?292:472)
 if(photo&&view.photoTime){
  g.textAlign='right';g.fillText('图片  '+view.photoTime,492,275,166)
 }
 g.restore()
 return true
}
function currentLog(t){
 return t.number&&['terminal','test','error'].includes(t.behavior)?t.log?.slice(-1800):''
}
function syncConversationDesk(m,t){
 if(!t||!m.live)return
 const msg=t.messages?.at(-1),src=t.image?.url
 const log=currentLog(t),body=log||t.stream||msg?.text||t.answer||t.current||t.title||'当前连接未提供会话正文'
 const request=t.messages?.findLast(r=>r.role==='user')?.text||t.current||t.title||'等待指令'
 const stamp=t.updatedAt||t.startedAt
 const time=stamp?new Date(stamp).toLocaleTimeString('zh-CN',{hour:'2-digit',minute:'2-digit',hour12:false}):'实时'
 const photoTime=t.image?.stamp?new Date(t.image.stamp).toLocaleString('zh-CN',{month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',hour12:false}):''
 const feed=monitorText(t).slice(-1000),terminal=t.terminal?.slice(-1000),patch=t.patch?.slice(-1000)
 const key=JSON.stringify([t.id,phaseName(t),body,src,request,time,t.project.key,photoTime,feed,terminal,patch])
 if(m.sessionView?.key===key)return
 const old=m.sessionView
 const view={key,id:t.id,provider:t.provider,project:t.project.name,ref:t.ref||'#'+t.number,
  name:m.name,body,request,status:phaseName(t),time,photoTime,src,label:log?'任务日志':t.stream||msg?.role==='assistant'?'最新回复':'当前任务'}
 m.sessionView=view
 Object.assign(view,{feed,terminal,patch})
 if(feed)view.label=t.stream?'实时回复':t.display==='terminal'?'TERMINAL':'PATCH'
 const redraw=()=>{
  const desk=m.reserved
  if(desk?.occupant===m&&m.live===t.id)desk.paint(m.task||t.title||'工作中')
 }
 if(src&&old?.src===src&&old.id===t.id){
  view.image=old.image
 }else if(src){
  const img=new Image()
  img.onload=()=>{
   const target=m.sessionView
   if(target?.src!==src||target.id!==t.id||!img.width||!img.height)return
   const thumb=document.createElement('canvas'),scale=Math.min(1,768/img.width,512/img.height)
   thumb.width=Math.max(1,Math.round(img.width*scale))
   thumb.height=Math.max(1,Math.round(img.height*scale))
   thumb.getContext('2d').drawImage(img,0,0,thumb.width,thumb.height)
   target.image=thumb
   redraw()
  }
  img.src=src
 }
 redraw()
}
function desk(x,profile,i,reverse){
 const {name,major,field}=profile
 const first=scene.children.length,main=profile.id===14
 const d=desks.at(-1),monitor=panel(512,288,()=>{})
 d.name=name;d.profile=profile;d.real=main;d.index=desks.length-1
 const auxiliary=[]
 d.paint=task=>{
 for(const [j,mat] of auxiliary){
 const g=mat.map.image.getContext('2d')
 if(d.occupant?.live&&paintConversation(g,d.occupant,j)){mat.map.needsUpdate=true;continue}
 g.fillStyle='#101619';g.fillRect(0,0,384,216)
 if(task){
 const accent=j===1?'#91ccb0':j===2?'#dfb888':'#97b5df'
 g.fillStyle=accent;g.fillRect(18,17,5,19)
 g.font='600 17px Manrope, Microsoft YaHei'
 g.fillText(j===1?'PROJECT':j===2?'SESSION':'TEAM',34,33)
 g.fillStyle='#eef1eb'
 if(j===1){
 g.font='600 29px Manrope, Microsoft YaHei';g.fillText(d.project,19,94,346)
 g.fillStyle=accent;g.font='17px Microsoft YaHei';g.fillText('工作室 0'+(d.zone+1)+'    /    '+d.provider,19,136,346)
 g.fillStyle='#26393b';g.fillRect(18,161,348,1)
 g.fillStyle='#afbdc0';g.fillText(d.occupant?.linked?'工作会话 · E 管理':d.occupant?.live?'本机同步 · 只读':'空席',19,193)
 }else if(j===2){
 g.font='600 37px Manrope';g.fillText(d.provider,18,111)
 g.font='18px Microsoft YaHei';g.fillText(d.name+'   ·   '+(d.occupant?.live?'运行中':'空席'),20,166)
 }else{
 const peers=desks.filter(a=>a.projectKey===d.projectKey)
 peers.sort((a,b)=>Number(!!b.occupant?.live||b.real)-Number(!!a.occupant?.live||a.real))
 for(const [k,a] of peers.slice(0,4).entries()){
 const y=74+k*36
 g.font='17px Microsoft YaHei';g.fillStyle='#edf1f0';g.fillText(a.name,18,y,109)
 g.fillStyle=accent;g.fillText(a.provider,134,y)
 g.fillStyle='#9cadba';g.fillText(a.real&&drink.hasLead?'本机':a.occupant?.live?'本机':'空席',306,y)
 }
 }
 }
 mat.map.needsUpdate=true
 }

 const {name,major,field,id}=d.profile
 const g=monitor.map.image.getContext('2d')
 if(d.occupant?.live&&paintConversation(g,d.occupant)){monitor.map.needsUpdate=true;return}
 g.fillStyle='#101619';g.fillRect(0,0,512,288)
 if(task){
 g.fillStyle='#cdb48e';g.font='600 24px Manrope';g.fillText(name+'   /   '+d.provider+'   ·   '+d.project,22,46,464)
 g.fillStyle='#e6eded';g.font='21px Microsoft YaHei';g.fillText(task.slice(0,21),22,92,468)
 g.fillStyle='#91c6bb';g.font='18px Microsoft YaHei';g.fillText(d.occupant?.linked?'工作会话  /  E 管理':d.occupant?.live?'本机会话  /  只读':major+'  /  '+field,22,133,455)
 if(d.cover&&!d.occupant?.live){
 const {image,name}=d.cover
 g.fillStyle='#0c1012';g.fillRect(0,0,512,288)
 const f=Math.min(512/image.width,224/image.height)
 g.drawImage(image,(512-image.width*f)/2,(224-image.height*f)/2,image.width*f,image.height*f)
 g.fillStyle='#ede9dd';g.fillRect(0,224,512,64)
 g.fillStyle='#15202a';g.font='600 18px Manrope, Microsoft YaHei';g.fillText(name,17,249,476)
 g.font='15px Manrope, Microsoft YaHei';g.fillText(d.project+'    /    项目共享截图',17,274,476)
 monitor.map.needsUpdate=true;return
 }
 if(d.occupant?.live){
 g.fillStyle='#85bfb8';g.font='600 30px Manrope';g.fillText(d.project,22,218,468)
 monitor.map.needsUpdate=true;return
 }
 g.strokeStyle='#2c4145';g.lineWidth=1
 for(let x=24;x<490;x+=46)for(let y=158;y<265;y+=27)g.strokeRect(x,y,46,27)
 for(let line=0;line<2;line++){
 g.strokeStyle=line?'#dcab72':'#85bfb8';g.lineWidth=2;g.beginPath()
 for(let k=0;k<=460;k++){
 const x=k/460,q=id+1
 const value=Math.sin(x*(q%6+2)*Math.PI+line*.49)*Math.exp(-x*(q%4)*.55)
 g.lineTo(24+k,212-45*value)
 }
 g.stroke()
 }
 }
 monitor.map.needsUpdate=true
 }
 shadow(x,.004,-2,3.6,2.45)
 const equipmentStart=scene.children.length
 const style=main?0:(i+Math.round(x*5)+50+(reverse?1:0))%3
 d.keyboard=makeKeyboard(d.index)
 d.keyboard.root.position.set(x,0,-2.084)
 scene.add(d.keyboard.root)
 oval(x+.344,.813,-2.09,.036,.012,.061,black)
 oval(x+.344,.821,-2.09,.036,.023,.061,0x404651)
 for(const side of [-1,1]){
 oval(x+.344+side*.016,.834,-2.113,.015,.009,.03,dark)
 box(x+.31,.824,-2.091+side*.009,.005,.006,.014,black,.002)
 }
 rod([x+.34,.842,-2.112],[x+.348,.842,-2.112],.008,metal)
 box(x+.344,.843,-2.057,.009,.002,.003,'#cfb180')
 box(x,.802,-1.902,1.01,.001,.002,0x617285)
 box(x,.802,-2.298,1.01,.001,.002,0x617285)
 const wide=style===2,quad=style===1
 for(const j of (wide?[0]:quad?[-1,0,1,2]:[-1,0,1])){
 const top=j===2,side=!top&&j!==0,xx=x+(side?j*.683:0),yy=top?1.592:1.163,zz=side?-2.487:-2.486
 const width=wide?1.61:.69,height=wide?.479:.394
 const angle=side?-j*.18:0
 for(const frame of [true,false]){
 const geo=new T.PlaneGeometry(width-(frame?0:.018),height-(frame?0:.018),wide?48:1)
 const v=geo.attributes.position
 if(wide)for(let n=0;n<v.count;n++)v.setZ(n,v.getX(n)**2*.25)
 geo.computeVertexNormals()
 const mat=frame?dark:main?(j===0?work:j===1?screen:historyPanel):j===0?monitor:panel(384,216,()=>{})
 if(!frame&&!main&&j!==0)auxiliary.push([j,mat])
 const o=mesh(geo,mat,xx,yy,zz);o.rotation.y=angle;o.translateZ(frame?-.009:0)
 if(!frame&&j===0)d.mainDisplay=o
 if(frame)o.material.side=T.DoubleSide
 }
 if(!wide)box(xx,yy,zz-.022,width,height,.026,dark,.01).rotation.y=angle
 if(!top){
 box(xx,.803,zz-.03,.236,.017,.167,metal,.006)
 box(xx,.976,zz-.068,.046,.348,.047,dark)
 mesh(cableShape,black,xx,0,zz)
 box(xx,.897,zz-.068,.054,.024,.06,metal,.005)
 box(xx,.817,zz-.068,.077,.019,.075,dark,.006)
 rod([xx-.059,1.112,zz-.053],[xx+.059,1.112,zz-.053],.026,metal)
 box(xx,1.11,zz-.043,.106,.109,.063,metal,.012)
 }
 if(top)box(xx,1.394,zz-.064,.045,.493,.048,metal)
 }
 const noteX=x-.90+.034*Math.sin(profile.id)
 box(noteX+.047,1.459,-2.867,.406,.348,.043,acoustic,.012)
 box(noteX+.047,1.052,-2.877,.025,.486,.024,brass)
 const print=mesh(sheet,printouts[profile.id%5],noteX,1.488,-2.842)
 print.rotation.z=.063*Math.cos(profile.id*3.5)
 oval(noteX,1.58,-2.838,.008,.008,.005,profile.id%2?brass:0xb24932)
 if(profile.id%3!==0){
 const post=box(noteX+.126,1.516,-2.842,.082,.082,.002,profile.id%2?0xf4ba70:0xdadba0)
 post.rotation.z=-.098
 for(let n=0;n<3;n++)box(noteX+.12,1.538-n*.012,-2.84,.049-.006*n,.002,.001,0x705a41).rotation.z=-.098
 }
 // Nearfield speakers below the displays, clear of the mouse and pen cup.
 for(const side of [-1,1]){
 const u=x+side*.445
 box(u,.797,-2.303,.105,.015,.099,black,.006)
 box(u,.875,-2.303,.109,.144,.106,dark,.009)
 box(u,.875,-2.248,.102,.136,.007,black,.003)
 mesh(speakerRim,metal,u,.851,-2.238)
 mesh(speakerCone,coneFinish,u,.851,-2.25).rotation.x=Math.PI/2
 oval(u,.851,-2.241,.013,.013,.006,black)
 oval(u,.913,-2.245,.018,.018,.004,metal)
 oval(u,.913,-2.242,.013,.013,.005,black)
 oval(u+.039,.816,-2.244,.002,.002,.001,warm)
 }
 d.pod.objects.push(...scene.children.slice(equipmentStart))
 // Plants and stationery remain on the shared table.
 if(profile.id%3!==1){
 const px=x-.91
 const pz=-2.052,style=profile.id%4
 mesh(potFoot,smoked,px,.789,pz)
 mesh(deskPot,[ceramic,celadon,0xb56e4c,ceramic][style],px,.794,pz)
 mesh(deskSoil,loam,px,.871,pz)
 for(let j=0;j<23;j++){
 const a=j*2.399,r=.046*Math.sqrt(j/23)
 const rock=mesh(grit,chips[j%9===0?4:j%4],px+r*Math.cos(a),.874,pz+r*Math.sin(a))
 rock.scale.set(.004,.0027,.0034);rock.rotation.y=a
 }
 for(let n=0;n<13;n++){
 const t=2.4*n+profile.id,u=n/12,r=.029-.026*u
 const dx=Math.sin(t),dz=Math.cos(t)
 const y=.881+u*(style%2?.069:.025)
 rod([px,.87,pz],[px+dx*r,y,pz+dz*r],.0017,greens[2])
 const leaf=mesh(style===2?frond:sprig,greens[(n+style)%5],px+dx*r,y-.001,pz+dz*r)
 leaf.scale.set(.045-.011*u,.069+.036*u+(style===2?.05:0),.072)
 leaf.rotation.set(1.27-1.06*u,t,.17*Math.sin(n),'YXZ')
 }
 }
 if(profile.id%2){
 mesh(penHolder,trim,x+.582,.841,-2.301)
 for(let n=0;n<4;n++)rod([x+.562+n*.011,.875,-2.297],[x+.549+n*.02,.966+.012*(n%3),-2.283-n*.014],.005,[0x282d31,0xedb264,0xb94132,0x345775][n])
 }

 const plateStart=scene.children.length
 box(x+.665,.842,-1.94,.297,.104,.032,metal,.008)
 box(x+.665,.796,-1.94,.311,.016,.097,dark,.006)
 d.nameplate=printSign(main?'陈致远 · Alex':name,.279,.084,true)
 display(x+.665,.844,-1.922,.279,.084,d.nameplate)
 d.pod.objects.push(...scene.children.slice(plateStart))
 const start=scene.children.length
 if(!chairTemplate){
 // Build the rolling chair once in local coordinates. Each material stays a single draw.
 const x=0
 const z=-1.49
 shadow(x,.005,z,1.6,1.38)
 rod([x,.1,z],[x,.49,z],.037,metal)
 rod([x,.12,z],[x,.279,z],.053,dark)
 rod([x,.282,z],[x,.304,z],.045,black)
 box(x,.403,z,.253,.057,.225,dark,.018)
 rod([x+.071,.395,z+.062],[x+.296,.397,z+.074],.009,metal)
 box(x+.274,.397,z+.074,.09,.022,.043,black,.009)
 for(let i=0;i<5;i++){
 const a=x+.344*Math.sin(i*1.257),b=z+.344*Math.cos(i*1.257)
 rod([x,.162,z],[a,.091,b],.027,dark)
 rod([a,.047,b],[a,.091,b],.016,metal)
 const angle=i*1.257+.48
 for(const side of [-1,1]){
 const dx=Math.cos(angle)*side,dz=-Math.sin(angle)*side
 for(const [shape,offset,mat] of [[casterShape,.018,black],[casterHub,.029,metal]]){
 const tire=mesh(shape,mat,a+dx*offset,.041,b+dz*offset)
 tire.rotation.set(0,angle,Math.PI/2,'YXZ')
 }
 }
 shadow(a,.007,b,.24,.21)
 }
 box(x,.474,z,.56,.108,.51,cloth,.052)
 mesh(back,weave,x,0,z)
 mesh(edging,dark,x,0,z)
 box(x,.71,z+.266,.102,.35,.045,dark,.019).rotation.x=.21
 for(const i of [-1,1]){
 rod([x+i*.259,.44,z],[x+i*.286,.676,z],.019,dark)
 box(x+i*.286,.691,z,.069,.046,.256,dark,.022)
 rod([x,.415,z+.18],[x+i*.203,.85,z+.236],.024,dark)
 }
 box(x,.772,z+.282,.34,.064,.043,dark,.02)
 box(x,1.129,z+.304,.065,.226,.047,metal,.017)
 box(x,1.214,z+.278,.339,.164,.091,cloth,.045).rotation.x=.22
 mesh(neckStitch,0x5e6979,x,1.206,z+.318).rotation.x=.22
 for(const side of [-1,1]){
 box(x+side*.113,.766,z+.307,.045,.106,.019,metal,.009)
 rod([x+side*.11,.8,z+.315],[x+side*.19,.89,z+.258],.012,dark)
 }
 for(const sign of [-1,1])rod([x+sign*.118,.56,z+.296],[x+sign*.179,.922,z+.251],.017,metal)
 const byMaterial=new Map()
 for(const o of scene.children.slice(start)){
 o.updateMatrix()
 if(!byMaterial.has(o.material))byMaterial.set(o.material,[])
 byMaterial.get(o.material).push(o.geometry.clone().applyMatrix4(o.matrix))
 scene.remove(o)
 }
 chairTemplate=new T.Group()
 for(const [mat,parts] of byMaterial){
 const geo=mergeGeometries(parts)
 chairTemplate.add(new T.Mesh(geo,mat))
 for(const part of parts)part.dispose()
 }
 }
 const seatObject=d.seatObject=chairTemplate.clone();seatObject.position.x=x;scene.add(seatObject)
 if(main)chair.add(...scene.children.slice(start))
 if(reverse)for(const o of scene.children.slice(first)){
 o.position.x=2*x-o.position.x;o.position.z=-5.8-o.position.z;o.rotateOnWorldAxis(new T.Vector3(0,1,0),Math.PI)
 }
 if(!main)d.parts=scene.children.slice(start)
}
fitOut(()=>{
 box(-5.797,1.009,4.24,2.78,.057,.86,quartz,.019)
 box(-5.797,.499,4.28,2.74,.98,.75,smoked,.02)
 for(let i=0;i<33;i++)box(-7.09+i*.081,.51,3.847,.045,.92,.038,smoked,.008)
 box(-5.797,.947,3.817,2.68,.016,.018,warm)
 box(-5.732,1.052,4.25,.536,.028,.357,oak,.011)
 for(let i=0;i<3;i++)for(let j=0;j<2;j++)teacup(-5.914+i*.163,1.066,4.175+j*.149,j?celadon:ceramic)
})
// Include the projecting drip trays and both corners of the counter in the walking grid.
const counter={x:-5.797,z:4.218,w:2.78,d:.926}
solid(counter.x,counter.z,counter.w+.18,counter.d+.16,2.28)
const machines=[],drink={quality,blocked,kind:'',held:0,elapsed:0}
function brewDisplay(x,coffee){
 const screen=panel(512,168,()=>{})
 screen.transparent=false
 inset(x,coffee?1.668:1.638,coffee?3.831:3.882,.246,.081,screen)
 let last=''
 return (level,flow)=>{
 const ml=Math.floor(level*36)*5,key=ml+'-'+flow
 if(key===last)return
 last=key
 const g=screen.map.image.getContext('2d'),accent=coffee?'#ffc384':'#97e9ff'
 g.fillStyle='#101416';g.fillRect(0,0,512,168)
 g.lineWidth=7
 for(const [finish,col] of [[1,'#394141'],[flow?level:1,accent]]){
 g.strokeStyle=col;g.beginPath();g.arc(91,84,60,2.15,2.15+finish*5.12);g.stroke()
 }
 g.fillStyle='#fff';g.font='600 41px Manrope';g.textAlign='center';g.fillText(coffee?'93°':'12°',91,98)
 g.textAlign='left';g.font='600 28px Manrope';g.fillStyle=accent
 g.fillText(flow?'DISPENSING':level?'READY':coffee?'ESPRESSO':'CHILLED',193,54)
 g.fillStyle='#eee';g.font='600 57px Manrope';g.fillText((level?ml:180)+' ml',190,122)
 screen.map.needsUpdate=true
 }
}
for(const [x,name] of [[-6.45,'咖啡'],[-5.14,'饮水']]){
 const coffee=name==='咖啡',w=coffee?.632:.455
 const dock=new T.Vector3(x,1.183,3.859)
 shadow(x,1.039,4.16,w*1.56,1.02)
 fitOut(()=>{
 const casing=coffee?graphite:ceramic
 box(x,1.06,4.204,w-.032,.044,.628,black,.015)
 box(x,1.407,4.312,w,.711,.444,casing,.037)
 box(x,1.343,4.088,w-.083,.477,.01,black)
 box(x,1.091,3.958,w-.035,.037,.386,nickel,.012)
 box(x,1.109,3.954,w-.059,.005,.351,graphite)
 for(let j=-8;j<=8;j++)box(x,1.112,3.942+j*.019,w-.073,.003,.012,nickel)
 for(const s of [-1,1]){
 box(x+s*(w/2-.026),1.333,4.026,.05,.496,.181,casing,.017)
 box(x+s*(w/2-.053),1.334,4.016,.005,.444,.115,nickel)
 box(x+s*(w/2-.024),1.33,3.936,.022,.434,.006,coffee?brass:nickel)
 for(let i=0;i<16;i++)box(x+s*w*.5,1.214+i*.015,4.396,.002,.006,.177,black)
 }
 box(x,1.66,4.164,w,.239,coffee?.643:.539,casing,.036)
 box(x,coffee?1.667:1.636,coffee?3.843:3.895,w-.034,coffee?.185:.14,.021,black,.009)
 box(x,1.549,3.958,w-.098,.014,.353,nickel,.006)
 box(x,1.573,3.866,.167,.049,.166,casing,.012)
 box(x,1.539,4.049,w-.14,.006,.018,coffee?warm:'#d8f3ff')
 for(const [r,y,h,c] of [[coffee?.076:.041,1.533,.022,graphite],[coffee?.059:.033,1.516,.018,nickel],[.019,1.498,.021,graphite]]){
 mesh(new T.CylinderGeometry(r,r,h,36),c,x,y,dock.z)
 }
 if(coffee){
 for(const s of [-1,1]){
 const px=x+s*.214
 mesh(new T.CylinderGeometry(.054,.054,.038,40),nickel,px,1.667,3.825).rotation.x=-Math.PI/2
 mesh(new T.CylinderGeometry(.048,.048,.009,40),graphite,px,1.667,3.804).rotation.x=-Math.PI/2
 mesh(new T.TorusGeometry(.051,.0025,6,44),warm,px,1.667,3.805)
 box(px,1.699,3.799,.004,.02,.002,warm)
 for(let i=-5;i<=5;i++)box(px+.065*Math.sin(i*.42),1.667+.065*Math.cos(i*.42),3.831,.002,.008,.002,nickel).rotation.z=-i*.42
 }
 bend([[x+.188,1.55,4.01],[x+.188,1.438,4.01],[x+.224,1.335,3.907],[x+.224,1.258,3.887]],.01,nickel)
 rod([x+.188,1.541,4.01],[x+.188,1.445,4.01],.022,black)
 box(x,1.789,4.233,.58,.023,.537,nickel,.01)
 for(let k=0;k<8;k++)box(x,1.803,4.001+k*.016,.526,.004,.007,graphite)
 mesh(turned([[.097,0],[.112,.018],[.164,.157],[.164,.181],[.16,.181],[.16,.157],[.108,.018]],48),new T.MeshPhysicalMaterial({color:0xb6ada1,transparent:true,opacity:.23,roughness:.19,side:T.DoubleSide,depthWrite:false}),x,1.801,4.31)
 mesh(new T.CylinderGeometry(.145,.099,.13,40),0x3b2016,x,1.87,4.31)
 const bean=new T.SphereGeometry(1,8,5)
 for(let n=0;n<375;n++){
 const a=n*2.39996,r=n<165?.135*Math.sqrt(n/165):.102+.044*((n-165)/210)
 const y=n<165?1.934+grain()*.009:1.817+.119*(n-165)/210
 const b=mesh(bean,[0x49281d,0x321d15,0x62371f][n%3],x+r*Math.cos(a),y,4.31+r*Math.sin(a))
 b.scale.set(.013,.008,.009);b.rotation.set(grain(),grain()*6,grain())
 }
 mesh(new T.CylinderGeometry(.169,.169,.012,48),graphite,x,1.984,4.31)
 mesh(new T.CylinderGeometry(.032,.034,.02,32),brass,x,2,4.31)
 }else{
 for(const s of [-1,1]){
 mesh(new T.TorusGeometry(.021,.002,6,28),s===1?'#fbb197':'#9edffb',x+s*.16,1.638,3.881)
 box(x+s*.16,1.638,3.881,.021,.003,.002,ceramic)
 if(s===1)box(x+s*.16,1.638,3.881,.003,.02,.002,ceramic)
 }
 mesh(new T.CylinderGeometry(.158,.167,.034,48),nickel,x,1.785,4.266)
 mesh(new T.CylinderGeometry(.091,.111,.038,40),graphite,x,1.817,4.266)
 const shell=[[.063,0],[.065,.047],[.096,.063],[.135,.078],[.158,.11],[.161,.133]]
 for(const h of [.151,.204,.35,.405])shell.push([.162,h-.012],[.17,h-.006],[.171,h+.007],[.162,h+.015])
 shell.push([.16,.438],[.15,.449],[.125,.45],[.118,.442],[0,.442])
 const bottle=new T.MeshPhysicalMaterial({color:0x84bbce,roughness:.13,transparent:true,opacity:.42,depthWrite:false,side:T.DoubleSide,clearcoat:.45})
 mesh(turned(shell,48),bottle,x,1.82,4.266).renderOrder=2
 mesh(turned([[.056,.01],[.059,.05],[.13,.082],[.155,.116],[.157,.322],[.155,.327],[.147,.323],[0,.322]],48),new T.MeshStandardMaterial({color:0x468ca9,transparent:true,opacity:.67,roughness:.18}),x,1.82,4.266)
 }
 })
 const cup=tumbler();cup.scale.set(.64,1,.64);cup.position.copy(dock)
 const stream=mesh(new T.CylinderGeometry(.004,.003,1,14),new T.MeshStandardMaterial({color:coffee?0xa9602c:0xafdceb,roughness:.1,transparent:true,opacity:coffee?.99:.64}),x,1.366,dock.z)
 mesh(new T.CylinderGeometry(.0008,.0006,1,6),coffee?'#d09861':'#edfaff',.001,0,-.0032,stream)
 const light=box(x,coffee?1.601:1.582,coffee?3.83:3.881,.056,.003,.003,coffee?warm:'#bcecff')
 const group=new T.Group();scene.add(group);group.add(cup,stream,light)
 const machine={x,name,dock,stream,ready:false,cup,light,time:0,update:brewDisplay(x,coffee)}
 const holder=new T.Group();group.add(holder);holder.add(cup)
 stream.raycast=()=>{};stream.children[0].raycast=()=>{}
 machine.vessel=breakable(holder,dock,cup.children[0].material,machine)
 machines.push(machine)
}
const zones=['AURORA','TIDELINE','Studio','UPDRAFT','RED BASIN'],roomSigns=[]
const walls3D=[]
const builds=['AURORA','TIDELINE','MERIDIAN','UPDRAFT','RED BASIN']
// The same projection draws each wall preview and its playable flight course.
const courses=[
 ['#173957','#e190ab','#593d6c','#2a2b4b','#faf0a7'],
 ['#215e98','#a8e6f1','#266582','#184363','#85ffdf'],
 ['#39567c','#ffc092','#935468','#402d50','#ffd976'],
 ['#224568','#8ec9de','#24555e','#193347','#fef6d7'],
 ['#60384b','#ffb567','#b54d34','#5e2636','#ffdf95']
]
function renderBuild(g,i,d,x,score,live){
 const [top,skyline,rock,sea,glow]=courses[i]
 const sky=g.createLinearGradient(0,0,0,326)
 sky.addColorStop(0,top);sky.addColorStop(1,skyline)
 g.fillStyle=sky;g.fillRect(0,0,1024,576)
 g.fillStyle=glow;g.beginPath();g.arc(715-i*81,184,65,0,7);g.fill()
 for(let j=0;j<4;j++){
 g.fillStyle=j<3?rock:sea;g.globalAlpha=.36+j*.21
 g.beginPath();g.moveTo(0,350)
 for(let n=-2;n<=66;n++){
 const y=n*.24+j*5+i*2.4
 g.lineTo(n*16-x*7,234+j*21+Math.sin(y)*32+Math.cos(y*2.71)*13+Math.sin(y*5.1)*5)
 }
 g.lineTo(1024,370);g.lineTo(0,370);g.fill()
 }
 g.globalAlpha=1;g.fillStyle=sea;g.fillRect(0,328,1024,248)
 for(let j=0;j<80;j++){
 const v=(j*73.37+d*8)%248
 g.fillStyle=j%4?'#ffffff24':'#ffffff52'
 g.fillRect((j*327.49+45*Math.sin(v*.01)-x*17+1024)%1024,328+v,v*.34+8,1+v*.006)
 }
 for(let j=7;j>=0;j--){
 const n=Math.floor(d)+j+1,z=n-d,scale=1/(z+.22)
 if(n>21)continue
 const px=512+(gateX(n,i)-x)*268*scale,py=306+91*scale
 g.lineWidth=Math.max(2,6*scale);g.strokeStyle=glow
 g.beginPath();g.ellipse(px,py,92*scale,87*scale,0,0,7);g.stroke()
 }
 g.fillStyle='#fff';g.beginPath();g.moveTo(512,411);g.lineTo(599,464);g.lineTo(512,449);g.lineTo(425,464);g.fill()
 g.fillStyle=glow;g.beginPath();g.moveTo(512,411);g.lineTo(525,458);g.lineTo(512,482);g.lineTo(499,458);g.fill()
 g.fillStyle='white';g.font='600 20px Manrope, Microsoft YaHei'
 g.fillText(builds[i]+'    /    '+(live?'通过 '+score+'    航门 '+Math.min(21,1+Math.floor(d))+' / 21':'FLIGHT TEST'),36,46)
 g.fillText(live?'A / D  左右转向     ·     Esc  返回办公室':'E    /    进入飞行测试',36,548)
}
function gateX(n,i){return Math.sin(n*1.71+.86*i)*.86}
const projectDialog=document.createElement('dialog'),flight=document.createElement('canvas')
projectDialog.style.cssText='box-shadow:0 0 0 100vmax #080e14;border:0;padding:0;background:#111;max-width:100vw;max-height:100vh'
flight.width=1024;flight.height=576;flight.style.cssText='display:block;width:min(100vw,177.77vh)'
projectDialog.append(flight);document.body.append(projectDialog)
const steering=new Set()
projectDialog.onkeydown=e=>{
 if(e.code==='Escape'){e.preventDefault();projectDialog.close();return}
 steering.add(e.code);e.preventDefault()
}
projectDialog.onkeyup=e=>steering.delete(e.code)
projectDialog.onclose=()=>{keys.clear();steering.clear()}
function playBuild(i){
 keys.clear();drag=pressed=false;steering.clear()
 projectDialog.showModal()
 const g=flight.getContext('2d')
 let d=0,x=0,score=0,prev=performance.now()
 function loop(now){
 if(!projectDialog.open)return
 const dt=Math.max(0,Math.min(.05,(now-prev)/1000));prev=now
 const turn=Number(steering.has('KeyD')||steering.has('ArrowRight'))-Number(steering.has('KeyA')||steering.has('ArrowLeft'))
 x=T.MathUtils.clamp(x+turn*dt*2.05,-1.22,1.22)
 const next=d+dt*(.68+i*.055)
 // Score at the depth of the glider, when the ring centre crosses its wing.
 const gate=Math.floor(next+.46)
 if(gate<=21&&Math.floor(d+.46)!==gate&&Math.abs(x-gateX(gate,i))<.34)score++
 d=next;renderBuild(g,i,d,x,score,true)
 if(d<21)requestAnimationFrame(loop)
 else{
 g.fillStyle='#112139dc';g.fillRect(0,190,1024,168)
 g.fillStyle='white';g.font='600 34px Manrope, Microsoft YaHei'
 g.fillText('航程结束    '+score+' / 21      Esc 返回办公室',192,285)
 }
 }
 requestAnimationFrame(loop)
}

function signPanel(title,code,w,h){
 return panel(w,h,g=>{
 g.fillStyle=code?'#f2f2ed':'#363a3d';g.fillRect(0,0,w,h)
 g.textAlign='center';g.textBaseline='middle'
 if(code){
 g.fillStyle='#b09268';g.fillRect(h*1.24,h*.24,2,h*.52)
 g.fillStyle='#60513f'
 g.font='500 '+Math.round(h*.43)+'px Fraunces, Georgia';g.fillText(code,h*.62,h*.51)
 }
 g.fillStyle=code?'#41372f':'#f8f3eb'
 g.font='600 '+Math.round(h*(code?.38:.46))+'px Manrope, Microsoft YaHei'
 g.fillText(title,w*.5,h*.5,w-(code?2.3:.42)*h)
 })
}
// Five walk-up demo stations share the atrium, leaving the north windows clear.
const pods=[]
const textile=[0xe4e0d7,0xc7d3ce,0xe0d6cb].map(color=>{
 const map=carpetTiles.clone();map.repeat.set(4,2.5)
 return new T.MeshStandardMaterial({color,map,bumpMap:map,bumpScale:.001,roughness:.98})
})
for(let i=0;i<5;i++){
 const x=(i-2)*10+(i===2?2.73:0),code='0'+(i+1),z=-8.98
 const sign=signPanel(zones[i],code,1536,144);roomSigns.push(sign)
 const title=signPanel(builds[i],code,1536,144)
 const mat=panel(1024,576,g=>renderBuild(g,i,0,0,0,false))
 shadow(x,.005,z,4.5,1.55)
 block(x,.306,z,2.68,.535,.46,cocoa,.036)
 for(let n=-32;n<=32;n++)box(x+n*.04,.311,z+.231,.027,.48,.022,walnut,.005)
 box(x,.59,z,2.74,.048,.5,limestone,.016)
 box(x,.07,z,2.54,.104,.34,graphite)
 box(x,.555,z+.236,2.59,.01,.01,warm)
 solid(x,z,2.44,.16,2.275)
 box(x,1.439,z,2.44,1.677,.135,graphite,.033)
 box(x,1.44,z-.073,2.34,1.571,.022,walnut,.01)
 display(x,1.353,z+.071,2.356,1.325,mat)
 display(x,2.136,z+.071,2.356,.211,title)
 display(x,1.55,z-.086,2.28,.209,sign).rotation.y=Math.PI
 walls3D.push(station('project','进入 '+builds[i]+' · 试玩',x,z+.071,2.46,null,{studio:i,title,mat}))
}
for(const bay of [0,1])for(let i=0;i<5;i++){
 const x=(i-2)*10,offset=podZ(i,bay)+2.9,begin=scene.children.length
 const pod={zone:i,bay,x,z:podZ(i,bay),seats:[],objects:[],active:false}
 pods.push(pod)
 // Shallow cable spine, inset rug and a pair of woven acoustic rafts.
 box(x,-.004,-2.9,7.93,.014,4.92,textile[(i+bay)%3])
 for(const side of [-1,1]){
 box(x+side*3.926,.0035,-2.9,.016,.001,4.85,felt)
 box(x,.0035,-2.9+side*2.421,7.86,.001,.016,felt)
 for(let n=0;n<6;n++){
 const zz=-2.9+side*(.22+n*.145)
 box(x,3.426,zz,6.75,.18,.085,n%3?acoustic:ash,.014)
 }
 }
 box(x,.455,-2.9,7.08,.711,.094,walnut,.018)
 box(x,.813,-2.9,7.08,.018,.09,brass)
 const name=pod.sign=signPanel('共享长桌','0'+(i+1),1536,144)
 for(const side of [-1,1]){
 box(x,2.89,-2.9+side*.017,2.31,.236,.031,brass,.009)
 display(x,2.89,-2.9+side*.034,2.267,.209,name).rotation.y=side<0?Math.PI:0
 }
 for(const dx of [-.91,.91])box(x+dx,3.06,-2.9,.008,.13,.008,brass)
 for(const k of [-1,0,1])for(const reverse of [false,true]){
 const u=x+k*2.36,z=(reverse?-3.51:-2.29)+offset
 const d={x:u,z,reverse,zone:i,bay,pod}
 pod.seats.push(d);desks.push(d);solid(u,z,2.36,1.12)
 ledges.push(limits.at(-1).ledge={x:u,z,d:reverse?-1:1,h:.788})
 if(desks.length!==15){solid(u,z+(reverse?-.8:.8),.74,.7);d.chairLimit=limits.at(-1)}
 const profile=roster[desks.length-1]
 desk(u,profile,i,reverse)
 const side=reverse?-1:1,tagStart=scene.children.length
 box(u,1.942,-2.9+side*.034,1.07,.192,.06,0x51483f,.012)
 box(u,1.337,-2.9+side*.021,.038,1.047,.028,brass,.007)
 d.tag=signPanel(profile.field,'',512,96)
 display(u,1.942,-2.9+side*.067,1.05,.18,d.tag).rotation.y=reverse?Math.PI:0
 pod.objects.push(...scene.children.slice(tagStart))
 }
 for(const o of scene.children.slice(begin))o.position.z+=offset
 for(const d of pod.seats){
 cabinet(d)
 if(d.parts){d.chair=new T.Group();d.chair.add(...d.parts);scene.add(d.chair);delete d.parts}
 }
 // Leave the plants and stationery out when the computers are stowed.
 pod.shared=new T.Group();scene.add(pod.shared)
 for(const dx of [-2.31,.26,2.15]){
 const u=x+dx,z=pod.z+(dx>1?-.31:.28)
 for(let j=0;j<2;j++){
 box(u,.821+j*.035,z,.334,.032,.236,j?ash:sage,.005,pod.shared).rotation.y=.17*j
 box(u,.822+j*.035,z,.33,.022,.239,studioWhite,0,pod.shared).rotation.y=.17*j
 }
 }
}
for(const x of [-15,15])planter(x,-6.36,1.25)
// Reusable tabletop objects. Materials and cover textures are shared across
// the lounge and the three reading bars; cups join the existing breakable set.
const bookPaint=['#253f38','#a15135','#c9b893'].map((color,i)=>panel(384,512,g=>{
 g.fillStyle=color;g.fillRect(0,0,384,512)
 g.fillStyle=i===2?'#203b36':'#f9f1d8'
 g.font='500 46px Fraunces';g.fillText(['Manhattan','Form','Habitat'][i],26,71)
 g.font='600 12px Manrope';g.fillText('N E W   Y O R K     /     0'+(i+1),28,103)
 g.beginPath();g.arc(192,307,133,0,Math.PI*2);g.clip()
 g.fillStyle=['#bd7548','#d8bb91','#406c63'][i];g.fillRect(0,0,384,512)
 g.strokeStyle='#fff6df';g.lineWidth=3
 for(let k=0;k<20;k++){
 g.beginPath();g.arc(214,434,52+13*k,0,Math.PI*2);g.stroke()
 }
}))
function book(x,y,z,i,angle){
 const group=new T.Group()
 scene.add(group);group.position.set(x,y,z);group.rotation.y=angle
 const cover=[sage,cocoa,walnut][i]
 for(const h of [.002,.035])box(0,h,0,.213,.004,.28,cover,0,group)
 box(-.105,.018,0,.009,.035,.28,cover,.002,group)
 box(0,.018,0,.203,.031,.272,studioWhite,0,group)
 mesh(new T.PlaneGeometry(.213,.28),bookPaint[i],0,.0375,0,group).rotation.x=-Math.PI/2
}
const crema=panel(192,192,g=>{
 g.fillStyle='#a36138';g.fillRect(0,0,192,192)
 g.lineWidth=6;g.strokeStyle='#e5b986';g.beginPath();g.arc(96,96,87,0,Math.PI*2);g.stroke()
 g.fillStyle='#fae0b9'
 for(let n=0;n<8;n++)for(const sign of [-1,1]){
 g.beginPath();g.ellipse(96+sign*(14+n*1.22),46+n*12,10+n*2.7,5.3,sign*.38,0,Math.PI*2);g.fill()
 }
 g.fillRect(94,39,4,125)
})
function latte(x,y,z){
 mesh(new T.CylinderGeometry(.081,.079,.009,32),cocoa,x,y+.005,z)
 teacup(x,y+.01,z,ceramic)
 const cup=cups.at(-1)
 const drinkTop=mesh(new T.CircleGeometry(.039,40),crema,0,.082,0,cup.root)
 drinkTop.rotation.x=-Math.PI/2
 cupIndex.set(drinkTop,cup)
 cup.surface=y+.013
}
const globe=new T.MeshStandardMaterial({color:0xfff4df,emissive:0xffdea8,emissiveIntensity:.49,roughness:.31})
const globeShade=turned([[.018,0],[.157,-.09],[.182,-.127],[.184,-.145],[.176,-.143],[.149,-.096],[.018,-.012]],40)
for(const [i,x] of [-20,-10,10].entries()){
 // Fluted apron, recessed lighting and a continuous foot rail.
 box(x,.123,-20.169,4.53,.153,.039,graphite)
 for(let j=-27;j<=27;j++)box(x+.081*j,.556,-20.181,.053,.777,.041,cocoa)
 box(x,.942,-20.153,4.418,.018,.017,warm)
 rod([x-2.19,.254,-20.036],[x+2.19,.254,-20.036],.017,brass)
 for(const k of [-2.15,-.65,.65,2.15])rod([x+k,.225,-20.18],[x+k,.254,-20.036],.016,brass)
 for(const k of [-1.4,0,1.4]){
 const u=x+k,h=2.482+(k?.12:0)
 rod([u,3.365,-20.297],[u,h,-20.297],.006,graphite)
 rod([u,h+.073,-20.297],[u,h-.021,-20.297],.024,brass)
 mesh(globeShade,i===1?sage:cocoa,u,h,-20.297)
 oval(u,h-.126,-20.297,.101,.093,.101,globe)
 shadow(u,.012,-19.74,.84,.683)
 mesh(new T.TorusGeometry(.163,.011,8,40),brass,u,.304,-19.74).rotation.x=Math.PI/2
 rod([u-.163,.304,-19.74],[u+.163,.304,-19.74],.009,brass)
 oval(u,.61,-19.74,.209,.035,.209,cocoa)
 box(u,1.04,-20.758,.24,.007,.075,graphite,.003)
 for(const s of [-1,1])box(u+s*.043,1.044,-20.758,.048,.002,.012,metal)
 }
 const bx=x+(i===1?.76:-.786)
 book(bx,1.037,-20.41,i,.18)
 book(bx+.026,1.075,-20.418,(i+1)%3,-.084)
 latte(x+(i===1?-.68:.724),1.038,-20.324)
}
// Northeast corner suite. Two separate approaches from the promenade and
// the east aisle let visitors reach the meeting console without crossing the desk.
const executive=(()=>{
 const center=19.8,z=-18.65
 const led=panel(1280,560,()=>{})
 function glassRun(x,z,w,d){
 block(x,1.785,z,w,3.57,d,guardGlass)
 for(const h of [.041,3.526])box(x,h,z,w+.045,.082,d+.045,graphite)
 for(const h of [1.027,1.06])box(x,h,z,w+.009,.011,d+.009,brass)
 for(const s of [-.5,.5])box(x+w*s,1.78,z+d*s,.045,3.56,.045,graphite)
 }
 glassRun(14.52,-20.07,.04,1.82)
 glassRun(14.52,-16.11,.04,2.72)
 for(const x of [17.63,19.99,22.35,24.22])glassRun(x,-14.75,x>24?1.38:2.36,.04)
 box(15.485,3.391,-14.75,1.935,.35,.1,walnut)
 display(15.485,3.388,-14.695,1.81,.174,signPanel('EXECUTIVE','68',1024,96))
 const floor=timberMat.clone();floor.color.set(0xcaab93)
 for(const key of ['map','normalMap']){floor[key]=floor[key].clone();floor[key].repeat.set(2.5,1.5)}
 box(19.74,-.011,-17.86,10.38,.038,6.18,floor)
 box(center,.009,-18,5.22,.014,3.89,textile[0])
 for(const side of [-1,1]){
 box(center+side*2.53,.017,-18,.015,.002,3.75,brass)
 box(center,.017,-18+side*1.87,5.07,.002,.015,brass)
 }
 // Book-matched smoked walnut pedestal desk, leather inset and brass reveal.
 shadow(center,.019,z,5.2,2.76)
 block(center,.787,z,3.38,.092,1.126,cocoa,.044)
 box(center,.737,z,3.28,.014,1.034,brass)
 const deskLeather=surface('#24332f',2,15);deskLeather.roughness=.64
 box(center,.836,z+.128,1.803,.009,.763,deskLeather,.004)
 const seam=panel(1536,640,g=>{
 g.strokeStyle='#b29a73';g.lineWidth=1.6;g.setLineDash([9,5]);g.strokeRect(11,11,1514,618)
 })
 seam.depthWrite=false
 display(center,.841,z+.128,1.80,.759,seam).rotation.x=-Math.PI/2
 for(const s of [-1,1]){
 const u=center+1.19*s
 box(u,.387,z,.69,.68,.926,cocoa,.053)
 box(u,.061,z,.6,.087,.84,graphite,.015)
 for(let n=-6;n<=6;n++)box(u+n*.046,.378,z-.458,.032,.596,.025,walnut,.009)
 for(let n=0;n<3;n++){
 box(u,.216+.199*n,z+.46,.601,.186,.026,cocoa,.009)
 box(u,.264+.199*n,z+.484,.174,.013,.025,brass,.005)
 }
 }
 box(center,.863,z-.17,.43,.032,.243,metal,.014)
 box(center,1.096,z-.208,.109,.45,.077,graphite,.011)
 box(center,1.343,z-.116,1.84,.833,.066,black,.03)
 const monitor=display(center,1.346,z-.08,1.794,.785,led)
 const wings=[-1,1].map(side=>{
  const mat=panel(512,768,()=>{})
  const group=new T.Group()
  group.position.set(center+side*1.144,1.44,z-.003);group.rotation.y=-side*.42
  scene.add(group)
  box(0,0,0,.464,.69,.038,graphite,.017,group)
  box(0,-.122,-.085,.051,.31,.052,inox,.01,group)
  box(-side*.232,-.132,-.092,.488,.051,.044,graphite,.01,group)
  const screen=mesh(new T.PlaneGeometry(.442,.664),mat,0,0,.021,group)
  return screen
 })
 const kb=makeKeyboard(4);kb.root.position.set(center,.04,z+.35);scene.add(kb.root)
 oval(center+.31,.858,z+.354,.039,.027,.066,dark)
 for(const side of [-1,1])oval(center+.31+side*.014,.874,z+.333,.017,.011,.036,graphite)
 rod([center+.306,.884,z+.333],[center+.314,.884,z+.333],.009,aluminum)
 box(center,.947,z-.081,.346,.006,.006,brass)
 oval(center+.873,.947,z-.081,.004,.004,.003,'#d7ebdb')
 latte(center-1.005,.833,z+.336)
 // Task light, desk folio and pen.
 const lampX=center-1.48
 oval(lampX,.852,z,.147,.026,.147,brass)
 rod([lampX,.85,z],[lampX,1.34,z],.014,brass)
 mesh(turned([[.01,0],[.215,0],[.214,.02],[.187,.083],[.133,.138],[.051,.166],[.001,.169]]),brass,lampX,1.247,z)
 const bulb=oval(lampX,1.249,z,.193,.016,.193,globe.clone())
 rod([lampX,1.412,z],[lampX,1.437,z],.022,brass)
 rod([lampX,.871,z],[lampX,.943,z],.023,graphite)
 rod([lampX-.129,.855,z],[lampX+.129,.855,z],.008,brass)
 // A small baked falloff keeps the desk light local even on low graphics.
 const wash=panel(256,256,g=>{
 const grad=g.createRadialGradient(128,128,9,128,128,127)
 grad.addColorStop(0,'#ffce85a6');grad.addColorStop(.48,'#ffbb5b48');grad.addColorStop(1,'#ffbd5b00')
 g.fillStyle=grad;g.fillRect(0,0,256,256)
 })
 wash.depthWrite=false;wash.blending=T.AdditiveBlending
 const pool=display(lampX,.835,z,.819,1.038,wash)
 pool.rotation.x=-Math.PI/2
 rod([lampX+.135,1.249,z],[lampX+.135,1.076,z],.0019,brass)
 oval(lampX+.135,1.07,z,.009,.018,.009,brass)
 const light=()=>{
 pool.visible=!pool.visible
 bulb.material.emissiveIntensity=pool.visible?.49:0
 bulb.material.color.set(pool.visible?0xfff4df:0x897767)
 $('#deskLight').setAttribute('aria-pressed',String(pool.visible))
 $('#deskLight').textContent=pool.visible?'关台灯':'开台灯'
 }
 $('#deskLight').onclick=light
 const folio=new T.Group()
 folio.position.set(center+1.248,.834,z+.122);folio.rotation.y=.17;scene.add(folio)
 box(0,.022,0,.361,.037,.454,studioWhite,.009,folio)
 for(const height of [.003,.044])box(0,height,0,.374,.006,.468,sage,.003,folio)
 box(-.18,.022,0,.018,.043,.466,sage,.009,folio)
 box(.134,.048,0,.012,.004,.472,brass,0,folio)
 box(.046,.014,.239,.009,.002,.045,brass,0,folio)
 rod([center+1.155,.89,z+.26],[center+1.201,.89,z+.098],.007,graphite)
 rod([center+1.196,.89,z+.116],[center+1.201,.89,z+.098],.0075,brass)
 rod([center+1.181,.896,z+.169],[center+1.195,.896,z+.119],.002,brass)
 // Full-height executive task chair, kept clear of the approach on either side.
 const mic=center+.91
 oval(mic,.912,z+.258,.093,.03,.09,graphite)
 rod([mic,.926,z+.258],[mic,1.13,z+.285],.011,brass)
 oval(mic,1.19,z+.295,.048,.089,.048,graphite)
 oval(mic,1.135,z+.328,.009,.006,.007,'#f6ad65')
 station('radio','麦克风 · 发起广播',mic,z+.57,1.22)
 const chairZ=-17.44,chairStart=scene.children.length
 solid(center,chairZ,.824,.82,1.38)
 shadow(center,.02,chairZ,1.7,1.45)
 const leather=surface('#684435',1,9);leather.roughness=.52
 for(let k=0;k<5;k++){
 const t=k*Math.PI*.4,u=center+.352*Math.cos(t),v=chairZ+.352*Math.sin(t)
 rod([center,.156,chairZ],[u,.105,v],.025,metal)
 oval(u,.067,v,.041,.057,.044,graphite)
 }
 rod([center,.12,chairZ],[center,.398,chairZ],.049,metal)
 rod([center,.133,chairZ],[center,.29,chairZ],.059,graphite)
 rod([center,.231,chairZ],[center,.246,chairZ],.06,brass)
 box(center,.354,chairZ,.464,.056,.51,graphite,.025)
 rod([center-.144,.337,chairZ],[center-.316,.303,chairZ-.047],.009,metal)
 box(center-.337,.301,chairZ-.05,.082,.021,.047,graphite,.009)
 cushion(center,.394,chairZ,.666,.133,.576,leather)
 cushion(center,.922,chairZ+.284,.675,1.016,.154,leather,-.102)
 for(let n=0;n<4;n++)cushion(center,.625+n*.212,chairZ+.182+n*.021,.604,.217,.113,leather,-.102)
 for(const s of [-1,1]){
 rod([center+s*.299,.367,chairZ],[center+s*.321,.688,chairZ],.018,brass)
 box(center+s*.321,.673,chairZ,.056,.064,.167,graphite,.012)
 box(center+s*.321,.706,chairZ,.078,.047,.386,leather,.021)
 }
 for(const s of [-1,1])box(center+s*.225,.934,chairZ+.361,.012,.667,.013,cocoa,.005).rotation.x=-.102
 box(center,1.187,chairZ+.391,.514,.047,.023,brass,.008).rotation.x=-.102
 const seat=new T.Group()
 seat.name='Executive chair'
 seat.position.set(center,0,chairZ)
 seat.add(...scene.children.slice(chairStart))
 for(const part of seat.children)part.position.sub(seat.position)
 scene.add(seat)
 // Private reading nook and low library on the inner wall.
 block(22.58,.389,-15.094,4.12,.767,.555,cocoa,.028)
 box(22.58,.788,-15.094,4.19,.037,.593,limestone,.014)
 for(let i=0;i<6;i++){
 const u=20.9+i*.672
 box(u,.405,-15.375,.659,.64,.024,walnut,.011)
 box(u,.657,-15.398,.149,.014,.023,brass)
 }
 for(let n=0;n<13;n++){
 const h=.235+.092*Math.abs(Math.sin(n*7.1))
 box(21.1+n*.061,.806+h/2,-15.14,.058,h,.21,[sage,cocoa,graphite,ash][n%4])
 box(21.1+n*.061,.86,-15.249,.046,.005,.009,brass)
 }
 for(let n=0;n<3;n++)mesh(turned([[.092,0],[.138,.114],[.106,.203],[.054,.224],[.054,.275],[.046,.278]]),[ceramic,celadon,brass][n],23.57+n*.311,.808,-15.08).scale.y=1+n*.46
 const sx=23.16,sz=-19.96
 shadow(sx,.014,sz,3.7,2.13)
 block(sx,.264,sz,2.745,.366,1.056,upholstery,.13)
 cushion(sx,.761,sz-.37,2.69,.66,.304,upholstery,.09)
 for(const s of [-1,1]){
 cushion(sx+s*.556,.47,sz+.081,1.112,.198,.792,upholstery)
 cushion(sx+s*1.234,.574,sz,.238,.483,1.027,upholstery)
 cushion(sx+s*.825,.804,sz-.079,.491,.478,.189,s===1?sage:felt,.21,s*.19,.16)
 }
 station('rest','窗边会客沙发 · 坐下',sx,sz+.43,1.44,[sx,1.4,sz+.246,Math.PI,-.064],{atrium:-1,seatHeight:.569})
 shadow(sx,.012,-17.68,2.36,1.73)
 block(sx,.242,-17.68,1.406,.461,.742,cocoa,.087)
 box(sx,.477,-17.68,1.522,.056,.817,limestone,.024)
 book(sx-.342,.505,-17.621,1,-.215)
 book(sx-.304,.543,-17.637,0,.083)
 mesh(turned([[.096,0],[.11,.016],[.122,.127],[.098,.16],[.047,.211],[.049,.245],[.04,.245],[.039,.214]]),celadon,sx+.344,.505,-17.782)
 for(let j=0;j<7;j++){
 const t=j*2.4,dx=Math.sin(t),dz=Math.cos(t),h=.296+.11*Math.cos(j*5)
 const u=sx+.344,v=-17.782
 rod([u,.699,v],[u+.157*dx,.699+h,v+.157*dz],.003,greens[1])
 for(let i=2;i<=4;i++){
 const leaf=mesh(sprig,greens[(i+j)%5],u+.039*i*dx,.699+h*i/4,v+.039*i*dz)
 leaf.scale.set(.067,.151,.076);leaf.rotation.set(.83,t+.77*(i%2?1:-1),.23,'YXZ')
 }
 }
 planter(16.82,-20.54,1.56)
 for(const dir of [-1,1])for(let k=0;k<9;k++)box(24.885,1.786,-17.77+dir*(1.831+k*.117),.087,3.572,.068,walnut,.009)
 // The screen uses one persistent texture, separate from the static walls.
 box(24.858,1.817,-17.77,.103,1.74,3.43,cocoa,.017)
 box(24.803,1.817,-17.77,.016,1.697,3.397,brass)
 const dashboard=panel(1600,800,()=>{})
 dashboard.transparent=false
 const mount=new T.Group();scene.add(mount)
 mesh(new T.PlaneGeometry(3.36,1.68),dashboard,24.787,1.817,-17.77,mount).rotation.y=-Math.PI/2
 station('dashboard','项目进度墙 · 工作统计与会议',24.23,-17.77,3.24)
 box(24.767,2.863,-17.77,.31,.026,3.35,brass)
 box(24.663,2.845,-17.77,.067,.016,3.29,warm)
 // Adjustable venetian blinds, split into bays between the window mullions.
 const shadeGroup=new T.Group()
 shadeGroup.position.set(19.78,3.354,-20.817);scene.add(shadeGroup)
 const slats=new T.InstancedMesh(new T.BoxGeometry(10.18,.015,.088),ash,36)
 slats.frustumCulled=false;shadeGroup.add(slats)
 for(let i=0;i<36;i++)slats.setMatrixAt(i,new T.Matrix4().makeRotationX(.87).setPosition(0,-.084*i,0))
 shadeGroup.scale.y=.045
 box(19.78,3.414,-20.817,10.21,.148,.161,graphite)
 box(14.58,1.303,-19.37,.079,.251,.141,brass,.021)
 box(14.63,1.303,-19.37,.028,.158,.091,graphite)
 const closed=localStorage.officeBlinds==='down'
 station('blinds',closed?'升起百叶帘':'降下百叶帘',14.646,-19.37,1.91)
 station('executive','坐上老板椅 · 项目总览与会话管理',center,chairZ,1.91,[center,1.303,chairZ-.34,0,-.089],{chairZ})
 station('conference','召集全员会议',21.37,-15.328,1.68)
 const panelMat=signPanel('MEETING   /   全员会议','G',1024,96)
 box(21.43,1.368,-15.025,1.577,.194,.051,graphite,.015)
 display(21.43,1.368,-15.054,1.54,.151,panelMat).rotation.y=Math.PI
 for(const x of [20.815,22.045])box(x,1.052,-15.02,.023,.49,.03,brass)
 return {dashboard,led,wings,shadeGroup,closed,slide:Number(closed),seat,chairZ,kb,monitor,light}
})()
function updateExecutive(){
 const g=executive.led.map.image.getContext('2d')
 const byProject=new Map()
 const sessions=taskBoard?.all()||[]
 const flows=taskBoard?.jobs().filter(j=>j.running)||[]
 const stamp=JSON.stringify([online,pods.filter(p=>p.active).length,sessions.map(t=>[t.id,t.provider,t.project.key,t.project.name,t.status,t.busy,t.approvals?.length]),flows.map(j=>[j.id,j.lines.length])])
 if(executive.last===stamp)return
 executive.last=stamp
 for(const task of sessions){
 const {project}=task,working=task.busy??['工作中','停止中'].includes(task.status)
 const row=byProject.get(project.key)||{key:project.key,name:project.name,total:0,running:0,id:task.id}
 if(working&&!row.running)row.id=task.id
 row.total++;if(working)row.running++
 byProject.set(project.key,row)
 }
 const rows=[...byProject.values()].sort((a,b)=>b.running-a.running||b.total-a.total)
 executive.rows=rows.slice(0,5)
 executive.hasMore=rows.length>5
 const active=rows.reduce((sum,row)=>sum+row.running,0)
 const total=sessions.length
 g.fillStyle='#172b2b';g.fillRect(0,0,1280,560)
 function text(value,x,y,size,color='#f6f0de',width=1200){
 g.fillStyle=color;g.font='500 '+size+'px Manrope, Microsoft YaHei';g.fillText(value,x,y,width)
 }
 text('智能体办公室',55,80,47)
 text('项目总览   /   68F',1004,75,25,'#cfbd95')
 g.fillStyle='#46605c';g.fillRect(55,116,1170,2);g.fillRect(402,153,2,292)
 text('正在工作',56,183,27,'#a5c8ba')
 text(String(active),52,306,119)
 text('/  '+total,223,303,58,'#9ab6a9')
 text(rows.length+' 个项目   ·   '+pods.filter(p=>p.active).length+' 组工位',57,390,24)
 if(!rows.length)text(online?'等待本机会话':'工作台未连接',468,253,42)
 for(const [i,r] of executive.rows.entries()){
 const y=183+60*i
 text(r.name,460,y,29,'#f3eee1',439)
 g.fillStyle='#38534f';g.fillRect(940,y-14,141,8)
 g.fillStyle='#a1d6ba';g.fillRect(940,y-14,141*r.running/r.total,8)
 text(r.running+' / '+r.total,1114,y,25)
 }
 g.fillStyle='#223c39';g.fillRect(0,475,1280,85)
 text('E    管理会话',55,530,27,'#e9d2a2')
 if(rows.length)text('点击项目进入会话',460,530,24,'#b3cac1')
 text(rows.length>5?'另有 '+(rows.length-5)+' 个项目':'G    全员会议',986,530,25)
 executive.led.map.needsUpdate=true
 const issues=sessions.filter(t=>t.approvals?.length||['等待确认','出错'].includes(t.status))
 for(const [i,screen] of executive.wings.entries()){
  const mat=screen.material,c=mat.map.image.getContext('2d')
  c.fillStyle=i?'#20272c':'#302a27';c.fillRect(0,0,512,768)
  const line=(s,y,size,color='#fcf6e8')=>{c.fillStyle=color;c.font='500 '+size+'px Manrope,Microsoft YaHei';c.fillText(s,34,y,444)}
  line(i?'协作流程':'待处理',78,42)
  line(String(i?flows.length:issues.length),224,119,i?'#a8d4cb':'#ecc193')
  const list=i?flows.map(j=>[j.project,j.lines.at(-1)?.role||'等待派发']):issues.map(t=>[t.project.name,t.provider+' · '+t.status])
  list.slice(0,4).forEach(([k,v],j)=>{line(k,310+j*95,31);line(v,349+j*95,25,'#c9bfb4')})
  if(!list.length)line(i?'暂无运行中的流程':'暂无待处理事项',332,29)
  line(i?'查看运营中心   ↗':'查看审批与异常   ↗',670,29)
  mat.map.needsUpdate=true
 }
}
refreshDesks()
// Batch repeating geometry while keeping the operator and monitors live.
const gearNames=['棒球棒','M4A1','Glock 17','指虎','手榴弹']
const rack=new T.Group()
rack.position.set(-20.678,0,2.62);rack.rotation.y=Math.PI/2;scene.add(rack)
const iron=new T.MeshStandardMaterial({color:0x33383a,metalness:.52,roughness:.38})
const gunmetal=new T.MeshStandardMaterial({color:0x656a67,metalness:.52,roughness:.32})
const wrap=new T.MeshStandardMaterial({color:0x1b1e1b,roughness:.89})
const olive=new T.MeshStandardMaterial({color:0x556040,roughness:.57})
function collectible(id){
 const obj=new T.Group();obj.name=gearNames[id]
 const block=(x,y,z,w,h,d,m=iron,r=.003)=>box(x,y,z,w,h,d,m,Math.min(w/2,h/2,d/2,r),obj)
 const cyl=(x,y,z,r,l,mat=iron,along=false)=>{
 const o=mesh(new T.CylinderGeometry(r,r,l,24),mat,x,y,z,obj)
 if(along)o.rotation.z=Math.PI/2
 return o
 }
 const loop=(x,y,z,r,t,m)=>mesh(new T.TorusGeometry(r,t,10,32),m,x,y,z,obj)
 const turn=(points,mat)=>mesh(new T.LatheGeometry(points.map(q=>new T.Vector2(...q)),48),mat,0,0,0,obj)
 const oxide=new T.MeshStandardMaterial({color:0x272c33,roughness:.46,metalness:.72})
 const rubber=new T.MeshStandardMaterial({color:0x202326,roughness:.83})
 const mark=(text,x,y,z,w,h)=>{
 const stamp=panel(512,96,g=>{
 g.fillStyle='#b3b7ae';g.font='bold 66px Consolas';g.textAlign='center';g.fillText(text,256,71,500)
 })
 for(const d of [-1,1])mesh(new T.PlaneGeometry(w,h),stamp,x,y,d*z,obj).rotation.y=d<0?Math.PI:0
 }
 function bore(x,y,r){
 for(const [offset,size,mat] of [[0,r,oxide],[.001,r*.72,gunmetal],[.002,r*.55,0x06070a]])cyl(x+offset,y,0,size,.001,mat,true)
 }
 if(id===0){
 turn([[0,-.146],[.021,-.146],[.025,-.142],[.025,-.134],[.014,-.126],[.014,.133],[.018,.229],[.03,.429],[.034,.554],[.034,.646],[.032,.654],[.026,.659],[0,.662]],walnut)
 cyl(0,-.006,0,.015,.22,wrap)
 for(let i=0;i<19;i++)cyl(0,-.107+i*.011,0,.0154,.0016,iron)
 for(const y of [.112,.119,.573,.583])cyl(0,y,0,y>.5?.0343:.0154,.004,brass)
 }else if(id===1){
 // Recess the right face for the moving ejection port.
 block(.046,.088,-.006,.218,.068,.042,iron,.006)
 block(.046,.072,.019,.218,.036,.016,iron,.004)
 block(.046,.118,.019,.218,.008,.016,iron,.002)
 block(-.032,.102,.019,.062,.029,.016,iron,.003)
 block(.114,.102,.019,.082,.029,.016,iron,.003)
 block(-.012,.005,0,.042,.122,.035,wrap,.009).rotation.z=-.26
 block(.094,.045,0,.075,.043,.056,iron,.005).rotation.z=.17
 block(.098,.024,0,.077,.006,.058,oxide,.002).rotation.z=.17
 cyl(.322,.096,0,.010,.395,iron,true)
 cyl(.503,.096,0,.014,.048,oxide,true)
 bore(.527,.096,.014)
 for(const d of [-1,1]){
  for(let k=0;k<6;k++)block(-.015-k*.003,.024-k*.012,d*.018,.034,.003,.003,gunmetal,.001)
 for(const x of [-.038,.069,.137])cyl(x,.077,.028*d,.005,.004,gunmetal).rotation.x=1.57
 if(d<0){
 block(.023,.105,.028*d,.085,.022,.007,oxide)
 block(.023,.105,.033*d,.065,.01,.004,0x11151a)
 }

 }

 mark('M4A1',.106,.085,.028,.031,.007)
 mark('CARBINE',.101,.052,.030,.037,.005)

 }else if(id===2){
 block(0,0,0,.044,.123,.035,wrap,.008).rotation.z=-.26
 block(-.014,-.054,0,.042,.004,.036,iron)
 const slideStart=obj.children.length
 // Continuous far cheek avoids a pair of seams below the engraving.
 block(.057,.066,-.012,.191,.043,.013,oxide,.002)
 block(-.004,.066,.006,.069,.043,.025,oxide,.002)
 block(.109,.066,.006,.087,.043,.025,oxide,.002)
 block(.048,.052,.006,.042,.015,.025,oxide,.001)
  for(const d of [-1,1]){
 for(let i=0;i<5;i++)block(.116+i*.006,.064,.0185*d,.002,.028,.001,0x0c1014,.0004).rotation.z=-.16
 }
 const etch=(txt,x,y,w,s)=>{
 const ink=panel(768,96,g=>{
 g.font='500 63px Arial';g.fillStyle='#94989b';g.textAlign='center';g.fillText(txt,384,69,740)
 })
 mesh(new T.PlaneGeometry(w,.0067),ink,x,y,s*.01885,obj).rotation.y=s<0?Math.PI:0
 }
 etch('GLOCK     17     Gen5     AUSTRIA     9×19',.052,.065,.119,-1)
 etch('17     Gen5',.009,.065,.031,1)
 etch('AUSTRIA     9×19',.091,.065,.045,1)
 const slide=new T.Group();slide.name='slide';slide.add(...obj.children.slice(slideStart));obj.add(slide)
 block(.058,.043,0,.148,.019,.033,iron)
 cyl(.109,.071,0,.011,.095,iron,true);bore(.157,.071,.011)
 cyl(.15,.055,0,.006,.009,gunmetal,true)
 block(.103,.034,0,.061,.008,.029,rubber)
 for(const d of [-1,1]){
 block(-.006,-.012,d*.017,.037,.077,.003,rubber,.001).rotation.z=-.26

 block(.015,.037,.018*d,.024,.006,.005,gunmetal,.001)
 cyl(.035,.043,.018*d,.002,.004,metal).rotation.x=1.57
 }
 }else if(id===3){
 for(let i=-1.5;i<=1.5;i++)loop(i*.022,.013-.003*i*i,0,.012,.0035,brass).name='guard'+(i+1.5)
 block(0,-.024,0,.083,.014,.014,brass,.006)
 block(0,.028,0,.086,.009,.017,brass,.003)
 block(0,.029,.01,.082,.006,.009,brass,.002)
 for(const x of [-.033,-.011,.011,.033])block(x,.034,0,.017,.004,.013,brass,.0018)
 for(const d of [-1,1])block(d*.037,-.012,0,.012,.033,.013,brass,.005).rotation.z=-d*.38
 }else{
 turn([[0,-.05],[.021,-.048],[.035,-.028],[.038,.006],[.031,.032],[.017,.041],[0,.042]],olive)
 for(const y of [-.03,-.013,.005,.022])cyl(0,y,0,.038-Math.abs(y)*.12,.003,wrap)
 cyl(0,.045,0,.015,.024,iron)
 block(.012,.06,0,.054,.011,.015,gunmetal)
 block(.039,.026,0,.009,.074,.017,gunmetal).rotation.z=.22
 const pin=new T.Group();pin.name='pullRing';obj.add(pin);pin.position.set(-.028,.054,.009)
 mesh(new T.TorusGeometry(.0155,.0018,12,36),metal,0,0,0,pin)
 mesh(new T.CylinderGeometry(.0013,.0013,.041,10),metal,.028,0,0,pin).rotation.z=Math.PI/2
 mesh(new T.TorusGeometry(.004,.0012,9,16),brass,.014,0,0,pin).rotation.x=.71
 const band=new T.MeshStandardMaterial({color:0xc3a455,metalness:.33,roughness:.6})
 cyl(0,.024,0,.0288,.0031,band)
 cyl(0,.039,0,.016,.004,iron)
 cyl(0,.044,0,.016,.003,gunmetal)
 for(const s of [-1,1]){
 cyl(.005,.056,s*.009,.004,.003,gunmetal).rotation.x=1.57
 block(.012,.058,s*.008,.049,.003,.003,iron)
 block(.038,.025,s*.007,.002,.053,.002,iron).rotation.z=.22
 }
 const stencil=panel(256,88,g=>{
 g.fillStyle='#e1cf8c';g.textAlign='center';g.font='bold 39px Consolas'
 g.fillText('FRAG',128,37);g.font='bold 23px Consolas';g.fillText('LOT  68-24',128,68)
 })
 stencil.depthWrite=false
 for(const r of [0,Math.PI])mesh(new T.CylinderGeometry(.03875,.03875,.016,40,1,true,-.52,1.04),stencil,0,.001,0,obj).rotation.y=r
 }
 if(id===1||id===2)finishModel(obj,id,box)
 dressGear(obj)
 return obj
}
solid(-20.66,2.62,.39,3.76,2.7)
box(0,1.55,0,3.74,2.11,.155,walnut,.021,rack)
box(0,1.53,.089,3.59,1.84,.04,0x464945,.017,rack)
for(let j=0;j<40;j++)box(0,.69+j*.042,.116,3.53,.007,.01,0x292c29,0,rack)
for(const y of [.592,2.457])box(0,y,.159,3.59,.017,.028,warm,0,rack)
for(const x of [-1.78,-1.06,-.35,.35,1.06,1.78])box(x,1.52,.143,.012,1.81,.047,brass,0,rack)
const displayLight=new T.PointLight(0xffebca,3.2,3.35)
displayLight.position.set(-19.65,2.25,2.68);scene.add(displayLight)
const collection=gearNames.map((name,i)=>{
 const x=(i-2)*.708,stand=new T.Group();rack.add(stand)
 stand.position.set(x,i===0?1.266:1.602,.208)
 if(i===1)stand.rotation.z=Math.PI/2
 const item=collectible(i);stand.add(item)
 const plaque=mesh(new T.PlaneGeometry(.548,.126),printSign((i+1)+'   '+name,.548,.126,true),x,.936,.182,rack)
 for(const sign of [-1,1])box(x+.035*sign,stand.position.y-.018,.163,.011,.015,.101,brass,.004,rack)
 const capacity=i===1?30:i===2?17:0
 return {item,stand,name,id:i,firearm:!!capacity,rifle:i===1,capacity,ammo:capacity}
})
for(const h of collection)if(h.firearm){
 h.trigger=h.item.getObjectByName('trigger')
 h.carrier=h.item.getObjectByName('carrier')
 h.pressure=0
}
const pistolSlide=collection[2].item.getObjectByName('slide')
const rackSpot=station('rack','武器墙',-20.4,2.62,2.66,null)
let chosen=1
function stow(){
 const held=drink.gear
 if(!held)return
 if(attack?.held===held)attack=drink.attack=null
 finishLook();drink.reload=null
 if(atDesk()){
 document.body.classList.remove('armedSeat')
 drink.action.slide=-.246
 }
 if(held.firearm){
 const stock=held.item.getObjectByName('telescopingStock')
 if(stock)stock.position.x=0
 held.pressure=held.trigger.rotation.z=held.carrier.position.x=0
 if(!held.rifle)pistolSlide.position.x=0
 positionMagazine(held.item,held.rifle,0)
 }
 if(held.id===4){
 const ring=held.item.getObjectByName('pullRing')
 ring.visible=true;ring.position.set(-.028,.054,.009);ring.quaternion.identity()
 }
 if(held.id===3)for(let i=-1.5;i<=1.5;i++){
 const ring=held.item.getObjectByName('guard'+(i+1.5))
 ring.position.set(i*.022,.013-.003*i*i,0);ring.quaternion.identity()
 }
 held.item.visible=true
 held.stand.add(held.item);held.item.position.set(0,0,0);held.item.rotation.set(0,0,0)
 pressed=pending=false;drink.gear=null;resetSight()
 say('已归还 · '+held.name)
}
function gearHint(gear){
 if(gear.id===4)return drink.attack?.primed?'已拉环 · 松开左键投掷 · Q 归还':'手榴弹 · 按住左键拉环 · 松开投掷 · H 检视 · Q 归还'
 return gear.name+' · 左键使用'+(gear.firearm?' · 右键开镜 · R 换弹':'')+' · H 检视 · Q 归还'
}
function equip(i){
 if(target!==rackSpot||drink.action||drink.kind)return
 if(drink.gear===collection[i])return stow()
 stow();chosen=i;drink.gear=collection[i]
 scene.add(drink.gear.item)
 audioStart()
 say(gearHint(drink.gear)+' · 命中会给对应会话发送「继续干活」')
}

// Panoramic dual-chamber workstation. Fabrication dimensions below are in mm.
const tower={x:.98,z:.142,width:.27,depth:.444,height:.448}
function workstationHardware(){
 const near=new T.Group(),far=new T.Group(),lights=new T.Group(),farLights=new T.Group(),rotor=new T.Group()
 const faces=[new T.Group(),new T.Group()]
 const PI=Math.PI,half=PI/2
 const lit=c=>new T.MeshBasicMaterial({color:c})
 const ice=lit(0xe2f6ff),iceEdge=lit(0x629cf9),white=lit(0xf2f6fa)
 // Approximate the strips of reflected ceiling light and the cool bounce inside each
 // case in local space. All 60 cases share shaders instead of per-seat point lights.
 function metal(color,roughness=.46,metalness=.43){
 const mat=new T.MeshStandardMaterial({color,roughness,metalness})
 mat.onBeforeCompile=s=>{
 const vary='varying vec3 caseP,caseN,caseE;\n'
 s.vertexShader=vary+s.vertexShader.replace('#include <project_vertex>',`
 #include <project_vertex>
 caseP=position;
 caseN=normal;
 caseE=(cameraPosition-(modelMatrix*instanceMatrix*vec4(position,1.)).xyz)*mat3(modelMatrix*instanceMatrix);
 `)
 s.fragmentShader=vary+s.fragmentShader.replace('#include <opaque_fragment>',`
 vec3 N=normalize(caseN),eye=normalize(caseE),R=reflect(-eye,N);
 float grazing=pow(1.-abs(dot(N,eye)),3.);
 float sheen=pow(max(0.,R.y*.87-R.x*.49),14.)+.5*pow(max(0.,R.z*.8+R.y*.6),22.);
 float inside=smoothstep(.035,.075,caseP.y)*(1.-smoothstep(.392,.432,caseP.y));
 float floorLight=pow(max(0.,1.-abs(caseP.y-.062)*6.6),2.)*max(.08,-N.y);
 float skyLight=pow(max(0.,1.-abs(caseP.y-.39)*4.7),2.)*max(.08,N.y);
 float sideLight=pow(max(0.,1.-length(caseP.xz-vec2(.041,.137))*4.6),1.7)*max(.06,N.z);
 vec3 tint=vec3(.47,.7,1.);
 outgoingLight*=.65+.35*smoothstep(.018,.085,caseP.y);
 outgoingLight+=tint*(.003+.047*grazing+.11*sheen)*(.32+metalness);
 outgoingLight+=tint*inside*(floorLight+skyLight+sideLight)*(.175+diffuseColor.rgb);
 #include <opaque_fragment>
 `)
 }
 return mat
 }
 const black=metal(0x101319,.58,.23),shell=metal(0x1b1e24,.32,.61),steel=metal(0x66717e,.34,.65)
 const edge=metal(0x373d49,.31,.53),rubber=metal(0x080b0f,.82,.09),board=metal(0x17191e,.66,.17)
 const rect=(p,x,y,z,w,h,d,m,r=0)=>box(x,y,z,w,h,d,m,r,p)
 const block=(...args)=>rect(near,...args)
 function disc(p,x,y,z,r,h,m,axis='z',n=32){
 const o=mesh(new T.CylinderGeometry(r,r,h,n),m,x,y,z,p)
 if(axis==='z')o.rotation.x=half
 if(axis==='x')o.rotation.z=half
 return o
 }
 function ring(p,x,y,z,r,t,m,axis='z'){
 const o=mesh(new T.TorusGeometry(r,t,5,64),m,x,y,z,p)
 if(axis==='x')o.rotation.y=-half
 if(axis==='y')o.rotation.x=-half
 return o
 }
 function sheet(p,x,y,z,w,h,m,axis='z'){
 const o=mesh(new T.PlaneGeometry(w,h),m,x,y,z,p)
 if(axis==='x')o.rotation.y=-half
 if(axis==='y')o.rotation.x=-half
 return o
 }
 function wire(points,r,m){
 const path=new T.CatmullRomCurve3(points.map(a=>new T.Vector3(...a)))
 mesh(new T.TubeGeometry(path,28,r,8,false),m,0,0,0,near)
 }
 function ink(w,h,draw){
 const m=panel(w,h,draw)
 m.transparent=false;m.alphaTest=.42
 return m
 }
 const meshScreen=ink(512,1024,g=>{
 g.fillStyle='#15191f';g.fillRect(0,0,512,1024)
 for(let j=0;j<100;j++)for(let k=0;k<48;k++){
 const x=k*11+(j%2)*5.5,y=j*10.3
 g.fillStyle='#343c45';g.beginPath();g.arc(x,y+.9,4.45,0,7);g.fill()
 g.fillStyle='#050608';g.beginPath();g.arc(x,y,4.45,0,7);g.fill()
 }
 })
 const glass=new T.ShaderMaterial({
 transparent:true,depthWrite:false,
 vertexShader:`
 varying vec3 eye,n;
 varying vec2 coords;
 void main(){
  vec4 pos=modelMatrix*instanceMatrix*vec4(position,1.);
  eye=cameraPosition-pos.xyz;
  n=mat3(modelMatrix*instanceMatrix)*normal;
  coords=uv;
  gl_Position=projectionMatrix*viewMatrix*pos;
 }`,
 fragmentShader:`
 varying vec3 eye,n;
 varying vec2 coords;
 void main(){
  vec3 v=normalize(eye),N=normalize(n),r=reflect(-v,N);
  float fres=pow(1.-abs(dot(v,N)),4.);
  float ceiling=smoothstep(.04,.7,r.y);
  float stripe=abs(fract(r.x*2.5+.27*r.z)-.5);
  float bank=smoothstep(.13,.16,r.y)*(1.-smoothstep(.41,.44,r.y));
  float panes=(1.-smoothstep(.42,.48,stripe))*bank;
  float softbox=1.-smoothstep(.025,.063,abs(r.z*.58+r.y*.78-r.x*.23-.23));
  vec2 d=min(coords,1.-coords);
  float rim=1.-smoothstep(.001,.004,min(d.x,d.y));
  float a=.065+.18*fres+.025*ceiling+.051*panes+.038*softbox+.27*rim;
  vec3 glow=vec3(.32,.48,.67)*(.014+fres*.49+panes*.19+softbox*.13+rim*.53);
  gl_FragColor=vec4(glow,a);
  #include <colorspace_fragment>
 }`
 })
 // Seamless front-left glass edge. PSU and cable runs sit behind the motherboard.
 for(const x of [-96,96])for(const z of [-181,181]){
 block(x,12,z,48,22,53,black,4)
 block(x,2,z,45,4,46,rubber,2)
 }
 block(0,36,0,270,29,444,shell,2)
 block(0,51,0,267,3,440,black)
 block(0,435,0,270,26,444,shell,2)
 block(0,420,0,268,4,440,rubber)
 block(0,234,-216,268,374,11,black)
 block(130,234,0,10,374,440,shell)
 block(88,232,-80,78,366,260,black)
 block(-128,234,-216,12,378,12,shell)
 block(125,234,216,18,378,12,shell)
 // Reuse the two actual panes for collision, independent of the camera's
 // current LOD and instance ordering. The rails obscure the top/bottom 6 mm.
 const glazing=[sheet(near,-135,234,2,440,376,glass,'x'),sheet(near,0,234,222,270,376,glass)]
 const templates=glazing.map(o=>{
 const {width,height}=o.geometry.parameters
 const side=o.rotation.y!==0
 const shape=new T.PlaneGeometry((width-(side?10:20))*.001,(height-12)*.001)
 const at=o.position.clone().multiplyScalar(.001)
 if(side)at.z+=.005
 else at.x-=.009
 return {shape,at,rotation:o.quaternion.clone()}
 })
 block(-134.2,234,221,.9,374,1.25,edge)
 for(const y of [50,419]){
 block(-134,y,0,2,5,440,black)
 block(0,y,221,268,5,2,black)
 }
 block(0,448.2,-2,237,1,407,rubber,0)
 sheet(near,0,448.9,-2,232,403,meshScreen,'y')
 for(const x of [-124,124])for(const z of [-212,212]){
 disc(near,x,448,z,2.4,1.3,rubber,'y',12)
 block(x,448.8,z,3,.3,.6,edge)
 }
 // Recessed front I/O strip, indicator and round power key.
 block(0,36,222,263,22,1.5,black,0)
 for(const x of [-72,-47]){
 block(x,36,223,15.5,7.4,1.5,edge)
 block(x,36,224,13.4,5.8,1.1,rubber)
 block(x,35,224.65,11.5,1.3,.6,steel)
 }
 block(-22,36,223,10.5,4.8,2.1,edge,1)
 block(-22,36,224,9,3.4,1,rubber,0)
 disc(near,-2,36,223,3.7,2,steel)
 disc(near,-2,36,224,2.9,1,rubber)
 disc(near,81,36,223,9.2,2,edge)
 disc(near,81,36,224,7.8,1,shell)
 ring(lights,81,36,224.7,7.7,.65,ice)
 rect(lights,59,36,224,6,.8,1,ice)
 for(let j=0;j<3;j++)block(-111+j*4,36,223,1.9,10,1.1,steel).rotation.z=-.42
 // Rails give a thin separation line between the intake well and bottom trim.
 for(let j=0;j<2;j++)block(-135,32+j*7,0,1,2.5,405,rubber)
 sheet(near,44,230,-76,235,353,meshScreen,'x')
 sheet(near,-43,247,-209,154,315,meshScreen)
 // Identical 120 mm fan modules. Local +Z points toward the visible face.
 const frame=new T.Group(),led=new T.Group(),fanPoses=[]
 function fan(x,y,z,rx,ry){
 const pose=new T.Matrix4().makeRotationFromEuler(new T.Euler(rx,ry,0))
 pose.setPosition(x/1000,y/1000,z/1000)
 fanPoses.push(pose)
 }
 const sideAngle=-1.06
 for(let i=-1;i<2;i++){
 fan(68,234+i*120,134,0,sideAngle)
 fan(-56,65,i*120,-half,0)
 fan(-56,382,i*120,half,0)
 }
 fan(-55,296,-195,0,0)
 block(-56,405,0,133,25,390,black,2)
 for(let i=0;i<52;i++)block(-123,405,i*7-178,2,17,2,edge)
 block(-55,54,0,141,5,400,black,2)
 // Outer edges of the fan frames stay visible from the side.
 for(const y of [65,382]){
 block(-128,y,0,6,25,362,shell,1)
 for(let i=-1;i<=1;i++){
 const z=i*120
 for(const s of [-1,1]){
 rect(lights,-131.1,y+5.7*s,z,1.2,1.45,92,ice)
 rect(lights,-131.2,y+5.7*s,z+49,1.2,1.6,7,ice).rotation.x=.66*s
 rect(lights,-131.2,y+5.7*s,z-49,1.2,1.6,7,ice).rotation.x=-.66*s
 }
 block(-131.4,y,z,1,6.5,83,rubber)
 }
 }
 rect(frame,0,0,-5,119.4,119.4,13,black,3)
 disc(frame,0,0,2,57,1.4,rubber)
 ring(frame,0,0,7,57,2.8,edge)
 ring(led,0,0,9,54.8,1.75,ice)
 ring(led,0,0,9.4,52.8,.64,iceEdge)
 for(const s of [-1,1])for(const t of [-1,1]){
 disc(frame,52.5*s,52.5*t,5,4,4,rubber,'z',10)
 disc(frame,52.5*s,52.5*t,7.3,2.1,1,steel,'z',6)
 }
 // Translucent swept blades; radial colour varies along the moulded surface.
 const bladeMat=new T.MeshBasicMaterial({vertexColors:true,side:T.DoubleSide})
 for(let k=0;k<9;k++){
 const blade=new T.PlaneGeometry(1,1,4,7),v=blade.attributes.position,colors=[]
 for(let n=0;n<v.count;n++){
 const f=v.getY(n)+.5,u=v.getX(n),r=14+38*f
 const a=k*PI*2/9+.72*f*f+u*(.69-.19*f)
 v.setXYZ(n,r*Math.sin(a),r*Math.cos(a),u*6+f*1.8)
 const t=.18+.52*f**3+.22*(u+.5)+.32*(1-f)**6
 colors.push(.56*t,.78*t,t)
 }
 blade.setAttribute('color',new T.Float32BufferAttribute(colors,3));blade.computeVertexNormals()
 mesh(blade,bladeMat,0,0,6,rotor)
 }
 disc(frame,0,0,9,17.5,7,edge)
 disc(frame,0,0,13,15.4,2,black)
 ring(led,0,0,14,14,.83,ice)
 for(let i=-1;i<=1;i++)rect(frame,i*3,0,14.5,1.5,8,.8,steel).rotation.z=-.38
 const glow=panel(256,256,g=>{
 const grad=g.createRadialGradient(128,128,0,128,128,128)
 for(const [t,c] of [[0,'#5fa5ff00'],[.22,'#87c8ff72'],[.36,'#568dff25'],[.64,'#5494ff6d'],[.75,'#8fcdffe2'],[.81,'#407fff6e'],[1,'#477fff00']])grad.addColorStop(t,c)
 g.fillStyle=grad;g.fillRect(0,0,256,256)
 })
 glow.blending=T.AdditiveBlending;glow.depthWrite=false;glow.opacity=.73
 sheet(led,0,0,15,146,146,glow)
 // ATX board, slotted VRM heatsinks, I/O cowl, DIMM latches and standoffs.
 block(34,229,-79,5,279,246,board)
 block(5,290,-161,51,144,46,shell,2)
 block(-21,290,-161,2,137,41,edge)
 for(let i=0;i<9;i++)block(-23,271+i*6,-161,2,2.7,40,black).rotation.x=.53
 for(let i=0;i<18;i++)block(14,344,-123+i*6,31,32,3,edge)
 for(let i=0;i<10;i++){
 disc(near,25,316,-116+i*10,4.1,11,black,'x',14)
 disc(near,19,316,-116+i*10,3.1,1,steel,'x',14)
 }
 for(const y of [112,227,354])for(const z of [-129,34]){
 disc(near,29,y,z,3,5,steel,'x',10);disc(near,26,y,z,1.25,1,black,'x',6)
 }
 for(let j=0;j<3;j++){
 block(20,210+j*6,-58,18,3,130,edge)
 block(9,210+j*6,-58,3,2,123,steel)
 }
 for(let i=0;i<4;i++){
 const z=-17+i*13
 block(27,292,z,12,143,7,black)
 for(const s of [-1,1])block(22,292+s*68,z,14,9,8,edge)
 if(i%2===0)continue
 block(5,292,z,44,129,8,edge,1.8)
 block(-14,292,z,12,126,9,black,2)
 rect(lights,-21,292,z,4,110,5.2,ice)
 for(const s of [-1,1])rect(lights,-20,292+56*s,z,3,5,5,iceEdge).rotation.z=-s*.5
 }
 for(let i=0;i<7;i++){
 const y=248+4.5*i
 wire([[27,y,32],[4,y,38],[-1,y,53],[23,y,66],[61,y,59]],2.2,i%3===1?edge:rubber)
 }
 // Machined pump housing with an active, in-world status display.
 const facesY=276,facesZ=-78
 block(14,276,-78,30,81,82,black,5)
 for(const [x,r,h,m] of [[-8,41,27,edge],[-27,45,17,black],[-38,44,6,steel],[-43,44,5,black],[-46,40,2,rubber]]){
 disc(near,x,facesY,facesZ,r,h,m,'x',56)
 }
 ring(lights,-47,276,-78,41,1.25,ice,'x')
 ring(lights,-47,276,-78,38,.6,iceEdge,'x')
 for(const [i,group] of faces.entries()){
 const screen=ink(384,384,g=>{
 g.fillStyle='#07101b';g.beginPath();g.arc(192,192,192,0,PI*2);g.fill()
 const c=i?'#85f4e9':'#9fcfff'
 for(let j=0;j<60;j++){
 const a=j*PI/30
 g.fillStyle=j<(i?45:9)?c:'#253b50'
 g.save();g.translate(192,192);g.rotate(a);g.fillRect(-2,-175,4,12);g.restore()
 }
 g.textAlign='center';g.fillStyle=c;g.font='700 29px Manrope';g.fillText('S Y S T E M',192,135)
 g.fillStyle='#f4faff';g.font='800 88px Manrope';g.fillText(i?'LIVE':'IDLE',192,235)
 g.fillStyle=c;g.fillRect(147,269,90,5)
 })
 sheet(group,-48,276,-78,73,73,screen,'x')
 }
 for(let i=0;i<2;i++){
 const y=276+17*i
 // Route above the RAM and into the front of the radiator.
 const path=[[-20,y,-44],[-24,y,-25],[-64-i*15,y-5,13],[-78-i*16,y-9,67],[-72-i*17,y+9,130],[-49-i*16,347+7*i,172],[-42-i*19,376,190],[-42-i*19,399,187]]
 wire(path,6.6,rubber)
 wire(path.map(([x,y,z])=>[x-5.7,y+2.6,z]),.73,edge)
 disc(near,-20,y,-35,8.5,14,edge)
 disc(near,-20,y,-27,8,2,steel)
 disc(near,-42-i*19,384,187,8.8,17,edge,'y')
 }
 // Three-slot graphics card with a recessed fin stack, chamfered trim and anti-sag post.
 block(-34,171,-38,148,60,329,black,4)
 block(-35,202,-38,148,4,329,edge,1)
 block(-38,199,-38,144,2,326,rubber)
 block(-37,142,-38,142,4,327,shell,1)
 for(let i=0;i<13;i++)block(-50,204.5,42+i*5,88,1.2,3,rubber).rotation.y=.22
 block(-40,204.4,-90,61,1,58,black)
 for(const x of [-65,-15])for(const z of [-114,-66]){
 disc(near,x,205,z,3,1.6,steel,'y',12)
 disc(near,x,206,z,1.4,.8,rubber,'y',6)
 }
 for(let i=0;i<5;i++)block(-40,205.2,-105+i*7,29,1,3,edge).rotation.y=.28
 for(let i=0;i<7;i++)block(-45,204.5,-182+i*5,100,1.3,2,black).rotation.y=.28
 for(const x of [-98,17])for(const z of [-187,112])disc(near,x,204,z,2.6,2,steel,'y',12)
 for(let i=0;i<76;i++)block(-109,171,-191+i*4,4,40,1.5,i%6?edge:steel)
 for(const y of [146,195]){
 block(-112,y,-38,9,8,322,shell,1)
 block(-117,y+2,-38,1.2,1.3,314,edge)
 }
 for(const z of [-190,-104,16,113])block(-113,171,z,8,47,14,shell,1.5).rotation.x=.32
 block(-114,171,-122,6,38,121,black,2)
 const gpu=ink(896,184,g=>{
 g.fillStyle='#e5eef6';g.font='800 107px Manrope';g.fillText('GEFORCE RTX',9,129,874)
 })
 sheet(near,-117.3,171,-122,114,24,gpu,'x')
 rect(lights,-117,193,41,1.8,2.6,149,ice)
 rect(lights,-117,148,62,1.8,1.6,108,iceEdge)
 // End cap: exposed heatsink between the guards, folded end plates and countersunk bolts.
 block(-35,171,127,142,54,3,rubber)
 for(let i=0;i<32;i++)block(-87+3.3*i,171,129,1.3,38,2,edge)
 for(const s of [-1,1]){
 const x=-35+s*61
 block(x,171,130,16,53,4,shell,1)
 for(const y of [152,190]){
 disc(near,x,y,132,2.6,1.8,steel,'z',12)
 disc(near,x,y,133,1.25,1,rubber,'z',6)
 }
 block(-35,171+22*s,130,110,5,4,edge)
 block(-35+27*s,171,132,7,48,3,black).rotation.z=.45
 }
 rect(lights,-35,194,133,108,1.5,1.2,ice)
 for(let i=0;i<4;i++)rect(lights,-96,162+i*5,133,9,1.25,1,i%2?ice:iceEdge)
 // Support lands on the shared fixed corners, outside both adjacent impeller circles.
 const postX=-104,postZ=60
 block(postX,70,postZ,18,7,16,edge,1)
 disc(near,postX,108,postZ,4.3,60,steel,'y')
 disc(near,postX,94,postZ,6,37,black,'y')
 disc(near,postX,75,postZ,7.5,4,edge,'y')
 disc(near,postX,113,postZ,6.4,3,edge,'y')
 disc(near,postX,138,postZ,8,5,rubber,'y')
 // Thin sleeved power loom bends into the lower grommet, clear of the glass.
 block(-94,209,-32,17,12,28,black,2)
 for(let i=0;i<7;i++){
 const z=-43+i*3.6
 wire([[-94,212,z],[-104,223,z],[-120,222,z],[-126,202,z],[-126,148,z],[-114,128,z],[11,118,z],[45,112,z]],1.68,i===1||i===5?steel:rubber)
 }
 for(const y of [158,202])block(-126,y,-32,5,4,28,black)
 // Display and PSU cables follow the rear edge to the cable grommet.
 for(let i=0;i<3;i++){
 const x=4+i*14,y=i===0?95:148+14*i
 block(x,y,-226,13,10,14,black,2)
 wire([[x,y,-230],[x,y-14,-252],[x,24,-277],[64+i*9,9,-316],[76,3,-391],[76,-31,-391]],3.5,rubber)
 }
 disc(near,76,2,-391,24,4,shell,'y')
 disc(near,76,4,-391,18,2,rubber,'y')
 block(-358,-119,-413,800,12,88,black)
 block(-358,-99,-455,800,39,6,shell)
 for(const x of [-700,-29])block(x,-91,-373,19,47,5,shell)
 for(let k=0;k<2;k++)wire([[70,-65,-391],[62,-94,-391],[-30,-99,-406-k*12],[-320,-106,-406-k*12],[-663,-97,-406-k*12],[-720,-61,-411]],3.9,rubber)
 const spill=panel(256,256,g=>{
 const grad=g.createRadialGradient(128,128,0,128,128,128)
 grad.addColorStop(0,'#73bcffbd');grad.addColorStop(.64,'#477dff43');grad.addColorStop(1,'#477dff00')
 g.fillStyle=grad;g.fillRect(0,0,256,256)
 })
 spill.blending=T.AdditiveBlending;spill.depthWrite=false
 sheet(lights,-124,2,-3,151,446,spill,'y')
 sheet(lights,-34,2,209,243,188,spill,'y')
 // Distant silhouette preserves the interior layout and intake direction at a few pixels.
 rect(far,0,234,0,269,426,443,black)
 rect(far,-136,169,-36,2,62,321,edge)
 for(const y of [65,382])rect(farLights,-136,y,0,1,4,354,ice)
 const proxy=panel(128,128,g=>{
 const f=g.createRadialGradient(64,64,0,64,64,64)
 for(const [u,c] of [[0,'#0e1725'],[.23,'#111521'],[.26,'#ebfbff'],[.38,'#658ccb'],[.73,'#83b8fc'],[.85,'#e8ffff'],[1,'#508aff00']])f.addColorStop(u,c)
 g.fillStyle=f;g.fillRect(0,0,128,128)
 })
 proxy.depthWrite=false
 for(const y of [114,234,354]){
 sheet(farLights,-137,y,133,110,114,proxy,'x')
 sheet(farLights,67,y,224,74,113,proxy)
 }
 sheet(farLights,-137,276,-77,85,85,proxy,'x')
 const batches=[]
 function compile(group,type,count=60){
 const parts=new Map()
 for(const o of group.children){
 if(!parts.has(o.material))parts.set(o.material,[])
 o.updateMatrix()
 const geom=o.geometry.clone().applyMatrix4(o.matrix).scale(.001,.001,.001)
 parts.get(o.material).push(geom)
 }
 for(const [mat,list] of parts){
 const joined=mergeGeometries(list)
 const batch=new T.InstancedMesh(joined,mat,count)
 batch.name='PC / '+type;batch.frustumCulled=false
 batch.instanceMatrix.setUsage(T.DynamicDrawUsage)
 batch.count=0
 if(mat===glass)batch.renderOrder=3
 if(mat===glow)batch.renderOrder=2
 for(const item of list)item.dispose()
 batches.push({type,batch})
 }
 }
 compile(near,'detail');compile(far,'distant');compile(lights,'status');compile(farLights,'farLights')
 compile(frame,'frame',60*fanPoses.length);compile(rotor,'rotor',60*fanPoses.length);compile(led,'led',60*fanPoses.length)
 compile(faces[0],'standby');compile(faces[1],'running')
 const root=new T.Group();root.name='Workstations';root.add(...batches.map(b=>b.batch));scene.add(root)
 const frustum=new T.Frustum(),mat=new T.Matrix4(),spin=new T.Matrix4(),tint=new T.Color(),whiteLight=new T.Color(0xffffff)
 const casePanes=[]
 const units=desks.map(d=>{
 const s=d.reverse?-1:1,x=d.x+s*tower.x,z=d.z+s*tower.z
 const transform=new T.Matrix4().makeRotationY(d.reverse?PI:0).setPosition(x,.788,z)
 const bounds=new T.Sphere(new T.Vector3(x,.788+tower.height/2,z),.36)
 for(const {shape,at,rotation} of templates){
 const pane=new T.Mesh(shape,glass)
 pane.name='PC / glass'
 pane.position.copy(at).applyMatrix4(transform)
 pane.quaternion.setFromRotationMatrix(transform).multiply(rotation)
 pane.updateMatrixWorld()
 pane.userData.panel=new T.Box3().setFromObject(pane)
 pane.userData.normal=new T.Vector3(0,0,1).applyQuaternion(pane.quaternion)
 pane.pod=d.pod;casePanes.push(pane)
 }
 shadow(x,.790,z,.48,.72);d.pod.objects.push(scene.children.at(-1))
 const fans=fanPoses.map(pose=>new T.Matrix4().multiplyMatrices(transform,pose))
 return {d,transform,bounds,fans,angle:d.index,speed:0}
 })
 const luminous=new Set(['status','farLights'])
 const fanTypes=new Set(['frame','rotor','led'])
 function update(view,dt){
 view.updateMatrixWorld()
 frustum.setFromProjectionMatrix(mat.multiplyMatrices(view.projectionMatrix,view.matrixWorldInverse))
 for(const {batch} of batches)batch.count=0
 for(const unit of units){
 const {d,transform,bounds,fans}=unit
 if(!d.pod.active)continue
 const working=d.real?busy&&!drawRig.away:d.occupant?.lit===true
 unit.speed=T.MathUtils.damp(unit.speed,working?8.5:0,4,dt)
 unit.angle=(unit.angle+unit.speed*dt)%(2*PI)
 if(!frustum.intersectsSphere(bounds)||blocked(view.position,bounds.center,.55,1.6))continue
 const detailed=bounds.center.distanceToSquared(view.position)<profiles[quality].pc
 tint.set(0x889fbc).lerp(whiteLight,unit.speed/8.5)
 for(const {type,batch} of batches){
 if((type==='distant'||type==='farLights')===detailed)continue
 if((type==='standby'&&working)||(type==='running'&&!working))continue
 if(fanTypes.has(type)){
 for(let k=0;k<fans.length;k++){
 if(type!=='frame')batch.setColorAt(batch.count,tint)
 if(type==='rotor'){
 spin.makeRotationZ(unit.angle*(k%3===1?-1:1)+k*.73)
 batch.setMatrixAt(batch.count++,mat.multiplyMatrices(fans[k],spin))
 }else batch.setMatrixAt(batch.count++,fans[k])
 }
 }else{
 if(luminous.has(type))batch.setColorAt(batch.count,tint)
 batch.setMatrixAt(batch.count++,transform)
 }
 }
 }
 for(const {batch} of batches){
 batch.visible=batch.count>0
 batch.instanceMatrix.needsUpdate=true
 if(batch.instanceColor)batch.instanceColor.needsUpdate=true
 batch.boundingSphere=null
 }
 }
 return {update,units,batches,casePanes,dimensions:tower}
}
const hardware=workstationHardware()
// Contact shadows are batched separately because the occupied seats change.
const shoeShadows=new T.InstancedMesh(new T.PlaneGeometry(.22,.41),shade,132)
shoeShadows.frustumCulled=false;shoeShadows.count=0
shoeShadows.instanceMatrix.setUsage(T.DynamicDrawUsage)
const soleMatrix=new T.Matrix4().makeRotationX(-Math.PI/2)
function updateFootShadows(view){
 shoeShadows.count=0
 for(const {d,bounds} of hardware.units){
 if(bounds.center.distanceToSquared(view.position)>64)continue
 if(d.real?!drink.hasLead||drawRig.away:!d.occupant?.lit)continue
 const sign=d.reverse?-1:1
 for(const side of [-1,1]){
 soleMatrix.setPosition(d.x+side*.132,.009,d.z+sign*.165)
 shoeShadows.setMatrixAt(shoeShadows.count++,soleMatrix)
 }
 }
 for(const m of staff.team){
 if(m.place?.kind!=='sofa'||(!m.place.device.atrium&&m.at.z<10.29)||!m.actor.visible)continue
 for(const side of ['Left','Right']){
 const toe=m.joints[side+'ToeBase'].getWorldPosition(new T.Vector3())
 toe.lerp(m.joints[side+'Foot'].getWorldPosition(new T.Vector3()),.52)
 soleMatrix.setPosition(toe.x,m.place.device.atrium?.006:.045,toe.z)
 shoeShadows.setMatrixAt(shoeShadows.count++,soleMatrix)
 }
 }
 shoeShadows.instanceMatrix.needsUpdate=true
}

// Isolate switchable equipment from permanent building geometry when batching.
for(const [id,pod] of pods.entries()){
 pod.id=id
 for(const o of pod.objects)o.pod=pod
 pod.objects=[]
}
const sets=new Map()
for(const o of [...scene.children]){
 if(!o.isMesh||o===vista||(o.material.transparent&&o.material!==weave))continue
 const key=o.geometry.uuid+o.material.uuid+(o.pod?.id??"")
 if(!sets.has(key))sets.set(key,[])
 sets.get(key).push(o)
}
// Avoid submitting every keycap, leaf and speaker in the building for a close-up.
function instanceBatch(list){
 if(list.length<2)return
 const m=new T.InstancedMesh(list[0].geometry,list[0].material,list.length)
 list.forEach((o,i)=>{o.updateMatrix();m.setMatrixAt(i,o.matrix);scene.remove(o)})
 m.pod=list[0].pod
 scene.add(m)
}
for(const list of sets.values()){
 const vertices=list[0].geometry.index?.count||list[0].geometry.attributes.position.count
 if(vertices*list.length<96000){instanceBatch(list);continue}
 const byBay=new Map()
 for(const o of list){
 const {x,z}=o.position
 const id=z>1?'south':Math.floor((x+25)/10)+(z< -7.5?5:0)
 if(!byBay.has(id))byBay.set(id,[])
 byBay.get(id).push(o)
 }
 for(const batch of byBay.values())instanceBatch(batch)
}
for(const o of scene.children)if(o.pod)o.pod.objects.push(o)
// Behind the two opaque vestibule turns, neither the eye nor the mirror
// can see the adjoining desk banks. Cull whole static batches at the doorway.
// Keep all spanning surfaces, lights, animation roots and the approach corridor.
const outsideWashroom=[deskFrames],roomBounds=new T.Box3(new T.Vector3(10.75,-1,2.1),new T.Vector3(22,6,14))
for(const o of scene.children){
 if(o.pod||!o.isMesh||!o.visible||o===vista||o.material.transparent||o.castShadow||o.isSkinnedMesh)continue
 o.updateWorldMatrix(true,false)
 if(!roomBounds.intersectsBox(new T.Box3().setFromObject(o)))outsideWashroom.push(o)
}
let inWashroom=false
function roomVisibility(view){
 const {x,z}=view.position
 const inside=x>11.52&&x<20.9&&z>8.04
 if(inside===inWashroom)return
 inWashroom=inside
 for(const o of outsideWashroom)o.visible=!inside
 for(const pod of pods)for(const o of pod.objects)o.visible=pod.active&&!inside
}
scene.add(shoeShadows)
renderer.shadowMap.enabled=true
renderer.shadowMap.autoUpdate=false
renderer.shadowMap.needsUpdate=true
let nextShadow=0
renderer.shadowMap.type=T.PCFSoftShadowMap
sun.castShadow=true
sun.shadow.mapSize.set(2048,2048)
Object.assign(sun.shadow.camera,{left:-21,right:21,bottom:-15,top:15,near:.1,far:60})
sun.shadow.camera.updateProjectionMatrix()
sun.shadow.normalBias=.014
scene.traverse(o=>{
 if(!o.isMesh||o.material.transparent)return
 o.receiveShadow=true
 const b=new T.Box3().setFromObject(o)
 o.castShadow=b.max.y<2.85&&b.min.y>=0&&b.max.y>.05
})
// Keep each caster transform for animation and collision. Draw all visible
// chairs in one instance batch per material, including during desk previews.
const seatBatches=chairTemplate.children.map(part=>{
 const batch=new T.InstancedMesh(part.geometry,part.material,desks.length)
 batch.name='Seating / '+part.material.uuid
 batch.instanceMatrix.setUsage(T.DynamicDrawUsage)
 batch.frustumCulled=false;batch.receiveShadow=true;batch.castShadow=true
 scene.add(batch)
 return batch
})
for(const d of desks)d.seatObject.clear()
const seatFrustum=new T.Frustum(),seatClip=new T.Matrix4(),seatBounds=new T.Sphere(new T.Vector3(),1.14)
function updateSeats(view){
 view.updateMatrixWorld()
 seatFrustum.setFromProjectionMatrix(seatClip.multiplyMatrices(view.projectionMatrix,view.matrixWorldInverse))
 let count=0
 for(const d of desks){
  const root=d.real?chair:d.chair
  if(inWashroom||!root.visible)continue
  const center=seatBounds.center.set(d.x,.68,d.z+(d.reverse?-.8:.8)+root.position.z)
  if(!seatFrustum.intersectsSphere(seatBounds)||blocked(view.position,center,.54,1.56))continue
  d.seatObject.updateWorldMatrix(true,false)
  for(const batch of seatBatches)batch.setMatrixAt(count,d.seatObject.matrixWorld)
  count++
 }
 for(const batch of seatBatches){
  batch.count=count;batch.visible=count>0;batch.boundingSphere=null
  batch.instanceMatrix.needsUpdate=true
 }
}
drink.seats=updateSeats
const drawRig=await furnish(scene,desks,chair,machines,drink,mirror,limits,spots,statusPanel).catch(err=>{
 const note=$('#note')
 note.textContent='模型载入失败，请检查本地文件并刷新'
 throw err
})
let yaw,pitch,drag,busy=false,state={},online=false,taskBoard,peopleUI,company,building
const keys=new Set(),drawer=$('aside'),canvas=renderer.domElement
canvas.tabIndex=-1
const recordPlayer=vinylDeck({scene,mesh,box,station,keys})
function setQuality(next){
 quality=drink.quality=next
 const width=profiles[quality].mirror
 mirror.getRenderTarget().setSize(width,width*5/8);mirror.forceUpdate=true
 nextShadow=0;resize()
}
$('#graphics').onclick=()=>{
 const mode=autoQuality?0:quality+1
 autoQuality=mode===3
 localStorage.officeQuality=autoQuality?'auto':String(mode)
 governor.reset()
 setQuality(autoQuality?1:mode)
}
const pacer=framePacer(),companyDialog=$('#company')
const frameModes={
 balanced:['均衡','操作时最高 60 FPS，静置 10 秒后最高 30 FPS'],
 quiet:['节能','操作时最高 30 FPS，静置 10 秒后最高 20 FPS'],
 native:['跟随屏幕','前台跟随显示器刷新率']
}
let frameMode=Object.hasOwn(frameModes,localStorage.officeFrameRate)?localStorage.officeFrameRate:'balanced'
function updateRate(){
 const [label,title]=frameModes[frameMode]
 $('#frameRate').textContent='帧率 · '+label
 $('#frameRate').title=title+'。点击切换。'
 pacer.reset(performance.now());governor.reset()
}
updateRate()
$('#frameRate').onclick=()=>{
 const modes=Object.keys(frameModes)
 frameMode=modes[(modes.indexOf(frameMode)+1)%modes.length]
 localStorage.officeFrameRate=frameMode
 updateRate()
}
const wakeScene=()=>pacer.wake(performance.now())
for(const name of ['pointerdown','pointermove','wheel','keydown','keyup','focus']){
 window.addEventListener(name,wakeScene,{capture:true,passive:true})
}
const unlock=()=>{if(document.pointerLockElement===canvas)document.exitPointerLock()}
const popups=[$('#officeMore'),$('#keysHelp'),$('#deskMore')]
const uiActive=()=>!!exitShot||!drawer.hidden||popups.some(p=>p.open)||!tour.hidden||drink.stationView||drink.action&&!seatReady()||document.querySelector('dialog[open]')
let freeMouse=false
function captureAim(){
 if(!canvas.requestPointerLock){freeMouse=true;return}
 try{canvas.requestPointerLock()?.catch(()=>{freeMouse=true})}catch{freeMouse=true}
}
document.addEventListener('pointerlockerror',()=>{freeMouse=true})
document.addEventListener('pointerlockchange',()=>{
 drag=orbitDrag=false;freeMouse=false
 if(!document.pointerLockElement){keys.clear();pressed=aimHeld=false}
})
document.addEventListener('mousemove',e=>{
 if((document.pointerLockElement===canvas||freeMouse&&e.target===canvas)&&!uiActive()&&!drag&&!drink.look){
 const scale=.00235*(1-.52*(drink.ads||0))
 yaw-=e.movementX*scale;pitch=T.MathUtils.clamp(pitch-e.movementY*scale,-1.35,1.35)
 }
})
let oldAngle=null,orbit=0,elevation=.23,orbitDrag=false
function focusMirror(enable){
 if(enable){oldAngle=[yaw,pitch];yaw=cam.position.x>17.67?-Math.PI/2:Math.PI/2;pitch=.007}
 else if(oldAngle){[yaw,pitch]=oldAngle;oldAngle=null}
 else return
 cam.fov=enable?18:66;cam.updateProjectionMatrix()
}
function resetHeight(){Object.assign(drink,{jumpFrame:null,driftX:0,driftZ:0,air:0,vy:0,crouch:0,crawl:0,crawlCycle:0})}
resetHeight()
function reset(){resetHeight();orbit=0;elevation=.23;cam.position.set(-4.94,1.58,.45);yaw=-.456;pitch=-.031}
reset()
// Start in the atrium. R returns to the main aisle by the lead table.
cam.position.set(-8.24,1.58,-7.82);yaw=-1.538;pitch=.027
function atDesk(){return drink.action?.type==='executive'}
function openExecutive(row){
 $('#agentSearch').value=''
 $('#filters [data-status="all"]').click()
 openPanel(true)
 // Select by session identity rather than project name or a changing row index.
 if(row&&taskBoard.get(row.id)?.project.key===row.key)taskBoard.select(row.id)
}
function openPanel(show){
 if(show){
 closeMenus()
 if(armedSeat())clearTrigger()
 }
 if(atDesk())drink.action.openOnArrival=false
 if(show){
 unlock();closeCase()
 if(!atDesk())endAction()
 tour.hidden=true
 }else if(drawer.contains(document.activeElement))document.activeElement.blur()
 keys.clear();drag=false;drawer.hidden=!show;$('#prompt').hidden=show
}
$('#standUp').onclick=endAction
drawer.addEventListener('keydown',e=>{
 if(!atDesk()||e.isComposing||e.ctrlKey||e.metaKey||e.altKey||e.key.length!==1)return
 // Animate a key press without recording any characters from the workbench.
 executive.tap=performance.now()
 drink.action.desk.stroke++
})
$('#state').onclick=()=>openPanel(true)
function closeMenus(except){
 for(const popup of popups)if(popup!==except)popup.open=false
}
document.addEventListener('pointerdown',e=>closeMenus(e.target.closest('.pop')))
for(const popup of popups)popup.addEventListener('toggle',()=>{
 if(popup.open){closeMenus(popup);unlock();keys.clear()}
})
$('#officeMore').addEventListener('click',e=>{
 if(e.target.closest('button')&&!e.target.closest('#graphics,#frameRate'))closeMenus()
},true)
$('#deskMore').addEventListener('click',e=>{if(e.target.closest('button'))closeMenus()})
$('#close').onclick=()=>openPanel(false)
// Inspect the real batched chassis without teleporting the player or changing the collision camera.
const caseLens=cam.clone(),caseBar=$('#caseBar'),presets=[[-.075,.125,52],[-1.53,.105,47],[-.88,.19,51]]
let caseDesk=null
function casePreset(index){
 const v=drink.stationView
 if(!v)return
 ;[v.toYaw,v.toPitch,v.fov]=presets[index]
 for(let i=0;i<3;i++)caseBar.querySelectorAll('button')[i].setAttribute('aria-pressed',String(i===index))
}
function openCase(d){
 keys.clear();pressed=drag=false
 const v=drink.stationView={d}
 casePreset(2)
 v.yaw=v.toYaw;v.pitch=v.toPitch;v.zoom=v.fov
 caseBar.hidden=false;document.body.classList.add('caseView')
}
function closeCase(){
 if(!drink.stationView)return
 drag=false;drink.stationView=null
 caseBar.hidden=true;document.body.classList.remove('caseView')
}
function caseCamera(dt){
 const v=drink.stationView,d=v.d,s=d.reverse?-1:1
 const ease=(a,b)=>T.MathUtils.damp(a,b,13,dt)
 v.yaw=ease(v.yaw,v.toYaw);v.pitch=ease(v.pitch,v.toPitch);v.zoom=ease(v.zoom,v.fov)
 const x=d.x+s*tower.x,z=d.z+s*tower.z
 caseLens.aspect=cam.aspect
 caseLens.fov=Math.min(84,v.zoom*Math.max(1,.91/cam.aspect))
 caseLens.updateProjectionMatrix()
 const reach=.76*Math.cos(v.pitch)
 caseLens.position.set(x+s*reach*Math.sin(v.yaw),1.01+.76*Math.sin(v.pitch),z+s*reach*Math.cos(v.yaw))
 caseLens.lookAt(x,.989,z)
 return caseLens
}
for(let i=0;i<3;i++)caseBar.querySelectorAll('button')[i].onclick=()=>casePreset(i)
$('#caseExit').onclick=closeCase
$('#caseReview').onclick=()=>reviews.inspect(drink.stationView.d)
canvas.onwheel=e=>{
 const v=drink.stationView
 if(!v)return
 e.preventDefault();v.fov=T.MathUtils.clamp(v.fov+Math.sign(e.deltaY)*3,16,58)
}
onkeydown=e=>{
 if(document.querySelector('.studioDialog[open]'))return
 if(deskDialog.open)return
 if(transit){if(e.code==='Escape')transit=null;return}
 if(e.key==='Escape'&&pendingUse){pendingUse=null;return}
 if($('#vinyl').open)return
 if(e.key==='Escape'&&freeMouse){freeMouse=false;return}
 if($('#review').open)return reviews.keydown(e)
 if(projectDialog.open||$('#playback').open||$('#nativeGame').open)return
 if($('#projectsPanel').open)return
 if(drawer.hidden&&tour.hidden&&!drink.stationView&&!document.querySelector('dialog[open]')){
  if(exitShot){if(e.key==='Escape')exitShot=null;return}
  if(!e.repeat&&!e.ctrlKey&&!e.metaKey&&!e.altKey){
   if(e.code==='KeyO'){company?.show('overview',building.floor());return}
   if(e.code==='KeyP'&&drink.action?.type!=='toilet'){company?.show('phone',building.floor());return}
   if(e.code==='KeyK'){peopleUI?.open();return}
   if(drink.patrol&&e.code==='KeyY'){openPanel(true);taskBoard.select(drink.patrol);return}
   if(drink.patrol&&e.code==='KeyU'){
    const list=taskBoard.all(),i=list.findIndex(t=>t.id===drink.patrol)
    for(let j=1;j<list.length;j++)if(!visitWorker(list[(i+j)%list.length].id))return
    return say('暂无其他可巡视工位')
   }
  }
  if(e.key==='?'&&!e.repeat){
   e.preventDefault()
   $('#keysHelp').open=!$('#keysHelp').open
   return
  }
  if(popups.some(p=>p.open)&&e.key!=='Shift'){
   closeMenus()
   if(e.key==='Escape')return
  }
 }
 if(e.code==='KeyE'&&!e.repeat&&drawer.hidden&&tour.hidden&&drink.arrival&&drink.reporter){
  e.preventDefault()
  if(agentWaiting(drink.reporter))$('#openOps').dispatchEvent(new CustomEvent('approval',{detail:drink.reporter}))
  else managerUI.report(drink.reporter)
  return
 }
 if(e.code==='KeyJ'&&!e.repeat&&!e.ctrlKey&&!e.metaKey&&!e.altKey&&drawer.hidden&&tour.hidden&&$('#officeReports .reportOpen')&&getComputedStyle($('#officeReports')).visibility==='visible'){
  $('#officeReports .reportOpen')?.click()
  return
 }
 if(atDesk()){
 if(e.isComposing)return
 if(e.key==='Escape'||e.key==='Tab'&&!['TEXTAREA','INPUT','SELECT'].includes(e.target.tagName)){
 e.preventDefault()
 if(!e.repeat){
 if(e.key==='Escape'&&drawer.hidden)endAction()
 else openPanel(drawer.hidden)
 }
 return
 }
 if(!drawer.hidden)return
 if(e.code==='KeyZ'){if(!e.repeat)activate(spots.find(s=>s.type==='blinds'));return}
 if(e.code==='KeyL'){if(!e.repeat)executive.light();return}
 if(e.code==='KeyE'){if(!e.repeat)openPanel(true);return}
 if(['KeyW','KeyA','KeyS','KeyD'].includes(e.code)){endAction();return}
 }
 if(drink.stationView){
 if(e.repeat)return
 if(e.code==='KeyF'||e.code==='Escape')return closeCase()
 if(e.code==='KeyI'||e.code==='KeyE')return reviews.inspect(drink.stationView.d)
 if(/^Digit[123]$/.test(e.code))return casePreset(Number(e.code.at(-1))-1)
 if(!['KeyM','KeyR','Tab'].includes(e.code))return
 closeCase()
 }
 if(drawer.hidden&&tour.hidden&&!$('#viewer').open&&!e.repeat){
 if(e.code==='KeyG')return toggleMeeting()
 if(meeting&&e.code==='KeyB')return
 if(e.code==='KeyB')return openDeskStyles()
 if(e.code==='KeyN'){badges.cycle();return}
 if(e.code==='KeyH'&&drink.gear){
 keys.add(e.code);inspectGear();return
 }
 if(e.code==='Escape'&&attack?.id===4&&!attack.done){stow();return}
 if(e.code==='Escape'&&drink.look){interruptLook();return}
 if(e.code==='KeyI')return reviews.inspect(target?.desk)
 if(e.code==='KeyF'&&caseDesk)return openCase(caseDesk)
 if(e.code==='KeyT'&&target?.type==='flush'&&!drink.action){
 if(cam.position.z<10.76)return say('请先进入隔间')
 const {x,stall}=target
 if(stall.waste.visible)return say('请先冲水')
 return priorityUse(target,()=>{stall.gate.open=true;activate({type:'toilet',stall,view:[x,1.245,11.68,0,-.42]})})
 }
 if(e.code==='KeyP'&&drink.action?.type==='toilet'){
 const a=drink.action;if(a.age>=1.3&&a.wipe==null)a.wipe=a.age
 return
 }
 if(e.code==='Space'&&!drink.gear&&!drink.action){
 e.preventDefault()
 if(!drink.vy&&!drink.crouch&&drink.jumpFrame==null){drink.jumpFrame=0;drink.launch=drink.air}
 return
 }
 if(e.code==='Space'&&drink.gear){e.preventDefault();attackStart();pressed=true;return}
 if(e.code==='KeyQ'&&drink.gear)return stow()
 if(e.code==='KeyQ'&&!drink.action&&!drink.kind&&!e.repeat)return world?.push(cam)
 if(target===rackSpot&&/^Digit[1-5]$/.test(e.code))return equip(Number(e.code.at(-1))-1)
 }
 if(e.code==='KeyV'&&drawer.hidden&&!$('#viewer').open&&tour.hidden){
 if(!e.repeat){
 focusMirror(false);drink.third=!drink.third;orbit=0;elevation=.23
 say(drink.third?'第三人称 · 按住鼠标中键环视':'第一人称')
 }
 return
 }
 if(e.code==='KeyF'&&drawer.hidden&&tour.hidden&&!drink.action&&target?.type==='wash'){
 if(!e.repeat){drink.third=false;focusMirror(!oldAngle)}
 return
 }
 if(oldAngle)focusMirror(false)
 if(drink.action){
 if(e.code==='KeyE'&&!e.repeat){releaseAction();return}
 if(e.key==='Escape'){endAction();return}
 if(drink.action.type==='run'&&(e.code==='ArrowUp'||e.code==='ArrowDown')){
 e.preventDefault();setPace(drink.action.targetSpeed+(e.code==='ArrowUp'?1:-1));return
 }
 if(e.code==='KeyR'&&armedSeat()){
 if(!e.repeat&&seatReady())beginReload()
 return
 }
 if(['KeyM','KeyR','Tab'].includes(e.code))endAction()
 else return
 }
 if(e.key==='Escape'){openPanel(false);$('#tour').hidden=true}
 if(e.key==='Tab'&&!['TEXTAREA','INPUT','SELECT'].includes(e.target.tagName)){e.preventDefault();openPanel(drawer.hidden);return}
 if(!drawer.hidden||$('#viewer').open)return
 if(e.code==='KeyE'&&!e.repeat)interact();if(e.code==='KeyM')$('#map').click()
 if(e.code==='KeyR'){
 if(e.repeat)return
 if(drink.gear?.firearm&&tour.hidden)return beginReload()
 if(meeting)return leaveMeeting()
 reset()
 }
 keys.add(e.code)
}
onkeyup=e=>{keys.delete(e.code);if(e.code==="Space")pressed=false}
function releaseControls(){
 if(attack?.id===4&&!attack.done)stow()
 finishLook();pressed=pending=false;keys.clear();orbitDrag=drag=aimHeld=false
}
onblur=releaseControls
canvas.oncontextmenu=e=>e.preventDefault()
// Pointer events alone miss the second button of a mouse chord.
canvas.addEventListener('mousedown',e=>{
 if(drink.reload||!drink.gear?.firearm||uiActive())return
 if(e.button===2){
 aimHeld=true;drag=document.pointerLockElement!==canvas&&!freeMouse;orbitDrag=false
 audioStart();effectSound(1180,.09,.075)
 }else if(e.button===0&&e.buttons&2){attackStart();pressed=true}
})
window.addEventListener('mouseup',e=>{
 if(e.button===2){aimHeld=false;drag=false}
 if(e.button===0)pressed=false
})
function capturePointer(e){
 if(document.pointerLockElement)return
 try{canvas.setPointerCapture(e.pointerId)}catch(err){if(!['InvalidStateError','NotFoundError'].includes(err.name))throw err}
}
canvas.onpointerdown=e=>{
 if(transit||exitShot)return
 if(e.button===0&&!uiActive()&&!drink.gear&&target?.desk&&target.screenId){
  const d=target.desk,r=canvas.getBoundingClientRect(),ray=new T.Raycaster()
  ray.setFromCamera(document.pointerLockElement===canvas?{x:0,y:0}:{x:2*(e.clientX-r.left)/r.width-1,y:1-2*(e.clientY-r.top)/r.height},cam)
  const side=d.reverse?-1:1,dir=ray.ray.direction,pos=ray.ray.origin
  const depth=(d.z-.196*side-pos.z)/dir.z
  if(depth>0&&depth<4&&Math.abs(pos.x+dir.x*depth-d.x)<1.02&&Math.abs(pos.y+dir.y*depth-1.16)<.22){
   toolsUI.watchDesk(target.screenId);return
  }
 }
 if(e.button===0&&!uiActive()&&!drink.gear&&!drink.look&&document.pointerLockElement!==canvas&&!freeMouse){
 captureAim();return
 }
 if(document.pointerLockElement===canvas&&e.button===0&&drink.gear){attackStart();pressed=true;return}
 if(document.pointerLockElement===canvas&&e.button!==1)return
 if(e.button===1&&drink.third)e.preventDefault()
 if(e.button===0&&atDesk()&&!armedSeat()&&drawer.hidden&&!drink.third){
 const r=canvas.getBoundingClientRect(),ray=new T.Raycaster()
 ray.setFromCamera({x:2*(e.clientX-r.left)/r.width-1,y:1-2*(e.clientY-r.top)/r.height},drink.camera||cam)
 const side=ray.intersectObjects(executive.wings,false)[0]
 if(side)return side.object===executive.wings[0]?managerUI.open('issues'):company.show('overview','')
 const hit=ray.intersectObject(executive.monitor,false)[0]
 if(hit){
 const x=hit.uv.x*1280,y=(1-hit.uv.y)*560
 if(y>475&&x>940&&!executive.hasMore)return toggleMeeting()
 const row=x>410?executive.rows[Math.floor((y-143)/60)]:null
 openExecutive(row)
 return
 }
 }
 if(e.button===0&&drink.action?.type==='run'&&!drink.third){
 const r=canvas.getBoundingClientRect(),ray=new T.Raycaster()
 ray.setFromCamera({x:2*(e.clientX-r.left)/r.width-1,y:1-2*(e.clientY-r.top)/r.height},cam)
 const key=ray.intersectObjects(drink.action.buttons,false)[0]?.object
 if(key){
 const delta=key.userData.delta
 if(delta)setPace(drink.action.targetSpeed+delta)
 else endAction()
 return
 }
 }
 if(e.button===0&&drink.gear){
 if(!freeMouse&&!drink.look&&!uiActive())captureAim()
 else capturePointer(e)
 attackStart();pressed=true;return
 }
 orbitDrag=drink.third&&(e.button===1||!drink.gear&&(e.button===2||!!drink.action||!!drink.kind));capturePointer(e);drag=true}
canvas.onpointerup=canvas.onpointercancel=()=>{drag=false;pressed=false;aimHeld=false}
canvas.onpointermove=e=>{
 if(drink.look&&keys.has('KeyH')&&!e.buttons){
 if(document.pointerLockElement===canvas){drink.look.x=T.MathUtils.clamp(drink.look.x+e.movementX*.004,-.45,.45);drink.look.y=T.MathUtils.clamp(drink.look.y+e.movementY*.004,-.29,.29);return}
 const p=drink.look
 if(p.mx!=null){
 p.x=T.MathUtils.clamp(p.x+(e.clientX-p.mx)*.004,-.45,.45)
 p.y=T.MathUtils.clamp(p.y+(e.clientY-p.my)*.004,-.29,.29)
 }
 p.mx=e.clientX;p.my=e.clientY
 return
 }
 if(drag&&drink.stationView){
 const v=drink.stationView
 v.toYaw=T.MathUtils.clamp(v.toYaw-e.movementX*.006,-1.6,.115)
 v.toPitch=T.MathUtils.clamp(v.toPitch+e.movementY*.006,.05,.85)
 for(const b of caseBar.querySelectorAll('[aria-pressed]'))b.setAttribute('aria-pressed','false')
 return
 }
 if(drag&&orbitDrag){orbit-=e.movementX*.007;elevation=T.MathUtils.clamp(elevation+e.movementY*.005,-.12,.72)}
 else if(drag){const scale=.005*(1-.52*(drink.ads||0));yaw-=e.movementX*scale;pitch=T.MathUtils.clamp(pitch-e.movementY*scale,-1.35,1.35)}}
// Side bays have clear approach lanes between the pedestal, chair and desk leg.
function lane(l,x,z){
 const across=(x-l.x)*l.d,front=(z-l.z)*l.d
 return l.sofa?Math.abs(across)<1.12&&front>0&&front<.785:
 across>-.814&&across<-.612&&front>-.22&&front<.81
}
function supportAt(x,z,height){
 const l=ledges.find(l=>height>=l.h-.001&&lane(l,x,z)&&(z-l.z)*l.d<=(l.sofa?.592:.555))
 return l?.h||0
}
function free(x,z,ground=false){
 if(x< -100)return annex.free(x,z)
 if(meeting&&x>35)return conferenceFloor(x,z)
 // Reserve room for the third-person hand swing, extended elbows and the carried cup.
 const margin=.60
 if(Math.abs(x-counter.x)<counter.w*.5+margin&&Math.abs(z-counter.z)<counter.d*.5+margin)return false
 return Math.abs(x)<(z<.72?24.49:20.49)&&z> -20.67&&z<12.65&&
 !limits.some(rect=>{
 const [a,b,w,d]=rect,l=rect.ledge
 if(Math.abs(x-a)>=w||Math.abs(z-b)>=d)return false
 if(ground||!l||!lane(l,x,z))return true
 const front=(z-b)*l.d
 if(drink.air>=l.h-.001)return front<(l.sofa?.055:.239)
 // Stepping off the lip may cross the padded collision zone. Allow outward travel only.
 if(drink.vy<0&&front>=(l.sofa?.59:.55)&&front>=(cam.position.z-b)*l.d)return false
 return l.sofa||drink.crawl<.97||front<.015
 })&&
 !drawRig.staff.team.some(m=>m.phase!=='work'&&Math.hypot(x-m.at.x,z-m.at.z)<(m.place?.kind==='drink'?.61:.5))&&
 Math.hypot(x,z+1.49-chair.position.z)>.66&&Math.hypot(x-drawRig.at.x,z-drawRig.at.z)>.58
}
let target=null,msg='',until=0
function say(line){msg=line;until=performance.now()+3000}
const staff=drawRig.staff
const providers=['Claude','Codex','Antigravity','DeepSeek']
const fixed=desks.find(d=>d.real)
const demo=builds.map(name=>({name,key:'sim:'+name.toLowerCase()}))
let localProject={key:'local',name:'Studio'},syncStatus='正在读取本机任务',previousActivity=''
let groups=[]
// Conference suite on the east side of the tower. Positions are metres.
const suiteX=54
let meeting=null,suite
function buildSuite(){
 const group=new T.Group()
 scene.add(group);group.position.x=suiteX
 const part=(x,y,z,w,h,d,c,r=0,p=group)=>box(x,y,z,w,h,d,c,r,p)
 const ink=0x22332f,trim=0xb49869
 const moss=new T.MeshStandardMaterial({color:0x30544f,roughness:.82})
 const screen=panel(1536,432,()=>{})
 screen.transparent=false
 const back=new T.Group()
 group.add(back)
 part(0,2.26,0,16,4.6,.25,ink,0,back)
 for(let i=-60;i<=60;i++)part(i*.132,2.23,.16,.096,4.46,.095,ash,0,back)
 part(0,2.48,.28,6.2,1.86,.13,black,.04,back)
 mesh(new T.PlaneGeometry(6.04,1.7),screen,0,2.48,.36,back)
 for(const s of [-1,1]){
  part(s*5.3,2.25,.24,.029,4.5,.02,warm,0,back)
  part(s*4.27,.43,.47,1.84,.86,.55,walnut,.018,back)
  part(s*4.27,.883,.47,1.9,.05,.59,stone,.01,back)
  for(let j=-1;j<=1;j++)part(s*4.27+j*.6,.46,.75,.57,.75,.02,ash,0,back)
 }
 part(0,-.058,-2.64,16,.11,18.8,timberMat)
 part(0,.001,-3.87,13.4,.008,13.2,carpet)
 part(0,4.56,-2.64,16,.12,18.8,acoustic)
 part(-7.95,2.25,-2.64,.16,4.5,18.8,ash)
 part(0,2.25,6.4,16,4.5,.2,wall)
 for(let i=-5;i<=5;i++){
  const x=i*1.42
  part(x,2.25,6.25,1.39,4.5,.08,Math.abs(i)===4?ink:ash)
  if(Math.abs(i)===4){
   part(x,2.96,6.19,1.3,.02,.03,warm)
   part(x+.49,1.26,6.13,.027,.87,.07,trim)
  }
 }
 for(let i=-4;i<=4;i++){
  const z=-2.6+i*2.13
  part(-7.83,2.34,z,.14,3.99,2.06,acoustic)
  part(7.92,2.24,z,.105,4.52,.09,dark)
  part(0,4.4,z,15.87,.17,.09,ash)
  part(0,4.3,z,12.5,.036,.047,'#fff9ed')
 }
 for(const y of [.16,4.35])part(7.92,y,-2.65,.16,.31,18.65,dark)
 for(const s of [-1,1]){
  part(s*5.96,4.23,-2.6,.18,.23,18.56,ink)
  part(s*5.96,4.1,-2.6,.13,.025,18.56,warm)
 }
 const rows=[]
 for(let r=0;r<6;r++){
  const row=new T.Group();row.position.z=-r*1.75;group.add(row)
  const sides=[]
  for(const s of [-1,1]){
   const bank=new T.Group();row.add(bank);sides.push(bank)
   part(0,.742,.674,5.3,.054,.58,ash,.025,bank)
   part(0,.701,.674,5.22,.028,.51,ink,.012,bank)
   for(const x of [-2.18,2.18])part(x,.35,.68,.113,.7,.45,walnut,.036,bank)
   for(let j=-2;j<=2;j++){
    const x=j*1.05
    part(x,.437,0,.594,.107,.524,moss,.051,bank)
    part(x,.714,-.26,.568,.572,.107,moss,.052,bank).rotation.x=-.11
    part(x,.22,0,.083,.39,.083,metal,0,bank)
    part(x,.028,0,.48,.05,.43,ink,.022,bank)
    part(x,.772,.65,.26,.007,.177,j%2?ink:0xe6d9c6,.003,bank).rotation.y=.095*j
    part(x+.167,.779,.64,.01,.01,.166,trim,.004,bank).rotation.y=-.16
   }
  }
  rows.push({row,sides})
 }
 group.visible=false
 return {group,rows,back,screen}
}
function layoutMeeting(){
 const list=[...(drink.hasLead?[null]:[]),...staff.team].filter(m=>!meeting.invited||meeting.invited.has(m?m.live:taskBoard.lead()))
 const ids=list.map(m=>m?m.live:taskBoard.lead())
 const key=JSON.stringify(ids)
 if(meeting.key===key)return
 meeting.key=key;meeting.count=ids.length
 for(const m of staff.team)if(m.meeting&&!list.includes(m)){m.meeting=null;m.drawn=false}
 if(!list.includes(null))drink.conferenceSeat=null
 const count=Math.max(1,Math.ceil(ids.length/10))
 if(!meeting.room)suite.back.position.z=-3.04-1.75*(count-1)
 if(!meeting.room)suite.rows.forEach(({row,sides},i)=>{
  row.visible=i<count
  const single=ids.length<=5
  sides[0].position.x=single?0:-3.46
  sides[1].position.x=3.46;sides[1].visible=!single
 })
 for(const [i,m] of list.entries()){
  const row=Math.floor(i/10),col=i%10
  const side=col%2?1:-1
  const x=list.length<=5?[0,-1,1,-2,2][i]*1.05:side*(1.36+Math.floor(col/2)*1.05)
  const seat={at:new T.Vector3(suiteX+x,0,-row*1.75),sit:0,delay:(i%5)*.095+.06*row}
  if(meeting.room){
   const {x,capacity}=meeting.room
   const pair=Math.floor(i/2),slots=capacity/2
   seat.at.set(x+side*1.215,0,5.65+(pair+Math.floor((slots-Math.ceil(list.length/2))/2)-(slots-1)/2)*.95)
   seat.yaw=-side*Math.PI/2
  }
  if(m)m.meeting=seat
  else drink.conferenceSeat=seat
 }
 if(!drink.hasLead)drink.conferenceSeat=null
 meeting.seats=list.map(m=>m?m.meeting:drink.conferenceSeat)
 meeting.start=performance.now()
 meeting.ids=ids
}
function tickMeeting(ms){
 if(!meeting)return
 layoutMeeting()
 for(const seat of meeting.seats){
  seat.sit=T.MathUtils.smoothstep((ms-meeting.start)*.001-seat.delay,.08,1.06)
 }
 if(meeting.room)return
 const items=meeting.ids.map(id=>taskBoard.get(id)).filter(Boolean)
 const working=items.filter(t=>t.busy??t.status==='工作中').length
 const projects=[...new Set(items.map(t=>t.project.name))]
 const roster=[...new Set(items.map(t=>t.provider))].map(provider=>provider+'   × '+items.filter(t=>t.provider===provider).length).join('       /       ')
 const stamp=[items.length,working,projects.length,roster].join('/')
 if(stamp===meeting.stamp)return
 meeting.stamp=stamp
 const g=suite.screen.map.image.getContext('2d')
 g.fillStyle='#102e2b';g.fillRect(0,0,1536,432)
 g.fillStyle='#99dcca';g.font='600 30px Manrope'
 g.fillText('智能体办公室    /    68 层      •      曼哈顿',72,72)
 g.fillStyle='#fff7e7';g.font='500 112px Fraunces'
 g.fillText(meeting.project||'All Hands',64,219,770)
 g.font='500 39px Manrope, Microsoft YaHei';g.fillStyle='#dfeae3'
 g.fillText(roster||'等待接入真实会话',72,355,1380)
 for(const [i,n] of [items.length,working,projects.length].entries()){
  const x=877+i*220
  g.font='600 86px Manrope';g.fillStyle='#fff7e7';g.fillText(String(n).padStart(2,'0'),x,176)
  g.font='500 29px Microsoft YaHei';g.fillStyle='#99dcca';g.fillText(['参会','工作中','项目'][i],x,230)
 }
 g.fillStyle='#779d90';g.fillRect(70,282,1396,2)
 suite.screen.map.needsUpdate=true
}
function leaveMeeting(){
 if(!meeting)return
 for(const m of staff.team){m.meeting=null;m.drawn=false}
 drink.conferenceSeat=null
 if(suite)suite.group.visible=false
 const {origin,heading,tilt}=meeting
 meeting=null;resetHeight();keys.clear();cam.position.copy(origin);yaw=heading;pitch=tilt
 if(!free(origin.x,origin.z,true))reset()
 document.body.classList.remove('gathered')
 for(const b of document.querySelectorAll('[data-meeting] span'))b.textContent='全员会议'
 $('#guide [data-meeting]').title='全员会议 G'
 for(const b of document.querySelectorAll('[data-trip]'))b.hidden=!drink.hasLead
 say('散会 · 返回办公室')
}
function toggleMeeting(invited,project){
 if(!(invited instanceof Set))invited=null
 if(atDesk())endAction()
 pendingUse=null;focusMirror(false);openPanel(false);tour.hidden=true
 if(meeting){leaveMeeting();if(!invited)return}
 if(!taskBoard)return
 const here=locationIndex()
 const people=invited||new Set(currentSeats().map(s=>s.id))
 const capacity=here===32?4:here===33?8:0
 const room=people.size&&people.size<=capacity&&cam.position.z>1?{capacity,x:routes[here][1]}:null
 if(!room){suite??=buildSuite();suite.group.visible=true}
 meeting={origin:cam.position.clone(),heading:yaw,tilt:pitch,invited:room?people:invited,project,room}
 tickMeeting(performance.now())
 resetHeight()
 if(room){cam.position.set(room.x,1.58,1.88);yaw=Math.PI;pitch=-.13}
 else{cam.position.set(suiteX,1.58,meeting.count>5?5.54:3.56);yaw=0;pitch=.03}
 document.body.classList.add('gathered')
 for(const b of document.querySelectorAll('[data-meeting] span'))b.textContent='散会返回'
 $('#guide [data-meeting]').title='散会返回 G'
 for(const b of document.querySelectorAll('[data-trip]'))b.hidden=true
 say((invited?'项目会议 · '+project:'全员会议')+' · '+meeting.count+' 人　原会话继续运行')
}
function conferenceFloor(x,z){
 if(Math.abs(x-suiteX)>7.48||z>5.85||z<suite.back.position.z+.98)return false
 for(const {row,sides} of suite.rows){
  if(!row.visible)continue
  for(const side of sides)if(side.visible&&Math.abs(x-suiteX-side.position.x)<2.96&&z-row.position.z>-.61&&z-row.position.z<1.26)return false
 }
 return true
}
for(const b of document.querySelectorAll('[data-meeting]'))b.onclick=toggleMeeting

const pool=staff.team.splice(0)
for(const m of pool){
 staff.detach(m)
 m.provider=providers[(m.profile.id+Math.floor(m.profile.id/6))%providers.length]
 m.project=demo[m.d.zone]
}
function projectList(){
 return [...new Map([localProject,...(taskBoard?.projects()||[]),...groups.map(g=>g.project),...demo].map(p=>[p.key,p])).values()]
}
function replacePanel(mat,fresh){
 const dst=mat.map.image
 dst.getContext('2d').drawImage(fresh.map.image,0,0,dst.width,dst.height)
 mat.map.needsUpdate=true;fresh.map.dispose();fresh.dispose()
}
function markDesk(d,m,project){
 const provider=m?.provider||state.provider||'Codex',profile=m?.profile||d.profile
 const vacant=!m&&(!d.real||!drink.hasLead)
 const label=vacant?'空位':profile.field+'   /   '+provider+' · 在线'
 const signature=[profile.id,project.key,project.name,label,m?.name||drink.leadName].join('|')
 if(d.signature===signature)return
 if(d.projectKey!==project.key)d.cover=null
 d.chief='';d.signature=signature;d.projectKey=project.key;d.project=project.name;d.provider=provider;d.profile=profile;d.name=m?.name||(d.real&&drink.leadName)||profile.name;d.occupant=m
 replacePanel(d.tag,signPanel(label,'',512,96))
 replacePanel(d.nameplate,printSign(vacant?'空席':m?.name||drink.leadName||'陈致远 · Alex',.279,.084,true))
 if(!d.real)d.paint('')
 if(m)m.lit=null
}
// Allocate whole six-seat islands, keeping project neighbours together even
// across providers. A single powered home table also serves the empty office.
function planSeats(pods,fixed,team,homeKey){
 const ordered=[2,1,3,7,6,8,0,4,5,9].map(i=>pods[i])
 const rows=new Map(),assigned=new Map()
 for(const m of team){
 const key=m.request.key
 if(!rows.has(key))rows.set(key,[])
 rows.get(key).push(m)
 }
 const needed=Math.ceil((team.length+1)/6)
 const open=ordered.slice(0,needed)
 const free=new Set(open.flatMap(p=>p.seats))
 free.delete(fixed)
 const priority=([a,A],[b,B])=>Number(b===homeKey)-Number(a===homeKey)||B.length-A.length||a.localeCompare(b)
 for(const [key,people] of [...rows].sort(priority)){
 const adjacent=key===homeKey?[fixed]:[]
 const room=p=>p.seats.filter(d=>free.has(d))
 // Prefer an existing seat on ties. A whole team takes precedence over
 // occupying the last spare seat at an unrelated project.
 let remaining=people.slice()
 while(remaining.length){
 const score=p=>{
 const left=room(p).length
 const dist=adjacent.length?Math.min(...adjacent.map(d=>Math.hypot(d.pod.x-p.x,d.pod.z-p.z))):0
 const want=Math.min(remaining.length,6)
 return (left<want?(want-left)*100:0)+dist*2+open.indexOf(p)-remaining.filter(m=>m.reserved?.pod===p&&!m.joining).length*4
 }
 const p=open.filter(p=>room(p).length).sort((a,b)=>score(a)-score(b))[0]
 remaining.sort((a,b)=>Number(!b.joining&&b.reserved?.pod===p)-Number(!a.joining&&a.reserved?.pod===p)||a.profile.id-b.profile.id)
 const chunk=remaining.splice(0,room(p).length)
 // Reserve returning workers first, then fill neighbouring positions.
 for(const m of chunk)if(!m.joining&&m.reserved?.pod===p&&free.delete(m.reserved)){
 assigned.set(m,m.reserved);adjacent.push(m.reserved)
 }
 for(const m of chunk)if(!assigned.has(m)){
 const distance=d=>adjacent.length?Math.min(...adjacent.map(a=>Math.abs(a.x-d.x)+Math.abs(a.z-d.z)*4)):Math.abs(d.x-p.x)+Number(d.reverse)*3
 const d=room(p).sort((a,b)=>distance(a)-distance(b))[0]
 assigned.set(m,d);adjacent.push(d);free.delete(d)
 }
 }
 }
 return assigned
}
function replan(){
 const leadProject=drink.hasLead&&state.project||localProject
 const assigned=planSeats(pods,fixed,staff.team,leadProject.key)
 const free=new Set(desks.filter(d=>!d.real))
 const projects=demo.slice()
 for(const [m,d] of assigned){
 free.delete(d)
 projects[d.zone]=m.request
 }
 projects[2]=leadProject
 const powered=new Set([fixed.pod,...Array.from(assigned.values(),d=>d.pod)])
 if(drink.stationView&&!powered.has(drink.stationView.d.pod))closeCase()
 for(const pod of pods){
 pod.active=powered.has(pod)
 pod.shared.visible=!pod.active
 for(const o of pod.objects)o.visible=pod.active&&!inWashroom
 }
 for(const d of free)markDesk(d,null,projects[d.zone])
 markDesk(fixed,null,leadProject)
 for(const [m,d] of assigned){
 m.reserved=d;m.project=m.request||projects[d.zone]
 markDesk(d,m,m.project)
 if(m.joining){staff.join(m,d);m.joining=false}
 else staff.relocate(m,d)
 }
 for(const pod of pods){
 const names=[...new Set(pod.seats.filter(d=>d.occupant||d.real&&drink.hasLead).map(d=>d.project))]
 const title=names.length?names.slice(0,2).join('  /  ')+(names.length>2?'  +'+(names.length-2):''):pod.active?'主工作区':'共享长桌'
 if(pod.title!==title){
 pod.title=title
 replacePanel(pod.sign,signPanel(title,'0'+(pod.zone+1),1536,144))
 }
 }
 refreshDesks()
 for(const m of staff.team)m.lit=null
 groups=[]
 for(const [i,project] of projects.entries()){
 const people=staff.team.filter(m=>m.reserved.zone===i)
 const mixed=new Map()
 for(const m of people.filter(m=>m.request))mixed.set(m.project.key,m.project)
 if(!people.length||i===2)mixed.set(project.key,project)
 const occupied=people.length+Number(i===2&&drink.hasLead)
 const labels=[...mixed.values()].filter(p=>people.some(m=>m.project.key===p.key)||i===2&&drink.hasLead&&p.key===leadProject.key)
 const title=!occupied?(i===2?'主工作区':'共享长桌'):labels.slice(0,2).map(p=>p.name).join('  /  ')+(labels.length>2?'  +'+(labels.length-2):'')
 if(zones[i]!==title){
 zones[i]=title
 replacePanel(roomSigns[i],signPanel(title,'0'+(i+1),1536,144))
 }
 for(const item of mixed.values())groups.push({zone:i,project:item,members:people.filter(m=>m.project.key===item.key),lead:drink.hasLead&&i===2&&item.key===leadProject.key})
 }
 updateExecutive()
 reviews.walls()
 if(!tour.hidden)refreshMap()
 if($('#projectsPanel').open)showProjects()
}
function refreshSeats(){
 $('#syncNote').textContent=syncStatus
 for(const b of $('#projectRows').children)b.refresh()
}
function showProjects(){
 $('#syncNote').textContent=syncStatus
 const rows=groups.filter(g=>g.lead||g.members.length).map(({zone,project,members,lead})=>{
 const button=document.createElement('button')
 const seats=members
 const title=document.createElement('strong'),sub=document.createElement('span'),details=document.createElement('div')
 button.refresh=()=>{
 const parts=seats.map(m=>m.provider+' '+m.name+' · '+m.liveStatus)
 if(lead)parts.unshift((state.provider||'Codex')+' '+(drink.leadName||'Alex')+' · ' +phaseName(state))


 title.textContent='0'+(zone+1)+'　'+project.name
 sub.textContent=(seats.length+Number(lead))+' 个会话'
 details.textContent=parts.join('　')||'暂无会话'
 }
 button.refresh()
 button.append(title,sub,details)
 button.onclick=()=>{
 leaveMeeting()
 const d=seats[0]?.reserved||(lead?fixed:members[0]?.reserved)
 if(!d)return
 const s=d.reverse?-1:1
 const x=d.x+.74*s,z=d.z+s*1.89
 if(!free(x,z,true)){
 const u=(zone-2)*10
 for(const offset of [0,.9,-.9,2,-2])if(free(u+offset,-7.5,true)){
 $('#projectsPanel').close();endAction();resetHeight();cam.position.set(u+offset,1.58,-7.5);yaw=d.bay?0:Math.PI;pitch=0;return
 }
 return say('通道有人，请稍后再试')
 }
 $('#projectsPanel').close();endAction();resetHeight()
 cam.position.set(x,1.58,z);yaw=(s<0?Math.PI:0)+.57;pitch=-.23
 }
 return button
 })
 $('#projectRows').replaceChildren(...(rows.length?rows:['暂时没有分配工位的项目']))
}
$('#projects').onclick=()=>{
 keys.clear();drag=pressed=false;openPanel(false);tour.hidden=true
 showProjects();$('#projectsPanel').showModal()
}
setInterval(()=>{if(!document.hidden&&$('#projectsPanel').open)refreshSeats()},2000)
$('#leaveProjects').onclick=()=>$('#projectsPanel').close()
function applyActivity(data){
 const token=JSON.stringify([data,!!busy,state.conversation,state.provider,state.project?.key,state.project?.name])
 if(token===previousActivity)return
 localProject=data.local
 const roster=data.agents.slice(0,pool.length)
 const active=new Set(roster.map(a=>a.id))
 for(const m of [...staff.team])if(!active.has(m.live)){
  staff.detach(m)
  staff.team.splice(staff.team.indexOf(m),1)
 }
 for(const agent of roster){
 let m=staff.team.find(m=>m.live===agent.id)
 if(!m){
  m=pool.find(m=>!m.live&&m.lastSession===agent.id)||pool.find(m=>!m.live&&m.provider===agent.provider)||pool.find(m=>!m.live)
  if(!m)continue
  m.lastSession=m.live=agent.id;m.joining=true
  staff.team.push(m)
 }
 m.onDuty=agent.busy;m.liveStatus=agent.status
 m.atWork=m.onDuty||agent.reporting||['等待确认','出错'].includes(agent.status)
 m.request=agent.project;m.provider=agent.provider;m.liveModel=agent.model;m.linked=!!(agent.number||agent.control);m.liveTitle=agent.title
 }
 replan()
 for(const m of staff.team)if(m.live){
  if(exchange?.has(m.live)||m.visiting&&(!m.onDuty||agentWaiting(m.live)))continue
  if(m.visiting){m.visiting=false;m.goal=null}
  if(m.atWork)staff.work(m,m.liveTitle||m.project.name+' · 本机任务')
  else staff.rest(m,true)
 }
 const linked=staff.team.filter(m=>m.live).length
 syncStatus='本机同步 · '+(staff.team.filter(m=>m.onDuty&&!['出错','等待确认','多个来源'].includes(m.liveStatus)).length+Number(busy&&!['wait','conflict'].includes(state.behavior)))+' 个会话工作中'+(linked<data.agents.length?'，另有 '+(data.agents.length-linked)+' 个等待空位':'')
 previousActivity=token
 if($('#projectsPanel').open)showProjects()
}
const states={work:'在岗',out:'起身离席',break:'休息中',return:'返回工位',in:'准备就座'}
// The badge belongs to the person, not to a desk. Project the animated skull
// after pose evaluation, including while the player orbits in third person.
function employeeLabels(){
 const host=document.createElement('div')
 host.id='employeeLabels'
 document.body.prepend(host)
 const modeNames=['隐藏','附近','仅准星附近']
 let mode=Number(localStorage.staffBadgeMode??1)
 if(!modeNames[mode])mode=1
 const rows=[null,...pool].map(m=>{
 const actor=m?.actor||drawRig.actor
 const head=m?.joints.Head||actor.getObjectByName('Head')||actor.getObjectByName('mixamorigHead')
 const tag=document.createElement('div'),title=document.createElement('div')
 const provider=document.createElement('strong'),id=document.createElement('b'),model=document.createElement('small'),project=document.createElement('span'),task=document.createElement('div')
 id.textContent='#'+String((m?.profile.id??14)+1).padStart(2,'0')
 title.append(provider,id,model,project);tag.append(title,task)
 tag.hidden=true;host.append(tag)
 return {m,actor,head,tag,provider,model,project,task,point:new T.Vector3(),dir:new T.Vector3()}
 })
 const visible=[],placed=[],point=new T.Vector3()
 const put=(node,value)=>{if(node.textContent!==value)node.textContent=value}
 function draw(){
 host.hidden=!mode||!drawer.hidden||!tour.hidden||!!drink.stationView||!!drink.inspect||!!drink.look||!!transit||!!document.querySelector('dialog[open]')
 if(host.hidden)return
 const view=drink.camera||cam,w=innerWidth,h=innerHeight,zoomed=drink.ads>.35
 visible.length=placed.length=0
 for(const r of rows){
 r.draw=false
 if(!r.actor.visible||!r.head)continue
 const p=r.point.setFromMatrixPosition(r.head.matrixWorld)
 const dist=p.distanceTo(view.position)
 if(dist>(zoomed?24:16)||dist<.32)continue
 p.y+=.077
 r.dir.subVectors(p,view.position).normalize()
 point.copy(p);point.y+=.18
 // Leave the hand visible during an approval request. Keep the original
 // face anchor if the extended label would go off screen in a scope.
 const lift=.235*(r.actor.userData.deskPose?.wait||0)
 point.y+=lift
 point.project(view)
 if(lift>.001&&point.y>1-330/h){
  point.copy(p);point.y+=.18;point.project(view)
 }
 if(Math.abs(point.x)>.98||point.y>1||point.y<-.84||point.z<0||point.z>1)continue
 const x=(point.x+1)*w*.5,y=(1-point.y)*h*.5
 // Rank by projected face rather than a fixed FOV approximation when zoomed.
 const faceY=p.project(view).y
 const aim=Math.hypot(point.x*view.aspect,faceY)
 if(mode===2&&aim>.56)continue
 Object.assign(r,{x,y,dist,aim,score:aim+dist*.11})
 visible.push(r)
 }
 visible.sort((a,b)=>a.score-b.score)
 for(const r of visible){
 if(placed.length>=(mode===2?1:10))break
 const {m,tag,dist,x,y}=r
 const focus=!placed.length&&r.aim<.6
 const compact=dist>3.6&&!focus
 const provider=m?m.provider:state.provider
 const label=(r.actor.userData.chief?'主管 · ':'')+(provider||'Agent')
 const width=compact?Math.min(206,79+label.length*10):focus?302:266,height=compact?30:54
 const left=Math.max(6,Math.min(x-width/2,w-width-6))
 let top=Math.round(y-height)
 if(zoomed&&left<w/2+46&&left+width>w/2-46&&top<h/2+46&&y>h/2-46){
 if(!focus)continue
 top=Math.floor(h/2-46-height)
 }
 if(top<10||!zoomed&&top<108&&left<w*.58||Math.abs(left+width/2-x)>width*.42)continue
 if(placed.some(a=>left<a.right+6&&left+width>a.left-6&&top<a.bottom+6&&top+height>a.top-6))continue
 if(nearTrace(view.position,r.dir,dist-.24,1.56,true)||nearTrace(view.position,r.dir,dist-1.05,1.4,true))continue
 placed.push({left,top,right:left+width,bottom:top+height})
 r.draw=true
 const working=m?m.onDuty:busy
 const status=m?m.liveStatus:phaseName(state)
 const task=m?(working?(m.live?(m.liveTitle||(m.linked?'本机任务 · 联动':'本机任务 · 只读')):m.task||m.profile.problem):status):
 busy?state.current||state.title||status:status
 put(r.provider,label)
 if(tag.dataset.provider!==label)tag.dataset.provider=label
 const model=(m?m.liveModel:state.model)||''
 put(r.model,model===label?'':model)
 put(r.project,m?.project.name||fixed.project)
 put(r.task,(r.actor.userData.morale?.label||'')+' · '+(working&&task!==status?status+' · ':'')+String(task).replace(/\s+/g,' ').slice(0,54))
 const style=(compact?'far':focus?'focus':'')+(working?' active':'')+' '+(m?m.behavior:drink.workPhase)
 if(tag.className!==style)tag.className=style
 tag.style.width=width+'px'
 tag.style.transform='translate('+Math.round(left)+'px,'+top+'px)'
 }
 for(const r of rows)if(r.tag.hidden===r.draw)r.tag.hidden=!r.draw
 }
 return {draw,cycle(){
 mode=(mode+1)%3
 localStorage.staffBadgeMode=mode
 say('员工标识 · '+modeNames[mode]+'　N 切换')
 }}
}
const badges=employeeLabels()
function converse(m){
 if(m?.live){taskBoard.select(m.live);openPanel(true)}
}
function nearby(p){
 let closest=null,best=1.97
 for(const m of staff.team){
 if(!m.meeting&&m.place?.kind==='wc'&&m.use>0)continue
 const at=m.meeting?.at||m.at
 const dx=at.x-p.x,dz=at.z-p.z,r=Math.hypot(dx,dz)
 const facing=-(dx*Math.sin(yaw)+dz*Math.cos(yaw))/Math.max(r,.01)
 if(r>1.92||facing<.73||r+.8*(1-facing)>=best)continue
 if(limits.some(([x,z,w,d,h])=>{
 if(h<1.6||Math.abs(m.at.x-x)<w&&Math.abs(m.at.z-z)<d)return false
 for(let t=.1;t<1;t+=.1)if(Math.abs(p.x+t*dx-x)<w-.23&&Math.abs(p.z+t*dz-z)<d-.23)return true
 return false
 }))continue
 best=r+.8*(1-facing);closest=m
 }
 return closest
}
function interact(){
 focusMirror(false)
 if(atDesk())return openPanel(true)
 if(drink.action)return releaseAction()
 if(drink.air||drink.crawl||drink.jumpFrame!=null)return
 if(pendingUse)return
 if(target?.type&&!drink.kind)return activate(target)
 if(drink.kind){
 if(!drink.elapsed&&drink.held>.38)drink.elapsed=.001
 return
 }
 if(!target)return
 if(target.desk)return target.screenId?toolsUI.watchDesk(target.screenId):reviews.inspect(target.desk)
 if(target.employee)return converse(target.employee)
 if(target.name==='Alex'){taskBoard.select(taskBoard.lead());openPanel(true);return}
 if(target.machine){
 stow()
 const m=target.machine
 priorityUse(target,()=>{
 if(m.vessel.broken){m.vessel.broken=0;m.vessel.root.visible=true;m.cup.visible=true}
 if(m.time>0)return say('正在出杯，请稍候')
 if(m.ready){drink.kind=m.name;drink.held=0;m.ready=false;say('已拿起 · '+m.name);return}
 m.time=2.5;say(m.name+'机 · 正在出杯')
 })
 }else say(target.name+'  ·  暂未连接服务')
}
$('#prompt').onclick=interact
const tour=$('#tour'),routeButtons=[]
const compass=$('#bearing'),locationName=$('#location'),meetingSize=$('#staffCount')
let lastBearing,positionUpdate=0
function locationIndex(){
 const {x,z}=cam.position
 if(x< -100)return z< -2.4?35:x<annexX-5?32:x>annexX+5?34:33
 if(x>14.52&&z< -14.75)return 31
 if(z< -17.4)return 5
 if(z< -4.67&&z> -9.1)return 30
 if(z<1)return Math.max(0,Math.min(4,Math.round(x/10)+2))
 if(z<5)return x>13&&x<16?19:Math.abs(x+5.8)<=2?6:x< -16?18:-1
 return x< -8?7:x<1?8:x<11.4?9:10
}
function locationLabel(id){
 return id===-2?'全员会议室':id<0?'接待区':id<5?'办公区  0'+(id+1):routes[id][0]
}
function updateLocation(ms){
 if(ms<positionUpdate)return
 positionUpdate=ms+80
 const heading=Math.round(yaw*180/Math.PI)
 if(heading!==lastBearing){compass.setAttribute('transform','rotate('+heading+' 22 22)');lastBearing=heading}
 const label=meeting?meeting.project||(meeting.room?locationLabel(locationIndex()):'全员会议室'):locationLabel(locationIndex())
 if(label!==locationName.textContent)locationName.textContent=label
 const total=meeting?meeting.count+' 人参会':''
 if(meetingSize.textContent!==total)meetingSize.textContent=total
}
$('#hideMap').onclick=()=>tour.hidden=true
$('#map').onclick=()=>{
 focusMirror(false)
 endAction()
 unlock();closeMenus();tour.hidden=!tour.hidden;keys.clear()
 refreshMap()
}
function refreshMap(){
 const here=meeting?-2:locationIndex()
 $('#youAreHere').textContent='当前位置　'+locationLabel(here)
 for(const [zone,name] of zones.entries()){
  const n=staff.team.filter(m=>m.reserved.zone===zone&&m.onDuty&&!['wait','conflict'].includes(m.behavior)).length+Number(zone===2&&busy&&drink.hasLead&&!['wait','conflict'].includes(drink.workPhase))
  const seats=pods.filter(p=>p.zone===zone&&p.active).length*6
  const b=routeButtons[zone]
  b.querySelector('strong').textContent=name
  b.title=name
  b.querySelector('small').textContent=seats?n+' / '+seats+' 工作中':'未启用'
  b.classList.toggle('occupied',!!seats)
 }
 routeButtons.forEach((button,i)=>button.classList.toggle('here',i===here))
}
const annex=district({scene,box,mesh,panel,shade,timberMat,stone,carpet,walnut,graphite,inox,brassTube,station,board:{
 all:()=>taskBoard.all(),projects:()=>taskBoard.projects(),jobs:()=>taskBoard.jobs(),connected:()=>taskBoard.connected()
}})
const traffic=avenue({scene,box,panel})
const routes=[...zones.map((name,i)=>[name+'\n'+(i===2?'主区 · 12 席':'12 席'),(i-2)*10+1.15,.29,.38,-.069]),
 ['曼哈顿天际线',1.43,-19.45,-.098,.08],['咖啡机 · 饮水机',-5.83,2.84,Math.PI,-.26],
 ['餐厅',-15.5,5.35,Math.PI,-.23],['休息室',-5.7,9.03,Math.PI,-.28],
 ['健身房',6.75,7.66,Math.PI,-.1],['卫生间',17.44,5.47,Math.PI,-.1],['跑步机',4.45,8.54,Math.PI,-.21],['哑铃',7.43,9.04,-Math.PI/2,-.43],['洗手台',12.85,8.94,Math.PI/2,-.1],['马桶',17.03,11.02,2.44,-.62],['窗边座位',10,-18.61,0,-.08],['男厕',13.55,8.6,1.57,-.13],['女厕',19.54,8.98,-1.57,-.13],['武器墙',-18.8,2.62,Math.PI/2,-.065],['电梯厅',14.52,1.48,Math.PI,.06],['女厕隔间',19.79,11.08,2.44,-.62],['机械键盘 · 机箱',.77,-.94,.6,-.63],['桌边练习',1.65,-.54,0,-.21],['沙发练习',-5.7,9.03,Math.PI,-.21]]
for(const [i,name] of builds.entries())routes.push([name+' · 试玩',walls3D[i].x,walls3D[i].z+1.57,0,-.131])
routes.push(['黑胶唱片机',-5.735,7.19,Math.PI,-.88])
routes.push(['天光中庭',-8.24,-7.82,-1.538,.027])
routes.push(['老板办公室',18.58,-17.11,-.628,-.125])
routes.push(...destinations)
for(const [name,x,z,y,angle] of routes){
 const btn=document.createElement('button');btn.textContent=name
 const destinationWall=walls3D[routeButtons.length-24]
 btn.onclick=()=>{
  leaveMeeting();tour.hidden=true;openPanel(false)
  if(!free(x,z,true))return say('通道被占用，稍后再试')
  resetHeight();cam.position.set(x,1.58,z);yaw=y;pitch=angle
  // E can arrive before the next animation frame after fast travel.
  target=destinationWall||null
  $('#prompt').hidden=true
 }
 routeButtons.push(btn)
}
for(let i=0;i<zones.length;i++){
 const button=routeButtons[i]
 button.replaceChildren(document.createElement('strong'),document.createElement('small'))
 button.dataset.index='0'+(i+1)
 $('#islands').append(button)
}
// Keep navigation order separate from route IDs shared by seats and game walls.
for(const [label,ids] of [
 ['总部',[30,31,5,15,19]],['空中会所',[32,33,34,35]],['生活',[6,7,8,29,9]],['设施',[21,18,11,12,22,23]],
 ['卫浴',[10,16,17,13,14,20]],['游戏墙',[24,25,26,27,28]]
]){
 const column=document.createElement('div'),heading=document.createElement('strong')
 heading.textContent=label
 column.append(heading,...ids.map(i=>routeButtons[i]))
 $('#destinations').append(column)
}
for(const btn of document.querySelectorAll('[data-trip]'))btn.onclick=()=>{
 if(machines.some(m=>m.occupant&&m.name===btn.dataset.trip))return say('设备正在使用')
 if(drink.kind||drink.action||busy||machines.some(m=>m.time||m.ready))return say('请等待 Alex 空闲并取走饮品')
 drawRig.cmd(btn.dataset.trip)
}
$('#note').textContent=''
// The interaction camera stays at eye level. The chase camera only affects the render.
const chase=cam.clone(),aimPoint=new T.Vector3(),eyeOffset=new T.Vector3()
let lastMode='',lastAngle=0
// Fit the angled side panels without shifting the seated skeleton or hand IK.
const deskCam=new T.PerspectiveCamera()
function thirdView(){
 if(!drink.third){
  lastMode=''
  if(!atDesk()||armedSeat())return null
  const u=drink.action.sit
  deskCam.copy(cam)
  deskCam.position.z+=.213*u
  deskCam.fov=T.MathUtils.lerp(cam.fov,T.MathUtils.clamp(2*Math.atan(1.54/cam.aspect)*180/Math.PI,68,105),u)
  deskCam.updateProjectionMatrix();deskCam.updateMatrixWorld()
  return deskCam
 }
 const mode=drink.action?.type||(drink.kind?'drink':'free')
 if(mode!==lastMode){orbit=0;lastMode=mode}
 if(drink.crawl>.5&&bayForView()){
 const l=bayForView()
 chase.aspect=cam.aspect;chase.fov=65;chase.updateProjectionMatrix()
 chase.position.set(cam.position.x,.416,l.z+l.d*2.38)
 chase.lookAt(cam.position.x,.33,cam.position.z)
 return chase
 }
 function bayForView(){return ledges.find(l=>!l.sofa&&Math.abs(l.x-cam.position.x)<1&&Math.abs(l.z-cam.position.z)<1.56)}
 const seat=mode==='toilet'||mode==='rest'||mode==='eat'||mode==='executive'
 aimPoint.set(cam.position.x,mode==='executive'?.94:seat?.69:mode==='run'?1.23:.926+.72*drink.air-.33*drink.crouch,cam.position.z)
 const armed=armedSeat(),seatZoom=armed?drink.ads:0
 const offset=armed?.57:drink.gear?.27:({executive:-1.23,toilet:2.58,wash:1.14,lift:-2.25,drink:1.22,run:.45,eat:1.25,rest:2.2}[mode]??0)
 const base=yaw+offset+orbit*(1-seatZoom)
 if(armed)aimPoint.y=cam.position.y-.072+.14*seatZoom
 const attention=drink.look?.weight||0
 aimPoint.y+=.31*attention
 // The desktop collider ends below the monitor. Clear its top when
 // the camera swings behind the display on the way around the chair.
 const boom=armed?Math.max(elevation,.36+.054*seatZoom,atDesk()?-.43*Math.cos(base):0):elevation
 const desired=2.47-.54*attention-1.28*seatZoom,cos=Math.cos(boom)
 // Test the boom against walls and furniture. In tight corners try a clear side.
 function clearance(angle){
 const dx=Math.sin(angle)*cos,dz=Math.cos(angle)*cos
 let far=desired
 for(const [x,z,w,d,top=1.45] of aimPoint.x< -100?annex.walls:limits){
 if(top<aimPoint.y-.05)continue
 const ox=aimPoint.x-x,oz=aimPoint.z-z
 const wx=w-.105,wz=d-.105
 if(Math.abs(ox)<wx&&Math.abs(oz)<wz)continue
 const sx=dx||1e-9,sz=dz||1e-9
 const u=-ox/sx,v=-oz/sz,du=wx/Math.abs(sx),dv=wz/Math.abs(sz)
 const near=Math.max(0,u-du,v-dv)
 if(near<far&&near<Math.min(u+du,v+dv)&&aimPoint.y+near*Math.sin(boom)<top+.1)far=near
 }
 if(aimPoint.x< -100)return far
 for(const [dir,room] of [[dx,(aimPoint.z<.72?24.69:20.69)-aimPoint.x],[-dx,(aimPoint.z<.72?24.69:20.69)+aimPoint.x],[dz,12.7-aimPoint.z],[-dz,20.72+aimPoint.z]])if(dir>0)far=Math.min(far,room/dir)
 return far
 }
 let angle=base,distance=clearance(base)
 if(distance<1.82){
 let score=distance
 for(const delta of [.38,-.38,.77,-.77,1.2,-1.2,1.65,-1.65,2.15,-2.15,2.71,-2.71,Math.PI]){
 const d=clearance(base+delta),v=d-.21*Math.abs(delta)-(Math.abs(lastAngle-delta)>.2?.09:0)
 if(v>score){score=v;distance=d;angle=base+delta}
 }
 }
 lastAngle=angle-base
 distance=Math.max(.52,distance-.04)
 chase.aspect=cam.aspect
 chase.fov=Math.min(104,Math.max(54,2*Math.atan(1.19/distance)*180/Math.PI))
 chase.fov-=10*seatZoom
 chase.updateProjectionMatrix()
 eyeOffset.set(Math.sin(angle)*cos,Math.sin(boom),Math.cos(angle)*cos)
 chase.position.copy(aimPoint).addScaledVector(eyeOffset,distance)
 if(armed){
 const goal=cam.getWorldDirection(eyeOffset).multiplyScalar(4).add(cam.position)
 aimPoint.lerp(goal,.14+.86*seatZoom)
 }
 chase.lookAt(aimPoint)
 return chase
}
const urgeText='你需要加快进度！你需要加快进度！召唤更多agent！'
function urge(){
 const field=$('textarea')
 if(!field.value.includes(urgeText)){
 const next=(field.value?field.value+'\n':'')+urgeText
 if(next.length>field.maxLength){say('当前草稿已满，保留原文');return}
 field.value=next
 field.dispatchEvent(new Event('input',{bubbles:true}))
 }
 say('已填入催办内容 · Tab 查看')
}
$('#urge').onclick=urge
// Coalesce repeated impacts on one seat. Keep the existing live-session guard.
// Bind once at impact. Never route to the selected chat or a replacement occupant.
const recalls=new Map()
async function recallWorker(m){
 const id=m?m.live:taskBoard.lead(),name=m?.name||drink.leadName||'Alex'
 const key=id||m||drawRig.actor,now=performance.now()
 if(now-(recalls.get(key)??-Infinity)<1800)return
 for(const [k,at] of recalls)if(now-at>=1800)recalls.delete(k)
 recalls.set(key,now)
 if(m){
    m.recalled=true
  staff.work(m,m.task||m.pausedTask||m.liveTitle||m.profile.problem)
 }else drawRig.recall()
 if(!id)return say(name+' · 没有绑定会话')
 const t=taskBoard.get(id)
 const warn=reason=>say(name+' · 未发送 · '+reason)
 if(!online||!t)return warn('会话已离线')
 if(!t.number&&(!t.control||t.stopOnly))return warn('当前连接不支持发消息')
 const working=t.busy??(t.status==='工作中')
 if(t.status==='停止中'||t.status==='等待确认'||working&&t.canSteer===false&&!t.number)return warn('请在工作台确认会话状态')
 if(t.mode==='background'&&t.worker)return warn('需要先停止后台进程，请在面板操作')
 try{
  const append=!t.number&&working
  const queued=t.mode==='queue'||working&&(t.mode==='editor'||t.number&&t.provider!=='Codex')
  await taskBoard.send(append?'steer':'continue',id,append?'继续干活':'')
  say(name+' · 「继续干活」'+(queued?'已入队':'已发送'))
 }catch(e){warn(e.message)}
}
let sound,noise,gunBus,actionClip
const recordings=new Map()
const clips=[]
function audioStart(){
 if(!window.AudioContext)return
 if(!sound){
 sound=new AudioContext({latencyHint:'interactive'})
 gunBus=sound.createDynamicsCompressor()
 gunBus.threshold.value=-10;gunBus.ratio.value=5;gunBus.attack.value=.002;gunBus.release.value=.14
 gunBus.connect(sound.destination)
 clips.forEach(async(promise,i)=>{
 const bytes=await promise
 if(bytes)try{const clip=await sound.decodeAudioData(bytes);if(i===2)actionClip=clip;else recordings.set(i,clip)}catch{}
 })
 noise=sound.createBuffer(1,sound.sampleRate,sound.sampleRate)
 const data=noise.getChannelData(0)
 for(let k=0;k<data.length;k++)data[k]=Math.random()*2-1
 }
 if(sound.state==='suspended')sound.resume()
}
function effectSound(freq,duration,volume,bass=0){
 if(!sound)return
 const time=sound.currentTime
 const gain=sound.createGain(),source=sound.createBufferSource(),filter=sound.createBiquadFilter()
 source.buffer=noise;filter.type='lowpass';filter.frequency.value=freq
 gain.gain.setValueAtTime(volume,time);gain.gain.exponentialRampToValueAtTime(.0001,time+duration)
 source.connect(filter).connect(gain);gain.connect(sound.destination);source.start(time);source.stop(time+duration)
 if(bass){
 const osc=sound.createOscillator();osc.frequency.setValueAtTime(bass,time);osc.frequency.exponentialRampToValueAtTime(36,time+duration)
 osc.connect(gain);osc.start();osc.stop(time+duration)
 }
}
function shotSound(rifle){
 if(!sound)return
 const clip=recordings.get(rifle?0:1)
 if(!clip){effectSound(rifle?5400:3900,.22,.09,rifle?148:178);return}
 const src=sound.createBufferSource(),gain=sound.createGain()
 src.buffer=clip;src.playbackRate.value=.967+.068*Math.random()
 gain.gain.value=(rifle?.75:.82)*(.96+.08*Math.random())
 src.connect(gain).connect(gunBus);src.start()
}
function brassSound(rifle,energy,pos){
 if(!sound)return
 const now=sound.currentTime,detune=(rifle?.88:1.08)*(.93+.14*Math.random())
 const pan=sound.createStereoPanner()
 const ear=drink.camera||cam,angle=pos.clone().sub(ear.position)
 pan.pan.value=T.MathUtils.clamp(angle.clone().normalize().dot(new T.Vector3(1,0,0).applyQuaternion(ear.quaternion)),-1,1)
 pan.connect(gunBus)
 const level=energy/Math.max(1,angle.length()*.48)
 {
 const start=now
 const click=sound.createBufferSource(),filter=sound.createBiquadFilter(),env=sound.createGain()
 click.buffer=noise;filter.type='bandpass';filter.frequency.value=4600*detune
 env.gain.setValueAtTime(.051*level,start);env.gain.exponentialRampToValueAtTime(.0001,start+.036)
 click.connect(filter).connect(env).connect(pan);click.start(start,Math.random()*.6);click.stop(start+.04)
 for(const [pitch,volume,tail] of [[2970,.004,.038],[4930,.009,.079],[7180,.007,.05],[8743,.003,.062]]){
 const v=sound.createGain(),ring=sound.createOscillator()
 ring.frequency.value=pitch*detune*(.985+.03*Math.random())
 v.gain.setValueAtTime(volume*level,start);v.gain.exponentialRampToValueAtTime(.0001,start+tail)
 ring.connect(v).connect(pan);ring.start(start);ring.stop(start+tail)
 }
 }
}
const reticle=$('#reticle'),fx=new T.Group();scene.add(fx)
const cast=new T.Raycaster(),forward=new T.Vector3(),worldUp=new T.Vector3(0,1,0)
const splashes=[],marks=[],bombs=[]
const fracturesFX=fractures(scene,desks,limits)
const ballistics=createBallistics(fx,brassSound,limits,()=>quality)
const confirmation=$('#confirmed')
let confirmTime=0,shake=0,shakeT=0
const mote=new T.IcosahedronGeometry(1,0)
const flash=new T.PointLight(0xffc879,0,2.5);fx.add(flash)
function burst(at,color,count,size,spread){
 for(let j=0;j<count;j++){
 const o=mesh(mote,color,...at.toArray(),fx),v=new T.Vector3(grain()-.5,grain()*.86,grain()-.5).multiplyScalar(spread)
 o.scale.setScalar(size*(.53+grain()))
 splashes.push({o,v,life:.15+.32*grain()})
 }
}
const cupChip=new T.TetrahedronGeometry(1,0)
const glassChip=new T.MeshStandardMaterial({color:0xb0d7e6,roughness:.17,metalness:.3,transparent:true,opacity:.84})
const cupFragments=[]
function shatter(c){
 if(c.broken||!c.root.visible)return
 const m=c.machine
 if(m&&!m.cup.visible)return
 c.broken=m?9:32;c.root.visible=false
 if(m){
 const filled=m.ready||m.time>0
 if(m.occupant)drink.vacate(m.occupant)
 if(leadOn(m))drawRig.yieldDevice(m.name,m)
 m.time=0;m.ready=false;m.stream.visible=false;m.priority=performance.now()+9000
 if(filled)burst(c.center,m.name==='咖啡'?0x98522c:0x8dcfe2,10+quality*5,.008,1.03)
 }
 const count=[8,15,23][quality]
 for(let i=0;i<count&&cupFragments.length<135;i++){
 const o=mesh(cupChip,m?glassChip:c.material,...c.center.toArray(),fx)
 const a=(i+grain())*Math.PI*2/count
 o.position.x+=.036*Math.sin(a);o.position.z+=.036*Math.cos(a);o.position.y+=(grain()-.5)*.086
 o.scale.set(.012+grain()*.018,.0026,.008+grain()*.013)
 o.rotation.set(a,grain()*4,grain()*5)
 const v=new T.Vector3(Math.sin(a)*.58,grain()*1.4,.7*Math.cos(a)-.44)
 cupFragments.push({o,v,c,age:0,life:1.5+grain()*1.35})
 }
 effectSound(m?3340:1720,.22,.087,m?1190:430)
 foley(5,.32,m?2.4:1.85)
}
function updateCups(dt){
 for(const c of cups)if(c.broken){
 c.broken=Math.max(0,c.broken-dt)
 if(!c.broken)c.root.visible=true
 }
 for(let i=cupFragments.length-1;i>=0;i--){
 const p=cupFragments[i],{o,v,c}=p
 p.age+=dt
 if(p.age>=p.life){o.removeFromParent();cupFragments.splice(i,1);continue}
 const tray=o.position.distanceToSquared(c.center)<.0144
 const floor=tray?(c.surface??c.center.y-(c.machine?.067:.046)):o.position.z>3.81&&o.position.z<4.65&&Math.abs(o.position.x+5.8)<1.38?1.046:.009
 v.y-=9.81*dt;o.position.addScaledVector(v,dt)
 if(o.position.y<floor){o.position.y=floor;v.y=Math.abs(v.y)*.27;v.x*=.73;v.z*=.73}
 if(v.lengthSq()>.02){o.rotateX(dt*11);o.rotateY(dt*6)}
 if(p.life-p.age<.42)o.scale.multiplyScalar(Math.exp(-8*dt))
 }
}
function surfaceOf(hit){
 const source=hit.object.material
 const m=Array.isArray(source)?source[hit.face?.materialIndex??0]:source
 if(!m)return 'stone'
 if(hit.object.userData.panel||panes.includes(hit.object))return 'glass'
 if(m.metalness>.26||m===graphite)return 'metal'
 if([oak,walnut,timberMat,gallery,smoked,boards].includes(m)||m.map===veneer.map)return 'wood'
 if([carpet,felt,cloth,acoustic].includes(m)||m.map===carpetTiles)return 'fabric'
 return 'stone'
}
function scar(hit){
 const kind=surfaceOf(hit)
 const panel=hit.object.userData.panel
 if(panel)fracturesFX.breakAt(hit.point,hit.object.userData.normal,quality,.112,panel)
 else if(kind==='glass')fracturesFX.breakAt(hit.point,hit.face?.normal.clone().transformDirection(hit.object.matrixWorld)||worldUp,quality)
 const mark=pitMark(hit,cast.ray.direction,kind,drink.gear?.rifle)
 if(mark){
 // Collision panes live outside the scene. Pin the decal to the world,
 // not to the camera-dependent InstancedMesh slot.
 if(panel)scene.attach(mark)
 marks.push(mark)
 if(marks.length>80){
 const old=marks.shift();old.removeFromParent();old.geometry.dispose()
 }
 }
 ballistics.impact(hit,cast.ray.direction,kind)
}
// Grenades use the same architectural colliders as locomotion. Avoid skinning
// every visible employee and intersecting each individual keycap per bounce.
const nearbyBox=new T.Box3(),nearbyRay=new T.Ray(),contactPt=new T.Vector3()
const panes=scene.children.filter(o=>o.isMesh&&(o.material===ice||o.material===guardGlass||o===facade))
function nearTrace(origin,dir,range,minHeight=0,seeThroughGlass=false){
 let result=null
 nearbyRay.set(origin,dir)
 const floor=dir.y<0?-origin.y/dir.y:Infinity
 if(floor>=0&&floor<range){
 range=floor;result={point:nearbyRay.at(range,new T.Vector3()),normal:new T.Vector3(0,1,0)}
 }
 for(const rect of limits){
 if(seeThroughGlass&&rect.transparent)continue
 const [x,z,w,d,h]=rect
 if(h<minHeight||Math.abs(origin.x-x)>range+w||Math.abs(origin.z-z)>range+d||origin.y-range>h)continue
 nearbyBox.min.set(x-w+.24,0,z-d+.24);nearbyBox.max.set(x+w-.24,h,z+d-.24)
 if(nearbyBox.containsPoint(origin)||!nearbyRay.intersectBox(nearbyBox,contactPt))continue
 const distance=contactPt.distanceTo(origin)
 if(distance>range||distance<.002)continue
 const rel=nearbyBox.getParameter(contactPt,new T.Vector3()).subScalar(.5)
 const n=new T.Vector3(),key=Math.abs(rel.x)>.4999?'x':Math.abs(rel.y)>.4999?'y':'z'
 n[key]=Math.sign(rel[key]);range=distance
 result={point:contactPt.clone(),normal:n}
 }
 return result
}
function trace(origin,dir,range){
 cast.set(origin,dir);cast.far=range;cast.near=.018
 const hits=cast.intersectObjects(scene.children.filter(o=>o.visible&&o!==vista&&o!==fx&&o!==drink.avatar&&o!==drink.gear?.item),true)
 const solid=hits.find(h=>{
 if(h.object.name==='PC / farLights')return false
 if(h.object.material===shade||h.object.material?.isShaderMaterial&&h.object.material.transparent)return false
 for(let o=h.object;o;o=o.parent)if(!o.visible)return false
 return true
 })
 const pane=cast.intersectObjects(hardware.casePanes.filter(o=>o.pod.active),false)[0]
 return pane&&(!solid||pane.distance<solid.distance)?pane:solid
}
function react(hit,m,ranged,blast=false){
 const actor=m?.actor||drawRig.actor
 const prior=actor.userData.physics
 actor.userData.physics={age:prior?.age>.2?.21:0,dir:cast.ray.direction.clone(),force:blast?1.65:ranged?1.14:.93}
 if(!prior||prior.age>.18){
 ballistics.blood(hit,cast.ray.direction.clone())
 effectSound(520,.134,.08,111)
 }
 confirmTime=.165
 void recallWorker(m)
}
function hitResult(hit,impact){
 if(!hit)return
 const cup=cupIndex.get(hit.object)
 if(cup)return shatter(cup)
 for(let obj=hit.object;obj;obj=obj.parent){
 if(obj===drawRig.actor){react(hit,null,impact);return}
 const m=staff.team.find(n=>n.actor===obj)
 if(m){react(hit,m,impact);return}
 }
 if(impact)scar(hit)
 else burst(hit.point,0x846442,4,.007,1.17)
 effectSound(impact?3200:530,.135,.074,impact?0:115)
}
let cooldown=0,pressed=false,pending=false,attack=null
let aimHeld=false,sight=0,tilt=0,drift=0,kickVelocity=0,sideVelocity=0
function resetSight(){
 aimHeld=false;drink.scopeView=false
 sight=tilt=drift=kickVelocity=sideVelocity=drink.ads=drink.kick=0
 if(!oldAngle){cam.fov=66;cam.updateProjectionMatrix()}
 document.body.classList.remove('sighting')
}
// A tap plays the complete gesture. Holding H keeps the second angle available
// for a closer look. Simulated time and the held item own the gesture together.
function finishLook(){
 drink.look=null
 document.body.classList.remove('examining')
}
function interruptLook(use=false){
 const look=drink.look
 if(!look)return
 look.exit=true
 look.use=use
}
function inspectGear(){
 const h=drink.gear
 if(!h||drink.reload||drink.attack||pending||pressed||aimHeld||drink.action||drink.crawl)return
 if(drink.look){interruptLook();return}
 audioStart()
 drink.look={time:0,duration:[2.46,3.32,2.76,2.2,2.35][h.id],weight:0,phase:0,turn:0,pitch:0,x:0,y:0}
 foley(3,.135,h.rifle?.87:1.21,-.12)
}
function updateLook(dt){
 const look=drink.look
 if(!look)return
 if(!drink.gear||!drawer.hidden||!tour.hidden||drink.stationView||drink.action||document.querySelector('dialog[open]')){
 finishLook();return
 }
 if(aimHeld||drink.reload||drink.crawl||drink.running&&!look.use)interruptLook()
 if(look.exit){
 look.weight=Math.max(0,look.weight-dt*8.6)
 }else{
 const previous=look.phase
 look.time+=dt
 if(keys.has('KeyH'))look.time=Math.min(look.time,look.duration*.69)
 look.phase=Math.min(1,look.time/look.duration)
 const u=look.phase
 look.weight=T.MathUtils.smootherstep(u,0,.18)*(1-T.MathUtils.smootherstep(u,.81,1))
 if(previous<.39&&u>=.39)foley(drink.gear.firearm?0:3,.1,.84,.16)
 if(previous<.81&&u>=.81)foley(3,.1,1.08,-.18)
 }
 look.turn=T.MathUtils.damp(look.turn,look.x,13,dt)
 look.pitch=T.MathUtils.damp(look.pitch,look.y,13,dt)
 document.body.classList.toggle('examining',look.weight>.12)
 if(look.phase>=1||look.exit&&!look.weight){
 const use=look.use
 finishLook()
 if(use)pending=true
 }
}
function updateSight(dt){
 updateLook(dt)
 if(!drink.gear?.firearm)return
 if(drink.reload||!drawer.hidden||!tour.hidden||drink.stationView||document.querySelector('dialog[open]'))aimHeld=false
 sight=T.MathUtils.clamp(sight+dt*(aimHeld?(drink.gear.rifle?4.7:6.4):-6.7),0,1)
 const amount=drink.ads=T.MathUtils.smootherstep(sight,0,1)
 drink.scopeView=sight>0&&!(drink.third&&armedSeat())
 document.body.classList.toggle('sighting',sight>.35)
 const target=66-(drink.gear.rifle?28:22)*amount
 if(cam.fov!==target&&!oldAngle){cam.fov=target;cam.updateProjectionMatrix()}
 // Separate shoulder travel from the camera spring. Recover more slowly
 // than a single frame, even with 30 Hz rendering.
 drink.kick=(drink.kick||0)*Math.exp(-dt*12)
 for(let left=dt;left>0;left-=1/120){
 const h=Math.min(1/120,left)
 kickVelocity-=(186*tilt+22*kickVelocity)*h
 sideVelocity-=(212*drift+20*sideVelocity)*h
 tilt+=kickVelocity*h;drift+=sideVelocity*h
 }
 cam.rotation.x+=tilt;cam.rotation.y+=drift;cam.rotation.z+=drift*.31
 cam.updateMatrixWorld()
}
const ammoPanel=$('#ammo'),spent=[]
function foley(i,level=1,rate=1,pan=0){
 if(!sound)return
 if(!actionClip){effectSound(i===6?1600:1200,i===6?.9:.095,.1*level,i===6?110:0);return}
 const src=sound.createBufferSource(),gain=sound.createGain(),p=sound.createStereoPanner()
 src.buffer=actionClip;src.playbackRate.value=rate*(.975+Math.random()*.05)
 gain.gain.value=level;p.pan.value=pan
 src.connect(gain).connect(p).connect(gunBus)
 const now=sound.currentTime
 if(i===3||i===5){
 const width=(i===3?.306:.35)/src.playbackRate.value
 gain.gain.setValueAtTime(level,now+width*.74)
 gain.gain.linearRampToValueAtTime(0,now+width)
 }
 src.start(now,[0,.32,.73,1.17,1.54,1.93,2.52][i],[.29,.36,.4,.31,.36,.56,3.48][i])
}
function beginReload(){
 const h=drink.gear
 if(!h?.firearm||drink.reload||drink.action&&!seatReady())return
 if(h.ammo===h.capacity)return say('弹匣已满')
 interruptLook()
 aimHeld=pressed=pending=false
 attack=drink.attack=null
 drink.reload={u:0,duration:h.rifle?1.94:1.53,empty:!h.ammo}
 audioStart()
}
function updateReload(dt){
 const h=drink.gear,r=drink.reload
 if(r&&h?.firearm){
 const last=r.u,u=r.u=Math.min(1,last+dt/r.duration)
 const crossed=t=>last<t&&u>=t
 if(crossed(.142))foley(0,.48,h.rifle?.84:1.1)
 if(crossed(.215)){
 positionMagazine(h.item,h.rifle,.21499)
 const m=h.item.getObjectByName('magazine'),o=m.clone()
 m.updateWorldMatrix(true,false);m.matrixWorld.decompose(o.position,o.quaternion,o.scale)
 fx.add(o)
 spent.push({o,time:0,v:new T.Vector3(0,-1.18,-.26).applyQuaternion(h.item.quaternion)})
 o.rotation.z+=.023
 }
 if(crossed(.62))foley(1,.57,h.rifle?.86:1.06,-.22)
 if(crossed(.723))foley(2,.84,h.rifle?.88:1.17)
 if(r.empty&&crossed(.84))foley(1,.65,1.22)
 positionMagazine(h.item,h.rifle,u)
 if(u===1){h.ammo=h.capacity;drink.reload=null}
 }
 if(h?.id===2&&!h.ammo&&(!r||r.u<.84)&&(!attack||attack.age-attack.delay>.027)){
 pistolSlide.position.x=-.034;h.carrier.position.x=-.016
 }
 for(let i=spent.length-1;i>=0;i--){
 const a=spent[i];a.time+=dt
 if(a.time>3){a.o.removeFromParent();spent.splice(i,1);continue}
 if(a.landed)continue
 a.v.y-=9.8*dt
 a.o.position.addScaledVector(a.v,dt)
 a.o.rotateZ(dt*5.2);a.o.rotateX(dt*4.6)
 if(a.o.position.y<.085){
 a.landed=true;a.o.position.y=.024;a.o.rotation.set(Math.PI/2,.0,Math.random()*6)
 foley(5,.145,1.55,-.26)
 }
 }
 ammoPanel.hidden=!h?.firearm||!drawer.hidden||!tour.hidden
 $('#resetKey').textContent=h?.firearm?'换弹':'归位'
 $('#watchKey').textContent=h?'检视':'看手'
 if(!ammoPanel.hidden){
 const state=drink.reload
 ammoPanel.classList.toggle('low',h.ammo<=4)
 ammoPanel.querySelector('b').textContent=String(h.ammo).padStart(2,'0')
 ammoPanel.querySelector('small').textContent=state?'换弹中':h.ammo?(h.rifle?'连发':'单发')+'  /  '+h.capacity:'R  换弹'
 ammoPanel.style.setProperty('--level',100*(state?state.u:h.ammo/h.capacity)+'%')
 }
}
function attackStart(){
 if(!drink.gear||drink.reload||uiActive())return
 audioStart()
 if(drink.look){interruptLook(true);return}
 pending=true
}
// Test the actual moving shaft and glove. The colliders are expanded for the tool,
// with the player's larger walking clearance removed.
drink.limitSwing=(center,axis,bat,phase)=>{
 const r=bat?.038:.072,prev=drink.lastSwing,active=attack&&!attack.done&&phase>.22&&phase<.66
 const start=cam.position,end=center.clone().addScaledVector(axis,bat?.663:0)
 const previous=prev?.item===drink.gear.item&&prev.tip.distanceTo(end)<.85?prev.tip:end
 let fraction=1,point=null,normal=null
 const box=new T.Box3(),ray=new T.Ray(),contact=new T.Vector3()
 const test=(a,b)=>{
 const length=a.distanceTo(b)
 if(length<.001)return
 ray.origin.copy(a);ray.direction.subVectors(b,a).divideScalar(length)
 if(box.containsPoint(a)||!ray.intersectBox(box,contact))return
 const u=contact.distanceTo(a)/length
 if(u>=fraction)return
 fraction=u
 point=contact.clone()
 const p=box.getParameter(contact,new T.Vector3()).subScalar(.5)
 normal=new T.Vector3()
 const n=Math.abs(p.x)> .499?'x':Math.abs(p.y)>.499?'y':'z'
 normal[n]=Math.sign(p[n])
 }
 for(const [x,z,w,d,h] of limits){
 if(h+r<Math.min(center.y,end.y,start.y)||Math.abs(start.x-x)>w+1.2||Math.abs(start.z-z)>d+1.2)continue
 const dx=w-.24+r,dz=d-.24+r
 box.min.set(x-dx,-.1,z-dz);box.max.set(x+dx,h+r,z+dz)
 test(start,end);test(start,center)
 }
 for(const pane of hardware.casePanes){
 if(!pane.pod.active||pane.position.distanceToSquared(start)>3.24)continue
 box.copy(pane.userData.panel).expandByScalar(r)
 test(start,end);test(start,center)
 }
 if(end.y<r)fraction=Math.min(fraction,(start.y-r)/(start.y-end.y))
 if(fraction<1){
 const tip=end.clone().lerp(start,1-fraction)
 if(bat){
 // Fold the bat up near a wall, keeping both hands attached to the handle.
 const along=axis.dot(cam.getWorldDirection(new T.Vector3()))
 if(along>.25){
 const raised=new T.Vector3(0,1,0)
 axis.lerp(raised,Math.min(1,(1-fraction)*1.65)).normalize()
 }
 center.lerp(start,Math.min(.59,1-fraction))
 const over=center.clone().addScaledVector(axis,.663).sub(tip)
 if(normal&&over.dot(normal)<0)center.addScaledVector(normal,-over.dot(normal))
 }else center.lerp(start,1-fraction)
 }
 const tip=center.clone().addScaledVector(axis,bat?.663:0)
 if(active){
 const near=[drawRig.actor,...staff.team.map(m=>m.actor)].filter(o=>o.visible&&Math.hypot(start.x-o.position.x,start.z-o.position.z)<1.63)
 const samples=Math.max(1,Math.ceil(previous.distanceTo(tip)/.075))
 let hit
 if(near.length)for(let i=1;i<=samples&&!hit;i++){
 const target=previous.clone().lerp(tip,i/samples)
 const from=bat?center:start
 cast.set(from,target.clone().sub(from).normalize());cast.near=.005;cast.far=from.distanceTo(target)+r
 hit=cast.intersectObjects(near,true).find(h=>h.object.visible)
 }
 const path=new T.Line3(previous,tip),shaft=new T.Line3(center,tip)
 const cup=cups.find(c=>!c.broken&&(!c.machine||c.machine.cup.visible)&&c.center.distanceToSquared(start)<2.1&&
 (path.closestPointToPoint(c.center,true,contactPt).distanceTo(c.center)<r+.056||bat&&shaft.closestPointToPoint(c.center,true,contactPt).distanceTo(c.center)<r+.05))
 if(hit||point||cup){
 attack.done=true;attack.stop=phase
 if(cup)shatter(cup)
 else if(hit)hitResult(hit,false)
 else{
 const pane=panes.find(o=>nearbyBox.setFromObject(o).distanceToPoint(point)<r+.045)
 const pc=hardware.casePanes.find(o=>o.pod.active&&o.userData.panel.distanceToPoint(point)<r+.002&&o.userData.normal.dot(normal)>.95)
 if(pc)fracturesFX.breakAt(pc.userData.panel.clampPoint(point,contactPt),pc.userData.normal,quality,.125,pc.userData.panel)
 else if(pane&&normal)fracturesFX.breakAt(nearbyBox.setFromObject(pane).clampPoint(point,contactPt),normal,quality)
 burst(point,bat?0xa68461:0xb0aaa2,6,.014,.97)
 if(normal)for(const a of splashes.slice(-6))a.v.addScaledVector(normal,.54)
 }
 foley(4,bat?.89:.68,bat?.9:1.22)
 }
 }
 drink.lastSwing={tip,item:drink.gear.item}
}
function useGear(){
 const held=drink.gear
 if(!held||drink.look||drink.reload||cooldown>0||attack?.id===4)return
 if(held.firearm&&held.ammo===0){
 pressed=false;cooldown=.22;foley(0,.64);say('弹匣已空 · R 换弹');return
 }
 const id=collection.indexOf(held),duration=[.846,.122,.32,.46,1.12][id]
 cooldown=duration
 attack=drink.attack={id,age:0,duration,held,done:false}
 if(held.firearm){attack.delay=held.pressure>.96?0:held.rifle?.033:.043;return}
 if(id===4){attack.delay=.79;foley(0,.42,1.13)}
}
// Predict with the same fixed steps, launch point and bounce response as live throws.
const throwStep=1/80, fuse=1.55, flightDir=new T.Vector3()
function launchGrenade(){
 const offset=new T.Vector3(.11,.012,-.49).applyQuaternion(cam.quaternion)
 const at=cam.position.clone().add(offset)
 const stop=nearTrace(cam.position,offset.clone().normalize(),offset.length()+.08)
 if(stop)at.copy(stop.point).addScaledVector(stop.normal,.078)
 const v=cam.getWorldDirection(new T.Vector3()).multiplyScalar(8.4)
 v.y+=2.95
 return {at,v,time:fuse,elapsed:0}
}
function stepGrenade(b,audible){
 const {v,at}=b
 b.time-=throwStep
 if(b.rest)return false
 v.y-=9.81*throwStep
 const speed=v.length()
 const hit=nearTrace(at,flightDir.copy(v).normalize(),speed*throwStep+.044)
 if(hit){
 const n=hit.normal
 if(n.dot(flightDir)>0)n.negate()
 at.copy(hit.point).addScaledVector(n,.048)
 if(audible&&speed>1.15)foley(5,Math.min(.29,speed*.042),1.62)
 v.reflect(n).multiplyScalar(.49)
 if(n.y>.78&&v.length()<.42)b.rest=true
 }else at.addScaledVector(v,throwStep)
 if(at.y<.04){at.y=.048;v.y=Math.abs(v.y)*.26;v.x*=.87;v.z*=.87}
 return !!hit
}
function throwPreview(){
 const guide=new T.Group(),dot=new T.Object3D(),white=new T.Color(0xfff7da),amber=new T.Color(0xffac43)
 const dots=new T.InstancedMesh(new T.SphereGeometry(1,8,6),new T.MeshBasicMaterial({toneMapped:false}),136)
 dots.frustumCulled=false;dots.instanceMatrix.setUsage(T.DynamicDrawUsage)
 const ring=new T.Mesh(new T.RingGeometry(.185,.222,48),new T.MeshBasicMaterial({color:0xffb34f,side:T.DoubleSide,toneMapped:false}))
 const halo=new T.Mesh(new T.RingGeometry(.222,.249,48),new T.MeshBasicMaterial({color:0x39240c,side:T.DoubleSide,transparent:true,opacity:.7}))
 ring.add(halo);ring.rotation.x=-Math.PI/2
 guide.name='Grenade trajectory';guide.add(dots,ring);fx.add(guide);guide.visible=false
 const eye=new T.Vector3(),rotation=new T.Quaternion()
 let third=false
 return ()=>{
 const active=attack?.id===4&&!attack.done&&attack.age>.06
 if(!active){
 const flight=bombs.at(-1)
 const path=flight?.trail
 guide.visible=!!path?.length&&!flight.rest
 if(!guide.visible)return
 ring.visible=false;eye.setScalar(Infinity)
 dots.count=path.length
 for(let k=0;k<path.length;k++){
 dot.position.copy(path[k])
 const size=k/path.length
 dot.scale.setScalar(Math.max(.003,dot.position.distanceTo((drink.camera||cam).position)*.004)*(.36+.64*size))
 dot.updateMatrix();dots.setMatrixAt(k,dot.matrix);dots.setColorAt(k,k<path.length*.55?amber:white)
 }
 dots.instanceMatrix.needsUpdate=dots.instanceColor.needsUpdate=true
 return
 }
 if(guide.visible&&eye.distanceToSquared(cam.position)<.000001&&rotation.angleTo(cam.quaternion)<.0003&&third===drink.third)return
 guide.visible=true;eye.copy(cam.position);rotation.copy(cam.quaternion);third=drink.third
 const b=launchGrenade()
 let count=0,bounced=false
 function bead(tint,size){
 dot.position.copy(b.at)
 dot.scale.setScalar(Math.max(.006,dot.position.distanceTo((drink.camera||cam).position)*size))
 dot.updateMatrix();dots.setMatrixAt(count,dot.matrix);dots.setColorAt(count++,tint)
 }
 for(let i=0;i<Math.round(fuse/throwStep);i++){
 const hit=stepGrenade(b,false)
 if(hit&&!bounced){bead(amber,.009);bounced=true}
 if(b.rest)break
 if(i%(bounced?4:third?2:1)===0)bead(bounced?amber:white,bounced?.0036:.004)
 }
 bead(amber,.008)
 dots.count=count;dots.instanceMatrix.needsUpdate=true;dots.instanceColor.needsUpdate=true
 ring.position.copy(b.at)
 const floor=nearTrace(b.at,new T.Vector3(0,-1,0),.52)
 ring.visible=!!floor
 if(floor)ring.position.y=floor.point.y+.012
 }
}
const showThrow=throwPreview()
function releaseGear(a){
 const id=a.id
 cam.getWorldDirection(forward)
 if(id===4){
 const shell=a.held.item.clone()
 const flight=launchGrenade()
 fx.add(shell);shell.position.copy(flight.at);shell.quaternion.copy(a.held.item.quaternion)
 shell.getObjectByName('pullRing').visible=false
 foley(3,.74,1.21)
 bombs.push({...flight,shell,at:shell.position,trail:[]})
 a.held.item.visible=false;return
 }
 const ranged=id===1||id===2
 if(ranged){
 const rifle=id===1
 a.held.ammo--;shotSound(rifle)
 flash.position.copy(ballistics.discharge(a.held.item,rifle));flash.intensity=rifle?1.48:.92
 const strength=1-.28*(drink.ads||0)
 drink.kick=Math.min(1.32,(drink.kick||0)*.59+strength)
 const lift=(rifle?.016:.028)*strength,side=(Math.random()-.43)*(rifle?.01:.016)*strength
 tilt+=lift;drift+=side;kickVelocity+=(rifle?.91:1.26)*strength;sideVelocity+=side*42
 // The current shot uses the pre-kick ray, then the sight rises immediately.
 const view=drink.camera||cam
 view.rotateX(lift);view.rotateY(side);view.updateMatrixWorld()
 }
 hitResult(trace(cam.position,forward,46),true)
}
function effects(dt){
 ballistics.update(dt);fracturesFX.update(dt);updateCups(dt)
 confirmTime=Math.max(0,confirmTime-dt)

 cooldown=Math.max(0,cooldown-dt)
 flash.intensity=Math.max(0,flash.intensity-dt*34)
 drink.reaction=Math.max(0,(drink.reaction||0)-dt)
 if(drink.reload||!drawer.hidden||!tour.hidden||!drink.gear||drink.action&&!seatReady()){pressed=pending=false}
 if(pending||pressed&&drink.gear===collection[1])useGear()
 pending=false
 if(attack?.id===4&&!attack.done&&(!drawer.hidden||!tour.hidden||document.querySelector('dialog[open]')))stow()
 if(attack){
 attack.age+=dt
 if(attack.id===4&&!attack.done){
 if(!attack.primed&&attack.age>=.31){attack.primed=true;foley(0,.95,1.46,-.3)}
 if(pressed)attack.age=Math.min(.49,attack.age)
 }
 if(!attack.swish&&(attack.id===0||attack.id===3)&&attack.age>=attack.duration*.22){
 attack.swish=true;foley(3,attack.id===0?.89:.65,attack.id===0?1.24:1.88)
 }
 if(!attack.done&&attack.held===drink.gear&&attack.age>=(attack.delay??Infinity)){
 attack.done=true;releaseGear(attack)
 }
 if(attack.age>=attack.duration||attack.held!==drink.gear){
 if(attack.id===4&&attack.held===drink.gear)stow()
 drink.attack=attack=null
 }
 }
 const weapon=drink.gear
 if(weapon?.firearm){
 const pull=attack?.held===weapon?attack:null
 const age=pull?pull.age-pull.delay:Infinity
 // Keep pressure in a held burst. The pistol resets between clicks.
 const hold=pull&&(age<.028||weapon.rifle&&pressed)
 const squeeze=hold?(age>=0?1:T.MathUtils.smoothstep(pull.age,0,pull.delay)):0
 const sustained=weapon.rifle&&pressed&&weapon.ammo>0&&weapon.pressure===1
 weapon.pressure=sustained?1:hold?squeeze:Math.max(0,weapon.pressure-dt*13)
 weapon.trigger.rotation.z=weapon.rifle?-.32*weapon.pressure:-.39*T.MathUtils.smoothstep(weapon.pressure,.21,1)
 const cycle=age>=0?T.MathUtils.smoothstep(age,0,.027)*(1-T.MathUtils.smoothstep(age,.041,.096)):0
 if(!weapon.rifle)pistolSlide.position.x=-.034*cycle
 weapon.carrier.position.x=(weapon.rifle?-.061:-.016)*cycle
 weapon.cycle=cycle
 }
 for(let i=bombs.length-1;i>=0;i--){
 const b=bombs[i],o=b.shell
 b.elapsed=(b.elapsed||0)+dt
 b.at??=o.position
 while(b.elapsed>=throwStep&&b.time>0){
 if(b.trail&&!b.rest){
 const pt=b.trail.length<32?new T.Vector3():b.trail.shift()
 b.trail.push(pt.copy(b.at))
 }
 stepGrenade(b,true)
 if(!b.rest)o.rotation.x+=throwStep*b.v.length()*2
 b.elapsed-=throwStep
 if(b.time<1e-8)b.time=0
 }
 if(b.time<=0){
 const q=o.position
 const distance=cam.position.distanceTo(q),right=new T.Vector3(1,0,0).applyQuaternion(cam.quaternion)
 const gain=Math.min(1,6/(distance+1))
 foley(6,1.15*gain,1,Math.max(-.8,Math.min(.8,q.clone().sub(cam.position).normalize().dot(right))))
 shake=.028*gain;shakeT=0
 const floor=nearTrace(q,new T.Vector3(0,-1,0),1.5)
 ballistics.explosion(q,floor)
 world?.shock(q)
 // Check line of sight independently, so a partition can shield nearby avatars.
 for(const actor of [drawRig.actor,...staff.team.map(m=>m.actor)]){
 const member=actor===drawRig.actor?null:staff.team.find(m=>m.actor===actor)
 if(!member&&!drink.hasLead)continue
 const base=member?.meeting?.at||member?.at||drink.conferenceSeat?.at||drawRig.at
 if(Math.hypot(base.x-q.x,base.z-q.z)>3.3)continue
 // Check several body heights, so a desk edge does not shield an exposed
 // head or legs. A solid partition still blocks every ray.
 let toward,d
 for(const height of [.93,.43,member?.phase==='work'?1.28:1.56]){
 const ray=new T.Vector3(base.x-q.x,height-q.y,base.z-q.z)
 const dist=ray.length()
 if(dist>3.3||nearTrace(q,ray.normalize(),Math.max(0,dist-.39)))continue
 toward=ray;d=dist;break
 }
 if(!toward)continue
 cast.set(q,toward)
 react({object:actor,point:q.clone().addScaledVector(toward,Math.max(0,d-.16))},member,false,true)
 }
 for(const cup of cups){
 const line=cup.center.clone().sub(q),radius=line.length()
 if(radius<1.92&&!nearTrace(q,line.normalize(),radius-.14))shatter(cup)
 }
 for(const {pod,userData:{panel,normal}} of hardware.casePanes){
 if(!pod.active)continue
 panel.clampPoint(q,contactPt)
 const line=q.clone().sub(contactPt),radius=line.length()
 if(radius>1.92||line.dot(normal)<=0||nearTrace(q,line.negate().normalize(),radius-.03))continue
 fracturesFX.breakAt(contactPt,normal,quality,.18,panel)
 }
 for(const pane of panes){
 nearbyBox.setFromObject(pane).clampPoint(q,contactPt)
 if(contactPt.distanceTo(q)>1.92)continue
 const n=new T.Vector3()
 if(pane.scale.x>pane.scale.z)n.z=Math.sign(q.z-pane.position.z)||1
 else n.x=Math.sign(q.x-pane.position.x)||1
 fracturesFX.breakAt(contactPt,n,quality,.57)
 }
 fx.remove(o);bombs.splice(i,1)
 }
 }
 for(let i=splashes.length-1;i>=0;i--){
 const a=splashes[i];a.life-=dt
 if(a.v){a.o.position.addScaledVector(a.v,dt);a.v.y-=dt*6.5;a.o.scale.multiplyScalar(Math.exp(-dt*4))}
 if(a.life<=0){a.o.removeFromParent();splashes.splice(i,1)}
 }
 if(shake>.00005){
 const camera=drink.camera||cam
 shakeT+=dt
 camera.rotateX(shake*Math.sin(71*shakeT));camera.rotateY(shake*.44*Math.cos(59*shakeT))
 camera.rotateZ(shake*.52*Math.sin(86*shakeT))
 camera.updateMatrixWorld()
 shake*=Math.exp(-dt*8.4)
 }
 updateReload(dt)
 reticle.hidden=!!drink.look||!!drink.reload||!drink.gear||!drawer.hidden||!tour.hidden||drink.scopeView&&drink.ads>.65
 if(!reticle.hidden&&drink.third&&drink.camera){
 const aim=cam.getWorldDirection(new T.Vector3()).multiplyScalar(4).add(cam.position)
 drink.camera.updateMatrixWorld();aim.project(drink.camera)
 reticle.style.left=50*(1+aim.x)+'%';reticle.style.top=50*(1-aim.y)+'%'
 }else reticle.style.left=reticle.style.top='50%'
 confirmation.hidden=!confirmTime||!drink.gear
 if(!confirmation.hidden){
 confirmation.style.opacity=Math.min(1,confirmTime*14)
 confirmation.style.left=reticle.style.left;confirmation.style.top=reticle.style.top
 }
}

let transit=null,last=0,travelSpeed=0
// Preview the actual, assigned workstation. Keep all changes provisional
// until Save, even if a project reassignment arrives while the panel is open.
const deskLens=new T.PerspectiveCamera(62,1,.045,100)
const staffNumber=id=>'#'+String(id+1).padStart(2,'0')
for(const style of deskStyles){
 const button=document.createElement('button')
 button.style.setProperty('--tone',style.tone);button.style.setProperty('--edge',style.line)
 button.append(document.createElement('i'),style.name)
 const detail=document.createElement('small');detail.textContent=style.detail;button.append(detail)
 button.onclick=()=>chooseDesk(style)
 $('#deskSamples').append(button)
}
function chooseDesk(style){
 const id=Number(staffChoice.value)
 deskDraft={id,style:style||savedDesk(id)}
 for(const [i,button] of [...$('#deskSamples').children].entries())button.setAttribute('aria-pressed',deskStyles[i]===deskDraft.style)
 $('#saveDesk').textContent=id<60?'保存给 '+staffNumber(id):'保存到空席 '+(id-59)
 refreshDesks()
}
function openDeskStyles(){
 if(uiActive()||transit||drink.attack||drink.reload)return
 keys.clear();pressed=drag=aimHeld=freeMouse=false;unlock()
 const distance=d=>Math.hypot(d.x-cam.position.x,d.z-cam.position.z)
 const d=target?.employee?.reserved||(target?.name==='Alex'?fixed:null)||target?.desk||caseDesk||desks.reduce((a,b)=>distance(a)<distance(b)?a:b)
 const deskId=d=>d.occupant?.profile.id??(d.real?14:d.index+60)
 staffChoice.replaceChildren(...desks.slice().sort((a,b)=>deskId(a)-deskId(b)).map(d=>
 new Option((d.occupant?staffNumber(deskId(d))+' '+d.occupant.name:d.real&&drink.hasLead?'#15 '+(drink.leadName||'Alex'):'空席 '+(d.index+1))+'　·　'+d.project,deskId(d))))
 staffChoice.value=deskId(d)
 chooseDesk()
 deskDialog.showModal()
}
staffChoice.onchange=()=>chooseDesk()
$('#styleDesk').onclick=openDeskStyles
$('#resetDesk').onclick=()=>chooseDesk(defaultDesk(deskDraft.id))
$('#cancelDesk').onclick=()=>deskDialog.close()
$('#saveDesk').onclick=()=>{
 const {id,style}=deskDraft
 if(style===defaultDesk(id))delete deskPrefs[id]
 else deskPrefs[id]=style.id
 try{localStorage.officeDeskStyles=JSON.stringify(deskPrefs)}catch{
 $('#deskCaption').textContent='本机未能保存，请检查浏览器存储权限'
 return
 }
 deskDialog.close()
}
deskDialog.onclose=()=>{
 deskDraft=null;refreshDesks();nextShadow=0
}
function previewDesk(){
 const d=desks.find(d=>(d.occupant?.profile.id??(d.real?14:60+d.index))===deskDraft.id)
 if(!d){deskDialog.close();return}
 const s=d.reverse?-1:1
 const bottom=deskDialog.offsetHeight+24,h=Math.max(1,innerHeight-bottom)
 const size=innerWidth+'/'+h
 if(deskDraft.rendered===size)return
 deskDraft.rendered=size
 const dist=Math.max(1.7,2.76*h/innerWidth)
 deskLens.position.set(d.x+s*dist*.29,1.32,d.z+s*dist)
 deskLens.lookAt(d.x,.742,d.z)
 deskLens.setViewOffset(innerWidth,h,0,0,innerWidth,innerHeight)
 deskLens.updateMatrixWorld()
 roomVisibility(deskLens)
 hardware.update(deskLens,0)
 const hidden=new Map()
 for(const o of [d.real?chair:d.chair,d.real?drawRig.actor:d.occupant?.actor,drink.avatar,drink.gear?.item,shoeShadows]){
 if(o){hidden.set(o,o.visible);o.visible=false}
 }
 try{
 renderer.shadowMap.needsUpdate=true
 updateSeats(deskLens)
 renderer.render(scene,deskLens)
 }finally{for(const [o,visible] of hidden)o.visible=visible}
}
// Deliver one result at a time. Walking is optional: reports remain available
// after seat changes, blocked routes, renewed work or leaving the room.
drink.liftDoors=liftDoors
drink.reportQueue=[]
let visit=null,nextVisit=0,exchange
function agentWaiting(id){return ['等待确认','出错'].includes(taskBoard.get(id)?.status)}
function visitors(ms){
 const queue=drink.reportQueue,eye=cam.position
 const inLift=Math.abs(eye.x-14.52)<1.28&&eye.z>2.4&&eye.z<4.95
 if(visit){
  const {id,m,anchor}=visit
  const ended=taskBoard.get(id)?.status!==visit.status
  const moved=inLift||(visit.knock?eye.x<14.5||eye.z>-14.3:Math.hypot(eye.x-anchor.x,eye.z-anchor.z)>2.1)
  const changed=m?m.live!==id||!m.visiting:taskBoard.lead()!==id
  if(meeting||ended||changed||moved||drink.reporter!==id||ms>visit.until){
   if(m&&m.live===id&&m.visiting)staff.dismiss(m)
   else if(!m&&drink.trip==='汇报')drawRig.recall()
   if(!ended&&drink.reporter===id&&(meeting||moved||changed||!visit.met)&&!queue.includes(id))queue.push(id)
   delete visit.actor.userData.knock
   drink.knocking=null;visit=null;drink.reporter=null;drink.arrival=false;nextVisit=ms+850
  }else{
   const at=m?.at||drawRig.at
   if(!visit.met&&(!visit.previous||at.distanceToSquared(visit.previous)>.09)){
    visit.previous=at.clone()
    visit.until=ms+60000
   }
   const near=Math.hypot(at.x-eye.x,at.z-eye.z)<1.92
   drink.arrival=(visit.knock||near)&&(m?m.phase==='break'&&!m.path.length:drawRig.reporting)
   if(drink.arrival&&!visit.met){
    visit.met=true;visit.until=agentWaiting(id)?Infinity:ms+20000
    if(visit.knock){
     visit.actor.userData.knock=ms
     visit.tap=0
    }
    say((m?.name||drink.leadName||'Alex')+(agentWaiting(id)?' 请求协助 · 按 E 查看':' 已到达 · 按 E 查收交付'))
   }
   if(visit.tap<3&&ms-visit.actor.userData.knock>=420+visit.tap*285){
    effectSound(450,.065,.15,122);visit.tap++
   }
  }
 }
 if(visit||exchange?.current||!queue.length||eye.x< -100||inLift||meeting||ms<nextVisit||drink.air||drink.crawl||drink.action&&!atDesk()||drink.gear)return
 nextVisit=ms+1200
 const knock=eye.x>14.52&&eye.z< -14.75
 // Other floors retain their place without blocking a visitor on this floor.
 for(let i=queue.length-1;i>=0;i--){
  const task=taskBoard.get(queue[i])
  if(!task||task.status!=='已完成'&&!agentWaiting(queue[i]))queue.splice(i,1)
 }
 const index=queue.findIndex(id=>!exchange?.has(id)&&(knock||!agentWaiting(id))&&(taskBoard.lead()===id||staff.team.some(m=>m.live===id)))
 if(index<0)return
 const [id]=queue.splice(index,1),task=taskBoard.get(id)
 const m=staff.team.find(m=>m.live===id)
 const ok=m?staff.report(m,eye,yaw,knock):drawRig.report(eye,yaw,knock)
 if(!ok){
  if(m?.use)drink.vacate(m)
  if(!m&&drawRig.away)drawRig.recall()
  // A blocked destination can clear as people move. Retry behind other visitors.
  if(!queue.includes(id))queue.push(id)
  return
 }
 drink.reporter=id
 drink.knocking=knock?id:null
 visit={id,m,actor:m?.actor||drawRig.actor,knock,status:task.status,anchor:eye.clone(),until:ms+60000}
}
// Pause only the 3D loop. Events, approvals and server workflows remain live.
let frameHandle,pausedAt=null
function syncRendering(){
 const paused=document.hidden||companyDialog.open&&!['cctv','phone','decor'].includes(companyDialog.dataset.page)
 if(paused===(pausedAt!==null))return
 const now=performance.now()
 if(paused){
  pausedAt=now;cancelAnimationFrame(frameHandle)
  if(document.hidden)releaseControls()
  return
 }
 if(visit)visit.until+=now-pausedAt
 pausedAt=null;last=now
 governor.reset();pacer.reset(now)
 frameHandle=requestAnimationFrame(frame)
}
function frame(ms){
 frameHandle=requestAnimationFrame(frame)
 const reading=!!document.querySelector('dialog[open]')||!drawer.hidden||!tour.hidden
 const playing=keys.size||pressed||pending||aimHeld||attack||drink.reload||drink.air||transit||exitShot
 if(!pacer.due(ms,frameMode,document.hasFocus(),playing,reading&&!transit&&!deskDialog.open))return
 if(autoQuality){
  const step=governor.sample(ms,quality,pacer.capped||!!transit||reading)
  if(step){
   $('#graphics').title=step.fps+' FPS · 点击切换自动或手动画质'
   if(step.level!==quality)setQuality(step.level)
  }
 }
 tickMeeting(ms)
 if((document.pointerLockElement===canvas||freeMouse)&&uiActive()){unlock();freeMouse=false;pressed=aimHeld=false}
 if(deskDialog.open){last=ms;previewDesk();return}
 if(transit){last=ms;transit(ms);return}
 if(projectDialog.open||$('#playback').open||$('#nativeGame').open){last=ms;return}
 const dt=Math.max(0,Math.min((ms-last)/1000,.05)),t=ms/1000;last=ms
 const a=keys.has('KeyD')-keys.has('KeyA'),b=keys.has('KeyS')-keys.has('KeyW')
 executive.slide=T.MathUtils.clamp((executive.slide||0)+dt*(executive.closed?1:-1)/1.72,0,1)
 executive.shadeGroup.scale.y=.045+.955*T.MathUtils.smootherstep(executive.slide,0,1)
 for(const slide of slides)slide.move(dt)
 const here=cam.position
 const bay=ledges.find(l=>!l.sofa&&Math.abs((here.x-l.x)*l.d+.71)<.31&&(here.z-l.z)*l.d>-.23&&(here.z-l.z)*l.d<1.49)
 const under=bay&&(here.z-bay.z)*bay.d<1.28
 const crouching=(keys.has('KeyC')||under&&drink.crawl>.3)&&!drink.action&&drink.jumpFrame==null
 const approach=(v,t,rate)=>v+T.MathUtils.clamp(t-v,-rate*dt,rate*dt)
 drink.crouch=approach(drink.crouch,crouching?1:0,2.8)
 drink.crawl=approach(drink.crawl,bay&&crouching&&!drink.air&&drink.crouch>.85?1:0,3.25)
 if(bay&&drink.crawl){
 const angle=bay.d>0?0:Math.PI
 yaw+=Math.atan2(Math.sin(angle-yaw),Math.cos(angle-yaw))*Math.min(1,dt*14)
 }
 const floor=supportAt(here.x,here.z,drink.air)
 if(drink.action)resetHeight()
 else if(drink.jumpFrame!=null&&drink.jumpFrame<15){
 drink.jumpFrame=Math.min(15,drink.jumpFrame+dt*67)
 if(drink.jumpFrame===15)drink.vy=drink.launch?3.25:4.84
 }else if(drink.vy||drink.air>floor){
 drink.vy-=11*dt
 drink.air=Math.max(floor,drink.air+dt*drink.vy)
 if(drink.jumpFrame!=null)drink.jumpFrame=Math.min(27,15+12*(1-drink.vy/4.84)*.5)
 if(drink.air<=floor){drink.vy=0;drink.jumpFrame=27}
 }else if(drink.jumpFrame!=null){
 drink.jumpFrame+=dt*39
 if(drink.jumpFrame>=37)drink.jumpFrame=null
 }
 if(!drink.action&&!oldAngle)cam.position.y=1.58-.56*drink.crouch-.57*drink.crawl+drink.air
 const sprint=!crouching&&(keys.has('ShiftLeft')||keys.has('ShiftRight'))
 // Keep the fast sprint and the jump approach. Normal travel is a brisk walk.
 const pace=crouching?drink.crawl?.87:1.58:sprint?7.6:drink.jumpFrame!=null?3.8:1.62
 travelSpeed=T.MathUtils.damp(travelSpeed,pace,sprint?6:12,dt)
 drink.running=!!(sprint&&(a||b)&&!drink.action)
 const v=dt*travelSpeed/Math.max(1,Math.hypot(a,b))
 const p=cam.position
 let mx=v*(a*Math.cos(yaw)+b*Math.sin(yaw)),mz=v*(b*Math.cos(yaw)-a*Math.sin(yaw))
 // A released key in mid-air should not bring the jump to an instant stop.
 // Keep the take-off direction in world space while the camera turns.
 if(drink.vy&&drink.jumpFrame!=null&&dt>0){
 if(a||b){drink.driftX=mx/dt;drink.driftZ=mz/dt}
 else{
 const decay=Math.exp(-8*dt)
 mx=drink.driftX*(1-decay)/8;mz=drink.driftZ*(1-decay)/8
 drink.driftX*=decay;drink.driftZ*=decay
 }
 }else drink.driftX=drink.driftZ=0
 const x=p.x+mx,z=p.z+mz
 const intent=Math.hypot(mx,mz)
 drink.passage=intent>.00001&&!drink.action&&!drink.air?{x:mx/intent,z:mz/intent,range:Math.min(3.45,1.37+travelSpeed*.325)}:null
 const oldX=p.x,oldZ=p.z
 const steps=Math.max(1,Math.ceil(Math.hypot(mx,mz)/.065)),dx=(x-p.x)/steps,dz=(z-p.z)/steps
 for(let k=0;k<steps;k++){
 if(free(p.x+dx,p.z))p.x+=dx
 const lowering=bay&&crouching&&drink.crawl<.97&&(p.z+dz-bay.z)*bay.d<1.235&&dz*bay.d<0
 if(!lowering&&free(p.x,p.z+dz))p.z+=dz
 }
 const movedX=p.x-oldX,movedZ=p.z-oldZ
 if(drink.crawl)drink.crawlCycle=(109+drink.crawlCycle+Math.hypot(movedX,movedZ)*75*(b>0?-1:1))%109
 drink.travel=drink.action?0:Math.hypot(movedX,movedZ)
 drink.lateral=movedX*Math.cos(yaw)-movedZ*Math.sin(yaw)
 drink.forward=-movedZ*Math.cos(yaw)-movedX*Math.sin(yaw)
 // Lower the hands near solid surfaces, before they would intersect the desk or wall.
 drink.obstructed=!armedSeat()&&!free(p.x-.31*Math.sin(yaw),p.z-.31*Math.cos(yaw))
 resolveUse()
 const message=updateAction(dt)
 const seatUse=atDesk()?drink.action:null
 const swivel=executive.seat
 swivel.position.z=seatUse?executive.chairZ+seatUse.slide*seatUse.sit:T.MathUtils.damp(swivel.position.z,executive.chairZ,9,dt)
 swivel.rotation.y=seatUse?yaw*T.MathUtils.smootherstep(seatUse.age,0,.47):
 T.MathUtils.damp(Math.atan2(Math.sin(swivel.rotation.y),Math.cos(swivel.rotation.y)),0,9,dt)
 if(seatUse){
 const f=(ms-(executive.tap??-1000))/156
 seatUse.tap=f>0&&f<1?Math.sin(f*Math.PI):0
 seatUse.desk.tap=seatUse.tap
 executive.kb.release()
 }
 cam.rotation.set(pitch,yaw,0,'YXZ')
 if(!drink.action&&!free(p.x,p.z)){
 for(let k=0;k<32;k++){
 const u=p.x+.19*Math.sin(k*1.9),v=p.z+.19*Math.cos(k*1.9)
 if(free(u,v)){p.x=u;p.z=v;break}
 }
 }

 const range=m=>Math.hypot(p.x-m.x,p.z-m.dock.z)
 exchange?.tick(dt,meeting||p.x< -100||!!exitShot||!!visit)
 visitors(ms)
 const machine=machines.filter(m=>range(m)<1.84&&p.z<3.93)
 .sort((a,b)=>Math.abs(p.x-a.x-.72*Math.sin(yaw))-Math.abs(p.x-b.x-.72*Math.sin(yaw)))[0]
 const deskX=desks.find(d=>d.pod.active&&Math.abs(d.x-p.x)<1.02&&Math.abs(p.z-d.z)<2.75&&(d.reverse?p.z<d.z-.29:p.z>d.z+.29))
 patrolDesk(deskX,ms)
 if(drink.kind)drink.held+=dt
 if(drink.elapsed>0&&(drink.elapsed+=dt)>1.86){say('喝完了 · '+drink.kind);drink.kind='';drink.elapsed=0}
 target=drink.kind?{name:drink.elapsed?'饮用中…':'喝下'+(drink.kind==='饮水'?'水':'咖啡')}:machine?{name:machine.vessel.broken?'更换杯子并启动'+machine.name+'机':machine.time?'正在出杯…':machine.ready?'拿起'+(machine.name==='饮水'?'水':'咖啡'):'启动'+machine.name+'机',machine}:p.z> -1.98&&Math.hypot(p.x,p.z+1.5)<2.86?{name:'Alex'}:deskX!=null?{name:zones[deskX.zone]}:null
 if(!drink.kind&&!machine)target=closest(p)||target
 if(!drink.kind&&!drink.action&&!target?.type&&!machine){
 const m=nearby(p)
 const leadAt=drink.conferenceSeat?.at||drawRig.at
 const dx=leadAt.x-p.x,dz=leadAt.z-p.z
 if(drink.hasLead&&Math.hypot(dx,dz)<1.9&&-(dx*Math.sin(yaw)+dz*Math.cos(yaw))>.74*Math.hypot(dx,dz))target={name:'Alex'}
 else if(m)target={employee:m,name:m.name+' · '+m.liveStatus+' · 对话　/　I 查验'}
 }
 // Pick the screen in desk-local coordinates. Looking at the employee keeps E for conversation.
 if(deskX&&!drink.action&&!drink.kind&&!machine&&!target?.type){
 const side=deskX.reverse?-1:1,forward=Math.cos(yaw)*side
 const depth=((p.z-deskX.z)*side+.196)/forward
 const across=p.x-deskX.x-Math.sin(yaw)*depth
 const height=p.y+Math.tan(pitch)*depth
 if((forward>.28&&Math.abs(across)<1.03&&height>.93&&height<1.38)||(!target?.employee&&target?.name!=='Alex'&&forward>.25)){
 const screenId=deskX.real?taskBoard?.lead():deskX.occupant?.live
 target={desk:deskX,screenId,name:(screenId?'放大屏幕 · ':'查验成果 · ')+deskX.project+' / '+deskX.provider}
 }else if(!target?.employee&&target?.name!=='Alex')target=null
 }
 caseDesk=null
 if(!drink.action&&!drink.kind&&!drink.gear&&!drink.air&&!drink.crouch&&!oldAngle&&!target?.type&&pitch>-.85){
 let best=3
 for(const d of desks){
 if(!d.pod.active)continue
 const side=d.reverse?-1:1,dx=p.x-d.x,dz=(p.z-d.z)*side
 if(dz<.42||dz>2.87||Math.abs(dx)>1.21||Math.cos(yaw)*side<.32)continue
 const distance=Math.hypot(dx-side*.73,dz)
 if(distance<best){best=distance;caseDesk=d}
 }
 }
 updateLocation(ms)
 if(drink.air||drink.crawl||drink.jumpFrame!=null)target=null
 if(drink.action)target={name:({executive:'管理所有 Agent',toilet:'起身',lift:'放回哑铃',run:'停止跑步',rest:'起身',wash:'关水',flush:'结束冲水',eat:'离座'})[drink.action.type]}
 $('#prompt').hidden=!drawer.hidden||!target||!tour.hidden||drink.action?.type==='run'
 if(target===rackSpot)target.name=drink.gear?'归还 '+drink.gear.name+'  ·  1–5 换取':'拿取 '+gearNames[chosen]+'  ·  1–5 选择'
 const facility=deviceOf(target)
 const occupying=facility?.occupant?.name||(leadOn(facility)?drink.leadName||'Alex':'')
 if(target)$('#prompt').lastChild.textContent='　'+(pendingUse?'正在让出位置…':occupying?'优先使用 · '+(target.machine?.name||target.name)+'　/　'+occupying+' 让位':target.name==='Alex'?(drink.hasLead?'与'+(drink.leadName||'陈致远 · Alex')+' 对话　/　I 查验':'打开工作台　/　I 查验'):target.name)
 $('#note').textContent=drink.action?message:attack?.primed&&!attack.done&&pressed?gearHint(attack.held):ms<until?msg:drink.crawl?'桌下低姿 · S 后退离开':bay&&!drink.air&&!drink.gear?'对准桌左侧空位 · C + W 钻入 · 空格 + W 跳上':drink.gear?gearHint(drink.gear):!meeting&&drawRig.away?(drink.leadName||'Alex')+'  /  '+drawRig.status:''
 if(caseDesk)$('#note').textContent='F　近看机箱'+($('#note').textContent?'　·　'+$('#note').textContent:'')
 if(drink.arrival&&drawer.hidden&&tour.hidden){
  $('#prompt').hidden=false
  $('#prompt').lastChild.textContent=agentWaiting(drink.reporter)?'　处理 '+(visit?.m?.name||drink.leadName||'Alex')+' 的求助':'　查收 '+(visit?.m?.name||drink.leadName||'Alex')+' 的工作汇报'
 }
 drink.inspect=keys.has('KeyH')&&!drink.third
 updateSight(dt)
 drink.camera=departureCamera()||(drink.stationView?caseCamera(dt):drink.scopeView?null:thirdView())
 drink.departureView=drink.camera===exitCam
 if(drink.departureView){
  $('#prompt').hidden=true;reticle.hidden=true
  $('#note').textContent='离职交接中　·　Esc 返回'
 }
 annex.tick(t,drink.camera||cam,quality,weatherLevel)
 traffic(t,drink.camera||cam,quality)
 roomVisibility(drink.camera||cam)
 hardware.update(drink.camera||cam,dt)
 if(ms>=nextShadow){
 renderer.shadowMap.needsUpdate=true;nextShadow=ms+[800,180,33][quality]
 }
 world?.tick(t,dt,drink.camera||cam,quality,drink.air||drink.action?0:Math.hypot(p.x-oldX,p.z-oldZ))
 recordPlayer.update(dt)
 updateFootShadows(drink.camera||cam)
 effects(dt)
 showThrow()
 drink.viewingSession=drawer.hidden?'':taskBoard?.selected()||''
 drawRig.render(renderer,cam,t,dt,!!(a||b),!!drink.viewingSession&&drink.viewingSession===taskBoard?.lead(),busy||['wait','error','report'].includes(drink.workPhase))
 badges.draw();reviews.afterFrame();building?.update(ms)
 window.officeFrame?.(ms)
}
const reviews=createReview()
let inspected=null,patrolStamp='',exitShot=null
const exitCam=new T.PerspectiveCamera(55,1,.05,170)
frame(0)
new MutationObserver(syncRendering).observe(companyDialog,{attributes:true,attributeFilter:['open','data-page']})
document.addEventListener('visibilitychange',syncRendering)
syncRendering()
let shown='',preview=null
// Three different surfaces: terminal, proof viewer, and the project archive.
function archiveScreen(records){
 const g=screen.map.image.getContext('2d')
 g.fillStyle='#15191d';g.fillRect(0,0,768,384)
 g.fillStyle='#232c33';g.fillRect(0,0,768,76)
 g.fillStyle='#edf3ef';g.font='700 31px Manrope,Microsoft YaHei';g.fillText(fixed.project,34,50,460)
 g.fillStyle='#a9caba';g.font='600 24px Manrope,Microsoft YaHei';g.fillText('成果  /  '+String(records.length).padStart(2,'0'),575,48)
 if(records.length){
 for(const [k,r] of records.slice(0,5).entries()){
 const y=119+k*55
 g.fillStyle=r.url?'#91d8c3':'#eac58c';g.fillRect(34,y-21,5,23)
 g.fillStyle='#dbe1e4';g.font='23px Manrope,Microsoft YaHei';g.fillText(r.name,61,y,493)
 g.fillStyle='#99a7b1';g.font='22px Consolas';g.fillText(localClock.format(new Date(r.stamp)),603,y)
 g.fillStyle='#303b41';g.fillRect(33,y+15,693,1)
 }
 }else{
 g.fillStyle='#9daeb5';g.font='600 23px Manrope';g.fillText('STUDIO   /   03',34,136)
 g.font='600 39px Manrope,Microsoft YaHei';g.fillStyle='#edf1ed';g.fillText('暂无归档',34,214)
 g.font='24px Microsoft YaHei';g.fillStyle='#b4c4ca';g.fillText('完成任务或按 I 导入截图和报告',34,289)
 }
 screen.map.needsUpdate=true
}
function wallpaper(g){
 const image=horizon.image,f=Math.max(1024/image.width,576/image.height)
 g.drawImage(image,(1024-image.width*f)/2,(576-image.height*f)/2,image.width*f,image.height*f)
 const shade=g.createLinearGradient(0,0,0,576)
 shade.addColorStop(0,'#08172336');shade.addColorStop(.48,'#111c2b22');shade.addColorStop(1,'#070e1bea')
 g.fillStyle=shade;g.fillRect(0,0,1024,576)
 g.fillStyle='white';g.font='600 92px Manrope';g.fillText(localClock.format(new Date()).slice(0,5),44,464)
 g.font='500 31px Manrope,Microsoft YaHei';g.fillText('Midtown   /   '+fixed.project,49,522,720)
 g.fillStyle='#c1eee3';g.font='600 26px Manrope';g.fillText('STANDBY',813,521)
}
setInterval(()=>{if(!document.hidden&&!state.log&&!state.image&&!state.source&&!state.answer)paintOutputs()},10000)
function paintOutputs(){
 const g=work.map.image.getContext('2d')
 g.fillStyle='#191918';g.fillRect(0,0,1024,576)
 g.fillStyle='#dfc999';g.font='600 28px Manrope, Microsoft YaHei'
 const feed=monitorText(state)
 const file=feed?{name:state.stream?'实时回复':state.display==='terminal'?'TERMINAL':'PATCH'}:state.image||state.source
 g.fillText(file?.name||(state.provider||'Codex')+'   ·   '+(state.answer?'最新回复':'任务输出'),34,49,954)
 if(state.image&&shown!==state.image.url){
 shown=state.image.url;preview=null
 const img=new Image()
 img.onload=()=>{if(img.getAttribute('src')===shown){preview=img;paintOutputs()}}
 img.src=shown
 }
 if(!state.image){shown='';preview=null}
 if(!file&&!state.answer&&!state.log&&!state.stream&&!state.messages?.length){wallpaper(g)}else if(preview&&!feed){
 const scale=Math.min(972/preview.width,482/preview.height)
 const w=preview.width*scale,h=preview.height*scale
 g.drawImage(preview,(1024-w)/2,320-h/2,w,h)
 }else{
 g.fillStyle='#edeae3';g.font='25px Consolas'
 const result=feed||state.source?.body||state.messages?.at(-1)?.text||state.answer||state.log||'等待任务'
 const rows=result.split('\n').flatMap(l=>l.match(/.{1,42}/gu)||[''])
 const lines=state.source?rows.slice(0,14):rows.slice(-14)
 lines.forEach((l,i)=>g.fillText(l,34,100+i*34,960))
 }
 const log=historyPanel.map.image.getContext('2d')
 log.fillStyle='#101f20';log.fillRect(0,0,896,504)
 log.fillStyle='#1c3133';log.fillRect(0,0,896,78)
 log.fillStyle='#d8e6de';log.font='600 27px Manrope';log.fillText('SESSION   /   '+(state.provider||'Codex').toUpperCase(),36,51,600)
 log.fillStyle=online?'#9be1c2':'#fabe90';log.font='600 24px Manrope,Microsoft YaHei'
 log.fillText(online?phaseName(state):'OFFLINE',717,51,140)
 log.fillStyle='#c4dccb';log.font='23px Consolas'
 const lines=((state.terminal||currentLog(state)||state.messages?.map(m=>(m.role==='user'?'你   ':state.provider+'   ')+(m.text||'〔图片〕')).join('\n')||state.log||'')+(state.stream?'\n'+state.stream:'')).split('\n').flatMap(row=>row.match(/.{1,56}/gu)||[''])
 if(state.log||state.stream||state.messages?.length)lines.slice(-12).forEach((line,i)=>log.fillText(line,36,119+32*i,827))
 else{
 log.fillStyle='#a3bfb9';log.font='26px Manrope';log.fillText('LOCAL WORKSPACE',36,151)
 log.fillStyle='#f0eee7';log.font='600 52px Manrope,Microsoft YaHei';log.fillText(fixed.project,36,226,816)
 log.fillStyle='#789a94';log.fillRect(36,273,819,2)
 log.fillStyle='#c4dccb';log.font='27px Microsoft YaHei';log.fillText('Tab    派发任务       I    查验成果',36,355)
 log.fillStyle='#92e2bf';log.font='33px Consolas';log.fillText('❯  _',36,440)
 }
 historyPanel.map.needsUpdate=true
 work.map.needsUpdate=true
}
// Keep Alex attached to an active home-project task regardless of which
// conversation the user is reading. Other jobs use regular movable seats.
$('#dismiss').onclick=()=>$('#viewer').close()
replan()
taskBoard=taskPanel(data=>{
 const last=state,connected=online
 online=data.online;drink.connected=online
 state=data.state
 // The fixed seat reuses one rig. Never carry a different employee's trip across floors.
 if(last.conversation!==state.conversation)drawRig.resetSeat()
 drink.hasLead=!!state.conversation
 drink.workPhase=state.behavior||'idle'
 for(const b of document.querySelectorAll('[data-trip]'))b.hidden=!drink.hasLead||!!meeting
 busy=state.busy??['工作中','停止中'].includes(state.status)
 if(data.local)applyActivity({local:data.local,agents:data.agents})
 updateExecutive()
 if(fixed.provider!==(state.provider||'Codex'))markDesk(fixed,null,state.project||localProject)
 $('#tally').textContent=online?data.count+' / '+data.total+' 工作中':'连接中断'
 $('#state').dataset.online=String(online)
 $('#attention').hidden=!online||!data.issues
 $('#attention').textContent=data.issues?data.issues+' 需关注':''
 for(const m of staff.team)if(m.live){
  const task=taskBoard.get(m.live)
  if(!task)continue
  m.behavior=task.behavior
  m.liveStatus=phaseName(task)
  syncConversationDesk(m,task)
 }
 if(meeting)tickMeeting(performance.now())
 reviews.sync(data.workspaces)
 toolsUI.refresh()
 managerUI.sync(data.snapshot)
 world?.sync()
 peopleUI?.sync()
 company?.sync()
 exchange?.collect(data.snapshot)
 if($('#welcome').open)window.dispatchEvent(new Event('office-sessions'))
 if(last.terminal!==state.terminal||last.patch!==state.patch||last.display!==state.display)return paintOutputs()
 if(connected!==online||last.id!==state.id||last.behavior!==state.behavior||last.stream!==state.stream||last.messages?.at(-1)?.text!==state.messages?.at(-1)?.text||last.status!==state.status||last.log!==state.log||last.revision!==state.revision||last.answer!==state.answer||last.image?.url!==state.image?.url)paintOutputs()
},id=>id===taskBoard?.lead()?drink.leadName||'Alex':staff.team.find(m=>m.live===id)?.name)
exchange=exchanges({board:taskBoard,staff,lead:drawRig,drink,camera:()=>drink.camera||cam,blocked})
const toolsUI=projectTools(taskBoard,{
 binding:reviews.binding,
 showSession(id){openPanel(true);taskBoard.select(id)},
 prepare(){keys.clear();unlock();freeMouse=drag=pressed=aimHeld=false},
 gather(ids,project){toggleMeeting(new Set(ids),project)}
})
const managerUI=management(taskBoard,toolsUI,{
 prepare(){keys.clear();unlock();freeMouse=drag=pressed=aimHeld=false},
 showSession(id){openPanel(true);taskBoard.select(id)},
 dismiss(id){
  drink.reportQueue=drink.reportQueue.filter(item=>item!==id)
  if(drink.reporter===id)drink.reporter=null
 },
 notify(id){if(!drink.reportQueue.includes(id))drink.reportQueue.push(id)}
})
// Inspect work without sending a turn or changing the worker's reported status.
const patrolScreen=panel(768,432,()=>{})
function visitWorker(id){
 if(meeting)return '请先结束会议再巡视。'
 const d=id===taskBoard.lead()?fixed:staff.team.find(m=>m.live===id)?.reserved
 if(!d?.pod.active)return '这名员工暂时没有工位。'
 const s=d.reverse?-1:1
 for(const back of [1.89,2.2,1.65,2.48])for(const dx of [.79,-.79,.93,-.93]){
  const x=d.x+dx*s,z=d.z+s*back
  if(!free(x,z,true))continue
  exitShot=null;openPanel(false);endAction();resetHeight();tour.hidden=true
  cam.position.set(x,1.58,z);yaw=Math.atan2(x-d.x,z-d.z);pitch=-.23
  return
 }
 return '工位旁没有可用的落脚点。'
}
function patrolDesk(d,ms){
 if(!d&&!drink.patrol)return
 const visible=d&&drawer.hidden&&tour.hidden&&!meeting&&!drink.action&&!drink.stationView&&!drink.scopeView&&!exitShot&&!document.querySelector('dialog[open]')
 const id=visible&&d&&(d.real?taskBoard?.lead():d.occupant?.live)
 const t=id&&taskBoard.get(id),hud=$('#patrol')
 if(inspected&&(drink.patrol!==id||inspected.screen!==d?.mainDisplay||!t||ms>inspected.until)){
  inspected.screen.material=inspected.original
  inspected=null
 }
 hud.hidden=!t
 if(!t){drink.patrol=null;patrolStamp='';return}
 if(drink.patrol!==id){
  drink.patrol=id
  const actor=d.real?drawRig.actor:d.occupant.actor
  actor.userData.patrolUntil=ms+1100
  const screen=d.mainDisplay
  inspected={screen,original:screen.material,until:ms+2550}
  screen.material=patrolScreen
 }
 const work=t.current||t.title||t.messages?.findLast(m=>m.role==='user')?.text||'等待任务'
 const latest=t.stream||t.answer||t.messages?.at(-1)?.text||t.log||''
 const name=(taskBoard.who(t)||t.provider)+'  /  '+t.project.name
 const status=[t.number?'#'+t.number:t.ref,t.provider,online?phaseName(t):'离线',t.usage?.total!=null?t.usage.total.toLocaleString()+' Token':''].filter(Boolean).join('   ·   ')
 const stamp=JSON.stringify([id,name,status,work.slice(0,160),latest.slice(-180)])
 if(stamp===patrolStamp)return
 patrolStamp=stamp
 $('#patrolName').textContent=name
 $('#patrolStatus').textContent=status
 $('#patrolWork').textContent=work.slice(0,160)
 $('#patrolKeys').textContent='Y  查看会话　  U  下一位　  K  绩效考核'
 if(!inspected)return
 const g=patrolScreen.map.image.getContext('2d')
 g.fillStyle='#192527';g.fillRect(0,0,768,432)
 g.fillStyle='#c3e7c1';g.font='bold 25px sans-serif';g.fillText(status,34,55,700)
 g.fillStyle='#fff';g.font='bold 33px sans-serif';g.fillText(name,34,115,700)
 g.font='26px sans-serif'
 g.fillText(work.slice(0,34),34,175,700)
 g.fillStyle='#adc6c9';g.fillRect(34,204,698,2)
 const lines=latest.slice(-135).match(/.{1,29}/gu)||[]
 lines.slice(-4).forEach((line,i)=>g.fillText(line,34,254+i*42,700))
 patrolScreen.map.needsUpdate=true
}
window.addEventListener('office-depart',({detail:id})=>{
 const member=staff.team.find(m=>m.live===id)
 if(!member&&taskBoard.lead()!==id)return
 if(!meeting)drawRig.depart(id,member)
})
function departureCamera(){
 if(!exitShot)return null
 const leaving=staff.exits.find(e=>e.id===exitShot.id)
 if(!leaving){
  if(exitShot.started||performance.now()>exitShot.timeout)exitShot=null
  return null
 }
 exitShot.started=true
 const p=leaving.body.position
 exitCam.aspect=cam.aspect;exitCam.updateProjectionMatrix()
 if(p.z>1.1&&Math.abs(p.x-14.5)<2)exitCam.position.set(13.72,1.57,.42)
 else{
  const a=leaving.body.rotation.y
  for(const off of [.8,-.8,1.5,-1.5,2.6,-2.6,0]){
   const x=p.x+Math.sin(a+off)*2.32,z=p.z+Math.cos(a+off)*2.32
   exitCam.position.set(x,2.15,z)
   if(free(x,z,true))break
  }
 }
 exitCam.lookAt(p.x,1.06,p.z)
 return exitCam
}
peopleUI=personnel(taskBoard,{
 prepare(){closeMenus();keys.clear();unlock();freeMouse=drag=pressed=aimHeld=false},
 show(id){openPanel(true);taskBoard.select(id)},
 visit:visitWorker,transfer(id){company.transfer(id)},
 follow(id){
  openPanel(false)
  if(!drink.action&&!meeting){
   exitShot={id,timeout:performance.now()+8000}
   say('离职交接中 · Esc 返回')
  }else say('已提交离职申请')
 }
})
world=officeWorld({
 scene,desks,chair,limits,board:taskBoard,screen:executive.dashboard,toolsUI,managerUI,say,
 prepare(){keys.clear();unlock();freeMouse=drag=pressed=aimHeld=false},
 meeting:()=>!!meeting,toggle:()=>toggleMeeting(),
 weather(level,cloud){weatherLevel=level;cloudLevel=cloud},
 audio(){audioStart();return {sound,noise}},
 people(){
  const people=staff.team.map(m=>({id:m.live,m,actor:m.actor,d:m.reserved,name:taskBoard.get(m.live)?.hireName||m.profile.name}))
  if(drink.hasLead&&taskBoard.lead())people.unshift({id:taskBoard.lead(),actor:drawRig.actor,d:fixed,name:state.hireName||'陈致远 · Alex'})
  else drink.leadName=''
  return people
 },
 rename({m,d},name){
  if(m){m.name=name;m.sessionView=null;syncConversationDesk(m,taskBoard.get(m.live))}
  else drink.leadName=name
  if(d&&(!m||m===d.occupant))markDesk(d,m,{key:d.projectKey,name:d.project})
 }
})
const currentSeats=()=>[
 ...(drink.hasLead?[{id:taskBoard.lead(),actor:drawRig.actor,d:fixed}]:[]),
 ...staff.team.map(m=>({id:m.live,actor:m.actor,d:m.reserved,m}))]
building=premises({scene,renderer,staff,cam,box,oval,oakFloor,roomPaint,wall,bounce,ceilingLights,limits,free,
 board:taskBoard,doors:liftDoors,seats:currentSeats,
 checkTrip:()=>!meeting&&!drink.action&&!drink.air&&!drink.crawl&&!drink.stationView,
 enter(){
  openPanel(false);endAction();keys.clear();resetHeight()
  cam.position.set(14.52,1.58,3.89);yaw=0;pitch=-.055
 },
 updateSigns(f){
  for(const [i,o] of floorSigns.entries())if(i!==1)replacePanel(o.material,printSign(i===0?'▲  '+f.num:f.num+' F',.36,.213))
  $('#coFloor').textContent=f.num+'F · '+f.name
  $('#coFloor').hidden=!f.key
  $('#openProjects').dataset.key=f.key
 }
})
window.addEventListener('office-session',e=>{
 const t=taskBoard.get(e.detail)
 if(!t)return say('会话已离线')
 openPanel(true);taskBoard.select(t.id)
})
window.addEventListener('project-trip',e=>{
 if(!drawer.hidden)openPanel(false)
 const floor=building.floors([...taskBoard.projects(),...taskBoard.all().map(t=>t.project)]).find(f=>f.key===e.detail)
 if(floor&&floor.key!==building.floor())try{building.travel(floor)}catch(err){say(err.message)}
})
company=director(taskBoard,{...building,say,seats:currentSeats,
 destinations:destinations.map(([name],i)=>({name,go:()=>routeButtons[32+i].click()})),
 request(id){
  if(drink.reporter===id&&visit?.status===taskBoard.get(id)?.status)return
  drink.reportQueue=[id,...drink.reportQueue.filter(x=>x!==id)]
 },
 style({actor,d},t,mood,chief){
  Object.assign(actor.userData,{morale:mood,chief})
  const name=taskBoard.who(t)||t.hireName||t.provider
  if(chief)building.dashboard(t,name)
  if(d&&d.chief!==(chief?name:'')){
   d.chief=chief?name:''
   replacePanel(d.nameplate,printSign(chief?'主管 · '+name:name,.279,.084,true))
  }
 },
 prepare(){closeMenus();keys.clear();unlock();freeMouse=drag=pressed=aimHeld=false},
 show(id){openPanel(true);taskBoard.select(id)},recruit:peopleUI.recruit,
 binding:reviews.binding,play:reviews.play,pin:reviews.pin})
window.dispatchEvent(new CustomEvent('office-ready',{detail:{all:taskBoard.all,open(fresh){if(fresh)taskBoard.select();openPanel(true)}}}))
// A dossier is scoped to a project identity, never a seat number.
function createReview(){
 const dialog=$('#review'),playback=$('#playback'),wallSelection=new Map(),pins=new Map()
 function pin(i,id,address){
  if(id){
   const t=taskBoard.get(id)
   if(!t)throw Error('会话已离线')
   if(address&&address!==binding(t.project.key)){
    const u=new URL(address)
    if(u.protocol!=='http:'||!['localhost','127.0.0.1'].includes(u.hostname)||u.username||u.password||u.origin===location.origin)throw Error('只支持其他端口的本机 HTTP 服务。')
    localStorage.setItem('play:'+t.project.key,u.href)
   }
   pins.set(i,id)
  }else pins.delete(i)
  walls3D[i].token='';walls()
 }
 let current,member,zone,position=0,items=[],archives=[],reports=new Map(),revision=new Map(),waiting=null
 let playbackURL,db
 const message=text=>$('#reviewMessage').textContent=text
 let buildsByKey=new Map(),signature='',reading
 function discover(){
  if(reading)return reading
  reading=fetch('/build',{cache:'no-store',signal:AbortSignal.timeout(3500)}).then(async response=>{
   if(!response.ok)throw Error()
   const {games}=await response.json(),next=JSON.stringify(games)
   if(signature!==next){
    buildsByKey=new Map(games.map(g=>[g.key,g]))
    signature=next;walls()
    if(dialog.open){projectOptions();refresh()}
   }
   return true
  }).catch(()=>false).finally(()=>{reading=null})
  return reading
 }
 setInterval(()=>{if(!document.hidden)discover()},4500);queueMicrotask(discover)
 function binding(key){return manual(key)||buildsByKey.get(key)?.url}
 function playable(key){return !!(buildsByKey.get(key)?.native||binding(key))}
 function manual(key){
 try{
 const saved=localStorage.getItem('play:'+key)
 if(!saved)return
 const u=new URL(saved)
 if(u.protocol==='http:'&&['localhost','127.0.0.1'].includes(u.hostname)&&!u.username&&!u.password&&u.origin!==location.origin)return u.href
 }catch{}
 }
 function catalog(key){
 return [...archives.filter(x=>x.key===key),...(reports.get(key)||[])].sort((a,b)=>b.stamp-a.stamp)
 }
 // Keep pinned results and explicit choices. A finished project still gets a
 // wall when its last agent has left, even if it never had a desk here.
 function gameProjects(){
  return new Map([...buildsByKey.values(),...projectList(),...(taskBoard?.all()||[]).map(t=>t.project)].map(p=>[p.key,p]))
 }
 function projectOptions(){
  $('#reviewProjects').replaceChildren(...[...gameProjects().values()].map(x=>new Option(x.native?x.title+' · '+x.name+' (EXE)':x.name,x.key)))
  $('#reviewProjects').value=current.key
 }
 function nativeFor(key){
  const item=buildsByKey.get(key)
  if(item?.native)return item
  if(!binding(key))return [...buildsByKey.values()].find(g=>g.native&&g.projectKey===key)
 }
 function assignments(){
  const projects=gameProjects()
  const slots=demo.map((_,i)=>taskBoard?.get(pins.get(i))?.project||projects.get(wallSelection.get(i)))
  const remaining=[...projects.values()].filter(p=>playable(p.key)&&!slots.some(s=>s?.key===p.key))
  const vacant=i=>!slots[i]&&!groups.some(g=>g.zone===i&&(g.lead||g.members.length))
  for(const p of remaining){
   const g=groups.find(g=>g.project.key===(p.projectKey||p.key)&&!slots[g.zone])
   if(g)slots[g.zone]=p
  }
  for(const p of remaining){
   if(slots.some(s=>s?.key===p.key))continue
   const free=slots.findIndex((_,i)=>vacant(i))
   const i=free<0?slots.findIndex(s=>!s):free
   if(i<0)break
   slots[i]=p
  }
  return slots.map((p,i)=>{
   const list=groups.filter(g=>g.zone===i&&!binding(g.project.key))
   return p||(list.find(g=>g.lead)||list[0])?.project||demo[i]
  })
 }
 function wallProject(i){return assignments()[i]}
 const covers=new Map()
 function updateScreens(){
 // Decode only a shared thumbnail per active project. Desks change owners at runtime.
 const active=new Set(desks.map(d=>d.projectKey))
 for(const key of covers.keys())if(!active.has(key))covers.delete(key)
 for(const key of active){
 const photo=catalog(key).find(r=>r.url)
 if(covers.get(key)?.url===photo?.url)continue
 if(!photo){covers.delete(key);continue}
 const entry={url:photo.url,name:photo.name}
 covers.set(key,entry)
 const img=new Image()
 img.onload=()=>{
 if(covers.get(key)!==entry)return
 const image=document.createElement('canvas'),f=Math.min(1,512/img.width,288/img.height)
 image.width=Math.max(1,Math.round(img.width*f));image.height=Math.max(1,Math.round(img.height*f))
 image.getContext('2d').drawImage(img,0,0,image.width,image.height)
 entry.image=image
 updateScreens()
 }
 img.src=photo.url
 }
 for(const d of desks){
 if(d.real)continue
 const entry=covers.get(d.projectKey),cover=entry?.image?entry:null
 if(d.cover===cover)continue
 d.cover=cover
 if(d.occupant?.lit)d.paint(d.occupant.task)
 }
 }
 function walls(){
 updateScreens()
 archiveScreen(catalog(fixed.projectKey))
 if(!state.log&&!state.image&&!state.source&&!state.answer)paintOutputs()
 const buttons=routeButtons,layout=assignments()
 for(const w of walls3D){
 const i=w.studio,p=layout[i],linked=playable(p.key),build=buildsByKey.get(p.key)
 const pinned=taskBoard?.get(pins.get(i))
 const photo=pinned?(pinned.image||pinned.delivery?.image||pinned.messages?.findLast(m=>m.image)?.image):catalog(p.key).find(r=>r.url)
 const exported=!!build?.url&&binding(p.key)===build.url
 const name=(exported||build?.native)&&build.title&&build.title!==p.name?build.title+' · '+p.name:p.name
 const token=JSON.stringify([zones[i],p.key,name,pinned?.id,pinned?.answer,pinned?.current,photo?.url,linked,build?.ticket,build?.poster,exported&&build.stamp,exported&&build.cover])
 if(w.token===token)continue
 w.token=token
 const sample=p.key.startsWith('sim:'),label=build?.native?'启动游戏 · EXE':linked?'进入试玩':pinned?'查看交付':sample?'飞行试玩 · 示例':'设置试玩'
 w.name=name+' · '+label+'   /   I 查验'
 buttons[24+i].textContent=(linked?'游戏墙 · ':pinned?'成果墙 · ':'')+name+(linked||pinned?'':sample?' · 试玩示例':' · 设置试玩')
 replacePanel(w.title,signPanel(name,'0'+(i+1),1536,144))
 function paint(img){
 if(w.token!==token)return
 const g=w.mat.map.image.getContext('2d')
 if(img){
 g.fillStyle='#11161b';g.fillRect(0,0,1024,576)
 const scale=Math.min(1024/img.width,510/img.height)
 g.drawImage(img,(1024-img.width*scale)/2,(510-img.height*scale)/2,img.width*scale,img.height*scale)
 }else if(pinned){
 g.fillStyle='#14282a';g.fillRect(0,0,1024,576)
 g.fillStyle='#b3cfb7';g.font='bold 30px Manrope';g.fillText(pinned.provider+'  /  '+p.name,52,85,914)
 g.fillStyle='#fff';g.font='28px Manrope, Microsoft YaHei'
 const lines=(pinned.answer||pinned.current||pinned.title||'等待交付').match(/.{1,31}/gu)||[]
 lines.slice(0,7).forEach((line,j)=>g.fillText(line,52,165+46*j,916))
 }else if(!linked&&sample){
 renderBuild(g,i,0,0,0,false)
 }else{
 const grad=g.createLinearGradient(0,20,940,460)
 grad.addColorStop(0,'#0e1921');grad.addColorStop(1,'#246d69');g.fillStyle=grad;g.fillRect(0,0,1024,576)
 g.fillStyle='#b0ebdb';g.font='600 23px Manrope';g.fillText(build?.native?'WINDOWS    /    EXE     ·     '+build.version:exported?'LIVE BUILD    /    '+new Date(build.stamp).toLocaleTimeString():linked?'PLAYTEST     /     0'+(i+1):'I    /    绑定游戏或导出 play/index.html',62,102)
 g.fillStyle='white';g.font='700 86px Manrope, Microsoft YaHei';g.fillText(name,58,304,915)
 }
 g.fillStyle='#0e151bf5';g.fillRect(0,507,1024,69)
 g.fillStyle='#e1f7ef';g.font='600 24px Manrope, Microsoft YaHei'
 g.fillText('E    '+label+'      /      I    查验成果',30,551)
 g.textAlign='right';g.fillText(p.name,992,551,480);g.textAlign='left'
 w.mat.map.needsUpdate=true
 }
 paint()
 const poster=build?.native&&build.poster?'/native-cover/'+build.ticket:!pinned&&exported&&build.cover&&build.cover>=build.stamp?'/build-cover/'+p.key:photo?.url
 if(poster){const img=new Image();img.onload=()=>paint(img);img.src=poster}
 }
 }
 function show(){
 const r=items[position],img=$('#reportImage')
 $('#verifyReport').hidden=!r
 $('#verifyReport').textContent=r&&verified(r)?'✓ 已验收 · 撤回':'标记验收'
 $('#verifyReport').classList.toggle('accent',!!r&&verified(r))
 $('#prevReport').disabled=$('#nextReport').disabled=items.length<2
 $('#reportCount').textContent=(items.length?position+1:0)+' / '+items.length
 $('#fileTitle').textContent=r?.name||'项目档案'
 $('#reportTime').textContent=r?[r.kind,new Date(r.stamp).toLocaleString()].join('  ·  '):''
 $('#forgetReport').hidden=!r?.key
 $('#imageArea').hidden=img.hidden=!r?.url
 if((img.getAttribute('src')||'')!==(r?.url||'')){
 if(r?.url)img.src=r.url
 else img.removeAttribute('src')
 resetZoom()
 }
 $('#reportBody').hidden=!!r?.url
 $('#reportBody').textContent=r?.body??(current.name+'\n\n暂无归档成果。\n\n'+(current.key===localProject.key?'本项目的图片、文本和各会话回复会自动列在这里。\n\n':'')+'可以截取办公室现场，或导入这个项目的截图和文字报告。')
 }
 function refresh(reset=false){
 const old=items[position]
 items=catalog(current.key)
 position=reset?0:Math.max(0,items.findIndex(r=>r.id===old?.id&&r.key===old?.key&&r.stamp===old?.stamp))
 const local=current.key===fixed.projectKey
 $('#reviewTitle').textContent=current.name
 $('#reviewName').textContent=member?.name||(local&&drink.hasLead?drink.leadName||'陈致远 · Alex':current.name)
 const seats=desks.filter(d=>d.projectKey===current.key&&(d.occupant||d.real&&drink.hasLead))
 $('#reviewLabel').textContent=member?member.provider+'   /   '+member.profile.field:local?(state.provider||'Codex').toUpperCase()+'   /   LOCAL':'STUDIO  0'+(zone+1)+'   /   PROJECT'
 $('#reviewStatus').textContent=member?(member.live?(member.linked?'工作会话 · 可控制':'本机任务 · 只读'):'空席')+'\n'+(member.activity||states[member.phase])+'\n'+(member.live?'':(member.task||'').slice(0,200)):local?(state.provider||'Codex')+' · '+(state.status||'连接中'):seats.length+' 个席位　'+seats.filter(d=>d.occupant?.lit).length+' 人在岗'
 $('#privacy').textContent=local?'自动记录最近 24 项，服务重启后清空。文本显示前 6000 字。':'项目共享档案。按 Tab 查看各会话的消息和图片。'
 $('#talkReport').hidden=!member&&!local
 $('#talkReport').textContent=member?.live?'打开会话':'对话与派单'
 const address=manual(current.key),entry=buildsByKey.get(current.key)?.entry
 const external=!buildsByKey.has(current.key)&&taskBoard.all().some(t=>t.project.key===current.key&&!t.managed)
 $('#linkBuild').hidden=!external
 $('#buildSource').textContent=address?'已绑定 · '+new URL(address).host:entry?'自动发现 · '+entry:external?'读取此项目的 play、dist 和 build 目录。本次办公室服务关闭后断开。':'暂无游戏。请让 Agent 把网页或 Windows 游戏导出到 play 文件夹，或绑定本机地址。'
 const native=nativeFor(current.key)
 $('#binding').hidden=!!current.native
 if(native)$('#buildSource').textContent=native.title+' · '+(native.entry||native.version)
 $('#playReport').textContent=native?'启动游戏':address||entry?'进入试玩':'设置试玩'
 show()
 }
 function open(p,m,i){
 keys.clear();drag=pressed=false
 current=p;member=m;zone=i
 discover()
 projectOptions()
 $('#buildURL').value=manual(p.key)||''
 $('#binding').open=false;message('')
 refresh(true)
 if(!dialog.open)dialog.showModal()
 resetZoom();$('#leaveReview').focus()
 }
 function inspect(d){
 if(d)return open({name:d.project,key:d.projectKey},d.occupant,d.zone)
 if(target?.type==='project')return open(wallProject(target.studio),null,target.studio)
 const m=target?.employee
 if(m?.live)return open(m.project,m,m.reserved.zone)
 open({name:fixed.project,key:fixed.projectKey},null,2)
 }
 $('#reviewProjects').onchange=e=>{
 const p=gameProjects().get(e.target.value)
 if(!p)return
 open(p,null,zone)
 }
 $('#inspect').onclick=()=>{tour.hidden=true;inspect(target?.desk)}
 $('#inspectAlex').onclick=()=>{
 const p=taskBoard.project()||localProject
 open(p,null,groups.find(g=>g.project.key===p.key)?.zone??2)
 }
 $('#leaveReview').onclick=()=>dialog.close()
 $('#talkReport').onclick=()=>{
 closeCase();dialog.close()
 if(member){openPanel(false);converse(member)}
 else openPanel(true)
 }
 function step(by){
 if(items.length<2)return
 position=(position+by+items.length)%items.length;show()
 }
 $('#nextReport').onclick=()=>step(1)
 $('#prevReport').onclick=()=>step(-1)
 // Zoom around a point in the fitted image, clamping pan independently on each axis.
 const area=$('#imageArea'),photo=$('#reportImage')
 let scale=1,offsetX=0,offsetY=0,pointer=null
 function applyZoom(){
 const w=area.clientWidth,h=area.clientHeight
 const f=Math.min(w/(photo.naturalWidth||1),h/(photo.naturalHeight||1))
 const limitX=Math.max(0,(photo.naturalWidth*f*scale-w)/2)
 const limitY=Math.max(0,(photo.naturalHeight*f*scale-h)/2)
 offsetX=T.MathUtils.clamp(offsetX,-limitX,limitX)
 offsetY=T.MathUtils.clamp(offsetY,-limitY,limitY)
 photo.style.transform='translate('+offsetX+'px,'+offsetY+'px) scale('+scale+')'
 photo.classList.toggle('zoom',scale>1)
 $('#zoomReset').textContent=Math.round(scale*100)+'%'
 $('#zoomOut').disabled=scale<=1
 $('#zoomIn').disabled=scale>=8
 }
 function resetZoom(){scale=1;offsetX=offsetY=0;pointer=null;applyZoom()}
 function zoom(to,e){
 const next=T.MathUtils.clamp(to,1,8)
 const rect=area.getBoundingClientRect()
 const x=e?e.clientX-rect.left-rect.width/2:0,y=e?e.clientY-rect.top-rect.height/2:0
 offsetX=x+(offsetX-x)*next/scale
 offsetY=y+(offsetY-y)*next/scale
 scale=next;applyZoom()
 }
 photo.onload=applyZoom
 new ResizeObserver(applyZoom).observe(area)
 area.addEventListener('wheel',e=>{
 e.preventDefault()
 zoom(scale*(e.deltaY<0?1.25:.8),e)
 },{passive:false})
 $('#zoomOut').onclick=()=>zoom(scale/1.5)
 $('#zoomIn').onclick=()=>zoom(scale*1.5)
 $('#zoomReset').onclick=resetZoom
 photo.onpointerdown=e=>{
 if(e.button!==0)return
 photo.setPointerCapture(e.pointerId)
 pointer={id:e.pointerId,x:e.clientX,y:e.clientY,left:offsetX,top:offsetY,drag:false}
 }
 photo.onpointermove=e=>{
 if(!pointer||pointer.id!==e.pointerId)return
 const dx=e.clientX-pointer.x,dy=e.clientY-pointer.y
 if(Math.hypot(dx,dy)>4)pointer.drag=true
 if(pointer.drag){offsetX=pointer.left+dx;offsetY=pointer.top+dy;applyZoom()}
 }
 photo.onpointerup=e=>{
 if(pointer?.id!==e.pointerId)return
 if(!pointer.drag)zoom(scale===1?2.5:1,e)
 pointer=null
 }
 photo.onlostpointercapture=photo.onpointercancel=()=>{pointer=null}
 
 function keydown(e){
 e.stopPropagation()
 if(e.target.matches('input,select')||e.isComposing||e.ctrlKey||e.metaKey)return
 if(e.code==='KeyE'&&!e.repeat)dialog.close()
 if(['ArrowRight','KeyD'].includes(e.code))step(1)
 if(['ArrowLeft','KeyA'].includes(e.code))step(-1)
 }
 $('#linkBuild').onclick=async ()=>{
  const key=current.key,button=$('#linkBuild')
  button.disabled=true
  try{
   const result=await fetch('/build-link',{method:'POST',headers:{'Content-Type':'text/plain'},body:key})
   if(!result.ok)throw Error()
   await reading
   if(!await discover())throw Error()
   if(current.key===key)message(binding(key)||nativeFor(key)?'已找到游戏，可以进入试玩。':'项目已连接，等待 Agent 输出游戏。')
  }catch{if(current.key===key)message('会话已离线或没有本地目录，请绑定本机地址。')}
  finally{button.disabled=false}
 }
 $('#saveBuild').onclick=()=>{
 const text=$('#buildURL').value.trim(),key='play:'+current.key
 try{
 if(text){
 const u=new URL(text)
 if(!['localhost','127.0.0.1'].includes(u.hostname)||u.protocol!=='http:'||u.username||u.password||u.origin===location.origin)throw Error()
 localStorage.setItem(key,u.href);pins.delete(zone);wallSelection.set(zone,current.key)
 }else{localStorage.removeItem(key);wallSelection.delete(zone)}
 }catch{return message('请输入其他本机服务的 http://localhost 或 http://127.0.0.1 地址。')}
 $('#binding').open=false;$('#leaveReview').focus();message(text?'已绑定到项目墙':'已解除绑定')
 refresh();walls()
 }
 let entering=false
 async function play(i,selected){
 if(entering||playback.open)return
 const previous=selected||wallProject(i),wasGame=playable(previous.key),fromReview=dialog.open
 entering=true
 keys.clear();unlock();freeMouse=drag=pressed=aimHeld=pending=false
 const ok=await discover()
 entering=false
 if(fromReview&&(!dialog.open||current.key!==previous.key))return
 if(!fromReview&&document.querySelector('dialog[open]'))return
 if(!ok&&!manual(previous.key))return say('游戏墙连接失败，请检查办公室服务后重试')
 const p=selected||(!wasGame?wallProject(i):previous)
 const url=binding(p.key),wall=walls3D[i],frame=$('#playback iframe')
 const native=nativeFor(p.key)
 if(previous.native&&!native)return say('该版本已下线，等待新构建通过校验')
 if(!url&&!native&&(selected||!taskBoard.get(pins.get(i))&&!p.key.startsWith('sim:'))){
  if(!dialog.open)open(p,null,i)
  $('#binding').open=true;$('#buildURL').focus()
  return
 }
 if(selected&&(url||native)&&!pins.has(i)){
  const key=native?.key||p.key
  for(const [slot,assigned] of wallSelection)if(assigned===key)wallSelection.delete(slot)
  wallSelection.set(i,key);walls()
 }
 const launch=()=>{
  transit=null
  if(native)return playNative(native)
  if(!url&&taskBoard.get(pins.get(i))){openPanel(true);taskBoard.select(pins.get(i));return}
  if(!url)return playBuild(i)
  playbackURL=url
  showTitle(p.key,p.name,url)
  frame.onload=()=>{if(playback.open){frame.focus();frame.contentWindow.focus()}}
  frame.dataset.project=p.key;frame.src=url;playback.showModal();frame.focus()
 }
 if(dialog.open){dialog.close();return launch()}
 if(!wall||matchMedia('(prefers-reduced-motion: reduce)').matches)return launch()
 const view=(drink.camera||cam).clone(),start=view.position.clone(),rot=view.quaternion.clone()
 const end=new T.Vector3(wall.x,1.353,wall.z+.39),facing=new T.Quaternion(),begin=performance.now()
 transit=ms=>{
  const u=T.MathUtils.smootherstep(ms-begin,0,510)
  view.position.lerpVectors(start,end,u);view.quaternion.slerpQuaternions(rot,facing,u)
  view.fov=T.MathUtils.lerp(cam.fov,60,u);view.updateProjectionMatrix()
  renderer.render(scene,view)
  if(u===1)launch()
 }
 }
 const nativeDialog=$('#nativeGame')
 let nativeVisit=0
 $('#leaveNative').onclick=()=>nativeDialog.close()
 nativeDialog.onclose=()=>{nativeVisit++;$('#confirmNative').onclick=null;keys.clear();canvas.focus()}
 async function playNative(game){
  const visit=++nativeVisit,status=$('#nativeState')
  $('#nativeTitle').textContent=game.title
  const confirm=$('#confirmNative'),source=$('#nativeSource')
  source.hidden=confirm.hidden=!game.entry
  nativeDialog.showModal()
  if(game.entry){
   source.textContent=game.name+'\n'+game.entry
   status.textContent='此程序将以你的 Windows 账户运行，可以读写本机文件。请确认来源可信。'
   $('#leaveNative').focus()
   confirm.onclick=event=>{
    if(!event.isTrusted||visit!==nativeVisit||!nativeDialog.open)return
    confirm.onclick=null;confirm.hidden=true
    launchNative(game,visit,status)
   }
   return
  }
  await launchNative(game,visit,status)
 }
 async function launchNative(game,visit,status){
  status.textContent='正在检查游戏文件，完成后会打开独立窗口。'
  try{
   const response=await fetch('/native-play',{method:'POST',headers:{'Content-Type':'text/plain'},body:game.ticket})
   if(!response.ok){
    status.textContent=response.status===409?'已有游戏正在运行。':'构建已更换或不可用，请返回游戏墙重试。'
    return
   }
   let run=await response.json()
   const id=run.id
   while(nativeDialog.open&&visit===nativeVisit){
    if(run.id!==id||run.phase==='done'){
     nativeDialog.close();say('已退出游戏，欢迎回来');return
    }
    if(run.phase==='failed'){
     status.textContent='游戏未正常启动或退出。请检查项目构建、占用情况和启动日志。'
     return
    }
    if(run.phase==='running')status.textContent='游戏在独立窗口运行。关闭游戏会自动返回。现在返回也不会关闭游戏。'
    await new Promise(resolve=>setTimeout(resolve,1100))
    if(!nativeDialog.open||visit!==nativeVisit)return
    const update=await fetch('/native-status',{cache:'no-store'})
    if(!update.ok)throw Error()
    run=await update.json()
   }
  }catch{if(visit===nativeVisit)status.textContent='与办公室失去连接，请检查游戏窗口。'}
 }
 function showTitle(key,name,url){
  const build=buildsByKey.get(key),local=url===build?.url
  $('#playTitle').textContent=(local&&build.title||name)+'   /   '+(local?build.entry:new URL(url).host)
  $('#playHint').textContent=local?'Esc 返回办公室':'若项目禁止嵌入，请在新标签页打开'
 }
 $('#playReport').onclick=()=>play(zone,current)
 $('#reloadBuild').onclick=async ()=>{
  const original=playbackURL,ok=await discover()
  if(!playback.open||original!==playbackURL)return
  if(!ok){$('#playHint').textContent='无法连接办公室，请稍后重试';return}
  const frame=$('#playback iframe'),key=frame.dataset.project
  if(!binding(key)){$('#playHint').textContent='未找到游戏，等构建完成后再试';return}
  playbackURL=binding(key)
  showTitle(key,gameProjects().get(key)?.name||'本机试玩',playbackURL)
  frame.src=playbackURL
 }
 function leavePlayback(){
  playback.close()
  canvas.focus({preventScroll:true})
 }
 $('#exitBuild').onclick=leavePlayback
 $('#separateBuild').onclick=()=>window.open(playbackURL,'_blank','noopener,noreferrer')
 window.addEventListener('message',e=>{
 if(!playback.open||e.source!==$('#playback iframe').contentWindow)return
 if(e.data==='exit-play')leavePlayback()
 if(e.data==='play-error')$('#playHint').textContent='游戏脚本报错，请检查导出资源后重新加载'
 })
 playback.onclose=()=>{
  const f=$('#playback iframe');f.onload=null;f.removeAttribute('src');keys.clear()
  if(!document.querySelector('dialog[open]'))canvas.focus({preventScroll:true})
 }
 // Only explicitly imported files and user-triggered captures persist in this browser.
 const storage=new Promise(resolve=>{
 const request=indexedDB.open('office-reviews',1)
 request.onupgradeneeded=()=>request.result.createObjectStore('items',{keyPath:'id',autoIncrement:true})
 request.onerror=()=>resolve(false)
 request.onsuccess=()=>{
 db=request.result
 const read=db.transaction('items').objectStore('items').getAll()
 read.onerror=()=>resolve(false)
 read.onsuccess=()=>{
 archives=read.result.map(materialize)
 walls();if(dialog.open)refresh()
 resolve(true)
 }
 }
 }).catch(()=>false)
 function materialize(item){
 if(item.blob)item.url=URL.createObjectURL(item.blob)
 return item
 }
 async function store(item,remove=false){
 if(!await storage)return message('浏览器存储不可用')
 if(!remove&&(archives.length>=100||archives.reduce((n,r)=>n+(r.blob?.size||0),0)+(item.blob?.size||0)>96e6))return message('存储已满，请先移除部分手动归档。')
 return new Promise(resolve=>{
 const tx=db.transaction('items','readwrite'),table=tx.objectStore('items')
 const req=remove?table.delete(item.id):table.add(item)
 tx.onabort=()=>{message('归档失败，请检查存储空间');resolve()}
 tx.oncomplete=()=>{
 if(remove){
 archives=archives.filter(x=>x!==item)
 if(item.url)URL.revokeObjectURL(item.url)
 }else archives.unshift(materialize({...item,id:req.result}))
 walls()
 if(dialog.open&&current.key===item.key){refresh(true);message(remove?'已从浏览器移除':'已归档到 '+current.name)}
 resolve()
 }
 })
 }
 // Approval is an explicit local decision about this version, never inferred from completion.
 const approvalKey=r=>'approval:'+JSON.stringify([current.key,r.kind,r.id,r.stamp])
 function verified(r){return sessionStorage.getItem(approvalKey(r))==='1'}
 $('#verifyReport').onclick=()=>{
 const r=items[position]
 if(!r)return
 if(verified(r))sessionStorage.removeItem(approvalKey(r))
 else sessionStorage.setItem(approvalKey(r),'1')
 message(verified(r)?'本标签页已记录验收':'已撤回验收');show()
 }
 $('#forgetReport').onclick=()=>{const r=items[position];if(r?.key)store(r,true)}
 $('#importReport').onclick=()=>$('#reviewFiles').click()
 $('#reviewFiles').onchange=async e=>{
 const files=Array.from(e.target.files),key=current.key
 e.target.value=''
 let skipped=0
 for(const file of files){
 if(!file.size||file.size>12e6){skipped++;continue}
 const item={key,name:file.name,stamp:Date.now(),kind:'手动导入'}
 if(['image/png','image/webp','image/jpeg'].includes(file.type)){
 try{
 // Freeze a snapshot even if the producer subsequently overwrites the source file.
 item.blob=new Blob([await file.arrayBuffer()],{type:file.type})
 const img=await createImageBitmap(item.blob);img.close()
 }catch{skipped++;continue}
 }else if(/\.(txt|log|md|json)$/i.test(file.name)&&file.size<=250000)item.body=await file.text()
 else{skipped++;continue}
 await store(item)
 }
 if(skipped)message('跳过 '+skipped+' 项。支持 JPG、PNG、WebP（12 MB 内）及 MD、TXT、LOG、JSON（250 KB 内）。')
 }
 $('#captureReport').onclick=()=>{waiting=current.key}
 function afterFrame(){
 if(!waiting)return
 const key=waiting;waiting=null
 canvas.toBlob(blob=>{
 if(blob)store({key,blob,kind:'现场截图',stamp:Date.now(),name:'办公室现场 · '+new Date().toLocaleTimeString()})
 else message('截图失败')
 },'image/jpeg',.93)
 }
 function sync(workspaces){
 if(pins.size)walls()
 for(const {project,revision:v} of workspaces){
 const key=project.key
 if(revision.get(key)===v)continue
 revision.set(key,v)
 ;(async()=>{
 try{
 const list=v?await (await fetch('/reports/'+key)).json():[]
 if(revision.get(key)!==v)return
 reports.set(key,list)
 walls()
 if(dialog.open&&current.key===key)refresh()
 }catch{if(revision.get(key)===v)revision.delete(key)}
 })()
 }
 }
 return {walls,inspect,play,sync,afterFrame,keydown,binding,pin}
}
