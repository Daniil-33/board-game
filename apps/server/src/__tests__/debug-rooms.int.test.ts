import { afterEach, describe, expect, it } from 'vitest';
import { PROTOCOL_VERSION } from '@game/protocol';
import { pendingDeadlines } from '@game/game-core';
import { toPlaying } from './helpers/game.js';
import { useHarness } from './helpers/harness.js';
import { connect, expectStatus, http, login, startServer, stopServers, type TestGuest } from './helpers/server.js';

const h = useHarness({ perTest: true });
afterEach(stopServers);

const debugSettings = { startingCapital: null, turnDurationMs: 120000 } as const;
const validDebugCommands = [
  ['DebugSetDice', { d1: 2, d2: 3 }], ['DebugSetCasino', { result: 'win' }],
  ['DebugSetChance', { card: 'gain-5' }], ['DebugPause', null], ['DebugResume', null],
  ['DebugMoveToken', { cell: 0 }], ['DebugAdjustMoney', { playerId: 'player', delta: 10 }],
  ['DebugGiveAsset', { assetId: 'asset-1', playerId: 'player' }], ['DebugSetHouses', { assetId: 'asset-1', count: 1 }],
] as const;

async function createRoom(server: Awaited<ReturnType<typeof startServer>>, guest: TestGuest, debug?: typeof debugSettings) {
  const body = expectStatus(await http(server, 'POST', '/api/rooms', { token: guest.token, body: debug === undefined ? {} : { debug } }), 201);
  return body.room.roomId as string;
}

describe('debug room server switch', () => {
  it('disabled server rejects debug creation and all nine Debug commands before core submission', async () => {
    const server = await startServer(h);
    const guest = await login(server, 'debug-off');
    expect(await http(server, 'POST', '/api/rooms', { token: guest.token, body: { debug: debugSettings } }))
      .toMatchObject({ status: 409, body: { code: 'DEBUG_ROOMS_DISABLED' } });
    const roomId = await createRoom(server, guest);
    const socket = await connect(server, guest, roomId).then(({ socket }) => socket);
    for (const [index, [type, payload]] of validDebugCommands.entries()) {
      socket.send({ t: 'Command', commandId: `disabled-${index}`, type, expected: { kind: 'revision', revision: 1 }, payload });
      expect(await socket.nextOf('Ack')).toMatchObject({ outcome: 'rejected', error: { code: 'DEBUG_ROOMS_DISABLED' } });
    }
    expect(await http(server, 'GET', '/api/health')).toMatchObject({ status: 200, body: { debugRoomsEnabled: false } });
    socket.close();
  });

  it('enabled server rejects ordinary-room debug commands with NOT_DEBUG_ROOM', async () => {
    const server = await startServer(h, { debugRoomsEnabled: true });
    const guest = await login(server, 'ordinary');
    const roomId = await createRoom(server, guest);
    const { socket, welcome } = await connect(server, guest, roomId);
    for (const [index, [type, payload]] of validDebugCommands.entries()) {
      socket.send({ t: 'Command', commandId: `ordinary-debug-${index}`, type, expected: { kind: 'revision', revision: welcome.revision }, payload });
      expect(await socket.nextOf('Ack')).toMatchObject({ outcome: 'rejected', error: { code: 'NOT_DEBUG_ROOM' } });
    }
    socket.close();
  });

  it('stores a completed debug game result with debug=true', async () => {
    const server = await startServer(h, { debugRoomsEnabled: true, gameSeed: () => 42 });
    const guests = [await login(server, 'result-a'), await login(server, 'result-b')];
    const roomId = await createRoom(server, guests[0]!, debugSettings);
    expect(await h.db.selectFrom('rooms').select('debug').where('id', '=', roomId).executeTakeFirst()).toEqual({ debug: true });
    expect(await http(server, 'GET', '/api/health')).toMatchObject({ status: 200, body: { debugRoomsEnabled: true } });
    await http(server, 'POST', `/api/rooms/${roomId}/join`, { token: guests[1]!.token });
    await http(server, 'POST', `/api/rooms/${roomId}/start`, { token: guests[0]!.token });
    const room = await server.manager.open(roomId);
    await toPlaying(room);
    const state = room.state;
    const result = await room.submit({ type: 'Resign', commandId: 'debug-resign' as never,
      actor: { kind: 'player', id: state.turn!.playerId }, expected: { kind: 'revision', revision: state.revision }, payload: null } as never);
    expect(result.kind).toBe('accepted');
    expect(await h.db.selectFrom('game_results').select(['room_id', 'debug']).where('room_id', '=', roomId).execute())
      .toEqual([{ room_id: roomId, debug: true }]);
  });

  it('recovers a debug game with switch off, preserves markers and pending state, accepts normal commands and blocks Debug commands', async () => {
    const enabled = await startServer(h, { debugRoomsEnabled: true, gameSeed: () => 42 });
    const guests = [await login(enabled, 'debug-a'), await login(enabled, 'debug-b')];
    const roomId = await createRoom(enabled, guests[0]!, debugSettings);
    await http(enabled, 'POST', `/api/rooms/${roomId}/join`, { token: guests[1]!.token });
    await http(enabled, 'POST', `/api/rooms/${roomId}/start`, { token: guests[0]!.token });
    const room = await enabled.manager.open(roomId);
    await toPlaying(room);
    const actor = room.state.turn!.playerId;
    for (const [index, [type, payload]] of [
      ['DebugSetDice', { d1: 2, d2: 4 }], ['DebugSetCasino', { result: 'win' }],
      ['DebugSetChance', { card: 'loss-5' }], ['DebugPause', null],
    ].entries()) {
      const state = room.state;
      const result = await room.submit({ type, payload, commandId: `persist-debug-${index}` as never,
        actor: { kind: 'player', id: actor }, expected: { kind: 'revision', revision: state.revision },
      } as never);
      expect(result.kind).toBe('accepted');
    }
    const pausedAt = room.state.debug?.pausedRemainingMs;
    expect(room.state.debug).toMatchObject({ diceOverride: [2, 4], casinoOverride: 'win', chanceOverride: 'loss-5' });
    expect(pausedAt).toBeGreaterThan(0);
    // Close only the HTTP process: leave the persisted log tail after the StartGame snapshot intact.
    await enabled.app.close();

    const disabled = await startServer(h, { restore: true, debugRoomsEnabled: false });
    const restored = await disabled.manager.open(roomId);
    expect(restored.state.debug?.pausedRemainingMs).toBe(pausedAt);
    expect(restored.state.debug).toMatchObject({ diceOverride: [2, 4], casinoOverride: 'win', chanceOverride: 'loss-5' });
    const summary = await http(disabled, 'GET', `/api/rooms/${roomId}`, { token: guests[0]!.token });
    expect(summary).toMatchObject({ status: 200, body: { room: { debug: true } } });
    const player = guests.find((guest) => guest.guestId === restored.state.turn!.playerId)!;
    const socket = await connect(disabled, player, roomId).then(({ socket }) => socket);
    expect(socket.frames[0]).toMatchObject({ t: 'Welcome', protocolVersion: PROTOCOL_VERSION, view: { debug: { pausedRemainingMs: pausedAt } } });
    const turn = restored.state.turn!;
    socket.send({ t: 'Command', commandId: 'normal-after-recovery', type: 'RollDice',
      expected: { kind: 'target', target: { kind: 'turn', id: turn.turnId } }, payload: null });
    expect(await socket.nextOf('Ack')).toMatchObject({ outcome: 'accepted' });
    for (const [index, [type, payload]] of validDebugCommands.entries()) {
      socket.send({ t: 'Command', commandId: `disabled-after-recovery-${index}`, type,
        expected: { kind: 'revision', revision: restored.state.revision }, payload });
      expect(await socket.nextOf('Ack')).toMatchObject({ outcome: 'rejected', error: { code: 'DEBUG_ROOMS_DISABLED' } });
    }
    socket.close();
  });

  it('resumes a paused debug turn after crash-style restart when debug rooms remain enabled', async () => {
    const enabled = await startServer(h, { debugRoomsEnabled: true, gameSeed: () => 42 });
    const guests = [await login(enabled, 'resume-a'), await login(enabled, 'resume-b')];
    const roomId = await createRoom(enabled, guests[0]!, debugSettings);
    await http(enabled, 'POST', `/api/rooms/${roomId}/join`, { token: guests[1]!.token });
    await http(enabled, 'POST', `/api/rooms/${roomId}/start`, { token: guests[0]!.token });
    const live = await enabled.manager.open(roomId);
    await toPlaying(live);
    const playerId = live.state.turn!.playerId;
    const pauseState = live.state;
    expect(await live.submit({ type: 'DebugPause', commandId: 'pause-before-crash' as never,
      actor: { kind: 'player', id: playerId }, expected: { kind: 'revision', revision: pauseState.revision }, payload: null } as never))
      .toMatchObject({ kind: 'accepted' });
    const remaining = live.state.debug?.pausedRemainingMs;
    expect(remaining).toBeGreaterThan(0);
    await enabled.app.close();

    const restarted = await startServer(h, { restore: true, debugRoomsEnabled: true });
    const resumable = await restarted.manager.open(roomId);
    const resumeGuest = guests.find((guest) => guest.guestId === resumable.state.turn!.playerId)!;
    const resumeSocket = await connect(restarted, resumeGuest, roomId).then(({ socket }) => socket);
    expect(resumable.state.debug?.pausedRemainingMs).toBe(remaining);
    expect(pendingDeadlines(resumable.state)).toEqual([]);
    expect(restarted.clock.pending).toEqual([]);
    resumeSocket.send({ t: 'Command', commandId: 'resume-after-recovery', type: 'DebugResume',
      expected: { kind: 'revision', revision: resumable.state.revision }, payload: null });
    expect(await resumeSocket.nextOf('Ack')).toMatchObject({ outcome: 'accepted' });
    expect(resumable.state.debug?.pausedRemainingMs).toBeNull();
    expect(restarted.clock.pending).toEqual(pendingDeadlines(resumable.state).map((deadline) => deadline.at));
    resumeSocket.close();
  });
});
