/** 操场固定机位。相机和多人房间共用相同的朝向与视点。 */
export const EMPLACEMENT={x:-169,z:-206,y:1.38};
export const BELT_SIZE=200;
export const clampPitch=(angle:number)=>Math.min(.7,Math.max(-.8,angle));
export function seatEye(yaw:number,pitch:number){
 const a=clampPitch(pitch),up=.63,back=1.48;
 const offset=back*Math.cos(a)+up*Math.sin(a);
 return {x:EMPLACEMENT.x+offset*Math.sin(yaw),y:EMPLACEMENT.y+up*Math.cos(a)-back*Math.sin(a),z:EMPLACEMENT.z+offset*Math.cos(yaw)};
}

export function newBelt(){
 return {belt:BELT_SIZE,heat:0,overheat:0,reload:0,cooldown:0};
}
export type Belt=ReturnType<typeof newBelt>;

export function advanceBelt(b:Belt,dt:number,held:boolean){
 b.cooldown=Math.max(0,b.cooldown-dt);
 if(b.reload>0){
  b.reload=Math.max(0,b.reload-dt);
  if(!b.reload)b.belt=BELT_SIZE;
 }
 if(b.overheat>0){
  b.overheat=Math.max(0,b.overheat-dt);
  b.heat=Math.max(0,b.heat-dt*.12);
 }else if(!held)b.heat=Math.max(0,b.heat-dt*.16);
}

export function spendRound(b:Belt){
 if(b.cooldown>0||b.overheat>0||b.reload>0||b.belt<=0)return false;
 b.cooldown=.055;
 b.heat=Math.min(1,b.heat+.006);
 if(b.heat>=1)b.overheat=30;
 if(--b.belt===0)b.reload=4;
 return true;
}
