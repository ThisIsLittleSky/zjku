export type RemoteSample={t:number;x:number;y:number;z:number;yaw:number};

/** Server snapshots use epoch milliseconds; this maps the local monotonic clock onto that timeline. */
export function estimateServerTime(snapshotNow:number,receivedAt:number,localNow:number){
  return snapshotNow+Math.max(0,localNow-receivedAt);
}

/** Advances a delayed render cursor without letting delayed snapshots rewind it. */
export function advanceRenderCursor(previous:number|null,estimated:number,newestSnapshot:number){
  const available=Math.min(estimated,newestSnapshot);
  return previous===null?available:Math.max(previous,available);
}

/** Signed shortest angular delta in radians, in [-PI, PI). */
export function shortestAngleDelta(from:number,to:number){
  return ((to-from+Math.PI)%(2*Math.PI)+2*Math.PI)%(2*Math.PI)-Math.PI;
}

export function sampleRemote(hist:readonly RemoteSample[],at:number):RemoteSample|null{
  if(!hist.length)return null;
  if(at<=hist[0].t)return hist[0];
  const last=hist[hist.length-1];
  if(at>=last.t)return last;
  for(let i=1;i<hist.length;i++){
    const a=hist[i-1],b=hist[i];
    if(at<=b.t){
      const f=(at-a.t)/Math.max(1,b.t-a.t);
      return {t:at,x:a.x+(b.x-a.x)*f,y:a.y+(b.y-a.y)*f,z:a.z+(b.z-a.z)*f,
        yaw:a.yaw+shortestAngleDelta(a.yaw,b.yaw)*f};
    }
  }
  return last;
}
