# engine/debug-mode Specification

## Purpose

Debug mode lets players reproduce game situations through logged core commands while preserving deterministic replay and the behavior of ordinary games.

## Requirements

### Requirement: Debug game settings
`CreateGame` MAY accept `debug: {startingCapital, turnDurationMs}`. Starting capital SHALL be null or a multiple of 10 in 1,000..1,000,000; turn duration SHALL be 45,000, 120,000, 300,000 or 600,000 ms. A debug game SHALL store these settings from creation; absent settings SHALL identify an ordinary game. Debug settings SHALL remain unchanged after `StartGame`.

#### Scenario: Debug settings are stored
- **WHEN** `CreateGame` receives a valid debug configuration
- **THEN** the state SHALL retain that configuration in public debug state

#### Scenario: Ordinary settings are absent
- **WHEN** `CreateGame` has no debug configuration
- **THEN** `state.debug` SHALL be null

#### Scenario: Settings stay fixed after start
- **WHEN** a debug game accepts `StartGame`
- **THEN** its debug settings SHALL remain unchanged for the rest of the game

#### Scenario: Invalid debug settings
- **WHEN** capital or duration is malformed or outside the accepted values
- **THEN** `CreateGame` SHALL reject with `INVALID_PAYLOAD` and preserve state

### Requirement: Debug commands are isolated to debug games
Every `Debug*` command SHALL reject an ordinary game with `NOT_DEBUG_ROOM` and leave state unchanged. Debug commands SHALL use revision guards and player actors during `playing`. After shared envelope checks for revision, actor kind, actor membership and phase, the ordinary-game check SHALL precede payload validation.

#### Scenario: Ordinary game rejects debug commands
- **WHEN** any `Debug*` command reaches a game whose `state.debug` is null
- **THEN** the engine SHALL reject it with `NOT_DEBUG_ROOM` and no events

#### Scenario: Ordinary game check precedes payload validation
- **WHEN** a well-enveloped `Debug*` command in an ordinary playing game has a malformed payload
- **THEN** the engine SHALL reject it with `NOT_DEBUG_ROOM`, before command-specific payload validation

#### Scenario: Stale debug command
- **WHEN** a debug command carries a stale or wrong revision expectation
- **THEN** the engine SHALL reject it with `REVISION_MISMATCH` without changing state or RNG

#### Scenario: Eliminated actor
- **WHEN** an eliminated game member issues a debug command
- **THEN** the engine SHALL reject it with `PLAYER_ELIMINATED`

### Requirement: Debug dice override
`DebugSetDice {d1,d2}` SHALL accept integer dice values 1 through 6, replace any pending dice override, and apply once to the next gameplay `applyRoll`, including manual, timeout and jail rolls. Order rolls SHALL ignore the override. Using it SHALL not advance the RNG and SHALL emit `DebugOverrideUsed {kind: 'dice', value}` adjacent to `DiceRolled`.

#### Scenario: Dice override on a manual roll
- **WHEN** a player sets dice to 2 and 5 and the turn owner rolls
- **THEN** `DiceRolled` SHALL contain 2 and 5, the override SHALL clear, and `DebugOverrideUsed` SHALL be adjacent to it

#### Scenario: Dice override on timeout and jail rolls
- **WHEN** a dice override is pending as a `Timeout` auto-roll or jail attempt occurs
- **THEN** that roll SHALL use the configured values once and clear the override

#### Scenario: Order roll ignores dice override
- **WHEN** a dice override is pending during order resolution
- **THEN** order dice SHALL remain random and the override SHALL remain pending

#### Scenario: Unused override does not alter another draw
- **WHEN** a random draw for a different mechanic occurs while an override remains pending
- **THEN** that draw SHALL match the same state and RNG without the unused override, and the override SHALL remain pending

#### Scenario: Setting dice override replaces it
- **WHEN** a second dice override is accepted before a gameplay roll
- **THEN** only the second pair SHALL be used

#### Scenario: Invalid dice override
- **WHEN** either die is malformed or outside 1..6
- **THEN** the command SHALL reject with `INVALID_PAYLOAD` and preserve state

### Requirement: Casino and chance overrides
`DebugSetCasino {result}` and `DebugSetChance {card}` SHALL replace their respective pending override and be consumed once by the next matching casino bet or chance draw. A consumed override SHALL bypass its RNG draw, clear from state, and emit the matching `DebugOverrideUsed` adjacent to the normal result event.

#### Scenario: Casino override is consumed once
- **WHEN** a casino bet occurs with a pending `win` or `loss` result
- **THEN** that outcome SHALL be used, the override SHALL clear, and the RNG SHALL not advance for the casino draw

#### Scenario: Chance override is consumed once
- **WHEN** a chance cell is drawn with a pending accepted card
- **THEN** that card and its normal amount SHALL be used, the override SHALL clear, and the RNG SHALL not advance for the chance draw

#### Scenario: Override replacement
- **WHEN** a casino or chance override is set again before use
- **THEN** the latest value SHALL replace the prior value

#### Scenario: Invalid casino or chance override
- **WHEN** a result or card literal is not in its accepted set
- **THEN** the command SHALL reject with `INVALID_PAYLOAD` and preserve state

### Requirement: Debug pause and resume
`DebugPause` SHALL store remaining turn time and omit its deadline. `DebugResume` SHALL set deadline to `now + remainingMs` and clear pause. If purchase or auction opens while paused, pause SHALL end in that transition, restoring the turn deadline and emitting public `DebugPauseEnded` after the opening event. Purchase SHALL use the restored deadline; auction SHALL retain its response timer. Turn closure SHALL clear pause; the next turn SHALL start unpaused with a fresh configured deadline.

#### Scenario: Pause a running turn
- **WHEN** a debug turn has a deadline T and is paused at time N before T
- **THEN** it SHALL store T-N remaining milliseconds and omit the turn target from `pendingDeadlines`

#### Scenario: Resume a paused turn
- **WHEN** a paused turn with R milliseconds remaining is resumed at time N
- **THEN** its deadline SHALL become N+R and its turn target SHALL appear in `pendingDeadlines`

#### Scenario: Closing a paused turn clears its pause
- **WHEN** a paused current turn closes through `EndTurn`, a forced closure such as go-to-jail, or bankruptcy
- **THEN** the pause SHALL be discarded and any subsequent regular or bonus turn SHALL start unpaused with a fresh configured deadline

#### Scenario: Pause preserves a continuation
- **WHEN** a turn continued after an automatic roll is paused and resumed
- **THEN** the continuation state and its remaining duration SHALL be preserved

#### Scenario: Pause while a purchase or auction is open
- **WHEN** `DebugPause` is issued during a purchase decision or auction
- **THEN** it SHALL reject with `TIMER_NOT_PAUSABLE` and preserve state

#### Scenario: Opening a purchase ends a pause
- **WHEN** a paused turn opens a purchase decision through token movement or a roll
- **THEN** its deadline SHALL be restored to `now + remainingMs`, pause SHALL clear, `DebugPauseEnded {reason: 'purchase'}` SHALL follow `PurchaseOffered`, and the purchase SHALL use the live turn deadline

#### Scenario: Opening an auction ends a pause
- **WHEN** a paused turn opens an auction
- **THEN** pause SHALL clear and `DebugPauseEnded {reason: 'auction'}` SHALL follow `AuctionStarted`; the auction response deadline SHALL remain unchanged

#### Scenario: Resume after pause ended automatically
- **WHEN** `DebugResume` is issued after a purchase or auction ended the pause
- **THEN** it SHALL reject with `TIMER_NOT_PAUSED`

#### Scenario: Repeated pause or resume without a pause
- **WHEN** `DebugPause` is issued while already paused, or `DebugResume` while not paused
- **THEN** the command SHALL reject with `TIMER_ALREADY_PAUSED` or `TIMER_NOT_PAUSED`, respectively, with no event or mutation

#### Scenario: Pause during mandatory payment
- **WHEN** rent or a bank charge is open and the turn is not in an auction or purchase decision
- **THEN** pause and resume SHALL remain available and SHALL not settle or change that payment

### Requirement: Debug token movement
`DebugMoveToken {cell, diceSum?}` SHALL move the current player before rolling with no lap processing, mark the turn rolled without a double bonus, and apply normal landing effects. Optional `diceSum` SHALL be an integer 2..12. It is required only when landing on an unmortgaged energy asset with rent due to another active player, and then affects only energy rent. On other landings it is ignored.

#### Scenario: Move to a landing cell
- **WHEN** the current turn owner moves their token to a valid cell before rolling
- **THEN** the token SHALL move directly, the turn SHALL count as rolled without a double, and normal landing effects SHALL occur

#### Scenario: Charge energy rent using the supplied dice sum
- **WHEN** a move lands on an unmortgaged energy asset owned by another active player
- **THEN** the command SHALL require `diceSum` from 2 through 12 and SHALL use it only for energy rent, without affecting position, lap reward or doubles

#### Scenario: Require dice sum only when energy rent is due
- **WHEN** a move lands on an energy asset without a rent owed to another active player
- **THEN** `diceSum` MAY be omitted and SHALL not affect the landing

#### Scenario: Ignore dice sum for other landings
- **WHEN** a valid `diceSum` is supplied for a logistics, monopoly or other landing
- **THEN** it SHALL be ignored and SHALL not change movement, rent or double status

#### Scenario: Move across the start cell
- **WHEN** a debug token move changes the position from one side of cell 0 to the other
- **THEN** it SHALL not award lap reward or advance mortgage laps

#### Scenario: Move a jailed player
- **WHEN** the current player is in jail and attempts a debug move
- **THEN** the command SHALL reject with `IN_JAIL`

#### Scenario: Move after roll or by another player
- **WHEN** the current turn owner has already rolled or a different player issues the move
- **THEN** the command SHALL reject with `ALREADY_ROLLED` or `NOT_ACTIVE_PLAYER`, respectively

#### Scenario: Debug move is not a double
- **WHEN** a debug move is accepted before the roll
- **THEN** the turn SHALL be marked rolled with no pending bonus and a zero doubles streak

#### Scenario: Move to an invalid cell
- **WHEN** the cell is malformed or outside the board ring
- **THEN** the command SHALL reject with `INVALID_PAYLOAD`

### Requirement: Debug money adjustment
`DebugAdjustMoney {playerId, delta}` SHALL accept deltas in integer quanta of 10 and update the named active player's balance directly, without opening debt or charging a quota. It SHALL reject an unknown or eliminated target and any result below zero.

#### Scenario: Increase or decrease a balance
- **WHEN** a valid adjustment changes an active player's balance without making it negative
- **THEN** the balance SHALL change by exactly delta and a public `BalanceChanged` event with reason `debug-adjustment` SHALL report the change

#### Scenario: Reject invalid target or negative result
- **WHEN** the target is unknown or eliminated, or the result would be below zero
- **THEN** the command SHALL reject with `PLAYER_NOT_FOUND`, `PLAYER_ELIMINATED` or `INSUFFICIENT_FUNDS`, respectively

#### Scenario: Reject a non-quantized delta
- **WHEN** delta is malformed or not a multiple of 10
- **THEN** the command SHALL reject with `INVALID_PAYLOAD`

### Requirement: Debug asset transfer
`DebugGiveAsset {assetId, playerId}` SHALL transfer a free or owned asset to an active player without cost. Mortgages SHALL move unchanged with the asset, except that the giver's `lockedTurnId` SHALL be cleared. Transfer SHALL reject when any asset in the group has houses.

#### Scenario: Transfer an unbuilt asset
- **WHEN** a free or owned asset with no group houses is given to an active player
- **THEN** ownership SHALL change without cost and any mortgage data SHALL move unchanged except for the giver's cleared lock

#### Scenario: Reject unknown or eliminated target
- **WHEN** the target player is unknown or eliminated
- **THEN** the command SHALL reject with `PLAYER_NOT_FOUND` or `PLAYER_ELIMINATED`

#### Scenario: Reject giving an asset to its current owner
- **WHEN** the current owner is named as the recipient
- **THEN** the command SHALL reject with `ALREADY_OWNER`, leave state unchanged and emit no event

#### Scenario: Reject unknown asset or group houses
- **WHEN** the asset id is unknown or its group contains houses
- **THEN** the command SHALL reject with `NOT_AN_ASSET` or `GROUP_HAS_HOUSES`

### Requirement: Debug house setting
`DebugSetHouses {assetId, count}` SHALL set a buildable asset's houses to an integer 0 through 4 only when one player owns the whole group, the resulting group has a maximum-minus-minimum house count of at most 1, and the target asset is not mortgaged. Setting the count to 0 SHALL remove the asset's entry from the houses record. Setting an already empty asset to 0 SHALL be accepted as a no-op and still emit `DebugActionApplied`. The command SHALL bypass cost and build quota.

#### Scenario: Set houses while preserving invariants
- **WHEN** a valid count preserves whole-group ownership and even building on an unmortgaged asset
- **THEN** the house count SHALL change without cost or quota use

#### Scenario: Remove houses down to zero
- **WHEN** a valid house change sets a count from 1 or more to 0
- **THEN** the asset SHALL be absent from the houses record and the result SHALL pass invariants

#### Scenario: Set zero on an empty asset
- **WHEN** an owned buildable asset has no houses and count 0 is requested
- **THEN** the command SHALL be accepted as a no-op and emit `DebugActionApplied`

#### Scenario: Validate the resulting group
- **WHEN** a house count is changed
- **THEN** the target's requested count SHALL replace its current count for the even-building check, which SHALL reject only when resulting max minus min exceeds 1

#### Scenario: Reject illegal asset or group
- **WHEN** the asset is not buildable, the whole group is not owned by one player, the count breaks even building, or the target asset is mortgaged
- **THEN** the command SHALL reject with `NOT_A_BUILDABLE_ASSET`, `GROUP_INCOMPLETE`, `UNEVEN_BUILD` or `GROUP_MORTGAGED`, respectively

#### Scenario: Reject invalid count
- **WHEN** count is malformed or outside 0..4
- **THEN** the command SHALL reject with `INVALID_PAYLOAD`

### Requirement: Debug command visibility and invariants
Every accepted debug command SHALL emit `DebugActionApplied {actorId, action, details}` and SHALL pass the resulting state through invariant checks. Each consumed override SHALL emit public `DebugOverrideUsed {kind, value}` adjacent to the normal event. Debug state, settings, pending overrides and pause information SHALL be public in every player's projection.

#### Scenario: Accepted action is journal-visible
- **WHEN** any debug command is accepted
- **THEN** its events SHALL include a public `DebugActionApplied` with the issuing actor and action details

#### Scenario: Pending debug state is public
- **WHEN** any player requests a state projection while an override or pause is pending
- **THEN** the projection SHALL include the same public debug state

#### Scenario: Automatic pause end is journal-visible
- **WHEN** a paused turn opens a purchase or auction
- **THEN** public `DebugPauseEnded {reason}` SHALL follow `PurchaseOffered` or `AuctionStarted` in the same transition

#### Scenario: Debug action violates an invariant
- **WHEN** a debug action would produce an invalid core state
- **THEN** the engine SHALL reject or fail invariant validation rather than return that invalid state

### Requirement: Debug replay and core upgrade
Debug settings, pending overrides and pause data SHALL be part of deterministic core state so replay from a snapshot and ordered command tail reproduces exact state and events. New games SHALL use `core-10`, and `core-9` snapshots SHALL upgrade by adding `debug: null`.

#### Scenario: Replay pending overrides and pause
- **WHEN** a debug log ends while a turn is paused with non-null remaining time
- **THEN** the replayed state and pending deadlines SHALL equal live execution, including the saved pause duration and omitted turn deadline

#### Scenario: Upgrade ordinary core-9 snapshot
- **WHEN** a persisted core-9 state is upgraded
- **THEN** it SHALL become core-10 with `debug: null` and all other state preserved

#### Scenario: Ordinary replay stays byte-identical
- **WHEN** an ordinary game log is replayed under the upgraded core
- **THEN** its full state and events SHALL remain byte-identical to the existing golden replay

### Requirement: Debug actions block on pending decisions
During an auction, purchase decision, open rent or bank charge, token movement, money adjustment, asset transfer and house setting SHALL reject with `DEBUG_BLOCKED_PENDING_DECISION`. Overrides remain available; pause and resume follow their timer-specific rules.

#### Scenario: Block state-changing debug actions during a decision
- **WHEN** any blocked debug action is issued while an auction, purchase decision, rent or bank charge is open
- **THEN** it SHALL reject with `DEBUG_BLOCKED_PENDING_DECISION` and preserve state

#### Scenario: Allow overrides during a decision
- **WHEN** a debug override is set while an auction, purchase decision or payment is open
- **THEN** the override command SHALL remain available and leave the pending decision unchanged
