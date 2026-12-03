import type { GameCommand, GameEvent } from './engine.js';
import type { GameState } from './state.js';
import type { PlayerId, Money, Timestamp } from './types.js';
import { fail, ok, revisionGuard, type CommandRegistry } from './registry.js';
import { CLASSIC_40 } from './board.js';
import { creditBalance } from './money.js';
import { after } from './deadlines.js';
import { landOn } from './special-cells.js';
import { closeTurn } from './turns.js';
import { rentQuotes } from './rent.js';

const record = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);
const blocked = (s: GameState) => s.auction !== null || s.purchase !== null || s.rent !== null || s.charge != null;
const action = (actorId: PlayerId, name: string, details: unknown): GameEvent => ({type:'DebugActionApplied',payload:{actorId,action:name,details}});
const actorId = (c:GameCommand) => (c.actor as {readonly kind:'player';readonly id:PlayerId}).id;
export type DebugEvent = GameEvent<{readonly actorId:PlayerId;readonly action:string;readonly details:unknown},'DebugActionApplied'> | GameEvent<{readonly kind:'dice'|'casino'|'chance';readonly value:unknown},'DebugOverrideUsed'>;
export type DebugPauseEnded = GameEvent<{readonly reason:'purchase'|'auction'},'DebugPauseEnded'>;
const invalid = (name: string, reason?: string) => fail('INVALID_PAYLOAD',reason ?? `${name} has malformed payload`);

function debugRegistry(names: readonly string[], handle: (s: GameState, c: GameCommand, now: Timestamp) => ReturnType<typeof ok> | ReturnType<typeof fail>): CommandRegistry {
  return Object.fromEntries(names.map(type => [type, {
    guard: revisionGuard, allowedActors:['player'] as const, allowedPhases:['playing'] as const,
    handle(state:GameState, command:GameCommand, context) {
      // Shared envelope checks run in createEngine. Debug isolation intentionally precedes payload validation.
      if (state.debug === null) return fail('NOT_DEBUG_ROOM','Debug commands require a debug game');
      if (command.actor.kind !== 'player') return fail('ACTOR_NOT_ALLOWED','Player actor required');
      if (state.eliminated.includes(command.actor.id)) return fail('PLAYER_ELIMINATED','Eliminated player cannot issue debug commands');
      return handle(state,command,context.now);
    },
  }])) as CommandRegistry;
}

const setters = debugRegistry(['DebugSetDice','DebugSetCasino','DebugSetChance','DebugPause','DebugResume'],(s,c,now)=>{
  const p=c.payload;
  if(c.type==='DebugSetDice'){
    if(!record(p)||!Number.isInteger(p.d1)||!Number.isInteger(p.d2)||Number(p.d1)<1||Number(p.d1)>6||Number(p.d2)<1||Number(p.d2)>6)return invalid(c.type);
    const value=[Number(p.d1),Number(p.d2)] as const;
      return ok({...s,debug:{...s.debug!,diceOverride:value}},[action(actorId(c),c.type,p)]);
  }
  if(c.type==='DebugSetCasino'){
    if(!record(p)||!['win','loss'].includes(String(p.result)))return invalid(c.type);
    return ok({...s,debug:{...s.debug!,casinoOverride:p.result as 'win'|'loss'}},[action(actorId(c),c.type,p)]);
  }
  if(c.type==='DebugSetChance'){
    if(!record(p)||!['gain-5','loss-5','gain-10','loss-10'].includes(String(p.card)))return invalid(c.type);
    return ok({...s,debug:{...s.debug!,chanceOverride:p.card as NonNullable<GameState['debug']>['chanceOverride']}},[action(actorId(c),c.type,p)]);
  }
  if(p!==null)return invalid(c.type);
  if(c.type==='DebugPause'){
    if(s.auction||s.purchase)return fail('TIMER_NOT_PAUSABLE','Auction and purchase timers cannot be paused');
    if(s.debug!.pausedRemainingMs!==null)return fail('TIMER_ALREADY_PAUSED','Turn already paused');
    const remaining=Math.max(0,s.turn!.deadline-now);
    return ok({...s,debug:{...s.debug!,pausedRemainingMs:remaining}},[action(actorId(c),c.type,null)]);
  }
  if(s.debug!.pausedRemainingMs===null)return fail('TIMER_NOT_PAUSED','Turn is not paused');
  const deadline=after(now,s.debug!.pausedRemainingMs);
  return ok({...s,turn:{...s.turn!,deadline},debug:{...s.debug!,pausedRemainingMs:null}},[action(actorId(c),c.type,null)]);
});

const actions = debugRegistry(['DebugMoveToken','DebugAdjustMoney','DebugGiveAsset','DebugSetHouses'],(s,c,now)=>{
  const p=c.payload;
  if(!record(p))return invalid(c.type);
  if(c.type==='DebugMoveToken'&&(!Number.isInteger(p.cell)||Number(p.cell)<0||Number(p.cell)>=CLASSIC_40.size))return invalid(c.type);
  if(c.type==='DebugMoveToken'&&p.diceSum!==undefined&&(!Number.isInteger(p.diceSum)||Number(p.diceSum)<2||Number(p.diceSum)>12))return invalid(c.type,'diceSum must be an integer from 2 through 12');
  if(c.type==='DebugAdjustMoney'&&(typeof p.playerId!=='string'||!Number.isSafeInteger(p.delta)||Number(p.delta)%10!==0))return invalid(c.type);
  if(c.type==='DebugGiveAsset'&&(typeof p.assetId!=='string'||typeof p.playerId!=='string'))return invalid(c.type);
  if(c.type==='DebugSetHouses'&&(!Number.isInteger(p.count)||Number(p.count)<0||Number(p.count)>4||typeof p.assetId!=='string'))return invalid(c.type);
  if(blocked(s))return fail('DEBUG_BLOCKED_PENDING_DECISION','A purchase, auction or payment decision is open');
  if(c.type==='DebugMoveToken'){
    if(c.actor.kind!=='player'||c.actor.id!==s.turn!.playerId)return fail('NOT_ACTIVE_PLAYER','Only the current player may move');
    if(s.turn!.rolled)return fail('ALREADY_ROLLED','Turn has already rolled');
    if(Object.hasOwn(s.jail,c.actor.id))return fail('IN_JAIL','A jailed player cannot be moved');
    const playerId=c.actor.id, cell=CLASSIC_40.cells[Number(p.cell)]!, boardCell=s.board!.cells[Number(p.cell)]!;
    if(cell.kind==='energy'&&boardCell.asset){
      const ownerId=s.owners[boardCell.asset.assetId];
      const quote=rentQuotes(s)[boardCell.asset.assetId];
      const energyRentDue=ownerId!==undefined&&ownerId!==playerId&&!s.eliminated.includes(ownerId)&&!s.mortgages[boardCell.asset.assetId]&&quote?.kind==='energy'&&quote.holdings>0;
      if(energyRentDue&&p.diceSum===undefined)return invalid(c.type,'Energy rent requires diceSum (2 through 12)');
    }
    const direct={...s,positions:{...s.positions,[playerId]:Number(p.cell)},turn:{...s.turn!,rolled:true,doublesStreak:0,pendingBonus:false}};
    const landed=landOn(direct,playerId,cell.kind==='energy'?Number(p.diceSum??0):0);
    if('closed' in landed&&landed.closed){const closed=closeTurn(landed.state,'sent-to-jail',now);return ok(closed.state,[action(playerId,c.type,p),...landed.events,...closed.events]);}
    return ok(landed.state,[action(playerId,c.type,p),...landed.events]);
  }
  if(c.type==='DebugAdjustMoney'){
    const id=p.playerId as PlayerId;
    if(!s.players.some(x=>x.id===id))return fail('PLAYER_NOT_FOUND','Player not found');
    if(s.eliminated.includes(id))return fail('PLAYER_ELIMINATED','Player eliminated');
    const balance=s.balances[id]!+Number(p.delta);
    if(!Number.isSafeInteger(balance))return invalid(c.type);
    if(balance<0)return fail('INSUFFICIENT_FUNDS','Balance cannot be negative');
    const balances={...s.balances,[id]:balance as Money};
    const event:GameEvent={type:'BalanceChanged',payload:{playerId:id,delta:Number(p.delta) as Money,balance:balance as Money,reason:'debug-adjustment'}};
    return ok({...s,balances},[action(actorId(c),c.type,p),event]);
  }
  if(c.type==='DebugGiveAsset'){
    const id=p.assetId as string, recipient=p.playerId as PlayerId;
    if(!s.players.some(x=>x.id===recipient))return fail('PLAYER_NOT_FOUND','Player not found');
    if(s.eliminated.includes(recipient))return fail('PLAYER_ELIMINATED','Player eliminated');
    const asset=s.board!.cells.find(cell=>cell.asset?.assetId===id)?.asset;
    if(!asset)return fail('NOT_AN_ASSET','Asset not found');
    const group=s.board!.cells.flatMap(cell=>cell.kind==='monopoly'&&cell.asset?.groupId===asset.groupId?[cell.asset.assetId]:[]);
    if(group.some(assetId=>(s.houses[assetId]??0)>0))return fail('GROUP_HAS_HOUSES','Asset group has houses');
    if(s.owners[id]===recipient)return fail('ALREADY_OWNER','Player already owns asset');
    const owners={...s.owners,[id]:recipient};
    const mortgage=s.mortgages[id];
    const mortgages=mortgage?{...s.mortgages,[id]:{...mortgage,lockedTurnId:null}}:s.mortgages;
    return ok({...s,owners,mortgages},[action(actorId(c),c.type,p)]);
  }
  const assetId=p.assetId as string;
  const asset=s.board!.cells.find(cell=>cell.asset?.assetId===assetId)?.asset;
  const assetCell=s.board!.cells.find(cell=>cell.asset?.assetId===assetId);
  if(!asset||assetCell?.kind!=='monopoly')return fail('NOT_A_BUILDABLE_ASSET','Asset is not buildable');
  const group=s.board!.cells.flatMap(cell=>cell.kind==='monopoly'&&cell.asset?.groupId===asset.groupId?[cell.asset.assetId]:[]);
  const owners=new Set(group.map(id=>s.owners[id]));
  if(owners.size!==1||owners.has(undefined))return fail('GROUP_INCOMPLETE','Whole group must be owned');
  if(s.mortgages[assetId])return fail('GROUP_MORTGAGED','Asset is mortgaged');
  const count=Number(p.count);
  const resultingCounts=group.map(id=>id===assetId?count:s.houses[id]??0);
  if(Math.max(...resultingCounts)-Math.min(...resultingCounts)>1)return fail('UNEVEN_BUILD','House count violates even building');
  const houses={...s.houses};
  if(count===0)delete houses[assetId];
  else houses[assetId]=count;
  return ok({...s,houses},[action(actorId(c),c.type,p)]);
});

export const debugCommands:CommandRegistry={...setters,...actions};
export const debugTurnDuration = (state:GameState):number => state.debug?.turnDurationMs ?? 45000;
