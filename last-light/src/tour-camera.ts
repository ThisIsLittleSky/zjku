import {MathUtils, PerspectiveCamera, Vector3} from 'three';

type Probe=(from:Vector3,offset:Vector3,distance:number,radius:number)=>number;

/** Orbit the body so changing pitch cannot move the subject out of the frame. */
export function frameVisitor(camera:PerspectiveCamera,feet:Vector3,height:number,yaw:number,pitch:number,
  front:boolean,crouch:boolean,prone:boolean,probe:Probe){
  const focus=prone?.32:(height-(crouch?.3:0))*(front?.51:.68);
  const pivot=feet.clone();
  pivot.y+=focus;
  const distance=MathUtils.clamp(height/((front?1.12:.94)*Math.tan(MathUtils.degToRad(camera.fov/2))),1.75,3.5)+(prone?.75:0);
  const elevation=MathUtils.clamp((front?.19:.32)-pitch*.78,Math.asin((.22-focus)/distance),1.26);
  const offset=new Vector3(front?0:.38,distance*Math.sin(elevation),(front?-1:1)*distance*Math.cos(elevation))
    .applyAxisAngle(new Vector3(0,1,0),yaw);
  const length=offset.length();
  const room=probe(pivot,offset,length,.16);
  camera.position.copy(pivot).addScaledVector(offset,room/length);
  camera.rotation.set(-elevation,yaw+(front?Math.PI:0),0,'YXZ');
  // In a confined space keep the camera on the near side of the wall.
  return room>(prone?1.2:.68);
}
