import {ARMS,isGun,type Action,type BagSlot} from './rules.ts';

/** Replay only the actions that can change how the next click should be handled. */
export function pendingGunInput(bag:(BagSlot|null)[],hand:number,queue:ReadonlyArray<{action:Action}>){
  let changedHand=false,changedInventory=false,reload=false;
  const triggerSlots=new Set<number>();
  for(const {action} of queue){
    if(action.type==='loot'||action.type==='motto')changedInventory=true;
    if(action.type==='equip'&&bag[action.slot]&&action.slot!==hand){
      hand=action.slot;
      changedHand=true;
      reload=false;
    }
    if(action.type==='reload'&&(action.slot===undefined||action.slot===hand))reload=true;
    if(action.type==='trigger'&&(action.slot===undefined||action.slot===hand))triggerSlots.add(hand);
  }
  return {hand,changedHand,changedInventory,reload,trigger:triggerSlots.has(hand)};
}

export function reloadHint(input:ReturnType<typeof pendingGunInput>,slot:BagSlot|null,clip:number,reloading:boolean){
  if(input.reload||(!input.changedHand&&!input.changedInventory&&reloading))return '正在换弹';
  if(input.changedInventory)return '';
  if(slot?.kind!=='weapon'||!isGun(slot.id))return '当前没有可换弹的枪';
  if(slot.reserve<=0)return '没有备弹';
  // A queued shot can open space even when the latest snapshot still shows a full magazine.
  if(clip>=ARMS[slot.id].capacity&&!input.trigger)return '弹匣已满';
  return '';
}
