# Design

## Configuration and guard boundaries

`readConfig` in `apps/server/src/main-config.ts` is the only production read of
`DEBUG_ROOMS`. Only the exact value `1` enables it. A production environment
(`DEPLOY_ENV=production`) combined with enabled debug rooms throws a clear
configuration error before opening the database or listening. Server
dependencies carry the parsed boolean; tests may inject it. `NODE_ENV=test`
fixture and seed guards remain unchanged.

The lobby rejects debug creation before inserting a room when disabled. The
WebSocket command path rejects each `Debug*` type with
`DEBUG_ROOMS_DISABLED` before calling `Room.submit` when disabled; with the
switch enabled it still rejects debug commands in ordinary rooms with
`NOT_DEBUG_ROOM` before reaching the core. Core validation remains authoritative
for enabled debug rooms. Recovery does not reject a persisted debug room merely
because the recovering process has the switch off: game play continues, room
summaries retain `debug: true`, and only incoming `Debug*` commands are refused.

## Room and protocol shape

`CreateRoomRequest` gains optional `debug: { startingCapital: number | null,
turnDurationMs: 45000 | 120000 | 300000 | 600000 }`. Validate the same capital
range and quantum as `CreateGame`; `null` selects formula-derived capital.
Store only `rooms.debug`; pass the settings to the initial `CreateGame.debug`.
Room summaries always contain `debug: boolean`. `/api/health` adds
`debugRoomsEnabled: boolean`, the client discovery contract.

Protocol v9 adds all nine debug command types with exact payloads from the
archived `dbg-core` rejection/spec contract, and schemas for
`DebugActionApplied`, `DebugOverrideUsed`, and `DebugPauseEnded`. The optional
`DebugMoveToken.diceSum` schema rejects `null` and accepts integer 2..12.

## Persistence, timers and results

Migration `0008_debug_rooms.sql` adds `rooms.debug NOT NULL DEFAULT false` and
`game_results.debug NOT NULL DEFAULT false`. Debug identity is stored on the
room independently of game snapshots, so it remains visible in lobby summaries
after start and recovery. Terminal results copy the core state's debug status.
There is no statistics reader; a code comment and test establish that any
future reader must exclude `debug = true`.

The scheduler remains generic and derives all active timers from
`pendingDeadlines(state)`. A paused turn has no pending turn deadline; resume
adds it; `DebugPauseEnded` transitions expose the restored purchase deadline.
No parallel server-side pause state is introduced. Snapshot plus log-tail
replay restores overrides and pause state through core `core-10`.

## Deployment

`deploy/app/compose.yml` passes `DEBUG_ROOMS` and `DEPLOY_ENV` to the server.
After reading the environment selector, `deploy/deploy.sh` exports 1 for
staging and 0 for production, overriding both inherited caller values and the
env-file value during Compose interpolation. Local Compose files explicitly
enable the switch. The deploy guard test invokes actual `deploy/deploy.sh`
environment handling and renders `deploy/app/compose.yml` with real
`docker compose config`. With `DEBUG_ROOMS=1` in both caller environment and
production env file, rendered production server environment must contain 0;
staging must contain 1. This test runs in CI job `ci`. Production refusal keys
on `DEPLOY_ENV`, not `NODE_ENV`, because local Compose also runs the server
with `NODE_ENV=production`. `DEPLOY_ENV=staging` with the switch on starts; an
absent `DEPLOY_ENV` remains valid for existing local/test configurations.

## Enabled-flag endpoint

The delegated discovery shape is `/api/health` JSON field
`debugRoomsEnabled: boolean`. It is additive to the existing health response
and requires no authentication, like current health and SHA discovery.
