# Spec Delta

## ADDED Requirements

### Requirement: Debug room markers and panel
The lobby list, waiting room, and game header SHALL mark a room as “Отладка” when the authoritative summary or projection has `debug: true`. The debug panel SHALL be available only in such a room and shall provide the accepted debug controls, pending override state, and unavailable-action reasons.

#### Scenario: Debug markers
- **WHEN** a room summary or game projection identifies a debug room
- **THEN** the corresponding lobby, waiting-room, or game-header view SHALL show an “Отладка” marker

#### Scenario: Ordinary room
- **WHEN** a room summary or game projection identifies an ordinary room
- **THEN** no debug marker, debug panel, or debug command SHALL appear

#### Scenario: Discovery disabled for previously debug room
- **WHEN** discovery is false while a room summary says `debug: true`
- **THEN** the client SHALL show no debug badge or panel

#### Scenario: Pending override projection
- **WHEN** a debug projection contains a pending dice, casino, or chance override
- **THEN** every viewer's panel SHALL display that pending override

#### Scenario: Panel controls
- **WHEN** a member views a debug game
- **THEN** the panel SHALL offer dice, casino, chance, pause/resume with paused remaining time, cell movement, money give/take, asset transfer, and house-count controls

### Requirement: Debug event journal
The game event feed SHALL include debug action, override-use, and pause-ended events as visibly marked debug entries with a readable Russian description and actor where supplied.

#### Scenario: Debug events arrive
- **WHEN** `DebugActionApplied`, `DebugOverrideUsed`, or `DebugPauseEnded` arrives
- **THEN** the feed SHALL render a Russian debug entry, and override-use SHALL be recorded at consumption time
