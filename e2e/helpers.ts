import { test as base, expect, type BrowserContext, type Locator, type Page, type Request } from '@playwright/test';
import { execFileSync } from 'node:child_process';
import { appendFileSync, mkdirSync, writeFileSync } from 'node:fs';
import { join as pathJoin } from 'node:path';
import type { StateView, GameEvent } from '../packages/game-core/src/index';

const roomCode = 'browser-fixture-code';
export const sel = (name: string) => `[data-testid="${name}"]`;
export async function assertJournalEntryBelowHeading(page: Page): Promise<void> {
  const list = page.locator(sel('journal-list'));
  const measure = async () => {
    const heading = await page.locator('.journal-column h2').boundingBox();
    const newest = await list.locator(sel('journal-entry')).last().boundingBox();
    const visible = await list.evaluate(element => {
      const rect = element.getBoundingClientRect();
      return {
        left: rect.left + element.clientLeft,
        top: rect.top + element.clientTop,
        right: rect.left + element.clientLeft + element.clientWidth,
        bottom: rect.top + element.clientTop + element.clientHeight,
        scrollTop: element.scrollTop,
        scrollHeight: element.scrollHeight,
        clientHeight: element.clientHeight,
      };
    });
    return { heading, newest, visible };
  };
  // Let resize and ResizeObserver work settle after viewport changes before
  // checking the final row's unclipped box.
  await expect.poll(async () => {
    const { heading, newest, visible } = await measure();
    return Boolean(heading && newest
      && newest.y >= heading.y + heading.height - 1
      && newest.y >= visible.top - 1
      && newest.y + newest.height <= visible.bottom + 1
      && newest.x >= visible.left - 1
      && newest.x + newest.width <= visible.right + 1);
  }, { timeout: 10_000 }).toBe(true);
  const { heading, newest, visible } = await measure();
  expect(heading, 'journal heading').not.toBeNull();
  expect(newest, 'newest journal entry').not.toBeNull();
  // Playwright boxes retain fractions while clientWidth/clientHeight are integer CSS pixels.
  const rounding = 1;
  expect(newest!.y, 'newest journal entry starts below the heading').toBeGreaterThanOrEqual(heading!.y + heading!.height - rounding);
  expect(newest!.y, 'newest journal entry is inside visible list top edge').toBeGreaterThanOrEqual(visible.top - rounding);
  expect(newest!.y + newest!.height, `newest journal entry is fully inside visible list bottom edge: entry=${JSON.stringify(newest)} list=${JSON.stringify(visible)}`).toBeLessThanOrEqual(visible.bottom + rounding);
  expect(newest!.x, 'newest journal entry is inside visible list left edge').toBeGreaterThanOrEqual(visible.left - rounding);
  expect(newest!.x + newest!.width, 'newest journal entry is inside visible list right edge').toBeLessThanOrEqual(visible.right + rounding);
}

type BoardBannerSnapshot = { at: number; size: number; bounds: { x: number; y: number; width: number; height: number } };
type BoardBannerCapture = { ready: boolean; snapshot: BoardBannerSnapshot | null; observer: MutationObserver };

export async function withBoardBannerGeometry<T>(page: Page, act: () => Promise<T>): Promise<T> {
  const canvas = page.locator(sel('board-canvas'));
  await expect(canvas).toBeVisible();
  await canvas.evaluate(element => {
    const target = element as HTMLCanvasElement;
    type Snapshot = BoardBannerSnapshot;
    type Capture = BoardBannerCapture;
    const host = window as Window & { __e2eBoardBannerCapture?: Capture };
    host.__e2eBoardBannerCapture?.observer.disconnect();
    delete host.__e2eBoardBannerCapture;
    const capture = { ready: target.dataset.bannerBounds === undefined, snapshot: null, observer: null! } as Capture;
    const observer = new MutationObserver(() => {
      const raw = target.dataset.bannerBounds;
      if (raw === undefined) {
        capture.ready = true;
        return;
      }
      if (!capture.ready || capture.snapshot !== null) return;
      try {
        const bounds = JSON.parse(raw) as Snapshot['bounds'];
        const size = Number(target.dataset.boardSize);
        if (!Number.isFinite(size)) return;
        capture.snapshot = { at: performance.now(), size, bounds };
        observer.disconnect();
      } catch {
        // A malformed intermediate value is ignored; the first valid visible geometry is retained.
      }
    });
    capture.observer = observer;
    host.__e2eBoardBannerCapture = capture;
    observer.observe(target, { attributes: true, attributeFilter: ['data-banner-bounds'] });
  });

  try {
    const result = await act();
    let measuredSnapshot: BoardBannerSnapshot | null = null;
    await expect.poll(async () => {
      measuredSnapshot = await canvas.evaluate(element => {
        const host = window as Window & { __e2eBoardBannerCapture?: BoardBannerCapture };
        return host.__e2eBoardBannerCapture?.snapshot ?? null;
      });
      return measuredSnapshot;
    }, { timeout: 10_000, intervals: [100] }).not.toBeNull();
    await assertBoardBannerGeometry(page, measuredSnapshot!);
    return result;
  } finally {
    await canvas.evaluate(() => {
      const host = window as Window & { __e2eBoardBannerCapture?: BoardBannerCapture };
      host.__e2eBoardBannerCapture?.observer.disconnect();
      delete host.__e2eBoardBannerCapture;
    });
  }
}

async function assertBoardBannerGeometry(page: Page, measured: BoardBannerSnapshot): Promise<void> {
  const canvas = page.locator(sel('board-canvas'));
  const canvasBox = await canvas.boundingBox();
  expect(canvasBox).not.toBeNull();
  const scale = canvasBox!.width / measured.size;
  const banner = {
    x: canvasBox!.x + measured.bounds.x * scale,
    y: canvasBox!.y + measured.bounds.y * scale,
    width: measured.bounds.width * scale,
    height: measured.bounds.height * scale,
  };
  const cell = measured.size / 11;
  const interior = {
    x: canvasBox!.x + cell * scale,
    y: canvasBox!.y + cell * scale,
    right: canvasBox!.x + (measured.size - cell) * scale,
    bottom: canvasBox!.y + (measured.size - cell) * scale,
  };
  expect(banner.x, 'measured banner left edge is inside the board interior').toBeGreaterThanOrEqual(interior.x);
  expect(banner.x + banner.width, 'measured banner right edge is inside the board interior').toBeLessThanOrEqual(interior.right);
  expect(banner.y, 'measured banner top edge is inside the board interior').toBeGreaterThanOrEqual(interior.y);
  expect(banner.y + banner.height, 'measured banner bottom edge is inside the board interior').toBeLessThanOrEqual(interior.bottom);
  const journal = await page.locator('.journal-column').boundingBox();
  expect(journal).not.toBeNull();
  const overlapsJournal = banner.x < journal!.x + journal!.width && banner.x + banner.width > journal!.x
    && banner.y < journal!.y + journal!.height && banner.y + banner.height > journal!.y;
  expect(overlapsJournal, `measured banner ${JSON.stringify(banner)} intersects journal ${JSON.stringify(journal)}`).toBe(false);
}
/** Assert dark header text keeps WCAG AA contrast against every solid stop of its light gradient. */
export async function expectLightInkContrast(text: Locator, background = text): Promise<void> {
  const foreground = await text.evaluate(element => getComputedStyle(element).color);
  const backgroundImage = await background.evaluate(element => getComputedStyle(element).backgroundImage);
  const rgb = (value: string): [number, number, number] | null => {
    const match = value.match(/rgb\((\d+),\s*(\d+),\s*(\d+)\)/);
    return match ? [Number(match[1]), Number(match[2]), Number(match[3])] : null;
  };
  const fg = rgb(foreground);
  const backgrounds = [...backgroundImage.matchAll(/rgb\((\d+),\s*(\d+),\s*(\d+)\)/g)]
    .map(match => [Number(match[1]), Number(match[2]), Number(match[3])] as const);
  expect(fg, `foreground color ${foreground}`).not.toBeNull();
  expect(backgrounds.length, `light gradient stops in ${backgroundImage}`).toBeGreaterThan(0);
  const luminance = ([r, g, b]: readonly number[]) => {
    const channel = (value: number) => { const s = value / 255; return s <= .04045 ? s / 12.92 : ((s + .055) / 1.055) ** 2.4; };
    return .2126 * channel(r!) + .7152 * channel(g!) + .0722 * channel(b!);
  };
  const fgLum = luminance(fg!);
  const ratios = backgrounds.map(bg => {
    const bgLum = luminance(bg);
    return (Math.max(fgLum, bgLum) + .05) / (Math.min(fgLum, bgLum) + .05);
  });
  expect(Math.min(...ratios), `contrast ratios: ${ratios.join(', ')}`).toBeGreaterThanOrEqual(4.5);
}
/** Capture one unchanged app state at both review viewports on the current test head. */
export async function captureScreens(page: Page, name: string, viewports: readonly ('desktop' | 'mobile')[] = ['desktop', 'mobile']): Promise<void> {
  if (process.env['E2E_SCREEN_EVIDENCE'] !== '1') return;
  const dir = process.env['E2E_SCREEN_EVIDENCE_DIR'];
  if (!dir) throw new Error('E2E_SCREEN_EVIDENCE_DIR is required when E2E_SCREEN_EVIDENCE=1');
  mkdirSync(dir, { recursive: true });
  const original = page.viewportSize() ?? { width: 1280, height: 720 };
  for (const tag of viewports) {
    const { width, height } = tag === 'desktop' ? { width: 1440, height: 900 } : { width: 390, height: 844 };
    await page.setViewportSize({ width, height });
    await page.screenshot({ path: pathJoin(dir, `${name}-${tag}.png`), fullPage: false });
  }
  await page.setViewportSize(original);
  const producerHead = execFileSync('git', ['rev-parse', 'HEAD'], { encoding: 'utf8' }).trim();
  const versionResponse = await page.request.get(new URL('/version.txt', page.url()).toString());
  if (!versionResponse.ok()) throw new Error(`Unable to read served /version.txt (${versionResponse.status()})`);
  const servedVersion = (await versionResponse.text()).trim();
  if (!servedVersion) throw new Error('Served /version.txt is empty');
  writeFileSync(pathJoin(dir, `capture-manifest-${name}.json`), JSON.stringify({
    producerHead,
    screen: name,
    viewports,
    servedVersion,
    capturedAtUtc: new Date().toISOString(),
  }, null, 2) + '\n');
}
export interface Actor {
  page: Page;
  context: BrowserContext;
  id: string;
  view: StateView | null;
  welcomes: { playerId: string; revision: number }[];
  events: { at: number; revision: number; event: GameEvent }[];
  acks: { at: number; commandId: string; outcome: string; revision: number; error?: { code: string } }[];
  chats: { seq: number; authorId: string; text: string }[];
  chatAcks: { clientMsgId: string; ok: boolean; reason?: string }[];
  networkStage: 'login' | 'lobby' | 'room' | 'game' | 'reload-game';
  network: { stage: Actor['networkStage']; url: string; method: string; resourceType: string; status?: number; contentLength?: number; contentEncoding?: string }[];
}
export const test = base.extend<{ actors: (count: number, invite?: string, observe?: (page: Page, actor: Actor) => void) => Promise<Actor[]> }>({
  actors: async ({ browser, baseURL }, use, info) => {
    const actors: Actor[] = [], secrets: string[] = [roomCode], traces: string[] = [];
    appendFileSync('.e2e-secrets.jsonl', JSON.stringify(roomCode) + '\n');
    const log: unknown[] = [];
    const remember = (secret: string) => { secrets.push(secret); appendFileSync('.e2e-secrets.jsonl', JSON.stringify(secret) + '\n'); };
    await use(async (count, invite, observe) => {
      const added: Actor[] = [];
      for (let i = 0; i < count; i++) {
        const context = await browser.newContext({ baseURL: baseURL! });
        await context.tracing.start({ screenshots: false, snapshots: true, sources: false });
        const page = await context.newPage();
        // Test-only handle on the page's own game socket, used to send a frame the UI refuses to send.
        await page.addInitScript(() => {
          const Native = window.WebSocket;
          window.WebSocket = class extends Native {
            constructor(url: string | URL, protocols?: string | string[]) {
              super(url, protocols);
              (window as unknown as { __e2eSocket: WebSocket }).__e2eSocket = this;
            }
          };
        });
        const actor: Actor = { context, page, id: '', view: null, welcomes: [], events: [], acks: [], chats: [], chatAcks: [], networkStage: 'login', network: [] };
        actors.push(actor); added.push(actor);
        if (observe) {
          const requests = new Map<Request, Actor['network'][number]>();
          page.on('request', (request) => {
            const url = new URL(request.url());
            const record: Actor['network'][number] = { stage: actor.networkStage, url: `${url.origin}${url.pathname}`, method: request.method(), resourceType: request.resourceType() };
            requests.set(request, record);
            actor.network.push(record);
          });
          page.on('response', async (response) => {
            const record = requests.get(response.request());
            if (!record) return;
            const headers = await response.allHeaders();
            record.status = response.status();
            if (headers['content-length'] !== undefined) record.contentLength = Number(headers['content-length']);
            if (headers['content-encoding'] !== undefined) record.contentEncoding = headers['content-encoding'];
          });
          observe(page, actor);
        }
        page.on('response', async (response) => {
          if (response.url().endsWith('/api/guests') && response.status() === 201) {
            const body = await response.json(); actor.id = body.guestId; remember(body.token);
          }
          if (response.request().method() === 'POST' && /\/api\/rooms$/.test(response.url()) && response.status() === 201) {
            const body = await response.json(); if (body.accessCode) remember(body.accessCode);
          }
        });
        page.on('websocket', (ws) => ws.on('framereceived', ({ payload }) => {
          const frame = JSON.parse(payload.toString());
          if (frame.t === 'Ack') {
            actor.acks.push({ at: Date.now(), ...frame });
            log.push({ at: Date.now(), actor: actors.indexOf(actor), frame: 'Ack', commandId: frame.commandId, outcome: frame.outcome, revision: frame.revision, error: frame.error?.code });
          }
          if (frame.t === 'Welcome') actor.welcomes.push({ playerId: frame.playerId, revision: frame.revision });
          if (frame.t === 'Chat') actor.chats.push(frame.message);
          if (frame.t === 'ChatAck') actor.chatAcks.push(frame);
          if (frame.t === 'Welcome' || frame.t === 'Update') {
            actor.view = frame.view;
            log.push({ at: Date.now(), actor: actors.indexOf(actor), frame: frame.t, revision: frame.revision, phase: frame.view.phase });
            for (const event of frame.events ?? []) {
              actor.events.push({ at: Date.now(), revision: frame.revision, event });
              log.push({ at: Date.now(), actor: actors.indexOf(actor), revision: frame.revision, event });
            }
          }
        }));
        await page.goto(invite ?? '/');
        await expect(page.locator(sel('nickname'))).toHaveAccessibleName('Ник');
        await expect(page.locator(sel('login-enter'))).toHaveAccessibleName('Войти');
        if (actors.length === 1) await captureScreens(page, 'login');
        await page.locator(sel('nickname')).fill(`Player ${actors.length}`);
        await page.locator(sel('login-enter')).click();
        await expect(page.locator(sel('screen-login'))).toHaveCount(0);
        actor.networkStage = 'lobby';
      }
      return added;
    });
    try {
      for (let i = 0; i < actors.length; i++) {
        const path = info.outputPath(`browser-${i}.zip`);
        await actors[i]!.context.tracing.stop({ path }); traces.push(path);
        await actors[i]!.context.close();
      }
      if (traces.length) execFileSync('python3', ['scripts/sanitize-trace.py', ...traces], { input: JSON.stringify(secrets) });
      for (let i = 0; i < traces.length; i++) await info.attach(`trace-${i}`, { path: traces[i]!, contentType: 'application/zip' });
      const path = info.outputPath('scenario.json');
      writeFileSync(path, JSON.stringify({ scenario: info.title, status: info.status, log }, null, 2));
      await info.attach('scenario-log', { path, contentType: 'application/json' });
    } catch (error) {
      // A sanitizer failure must fail the test; never upload unsanitized traces.
      for (const path of traces) { const { unlinkSync } = await import('node:fs'); unlinkSync(path); }
      throw error;
    }
  },
});
export { expect };
export async function createRoom(host: Actor, code?: string): Promise<string> {
  await host.page.locator(sel('open-create')).click();
  if (code) await host.page.locator(sel('create-code')).fill(code);
  await captureScreens(host.page, 'create-room');
  await host.page.locator(sel('create')).click();
  await expect(host.page.locator(sel('screen-room'))).toBeVisible();
  await expect.poll(() => host.view?.phase).toBe('lobby');
  await expect(host.page.locator(sel('room-title'))).toHaveRole('heading');
  const nickname = await host.page.evaluate(() => JSON.parse(localStorage.getItem('game.guest')!).nickname as string);
  await expect(host.page.locator(sel('room-title'))).toHaveText(`Комната ${nickname}`);
  await captureScreens(host.page, 'room');
  return await host.page.evaluate(() => JSON.parse(localStorage.getItem('game.room')!).roomId as string);
}
export async function join(actor: Actor, roomId: string, code?: string): Promise<void> {
  await actor.page.locator(sel('refresh')).click();
  const row = actor.page.locator(`${sel('room')}[data-room-id="${roomId}"]`);
  await expect(row).toBeVisible();
  await row.locator(sel('join')).click();
  if (code) {
    await actor.page.locator(sel('join-code')).fill(code);
    await actor.page.locator(sel('submit-join-code')).click();
  }
  await expect(actor.page.locator(sel('screen-room'))).toBeVisible();
  await expect.poll(() => actor.view?.phase).toBe('lobby');
}
export async function start(players: Actor[]): Promise<void> {
  await expect(players[0]!.page.locator(sel('member'))).toHaveCount(players.length);
  await players[0]!.page.locator(sel('start')).click();
  for (const p of players) {
    await waitGameReady(p);
  }
}
/** Wait for the async game chunk and board mount through observable UI state. */
export async function waitGameReady(actor: Actor): Promise<void> {
  await expect(actor.page.locator(sel('screen-game'))).toBeVisible();
  await expect(actor.page.locator(sel('game-loading'))).toHaveCount(0);
  await expect(actor.page.locator(sel('board-canvas'))).toBeVisible();
}
export async function action(actor: Actor, type: string): Promise<void> {
  if (type === 'EndTurn' && actor.view?.turn?.rolled) {
    const turnId = actor.view.turn.turnId;
    const endTurn = actor.page.locator(sel(type));
    await expect(endTurn).toBeVisible();
    // Race the rendered action against the authoritative turn projection. If
    // the timeout wins, the changed turn is the successful outcome. If the
    // button is enabled first, dispatch it atomically with the enabled check;
    // a timeout that wins between those observations is still accepted below.
    await expect.poll(async () => actor.view?.turn?.turnId !== turnId || await endTurn.isEnabled()).toBe(true);
    if (actor.view?.turn?.turnId === turnId) {
      await endTurn.evaluate((element) => {
        if (!(element instanceof HTMLButtonElement) || element.disabled) return;
        element.click();
      });
    }
    await expect.poll(() => actor.view?.turn?.turnId).not.toBe(turnId);
    return;
  }
  const revision = actor.view!.revision;
  await actor.page.locator(sel(type)).click();
  await expect.poll(() => actor.view?.revision).toBeGreaterThan(revision);
}
export async function setup(players: Actor[]): Promise<number> {
  let rolls = 0;
  while (players[0]!.view?.phase === 'setup') {
    const view = players[0]!.view!;
    const actor = players.find(p => p.id === view.setup!.playerId)!;
    await expect.poll(() => actor.view?.revision).toBe(view.revision);
    await action(actor, 'RollForOrder'); rolls++;
    await expect.poll(() => players[0]!.view?.revision).toBeGreaterThan(view.revision);
    if (rolls > 30) throw Error('Setup failed to resolve in 30 rolls');
  }
  const host = players[0]!;
  const orderEvent = host.events.find(e => e.event.type === 'TurnOrderDetermined')!;
  expect(orderEvent.event.payload).toEqual({ order: host.view!.order });
  const names = new Map(players.map(p => [p.id, `Player ${players.indexOf(p) + 1}`]));
  await expect(host.page.locator(sel('order-name'))).toHaveText(host.view!.order!.map(id => names.get(id)!));
  await expect(host.page.locator(sel('board')).locator(sel('board-canvas'))).toBeVisible();
  return rolls;
}
export async function active(players: Actor[]): Promise<Actor> {
  await expect.poll(() => {
    const revisions = players.map(p => p.view?.revision);
    return revisions.every(revision => revision !== undefined) && new Set(revisions).size === 1;
  }).toBe(true);
  const first = players[0]!;
  const actor = players.find(p => p.id === first.view?.turn?.playerId)!;
  return actor;
}
/** Sends a command frame on the page's live socket, bypassing the UI's button guard. */
export async function sendRaw(actor: Actor, frame: object): Promise<void> {
  await actor.page.evaluate((text) => {
    const socket = (window as unknown as { __e2eSocket?: WebSocket }).__e2eSocket;
    if (!socket || socket.readyState !== WebSocket.OPEN) throw Error('game socket is not open');
    socket.send(text);
  }, JSON.stringify(frame));
}
export async function resign(actor: Actor): Promise<void> {
  const more = actor.page.locator(sel('game-tab-more'));
  const needsTab = await more.isVisible() && actor.view?.phase === 'playing';
  if (needsTab) await more.click();
  await actor.page.locator(sel('Resign')).click();
  await action(actor, 'confirm-resign');
  if (needsTab && actor.view?.phase === 'playing') await actor.page.locator(sel('game-tab-board')).click();
}
