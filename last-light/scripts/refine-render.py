from pathlib import Path
root=Path(__file__).resolve().parent.parent
p=root/'src/main.ts';s=p.read_text(encoding='utf-8')
s=s.replace('settingsFromPause=false;mapFromPlay=false;lastWeatherStage=-1;', 'settingsFromPause=false;mapFromPlay=false;lastWeatherStage=-1;previousPosition=new THREE.Vector3(22,1,194);shadowAnchor=new THREE.Vector3(999,999,999);shadowTime=0;eyeHeight=.72;')
s=s.replace('this.renderer.shadowMap.type=THREE.PCFSoftShadowMap;', 'this.renderer.shadowMap.type=THREE.PCFSoftShadowMap;this.renderer.shadowMap.autoUpdate=false;this.renderer.info.autoReset=false;')
s=s.replace("this.setWeather('sunset');this.ready=true;", "this.setWeather('sunset');$('loading-text').textContent='正在预编译材质与光照…';await this.renderer.compileAsync(this.scene,this.camera);this.ready=true;")
s=s.replace('this.player.setTranslation(position,true);', 'this.previousPosition.set(position.x,position.y,position.z);this.player.setTranslation(position,true);')
s=s.replace('this.physics.step();this.campus.update();const next=', 'this.previousPosition.copy(this.player.translation());this.physics.step();this.campus.update();const next=')
s=s.replace("  this.camera.position.set(next.x,next.y+(crouch?.14:.72)+(moving&&!boarding?Math.sin(this.simTime*(sprint?15:10))*.022:0),next.z);this.camera.rotation.set(this.pitch,this.yaw,0);",'')
s=s.replace("  if(this.mode==='campaign'){\n   this.elapsed+=dt;", "  const position=this.player.translation();this.camera.position.copy(this.previousPosition).lerp(new THREE.Vector3(position.x,position.y,position.z),this.accumulator*60);this.eyeHeight=THREE.MathUtils.damp(this.eyeHeight,this.keys.has('KeyC')?.14:.72,16,dt);this.camera.position.y+=this.eyeHeight;this.camera.rotation.set(this.pitch,this.yaw,0);\n  if(this.mode==='campaign'){\n   this.elapsed+=dt;")
s=s.replace("this.cinematic.weather(weather,this.sky,this.scene);", "this.cinematic.weather(weather,this.sky,this.scene);this.renderer.shadowMap.needsUpdate=true;")
old="if(this.sun.userData.direction){this.sun.target.position.copy(this.camera.position).setY(0);this.sun.position.copy(this.sun.target.position).addScaledVector(this.sun.userData.direction,180);}"
new="if(this.sun.userData.direction){this.shadowTime+=dt;const moved=this.shadowAnchor.distanceToSquared(this.camera.position)>1.0;if(moved){this.shadowAnchor.copy(this.camera.position);this.sun.target.position.copy(this.camera.position).setY(0);this.sun.position.copy(this.sun.target.position).addScaledVector(this.sun.userData.direction,180);this.renderer.shadowMap.needsUpdate=true;}if(this.active&&this.mode==='campaign'&&!this.paused&&this.shadowTime>.08){this.renderer.shadowMap.needsUpdate=true;this.shadowTime=0;}}"
s=s.replace(old,new)
s=s.replace('this.cinematic.render();','this.renderer.info.reset();this.cinematic.render();')
s=s.replace('state:()=>({active:', 'state:()=>({viewYaw:this.camera.rotation.y,requestedYaw:this.yaw,active:')
s=s.replace('teleport:(x:number,z:number,y=1)=>{', 'teleport:(x:number,z:number,y=1)=>{this.previousPosition.set(x,y,z);this.accumulator=0;')
s=s.replace('new THREE.Vector3(0,0,8));this.player.setTranslation({x:p.x,y:p.y-.72,z:p.z},true);this.camera.position.copy(p);', 'new THREE.Vector3(0,1.57,8));this.previousPosition.set(p.x,.85,p.z);this.player.setTranslation({x:p.x,y:.85,z:p.z},true);this.player.setNextKinematicTranslation({x:p.x,y:.85,z:p.z});this.camera.position.copy(p);')
p.write_text(s,encoding='utf-8')
print('Render cadence fixed')
