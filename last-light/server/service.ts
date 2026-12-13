import {execFile} from 'node:child_process';
import {randomBytes,randomInt} from 'node:crypto';
import {fileURLToPath} from 'node:url';
import type {IncomingMessage,ServerResponse} from 'node:http';
import {promisify} from 'node:util';
import R from '@dimforge/rapier3d-compat';
import {ACTION_STALE_MS,IDLE,type Action,type Input} from '../src/royale/rules.ts';
import {Room} from './room.ts';

let loading:Promise<Uint8Array>|undefined;
export function campusSnapshot(){
  loading??=(async()=>{
    await R.init();
    const script=fileURLToPath(new URL('../tools/royale-snapshot.ts',import.meta.url));
    const {stdout}=await promisify(execFile)(process.execPath,['--experimental-strip-types',script],
      {encoding:'buffer',maxBuffer:32*1024*1024,windowsHide:true,timeout:60_000});
    return stdout;
  })().catch(error=>{loading=undefined;throw error;});
  return loading;
}
function safeInput(input:Partial<Input>|undefined):Input{
  const number=(v:unknown,max:number)=>typeof v==='number'&&Number.isFinite(v)?Math.max(-max,Math.min(v,max)):0;
  if(!input)return {...IDLE};
  return {forward:number(input.forward,1),side:number(input.side,1),yaw:number(input.yaw,Math.PI*2),
    pitch:number(input.pitch,1.52),sprint:input.sprint===true,fire:input.fire===true,aim:input.aim===true};
}
const alphabet='ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
export function createService(){
  const rooms=new Map<string,Room>();
  const sessions=new Map<string,{room:Room;id:number}>();
  const timer=setInterval(()=>{
    const now=Date.now();
    for(const [code,r] of rooms){
      r.tick(now);
      if(!r.players.size){r.dispose();rooms.delete(code);}
    }
    for(const [token,s] of sessions)if(!s.room.players.has(s.id))sessions.delete(token);
  },50);
  timer.unref();
  async function handle(req:IncomingMessage,res:ServerResponse,next:()=>void){
    const url=req.url?.split('?')[0];
    if(!url?.startsWith('/api/royale/'))return next();
    const reply=(status:number,value:unknown)=>{
      res.writeHead(status,{'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store'});
      res.end(JSON.stringify(value));
    };
    if(req.method!=='POST'||!req.headers['content-type']?.startsWith('application/json'))return reply(400,{error:'请求格式无效'});
    try{
      if(req.headers.origin&&new URL(req.headers.origin).host!==req.headers.host)return reply(403,{error:'请求来源无效'});
      let length=0;const chunks:Buffer[]=[];
      for await(const chunk of req){length+=chunk.length;if(length>8192)return reply(413,{error:'请求过大'});chunks.push(chunk);}
      const data=JSON.parse(Buffer.concat(chunks).toString());
      if(!data||typeof data!=='object')return reply(400,{error:'请求无效'});
      if(url==='/api/royale/create'||url==='/api/royale/join'){
        const name=typeof data.name==='string'?data.name.trim().slice(0,12):'';
        if(!name)return reply(400,{error:'请输入玩家名'});
        let room:Room|undefined;
        if(url.endsWith('/create')){
          const snapshot=await campusSnapshot();
          if(rooms.size>=16)return reply(409,{error:'服务房间已满'});
          let code:string;
          do{code=Array.from({length:6},()=>alphabet[randomInt(alphabet.length)]).join('');}while(rooms.has(code));
          room=new Room(code,snapshot,Date.now());rooms.set(code,room);
        }else room=rooms.get(String(data.code).trim().toUpperCase());
        if(!room)return reply(404,{error:'没有找到这个房间'});
        const id=room.join(name,Date.now()),token=randomBytes(24).toString('hex');
        sessions.set(token,{room,id});return reply(200,{token,view:room.view(id,Date.now())});
      }
      const token=req.headers.authorization?.replace(/^Bearer /,'')??'';
      const session=sessions.get(token);
      if(!session||!session.room.players.has(session.id))return reply(401,{error:'连接已过期，请重新进入房间'});
      const {room,id}=session;
      if(url==='/api/royale/leave'){room.leave(id);sessions.delete(token);return reply(200,{});}
      if(url!=='/api/royale/sync')return reply(404,{error:'未知操作'});
      const p=room.players.get(id)!,now=Date.now();p.seen=now;p.input=safeInput(data.input);
      if(Array.isArray(data.actions)){
        for(const item of data.actions.slice(0,16)){
          if(!item||item.seq!==p.ack+1||!item.action||typeof item.action.type!=='string')continue;
          p.ack=item.seq;
          const action=item.action as Action;
          const clientAt=typeof item.clientAt==='number'&&Number.isFinite(item.clientAt)?item.clientAt:now;
          if((action.type==='trigger'||action.type==='stationShot'||action.type==='mount'||action.type==='jump')&&now-clientAt>ACTION_STALE_MS)continue;
          room.act(id,action,now,item.seq);
        }
      }
      const afterShot=Number.isSafeInteger(data.afterShot)?data.afterShot:0;
      return reply(200,room.view(id,now,afterShot));
    }catch(error){return reply(400,{error:error instanceof SyntaxError?'请求格式无效':error instanceof Error?error.message:'房间请求失败'});}
  }
  return {handle,close(){clearInterval(timer);for(const room of rooms.values())room.dispose();rooms.clear();sessions.clear();}};
}
