import { mkdirSync, writeFileSync } from 'node:fs';
import { join as pathJoin } from 'node:path';
import { test, expect, sel, active, type Actor } from './helpers';
import { load, click } from './fixture-helpers';
import { cellRect } from '../apps/client/src/widgets/board/layout';

test.beforeEach(() => test.skip(process.env['E2E_FIXTURES'] !== '1', 'Requires isolated fixture stack'));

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
    return { box, samples: rgba.length, opaqueSamples, distinctColors, rgba };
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
      transform: style.transform, documentWidth: Math.max(document.documentElement.scrollWidth, document.body.scrollWidth) };
  });
}

async function assertChargeReachable(page: Actor['page'], height: number, checkpoint: string) {
  await page.setViewportSize({ width: 390, height });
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
  return { viewport: { width: 390, height }, scrollTop: scroll.top, scrollMax: scroll.max, lastAction: bounds };
}

async function exerciseMobileLayouts(page: Actor['page'], selector: string, name: string, sheet = false) {
  const screenshots: Array<{ state: string; path: string; geometry: Awaited<ReturnType<typeof responsiveGeometry>>; board?: Awaited<ReturnType<typeof sampleBoardCanvas>> }> = [];
  const measurements: Record<string, unknown> = {};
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
      expect(board.distinctColors, `${name} ${state}: sampled board cells are drawn`).toBeGreaterThanOrEqual(8);
    }
    if (geometry.viewportWidth === 390) {
      expect(geometry.x, `${name} ${state}: left edge inside mobile viewport`).toBeGreaterThanOrEqual(0);
      expect(geometry.right, `${name} ${state}: right edge inside mobile viewport`).toBeLessThanOrEqual(390);
      expect(geometry.y, `${name} ${state}: top edge inside mobile viewport`).toBeGreaterThanOrEqual(0);
      expect(geometry.bottom, `${name} ${state}: bottom edge inside mobile viewport`).toBeLessThanOrEqual(geometry.viewportHeight);
      expect(geometry.documentWidth, `${name} ${state}: no horizontal page scroll`).toBeLessThanOrEqual(390);
      if (sheet) expect(['none', 'matrix(1, 0, 0, 1, 0, 0)'], `${name} ${state}: mobile sheet cancels desktop centring`)
        .toContain(geometry.transform);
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
  if (sheet) {
    const reachability = [
      await assertChargeReachable(page, 844, `${name} 390x844`),
      await assertChargeReachable(page, 664, `${name} 390x664`),
      await assertChargeReachable(page, 520, `${name} 390x520`),
    ];
    const dir = process.env['E2E_RESPONSIVE_EVIDENCE_DIR'];
    if (dir) writeFileSync(pathJoin(dir, `${name}-charge-reachability.json`), JSON.stringify(reachability, null, 2) + '\n');
  }
  const dir = process.env['E2E_RESPONSIVE_EVIDENCE_DIR'];
  if (dir) {
    mkdirSync(dir, { recursive: true });
    writeFileSync(pathJoin(dir, `${name}-geometry.json`), JSON.stringify({ direct, desktop, desktopBoard,
      largeDesktop, desktopResize, landscape, rotation, screenshots }, null, 2) + '\n');
  }
}

async function chanceCard(players: Actor[], outcome: 'gain-5' | 'loss-5'): Promise<Actor> {
  await Promise.all(players.map(player => player.page.setViewportSize({ width: 390, height: 844 })));
  await load(players, 'chance-liquidation');
  const actor = await active(players);
  await click(players, actor, 'RollDice');
  const roll = actor.events.findLast(entry => entry.event.type === 'DiceRolled')!.event.payload as { playerId: string; dice: number[] };
  const drawn = actor.events.findLast(entry => entry.event.type === 'ChanceDrawn')!.event.payload as { playerId: string; card: string };
  expect(roll).toMatchObject({ playerId: actor.id, dice: outcome === 'gain-5' ? [4, 3] : [6, 1] });
  expect(drawn).toMatchObject({ playerId: actor.id, card: outcome });
  return actor;
}

async function casinoOutcome(players: Actor[]) {
  await Promise.all(players.map(player => player.page.setViewportSize({ width: 390, height: 844 })));
  await load(players, 'casino-decision');
  const actor = await active(players);
  await click(players, actor, 'casino-bet');
  const resolved = actor.events.findLast(entry => entry.event.type === 'CasinoResolved')!.event.payload as { won: boolean };
  expect(typeof resolved.won).toBe('boolean');
  await expect(actor.page.locator(sel('special-event-reveal'))).toBeVisible();
  await exerciseMobileLayouts(actor.page, '.game-dialogs', `casino-result-${resolved.won ? 'win' : 'loss'}`);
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
  await exerciseMobileLayouts(actor.page, '.game-dialogs', 'chance-gain');
});

test('stage 6 mobile: chance loss charge keeps its sheet and board in bounds', async ({ actors }) => {
  const players = await actors(3);
  const actor = await chanceCard(players, 'loss-5');
  await expect(actor.page.locator(sel('special-event-reveal'))).toBeVisible();
  await expect(actor.page.locator(sel('bank-charge'))).toBeVisible();
  await exerciseMobileLayouts(actor.page, '.game-dialogs', 'chance-loss-charge', true);
});

test('stage 6 mobile: casino decision keeps its dialog and board in bounds', async ({ actors }) => {
  const players = await actors(3);
  await load(players, 'casino-decision');
  const actor = await active(players);
  await expect(actor.page.locator(sel('casino-panel'))).toBeVisible();
  await exerciseMobileLayouts(actor.page, sel('casino-panel'), 'casino-decision');
});
