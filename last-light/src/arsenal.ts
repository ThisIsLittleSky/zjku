import './arsenal.css';
import * as THREE from 'three';
import {OrbitControls} from 'three/addons/controls/OrbitControls.js';
import {RoomEnvironment} from 'three/addons/environments/RoomEnvironment.js';
import {CHARACTERS,CHARACTER_IDS,COLLECTION_WEAPONS,isCharacterId,type CharacterId} from './collection';
import {loadGameAssets,loadAsset,assetStatus} from './asset-library';
import {PlayerAvatar} from './player-avatar';
import {buildWeapon,type WeaponModel} from './weapons';
import {WEAPONS,type WeaponId} from './state';
const $=(id:string)=>document.getElementById(id)!;
const host=$('viewer');
const renderer=new THREE.WebGLRenderer({antialias:true,alpha:true,preserveDrawingBuffer:true});renderer.setPixelRatio(Math.min(devicePixelRatio,1.5));renderer.toneMapping=THREE.ACESFilmicToneMapping;renderer.toneMappingExposure=1.15;host.append(renderer.domElement);
const scene=new THREE.Scene(),camera=new THREE.PerspectiveCamera(35,1,.01,100),controls=new OrbitControls(camera,renderer.domElement);controls.enableDamping=true;controls.minDistance=.3;controls.maxDistance=9;controls.maxPolarAngle=Math.PI*.8;
scene.environment=new THREE.PMREMGenerator(renderer).fromScene(new RoomEnvironment(),.04).texture;
scene.environmentIntensity=.65;scene.add(new THREE.HemisphereLight('#d8e8ed','#7c867a',1.1));
const key=new THREE.DirectionalLight('#fff1d5',1.7);key.position.set(-3,5,-4);scene.add(key);
const rim=new THREE.DirectionalLight('#9cbac7',2);rim.position.set(4,2,3);scene.add(rim);
const floor=new THREE.Mesh(new THREE.CylinderGeometry(1.05,1.12,.10,64),new THREE.MeshStandardMaterial({color:'#142022',roughness:.9,metalness:0}));floor.position.y=-.055;scene.add(floor);
const ring=new THREE.Mesh(new THREE.TorusGeometry(1.06,.007,8,96),new THREE.MeshBasicMaterial({color:'#b7c599'}));ring.rotation.x=Math.PI/2;ring.position.y=.002;scene.add(ring);
let avatar:PlayerAvatar|undefined,weapon:WeaponModel|undefined,id='asuka',motion='idle',request=0,time=0;
let ready=false;const errors:string[]=[];
const resize=()=>{renderer.setSize(host.clientWidth,host.clientHeight);camera.aspect=host.clientWidth/host.clientHeight;camera.updateProjectionMatrix();};new ResizeObserver(resize).observe(host);resize();
function reset(){controls.target.set(0,avatar?.model?CHARACTERS[avatar.id].height*.52:.4,0);camera.position.set(avatar?.model?2.1:1.6,avatar?.model?1.4:1.35,avatar?.model?-3.6:2.7);controls.update();}
async function select(next:string){
 const ticket=++request;ready=false;$('status').textContent='正在载入…';
 try{
  await loadGameAssets();const character=isCharacterId(next);
  if(!await loadAsset(character&&next==='soldier'?'soldier-tactical':next))throw new Error('模型文件载入失败');
  if(ticket!==request)return;
  avatar?.dispose();avatar=undefined;
  if(weapon){weapon.root.removeFromParent();weapon.root.traverse(o=>{if(o instanceof THREE.Mesh&&!o.geometry.userData.shared)o.geometry.dispose();});weapon=undefined;}
  if(character){avatar=new PlayerAvatar(next as CharacterId);avatar.setWeapon('katana');scene.add(avatar.root);}
  else{weapon=buildWeapon(next as WeaponId);weapon.hands.forEach(h=>h.removeFromParent());weapon.firstPersonParts?.forEach(h=>h.removeFromParent());weapon.root.rotation.y=Math.PI/2;const b=new THREE.Box3().setFromObject(weapon.root);const scale=1.45/Math.max(...b.getSize(new THREE.Vector3()).toArray());weapon.root.scale.setScalar(scale);weapon.root.position.sub(b.getCenter(new THREE.Vector3()).multiplyScalar(scale));weapon.root.position.y+=.4;scene.add(weapon.root);}
  id=next;time=0;ready=true;reset();
  $('model-name').textContent=character?CHARACTERS[next as CharacterId].name:WEAPONS[next as WeaponId].name;
  $('category').textContent=character?'CHARACTER / 人物':'EQUIPMENT / 装备';
  $('status').textContent=character?CHARACTERS[next as CharacterId].detail:'已接入战役装备 · 数字键切换';
  $('motions').style.display=character?'flex':'none';
  document.querySelectorAll<HTMLButtonElement>('[data-model]').forEach(b=>b.classList.toggle('active',b.dataset.model===next));
 }catch(error){errors.push(String(error));$('status').textContent='载入失败，请重新选择重试。';console.error(error);}
}
for(const [container,ids] of [['characters',CHARACTER_IDS.filter(id=>id!=='soldier')],['weapons',COLLECTION_WEAPONS]] as const){
 for(const entry of ids){const button=document.createElement('button');button.dataset.model=entry;button.textContent=isCharacterId(entry)?CHARACTERS[entry].name:WEAPONS[entry].name;button.onclick=()=>void select(entry);$(container).append(button);}
}
document.querySelectorAll<HTMLButtonElement>('[data-motion]').forEach(button=>button.onclick=()=>{motion=button.dataset.motion!;time=0;document.querySelectorAll('[data-motion]').forEach(b=>b.classList.toggle('active',b===button));if(motion==='attack')($('armed') as HTMLInputElement).checked=true;});
$('reset').onclick=reset;
const clock=new THREE.Clock();renderer.setAnimationLoop(()=>{
 const dt=Math.min(clock.getDelta(),.05);time+=dt;
 avatar?.update(dt,{speed:motion==='walk'?2:motion==='run'?6:0,crouch:motion==='crouch',aim:false,airborne:false,attack:motion==='attack'?(time%1):0,reload:0,armed:($('armed') as HTMLInputElement).checked,time});controls.update();renderer.render(scene,camera);
});
if(import.meta.env.DEV)Object.assign(window,{__collection:{select,scene,camera,renderer,controls,state:()=>({id,ready,motion,errors,assetStatus,avatar:!!avatar,bones:avatar?.root.getObjectsByProperty('type','Bone').length}),avatar:()=>avatar,weapon:()=>weapon,motion:(value:string)=>{motion=value;},reset}});
void select(new URLSearchParams(location.search).get('model')??'asuka');
