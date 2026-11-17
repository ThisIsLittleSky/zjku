/** Pointer-lock cursor warps on mixed-DPI/virtual displays can deliver one
 * screen-sized delta. Reject those events instead of rotating the camera. */
export class LookInput {
 private magnitudes:number[]=[];
 private first=true;
 rejected=0;
 reset(){this.magnitudes=[];this.first=true;}
 sample(dx:number,dy:number):{x:number;y:number}|null {
  if(!Number.isFinite(dx)||!Number.isFinite(dy))return null;
  const magnitude=Math.max(Math.abs(dx),Math.abs(dy));
  const ordered=[...this.magnitudes].sort((a,b)=>a-b);
  const median=ordered[Math.floor(ordered.length/2)]??4;
  const threshold=this.first?90:Math.max(120,Math.min(450,median*18));
  this.first=false;
  if(magnitude>threshold){this.rejected++;return null;}
  if(magnitude>0){this.magnitudes.push(magnitude);if(this.magnitudes.length>12)this.magnitudes.shift();}
  return {x:dx,y:dy};
 }
}
