import { test, expect, sel, createRoom, join, start, setup, active, action, sendRaw, captureScreens, type Actor } from './helpers';
import type { StateView } from '../packages/game-core/src/index';
import { execFileSync } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
import { join as pathJoin } from 'node:path';

const DEBUG_TAG = '@debug-mode';

async function assertInsideViewport(actor: Actor, testId: string): Promise<void> {
  const control = actor.page.locator(sel(testId));
  await expect(control).toBeVisible();
  const box = await control.boundingBox();
  expect(box, `${testId} has a bounding box`).not.toBeNull();
  const viewport = await actor.page.evaluate(() => ({ width: innerWidth, height: innerHeight }));
  expect(box!.x, `${testId} left edge is inside the viewport`).toBeGreaterThanOrEqual(0);
  expect(box!.y, `${testId} top edge is inside the viewport`).toBeGreaterThanOrEqual(0);
  expect(box!.x + box!.width, `${testId} right edge is inside the viewport`).toBeLessThanOrEqual(viewport.width);
  expect(box!.y + box!.height, `${testId} bottom edge is inside the viewport`).toBeLessThanOrEqual(viewport.height);
}

async function assertDesktopDebugGameFits(actor: Actor): Promise<void> {
  await actor.page.setViewportSize({ width: 1440, height: 900 });
  await expect(actor.page.locator(sel('debug-panel'))).toBeVisible();
  await expect.poll(() => actor.page.evaluate(() => window.scrollY === 0
    && document.documentElement.scrollHeight <= window.innerHeight)).toBe(true);
}

async function createDebugRoom(host: Actor, capital = 25_000, duration = 120_000): Promise<string> {
  await host.page.locator(sel('open-create')).click();
  await host.page.locator(sel('debug-create-toggle')).check();
  await host.page.locator(sel('debug-capital')).fill(String(capital));
  await host.page.locator(sel('debug-duration')).selectOption(String(duration));
  await captureScreens(host.page, 'debug-room-create');
  await host.page.setViewportSize({ width: 1440, height: 900 });
  for (const testId of ['debug-create-toggle', 'debug-capital', 'debug-duration', 'create']) {
    await assertInsideViewport(host, testId);
  }
  await host.page.locator(sel('create')).click();
  await expect(host.page.locator(sel('screen-room'))).toBeVisible();
  await expect(host.page.locator(sel('debug-badge'))).toBeVisible();
  await expect.poll(() => host.view?.phase).toBe('lobby');
  return host.page.evaluate(() => JSON.parse(localStorage.getItem('game.room')!).roomId as string);
}

async function debugClick(actor: Actor, testId: string, outcome: 'accepted' | 'rejected' = 'accepted') {
  const revision = actor.view!.revision;
  const ackCount = actor.acks.length;
  await actor.page.locator(sel(testId)).click();
  await expect.poll(() => actor.acks.slice(ackCount).some(ack => ack.outcome === outcome)).toBe(true);
  const ack = actor.acks.slice(ackCount).find(item => item.outcome === outcome)!;
  if (outcome === 'accepted') await expect.poll(() => actor.view?.revision).toBeGreaterThan(revision);
  else expect(actor.view!.revision).toBe(revision);
  return ack;
}

async function debugSync(players: Actor[], expected: Partial<NonNullable<StateView['debug']>>) {
  const revision = Math.max(...players.map(player => player.view!.revision));
  for (const player of players) {
    await expect.poll(() => player.view?.revision).toBeGreaterThanOrEqual(revision);
    expect(player.view!.debug).toMatchObject(expected);
    await expect(player.page.locator(sel('debug-pending-overrides'))).toBeVisible();
  }
}

async function enterGame(players: Actor[], capital = 25_000, duration = 120_000) {
  const room = await createDebugRoom(players[0]!, capital, duration);
  for (const player of players.slice(1)) await join(player, room);
  await start(players);
  await setup(players);
  for (const player of players) {
    await expect(player.page.locator(sel('debug-panel'))).toBeVisible();
    expect(player.view!.economy!.startingCapital).toBe(capital);
    expect(player.view!.debug!.turnDurationMs).toBe(duration);
  }
}

async function captureDebugPanel(actor: Actor): Promise<void> {
  if (process.env['E2E_SCREEN_EVIDENCE'] !== '1') return;
  const dir = process.env['E2E_SCREEN_EVIDENCE_DIR'];
  if (!dir) throw new Error('E2E_SCREEN_EVIDENCE_DIR is required when E2E_SCREEN_EVIDENCE=1');
  mkdirSync(dir, { recursive: true });
  await actor.page.setViewportSize({ width: 1440, height: 900 });
  await expect.poll(() => actor.page.evaluate(() => window.scrollY === 0
    && document.documentElement.scrollHeight <= window.innerHeight)).toBe(true);
  await expect(actor.page.locator(sel('debug-panel'))).toBeVisible();
  await actor.page.screenshot({ path: pathJoin(dir, 'debug-panel-desktop.png'), fullPage: false });
  await actor.page.setViewportSize({ width: 390, height: 844 });
  await actor.page.locator(sel('game-tab-debug')).click();
  await expect(actor.page.locator(sel('debug-sheet-host'))).toBeVisible();
  await actor.page.screenshot({ path: pathJoin(dir, 'debug-panel-mobile.png'), fullPage: false });
  await actor.page.setViewportSize({ width: 1440, height: 900 });
  const producerHead = execFileSync('git', ['rev-parse', 'HEAD'], { encoding: 'utf8' }).trim();
  const versionResponse = await actor.page.request.get(new URL('/version.txt', actor.page.url()).toString());
  if (!versionResponse.ok()) throw new Error(`Unable to read served /version.txt (${versionResponse.status()})`);
  const servedVersion = (await versionResponse.text()).trim();
  if (!servedVersion) throw new Error('Served /version.txt is empty');
  writeFileSync(pathJoin(dir, 'capture-manifest-debug-panel.json'), JSON.stringify({
    producerHead, screen: 'debug-panel', viewports: ['desktop', 'mobile'], servedVersion,
    capturedAtUtc: new Date().toISOString(),
  }, null, 2) + '\n');
}

function overrideEvents(actor: Actor, kind: 'dice' | 'casino' | 'chance') {
  return actor.events.filter(({ event }) => event.type === 'DebugOverrideUsed'
    && (event.payload as { kind: string }).kind === kind);
}

test.beforeEach(() => {
  test.skip(process.env['E2E_DETERMINISTIC'] === '1', 'Debug scenarios require the production CSPRNG stack');
});

test(`${DEBUG_TAG} scenario 1: configured capital derives lap reward on a normal roll`, async ({ actors }) => {
  const players = await actors(2);
  await enterGame(players, 25_000, 120_000);
  const first = await active(players);
  await captureDebugPanel(first);
  const firstBalance = first.view!.balances[first.id]!;
  const firstLogistics = first.view!.board!.cells.find(cell => cell.index === 35)!.asset!;
  await first.page.locator(sel('debug-asset')).selectOption(firstLogistics.assetId);
  await first.page.locator(sel('debug-asset-player')).selectOption(first.id);
  await debugClick(first, `debug-give-asset-${firstLogistics.assetId}`);
  await first.page.locator(sel('debug-cell')).selectOption('35');
  await debugClick(first, 'debug-move-token-35');
  expect(first.view!.positions[first.id]).toBe(35);
  expect(first.view!.turn!.rolled).toBe(true);
  expect(first.view!.balances[first.id]).toBe(firstBalance);
  await action(first, 'EndTurn');
  const other = await active(players);
  const otherPosition = other.view!.positions[other.id]!;
  await other.page.locator(sel('debug-cell')).selectOption(String(otherPosition));
  await debugClick(other, `debug-move-token-${otherPosition}`);
  await action(other, 'EndTurn');

  const roller = await active(players);
  expect(roller.id).toBe(first.id);
  const before = roller.view!.balances[roller.id]!;
  await roller.page.locator(sel('debug-die-1')).fill('3');
  await roller.page.locator(sel('debug-die-2')).fill('3');
  await debugClick(roller, 'debug-set-dice');
  expect(roller.view!.debug!.diceOverride).toEqual([3, 3]);
  const eventCount = roller.events.length;
  await action(roller, 'RollDice');
  expect(roller.view!.positions[roller.id]).toBe(1);
  const lapReward = roller.view!.economy!.lapReward;
  // Source formula: packages/game-core/src/money.ts — 10 * floor(2 * capital / 150).
  expect(lapReward).toBe(10 * Math.floor(2 * 25_000 / 150));
  expect(roller.view!.balances[roller.id]).toBe(before + lapReward);
  expect(roller.events.slice(eventCount).map(({ event }) => event)).toContainEqual({
    type: 'BalanceChanged',
    payload: { playerId: roller.id, delta: lapReward, balance: before + lapReward, reason: 'lap-reward' },
  });
  expect(overrideEvents(roller, 'dice').at(-1)?.event.payload).toMatchObject({ kind: 'dice', value: [3, 3] });
});

test(`${DEBUG_TAG} scenario 2: pending double, casino win and negative chance are shared and consumed`, async ({ actors }) => {
  const players = await actors(3);
  await enterGame(players);
  const setter = await active(players);
  await assertDesktopDebugGameFits(setter);
  await setter.page.locator(sel('debug-die-1')).fill('2');
  await setter.page.locator(sel('debug-die-2')).fill('2');
  await debugClick(setter, 'debug-set-dice');
  await setter.page.locator(sel('debug-casino-result')).selectOption('win');
  await debugClick(setter, 'debug-casino-set');
  await setter.page.locator(sel('debug-chance-card')).selectOption('loss-10');
  await debugClick(setter, 'debug-chance-set');
  await debugSync(players, { diceOverride: [2, 2], casinoOverride: 'win', chanceOverride: 'loss-10' });
  for (const player of players) {
    await expect(player.page.locator(sel('debug-pending-overrides'))).toContainText('2 + 2');
    await expect(player.page.locator(sel('debug-pending-overrides'))).toContainText('Казино: Выигрыш');
    await expect(player.page.locator(sel('debug-pending-overrides'))).toContainText('Шанс: −10% капитала');
  }

  const casinoCell = setter.view!.board!.cells.find(cell => cell.kind === 'casino')!;
  await setter.page.locator(sel('debug-cell')).selectOption(String(casinoCell.index));
  await debugClick(setter, `debug-move-token-${casinoCell.index}`);
  await expect(setter.page.locator(sel('casino-panel'))).toBeVisible();
  const casinoDebugRows = await setter.page.locator('[data-debug="debug-journal-entry"]').count();
  await action(setter, 'casino-bet');
  expect(overrideEvents(setter, 'casino').at(-1)?.event.payload).toMatchObject({ kind: 'casino', value: 'win' });
  await expect(setter.page.locator('[data-debug="debug-journal-entry"]')).toHaveCount(casinoDebugRows + 1);
  expect(setter.view!.debug!.casinoOverride).toBeNull();
  await action(setter, 'EndTurn');

  const chancePlayer = await active(players);
  const chanceCell = chancePlayer.view!.board!.cells.find(cell => cell.kind === 'chance')!;
  await chancePlayer.page.locator(sel('debug-cell')).selectOption(String(chanceCell.index));
  const chanceDebugRows = await chancePlayer.page.locator('[data-debug="debug-journal-entry"]').count();
  await debugClick(chancePlayer, `debug-move-token-${chanceCell.index}`);
  expect(overrideEvents(chancePlayer, 'chance').at(-1)?.event.payload).toMatchObject({ kind: 'chance', value: 'loss-10' });
  await expect(chancePlayer.page.locator('[data-debug="debug-journal-entry"]')).toHaveCount(chanceDebugRows + 2);
  await expect.poll(() => chancePlayer.view!.debug!.chanceOverride).toBeNull();
  if (chancePlayer.view!.charge) await action(chancePlayer, 'pay-charge');
  await action(chancePlayer, 'EndTurn');

  const dicePlayer = await active(players);
  const diceDebugRows = await dicePlayer.page.locator('[data-debug="debug-journal-entry"]').count();
  await action(dicePlayer, 'RollDice');
  expect(overrideEvents(dicePlayer, 'dice').at(-1)?.event.payload).toMatchObject({ kind: 'dice', value: [2, 2] });
  await expect(dicePlayer.page.locator('[data-debug="debug-journal-entry"]')).toHaveCount(diceDebugRows + 1);
  expect(dicePlayer.view!.turn!.pendingBonus).toBe(true);
});

test(`${DEBUG_TAG} scenario 3: houses charge expected rent; debug movement across Start is rolled with no reward`, async ({ actors }) => {
  const players = await actors(3);
  await enterGame(players);
  const owner = await active(players);
  const target = owner.view!.board!.cells.find(cell => cell.index === 6)!.asset!;
  const group = owner.view!.board!.cells.filter(cell => cell.asset?.groupId === target.groupId).map(cell => cell.asset!);
  const logistics = owner.view!.board!.cells.find(cell => cell.index === 35)!.asset!;
  await owner.page.locator(sel('debug-asset')).selectOption(logistics.assetId);
  await owner.page.locator(sel('debug-asset-player')).selectOption(owner.id);
  await debugClick(owner, `debug-give-asset-${logistics.assetId}`);
  for (const asset of group) {
    await owner.page.locator(sel('debug-asset')).selectOption(asset.assetId);
    await owner.page.locator(sel('debug-asset-player')).selectOption(owner.id);
    await debugClick(owner, `debug-give-asset-${asset.assetId}`);
  }
  for (const count of [1, 2]) for (const asset of group) {
    await owner.page.locator(sel('debug-asset')).selectOption(asset.assetId);
    await owner.page.locator(sel('debug-house-count')).selectOption(String(count));
    await debugClick(owner, `debug-set-houses-${asset.assetId}`);
  }
  expect(owner.view!.houses[target.assetId]).toBe(2);
  const balanceBeforeMove = owner.view!.balances[owner.id]!;
  await owner.page.locator(sel('debug-cell')).selectOption('35');
  await debugClick(owner, 'debug-move-token-35');
  expect(owner.view!.turn!.rolled).toBe(true);
  expect(owner.view!.turn!.pendingBonus).toBe(false);
  expect(owner.view!.turn!.doublesStreak).toBe(0);
  expect(owner.view!.balances[owner.id]).toBe(balanceBeforeMove);
  await action(owner, 'EndTurn');

  const renter = await active(players);
  await renter.page.locator(sel('debug-die-1')).fill('2');
  await renter.page.locator(sel('debug-die-2')).fill('4');
  await debugClick(renter, 'debug-set-dice');
  const eventCount = renter.events.length;
  await action(renter, 'RollDice');
  expect(renter.view!.positions[renter.id]).toBe(6);
  expect(renter.view!.rent!.amount).toBe(10 * Math.floor(renter.view!.board!.cells[6]!.asset!.price * 35 / 1000));
  expect(renter.events.slice(eventCount).map(({ event }) => event)).toContainEqual({
    type: 'DebugOverrideUsed', payload: { kind: 'dice', value: [2, 4] },
  });
  await action(renter, 'pay-rent');
  await action(renter, 'EndTurn');

  const third = await active(players);
  const sameCell = third.view!.positions[third.id]!;
  await third.page.locator(sel('debug-cell')).selectOption(String(sameCell));
  await debugClick(third, `debug-move-token-${sameCell}`);
  await action(third, 'EndTurn');
  expect(owner.view!.positions[owner.id]).toBe(35);
  const beforeCross = owner.view!.balances[owner.id]!;
  await owner.page.locator(sel('debug-cell')).selectOption('5');
  await debugClick(owner, 'debug-move-token-5');
  expect(owner.view!.positions[owner.id]).toBe(5);
  expect(owner.view!.turn!.rolled).toBe(true);
  expect(owner.view!.turn!.pendingBonus).toBe(false);
  expect(owner.view!.turn!.doublesStreak).toBe(0);
  expect(owner.view!.balances[owner.id]).toBe(beforeCross);
  expect(owner.view!.purchase).toMatchObject({ playerId: owner.id, cell: 5 });
  await expect(owner.page.locator(sel('purchase'))).toBeVisible();
});

test(`${DEBUG_TAG} scenario 4: money changes are accepted and insufficient take is explained`, async ({ actors }) => {
  const players = await actors(2);
  await enterGame(players);
  const actor = await active(players);
  const initial = actor.view!.balances[actor.id]!;
  const amount = actor.page.locator(sel(`debug-money-amount-${actor.id}`));
  await amount.fill('2000');
  await debugClick(actor, `debug-money-give-${actor.id}`);
  expect(actor.view!.balances[actor.id]).toBe(initial + 2000);
  await amount.fill('1000');
  await debugClick(actor, `debug-money-take-${actor.id}`);
  expect(actor.view!.balances[actor.id]).toBe(initial + 1000);
  await amount.fill(String(initial + 2000));
  const rejection = await debugClick(actor, `debug-money-take-${actor.id}`, 'rejected');
  expect(rejection.error?.code).toBe('INSUFFICIENT_FUNDS');
  await expect(actor.page.locator(sel('debug-rejection-reasons'))).toBeVisible();
  const inlineReason = actor.page.locator(sel('debug-rejection-INSUFFICIENT_FUNDS-0'));
  await expect(inlineReason).toBeVisible();
  await expect(inlineReason).toHaveText('У игрока недостаточно средств.');
  await expect(inlineReason).not.toContainText('INSUFFICIENT_FUNDS');
});

test(`${DEBUG_TAG} scenario 5: pause displays remaining time and resume restarts the deadline`, async ({ actors }) => {
  const players = await actors(2);
  await enterGame(players, 25_000, 120_000);
  const actor = await active(players);
  await debugClick(actor, 'debug-pause');
  expect(actor.view!.debug!.pausedRemainingMs).toBeGreaterThan(0);
  await expect(actor.page.locator(sel('debug-paused-time'))).toBeVisible();
  const paused = actor.view!.debug!.pausedRemainingMs!;
  const resume = await debugClick(actor, 'debug-pause');
  expect(resume.outcome).toBe('accepted');
  const ackTime = Date.now();
  expect(actor.view!.debug!.pausedRemainingMs).toBeNull();
  const deadline = actor.view!.turn!.deadline;
  expect(Math.abs((deadline - ackTime) - paused)).toBeLessThanOrEqual(2_000);
  await expect.poll(() => deadline - Date.now()).toBeLessThan(paused);
});

test(`${DEBUG_TAG} scenario 6: paused state and overrides survive server restart`, async ({ actors, baseURL }) => {
  const players = await actors(2);
  await enterGame(players, 25_000, 120_000);
  const actor = await active(players);
  await actor.page.locator(sel('debug-die-1')).fill('3');
  await actor.page.locator(sel('debug-die-2')).fill('4');
  await debugClick(actor, 'debug-set-dice');
  await actor.page.locator(sel('debug-casino-result')).selectOption('win');
  await debugClick(actor, 'debug-casino-set');
  await actor.page.locator(sel('debug-chance-card')).selectOption('loss-5');
  await debugClick(actor, 'debug-chance-set');
  await debugClick(actor, 'debug-pause');
  const expected: Partial<NonNullable<StateView['debug']>> = {
    diceOverride: [3, 4], casinoOverride: 'win', chanceOverride: 'loss-5',
    pausedRemainingMs: actor.view!.debug!.pausedRemainingMs,
  };
  await debugSync(players, expected);
  const firstReading = await actor.page.locator(sel('debug-paused-time')).innerText();
  const pendingDisplays = await Promise.all(players.map(player => player.page.locator(sel('debug-pending-overrides')).innerText()));
  expect(new Set(pendingDisplays).size).toBe(1);
  const firstReadingAt = Date.now();
  const welcomes = players.map(player => player.welcomes.length);
  execFileSync('bash', ['-lc', process.env['E2E_RESTART_COMMAND'] ?? "sg docker -c 'docker compose -p s1-e2e restart server'"], { stdio: 'pipe' });
  await expect.poll(async () => {
    const response = await actor.page.request.get(new URL('/api/health', baseURL!).toString());
    return response.ok() && (await response.json()).status === 'ok';
  }, { timeout: 30_000 }).toBe(true);
  for (let index = 0; index < players.length; index++) {
    const player = players[index]!;
    await expect.poll(() => player.welcomes.length).toBeGreaterThan(welcomes[index]!);
    expect(player.view!.debug).toMatchObject(expected);
    expect(player.view!.debug!.pausedRemainingMs).toBe(expected.pausedRemainingMs);
    expect(await player.page.locator(sel('debug-pending-overrides')).innerText()).toBe(pendingDisplays[index]);
    await expect(player.page.locator(sel('offline'))).toHaveCount(0);
  }
  await expect.poll(() => Date.now() - firstReadingAt, { timeout: 10_000 }).toBeGreaterThanOrEqual(5_000);
  const secondReading = await actor.page.locator(sel('debug-paused-time')).innerText();
  expect(secondReading).toBe(firstReading);
  const pausedRemainingMs = expected.pausedRemainingMs!;
  const resume = await debugClick(actor, 'debug-pause');
  expect(resume.outcome).toBe('accepted');
  const ackTime = Date.now();
  expect(actor.view!.debug!.pausedRemainingMs).toBeNull();
  const remainingAtResume = actor.view!.turn!.deadline - ackTime;
  expect(Math.abs(remainingAtResume - pausedRemainingMs)).toBeLessThanOrEqual(2_000);
  await expect.poll(() => actor.view!.turn!.deadline - Date.now(), { timeout: 5_000 }).toBeLessThan(remainingAtResume - 2_000);
});

test(`${DEBUG_TAG} scenario 7: ordinary rooms expose no debug UI and reject all protocol commands`, async ({ actors }) => {
  const players = await actors(2);
  const room = await createRoom(players[0]!);
  await join(players[1]!, room);
  for (const player of players) {
    await expect(player.page.locator(sel('debug-badge'))).toHaveCount(0);
    await expect(player.page.locator(sel('debug-panel'))).toHaveCount(0);
  }
  await start(players);
  await setup(players);
  for (const player of players) {
    await expect(player.page.locator(sel('debug-badge'))).toHaveCount(0);
    await expect(player.page.locator(sel('debug-panel'))).toHaveCount(0);
  }
  const actor = await active(players);
  const revision = actor.view!.revision;
  const commands = [
    ['DebugSetDice', { d1: 2, d2: 3 }], ['DebugSetCasino', { result: 'win' }],
    ['DebugSetChance', { card: 'gain-5' }], ['DebugPause', null], ['DebugResume', null],
    ['DebugMoveToken', { cell: 0 }], ['DebugAdjustMoney', { playerId: actor.id, delta: 10 }],
    ['DebugGiveAsset', { assetId: actor.view!.board!.cells.find(cell => cell.asset)!.asset!.assetId, playerId: actor.id }],
    ['DebugSetHouses', { assetId: actor.view!.board!.cells.find(cell => cell.kind === 'monopoly')!.asset!.assetId, count: 0 }],
  ] as const;
  for (const [index, [type, payload]] of commands.entries()) {
    const ackCount = actor.acks.length;
    await sendRaw(actor, { t: 'Command', commandId: `ordinary-debug-${index}`, type,
      expected: { kind: 'revision', revision: actor.view!.revision }, payload });
    await expect.poll(() => actor.acks.length).toBeGreaterThan(ackCount);
    expect(actor.acks.slice(ackCount).at(-1)).toMatchObject({ outcome: 'rejected', error: { code: 'NOT_DEBUG_ROOM' } });
    expect(actor.view!.revision).toBe(revision);
  }
});
