import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join as pathJoin } from 'node:path';
import { test, expect, sel, active, join, start, setup, type Actor } from './helpers';
import { load, click } from './fixture-helpers';
import { cellRect } from '../apps/client/src/widgets/board/layout';

/**
 * Seeded fixture execution contract (one test case per freshly started fixture stack):
 * - chance gain, seed 16: first RollDice entropy block (four words) is [4,3] and draws gain-5; after the turn passes, a second real RollDice succeeds for the next player.
 * - chance loss charge, seed 4: one RollDice entropy block (four words); DiceRolled [6,1], then ChanceDrawn loss-5.
 * - casino result, seed 4: one PlaceCasinoBet entropy block (four words); CasinoResolved won=true.
 * - casino decision, seed 4: no entropy blocks (fixture snapshot only).
 * - jail choice, seed 4: no entropy blocks (fixture snapshot only; action clicks are trial-only).
 * The server entropy stream is shared and advances across accepted commands. Do not combine cases in one stack.
 */
const expectedSeedByCase: Record<string, string> = {
  'chance gain': '16',
  'chance loss charge': '4',
  'casino result': '4',
  'casino decision': '4',
  'jail choice': '4',
};

// Derived in measure(): each floor is one below the count of cell centres outside the measured sheet rect.
// These expected counts are recorded with the measured rect/centres in responsive evidence.
const uncoveredFloors = {
  'chance-gain': 20,
  'chance-loss-charge': 14,
  'casino-result': 20,
  'casino-decision': 26,
  'jail-choice': 28,
} as const;

test.beforeEach(({}, info) => {
  const stagingE8 = info.title.startsWith('E8 staging:');
  if (stagingE8) {
    test.skip(process.env['E2E_STAGING_E8'] !== '1', 'Requires explicit staging E8 run');
    return;
  }
  test.skip(process.env['E2E_FIXTURES'] !== '1', 'Requires isolated fixture stack');
  const expectedSeed = Object.entries(expectedSeedByCase).find(([name]) => info.title.includes(name))?.[1];
  if (expectedSeed) {
    test.skip(process.env['E2E_TEST_SEED'] !== expectedSeed,
      `${info.title}: requires E2E_TEST_SEED=${expectedSeed}; seed sequence drifted: re-derive E2E_TEST_SEED`);
  }
});

type BoardSample = Awaited<ReturnType<typeof sampleBoardCanvas>>;

async function sampleBoardCanvas(page: Actor['page']) {
  const canvas = page.locator(sel('board-canvas'));
  await expect(canvas).toBeVisible();
  await expect(canvas).toHaveAttribute('data-board-size', '660');
  await canvas.evaluate(element => new Promise<void>(resolve => requestAnimationFrame(() => requestAnimationFrame(() => resolve()))));
  const box = await canvas.boundingBox();
  expect(box, 'board canvas has a measurable box').not.toBeNull();
  const png = (await canvas.screenshot()).toString('base64');
  const points: Array<[number, number]> = Array.from({ length: 40 }, (_, cell) => {
    const rect = cellRect(cell, 660);
    return [(rect.x + rect.width / 2) / 660, (rect.y + rect.height / 2) / 660];
  });
  return page.evaluate(async ({ encoded, points, box }) => {
    const image = new Image();
    image.src = `data:image/png;base64,${encoded}`;
    await image.decode();
    const sample = document.createElement('canvas');
    sample.width = image.width; sample.height = image.height;
    const context = sample.getContext('2d')!;
    context.drawImage(image, 0, 0);
    const rgba = points.map(([x, y]) => [...context.getImageData(Math.floor(image.width * x), Math.floor(image.height * y), 1, 1).data]);
    const opaqueSamples = rgba.filter(pixel => pixel[3] === 255).length;
    const distinctColors = new Set(rgba.map(pixel => pixel.slice(0, 3).join(','))).size;
    const canvasElement = document.querySelector('[data-testid="board-canvas"]')!;
    const bounds = canvasElement.getBoundingClientRect();
    const cellCenters = points.map(([x, y]) => ({ x: bounds.left + bounds.width * x, y: bounds.top + bounds.height * y }));
    const uncoveredIndices = points.flatMap(([x, y], index) => {
      const hit = document.elementFromPoint(cellCenters[index]!.x, cellCenters[index]!.y);
      return hit !== null && (hit === canvasElement || canvasElement.contains(hit)) ? [index] : [];
    });
    return { box, samples: rgba.length, opaqueSamples, distinctColors, rgba, cellCenters, uncoveredIndices };
  }, { encoded: png, points, box: box! });
}

async function responsiveGeometry(page: Actor['page'], selector: string) {
  await page.evaluate(() => new Promise<void>(resolve => requestAnimationFrame(() => requestAnimationFrame(() => resolve()))));
  return page.locator(selector).first().evaluate(element => {
    const root = element.closest('.ds-dialog') ?? element.closest('.game-dialogs') ?? element;
    const rect = root.getBoundingClientRect();
    const style = getComputedStyle(root);
    return { x: rect.x, y: rect.y, right: rect.right, width: rect.width, bottom: rect.bottom,
      viewportWidth: innerWidth, viewportHeight: innerHeight, position: style.position,
      transform: style.transform, overflowX: style.overflowX, overflowY: style.overflowY,
      scrollHeight: root.scrollHeight, clientHeight: root.clientHeight,
      documentWidth: Math.max(document.documentElement.scrollWidth, document.body.scrollWidth) };
  });
}

async function assertChargeReachable(page: Actor['page'], width: number, height: number, checkpoint: string) {
  await page.setViewportSize({ width, height });
  const card = page.locator(sel('bank-charge'));
  await expect(card).toBeVisible();
  const scroll = await card.evaluate(element => {
    element.scrollTop = element.scrollHeight;
    return { top: element.scrollTop, max: element.scrollHeight - element.clientHeight };
  });
  expect(scroll.top, `${checkpoint}: charge card scrolled to its bottom`).toBe(scroll.max);
  const lastAction = card.locator(sel('charge-manage-assets'));
  await expect(lastAction).toBeVisible();
  await expect(lastAction).toBeInViewport();
  const bounds = await lastAction.boundingBox();
  expect(bounds, `${checkpoint}: last charge action has a measurable box`).not.toBeNull();
  expect(bounds!.y, `${checkpoint}: last charge action starts inside viewport`).toBeGreaterThanOrEqual(0);
  expect(bounds!.y + bounds!.height, `${checkpoint}: last charge action ends inside viewport`).toBeLessThanOrEqual(height);
  await lastAction.click({ trial: true });
  return { viewport: { width, height }, scrollTop: scroll.top, scrollMax: scroll.max, lastAction: bounds };
}

type ResponsiveOptions = {
  transformReset?: boolean;
  assertUnclippedHost?: boolean;
  chargeReachability?: boolean;
  uncoveredFloor: number;
  onMobileCheckpoint?: (state: string) => Promise<void>;
};

function distinctColors(board: BoardSample, indices: readonly number[]) {
  return new Set(indices.map(index => board.rgba[index]!.slice(0, 3).join(','))).size;
}

async function exerciseMobileLayouts(page: Actor['page'], selector: string, name: string, options: ResponsiveOptions) {
  const screenshots: Array<{ state: string; path: string; geometry: Awaited<ReturnType<typeof responsiveGeometry>>; board?: Awaited<ReturnType<typeof sampleBoardCanvas>> }> = [];
  const measurements: Record<string, unknown> = {};
  const mobileBoards: Array<{ state: string; board: BoardSample; geometryMeasure: Record<string, unknown> }> = [];
  const pixelComparisons: Array<Record<string, unknown>> = [];
  const measure = async (state: string) => {
    await expect(page.locator(selector).first()).toBeVisible();
    const geometry = await responsiveGeometry(page, selector);
    let board: Awaited<ReturnType<typeof sampleBoardCanvas>> | undefined;
    if ((geometry.viewportWidth === 390 && geometry.viewportHeight === 844) || geometry.viewportWidth >= 1024) {
      board = await sampleBoardCanvas(page);
      measurements[state] = { geometry, board };
    } else {
      measurements[state] = { geometry };
    }
    const dir = process.env['E2E_RESPONSIVE_EVIDENCE_DIR'];
    if (dir) {
      mkdirSync(dir, { recursive: true });
      const path = pathJoin(dir, `${name}-${state}.png`);
      await page.screenshot({ path, fullPage: false });
      screenshots.push({ state, path, geometry, ...(board === undefined ? {} : { board }) });
      writeFileSync(pathJoin(dir, `${name}-geometry-progress.json`), JSON.stringify({ ...measurements, screenshots }, null, 2) + '\n');
    }
    if (board !== undefined) {
      expect(board.opaqueSamples, `${name} ${state}: all 40 sampled board cells are opaque`).toBe(40);
    }
    if (geometry.viewportWidth === 390) {
      if (options.transformReset) expect(geometry.transform, `${name} ${state}: mobile sheet cancels desktop centring`).toBe('none');
      expect(geometry.x, `${name} ${state}: left edge inside mobile viewport`).toBeGreaterThanOrEqual(0);
      expect(geometry.right, `${name} ${state}: right edge inside mobile viewport`).toBeLessThanOrEqual(390);
      expect(geometry.y, `${name} ${state}: top edge inside mobile viewport`).toBeGreaterThanOrEqual(0);
      expect(geometry.bottom, `${name} ${state}: bottom edge inside mobile viewport`).toBeLessThanOrEqual(geometry.viewportHeight);
      expect(geometry.documentWidth, `${name} ${state}: no horizontal page scroll`).toBeLessThanOrEqual(390);
      if (options.assertUnclippedHost) {
        expect(geometry.overflowX, `${name} ${state}: fixed host does not clip horizontally`).toBe('visible');
        expect(geometry.overflowY, `${name} ${state}: fixed host does not clip vertically`).toBe('visible');
      }
      if (board !== undefined) {
        const geometricallyUncoveredIndices = board.cellCenters.flatMap((center, index) =>
          center.x < geometry.x || center.x > geometry.right || center.y < geometry.y || center.y > geometry.bottom ? [index] : []);
        const derivedFloor = geometricallyUncoveredIndices.length - 1;
        expect(derivedFloor, `${name} ${state}: measured sheet rect vs cellRect centres derives expected floor ${options.uncoveredFloor}`)
          .toBe(options.uncoveredFloor);
        expect(board.uncoveredIndices.length, `${name} ${state}: uncovered U from elementFromPoint meets geometry-derived floor ${derivedFloor}`)
          .toBeGreaterThanOrEqual(derivedFloor);
        const geometryMeasure = { surfaceRect: { x: geometry.x, y: geometry.y, right: geometry.right, bottom: geometry.bottom },
          cellCenters: board.cellCenters, geometricallyUncoveredCellIndices: geometricallyUncoveredIndices, derivedFloor };
        mobileBoards.push({ state, board, geometryMeasure });
      }
      await options.onMobileCheckpoint?.(state);
    }
    if (state === 'desktop-1440x900' || state === 'desktop-1920x1080') {
      expect((geometry.x + geometry.right) / 2, `${name} ${state}: desktop horizontal centring`).toBeCloseTo(geometry.viewportWidth / 2, 0);
      expect((geometry.y + geometry.bottom) / 2, `${name} ${state}: desktop vertical centring`).toBeCloseTo(geometry.viewportHeight / 2, 0);
    }
    return { geometry, ...(board === undefined ? {} : { board }) };
  };

  await page.setViewportSize({ width: 390, height: 844 });
  const direct = await measure('direct-390x844');
  await page.setViewportSize({ width: 1440, height: 900 });
  const desktop = await measure('desktop-1440x900');
  const desktopBoard = desktop.board!;
  await page.setViewportSize({ width: 1920, height: 1080 });
  const largeDesktop = await measure('desktop-1920x1080');
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.setViewportSize({ width: 390, height: 844 });
  const desktopResize = await measure('resize-1440x900-to-390x844');
  await page.setViewportSize({ width: 844, height: 390 });
  const landscape = await measure('landscape-844x390');
  await page.setViewportSize({ width: 390, height: 844 });
  const rotation = await measure('rotation-844x390-to-390x844');
  const desktopSamples = desktopBoard;
  for (const { state, board, geometryMeasure } of mobileBoards) {
    const mobileDistinct = distinctColors(board, board.uncoveredIndices);
    const desktopDistinct = distinctColors(desktopSamples, board.uncoveredIndices);
    expect(mobileDistinct, `${name} ${state}: uncovered mobile distinct colours ${mobileDistinct} >= same-cell desktop 1440x900 distinct colours ${desktopDistinct}`)
      .toBeGreaterThanOrEqual(desktopDistinct);
    pixelComparisons.push({ state, uncoveredCellIndices: board.uncoveredIndices,
      uncoveredDistinctColors: mobileDistinct, sameCellDesktopDistinctColors: desktopDistinct,
      geometryMeasure, uncoveredFloor: options.uncoveredFloor });
  }
  if (options.chargeReachability) {
    const reachability = [
      await assertChargeReachable(page, 390, 844, `${name} 390x844`),
      await assertChargeReachable(page, 390, 664, `${name} 390x664`),
      await assertChargeReachable(page, 390, 520, `${name} 390x520`),
      await assertChargeReachable(page, 844, 390, `${name} 844x390 landscape`),
    ];
    const dir = process.env['E2E_RESPONSIVE_EVIDENCE_DIR'];
    if (dir) writeFileSync(pathJoin(dir, `${name}-charge-reachability.json`), JSON.stringify(reachability, null, 2) + '\n');
  }
  const dir = process.env['E2E_RESPONSIVE_EVIDENCE_DIR'];
  if (dir) {
    mkdirSync(dir, { recursive: true });
    writeFileSync(pathJoin(dir, `${name}-geometry.json`), JSON.stringify({ direct, desktop, desktopBoard,
      largeDesktop, desktopResize, landscape, rotation, screenshots, pixelComparisons }, null, 2) + '\n');
  }
}

async function chanceCard(players: Actor[], outcome: 'gain-5' | 'loss-5'): Promise<Actor> {
  await Promise.all(players.map(player => player.page.setViewportSize({ width: 390, height: 844 })));
  await load(players, 'chance-liquidation');
  const actor = await active(players);
  await click(players, actor, 'RollDice');
  const rollEvent = actor.events.findLast(entry => entry.event.type === 'DiceRolled');
  expect(rollEvent, `${outcome}: seed sequence drifted: re-derive E2E_TEST_SEED`).toBeDefined();
  const roll = rollEvent!.event.payload as { playerId: string; dice: number[] };
  const drawnEvent = actor.events.findLast(entry => entry.event.type === 'ChanceDrawn');
  expect(drawnEvent, `${outcome}: seed sequence drifted: re-derive E2E_TEST_SEED`).toBeDefined();
  const drawn = drawnEvent!.event.payload as { playerId: string; card: string };
  expect(roll, `${outcome}: seed sequence drifted: re-derive E2E_TEST_SEED`).toMatchObject({ playerId: actor.id, dice: outcome === 'gain-5' ? [4, 3] : [6, 1] });
  expect(drawn, `${outcome}: seed sequence drifted: re-derive E2E_TEST_SEED`).toMatchObject({ playerId: actor.id, card: outcome });
  return actor;
}

async function injectSyntheticReveal(page: Actor['page']) {
  await page.locator('.game-dialogs').evaluate(dialogs => {
    const reveal = document.createElement('section');
    reveal.dataset.testid = 'special-event-reveal';
    reveal.textContent = 'Synthetic reveal for sheet co-occurrence coverage';
    dialogs.append(reveal);
  });
  await expect(page.locator(sel('special-event-reveal'))).toBeVisible();
}

async function casinoOutcome(players: Actor[]) {
  await Promise.all(players.map(player => player.page.setViewportSize({ width: 390, height: 844 })));
  await load(players, 'casino-decision');
  const actor = await active(players);
  await click(players, actor, 'casino-bet');
  const resolvedEvent = actor.events.findLast(entry => entry.event.type === 'CasinoResolved');
  expect(resolvedEvent, 'casino result: seed sequence drifted: re-derive E2E_TEST_SEED').toBeDefined();
  const resolved = resolvedEvent!.event.payload as { won: boolean };
  expect(resolved.won, 'casino result: seed sequence drifted: re-derive E2E_TEST_SEED').toBe(true);
  await expect(actor.page.locator(sel('special-event-reveal'))).toBeVisible();
  await exerciseMobileLayouts(actor.page, '.game-dialogs', `casino-result-${resolved.won ? 'win' : 'loss'}`, { uncoveredFloor: uncoveredFloors['casino-result'] });
}

test('stage 6 mobile: casino result keeps its reveal and board in bounds', async ({ actors }) => {
  const players = await actors(3);
  await casinoOutcome(players);
});

test('stage 6 mobile: chance gain keeps its reveal and board in bounds', async ({ actors }) => {
  const players = await actors(3);
  const actor = await chanceCard(players, 'gain-5');
  await expect(actor.page.locator(sel('special-event-reveal'))).toBeVisible();
  await expect(actor.page.locator(sel('bank-charge'))).toHaveCount(0);
  await exerciseMobileLayouts(actor.page, '.game-dialogs', 'chance-gain', { uncoveredFloor: uncoveredFloors['chance-gain'] });

  if (actor.view?.turn?.playerId === actor.id && actor.view.turn.rolled) await click(players, actor, 'EndTurn');
  const next = await active(players);
  expect(next.id, 'chance turn passed to another player').not.toBe(actor.id);
  expect(next.view!.turn).toMatchObject({ playerId: next.id, rolled: false });
  await expect(next.page.locator(sel('special-event-reveal'))).toBeVisible();
  await expect(next.page.locator(sel('RollDice'))).toBeEnabled();
  const nextStart = next.events.length;
  await click(players, next, 'RollDice');
  const nextRoll = next.events.slice(nextStart).findLast(entry => entry.event.type === 'DiceRolled')?.event;
  expect(nextRoll?.payload, 'the next player can execute the enabled RollDice action').toMatchObject({ playerId: next.id });
});

test('stage 6 mobile: chance loss charge keeps its sheet and board in bounds', async ({ actors }) => {
  const players = await actors(3);
  const actor = await chanceCard(players, 'loss-5');
  await expect(actor.page.locator(sel('special-event-reveal'))).toBeVisible();
  await expect(actor.page.locator(sel('bank-charge'))).toBeVisible();
  await exerciseMobileLayouts(actor.page, '.game-dialogs', 'chance-loss-charge', {
    transformReset: true,
    assertUnclippedHost: true,
    chargeReachability: true,
    uncoveredFloor: uncoveredFloors['chance-loss-charge'],
  });
});

test('E8 staging: debug chance loss charge remains reachable on mobile', async ({ actors }) => {
  const sha = process.env['E8_STAGING_SHA'];
  const evidenceDir = process.env['E2E_RESPONSIVE_EVIDENCE_DIR'];
  if (!sha || !/^[0-9a-f]{40}$/.test(sha) || !evidenceDir) throw new Error('E8_STAGING_SHA and E2E_RESPONSIVE_EVIDENCE_DIR are required');
  mkdirSync(evidenceDir, { recursive: true });
  const players = await actors(2);
  const host = players[0]!;
  await Promise.all(players.map(player => player.page.setViewportSize({ width: 390, height: 844 })));
  await host.page.locator(sel('open-create')).click();
  await host.page.locator(sel('debug-create-toggle')).check();
  await host.page.locator(sel('debug-capital')).fill('25000');
  await host.page.locator(sel('debug-duration')).selectOption('120000');
  await host.page.locator(sel('create')).click();
  await expect(host.page.locator(sel('screen-room'))).toBeVisible();
  await expect(host.page.locator(sel('debug-badge'))).toBeVisible();
  const version = await host.page.request.get(new URL('/version.txt', host.page.url()).toString());
  expect(version.ok()).toBe(true);
  expect((await version.text()).trim()).toBe(sha);
  const roomId = await host.page.evaluate(() => JSON.parse(localStorage.getItem('game.room')!).roomId as string);
  await join(players[1]!, roomId);
  await start(players);
  await setup(players);
  const actor = await active(players);
  await actor.page.locator(sel('game-tab-debug')).click();
  await expect(actor.page.locator(sel('debug-sheet-host'))).toBeVisible();
  const chanceCell = actor.view!.board!.cells.find(cell => cell.kind === 'chance')!;
  const setAckCount = actor.acks.length;
  await actor.page.locator(sel('debug-chance-card')).selectOption('loss-5');
  await actor.page.locator(sel('debug-chance-set')).click();
  await expect.poll(() => actor.acks.slice(setAckCount).some(ack => ack.outcome === 'accepted')).toBe(true);
  expect(actor.view!.debug!.chanceOverride).toBe('loss-5');
  const moveAckCount = actor.acks.length;
  await actor.page.locator(sel('debug-cell')).selectOption(String(chanceCell.index));
  await actor.page.locator(sel(`debug-move-token-${chanceCell.index}`)).click();
  await expect.poll(() => actor.acks.slice(moveAckCount).some(ack => ack.outcome === 'accepted')).toBe(true);
  expect(actor.view!.positions[actor.id]).toBe(chanceCell.index);
  await expect(actor.page.locator(sel('special-event-reveal'))).toBeVisible();
  await expect(actor.page.locator(sel('bank-charge'))).toBeVisible();
  expect(actor.view!.charge).toBeTruthy();
  expect(actor.view!.debug!.chanceOverride).toBeNull();
  expect(actor.events.map(({ event }) => event)).toContainEqual({
    type: 'DebugOverrideUsed', payload: { kind: 'chance', value: 'loss-5' },
  });
  expect(actor.events.some(({ event }) => event.type === 'ChanceDrawn'
    && (event.payload as { card: string }).card === 'loss-5')).toBe(true);
  await actor.page.locator(sel('game-tab-board')).click();
  await expect(actor.page.locator(sel('board-canvas'))).toBeVisible();
  const name = `e8-${sha}-chance-loss-charge`;
  await exerciseMobileLayouts(actor.page, '.game-dialogs', name, {
    transformReset: true,
    assertUnclippedHost: true,
    chargeReachability: true,
    uncoveredFloor: 18,
  });
  await actor.page.setViewportSize({ width: 390, height: 844 });
  await expect(actor.page.locator(sel('bank-charge'))).toBeVisible();
  await expect(actor.page.locator(sel('charge-manage-assets'))).toBeVisible();
  const screenshot = pathJoin(evidenceDir, `${name}-390x844.png`);
  await actor.page.screenshot({ path: screenshot, fullPage: false });
  const geometry = JSON.parse(readFileSync(pathJoin(evidenceDir, `${name}-geometry.json`), 'utf8')) as Record<string, unknown>;
  const chargeReachability = JSON.parse(readFileSync(pathJoin(evidenceDir, `${name}-charge-reachability.json`), 'utf8')) as unknown;
  writeFileSync(pathJoin(evidenceDir, `${name}-metrics.json`), JSON.stringify({
    stagingSha: sha,
    viewport: { width: 390, height: 844 },
    screenshot: pathJoin(evidenceDir, `${name}-390x844.png`),
    geometry,
    chargeReachability,
  }, null, 2) + '\n');
});

test('stage 6 mobile: casino decision keeps its dialog and board in bounds', async ({ actors }) => {
  const players = await actors(3);
  await load(players, 'casino-decision');
  const actor = await active(players);
  await expect(actor.page.locator(sel('casino-panel'))).toBeVisible();
  await injectSyntheticReveal(actor.page);
  await exerciseMobileLayouts(actor.page, '.game-dialogs', 'casino-decision', {
    transformReset: true,
    assertUnclippedHost: true,
    uncoveredFloor: uncoveredFloors['casino-decision'],
  });
});

test('stage 6 mobile: jail choice keeps its actions and board in bounds', async ({ actors }) => {
  const players = await actors(3);
  await Promise.all(players.map(player => player.page.setViewportSize({ width: 390, height: 844 })));
  await load(players, 'jail-choice');
  const prisoner = await active(players);
  await expect(prisoner.page.locator(sel('special-event-reveal'))).toHaveCount(0);
  await expect(prisoner.page.locator(sel('jail-choice'))).toBeVisible();
  await injectSyntheticReveal(prisoner.page);
  await exerciseMobileLayouts(prisoner.page, '.game-dialogs', 'jail-choice', {
    transformReset: true,
    assertUnclippedHost: true,
    uncoveredFloor: uncoveredFloors['jail-choice'],
    onMobileCheckpoint: async state => {
      for (const action of ['jail-roll', 'jail-pay-fee']) {
        const button = prisoner.page.locator(sel(action));
        await expect(button, `jail-choice ${state}: ${action} is visible`).toBeVisible();
        await expect(button, `jail-choice ${state}: ${action} is actionable`).toBeEnabled();
        await button.click({ trial: true });
      }
    },
  });
});
