# Proposal

## Why

Debug rooms need deterministic core controls so players can reproduce game situations without changing ordinary rooms. The core must persist settings, pending overrides and timer pauses in game state so command replay and snapshot recovery remain exact.

## What Changes

- Add debug-room settings for starting capital and turn duration, and retain them in core state from creation onward.
- Add deterministic one-use overrides for turn dice, casino outcomes and chance cards.
- Add the nine accepted `Debug*` commands for setting overrides, pausing and resuming, moving a token, adjusting money, transferring assets and setting houses.
- Add public debug action and override-used events, expose debug state in every player's projection, and validate invariants after each accepted debug command.
- Advance new games to `core-10` and upgrade persisted `core-9` states with `debug: null`.
- Preserve ordinary-game behavior and golden replay output.

## Capabilities

### New Capabilities

- `engine/debug-mode`: deterministic debug settings, commands, one-use overrides, pause/resume, events, projection and state upgrade behavior.

### Modified Capabilities

- `engine/game-lifecycle`: support core-10 and upgrade core-9 states.
- `engine/economy`: use the optional debug starting capital while retaining existing derived economy formulas.
- `engine/turn-cycle`: derive turn duration from immutable debug settings when present.
- `engine/command-execution`: allow an override-consuming draw to leave the RNG unchanged while preserving ordinary entropy absorption.

## Impact

Changes are limited to `packages/game-core` state, lifecycle, turn, special-cell, deadline, invariant, projection and command handling, plus its unit and replay tests. No protocol, server, client, persistence schema, deployment, statistics or ordinary game rule changes are included.

Behavior references: `GAME-BREAKDOWN.md` sections “Начальная настройка и деньги”, “Порядок ходов, ход и кости”, “Движение, круг и награда”, “Активы, рента и строительство”, “Ипотека и расчёт долгов”, “Особые клетки и события”, and “Принятые технические границы и текущая реализация”.

Out of scope: server switch and persistence wiring, protocol and client support, production/staging configuration, statistics exclusion, mortgage fast-forward, trade mechanics, and any change to ordinary game rules.

## Public rejection contract

Every debug command uses a revision expectation and a player actor. The engine's shared envelope failures apply to all nine commands: `REVISION_MISMATCH` for a stale or wrong expectation (**reused**); `ACTOR_NOT_ALLOWED` for a system actor (**reused**); `UNKNOWN_ACTOR` for an actor id that is not a game member (**reused**); `PHASE_NOT_ALLOWED` unless the game is playing (**reused**). After these shared envelope checks, every command in an ordinary game returns `NOT_DEBUG_ROOM` (**new**), before any command-specific payload or legality validation. Thus even a malformed payload in an ordinary playing game returns `NOT_DEBUG_ROOM`. In a debug game, malformed or out-of-range payloads return `INVALID_PAYLOAD` (**reused**). Only active game members may issue debug commands; an eliminated actor returns `PLAYER_ELIMINATED` (**reused**).

| Debug command | Rejection condition | Code | Code status |
| --- | --- | --- | --- |
| `DebugSetDice` | Payload is malformed or either die is not an integer in 1..6 | `INVALID_PAYLOAD` | Reused |
| `DebugSetDice` | Ordinary game (`state.debug === null`) | `NOT_DEBUG_ROOM` | New |
| `DebugSetCasino` | Payload is malformed or result is not `win` / `loss` | `INVALID_PAYLOAD` | Reused |
| `DebugSetCasino` | Ordinary game (`state.debug === null`) | `NOT_DEBUG_ROOM` | New |
| `DebugSetChance` | Payload is malformed or card is not one of the four accepted cards | `INVALID_PAYLOAD` | Reused |
| `DebugSetChance` | Ordinary game (`state.debug === null`) | `NOT_DEBUG_ROOM` | New |
| `DebugPause` | Payload is not null | `INVALID_PAYLOAD` | Reused |
| `DebugPause` | Ordinary game (`state.debug === null`) | `NOT_DEBUG_ROOM` | New |
| `DebugPause` | Auction or purchase decision is open | `TIMER_NOT_PAUSABLE` | New (required by design) |
| `DebugPause` | Turn is already paused | `TIMER_ALREADY_PAUSED` | New |
| `DebugResume` | Payload is not null | `INVALID_PAYLOAD` | Reused |
| `DebugResume` | Ordinary game (`state.debug === null`) | `NOT_DEBUG_ROOM` | New |
| `DebugResume` | Turn is not paused | `TIMER_NOT_PAUSED` | New |
| `DebugMoveToken` | Payload malformed, cell is not an integer on the board ring, or optional `diceSum` is not an integer in 2..12 | `INVALID_PAYLOAD` | Reused |
| `DebugMoveToken` | Energy rent is due to another active player and `diceSum` is missing | `INVALID_PAYLOAD` | Reused |
| `DebugMoveToken` | Ordinary game (`state.debug === null`) | `NOT_DEBUG_ROOM` | New |
| `DebugMoveToken` | Auction, purchase decision, rent or bank charge is open | `DEBUG_BLOCKED_PENDING_DECISION` | New (required by design) |
| `DebugMoveToken` | Actor is not the current turn owner | `NOT_ACTIVE_PLAYER` | Reused |
| `DebugMoveToken` | Current turn has already rolled | `ALREADY_ROLLED` | Reused |
| `DebugMoveToken` | Current player is in jail | `IN_JAIL` | New (required by design) |
| `DebugAdjustMoney` | Payload malformed or delta is not a multiple of 10 | `INVALID_PAYLOAD` | Reused |
| `DebugAdjustMoney` | Ordinary game (`state.debug === null`) | `NOT_DEBUG_ROOM` | New |
| `DebugAdjustMoney` | Auction, purchase decision, rent or bank charge is open | `DEBUG_BLOCKED_PENDING_DECISION` | New (required by design) |
| `DebugAdjustMoney` | `playerId` is unknown | `PLAYER_NOT_FOUND` | Reused |
| `DebugAdjustMoney` | `playerId` is eliminated | `PLAYER_ELIMINATED` | Reused |
| `DebugAdjustMoney` | Resulting balance would be negative | `INSUFFICIENT_FUNDS` | Reused |
| `DebugGiveAsset` | Payload malformed | `INVALID_PAYLOAD` | Reused |
| `DebugGiveAsset` | Ordinary game (`state.debug === null`) | `NOT_DEBUG_ROOM` | New |
| `DebugGiveAsset` | Auction, purchase decision, rent or bank charge is open | `DEBUG_BLOCKED_PENDING_DECISION` | New (required by design) |
| `DebugGiveAsset` | `playerId` is unknown | `PLAYER_NOT_FOUND` | Reused |
| `DebugGiveAsset` | `playerId` is eliminated | `PLAYER_ELIMINATED` | Reused |
| `DebugGiveAsset` | `assetId` does not identify a board asset | `NOT_AN_ASSET` | Reused |
| `DebugGiveAsset` | Any house remains in the asset's group | `GROUP_HAS_HOUSES` | New (required by design) |
| `DebugGiveAsset` | Target player already owns the asset | `ALREADY_OWNER` | New (required by clarification) |
| `DebugSetHouses` | Payload malformed or count is not an integer in 0..4 | `INVALID_PAYLOAD` | Reused |
| `DebugSetHouses` | Ordinary game (`state.debug === null`) | `NOT_DEBUG_ROOM` | New |
| `DebugSetHouses` | Auction, purchase decision, rent or bank charge is open | `DEBUG_BLOCKED_PENDING_DECISION` | New (required by design) |
| `DebugSetHouses` | `assetId` is unknown or not a buildable asset | `NOT_A_BUILDABLE_ASSET` | Reused |
| `DebugSetHouses` | Asset's whole group is not owned by one player | `GROUP_INCOMPLETE` | Reused |
| `DebugSetHouses` | Requested count would violate even building | `UNEVEN_BUILD` | Reused |
| `DebugSetHouses` | Target asset is mortgaged | `GROUP_MORTGAGED` | Reused |

`NOT_DEBUG_ROOM`, `IN_JAIL`, `GROUP_HAS_HOUSES`, `DEBUG_BLOCKED_PENDING_DECISION`, `TIMER_NOT_PAUSABLE`, `TIMER_ALREADY_PAUSED`, `TIMER_NOT_PAUSED` and `ALREADY_OWNER` are new codes. All other codes in the table are reused from the core. `DebugPause` and `DebugResume` are permitted while rent or a bank charge is open; the shared pending-decision rejection applies only to move, money, asset transfer and house changes. During an auction or purchase decision pause returns `TIMER_NOT_PAUSABLE`, as required by C7. A pause is scoped to the current turn: every turn closure clears it, and any next turn, including a bonus turn, starts unpaused with a fresh configured deadline. Giving an asset to its current owner is rejected with `ALREADY_OWNER`, without state change or event.
