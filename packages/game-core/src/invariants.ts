import { leaderAfterResignation } from './auction-leader.js';
import { CATALOG } from './catalog.js';
import { cellPrice } from './board/prices.js';
import { isWellFormedRng } from './rng.js';
import { MAX_PLAYERS, MIN_PLAYERS, type GameState } from './state.js';
import { CLASSIC_40 } from './board.js';

export type InvariantName =
  | 'revision-non-negative-integer'
  | 'unique-player-ids'
  | 'player-count-for-phase'
  | 'rng-well-formed'
  | 'phase-state-shape'
  | 'acquisition' | 'rent-building' | 'mortgages'
  | 'ring-position' | 'board-shape' | 'balances';

/**
 * Raised when an accepted transition produced a state that breaks an invariant.
 * This is an engine defect, never a rejection of a user command.
 */
export class InvariantViolationError extends Error {
  readonly invariant: InvariantName;
  readonly detail: string;

  constructor(invariant: InvariantName, detail: string) {
    super(`Invariant violated: ${invariant} (${detail})`);
    this.name = 'InvariantViolationError';
    this.invariant = invariant;
    this.detail = detail;
  }
}

/** Throws InvariantViolationError on the first broken invariant. */
export function checkInvariants(state: GameState): void {
  const rev: number = state.revision;
  if (!Number.isSafeInteger(rev) || rev < 0) {
    throw new InvariantViolationError('revision-non-negative-integer', `revision=${rev}`);
  }

  const seen = new Set<string>();
  for (const p of state.players) {
    if (seen.has(p.id)) {
      throw new InvariantViolationError('unique-player-ids', `duplicate id ${p.id}`);
    }
    seen.add(p.id);
  }

  const count = state.players.length;
  const [min, max] =
    state.phase === 'uninitialized' ? [0, 0] : state.phase === 'lobby' ? [0, MAX_PLAYERS] : [MIN_PLAYERS, MAX_PLAYERS];
  if (count < min || count > max) {
    throw new InvariantViolationError(
      'player-count-for-phase',
      `phase ${state.phase} allows ${min}..${max} players, has ${count}`,
    );
  }

  if (state.phase === 'uninitialized') {
    if (state.rng !== null) {
      throw new InvariantViolationError('rng-well-formed', 'rng must be null before CreateGame');
    }
  } else if (!isWellFormedRng(state.rng)) {
    throw new InvariantViolationError('rng-well-formed', `phase ${state.phase} requires a well-formed rng`);
  }

  checkBoard(state);
  checkBalances(state);
  checkPhaseShape(state);
  checkDebug(state);
  checkAcquisition(state);
  checkRentBuilding(state);
  checkMortgages(state);
}

function checkDebug(state: GameState): void {
  const bad = (detail:string):never => { throw new InvariantViolationError('phase-state-shape',`debug: ${detail}`); };
  const d=state.debug;
  if(d===undefined) return; // source-compatible pre-debug projections used by host fixtures.
  if(d===null) { if(state.rulesVersion==='core-10' && state.phase!=='uninitialized' && state.phase!=='lobby' && state.phase!=='setup' && state.phase!=='playing' && state.phase!=='finished') bad('invalid ordinary marker'); return; }
  if(d.startingCapital!==null && (!Number.isSafeInteger(d.startingCapital)||d.startingCapital<1000||d.startingCapital>1000000||d.startingCapital%10!==0))bad('invalid starting capital');
  if(![45000,120000,300000,600000].includes(d.turnDurationMs))bad('invalid turn duration');
  if(d.diceOverride!==null&&(!Array.isArray(d.diceOverride)||d.diceOverride.length!==2||d.diceOverride.some(v=>!Number.isInteger(v)||v<1||v>6)))bad('invalid dice override');
  if(d.casinoOverride!==null&&!['win','loss'].includes(d.casinoOverride))bad('invalid casino override');
  if(d.chanceOverride!==null&&!['gain-5','loss-5','gain-10','loss-10'].includes(d.chanceOverride))bad('invalid chance override');
  if(d.pausedRemainingMs!==null&&(!Number.isSafeInteger(d.pausedRemainingMs)||d.pausedRemainingMs<0||state.phase!=='playing'))bad('invalid paused remaining time');
}

function shape(detail: string): never {
  throw new InvariantViolationError('phase-state-shape', detail);
}

function sameMembers(a: readonly string[], b: readonly string[]): boolean {
  return a.length === b.length && new Set(a).size === a.length && a.every((x) => b.includes(x));
}

/** Phase-specific state is present exactly in its phase, and positions are ring cells. */
function checkPhaseShape(state: GameState): void {
  const members = state.players.map((p) => p.id as string);
  if (new Set(state.eliminated).size !== state.eliminated.length || state.eliminated.some((p) => !members.includes(p))) {
    shape('eliminated ids must be unique participants');
  }
  const ids = members.filter((p) => !state.eliminated.some((e) => e === p));
  const finished = state.phase === 'finished';
  const validTime = (at: number) => Number.isSafeInteger(at) && at >= 0;
  if (finished ? state.finishedAt === null || !validTime(state.finishedAt) : state.finishedAt !== null) shape('finishedAt must be a timestamp exactly in finished');
  if (!Array.isArray(state.eliminations) || state.eliminations.length !== state.eliminated.length) shape('eliminations must match eliminated');
  for (const [i, e] of state.eliminations.entries()) {
    if (!e || e.playerId !== state.eliminated[i] || !['resigned', 'bankrupt'].includes(e.reason) || !validTime(e.at) ||
      (e.reason === 'resigned' ? e.creditorId !== null : e.creditorId !== null && (e.creditorId === e.playerId || !members.includes(e.creditorId)))) shape('invalid elimination record');
  }
  if (finished) {
    if (ids.length !== 1 || state.winner !== ids[0]) shape('finished must have exactly one active player equal to winner');
  } else if (state.winner !== null) shape('winner must be null outside finished');
  if ((state.phase === 'setup' || state.phase === 'playing') && ids.length < MIN_PLAYERS) shape('setup and playing need two active players');
  if ((state.phase === 'lobby' || state.phase === 'uninitialized') && state.eliminated.length !== 0) shape('no eliminated players before setup');
  const inSetup = state.phase === 'setup';
  const playing = state.phase === 'playing';

  if ((state.setup !== null) !== inSetup) shape(`setup must be present exactly in phase setup (phase ${state.phase})`);
  if ((state.order !== null) !== playing) shape(`order must be present exactly in phase playing (phase ${state.phase})`);
  if ((state.turn !== null) !== playing) shape(`turn must be present exactly in phase playing (phase ${state.phase})`);

  const positioned = Object.keys(state.positions);
  if (playing ? !sameMembers(positioned, ids) : finished ? positioned.some((p) => !ids.includes(p)) : positioned.length > 0) {
    shape(`positions must name every player exactly in phase playing (phase ${state.phase})`);
  }
  for (const p of Object.keys(state.jail)) {
    if ((!playing && !finished) || !ids.includes(p)) shape(`jail entry for ${p} outside playing or for a non-player`);
  }

  if (state.setup !== null) {
    const { round, playerId, groups } = state.setup;
    if (round.pending[0] !== playerId) shape(`current roller ${playerId} is not first pending`);
    if (!sameMembers(groups.flat(), ids) || groups.some((g) => g.length === 0)) shape('order-roll groups must partition active players');
    const group = groups[round.groupIndex];
    if (!group || group.length < 2) shape('current round must name an unresolved group');
    const rolled = Object.keys(round.rolls);
    if (!sameMembers([...round.pending, ...rolled], group)) shape('pending and recorded rolls must partition the current group');
    if (Object.values(round.rolls).some((v) => !Number.isInteger(v) || v < 1 || v > 6)) shape('order rolls must be die values');
  }
  if (state.order !== null && state.turn !== null) {
    if (!sameMembers(state.order, ids)) shape('order must be a permutation of the players');
    if (!state.order.includes(state.turn.playerId) && !(state.eliminated.includes(state.turn.playerId) && state.auction !== null && state.turn.pausedRemainingMs !== null)) shape(`turn owner ${state.turn.playerId} is not in order`);
  }

  for (const [p, cell] of Object.entries(state.positions)) {
    if (!Number.isInteger(cell) || cell < 0 || cell >= CLASSIC_40.size) {
      throw new InvariantViolationError('ring-position', `player ${p} on cell ${cell}`);
    }
  }
}

function checkBoard(state: GameState): void {
  const bad = (detail: string): never => { throw new InvariantViolationError('board-shape', detail); };
  if (state.phase === 'uninitialized') { if (state.board !== null) bad('Board before creation'); return; }
  const board = state.board;
  if (!board || board.layout !== 'CLASSIC_40' || board.catalogVersion !== 'ua-1' || board.priceTableVersion !== 'prices-1' || board.generatorVersion !== 'gen-1' || !Array.isArray(board.cells) || board.cells.length !== 40) return bad('Board metadata');
  const ids = new Set<string>(); const categories = new Map<number, string>();
  for (const layout of CLASSIC_40.cells) {
    const c = board.cells[layout.index];
    if (!c || c.index !== layout.index || c.kind !== layout.kind) return bad('Cell geometry');
    const assetCell = ['monopoly','logistics','energy'].includes(c.kind);
    if (!assetCell) { if (c.asset !== null) bad('Unexpected asset'); continue; }
    const a = c.asset;
    if (!a || ids.has(a.assetId)) return bad('Missing or duplicate asset');
    ids.add(a.assetId);
    const rank = layout.rank;
    const position = CLASSIC_40.cells.filter(x => x.rank === rank && x.index < c.index).length;
    if (a.rank !== rank || a.groupId !== (rank === null ? c.kind : `M${rank}`) || a.price !== cellPrice(c.kind, rank, position)) bad('Asset rank/group/price');
    const category = rank === null ? null : CATALOG.categories.find(x => x.id === a.categoryId);
    const pool = category?.companies ?? (c.kind === 'logistics' ? CATALOG.logistics : c.kind === 'energy' ? CATALOG.energy : []);
    if (!pool.some(x => x.id === a.assetId && x.name === a.name) || a.categoryName !== (category?.name ?? (c.kind === 'logistics' ? 'Логистика' : 'Энергетика')) || (rank === null && a.categoryId !== c.kind)) bad('Asset category/company');
    if (rank !== null) {
      if (!category) bad('Unknown category');
      if (categories.has(rank) && categories.get(rank) !== a.categoryId) bad('Mixed category');
      categories.set(rank, a.categoryId);
    }
  }
  if (new Set(categories.values()).size !== 8) bad('Repeated category');
}
function checkBalances(state: GameState): void {
  const bad = (): never => { throw new InvariantViolationError('balances', 'Invalid balances/economy'); };
  const started = ['setup','playing','finished'].includes(state.phase);
  if (!state.balances || typeof state.balances !== 'object' || Array.isArray(state.balances)) bad();
  const keys = Object.keys(state.balances);
  if (!started) { if (keys.length || state.economy !== null) bad(); return; }
  if (!state.economy || keys.length !== state.players.length || state.players.some(p => !Object.hasOwn(state.balances, p.id))) bad();
  const values = [...Object.values(state.balances), state.economy!.startingCapital, state.economy!.lapReward];
  if (values.some(v => !Number.isSafeInteger(v) || v < 0 || v % 10 !== 0)) bad();
}

function checkAcquisition(state: GameState): void {
  const bad = (detail: string): never => { throw new InvariantViolationError('acquisition', detail); };
  const validMoney = (v: number) => Number.isSafeInteger(v) && v > 0 && v % 10 === 0;
  if (!state.owners || typeof state.owners !== 'object' || Array.isArray(state.owners)) bad('Invalid owners');
  const assets = state.board?.cells.flatMap(c => c.asset ? [c.asset.assetId] : []) ?? [];
  for (const [assetId, owner] of Object.entries(state.owners)) {
    if (!assets.includes(assetId as typeof assets[number]) || !state.players.some(p => p.id === owner) || state.eliminated.includes(owner)) bad('Unknown asset or owner');
  }
  const p = state.purchase;
  const a = state.auction;
  if ((p !== null || a !== null) && state.phase !== 'playing') bad('Acquisition outside playing');
  if (p !== null && a !== null) bad('Decision and auction coexist');
  const pause = state.turn?.pausedRemainingMs ?? null;
  if ((pause !== null) !== (a !== null) || (pause !== null && (!Number.isSafeInteger(pause) || pause < 0))) bad('Pause mismatch');
  if (p !== null) {
    if (p.playerId !== state.turn!.playerId || !state.order!.includes(p.playerId) || !state.turn!.rolled || state.positions[p.playerId] !== p.cell || state.board!.cells[p.cell]?.asset?.assetId !== p.assetId || Object.hasOwn(state.owners, p.assetId)) bad('Invalid purchase');
  }
  if (a !== null) {
    const asset = state.board!.cells[a.cell]?.asset;
    if (!asset || asset.assetId !== a.assetId || Object.hasOwn(state.owners, a.assetId) || a.price !== asset.price) bad('Invalid auction asset');
    if (!state.turn!.rolled || !['choice', 'end-turn', 'timeout'].includes(a.reason)) bad('Invalid auction origin');
    if (a.startBid !== 10 * Math.floor(60 * a.price / 1000) || a.step !== 10 * Math.floor(5 * a.price / 1000) || !validMoney(a.startBid) || !validMoney(a.step)) bad('Invalid auction amounts');
    if (new Set(a.order).size !== a.order.length || a.order[0] !== state.turn!.playerId || a.order.some(p => !state.players.some(x => x.id === p)) || state.order!.some(p => !a.order.includes(p))) bad('Invalid auction order');
    if (new Set(a.passed).size !== a.passed.length || a.passed.some(p => !a.order.includes(p))) bad('Invalid passes');
    if (!state.order!.includes(a.responder) || a.passed.includes(a.responder) || a.responder === a.leader) bad('Ineligible responder');
    if ((a.leader === null) !== (a.leadingBid === null)) bad('Leader/bid mismatch');
    if (a.leader !== null && (!state.order!.includes(a.leader) || !validMoney(a.leadingBid!) || a.leadingBid! < a.startBid || (a.leadingBid! - a.startBid) % a.step !== 0 || a.leadingBid! > state.balances[a.leader]!)) bad('Invalid leader bid');
    if (!Array.isArray(a.bids) || a.bids.some(b => !a.order.includes(b.playerId) || !validMoney(b.amount) || b.amount < a.startBid || (b.amount - a.startBid) % a.step !== 0)) bad('Invalid bid history');
    const restored = leaderAfterResignation(a, state);
    if (restored.leader !== a.leader || restored.leadingBid !== a.leadingBid) bad('Leader must equal latest surviving bid');
    if (!a.auctionId || !a.responseId || !Number.isSafeInteger(a.responseDeadline) || a.responseDeadline < 0) bad('Invalid response target');
  }
}

function checkRentBuilding(state: GameState): void {
  const bad = (detail: string): never => { throw new InvariantViolationError('rent-building', detail); };
  if (!state.houses || typeof state.houses !== 'object' || Array.isArray(state.houses)) bad('Invalid houses record');
  for (const [id, count] of Object.entries(state.houses)) {
    const cell = state.board?.cells.find(c => c.asset?.assetId === id);
    if (!cell?.asset || cell.kind !== 'monopoly' || !Object.hasOwn(state.owners, id) || !Number.isInteger(count) || count < 1 || count > 4) return bad('Invalid house entry');
    const group = state.board!.cells.filter(c => c.asset?.groupId === cell.asset!.groupId);
    if (state.eliminated.includes(state.owners[id]!)) bad('Houses owned by eliminated player');
    const counts = group.map(c => state.houses[c.asset!.assetId] ?? 0);
    if (Math.max(...counts) - Math.min(...counts) > 1) bad('Uneven houses');
  }
  if (state.turn && (!Number.isInteger(state.turn.quotas.builds) || state.turn.quotas.builds < 0 || state.turn.quotas.builds > 1)) bad('Invalid build quota');
  const r = state.rent;
  const charge = state.charge;
  if (r != null && charge != null) bad('Rent and charge cannot be open together');
  if (r !== null) {
    if (state.phase !== 'playing' || !state.turn || r.payerId !== state.turn.playerId || !state.turn.rolled || state.purchase !== null || state.auction !== null) bad('Invalid rent phase or exclusivity');
    const cell = state.board?.cells[r.cell];
    if (!cell?.asset || cell.asset.assetId !== r.assetId || state.positions[r.payerId] !== r.cell || state.owners[r.assetId] !== r.ownerId || r.ownerId === r.payerId || state.eliminated.includes(r.ownerId) || state.eliminated.includes(r.payerId)) bad('Invalid rent participants or asset');
    if (!Number.isSafeInteger(r.amount) || r.amount <= 0 || r.amount % 10 !== 0) bad('Invalid rent amount');
    if (r.kind !== (cell!.kind === 'monopoly' ? 'regular' : cell!.kind) || (r.kind === 'energy' ? !Number.isInteger(r.diceSum) || r.diceSum! < 2 || r.diceSum! > 12 : r.diceSum !== null)) bad('Invalid rent kind or dice');
  }
  if (charge != null) {
    if (state.phase !== 'playing' || !state.turn || charge.payerId !== state.turn.playerId || !state.turn.rolled || state.purchase !== null || state.auction !== null) bad('Invalid charge phase or exclusivity');
    if (!Number.isSafeInteger(charge.amount) || charge.amount <= 0 || charge.amount % 10 !== 0 || charge.cause !== 'chance') bad('Invalid bank charge');
  }
}

function checkMortgages(state: GameState): void {
  const bad = (detail: string): never => { throw new InvariantViolationError('mortgages', detail); };
  if (!state.mortgages || typeof state.mortgages !== 'object' || Array.isArray(state.mortgages)) bad('Invalid mortgage record');
  const active = state.order ?? state.players.map(p => p.id).filter(p => !state.eliminated.includes(p));
  for (const [id, term] of Object.entries(state.mortgages)) {
    const asset = state.board?.cells.find(c => c.asset?.assetId === id)?.asset;
    if (!asset || !['playing', 'finished'].includes(state.phase) || !Object.hasOwn(state.owners, id) || !active.includes(state.owners[id]!) || (state.houses[id] ?? 0) !== 0) bad('Invalid mortgage ownership or houses');
    if (!term || term.advance !== 10 * Math.floor(asset!.price / 20) || !Number.isInteger(term.lapsCompleted) || term.lapsCompleted < 0 || term.lapsCompleted >= 8 || !Array.isArray(term.pending) || new Set(term.pending).size !== term.pending.length || term.pending.some(p => !active.includes(p)) || !(term.lockedTurnId === undefined || term.lockedTurnId === null || typeof term.lockedTurnId === 'string')) bad('Invalid mortgage term');
  }
}
