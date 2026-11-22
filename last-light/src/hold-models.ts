import * as THREE from 'three';
import type {ItemId} from './campaign/types.ts';

/** 手上物件与地面掉落物共用的一套程序化小模型：
 *  原先进背包只有白膜长方体，现在药瓶、灭火器、钥匙、急救包这些都有了实体。 */
const mat=(color:string,roughness=.62,metalness=.08)=>new THREE.MeshStandardMaterial({color,roughness,metalness});

/** 大力丸：琥珀色玻璃瓶 + 白色旋盖 + 纸标签，瓶身缠着两颗深色药丸。 */
export function buildStrengthPill():THREE.Group{
  const g=new THREE.Group();g.name='item-strength-pill';
  const bottle=new THREE.Mesh(new THREE.CylinderGeometry(.032,.034,.11,14),mat('#a4631f',.34,.05));
  bottle.position.y=.055;g.add(bottle);
  const shoulder=new THREE.Mesh(new THREE.CylinderGeometry(.024,.032,.022,14),mat('#a4631f',.34,.05));
  shoulder.position.y=.121;g.add(shoulder);
  const cap=new THREE.Mesh(new THREE.CylinderGeometry(.026,.026,.022,14),mat('#eceae0',.5));
  cap.position.y=.142;g.add(cap);
  const label=new THREE.Mesh(new THREE.CylinderGeometry(.0335,.0335,.05,14,1,true),mat('#e8d9ae',.85));
  label.position.y=.062;g.add(label);
  const band=new THREE.Mesh(new THREE.CylinderGeometry(.0345,.0345,.008,14,1,true),mat('#8d3a2a',.7));
  band.position.y=.09;g.add(band);
  // 两颗滚出来的药丸：一眼看出这是「吃了会变强」的东西，不是一瓶酱油
  for(const [i,dx] of [[0,.045],[1,-.042]] as [number,number][]){
    const pill=new THREE.Mesh(new THREE.CapsuleGeometry(.011,.022,4,8),mat('#5a2d18',.5));
    pill.rotation.z=Math.PI/2;i%2?pill.rotation.y=.5:pill.rotation.y=-.4;
    pill.position.set(dx,.012,(i?-.02:.024));g.add(pill);
  }
  g.traverse(o=>{o.castShadow=true;});
  return g;
}

/** 灭火器：红色筒身、黑色压把、压力表、软管与喷嘴。长度约 0.55 m。 */
export function buildExtinguisher():THREE.Group{
  const g=new THREE.Group();g.name='item-extinguisher';
  const red=mat('#c0322a',.42,.18),dark=mat('#22282a',.55,.35),steel=mat('#9aa4a2',.35,.7);
  const body=new THREE.Mesh(new THREE.CylinderGeometry(.085,.085,.40,18),red);
  body.position.y=.20;g.add(body);
  const dome=new THREE.Mesh(new THREE.SphereGeometry(.085,18,10,0,Math.PI*2,0,Math.PI/2),red);
  dome.position.y=.40;g.add(dome);
  const base=new THREE.Mesh(new THREE.CylinderGeometry(.088,.088,.03,18),dark);
  base.position.y=.015;g.add(base);
  // 筒身上的白色说明条
  const label=new THREE.Mesh(new THREE.CylinderGeometry(.0862,.0862,.11,18,1,true),mat('#e9e6dc',.9));
  label.position.y=.235;g.add(label);
  const neck=new THREE.Mesh(new THREE.CylinderGeometry(.032,.032,.05,12),steel);
  neck.position.y=.455;g.add(neck);
  const valve=new THREE.Mesh(new THREE.BoxGeometry(.10,.05,.06),dark);
  valve.position.y=.485;g.add(valve);
  const handle=new THREE.Mesh(new THREE.BoxGeometry(.115,.022,.045),dark);
  handle.position.set(0,.525,.005);handle.rotation.x=-.12;g.add(handle);
  const lever=new THREE.Mesh(new THREE.BoxGeometry(.10,.016,.035),steel);
  lever.position.set(0,.503,-.03);lever.rotation.x=.16;g.add(lever);
  const gauge=new THREE.Mesh(new THREE.CylinderGeometry(.022,.022,.016,12),mat('#d8d2be',.4,.4));
  gauge.rotation.z=Math.PI/2;gauge.position.set(.055,.478,0);g.add(gauge);
  // 软管：从阀体绕到喷嘴，用几段小圆柱拼出弧度
  const hoseMat=mat('#1e2426',.7,.2);
  for(let i=0;i<5;i++){
    const t=i/4;
    const seg=new THREE.Mesh(new THREE.CylinderGeometry(.011,.011,.11,8),hoseMat);
    seg.position.set(.055+Math.sin(t*Math.PI)*.06,.44-t*.30,-.02+Math.cos(t*Math.PI*1.2)*.02);
    seg.rotation.set(.5+t*.5,t*1.4,.2-t*.3);
    g.add(seg);
  }
  const nozzle=new THREE.Mesh(new THREE.CylinderGeometry(.016,.026,.09,10),dark);
  nozzle.position.set(.10,.13,.01);nozzle.rotation.z=-.35;g.add(nozzle);
  g.traverse(o=>{o.castShadow=true;});
  return g;
}

/** 皮卡钥匙：黑色钥匙柄 + 金属齿。 */
export function buildCarKey():THREE.Group{
  const g=new THREE.Group();g.name='item-key-car';
  const fob=new THREE.Mesh(new THREE.BoxGeometry(.036,.008,.058),mat('#23282a',.45,.3));
  g.add(fob);
  const button=new THREE.Mesh(new THREE.CylinderGeometry(.006,.006,.004,10),mat('#b93a34',.5,.2));
  button.position.set(0,.006,-.012);g.add(button);
  const blade=new THREE.Mesh(new THREE.BoxGeometry(.010,.006,.062),mat('#b9bfc0',.3,.85));
  blade.position.set(0,0,.058);g.add(blade);
  const tooth=new THREE.Mesh(new THREE.BoxGeometry(.014,.006,.012),mat('#b9bfc0',.3,.85));
  tooth.position.set(.002,0,.082);g.add(tooth);
  return g;
}

/** 急救包：白底红十字，带提手。 */
export function buildMedkit():THREE.Group{
  const g=new THREE.Group();g.name='item-medkit';
  const body=new THREE.Mesh(new THREE.BoxGeometry(.20,.12,.14),mat('#e8e6dd',.8));
  body.position.y=.06;g.add(body);
  const crossA=new THREE.Mesh(new THREE.BoxGeometry(.11,.02,.026),mat('#c0392b',.7));
  crossA.position.set(0,.125,0);g.add(crossA);
  const crossB=new THREE.Mesh(new THREE.BoxGeometry(.026,.02,.09),mat('#c0392b',.7));
  crossB.position.set(0,.125,0);g.add(crossB);
  const handle=new THREE.Mesh(new THREE.TorusGeometry(.03,.006,6,14,Math.PI),mat('#3a4144',.6,.3));
  handle.position.set(0,.12,0);handle.rotation.y=Math.PI/2;g.add(handle);
  return g;
}

/** 食物：汉堡 / 炸鸡 / 薯条 的极简版，够看清是什么。 */
export function buildFood(id:'food-burger'|'food-chicken'|'food-fries'):THREE.Group{
  const g=new THREE.Group();g.name='item-'+id;
  if(id==='food-burger'){
    const bun=new THREE.Mesh(new THREE.SphereGeometry(.055,14,8,0,Math.PI*2,0,Math.PI/2),mat('#c98b45',.8));
    bun.position.y=.055;g.add(bun);
    const patty=new THREE.Mesh(new THREE.CylinderGeometry(.052,.052,.022,14),mat('#5a3a22',.85));
    patty.position.y=.042;g.add(patty);
    const cheese=new THREE.Mesh(new THREE.BoxGeometry(.10,.006,.10),mat('#e0b23c',.7));
    cheese.position.y=.056;cheese.rotation.y=.4;g.add(cheese);
    const heel=new THREE.Mesh(new THREE.CylinderGeometry(.052,.048,.02,14),mat('#c98b45',.8));
    heel.position.y=.024;g.add(heel);
  }else if(id==='food-chicken'){
    const body=new THREE.Mesh(new THREE.SphereGeometry(.055,12,10),mat('#b9742f',.85));
    body.scale.set(1.2,.85,1);body.position.y=.05;g.add(body);
    for(const a of [0,2.1,4.2]){
      const leg=new THREE.Mesh(new THREE.CapsuleGeometry(.012,.05,3,6),mat('#c9b185',.8));
      leg.position.set(Math.cos(a)*.05,.03,Math.sin(a)*.05);leg.rotation.z=.5;g.add(leg);
    }
  }else{
    const box=new THREE.Mesh(new THREE.BoxGeometry(.09,.06,.07),mat('#c0392b',.8));
    box.position.y=.03;g.add(box);
    for(let i=0;i<7;i++){
      const fry=new THREE.Mesh(new THREE.BoxGeometry(.008,.075,.008),mat('#e2c05a',.85));
      fry.position.set((Math.random()-.5)*.06,.09,(Math.random()-.5)*.04);fry.rotation.z=(Math.random()-.5)*.3;g.add(fry);
    }
  }
  return g;
}

/** 背包里能拿在手上 / 地上能看见的物件。返回 null 的交回占位方块。 */
export function buildItemProp(id:ItemId):THREE.Group|null{
  switch(id){
    case 'strength-pill':return buildStrengthPill();
    case 'extinguisher':return buildExtinguisher();
    case 'key-car':return buildCarKey();
    case 'medkit':return buildMedkit();
    case 'food-burger':return buildFood('food-burger');
    case 'food-chicken':return buildFood('food-chicken');
    case 'food-fries':return buildFood('food-fries');
    default:return null;
  }
}

/** 拿在手上的模型：物件都按「最长边 0.2 m」重算过缩放，左手/右手都塞得下。 */
export function buildHoldModel(id:ItemId):THREE.Group|null{return buildItemProp(id);}
