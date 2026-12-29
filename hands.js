import * as T from './three.module.js'
const V=T.Vector3,Q=T.Quaternion
// Share the turned grip and bevelled rubber heads between the rack and both camera rigs.
const weightsByKg=new Map()
const rubber=new T.MeshStandardMaterial({color:0x242628,roughness:.69,flatShading:true})
const chrome=new T.MeshStandardMaterial({color:0xd1d1c9,roughness:.29,metalness:.38})
function revolve(points,count){
 return new T.LatheGeometry(points.map(p=>new T.Vector2(...p)),count)
}
const gripProfile=[[.019,-.104],[.019,-.097],[.014,-.095],[.011,-.09]]
for(let j=-15;j<=15;j++)gripProfile.push([.0114,j*.0055],[.011,j*.0055+.0022])
gripProfile.push([.011,.09],[.014,.095],[.019,.097],[.019,.104])
const handle=revolve(gripProfile,20)
const headShape=revolve([[0,.102],[.06,.102],[.07,.108],[.07,.145],[.063,.152],[.057,.152],[.055,.15],[0,.15]],12)
const nameplate=new T.CircleGeometry(.054,40)
function weightLabel(kg){
 if(weightsByKg.has(kg))return weightsByKg.get(kg)
 const face=document.createElement('canvas');face.width=face.height=256
 const g=face.getContext('2d')
 g.fillStyle='#191c1f';g.fillRect(0,0,256,256)
 const accent=kg<=8?'#7cb7ae':kg<=14?'#eec17a':'#e28161'
 g.strokeStyle=accent;g.lineWidth=8;g.beginPath();g.arc(128,128,118,0,Math.PI*2);g.stroke()
 g.textAlign='center';g.fillStyle='#eee9dc';g.font='bold 106px Arial';g.fillText(kg,128,157)
 g.fillStyle=accent;g.font='bold 30px Arial';g.fillText('KG',128,199)
 for(let j=-2;j<=2;j++)g.fillRect(124+j*16,38,8,14)
 const map=new T.CanvasTexture(face);map.colorSpace=T.SRGBColorSpace;map.anisotropy=4
 const ink=new T.MeshStandardMaterial({map,roughness:.52});weightsByKg.set(kg,ink);return ink
}
export function weight(kg){
 const group=new T.Group(),discs=[]
 const bar=new T.Mesh(handle,chrome);bar.rotation.z=-Math.PI/2;group.add(bar)
 for(const sign of [-1,1]){
 const head=new T.Mesh(headShape,rubber);head.rotation.z=-sign*Math.PI/2;group.add(head)
 const end=new T.Mesh(nameplate,rubber);end.position.x=sign*.1504;end.rotation.y=sign*Math.PI/2
 discs.push({head,end,sign});group.add(end)
 }
 group.setWeight=value=>{
 if(!value||value===group.kg)return
 group.kg=value
 // Keep both grip stops fixed. Add volume outwards, with a shared scale for
 // the rack, hands, reflection and third-person rig.
 const factor=Math.cbrt(T.MathUtils.clamp(value,4,20)/10)
 group.radius=.07*factor
 group.halfLength=.102+.05*factor
 for(const {head,end,sign} of discs){
 head.scale.setScalar(factor)
 head.position.x=sign*.102*(1-factor)
 end.scale.setScalar(factor)
 end.position.x=sign*(.102+.0484*factor)
 end.material=weightLabel(value)
 }
 }
 group.setWeight(kg)
 return group
}
// Refine only the player's fingers, once in bind pose. Edge tangents round the
// silhouette while the interpolated influences still follow the original rig.
export function refineFingers(body,whole=false){
 subdivide(body,whole,false)
 if(!whole)subdivide(body,false,true)
}
function subdivide(body,whole,tips){
 const clamp=T.MathUtils.clamp
 const src=body.geometry,attributes=src.attributes
 const {position,normal,skinIndex,skinWeight}=attributes
 if(!src.index||!normal)return
 const count=position.count,index=src.index.array
 const fingers=body.skeleton.bones.map(b=>tips?/Hand(Thumb|Index|Middle|Ring|Pinky)[34]$/.test(b.name):whole||/Hand/.test(b.name))
 const edges=new Map(),out=[],data={}
 for(const [key,a] of Object.entries(attributes)){
 const values=data[key]=[]
 for(let i=0;i<count;i++)for(let j=0;j<a.itemSize;j++)values.push(a.getComponent(i,j))
 }
 const point=new V(),delta=new V(),n1=new V(),n2=new V()
 function split(a,b){
 if(!fingers[skinIndex.getX(a)]&&!fingers[skinIndex.getX(b)])return -1
 const key=Math.min(a,b)*count+Math.max(a,b)
 if(edges.has(key))return edges.get(key)
 const k=count+edges.size;edges.set(key,k)
 point.fromBufferAttribute(position,a)
 delta.fromBufferAttribute(position,b).sub(point)
 n1.fromBufferAttribute(normal,a);n2.fromBufferAttribute(normal,b)
 const da=clamp(n1.dot(delta),-.004,.004),db=clamp(n2.dot(delta),-.004,.004)
 point.addScaledVector(delta,.5).addScaledVector(n1,-da*.125).addScaledVector(n2,db*.125)
 data.position.push(...point.toArray());data.normal.push(...n1.add(n2).normalize().toArray())
 const influences=new Map()
 for(const v of [a,b])for(let j=0;j<4;j++){
 const bone=skinIndex.getComponent(v,j),w=skinWeight.getComponent(v,j)
 if(w)influences.set(bone,(influences.get(bone)||0)+w)
 }
 const weights=[...influences].sort((a,b)=>b[1]-a[1]).slice(0,4)
 const total=weights.reduce((total,pair)=>total+pair[1],0)
 for(let j=0;j<4;j++){
 const [bone,w]=weights[j]||[0,0]
 data.skinIndex.push(bone);data.skinWeight.push(w/total)
 }
 for(const [name,attr] of Object.entries(attributes)){
 if(['position','normal','skinIndex','skinWeight'].includes(name))continue
 for(let j=0;j<attr.itemSize;j++)data[name].push((attr.getComponent(a,j)+attr.getComponent(b,j))*.5)
 }
 return k
 }
 for(let i=0;i<index.length;i+=3){
 const a=index[i],b=index[i+1],c=index[i+2]
 const u=split(a,b),v=split(b,c),w=split(c,a)
 // A triangle with only one finger vertex has two subdivided edges.
 if(u<0&&v<0)out.push(a,b,c)
 else if(u<0)out.push(c,w,v,w,a,b,w,b,v)
 else if(v<0)out.push(a,u,w,u,b,c,u,c,w)
 else if(w<0)out.push(b,v,u,v,c,a,v,a,u)
 else out.push(a,u,w,u,b,v,w,v,c,u,v,w)
 }
 const g=new T.BufferGeometry()
 for(const [key,a] of Object.entries(attributes)){
 const attr=key==='skinIndex'?T.Uint16BufferAttribute:T.Float32BufferAttribute
 g.setAttribute(key,new attr(data[key],a.itemSize))
 }
 g.setIndex(out)
 if(tips)roundPads(g,fingers)
 body.geometry=g
}
// Smooth the player's distal links across duplicated UV seams. Keep the joints
// fixed, and fade the correction through the blend with the middle phalanx.
function roundPads(g,distal){
 const {position:p,normal,skinIndex,skinWeight}=g.attributes
 const groups=new Map(),nodes=[]
 for(let i=0;i<p.count;i++){
 const v=new V().fromBufferAttribute(p,i)
 const key=[v.x,v.y,v.z].map(x=>Math.round(x*1e6)).join(',')
 let a=groups.get(key)
 if(!a){
 let w=0
 for(let k=0;k<4;k++)if(distal[skinIndex.getComponent(i,k)])w+=skinWeight.getComponent(i,k)
 a={v,n:new V(),neighbors:new Set(),w:T.MathUtils.smoothstep(w,.33,.92)}
 groups.set(key,a)
 }
 nodes.push(a)
 }
 const tri=g.index.array
 for(let i=0;i<tri.length;i+=3){
 const a=nodes[tri[i]],b=nodes[tri[i+1]],c=nodes[tri[i+2]]
 if(!a.w&&!b.w&&!c.w)continue
 a.neighbors.add(b).add(c);b.neighbors.add(c).add(a);c.neighbors.add(a).add(b)
 }
 const pads=[...groups.values()].filter(a=>a.w&&a.neighbors.size)
 for(const step of [.59,.44,-.37,.54]){
 for(const a of pads){
 a.n.setScalar(0)
 for(const b of a.neighbors)a.n.add(b.v)
 a.n.multiplyScalar(1/a.neighbors.size).sub(a.v)
 }
 for(const a of pads)a.v.addScaledVector(a.n,step*a.w)
 }
 for(const a of pads)a.n.setScalar(0)
 const u=new V(),v=new V()
 for(let i=0;i<tri.length;i+=3){
 const a=nodes[tri[i]],b=nodes[tri[i+1]],c=nodes[tri[i+2]]
 if(!a.w&&!b.w&&!c.w)continue
 u.subVectors(b.v,a.v).cross(v.subVectors(c.v,a.v))
 a.n.add(u);b.n.add(u);c.n.add(u)
 }
 for(let i=0;i<nodes.length;i++){
 const a=nodes[i]
 if(!a.w)continue
 p.setXYZ(i,a.v.x,a.v.y,a.v.z)
 v.fromBufferAttribute(normal,i).lerp(a.n.normalize(),a.w).normalize()
 normal.setXYZ(i,v.x,v.y,v.z)
 }
}

// Lay out each hand in its own rest-space patch. The same joints drive both
// the skinning and the placement of creases, so the detail follows the pose.
function skinDetail(mesh,full){
 const g=mesh.geometry,attr=g.attributes.skinIndex,bones=mesh.skeleton.bones
 const count=attr.count,uv=new Float32Array(count*2),mask=new Float32Array(count)
 const c=document.createElement('canvas'),size=768,n=full?2:1
 c.width=n*size;c.height=size
 const ctx=c.getContext('2d')
 ctx.fillStyle='#edc7b4';ctx.fillRect(0,0,c.width,size)
 let seed=27513
 const noise=()=>((seed=seed*16807%2147483647)/2147483647)
 const names=['Thumb','Index','Middle','Ring','Pinky']
 const joint=name=>bones.find(b=>b.name===name)||mesh.parent.getObjectByName(name)
 for(let h=0;h<n;h++){
 const prefix=full?(h?'RightHand':'LeftHand'):''
 const wrist=joint(prefix||'wrist')
 const p0=wrist.getWorldPosition(new V())
 const rows=names.map(f=>[0,1,2].map(k=>{
 const id=full?prefix+f+(k+1):f.toLowerCase()+(f==='Thumb'?'':'-finger')+'-phalanx-'+['proximal','intermediate','distal'][k]
 return joint(id)?.getWorldPosition(new V())
 }).filter(Boolean))
 const Y=rows[2][0].clone().sub(p0).normalize()
 const X=rows[1][0].clone().sub(rows[4][0]).projectOnPlane(Y).normalize()
 const project=p=>{
 const delta=p.clone().sub(p0)
 return [size*.46+delta.dot(X)*3050,size*.895-delta.dot(Y)*3050]
 }
 for(let i=0;i<count;i++){
 const p=mesh.getVertexPosition(i,new V()).applyMatrix4(mesh.matrixWorld)
 const dist=p.distanceTo(p0)
 if(full&&dist>.248)continue
 const [x,y]=project(p)
 uv[i*2]=(x+h*size)/c.width;uv[i*2+1]=y/size
 mask[i]=full?T.MathUtils.smoothstep(p.clone().sub(p0).dot(Y),-.025,.011):1
 }
 ctx.save();ctx.translate(size*h,0)
 const blush=(x,y,r,color)=>{
 const a=ctx.createRadialGradient(x,y,0,x,y,r)
 a.addColorStop(0,color);a.addColorStop(1,'rgba(208,94,74,0)')
 ctx.fillStyle=a;ctx.fillRect(x-r,y-r,2*r,2*r)
 }
 function line(x,y,u,v,z,w,color,width){
 ctx.beginPath();ctx.moveTo(x,y);ctx.quadraticCurveTo(u,v,z,w)
 ctx.strokeStyle=color;ctx.lineWidth=width;ctx.lineCap='round';ctx.stroke()
 }
 blush(356,556,158,'#ffede07a')
 for(let j=0;j<185;j++)blush(104+noise()*560,noise()*size,10+noise()*46,noise()>.46?'#ce827214':'#fff3ea24')
 // Shallow dorsal veins branch between the metacarpals. Offset the two
 // sides of each vein to catch the grazing light, keeping the palm clear.
 const knuckles=rows.slice(1).map(r=>project(r[0]))
 function vein(points,w){
 for(const [dx,dy,r,c,blur] of [[-4,1,2.1,'#8c503633',5],[0,0,1.2,'#58837429',2.2],[3,-1,.85,'#fff4db63',2]]){
 ctx.filter='blur('+blur+'px)'
 ctx.beginPath()
 ctx.moveTo(points[0][0]+dx,points[0][1]+dy)
 for(let j=1;j<points.length;j++){
 const [x,y]=points[j],next=points[j+1]||points[j]
 ctx.quadraticCurveTo(x+dx,y+dy,(x+next[0])*.5+dx,(y+next[1])*.5+dy)
 }
 ctx.strokeStyle=c;ctx.lineCap='round';ctx.lineWidth=r*w;ctx.stroke()
 }
 ctx.filter='none'
 }
 const split=356+(full&&h?14:-10),join=knuckles[1][1]+92
 vein([[343,717],[338,649],[split+12,618],[split,join+26],[split+25,join],[knuckles[1][0]+26,knuckles[1][1]+40]],5.6)
 vein([[split+3,join+20],[split-16,join+5],[split-30,join-32],[knuckles[2][0]-27,knuckles[2][1]+28]],3.7)
 vein([[421,652],[410,604],[431,566],[422,join+8],[knuckles[0][0]+8,knuckles[0][1]+40]],4.7)
 vein([[280,695],[297,637],[274,602],[285,548],[knuckles[3][0]+12,knuckles[3][1]+26]],4)
 for(const [j,row] of rows.entries()){
 const pts=row.map(project)
 const [bx,by]=pts[0]
 if(j>0){
 const x=350+(bx-350)*.46+(noise()-.5)*19
 ctx.filter='blur(7px)'
 line(x,692,x,592,bx,by,'#985c4d42',13)
 line(x+11,692,x+12,577,bx+7,by,'#fff4e468',13)
 ctx.filter='blur(2px)'
 const dx=(noise()-.5)*48
 line(x,645,x+dx,581,bx,by+22,'#497a7517',3.4)
 line(x,649,x+dx+3,582,bx+2,by+23,'#fff0dd22',1.4)
 ctx.filter='none'
 }
 for(const [k,[x,y]] of pts.entries()){
 const next=pts[k+1]||pts[k-1]
 if(!next)continue
 const direction=k===pts.length-1?-1:1
 const angle=Math.atan2(direction*(next[0]-x),direction*(y-next[1]))
 ctx.save();ctx.translate(x,y);ctx.rotate(angle)
 const w=(k?20:26)*(j===4?.8:1)
 blush(0,2,w*1.75,k?'#d6796173':'#cd715668')
 blush(-3,-w*.75,w,'#ffdfd074')
 blush(0,-34,w*1.55,'#f6c6b447')
 if(k===2)blush(0,-28,w*1.6,'#dc84747a')
 for(let a=-2;a<=2;a++){
 const r=(.28+noise()*.51)*w,dy=a*3.45+noise()*3,bow=1.5+noise()*4
 line(-r,dy+1.4,0,dy+bow+1,r,dy+.8,'#ffe5cc65',1.3)
 line(-r,dy,0,dy+bow,r,dy-.8,Math.abs(a)<2?'#8b43394a':'#a64e4532',.6+noise()*.6)
 }
 ctx.restore()
 }
 }
 ctx.restore()
 }
 const pixels=ctx.getImageData(0,0,c.width,size),d=pixels.data
 for(let i=0;i<d.length;i+=4){
 const grain=(noise()+noise()-1)*9-(noise()>.955?10:0)
 for(let j=0;j<3;j++)d[i+j]+=grain
 }
 ctx.putImageData(pixels,0,0)
 const texture=new T.CanvasTexture(c)
 texture.flipY=false;texture.colorSpace=T.SRGBColorSpace;texture.anisotropy=4;texture.channel=1
 g.setAttribute('uv1',new T.BufferAttribute(uv,2))
 g.setAttribute('handMask',new T.BufferAttribute(mask,1))
 const m=mesh.material
 m.bumpMap=texture;m.bumpScale=.000105;m.roughness=.57;m.metalness=0
 m.onBeforeCompile=shader=>{
 skinShader(shader)
 shader.vertexShader='attribute float handMask; varying float handWeight;\n'+shader.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\nhandWeight=handMask;')
 shader.fragmentShader='varying float handWeight;\n'+shader.fragmentShader.replace('#include <map_fragment>',`#include <map_fragment>
 vec3 flesh=texture2D(bumpMap,vBumpMapUv).rgb;
 vec4 pores=skinTexture(vBumpMapUv*vec2(250.*${n}.,250.));
 diffuseColor.rgb=mix(diffuseColor.rgb,flesh*skinTint(pores),handWeight);`).replace('#include <normal_fragment_maps>',`
 #include <normal_fragment_maps>
 normal=skinNormal(normal,-vViewPosition,vBumpMapUv,pores.xy*.54*handWeight);`)
 }
 m.needsUpdate=true
}
const polish=new T.MeshPhysicalMaterial({vertexColors:true,side:T.DoubleSide,roughness:.428,clearcoat:.18,clearcoatRoughness:.318})
// Project a rounded nail bed onto each distal phalanx in bind pose.
export function manicure(skin,segments,followSkin=false){
 const updates=[]
 skin.updateWorldMatrix(true,false)
 skinDetail(skin,followSkin)
 const geometry=skin.geometry,indices=geometry.index?.array
 const points=Array.from({length:geometry.attributes.position.count},(_,i)=>skin.getVertexPosition(i,new V()).applyMatrix4(skin.matrixWorld))
 for(const [bone,tip,normal,width] of segments){
 const inv=bone.matrixWorld.clone().invert(),forward=bone.worldToLocal(tip.getWorldPosition(new V()))
 const reach=forward.length();forward.normalize()
 const up=normal.clone().addScaledVector(forward,-normal.dot(forward)).normalize()
 const across=forward.clone().cross(up).normalize()
 const local=points.map((v,index)=>{
 const a=v.clone().applyMatrix4(inv)
 const pt=new V(a.dot(across),a.dot(forward),a.dot(up));pt.id=index;return pt
 })
 const faces=[]
 for(let i=0;i<(indices?.length??local.length);i+=3){
 const f=[0,1,2].map(k=>local[indices?indices[i+k]:i+k])
 if(f.some(v=>Math.abs(v.x)<width*1.55&&v.y>-.006&&v.y<reach+.018&&v.z>-.004))faces.push(f)
 }
 const ray=new T.Ray(new V(),new V(0,0,-1)),hit=new V()
 const anchors=[]
 let best
 function surface(x,y){
 ray.origin.set(x,y,.014)
 let height=-1
 best=null
 for(const face of faces){
 const [a,b,c]=face
 if(ray.intersectTriangle(a,b,c,false,hit)&&hit.z>height){height=hit.z;best=face}
 }
 return height
 }
 let end=reach+.018
 while(end>0&&surface(0,end)<.001)end-=.00035
 if(end<.005)continue
 // Measure each longitudinal strip of the nail against the distal phalanx.
 // Turn the front down onto the pulp and leave the perimeter flush.
 const geo=new T.PlaneGeometry(1,1,32,36),p=geo.attributes.position,colors=[]
 const thumb=width>.012,smooth=T.MathUtils.smoothstep
 function span(s,y){
 let a=0,b=width*.94
 for(let j=0;j<11;j++){
 const mid=(a+b)*.5
 if(surface(mid*s,y)>.00015)a=mid
 else b=mid
 }
 return a
 }
 const bed=end*.625,outer=span(1,bed),inner=span(-1,bed)
 const half=T.MathUtils.clamp((outer+inner)*.448,width*.566,width*.78)
 const shift=T.MathUtils.clamp((outer-inner)*.47,-.0015,.0015)
 const base=Math.max(.0016,end-Math.max(half*2.78,width*(thumb?1.54:1.81)))
 // The thumb and little finger taper asymmetrically. Fit the end of the
 // nail to the axis of the narrowing fingertip instead of the wrist axis.
 const left=span(-1,end*.88),right=span(1,end*.88)
 const crown=followSkin?(right-left)*.48:shift
 const tipHalf=followSkin?Math.min(half*.863,(left+right)*.398):half*.908
 const ends=[]
 for(let k=0;k<=32;k++){
 const u=k/16-1,x=crown+u*tipHalf
 let lo=bed,hi=end+.002
 const lip=followSkin?Math.max(.0014,surface(x,bed)*(.45-.1*u*u)):.0011
 for(let j=0;j<12;j++){
 const y=(lo+hi)*.5
 if(surface(x,y)>lip)lo=y
 else hi=y
 }
 ends.push(lo)
 }
 const front=ends.map((cap,k)=>{
 let y=0,total=0
 for(let i=Math.max(0,k-3);i<=Math.min(32,k+3);i++){
 const w=4-Math.abs(k-i)
 y+=w*ends[i];total+=w
 }
 return Math.min(cap,y/total)-(followSkin?.00026:.000085)
 })
 const rose=new T.Color(0xd58c87),pearl=new T.Color(0xffdacf),rim=new T.Color(0xf3cec1)
 const fold=new T.Color(0xae6962)
 for(let i=0;i<p.count;i++){
 const u=p.getX(i)*2,t=p.getY(i)+.5,a=Math.abs(u)
 const x=followSkin?T.MathUtils.lerp(shift+u*half*(.934+.066*Math.sin(Math.PI*t)),crown+u*tipHalf,smooth(t,.39,.935)):
 shift+u*half*(.943+.057*Math.sin(Math.PI*t)-.035*t**6)
 const corner=1-Math.sqrt(Math.max(0,1-u*u))
 const start=base+half*(.48*corner+.184*u*u)
 const y=T.MathUtils.lerp(start,front[i%33]-.00029*corner,1-(1-t)**1.23)
 const border=Math.min(t,1-a,1-t)
 const z=surface(x,y)
 const offset=.00005+(.00013+.00024*(1-u*u)+.000124*Math.sin(Math.PI*t))*smooth(border,0,.143)
 if(followSkin&&best&&z>0){
 const weights=T.Triangle.getBarycoord(new V(x,y,z),...best,new V())
 // At the steep distal edge a purely dorsal offset disappears into the tip.
 const delta=up.clone().multiplyScalar(offset).addScaledVector(forward,.00011*smooth(t,.84,1))
 anchors.push({i,ids:best.map(v=>v.id),weights:weights.toArray(),delta})
 }
 const out=across.clone().multiplyScalar(x).addScaledVector(forward,y).addScaledVector(up,Math.max(0,z)+offset)
 p.setXYZ(i,out.x,out.y,out.z)
 // A faint lunula under translucent keratin, with a soft pink transition
 // to the narrow ivory tip and recessed lateral folds.
 const edge=smooth(t,.918,.996)
 const moon=(1-smooth(t,(thumb?.102:.054)*(1-u*u),(thumb?.198:.127)*(1-u*u)+.018))*smooth(t,0,.045)
 const tint=.225+.143*(1-a*a)+.066*(1-t)+moon*(thumb?.34:.2)
 const color=rose.clone().lerp(pearl,tint)
 color.lerp(fold,(1-smooth(Math.min(t,1-a),0,.088))*.28)
 color.lerp(rose,.18*Math.exp(-(((t-.87)/.064)**2)))
 color.lerp(rim,edge*.19)
 color.multiplyScalar(.977+.021*(1-u*u)+.007*Math.sin(u*43+t*.54))
 colors.push(...color.toArray())
 }
 geo.setAttribute('color',new T.Float32BufferAttribute(colors,3))
 geo.computeVertexNormals()
 const nail=new T.Mesh(geo,polish);nail.name='Natural nail';bone.add(nail)
 if(anchors.length){
 // Anchor the nail to its own skin triangles, including pad compression.
 // Cache in the distal joint's frame so whole-arm motion costs no mesh uploads.
 const verts=new Map(),v=new V()
 for(const a of anchors)for(const id of a.ids)if(!verts.has(id))verts.set(id,new V())
 for(const a of anchors)a.corners=a.ids.map(id=>verts.get(id))
 const previous=Array.from(verts,()=>new V())
 updates.push(()=>{
 inv.copy(bone.matrixWorld).invert().multiply(skin.matrixWorld)
 let changed=false,k=0
 for(const [id,pt] of verts){
 skin.getVertexPosition(id,pt).applyMatrix4(inv)
 if(pt.distanceToSquared(previous[k++])>4e-10)changed=true
 }
 if(!changed)return
 k=0
 for(const pt of verts.values())previous[k++].copy(pt)
 for(const {i,corners,weights,delta} of anchors){
 v.copy(delta)
 for(let j=0;j<3;j++)v.addScaledVector(corners[j],weights[j])
 p.setXYZ(i,v.x,v.y,v.z)
 }
 p.needsUpdate=true;geo.computeVertexNormals()
 })
 }
 }
 return ()=>{for(const update of updates)update()}
}

// A turned shirt edge, recessed opening and tailored sleeve share one mesh.
// The shirt and lining follow the elliptical cross section of each wrist.
const sleeveMat=new T.MeshStandardMaterial({vertexColors:true,roughness:.84,side:T.DoubleSide})
function tailoredSleeve(side){
 const rows=[
 [-.006,.024,0x514f50],[-.014,.028,0x9aaab9],[-.015,.033,0xb9c8d7],
 [-.014,.035,0x8ba4bb],[-.012,.0352,0x7993af],[-.01,.0352,0x536c87],
 [-.0095,.0352,0x90a8bf],[-.004,.0352,0x718aa6],[.007,.036,0x41536d],
 [.008,.037,0x26252d],[.006,.041,0x423f4a],[.007,.043,0x35333d],
 [.009,.044,0x302e38],[.012,.044,0x25232d],[.013,.044,0x403b45],
 [.019,.044,0x35313a],[.032,.044,0x312e37],[.049,.046,0x393740],
 [.058,.047,0x2b2930],[.067,.046,0x34303a],[.085,.048,0x39353c],
 [.119,.05,0x343139],[.185,.055,0x343139],[.53,.064,0x343139]]
 const p=[],colors=[],indices=[],N=80
 rows.forEach(([z,r,c],j)=>{
 const color=new T.Color(c)
 for(let k=0;k<N;k++){
 const a=k*2*Math.PI/N,x=Math.cos(a),y=Math.sin(a)
 const fold=.012*Math.sin(7*a+side*z*24)+.008*Math.sin(13*a+z*33)
 const radius=r*(1+fold*(j>10?1:.3))
 const shade=(1-.2*Math.max(0,-y))*(j===5&&k%2?.76:1)
 p.push(1.09*radius*x,.81*radius*y,z+.002*x*side+.001*Math.sin(3*a))
 colors.push(color.r*shade,color.g*shade,color.b*shade)
 if(j){
 const u=j*N+k,v=j*N+(k+1)%N
 indices.push(u-N,v-N,u,v-N,v,u)
 }
 }
 })
 const geometry=new T.BufferGeometry()
 geometry.setAttribute('position',new T.Float32BufferAttribute(p,3))
 geometry.setAttribute('color',new T.Float32BufferAttribute(colors,3))
 geometry.setIndex(indices);geometry.computeVertexNormals()
 return new T.Mesh(geometry,sleeveMat)
}
function prepare(root,s){
 const pivot=new T.Group(),align=new T.Group()
 pivot.add(align);align.add(root)
 root.position.copy(root.getObjectByName('wrist').position).negate()
 align.quaternion.setFromRotationMatrix(new T.Matrix4().makeBasis(new V(0,s,0),new V(0,0,1),new V(s,0,0)))
 const skin=new T.MeshStandardMaterial({color:0xffdac4,roughness:.56,emissive:0x341508,emissiveIntensity:.22})
 root.traverse(o=>{if(o.isMesh){o.material=skin;o.frustumCulled=false}})
 const thumb=root.getObjectByName('thumb-metacarpal')
 const chain=[thumb,...['thumb-phalanx-proximal','thumb-phalanx-distal','thumb-tip'].map(n=>root.getObjectByName(n))]
 for(let k=1;k<chain.length;k++)chain[k-1].attach(chain[k])
 const opposition=chain.slice(0,3).map((bone,k)=>({bone,rest:bone.quaternion.clone(),direction:chain[k+1].position.clone().normalize()}))
 const joints=[],segments=[]
 const addNail=(end,tip,w)=>segments.push([end,tip,new V(0,1,0).applyQuaternion(end.getWorldQuaternion(new Q()).invert()),w])
 addNail(root.getObjectByName('thumb-phalanx-distal'),root.getObjectByName('thumb-tip'),.013)
 for(const [i,name] of ['index','middle','ring','pinky'].entries()){
 const chain=['proximal','intermediate','distal','tip'].map(n=>root.getObjectByName(name+'-finger-'+(n==='tip'?n:'phalanx-'+n)))
 for(let k=1;k<chain.length;k++)chain[k-1].attach(chain[k])
 const tip=chain[3],end=chain[2]
 addNail(end,tip,[.0101,.0105,.0096,.0079][i])
 for(const [k,bone] of chain.slice(0,3).entries()){
 const axis=new V(1,0,0).applyQuaternion(bone.getWorldQuaternion(new Q()).invert())
 joints.push({bone,axis,i,k,rest:bone.quaternion.clone()})
 }
 }
 let skinMesh
 root.traverse(o=>{if(o.isSkinnedMesh)skinMesh=o})
 pivot.updateMatrixWorld(true);refineFingers(skinMesh,true);manicure(skinMesh,segments)
 pivot.add(tailoredSleeve(s))
 const bell=weight();pivot.add(bell);bell.position.set(0,-.042,-.081)
 return {pivot,joints,s,bell,thumb,opposition}
}
// Segment axes differ in each mirrored hand. Aim the thumb in wrist space
// after posing its parent, so wrist roll never changes the contact point.
function oppose(h,profile,amount){
 const q=h.pivot.getWorldQuaternion(new Q())
 h.opposition.forEach(({bone,rest,direction},i)=>{
 const [x,y,z]=profile[i]
 const dir=new V(h.s*x,y,z).normalize().applyQuaternion(q).applyQuaternion(bone.parent.getWorldQuaternion(new Q()).invert())
 bone.quaternion.setFromUnitVectors(direction.clone().applyQuaternion(rest),dir).multiply(rest).slerp(rest,1-amount)
 })
}
const grasp={
 run:[[.73,1.07,.64],[.81,1.21,.77],[.82,1.16,.78],[.69,1.08,.72]],
 bar:[[.94,1.41,.95],[.923,1.364,.98],[.83,1.32,.86],[.389,1.13,.91]],
 cup:[[.437,.76,.43],[.579,.818,.485],[.476,.71,.5],[.316,.59,.4]],
 food:[[.308,.445,.25],[.342,.41,.24],[.21,.316,.23],[.21,.31,.18]]
}
const thumbs={
 run:[[-.36,-.77,-.49],[.16,-.6,-.84],[.52,-.17,-.88]],
 bar:[[-.39,-.8,-.25],[.3,-.52,-.81],[.45,-.05,-.94]],
 cup:[[-.11,-1,.57],[.32,-1,.03],[.61,-.74,-.31]],
 food:[[-.53,-1,.15],[-.49,-1,-.48],[-.45,-1,-.41]],
 loose:[[-.66,-.56,-.62],[-.32,-.49,-.83],[.06,-.45,-.92]]
}
export function playerHands(models,drink,glass,takes){
 const layer=new T.Scene(),eye=new T.PerspectiveCamera(66,1,.008,3)
 layer.add(glass,new T.HemisphereLight(0xfffcf8,0xe6e1e0,1.96))
 const key=new T.DirectionalLight(0xfff8f4,1.29);key.position.set(-1,3,1);layer.add(key)
 const hands=models.map((model,i)=>prepare(model,i?1:-1))
 for(const h of hands)layer.add(h.pivot)
 const smooth=T.MathUtils.smootherstep
 function track(id,index,i){
 const a=takes[id],k=6*i
 return new V().fromArray(a[Math.floor(index)],k).lerp(new V().fromArray(a[Math.ceil(index)],k),index%1).multiplyScalar(.001)
 }
 let inspection=0,pumping=0
 return (renderer,cam,t,dt)=>{
 const a=drink.action,u=a?.age||0,type=a?.type
 const inspect=drink.inspect&&!drink.kind&&!a&&!drink.gear
 inspection=drink.kind||a||drink.gear?0:T.MathUtils.clamp(inspection+dt*(inspect?2.8:-3.4),0,1)
 const gait=drink.avatar?.userData.gait
 const free=!a&&!drink.kind&&!drink.gear&&!drink.crouch&&drink.jumpFrame==null
 const run=free&&gait?gait.run*gait.weight*smooth(cam.rotation.x,-.57,-.19):0
 pumping=free?T.MathUtils.damp(pumping,run,18,dt):0
 if(!inspection&&!drink.kind&&type!=='lift'&&type!=='eat'&&pumping<.015)return
 eye.aspect=cam.aspect;eye.updateProjectionMatrix()
 const sip=drink.elapsed
 const lift=smooth(sip,0,.72)*(1-smooth(sip,1.3,1.82))
 glass.scale.set(.68,1,.68);glass.visible=!!drink.kind
 if(glass.visible){
 const m=track('79_38',15+105*smooth(sip,0,1.86),1)
 glass.position.set(.111+.24*m.x,-.097+.13*(m.y+.26)-.225*(1-smooth(drink.held,0,.42)),-.34+.11*m.z)
 glass.position.lerp(new V(.009,-.082,-.19),lift)
 if(gait?.weight){
 const step=gait.phase*2*Math.PI,sway=gait.weight*(1-lift)
 glass.position.x+=.016*sway*Math.sin(step-.5)
 glass.position.y+=.011*sway*Math.sin(step*2-.7)
 }
 glass.position.y+=.003*Math.sin(t*2)*(1-lift)-.31*smooth(sip,1.54,1.86)
 glass.rotation.x=.99*smooth(sip,.34,.95)*(1-smooth(sip,1.2,1.62))
 glass.pour(drink.kind,1-smooth(sip,.56,1.34),t)
 }
 for(const [index,h] of hands.entries()){
 const {pivot,s,joints,bell}=h
 pivot.visible=!glass.visible||s===1
 if(!pivot.visible)continue
 bell.visible=type==='lift'
 let pose='loose',hold=1,effort=0
 const raise=smooth(inspection,.04*index,1-.05*(1-index))
 if(inspection){
 const turn=Math.sin(t*1.65+s*.61)
 pivot.position.set(s*(.169-.058*raise),-.102+.009*Math.sin(t*1.9+s)-.27*(1-raise),-.252+.045*raise+.008*turn)
 pivot.rotation.set(.36+raise*(1.14+.043*turn),s*(.158-.048*turn),s*(.082+.105*Math.cos(t*1.5+s*.59)),'YXZ')
 hold=.47+.16*turn
 }else if(pumping>.01){
 // Left contact in the leg cycle coincides with the right arm driving forward.
 const phase=(gait.phase-.068*gait.cadence/120)*2*Math.PI
 const forward=.5+.5*s*Math.cos(phase+.29)
 const drive=pumping*forward
 pivot.position.set(s*(.241-.105*drive),-.43+.234*drive,-.137-.146*drive)
 pivot.rotation.set(.16+.32*drive,s*(.16+.21*drive),-s*(1.35+.09*Math.sin(phase)),'YXZ')
 hold=.86+.12*forward;pose='run'
 }else if(bell.visible){
 pose='bar';bell.setWeight(a.kg)
 const phase=((a.releaseAt??u)+2-.046*index)%2
 const m=track('79_93',11+54*(smooth(phase,0,.94)-smooth(phase,1,2)),index)
 const curl=T.MathUtils.clamp((m.y+.53)/.62,0,1)*(1-(a.lower||0)),angle=-.5+curl*1.72
 effort=Math.sin(Math.PI*curl)
 pivot.position.set(s*(.198+.11*Math.abs(m.x)),-.245+.246*Math.sin(angle)-.29*(1-smooth(u,0,.48))-.32*(a.lower||0),-.318-.27*Math.cos(angle)+m.z*.08)
 pivot.rotation.set(.32+angle,-s*(.065+.053*effort),s*(2.24+.72*curl),'YXZ')
 }else if(glass.visible){
 pose='cup'
 pivot.position.copy(glass.position).add(new V(.078,.003,.080).applyQuaternion(glass.quaternion))
 pivot.rotation.set(.03,.015,-1.54,'YXZ');pivot.quaternion.premultiply(glass.quaternion)
 effort=lift
 }else if(type==='eat'){
 pose='food';hold=a.grasp
 const approach=smooth(hold,.31,1)
 pivot.position.copy(a.foodView).add(new V(s*(.14+.064*(1-hold)),.044-.179*(1-smooth(hold,0,.38))+.04*Math.sin(Math.PI*hold),.086+.334*(1-approach)).applyQuaternion(a.foodRotation))
 pivot.quaternion.copy(a.foodRotation).multiply(new Q().setFromEuler(new T.Euler(-.018,-s*.038,-s*1.69,'YXZ')))
 }
 pivot.scale.set(1-.076*raise,1-.035*raise,1+.057*raise)
 oppose(h,thumbs[pose],hold)
 for(const {bone,axis,rest,i,k} of joints){
 const wave=.5+.5*Math.sin(2.7*t+.66*i-.34*k+s*.7)
 const loose=[.13,.19,.095][k]*(.7+i*.21+wave*.53)*(1-.68*raise)
 const bend=pose==='loose'?loose:T.MathUtils.lerp(loose,grasp[pose][i][k]-(pose==='bar'&&i===0&&s<0?.04:0)+.003*effort*(k===1?1:.5),smooth(hold,.03*(3-i),1))
 bone.quaternion.copy(rest).multiply(new Q().setFromAxisAngle(axis,-bend))
 }
 }
 // Food is in the main scene. Share the depth buffer so the far fingers
 // disappear behind it and the tabletop occludes the returning wrists.
 const auto=renderer.autoClear
 renderer.autoClear=false
 if(type==='eat'){
 eye.projectionMatrix.copy(cam.projectionMatrix)
 eye.projectionMatrixInverse.copy(cam.projectionMatrixInverse)
 }else renderer.clearDepth()
 renderer.render(layer,eye);renderer.autoClear=auto
 }
}

// Near-field employee skin. Fit each nail directly to the subdivided
// fingertip in bind space and carry over the underlying bone weights.
const detailedArms=new WeakMap()
export function closeArms(mesh,base){
 if(detailedArms.has(base))return detailedArms.get(base)
 const proxy={geometry:base,skeleton:mesh.skeleton}
 subdivide(proxy,true,false)
 const src=proxy.geometry,{position,skinIndex,skinWeight}=src.attributes
 const data={}
 for(const [name,a] of Object.entries(src.attributes))data[name]=Array.from(a.array)
 // Signed distance along the nearest phalanx in the bind pose. Creases
 // and knuckle volume follow the actual joints rather than a screen mask.
 const crease=new Float32Array(position.count)
 const joints=mesh.skeleton.boneInverses.map(m=>new V().setFromMatrixPosition(m.clone().invert()))
 const v=new V(),axis=new V()
 for(let i=0;i<position.count;i++){
  const k=skinIndex.getX(i)
  if(!/Hand(Thumb|Index|Middle|Ring|Pinky)[123]$/.test(mesh.skeleton.bones[k].name))continue
  v.fromBufferAttribute(position,i).sub(joints[k])
  axis.subVectors(joints[k+1],joints[k]).normalize()
  const d=v.dot(axis)*1000
  const dist=mesh.skeleton.bones[k].name.endsWith('3')?d:Math.min(Math.abs(d),Math.abs(d-joints[k].distanceTo(joints[k+1])*1000))
  const t=Math.exp(-((dist/4.45)**2))
  crease[i]=t
  if(i>=base.attributes.position.count){
   const normal=src.attributes.normal
   const bump=t*.00057
   for(let j=0;j<3;j++)data.position[3*i+j]+=normal.getComponent(i,j)*bump
  }
 }
 const index=Array.from(src.index.array),count=index.length
 const bones=mesh.skeleton.bones,point=k=>new V().fromBufferAttribute(position,k)
 const ends=new Map()
 for(let j=0;j<count;j+=3){
  const k=index[j],id=skinIndex.getX(k)
  if(!/Hand(Thumb|Index|Middle|Ring|Pinky)3$/.test(bones[id].name))continue
  if(!ends.has(id))ends.set(id,[])
  ends.get(id).push(index.slice(j,j+3).map(i=>({i,p:point(i)})))
 }
 for(const [id,faces] of ends){
  const inv=mesh.skeleton.boneInverses
  const origin=new V().setFromMatrixPosition(inv[id].clone().invert())
  const axis=new V().setFromMatrixPosition(inv[id+1].clone().invert()).sub(origin)
  const forward=axis.clone().normalize(),thumb=bones[id].name.includes('Thumb')
  const up=new V(0,thumb?.18:1,thumb?1:0).projectOnPlane(forward).normalize()
  const cross=forward.clone().cross(up).normalize()
  const ray=new T.Ray(),hit=new V()
  ray.direction.copy(up).negate()
  function sample(x,y){
   ray.origin.copy(origin).addScaledVector(cross,x).addScaledVector(forward,y).addScaledVector(up,.016)
   let best=null,d=.016
   for(const face of faces){
    const [a,b,c]=face
    if(ray.intersectTriangle(a.p,b.p,c.p,false,hit)&&ray.origin.distanceTo(hit)<d){
     d=ray.origin.distanceTo(hit)
     best={p:hit.clone(),face,weights:T.Triangle.getBarycoord(hit,a.p,b.p,c.p,new V()).toArray()}
    }
   }
   return best
  }
  let end=axis.length()+.007
  while(end>.006&&!sample(0,end))end-=.00025
  const span=sign=>{
   let x=0
   while(x<.010&&sample(sign*(x+.00025),end*.59))x+=.00025
   return x
  }
  const left=span(-1),right=span(1),mid=(right-left)*.43,width=(left+right)*.37
  if(width<.002)continue
  const base=Math.max(.001,end-width*2.9-.001)
  const rows=[]
  for(let j=0;j<=12;j++){
   const row=[],t=j/12
   for(let k=0;k<=12;k++){
    const u=k/6-1,corner=1-Math.sqrt(1-u*u)
    const x=mid+u*width*(.92+.08*Math.sin(t*Math.PI))
    const y=T.MathUtils.lerp(base+corner*.0024,end-.00135-.0014*corner,t)
    const a=sample(x,y)
    if(!a){row.push(-1);continue}
    const pad=Math.min(t,1-t,1-Math.abs(u))
    a.p.addScaledVector(up,.00009+.00034*T.MathUtils.smoothstep(pad,0,.18))
    row.push(data.position.length/3)
    data.position.push(...a.p.toArray())
    const weights=new Map()
    a.face.forEach(({i},n)=>{
     for(let l=0;l<4;l++){
      const key=skinIndex.getComponent(i,l),w=skinWeight.getComponent(i,l)*a.weights[n]
      if(w>0)weights.set(key,(weights.get(key)||0)+w)
     }
    })
    const influences=[...weights].sort((a,b)=>b[1]-a[1]).slice(0,4)
    const total=influences.reduce((sum,item)=>sum+item[1],0)
    for(let l=0;l<4;l++){
     const [key,w]=influences[l]||[0,0]
     data.skinIndex.push(key);data.skinWeight.push(w/total)
    }
    const light=.03*(1-u*u)+.18*T.MathUtils.smoothstep(t,.89,1)+.06*Math.exp(-(((t-.12)/.08)**2))
    data.color.push(.96+light,.67+light,.83+light)
    if(!j||!k)continue
    const a0=rows[j-1][k-1],b0=rows[j-1][k],c0=row[k-1],d0=row[k]
    if(Math.min(a0,b0,c0,d0)>=0)index.push(a0,b0,c0,b0,d0,c0)
   }
   rows.push(row)
  }
 }
 const g=new T.BufferGeometry()
 for(const key of ['position','color','skinIndex','skinWeight']){
  const Attr=key==='skinIndex'?T.Uint16BufferAttribute:T.Float32BufferAttribute
  g.setAttribute(key,new Attr(data[key],src.attributes[key].itemSize))
 }
 g.setIndex(index);g.computeVertexNormals()
 const folds=new Float32Array(data.position.length/3)
 folds.set(crease)
 g.setAttribute('knuckle',new T.BufferAttribute(folds,1))
 g.userData.contactCount=base.attributes.position.count
 detailedArms.set(base,g)
 return g
}

// Extract only small-scale skin information from clean patches of the
// bundled albedo. No eyes, lips, hair or facial outlines enter the tile.
// RG are surface gradients, B is luminance residual, A is warm/cool variation.
const dermis={value:null}
export function prepareSkin(image){
 if(dermis.value)return
 const canvas=document.createElement('canvas'),n=128
 canvas.width=canvas.height=n
 const ctx=canvas.getContext('2d',{willReadFrequently:true})
 const heights=new Float32Array(n*n),warmth=new Float32Array(n*n)
 for(const [x,y,ox,oy] of [[225,438,0,0],[451,201,64,0],[655,430,0,64],[425,192,64,64]]){
  ctx.drawImage(image,x,y,n,n,0,0,n,n)
  const a=ctx.getImageData(0,0,n,n).data
  for(let j=0;j<n;j++)for(let i=0;i<n;i++){
   const k=(i+j*n)*4,r=a[k],g=a[k+1],b=a[k+2]
   const l=((j+oy)%n)*n+(i+ox)%n
   const t=Math.sin(i*Math.PI/n)**2*Math.sin(j*Math.PI/n)**2
   heights[l]+=((r+2*g+b)*.25-137)*t
   warmth[l]+=(r-g-52)*t
  }
 }
 const at=(x,y)=>((x+n)%n)+n*((y+n)%n)
 const out=new Uint8ClampedArray(n*n*4)
 for(let j=0;j<n;j++)for(let i=0;i<n;i++){
  const k=at(i,j)
  let mean=0,warm=0
  for(let y=-6;y<=6;y+=2)for(let x=-6;x<=6;x+=2){
   const h=at(i+x,j+y);mean+=heights[h];warm+=warmth[h]
  }
  out[k*4]=128+(heights[at(i-1,j)]-heights[at(i+1,j)])*6
  out[k*4+1]=128+(heights[at(i,j-1)]-heights[at(i,j+1)])*6
  out[k*4+2]=128+(heights[k]-mean/49)*9
  out[k*4+3]=128+(warmth[k]-warm/49)*10
 }
 const texture=new T.DataTexture(new Uint8Array(out.buffer),n,n)
 texture.wrapS=texture.wrapT=T.RepeatWrapping
 texture.generateMipmaps=true;texture.magFilter=T.LinearFilter;texture.minFilter=T.LinearMipmapLinearFilter
 texture.needsUpdate=true;dermis.value=texture
}
export function skinShader(shader){
 shader.uniforms.dermis=dermis
 shader.fragmentShader=`
 uniform sampler2D dermis;
 vec4 skinTexture(vec2 mm){
  vec4 a=texture2D(dermis,mm/46.)-.5;
  mat2 rot=mat2(.8,.6,-.6,.8);
  vec4 b=texture2D(dermis,rot*mm/19.+.25)-.5;
  return .82*a+.69*vec4(b.xy*rot,b.zw);
 }
 vec3 skinTint(vec4 micro){
  return vec3(1.)+micro.z*.348+vec3(.078,-.126,-.081)*micro.w;
 }
 vec3 skinNormal(vec3 n,vec3 viewPos,vec2 uv,vec2 slope){
  vec3 x=dFdx(viewPos),y=dFdy(viewPos);
  vec3 t=cross(y,n),b=cross(n,x);
  vec3 du=t*dFdx(uv.x)+b*dFdy(uv.x);
  vec3 dv=t*dFdx(uv.y)+b*dFdy(uv.y);
  float scale=inversesqrt(max(1.e-18,max(dot(du,du),dot(dv,dv))));
  return normalize(n+scale*(du*slope.x+dv*slope.y));
 }
 `+shader.fragmentShader
}
export function armSkin(mat){
 mat.onBeforeCompile=shader=>{
  skinShader(shader)
  shader.vertexShader='attribute float knuckle; varying float jointFold; varying vec3 skinRest;\n'+shader.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\n jointFold=knuckle;skinRest=vec3(abs(position.x),position.y-1.453,position.z)*1000.;')
  shader.fragmentShader='varying float jointFold; varying vec3 skinRest;\n'+shader.fragmentShader.replace('#include <color_fragment>',`
   #include <color_fragment>
   vec3 r=skinRest;
   float dorsal=smoothstep(-9.,9.,r.y);
   float veins=exp(-pow(abs(r.z-6.*sin(r.x*.036)-4.)/1.2,2.))*dorsal*smoothstep(520.,610.,r.x)*(1.-smoothstep(740.,792.,r.x));
   float fold=exp(-pow(abs(r.x-705.-.12*r.z)/1.05,2.))*.052;
   float blush=exp(-pow(abs(r.x-808.)/14.,2.))+.75*smoothstep(830.,874.,r.x)+.65*exp(-pow(abs(r.x-461.)/27.,2.));
   float textureWeight=1.-smoothstep(.45,2.4,length(fwidth(r)));
   vec2 handUV=vec2(r.x+.37*r.y,r.z+.57*r.y);
   vec4 micro=skinTexture(handUV);
   float nail=step(.13,vColor.r-vColor.g);
   float grain=.5+micro.z;
   float creasePhase=r.x*2.8+.23*r.z+sin(.43*r.z)+1.55*micro.z;
   float creases=pow(.5+.5*cos(creasePhase),4.)*(.58+.42*sin(r.z*.82+.13*r.x));
   float knuckles=jointFold*(1.-nail);
   diffuseColor.rgb*=mix(skinTint(micro),vec3(1.),nail);
   diffuseColor.rgb*=1.-knuckles*(vec3(.033,.127,.102)+.15*creases*textureWeight);
   diffuseColor.rgb*=vec3(1.,.975,.978)*(1.-.13*smoothstep(772.,814.,r.x)*(1.-dorsal));
   diffuseColor.rgb*=vec3(1.+.035*blush,1.-.095*blush,1.-.061*blush)*(1.-fold+.061*(grain-.5)*textureWeight);
   float knuckleRidge=sin((r.z+.12*r.x)*.296+.33*sin(.057*r.x));
   float back=smoothstep(695.,753.,r.x)*(1.-smoothstep(781.,808.,r.x))*dorsal;
   diffuseColor.rgb*=1.+.072*knuckleRidge*back;
   diffuseColor.rgb*=1.-veins*vec3(.11,.025,.015);
   diffuseColor.rgb*=1.-.12*smoothstep(333.,382.,r.x)*(1.-smoothstep(378.,417.,r.x));
  `).replace('#include <roughnessmap_fragment>',`
   #include <roughnessmap_fragment>
   roughnessFactor=mix(.525+micro.z*.21,.328,nail);
  `).replace('#include <normal_fragment_maps>',`
   #include <normal_fragment_maps>
   normal=skinNormal(normal,-vViewPosition,handUV,micro.xy*.74*(1.-nail));
  `).replace('#include <lights_fragment_end>',`
   #include <lights_fragment_end>
   vec3 wn=inverseTransformDirection(normal,viewMatrix);
   reflectedLight.indirectDiffuse*=mix(vec3(.61,.54,.52),vec3(1.17),smoothstep(-.64,.97,wn.y));
  `)
 }
}
