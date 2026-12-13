import RAPIER from '@dimforge/rapier3d-compat';

/** 隐藏时移除整个刚体，避免角色控制器仍检测到已禁用的碰撞体。 */
export function createVehicleCollider(world:RAPIER.World,base:{x:number;y:number;z:number},yaw:number){
 const desc=RAPIER.RigidBodyDesc.kinematicPositionBased()
  .setTranslation(base.x,base.y+1,base.z)
  .setRotation({x:0,y:Math.sin(yaw/2),z:0,w:Math.cos(yaw/2)});
 return world.createCollider(RAPIER.ColliderDesc.cuboid(1.30,.98,3.08),world.createRigidBody(desc));
}

/** 车辆刚出现或读档时，若角色已在车身内，优先沿最近的车边离开。 */
export function clearVehicleOverlap(world:RAPIER.World,player:RAPIER.Collider,vehicle:RAPIER.Collider,yaw:number){
 const body=vehicle.parent()!,center=body.translation(),p=player.parent()!.translation(),size=vehicle.halfExtents();
 const height=player.halfHeight()+player.radius();
 if(Math.abs(p.y-center.y)>=size.y+height)return;
 const cos=Math.cos(yaw),sin=Math.sin(yaw),dx=p.x-center.x,dz=p.z-center.z;
 const u=dx*cos-dz*sin,v=dx*sin+dz*cos;
 const gap=Math.hypot(Math.max(0,Math.abs(u)-size.x),Math.max(0,Math.abs(v)-size.z));
 if(gap>=player.radius()+.02)return;
 const candidates=[];
 for(const margin of [.18,.85,1.6]){
  for(const side of [-1,1]){
   candidates.push([side*(size.x+player.radius()+margin),v],[u,side*(size.z+player.radius()+margin)]);
  }
 }
 const distance=([a,b]:number[])=>Math.hypot(a-u,b-v);
 for(const [a,b] of candidates.sort((a,b)=>distance(a)-distance(b))){
  const spot={x:center.x+a*cos+b*sin,y:center.y-1+height+.08,z:center.z-a*sin+b*cos};
  if(!world.intersectionWithShape(spot,player.rotation(),player.shape,undefined,undefined,player,body))return spot;
 }
 // 四周都被挡住时留在车顶，避免玩家卡进车身。
 return {x:center.x,y:center.y+size.y+height+.05,z:center.z};
}
