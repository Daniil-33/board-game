import {describe,it,expect} from 'vitest';
import {Game,playingGame,types} from './helpers/game.js';
import {cmd,player,ctx,pid} from './helpers/fixtures.js';
import {pendingDeadlines} from '../deadlines.js';
import {absorbEntropy} from '../rng.js';
import {DEFAULT_ENTROPY} from './helpers/fixtures.js';
import {replay} from '../session.js';
import {gameEngine} from '../rules.js';
import {projectState} from '../projection.js';
import {projectEvents} from '../projection.js';
import {rentFor} from '../rent.js';
import {lapReward} from '../money.js';
import type {Money} from '../types.js';
import type {GameCommand} from '../engine.js';

const debugCmd=(g:ReturnType<typeof playingGame>,type:string,payload:unknown,actor='a'):GameCommand=>cmd(type,payload,{actor:player(actor),rev:g.state.revision});
const debug=(g:ReturnType<typeof playingGame>,type:string,payload:unknown,actor='a')=>g.submit(debugCmd(g,type,payload,actor));
const direct=(g:ReturnType<typeof playingGame>,type:string,payload:unknown,state=g.state,actor='a')=>gameEngine.execute(state,cmd(type,payload,{actor:player(actor),rev:state.revision}),ctx(g.now,DEFAULT_ENTROPY));

describe('debug core',()=>{
  it('checks NOT_DEBUG_ROOM before malformed payload after the shared envelope',()=>{
    const g=playingGame(['a','b']);
    const r=debug(g,'DebugSetDice',{d1:'bad'},'a');
    expect(r.kind).toBe('rejected');
    if(r.kind==='rejected')expect(r.error.code).toBe('NOT_DEBUG_ROOM');
  });

  it('clears a pause when the current turn closes and starts the next turn unpaused',()=>{
    const g=playingGame(['a','b'],42,{startingCapital:null,turnDurationMs:120000});
    const move=debug(g,'DebugMoveToken',{cell:0});
    expect(move.kind).toBe('accepted');
    const pause=debug(g,'DebugPause',null,'a');
    expect(pause.kind).toBe('accepted');
    expect(pendingDeadlines(g.state)).toHaveLength(0);
    const closed=g.submit(g.endTurnCmd(),{at:g.now+100});
    expect(closed.kind).toBe('accepted');
    expect(g.state.turn?.playerId).toBe('b');
    expect(g.state.debug?.pausedRemainingMs).toBeNull();
    expect(g.state.turn?.deadline).toBe(g.now+120000);
    expect(pendingDeadlines(g.state)).toHaveLength(1);
  });

  it('rejects giving an asset to its current owner without state or events',()=>{
    const g=playingGame(['a','b'],42,{startingCapital:null,turnDurationMs:45000});
    const asset=g.state.board!.cells.find(c=>c.asset)?.asset!;
    const given=debug(g,'DebugGiveAsset',{assetId:asset.assetId,playerId:'a'});
    expect(given.kind).toBe('accepted');
    const before=g.state;
    const r=debug(g,'DebugGiveAsset',{assetId:asset.assetId,playerId:'a'});
    expect(r.kind).toBe('rejected');
    if(r.kind==='rejected'){
      expect(r.error.code).toBe('ALREADY_OWNER');
      expect(r.state).toBe(before);
      expect(r.events).toEqual([]);
    }
  });

  it('uses and clears a dice override without advancing the RNG draw',()=>{
    const g=playingGame(['a','b'],42,{startingCapital:null,turnDurationMs:45000});
    const set=debug(g,'DebugSetDice',{d1:2,d2:3});
    expect(set.kind).toBe('accepted');
    const rng=g.state.rng;
    const rolled=g.submit(g.rollDiceCmd());
    expect(rolled.kind).toBe('accepted');
    if(rolled.kind==='accepted'){
      expect(rolled.state.rng).toEqual(absorbEntropy(rng!,DEFAULT_ENTROPY));
      expect(types(rolled.events).slice(0,2)).toEqual(['DebugOverrideUsed','DiceRolled']);
      expect(rolled.events[1]?.payload).toMatchObject({dice:[2,3]});
    }
    expect(g.state.debug?.diceOverride).toBeNull();
  });

  it('uses configured starting capital and gives every regular turn its configured duration',()=>{
    const g=playingGame(['a','b','c'],42,{startingCapital:25000,turnDurationMs:300000});
    expect(g.state.economy?.startingCapital).toBe(25000);
    expect(lapReward(25000 as Money)).toBe(3330);
    expect(g.state.balances).toEqual({a:25000,b:25000,c:25000});
    expect(g.state.turn?.deadline).toBe(g.now+300000);
  });

  it.each([45000,120000,300000,600000] as const)('accepts debug turn duration %i',duration=>{
    const g=playingGame(['a','b'],42,{startingCapital:null,turnDurationMs:duration});
    expect(g.state.turn?.deadline).toBe(g.now+duration);
  });

  it('rejects invalid debug settings and projects pending debug state to every viewer',()=>{
    const lobby=new Game();
    const invalid=lobby.submit(cmd('CreateGame',{seed:42,rulesVersion:'core-10',debug:{startingCapital:101,turnDurationMs:45000}},{rev:0}));
    expect(invalid.kind).toBe('rejected');
    if(invalid.kind==='rejected')expect(invalid.error.code).toBe('INVALID_PAYLOAD');
    const g=playingGame(['a','b'],42,{startingCapital:null,turnDurationMs:45000});
    expect(debug(g,'DebugSetDice',{d1:1,d2:6}).kind).toBe('accepted');
    expect(projectState(g.state,{kind:'player',id:pid('a')}).debug).toEqual(g.state.debug);
    expect(projectState(g.state,{kind:'player',id:pid('b')}).debug).toEqual(g.state.debug);
  });

  it('freezes expiry while paused and resumes from the remaining duration',()=>{
    const g=playingGame(['a','b'],42,{startingCapital:null,turnDurationMs:45000});
    const initial=g.state.turn!.deadline;
    const pausedAt=g.now+1000;
    const pause=g.submit(debugCmd(g,'DebugPause',null),{at:pausedAt});
    expect(pause.kind).toBe('accepted');
    expect(g.state.debug?.pausedRemainingMs).toBe(initial-pausedAt);
    expect(pendingDeadlines(g.state)).toEqual([]);
    const lateRoll=g.submit(g.rollDiceCmd(),{at:initial+5000});
    expect(lateRoll.kind).toBe('accepted');
    const resumedAt=initial+7000;
    const resumed=g.submit(debugCmd(g,'DebugResume',null),{at:resumedAt});
    expect(resumed.kind).toBe('accepted');
    expect(g.state.turn?.deadline).toBe(resumedAt+initial-pausedAt);
    expect(g.state.debug?.pausedRemainingMs).toBeNull();
  });

  it('allows pause during an open bank charge',()=>{
    const g=playingGame(['a','b'],42,{startingCapital:null,turnDurationMs:45000});
    const chanceCell=g.state.board!.cells.find(c=>c.kind==='chance')!.index;
    expect(debug(g,'DebugSetChance',{card:'loss-5'}).kind).toBe('accepted');
    expect(debug(g,'DebugMoveToken',{cell:chanceCell}).kind).toBe('accepted');
    expect(g.state.charge).not.toBeNull();
    expect(debug(g,'DebugPause',null).kind).toBe('accepted');
    expect(g.state.charge).not.toBeNull();
    expect(pendingDeadlines(g.state)).toEqual([]);
  });

  it('ends a pause when token movement opens a purchase, then times out on the live deadline',()=>{
    const g=playingGame(['a','b'],42,{startingCapital:null,turnDurationMs:45000});
    const before=g.state.turn!.deadline;
    const pauseAt=g.now+1000;
    expect(g.submit(debugCmd(g,'DebugPause',null),{at:pauseAt}).kind).toBe('accepted');
    const remaining=before-pauseAt;
    const moveAt=pauseAt+500;
    const moved=g.submit(debugCmd(g,'DebugMoveToken',{cell:g.state.board!.cells.find(c=>c.kind==='monopoly')!.index}),{at:moveAt});
    expect(moved.kind).toBe('accepted');
    if(moved.kind==='accepted'){
      expect(moved.state.purchase).not.toBeNull();
      expect(moved.state.debug?.pausedRemainingMs).toBeNull();
      expect(moved.state.turn?.deadline).toBe(moveAt+remaining);
      expect(types(moved.events).slice(-2)).toEqual(['PurchaseOffered','DebugPauseEnded']);
      expect(moved.events.at(-1)).toMatchObject({type:'DebugPauseEnded',payload:{reason:'purchase'}});
      expect(projectEvents(moved.events,{kind:'player',id:pid('b')})).toContainEqual(moved.events.at(-1));
    }
    expect(pendingDeadlines(g.state)[0]?.at).toBe(moveAt+remaining);
    const resume=debug(g,'DebugResume',null);
    expect(resume.kind).toBe('rejected');
    if(resume.kind==='rejected')expect(resume.error.code).toBe('TIMER_NOT_PAUSED');
    const timedOut=g.submit(g.timeoutCmd(),{at:moveAt+remaining});
    expect(timedOut.kind).toBe('accepted');
    expect(g.state.auction).not.toBeNull();
    expect(types(timedOut.events)).toContain('AuctionStarted');
  });

  it('ends a pause when RollDice opens a purchase decision',()=>{
    const g=playingGame(['a','b'],42,{startingCapital:null,turnDurationMs:45000});
    const before=g.state.turn!.deadline;
    expect(debug(g,'DebugSetDice',{d1:1,d2:2}).kind).toBe('accepted');
    const pauseAt=g.now+1000;
    expect(g.submit(debugCmd(g,'DebugPause',null),{at:pauseAt}).kind).toBe('accepted');
    const remaining=before-pauseAt;
    const rolled=g.submit(g.rollDiceCmd(),{at:pauseAt+500});
    expect(rolled.kind).toBe('accepted');
    if(rolled.kind==='accepted'){
      expect(rolled.state.purchase).not.toBeNull();
      expect(rolled.state.turn?.deadline).toBe(pauseAt+500+remaining);
      expect(rolled.state.debug?.pausedRemainingMs).toBeNull();
      expect(types(rolled.events)).toContain('DebugPauseEnded');
    }
  });

  it('ends a pause when a bonus turn roll opens a purchase decision',()=>{
    const g=playingGame(['a','b'],42,{startingCapital:null,turnDurationMs:45000});
    expect(debug(g,'DebugSetDice',{d1:3,d2:3}).kind).toBe('accepted');
    expect(g.submit(g.rollDiceCmd()).kind).toBe('accepted');
    expect(g.state.purchase).not.toBeNull();
    expect(g.submit(cmd('BuyAsset',null,{actor:player('a'),target:{kind:'turn',id:g.state.turn!.turnId}})).kind).toBe('accepted');
    expect(g.submit(g.endTurnCmd()).kind).toBe('accepted');
    expect(g.state.turn?.bonus).toBe(true);
    const before=g.state.turn!.deadline;
    expect(debug(g,'DebugSetDice',{d1:1,d2:1}).kind).toBe('accepted');
    const pauseAt=g.now+1000;
    expect(g.submit(debugCmd(g,'DebugPause',null),{at:pauseAt}).kind).toBe('accepted');
    const remaining=before-pauseAt;
    const rolled=g.submit(g.rollDiceCmd(),{at:pauseAt+500});
    expect(rolled.kind).toBe('accepted');
    if(rolled.kind==='accepted'){
      expect(rolled.state.turn?.bonus).toBe(true);
      expect(rolled.state.purchase).not.toBeNull();
      expect(rolled.state.turn?.deadline).toBe(pauseAt+500+remaining);
      expect(types(rolled.events)).toContain('DebugPauseEnded');
    }
  });

  it('ends a pause when an auction opens and retains the saved turn time',()=>{
    const g=playingGame(['a','b'],42,{startingCapital:null,turnDurationMs:45000});
    const assetCell=g.state.board!.cells.find(c=>c.kind==='monopoly')!.index;
    expect(debug(g,'DebugMoveToken',{cell:assetCell}).kind).toBe('accepted');
    const remaining=5000, now=g.now+100;
    const pausedPurchase={...g.state,debug:{...g.state.debug!,pausedRemainingMs:remaining}};
    const start=cmd('StartAuction',null,{actor:player('a'),target:{kind:'turn',id:pausedPurchase.turn!.turnId}});
    const result=gameEngine.execute(pausedPurchase,start,ctx(now,DEFAULT_ENTROPY));
    expect(result.kind).toBe('accepted');
    if(result.kind==='accepted'){
      expect(result.state.debug?.pausedRemainingMs).toBeNull();
      expect(result.state.turn?.deadline).toBe(now+remaining);
      expect(result.state.turn?.pausedRemainingMs).toBe(remaining);
      expect(result.state.auction?.responseDeadline).toBe(now+10000);
      expect(result.events).toContainEqual(expect.objectContaining({type:'TurnPaused',payload:expect.objectContaining({pausedRemainingMs:remaining})}));
      expect(result.events.at(-1)).toMatchObject({type:'DebugPauseEnded',payload:{reason:'auction'}});
    }
  });

  it('requires and applies diceSum only for energy rent',()=>{
    const energy=playingGame(['a','b'],42,{startingCapital:null,turnDurationMs:45000});
    const energyCell=energy.state.board!.cells.find(c=>c.kind==='energy')!;
    expect(debug(energy,'DebugGiveAsset',{assetId:energyCell.asset!.assetId,playerId:'b'}).kind).toBe('accepted');
    const missing=direct(energy,'DebugMoveToken',{cell:energyCell.index});
    expect(missing.kind).toBe('rejected');
    if(missing.kind==='rejected'){
      expect(missing.error.code).toBe('INVALID_PAYLOAD');
      expect(missing.error.message).toMatch(/Energy rent requires diceSum/);
      expect(missing.state).toBe(energy.state);
      expect(missing.events).toEqual([]);
    }
    const moved=debug(energy,'DebugMoveToken',{cell:energyCell.index,diceSum:6});
    expect(moved.kind).toBe('accepted');
    expect(energy.state.rent).toMatchObject({kind:'energy',diceSum:6,amount:30,ownerId:pid('b')});
    expect(energy.state.positions.a).toBe(energyCell.index);
    expect(energy.state.turn).toMatchObject({rolled:true,doublesStreak:0,pendingBonus:false});

    for(const kind of ['logistics','monopoly'] as const){
      const g=playingGame(['a','b'],42,{startingCapital:null,turnDurationMs:45000});
      const cell=g.state.board!.cells.find(c=>c.kind===kind)!;
      expect(debug(g,'DebugGiveAsset',{assetId:cell.asset!.assetId,playerId:'b'}).kind).toBe('accepted');
      const expected=rentFor(g.state,cell.asset!.assetId,null);
      const result=debug(g,'DebugMoveToken',{cell:cell.index,diceSum:12});
      expect(result.kind).toBe('accepted');
      expect(g.state.rent).toMatchObject({kind:kind==='monopoly'?'regular':'logistics',diceSum:null,amount:expected,ownerId:pid('b')});
      expect(g.state.positions.a).toBe(cell.index);
      expect(g.state.turn).toMatchObject({rolled:true,doublesStreak:0,pendingBonus:false});
    }
  });

  it.each(Array.from({length:11},(_,index)=>index+2))('uses diceSum %i for debug energy rent',diceSum=>{
    const g=playingGame(['a','b'],42,{startingCapital:null,turnDurationMs:45000});
    const cell=g.state.board!.cells.find(c=>c.kind==='energy')!;
    expect(debug(g,'DebugGiveAsset',{assetId:cell.asset!.assetId,playerId:'b'}).kind).toBe('accepted');
    const expected=rentFor(g.state,cell.asset!.assetId,diceSum);
    const result=debug(g,'DebugMoveToken',{cell:cell.index,diceSum});
    expect(result.kind).toBe('accepted');
    expect(g.state.rent).toMatchObject({kind:'energy',diceSum,amount:expected,ownerId:pid('b')});
  });

  it('sets house count zero as an accepted no-op when already empty and removes a one-house entry',()=>{
    const g=playingGame(['a','b'],42,{startingCapital:null,turnDurationMs:45000});
    const group=g.state.board!.cells.filter(c=>c.kind==='monopoly').slice(0,2).map(c=>c.asset!.assetId);
    const owned={...g.state,owners:Object.fromEntries(group.map(id=>[id,pid('a')])) as typeof g.state.owners};
    const noOp=direct(g,'DebugSetHouses',{assetId:group[0],count:0},owned);
    expect(noOp.kind).toBe('accepted');
    if(noOp.kind==='accepted'){
      expect(noOp.state.houses).not.toHaveProperty(group[0]!);
      expect(noOp.events).toContainEqual(expect.objectContaining({type:'DebugActionApplied'}));
    }
    const oneHouse={...owned,houses:{[group[0]!]:1}};
    const removed=direct(g,'DebugSetHouses',{assetId:group[0],count:0},oneHouse);
    expect(removed.kind).toBe('accepted');
    if(removed.kind==='accepted')expect(removed.state.houses).not.toHaveProperty(group[0]!);
  });

  it('validates resulting group counts for house changes',()=>{
    const g=playingGame(['a','b'],42,{startingCapital:null,turnDurationMs:45000});
    const group=g.state.board!.cells.filter(c=>c.kind==='monopoly').slice(0,2).map(c=>c.asset!.assetId);
    const owned={...g.state,owners:Object.fromEntries(group.map(id=>[id,pid('a')])) as typeof g.state.owners};
    const twoOne={...owned,houses:{[group[0]!]:2,[group[1]!]:1}};
    const reduce=direct(g,'DebugSetHouses',{assetId:group[0],count:0},twoOne);
    expect(reduce.kind).toBe('accepted');
    if(reduce.kind==='accepted')expect(reduce.state.houses).toEqual({[group[1]!]:1});
    const oneTwo={...owned,houses:{[group[0]!]:1,[group[1]!]:2}};
    const increase=direct(g,'DebugSetHouses',{assetId:group[0],count:3},oneTwo);
    expect(increase.kind).toBe('accepted');
    if(increase.kind==='accepted')expect(increase.state.houses).toEqual({[group[0]!]:3,[group[1]!]:2});
    const even={...owned,houses:{[group[0]!]:1,[group[1]!]:1}};
    const stillUneven=direct(g,'DebugSetHouses',{assetId:group[0],count:3},even);
    expect(stillUneven.kind).toBe('rejected');
    if(stillUneven.kind==='rejected')expect(stillUneven.error.code).toBe('UNEVEN_BUILD');
  });

  it('transfers a mortgage intact while clearing the giver turn lock',()=>{
    const g=playingGame(['a','b'],42,{startingCapital:null,turnDurationMs:45000});
    const asset=g.state.board!.cells.find(c=>c.kind==='monopoly')!.asset!;
    expect(debug(g,'DebugGiveAsset',{assetId:asset.assetId,playerId:'a'}).kind).toBe('accepted');
    const mortgage={advance:(10*Math.floor(asset.price/20)) as never,lapsCompleted:3,pending:[pid('a'),pid('b')],lockedTurnId:g.state.turn!.turnId};
    const mortgaged={...g.state,mortgages:{[asset.assetId]:mortgage}};
    const transferred=direct(g,'DebugGiveAsset',{assetId:asset.assetId,playerId:'b'},mortgaged);
    expect(transferred.kind).toBe('accepted');
    if(transferred.kind==='accepted'){
      expect(transferred.state.owners[asset.assetId]).toBe(pid('b'));
      expect(transferred.state.mortgages[asset.assetId]).toEqual({...mortgage,lockedTurnId:null});
    }
  });

  it('clears a pause before starting a bonus turn',()=>{
    const g=playingGame(['a','b'],42,{startingCapital:null,turnDurationMs:120000});
    expect(debug(g,'DebugSetDice',{d1:1,d2:1}).kind).toBe('accepted');
    const rolled=g.submit(g.rollDiceCmd());
    expect(rolled.kind).toBe('accepted');
    expect(g.state.turn?.pendingBonus).toBe(true);
    expect(g.state.purchase).toBeNull();
    expect(debug(g,'DebugPause',null).kind).toBe('accepted');
    const ended=g.submit(g.endTurnCmd(),{at:g.now+100});
    expect(ended.kind).toBe('accepted');
    expect(g.state.turn?.bonus).toBe(true);
    expect(g.state.debug?.pausedRemainingMs).toBeNull();
    expect(g.state.turn?.deadline).toBe(g.now+120000);
  });

  it('consumes casino and chance overrides at their draw seams',()=>{
    const casino=playingGame(['a','b'],42,{startingCapital:null,turnDurationMs:45000});
    const casinoCell=casino.state.board!.cells.find(c=>c.kind==='casino')!.index;
    expect(debug(casino,'DebugMoveToken',{cell:casinoCell}).kind).toBe('accepted');
    expect(debug(casino,'DebugSetCasino',{result:'win'}).kind).toBe('accepted');
    const casinoRng=casino.state.rng;
    const bet=casino.submit(cmd('PlaceCasinoBet',{amount:10},{actor:player('a'),target:{kind:'turn',id:casino.state.turn!.turnId}}));
    expect(bet.kind).toBe('accepted');
    if(bet.kind==='accepted'){
      expect(bet.state.rng).toEqual(absorbEntropy(casinoRng!,DEFAULT_ENTROPY));
      expect(types(bet.events).slice(-2)).toEqual(['DebugOverrideUsed','CasinoResolved']);
      expect(bet.events.at(-1)?.payload).toMatchObject({won:true});
    }

    const chance=playingGame(['a','b'],42,{startingCapital:null,turnDurationMs:45000});
    const chanceCell=chance.state.board!.cells.find(c=>c.kind==='chance')!.index;
    expect(debug(chance,'DebugSetChance',{card:'gain-5'}).kind).toBe('accepted');
    const chanceRng=chance.state.rng;
    const moved=debug(chance,'DebugMoveToken',{cell:chanceCell});
    expect(moved.kind).toBe('accepted');
    if(moved.kind==='accepted'){
      expect(moved.state.rng).toEqual(absorbEntropy(chanceRng!,DEFAULT_ENTROPY));
      expect(types(moved.events).slice(1,2)).toEqual(['DebugOverrideUsed']);
      expect(moved.events).toContainEqual(expect.objectContaining({type:'ChanceDrawn',payload:expect.objectContaining({card:'gain-5'})}));
    }
  });

  it('leaves a pending chance override untouched by the casino draw',()=>{
    const g=playingGame(['a','b'],42,{startingCapital:null,turnDurationMs:45000});
    const casinoCell=g.state.board!.cells.find(c=>c.kind==='casino')!.index;
    expect(debug(g,'DebugMoveToken',{cell:casinoCell}).kind).toBe('accepted');
    expect(debug(g,'DebugSetChance',{card:'gain-5'}).kind).toBe('accepted');
    const state=g.state;
    const baseline={...state,debug:{...state.debug!,chanceOverride:null}};
    const betCommand=cmd('PlaceCasinoBet',{amount:10},{actor:player('a'),target:{kind:'turn',id:state.turn!.turnId}});
    const withPending=gameEngine.execute(state,betCommand,ctx(g.now,DEFAULT_ENTROPY));
    const withoutPending=gameEngine.execute(baseline,betCommand,ctx(g.now,DEFAULT_ENTROPY));
    expect(withPending.kind).toBe('accepted');
    expect(withoutPending.kind).toBe('accepted');
    if(withPending.kind==='accepted'&&withoutPending.kind==='accepted'){
      expect(withPending.state.rng).toEqual(withoutPending.state.rng);
      expect(withPending.state.debug?.chanceOverride).toBe('gain-5');
    }
  });

  it('replays all nine debug commands with pending overrides and public state',()=>{
    const g=playingGame(['a','b'],42,{startingCapital:null,turnDurationMs:120000});
    expect(debug(g,'DebugSetDice',{d1:3,d2:4}).kind).toBe('accepted');
    expect(debug(g,'DebugSetCasino',{result:'loss'}).kind).toBe('accepted');
    expect(debug(g,'DebugSetChance',{card:'loss-10'}).kind).toBe('accepted');
    expect(debug(g,'DebugPause',null).kind).toBe('accepted');
    expect(debug(g,'DebugResume',null).kind).toBe('accepted');
    expect(debug(g,'DebugAdjustMoney',{playerId:'a',delta:100}).kind).toBe('accepted');
    const group=g.state.board!.cells.filter(c=>c.kind==='monopoly'&&c.asset?.groupId===g.state.board!.cells.find(x=>x.kind==='monopoly')!.asset!.groupId).map(c=>c.asset!.assetId);
    for(const assetId of group)expect(debug(g,'DebugGiveAsset',{assetId,playerId:'a'}).kind).toBe('accepted');
    expect(debug(g,'DebugSetHouses',{assetId:group[0],count:1}).kind).toBe('accepted');
    expect(debug(g,'DebugMoveToken',{cell:0}).kind).toBe('accepted');
    const restored=replay(gameEngine,g.session.log);
    expect(restored.state).toEqual(g.state);
    expect(restored.log.map(x=>x.events)).toEqual(g.session.log.map(x=>x.events));
    expect(restored.state.debug).toMatchObject({diceOverride:[3,4],casinoOverride:'loss',chanceOverride:'loss-10',pausedRemainingMs:null});
  });

  it('replays the automatic pause end when a debug move opens a purchase',()=>{
    const g=playingGame(['a','b'],42,{startingCapital:null,turnDurationMs:120000});
    expect(debug(g,'DebugPause',null).kind).toBe('accepted');
    const assetCell=g.state.board!.cells.find(c=>c.kind==='monopoly')!.index;
    const moved=debug(g,'DebugMoveToken',{cell:assetCell});
    expect(moved.kind).toBe('accepted');
    expect(g.state.debug?.pausedRemainingMs).toBeNull();
    const restored=replay(gameEngine,g.session.log);
    expect(restored.state).toEqual(g.state);
    expect(restored.log.at(-1)?.events).toEqual(moved.kind==='accepted'?moved.events:[]);
    expect(pendingDeadlines(restored.state)).toEqual(pendingDeadlines(g.state));
  });

  it('replays an open paused turn with the saved remaining duration and no deadline',()=>{
    const g=playingGame(['a','b'],42,{startingCapital:null,turnDurationMs:600000});
    const pauseAt=g.now+4000;
    const paused=g.submit(debugCmd(g,'DebugPause',null),{at:pauseAt});
    expect(paused.kind).toBe('accepted');
    const remaining=g.state.debug?.pausedRemainingMs;
    expect(remaining).toBe(596000);
    expect(pendingDeadlines(g.state)).toEqual([]);
    const restored=replay(gameEngine,g.session.log);
    expect(restored.state).toEqual(g.state);
    expect(restored.state.debug?.pausedRemainingMs).toBe(remaining);
    expect(pendingDeadlines(restored.state)).toEqual(pendingDeadlines(g.state));
  });

  it('covers debug rejection codes and preserves rejected state',()=>{
    const g=playingGame(['a','b'],42,{startingCapital:null,turnDurationMs:45000});
    const rejected=(type:string,payload:unknown,code:string,state=g.state,actor='a')=>{
      const before=state, result=direct(g,type,payload,state,actor);
      expect(result.kind).toBe('rejected');
      if(result.kind==='rejected'){expect(result.error.code).toBe(code);expect(result.state).toBe(before);expect(result.events).toEqual([]);}
    };
    rejected('DebugSetDice',{},'INVALID_PAYLOAD');
    rejected('DebugResume',null,'TIMER_NOT_PAUSED');
    expect(debug(g,'DebugPause',null).kind).toBe('accepted');
    rejected('DebugPause',null,'TIMER_ALREADY_PAUSED');

    const fresh=playingGame(['a','b'],43,{startingCapital:null,turnDurationMs:45000});
    const asset=g.state.board!.cells.find(c=>c.kind==='monopoly')!.asset!;
    const waiting=direct(fresh,'DebugMoveToken',{cell:fresh.state.board!.cells.find(c=>c.kind==='monopoly')!.index});
    expect(waiting.kind).toBe('accepted');
    if(waiting.kind==='accepted'){
      rejected('DebugAdjustMoney',{playerId:'a',delta:10},'DEBUG_BLOCKED_PENDING_DECISION',waiting.state);
      rejected('DebugPause',null,'TIMER_NOT_PAUSABLE',waiting.state);
    }
    rejected('DebugAdjustMoney',{playerId:'missing',delta:10},'PLAYER_NOT_FOUND');
    rejected('DebugAdjustMoney',{playerId:'b',delta:-100000},'INSUFFICIENT_FUNDS');
    rejected('DebugAdjustMoney',{playerId:'b',delta:10},'PLAYER_ELIMINATED',{...g.state,eliminated:['b' as never]});
    rejected('DebugGiveAsset',{assetId:'bad',playerId:'a'},'NOT_AN_ASSET');
    rejected('DebugGiveAsset',{assetId:asset.assetId,playerId:'a'},'GROUP_HAS_HOUSES',{...g.state,houses:{[asset.assetId]:1}});
    rejected('DebugSetHouses',{assetId:fresh.state.board!.cells.find(c=>c.kind==='logistics')!.asset!.assetId,count:1},'NOT_A_BUILDABLE_ASSET');
    rejected('DebugSetHouses',{assetId:asset.assetId,count:1},'GROUP_INCOMPLETE');
    const group=g.state.board!.cells.filter(c=>c.kind==='monopoly'&&c.asset?.groupId===asset.groupId).map(c=>c.asset!.assetId);
    const complete={...g.state,owners:Object.fromEntries(group.map(id=>[id,pid('a')])) as typeof g.state.owners};
    rejected('DebugSetHouses',{assetId:group[0],count:3},'UNEVEN_BUILD',{...complete,houses:{[group[0]!]:1,[group[1]!]:1}});
    rejected('DebugSetHouses',{assetId:group[0],count:0},'GROUP_MORTGAGED',{...complete,mortgages:{[group[0]!]:{} as never}});
    rejected('DebugMoveToken',{cell:1},'NOT_ACTIVE_PLAYER',g.state,'b');
    rejected('DebugMoveToken',{cell:1,diceSum:13},'INVALID_PAYLOAD');
    const rolled=direct(g,'DebugMoveToken',{cell:0});
    if(rolled.kind==='accepted')rejected('DebugMoveToken',{cell:1},'ALREADY_ROLLED',rolled.state);
    rejected('DebugMoveToken',{cell:1},'IN_JAIL',{...g.state,jail:{a:{attemptsUsed:0}}});
  });
});
