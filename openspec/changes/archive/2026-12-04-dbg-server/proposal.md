# Proposal

## Why

The accepted debug-mode design is implemented in `core-10`, but rooms,
protocol clients and deployment configuration cannot yet create or operate
debug games. This change wires the accepted core contract through the
authoritative server while making the mode unavailable in production.

## What Changes

- Add `DEBUG_ROOMS` server configuration, reject debug room creation and all
  `Debug*` commands while disabled, and refuse startup when production tries
  to enable it.
- Persist a room debug flag, accept the delegated debug settings on room
  creation, expose room flags and `/api/health.debugRoomsEnabled`, and pass
  settings to `CreateGame`.
- Add protocol version 9 schemas for all nine core debug commands and their
  events. `DebugMoveToken.diceSum` is optional and, when present, an integer
  from 2 through 12; null is invalid.
- Keep timer scheduling driven by core `pendingDeadlines`; verify pause,
  resume and automatic pause-end scheduling.
- Persist `game_results.debug`; retain debug results for inspection and
  document that future statistics readers must filter to `debug = false`.
- Configure local and staging debug rooms, force them off for production, and
  test production rendering against hostile caller and env-file values.
- Add server, protocol, migration, deploy, and restart/recovery coverage.

## Capabilities

### New Capabilities

- `server/debug-rooms`: switch, room creation, command guard, room metadata,
  health discovery, persistence, recovery, result flag and timer wiring.
- `protocol/debug-mode`: protocol v9 debug command and event schemas.

### Modified Capabilities

- `server/lobby`: room creation accepts debug settings and summaries expose
  the room debug flag.
- `server/persistence`: rooms and terminal results retain debug markers.
- `server/recovery`: debug core state and paused deadlines survive restart.
- `server/timers`: timer scheduling follows core pending deadlines.
- `deployment/compose`: staging and local enable debug rooms; production
  forcibly disables them.

## Impact

Changes are limited to `packages/protocol`, `apps/server`, `deploy/`, local
Compose configuration, tests and this OpenSpec change. The core contract is
defined by archived OpenSpec change `2026-12-03-dbg-core`; product behavior is
defined by `ROADMAP.md` section “Отладочный режим” and
`docs/efforts/debug-mode.md` revision 2 with
`docs/efforts/debug-mode/design.md`.

Out of scope: core rules, client UI, browser scenarios, production deployment,
and changes to ordinary game behavior.
