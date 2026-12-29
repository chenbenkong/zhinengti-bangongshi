import * as T from './three.module.js'
import {mergeGeometries} from './utils/BufferGeometryUtils.js'

// One scene unit is one metre. Positions are in the seated typist's frame.
const pitch=.0265, rowPitch=.027, rest=.842
const names=['60%','65%','75%','TKL','96%','Split']
const finishes=[
 // case, alphas, modifiers, enter/escape, detail
 ['Ceramic',0xb2a994,0xfff6df,0xc0baa9,0xd85a39,0xffb359],
 ['Carbon',0x14171b,0x353b45,0x1d222b,0xc3e65b,0xc3e65b],
 ['Tide',0x18334d,0xdaebf1,0x37618a,0xff9452,0x84def5],
 ['Plum',0x3b2941,0x625075,0x33263f,0xf4acbe,0xff8eaf],
 ['Cedar',0x874934,0xffead1,0xb57950,0x512d25,0xffbb72],
 ['Jade',0x22443e,0x37635e,0x152d2f,0x9ee1b5,0x69f8c4],
 ['Mist',0xb2bcca,0xe6e6f2,0x959dc4,0x674b9b,0xc09aff],
 ['Graphite',0x272526,0x4b494a,0x28272a,0xe95445,0xff7154],
 ['Sage',0x7c8c73,0xf2f0db,0x93ac92,0x355b4b,0xe7c279],
 ['Polar',0x323e57,0x344668,0x182338,0x7acdf1,0x63d7ff]
]
const core=[
 ['~',...'1234567890-=', ['Back',2]],
 [['Tab',1.5],...'QWERTYUIOP[]',['|',1.5]],
 [['Caps',1.75],..."ASDFGHJKL;'",['Enter',2.25]],
 [['Shift',2.25],...'ZXCVBNM,./',['Shift',2.75]],
 [['Ctrl',1.25],['Win',1.25],['Alt',1.25],['Space',6.25],['Alt',1.25],['Fn',1.25],['Menu',1.25],['Ctrl',1.25]]
]
const layouts=new Map()
function makeLayout(model){
 const keys=[],shells=[],knobs=[]
 const split=model===5,tenkey=model===4,tkl=model===3
 const nav=model===1||model===2||tenkey,fn=model>=2&&!split
 const unit=tenkey?.025:pitch
 const shift=tenkey?-2.28:tkl?-1.32:nav?-.58:0
 const xAt=c=>(c-7.5+shift)*unit
 const zAt=r=>r*rowPitch
 const place=(key,column,r,w=1,h=1,side=0)=>{
 const angle=side*.124
 const x=xAt(column+w/2),z=zAt(r+(h-1)/2)
 const cx=side*3.75*unit
 keys.push({key,x:cx+(x-cx)*Math.cos(angle)+z*Math.sin(angle)+side*.026,
 z:z*Math.cos(angle)-(x-cx)*Math.sin(angle),angle,w:w*unit-.0018,d:h*rowPitch-.0019,row:r})
 }
 core.forEach((template,i)=>{
 let row=template.slice()
 if(!fn&&i===0)row[0]='Esc'
 if(nav&&i===3)row.splice(-1,1,['Shift',1.75],'↑')
 if(nav&&i===4)row=[['Ctrl',1.25],['Win',1.25],['Alt',1.25],['Space',6.25],'Alt','Fn','←','↓','→']
 if(split&&i===0){row[0]=['Esc',1.5];row[row.length-1]=['Back',1.5]}
 if(split&&i===1)row=[['Tab',2.5],...'QWERTYUIOP[',[']',1.5]]
 if(split&&i===2){row[0]=['Caps',2.5];row[row.length-1]=['Enter',1.5]}
 if(split&&i===3){row[0]=['Shift',2.5];row[row.length-1]=['Shift',2.5]}
 if(split&&i===4)row=[['Ctrl',1.25],'Fn',['Alt',1.25],['Space',4],['Space',4],['Alt',1.25],'Fn',['Ctrl',1.25]]
 let c=0
 row.forEach((item,j)=>{
 const [key,w]=Array.isArray(item)?item:[item,1]
 const side=split?(j<[7,6,6,6,4][i]?-1:1):0
 place(key,c,i-2,w,1,side);c+=w
 })
 })
 if(fn){
 place('Esc',0,-3.24)
 for(let i=0;i<12;i++)place('F'+(i+1),1.5+i+Math.floor(i/4)*.48,-3.24)
 if(model===2)knobs.push([xAt(15.62),zAt(-3.24)])
 else ['Prt','Scr','Pause'].forEach((key,i)=>place(key,15.38+i,-3.24))
 }
 if(nav&&!tenkey)['Del','Home','PgUp','PgDn','End'].forEach((k,i)=>place(k,15.12,i-2))
 if(tkl){
 for(const [i,k] of ['Ins','Home','PgUp','Del','End','PgDn'].entries())place(k,15.38+i%3,Math.floor(i/3)-2)
 place('↑',16.38,1)
 ;['←','↓','→'].forEach((k,i)=>place(k,15.38+i,2))
 }
 if(tenkey){
 for(const [i,row] of [['Num','/','*','−'],['7','8','9','+'],['4','5','6'],['1','2','3','Ent'],[['0',2],'.']].entries()){
 let c=15.34
 for(const item of row){
 const [key,w]=Array.isArray(item)?item:[item,1]
 place(key,c,i-2,w,['Ent','+'].includes(key)?2:1);c+=w
 }
 }
 }
 const front=2.5*rowPitch,back=fn?-3.74*rowPitch:-2.5*rowPitch
 if(split)for(const s of [-1,1])shells.push({x:s*(3.75*unit+.026),z:0,yaw:s*.124,w:7.5*unit+.014,d:front-back+.015})
 else{
 const cols=tenkey?19.34:tkl?18.38:nav?16.12:15
 shells.push({x:xAt(cols/2),z:(front+back)/2,yaw:0,w:cols*unit+.018,d:front-back+.015})
 }
 return {keys,shells,knobs,offset:shift*unit,spread:split?.026:0}
}

// Shared atlas, with margins to keep the mip levels of adjacent legends apart.
const symbols=new Map()
let atlas
function makeAtlas(){
 const canvas=document.createElement('canvas'),g=canvas.getContext('2d')
 canvas.width=2048;canvas.height=1024
 g.fillStyle='black';g.fillRect(0,0,2048,1024)
 g.fillStyle='white';g.textAlign='center';g.textBaseline='middle'
 for(const {keys} of layouts.values())for(const {key} of keys){
 if(symbols.has(key))continue
 const i=symbols.size
 symbols.set(key,i)
 const x=i%16*128+64,y=Math.floor(i/16)*128+64
 g.font=(key.length===1?'700 51px ':'650 36px ')+'Manrope, Arial'
 if(key!=='Space')g.fillText(key,x,y+1,111)
 else g.fillRect(x-24,y-1,48,3)
 if(key==='J'||key==='F')g.fillRect(x-11,y+36,22,3)
 }
 const tex=new T.CanvasTexture(canvas);tex.anisotropy=8
 return tex
}

// A skirt, shoulder, rounded rim and shallow dished top. An instance carries
// its legend UVs and ink along with the moving cap (no separate label plane).
function makeCaps(keys,distant=false){
 const pos=[],uv=[],idx=[],attr=[],steps=distant?0:3,N=4*(steps+1)
 const rings=distant?[[.491,-.017,0,.27],[.421,0,0,1]]:[[.486,-.0168,.10,.25],[.498,-.0154,.105,.46],[.447,-.003,.124,.8],[.42,-.0006,.136,.98],[.381,0,.126,1],[.25,-.00032,.09,1]]
 for(const [i,[size,y,r,shade]] of rings.entries()){
 for(let j=0;j<4;j++)for(let k=0;k<=steps;k++){
 const a=(j+(steps?k/steps:0))*Math.PI*.5,b=(j+.5)*Math.PI*.5
 const x=Math.sign(Math.cos(b))*(size-r)+r*Math.cos(a)
 const z=Math.sign(Math.sin(b))*(size-r)+r*Math.sin(a)
 const h=pos.length/3,m=i*N+(h+1)%N
 pos.push(.025*x,y,.025*z);uv.push(x,-z);attr.push(shade)
 if(i)idx.push(h-N,h,m,m,m-N,h-N)
 }
 }
 const center=pos.length/3
 pos.push(0,-.00054,0);uv.push(0,0);attr.push(1)
 for(let j=0;j<N;j++)idx.push(center,center-N+(j+1)%N,center-N+j)
 const g=new T.BufferGeometry()
 g.setAttribute('position',new T.Float32BufferAttribute(pos,3))
 g.setAttribute('uv',new T.Float32BufferAttribute(uv,2))
 g.setAttribute('shade',new T.Float32BufferAttribute(attr,1))
 const letters=[]
 for(const k of keys){
 const i=symbols.get(k.key)
 letters.push((i%16+.5)/16,1-(Math.floor(i/16)+.5)/8,
 Math.max(1,k.w/.025)/(k.key.length>1?1.46:1),k.d/.025)
 }
 g.setAttribute('legend',new T.InstancedBufferAttribute(new Float32Array(letters),4))
 g.setIndex(idx);g.computeVertexNormals()
 return g
}
const capMaterial=new T.MeshStandardMaterial({roughness:.51})
capMaterial.onBeforeCompile=shader=>{
 shader.uniforms.legendMap={value:atlas}
 shader.vertexShader='attribute vec4 legend; attribute float shade; varying vec4 printUV; varying float depthTint;\n'+shader.vertexShader.replace('#include <begin_vertex>',`
 #include <begin_vertex>
 depthTint=shade;
 printUV=vec4(legend.xy,uv*legend.zw*1.39);
 `)
 shader.fragmentShader='uniform sampler2D legendMap; varying vec4 printUV; varying float depthTint;\n'+shader.fragmentShader.replace('#include <color_fragment>',`
 #include <color_fragment>
 vec2 local=printUV.zw;
 float label=texture2D(legendMap,printUV.xy+clamp(local,-.48,.48)/vec2(16.,8.)).r;
 vec3 ink=dot(diffuseColor.rgb,vec3(.21,.72,.07))>.29?vec3(.014,.021,.032):vec3(.94,.915,.81);
 diffuseColor.rgb=mix(diffuseColor.rgb,ink,label)*depthTint;
 `)
}

const shellMaterial=new T.MeshStandardMaterial({vertexColors:true,metalness:.32,roughness:.44})
function makeShell(layout,colors){
 const [,body,,mod,accent,trim]=colors
 const pieces=[]
 function add(g,x,y,z,tint){
 g.translate(x,y,z)
 const piece=g.index?g.toNonIndexed():g
 const rgb=new T.Color(tint),data=new Float32Array(piece.attributes.position.count*3)
 for(let i=0;i<data.length;i+=3)rgb.toArray(data,i)
 piece.setAttribute('color',new T.BufferAttribute(data,3))
 pieces.push(piece)
 }
 function slab(w,d,h,y,r,tint){
 const path=new T.Shape(),x=w/2,z=d/2
 path.moveTo(-x+r,-z);path.lineTo(x-r,-z);path.quadraticCurveTo(x,-z,x,-z+r)
 path.lineTo(x,z-r);path.quadraticCurveTo(x,z,x-r,z)
 path.lineTo(-x+r,z);path.quadraticCurveTo(-x,z,-x,z-r)
 path.lineTo(-x,-z+r);path.quadraticCurveTo(-x,-z,-x+r,-z)
 const g=new T.ExtrudeGeometry(path,{depth:h-.0012,bevelSize:.0006,bevelThickness:.0006,bevelSegments:1,curveSegments:4})
 add(g.rotateX(-Math.PI/2),0,y+.0006,0,tint)
 }
 for(const {x,z,w,d,yaw} of layout.shells){
 const first=pieces.length
 slab(w-.006,d-.006,.005,.801,.009,0x171b21)
 slab(w,d,.015,.806,.009,body)
 slab(w-.012,d-.012,.0018,.821,.005,0x101319)
 add(new T.BoxGeometry(w*.42,.0018,.0008),0,.814,d/2+.0005,trim)
 for(const s of [-1,1])for(const t of [-1,1]){
 add(new T.CylinderGeometry(.00165,.00165,.0005,8),s*(w/2-.005),.8212,t*(d/2-.005),0x5a6066)
 }
 for(let i=first;i<pieces.length;i++)pieces[i].rotateY(yaw).translate(x,0,z)
 }
 for(const [x,z] of layout.knobs){
 add(new T.CylinderGeometry(.014,.014,.006,32),x,.825,z,mod)
 add(new T.CylinderGeometry(.012,.012,.017,40),x,.835,z,trim)
 add(new T.CylinderGeometry(.0104,.0104,.001,40),x,.8436,z,body)
 add(new T.BoxGeometry(.001,.0006,.0054),x,.8443,z-.0062,trim)
 for(let i=0;i<28;i++){
 const a=i*Math.PI/14
 add(new T.BoxGeometry(.0007,.011,.00055).rotateY(a),x+Math.sin(a)*.012,.835,z+Math.cos(a)*.012,accent)
 }
 }
 if(layout.name==='TKL'||layout.name==='96%'){
 const num=layout.name==='96%'
 for(let i=0;i<3;i++)add(new T.CylinderGeometry(.002,.002,.001,10),num?.204+i*.009:.19+i*.009,.823,num?-.087:0,i===0?trim:0x495560)
 }
 const g=mergeGeometries(pieces)
 for(const part of pieces)part.dispose()
 return new T.Mesh(g,shellMaterial)
}

const scratch=new T.Object3D(),lit=new T.Color()
export function makeKeyboard(index){
 if(!atlas){
 names.forEach((name,i)=>layouts.set(i,{...makeLayout(i),name}))
 atlas=makeAtlas()
 for(const layout of layouts.values()){
 layout.geometry=makeCaps(layout.keys)
 layout.distant=makeCaps(layout.keys,true)
 }
 }
 // Every pod has six different layouts. Rotate finishes independently.
 const pod=Math.floor(index/6),slot=index%6
 const model=(slot*5+pod)%6
 const finish=(pod*3+model*7)%10
 const layout=layouts.get(model),color=finishes[finish]
 const root=new T.Group()
 root.name='Keyboard / '+layout.name+' / '+color[0]
 root.add(makeShell(layout,color))
 const caps=new T.InstancedMesh(layout.geometry,capMaterial,layout.keys.length)
 caps.instanceMatrix.setUsage(T.DynamicDrawUsage)
 caps.name='Switches'
 root.add(caps)
 const keys=layout.keys.map((key,i)=>{
 const label=key.key
 const accent=['Esc','Enter','Ent'].includes(label)||label==='Space'&&finish%3===0||'←↓↑→'.includes(label)&&finish%2===0
 const dark=label.length>1||'←↓↑→'.includes(label)||key.row< -2&&Math.floor((i-1)/4)%2===0
 const tint=new T.Color(color[accent?4:dark?3:2])
 scratch.position.set(key.x,rest,key.z)
 scratch.rotation.set(0,key.angle,0)
 scratch.scale.set(key.w/.025,1,key.d/.025)
 scratch.updateMatrix()
 caps.setMatrixAt(i,scratch.matrix)
 caps.setColorAt(i,tint)
 return {...key,i,tint,cos:Math.cos(key.angle),sin:Math.sin(key.angle)}
 })
 const glow=new T.Color(color[5])
 const travel=[.0041,.0045,.0048,.0042,.004,.0046][model]
 let active=null,depth=0
 function move(key,amount){
 caps.instanceMatrix.array[16*key.i+13]=rest-amount*travel
 caps.instanceMatrix.needsUpdate=true
 caps.setColorAt(key.i,lit.copy(key.tint).lerp(glow,amount*.32))
 caps.instanceColor.needsUpdate=true
 }
 function release(){
 if(active)move(active,0)
 active=null;depth=0
 }
 function keyAt(x,z){
 let closest=null,best=Infinity
 for(const key of keys){
 const dx=x-key.x,dz=z-key.z
 const u=key.cos*dx-key.sin*dz
 const v=key.sin*dx+key.cos*dz
 const cost=Math.max(0,Math.abs(u)-key.w*.42)**2+Math.max(0,Math.abs(v)-key.d*.42)**2
 if(cost<best){best=cost;closest=key}
 }
 return best>.0004?null:closest
 }
 let beat,held
 function press(x,z,amount,id){
 if(amount<.001)return 0
 if(beat!==id){beat=id;held=keyAt(x,z)}
 const closest=held
 if(!closest)return 0
 if(active&&active!==closest)move(active,0)
 active=closest;depth=travel*amount
 move(active,amount)
 return depth
 }
 function detail(near){
 caps.geometry=near?layout.geometry:layout.distant
 }
 return {root,caps,keys,detail,travel,press,release,keyAt,offset:layout.offset,spread:layout.spread,get active(){return active},get depth(){return depth}}
}
