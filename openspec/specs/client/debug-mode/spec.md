# client/debug-mode Specification

## Purpose
Lets members discover and operate debug rooms through the browser while keeping debug behavior absent from ordinary rooms and servers that have disabled it.

## Requirements

### Requirement: Debug discovery and room creation
The client SHALL issue exactly one `/api/health` discovery request per page load and use `debugRoomsEnabled` to gate all debug UI, failing closed when absent, invalid, or unavailable. Ordinary rooms SHALL cause no additional debug requests, including from the game screen. In an enabled server, room creation SHALL allow a debug toggle, validated starting capital, and one of the accepted turn durations, and SHALL send the protocol debug settings.

#### Scenario: Discovery disabled or missing
- **WHEN** health reports `debugRoomsEnabled` false or omits it
- **THEN** no debug controls or markers SHALL be rendered and room creation SHALL send no debug settings

#### Scenario: Valid debug room settings
- **WHEN** debug is selected with an empty capital or a multiple of 10 from 1,000 through 1,000,000 and a supported duration
- **THEN** the client SHALL submit the debug settings, using null for the formula-based capital

#### Scenario: Invalid debug capital
- **WHEN** a selected debug capital is outside the range, not a multiple of 10, or not a whole number
- **THEN** creation SHALL be disabled or report validation and SHALL NOT send a create request

### Requirement: Debug action controls
The client SHALL expose all nine accepted debug actions only in a debug room and SHALL never send a debug command when discovery is disabled or the authoritative room is ordinary. Pending public overrides SHALL be visible to every viewer. Predicted unavailable actions SHALL be disabled with the core reason; server rejections SHALL display their reason inline.

#### Scenario: Debug action submission
- **WHEN** a connected member submits a valid action in a debug room
- **THEN** the client SHALL send the matching protocol v9 command

#### Scenario: Energy rent move
- **WHEN** the selected target is an energy asset owned by another active player
- **THEN** the client SHALL require and send `diceSum` in 2..12
- **AND** the serialized command SHALL contain `diceSum`
- **AND WHEN** the target does not require energy rent
- **THEN** the client SHALL omit `diceSum` from the command payload
- **AND** the serialized command SHALL have no `diceSum` key when the target is not an energy asset or is unowned or owned by the mover

#### Scenario: Rejected action
- **WHEN** the server rejects an action
- **THEN** the translated rejection reason SHALL appear inline without hiding the authoritative projection

### Requirement: Debug journal entries
The event feed SHALL render `DebugActionApplied`, `DebugOverrideUsed`, and `DebugPauseEnded` with a debug marker, actor where applicable, and readable Russian descriptions. Override entries SHALL appear when consumed.

#### Scenario: Debug action and override journal
- **WHEN** debug action and override-use events arrive
- **THEN** the feed SHALL identify them as debug events and describe their action or used value in Russian

### Requirement: Initial route debug bundle boundary
Initial-route chunks SHALL contain only the health discovery call, the “Отладка” badge, and the lobby debug toggle from the debug feature.

#### Scenario: Ordinary initial route bundle
- **WHEN** login, lobby, or waiting room is loaded
- **THEN** the panel, forms, and rejection-reason table SHALL not be downloaded, while initial chunks contain only the allowed discovery call, badge, and toggle
- **AND** a bundle table SHALL report the exact gzip delta for each initial-route chunk against commit `5146b49`, with one-line justification for each non-zero delta

### Requirement: Lazy lobby debug settings
The lobby capital and duration fieldset SHALL load lazily only when discovery is true and the debug toggle is on.

#### Scenario: Lobby debug settings loading
- **WHEN** discovery is false or the debug toggle is off
- **THEN** the capital and duration fieldset SHALL not be downloaded

### Requirement: Lazy game debug panel
The debug panel, its forms, and rejection-reason table SHALL be in a lazy chunk below the async game-screen boundary.

#### Scenario: Ordinary game screen
- **WHEN** a game screen opens for an ordinary room
- **THEN** the debug panel chunk SHALL not load

### Requirement: Responsive debug panel
The game layout SHALL fit the debug panel at desktop 1440x900 without page scroll. On mobile 390x844, it SHALL open as a bottom sheet from mobile navigation with scrolling contained to its inner card and an unclipped host.

#### Scenario: Responsive debug panel
- **WHEN** a debug room is open at 1440x900 or 390x844
- **THEN** desktop SHALL show a compact collapsible side-column panel without page scroll and mobile SHALL provide the navigation-opened bottom sheet

#### Scenario: Discovery request count
- **WHEN** any route is loaded
- **THEN** exactly one `/api/health` request SHALL be made per page load
- **AND WHEN** an ordinary room is opened
- **THEN** the game screen SHALL issue no debug requests
