export type Gait = 'idle'|'quiet'|'walk'|'sprint'|'crouch'|'prone'|'air';
export interface MovementInput {moving:boolean;forward:number;crouch:boolean;prone?:boolean;quiet:boolean;sprint:boolean;aim:boolean;lean:boolean;grounded:boolean;stamina:number;}
export function movementProfile(i:MovementInput){
  const sprint=i.moving&&i.forward>0&&i.sprint&&!i.crouch&&!i.prone&&!i.quiet&&!i.aim&&!i.lean&&i.grounded&&i.stamina>1;
  const speed=i.prone?.62:i.crouch?2.3:i.quiet?1.65:i.aim?3.1:sprint?8.8:5.4;
  const gait:Gait=!i.grounded?'air':!i.moving?(i.prone?'prone':'idle'):i.prone?'prone':i.crouch?'crouch':i.quiet?'quiet':sprint?'sprint':'walk';
  return {gait,speed,sprint,stepInterval:i.prone?1.15:i.quiet?.68:i.crouch?.57:sprint?.29:.44,stepWeight:i.prone?.14:i.quiet?.18:i.crouch?.38:sprint?1.2:.85,bob:i.prone?.7:i.quiet?.22:i.crouch?.45:sprint?1.5:1};
}
export function magnifiedFov(base:number,magnification:number){return 2*Math.atan(Math.tan(base*Math.PI/360)/magnification)*180/Math.PI;}
/** Both pressed cancels; lean is unavailable while sprinting or airborne. */
export function leanIntent(left:boolean,right:boolean,grounded:boolean,sprint:boolean){return grounded&&!sprint?Number(right)-Number(left):0;}
