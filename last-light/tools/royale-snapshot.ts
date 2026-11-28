import {buildHeadlessCampus} from './headless-campus.ts';
import RAPIER from '@dimforge/rapier3d-compat';

const {physics,campus}=await buildHeadlessCampus();
for(const {body} of campus.bodies) body.setBodyType(RAPIER.RigidBodyType.Fixed,true);
physics.step();
process.stdout.write(physics.takeSnapshot());
