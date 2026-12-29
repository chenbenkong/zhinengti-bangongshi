// Office character meshes. Rest positions are in 1/50 mm units.
// One indexed surface runs from the collar through the sleeves and trousers.
// All actors share the authored meshes, each actor has an independent skeleton.
import * as T from './three.module.js'
let wardrobe
const colors=[0xe1ab8b,0xf4c7a9,0xe6b090,0xeac3a5,0xe8b596,0xf2c3a7]
export const skinTone=id=>new T.Color(colors[id%colors.length])
export async function loadWardrobe(){
 const r=await fetch('/assets/office-wardrobe.bin')
 if(!r.ok)throw Error('office wardrobe '+r.status)
 wardrobe=await new Response(r.body.pipeThrough(new DecompressionStream('gzip'))).json()
}
function surface(parts,palette){
 const xyz=[],index=[],bones=[],weights=[],rgb=[]
 const tints=palette.map(c=>new T.Color(c))
 for(const {p,i,b,w,m,d} of parts){
  const offset=xyz.length/3
  for(const v of i)index.push(v+offset)
  for(const x of p)xyz.push(x/50000)
  for(let k=0;k<m.length;k++){
   const c=tints[m[k]],shade=d[k]/175
   rgb.push(c.r*shade,c.g*shade,c.b*shade)
   bones.push(b[2*k],b[2*k+1],0,0)
   weights.push(1-w[k]/255,w[k]/255,0,0)
  }
 }
 const geo=new T.BufferGeometry()
 geo.setIndex(index)
 geo.setAttribute('position',new T.Float32BufferAttribute(xyz,3))
 geo.setAttribute('color',new T.Float32BufferAttribute(rgb,3))
 geo.setAttribute('skinIndex',new T.Uint16BufferAttribute(bones,4))
 geo.setAttribute('skinWeight',new T.Float32BufferAttribute(weights,4))
 geo.computeVertexNormals()
 return geo
}
const shirts=[0x527476,0x37455d,0xd8d6cc,0x773e47,0x83a69b,0x495869,0x283640,0x577897,0xb7aea6,0x5a594f,0xc5ab95,0x293942,0x7f8469,0x9da9c0,0x624957,0x284e51]
// Cut in the rest frame of the office skeleton. Fabric panels, lapels,
// waistcoat and shirt are skinned together; the cuffs stop at the wrist.
function tailoredSuit(base,palette){
 const cloth=palette.push(0x413943,0x211c27,0x34243d,0x365577,0x18171b,0x10101a)-6
 const lapel=cloth+1,vest=cloth+2,shirt=cloth+3,button=cloth+4,pants=cloth+5
 const out={p:[],i:[],m:[],b:[],w:[],d:[]}
 const joint=name=>wardrobe.joints.findIndex(j=>j[0]===name)
 const blend=T.MathUtils.smoothstep
 function vertex(x,y,z,color,light=1,skin){
 const axis=[1,1.15,1.3,1.44],lo=y<axis[1]?0:y<axis[2]?1:2
 const [a,b,t]=skin||[lo,lo+1,blend(y,axis[lo],axis[lo+1])]
 out.p.push(x*50000,y*50000,z*50000)
 out.b.push(a,b);out.w.push(255*t);out.m.push(color);out.d.push(175*light)
 }
 function panel(rows,cols,point,flip=false){
 const start=out.m.length
 for(let r=0;r<=rows;r++)for(let k=0;k<=cols;k++){
 point(r,k/cols)
 if(r&&k){
 const d=start+r*(cols+1)+k,c=d-1,b=d-cols-1,a=b-1
 if(flip)out.i.push(a,c,b,b,c,d)
 else out.i.push(a,b,c,b,d,c)
 }
 }
 }
 // y, half-width, front & back depths, coat opening, lapel edge.
 const cut=[
 [.86,.222,.157,.161,.139,.14],[.885,.222,.158,.162,.108,.109],
 [.94,.211,.166,.16,.087,.088],[1,.198,.166,.146,.07,.071],
 [1.055,.183,.161,.134,.062,.063],[1.12,.175,.15,.117,.061,.066],
 [1.18,.17,.143,.112,.063,.078],[1.24,.18,.148,.111,.066,.095],
 [1.29,.187,.152,.112,.068,.107],[1.35,.197,.153,.113,.071,.121],
 [1.4,.205,.147,.111,.075,.137],[1.46,.211,.127,.104,.077,.15],
 [1.469,.209,.121,.101,.076,.119],[1.476,.205,.114,.096,.076,.149],
 [1.51,.179,.091,.082,.07,.114],[1.54,.089,.075,.069,.058,.081],
 [1.56,.077,.068,.065,.054,.07]]
 for(const side of [-1,1]){
 panel(cut.length-1,32,(r,u)=>{
 const [y,w,front,back,opening]=cut[r]
 const a=Math.asin(opening/w),theta=a+u*(Math.PI-a),z=Math.cos(theta)
 const vent=(1-blend(y,.86,1))**2*blend(u,.88,1)
 vertex(side*(w*Math.sin(theta)+.008*vent),y-.058*(1-blend(y,.86,.98))*blend(u,.22,.8),z*(z>0?front:back),r>14?lapel:cloth,1-.28*blend(u,.975,1))
 },side<0)
 panel(cut.length-5,7,(r,u)=>{
 const [y,w,front,,inner,outer]=cut[r+4],x=inner+(outer-inner)*u
 vertex(side*x,y,front*Math.sqrt(1-(x/w)**2)+.003+.007*Math.sin(Math.PI*u),lapel,.76+.31*u)
 },side<0)
 // The open waistcoat leaves a V of blue shirt visible above its top button.
 for(const shirtLayer of [true,false])panel(cut.length-5,10,(r,u)=>{
 const [y,w,front,,inner]=cut[r+4]
 const gap=shirtLayer?0:.067*blend(y,1.35,1.55)
 const x=gap+(inner+.009-gap)*u
 vertex(side*x,y,.003*(1-u)+(shirtLayer?-.008:-.002)+front*Math.sqrt(1-(x/w)**2),shirtLayer?shirt:vest,1-.22*blend(u,.74,1))
 },side<0)
 const arm=joint(side>0?'LeftArm':'RightArm'),elbow=arm+1
 const shape=[[.123,.029],[.155,.072],[.185,.082],[.206,.083],[.235,.08],[.29,.076],[.345,.066],[.4,.061],[.427,.062],[.45,.058],[.467,.059],[.49,.06],[.53,.059],[.58,.054],[.633,.05],[.679,.047],[.68,.042],[.68,.038],[.705,.036],[.706,.028]]
 panel(shape.length-1,32,(r,u)=>{
 const [x,rad]=shape[r],a=u*2*Math.PI
 const size=rad*(1+.02*Math.cos(4*a+r*.66))
 const skin=x<.28?[3,arm,blend(x,.124,.256)]:[arm,elbow,blend(x,.411,.51)]
 vertex(side*x,1.453+size*Math.sin(a),size*Math.cos(a),r>=17?shirt:cloth,r===16?.57:1,skin)
 },side<0)
 }
 for(const r of [5,7,9]){
 const [y,,z]=cut[r]
 panel(8,14,(j,u)=>{
 const a=Math.PI*j/8,t=2*Math.PI*u
 vertex(.011*Math.sin(a)*Math.cos(t),y+.011*Math.sin(a)*Math.sin(t),z+.003+.006*Math.cos(a),button)
 },true)
 }
 // Retain the rig's fitted trousers, narrowing the waistband under the jacket.
 const legs={p:[],i:[],m:[],b:[],w:[],d:[]},remap=new Map()
 function trouser(k){
 if(!remap.has(k)){
 remap.set(k,legs.m.length)
 legs.p.push(...base.p.slice(3*k,3*k+3))
 legs.m.push(pants);legs.d.push(base.d[k])
 legs.w.push(base.w[k]);legs.b.push(base.b[k*2],base.b[k*2+1])
 }
 return remap.get(k)
 }
 for(let k=0;k<base.i.length;k+=3)if(base.m[base.i[k]]===2)legs.i.push(trouser(base.i[k]),trouser(base.i[k+1]),trouser(base.i[k+2]))
 for(let i=0;i<legs.p.length;i+=3){
 const ease=blend(legs.p[i+1]/50000,.815,1.04)
 legs.p[i]*=1-.135*ease;legs.p[i+2]*=1-.2*ease
 }
 return [out,legs]
}
// The original sleeves and forearms were separate scans. Keep the sleeve,
// but extend the hand's open boundary all the way to the inside of the cuff.
const jackets=new WeakMap()
function sleeves(src){
 if(jackets.has(src))return jackets.get(src)
 const out={p:[],i:[],b:[],w:[],m:[],d:[]},remap=[]
 for(let k=0;k<src.m.length;k++){
  if(src.m[k]===0&&Math.abs(src.p[3*k])>13500)continue
  remap[k]=out.m.length
  out.p.push(...src.p.slice(k*3,k*3+3));out.b.push(...src.b.slice(k*2,k*2+2))
  for(const key of ['w','m','d'])out[key].push(src[key][k])
  // Fold the old hollow skin insert down inside the fabric collar.
  if(src.m[k]===0){
   const j=out.p.length-3,t=T.MathUtils.smoothstep(out.p[j+1]/50,1503,1554)
   out.p[j]*=1-.41*t
   out.p[j+1]-=50*(4+19*t)
   out.p[j+2]*=1-.47*t
   out.m[out.m.length-1]=3
   out.d[out.d.length-1]*=.79-.31*t
  }
 }
 for(let j=0;j<src.i.length;j+=3){
  const a=remap[src.i[j]],b=remap[src.i[j+1]],c=remap[src.i[j+2]]
  if(a!=null&&b!=null&&c!=null)out.i.push(a,b,c)
 }
 jackets.set(src,out)
 return out
}
const rolls=[.32,.62,.84,1]
function armBones(nodes,bones){
 for(const side of ['Left','Right']){
  const fore=nodes[side+'ForeArm']
  for(const [i,u] of [0,...rolls].entries()){
   const b=new T.Bone()
   b.name=side+'Roll'+i
   if(i===0){fore.parent.add(b);b.position.copy(fore.position)}
   else {fore.add(b);b.position.copy(nodes[side+'Hand'].position).multiplyScalar(u)}
   bones.push(b)
  }
 }
}
// One pivot bisects elbow flexion. The others distribute pronation down
// the radius, leaving just the swing and final bend for the hand.
export function poseForearms(j){
 for(const side of ['Left','Right']){
  const hand=j[side+'Hand'],fore=j[side+'ForeArm']
  j[side+'Roll0'].quaternion.identity().slerp(fore.quaternion,.5)
  const {x,w}=hand.quaternion
  const angle=2*Math.atan2(w<0?-x:x,Math.abs(w))
  for(let i=0;i<rolls.length;i++){
   const pivot=j[side+'Roll'+(i+1)],u=rolls[i]
   const a=angle*u*u*(3-2*u)*.5
   pivot.position.copy(hand.position).multiplyScalar(u)
   pivot.quaternion.set(Math.sin(a),0,0,Math.cos(a))
  }
 }
}
const armCache=new Map()
export function officeArms(cut){
 const long=cut===1
 if(armCache.has(long))return armCache.get(long)
 const shape=surface(wardrobe.hands.map((part,i)=>armSurface(part,i,long)),[0xffffff])
 shape.setAttribute('knuckle',new T.BufferAttribute(new Float32Array(shape.attributes.position.count),1))
 armCache.set(long,shape)
 return shape
}
function armSurface(src,side,long){
 const {p,i,b,w,m,d}=structuredClone(src)
 const s=side?-1:1,elbow=side?36:8,hand=elbow+1,aux=wardrobe.joints.length+side*5
 const smooth=T.MathUtils.smoothstep,lerp=T.MathUtils.lerp
 const edge=new Set(),len=m.length
 for(let k=0;k<i.length;k+=3)for(let j=0;j<3;j++){
  const a=i[k+j],c=i[k+(j+1)%3],key=Math.min(a,c)*len+Math.max(a,c)
  if(!edge.delete(key))edge.add(key)
 }
 const ends=new Set()
 for(const key of edge){ends.add(Math.floor(key/len));ends.add(key%len)}
 const theta=k=>Math.atan2(p[3*k+2],p[3*k+1]-72495)
 const rim=[...ends].sort((a,c)=>theta(a)-theta(c))
 const angles=rim.map(theta)
 function bind(k,a,c,t){
  b[k*2]=a;b[k*2+1]=c;w[k]=Math.round(255*t)
 }
 // Match the hand scan to an elliptical wrist instead of burying the
 // narrow cut edge inside an unrelated forearm.
 for(let k=0;k<len;k++){
  const x=ends.has(k)?696:s*p[3*k]/50,y=p[3*k+1]/50-1453,z=p[3*k+2]/50
  const angle=theta(k),f=1-smooth(x,708,747)
  if(f>0){
   p[k*3]=s*x*50
   p[k*3+1]=50*(1453+lerp(y,-4.4+18.8*Math.cos(angle),f))
   p[k*3+2]=50*lerp(z,25.0*Math.sin(angle),f)
   bind(k,aux+4,hand,smooth(x,677,746))
  }
  const knuckle=Math.exp(-(((x-806)/11)**2))*Math.max(0,Math.cos((z-3)*.295))
  const back=smooth(y,0,11)
  p[k*3+1]+=50*back*knuckle*1.18
  d[k]=155+5*back+knuckle*6-8*smooth(x,807,867)
 }
 // Millimetres, from inside the sleeve to the flattened distal radius.
 const profile=[[331,44,44,-5,1],[355,45,44,-6,1],[383,44,42,-6,1],
 [405,42,39,-5,1],[422,39,36,-4,1],[441,36,34,-3,1],[453,35,34,-2,0],
 [461,36,34,-2,0],[469,36,34,-2,0],[483,36,35,-3,1],[503,37,36,-3,2],
 [524,36,35,-4,2],[547,34,33,-4,2],[569,31,31,-4,1],[593,27,29,-4,0],
 [615,23,27,-4,0],[636,20.7,25,-4,0],[652,19.4,24.5,-4,0],[665,18.6,24,-4,0],
 [676,18.5,24.5,-4,0],[683,18.5,24.8,-4.1,0],[689,18.7,24.9,-4.3,0]]
 const stops=[[410,elbow-1],[461,aux],[508,aux+1],[618,aux+2],[674,aux+3],[696,aux+4]]
 let previous=rim
 for(const [x,ry,rz,cy,cz] of profile.reverse()){
  if(long&&x<676)break
  const row=[],index=Math.max(1,stops.findIndex(stop=>stop[0]>=x))
  const [lo,l]=stops[index-1],[hi,h]=stops[index]
  for(let j=0;j<angles.length;j++){
   const a=angles[j],u=Math.cos(a),v=Math.sin(a),k=m.length
   const muscle=Math.exp(-(((x-524)/65)**2))*Math.cos(2*a-.75)
   const tendon=Math.exp(-(((x-659)/45)**2))*Math.max(0,u)*Math.cos(5*a)
   const bulge=1+.042*muscle+.027*tendon
   p.push(50*x*s,50*(1453+cy+ry*u*bulge),50*(cz+rz*v*bulge))
   row.push(k);m.push(0);d.push(155+4*u+2*muscle-8*Math.exp(-(((x-461)/14)**2)))
   bind(k,l,h,smooth(x,lo,hi))
  }
  for(let j=0;j<row.length;j++){
   const n=(j+1)%row.length,a=row[j],c=row[n],e=previous[j],f=previous[n]
   if(s===1)i.push(a,c,e,c,f,e)
   else i.push(a,e,c,c,e,f)
  }
  previous=row
 }
 return {p,i,b,w,m,d}
}
export function figure(id,player=false){
 const root=new T.Group(),nodes={},bind={}
 const bones=wardrobe.joints.map(([name,parent,x,y,z])=>{
  const bone=nodes[name]=new T.Bone()
  bone.name=name
  bind[name]=new T.Vector3(x,y,z)
  bone.position.copy(bind[name])
  if(parent)bone.position.sub(bind[parent])
  ;(nodes[parent]||root).add(bone)
  return bone
 })
 // The player interaction solver uses local Y along the middle finger
 // and +Z toward the palm. Preserve office bind positions in that frame.
 if(player)for(const s of [-1,1]){
  const wrist=nodes[(s===1?'Left':'Right')+'Hand']
  const frame=new T.Matrix4().makeBasis(new T.Vector3(0,0,-s),new T.Vector3(s,0,0),new T.Vector3(0,-1,0))
  wrist.quaternion.setFromRotationMatrix(frame)
  const inv=wrist.quaternion.clone().invert()
  for(const digit of wrist.children)digit.traverse(b=>b.position.applyQuaternion(inv))
 }
 if(!player)armBones(nodes,bones)
 root.updateMatrixWorld(true)
 const skeleton=new T.Skeleton(bones)
 const palette=[skinTone(id),shirts[id], [0x323842,0x252a33,0x55524c,0x33465c][id%4],
  new T.Color(shirts[id]).multiplyScalar(.58),0x353e48,0x92989e,0x192430,0x2c2d31,0xc6bfb6,0x404351]
 const style=id===1?1:(id+Math.floor(id/3))%3
 const outfit=player?tailoredSuit(wardrobe.outfits[style],palette):[sleeves(wardrobe.outfits[style])]
 if(player)root.userData.coatVertices=outfit[0].m.length
 for(const [name,parts] of [['Office_Outfit',[...outfit,...wardrobe.shoes]],['Office_Body',wardrobe.hands]]){
  const mat=new T.MeshStandardMaterial({roughness:.81,vertexColors:true,side:T.DoubleSide})
  const arms=!player&&name==='Office_Body'
  if(arms){mat.color.copy(palette[0]);mat.roughness=.6}
  const mesh=new T.SkinnedMesh(arms?officeArms(style):surface(parts,palette),mat)
  mesh.name=name
  mesh.bind(skeleton)
  root.add(mesh)
 }
 return root
}

export function officeOutfit(id,cut,color){
 const tint=new T.Color(color)
 return surface([sleeves(wardrobe.outfits[cut]),...wardrobe.shoes],[skinTone(id),tint,0x334052,tint.clone().multiplyScalar(.6),0x353e48,0x92989e,0x192430,0x2c2d31,0xc6bfb6,0x404351])
}

// Vertex clustering in bind space keeps the original skeleton, joint weights
// and garment palette. Separate dominant bones prevent fusing adjacent legs.
const distant=new WeakMap()
export function distantUniform(source){
 if(distant.has(source))return distant.get(source)
 const {position,skinIndex,color}=source.attributes
 const cells=new Map(),remap=new Uint32Array(position.count),vertices=[],faces=[]
 for(let i=0;i<position.count;i++){
  const x=Math.round(position.getX(i)*36),y=Math.round(position.getY(i)*36),z=Math.round(position.getZ(i)*36)
  const key=(((skinIndex.getX(i)*160+x+80)*160+y+80)*160+z+80)*4+Math.floor(color.getX(i)*3)
  let index=cells.get(key)
  if(index==null){index=vertices.length;vertices.push(i);cells.set(key,index)}
  remap[i]=index
 }
 const src=source.index.array
 for(let i=0;i<src.length;i+=3){
  const a=remap[src[i]],b=remap[src[i+1]],c=remap[src[i+2]]
  if(a!==b&&b!==c&&a!==c)faces.push(a,b,c)
 }
 const result=new T.BufferGeometry()
 for(const [key,attr] of Object.entries(source.attributes)){
  if(key==='normal')continue
  const data=new attr.array.constructor(vertices.length*attr.itemSize)
  vertices.forEach((v,i)=>{
   for(let k=0;k<attr.itemSize;k++)data[i*attr.itemSize+k]=attr.array[v*attr.itemSize+k]
  })
  result.setAttribute(key,new T.BufferAttribute(data,attr.itemSize,attr.normalized))
 }
 result.setIndex(faces);result.computeVertexNormals()
 source.addEventListener('dispose',()=>{result.dispose();distant.delete(source)})
 distant.set(source,result)
 return result
}
