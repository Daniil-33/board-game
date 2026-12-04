# protocol/debug-mode Specification

## Purpose

Carry the accepted core debug command and event contract through protocol v9.

## Requirements

### Requirement: Protocol version

Protocol version SHALL be 9 for this schema set.

#### Scenario: Version clients consistently
- **WHEN** a client and server negotiate the protocol
- **THEN** both SHALL identify this schema set as protocol version 9

### Requirement: Debug command payload schemas

Client command schemas SHALL cover the nine debug commands from the archived
`2026-12-03-dbg-core` debug-mode spec. Their payload fields, literal unions and
identifiers SHALL match the core types exactly.

#### Scenario: Optional energy rent dice sum
- **WHEN** `DebugMoveToken` is decoded with `diceSum` omitted
- **THEN** the protocol SHALL accept the frame

#### Scenario: Reject null or out-of-range dice sum
- **WHEN** `DebugMoveToken` contains `diceSum: null`, a non-integer, or an
  integer outside 2..12
- **THEN** the protocol SHALL reject the frame

### Requirement: Debug event schemas

Server event schemas SHALL cover `DebugActionApplied`, `DebugOverrideUsed`, and
`DebugPauseEnded` with the payloads defined by the archived
`2026-12-03-dbg-core` debug-mode spec.

#### Scenario: Decode debug events
- **WHEN** a server frame contains any of the three debug events
- **THEN** the protocol event schema SHALL accept the exact core event shape
