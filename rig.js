import {loadWardrobe,figure,officeArms,poseForearms,skinTone,officeOutfit,distantUniform} from './wardrobe.js'
import {clone} from './SkeletonUtils.js'
import {playerHands,weight,manicure,refineFingers,closeArms,armSkin,prepareSkin,skinShader} from './hands.js'
import * as T from './three.module.js'
import {GLTFLoader} from './GLTFLoader.js'

const V=T.Vector3,Q=T.Quaternion
const pos=o=>o.getWorldPosition(new V())
function aim(b,child,dir){
 const q=b.getWorldQuaternion(new Q())
 const change=new Q().setFromUnitVectors(pos(child).sub(pos(b)).normalize(),dir.normalize())
 b.quaternion.copy(b.parent.getWorldQuaternion(new Q()).invert().multiply(change).multiply(q))
}
function reachArm(joint,goal,pole){
 const shoulder=pos(joint('Arm')),elbow=pos(joint('ForeArm')),wrist=pos(joint('Hand'))
 const upper=shoulder.distanceTo(elbow),lower=elbow.distanceTo(wrist)
 const axis=goal.clone().sub(shoulder),distance=T.MathUtils.clamp(axis.length(),Math.abs(upper-lower)+.003,upper+lower-.002)
 axis.normalize()
 pole.addScaledVector(axis,-axis.dot(pole)).normalize()
 const along=(upper*upper-lower*lower+distance*distance)/(2*distance)
 aim(joint('Arm'),joint('ForeArm'),axis.clone().multiplyScalar(along).addScaledVector(pole,Math.sqrt(Math.max(0,upper*upper-along*along))))
 aim(joint('ForeArm'),joint('Hand'),shoulder.addScaledVector(axis,distance).sub(pos(joint('ForeArm'))))
}
function bones(root){
 const dict={}
 root.traverse(o=>{if(o.isBone)dict[o.name.replace('mixamorig','')]=o})
 return dict
}
// Solve seated thigh pitch once per rig using bind-pose footwear and shin length.
// Offsets include the lowest shoe vertex and the tilt of the sole when seated.
function deskLegs(actor,j,model,shift){
 const offset=.004
 const scale=actor.scale
 const left=pos(j.LeftUpLeg),knee=pos(j.LeftLeg),foot=pos(j.LeftFoot)
 const toe=pos(j.LeftToeBase).sub(foot).divide(scale)
 const thigh=left.clone().sub(knee).divide(scale).length()
 const shin=knee.clone().sub(foot).divide(scale).length()
 const ankle=foot.y/scale.y-offset+.004+Math.max(0,scale.z/scale.y-1)*.04
 const drop=T.MathUtils.clamp(((left.y+shift)/scale.y-ankle-shin/Math.hypot(1,.07))/thigh,-.3,.44)
 // The same sole calibration applies when standing. Keep the pelvis at its
 // previously fitted seat height when the legs fold.
 const ground=.004,length=(thigh+shin)*scale.y
 const [sole,heel,tip]=model==='classic'?[127,-76,268]:[82,-55,210]
 return {ground,sole:sole*.001,heel:heel*.001,tip:tip*.001,track:Math.abs(left.x)+.015,thigh:thigh*scale.y,shin:shin*scale.y,length,pitch:-drop*Math.sqrt((1+.075**2)/(1-drop*drop)),toe:toe.y/Math.hypot(toe.x,toe.z)}
}
// Rest the hand just outside the thigh. Leave a small, backward bend at
// the elbow instead of forcing every wrist to the same point above the hip.
function relaxedArm(actor,bone,s,local,time){
 const shoulder=pos(bone('Arm')),elbow=pos(bone('ForeArm')),wrist=pos(bone('Hand'))
 const span=shoulder.distanceTo(elbow)+elbow.distanceTo(wrist)
 const half=Math.abs(actor.worldToLocal(shoulder.clone()).x)
 const sway=.008*Math.sin(time*1.36+s)
 const hem=actor.userData.hemClearance??.248
 const spread=T.MathUtils.clamp(hem-half,.043,.176)*actor.scale.x
 const forward=.044+sway
 const drop=Math.sqrt((span*.985)**2-spread**2-forward**2)
 const goal=shoulder.add(local(new V(s*spread,-drop,forward)))
 reachArm(bone,goal,local(new V(s*.36,0,-1)))
 aim(bone('Hand'),bone('HandMiddle1'),local(new V(-s*.073,-1,.16+sway)))
}
function fingers(b,side,amount,t){
 const thumb=b[side+'HandThumb1']
 if(thumb?.userData.beforeTyping)thumb.quaternion.copy(thumb.userData.beforeTyping)
 const sign=side==='Left'?1:-1
 for(const [i,name] of ['Index','Middle','Ring','Pinky'].entries()){
 for(let k=1;k<=3;k++){
 const joint=b[side+'Hand'+name+k]
 if(!joint)continue; const rest=joint.userData.rest??=joint.quaternion.clone()
 joint.quaternion.copy(rest).multiply(new Q().setFromAxisAngle(new V(0,0,1),sign*(amount+.055*Math.sin(t+i*2))))
 }}
}
// One normalized cycle = two steps. office clips sampled at 120 Hz have
// different left strikes, at frames 46/126 and 78/88. Rephase before mixing.
const smooth=T.MathUtils.smoothstep, clamp=T.MathUtils.clamp, mix=T.MathUtils.lerp
const rad=Math.PI/180,upAxis=new V(0,1,0)
function cycleValue(track,phase,i){
 const n=track.length,f=(phase+2)%1*n,a=Math.floor(f),t=f-a
 // Periodic Catmull-Rom. The same tangent is used either side of the seam.
 const p=track[(a+n-1)%n][i],q=track[a][i],r=track[(a+1)%n][i],s=track[(a+2)%n][i]
 return q+.5*t*(r-p+t*(2*p-5*q+4*r-s+t*(3*(q-r)+s-p)))
}
function record(g,phase,i){
 const w=cycleValue(g.walk,phase+46/126,i)
 return g.run?mix(w,cycleValue(g.jog,phase+78/88,i),g.run):w
}
function gait(actor,legs,takes,distance,dt,enabled=true,belt=false){
 const g=actor.userData.gait??={phase:0,weight:0,speed:0,feet:[{},{}]}
 const speed=Math.min(8,Math.abs(distance)/Math.max(dt,.00001))
 if(!enabled){g.weight=0;g.speed=0}
 const moving=enabled&&speed>.015
 g.weight=T.MathUtils.damp(g.weight,moving?1:0,16,dt)
 if(g.weight<.002)g.weight=0
 if(g.weight>.999)g.weight=1
 if(!g.weight){
 g.bob=g.twist=g.sway=g.lean=g.run=g.speed=0
 for(const f of g.feet)f.anchor=null
 return g
 }
 if(moving)g.speed=g.speed?T.MathUtils.damp(g.speed,speed,15,dt):speed
 const v=g.speed
 g.run=smooth(v,1.75,2.55)
 const lengthScale=Math.sqrt(legs.length/.89)
 // cadence in steps/min, stride in metres (same foot to same foot).
 g.cadence=mix(clamp(114+34*(v-1.3),85,134),clamp(164+12*(v-3),152,225),g.run)/lengthScale
 g.stride=v*120/g.cadence
 g.phase=(1+g.phase+(moving?distance/Math.max(.15,g.stride):0))%1
 g.walk=takes['07_01'];g.jog=takes['09_01']
 g.belt=belt
 g.stance=mix(.60,clamp(.745/g.stride,.17,.39),g.run)
 g.lean=rad*mix(2.5,clamp(5+(v-2.4)*1.32,5,12),g.run)*g.weight
 g.sway=Math.sin(g.phase*2*Math.PI)*g.weight
 g.twist=Math.cos(g.phase*2*Math.PI)*g.weight
 const step=Math.cos(4*Math.PI*(g.phase-g.stance*.5))
 // Low at double support in walking, low at mid-stance when running.
 const half=g.phase%.5
 const spring=half<g.stance?-.061-.019*Math.sin(Math.PI*half/Math.min(.5,g.stance))**2:
 -.061+.076*smooth(.5-g.stance,0,.23)*Math.sin(Math.PI*(half-g.stance)/(.5-g.stance))**2
 g.bob=mix(-.037+.027*step,spring,g.run)*g.weight
 return g
}
function balance(j,base,g,local,lean){
 const pelvis=j.Hips
 const center=pelvis.userData.neutral??=pelvis.position.clone()
 pelvis.position.copy(center)
 pelvis.quaternion.copy(base.Hips)
 if(g.weight){
 const world=pos(pelvis).add(local(new V(.021*g.sway,0,0)))
 pelvis.position.copy(pelvis.parent.worldToLocal(world))
 pelvis.rotateY(-.078*g.twist)
 pelvis.rotateZ(-.026*g.sway)
 }
 const chest=.087*(g.weight?Math.cos(2*Math.PI*(g.phase-.045))*g.weight:0)
 j.Spine1.rotateY(.078*g.twist+chest)
 j.Spine1.rotateZ(.035*g.sway)
 j.Spine1.rotateX(g.lean+lean)
 j.Neck.rotateY(-chest)
 j.Neck.rotateZ(-.009*g.sway)
 j.Neck.rotateX(-.6*lean-.78*g.lean)
}
// Active upper-body ragdoll. The hips and feet remain controlled by the
// navigation rig so that recovery can lead straight into the return run.
function brace(actor,j,dt,home,seated,local){
 const r=actor.userData.physics
 if(!r)return
 r.age+=dt
 if(home)r.home=(r.home||0)+dt
 const calm=1-smooth(r.home||0,.48,1.31)
 if(!calm){delete actor.userData.physics;return}
 const protect=smooth(r.age,.048,.387)*calm
 const gait=actor.userData.gait
 const step=(gait?.phase||0)*Math.PI*2,pace=gait?.weight||0
 const sway=Math.sin(step)*pace
 const breath=Math.sin(r.age*5.2)
 const flinch=Math.exp(-(((r.age-.32)/.137)**2))
 if(!r.links){
 const impulse=r.dir.clone().applyQuaternion(actor.quaternion.clone().invert())
 const yaw=clamp(impulse.x,-1,1),pitch=clamp(impulse.z,-1,1)
 r.links=[[pitch*6,-yaw*5],[pitch*4,-yaw*4],[3+pitch*3,-yaw*4],[-2+pitch*3,-yaw*4],[-pitch*2,yaw*1.4],[-2,0],[-2,0]]
 .map(([x,z])=>({q:new V(),v:new V(x,-yaw*2.1,z).multiplyScalar(r.force)}))
 }
 // Inertial coupling, angular stops and spring recovery at up to 120 Hz.
 for(let left=Math.min(dt,.08);left>0;left-=1/120){
 const h=Math.min(left,1/120)
 for(const [i,link] of r.links.entries()){
 const {q,v}=link
 v.addScaledVector(q,-(i===1?142:92)*h)
 if(i)v.addScaledVector(r.links[i>=5?i-3:0].q,(i===4?-18:59)*h)
 v.multiplyScalar(Math.exp(-h*(i===1?10:8)))
 q.addScaledVector(v,h)
 const limit=i===0?(seated?.24:.47):i===1?.32:.64
 for(const k of ['x','y','z'])if(Math.abs(q[k])>limit){q[k]=Math.sign(q[k])*limit;v[k]*=-.12}
 }
 }
 const [torso,head]=r.links
 const recoil=1-.68*protect
 j.Spine1.rotateZ(r.links[4].q.z*.54*recoil)
 j.Spine1.rotateY(torso.q.y*.78*recoil)
 j.Neck.rotateY(head.q.y*.42*recoil)
 // Flex from the waist first. Follow with the rib cage and finally the chin.
 const lean=(seated?.31:.49)+.095*flinch+.022*breath+.036*pace*Math.cos(2*step)
 j.Spine1.rotateX(lean*protect+torso.q.x*recoil)
 j.Spine1.rotateZ(torso.q.z*recoil+.048*sway*protect)
 j.Neck.rotateX((.258+.03*Math.sin(step-.48)*pace)*smooth(r.age,.09,.47)*calm+head.q.x*recoil)
 j.Neck.rotateZ(head.q.z*recoil-.026*sway*protect)
 // The portrait frame follows head turn, scale and neck flexion on all rigs.
 // Bring each open hand around the cheek rather than up through the chin.
 const face=actor.userData.portrait
 const headFrame=face.getWorldQuaternion(new Q())
 const lift=smooth(r.age,.015,.23)*calm
 for(const [name,s,i] of [['Left',1,2],['Right',-1,3]]){
 const bone=n=>j[name+n],v=r.links[i].q
 const lag=s===1?.042:0
 const cover=smooth(r.age,.033+lag,.39+lag)*(1-smooth(r.home||0,.51+lag,1.21+lag))
 const arc=Math.sin(Math.PI*cover)
 bone('Arm').rotateX(v.x*(1-cover));bone('Arm').rotateZ(v.z*(1-cover))
 bone('ForeArm').rotateX(-Math.min(.51,Math.abs(v.x)*.36+Math.abs(r.links[i+3].q.x)*.74)*(1-cover))
 if(!cover)continue
 const hand=bone('Hand'),axis=pos(bone('HandMiddle1')).sub(pos(hand)).normalize()
 const lagStep=Math.sin(step-.56+s*.22)*pace
 const goal=face.localToWorld(new V(s*(.114+.002*breath),.074+s*(.009+.004*lagStep),.044+s*.019+.003*breath))
 const wrist=pos(hand).lerp(goal,cover).add(local(new V(s*.111,.072,seated?.045:.109)).multiplyScalar(arc))
 const pole=local(new V(s*(.62-.48*lift+.25*arc+.04*breath)+.085*lagStep,(seated?-.12:-.45)+s*.075*lagStep,1))
 const old=pos(bone('ForeArm')).sub(pos(bone('Arm'))).normalize()
 reachArm(bone,wrist,old.lerp(pole,smooth(cover,0,.49)))
 const approach=hand.quaternion.clone()
 axis.set(-s*.11,.9,-.44+s*.12).applyQuaternion(headFrame).normalize()
 aim(hand,bone('HandMiddle1'),axis.clone())
 // Place the thumb behind the ear and keep palms facing inward.
 const across=pos(bone('HandIndex1')).sub(pos(bone('HandPinky1'))).projectOnPlane(axis).normalize()
 const desired=new V(0,-.31,-1).applyQuaternion(headFrame).projectOnPlane(axis).normalize()
 const roll=Math.atan2(axis.dot(across.clone().cross(desired)),across.dot(desired))
 hand.rotateOnAxis(axis.applyQuaternion(hand.getWorldQuaternion(new Q()).invert()),roll)
 hand.quaternion.slerp(approach,1-smooth(cover,.04,.85))
 // Close over the crown from the knuckles out. Use the portrait's
 // coordinate system to accommodate different finger lengths and rigs.
 for(const [f,digit] of ['Index','Middle','Ring','Pinky'].entries()){
 for(let k=1;k<=3;k++){
 const curl=smooth(cover,.35+.09*k,1)
 if(!curl)continue
 const start=bone('Hand'+digit+k),end=bone('Hand'+digit+(k+1))
 if(!start||!end)continue
 // Solve each phalanx against an ellipsoid in the animated head frame.
 // Its pad follows the crown, even when the torso turns beneath it.
 const pad=face.worldToLocal(pos(start)),tip=face.worldToLocal(pos(end))
 const radius=.104+.004*Math.sin(f*1.04)
 const length=pad.distanceTo(tip)
 const theta=Math.atan2((pad.y-.112)/.137,s*pad.x/radius)
 const bend=clamp(theta+.5*length/.124,.14,1.48)
 const tangent=new V(-s*Math.sin(bend),Math.cos(bend),-.41+.088*f+.09*s).setLength(length)
 const next=pad.clone().add(tangent)
 const surface=radius*Math.sqrt(Math.max(.012,1-((next.y-.112)/.137)**2-((next.z+.006)/.121)**2))
 const inward=clamp((s*pad.x-surface)/Math.max(.001,length),.045,.92)
 tangent.x=0;tangent.setLength(Math.sqrt(1-inward*inward));tangent.x=-s*inward
 tangent.applyQuaternion(headFrame)
 const before=start.quaternion.clone()
 aim(start,end,tangent)
 start.quaternion.slerp(before,1-curl)
 }
 }
 }
}
// Preserve knee direction while standing up from a chair.
function foldLeg(dirs,s,legs,transfer){
 const axis=new V(.032*s,-transfer.drop,transfer.z)
 const reach=clamp(axis.length(),Math.abs(legs.thigh-legs.shin)+.001,legs.length-.0002)
 axis.normalize()
 const along=(legs.thigh**2-legs.shin**2+reach**2)/(2*reach)
 const knee=new V(s*.052,0,1).projectOnPlane(axis).normalize().multiplyScalar(Math.sqrt(Math.max(0,legs.thigh**2-along**2))).addScaledVector(axis,along)
 dirs[0].copy(knee);dirs[1].copy(axis).multiplyScalar(reach).sub(knee)
 dirs[2].set(s*.064,legs.toe,1)
}
// Angles in the sagittal plane. Shoulder leads elbow by 26 ms and wrist
// by 56 ms, independent of render rate. Flexion is relative to the parent.
function strideArm(dirs,g,s){
 const i=s>0?9:24
 const pitch=(k,lag)=>Math.atan2(record(g,g.phase-lag*g.cadence/120,k+2),-record(g,g.phase-lag*g.cadence/120,k+1))
 const upper=clamp(pitch(i,0),-55*rad,50*rad)
 const lower=upper+clamp(pitch(i+3,.026)-pitch(i,.026),7*rad,128*rad)
 const hand=lower+clamp(pitch(i+3,.056)-lower,-18*rad,18*rad)
 const lateral=clamp(s*record(g,g.phase,i)+.105,.105,.35)
 const inside=clamp(s*record(g,g.phase-.026*g.cadence/120,i+3),-.32,.12)
 const dir=(angle,x)=>new V(s*x,-Math.cos(angle),Math.sin(angle)).normalize()
 dirs[3].normalize().lerp(dir(upper,lateral),g.weight)
 dirs[4].normalize().lerp(dir(lower,inside),g.weight)
 dirs[5].normalize().lerp(dir(hand,inside*.8),g.weight)
}
// Solve in the actor's unscaled frame. Some staff have different horizontal
// and vertical scales, so extracting a world quaternion alone skews the knee.
function direct(bone,child,dir,actor){
 bone.parent.updateWorldMatrix(true,false)
 const mat=new T.Matrix4().copy(bone.parent.matrixWorld).invert().multiply(actor.matrixWorld)
 const from=child.position.clone().normalize().applyQuaternion(bone.quaternion)
 bone.quaternion.premultiply(new Q().setFromUnitVectors(from,dir.clone().transformDirection(mat)))
}
function locomotion(actor,j,legs,g,floor,sideAngle=0){
 const {weight:w,phase,stride,stance}=g
 const sy=actor.scale.y
 const L=legs.length/sy,A=legs.thigh/sy,B=legs.shin/sy
 const yaw=actor.rotation.y
 const ankle=legs.sole,heel=legs.heel,tip=legs.tip
 g.floor=floor;g.ankle=ankle*sy
 let sink=0
 for(const [i,f] of g.feet.entries()){
 const s=i?-1:1,n=i?'Right':'Left',k=15*i
 const hip=j[n+'UpLeg']
 const ph=(phase+i*.5)%1,planted=ph<=stance
 const u=clamp((ph-stance)/(1-stance),0,1)
 const mixFK=smooth(u,0,.29)*(1-smooth(u,.68,1))
 const contact=ph/stance
 // Heel strike, flat support, toe-off. Continue the rocking motion into swing.
 const heelUp=mix(.21,.163,g.run),toeOff=mix(.66,.73,g.run)
 const rollIK=planted?heelUp*(1-smooth(contact,0,.24))-toeOff*smooth(contact,.64,1):mix(-toeOff,heelUp,smooth(u,.2,.8))
 const src=(idx)=>record(g,phase,k+idx)
 const pitch=Math.atan2(src(7),src(8))-Math.atan(legs.toe)
 const roll=clamp(mix(rollIK,pitch,mixFK),-1.22,.39)*w
 const pivot=roll<0?tip:heel
 const baseY=ankle*Math.cos(roll)-pivot*Math.sin(roll)
 const changeZ=pivot*(1-Math.cos(roll))-ankle*Math.sin(roll)
 const lead=mix(.242*stride,.408*stance*stride,g.run)
 const offset=planted?lead-stride*ph:lead-stride*ph+stride*smooth(u,0,1)
 const root=actor.position
 // The torso can face the view while the footfalls still follow travel.
 const sideways=offset*Math.sin(sideAngle)
 const track=s*legs.track+sideways
 const nominal=new V(s*Math.max(.047,s*track),0,offset*Math.cos(sideAngle)).applyAxisAngle(upAxis,yaw).add(root)
 if(!planted||g.belt||!f.anchor||Math.abs(ph-f.ph)>.18||f.anchor.distanceToSquared(nominal)>.16){
 f.anchor=planted?nominal.clone():null
 }
 f.ph=ph
 const target=(f.anchor||nominal).clone()
 target.y=floor+baseY*sy
 actor.worldToLocal(target)
 if(sideAngle)target.x=s*Math.max(.047,s*target.x)
 target.z+=changeZ
 const start=actor.worldToLocal(pos(hip))
 // Hip-driven FK chain in swing. Flexion remains positive on both legs.
 const thigh=clamp(Math.atan2(src(2),-src(1)),-43*rad,74*rad)
 const bend=clamp(thigh-Math.atan2(src(5),-src(4)),5*rad,137*rad)
 const upper=new V(s*.019,-Math.cos(thigh),Math.sin(thigh)).normalize()
 const lower=new V(s*.016,-Math.cos(thigh-bend),Math.sin(thigh-bend)).normalize()
 const swing=start.clone().addScaledVector(upper,A).addScaledVector(lower,B)
 target.lerp(swing,mixFK)
 const minimum=(floor-root.y)/sy+baseY+mix(.024,.085,g.run)*Math.sin(Math.PI*u)**2
 target.y=Math.max(target.y,minimum)
 if(!planted){
 // In flight lift the recovering ankle instead of pushing the whole body
 // down to reach an airborne foot. Ease into extension before heel contact.
 const preparation=80*(1-smooth(u,.64,.948))*smooth(u,.43,.64)
 const flex=mix(8,22+19*(1-smooth(u,.25,.7))+preparation+5*smooth(u,.91,.99),g.run)*rad*w
 const radius=A*A+B*B+2*A*B*Math.cos(flex)
 const limit=start.y-Math.sqrt(Math.max(.04,radius-(target.x-start.x)**2-(target.z-start.z)**2))
 const margin=.029
 if(target.y<limit+margin){
 const lift=target.y<limit-margin?limit:limit+(target.y-limit+margin)**2/(4*margin)
 // Match both the value and tangent at toe-off and the next heel strike.
 target.y=mix(target.y,lift,smooth(u,0,.077)*(1-smooth(u,.981,1)))
 }
 }
 const rest=new V(s*legs.track/actor.scale.x,(floor-root.y)/sy+ankle,0)
 target.lerp(rest,1-w)
 const d=target.clone().sub(start)
 // Share one reach correction between both hips before solving either leg.
 const reach=Math.sqrt(Math.max(0,(L-.001)**2-d.x*d.x-d.z*d.z))
 sink=Math.max(sink,-d.y-reach)
 Object.assign(f,{start,target,s,roll,planted,upper,lower,fk:mixFK===1&&w===1&&target.distanceToSquared(swing)<1e-10})
 }
 // Absorb the hit through the knees without displacing planted feet.
 const impact=actor.userData.physics
 if(impact){
  const impulse=impact.links?.[0]?.q.length()||0
  const dip=.064*impact.force*Math.sin(Math.min(Math.PI,impact.age*6.9))+.057*impulse
  sink+=Math.min(.09,dip)*w
 }
 sink=Math.min(sink,.13)
 actor.position.y-=sink*sy
 for(const f of g.feet){
 const {s,roll,start,target}=f
 const n=s===1?'Left':'Right',hip=j[n+'UpLeg'],shin=j[n+'Leg'],foot=j[n+'Foot'],toe=j[n+'ToeBase']
 const axis=target.clone().sub(start);axis.y+=sink
 const reach=clamp(axis.length(),Math.sqrt(A*A+B*B+2*A*B*Math.cos(139*rad)),L-.0005)
 axis.normalize()
 const along=(A*A-B*B+reach*reach)/(2*reach)
 const h=Math.sqrt(Math.max(0,A*A-along*along))
 const knee=new V(s*.044,0,1).projectOnPlane(axis).normalize().multiplyScalar(h).addScaledVector(axis,along)
 const calf=axis.multiplyScalar(reach).sub(knee)
 const fk=f.fk&&sink<.001
 direct(hip,shin,fk?f.upper:knee,actor)
 direct(shin,foot,fk?f.lower:calf,actor)
 const angle=Math.atan(legs.toe)+roll
 direct(foot,toe,new V(s*.025,Math.sin(angle),Math.cos(angle)),actor)
 }
}

// Both shoes of every moving actor share one transparent draw call.
function shoeShadows(scene,actors){
 const mesh=new T.InstancedMesh(new T.PlaneGeometry(1,1).rotateX(-Math.PI/2),new T.ShaderMaterial({
 transparent:true,depthWrite:false,
 vertexShader:`varying vec2 p; varying float opacity;
 void main(){p=uv*2.-1.;opacity=instanceColor.r;
 gl_Position=projectionMatrix*modelViewMatrix*instanceMatrix*vec4(position,1.);}`,
 fragmentShader:`varying vec2 p; varying float opacity;
 void main(){gl_FragColor=vec4(.055,.035,.022,opacity*pow(max(0.,1.-dot(p,p)),2.));}`
 }),actors.length*2)
 mesh.frustumCulled=false;mesh.instanceMatrix.setUsage(T.DynamicDrawUsage)
 const stamp=new T.Object3D(),color=new T.Color()
 mesh.setColorAt(0,color)
 scene.add(mesh)
 return ()=>{
 let count=0
 for(const actor of actors){
 const g=actor.userData.gait
 if(!actor.visible||!g?.weight)continue
 for(const f of g.feet){
 if(!f.target)continue
 const h=Math.max(0,actor.localToWorld(stamp.position.copy(f.target)).y-g.floor-g.ankle)
 const strength=.42*g.weight*Math.exp(-h*10)
 if(strength<.01)continue
 stamp.rotation.y=actor.rotation.y
 stamp.position.y=g.floor+.004
 stamp.translateZ(.084+.082*Math.sin(-f.roll))
 stamp.scale.set(.248+h,.99,.49+h*.24)
 stamp.updateMatrix()
 mesh.setMatrixAt(count,stamp.matrix);mesh.setColorAt(count++,color.setScalar(strength))
 }
 }
 mesh.count=count
 mesh.instanceMatrix.needsUpdate=mesh.instanceColor.needsUpdate=true
 }
}
function seatedTransfer(legs,hip,sit){
 const depth=legs.thigh/Math.hypot(1,legs.pitch)+.07*legs.shin
 return {drop:legs.length-(hip-.608)*sit-.002,z:depth*smooth(sit,.03,1)}
}
// One short burst followed by a reading pause. Independent finger order,
// handedness and timing; wrists stay just above the near row of caps.
const keySurfaces=new WeakMap()
const contactPoints=[]
function keyClearance(actor,wrist,s,tip){
 if(tip)contactPoints.length=0
 if(!keySurfaces.has(wrist)){
 const surfaces=[]
 actor.traverseVisible(mesh=>{
 if(!mesh.isSkinnedMesh)return
 const {skinIndex}=mesh.geometry.attributes
 const prefix=s===1?'LeftHand':'RightHand'
 const match=mesh.skeleton.bones.map(b=>b.name.includes(prefix)&&/[1234]$/.test(b.name))
 const indices=[]
 for(let i=0;i<(mesh.geometry.userData.contactCount??skinIndex.count);i++)if(match[skinIndex.getX(i)])indices.push(i)
 if(indices.length)surfaces.push({mesh,indices})
 })
 // An empty initial seat must not cache missing fingertips for future sessions.
 if(!surfaces.length)return Infinity
 keySurfaces.set(wrist,surfaces)
 }
 wrist.updateWorldMatrix(true,true)
 let low=Infinity
 const v=new V()
 for(const {mesh,indices} of keySurfaces.get(wrist)){
 mesh.updateWorldMatrix(true,false)
 for(const i of indices){
 mesh.getVertexPosition(i,v).applyMatrix4(mesh.matrixWorld)
 if(tip){
 if(v.y<low)tip.copy(v)
 if(v.y<.865)contactPoints.push(v.x,v.y,v.z)
 }
 low=Math.min(low,v.y)
 }
 }
 return low
}
// One desk pose layer for the home and movable seats. Blend in the actor's
// frame, then solve the wrist in world space against the animated portrait.
const poseKeys=['think','image','test','error','wait','report','read','code','reply','work']
// The caster follows the person getting up, with a short damped coast.
function rollSeat(chair,target,dt){
 const r=chair.userData
 r.seat??=target
 r.velocity??=0
 for(let left=dt;left>0;left-=1/90){
  const h=Math.min(left,1/90)
  r.velocity+=((target-r.seat)*246-26*r.velocity)*h
  r.seat+=r.velocity*h
 }
 chair.position.z=r.seat
}
// Lead the turn with the eyes and thorax. Use a separate wrist envelope so
// the hand settles after the elbow as the visiting employee finishes speaking.
function peerPose(actor,j,local,t){
 const peer=actor.userData.peer
 if(!peer||actor.userData.physics)return
 const {at,age,standing}=peer
 const f=smooth(age,0,.55)*(1-smooth(age,5.87,6.48))
 const angle=Math.atan2(at.x-actor.position.x,at.z-actor.position.z)-actor.rotation.y
 const turn=clamp(Math.atan2(Math.sin(angle),Math.cos(angle)),-1.18,1.18)*f
 j.Spine1.rotateY(.27*turn);j.Neck.rotateY(.63*turn)
 j.Neck.rotateX(f*((standing?.17:-.24)+.066*Math.sin(age*5.7+(standing?0:1.7))))
 if(!standing)return
 const b=k=>j['Right'+k],hand=b('Hand')
 const beat=smooth(age,.43,1.18)*(1-smooth(age,3.36,4.22))
 const palm=smooth(age,.51,1.28)*(1-smooth(age,3.46,4.32))
 const goal=pos(b('Arm')).add(local(new V(-.058,-.25+.043*Math.sin(age*5),.343+.052*Math.cos(age*3.68))))
 reachArm(b,pos(hand).lerp(goal,beat),local(new V(-.72,-1,-.3)))
 const axis=pos(b('HandMiddle1')).sub(pos(hand)).normalize()
 aim(hand,b('HandMiddle1'),axis.lerp(local(new V(.23,.27+.12*Math.sin(age*5-.47),1)).normalize(),palm))
 fingers(j,'Right',.17-.086*palm,t)
}
function knockPose(actor,j,t){
 const start=actor.userData.knock
 if(!start)return
 const age=(performance.now()-start)*.001
 if(age>=1.6)return
 const weight=smooth(age,0,.32)*(1-smooth(age,1.13,1.6))
 const bone=k=>j['Right'+k],hand=bone('Hand'),shoulder=pos(bone('Arm'))
 const tap=.5+.5*Math.cos((age-.42)*Math.PI*2/.285)
 const target=new V(shoulder.x,shoulder.y+.014,-14.49-.118*tap)
 reachArm(bone,pos(hand).lerp(target,weight),new V(1,-1,0))
 const dir=pos(bone('HandMiddle1')).sub(pos(hand)).normalize().lerp(new V(0,.21,-1),weight)
 aim(hand,bone('HandMiddle1'),dir.normalize())
 fingers(j,'Right',.15+.91*weight,t)
}
function deskPose(actor,j,stage,t,dt,cam){
 const p=actor.userData.deskPose??={clock:t}
 if(actor.userData.physics||actor.userData.peer)stage=null
 p.tension=T.MathUtils.damp(p.tension||0,actor.userData.morale?.tension||0,3,dt)
 j.Neck.rotateX(.055*p.tension)
 j.Spine1.rotateX(.047*p.tension)
 p.stage=stage
 for(const k of poseKeys){
  const on=stage===k||(stage==='review'&&k==='image')||(stage==='terminal'&&k==='test')
  p[k]=stage?T.MathUtils.damp(p[k]||0,Number(on),6,dt):0
 }
 // Offset the pauses per employee. Keep the hand and keyboard on the same clock.
 p.elapsed=(p.elapsed??(actor.id*13.7%44))+(stage?dt:0)
 const visiting=performance.now()<actor.userData.patrolUntil
 p.glance=T.MathUtils.damp(p.glance||0,visiting?1:0,6,dt)
 const cycle=p.elapsed%63,rest=!visiting&&stage&&['work','code','reply','test','read'].includes(stage)
 p.stretch=T.MathUtils.damp(p.stretch||0,rest?smooth(cycle,56,57.55)*(1-smooth(cycle,59,60.7)):0,7,dt)
 if(!stage)p.stretch=0
 const pause=smooth(Math.sin(p.elapsed*.92+actor.id),.79,.99)
 p.clock+=dt*(.78+.62*p.code+.17*p.reply)*(1+.116*Math.sin(t*3.2+actor.id))
 p.drive=p.code+p.reply+p.work*(.5+.5*Math.sin(t*1.9))
 p.drive*= (1-pause)*(1-smooth(p.stretch,0,.1))
 const {think,image,test,error,wait,report,read}=p
 const focus=Math.max(wait+report,.74*p.glance)
 if(!stage)return p
 const a=actor.position
 const angle=Math.atan2(cam.position.x-a.x,cam.position.z-a.z)-actor.rotation.y
 const turn=focus*clamp(Math.atan2(Math.sin(angle),Math.cos(angle)),-1.08,1.08)
 const scan=Math.sin(1.58*t)
 j.Spine1.rotateX(-.19*p.stretch+.014*Math.sin(p.elapsed*2.2))
 j.Neck.rotateX(-.087*p.stretch+.025*think*Math.sin(t*1.28))
 j.Spine1.rotateY(.36*turn+image*.13*scan)
 j.Spine1.rotateX(.146*think+.161*error-.137*image-.109*focus+.048*test)
 j.Neck.rotateX(-.123*think-.155*focus+report*.106*Math.sin(t*5)+.04*test*scan-.075*image)
 j.Neck.rotateZ(.109*think-.094*error)
 j.Neck.rotateY(.62*turn+image*.22*scan+(test+read)*.074*Math.sin(3.5*t)+error*.088*Math.sin(5*t))
 return p
}
function stretchArm(bone,p,side,local,t,rest){
 const a=smooth(p.stretch,side===1?.018:.105,side===1?.91:1)
 if(!a)return
 const hand=bone('Hand'),arch=Math.sin(a*Math.PI)
 const goal=pos(bone('Arm')).add(local(new V(side*(.076+.15*arch+.02*Math.sin(t*1.9)),.465+.023*Math.sin(t*2.6+side),.105+.12*arch)))
 reachArm(bone,pos(hand).lerp(goal,a).add(local(new V(0,.104*arch,0))),local(new V(side,.05,-.27)))
 // Track the forearm through the lift instead of keeping the keyboard's palm-down twist.
 hand.quaternion.slerp(rest,smooth(a,0,.59))
 hand.rotateZ(side*a*(.118+.055*Math.sin(t*1.7)))
}
function deskGesture(actor,j,bone,p,local,t){
 const {think,error,wait,report}=p
 const raised=wait+report,weight=think+error+raised
 if(weight<.007)return
 const hand=bone('Hand'),face=actor.userData.portrait
 const goal=pos(hand).multiplyScalar(1-weight)
 if(think)goal.addScaledVector(face.localToWorld(new V(-.068,-.094,.145)),think)
 if(error)goal.addScaledVector(face.localToWorld(new V(-.118,.026,.124)),error)
 if(raised){
  const shoulder=pos(bone('Arm'))
  const lift=wait/raised
  goal.addScaledVector(shoulder.add(local(new V(-.179+.033*Math.sin(t*3.8),.162+.19*lift+.019*Math.sin(3*t),.191))),raised)
 }
 goal.add(local(new V(-.108,.082,.059)).multiplyScalar(Math.sin(weight*Math.PI)))
 const axis=pos(bone('HandMiddle1')).sub(pos(hand)).normalize()
 reachArm(bone,goal,local(new V(-.56,-1,.18)))
 const dir=local(new V(raised*.23*Math.sin(t*4),raised,.094*raised))
 if(think+error>.001)dir.add(new V(.24*think+.16*error,think+error,-.098*think-.31*error).applyQuaternion(face.getWorldQuaternion(new Q())))
 aim(hand,bone('HandMiddle1'),axis.lerp(dir.normalize(),weight))
 // Turn the palm toward the cheek before curling fingers onto the jaw.
 if(think+error>.01){
  const up=pos(bone('HandMiddle1')).sub(pos(hand)).normalize()
  const across=pos(bone('HandIndex1')).sub(pos(bone('HandPinky1'))).projectOnPlane(up).normalize()
  const target=new V(.72*think+.34*error,0,-think-error).applyQuaternion(face.getWorldQuaternion(new Q())).projectOnPlane(up).normalize()
  const roll=Math.atan2(up.dot(across.clone().cross(target)),across.dot(target))
  hand.rotateOnAxis(up.applyQuaternion(hand.getWorldQuaternion(new Q()).invert()),roll*(think+error))
 }
 fingers(j,'Right',.1+.31*think+.065*error-.066*raised,t)
}
function keyHands(actor,bone,s,sign,desk,time,amount,withdraw,near){
 const {x,z,keyboard,rise=0}=desk
 const beat=time*7.8,press=desk.stroke??Math.floor(beat),u=beat-Math.floor(beat)
 const which=[0,1,0,2,1,3,1,0,2,0,1,2][press%12]
 const pulse=smooth(u,0,.34)*(1-smooth(u,.55,.98))
 const drive=amount*(press%23<18?1:0)
 const tap=s===(press%2?-1:1)?(desk.tap??pulse*drive):0
 withdraw=smooth(withdraw+(s*.093)*Math.sin(Math.PI*withdraw),0,1)
 const reach=1-withdraw
 const lag=time-.047*s
 const dx=.087+keyboard.spread+.015*Math.sin(lag*3.6+s)+.007*Math.sin(lag*5.9+s*2)
 const goal=new V(x+sign*(keyboard.offset-s*dx),.909+rise-.004*tap,z+sign*(.363+.021*Math.sin(time*4.3+s)))
 const wrist=bone('Hand')
 if(withdraw){
 const end=pos(wrist)
 goal.lerp(end,withdraw)
 goal.y+=.105*Math.sin(withdraw*Math.PI)
 goal.z+=sign*.12*Math.sin(withdraw*Math.PI)
 }
 reachArm(bone,goal,new V(-sign*s*.77,-.87,sign*.47))
 const axis=new V(sign*s*.084,-.046-.025*tap,-sign).normalize()
 const old=pos(bone('HandMiddle1')).sub(pos(wrist)).normalize()
 axis.lerp(old,withdraw).normalize()
 aim(wrist,bone('HandMiddle1'),axis.clone())
 if(!bone('HandPinky1'))return
 const across=pos(bone('HandIndex1')).sub(pos(bone('HandPinky1'))).projectOnPlane(axis).normalize()
 const inward=new V(sign*s,0,0).projectOnPlane(axis).normalize()
 const roll=Math.atan2(axis.dot(across.clone().cross(inward)),across.dot(inward))
 wrist.rotateOnAxis(axis.applyQuaternion(wrist.getWorldQuaternion(new Q()).invert()),roll*reach)
 if(!near)return
 for(const [i,f] of ['Index','Middle','Ring','Pinky'].entries()){
 const down=(which===i?tap:tap*.09)
 for(let k=1;k<=3;k++){
 const j=bone('Hand'+f+k),next=bone('Hand'+f+(k+1))
 if(!j||!next)continue
 const curl=[0,.022,.51,.89][k]
 const offset=curl+(.29+.045*k)*down+.034*i+.034*Math.sin(time*5.2+i*1.7+s-k*.22)
 const target=new V(sign*s*(.153-.087*i),-Math.sin(offset),-sign*Math.cos(offset))
 const line=pos(next).sub(pos(j)).normalize()
 aim(j,next,line.lerp(target,reach))
 }
 }
 // Keep the relaxed thumb above the space bar on rigs with low thumb roots.
 const thumb=bone('HandThumb1'),end=bone('HandThumb4')||bone('HandThumb3')
 if(thumb&&end){
 thumb.userData.beforeTyping??=thumb.quaternion.clone()
 const dir=pos(end).sub(pos(thumb))
 dir.y+=Math.max(0,pos(wrist).y-.022-pos(end).y)*reach
 aim(thumb,end,dir)
 }
 if(withdraw<.28){
 const h=keyClearance(actor,wrist,s)
 if(!Number.isFinite(h))return
 const correction=T.MathUtils.clamp(.851+rise-.008*tap-h,-.025,.038)*(1-smooth(withdraw,0,.28))
 const rotation=wrist.getWorldQuaternion(new Q())
 const handGoal=pos(wrist);handGoal.y+=correction
 // Normalize the home row by finger reach, not by a single wrist depth.
 const middle=pos(bone('HandMiddle4')||bone('HandMiddle3'))
 const homeRow=.189+.021*Math.sin(time*4.3+s)
 handGoal.z+=sign*T.MathUtils.clamp(homeRow-(middle.z-z)*sign,-.052,.035)*reach
 reachArm(bone,handGoal,new V(-sign*s*.77,-.87,sign*.47))
 wrist.quaternion.copy(wrist.parent.getWorldQuaternion(new Q()).invert().multiply(rotation))
 // Remove the last few millimetres of error on non-uniformly scaled arms.
 if(withdraw===0){
 const tip=new V()
 const low=keyClearance(actor,wrist,s,tip)
 const tx=(tip.x-x)*sign,tz=(tip.z-z)*sign-.206
 const stroke=tap>.58?keyboard.press(tx,tz,smooth(tap,.58,1),press):0
 if(stroke)desk.lastStrike=press
 const corrected=pos(wrist)
 let residual=.851+rise-.0085*tap-stroke-low
 if(stroke){
 // Keep one switch under the fingertip through the bottom of the stroke.
 const key=keyboard.active
 const center=stroke/keyboard.travel
 const dx=T.MathUtils.clamp(key.x-tx,-.012,.012)*center
 const dz=T.MathUtils.clamp(key.z-tz,-.012,.012)*center
 corrected.x+=sign*dx;corrected.z+=sign*dz
 // Neighbouring caps are still at rest, even at maximum travel.
 for(let i=0;i<contactPoints.length;i+=3){
 const y=contactPoints[i+1]
 if(y+residual>=.8422+rise)continue
 const k=keyboard.keyAt((contactPoints[i]-x)*sign+dx,(contactPoints[i+2]-z)*sign-.206+dz)
 if(k!==key)residual=.8422+rise-y
 }
 }
 corrected.y+=T.MathUtils.clamp(residual,-.012,.012)
 wrist.position.copy(wrist.parent.worldToLocal(corrected))
 }
 }
}
export function tumbler(){
 const vessel=new T.Group()
 const glass=new T.MeshPhysicalMaterial({color:0xc6e8f0,roughness:.15,transparent:true,opacity:.22,side:T.DoubleSide,depthWrite:false})
 const shell=new T.Mesh(new T.CylinderGeometry(.065,.05,.14,40,1,true),glass)
 shell.renderOrder=5;vessel.add(shell)
 for(const y of [-.068,.07]){
 const rim=new T.Mesh(new T.TorusGeometry(y>0?.065:.05,.0028,8,48),new T.MeshStandardMaterial({color:0xdde9eb,roughness:.21}))
 rim.position.y=y;rim.rotation.x=1.571;vessel.add(rim)
 }
 const fluid=new T.Mesh(new T.CylinderGeometry(1,.79,1,40),new T.MeshStandardMaterial({roughness:.18,transparent:true}))
 const top=new T.Mesh(new T.CircleGeometry(1,40),new T.MeshStandardMaterial({roughness:.24,side:T.DoubleSide}))
 top.rotation.x=-Math.PI/2;vessel.add(fluid,top)
 const ripple=new T.Mesh(new T.TorusGeometry(1,.025,6,36),new T.MeshBasicMaterial({color:0xffffff,transparent:true,opacity:.68}))
 ripple.rotation.x=1.57;vessel.add(ripple)
 vessel.pour=(kind,amount,t,flow=false)=>{
 const coffee=kind==='咖啡',height=.124*amount,radius=.047+.012*amount
 fluid.visible=top.visible=amount>.002
 fluid.material.color.set(coffee?0x522108:0x98c5d3);fluid.material.opacity=coffee?.98:.46
 fluid.scale.set(radius,height,radius);fluid.position.y=-.065+height/2
 top.material.color.set(coffee?0xde9854:0xb8d9e5);top.scale.setScalar(radius)
 top.position.y=height-.064;top.rotation.x=-1.57+Math.sin(t*10)*(flow?.09:.016)
 ripple.visible=flow;ripple.scale.setScalar((t*2.8%1)*radius);ripple.position.y=height-.061
 }
 return vessel
}

// Both Alex and the staff follow the same dock, retreat and mouth anchors.
// The bottom of the glass clears the grate before it moves toward the user.
function serveMotion(age,left){
 const step=T.MathUtils.smoothstep
 // Retrace the collision-tested path when returning the empty tumbler.
 const handling=Math.min(age,1.42+1.26*Math.max(0,left))
 const out=step(handling,2.61,3.21)
 const sip=step(age,3.89,4.94)*step(left,1.92,2.53)*(1-step(age,5.86,6.6))
 const swallow=step(age,4.87,5.28)*(1-step(age,5.39,5.8))*sip
 return {
 reach:step(handling,1.42,2.07),
 approach:1-step(handling,2.02,2.53),
 lean:step(handling,1.69,2.49)*(1-out),
 out,up:step(handling,3.13,3.87),
 sip,swallow,nod:step(handling,.13,1.23)*(1-step(handling,2.61,3.66)),
 drop:step(age,6.62,7.49)*step(left,2,2.82),
 lift:step(handling,2.56,2.74),
 held:handling>=2.56
 }
}
function serveCup(cup,device,actor,motion,age,t){
 const {out,up,sip,drop}=motion
 const {dock}=device
 const lip=actor.userData.lip
 const mouth=lip.mesh.localToWorld(lip.point.clone())
 const p=cup.position.copy(dock)
 p.y+=.032*motion.lift
 p.z-=.297*out
 p.x-=.084*out
 p.lerp(new V(dock.x-.137,mouth.y-.248,actor.position.z+.314),up)
 const carry=up*(1-sip)
 p.x+=.019*Math.sin(t*2.35)*carry
 cup.rotation.z=.046*carry*Math.sin(t*2.1)
 const tilt=.63*sip+.116*motion.swallow+.04*carry
 // Rotate about the near lip of the glass, not its midpoint.
 const rim=new V(0,.07,-.042).applyAxisAngle(new V(1,0,0),-tilt)
 p.lerp(mouth.add(new V(0,-.002,.004)).sub(rim),sip)
 p.y-=.151*drop;p.x-=.051*drop
 cup.rotation.x=-tilt
 cup.pour(device.name,1-T.MathUtils.smoothstep(age,4.91,5.87),t)
}
const handSurfaces=new WeakMap()
function matchGrip(actor,wrist,bone,cup){
 // Cache only vertices influenced by the right hand. This also covers the
 // combined, single-atlas rigs that have no separate hand mesh.
 if(!handSurfaces.has(actor)){
 const surfaces=[]
 actor.traverse(o=>{
 if(!o.isSkinnedMesh)return
 const {skinIndex,skinWeight}=o.geometry.attributes
 const hand=o.skeleton.bones.map(b=>b.name.includes('RightHand'))
 const ids=[]
 for(let i=0;i<(o.geometry.userData.contactCount??skinIndex.count);i++)for(let n=0;n<4;n++){
 if(hand[skinIndex.getComponent(i,n)]&&skinWeight.getComponent(i,n)>.01){ids.push(i);break}
 }
 if(ids.length)surfaces.push({o,ids})
 })
 handSurfaces.set(actor,surfaces)
 }
 const surfaces=handSurfaces.get(actor)
 const v=new V(),inv=cup.quaternion.clone().invert()
 const rotation=wrist.getWorldQuaternion(new Q())
 for(let pass=0;pass<4;pass++){
 actor.updateMatrixWorld(true)
 let shift=0
 for(const {o,ids} of surfaces)for(const i of ids){
 o.getVertexPosition(i,v).applyMatrix4(o.matrixWorld).sub(cup.position).applyQuaternion(inv)
 if(Math.abs(v.y)>.071)continue
 const radius=cup.scale.x*(.0575+.015*v.y/.14)+.0014
 if(v.x*v.x+v.z*v.z<radius*radius)shift=Math.max(shift,v.x+Math.sqrt(radius*radius-v.z*v.z))
 }
 if(shift<.0001)break
 const goal=pos(wrist);goal.x-=shift+.00065
 if(pass>0){
 // Resolve small residuals from non-uniform avatar scaling in forearm space.
 wrist.position.copy(wrist.parent.worldToLocal(goal));continue
 }
 reachArm(bone,goal,new V(-.76,-1,-.21))
 wrist.quaternion.copy(wrist.parent.getWorldQuaternion(new Q()).invert().multiply(rotation))
 }
}
function serveArm(actor,bone,cup,motion){
 const palm=new V(-.067,.016,-.083).applyQuaternion(cup.quaternion).add(cup.position)
 // Approach horizontally from the aisle. A straight diagonal from the hip crosses the tray lip.
 palm.z-=.245*motion.approach
 palm.y+=.057*motion.approach
 const wrist=bone('Hand')
 reachArm(bone,pos(wrist).lerp(palm,motion.reach),new V(-.76,-1,-.21))
 const v=pos(bone('HandMiddle1')).sub(pos(wrist)).normalize()
 aim(wrist,bone('HandMiddle1'),v.lerp(new V(.008,0,1).applyQuaternion(cup.quaternion),motion.reach))
 // Wrap each phalanx tangentially about the glass. Keep the thumb on the near side.
 const dir=new V(0,1,0).applyQuaternion(cup.quaternion)
 const axis=pos(bone('HandMiddle1')).sub(pos(wrist)).normalize()
 const across=pos(bone('HandIndex1')).sub(pos(bone('HandPinky1'))).projectOnPlane(axis).normalize()
 dir.projectOnPlane(axis).normalize()
 const roll=Math.atan2(axis.dot(across.clone().cross(dir)),across.dot(dir))
 wrist.rotateOnAxis(axis.applyQuaternion(wrist.getWorldQuaternion(new Q()).invert()),roll*motion.reach)
 const close=motion.reach*T.MathUtils.smoothstep(1-motion.approach,.25,.96)
 for(const [i,name] of ['Index','Middle','Ring','Pinky','Thumb'].entries()){
 const thumb=name==='Thumb'
 for(let k=1;k<=3;k++){
 const joint=bone('Hand'+name+k),next=bone('Hand'+name+(k+1))
 if(!joint||!next)continue
 const rest=joint.userData.rest??=joint.quaternion.clone()
 joint.quaternion.copy(rest)
 const center=pos(joint).sub(cup.position).applyQuaternion(cup.quaternion.clone().invert())
 const theta=thumb?[0,-.049,-.023,.02][k]:[0,-.029,.008,.051][k]
 const goal=new V(theta,thumb?.026:.031-i*.022,thumb?-.073:[0,.071,.071,.053][k])
 const to=goal.sub(center).normalize().applyQuaternion(cup.quaternion)
 aim(joint,next,pos(next).sub(pos(joint)).normalize().lerp(to,close))
 }
 }
 if(close>.6)matchGrip(actor,wrist,bone,cup)
}
// Shared geometry for eyeglass temples.
const skullUnit=new T.SphereGeometry(1,28,20)
// Layer individual filaments within a lock. Independent arc, length and
// transparency keep the edges feathered without sorting transparent meshes.
const strandMap=(()=>{
 const w=256,h=512,data=new Uint8Array(w*h*4)
 let seed=9134
 const rnd=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296)
 for(let i=0;i<105;i++){
  const offset=(rnd()+rnd()-.98)*.48
  const sway=(rnd()-.5)*.14,drift=(rnd()-.5)*.11,phase=rnd()*6.28
  const length=.7+rnd()*.29-.16*Math.abs(offset),tone=.34+rnd()*.63
  const width=1.05+rnd()*1.42
  for(let y=0;y<h*length;y++){
   const t=y/h
   const center=w*(.5+offset+sway*Math.sin(t*3.14)+t*drift+.009*Math.sin(8*t+phase))
   const r=width*(1-smooth(t/length,.74,1))
   const brightness=255*tone*(.81+.15*Math.sin(7*t+phase))
   for(let x=Math.max(0,Math.floor(center-3));x<=Math.min(w-1,center+3);x++){
    const alpha=clamp(r+.4-Math.abs(x-center),0,1)
    if(!alpha)continue
    const k=(x+y*w)*4
    data[k]=data[k+1]=data[k+2]=mix(data[k],brightness,alpha)
    data[k+3]=mix(data[k+3],255,alpha)
   }
  }
 }
 const map=new T.DataTexture(data,w,h)
 map.magFilter=T.LinearFilter;map.minFilter=T.LinearMipmapLinearFilter;map.generateMipmaps=true
 map.anisotropy=4;map.needsUpdate=true
 return map
})()
// Median albedo sampled at the fingers of each source body, in sRGB.
// Keep texture details by matching the diffuse gain to the portrait's linear skin color.
function uniformPrints(library){
 const word=document.createElement('canvas')
 word.width=512;word.height=192
 const ctx=word.getContext('2d')
 ctx.font='590 178px Manrope'
 ctx.fillStyle='white';ctx.textAlign='center'
 const bounds=ctx.measureText('slave')
 ctx.fillText('slave',256,96+(bounds.actualBoundingBoxAscent-bounds.actualBoundingBoxDescent)*.5,488)
 const ink=new T.CanvasTexture(word);ink.anisotropy=4
 return ink
}
function printGarment(o,id,ink){
 const layout=new T.Vector4(.059,1.376,.083,[2,10,13].includes(id)?1:0)
 // Coordinates are taken before skinning. The print deforms with the cloth
 // and receives the garment's existing light, shadows, folds and occlusion.
 o.material.onBeforeCompile=shader=>{
 shader.uniforms.printMap={value:ink};shader.uniforms.printFit={value:layout}
 shader.vertexShader='varying vec3 cloth;\n'+shader.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\n cloth=position;')
 shader.fragmentShader='varying vec3 cloth; uniform vec4 printFit; uniform sampler2D printMap;\n'+shader.fragmentShader.replace('#include <color_fragment>',`
 #include <color_fragment>
 bool back=cloth.z<0.;
 float span=back?.117:printFit.z;
 vec2 pt=vec2(back?-cloth.x:cloth.x-printFit.x,cloth.y-printFit.y-(back?.047:0.));
 vec2 st=pt/vec2(span,.375*span)+.5;
 float frontMask=smoothstep(.022,.060,abs(cloth.z));
 float mask=texture2D(printMap,st).a*frontMask;
 vec3 color=mix(vec3(.76,.735,.65),vec3(.022,.025,.032),printFit.w);
 diffuseColor.rgb=mix(diffuseColor.rgb,color,mask*.94);
 `)
 }
}
// Original office spectator meshes, including three native detail levels. Each
// geometry is decoded once, then shared between the whole team. See assets/office-people-CREDITS.txt.
// A few of the fitted scans fold back over the centre of the bridge.
// Relax only this narrow strip, before subdivision, leaving the nose tip,
// nostrils and orbital silhouette at their authored positions.
function relaxBridge(mesh){
 const {position:p,normal}=mesh.attributes,faces=mesh.index.array
 const neighbors=new Map()
 for(let k=0;k<p.count;k++){
  const x=Math.abs(p.getX(k)),y=p.getY(k)
  if(x<7&&y>-42&&y<17&&p.getZ(k)>86)neighbors.set(k,new Set())
 }
 for(let i=0;i<faces.length;i+=3){
  for(let j=0;j<3;j++){
   const row=neighbors.get(faces[i+j])
   if(row)row.add(faces[i+(j+1)%3]).add(faces[i+(j+2)%3])
  }
 }
 const rows=Array.from(neighbors,([k,adj])=>{
  const factor=(1-smooth(Math.abs(p.getX(k)),3,7))*smooth(p.getY(k),-42,-32)*(1-smooth(p.getY(k),5,17))
  return {k,adj,factor,point:new V(),dir:new V()}
 })
 const v=new V()
 for(let pass=0;pass<16;pass++){
  for(const {point,dir,adj} of rows){
   point.setScalar(0);dir.setScalar(0)
   for(const i of adj){
    point.add(v.fromBufferAttribute(p,i))
    dir.add(v.fromBufferAttribute(normal,i))
   }
  }
  for(const {k,point,dir,adj,factor} of rows){
   if(!adj.size)continue
   const a=v.fromBufferAttribute(p,k).lerp(point.divideScalar(adj.size),.49*factor)
   p.setXYZ(k,a.x,a.y,a.z)
   const b=v.fromBufferAttribute(normal,k).lerp(dir.normalize(),.64*factor).normalize()
   normal.setXYZ(k,b.x,b.y,b.z)
  }
 }
 // Interpolate the bridge normals across the former fold from both
 // flanks. The original split normals retain a stripe even after relaxing.
 const bins=Array.from({length:61},()=>[new V(),new V()])
 for(const {k} of rows){
  const x=p.getX(k),y=p.getY(k)
  if(Math.abs(x)<3.3||Math.abs(x)>6.5)continue
  const d=v.fromBufferAttribute(normal,k)
  for(let j=0;j<bins.length;j++){
   bins[j][x<0?0:1].addScaledVector(d,Math.exp(-(((y+43-j)/2.35)**2)))
  }
 }
 for(const {k,factor} of rows){
  const x=p.getX(k),y=p.getY(k)
  const [a,b]=bins[clamp(Math.round(y+43),0,60)]
  if(!a.lengthSq()||!b.lengthSq())continue
  const t=clamp((x+5)/10,0,1)
  const dir=a.clone().normalize().lerp(b.clone().normalize(),t).normalize()
  const fix=factor*(1-smooth(Math.abs(x),3,5))
  v.fromBufferAttribute(normal,k).lerp(dir,fix).normalize()
  normal.setXYZ(k,v.x,v.y,v.z)
 }
}
// Extend the scan's own lower boundary, sharing vertices and shading at
// the jaw. All three resolutions have a single open loop below the chin.
function extendThroat(mesh,female,mouth){
 const {position:p,normal,color,part,finish}=mesh.attributes
 const faces=mesh.index.array,edges=new Map(),n=p.count
 for(let i=0;i<faces.length;i+=3){
  const [a,b,c]=[faces[i],faces[i+1],faces[i+2]]
  if(Math.min(p.getY(a),p.getY(b),p.getY(c))>-109)continue
  for(const [x,y] of [[a,b],[b,c],[c,a]]){
   if(Math.max(p.getY(x),p.getY(y))>-109)continue
   if(!edges.delete(y*n+x))edges.set(x*n+y,[x,y])
  }
 }
 const next=new Map(edges.values()),loop=[]
 let current=next.keys().next().value
 do{
  loop.push(current)
  current=next.get(current)
  if(current===undefined||loop.length>next.size)throw Error('Open portrait rim')
 }while(current!==loop[0])
 if(loop.length!==next.size)throw Error('Unexpected portrait boundary')
 const levels=[[-121,42,33,-6],[-129,43,35,-7],[-141,45,37,-8],
  [-153,47,39,-9],[-163,49,41,-10],[-178,52,43,-12],[-193,54,44,-14],
  [-205,53,44,-17],[-218,56,44,-18],[-229,54,41,-18],[-239,42,34,-15]]
 const m=loop.length,out=Array.from(faces),interior=n+(levels.length-1)*m
 for(const attr of [p,normal,color,part,finish]){
  const array=new attr.array.constructor((interior+14)*attr.itemSize)
  array.set(attr.array);attr.array=array;attr.count=array.length/attr.itemSize
 }
 // The original edge zigzags up and down. Relax it onto an oval, keeping
 // the ear and chin untouched and the back of the collar inside the shirt.
 const angles=loop.map(k=>Math.atan2(p.getX(k)/41,(p.getZ(k)+4)/26))
 for(let i=1;i<m;i++)angles[i]+=2*Math.PI*Math.round((angles[i-1]-angles[i])/(2*Math.PI))
 const stride=Math.sign(angles[m-1]-angles[0])*2*Math.PI/m
 const start=angles.reduce((sum,a,k)=>sum+a-k*stride,0)/m
 const at=(l,j)=>l?n+(l-1)*m+j:loop[j]
 for(let l=0;l<levels.length;l++){
  const [y,w,d,z]=levels[l]
  for(let j=0;j<m;j++){
   const k=at(l,j),a=mix(angles[j],start+stride*j,l?(.76+.24*smooth(l,1,4)):.38)
   const scale=female?.936:1,side=Math.sin(a),front=Math.cos(a)
   const tendon=Math.exp(-(((Math.abs(a-Math.round(a/(2*Math.PI))*2*Math.PI)-1.12-(y+155)*.008)/.155)**2))
   const rise=Math.exp(-(((y+149)/11)**2)-((side/.31)**2))*Math.max(front,0)
   const extra=(1.15*tendon+(female?1:3.4)*rise)*smooth(y,-207,-169)*(1-smooth(y,-144,-120))
   p.setXYZ(k,(w*scale+extra)*side,y,z+(d*scale+extra)*front)
   color.setXYZ(k,.54,.531,.525);finish.setX(k,.57);part.setX(k,0)
   if(l){
    const h=(j+1)%m,u=at(l-1,j),v=at(l-1,h),t=at(l,h)
    out.push(v,u,k,v,k,t)
   }
  }
 }
 // A recessed oral cavity catches the narrow opening between the
 // lips so the lit back of the opposite cheek cannot show through.
 // Curve the sides away from the cheek on narrower faces.
 for(let j=0;j<7;j++){
  const x=[-34,-29,-18,0,18,29,34][j],z=[54,68,76,79,76,68,54][j]
  const i=interior+2*j
  for(const k of [i,i+1]){
   p.setXYZ(k,x,-mouth+(k===i?-8:10),z)
   normal.setXYZ(k,0,0,1)
   color.setXYZ(k,.015,.004,.006);part.setX(k,4);finish.setX(k,.87)
  }
  if(j)out.push(i-2,i,i-1,i-1,i,i+1)
 }
 mesh.setIndex(out)
 // Recalculate only around the graft, retaining the source normals on
 // the face and at its UV seams.
 const temp=new T.BufferGeometry()
 temp.setAttribute('position',p);temp.setIndex(mesh.index);temp.computeVertexNormals()
 const v=new V(),u=new V()
 for(let i=0;i<p.count;i++){
  const t=i>=n?1:1-smooth(p.getY(i),-118,-98)
  if(!t||p.getZ(i)>53)continue
  v.fromBufferAttribute(temp.attributes.normal,i)
  if(i<n)v.lerp(u.fromBufferAttribute(normal,i),1-t)
  v.normalize();normal.setXYZ(i,v.x,v.y,v.z)
 }
}
async function loadSpectators(){
 const response=await fetch('/assets/office-people.bin')
 if(!response.ok)throw Error('office crowd asset '+response.status)
 const data=await new Response(response.body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer()
 let offset=0
 const view=new DataView(data)
 const read=(type,count)=>{
 const bytes=count*type.BYTES_PER_ELEMENT
 const a=new type(data,offset,count);offset+=bytes;return a
 }
 const shapes=[]
 for(let i=0;i<36;i++){
 const count=view.getUint32(offset,true),size=view.getUint32(offset+4,true);offset+=8
 const pos=read(Int16Array,count*3),normal=read(Int8Array,count*3),colors=read(Uint8Array,count*3)
 const tags=read(Uint8Array,count),finish=read(Uint8Array,count)
 const coords=new Float32Array(count*3),type=new Uint8Array(count)
 for(let j=0;j<count;j++){
 const k=j*3,x=normal[k]
 coords[k]=pos[k+1]*.05;coords[k+1]=pos[k+2]*.05;coords[k+2]=pos[k]*.05
 normal[k]=normal[k+1];normal[k+1]=normal[k+2];normal[k+2]=x
 type[j]=i>=18?3:tags[j]
 }
 const mesh=new T.BufferGeometry()
 mesh.setAttribute('position',new T.BufferAttribute(coords,3))
 mesh.setAttribute('normal',new T.BufferAttribute(normal,3,true))
 mesh.setAttribute('color',new T.BufferAttribute(colors,3,true))
 mesh.setAttribute('part',new T.BufferAttribute(type,1))
 mesh.setAttribute('finish',new T.BufferAttribute(finish,1,true))
 mesh.setIndex(new T.BufferAttribute(read(Uint16Array,size),1))
 if(i<18){
  if(i>=3&&i<9)relaxBridge(mesh)
  extendThroat(mesh,i>=9,features[Math.floor(i/3)][0])
 }
 mesh.computeBoundingSphere()
 shapes.push(mesh)
 }
 if(offset!==data.byteLength)throw Error('office crowd data length mismatch')
 return shapes
}
// Heights and nostril centers measured in millimetres on the six office meshes.
const features=[
 [74.7,11,47.2],[75,11.6,47.4],[72.6,9,44],
 [67.6,11.5,41.4],[68.7,9,42.3],[64.6,9.5,36.5]
]
// A close-up mesh shared by everyone with this head. Split edges at the
// midpoint with a curvature correction from the endpoint normals.
// Shared edges use a single id and the correction is bounded at sharp creases.
function refineFace(base,landmarks){
 const {position:p,normal:n,part,color:c}=base.attributes
 const [mouth,nx,ny]=landmarks
 const indices=base.index.array,selected=new Uint8Array(p.count)
 for(let i=0;i<p.count;i++){
 const x=Math.abs(p.getX(i)),y=p.getY(i)
 // Resolve the whole orbit, alar wings, mouth corners and jaw silhouette.
 selected[i]=p.getZ(i)>30&&(part.getX(i)!==0||
 (Math.abs(x-31)<24&&Math.abs(y)<16)||
 (x<24&&Math.abs(y+ny)<18)||(x<35&&Math.abs(y+mouth)<18)||
 (y< -71&&x>31&&p.getZ(i)>34))
 }
 const edges=new Map(),pairs=[],tris=[]
 function split(a,b){
 if(!selected[a]&&!selected[b])return -1
 const key=Math.min(a,b)*p.count+Math.max(a,b)
 if(edges.has(key))return edges.get(key)
 const id=p.count+pairs.length/2
 pairs.push(a,b);edges.set(key,id);return id
 }
 for(let i=0;i<indices.length;i+=3){
 const a=indices[i],b=indices[i+1],c=indices[i+2]
 if(!selected[a]&&!selected[b]&&!selected[c]){tris.push(a,b,c);continue}
 const ab=split(a,b),bc=split(b,c),ca=split(c,a)
 if(ab<0)tris.push(c,ca,bc,a,b,bc,a,bc,ca)
 else if(bc<0)tris.push(a,ab,ca,b,c,ca,b,ca,ab)
 else if(ca<0)tris.push(b,bc,ab,c,a,ab,c,ab,bc)
 else tris.push(a,ab,ca,b,bc,ab,c,ca,bc,ab,bc,ca)
 }
 const g=new T.BufferGeometry(),count=p.count+pairs.length/2
 const P=new T.BufferAttribute(new Float32Array(count*3),3)
 const N=new T.BufferAttribute(new Int8Array(count*3),3,true)
 const C=new T.BufferAttribute(new Uint8Array(count*3),3,true)
 const A=new T.BufferAttribute(new Uint8Array(count),1),F=new T.BufferAttribute(new Uint8Array(count),1,true)
 for(const [name,attr] of Object.entries({position:P,normal:N,color:C,part:A,finish:F})){
 attr.array.set(base.attributes[name].array);g.setAttribute(name,attr)
 }
 const u=new V(),v=new V(),na=new V(),nb=new V()
 for(let j=0;j<pairs.length;j+=2){
 const a=pairs[j],b=pairs[j+1],k=p.count+j/2
 u.fromBufferAttribute(p,a);v.fromBufferAttribute(p,b).sub(u)
 na.fromBufferAttribute(n,a);nb.fromBufferAttribute(n,b)
 const bend=T.MathUtils.clamp((nb.dot(v)-na.dot(v))*.125,-.18,.18)
 na.add(nb).normalize();u.addScaledVector(v,.5).addScaledVector(na,bend)
 P.setXYZ(k,u.x,u.y,u.z);N.setXYZ(k,na.x,na.y,na.z)
 C.setXYZ(k,(c.getX(a)+c.getX(b))*.5,(c.getY(a)+c.getY(b))*.5,(c.getZ(a)+c.getZ(b))*.5)
 A.setX(k,part.getX(a))
 F.setX(k,(base.attributes.finish.getX(a)+base.attributes.finish.getX(b))*.5)
 }
 // Local relief and derivatives for the nostril, philtrum, lip rolls and eyelid fold.
 function sculpt(x,y){
 const ax=Math.abs(x),d=ax-31,h=y+mouth
 const eye=y-5.6+.026*d*d
 const rim=h-.004*ax*ax
 return -1.05*Math.exp(-(((ax-nx)/3.2)**2)-(((y+ny)/1.85)**2))
 +.65*Math.exp(-(((ax-14.2)/4.4)**2)-(((y+ny-4)/5.5)**2))
 -.54*Math.exp(-(((ax-17.2)/2)**2)-(((y+ny-1)/4.6)**2))
 +.88*Math.exp(-((x/5.6)**2)-(((y+ny-8)/8)**2))
 +.38*Math.exp(-((d/12.4)**4)-(((y+6.1-.019*d*d)/1.95)**2))
 -.21*Math.exp(-((d/15.2)**4)-(((y+9.3-.021*d*d)/2.6)**2))
 +.51*Math.exp(-(((ax-4.3)/3.2)**2)-(((rim-4.2)/2.8)**2))
 -.46*Math.exp(-(((ax-18.6)/2.65)**2)-(((rim+.63)/2.2)**2))
 -.52*Math.exp(-((x/13)**2)-(((h+11.7)/3.4)**2))
 +.35*Math.exp(-(((ax-3.9)/1.7)**2)-(((h-11)/6)**2))
 +Math.exp(-((ax/19)**4))*(.66*Math.exp(-(((rim+3.5)/2.9)**2))+.4*Math.exp(-(((rim-3)/2.6)**2))-.38*Math.exp(-((rim/1.15)**2)))
 +Math.exp(-((d/13)**4))*(.44*Math.exp(-((eye/1.45)**2))-.34*Math.exp(-(((eye-2)/1.1)**2)))
 }
 for(let i=0;i<count;i++){
 if(A.getX(i)||P.getZ(i)<66)continue
 const x=P.getX(i),y=P.getY(i)
 if(y>16||y< -100)continue
 const z=sculpt(x,y)*smooth(P.getZ(i),66,80)
 if(Math.abs(z)<.0005)continue
 P.setZ(i,P.getZ(i)+z)
 na.fromBufferAttribute(N,i)
 na.x-=na.z*(sculpt(x+.5,y)-sculpt(x-.5,y))
 na.y-=na.z*(sculpt(x,y+.5)-sculpt(x,y-.5))
 na.normalize();N.setXYZ(i,na.x,na.y,na.z)
 }
 g.setIndex(tris);g.computeBoundingSphere()
 return g
}
// Build tapered hair ribbons in scan coordinates. Project the roots onto
// each face independently. Keep them in the shared close mesh, no extra draw.
function groomEyes(g,model){
 const {position:p,part}=g.attributes,source=g.index.array
 const w=256,h=76,field=new Float32Array(w*h)
 // Quarter-millimetre depth grid of the brow ridge on one mirrored half.
 for(let i=0;i<p.count;i++){
  const x=Math.abs(p.getX(i)),y=p.getY(i),z=p.getZ(i)
  if(part.getX(i)||x<8||x>61||y<3||y>26||z<60)continue
  const a=Math.round(x*4),b=Math.round((y-4)*4)
  for(let j=Math.max(0,b-3);j<=Math.min(h-1,b+3);j++)
   for(let k=a-3;k<=a+3;k++)field[j*w+k]=Math.max(field[j*w+k],z-.055*((j-b)**2+(k-a)**2))
 }
 const height=(x,y)=>field[clamp(Math.round((y-4)*4),0,h-1)*w+Math.round(x*4)]
 const v=[],indices=[]
 let seed=749+model*941
 const random=()=>((seed=Math.imul(1664525,seed)+1013904223>>>0)/4294967296)
 const female=model>=3
 const center=[32.8,30.45,30.8,33.1,31.55,32.15][model]
 const arc=x=>15.9+(female?1.7:0)-.0095*(x-33)**2-.109*Math.max(0,x-39)
 const steps=5
 function ribbon(sign,kind,width,curve){
  const first=p.count+v.length,shade=.35+.59*random()
  for(let i=0;i<=steps;i++){
   const u=i/steps,[x,y,z]=curve(u),r=width*(1-.95*u*u)
   const k=first+i*2
   for(const s of [-1,1])v.push([sign*(x+(kind===6?s*r:0)),y+(kind===5?s*r:0),z,kind,shade])
   if(i)indices.push(k-2,k-1,k,k,k-1,k+1)
  }
 }
 for(const s of [-1,1]){
  for(let k=0;k<292;k++){
   const t=(k+random())/292,x=12+37*t
   const thickness=(female?1.91:2.42)*(.68+.45*Math.sin(Math.PI*t))*(1-.4*t)
   const root=(random()*2-1.13)*thickness
   const direction=(1.08-1.3*t)*thickness-.49*root+random()*.75
   const len=1.4+random()*2.1+2.46*t,offset=.29+random()*.38
   ribbon(s,5,.067+.069*random(),u=>{
    const a=x+len*u,b=arc(a)+root+direction*u+.36*Math.sin(Math.PI*u)
    const z=height(a,b)
    return [a,b,(z||height(a,arc(a))||90)+offset+.49*Math.sin(Math.PI*u)]
   })
  }
  for(let k=0;k<72;k++){
   const t=(k+random())/72,d=19.6*t-9.1,x=center+d
   const y=4.28-.024*d*d+.1*random()
   const z=91.9-.018*(x-30.7)**2-.041*Math.abs(d)
   const len=(female?4.1:3.3)*(.42+.58*Math.sin(Math.PI*t))*(.63+.57*random())
   ribbon(s,6,.072+random()*.046,u=>[x+u*len*(.64*t-.11),y+len*u*(.67*u-.25),z+u*len])
  }
 }
 for(const a of Object.values(g.attributes)){
  const data=new a.array.constructor((p.count+v.length)*a.itemSize)
  data.set(a.array);a.array=data
 }
 const first=p.count
 for(const a of Object.values(g.attributes))a.count=first+v.length
 const {color,normal,finish}=g.attributes
 v.forEach(([x,y,z,kind,shade],j)=>{
  const k=first+j
  p.setXYZ(k,x,y,z);part.setX(k,kind);normal.setXYZ(k,.007*x,.14,.92)
  color.setXYZ(k,shade,shade,shade);finish.setX(k,.68)
 })
 const out=[]
 for(let i=0;i<source.length;i+=3)if(part.getX(source[i])!==1)out.push(source[i],source[i+1],source[i+2])
 for(const i of indices)out.push(i)
 g.setIndex(out)
 return g
}
// Coordinates are in head space, in millimetres. Positive yaw looks
// towards +X. Keep each actor's fixations independent and time based.
function createGaze(id){
 let seed=(id+17)*2741
 const random=()=>((seed=Math.imul(1664525,seed)+1013904223>>>0)/4294967296)
 const target=new V(),local=new V()
 const state={yaw:0,pitch:0,vergence:.035,blink:0,lift:0,focus:'',pupil:2.03}
 let last=-Infinity,next=-Infinity,blinkAt=Infinity,start=-Infinity,follow=false,step=0
 let fromX=0,fromY=0,moveAt=0,duration=.06
 function update(t,pose,talking,head,camera){
  const reset=t<last||t-last>1
  const dt=reset?.1:Math.min(.1,t-last)
  last=t
  const focus=talking||pose?.wait>.52||pose?.report>.52?'visitor':pose?.stage||'idle'
  const changed=focus!==state.focus
  if(reset){
   next=t;start=-Infinity;blinkAt=t+.57+random()*2.65
  }
  if(changed||t>=next){
   if(changed)step=0
   fromX=state.yaw;fromY=state.pitch;moveAt=t
   let yaw=(random()-.5)*.18,pitch=-.052,hold=.29+random()*.38,depth=.041
   if(focus==='visitor'){
    // Alternate between eye contact and a short glance at the mouth.
    yaw=(random()-.5)*.056;pitch=step%4===2?-.071:.006
    hold=.46+random()*.57
   }else if(focus==='think'||focus==='idle'){
    yaw=(random()-.5)*.46;pitch=focus==='think'?.075+.11*random():-.064+.16*random()
    hold=.67+random()*.92;depth=.014
   }else if(focus==='image'||focus==='review'){
    yaw=(step%2?1:-1)*(.12+random()*.16);pitch=(random()-.5)*.21
   }else{
    // Read in short forward steps, return to the next line, then check fingers.
    const keys=(focus==='code'||focus==='reply'||focus==='work')&&step%7===4
    yaw+=keys?.02:-.15+.085*(step%5)
    pitch=keys?-.278:-.058+.035*random()-.033*(Math.floor(step/5)%3)
    depth=keys?.064:.038
    hold=keys?.22+random()*.19:.17+random()*.19
   }
   target.set(yaw,pitch,depth)
   duration=clamp(.041+Math.hypot(yaw-fromX,pitch-fromY)*.145,.048,.11)
   if(!reset&&t-start>1.5&&(changed||Math.abs(yaw-fromX)>.29))blinkAt=Math.min(blinkAt,t+.018)
   next=t+duration+hold;step++;state.focus=focus
  }
  let x=target.x,y=target.y,depth=target.z
  if(focus==='visitor'&&camera){
   local.copy(camera.position);head.worldToLocal(local)
   local.y+=3;local.z-=75
   const range=Math.max(230,local.length())
   if(local.z>0){
    x+=Math.atan2(local.x,Math.max(90,local.z))
    y+=Math.asin(clamp(local.y/range,-1,1))
    depth=clamp(30.8/range,.008,.074)
   }
  }
  if(t>=blinkAt){
   start=t
   follow=!follow&&random()<.105
   blinkAt=t+(follow?.29+random()*.09:2.25+random()*4.25)
  }
  const age=t-start,phase=id*8.39+t
  state.blink=smooth(age,0,.06)*(1-smooth(age,.079,.201))
  const u=smooth(t,moveAt,moveAt+duration)
  // A small fixation drift, with a limit on tracking fast camera motion.
  const rate=dt*7
  const approach=(a,b)=>a+clamp(b-a,-rate,rate)
  state.yaw=approach(state.yaw,mix(fromX,clamp(x,-.36,.36),u)+.003*sinDrift(phase))
  state.pitch=approach(state.pitch,mix(fromY,clamp(y,-.29,.22),u)+.002*sinDrift(phase*.68))
  state.vergence=T.MathUtils.damp(state.vergence,depth,15,dt)
  state.lift=T.MathUtils.damp(state.lift,1.45*(pose?.think||0)+.81*(pose?.report||0)+(talking?.68+.54*Math.sin(phase*4.1):0),8,dt)
  state.pupil=T.MathUtils.damp(state.pupil,2.32-depth*5+.072*Math.sin(phase*1.6),5,dt)
  return state
 }
 function sinDrift(t){return Math.sin(t*8.3)+.4*Math.sin(19.1*t)}
 return {state,update}
}
function spectator(group,shapes,face,id,f,hair,number){
 const index=(f?3:0)+number%3,skin=face
 const width=1+.028*Math.sin(id*2.178),height=1+.021*Math.cos(id*3.193)
 const shape=new T.Vector4(.032*Math.sin(id*3.71)+(f?.029:-.048),.026*Math.cos(id*1.42),.035*Math.cos(id*2.82),.02*Math.sin(id*1.54))
 const motion=new T.Vector4(),optics=new T.Vector4(),gaze=createGaze(id),frown={value:0}
 const profile=new T.Vector4(...features[index],.5+.5*Math.sin(id*3.713))
 const fit=new T.Vector4(f?1:0,index===1?1:0,[16.6,15.6,17.9,18,15.8,15.8][index],.5+.5*Math.cos(id*2.27))
 const mat=new T.MeshStandardMaterial({vertexColors:true,roughness:.59,side:T.DoubleSide})
 mat.onBeforeCompile=shader=>{
 skinShader(shader)
 Object.assign(shader.uniforms,{frown,optics:{value:optics},fit:{value:fit},skinSample:{value:shapes.pigment},detailMap:{value:shapes.detailMap},eyeMap:{value:shapes.eyeMap},profile:{value:profile},shape:{value:shape},motion:{value:motion},skinColor:{value:skin},hairColor:{value:hair.color}})
 shader.vertexShader='attribute float part,finish; varying float glossBase; uniform float frown; uniform vec4 shape, motion, profile, fit,optics; varying vec3 restPoint; varying float region;\n'+shader.vertexShader.replace('#include <begin_vertex>',`
 #include <begin_vertex>
 restPoint=position;region=part;glossBase=finish;
 float flank=abs(position.x),h=position.y;
 float cheek=exp(-pow(abs(h+25.)/26.,2.));
 float front=smoothstep(37.,77.,position.z);
 float lower=1.-smoothstep(-98.,-38.,h);
 float eye=exp(-pow(abs(flank-31.)/21.,4.)-pow(abs(h)/11.,2.))*front;
 transformed.x*=1.+shape.x*lower+shape.y*cheek+shape.w*front;
 transformed.z+=front*((shape.z*71.-2.7)*exp(-pow(flank/19.,2.)-pow(abs(h+39.)/24.,2.)) + cheek*2.8);
 // Move the entire orbital region together with its eyeballs and brows.
 float orbit=front*exp(-pow(abs(h-1.)/30.,4.));
 transformed.y-=orbit*(3.4+fit.x*.9);
 transformed.z+=front*1.6*exp(-pow(flank/14.,2.)-pow(abs(h+20.)/20.,2.));
 transformed.y+=shape.z*36.*lower;
 transformed.y+=eye*(flank-31.)*(.061+shape.z);
 transformed.y-=eye*h*(.135-.081*fit.x);
 // Keep the office crown in proportion to the jaw and the fitted groom.
 if(part<.5||part>5.5){
 // The upper lid leads the blink. Looking down brings it along part way.
 float upper=smoothstep(-2.,3.3,h);
 float lidFollow=motion.w*(upper*5.3+1.14)-(.39+.17*sign(position.x)*profile.w)*upper;
 transformed.y+=eye*(lidFollow*(1.-motion.x)-motion.x*(h+1.8));
 transformed.z+=eye*motion.x*2.45;
 float mouth=front*exp(-pow(abs(h+profile.x)/15.,2.)-pow(abs(flank-19.)/14.,2.));
 transformed.y+=motion.y*mouth*4.5;
 transformed.y+=front*exp(-pow(flank/14.,2.)-pow(abs(h+profile.x)/6.,2.))*.4;
 transformed.x+=sign(position.x)*motion.y*mouth*4.6;
 float jaw=smoothstep(-26.,45.,position.z)*exp(-pow(abs(h+79.)/32.,2.))*smoothstep(24.,55.,flank);
 transformed.x+=sign(position.x)*jaw*(shape.z*46.-4.1*fit.y-1.55);
 transformed.z+=front*exp(-pow(abs(h+58.)/19.,2.)-pow(abs(flank-26.)/16.,2.))*2.4;
 transformed.x+=sign(position.x)*smoothstep(3.,25.,flank)*front*exp(-pow(abs(h+101.)/14.,2.))*fit.x*3.1;
 transformed.z+=front*exp(-pow(flank/24.,2.)-pow(abs(h+100.)/17.,2.))*shape.y*58.;
 transformed.y+=eye*(profile.w-.5)*h*.125;
 }else if(part<1.5||part>4.5){
 // Vary the arch, brow height and taper without displacing the eye socket.
 float tail=smoothstep(22.,52.,flank);
 float mid=fit.z-.0175*pow(abs(flank-31.),2.);
 float arch=15.7+fit.x*1.45+profile.w*1.9-.009*pow(abs(flank-31.),2.)-tail*fit.w*1.2;
 if(part<1.5)transformed.y+=arch-mid+(h-mid)*(.19-.24*fit.x);
 else transformed.y+=(profile.w-.5)*1.56-(fit.w-.5)*tail*1.95;

 transformed.y-=frown*(1.-tail)*3.8;
 transformed.x-=frown*sign(position.x)*(1.-tail)*1.5;
 transformed.z+=part<1.5?.57:.19;
 }else if(part<2.5){
 transformed.z-=motion.x*4.;
 // A shallow corneal dome follows the iris without translating the globe.
 vec2 center=vec2(sign(position.x)*30.77,.08)+15.*vec2(motion.z-sign(position.x)*optics.x,motion.w);
 transformed.z+=.34*(1.-smoothstep(1.9,6.2,length(position.xy-center)))*smoothstep(82.,87.,position.z);
 }
 `)
 shader.fragmentShader='varying float glossBase;uniform vec3 skinColor,hairColor;uniform vec4 profile,fit,motion,optics;uniform sampler2D skinSample,detailMap,eyeMap;varying float region;varying vec3 restPoint;\n'+shader.fragmentShader.replace('#include <color_fragment>',`
 #include <color_fragment>
 vec3 v=restPoint;float r=abs(v.x);float lipGloss=0.;
 // Continuous coordinates across jaw, chin and neck in millimetres.
 float wrap=atan(v.x,v.z+9.);
 vec2 tissueUV=vec2(wrap*mix(78.,48.,smoothstep(105.,150.,-v.y)),v.y+.12*v.z)+profile.w*73.;
 vec4 micro=skinTexture(tissueUV);
 if(region<.5){
 vec3 tint=clamp(diffuseColor.rgb*1.73,.13,1.21);
 tint=mix(tint,vec3(.985),.18*smoothstep(.19,.75,tint.g));
 float flush=exp(-pow(abs(r-39.)/19.,2.)-pow(abs(v.y+24.)/17.,2.))*smoothstep(30.,68.,v.z);
 float fw=smoothstep(62.,86.,v.z);
 float seam=v.y+profile.x-.0035*r*r;
 float lip=exp(-pow(r/21.,4.)-pow(abs(seam)/6.9,2.))*fw;
 lipGloss=lip;
 float nostril=exp(-pow(abs(r-profile.y)/3.45,2.)-pow(abs(v.y+profile.z)/1.89,2.))*fw;
 float archX=r-mix(30.8,33.3,step(17.,fit.z));
 float rim=4.78-.029*archX*archX;
 float lid=exp(-pow(abs(archX)/12.8,6.)-pow(abs(v.y-rim)/1.04,2.))*fw;
 float crease=exp(-pow(abs(archX)/11.,4.)-pow(abs(v.y-rim-2.85)/.74,2.))*fw;
 vec2 spot=floor(v.xy*2.+profile.w*97.);
 float pore=fract(sin(dot(spot,vec2(41.13,16.71)))*1395.54);
 float clarity=1.-smoothstep(.34,1.2,fwidth(v.y));
 diffuseColor.rgb=tint*skinColor*skinTint(micro)*(1.+clarity*.054*(pore-.5))*vec3(1.+.036*flush,1.-.018*flush,1.-.01*flush);
 diffuseColor.rgb*=1.-.63*nostril-(.6+.17*fit.x)*lid-.14*crease;
 diffuseColor.rgb=mix(diffuseColor.rgb,diffuseColor.rgb*vec3(1.02,.62,.66),lip);
 diffuseColor.rgb*=1.-lip*.34*exp(-pow(abs(seam)/1.15,2.));
 // Occlusion at the tear trough, nasal ala, philtrum and lower lip.
 float trough=exp(-pow(abs(archX)/14.,4.)-pow(abs(v.y+7.8-.017*archX*archX)/2.7,2.));
 float socketShade=exp(-pow(abs(archX)/19.,4.)-pow(abs(v.y-4.)/9.5,2.));
 float wing=exp(-pow(abs(r-16.)/3.2,2.)-pow(abs(v.y+profile.z-2.4)/5.1,2.));
 float bridge=exp(-pow(r/5.5,2.)-pow(abs(v.y+27.)/17.,2.));
 float underLip=exp(-pow(r/14.,4.)-pow(abs(seam+11.)/3.2,2.));
 float corner=exp(-pow(abs(r-19.)/3.5,2.)-pow(abs(seam)/2.2,2.));
 float philtrum=exp(-pow(r/2.8,2.)-pow(abs(seam-12.)/4.6,2.));
 float dim=.17*trough+.12*socketShade+.27*wing+.142*underLip+.23*corner+.085*philtrum;
 diffuseColor.rgb*=1.+fw*(.065*bridge-dim);
 diffuseColor.rgb*=vec3(1.+.023*flush,1.-.034*flush,1.-.015*flush);
 diffuseColor.rgb*=1.-fw*lip*.10*clarity*(.5+.5*cos(r*3.15+.28*seam));
 // Transfer just the high-frequency colour variation of the cheek and
 // forehead. Mask the orbital, mouth, nose, and hair regions completely.
 vec2 site=vec2(.5,.38)+vec2(v.x,-v.y)*vec2(.00387,.00282);
 float cheekPatch=smoothstep(29.,39.,r)*(1.-smoothstep(58.,67.,r))*smoothstep(7.,21.,-v.y)*(1.-smoothstep(64.,80.,-v.y));
 float forehead=(1.-smoothstep(30.,42.,r))*smoothstep(17.,31.,v.y)*(1.-smoothstep(64.,72.,v.y));
 vec3 albedo=texture2D(skinSample,site).rgb;
 vec3 blur=texture2D(skinSample,site,3.1).rgb;
 vec3 pigment=clamp((albedo-blur)/(blur+.06),vec3(-.46),vec3(.28));
 diffuseColor.rgb*=1.+(cheekPatch+forehead)*fw*pigment*.79;
 float beard=(1.-fit.x)*(.63+.37*profile.w)*smoothstep(45.,84.,-v.y)*(1.-smoothstep(108.,125.,-v.y))*(1.-lip);
 float philtrumShadow=exp(-pow(r/21.,4.)-pow(abs(seam-11.)/5.,2.));
 float laughLine=exp(-pow(abs(r-17.-.33*(-v.y-profile.z))/2.9,2.)-pow(abs(seam-15.)/16.,2.));
 diffuseColor.rgb*=1.-.13*fw*laughLine;
 diffuseColor.rgb*=1.-(beard+philtrumShadow*(1.-fit.x))*vec3(.15,.102,.067)*(.91+clarity*1.38*(pore-.4));
 float browArch=15.9+1.7*fit.x-.0095*(r-33.)*(r-33.)-.109*max(0.,r-39.);
 float browShade=exp(-pow(abs(v.y-browArch)/2.62,2.))*smoothstep(10.,19.,r)*(1.-smoothstep(43.,54.,r));
 diffuseColor.rgb*=1.-.47*browShade*fw;
 float temple=smoothstep(46.,72.,r);
 diffuseColor.rgb*=1.-.32*smoothstep(23.-temple*29.,69.-temple*31.,v.y);
 diffuseColor.rgb*=1.-.14*temple;
 diffuseColor.rgb*=1.-.27*smoothstep(71.,111.,-v.y)+.065*smoothstep(127.,167.,-v.y)-.22*smoothstep(149.,190.,-v.y);
 diffuseColor.rgb=mix(diffuseColor.rgb,hairColor,smoothstep(73.,84.,v.y));
 }else if(region<1.5){
 float line=v.y*4.8-r*(4.6-.085*r)+2.8*sin(r*.36+v.y*.62)+3.4*micro.w;
 float grain=.5+.25*sin(line)+.25*sin(1.73*line+3.4*sin(v.y*1.6+r*.22));
 float ends=smoothstep(41.,54.,r)+1.-smoothstep(10.,23.,r);
 float threshold=.122+.31*ends;
 grain=mix(grain,.54,smoothstep(.15,.63,fwidth(r)));
 if(grain<threshold)discard;
 diffuseColor.rgb=hairColor*(.86+1.72*grain)+vec3(.006,.004,.003);
 diffuseColor.rgb=mix(diffuseColor.rgb,skinColor,.034+.044*grain+.22*smoothstep(43.,54.,r)+.28*(1.-smoothstep(13.,20.,r)));
 }else if(region<2.5){
 // Rotate the visible sphere about its fitted centre. Eye corners, lid
 // occlusion and the tear line stay in socket coordinates during a saccade.
 vec2 socket=vec2(r-30.77,v.y-.08);
 vec3 globe=normalize(vec3(socket.x*sign(v.x),socket.y,v.z-75.12));
 float yaw=motion.z-sign(v.x)*optics.x;
 vec3 right=vec3(cos(yaw),0.,-sin(yaw));
 vec3 up=vec3(-sin(yaw)*sin(motion.w),cos(motion.w),-cos(yaw)*sin(motion.w));
 vec2 q=15.*vec2(dot(globe,right),dot(globe,up));
 float d=length(q);
 vec3 pigment=texture2D(eyeMap,vec2(.5)+q*vec2(.078,-.078)).rgb;
 float angle=atan(q.y,q.x);
 float fibrous=sin(47.*angle+1.5*d)*sin(89.*angle-.84*d);
 vec3 iris=pigment*vec3(1.51,1.35,1.14)*(.76+profile.w*.5)+vec3(.012,.008,.005);
 iris*=1.+.24*fibrous+.16*cos(123.*angle+1.6*sin(d));
 iris+=vec3(.071,.033,.012)*exp(-pow(abs(d-3.02)/.85,2.));
 iris*=1.-.75*smoothstep(4.61,5.8,d);
 iris=mix(vec3(.004,.003,.003),iris,smoothstep(optics.y-.15,optics.y+.16,d));
 float corner=smoothstep(6.4,12.6,abs(socket.x));
 vec3 white=min(vec3(.78,.742,.706),diffuseColor.rgb*1.86+vec3(.141));
 white*=1.-corner*vec3(.19,.4,.42);
 float waterline=exp(-pow(abs(socket.y+3.88-.016*socket.x*socket.x)/.44,2.));
 float shade=smoothstep(-1.8,4.,socket.y+.022*socket.x*socket.x);
 diffuseColor.rgb=mix(iris,white,smoothstep(5.47,5.98,d))*(1.-.6*shade);
 diffuseColor.rgb+=waterline*vec3(.094,.076,.069);
 // A broad cool window reflection and a small warm ceiling catchlight.
 vec2 light=globe.xy*15.-q*.17;
 vec2 glint=light-optics.zw;
 float window=1.-smoothstep(.25,.61,max(abs(glint.x)*.63,abs(glint.y)));
 window*=.36+.64*smoothstep(.036,.16,abs(glint.x+.23));
 float key=1.-smoothstep(.09,.53,length(glint-vec2(1.32,-.48)));
 diffuseColor.rgb+=vec3(.44,.51,.65)*window+vec3(.87,.81,.74)*key;
 diffuseColor.rgb+=vec3(.094,.132,.174)*exp(-dot(glint,glint)*.31);
 diffuseColor.rgb*=1.-.37*corner;
 }else if(region<3.5){
 float fiber=atan(v.x,v.z+14.)*134.+v.y*.26+3.*micro.b;
 float strand=.7+.13*sin(fiber)+.09*sin(fiber*2.77+v.y*.19);
 diffuseColor.rgb=hairColor*strand*(1.35+.47*micro.z);
 }else if(region<4.5)diffuseColor.rgb=skinColor*vec3(.20,.067,.06);
 else diffuseColor.rgb=(hairColor*.76+vec3(.006,.004,.003))*(.43+vColor.r*1.44);
 `).replace('#include <roughnessmap_fragment>',`
 #include <roughnessmap_fragment>
 if(region<.5)roughnessFactor=clamp(glossBase-.125*lipGloss+.19*micro.z,.31,.78);
 if(region>1.5&&region<2.5)roughnessFactor=.24;
 if(region>3.5)roughnessFactor=.9;
 `).replace('#include <normal_fragment_maps>',`
 #include <normal_fragment_maps>
 if(region<.5)normal=skinNormal(normal,-vViewPosition,tissueUV,micro.xy*.71);
 // Reuse only the driver's relief map. Pigment comes from the office crowd mesh.
 if(region<.5&&restPoint.z>25.){
 vec2 skinUV=vec2(.5,.381)+vec2(restPoint.x,-restPoint.y)*vec2(.00386,.00286);
 vec2 relief=texture2D(detailMap,skinUV).rg*2.-1.;
 float facing=smoothstep(31.,80.,restPoint.z);
 float center=1.-smoothstep(13.,30.,abs(restPoint.x));
 float noseMouth=center*(1.-smoothstep(25.,46.,abs(restPoint.y+55.)));
 float socket=1.-smoothstep(.58,1.15,length((abs(restPoint.xy)-vec2(31.,0.))/vec2(22.,19.)));
 float strength=facing*(1.-max(noseMouth,socket));
 // Follow the turning head, including in the bathroom mirror.
 vec3 dx=dFdx(-vViewPosition),dy=dFdy(-vViewPosition);
 vec2 du=dFdx(skinUV),dv=dFdy(skinUV);
 vec3 tangent=dx*dv.y-dy*du.y,bitangent=dy*du.x-dx*dv.x;
 float s=inversesqrt(max(1.e-20,max(dot(tangent,tangent),dot(bitangent,bitangent))));
 normal=normalize(normal+(tangent*relief.x+bitangent*relief.y)*s*.84*strength);
 }
 `).replace('#include <lights_fragment_end>',`
 #include <lights_fragment_end>
 // Retain shape in the bright, diffuse office lighting. Shade the underside
 // of the chin and the sides of the nose with the world-space normal.
 if(region>4.5){
  // Keep both mirrored sides of the hair ribbons equally matte.
  reflectedLight.directSpecular=vec3(0.);
  reflectedLight.indirectSpecular=vec3(0.);
  reflectedLight.indirectDiffuse=diffuseColor.rgb*.65;
  reflectedLight.directDiffuse*=.42;
 }
 if(region<.5){
  vec3 worldN=inverseTransformDirection(normal,viewMatrix);
  float sky=dot(worldN,normalize(vec3(.38,1.,-.26)));
  float cavity=smoothstep(-.56,.86,sky);
  reflectedLight.indirectDiffuse*=mix(vec3(.64,.56,.54),vec3(1.24,1.23,1.23),cavity);
 }
 `)
 }
 const head=new T.Mesh(shapes[index*3+2],mat)
 const roots=new T.Mesh(shapes[index*3+20],mat)
 head.name='Office / portrait '+index
 head.scale.set(.000944*width,(f?.001031:.000981)*height,.000968)
 head.position.set(0,.11,.004)
 head.add(roots);group.add(head)
 const lip=new V(0,-profile.x,0)
 const v=head.geometry.attributes.position
 for(let i=0;i<v.count;i++)if(Math.abs(v.getX(i))<4&&Math.abs(v.getY(i)-lip.y)<4)lip.z=Math.max(lip.z,v.getZ(i))
 lip.z+=2;lip.y+=shape.z*27
 let lod=2
 const closeKey=36+index
 head.userData.gaze=gaze.state
 head.userData.animate=(t,talking,distance,pose,cam)=>{
 const near=distance<3.65+(lod>=2?.48:0)
 const next=distance<1.87+(lod===3?.3:0)?3:near?2:distance<9+(lod===1?.55:0)?1:0
 if(lod!==next){
 lod=next
 if(lod===3)shapes[closeKey]??=groomEyes(refineFace(shapes[index*3+2],features[index]),index)
 head.geometry=shapes[lod===3?closeKey:index*3+lod]
 roots.geometry=shapes[index*3+18+Math.min(lod,2)]
 }
 const phase=t+id*1.751
 if(near)head.userData.sway?.(t)
 const eye=gaze.update(t,pose,talking,head,near?cam:null)
 frown.value=.27*(pose?.tension||0)+.54*(pose?.error||0)+.21*(pose?.think||0)-eye.lift*.29+.052*eye.blink
 motion.set(near?eye.blink:0,.78-.1*(pose?.tension||0)+.087*Math.sin(phase*.69)+.34*eye.lift*(talking?1:.46),eye.yaw,eye.pitch)
 optics.set(eye.vergence,eye.pupil,-1.64+eye.yaw*.93,1.18+eye.pitch*.73)
 }
 return {mesh:head,point:lip}
}
function dressPortrait(actor,bank,model,profile,number){
 const id=profile.id,f=profile.gender==='女',b=bones(actor)
 printGarment(actor.getObjectByName('Office_Outfit'),model,bank.userData.ink)
 if(id>=30)number=(number*3+5)%(f?14:16)
 actor.updateMatrixWorld(true)
 const joint=b.Head,origin=pos(joint)
 // Size the face from the standing skeleton. A wide jacket or a narrow waist
 // should not stretch the skull, the glasses or the jaw along with it.
 actor.userData.hemClearance=({10:.301,13:.281,6:.261,14:.25,15:.24})[model]??.236
 const stature=origin.y+.194*actor.scale.y
 const size=T.MathUtils.clamp(1+.56*(stature-1.77)+(f?-.018:0),.91,1.05)
 const group=new T.Group()
 actor.userData.portrait=group
 group.name='portrait_'+id
 group.quaternion.copy(joint.getWorldQuaternion(new Q()).invert())
 joint.add(group)
 const complexion=skinTone(model)
 const hair=new T.MeshStandardMaterial({color:[0x211a17,0x1d1918,0x382822,0x161419,0x352321,0x211f23,0x261f1d,0x352a25,0x544d47,0x383431,0x55504e,0x35312f,0x201e1b,0x30211d,0x201f21,0x342a23][number],roughness:.72,side:T.DoubleSide})
 function form(x,y,z,w,h,d,mat=hair,rz=0){
 const o=new T.Mesh(skullUnit,mat);o.position.set(x,y,z);o.scale.set(w,h,d);o.rotation.z=rz;group.add(o);return o
 }
 const radius=f?.074:.079
 actor.userData.lip=spectator(group,bank.userData.shapes,complexion,id,f,hair,number)
 // Each strip follows a comb line, with width measured across the scalp.
 const {sin,cos,PI}=Math
 const pts=[],indices=[],uv=[],colors=[],tangents=[]
 let seed=937+id
 const rand=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296)
 function strip(path,width,tone){
 const base=pts.length/3,curve=new T.CatmullRomCurve3(path.map(p=>new V(...p)))
 let across
 for(let n=0;n<=16;n++){
 const t=n/16,p=curve.getPoint(t),d=curve.getTangent(t)
 if(!across)across=new V().crossVectors(d,new V(p.x,p.y-.092,p.z)).normalize()
 across.addScaledVector(d,-across.dot(d)).normalize()
 const normal=new V().crossVectors(across,d)
 const w=width*(.68+.37*sin(PI*t))*(1-.74*smooth(t,.61,1))
 for(let i=0;i<3;i++){
 const v=p.clone().addScaledVector(across,(i-1)*w).addScaledVector(normal,i===1?w*.14:0)
 pts.push(v.x,v.y,v.z);uv.push(i*.5,t);tangents.push(d.x,d.y,d.z)
 const c=tone*(.54+.65*sin(t*PI))
 colors.push(c,c,c)
 const k=base+3*n+i
 if(i&&n)indices.push(k-4,k-3,k,k,k-1,k-4)
 }
 }
 }
 const part=(f?[.18,-.26,.04,.42,-.15,.46,.32,-.36,.1,-.25,.29,-.34,.14,-.12]:[-.36,.28,-.19,.16,.37,-.29,.36,-.33,.15,.37,-.32,.34,.05,-.5,.24,-.24])[number]
 const length=f?[.245,.123,.189,.062,.156,.021,.224,.093,.045,.169,.013,.077,.203,.109][number]:0
 const short=!f&&[1,4,8,10,14].includes(number)
 const lift=short?.002:.005+.0018*(number%4)
 const wave=f?.007+.002*(number%4):.001
 // The character’s fitted groom forms the roots under each sweep.
 for(const sign of [-1,1]){
 const root=part*.068,wide=1-sign*part
 for(let k=0;k<80;k++){
 const u=k/79,a=(f?.86:.97)+u*2.5,c=cos(a),s=sin(a)
 const x=sign*(radius+(f?.014:.003)+lift*.36+.004*rand())*s,z=-.009+.114*c
 const l=length*(.83+.22*rand()),phase=number+u*6+rand()*.5
 const end=(f?.071-.047*u:.076-.033*u)+.012*rand()-l+(short?.015:0)
 const path=[[root*(1-u)-sign*.011,.199-.026*u,.062-.15*u],
 [root*.66+x*.51,.191+lift*.65-.026*u+.005*rand(),z*.6+.026-.041*u],
 [x*.94,.155+.006*rand(),z+.005],[x,.109,z]]
 if(l>.025)path.push([x+sign*wave*sin(phase),.075-l*.37,z+.012*cos(phase)],[x+sign*wave*cos(phase),.071-l*.74,z+.014*sin(phase)])
 const curl=f&&length>.04&&length<.134
 path.push([x*(curl?.86:f?1.04:.84)+sign*wave*(curl?.36:1)*sin(phase+2),end,curl?z*.88:f?z-.005:z*.79])
 strip(path,.0045+rand()*.005,.64+rand()*.66)
 // Finer flyaway strands along the outer arc share the same indexed buffer.
 if(k%3===0)strip(path.map(([xx,yy,zz],n)=>[xx+sign*.0028,yy+(n<3?.0014:-.004*rand()),zz+.002*cos(n)]),.0015,.76+rand()*.9)
 }
 // Follow the occipital curve instead of cutting the sideburns off in a straight line.
 for(let k=0;k<54;k++){
 const a=1.04+k*.039,r=sin(a),c=cos(a),x=sign*r*(radius+.003+rand()*.004)
 const z=-.011+c*.116,overEar=Math.exp(-(((a-1.5)/.21)**2))
 const edge=.058+.036*overEar+.005*rand()-.027*Math.max(0,-c)
 const curve=[[x*.72,.163,z*.76],[x*.96,.13,z],[x,.103,z+.003],[x*.98,edge+.014,z*.93],[x*.9,edge,z*.78]]
 strip(curve,.003+.003*rand(),.6+.57*rand())
 }
 // The fringe leaves the crown along the part, then falls in staggered
 // groups. Keep the roots inside the groom and taper the ends separately.
 const curtain=f||[0,3,6,8,9,12,15].includes(number)
 const low=f?[.021,.033,.012,.053,.029,.02,.017,.049,.031,.016,.029,.043,.014,.032][number]:
 [.044,.041,.03,.046,.026,.061,.032,.054,.023,.043,.039,.052,.027,.038,.025,.049][number]
 const edge=sign*(radius+(f?.014:.004))
 for(let k=0;k<102;k++){
 const u=k/101,piece=Math.floor(u*12),t=(piece+.5)/12
 const phase=number*.91+sign*1.4
 const clump=.13*t+.87*u
 const arc=sin(PI*clump)
 const q=part+sign*wide*(curtain?.29+.71*clump:clump)
 const x=q*radius+.003*sin(piece*3.71+phase)+.003*(rand()-.5)
 const z=.111-.054*q*q
 const y=.166-.62*low*(.75+.25*arc)-.014*q*q+.005*sin(9*clump+phase)+.003*cos(23*t+phase)+rand()*.005
 const start=root*(1-u*.28)+sign*.012*u+.003*sin(piece*3.13+phase)
 const flare=.004*sin(phase+4*clump)+.002*rand()
 const h=.196+lift-.008*clump-.014*part*part
 const outer=T.MathUtils.smoothstep(Math.abs(q),.54,1)
 const tip=Math.max(.13,y)-outer*(curtain?.043:.014)+.005*sin(18*t+phase)+.002*cos(u*60)
 const back=curtain?.011:.003
 const comb=(curtain?sign:-Math.sign(part))*(.012+.006*sin(phase+clump*4))*(1-outer)
 const path=[[start-sign*.012,.179,.01-.019*u],
 [start-sign*.002,h,.047-.008*u],
 [start+(x-start)*.34-comb*.7,h-.014+flare,.093-.037*q*q],
 [start+(x-start)*.78-comb,.165+flare+.009*(1-u),z+.006-back*u],
 [x-comb*.35,tip+.009,z-back*u+.003*rand()]]
 if(f&&length>.035&&Math.abs(q)>.82){
 const lock=(Math.abs(q)-.82)/.18
 path.push([edge*.94,.094,.041+.015*(1-lock)],[edge+flare,.073-length*.31*lock,.041-.02*lock],
 [edge+flare*1.7,.046-length*.82*lock,.027+.01*sin(phase+clump*7)])
 }else{
 const sweep=(curtain?.015:.008)*(1-outer)-.006*outer+.003*sin(phase+piece*2.71)
 path.push([x+sweep*sign+comb*.48,tip-.009*rand(),z-.006-back*u-.015*outer])
 }
 strip(path,.0027+rand()*.003,.58+rand()*.68)
 if(k%3!==0){
 const off=.001+rand()*.0042
 strip(path.map(([a,b,c],j)=>[a+.003*sin(phase+j+u*13),b+(j<3?.002:-off*(j-2)),c+.003]),.00046+rand()*.00081,.82+rand()*.83)
 }
 }
 }
 // Follow the rounded crown past the part. The fine outer guides
 // take slightly different paths to break up the smooth scalp silhouette.
 for(const sign of [-1,1])for(let i=0;i<84;i++){
  const u=i/84,root=part*.063+.002*sin(i*2.6),sweep=sign*(.073+.004*rand())*(1-.14*(2*u-1)**2)
  const z=.073-.145*u,fall=.038*Math.pow(Math.abs(2*u-1),2)
  const a=.008*(rand()-.5),h=.203+lift*.65-fall+.003*rand()
  const w=i%3===0?.00021+rand()*.00029:.0021+rand()*.0029
  strip([[root-sign*.008,h-.022,z-.017],[root,h-.004,z-.009],
   [mix(root,sweep,.42),h-.002+.004*rand(),z+.009],
   [mix(root,sweep,.81),h-.024+a,z+.012],[sweep*.97,h-.058,z*.79+a],
   [sweep,h-.09-.023*rand(),z*.58+a]],w,.67+rand()*.75)
 }
 const locks=new T.BufferGeometry()
 for(const [name,array,size] of [['position',pts,3],['uv',uv,2],['color',colors,3],['fiberTangent',tangents,3]])locks.setAttribute(name,new T.Float32BufferAttribute(array,size))
 locks.setIndex(indices)
 const strand=hair.clone();strand.vertexColors=true;strand.map=strandMap;strand.alphaTest=.28;strand.roughness=.63;strand.alphaToCoverage=true
 // Comb-direction sheen instead of bright plastic edges on each card.
 const lag=new T.Vector2(),lastFacing=new V(),facing=new V(),velocity=new T.Vector2(),step=new T.Vector2()
 const orientation=new Q()
 let previousTime=-Infinity
 // A critically damped offset at the tips only. Reset after culling so a
 // returning employee doesn't inherit an impulse from an old orientation.
 actor.userData.lip.mesh.userData.sway=t=>{
  const dt=t-previousTime
  if(dt<=0)return
  previousTime=t
  group.getWorldQuaternion(orientation)
  facing.set(0,0,1).applyQuaternion(orientation)
  if(dt>.14){lag.set(0,0);velocity.set(0,0)}
  else{
   lastFacing.sub(facing).applyQuaternion(orientation.invert())
   step.set(lastFacing.x,lastFacing.y).multiplyScalar(.009/dt).clampLength(0,.045)
   velocity.add(step).multiplyScalar(Math.exp(-dt*17))
   lag.multiplyScalar(Math.exp(-dt*12)).addScaledVector(velocity,dt).clampLength(0,.004)
  }
  lastFacing.copy(facing)
 }
 strand.onBeforeCompile=shader=>{
  shader.uniforms.lag={value:lag}
  shader.vertexShader='uniform vec2 lag; attribute vec3 fiberTangent; varying vec3 fiberDir;\n'+shader.vertexShader.replace('#include <begin_vertex>',`
   #include <begin_vertex>
   float freeEnd=smoothstep(.58,1.,uv.y)*(1.-smoothstep(.09,.174,position.y));
   transformed.xy+=lag*freeEnd*(.53+.47*(1.-smoothstep(-.03,.09,position.y)));
   fiberDir=normalize(mat3(modelViewMatrix)*fiberTangent);
  `)
  shader.fragmentShader='varying vec3 fiberDir;\n'+shader.fragmentShader.replace('#include <lights_fragment_end>',`
   #include <lights_fragment_end>
   vec3 V=normalize(vViewPosition);
   vec3 key=normalize(mat3(viewMatrix)*vec3(.36,1.,-.28));
   vec3 tangent=normalize(fiberDir);
   float band=dot(tangent,normalize(key+V));
   float reflectance=exp(-16.*(band-.09)*(band-.09))*.019+exp(-52.*(band+.12)*(band+.12))*.011;
   reflectedLight.directSpecular*=.13;
   reflectedLight.indirectSpecular=vec3(.93,.94,1.)*reflectance*(.38+.62*vColor.r)*smoothstep(.02,.35,vMapUv.y);
  `)
 }
 strand.color.multiplyScalar(1.82)
 const hairCards=new T.Mesh(locks,strand)
 // Raise the crown with the skull while leaving the ends of long hair at the collar.
 const locksPos=locks.attributes.position
 for(let i=0;i<locksPos.count;i++){
 const y=locksPos.getY(i)
 const z=locksPos.getZ(i)
 // Taper short back sections in towards the nape.
 const nape=(f&&length>.04?.23:1)*(1-T.MathUtils.smoothstep(y,.024,.13))*(1-T.MathUtils.smoothstep(z,-.087,-.013))
 const x=locksPos.getX(i)
 const cap=(f?.034:.032)-.02*Math.min(1,(x/.079)**2)-.008*smooth(z,.04,.081)
 locksPos.setXYZ(i,x*(1-.17*nape),y+cap*T.MathUtils.smoothstep(y,.123,.201),z*(1-.44*nape))
 }
 locks.computeVertexNormals()
 group.add(hairCards)
 actor.userData.lip.cards=hairCards
 const glassesStart=group.children.length
 {
 const frame=new T.MeshStandardMaterial({color:id%2?0x544538:0x18191d,metalness:.4})
 for(const s of [-1,1]){
 const lens=new T.Mesh(new T.TorusGeometry(.026,.0011,8,40),frame)
 lens.position.set(s*.032,.105,.101);lens.scale.set(.955,.63+.031*(id%5),1)
 group.add(lens)
 form(.066*s,.108,.052,.00135,.0015,.051,frame).rotation.y=-s*.17
 form(.058*s,.108,.101,.004,.0018,.002,frame)
 }
 form(0,.108,.102,.009,.002,.002,frame)
 }
 const frames=group.children.slice(glassesStart),defaultFrames=[2,6,8,11,15,17,20,23,27,29].includes(id)
 const initialColor=hair.color.clone(),coat=actor.getObjectByName('Office_Outfit'),original=coat.geometry
 const body=actor.getObjectByName('Office_Body'),bare=body.geometry
 armSkin(body.material)
 let full=original,far=false,glasses=false,armShape=bare,high=false
 actor.userData.detail=(distance,quality)=>{
  const close=distance<[1.2,2.1,3.1][quality]+(high?.33:0)
  if(close!==high){
   high=close
   body.geometry=high?closeArms(body,armShape):armShape
  }
  const next=distance>[7,10,15][quality]-(far?1:0)
  if(next===far)return
  far=next
  coat.geometry=far?distantUniform(full):full
  for(const o of frames)o.visible=glasses&&!far
 }
 actor.userData.style=opts=>{
  glasses=opts.frames==='on'||(opts.frames!=='off'&&defaultFrames)
  for(const o of frames)o.visible=glasses&&!far
  hair.color.copy(initialColor)
  if(opts.hair)hair.color.set(opts.hair)
  strand.color.copy(hair.color).multiplyScalar(1.82)
  if(full!==original)full.dispose()
  armShape=opts.color?officeArms(Number(opts.cut)||0):bare
  body.geometry=high?closeArms(body,armShape):armShape
  full=opts.color?officeOutfit(model,Number(opts.cut)||0,opts.color):original
  coat.geometry=far?distantUniform(full):full
 }
 actor.userData.style({})
 const bind=group.getWorldScale(new V())
 group.scale.set(size*(f?.975:1)/bind.x,size/bind.y,size/bind.z)
 // Maintain chin clearance relative to the collar, including shorter torsos.
 const collar=pos(b.LeftArm).y
 const dy=T.MathUtils.clamp((collar-origin.y+.093*size)/bind.y,-.043,-.016)-(model===9?.012:0)
 group.position.copy(new V(0,dy,model===15?.026:.004).applyQuaternion(group.quaternion))
}

// Shared walkable floor, sampled at 25 cm. Paths use only open tiles.
function staffFloor(scene,desks,library,limits,resources){
 const W=197,N=W*134,grid=new Uint8Array(N),team=[]
 const point=i=>new V((i%W-98)/4,0,(Math.floor(i/W)-82)/4)
 const tile=v=>Math.round(v.x*4)+98+W*(Math.round(v.z*4)+82)
 function rebuild(){
 for(let i=0;i<N;i++){
 const {x,z}=point(i)
 grid[i]=(z<.72||Math.abs(x)<20.49)&&i%W>0&&i%W<W-1&&!limits.some(([a,b,w,d])=>Math.abs(x-a)<w&&Math.abs(z-b)<d)&&Math.hypot(x,z+1.49)>.75
 }
 for(const m of team){
  if(!m.path?.length||m.meeting)continue
  const target=m.path.at(-1)
  const detour=route(m.at,target)
  if(detour)m.path=detour
 }
 }
 rebuild()
 function route(a,b,avoid=null){
 const start=tile(a),end=tile(b),parent=new Int32Array(N).fill(-1),q=[start]
 if(avoid){
 for(const person of avoid){
 const k=tile(person)
 for(let u=-2;u<=2;u++)for(let v=-2;v<=2;v++)if(u*u+v*v<=4)parent[k+u+W*v]=-2
 }
 parent[end]=-1
 }
 parent[start]=start
 for(let j=0;j<q.length&&parent[end]<0;j++){
 const k=q[j]
 for(const n of [k+1,k-1,k+W,k-W])if(grid[n]&&parent[n]===-1){parent[n]=k;q.push(n)}
 }
 if(parent[end]<0)return null
 const list=[]
 let prev=0
 for(let k=end;k!==start;k=parent[k]){
 const dir=k-parent[k]
 if(dir!==prev)list.push(point(k))
 prev=dir
 }
 return list.reverse()
 }
 const random=n=>Math.floor(Math.random()*n)
 // Each activity owns the actual seat, appliance or stall until the actor exits.
 const {spots,machines,drink,takes,statusPanel}=resources
 const places=[]
 const add=(kind,device,x,z,angle,duration)=>{
 const entry=point(tile(new V(x,0,z)))
 if(grid[tile(entry)])places.push({kind,device,entry,angle,duration})
 }
 for(const machine of machines)add('drink',machine,machine.x,3.25,0,10)
 for(const spot of spots){
 if(spot.atrium)add('sofa',spot,spot.x,spot.z-spot.atrium*.68,spot.atrium>0?Math.PI:0,23)
 else if(spot.type==='rest'&&spot.z<0)add('window',spot,spot.x,spot.z+.74,Math.PI,16)
 if(spot.type==='run')add('run',spot,spot.x,8.75,0,22)
 if(spot.type==='rest'&&spot.z>9&&spot.x!==-1.3)add('sofa',spot,spot.x,9.5,Math.PI,26)
 if(spot.type==='flush')add('wc',spot,spot.x+.70,11,Math.PI,11)
 }
 let camera=new V()
 const ease=T.MathUtils.smoothstep
 const titles={window:'窗边休息',drink:'喝咖啡',run:'跑步健身',sofa:'沙发休息',wc:'使用卫生间'}
 function release(m){
 const place=m.place
 if(!place)return
 const d=place.device
 if(d.stall){d.stall.gate.open=false;d.stall.gate.occupant=null;d.basin.position.y=.508;d.swirls.forEach(o=>o.visible=false)}
 if(place.kind==='drink'){
 if(m.started){d.ready=false;d.time=0;d.cup.visible=true;d.stream.visible=false}
 m.cup.visible=false
 }
 if(place.kind==='run'){statusPanel(d.readout.map.image.getContext('2d'),0,0,0);d.readout.map.needsUpdate=true}
 d.occupant=null;m.vacating=false;m.place=null;m.goal=null;m.started=false;m.activity='';m.use=0
 }
 function available(m,p){
 const d=p.device
 if(d.occupant||d.priority>performance.now()||drink.action&&drink.action.view===d.view||Math.hypot(camera.x-p.entry.x,camera.z-p.entry.z)<1.38)return false
 if(p.kind==='wc'&&(m.female!==(d.x>18)||d.stall.gate.open||d.stall.waste.visible||drink.action?.stall===d.stall))return false
 if(p.kind==='drink'&&(d.ready||d.time||drink.trip===d.name||drink.kind===d.name))return false
 return true
 }
 function awayPath(m,initial=false){
 // Start with a few open seats in the commons so the player can sit down.
 const crowded=initial&&places.filter(p=>p.device.atrium&&p.device.occupant).length>=4
 const options=places.filter(p=>available(m,p)&&!(crowded&&p.device.atrium))
 const origin=initial||m.phase==='out'?m.home:m.at
 while(options.length){
 const primary=options.filter(p=>p.kind!=='window')
 const pool=primary.length?primary:options
 const p=pool[random(pool.length)]
 options.splice(options.indexOf(p),1)
 const path=route(origin,p.entry)
 if(!path)continue
 m.goal=p.entry;m.place=p;p.device.occupant=m
 if(p.device.stall)p.device.stall.gate.occupant=m
 m.path=initial?[]:path;m.use=0;m.started=false;m.end=p.duration+random(6)
 if(initial)m.at.copy(p.entry)
 m.activity='前往'+(p.kind==='drink'?(p.device.name+'机'):titles[p.kind])
 return true
 }
 return false
 }
 function selectSide(m){
 const observer=camera.clone();observer.y=0
 for(const side of [1,-1]){
 const candidate=point(tile(new V(m.d.x+side*m.sign*.75,0,m.d.z+m.sign*1.42)))
 if(grid[tile(candidate)]&&observer.distanceTo(candidate)>.65&&!team.some(n=>n!==m&&n.at.distanceTo(candidate)<.5)){
 m.home=candidate;return
 }
 }
 }
 function returnHome(m){
 selectSide(m)
 release(m)
 const path=route(m.at,m.home)
 if(!path){m.phase='break';m.pendingHome=true;return}
 m.pendingHome=false;m.path=path;m.phase='return'
 }
 // Approach a clear tile in front of the observer. Keep the existing aisle
 // graph, chair transfer and collision handling for the whole walk.
 function approachReport(from,eye,yaw,actor,knock){
  const avoid=team.filter(n=>n!==actor).map(n=>n.at)
  if(actor&&drink.hasLead&&drink.lead)avoid.push(drink.lead)
  if(knock){
   for(const x of [16.75,17,17.25,17.5]){
    const goal=new V(x,0,-14.25)
    if(!grid[tile(goal)]||avoid.some(p=>p.distanceTo(goal)<.68))continue
    const path=route(from,goal,avoid)||route(from,goal)
    if(path)return {path,goal}
   }
   return
  }
  for(const offset of [0,.55,-.55,1.1,-1.1,1.57,-1.57,2.2,-2.2,Math.PI]){
   const a=yaw+offset
   const v=new V(eye.x-Math.sin(a)*1.42,0,eye.z-Math.cos(a)*1.42)
   if(Math.abs(v.x)>24.25||v.z< -20.25||v.z>12.5||!grid[tile(v)])continue
   const goal=point(tile(v))
   if(avoid.some(p=>p.distanceTo(goal)<.68))continue
   if(limits.some(([x,z,w,d,h])=>{
    if(h<1.6)return false
    for(let f=.15;f<1;f+=.15)if(Math.abs(x-eye.x-(goal.x-eye.x)*f)<w-.23&&Math.abs(z-eye.z-(goal.z-eye.z)*f)<d-.23)return true
    return false
   }))continue
   const path=route(from,goal,[...avoid,eye])||route(from,goal,[eye])
   if(path)return {path,goal}
  }
 }
 function report(m,eye,yaw,knock){
  if(m.waitForSeat||m.destination||m.use||m.phase==='in'||m.phase==='return')return false
  if(m.phase==='work')selectSide(m)
  const dest=approachReport(['work','out'].includes(m.phase)?m.home:m.at,eye,yaw,m,knock)
  if(!dest)return false
  release(m)
  if(m.phase==='work'){m.phase='out';m.age=0}
  Object.assign(m,dest,{activity:'前往汇报',visiting:true,manual:true,until:Infinity,task:''})
  return true
 }
 function dismiss(m){
  m.visiting=false;m.activity='';m.goal=null;m.path=[]
  if(m.atWork)work(m,m.liveTitle||'工作中')
  else if(m.phase==='break'||m.phase==='out')awayPath(m)
 }
 // A reservation changes immediately, but a seated person stands up at the old desk first.
 function bindSeat(m,d){
 m.d=d;m.sign=d.reverse?-1:1
 m.seat.set(d.x,0,d.z+m.sign*.71)
 m.home.copy(point(tile(new V(d.x+m.sign*.75,0,d.z+m.sign*1.42))))
 m.lit=null;m.destination=null
 }
 function relocate(m,d){
 if(m.destination===d)return
 if(m.d===d&&!m.destination)return
 if(['work','in','out'].includes(m.phase)){
 m.destination=d
 if(m.phase!=='out'){
 selectSide(m)
 m.age=m.phase==='in'?1.4-m.age:0
 m.phase='out'
 }
 m.lit=null
 }else{
 bindSeat(m,d)
 if(m.phase==='return'||m.pendingHome)returnHome(m)
 }
 }
 function work(m,text){
 m.task=text;m.manual=true;m.until=Infinity
 if(m.phase==='work'||m.phase==='in'||m.phase==='return')return
 if(m.phase==='out'&&m.destination){release(m);return}
 if(m.phase==='out'){release(m);m.phase='in';m.age=1.4-m.age;return}
 if(m.use>0){m.end=Math.min(m.end,m.use+(m.recalled?1.04:2.1));m.returning=true;return}
 returnHome(m)
 }
 function rest(m,manual=true){
 if(m.task)m.pausedTask=m.task
 m.recalled=false
 m.manual=manual;m.task='';m.until=Infinity;m.returning=false
 if(m.phase==='work'||m.phase==='in'){
 if(m.phase==='work')selectSide(m)
 m.age=m.phase==='in'?1.4-m.age:0;m.phase='out'
 if(!awayPath(m)){
 m.path=[];m.activity='等待空位'
 }
 }else if(m.phase==='return'){m.phase='break';m.path=[];awayPath(m)}
 }
 // Yielding a facility preserves work, manual breaks and the current project.
 // Play only the exit portion of the original animation, at an accelerated rate.
 drink.vacate=m=>{
 if(!m?.place||m.vacating)return
 if(m.use>0){
 m.vacating=true
 m.end=m.use+Math.min(m.end-m.use,m.use,2.03)
 }else{
 release(m);m.path=[];m.age=m.phase==='out'?m.age:1.45
 m.activity='让出位置'
 }
 }
 function usePlace(m,dt,t){
 const p=m.place,d=p.device
 const a=m.use+=dt*(m.vacating?5.25:m.recalled&&m.returning?2.8:1),left=Math.max(0,m.end-a)
 const f=ease(Math.min(a,left),.38,1.65)
 const result={angle:p.angle,sit:0,height:0,run:false}
 m.activity=p.kind==='drink'?'喝'+d.name:titles[p.kind]
 if(p.kind==='window'){
 result.sit=f;result.height=.209*f
 m.at.z=p.entry.z+(d.z+.02-p.entry.z)*f
 m.at.x=p.entry.x+(d.x-p.entry.x)*f
 }else if(p.kind==='sofa'){
 result.sit=f;result.height=(d.atrium?.046:.085)*f
 m.at.z=p.entry.z+((d.atrium?d.view[2]:10.37)-p.entry.z)*f
 m.at.x=p.entry.x+(d.x-p.entry.x)*f
 }else if(p.kind==='run'){
 m.at.z=p.entry.z+(9.94-p.entry.z)*f
 result.height=.306*ease(f,0,.32)
 m.at.x=p.entry.x+(d.x-p.entry.x)*f
 result.run=f>.96
 if(result.run){
 d.rubber.map.offset.y-=dt*(8/3.6)*1.71
 }
 if(Math.floor(a*4)!==Math.floor((a-dt)*4)){
 statusPanel(d.readout.map.image.getContext('2d'),result.run?8:0,Math.max(0,a-1.65)*2.22,a)
 d.readout.map.needsUpdate=true
 }
 }else if(p.kind==='wc'){
 const {gate}=d.stall
 gate.open=left>1||m.vacating&&gate.open
 const stepIn=ease(Math.min(a,left),.05,.92)
 result.sit=ease(Math.min(a,left),.96,1.96)
 result.height=.048*result.sit
 m.at.x=p.entry.x+(d.x-p.entry.x)*stepIn
 m.at.z=11+.14*stepIn+.51*result.sit
 if(left<1.92){
 d.basin.position.y=.508-.024*Math.sin(Math.PI*left/1.92)
 d.swirls.forEach((o,i)=>{o.visible=true;o.rotation.z=a*8+i*2;o.scale.setScalar(1-(a+i*.2)%1);o.position.y=d.basin.position.y+.014})
 }
 }else{
 if(!m.started){m.started=true;d.time=2.5;d.ready=false}
 if(a>2.55){d.time=0;d.stream.visible=false;d.ready=false}
 result.service=serveMotion(a,left)
 // Preserve a clear aisle behind the actor. The station owns this spot for the full action.
 m.at.x=T.MathUtils.lerp(p.entry.x,d.x+.093,ease(a,0,.63))
 m.at.z=T.MathUtils.lerp(p.entry.z,3.31+(m.model===14||m.model===0?.045:.017)*result.service.lean,ease(a,0,.63))
 m.cup.visible=result.service.held
 if(m.cup.visible)d.cup.visible=false
 }
 if(left<=0){
 m.at.copy(p.entry)
 const manual=m.manual,returning=m.returning,vacating=m.vacating
 m.returning=false
 if(vacating&&!returning){
 if(p.kind==='wc'&&d.stall.gate.open&&camera.z<10.43){
 // While the door is still opaque, clear the single-file threshold.
 // Pick a free hallway tile on the appropriate side of the divider.
 const exit=point(tile(new V(d.x+.70,0,9.75)))
 const candidates=[-.95,.95,-1.35,1.35,-.7,.7].map(dx=>point(tile(exit.clone().add(new V(dx,0,0)))))
 const vacant=candidates.find(q=>grid[tile(q)]&&(q.x>17.67)===(d.x>18)&&Math.hypot(camera.x-q.x,camera.z-q.z)>.69&&
 !team.some(n=>n!==m&&n.at.distanceTo(q)<.61)&&drink.lead.distanceTo(q)>.61)
 if(vacant)m.at.copy(vacant)
 else m.makeWay=d
 }else m.makeWay=d
 }
 release(m)
 if(returning)returnHome(m)
 else if(vacating){m.path=[];m.age=1.45;m.activity='让出位置'}
 else if(!manual){work(m,m.profile.problem);m.manual=false}
 else if(!awayPath(m)){m.path=[];m.activity='等待空位'}
 return {angle:p.angle,sit:0,height:0,run:false}
 }
 return result
 }

 for(const [i,d] of desks.entries()){
 if(d.real)continue
 const female=d.profile.gender==='女'
 const models=female?[0,10,14,15]:[6,7,1,2,9,11,13]
 const num=team.filter(n=>n.female===female).length
 const model=models[num%models.length]
 const actor=clone(library.get(model)),joints=bones(actor),base={}
 const scale=(female?.91:.93)+(i*17%29)*.0035
 const build=({0:1.042,6:.983,10:1.018,14:.98,15:.98})[model]??1
 actor.scale.set(scale*build*(.956+.012*(i*7%9)),scale,scale*(.961+.011*(i*5%8)))
 actor.updateMatrixWorld(true)
 const hip=pos(joints.Hips).y
 const legs=deskLegs(actor,joints,model,.608-hip)
 legs.lounge=deskLegs(actor,joints,model,.608+.085-.042-hip)
 const cup=tumbler();cup.visible=false;cup.scale.set(.64,1,.64);scene.add(cup)
 for(const [k,b] of Object.entries(joints))base[k]=b.quaternion.clone()
 const variation=Math.floor(num/models.length)
 actor.traverse(o=>{
 if(!o.isMesh)return
 o.castShadow=false;o.frustumCulled=false
 o.material=o.material.clone()
 if(o.name==='Office_Outfit')o.material.color.set([0xffffff,0xf1f5ff,0xffebde,0xe1e9e6][variation%4])
 })
 dressPortrait(actor,resources.bank,model,d.profile,female?num:num+(i>14?1:0))
 scene.add(actor)
 const sign=d.reverse?-1:1,seat=new V(d.x,0,d.z+sign*.71)
 const home=point(tile(new V(d.x+sign*.75,0,d.z+sign*1.42)))
 const m={actor,joints,legs,base,d,sign,seat,home,hip,cup,female,model,profile:d.profile,name:d.name,at:seat.clone(),phase:'work',task:d.profile.problem,age:0,until:7+random(70),manual:false,angle:sign===1?Math.PI:0,step:0,path:[],log:[]}
 actor.visible=false
 team.push(m)
 }
 // Take a short detour off the player's intended line. A pedestrian keeps
 // the original waypoint chain, so a sidestep never skips a corridor turn.
 function sidestep(actor,at,dt,eye){
 const handoff=actor.makeWay
 const dx=at.x-eye.x,dz=at.z-eye.z
 const lane=handoff?{x:0,z:dz<0?-1:1,range:2.7}:drink.passage
 const ahead=lane?dx*lane.x+dz*lane.z:0,side=lane?dx*lane.z-dz*lane.x:0
 const need=handoff||lane&&ahead>-.08&&ahead<lane.range&&Math.abs(side)<.76
 let pass=actor.passing
 if(!pass&&!need)return null
 const clear=(x,z)=>{
 if(Math.abs(x)>=(z<.72?24.49:20.49)||z<=-20.67||z>=12.65)return false
 if(limits.some(([a,b,w,d])=>Math.abs(x-a)<w+.016&&Math.abs(z-b)<d+.016))return false
 if(drink.lead!==at&&Math.hypot(x-drink.lead.x,z-drink.lead.z)<.59)return false
 return !team.some(m=>m.at!==at&&Math.abs(x-m.at.x)<.61&&Math.hypot(x-m.at.x,z-m.at.z)<.61)
 }
 if(!pass){
 if(!handoff&&actor.tryAfter>performance.now())return null
 const sign=side<0?-1:1
 const test=(u,v)=>new V(at.x+lane.z*u+lane.x*v,0,at.z-lane.x*u+lane.z*v)
 for(const extra of [0,.38,-.24,.76]){
 for(const sense of [sign,-sign]){
 const u=sense*(handoff ? .98 : .86)-(handoff?0:side)
 const dest=test(u,extra)
 if(extra<0&&ahead<1)continue
 let ok=true
 for(let j=1;j<=10;j++){
 const sample=test(u*j/10,extra*j/10)
 if(!clear(sample.x,sample.z)||Math.hypot(sample.x-eye.x,sample.z-eye.z)<Math.min(.55,Math.hypot(dx,dz))-.001){ok=false;break}
 }
 if(ok){pass=actor.passing={from:at.clone(),dest,age:0,handoff};break}
 }
 if(pass)break
 }
 if(!pass){
 // In a single-file gap, retreat to the first place with room at the side.
 if(!handoff&&ahead<1.25)for(let i=1;i<=16;i++){
 const t=i*.125,pos=test(0,t)
 if(!clear(pos.x,pos.z))break
 if(i<4)continue
 if([1,-1].some(s=>[.25,.5,.75,.875].every(v=>{const q=test(s*v,t);return clear(q.x,q.z)}))){
 pass=actor.passing={from:at.clone(),dest:pos,age:0,retreat:true}
 break
 }
 }
 if(!pass){actor.makeWay=null;actor.tryAfter=performance.now()+180;return null}
 }
 }
 pass.age+=dt
 const rx=pass.from.x-eye.x,rz=pass.from.z-eye.z
 const blocked=Math.hypot(rx,rz)<.61||lane&&Math.abs(rx*lane.z-rz*lane.x)<.78&&rx*lane.x+rz*lane.z>-.24&&rx*lane.x+rz*lane.z<lane.range
 const dest=pass.handoff||pass.age<.55||blocked?pass.dest:pass.from
 const diff=dest.clone().sub(at),length=diff.length()
 if(pass.retreat&&length<.005&&dest===pass.dest){
 actor.passing=null
 // Preserve the route back along the clear segment if the player stops.
 if(actor.path)actor.path.unshift(pass.from)
 return null
 }
 if(pass.handoff&&(length<.005||pass.age>.65)){
 actor.passing=null;actor.makeWay=null;return null
 }
 if(length<.005&&dest===pass.from){actor.passing=null;return null}
 const step=Math.min(length,dt*2.55)
 const next=diff.clone().multiplyScalar(step/Math.max(.0001,length)).add(at)
 if(step>.0001&&clear(next.x,next.z)&&
 (Math.hypot(next.x-eye.x,next.z-eye.z)>=.56||Math.hypot(next.x-eye.x,next.z-eye.z)>=Math.hypot(dx,dz))){
 at.copy(next);return {length:step,angle:Math.atan2(diff.x,diff.z)}
 }
 if(!blocked&&pass.age>1.35){actor.passing=null;return null}
 return {length:0,angle:Math.atan2(-dx,-dz)}
 }
 drink.sidestep=sidestep
 const frustum=new T.Frustum(),clip=new T.Matrix4(),bounds=new T.Sphere(new V(),1.38)
 // Keep departure independent of the vacant rig, which can be reassigned on the same frame.
 const exits=[]
 function depart(id,actor,legs,base){
  const start=actor.position.clone(),destination=new V(14.5,0,1.75)
  if(Math.abs(start.x)>24)return
  let path
  const nearby=[]
  for(let u=-6;u<=6;u++)for(let v=-6;v<=6;v++){
   const i=tile(start)+u+v*W
   if(grid[i])nearby.push(point(i))
  }
  nearby.sort((a,b)=>a.distanceToSquared(start)-b.distanceToSquared(start))
  for(const p of nearby){
   const routeOut=route(p,destination)
   if(routeOut){path=[p,...routeOut];break}
  }
  if(!path)return
  // SkeletonUtils traverses userData via JSON. Leave live IK caches and object references on the original.
  const attrs=[]
  actor.traverse(o=>{attrs.push([o,o.userData]);o.userData={}})
  let body
  try{body=clone(actor)}finally{for(const [o,data] of attrs)o.userData=data}
  const box=new T.Group()
  function part(w,h,d,y,z,color){
   const o=new T.Mesh(new T.BoxGeometry(w,h,d),new T.MeshStandardMaterial({color,roughness:.83}))
   o.position.set(0,y,z);box.add(o)
  }
  part(.405,.253,.315,0,0,0xb5875e)
  part(.422,.043,.331,.113,0,0xd5aa78)
  part(.064,.004,.334,.136,0,0xe3c39a)
  part(.062,.065,.005,.103,.166,0xe3c39a)
  part(.132,.069,.004,-.032,.158,0xf1e6cf)
  part(.086,.008,.002,-.024,.161,0x574432)
  part(.055,.005,.002,-.042,.161,0x574432)
  body.visible=true
  scene.add(body,box)
  exits.push({id,body,j:bones(body),legs,base,box,start,path,age:0,inside:0})
 }
 function updateDepartures(t,dt,cam){
  const doors=drink.liftDoors
  for(const e of [...exits]){
   const {body,j,base,legs,box,path}=e
   e.age+=dt
   const sit=smooth(legs.ground-e.start.y,.03,.25)*(1-smooth(e.age,0,.55))
   const p=body.position
   if(!path.length&&!e.boarding){
    if(exits.find(other=>other.boarding&&other!==e))continue
    for(const door of doors)door.open=true
    if(doors.every(o=>o.t>.95)){
     e.boarding=true;path.push(new V(14.52,0,3.78))
    }
   }
   if(e.boarding){
    const clear=Math.abs(cam.position.x-14.52)>.69||Math.abs(cam.position.z-2.67)>.65
    for(const door of doors)door.open=!!path.length||!clear
    if(!path.length)e.inside+=dt
    if(!path.length&&(doors.every(o=>o.t<.04)||e.inside>4)){
     scene.remove(body,box)
     for(const o of box.children){o.geometry.dispose();o.material.dispose()}
     exits.splice(exits.indexOf(e),1)
     continue
    }
   }
   let step=0
   if(path.length&&sit<.1){
    const x=path[0].x-p.x,z=path[0].z-p.z,dist=Math.hypot(x,z)
    const turn=Math.atan2(x,z)-body.rotation.y
    if(dist>.025)body.rotation.y+=clamp(Math.atan2(Math.sin(turn),Math.cos(turn)),-5*dt,5*dt)
    step=Math.min(1.65*dt,dist)
    if(dist){p.x+=x*step/dist;p.z+=z*step/dist}
    if(dist<=step)path.shift()
   }
   for(const [name,q] of Object.entries(base))j[name]?.quaternion.copy(q)
   const walk=gait(body,legs,takes,step,dt,!sit)
   p.y=mix(legs.ground,e.start.y,sit)+walk.bob
   const local=v=>v.applyAxisAngle(new V(0,1,0),body.rotation.y)
   balance(j,base,walk,local,.04)
   if(walk.weight)locomotion(body,j,legs,walk,0)
   box.rotation.y=body.rotation.y
   box.position.copy(pos(j.Hips)).add(local(new V(0,.115,.347)))
   box.scale.setScalar(.001+.999*smooth(e.age,0,.38))
   for(const [side,s] of [['Left',1],['Right',-1]]){
    const bone=n=>j[side+n]
    if(!walk.weight){
     const dirs=[new V(s*.075,-1,0),new V(0,-1,0),new V(0,legs.toe,1)]
     if(sit)foldLeg(dirs,s,legs,seatedTransfer(legs,1.003,sit))
     const chain=['UpLeg','Leg','Foot','ToeBase']
     dirs.forEach((dir,k)=>aim(bone(chain[k]),bone(chain[k+1]),local(dir)))
    }
    reachArm(bone,box.position.clone().add(local(new V(s*.221,-.074,-.053))),local(new V(s*.58,-1,-.45)))
    aim(bone('Hand'),bone('HandMiddle1'),local(new V(-s*.14,0,1)))
    fingers(j,side,.2,t)
   }
  }
 }
 function update(t,dt,cam){
 if(exits.length)updateDepartures(t,dt,cam)
 // Clear keys even when a worker has left, moved desks or been culled.
 const view=drink.camera||cam
 for(const d of desks){
 if(!d.real)d.keyboard.release()
 d.keyboard.detail((d.x-view.position.x)**2+(d.z-view.position.z)**2<[9,23,36][drink.quality??2])
 }
 view.updateMatrixWorld()
 frustum.setFromProjectionMatrix(clip.multiplyMatrices(view.projectionMatrix,view.matrixWorldInverse))
 camera=cam.position
 for(const [i,m] of team.entries()){
 const {actor,d,sign,seat,joints:j,base,meeting}=m
 // A new session can claim a desk while its previous owner is standing up.
 // Let the outgoing animation finish before drawing the incoming worker there.
 if(!meeting&&m.waitForSeat){
 const old=m.waitForSeat
 if(old.live&&old.d===d&&old.destination&&old.phase==='out'){
 actor.visible=false;continue
 }
 m.waitForSeat=null
 }
 const at=meeting?.at||m.at
 if(!meeting&&!m.talking)m.until-=dt
 if(!meeting&&m.until<=0&&!m.destination){
 if(m.phase==='work'){if(places.some(p=>available(m,p)))rest(m,false);else m.until=3}
 else if(m.phase==='break'){work(m,m.profile.problem);m.manual=false;m.until=Infinity}
 }
 const face=sign===1?Math.PI:0
 let dsTravel=0,sit=0,moving=false,angle=face,roll=0,activity=null,transfer=false,lean=0,withdraw=0
 const pass=!meeting&&(m.phase==='break'||m.phase==='return')&&!m.talking&&!m.use&&sidestep(m,at,dt,cam.position)
 if(meeting){
  const f=meeting.sit
  sit=f;angle=meeting.yaw||0;activity={conference:true};transfer=f>0&&f<1;withdraw=1
  lean=.26*Math.sin(Math.PI*f)
  m.angle=angle;m.spin=0
  if(m.cup)m.cup.visible=false
 }else if(pass){dsTravel=pass.length;moving=dsTravel>.0001;angle=pass.angle}
 else if(m.phase==='work'){sit=1;at.copy(seat)}
 else if(m.phase==='in'||m.phase==='out'){
 m.age+=dt
 const out=m.phase==='out',u=T.MathUtils.clamp(out?m.age/1.4:1-m.age/1.4,0,1)
 transfer=true
 withdraw=smooth(u,.008,.3)
 sit=1-T.MathUtils.smootherstep(u,.145,.575)
 lean=.39*smooth(u,.035,.255)*(1-smooth(u,.27,.615))
 roll=smooth(u,.05,.36)*(1-smooth(u,.79,1))
 const lastX=at.x,lastZ=at.z
 at.copy(seat);at.z+=sign*.29*smooth(u,.035,.32)
 const pass=T.MathUtils.smootherstep(u,.48,1)
 at.lerp(m.home,pass)
 if(u>.39){
 const dir=out?1:-1
 const heading=Math.atan2(dir*(m.home.x-seat.x),dir*(m.home.z-seat.z-sign*.29))
 angle=face+Math.atan2(Math.sin(heading-face),Math.cos(heading-face))*smooth(u,.39,.64)
 const ds=Math.hypot(at.x-lastX,at.z-lastZ)
 moving=ds>.001
 dsTravel=ds
 }
 if(m.age>=1.4){
 m.phase=out?'break':'work'
 if(out&&m.destination){
 bindSeat(m,m.destination)
 if(m.task)returnHome(m)
 }
 if(!out&&!m.manual)m.until=16+random(58)
 }
 }else{
 const to=m.path[0]
 if(to&&!m.talking){
 const dir=to.clone().sub(at),distance=dir.length()
 angle=Math.atan2(dir.x,dir.z)
 const turn=Math.cos(angle-m.angle)
 const nextLeg=m.path[1]
 const bend=nextLeg?dir.dot(nextLeg.clone().sub(to).normalize())/Math.max(.001,distance):1
 const stop=nextLeg?1-.46*(1-smooth(distance,.06,.61))*(1-smooth(bend,-.6,.94)):.23+.77*smooth(distance,.01,.64)
 const pace=(m.recalled&&m.phase==='return'?3.25:1.19+.035*(i%7))*stop*(.18+.82*smooth(turn,-.1,.93))
 m.speed=T.MathUtils.damp(m.speed||0,pace,10,dt)
 const length=Math.min(distance,dt*m.speed)
 const next=at.clone().addScaledVector(dir,length/Math.max(.0001,distance))
 const observer=cam.position.clone();observer.y=0
 const closing=(point,limit)=>point.distanceToSquared(next)<limit*limit&&point.distanceToSquared(next)<point.distanceToSquared(at)
 const blocked=(!grid[tile(next)]&&grid[tile(at)])||closing(observer,.56)||(drink.lead&&closing(drink.lead,.57))||
 team.some(n=>n!==m&&closing(n.at,n.place?.kind==='drink'?.67:.55))
 if(!blocked){
 at.copy(next);m.stuck=0;dsTravel=length;moving=length>.0001
 if(distance<=length+.001)m.path.shift()
 }else{
 m.stuck=(m.stuck||0)+dt
 if(m.stuck>.36+i*.015){
 if(m.phase==='return'&&m.home.distanceTo(observer)<.64)selectSide(m)
 const path=route(m.at,m.phase==='return'?m.home:m.goal,[observer,...(drink.lead?[drink.lead]:[]),...team.filter(n=>n!==m).map(n=>n.at)])
 if(path?.length)m.path=path
 else if(m.phase==='break'&&m.place){release(m);m.path=[];awayPath(m)}
 m.stuck=0
 }
 }
 }else if(!to&&m.visiting){
  const faceTo=m.peer?.at||cam.position
  angle=drink.knocking===m.live?Math.PI:Math.atan2(faceTo.x-at.x,faceTo.z-at.z)
  m.activity=m.peer?'项目交接':'等待汇报'
 }else if(!to&&m.phase==='return'){m.phase='in';m.age=0}
 else if(!to&&m.place){
 activity=usePlace(m,m.talking&&!m.vacating?0:dt,t)
 sit=activity.sit;angle=activity.angle
 }else if(!to&&!m.talking&&(m.age+=dt)>1.8){
 if(m.pendingHome)returnHome(m)
 else if(!awayPath(m)&&!m.manual){work(m,m.profile.problem);m.manual=false}
 m.age=0
 }
 else angle=m.talking?Math.atan2(cam.position.x-at.x,cam.position.z-at.z):m.angle
 }
 rollSeat(d.chair,roll*.65*sign,dt)
 const typing=!meeting&&m.phase==='work'
 if(typing)m.recalled=false
 if(d.occupant===m&&(typing!==m.lit||m.task!==m.old)){
 m.lit=typing;m.old=m.task;d.paint(typing?m.task:'')
 }
 const turnDelta=Math.atan2(Math.sin(angle-m.angle),Math.cos(angle-m.angle))
 const angular=T.MathUtils.clamp(turnDelta*10,-5.56,5.56)
 m.spin=T.MathUtils.damp(m.spin||0,angular,19,dt)
 m.angle+=Math.sign(m.spin)===Math.sign(turnDelta)?Math.sign(turnDelta)*Math.min(Math.abs(turnDelta),Math.abs(m.spin*dt)):0
 const yaw=m.angle
 if(!moving)m.speed=0
 const belt=!!activity?.run
 const walk=gait(actor,m.legs,resources.takes,belt?dt*8/3.6:dsTravel,dt,!typing&&(!activity||belt)&&sit<=.05,belt)
 m.step=walk.phase
 const stepping=walk.weight&&(!transfer||sit<=.001)
 actor.rotation.y=yaw
 actor.position.set(at.x,T.MathUtils.lerp(m.legs.ground,.608-m.hip,sit)+walk.bob+(activity?.height||0),at.z)
 const dist=at.distanceTo(view.position)
 // Leave simulation running for hidden staff. Include extra space for their animated limbs.
 bounds.center.set(at.x,.9,at.z)
 // Open sightlines now cross several islands, including both outer wings.
 const returning=!actor.visible
 actor.visible=frustum.intersectsSphere(bounds)&&!drink.blocked(view.position,bounds.center,.84,2.35)||cam.position.x>11.54&&cam.position.z>6.7&&at.z>4
 if(!actor.visible&&(!activity||meeting)&&!actor.userData.physics)continue
 const level=drink.quality??2
 actor.userData.detail(dist,level)
 if(!returning&&(!activity||meeting&&sit===1)&&!actor.userData.physics&&dist>[6,9,11][level]&&t<(m.nextPose||0)&&m.drawn)continue
 m.nextPose=t+([.135,.095,.067][level]+(i%5)*.004)*(dist>18?1.55:1)
 const poseDt=returning?dt:Math.min(.28,t-(m.poseTime??(t-dt)))
 m.poseTime=t
 m.drawn=true
 const local=v=>v.applyAxisAngle(new V(0,1,0),yaw)
 const time=t*(.9+i%7*.045)+i
 actor.userData.lip.cards.visible=dist<[5,7,9][level]
 j.Spine1.quaternion.copy(base.Spine1);j.Spine1.rotateX(.02+.015*Math.sin(time*2)+(typing?.092:0))
 // A brief glance towards someone beside the chair. Keep the wrists on the keys.
 const bearing=Math.atan2(cam.position.x-at.x,cam.position.z-at.z)-yaw
 const turn=Math.atan2(Math.sin(bearing),Math.cos(bearing))
 // Only make eye contact with the selected nearby employee. The
 // panel must never pause movement, recall or the employee's task clock.
 const speaking=!!m.live&&m.live===drink.viewingSession&&Math.abs(turn)<2.12&&dist<3
 const notice=(typing||meeting)&&(speaking||dist<2.35&&Math.abs(turn)<1.6&&Math.sin(time*.83)>.89)
 m.look=T.MathUtils.damp(m.look||0,notice?T.MathUtils.clamp(turn,-.95,.95):0,6,dt)
 const service=activity?.service
 const read=typing?smooth(Math.sin(time*1.13+.26*Math.cos(time*3)),.42,.97):0
 j.Spine1.rotateY(m.look*.22+.023*read)
 if(service)j.Spine1.rotateX(.41*service.lean)
 j.Neck.quaternion.copy(base.Neck);j.Neck.rotateY(m.look*.78+(typing?.047:.13)*Math.sin(.81*time));j.Neck.rotateX(.07+.055*Math.sin(2*time)-Math.abs(m.look)*.18)
 balance(j,base,walk,local,lean)
 if(!typing&&!service&&!sit){
  j.Neck.rotateY(T.MathUtils.clamp(turnDelta*.24,-.43,.43))
  const bank=walk.weight*clamp(m.spin*.017,-.086,.086)
  j.Spine1.rotateZ(-bank);j.Neck.rotateZ(bank*.78)
 }
 if(typing)j.Neck.rotateX(.134*read)
 const pose=deskPose(actor,j,typing&&!m.talking?m.behavior:null,time,poseDt,cam)
 if(!actor.userData.peer?.standing)peerPose(actor,j,local,time)
 const head=actor.userData.lip.mesh
 const range=Math.hypot(at.x-view.position.x,actor.position.y+1.62-view.position.y,at.z-view.position.z)
 head.userData.animate(time,speaking||notice,range<2?range:range*[1.78,1.24,1][level],pose,cam)
 if(service){
 j.Neck.quaternion.copy(base.Neck)
 j.Neck.rotateX(.105+.151*service.nod-.238*service.sip-.058*service.swallow)
 serveCup(m.cup,m.place.device,actor,service,m.use,t)
 }
 for(const [side,s] of [['Left',1],['Right',-1]]){
 const bone=n=>j[side+n]
 const hand=bone('Hand');hand.userData.bindPosition??=hand.position.clone();hand.position.copy(hand.userData.bindPosition)
 for(const name of ['UpLeg','Leg','Foot','Arm','ForeArm','Hand'])bone(name).quaternion.copy(base[side+name])
 const dirs=[new V(s*.075,-1+.94*sit,sit),new V(0,-1,.07*sit),new V(0,-.78,1),new V(s*.38,-1,.18*sit),new V(-s*.055,-1,.19+.62*sit),new V(0,-.7,.45)]
 if(!moving&&!activity?.run&&!sit)dirs[2].y=m.legs.toe
 const onSofa=!meeting&&activity&&m.place?.kind==='sofa'
 if((!activity||onSofa||meeting)&&sit>.6){
 const seated=onSofa?m.legs.lounge:m.legs
 if(onSofa)dirs[0].x=s*(.11+.07*Math.sin(i*3+s))
 const weight=ease(sit,.6,1)
 dirs[0].y+=(seated.pitch+.06)*weight
 dirs[2].y+=(seated.toe+.78)*weight
 }
 if(transfer&&sit>.001&&sit<.999)foldLeg(dirs,s,m.legs,seatedTransfer(m.legs,m.hip,sit))
 else if(walk.weight)strideArm(dirs,walk,s)
 const chain=['UpLeg','Leg','Foot','ToeBase','Arm','ForeArm','Hand','HandMiddle1']
 for(let n=stepping?3:0;n<(typing?3:6);n++){
 const idx=n<3?n:n+1
 const direction=dirs[n]
 if(activity&&sit&&n===3)direction.set(s*.19,-1,.1)
 if(activity&&sit&&n===4)direction.set(-s*.27,-.57,.82)
 if(stepping&&n>=3)direct(bone(chain[idx]),bone(chain[idx+1]),direction,actor)
 else aim(bone(chain[idx]),bone(chain[idx+1]),local(direction))
 }
 if(!typing&&!walk.weight&&!sit&&(!activity||service))relaxedArm(actor,bone,s,local,time)
 if(activity&&sit>.05){
 // Anchor relaxed hands to each thigh in world space, independent of avatar height.
 const wrist=pos(bone('UpLeg')).lerp(pos(bone('Leg')),.62+.1*Math.sin(i*4+s))
 wrist.add(local(new V(s*.014,.117,.009)))
 reachArm(bone,pos(bone('Hand')).lerp(wrist,sit),local(new V(s*.565,-1,-.5)))
 const hand=bone('Hand'),axis=local(new V(-s*.12,-.24,1)).normalize()
 aim(hand,bone('HandMiddle1'),axis.clone())
 // Roll the palm onto the lap around the wrist-to-knuckle axis.
 if(bone('HandIndex1')&&bone('HandPinky1')){
 const across=pos(bone('HandIndex1')).sub(pos(bone('HandPinky1'))).projectOnPlane(axis).normalize()
 const inward=local(new V(-s,.11,0)).projectOnPlane(axis).normalize()
 const roll=Math.atan2(axis.dot(across.clone().cross(inward)),across.dot(inward))
 hand.rotateOnAxis(axis.applyQuaternion(hand.getWorldQuaternion(new Q()).invert()),roll*sit)
 }
 }
 if(service&&s===-1)serveArm(actor,bone,m.cup,service)
 else if(dist<8)fingers(j,side,typing?.12:activity&&sit?.062:.18,time)
 if(typing||transfer&&withdraw<1)keyHands(actor,bone,s,sign,d,pose.clock,pose.drive,withdraw,dist<6&&pose.stretch<.01)
 if(typing&&s===-1)deskGesture(actor,j,bone,pose,local,time)
 if(typing&&pose.stretch>.01)stretchArm(bone,pose,s,local,time,base[side+'Hand'])
 }
 if(stepping)locomotion(actor,j,m.legs,walk,activity?.height||0)
 if(actor.userData.peer?.standing)peerPose(actor,j,local,time)
 brace(actor,j,dt,typing,sit>.5,local)
 knockPose(actor,j,time)
 poseForearms(j)
 }
 }
 function detach(m){
  m.visiting=false;m.peer=null;m.spin=0;delete m.actor.userData.peer
  if(!m.waitForSeat){m.d.chair.position.z=0;m.d.chair.userData.seat=m.d.chair.userData.velocity=0}
  m.waitForSeat=null
  release(m)
  m.actor.visible=m.cup.visible=false
  delete m.actor.userData.physics
  Object.assign(m,{live:null,meeting:null,request:null,lit:false,task:'',manual:true,age:0,until:Infinity,returning:false,recalled:false,path:[],makeWay:null,pendingHome:false,phase:'work',use:0,speed:0,drawn:false,pausedTask:'',destination:null,activity:'',sessionView:null})
 }
 function join(m,d){
  m.waitForSeat=team.find(n=>n!==m&&n.live&&n.d===d&&!n.joining&&['work','in','out'].includes(n.phase))
  bindSeat(m,d);m.at.copy(m.seat);m.angle=m.sign===1?Math.PI:0
 }
 return {team,work,rest,update,depart,exits,rebuild,places,relocate,detach,join,report,dismiss,approachReport,route}
}

// Single scene pass with depth-aware background defocus. Allocate lazily and
// leave the normal frame path (including ADS and third person) untouched.
function inspectionFocus(){
 const size=new T.Vector2()
 const rt=new T.WebGLRenderTarget(1,1,{depthTexture:new T.DepthTexture(1,1),samples:2})
 const screen=new T.Scene(),eye=new T.OrthographicCamera(-1,1,1,-1,0,1)
 const uniforms={frame:{value:rt.texture},depthMap:{value:rt.depthTexture},radius:{value:new T.Vector2()},planes:{value:new T.Vector2()},strength:{value:0}}
 const mat=new T.ShaderMaterial({depthWrite:false,depthTest:false,uniforms,
 vertexShader:`varying vec2 v;
 void main(){v=uv;gl_Position=vec4(position.xy,0.,1.);}`,
 fragmentShader:`varying vec2 v;
 uniform sampler2D frame, depthMap;
 uniform vec2 radius, planes;
 uniform float strength;
 float distant(vec2 p){
 float z=texture2D(depthMap,p).r;
 float dist=planes.x*planes.y/(planes.y-z*(planes.y-planes.x));
 return smoothstep(1.02,2.05,dist);
 }
 void main(){
 vec3 c=texture2D(frame,v).rgb;
 float f=distant(v);
 if(f>0.001){
 vec3 sum=c;float w=1.;
 vec2 dir=vec2(.96,.28);
 for(int i=1;i<=16;i++){
 dir=mat2(-.73737,.67549,-.67549,-.73737)*dir;
 vec2 p=v+dir*radius*f*sqrt(float(i)/16.);
 float weight=distant(p);
 sum+=texture2D(frame,p).rgb*weight;
 w+=weight;
 }
 vec3 blurred=sum/w;
 blurred=mix(blurred,vec3(dot(blurred,vec3(.2126,.7152,.0722))),.16);
 c=mix(c,blurred*.79,strength*f);
 }
 gl_FragColor=vec4(c,1.);
 #include <colorspace_fragment>
 }`})
 screen.add(new T.Mesh(new T.PlaneGeometry(2,2),mat))
 return (renderer,scene,cam,power)=>{
 renderer.getDrawingBufferSize(size)
 const scale=Math.min(1,1920/size.x,1280/size.y)
 rt.setSize(Math.max(1,Math.round(size.x*scale)),Math.max(1,Math.round(size.y*scale)))
 uniforms.planes.value.set(cam.near,cam.far)
 uniforms.radius.value.set(.007*power/cam.aspect,.007*power)
 uniforms.strength.value=power
 const old=renderer.getRenderTarget()
 renderer.setRenderTarget(rt)
 try{renderer.render(scene,cam)}finally{renderer.setRenderTarget(old)}
 renderer.render(screen,eye)
 }
}
async function localSuit(loader){
 try{
 const r=await fetch('/assets/operator.glb')
 if(!r.ok||r.status===204)return null
 const {scene}=await loader.parseAsync(await r.arrayBuffer(),'/assets/')
 const parts=['Wolf3D_Outfit_Top','Wolf3D_Outfit_Bottom','Wolf3D_Body']
 if(parts.every(name=>scene.getObjectByName(name)?.isSkinnedMesh))return scene
 }catch(e){console.warn('Using the bundled suit.',e)}
 return null
}
export async function furnish(scene,desks,chair,machines,drink,mirror,limits,spots,statusPanel){
 const loader=new GLTFLoader()
 const [{scene:left},{scene:right},takes,shapes,suit]=await Promise.all([
 ...['left.glb','right.glb'].map(f=>loader.loadAsync('/assets/'+f)),fetch('/assets/motion.json').then(r=>r.json()),loadSpectators(),localSuit(loader),loadWardrobe()])
 const person=suit||figure(1,true)
 const drawHands=playerHands([left,right],drink,tumbler(),takes)

 let focus
 const reflect=await reflectedPlayer(person,mirror,scene,drink,takes,shapes)
 const library=new Map([0,1,2,6,7,9,10,11,13,14,15].map(id=>[id,figure(id)]))
 await document.fonts.load('590 178px Manrope')
 const bank={userData:{shapes,ink:uniformPrints(library)}}
 const alex=clone(library.get(7))
 const b=bones(alex)
 alex.traverse(o=>{
 if(!o.isMesh)return
 
 o.material=o.material.clone()
 o.castShadow=true;o.frustumCulled=false
 })
 // The head, neck and torso share the original skinned skeleton.
 alex.scale.setScalar(.98);scene.add(alex)
 const legs=deskLegs(alex,b,7,-.39)
 dressPortrait(alex,bank,7,desks[14].profile,desks.slice(0,14).filter(d=>d.profile.gender==='男').length)
 const fill=new T.DirectionalLight(0xfff1e6,.79)
 fill.position.set(6,6,10);scene.add(fill)
 const staff=staffFloor(scene,desks,library,limits,{spots,machines,drink,takes,statusPanel,bank})
 const contactShadows=shoeShadows(scene,[drink.avatar,alex,...staff.team.map(m=>m.actor)])
 const rest={}
 for(const [n,o] of Object.entries(b))rest[n]=o.quaternion.clone()
 const cup=tumbler();cup.scale.set(.64,1,.64);scene.add(cup)
 const slip=[[1,-.86],[1,1.65]]
 const trips={
 '咖啡':[...slip,[-6.45,1.65],[-6.357,3.297]],
 '饮水':[...slip,[-5.14,1.65],[-5.047,3.297]],
 '休息':[...slip,[-3.5,1.65],[-3.5,9.45],[-1.3,9.45]]
 }
 let offDuty=false
 const drinkDuration=8.7
 let trip='',phase='desk',age=0,index=0,yaw=Math.PI,active=0,glance=0
 const at=new V(0,0,-1.58),way=new V()
 drink.lead=at
 const switchTo=name=>{phase=name;age=0}
 const pedestrian={}
 let recalled=false,holdDesk=0,blockedTime=0
 const recall=()=>{
 recalled=true;offDuty=false;holdDesk=6
 if(phase==='rise'){age=1.65-age;phase='sit'}
 if(phase==='go'){index--;switchTo('back')}
 if(phase==='pause')age=Math.max(age,trip==='休息'?11.6:drinkDuration-.35)
 }
 const cmd=name=>{
 if(!trips[name]||name==='休息'&&drink.action?.type==='rest'&&drink.action.x===-1.3)return
 if(offDuty&&phase!=='desk'){
 offDuty=false
 if(phase==='go'){index--;switchTo('back')}
 if(phase==='pause')age=Math.max(age,trip==='休息'?11:6.6)
 if(phase==='rise'){age=1.65-age;phase='sit'}
 return
 }
 if(phase!=='desk')return
 drink.trip=trip=name;index=0;switchTo('rise')
 }
 const blend=x=>T.MathUtils.smoothstep(x,0,1)
 const lerp=T.MathUtils.lerp
 function report(eye,angle,knock){
  if(phase!=='desk')return false
  const dest=staff.approachReport(new V(1,0,-.86),eye,angle,null,knock)
  if(!dest)return false
  trips['汇报']=[[1,-.86],...dest.path.map(p=>[p.x,p.z])]
  cmd('汇报')
  return true
 }
 function resetSeat(){
  phase='desk';trip=drink.trip='';age=holdDesk=blockedTime=index=0;offDuty=recalled=false
  pedestrian.passing=pedestrian.makeWay=null;pedestrian.tryAfter=0
  yaw=Math.PI;at.set(0,0,-1.58);cup.visible=false
  delete alex.userData.physics;delete alex.userData.knock;delete alex.userData.peer
 }
 function render(renderer,cam,t,dt,moving,open,busy){
 const conference=drink.conferenceSeat
 alex.visible=!!drink.hasLead
 if(!alex.visible)resetSeat()
 if(!conference)age+=dt
 if(phase==='desk'){recalled=false;holdDesk=Math.max(alex.userData.hosting?1:0,holdDesk-dt)}
 if(alex.visible&&!conference&&!busy&&!holdDesk&&phase==='desk'&&age>2&&drink.connected&&!(drink.action?.type==='rest'&&drink.action.x===-1.3)){cmd('休息');offDuty=true}
 if(!conference&&busy&&phase!=='desk'&&phase!=='back'&&phase!=='sit'&&(trip!=='汇报'||!drink.reporter))recall()
 let sit=0,w=0,sip=0,heading=Math.PI,rolling=1,lean=0,withdraw=1
 const route=trips[trip]
 if(phase==='desk'){sit=1;rolling=0;withdraw=0}
 const pass=!conference&&(phase==='go'||phase==='back')&&drink.sidestep(pedestrian,at,dt,cam.position)
 if(conference){
  sit=conference.sit;heading=conference.yaw||0;yaw=heading;withdraw=1;lean=.28*Math.sin(Math.PI*sit)
 }else if(pass){w=pass.length;heading=pass.angle}
 else if(phase==='rise'||phase==='sit'){
 const f=blend(phase==='rise'?age/1.65:1-age/1.65)
 withdraw=smooth(f,0,.29)
 rolling=smooth(f,.03,.65)
 lean=.37*smooth(f,.02,.32)*(1-smooth(f,.33,.78))
 sit=1-smooth(f,.17,.69)
 at.set(0,0,-1.58+.72*smooth(f,.025,.69))
 heading=Math.PI-smooth(f,.66,1)*Math.PI*.5
 if(age>=1.65){if(phase==='rise')switchTo('go');else{switchTo('desk');drink.trip=trip=''}}
 }else if(phase==='go'||phase==='back'){
 const go=phase==='go',target=route[index]||[0,-.86]
 way.set(target[0],0,target[1]).sub(at)
 const dist=way.length()
 const turn=Math.cos(Math.atan2(way.x,way.z)-yaw)
 const factor=.22+.78*smooth(turn,-.18,.92)
 const slow=index===(go?route.length-1:-1)?.25+.75*smooth(dist,0,.59):1
 pedestrian.speed=T.MathUtils.damp(pedestrian.speed||0,(recalled?3.25:1.36)*factor*slow,11,dt)
 const length=Math.min(dist,dt*pedestrian.speed)
 if(dist>.001){
 heading=Math.atan2(way.x,way.z)
 const next=at.clone().addScaledVector(way,length/dist)
 const closing=p=>Math.hypot(next.x-p.x,next.z-p.z)<.57&&Math.hypot(next.x-p.x,next.z-p.z)<Math.hypot(at.x-p.x,at.z-p.z)
 if(!closing(cam.position)&&!staff.team.some(m=>closing(m.at))){
 at.copy(next);w=length;blockedTime=0
 }else if(trip==='汇报'&&(blockedTime+=dt)>.38){
  blockedTime=0
  // Replan around a colleague who stepped into the aisle after the initial route.
  // Keep the traversed prefix so recall can still retrace it without crossing desks.
  const [x,z]=go?route.at(-1):[1,-.86]
  const path=staff.route(at,new V(x,0,z),[cam.position,...staff.team.map(m=>m.at)])
  if(path?.length){
   const points=path.map(p=>[p.x,p.z])
   if(go){
    route.splice(index,route.length-index,[at.x,at.z],...points)
    index++
   }else{
    route.splice(0,route.length,...points.reverse())
    index=route.length-1
   }
  }
 }
 }
 if(dist<.004){
 index+=go?1:-1
 if(index===route.length){switchTo('pause');const m=machines.find(m=>m.name===trip);if(m){m.time=2.5;m.ready=false}}
 if(index===-2)switchTo('sit')
 }
 }else if(phase==='pause'){
 if(trip==='汇报'){
 heading=drink.knocking?Math.PI:Math.atan2(cam.position.x-at.x,cam.position.z-at.z)
 if(!drink.reporter||recalled){index=route.length-2;switchTo('back')}
 }else if(trip==='休息'){
 if(offDuty)age=Math.min(8,age)
 const f=blend(Math.min(age-1,12-age))
 at.z=9.45+.9*f;sit=f
 if(age>=12){index=route.length-2;switchTo('back')}
 }else{
 heading=0
 sip=blend(Math.min(age-3.3,6.3-age))
 if(age>=drinkDuration){machines.find(m=>m.name===trip).ready=false;index=route.length-2;switchTo('back')}
 }
 }
 if(!w)pedestrian.speed=0
 rollSeat(chair,rolling*1.64,dt)
 const turnDelta=Math.atan2(Math.sin(heading-yaw),Math.cos(heading-yaw))
 yaw+=T.MathUtils.clamp(turnDelta*(1-Math.exp(-13*dt)),-5.8*dt,5.8*dt)
 alex.rotation.y=yaw
 const walk=gait(alex,legs,takes,w,dt,!sit&&phase!=='pause')
 const h=lerp(legs.ground,!conference&&trip==='休息'&&phase==='pause'?-.315:-.39,sit)
 const point=conference?.at||at
 alex.position.set(point.x,h+walk.bob,point.z)
 const local=v=>v.applyAxisAngle(new V(0,1,0),yaw)
 const typing=alex.visible&&!conference&&phase==='desk'&&(busy||holdDesk>0)
 desks[14].keyboard.release()
 active=T.MathUtils.damp(active,typing?1:0,9,dt)
 b.Neck.quaternion.copy(rest.Neck);b.Neck.rotateY((typing?.052:.21)*Math.sin(.77*t)*(1-sip));b.Neck.rotateX(.07+.05*Math.sin(t*2)-sip*.18)
 b.Spine1.quaternion.copy(rest.Spine1);b.Spine1.rotateX(.02+.012*Math.sin(2*t)+.045*sit+active*.045)
 if(drink.reaction>0){
 const flinch=Math.sin(Math.PI*drink.reaction/.45)
 b.Spine1.rotateX(-.24*flinch);b.Neck.rotateY(.26*flinch)
 }
 balance(b,rest,walk,local,lean)
 const pose=deskPose(alex,b,typing?drink.workPhase:null,t,dt,cam)
 peerPose(alex,b,local,t)
 const bearing=Math.atan2(cam.position.x-point.x,cam.position.z-point.z)-yaw
 const turn=Math.atan2(Math.sin(bearing),Math.cos(bearing))
 const range=Math.hypot(point.x-cam.position.x,alex.position.y+1.62-cam.position.y,point.z-cam.position.z)
 const speaking=open&&range<2.8&&Math.abs(turn)<2.12
 glance=T.MathUtils.damp(glance,speaking?clamp(turn,-.92,.92)*(1-pose.report-pose.wait):0,6,dt)
 b.Neck.rotateY(glance*.82)
 b.Neck.rotateX(-Math.abs(glance)*.17)
 alex.userData.lip.mesh.userData.animate(t,speaking,range,pose,cam)
 const service=!conference&&phase==='pause'&&trip!=='休息'&&trip!=='汇报'?serveMotion(age,drinkDuration-age):null
 cup.visible=!!service?.held
 if(service){
 b.Spine1.rotateX(.41*service.lean)
 b.Neck.quaternion.copy(rest.Neck);b.Neck.rotateX(.105+.151*service.nod-.238*service.sip-.058*service.swallow)
 serveCup(cup,machines.find(m=>m.name===trip),alex,service,age,t)
 }
 for(const [side,s] of [['Left',1],['Right',-1]]){
 const bone=n=>b[side+n]
 const hand=bone('Hand');hand.userData.bindPosition??=hand.position.clone();hand.position.copy(hand.userData.bindPosition)
 const onSeat=!conference&&phase==='pause'?0:smooth(sit,.6,1)
 const dirs=[new V(s*.075,-1+.94*sit+(legs.pitch+.06)*onSeat,sit),new V(0,-1,.07*sit),
 new V(0,sit?-.78+(legs.toe+.78)*onSeat:legs.toe,1),
 new V(s*.29,-1,.08*sit),new V(-s*.16,-1,.15+.68*sit),new V(0,-.65,.34)]
 if(walk.weight)strideArm(dirs,walk,s)
 else if(phase!=='pause'&&sit>.001&&sit<.999)foldLeg(dirs,s,legs,seatedTransfer(legs,1.003,sit))
 const chain=['UpLeg','Leg','Foot','ToeBase','Arm','ForeArm','Hand','HandMiddle1']
 for(let k=walk.weight?3:0;k<6;k++){
 const idx=k<3?k:k+1
 const joint=bone(chain[idx])
 joint.quaternion.copy(rest[side+chain[idx]])
 aim(joint,bone(chain[idx+1]),local(dirs[k]))
 }
 const holding=!!service&&s===-1
 if(!walk.weight&&!sit)relaxedArm(alex,bone,s,local,t)
 fingers(b,side,holding?.52:.085+active*.055,t)
 if(alex.visible&&withdraw<1)keyHands(alex,bone,s,1,desks[14],pose.clock,pose.drive*active,withdraw,pose.stretch<.01)
 if(typing&&s===-1)deskGesture(alex,b,bone,pose,local,t)
 if(typing&&pose.stretch>.01)stretchArm(bone,pose,s,local,t,rest[side+'Hand'])
 if(conference&&sit>.05){
  const lap=pos(bone('UpLeg')).lerp(pos(bone('Leg')),.65).add(local(new V(s*.02,.118,0)))
  reachArm(bone,pos(hand).lerp(lap,sit),local(new V(s*.56,-1,-.45)))
  aim(hand,bone('HandMiddle1'),local(new V(-s*.09,-.21,1)))
 }
 if(holding)serveArm(alex,bone,cup,service)
 }
 if(walk.weight)locomotion(alex,b,legs,walk,0)
 brace(alex,b,dt,phase==='desk',sit>.5,local)
 knockPose(alex,b,t)
 poseForearms(b)
 for(const m of machines){
 if(m.time>0){
 m.time=Math.max(0,m.time-dt)
 if(!m.time)m.ready=true
 }
 const flow=m.time>0,level=flow?1-m.time/2.5:m.ready?1:0
 m.stream.visible=flow
 const low=1.117+.124*level
 m.stream.scale.set(1+.105*Math.sin(39*t),1.49-low,1)
 m.stream.position.y=(1.49+low)/2
 m.cup.visible=drink.kind!==m.name&&!(cup.visible&&trip===m.name)
 m.update(level,flow)
 m.cup.pour(m.name,level,t,flow)
 if(trip===m.name&&phase==='pause'&&age>6.5)m.ready=false
 m.light.scale.x=m.time>0?.03+.027*Math.sin(20*t):.056
 }
 if(alex.visible){
  const view=drink.camera||cam,dist=view.position.distanceTo(alex.position)
  alex.userData.detail(dist,drink.quality)
  alex.userData.lip.cards.visible=dist<[5,7,9][drink.quality]
  if(drink.blocked(view.position,alex.position,.84,2.35))alex.visible=false
 }
 staff.update(t,dt,cam)
 drink.seats(drink.camera||cam)
 reflect(cam,t,dt,moving)
 contactShadows()
 if(drink.look?.weight>.001&&!drink.camera&&!drink.third){
 focus??=inspectionFocus()
 focus(renderer,scene,cam,drink.look.weight)
 }else renderer.render(scene,drink.camera||cam)
 if(!drink.departureView&&!drink.third&&!drink.stationView)drawHands(renderer,cam,t,dt)

 }
 function yieldDevice(name,d){
 if(trip!==name||phase==='desk'||phase==='back'||phase==='sit')return
 const m=machines.find(d=>d.name===name)
 if(phase==='pause'&&d){pedestrian.makeWay=d;d.leadClearing=pedestrian}
 if(m&&phase==='pause'){m.time=0;m.ready=false;m.stream.visible=false;cup.visible=false}
 recall()
 }
 return {render,cmd,resetSeat,at,staff,depart(id,m){staff.depart(id,m?.actor||alex,m?.legs||legs,m?.base||rest)},recall,report,yieldDevice,actor:alex,get reporting(){return trip==='汇报'&&phase==='pause'},get away(){return phase!=='desk'},get status(){return phase==='desk'?'在岗':(phase==='back'||phase==='sit'?'返回工位':trip+'中')}}
}


// Camera-space position in metres followed by yaw, elevation and roll in radians.
const rifleLook=[
 [0,.165,-.131,-.37,.64,.18,-.1],
 [.21,.077,-.067,-.514,1.43,.14,-.09],
 [.35,.065,-.064,-.505,1.46,.11,-.17],
 [.49,.079,-.105,-.384,.92,.26,-.91],
 [.63,.075,-.091,-.385,.81,.25,-1.04],
 [.78,.071,-.078,-.497,1.38,.12,.12],
 [1,.161,-.16,-.386,.54,.17,.08]]
const pistolLook=[
 [0,.128,-.132,-.345,.43,.11,.15],
 [.21,.057,-.048,-.246,1.29,.19,.09],
 [.35,.048,-.039,-.238,1.37,.09,-.12],
 [.52,.066,-.067,-.269,.87,.25,-.86],
 [.71,.059,-.077,-.248,.75,.33,-1.19],
 [.82,.094,-.058,-.283,1.08,.14,-.14],
 [1,.11,-.107,-.317,.43,.09,.18]]
// Follow the camera with a short critically damped angular lag. Reset on equip
// and teleports to avoid carrying motion from a previous view.
function updateCarry(state,cam,drink,dt){
 const h=drink.gear
 const angle=(value,before)=>Math.atan2(Math.sin(value-before),Math.cos(value-before))
 const dy=angle(cam.rotation.y,state.lastYaw),dp=cam.rotation.x-state.lastPitch
 if(h!==state.held||Math.abs(dy)+Math.abs(dp)>.52){
 state.held=h;state.yaw=state.pitch=state.side=state.run=state.close=0
 }
 else if(h){
 const lerp=(x,y,rate)=>T.MathUtils.damp(x,y,rate,dt)
 const velo=1/Math.max(.008,dt)
 state.yaw=lerp(state.yaw,clamp(-dy*velo*.033,-.12,.12),14)
 state.pitch=lerp(state.pitch,clamp(-dp*velo*.034,-.115,.115),12)
 state.side=lerp(state.side,clamp((drink.lateral||0)*velo*.41,-1,1),9)
 const sprint=drink.running&&drink.travel>.0001&&!drink.reload&&!drink.attack&&!drink.look&&!drink.scopeView
 state.run=lerp(state.run,sprint?1:0,sprint?9:17)
 state.close=lerp(state.close,drink.obstructed?1:0,12)
 }
 state.lastYaw=cam.rotation.y;state.lastPitch=cam.rotation.x
}
// Weapon tracks use eye space: x to the right, y up, forward along -Z.
// Each key is time, grip centre, barrel direction. The return follows a lower arc.
const batKeys=[
 [0,.196,-.246,-.368,.17,.91,-.39],
 [.23,.298,-.163,-.275,.66,.71,-.09],
 [.32,.222,-.146,-.346,.79,.44,-.41],
 [.46,.004,-.129,-.429,-.005,.209,-.98],
 [.63,-.215,-.206,-.346,-.88,-.08,-.45],
 [.72,-.232,-.255,-.303,-.91,.02,-.36],
 [.86,-.023,-.325,-.396,-.21,.54,-.82],
 [1,.196,-.246,-.368,.17,.91,-.39]]
function trackPoint(keys,u,offset){
 let j=1
 while(j<keys.length-1&&keys[j][0]<u)j++
 const prev=keys[Math.max(0,j-2)],a=keys[j-1],b=keys[j],next=keys[Math.min(keys.length-1,j+1)]
 const dt=b[0]-a[0],t=clamp((u-a[0])/dt,0,1)
 function sample(k){
 const v0=a===prev?0:(b[k]-prev[k])*dt/(b[0]-prev[0])
 const v1=b===next?0:(next[k]-a[k])*dt/(next[0]-a[0])
 return mix(a[k],b[k],t*t*(3-2*t))+t*(1-t)*((1-t)*v0-t*v1)
 }
 return new V(sample(offset),sample(offset+1),sample(offset+2))
}
// A direction-only IK solve leaves the thumb free to twist around its length.
// Match the dorsal surface, sharing roll along the chain. Counter-rotate each
// child in its parent's frame so that all contact points stay in place.
function thumbRoll(j,normal){
 const tip=j('HandThumb3')
 normal.applyQuaternion(tip.getWorldQuaternion(new Q()).invert())
 const roll=Math.atan2(-normal.x,-normal.z)
 for(let n=1;n<=3;n++){
 const joint=j('HandThumb'+n),child=j('HandThumb'+(n+1))
 const correction=new Q().setFromAxisAngle(child.position.clone().normalize(),roll*[.3,.71,1][n-1])
 joint.quaternion.multiply(correction)
 if(n<3)child.quaternion.premultiply(correction.invert())
 }
}
// The second finger joint follows a point on the moving trigger. Solve the
// proximal and middle links at their measured lengths, keeping the knuckle outside.
function triggerFinger(joint,item,pad,straight){
 const a=joint('HandIndex1'),b=joint('HandIndex2'),c=joint('HandIndex3'),d=joint('HandIndex4')
 const root=item.worldToLocal(pos(a)),l1=pos(a).distanceTo(pos(b)),l2=pos(b).distanceTo(pos(c))
 const segment=pad.clone().sub(root)
 const span=clamp(segment.length(),Math.abs(l1-l2)+.0002,l1+l2-.0002)
 const axis=segment.normalize(),along=(l1*l1-l2*l2+span*span)/(2*span)
 const side=new V(0,.12,1).projectOnPlane(axis).normalize()
 const first=axis.clone().multiplyScalar(along).addScaledVector(side,Math.sqrt(Math.max(0,l1*l1-along*along)))
 const second=axis.multiplyScalar(span).sub(first)
 // Withdraw sideways before extending past the guard.
 const blend=smooth(straight,0,.74)
 const drive=(from,to,base,end,weight)=>{
 const v=base.normalize().lerp(end.normalize(),weight).normalize()
 aim(from,to,v.applyQuaternion(item.quaternion))
 }
 drive(a,b,first,new V(1,.29,.34),blend)
 drive(b,c,second,new V(1,.18,.06),smooth(straight,.08,.9))
 drive(c,d,new V(-.36,-.043,-1),new V(1,.025,-.14),smooth(straight,.20,1))
}
function toolPose(cam,drink,b,rest,local,third,t,activity){
 const {item,id}=drink.gear,attack=drink.attack
 const bat=id===0,punch=id===3
 const u=attack?Math.min(1,attack.age/attack.duration):0
 const throwing=id===4&&!!attack
 const pull=throwing?smooth(u,.21,.397):0
 const assist=throwing?smooth(u,.02,.182)*(1-smooth(u,.39,.56)):0
 const swing=throwing?clamp((u-.448)/.552,0,1):attack?.stop==null?u:attack.stop*(1-smooth(u,attack.stop,1))
 const extend=smooth(swing,.16,.45)*(1-smooth(swing,.46,.94))
 const cock=smooth(swing,0,.18)*(1-smooth(swing,.18,.37))
 const wave=(.004+.009*activity)*Math.sin(t*(activity?9:2.8))
 const look=drink.look,show=look?.weight||0,phase=look?.phase||0
 const study=smooth(phase,.28,.62)-.86*smooth(phase,.72,.98)
 const turn=(look?.turn||0)*show,tilt=(look?.pitch||0)*show
 const orient=cam.quaternion
 const world=v=>v.applyQuaternion(orient).add(cam.position)
 const forward=new V(0,0,-1).applyQuaternion(orient)
 const right=new V(1,0,0).applyQuaternion(orient)
 const up=new V(0,1,0).applyQuaternion(orient)
 const dir=bat?trackPoint(batKeys,swing,4).normalize().applyQuaternion(orient):up.clone()
 const hold=bat?trackPoint(batKeys,swing,1):punch?
 new V(.145-.145*extend+.024*cock,-.119+.114*extend-.025*cock,-.353-.166*extend+.028*cock):
 new V(.158-.113*extend,-.145+.233*extend+.147*cock,-.333-.209*extend+.084*cock)
 if(show){
 const target=bat?new V(.159-.028*study,-.104+.023*study,-.447):
 punch?new V(.046-.062*study,-.038,-.248):new V(.066-.053*study,-.025,-.254)
 if(third)target.z-=.074
 hold.lerp(target,show)
 if(bat){
 const view=new V(-.86+.19*study,.35+.26*study+tilt,-.26-.38*study+turn).normalize().applyQuaternion(orient)
 dir.lerp(view,show).normalize()
 }
 }
 hold.y+=wave
 const center=world(hold)
 if(bat||punch)drink.limitSwing(center,dir,bat,swing)
 if(throwing){
 center.lerp(world(new V(.043,-.107,-.342)),smooth(u,.006,.213)*(1-smooth(u,.435,.595)))
 center.lerp(world(new V(.11,.012,-.49)),smooth(u,.612,.69)*(1-smooth(u,.71,.84)))
 }
 item.position.copy(center)
 item.quaternion.copy(orient)
 if(bat)item.quaternion.premultiply(new Q().setFromUnitVectors(up,dir))
 if(!bat&&!punch){
 item.rotateZ(-.22+.32*extend+show*(.53-.57*study))
 item.rotateY(show*(-.88+2.3*study)+turn)
 item.rotateX(tilt+.36*show*study)
 const pin=item.getObjectByName('pullRing')
 if(pin){
 pin.visible=u<.495
 pin.position.set(-.028-.142*pull,.054+.029*pull,.009+.032*pull)
 pin.rotation.set(.19*pull,.3*pull,-.46*pull)
 }
 }
 for(const [side,s] of [['Left',1],['Right',-1]]){
 const j=n=>b[side+n],hand=j('Hand'),guard=s>0&&!bat
 const point=guard?world(new V(-.195-.064*extend,-.213+.053*extend+wave,-.326+.047*extend)):center.clone()
 if(bat)point.addScaledVector(dir,-s*.052)
 if(guard&&assist){
 const ring=item.getObjectByName('pullRing').getWorldPosition(new V())
 point.lerp(ring.addScaledVector(right,-.032).addScaledVector(up,-.034).addScaledVector(forward,-.021),assist)
 }
 let axis=forward.clone(),across=up.clone()
 if(bat){
 // The two palms remain on opposite sides of the shaft throughout the swing.
 const radial=right.clone().projectOnPlane(dir)
 if(radial.lengthSq()<.08)radial.copy(up).projectOnPlane(dir)
 radial.normalize()
 radial.applyAxisAngle(dir,-s*(.28+1.05*smooth(1-dir.dot(up),.09,.85)))
 const tangent=dir.clone().cross(radial).normalize()
 axis.copy(tangent)
 across.copy(dir)
 point.addScaledVector(radial,-s*.034)
 }else if(punch||guard){
 axis.addScaledVector(right,s*(guard?.42:.24*(1-extend))).addScaledVector(up,guard?.44:.32+.042*extend).normalize()
 across.copy(right).multiplyScalar(s).addScaledVector(up,.13+.68*(1-extend)).normalize()
 if(assist&&guard){
 axis.lerp(right.clone().multiplyScalar(.77).addScaledVector(forward,.6).addScaledVector(up,.17),assist).normalize()
 across.lerp(up,assist).normalize()
 }
 if(show&&!guard){
 const roll=new Q().setFromAxisAngle(up,show*(.62+.72*study)+turn)
 axis.applyQuaternion(roll);across.applyQuaternion(roll)
 axis.applyAxisAngle(right,show*.56+tilt)
 across.applyAxisAngle(axis,show*(.45-.83*study))
 }
 }else{
 const tiltHand=new Q().setFromAxisAngle(up,.49*study*show+turn*.36)
 axis.applyQuaternion(tiltHand)
 point.addScaledVector(right.clone().applyQuaternion(tiltHand),.046)
 }
 const wrist=point.clone().addScaledVector(axis,bat?-.078:punch||guard?-.101:-.071)
 const arm=j('Arm'),root=pos(arm),elbow=pos(j('ForeArm'))
 const limit=root.distanceTo(elbow)+elbow.distanceTo(pos(hand))-.008
 const delta=wrist.clone().sub(root)
 if(delta.length()>limit){
 const reach=delta.length()-limit
 arm.position.copy(arm.parent.worldToLocal(root.add(delta.setLength(Math.min(reach,third?.046:.2)))))
 }
 reachArm(j,wrist,local(new V(s*(punch?1.35:.66),-1,-.29)))
 aim(hand,j('HandMiddle1'),axis.clone())
 const a=pos(j('HandIndex1')).sub(pos(j('HandPinky1'))).projectOnPlane(axis).normalize()
 across.projectOnPlane(axis).normalize()
 const wristRoll=Math.atan2(axis.dot(a.clone().cross(across)),a.dot(across))
 hand.rotateOnAxis(axis.clone().applyQuaternion(hand.getWorldQuaternion(new Q()).invert()),wristRoll)
 const curlDir=axis.clone().cross(across).multiplyScalar(s).normalize()
 for(const [k,f] of ['Index','Middle','Ring','Pinky'].entries()){
 const angles=bat?[1.01,2.15,3.28]:punch||guard?[[1.18,2.49,3.25],[1.22,2.56,3.36],[1.25,2.61,3.41],[1.24,2.56,3.34]][k]:[.67,1.57,2.54]
 for(let n=1;n<=3;n++){
 const phalanx=j('Hand'+f+n)
 phalanx.quaternion.copy(rest[side+'Hand'+f+n])
 let angle=angles[n-1]+.018*k
 if(id===4&&!guard)angle*=1-.82*smooth(swing,.398,.497)*(1-smooth(swing,.76,1))
 if(assist&&guard&&k===0)angle=mix(angle,[.12,1.1,2.26][n-1],assist)
 if(bat){
 // Tangent from this knuckle to the grip plus the soft pad of a finger.
 // Re-evaluate after each joint, using the rig's actual phalanx lengths.
 const p=pos(phalanx).sub(center),x=p.dot(axis),y=p.dot(curlDir)
 const pad=.0255-.0006*k
 const tangent=Math.atan2(y,x)+Math.PI/2+Math.acos(Math.min(1,pad/Math.hypot(x,y)))
 angle=clamp(tangent,angle-.68,angle+.45)
 }
 aim(phalanx,j('Hand'+f+(n+1)),axis.clone().multiplyScalar(Math.cos(angle)).addScaledVector(curlDir,Math.sin(angle)))
 }
 }
 const thumb=j('HandThumb1')
 if(bat){
 for(let n=1;n<=3;n++){
 const bone=j('HandThumb'+n),p=pos(bone).sub(center)
 const x=p.dot(axis),y=p.dot(curlDir)
 const theta=Math.atan2(y,x)-Math.PI/2-Math.acos(Math.min(1,.026/Math.hypot(x,y)))
 aim(bone,j('HandThumb'+(n+1)),axis.clone().multiplyScalar(Math.cos(theta)).addScaledVector(curlDir,Math.sin(theta)).addScaledVector(across,n===1?.31:-.12))
 }
 }else if(punch||guard){
 const fold=[[.76,.69,-.15],[.49,.57,-.63],[.07,.32,-.88]]
 for(let k=1;k<=3;k++){
 const [dx,dy,dz]=fold[k-1]
 aim(j('HandThumb'+k),j('HandThumb'+(k+1)),axis.clone().multiplyScalar(dx).addScaledVector(curlDir,dy).addScaledVector(across,dz))
 }
 }else{
 // Wrap across the near side of the shell; the opposed thumb stays outside.
 for(const [i,dir] of [[-.92,-.29,.25],[-.84,-.5,-.14],[-.52,-.53,-.67]].entries()){
 const bone=j('HandThumb'+(i+1))
 bone.quaternion.copy(rest[side+'HandThumb'+(i+1)])
 aim(bone,j('HandThumb'+(i+2)),new V(...dir).applyQuaternion(item.quaternion))
 }
 thumbRoll(j,new V(-.9,.14,.54).applyQuaternion(item.quaternion))
 }
 if(punch&&!guard){
 // Locate the guard on the proximal finger bones instead of a wrist offset.
 const centers=['Index','Middle','Ring','Pinky'].map(f=>pos(j('Hand'+f+'1')).lerp(pos(j('Hand'+f+'2')),.46))
 const x=centers[3].clone().sub(centers[0]).normalize()
 const z=pos(j('HandMiddle2')).sub(pos(j('HandMiddle1'))).projectOnPlane(x).normalize()
 if(z.dot(x.clone().cross(axis))<0)z.negate()
 const y=z.clone().cross(x)
 item.quaternion.setFromRotationMatrix(new T.Matrix4().makeBasis(x,y,z))
 item.position.copy(centers[1]).lerp(centers[2],.5).addScaledVector(y,-.012)
 // The bridge is rigid. Fit each aperture around its own finger, including the shorter pinky.
 for(let n=0;n<4;n++){
 const ring=item.getObjectByName('guard'+n)
 ring.position.copy(item.worldToLocal(centers[n]))
 const f=['Index','Middle','Ring','Pinky'][n]
 const tangent=pos(j('Hand'+f+'2')).sub(pos(j('Hand'+f+'1'))).normalize().applyQuaternion(item.quaternion.clone().invert())
 if(tangent.z<0)tangent.negate()
 ring.quaternion.setFromUnitVectors(new V(0,0,1),tangent)
 }
 }
 }
 if(assist){
 const pin=item.getObjectByName('pullRing'),a=pos(b.LeftHandIndex2),tip=pos(b.LeftHandIndex3)
 const z=tip.clone().sub(a).normalize().applyQuaternion(item.quaternion.clone().invert())
 const x=new V(1,0,0).projectOnPlane(z).normalize(),y=z.clone().cross(x)
 const grasp=smooth(u,.145,.21)
 pin.position.lerp(item.worldToLocal(a.lerp(tip,.45)),grasp)
 pin.quaternion.slerp(new Q().setFromRotationMatrix(new T.Matrix4().makeBasis(x,y,z)),grasp)
 }
}

// Fit the palm and curled fingers in the grip's tilted frame. Push a pad
// towards its own side at the rounded corners to avoid splitting the web.
function fitGrip(p,rifle,name){
 const y=p.y
 if(y<-.058||y>.040)return false
 const x=p.x-.267*y+(rifle?.012:0)
 const width=rifle?.0225:.0235,side=.0195
 const dx=width-Math.abs(x),dz=side-Math.abs(p.z)
 if(dx<=0||dz<=0)return false
 const back=name.endsWith('Hand')||name.includes('Thumb')
 const along=back?-1:1
 const across=name.startsWith('Left')?-1:1
 const useSide=x*along<0||dz<dx&&p.z*across>0||name.endsWith('3')
 if(useSide)p.z=(name.endsWith('3')?-1:across)*side
 else p.x+=along*dx
 return true
}
function handContact(body){
 const base=body.geometry,{skinIndex,skinWeight,position}=base.attributes
 const ids=[],indices=body.skeleton.bones.map(o=>o.name.includes('Hand'))
 for(let i=0;i<position.count;i++)if(indices[skinIndex.getX(i)])ids.push(i)
 const supportIds=ids.filter(i=>body.skeleton.bones[skinIndex.getX(i)].name.includes('LeftHand'))
 const names=body.skeleton.bones.map(b=>b.name)
 const rightIds=ids.filter(i=>names[skinIndex.getX(i)].startsWith('RightHand'))
 const gripIds=rightIds.concat(supportIds.filter(i=>/Hand$|Thumb1|Index1/.test(names[skinIndex.getX(i)])))
 let fitted=null,gun=null,holdingMag=false
 const transform=new T.Matrix4(),mix=new T.Matrix4(),bone=new T.Matrix4(),p=new V()
 return (shaft,weapon,swap)=>{
 if(!shaft){body.geometry=base;return}
 body.geometry=weapon?(gun??=base.clone()):(fitted??=base.clone())
 const attr=body.geometry.attributes.position
 const pair=Array.isArray(shaft)?shaft:null
 if(pair)shaft=pair[0]
 shaft.updateWorldMatrix(true,false)
 body.updateWorldMatrix(true,false)
 transform.copy(shaft.matrixWorld).invert().multiply(body.matrixWorld).multiply(body.bindMatrixInverse)
 const {bones,boneInverses}=body.skeleton
 const mag=swap&&shaft.getObjectByName('magazine')
 const contact=mag?.visible
 if(weapon&&holdingMag&&!contact)for(const i of supportIds)attr.setXYZ(i,position.getX(i),position.getY(i),position.getZ(i))
 if(weapon)holdingMag=!!contact
 if(contact){
 mag.updateWorldMatrix(true,false)
 transform.copy(mag.matrixWorld).invert().multiply(body.matrixWorld).multiply(body.bindMatrixInverse)
 }
 for(const pass of pair?['left','right']:contact?['support','trigger']:['normal']){
 if(pass==='trigger')transform.copy(shaft.matrixWorld).invert().multiply(body.matrixWorld).multiply(body.bindMatrixInverse)
 if(pair){
 shaft=pair[pass==='left'?0:1]
 shaft.updateWorldMatrix(true,false)
 transform.copy(shaft.matrixWorld).invert().multiply(body.matrixWorld).multiply(body.bindMatrixInverse)
 }
 const active=pair?(pass==='left'?supportIds:rightIds):pass==='support'?supportIds:!weapon?ids:contact?rightIds:gripIds
 for(const i of active){
 mix.elements.fill(0)
 for(let j=0;j<4;j++){
 const weight=skinWeight.getComponent(i,j)
 if(!weight)continue
 const k=skinIndex.getComponent(i,j)
 bone.multiplyMatrices(bones[k].matrixWorld,boneInverses[k])
 for(let m=0;m<16;m++)mix.elements[m]+=weight*bone.elements[m]
 }
 mix.premultiply(transform).multiply(body.bindMatrix)
 p.fromBufferAttribute(position,i).applyMatrix4(mix)
 let adjust=false
 if(pair){
 const distance=Math.hypot(p.y,p.z)
 if(distance<.012&&distance>0&&Math.abs(p.x)<.095){
 p.y*=.012/distance;p.z*=.012/distance;adjust=true
 }
 }else if(pass==='support'){
 // Separate the curling fingertips from the moving magazine in its own frame.
 const rifle=weapon.rifle,depth=rifle?.163:.114
 const lip=Math.max(0,-p.y/depth-.21)
 const edge=(rifle?.032+lip*lip*.021:.0155)
 if(p.y<.001&&p.y>-depth-.006&&p.x>0&&p.x<edge&&Math.abs(p.z)<(rifle?.019:.013)){
 p.x=edge;adjust=true
 }
 }else if(weapon&&!names[skinIndex.getX(i)].includes('RightHandIndex')){
 const name=names[skinIndex.getX(i)]
 if(!weapon.rifle||name.startsWith('Right'))adjust=fitGrip(p,weapon.rifle,name)
 }else if(weapon){
 // Project only the contacting pad vertices, in the moving tool's frame.
 const {trigger,rifle}=weapon
 // Keep the proximal section outside the grip. As the finger bends into the
 // guard, reserve a small margin for faces that span two skin vertices.
 const grip=(rifle?.011:.024)+p.y*.267
 if(p.x<grip+.003&&p.z>-.002&&p.z<.020){
 p.z=.020;adjust=true
 }
 const z=Math.abs(p.z),edge=rifle?.055:.074
 if(z<.019&&p.y<trigger.position.y+.005&&p.y>-.005&&p.x>.012&&p.x<edge+.013){
 const bottom=rifle?.014:.007
 p.x=Math.min(p.x,edge)
 p.y=Math.max(p.y,bottom+Math.max(0,p.x-edge+.007)**2*55)
 if(p.y>trigger.position.y-(rifle?.04:.029)){
 const rz=trigger.rotation.z,dy=trigger.position.y-p.y
 const fraction=clamp((dy+.005*Math.sin(rz))/(Math.cos(rz)*(rifle?.034:.022)),0,1)
 const curve=.00614-.0078*fraction*(1-fraction)
 const face=trigger.position.x+dy*Math.tan(rz)+Math.max(curve,rifle?0:.0055)/Math.cos(rz)
 p.x+=Math.max(0,face-p.x)*(1-smooth(z,.009,.019))
 }
 adjust=true
 }
 if(rifle&&p.x>.052&&p.x<.085&&p.y>.009&&p.z>-.029&&p.z<.029){
 if(p.z<.016)p.x=.052
 else p.z=.030
 adjust=true
 }
 }else{
 const r=Math.hypot(p.x,p.z)
 const radius=Math.abs(p.y)<.122?.0166:.015
 if(r<radius&&r>0&&Math.abs(p.y)<.126){
 p.x*=radius/r;p.z*=radius/r;adjust=true
 }
 }
 if(adjust){
 p.applyMatrix4(mix.invert())
 attr.setXYZ(i,p.x,p.y,p.z)
 }else attr.setXYZ(i,position.getX(i),position.getY(i),position.getZ(i))
 }
 }
 attr.needsUpdate=true
 }
}
function fitClassicJacket(player,b){
 const jacket=player.getObjectByName('Wolf3D_Outfit_Top')
 // Separate the bow tie and boutonniere by connected component.
 const geo=jacket.geometry.clone(),index=geo.index.array,p=geo.attributes.position
 const parent=Array.from({length:p.count},(_,i)=>i),positions=new Map()
 function root(i){return parent[i]===i?i:(parent[i]=root(parent[i]))}
 for(let i=0;i<p.count;i++){
 const key=[p.getX(i),p.getY(i),p.getZ(i)].map(n=>n.toFixed(4)).join()
 if(positions.has(key))parent[i]=positions.get(key)
 else positions.set(key,i)
 }
 for(let i=0;i<index.length;i+=3){
 const start=root(index[i])
 for(let j=1;j<3;j++)parent[root(index[i+j])]=start
 }
 const bounds=new Map()
 for(let i=0;i<p.count;i++){
 const key=root(i)
 if(!bounds.has(key))bounds.set(key,new T.Box3())
 bounds.get(key).expandByPoint(new V().fromBufferAttribute(p,i))
 }
 geo.setIndex(Array.from(index).filter(i=>{
 const {min,max}=bounds.get(root(i))
 return !(min.y>1.49&&max.y<1.59&&min.z>.05||max.x<-.07&&min.y>1.34&&max.y<1.49)
 }))
 // Shirt cuffs follow the forearm. Finger and palm twist must not turn the fabric inside out.
 const skinIds=geo.attributes.skinIndex
 for(const side of ['Left','Right']){
 const arm=jacket.skeleton.bones.indexOf(b[side+'ForeArm'])
 if(arm<0)continue
 const wrist=jacket.worldToLocal(pos(b[side+'Hand']))
 const axis=jacket.worldToLocal(pos(b[side+'ForeArm'])).sub(wrist).normalize()
 const pt=new V()
 for(let i=0;i<skinIds.count;i++){
 for(let j=0;j<4;j++){
 if(jacket.skeleton.bones[skinIds.getComponent(i,j)]?.name.startsWith(side+'Hand'))skinIds.setComponent(i,j,arm)
 }
 // Leave room for wrist extension at the cuff, fading back up the sleeve.
 pt.fromBufferAttribute(p,i)
 const inset=.019*(1-smooth(pt.distanceTo(wrist),.074,.193))
 if(inset){pt.addScaledVector(axis,inset);p.setXYZ(i,pt.x,pt.y,pt.z)}
 }
 }
 // Leave ease at the waist. The waistband sat outside the back panel when
 // the pelvis twisted, and the coat tails inherited the full thigh swing.
 const pants=player.getObjectByName('Wolf3D_Outfit_Bottom')
 pants.geometry=pants.geometry.clone()
 const beltPos=pants.geometry.attributes.position
 for(let i=0;i<beltPos.count;i++){
 const y=beltPos.getY(i),z=beltPos.getZ(i)
 const ease=smooth(y,.778,.984)*(1-.68*smooth(z,.04,.135))
 beltPos.setX(i,beltPos.getX(i)*(1-.188*ease))
 beltPos.setZ(i,z+(.004-z)*.244*ease)
 }
 // Blend the waistband into the pelvis instead of letting the raised
 // thigh carry the belt through the front of the jacket.
 const wi=pants.geometry.attributes.skinWeight,bi=pants.geometry.attributes.skinIndex
 const beltId=pants.skeleton.bones.indexOf(b.Hips)
 for(let i=0;i<beltPos.count;i++){
 const amount=smooth(beltPos.getY(i),.756,.889)
 if(!amount)continue
 let slot=-1
 for(let k=0;k<4;k++)if(bi.getComponent(i,k)===beltId||!wi.getComponent(i,k))slot=k
 if(slot<0)continue
 bi.setComponent(i,slot,beltId)
 for(let k=0;k<4;k++){
 if(!pants.skeleton.bones[bi.getComponent(i,k)].name.endsWith('UpLeg'))continue
 const a=wi.getComponent(i,k)*amount
 wi.setComponent(i,k,wi.getComponent(i,k)-a)
 wi.setComponent(i,slot,wi.getComponent(i,slot)+a)
 }
 }
 const hipId=jacket.skeleton.bones.indexOf(b.Hips)
 // Keep the lining and the outer cloth in the same hip frame. A leg
 // moving forward must not pull its tail forward through the other thigh.
 const tails=[]
 for(let i=0;i<p.count;i++){
 const x=p.getX(i),y=p.getY(i),z=p.getZ(i)
 if(y>1.14||Math.abs(x)>.224)continue
 for(let k=0;k<4;k++){
 const n=jacket.skeleton.bones[skinIds.getComponent(i,k)]?.name
 if(/Arm|Hand|Leg/.test(n))skinIds.setComponent(i,k,hipId)
 }
 const edge=1-smooth(y,.885,1.069)
 const flank=smooth(Math.abs(x),.066,.156)
 const side=x<0?-1:1
 const px=x+side*flank*(.014+.019*edge)*(1-smooth(y,1,1.14))
 const pz=z+(z<0?-.027*smooth(-z,0,.068):.017*smooth(z,.04,.12))*(1-smooth(y,.968,1.14))
 p.setXYZ(i,px,y,pz)
 if(y<1.14)tails.push({i,x:px,y,z:pz,s:side,flank})
 }
 jacket.geometry=geo
 jacket.material.color.set(0x657d99);jacket.material.roughness=.84
 return jacketDrape(b,p,tails)
}
function fitOfficeJacket(player,b){
 const p=player.getObjectByName('Office_Outfit').geometry.attributes.position
 const tails=[]
 for(let i=0;i<player.userData.coatVertices;i++){
 const x=p.getX(i),y=p.getY(i),z=p.getZ(i)
 if(y<1.14&&(y<1.05||Math.abs(x)>.062))tails.push({i,x,y,z,s:x<0?-1:1,flank:smooth(Math.abs(x),.066,.156)})
 }
 return jacketDrape(b,p,tails,true)
}
function jacketDrape(b,p,tails,bundled=false){
 const bindHip=b.Hips.matrixWorld.clone()
 const relativeHip=new T.Matrix4()
 const knee=new V()
 function drape(seatLine=0){
 relativeHip.copy(b.Hips.matrixWorld).invert().premultiply(bindHip)
 function sweep(leg){
 knee.setFromMatrixPosition(leg.matrixWorld).applyMatrix4(relativeHip)
 return {fold:smooth(knee.y,.718,.958)*smooth(knee.z,.18,.34),back:clamp(Math.atan2(.007-knee.z,1.025-knee.y),0,1.1),out:clamp((Math.abs(knee.x)-.127)*2.2,0,.85),front:clamp((knee.z-.01)*2.16,0,1)}
 }
 const l=sweep(b.LeftLeg),r=sweep(b.RightLeg)
 for(const {i,x,y,z,s,flank} of tails){
 const leg=s>0?l:r
 const rear=smooth(-z,.002,.081)
 const drop=(1.025-y)*smooth(.974-y,0,.122)
 const bend=rear*(1.13*leg.back+.132)
 // Gather the front from the waist down. Keep a monotonic vertical
 // profile so adjacent rows cannot fold through each other at deep flexion.
 const gather=leg.fold*smooth(z,-.124,bundled?-.018:.024)
 const lift=leg.front*(.34+.66*smooth(leg.front,.17,.63))*smooth(z,-.02,.088)
 const sweep=drop*Math.sin(bend)
 const slack=Math.max(0,1.14-y)
 const height=slack*(bundled?.84:.73)*gather
 const crease=.008*Math.sin(slack*66)*smooth(slack,0,.14)
 const side=flank*(drop*leg.out*(1-leg.fold)+gather*(.184-Math.abs(x))*.58*smooth(slack,0,.15))
 const forward=drop*lift*1.25*(1-gather)+gather*(crease+.013)*smooth(slack,0,.11)
 const py=y+height+drop*(1-Math.cos(bend)+.76*lift*lift)*(1-gather)
 // Gather the back of the coat on the leather seat instead of letting it
 // hang vertically through the cushion. Keep the fabric rows ordered.
 const tuck=Math.max(0,seatLine+.06-py)
 p.setXYZ(i,x+s*side,py+.86*tuck,z-sweep+forward+.071*tuck*rear)
 }
 p.needsUpdate=true
 }
 return drape
}
async function reflectedPlayer(person,mirror,scene,drink,takes,shapes){
 const tex=new T.TextureLoader()
 const [driver,face,normal,eyebrows,hair,eye,iris]=await Promise.all([
 new GLTFLoader().loadAsync('/assets/driver.glb'),
 ...['','Normal','Brow','Hair','Eye','Iris'].map(n=>tex.loadAsync('/assets/driver'+n+'.jpg'))
 ])
 for(const map of [face,normal,eyebrows,hair,eye,iris])map.flipY=false
 for(const map of [face,eye,iris])map.colorSpace=T.SRGBColorSpace
 prepareSkin(face.image)
 shapes.pigment=face
 shapes.detailMap=normal;shapes.eyeMap=iris
 const head=driver.scene
 head.scale.setScalar(.00955);head.position.set(0,.09,.009)
 // Fit the imported neck base beneath the skinned shirt collar.
 const faceGeometry=head.getObjectByName('MI_Face').geometry
 const fp=faceGeometry.attributes.position
 for(let i=0;i<fp.count;i++){
 const fit=T.MathUtils.smoothstep(-fp.getY(i),13.8,20)
 fp.setXYZ(i,fp.getX(i)*(1-.29*fit),fp.getY(i),fp.getZ(i)-Math.max(0,fp.getZ(i))*.71*fit+Math.max(0,-fp.getZ(i))*.67*fit)
 }
 faceGeometry.computeVertexNormals()

 const material=opts=>new T.MeshStandardMaterial(opts)
 const eyes=material({map:eye,roughness:.26})
 eyes.onBeforeCompile=shader=>{
 shader.uniforms.iris={value:iris}
 shader.fragmentShader='uniform sampler2D iris;\n'+shader.fragmentShader.replace('#include <map_fragment>',`
 #include <map_fragment>
 vec2 d=vMapUv-vec2(.5);
 float r=length(d);
 vec3 pigment=texture2D(iris,d*3.1+.5).rgb*2.5;
 pigment=mix(vec3(.004),pigment,smoothstep(.045,.058,r));
 diffuseColor.rgb=mix(pigment,diffuseColor.rgb,smoothstep(.139,.157,r));
 diffuseColor.rgb+=vec3(.68)*(1.-smoothstep(.009,.025,length(d-vec2(.045,-.06))));
 `)
 }
 const mats={
 MI_Face:material({map:face,normalMap:normal,normalScale:new T.Vector2(.55,-.55),roughness:.62}),
 MI_EyeL:eyes,MI_EyeR:eyes,MI_Teeth_Baked:material({color:0xb0a498}),
 M_Brow:material({color:0x34211c,alphaMap:eyebrows,side:T.DoubleSide,alphaTest:.27}),
 M_Hair:material({color:0x241916,alphaMap:hair,side:T.DoubleSide,alphaTest:.12,roughness:.76}),
 M_Shell:material({color:0x211916,roughness:.79})}
 // The card coverage is packed into red in both driver atlases.
 for(const mat of [mats.M_Hair,mats.M_Brow]){
 mat.onBeforeCompile=shader=>{
 shader.fragmentShader=shader.fragmentShader.replace('#include <alphamap_fragment>','diffuseColor.a *= texture2D(alphaMap, vAlphaMapUv).r;')
 }
 }
 mats.MI_Face.color.setRGB(1.1,1.19,1.26)
 head.traverse(o=>{if(o.isMesh)o.material=mats[o.name]})
 const player=clone(person),b=bones(player),neck=new T.Group()
 b.Head.add(neck);neck.quaternion.copy(b.Head.getWorldQuaternion(new Q()).invert())
 player.traverse(o=>{
 if(!o.isMesh)return
 o.visible=o.name.includes('Outfit')||o.name.includes('Body')
 o.frustumCulled=false
 o.material=o.material.clone()
 if(o.name.includes('Bottom'))o.material.color.set(0x1e2130)
 if(o.name.includes('Body'))o.material.color.set(0xfff4ef)
 })
 const nailBones=[]
 for(const side of ['Left','Right']){
 for(const [i,f] of ['Thumb','Index','Middle','Ring','Pinky'].entries()){
 const k=side+'Hand'+f
 nailBones.push([b[k+3],b[k+4],new V(0,0,-1),[.013,.0106,.011,.0098,.0084][i]])
 }
 }
 player.updateMatrixWorld(true)
 const classic=!!player.getObjectByName('Wolf3D_Outfit_Top')
 const body=player.getObjectByName(classic?'Wolf3D_Body':'Office_Body')
 if(classic)refineFingers(body)
 const nailFit=manicure(body,nailBones,true)
 const fitHand=handContact(body)
 const drape=classic?fitClassicJacket(player,b):fitOfficeJacket(player,b)
 neck.add(head)
 player.scale.setScalar(.938)
 scene.add(player);drink.avatar=player
 // Keep the neck seam inside the moving shirt, even when the head turns.
 const neckBase=[]
 const neckSurface=head.getObjectByName('MI_Face')?.geometry.attributes.position
 player.updateMatrixWorld(true)
 if(neckSurface)for(let i=0;i<neckSurface.count;i++){
 const v=new V().fromBufferAttribute(neckSurface,i)
 if(v.y>=-13.5)continue
 const blend=T.MathUtils.smoothstep(-v.y,13.5,17.4)
 const fit=player.worldToLocal(head.localToWorld(v.clone()))
 fit.z=T.MathUtils.clamp(fit.z,-.04,.029)
 fit.x=T.MathUtils.clamp(fit.x,-.05,.05)
 neckBase.push([i,v,b.Spine2.worldToLocal(player.localToWorld(fit)),blend])
 }
 const fitMatrix=new T.Matrix4(),tmp=new V()
 const rest={}
 for(const [name,o] of Object.entries(b))rest[name]=o.quaternion.clone()
 const weights=[weight(),weight()],waterCup=tumbler()
 waterCup.scale.set(.66,1,.66);scene.add(...weights,waterCup)
 const reflect=mirror.onBeforeRender
 let lastMirror=-Infinity,sideOfRoom=0
 mirror.onBeforeRender=function(renderer,scene,camera,...args){
 const now=performance.now(),side=mirror.position.x,rate=[12,24,48][drink.quality??1]
 if(sideOfRoom===side&&!mirror.forceUpdate&&now-lastMirror<1000/rate)return
 sideOfRoom=side;lastMirror=now
 const show=player.visible,showHead=head.visible
 player.visible=true;head.visible=true
 try{reflect.call(this,renderer,scene,camera,...args)}finally{player.visible=show;head.visible=showHead}
 }
 const Y=new V(0,1,0)
 const legs=deskLegs(player,b,classic?'classic':'player',0)
 const hipHeight=pos(b.Hips).y
 const handRoots={Left:b.LeftHand.position.clone(),Right:b.RightHand.position.clone()}
 const armRoots={Left:b.LeftArm.position.clone(),Right:b.RightArm.position.clone()}
 const handling={held:null,lastYaw:0,lastPitch:0}
 let strafe=0
 return (cam,t,dt)=>{
 updateCarry(handling,cam,drink,dt)
 const a=drink.action,wash=a?.type==='wash',belt=a?.type==='run'
 const atChair=a?.type==='executive',sit=atChair?a.sit:0
 const lifting=a?.type==='lift',seated=atChair||a?.type==='toilet'||a?.type==='rest'||a?.type==='eat'
 const armedSeat=seated&&drink.gear?.firearm
 const cushion=atChair?.462:a?.seatHeight
 const holding=!!drink.kind,third=!!drink.third&&!drink.scopeView
 const motion=belt||(!a&&drink.travel>.0001)
 for(const bell of weights)bell.visible=third&&lifting
 waterCup.visible=third&&holding
 const damp=(v,target)=>T.MathUtils.damp(v,target,13,dt)
 const backward=drink.forward<-.001&&!belt
 const sideways=belt||!motion?0:Math.atan2(-drink.lateral*(backward?-1:1),Math.abs(drink.forward))
 strafe=damp(strafe,sideways)
 const travel=belt?a.speed/3.6*dt:(backward?-1:1)*(drink.travel||0)
 const g=gait(player,legs,takes,travel,dt,belt||(!a&&!drink.crouch&&drink.jumpFrame==null),belt)
 const activity=g.weight,running=g.run*activity
 const east=cam.position.x>17.67
 mirror.visible=cam.position.x>11.54&&cam.position.z>6.7&&cam.position.z<11.5
 mirror.position.set(east?20.827:11.573,1.78,east?9.14:8.36)
 mirror.rotation.y=east?-Math.PI/2:Math.PI/2
 mirror.scale.x=east?.71:1
 player.visible=third||armedSeat||wash||belt||(!a&&!drink.kind&&(!drink.inspect||!!drink.gear))
 head.visible=third
 const pivot=activity*strafe*(drink.gear?.305:.57)
 const twist=armedSeat&&!atChair?T.MathUtils.euclideanModulo(cam.rotation.y-a.view[3]+Math.PI,2*Math.PI)-Math.PI:0
 const yaw=cam.rotation.y+Math.PI+pivot-twist
 const local=v=>v.applyAxisAngle(Y,yaw)
 player.position.copy(cam.position);player.position.y=(belt?.306:0)+g.bob+(drink.air||0)
 const lather=a?.lather||0
 player.position.add(new V(0,0,wash?-.113:drink.gear?-.038:-.148).applyAxisAngle(Y,cam.rotation.y+Math.PI))
 player.rotation.y=yaw
 if(atChair){
 player.position.set(cam.position.x+.094*Math.sin(cam.rotation.y)*sit,(.667-hipHeight)*sit,cam.position.z+.094*Math.cos(cam.rotation.y)*sit)
 }else if(seated){
 player.position.set(a.view[0],a.type==='toilet'?-.231:a.type==='eat'?-.37:cushion+.205-hipHeight,a.view[2])
 }
 for(const k of ['Hips','Spine','Spine1','Spine2','Neck'])b[k].quaternion.copy(rest[k])
 balance(b,rest,g,local,0)
 if(twist){
 b.Spine.rotateY(twist*.35);b.Spine1.rotateY(twist*.35);b.Spine2.rotateY(twist*.30)
 }
 if(drink.gear){
 const look=drink.look?.weight||0
 b.Neck.rotateX(.236*look)
 b.Neck.rotateY(-.078*look)
 if(drink.gear.firearm){
 const brace=(drink.gear.rifle?.185:.087)*(1-.7*handling.run)
 b.Spine1.rotateY(-brace);b.Neck.rotateY(brace)
 b.Spine.rotateX(.037+.016*(drink.kick||0))
 }
 }
 if(drink.attack&&!drink.gear?.firearm){
 const time=drink.attack.age/drink.attack.duration
 const u=drink.attack.id===4?clamp((time-.448)/.552,0,1):time
 const wind=smooth(u,0,.16)*(1-smooth(u,.16,.39))
 const power=smooth(u,.16,.44)*(1-smooth(u,.51,1))
 const twist=(power-.8*wind)*(drink.attack.id===0?.76:.49)
 b.Spine.rotateY(twist*.55);b.Spine1.rotateY(twist*.45)
 b.Spine.rotateX(power*.105)
 b.Neck.rotateY(-twist*.65)
 }
 b.Spine.rotateY(-.33*pivot)
 b.Spine1.rotateY(-.31*pivot)
 b.Spine2.rotateY(-.22*pivot)
 b.Neck.rotateY(-.14*pivot)
 if(third&&drink.gear?.firearm)b.Neck.rotateX(-.48*clamp(cam.rotation.x,-.78,.74))
 const squat=a?0:drink.crouch||0,crawl=a?0:drink.crawl||0
 const index=a?null:drink.jumpFrame
 const stepping=squat&&!crawl&&travel>0&&dt>0
 const stepWeight=drink.stepWeight=T.MathUtils.damp(drink.stepWeight||0,stepping?1:0,18,dt)
 const phase=drink.stepPhase=((drink.stepPhase||0)+(stepping?travel/.93:0))%1
 const weight=index==null?squat:Math.min(1,index/5,(37-index)/5)
 const read=(id,f)=>{
 const frames=takes[id],k=Math.floor(f),j=Math.min(k+1,frames.length-1)
 return frames[k].map((x,i)=>T.MathUtils.lerp(x,frames[j][i],f-k))
 }
 const take=weight>0?index!=null?read('49_02',index):read('22_14',16*squat):null
 if(crawl&&take){
 const f=drink.crawlCycle||0,low=read('111_03',f)
 for(let j=0;j<33;j++)take[j]=T.MathUtils.lerp(take[j],low[j],crawl)
 }
 if(take){
 const bend=T.MathUtils.lerp(Math.atan2(take[32],take[31]),1.745-.1*take[31],crawl)*weight
 b.Hips.rotateX(bend*.78);b.Spine.rotateX(bend*.22)
 b.Neck.rotateX(-bend*(.35+.06*crawl))
 }
 b.Spine1.rotateX((wash?.23:0)+.009*Math.sin(t*2)+.169*sit)
 if(atChair)b.Neck.rotateX(-.126*sit)
 b.Neck.rotateX(third?wash?.17:holding?-.14*T.MathUtils.smoothstep(drink.elapsed,0,.8):a?.type==='eat'?.21:.03:-cam.rotation.x*.42)
 // The first-person eye remains just ahead of the face as the recorded spine
 // leans forward. Keep the collision origin, mirror pose and hand targets coherent.
 if(squat){
 const ahead=local(new V(0,0,1))
 const lead=pos(b.Head).sub(cam.position).dot(ahead)+.128
 player.position.addScaledVector(ahead,-Math.max(0,lead)*smooth(squat,0,.43))
 }
 head.updateWorldMatrix(true,false)
 fitMatrix.copy(head.matrixWorld).invert().multiply(b.Spine2.matrixWorld)
 for(const [i,bind,fit,blend] of neckBase){
 tmp.copy(fit).applyMatrix4(fitMatrix).lerp(bind,1-blend)
 neckSurface.setXYZ(i,tmp.x,tmp.y,tmp.z)
 }
 if(neckSurface)neckSurface.needsUpdate=true
 const age=a?.age||0
 const reach=wash?T.MathUtils.smoothstep(age,0,.55)*(1-T.MathUtils.smoothstep(age,5.45,6)):0
 const food=a?.type==='eat'&&third?a.foodView.clone().applyQuaternion(cam.quaternion).add(cam.position):null
 const mealRotation=food?cam.quaternion.clone().multiply(a.foodRotation):null
 const mealInverse=mealRotation?.clone().invert()
 for(const [side,s,start] of [['Left',1,0],['Right',-1,15]]){
 const joint=n=>b[side+n]
 joint('Arm').position.copy(armRoots[side])
 joint('Hand').position.copy(handRoots[side])
 for(const k of ['UpLeg','Leg','Foot','Arm','ForeArm','Hand'])joint(k).quaternion.copy(rest[side+k])
 if(atChair){
 const dirs=[new V(),new V(),new V()]
 foldLeg(dirs,s,legs,seatedTransfer(legs,hipHeight-.046,sit))
 for(const [idx,from,to] of [[0,'UpLeg','Leg'],[1,'Leg','Foot'],[2,'Foot','ToeBase']])aim(joint(from),joint(to),local(dirs[idx]))
 }else if(!activity)for(const [i,from,to,v] of [[0,'UpLeg','Leg',new V(s*.062,-1,.036)],[1,'Leg','Foot',new V(0,-1,-.03)],[2,'Foot','ToeBase',new V(0,-.55,1)]]){
 if(seated&&i===0)v.set(s*.09,cushion?-.018:-.085,1)
 if(drink.gear&&!drink.gear.firearm&&!take&&i<2){
 const drive=drink.attack?Math.sin(Math.PI*drink.attack.age/drink.attack.duration):0
 v.x=s*.125
 v.z+=s*.125+(i===0?1:-1)*(.061+drive*.099)
 }
 const dir=v.normalize()
 if(take)dir.lerp(new V().fromArray(take,start+3*i),weight)
 if(squat&&stepWeight>.001&&!crawl&&i!==2){
 const sideStep=(phase+(s<0?.5:0))%1
 const t=sideStep<.5?1-4*sideStep:-Math.cos((sideStep-.5)*2*Math.PI)
 const rise=sideStep<.5?0:Math.sin((sideStep-.5)*2*Math.PI)
 const gain=stepWeight*squat*(1-.55*squat*squat)
 dir.z+=t*gain*.215*(backward?-1:1)
 dir.y+=rise*gain*(i===0?.122:.07)
 dir.x+=s*rise*gain*.026
 }
 if(crawl){
 // Keep the knees flexed and toes trailing in the low-clearance crawl.
 if(i===0)dir.z+=.31*crawl
 if(i===1)dir.y=T.MathUtils.lerp(dir.y,Math.max(.26,dir.y),crawl)
 if(i===2)dir.lerp(new V(s*.12,-.18,-1),.9*crawl)
 }
 aim(joint(from),joint(to),local(dir))
 }
 for(let n=1;n<=3;n++)joint('HandThumb'+n).quaternion.copy(rest[side+'HandThumb'+n])
 if(drink.gear)continue
 const wrist=joint('Hand'),shoulder=pos(joint('Arm'))
 const world=(x,y,z)=>local(new V(x,y,z)).add(player.position)
 const orient=(dir,inward)=>{
 const y=dir.clone().normalize(),x=y.clone().cross(inward).normalize(),z=x.clone().cross(y)
 const q=new Q().setFromRotationMatrix(new T.Matrix4().makeBasis(x,y,z))
 wrist.quaternion.copy(wrist.parent.getWorldQuaternion(new Q()).invert().multiply(q))
 return q
 }
 if(atChair&&third&&!armedSeat){
 relaxedArm(player,joint,s,local,t)
 for(const finger of ['Index','Middle','Ring','Pinky'])for(let k=1;k<=3;k++){
 const id=side+'Hand'+finger+k
 b[id].quaternion.copy(rest[id])
 }
 keyHands(player,joint,s,1,a.desk,t*.28,0,1-smooth(a.age,.33,.88),true)
 continue
 }
 if(third&&(lifting||holding&&s===-1)){
 const m=takes[lifting?'79_93':'79_38'],sample=(f,index)=>{
 const lo=Math.floor(f),hi=Math.min(lo+1,m.length-1)
 return new V().fromArray(m[lo],index).lerp(new V().fromArray(m[hi],index),f-lo).multiplyScalar(.001)
 }
 const smooth=T.MathUtils.smootherstep
 if(lifting){
 const phase=((a.releaseAt??age)+2-(s<0?.046:0))%2,f=11+54*(smooth(phase,0,.94)-smooth(phase,1,2)),start=s===1?0:6
 const m=sample(f,start),e=sample(f,start+3)
 const flex=T.MathUtils.clamp((m.y+.53)/.62,0,1)*(1-(a.lower||0))
 const angle=-1.23+2.23*flex-.18*(a.lower||0)
 const elbow=shoulder.clone().add(local(new V(s*(.108+.12*Math.abs(e.x)),-.238+.038*flex,.029+.069*flex)))
 const bend=local(new V(-s*.022,.232*Math.sin(angle),.232*Math.cos(angle)))
 reachArm(joint,elbow.add(bend),local(new V(s*.54,-1,-.7)))
 const dir=pos(wrist).sub(pos(joint('ForeArm'))).normalize()
 const q=orient(dir,local(new V(-s,0,0)).applyAxisAngle(dir,-s*flex*.82))
 const bell=weights[s===1?0:1]
 if(a.kg)bell.setWeight(a.kg)
 bell.position.copy(pos(wrist)).add(new V(0,classic?.0695:.084,classic?.058:.036).applyQuaternion(q))
 bell.quaternion.copy(q)
 }else{
 const u=drink.elapsed,rise=smooth(u,0,.72)*(1-smooth(u,1.3,1.82))
 const f=15+105*smooth(u,0,1.86),m=sample(f,6),e=sample(f,9)
 const contact=head.localToWorld(new V(0,-7.45,12.45))
 const tilt=.98*smooth(u,.34,.95)*(1-smooth(u,1.2,1.62))
 waterCup.quaternion.setFromEuler(new T.Euler(-tilt,yaw,0,'YXZ'))
 const rim=new V(0,.069,-.041).applyQuaternion(waterCup.quaternion)
 const desired=world(-.21-m.x*.28,1.26+.2*m.y-.18*(1-smooth(drink.held,0,.43))-.24*smooth(u,1.54,1.86),.347-.2*m.z)
 desired.lerp(contact.sub(rim),rise)
 const offset=new V()
 // Palm lies outside the glass and the fingers point round its front.
 offset.copy(new V(-.085,-.013,-.059).applyQuaternion(waterCup.quaternion))
 reachArm(joint,desired.add(offset),local(new V(-.68+e.x,-1+e.y,.18)))
 orient(new V(0,0,1).applyQuaternion(waterCup.quaternion),local(new V(1,0,0)))
 waterCup.position.copy(pos(wrist)).sub(offset)
 waterCup.pour(drink.kind,1-smooth(u,.56,1.34),t)
 }
 const effort=lifting?.5-.5*Math.cos((a.releaseAt??age)*Math.PI):Math.sin(Math.PI*clamp(drink.elapsed/1.86,0,1))
 if(lifting&&classic)joint('HandThumb2').rotateX(.06+.003*effort)
 else if(lifting){
 const frame=wrist.getWorldQuaternion(new Q())
 const thumb=joint('HandThumb1')
 aim(thumb,joint('HandThumb2'),new V(-s*.52,.54,.78).applyQuaternion(frame))
 aim(joint('HandThumb2'),joint('HandThumb3'),new V(s*.22,.53,.83).applyQuaternion(frame))
 aim(joint('HandThumb3'),joint('HandThumb4'),new V(s*.62,.74,.19).applyQuaternion(frame))
 }
 else joint('HandThumb2').rotateX(.025)
 const squeeze=lifting?[.077,.14,.09,.116]:[.05,.11,.066,.112]
 for(const [i,finger] of ['Index','Middle','Ring','Pinky'].entries()){
 for(let n=1;n<=3;n++){
 const key=side+'Hand'+finger+n
 b[key].quaternion.copy(rest[key])
 const angle=(lifting?(classic?[.51,.9,.54]:[.86,1.27,.69]):[.57,.53,.45])[n-1]
 b[key].rotateX(angle+(squeeze[i]+.006*effort)*(n===1?1:.52))
 }
 }
 continue
 }
 const soap=wash?smooth(age,.32,.68)*(1-smooth(age,1.35,1.89)):0
 const rub=Math.sin((age-1.6)*10.8)*s*lather
 const rinse=wash?smooth(age,3.96,4.4)*reach:0
 if(!wash&&(activity||take||index!=null)&&!seated){
 const dirs=[null,null,null,new V(s*.17,-1,.035),new V(-s*.055,-1,.29),new V(-s*.035,-1,.22)]
 if(activity){
 strideArm(dirs,g,s)
 // Bring the forearm up on the forward stroke, with the wrist trailing.
 const drive=running*smooth(dirs[3].z,-.59,.04)
 dirs[4].applyAxisAngle(new V(1,0,0),-(s<0?.185:.071)*drive)
 dirs[5].applyAxisAngle(new V(1,0,0),-(s<0?.16:.057)*drive)
 }
 for(const [i,from,to] of [[3,'Arm','ForeArm'],[4,'ForeArm','Hand'],[5,'Hand','HandMiddle1']]){
 const d=dirs[i]
 if(take)d.lerp(new V().fromArray(take,start+(i===3?9:12)),weight)
 if(drink.obstructed&&!belt)d.z*=.45
 const toward=local(d).normalize()
 if((activity||take||index!=null)&&!crawl){
 // Route the swinging wrist around the hip in spine space. The travel
 // direction can be almost perpendicular to the torso during a turn.
 const outward=new V(s,0,0).applyQuaternion(b.Spine.getWorldQuaternion(new Q()))
 const origin=pos(joint(from)),length=origin.distanceTo(pos(joint(to)))
 const end=b.Spine.worldToLocal(origin.clone().addScaledVector(toward,length))
 const freedom=smooth(Math.abs(end.z-.015),.14,.33)
 const tight=take?weight:0
 const margin=(i===3?.286:i===4?.278:.226)*(1-(i===3?.23:i===4?.47:.68)*freedom)+tight*(i===4?.091:.04)
 const lateral=toward.dot(outward)
 const required=clamp(lateral+(margin-s*end.x)*player.scale.x/length,-.86,.68)
 if(lateral<required)toward.projectOnPlane(outward).setLength(Math.sqrt(1-required*required)).addScaledVector(outward,required)
 }
 aim(joint(from),joint(to),toward)
 }
 }else{
 const goal=player.localToWorld(new V(s*(a?.235:.279),.96,.103))
 const pole=new V(s*.56,-1,-.46)
 if(seated)goal.copy(player.localToWorld(new V(s*.17,1.18,.32)))
 if(food){
 const high=world(s*.226,1.338,.201)
 goal.copy(world(s*.212,1.195,.148)).lerp(high,smooth(a.grasp,0,.4))
 goal.lerp(new V(-s*(.137+.124*(1-a.grasp)),.042,.095).applyQuaternion(mealRotation).add(food),smooth(a.grasp,.34,1))
 }
 if(wash){
 const frames=takes['79_90'],m=frames[Math.min(frames.length-1,Math.floor(44+age*23))],offset=s===1?3:9
 pole.addScaledVector(new V().fromArray(m,offset),.00085)
 const dir=a.dir??1,sink=a.x??12.08
 goal.lerp(new V(sink+dir*.578,1.219,a.z+dir*s*.194),T.MathUtils.smoothstep(reach,0,.43))
 // Keep the receiving palm under the nozzle on either side of the room.
 const receiving=s===dir
 const dx=.187+.041*rub+.022*rinse*Math.sin(age*8+s)+soap*(receiving?.034:.022)
 const dy=1.133+.008*Math.cos(age*7+s)+.011*rub+.009*s*rinse
 const dz=.060-.027*lather+.008*Math.sin(lather*Math.PI)+.034*soap+.016*Math.sin(Math.PI*soap)+.003*rinse*Math.sin(age*7)
 goal.lerp(new V(sink+dir*dx,dy,a.z+dir*s*dz),smooth(reach,.43,1))
 goal.y+=.031*Math.sin(Math.PI*reach)
 }
 if(a?.rub&&s===-1)goal.lerp(player.localToWorld(new V(-.225,.95+.035*Math.sin(a.age*16),-.09)),a.rub)
 reachArm(joint,goal,local(pole))
 aim(joint('Hand'),joint('HandMiddle1'),local(new V(-s*(.14+.16*reach),-.95+.78*T.MathUtils.smoothstep(reach,.1,.53),.22+.78*reach)))
 }
 if(wash||food){
 const q=wrist.quaternion.clone()
 if(wash){
 const dir=a.dir??1
 const cup=s===dir?soap:0
 orient(local(new V(-s*(.107-.107*lather),-.06+.1*cup+.04*rub,1)),
 local(new V(-s,.1-.30*lather+cup*3.8+.4*rinse*Math.sin(age*7+s)+.06*rub,0)))
 }else{
 orient(new V(s*.027,0,-1).applyQuaternion(mealRotation),new V(s,.04,0).applyQuaternion(mealRotation))
 }
 wrist.quaternion.slerp(q,1-(wash?smooth(reach,.24,.85):a.grasp))
 }
 const stride=2*Math.PI*(g.phase-.075*(g.cadence||0)/120)+(s>0?Math.PI:0)
 const swing=Math.sin(stride)*activity
 if(activity)wrist.rotateY(.11*swing)
 const grasp=a?.type==='eat'?a.grasp:a?.rub&&s<0?a.rub:0
 const fold=(.17+.024*Math.sin(t*1.8+s)+.048*swing+.42*running+.08*squat)*(1-.84*crawl)*(1-.61*weight*(index!=null?1:0))
 const curl=mix(mix(fold,-.092+.023*rub+.06*soap,reach),.355,grasp)
 for(const [i,name] of ['Index','Middle','Ring','Pinky'].entries()){
 const tension=(.8+.109*i)*curl+.011*Math.sin(t*2.1+s+i*.55)
 for(let n=1;n<=3;n++){
 const key=side+'Hand'+name+n
 b[key].quaternion.copy(rest[key])
 b[key].rotateX(tension*(n===2?1.43:n===3?.81:1))
 if(food&&grasp){
 const q=b[key].quaternion.clone()
 const distance=-s*pos(b[key]).sub(food).applyQuaternion(mealInverse).x
 const closing=clamp((distance-[.100,.104,.100,.098][i])/(n===1?.046:.033),-.2,.78)
 aim(b[key],joint('Hand'+name+(n+1)),new V(s*closing,.05-.033*i,-1).applyQuaternion(mealRotation))
 b[key].quaternion.slerp(q,1-smooth(grasp,.05,.75))
 }
 if(lather){
 const q=b[key].quaternion.clone(),dir=a.dir??1
 const distance=(pos(b[key]).z-a.z)*dir*s
 // Slide finger pads along opposing planes without crossing the other hand.
 const closing=clamp((distance-.015-.008*(1-lather))/(n===1?.048:.034),-.22,.49)
 aim(b[key],joint('Hand'+name+(n+1)),local(new V(-s*closing,.06-i*.042+.04*rub,1)))
 b[key].quaternion.slerp(q,1-lather)
 }
 }}
 joint('HandThumb1').rotateX(curl*.44-.32*reach-.119*lather-(a?.type==='eat'?.204*grasp:0))
 joint('HandThumb2').rotateX(curl*.64)
 joint('HandThumb3').rotateX(curl*.52)
 if(food&&grasp){
 const q=joint('HandThumb2').quaternion.clone()
 const pad=new V(-s*.061,.091,.005).applyQuaternion(mealRotation).add(food)
 aim(joint('HandThumb2'),joint('HandThumb4'),pad.sub(pos(joint('HandThumb2'))))
 joint('HandThumb2').quaternion.slerp(q,1-smooth(grasp,.63,1))
 }
 }
 // Check the curled fingers as well. A clear wrist is insufficient when
 // the thumb is opposed or a fist swings past the waist.
 if(activity&&!drink.gear&&!take&&!a&&!holding){
 const spine=b.Spine,torso=spine.getWorldQuaternion(new Q())
 for(const [side,s] of [['Left',1],['Right',-1]]){
 const arm=b[side+'Arm'],shoulder=spine.worldToLocal(pos(arm))
 const outward=new V(s,0,0)
 let angle=0
 const axis=spine.worldToLocal(pos(b[side+'Hand'])).sub(shoulder).cross(outward).normalize()
 for(const f of ['Thumb','Index','Middle','Ring','Pinky']){
 for(const n of [2,3,4]){
 const pt=spine.worldToLocal(pos(b[side+'Hand'+f+n]))
 const depth=(pt.z-.017)/.182
 if(Math.abs(depth)>1)continue
 const margin=.214*Math.sqrt(1-depth*depth)+.009-s*pt.x
 if(margin>0){
 const lever=axis.clone().cross(pt.sub(shoulder)).dot(outward)
 angle=Math.max(angle,margin/Math.max(.22,lever))
 }
 }
 }
 if(angle>0){
 axis.applyQuaternion(torso).applyQuaternion(arm.getWorldQuaternion(new Q()).invert())
 arm.rotateOnAxis(axis,Math.min(angle,.39))
 }
 }
 }
 const beforeFeet=player.position.y
 if(activity&&!atChair)locomotion(player,b,legs,g,belt?.306:(drink.air||0),activity*strafe-pivot)
 else if(!wash&&!seated){
 const floor=belt?.306:0
 const sole=Math.min(...['Left','Right'].flatMap(n=>[pos(b[n+'Foot']).y-(classic?.11:.077),pos(b[n+'ToeBase']).y-(classic?.036:.009)]))
 const knee=Math.min(pos(b.LeftLeg).y,pos(b.RightLeg).y)-.079
 const support=crawl?Math.min(sole,knee):sole
 player.position.y+=(drink.air||0)+floor-support
 if(crawl){
 for(const [side,s] of [['Left',1],['Right',-1]]){
 if(third&&holding&&s===-1)continue
 const joint=n=>b[side+n],hand=pos(joint('Hand'))
 hand.y=T.MathUtils.lerp(hand.y,.107,crawl)
 reachArm(joint,hand,local(new V(s*.45,-.5,-.6)))
 aim(joint('Hand'),joint('HandMiddle1'),local(new V(0,-.26,1)))
 }
 }
 }
 // Floor IK shifts the whole skeleton after the arm solve. Keep the held
 // objects registered to the same wrist even on a running or landing frame.
 const shift=player.position.y-beforeFeet
 if(waterCup.visible)waterCup.position.y+=shift
 if(third&&lifting)for(const bell of weights)bell.position.y+=shift
 if(drink.gear&&!drink.gear.firearm)toolPose(cam,drink,b,rest,local,third,t,activity)
 const seatLine=cushion?(cushion-player.position.y)/player.scale.y:0
 if(!drink.gear?.firearm){
 player.updateMatrixWorld(true)
 drape(seatLine)
 fitHand(!classic&&third&&lifting?weights:drink.gear?.id===0?drink.gear.item:null)
 nailFit()
 }
 if(drink.gear?.firearm){
 const item=drink.gear.item,rifle=drink.gear.rifle
 const zoom=drink.ads||0,hip=1-zoom,kick=drink.kick||0

 const look=drink.look,show=look?.weight||0,phase=look?.phase||0
 const u=drink.reload?.u||0,lift=smooth(u,.005,.26)*(1-smooth(u,.78,1))
 const slap=Math.sin(Math.PI*smooth(u,.69,.773))
 const drop=smooth(u,.13,.205)*(1-smooth(u,.221,.36))
 const acquire=smooth(u,.29,.46)*(1-smooth(u,.47,.606))
 const releaseBolt=drink.reload?.empty?Math.sin(Math.PI*smooth(u,.786,.902)):0
 const free=hip*(1-lift)*(1-show)
 const pace=g.phase*2*Math.PI
 const paceLag=pace-(g.cadence||0)*.054*Math.PI/60
 const move=activity*(1-.72*handling.run)
 const walk=move*Math.sin(paceLag)
 const breathing=Math.sin(t*1.65)
 const yawLag=handling.yaw,tiltLag=handling.pitch
 const shoulder=handling.run*hip*(1-lift)*(1-show)
 const fold=armedSeat?0:handling.close*free
 const cant=Math.max(shoulder,fold)
 const liftSight=Math.sin(zoom*Math.PI)
 // Head, shoulder and rifle travel on different arcs. All lag terms vanish at full ADS.
 const offset=new V((rifle?.141:.129)*hip+free*(.003*breathing+.012*walk+.089*yawLag-.011*handling.side),
 -(rifle?.176:.094)-(rifle?.066:.083)*hip+(rifle?.013:.019)*kick+
 free*(.0033*Math.sin(t*1.65-.76)-.008*move*Math.cos(2*paceLag)+.067*tiltLag)-.014*liftSight,
 -(rifle?.232:.389)-(rifle?.146:.051)*hip+.045*kick-.008*move*free*Math.cos(pace))
 if(third)offset.z+=rifle?.048:.072
 let turn=(rifle?.158:.143)*hip+(.57*yawLag+.024*walk-.025*handling.side)*free
 let rise=(rifle?.083:.158)*kick-(rifle?.047:.064)*hip+(.025*move*Math.sin(pace*2)+.53*tiltLag)*free
 let roll=-.091*hip+(rifle?.023:.046)*kick+(-.035*walk+.078*handling.side+.064*yawLag)*free-.074*liftSight
 if(cant){
 const stride=Math.sin(paceLag-.48)*shoulder
 offset.lerp(new V(.18+.024*stride,-.234+.019*Math.cos(paceLag*2)*shoulder,-(rifle?.332:.295)+.041*fold),cant)
 turn=mix(turn,(rifle?.83:.61)+.086*stride,cant)
 rise=mix(rise,(rifle?.41:.64)+.07*stride+.25*fold,cant)
 roll=mix(roll,-.44+.12*stride,cant)
 }
 offset.lerp(new V((rifle?.145:.076)+.012*drop-.017*acquire,-.075+.014*slap+.014*acquire-.007*releaseBolt,(rifle?-.39:-.357)-.017*drop+.019*acquire),lift)
 turn=mix(turn,(rifle?.736:.745)-.065*acquire+.041*releaseBolt,lift)
 rise=mix(rise,.17-.036*slap+.049*drop+.028*releaseBolt,lift)
 roll=mix(roll,(rifle?.80:.88)+.089*drop-.084*acquire-.073*releaseBolt,lift)
 // Keep the support wrist in front of the elbow through the seating stroke.
 // Bring the pistol back toward the sight line as the magazine comes home.
 if(!rifle&&u){
 const seat=smooth(u,.48,.69)*(1-smooth(u,.79,.99))
 offset.z-=(third?.038:.077)*seat
 turn-=.245*seat;roll-=.36*seat
 }
 if(show){
 const keys=rifle?rifleLook:pistolLook
 const pos=trackPoint(keys,phase,1),angles=trackPoint(keys,phase,4)
 pos.z-=Math.max(0,1.36-cam.aspect)*(rifle?.285:.159)
 if(third){
 pos.z+=rifle?.046:-.104
 pos.y-=rifle?.135:.158
 }
 pos.y+=.003*breathing
 offset.lerp(pos,show)
 turn=mix(turn,angles.x+look.turn,show)
 rise=mix(rise,angles.y+look.pitch,show)
 roll=mix(roll,angles.z+.026*Math.sin(t*2.1),show)
 }
 // A third-person weapon belongs to the shoulder frame. Turning the view
 // must never orbit the stock or the spare magazine through the torso.
 const stock=rifle&&item.getObjectByName('telescopingStock')
 if(stock)stock.position.x=third?(armedSeat?.017+.076*lift:.093):0
 const frame=third?new Q().setFromAxisAngle(Y,cam.rotation.y):cam.quaternion
 const origin=third?pos(b.LeftArm).lerp(pos(b.RightArm),.5):cam.position
 if(third&&armedSeat){
 // Lift both wrists above the chair arms. Pitch around the shoulders,
 // keeping the buttstock beside the cheek and the spare mag above the lap.
 const pitch=clamp(cam.rotation.x,-.43,.72)
 const reach=(rifle?.397:.455)-.021*kick
 offset.set(rifle?.133:.069,(rifle?-.028:.067)+.035*zoom+.003*breathing+.016*kick
 +.32*Math.sin(pitch),-reach*Math.cos(pitch))
 turn=(rifle?.033:.018)+.05*yawLag
 rise=pitch+.018+(rifle?.078:.132)*kick
 roll=-.033*hip
 offset.lerp(new V((rifle?.128:.09)-.025*acquire,.035+.018*slap-.015*acquire,rifle?-.39:-.417),lift)
 turn=mix(turn,(rifle?.33:.32)-.07*acquire,lift)
 rise=mix(rise,.2-.045*slap+.033*drop,lift)
 roll=mix(roll,(rifle?.3:.38)+.056*drop-.076*acquire,lift)
 }else if(third){
 const pitch=clamp(cam.rotation.x,-.81,.72)*free
 const stride=Math.sin(paceLag)*shoulder
 const depth=(rifle?.402:.417)-.036*(1-Math.cos(pitch))
 offset.set((rifle?.116:.091)+.018*stride+.008*walk+.068*yawLag,
 (rifle?-.076:-.052)+.198*Math.sin(pitch)+.005*breathing+.009*walk+.017*kick,
 -depth+.024*kick)
 turn=(rifle?.145:.092)+.18*yawLag
 rise=pitch-.047+(rifle?.081:.14)*kick+.11*tiltLag
 roll=-.075+.029*walk
 if(cant){
 offset.lerp(new V(.102+.016*stride,-.091+.012*stride,rifle?-.405:-.382),cant)
 turn=mix(turn,rifle?.23:.35,cant)
 rise=mix(rise,(rifle?.15:.26)+.037*stride+.085*fold,cant)
 roll=mix(roll,rifle?.14:-.26,cant)
 }
 offset.lerp(new V((rifle?.097:.081)-.025*acquire,-.058+.016*slap-.021*acquire,rifle?-.402:-.388-.077*smooth(u,.15,.3)*(1-smooth(u,.66,.79))),lift)
 turn=mix(turn,(rifle?.34:.32)-.07*acquire,lift)
 rise=mix(rise,.175-.045*slap+.033*drop,lift)
 roll=mix(roll,(rifle?.29:.34)+.056*drop-.076*acquire,lift)
 if(show){
 const angles=trackPoint(rifle?rifleLook:pistolLook,phase,4)
 offset.lerp(new V(.096,-.045+.01*breathing,rifle?-.416:-.352),show)
 turn=mix(turn,clamp(.58*angles.x+.43*look.turn,.2,rifle?.34:.94),show)
 rise=mix(rise,clamp(angles.y+.35*look.pitch,-.19,rifle?.17:.47),show)
 roll=mix(roll,rifle?.14-.23*angles.z:.64*angles.z,show)
 }
 }
 item.position.copy(offset.applyQuaternion(frame)).add(origin)
 item.quaternion.copy(frame)
 item.rotateY(Math.PI/2+turn)
 item.rotateZ(rise)
 item.rotateX(roll)
 item.updateMatrixWorld(true)
 // Fit the wrists after the pelvis has moved to plant the feet.
 for(const [side,s] of [['Left',1],['Right',-1]]){
 const joint=n=>b[side+n]
 const grip=s<0?(classic?new V(-.078,-.021,.039):new V(-.068,-.021,.031)):rifle?new V(third?.058:.15,.033,third?-.071:-.054):new V(-.055,-.050,-.046)
 const wrist=item.localToWorld(grip)
 const swap=s>0?smooth(u,.054,.315)*(1-smooth(u,.747,.957)):0
 const magazine=item.getObjectByName('magazine')
 const handle=swap?smooth(u,.225,.328)*(1-smooth(u,.735,.844)):0
 const seatPalm=rifle?0:smooth(u,.523,.68)
 if(swap){
 const ready=third?new V(-.214-.035*drop,(armedSeat?-.163:-.277)-.036*acquire,-.282).applyQuaternion(frame).add(origin):new V(-.224-.056*drop,-.405-.062*acquire,-.332+.033*drop).applyQuaternion(cam.quaternion).add(cam.position)
 const grasp=magazine.localToWorld(new V(rifle?-.057:-.075,rifle?-.136:-.104-.051*seatPalm,rifle?-.067:-.063-.022*seatPalm))
 const slide=smooth(u,.08,.215)*(1-smooth(u,.778,.937))
 wrist.lerp(ready.lerp(grasp,handle),swap)
 wrist.addScaledVector(new V(0,-.09,-.135).applyQuaternion(item.quaternion),Math.sin(Math.PI*slide))
 }
 // Slip the support hand under the pistol while rolling it into view.
 const release=!rifle&&s>0?show*(1-smooth(phase,.74,.925)):0
 if(release){
 const under=new V(third?-.16:-.181,third?-.285:-.356-.039*Math.sin(Math.PI*release),third?-.282:-.228).applyQuaternion(frame).add(origin)
 wrist.lerp(under,release)
 }
 // Advance the first-person shoulder when the support arm reaches full extension.
 const arm=joint('Arm'),shoulder=pos(arm),elbow=pos(joint('ForeArm'))
 const length=shoulder.distanceTo(elbow)+elbow.distanceTo(pos(joint('Hand')))-.011
 const diff=wrist.clone().sub(shoulder)
 if(diff.length()>length)arm.position.copy(arm.parent.worldToLocal(shoulder.add(diff.setLength(Math.min(third?.026:Infinity,diff.length()-length)))))
 reachArm(joint,wrist,third&&rifle&&s<0?new V(-.35,-1,1.5).applyQuaternion(item.quaternion):third?new V(-s*(.76+(rifle?.38:.62)*swap),-.77,.45+(rifle?.46:.27)*swap).applyQuaternion(frame):local(new V(s*(.68-.245*show+.12*handling.run),-1,-.14)))
 const axis=s<0?new V(.98,.155,classic?-.1:-.222):rifle?new V(.95,-.012,.34):new V(.97,.19,.19)
 axis.normalize().applyQuaternion(item.quaternion)
 if(swap)axis.lerp(new V(1,.01+.45*seatPalm,.135+.18*seatPalm).normalize().applyQuaternion(magazine.getWorldQuaternion(new Q())),handle).normalize()
 if(release)axis.lerp(new V(.49,third?-.11:-.51,-1).applyQuaternion(cam.quaternion),release).normalize()
 const hand=joint('Hand')
 aim(hand,joint('HandMiddle1'),axis.clone())
 const across=pos(joint('HandIndex1')).sub(pos(joint('HandPinky1'))).projectOnPlane(axis).normalize()
 const up=new V(0,s>0&&rifle?.35+.65*swap:1,s>0&&rifle?swap-1:0).applyQuaternion(item.quaternion).projectOnPlane(axis).normalize()
 if(handle)up.lerp(new V(0,1,-.25*seatPalm).applyQuaternion(magazine.getWorldQuaternion(new Q())),handle).projectOnPlane(axis).normalize()
 if(release)up.lerp(new V(.26,1,.16).applyQuaternion(cam.quaternion),release).projectOnPlane(axis).normalize()
 const roll=Math.atan2(axis.dot(across.clone().cross(up)),across.dot(up))
 hand.rotateOnAxis(axis.clone().applyQuaternion(hand.getWorldQuaternion(new Q()).invert()),roll)
 // Aim individual phalanges around the handguard and the outside of the grip.
 const support=s>0&&rifle
 const curl=(f,dirs)=>{
 for(let n=1;n<=3;n++){
 const knuckle=joint('Hand'+f+n)
 knuckle.quaternion.copy(rest[side+'Hand'+f+n])
 const to=joint('Hand'+f+(n+1))
 const dir=new V(...dirs[n-1]).normalize().applyQuaternion(item.quaternion)
 if(release){
 const bend=f==='Thumb'?[.72,.67,.53][n-1]:[.32,.91,1.38][n-1]
 const loose=axis.clone().multiplyScalar(Math.cos(bend)).addScaledVector(axis.clone().cross(up),Math.sin(bend))
 if(f==='Thumb')loose.addScaledVector(up,[.56,.25,-.26][n-1])
 dir.lerp(loose.normalize(),release)
 }
 aim(knuckle,to,dir)
 }
 }
 curl('Thumb',support?[[.8,.75,.1],[1,.32,.21],[1,.08,.15]]:s>0?
 [[1,.65,-.095],[1,.22,.055],[1,.073,.112]]:
 [[-.26,.46,-1],[.94,.13,-.82],[1,-.02,.047]])
 if(s<0){
 const press=drink.gear.pressure
 const out=Math.max(show,lift,handling.run*hip,fold)*(1-press)
 const trigger=drink.gear.trigger
 // The pad travels backwards, not down through the bottom of the guard.
 const pad=new V(rifle?.017:.018,rifle?-.028:-.016,.0005)
 pad.applyQuaternion(trigger.quaternion).add(trigger.position)
 pad.y=rifle?.027:.020
 const takeup=1-smooth(press,0,.72)
 pad.z+=.008+takeup*(rifle?.009:.007)+.018*smooth(out,0,.44)
 pad.x+=takeup*(rifle?.002:.005)
 triggerFinger(joint,item,pad,out)
 }
 else if(support)curl('Index',[[.67,.11,.73],[-.05,.26,1],[-.51,.28,.88]])
 else curl('Index',[[.34,-.21,1],[-.42,-.08,1],[-.98,-.24,.15]])
 for(const f of ['Middle','Ring','Pinky']){
 if(s<0&&f==='Pinky')curl(f,[[rifle?.25:.6,.17,-1],[-.16,-.01,-1],[-1,.04,-.36]])
 else if(s<0&&rifle)curl(f,[[.35,-.03,-1],[-.61,0,-.79],[-.97,-.03,.24]])
 else if(support)curl(f,[[.64,.16,.78],[-.1,.48,1],[-.48,.97,.27]])
 else if(release)curl(f,[[.47,-.06,.89],[-.53,-.08,.86],[-.95,-.14,.27]])
 else for(let n=1;n<=3;n++){
 const k=side+'Hand'+f+n
 b[k].quaternion.copy(rest[k]);b[k].rotateX([.74,.98,.62][n-1])
 }
 }
 if(s<0){
 // Shorter fingers must stop curling once their pads reach the far cheek.
 for(const f of ['Middle','Ring','Pinky'])for(let n=2;n<=3;n++){
 const from=joint('Hand'+f+n),to=joint('Hand'+f+(n+1))
 const a=item.worldToLocal(pos(from)),d=item.worldToLocal(pos(to)).sub(a)
 const clearance=n===2?(f==='Pinky'?.023:f==='Ring'?.0245:.032):
 f==='Pinky'?.026:f==='Ring'?.024:.026
 // Keep the last link tangent to the side panel, even for shorter fingers.
 const limit=classic?(n===2?.97:.56):(n===2?.98:.78)
 const length=d.length()
 const z=clamp(-clearance-a.z,-length*limit,length*limit)
 d.z=0;d.setLength(Math.sqrt(length*length-z*z));d.z=z
 aim(from,to,d.applyQuaternion(item.quaternion))
 }
 }
 if(swap){
 const rotation=magazine.getWorldQuaternion(new Q())
 for(const [i,f] of ['Index','Middle','Ring','Pinky','Thumb'].entries()){
 const thumb=i===4
 for(let n=1;n<=3;n++){
 const bone=joint('Hand'+f+n),next=joint('Hand'+f+(n+1))
 const angle=[.59,1.46,2.26][n-1]*(.58+.42*handle-.35*seatPalm)+.03*i
 const d=thumb?new V(.85,.45-.21*n,.38):new V(Math.cos(angle),.04-i*.033,Math.sin(angle))
 const current=pos(next).sub(pos(bone)).normalize()
 aim(bone,next,current.lerp(d.normalize().applyQuaternion(rotation),swap))
 }
 }
 }
 const nailOut=new V(0,s<0?.22:support?.45:.12,-1).applyQuaternion(item.quaternion)
 if(swap)nailOut.lerp(new V(0,.32,-1).applyQuaternion(magazine.getWorldQuaternion(new Q())),handle)
 thumbRoll(joint,nailOut)
 }
 player.updateMatrixWorld(true)
 drape(seatLine)
 fitHand(item,drink.gear,u>=.215&&u<.965)
 nailFit()
 }
 }
}


