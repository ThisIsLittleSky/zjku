import * as THREE from 'three';
import type {Campus} from './world.ts';

/**
 * 行政办公楼一层中庭的室内地面。
 *
 * 这块地面原来由 world.ts 的 LAWNS 里一条草坪 `[55,104,40,23]` 铺出来，走进去是
 * 草地/土的观感。现在换成 ambientCG Tiles141（CC0）的瓷砖 PBR 三件套：
 * 偏米白的小方砖，砖缝在 color / normal / rough 三张图里都有。
 *
 * 贴图：public/textures/tiles141/{color,normal,rough}.webp（512 × 512）。
 * Tiles141 的图集本身是 6 × 6 块砖，所以「一块砖 0.8 m」对应一个贴图循环 4.8 m，
 * repeat = 地面尺寸 / 4.8。做成 45 × 27 m 的中庭 = 9.375 × 5.625 个循环。
 */
export const ADMIN_FLOOR = {
  /** 中庭净空：外圈 12 m 厚的楼体围出来的内部区域（x 32.5..77.5 / z 89.5..116.5）。 */
  x0: 32.5, x1: 77.5, z0: 89.5, z1: 116.5,
  /** 南门洞内侧的门厅：门洞 6 m 宽，南端接四级下行台阶（最低一级面 0.3 m）。 */
  gateX0: 52.05, gateX1: 57.95, gateZ0: 116.5, gateZ1: 126.15,
  /** 面层高度沿用原草坪顶面 0.27 m：门厅台阶、刀战落点、拾取物都不用改。 */
  top: 0.27, thickness: 0.12,
} as const;

const TILE_DIR = 'textures/tiles141/';
/** Tiles141 每张贴图里是 6 × 6 块砖。 */
const ATLAS_TILES = 6;
/** 单块砖边长（米）。 */
const TILE_METRES = 0.8;
/** 一个贴图循环覆盖的地面尺寸。 */
const ATLAS_METRES = ATLAS_TILES * TILE_METRES;

interface TileTextures {color:THREE.Texture;normal:THREE.Texture;rough:THREE.Texture}

let pending:Promise<TileTextures|null>|undefined;

/**
 * 取 renderer 的纹理各向异性上限。world.build() 跑的时候 main.ts 已经把
 * `#world` 画布建好了，这里复用同一份 WebGL 上下文问 EXT_texture_filter_anisotropic，
 * 拿不到就退回 8（项目里手写贴图常用的档位）。
 */
function maxAnisotropy(){
  try{
    const canvas=document.querySelector<HTMLCanvasElement>('#world');
    const gl=canvas?.getContext('webgl2')??canvas?.getContext('webgl');
    const ext=gl?.getExtension('EXT_texture_filter_anisotropic');
    const limit=ext&&gl?Number(gl.getParameter(ext.MAX_TEXTURE_MAX_ANISOTROPY_EXT)):0;
    return limit>0?Math.min(limit,16):8;
  }catch{return 8;}
}

function loadTile(file:string,srgb:boolean,anisotropy:number){
  return new Promise<THREE.Texture>((resolve,reject)=>{
    new THREE.TextureLoader().load(
      `${import.meta.env.BASE_URL}${TILE_DIR}${file}`,
      texture=>{
        texture.wrapS=texture.wrapT=THREE.RepeatWrapping;
        // 只有颜色图是 sRGB；法线/粗糙度是数据图，保持线性。
        texture.colorSpace=srgb?THREE.SRGBColorSpace:THREE.NoColorSpace;
        texture.anisotropy=anisotropy;
        texture.name=`tiles141-${file.slice(0,file.indexOf('.'))}`;
        resolve(texture);
      },
      undefined,
      reject,
    );
  });
}

/** 三张图只载一次，之后每个地块 clone 一份改 repeat。 */
function tiles(){
  return pending??=Promise.all([
    loadTile('color.webp',true,maxAnisotropy()),
    loadTile('normal.webp',false,maxAnisotropy()),
    loadTile('rough.webp',false,maxAnisotropy()),
  ]).then(([color,normal,rough])=>({color,normal,rough})).catch(error=>{
    console.warn('行政楼瓷砖贴图载入失败，退回素色地面。',error);
    return null;
  });
}

function tileMaterial(base:TileTextures,cx:number,cz:number,w:number,d:number){
  // BoxGeometry 顶面的 uv：u = (x−cx)/w + 0.5，v = (cz−z)/d + 0.5，乘上 repeat 后
  // u_tex = (x−cx)/4.8 + 0.5·w/4.8 + offset.x，v 同理。门厅比中庭窄短，这个 0.5·w/4.8
  // 项不一样，所以要连它一起补：把两块地面都对齐到「中庭的 uv 原点」，
  // 砖缝才能在 z = 116.5 的门槛处接上，不会错半块。
  const courtW=ADMIN_FLOOR.x1-ADMIN_FLOOR.x0, courtD=ADMIN_FLOOR.z1-ADMIN_FLOOR.z0;
  const refX=(ADMIN_FLOOR.x0+ADMIN_FLOOR.x1)/2, refZ=(ADMIN_FLOOR.z0+ADMIN_FLOOR.z1)/2;
  const offsetX=((refX-cx)+0.5*(courtW-w))/ATLAS_METRES;
  const offsetY=((refZ-cz)+0.5*(courtD-d))/ATLAS_METRES;
  const map=base.color.clone();
  map.repeat.set(w/ATLAS_METRES,d/ATLAS_METRES);
  map.offset.set(offsetX,offsetY);
  const normalMap=base.normal.clone();
  normalMap.repeat.copy(map.repeat);
  normalMap.offset.copy(map.offset);
  const roughnessMap=base.rough.clone();
  roughnessMap.repeat.copy(map.repeat);
  roughnessMap.offset.copy(map.offset);
  // roughness 交给粗糙度图（材质乘 1），metalness 保持 0：釉面砖只该有微弱高光。
  const material=new THREE.MeshStandardMaterial({map,normalMap,roughnessMap,color:'#f7f4ec',roughness:1,metalness:0});
  material.name='administration-tiles141';
  // 脚步、弹着反馈按石材走，别在大理石上踩出草地声。
  material.userData.surface='stone';
  return material;
}

/**
 * 铺中庭 + 门厅两块瓷砖地面。异步：等三张贴图真正解码完再建网格，
 * 这样加载画面结束时地面上已经有砖，不会先闪一帧素色。
 */
export async function buildAdministrationFloor(c:Campus){
  const base=await tiles();
  const slab=(x0:number,x1:number,z0:number,z1:number,name:string)=>{
    const w=x1-x0,d=z1-z0;
    const material=base?tileMaterial(base,(x0+x1)/2,(z0+z1)/2,w,d):new THREE.MeshStandardMaterial({color:'#cbc5b7',roughness:.85});
    if(!base)material.name='administration-tiles141-fallback';
    const mesh=c.box((x0+x1)/2,ADMIN_FLOOR.top-ADMIN_FLOOR.thickness/2,(z0+z1)/2,w,ADMIN_FLOOR.thickness,d,material,false,false);
    mesh.name=name;
    // 瓷砖面比室外地面（−0.05）高 0.32 m：补一块静态碰撞体，人站上去才踩在砖面上，
    // 不会半截陷进地板（角色控制器 autostep 0.6 m，跨这一步没障碍）。
    c.collider((x0+x1)/2,ADMIN_FLOOR.top-.34,(z0+z1)/2,w,.68,d);
    return mesh;
  };
  slab(ADMIN_FLOOR.x0,ADMIN_FLOOR.x1,ADMIN_FLOOR.z0,ADMIN_FLOOR.z1,'administration-courtyard-tiles');
  slab(ADMIN_FLOOR.gateX0,ADMIN_FLOOR.gateX1,ADMIN_FLOOR.gateZ0,ADMIN_FLOOR.gateZ1,'administration-gate-tiles');
}
