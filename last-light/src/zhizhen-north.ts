import * as THREE from 'three';
import RAPIER from '@dimforge/rapier3d-compat';
import type {Campus,Landmark} from './world.ts';
import {LocalSite,FRONT,glass,stairs} from './architecture.ts';

/** Basket-weave brick paving, drawn as a tile so the apron reads as pavers
 *  rather than the campus-wide concrete slabs. */
function paverTexture(){
 const size=256,cell=32;
 const canvas=document.createElement('canvas');canvas.width=canvas.height=size;
 const ctx=canvas.getContext('2d')!;
 ctx.fillStyle='#8f7a63';ctx.fillRect(0,0,size,size);
 const palette=['#a08b70','#93795f','#b09a7c','#8a6f57'];
 let seed=7717;const rnd=()=>{seed=seed*16807%2147483647;return(seed-1)/2147483646;};
 for(let row=0;row<size/cell;row++)for(let col=0;col<size/cell;col++){
  const x=col*cell,y=row*cell,horizontal=(row+col)%2===0;
  ctx.fillStyle=palette[Math.floor(rnd()*palette.length)];
  if(horizontal){ctx.fillRect(x,y,cell/2,cell);ctx.fillRect(x+cell/2,y,cell/2,cell);}
  else{ctx.fillRect(x,y,cell,cell/2);ctx.fillRect(x,y+cell/2,cell,cell/2);}
  ctx.strokeStyle='rgba(74,58,44,.55)';ctx.lineWidth=1;
  if(horizontal){ctx.strokeRect(x+.5,y+.5,cell/2-1,cell-1);ctx.strokeRect(x+cell/2+.5,y+.5,cell/2-1,cell-1);}
  else{ctx.strokeRect(x+.5,y+.5,cell-1,cell/2-1);ctx.strokeRect(x+.5,y+cell/2+.5,cell-1,cell/2-1);}
 }
 const tex=new THREE.CanvasTexture(canvas);tex.colorSpace=THREE.SRGBColorSpace;
 tex.wrapS=tex.wrapT=THREE.RepeatWrapping;tex.anisotropy=8;
 return tex;
}

function birch(c:Campus,x:number,z:number,scale=1){
 const bark=new THREE.MeshStandardMaterial({color:'#e7e6df',roughness:.82});
 const leaf=new THREE.MeshStandardMaterial({color:'#9fb066',roughness:.9});
 const h=6.4*scale;
 const trunk=new THREE.Mesh(new THREE.CylinderGeometry(.09*scale,.14*scale,h,8),bark);
 trunk.position.set(x,h/2+.15,z);trunk.castShadow=true;trunk.name='zhizhen-birch';c.scene.add(trunk);
 c.physics.createCollider(RAPIER.ColliderDesc.cylinder(h/2,.15*scale).setTranslation(x,h/2+.15,z));
 const crown=new THREE.Group();crown.position.set(x,h+.2,z);c.scene.add(crown);
 for(let i=0;i<9;i++){
  const blob=new THREE.Mesh(new THREE.IcosahedronGeometry((.9+((i*37)%10)/10*.7)*scale,1),leaf);
  const a=i*2.399,r=((i*53)%10)/10*1.5*scale;
  blob.position.set(Math.cos(a)*r,(((i*29)%10)/10*2.6-.6)*scale,Math.sin(a)*r);
  blob.scale.set(1,.82,1);blob.castShadow=true;crown.add(blob);
 }
}

/** North face of 致真楼 C 座: portal entrance, full-height glass strip, slit
 *  windows, gold department lettering, a single-storey glass annex, plus the
 *  basket-weave brick apron and birches in front. */
export function buildZhizhenNorth(c:Campus,b:Landmark){
 const site=new LocalSite(c,b.x,b.z,FRONT.north);
 const wall=b.d/2-1.4;
 const brick=c.mat('#8c5b45'),trimBrick=c.mat('#7d5140');
 const frame=c.mat('#2f3f42',.38),lite=c.mat('#d8d9cf',.34);
 const pane=glass(c,'#4a6a74'),palePane=glass(c,'#6c828a');
 const gold='#e8d29a';

 const skin=site.point(0,wall);
 c.collider(skin.x,b.h/2,skin.z,b.w,b.h,.3,site.angle);
 // Entrance portal: piers and lintel stand 0.9 m proud, so the doors read deep.
 const doorW=10.2,doorX=-9.4,pOut=.9;
 site.batch(doorX,2.6,wall+pOut/2,doorW+1.0,5.2,pOut,trimBrick);
 site.box(doorX,2.55,wall+.06,doorW,3.6,.14,pane,true).name='zhizhen-c-north-door';
 for(let x=-doorW/2;x<=doorW/2+.05;x+=1.28){
  site.batch(doorX+x,2.55,wall+.16,.075,3.6,.16,frame);
  if(x<doorW/2-.4){
   site.batch(doorX+x+.64,3.28,wall+.18,1.2,.08,.16,frame);
   site.batch(doorX+x+1.0,1.7,wall+.24,.05,.95,.06,c.mat('#aab4ae'));
  }
 }
 site.batch(doorX,4.55,wall+.48,doorW+1.4,.5,1.2,brick);
 site.batch(doorX,4.22,wall+.35,doorW+.4,.1,.9,c.mat('#333d3d'));
 site.batch(doorX,.2,wall+.55,doorW+1.6,.4,1.3,c.mat('#b9b7ab'));
 for(const u of [-3.3,-1.1,1.1,3.3])site.batch(doorX+u,4.06,wall+.6,.32,.04,.32,c.mat('#e2dfc9'));
 stairs(site,doorW+1.4,3.2,3,.14,.42);

 // Full-height glass strip, framed by protruding brick jambs.
 const stripX=-1.0,stripW=6.4;
 site.box(stripX,11.2,wall+.08,stripW,21.6,.12,pane).name='zhizhen-c-north-glass-strip';
 for(let x=-stripW/2+.5;x<stripW/2;x+=1.1)site.batch(stripX+x,11.2,wall+.2,.07,21.6,.16,lite);
 for(let y=1.6;y<22;y+=1.2)site.batch(stripX,y,wall+.2,stripW,.06,.16,lite);
 for(let i=0;i<4;i++)site.batch(stripX-stripW/2+1.0+i*1.75,3.2,wall+.03,1.0,1.5,.05,palePane);
 for(const side of [-1,1])site.batch(stripX+side*(stripW/2+.42),11.2,wall+.32,.5,22.4,.62,trimBrick);
 site.batch(stripX,22.6,wall+.32,stripW+1.3,.9,.62,trimBrick);

 // Slit windows between the strip and the annex (brick piers, tall narrow lights).
 for(let i=0;i<3;i++){
  const x=stripX+stripW/2+1.7+i*1.55;
  for(let floor=0;floor<5;floor++){
   const y=1.9+floor*3.6;
   site.batch(x,y,wall+.06,.62,2.5,.1,pane);
   site.batch(x,y,wall+.14,.72,.07,.14,frame);
   site.batch(x,y,wall+.14,.07,2.5,.14,frame);
   site.batch(x,y-1.32,wall+.2,.8,.12,.3,c.mat('#92796b'));
  }
 }

 // Upper floors keep the same slit rhythm so the tall brick wall is not blank.
 for(let row=0;row<4;row++){
  const y=5.6+row*3.6;
  for(let x=-34;x<=34;x+=4.2){
   if(Math.abs(x-stripX)<stripW/2+1.4)continue;
   if(x>stripX+stripW/2+1&&x<stripX+stripW/2+7)continue;
   site.batch(x,y,wall+.05,1.5,2.1,.1,pane);
   site.batch(x,y,wall+.14,1.6,.07,.14,frame);
   site.batch(x,y,wall+.14,.07,2.1,.14,frame);
   site.batch(x,y-1.12,wall+.2,1.7,.12,.3,c.mat('#92796b'));
  }
 }

 // Gold department lettering on the brick, right of the entrance.
 site.sign('数学与信息科学学院',10.4,3.9,wall+.12,9.4,1.04,gold).name='zhizhen-c-north-sign';
 site.sign('SCHOOL OF MATHEMATICS AND',10.4,2.92,wall+.12,9.9,.34,gold);
 site.sign('INFORMATION SCIENCE',10.4,2.5,wall+.12,9.2,.32,gold);

 // Single-storey glass annex clipped to the east end, as in the reference.
 const annexX=23.4,annexW=13.4;
 site.box(annexX,2.5,wall+2.1,annexW,4.9,4.2,palePane,true).name='zhizhen-c-north-annex';
 site.batch(annexX,3.55,wall+2.1,annexW,2.6,4.22,lite);
 site.box(annexX,2.5,wall+2.12,annexW-.5,4.6,4.16,pane,true).name='zhizhen-c-north-annex-glass';
 for(let x=-annexW/2;x<=annexW/2+.05;x+=1.6)site.batch(annexX+x,2.5,wall+4.24,.075,4.8,.16,frame);
 for(const y of [1.5,3.0,4.35])site.batch(annexX,y,wall+4.22,annexW,.06,.16,frame);
 site.batch(annexX,.66,wall+2.1,annexW+1.0,1.32,4.6,brick);
 site.batch(annexX,.06,wall+2.1,annexW+1.2,.18,4.8,c.mat('#b0aea1'));
 site.batch(annexX,5.05,wall+2.1,annexW+1.1,.3,4.4,c.mat('#8e8b7c'));

 // Brick apron, grass verge and birches along the face.
 const apronW=b.w+24,apronD=16;
 const map=paverTexture();map.repeat.set(apronW/2.6,apronD/2.6);
 const apron=new THREE.Mesh(new THREE.PlaneGeometry(apronW,apronD),new THREE.MeshStandardMaterial({map,roughness:.92}));
 const centre=site.point(0,wall+apronD/2+.4);
 apron.rotation.x=-Math.PI/2;apron.position.set(centre.x,.155,centre.z);
 apron.receiveShadow=true;apron.name='zhizhen-c-north-apron';c.scene.add(apron);
 const verge=new THREE.Mesh(new THREE.BoxGeometry(b.w-8,.16,1.6),c.mat('#6c7a4a',.95));
 const vergePos=site.point(0,wall+.9);
 verge.position.set(vergePos.x,.2,vergePos.z);verge.rotation.y=FRONT.north;verge.receiveShadow=true;c.scene.add(verge);
 for(const u of [-31,-26,27,32]){const p=site.point(u,wall+2.6);birch(c,p.x,p.z,.95+(Math.abs(u)%3)*.09);}
 return apron;
}
