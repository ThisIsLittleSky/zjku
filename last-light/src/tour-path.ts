import RAPIER from '@dimforge/rapier3d-compat';
import type {Point} from './tour-sites.ts';

export const distance=(a:Point,b:Point)=>Math.hypot(a.x-b.x,a.z-b.z);
export const pathLength=(from:Point,points:Point[])=>points.reduce((sum,p,i)=>sum+distance(i?points[i-1]:from,p),0);

// Cost favours the campus streets and the two paved walks along the main axis.
function cost({x,z}:Point){
 if([166,61,-69,-280].some(v=>Math.abs(z-v)<6)||[-228,-112,112,228].some(v=>Math.abs(x-v)<5))return 1;
 if(z<155&&z>-48&&Math.abs(Math.abs(x)-15)<4)return 1;
 return 1.38;
}
type Step=Point & {g:number;f:number;prev?:Step};
const key=(p:Point)=>p.x*1024+p.z;
const directions=[[-3,0],[3,0],[0,-3],[0,3],[-3,-3],[-3,3],[3,-3],[3,3]];
export class WalkingMap {
 private body=new RAPIER.Ball(.48);
 private rotation={x:0,y:0,z:0,w:1};
 private edges=new Map<number,boolean>();
 private world:RAPIER.World;
 constructor(world:RAPIER.World){this.world=world;}
 // Sweep through fixed scenery above climbable steps. Transient actors do not change the route.
 clear(a:Point,b:Point){
  // The walkable landing at the administration entrance is 1.5 m above the paving.
  const stairs=(p:Point)=>Math.abs(p.x-55)<3&&p.z>=124&&p.z<=138;
  const y=stairs(a)||stairs(b)?2.2:1.06;
  return !this.world.castShape({x:a.x,y,z:a.z},this.rotation,{x:b.x-a.x,y:0,z:b.z-a.z},this.body,0,1,true,RAPIER.QueryFilterFlags.ONLY_FIXED);
 }
 private edge(a:Point,b:Point){
  const ka=key(a),kb=key(b),id=Math.min(ka,kb)*1e6+Math.max(ka,kb);
  let ok=this.edges.get(id);
  if(ok===undefined){ok=this.clear(a,b);this.edges.set(id,ok);}
  return ok;
 }
 path(start:Point,end:Point):Point[]{
  if(distance(start,end)<14&&this.clear(start,end))return [end];
  const heap:Step[]=[],best=new Map<number,number>();
  function add(p:Point,g:number,prev?:Step){
   const step={...p,g,f:g+distance(p,end)*1.18,prev};
   best.set(key(p),g);
   let i=heap.length;
   while(i>0){
    const parent=(i-1)>>1;if(heap[parent].f<=step.f)break;
    heap[i]=heap[parent];i=parent;
   }
   heap[i]=step;
  }
  const startStep={x:start.x,z:start.z,g:0,f:0};
  for(let dx=-3;dx<=3;dx+=3)for(let dz=-3;dz<=3;dz+=3){
   const p={x:Math.round(start.x/3)*3+dx,z:Math.round(start.z/3)*3+dz};
   if(this.clear(start,p))add(p,distance(p,start),startStep);
  }
  const closed=new Set<number>();
  while(heap.length){
   const node=heap[0],last=heap.pop()!;
   if(heap.length){
    let i=0;
    while(i*2+1<heap.length){
     let c=i*2+1;if(c+1<heap.length&&heap[c+1].f<heap[c].f)c++;
     if(last.f<=heap[c].f)break;
     heap[i]=heap[c];i=c;
    }
    heap[i]=last;
   }
   if(closed.has(key(node)))continue;
   closed.add(key(node));
   if(distance(node,end)<6&&this.clear(node,end)){
    const points:Point[]=[end];
    for(let s:Step|undefined=node;s?.prev;s=s.prev){
     const next=points[points.length-1];
     if(distance(s.prev,next)>18||!this.clear(s.prev,next))points.push({x:s.x,z:s.z});
    }
    return points.reverse();
   }
   for(const [dx,dz] of directions){
    const p={x:node.x+dx,z:node.z+dz};
    if(Math.abs(p.x)>233||p.z< -307||p.z>267||closed.has(key(p)))continue;
    const g=node.g+Math.hypot(dx,dz)*cost(p);
    if(g<(best.get(key(p))??Infinity)&&this.edge(node,p))add(p,g,node);
   }
  }
  return [];
 }
}
