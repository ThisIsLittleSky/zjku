import R from '@dimforge/rapier3d-compat';
import {BOUNDS,HOUSES,houseParts,normRot,type Building,type House,type Input,type Point,type Rot} from '../src/royale/rules.ts';

const ROT={x:0,y:0,z:0,w:1};
const HALF=.85;
const inside=(x:number,z:number)=>x>=BOUNDS.west&&x<=BOUNDS.east&&z>=BOUNDS.north&&z<=BOUNDS.south;
const center=(p:Point)=>({...p,y:p.y+HALF});
type Hist={t:number;x:number;y:number;z:number};
export class Arena {
  world:R.World;
  actors=new Map<number,{body:R.RigidBody;collider:R.Collider;vy:number;grounded:boolean;hist:Hist[]}>();
  owners=new Map<number,number>();
  capsule=new R.Capsule(.5,.35);
  control:R.KinematicCharacterController;
  constructor(snapshot:Uint8Array){
    this.world=R.World.restoreSnapshot(snapshot);
    this.world.timestep=.05;
    this.control=this.world.createCharacterController(.025);
    this.control.enableAutostep(.5,.22,false);
    this.control.enableSnapToGround(.32);
    this.world.step();
  }
  floor(x:number,z:number,top:number,depth:number){
    if(!inside(x,z))return null;
    const hit=this.world.castRayAndGetNormal(new R.Ray({x,y:top,z},{x:0,y:-1,z:0}),depth,true);
    if(!hit||hit.timeOfImpact<.01||hit.normal.y<.78)return null;
    return {x,y:top-hit.timeOfImpact+.035,z};
  }
  landing(x:number,z:number,nearby=7):Point|null{
    if(!Number.isFinite(x)||!Number.isFinite(z)||!inside(x,z))return null;
    const roof=[37,77].some(cx=>Math.abs(x-cx)<15&&Math.abs(z-15)<17);
    for(let radius=0;radius<=nearby;radius+=1.4){
      const n=radius===0?1:12;
      for(let i=0;i<n;i++){
        const a=i*2*Math.PI/n;
        const p=this.floor(x+radius*Math.cos(a),z+radius*Math.sin(a),roof?26:2,roof?2:5);
        if(p&&!this.world.intersectionWithShape(center(p),ROT,this.capsule))return p;
      }
    }
    return null;
  }
  spawn(id:number,p:Point){
    const q=center(p);
    const body=this.world.createRigidBody(R.RigidBodyDesc.kinematicPositionBased().setTranslation(q.x,q.y,q.z));
    const collider=this.world.createCollider(R.ColliderDesc.capsule(.5,.35),body);
    this.actors.set(id,{body,collider,vy:0,grounded:false,hist:[{t:0,x:p.x,y:p.y,z:p.z}]});
    this.owners.set(collider.handle,id);
  }
  remove(id:number){
    const actor=this.actors.get(id);
    if(actor){this.owners.delete(actor.collider.handle);this.world.removeRigidBody(actor.body);this.actors.delete(id);}
  }
  reposition(id:number,feet:Point){
    const a=this.actors.get(id)!;
    a.body.setTranslation(center(feet),true);
    a.body.setNextKinematicTranslation(center(feet));
    a.grounded=true;a.vy=0;a.hist=[];
  }
  jump(id:number){
    const a=this.actors.get(id);
    if(a?.grounded){a.vy=6.8;a.grounded=false;}
  }
  grounded(id:number){return this.actors.get(id)?.grounded??true;}
  /** 沿朝向短距冲刺，遇障即停；返回脚底坐标。 */
  dash(id:number,yaw:number,distance:number):Point|null{
    const a=this.actors.get(id);if(!a||distance<=0)return null;
    const dir={x:-Math.sin(yaw),z:-Math.cos(yaw)};
    let left=distance;
    while(left>.05){
      const step=Math.min(1.6,left);
      const p=a.body.translation();
      this.control.computeColliderMovement(a.collider,{x:dir.x*step,y:-.02,z:dir.z*step});
      const v=this.control.computedMovement();
      const advanced=v.x*dir.x+v.z*dir.z;
      if(advanced<.12)break;
      a.body.setNextKinematicTranslation({x:p.x+v.x,y:p.y+v.y,z:p.z+v.z});
      this.world.step();
      left-=advanced;
    }
    const q=a.body.translation();
    return {x:q.x,y:q.y-HALF,z:q.z};
  }
  record(id:number,p:Point,now:number){
    const a=this.actors.get(id);if(!a)return;
    a.hist.push({t:now,x:p.x,y:p.y,z:p.z});
    while(a.hist.length>24||(a.hist[0]&&now-a.hist[0].t>260))a.hist.shift();
  }
  sample(id:number,at:number):Point|null{
    const a=this.actors.get(id);if(!a?.hist.length)return null;
    const hist=a.hist;
    if(at<=hist[0].t)return {x:hist[0].x,y:hist[0].y,z:hist[0].z};
    const last=hist[hist.length-1];
    if(at>=last.t)return {x:last.x,y:last.y,z:last.z};
    for(let i=1;i<hist.length;i++){
      const b=hist[i-1],c=hist[i];
      if(at<=c.t){
        const t=(at-b.t)/Math.max(1,c.t-b.t);
        return {x:b.x+(c.x-b.x)*t,y:b.y+(c.y-b.y)*t,z:b.z+(c.z-b.z)*t};
      }
    }
    return {x:last.x,y:last.y,z:last.z};
  }
  move(id:number,input:Input,dt:number){
    const a=this.actors.get(id)!;
    const p=a.body.translation(),mag=Math.max(1,Math.hypot(input.forward,input.side));
    const speed=(input.sprint?8:5.4)*dt/mag;
    const dx=(input.side*Math.cos(input.yaw)-input.forward*Math.sin(input.yaw))*speed;
    const dz=(-input.forward*Math.cos(input.yaw)-input.side*Math.sin(input.yaw))*speed;
    a.vy=Math.max(-40,a.vy-20*dt);
    this.control.computeColliderMovement(a.collider,{
      x:Math.min(BOUNDS.east,Math.max(BOUNDS.west,p.x+dx))-p.x,y:a.vy*dt,
      z:Math.min(BOUNDS.south,Math.max(BOUNDS.north,p.z+dz))-p.z,
    });
    const v=this.control.computedMovement();
    a.grounded=this.control.computedGrounded();
    if(a.grounded&&a.vy<0)a.vy=0;
    const q={x:p.x+v.x,y:p.y+v.y,z:p.z+v.z};
    a.body.setNextKinematicTranslation(q);
    return {...q,y:q.y-HALF};
  }
  aimResult(id:number,p:Point,input:Input,range:number,now=0,rewindMs=0,eye?:Point){
    const c=Math.cos(input.pitch);
    const dir={x:-Math.sin(input.yaw)*c,y:Math.sin(input.pitch),z:-Math.cos(input.yaw)*c};
    const origin=eye??{...p,y:p.y+1.52};
    const saved=new Map<number,{x:number;y:number;z:number}>();
    if(rewindMs>0&&now>0){
      const at=now-rewindMs;
      for(const [other,actor] of this.actors){
        if(other===id)continue;
        const past=this.sample(other,at);if(!past)continue;
        const cur=actor.body.translation();
        saved.set(other,{x:cur.x,y:cur.y,z:cur.z});
        actor.body.setTranslation(center(past),true);
      }
    }
    const hit=this.world.castRayAndGetNormal(new R.Ray(origin,dir),range,true,undefined,undefined,this.actors.get(id)?.collider);
    const target=hit?this.owners.get(hit.collider.handle):undefined;
    const impact=hit?{x:origin.x+dir.x*hit.timeOfImpact,y:origin.y+dir.y*hit.timeOfImpact,z:origin.z+dir.z*hit.timeOfImpact}
      :{x:origin.x+dir.x*range,y:origin.y+dir.y*range,z:origin.z+dir.z*range};
    for(const [other,pos] of saved)this.actors.get(other)?.body.setTranslation(pos,true);
    return {target,impact,normal:hit?.normal,blocked:!!hit&&target===undefined};
  }
  aim(id:number,p:Point,input:Input,range:number,now=0,rewindMs=0){
    return this.aimResult(id,p,input,range,now,rewindMs).target;
  }
  muzzleBlocked(id:number,p:Point,yaw:number,pitch=0){
    const c=Math.cos(pitch),start={x:p.x,y:p.y+1.35,z:p.z},dir={x:-Math.sin(yaw)*c,y:Math.sin(pitch),z:-Math.cos(yaw)*c};
    return !!this.world.castRay(new R.Ray(start,dir),.72,true,undefined,undefined,
      this.actors.get(id)?.collider,undefined,collider=>!this.owners.has(collider.handle));
  }
  canReach(id:number,p:Point,item:Point){
    const start={...p,y:p.y+1.5},dx=item.x-p.x,dy=item.y+.5-start.y,dz=item.z-p.z;
    const d=Math.hypot(dx,dy,dz);
    if(d<.1)return true;
    return !this.world.castRay(new R.Ray(start,{x:dx/d,y:dy/d,z:dz/d}),d-.1,true,undefined,undefined,this.actors.get(id)?.collider);
  }
  plot(p:Point,yaw:number,kind:House,rot:Rot=0){
    const turn=normRot(rot);
    const {w,d}=HOUSES[kind];
    const fw=turn===90||turn===270?d:w, fd=turn===90||turn===270?w:d;
    const x=p.x-8*Math.sin(yaw),z=p.z-8*Math.cos(yaw);
    const base=this.floor(x,z,1.3,1.8);
    if(!base||Math.abs(base.y-p.y)>1)return null;
    for(const sx of [-1,1])for(const sz of [-1,1]){
      const q=this.floor(x+sx*fw/2,z+sz*fd/2,1.3,1.8);
      if(!q||Math.abs(base.y-q.y)>.2)return null;
      if(this.world.castRay(new R.Ray({...q,y:q.y+.25},{x:0,y:1,z:0}),60,true))return null;
    }
    const blocked=this.world.intersectionWithShape({...base,y:base.y+1.8},ROT,new R.Cuboid(fw/2+.3,1.55,fd/2+.3));
    return blocked||!this.canReach(-1,{...p,x:p.x-Math.sin(yaw)*.6,z:p.z-Math.cos(yaw)*.6},base)?null:base;
  }
  construct(b:Building){
    for(const part of houseParts(b)){
      this.world.createCollider(R.ColliderDesc.cuboid(part.w/2,part.h/2,part.d/2).setTranslation(part.x,part.y,part.z));
    }
    this.world.step();
  }
}
