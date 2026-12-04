# server/debug-rooms Specification

## Purpose

Expose core debug games through the authoritative server only when explicitly
enabled, while keeping ordinary rooms unchanged and production disabled.

## Requirements

### Requirement: Debug room switch and production guard

The server SHALL read `DEBUG_ROOMS` only in `apps/server/src/main-config.ts`.
Only the exact value `1` SHALL enable debug rooms. When disabled or absent,
debug room creation and every `Debug*` command SHALL be rejected with
`DEBUG_ROOMS_DISABLED` before core execution. When `DEBUG_ROOMS=1` and
`DEPLOY_ENV=production`, the server SHALL refuse to start with a clear error.

#### Scenario: Switch is disabled
- **WHEN** a caller requests a debug room or submits any debug command while
  the switch is disabled
- **THEN** the server SHALL return `DEBUG_ROOMS_DISABLED` without invoking the
  core for that request

#### Scenario: Production refuses debug rooms
- **WHEN** startup configuration has `DEBUG_ROOMS=1` and
  `DEPLOY_ENV=production`
- **THEN** configuration SHALL fail before database initialization or listen

#### Scenario: Staging enables debug rooms with a production Node mode
- **WHEN** startup has `DEBUG_ROOMS=1`, `DEPLOY_ENV=staging`, and
  `NODE_ENV=production`
- **THEN** the server SHALL start with debug rooms enabled

#### Scenario: Local setup without a deployment environment
- **WHEN** `DEPLOY_ENV` is absent and `DEBUG_ROOMS` is absent
- **THEN** the server SHALL start with debug rooms disabled

#### Scenario: Enabled switch preserves ordinary-room rejection
- **WHEN** any `Debug*` command is sent to an ordinary room while the switch is
  enabled
- **THEN** the server SHALL reject with `NOT_DEBUG_ROOM` before submitting it
  to the core

### Requirement: Debug room creation and discovery

When enabled, `CreateRoom` MAY include
`debug: { startingCapital: number | null, turnDurationMs: number }`. Capital
SHALL be null or a multiple of 10 in 1,000..1,000,000. Duration SHALL be one of
45,000, 120,000, 300,000 or 600,000 milliseconds. The room SHALL persist a
debug flag and initialize `CreateGame.debug` with these settings. Room
summaries SHALL carry a boolean debug marker. `/api/health` SHALL expose
`debugRoomsEnabled: boolean`.

#### Scenario: Create debug room
- **WHEN** enabled creation receives valid debug settings
- **THEN** the room is stored as debug, its core game receives those settings,
  and its room summary reports `debug: true`

#### Scenario: Ordinary room remains unmarked
- **WHEN** a room is created without debug settings
- **THEN** the game is ordinary and summaries report `debug: false`

#### Scenario: Discover availability
- **WHEN** a client reads `/api/health`
- **THEN** the response SHALL include whether debug rooms are enabled

### Requirement: Debug result persistence and statistics exclusion

`game_results` SHALL store a `debug` boolean defaulting to false. A finished
debug game SHALL be stored with `debug = true`; ordinary results SHALL store
false. Any future statistics reader SHALL filter to `debug = false`.

#### Scenario: Persist debug result marker
- **WHEN** a debug game finishes
- **THEN** its result row SHALL have `debug = true`

### Requirement: Debug timers and recovery

Server timers SHALL be armed only from core `pendingDeadlines`. A debug-paused
turn SHALL arm no turn timer; resume SHALL re-arm the remaining turn timer; a
purchase opened while paused SHALL end the pause and arm the restored purchase
deadline. Recovery SHALL replay snapshot plus log tail without losing debug
settings, pending overrides, or paused remaining time.

#### Scenario: Recover paused debug room
- **WHEN** a debug room with pending dice, casino and chance overrides and a
  paused turn is restored after restart
- **THEN** all overrides and the same paused remaining time SHALL be present,
  the turn deadline SHALL remain absent, and a later resume SHALL re-arm it

#### Scenario: Recover debug room while the switch is off
- **WHEN** a debug room is restored with `DEBUG_ROOMS=0`
- **THEN** normal game commands SHALL continue, room summaries SHALL retain
  `debug: true`, and every `Debug*` command SHALL be rejected with
  `DEBUG_ROOMS_DISABLED`
