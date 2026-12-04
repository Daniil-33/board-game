# Design

## Context

The current core is `core-9`. `CreateGame` owns rules-version validation, `StartGame` fixes economy, `startTurn` fixes the turn deadline, `applyRoll` handles all gameplay dice, `landOn` handles chance, and `PlaceCasinoBet` handles casino outcomes. `createEngine` absorbs supplied entropy for accepted commands, then checks invariants. See `proposal.md` for motivation and the spec deltas for externally visible behavior.

## Goals / Non-Goals

**Goals:** Keep debug settings, one-use overrides and pause state in `GameState`; preserve the existing pure deterministic transition model; preserve ordinary game behavior and replay bytes; make every accepted debug action observable and invariant-checked.

**Non-Goals:** Change server/protocol/client behavior, add environment configuration, alter persistence or statistics, change ordinary game rules, or add mortgage fast-forward.

## Decisions

1. **Store debug data in core state.** Add a nullable debug state containing immutable lobby settings, pending dice/casino/chance overrides and a paused remaining duration. `CreateGame` validates optional settings and initializes the debug state; `StartGame` reads the capital override. This follows the existing snapshot-plus-log model and lets `upgradeState` supply `debug: null` for core-9 states. An out-of-core flag was rejected because it would not replay or restore with the game.

2. **Keep the three random draw seams local.** `applyRoll` checks dice override before calling the dice RNG; chance landing checks the chance override before its random index; casino bet checks the casino override before its random result. An override substitutes the value and skips that draw. The ordinary branches keep their current RNG calls. Order-roll code is not changed. Tests compare the RNG and result path for consumed and unused overrides while retaining the engine's existing accepted-command entropy behavior.

3. **Implement debug commands in one core module and register it with the existing engine.** Commands use revision guards and player actors in `playing`; each handler checks debug-room status, validates payloads, applies pending-decision and action-specific rules, and returns `DebugActionApplied` with the command type as `action` and its accepted payload as `details`. Existing legality codes are reused according to the proposal table. This keeps command-specific checks out of ordinary command handlers.

4. **Use direct token positioning followed by the existing landing dispatcher.** `DebugMoveToken` writes the active player's target position without calling `movePlayer`, so it cannot award a lap reward or advance mortgage laps. It marks the turn rolled with no double bonus and then invokes `landOn`, preserving purchase, rent, chance, casino and go-to-jail landing behavior. If `landOn` signals a forced turn closure, the command follows the existing sent-to-jail turn-closure path. `DebugActionApplied.details` records the requested destination; the projected position carries the result.

5. **Keep debug pause state separate from auction pause state.** The debug record stores remaining turn milliseconds; the turn's continuation and quota fields remain intact. `pendingDeadlines` omits the turn deadline while debug-paused, and resume computes a new deadline from the command time. If a purchase or auction opens while paused, the pause ends in that transition: the turn deadline becomes `now + remainingMs`, the pause clears, and public `DebugPauseEnded {reason}` follows the opening event. Purchase then uses that live deadline; auction keeps its own response timer. Rent and bank-charge decisions have no separate timer and remain open during pause.

6. **Preserve house and asset invariants through existing group data.** Asset transfer changes owner only after checking that its group has no houses, moves the mortgage record intact and clears the giver's lock. House setting checks the whole group, even-build constraints, count range and mortgage invariant before replacing the target count. Money adjustments use integer quanta and emit `BalanceChanged` with reason `debug-adjustment`.

7. **Make public event and state coverage exhaustive.** Add both debug events to `CoreEvent` and `EVENT_VISIBILITY`, and add `debug` as public in `STATE_VISIBILITY`. The normal engine invariant pass checks every accepted result, including debug commands; `checkInvariants` additionally validates debug-state shape and relationships.

## Risks / Trade-offs

- **Entropy is absorbed once per accepted command before handlers.** Override hooks must skip only their corresponding random primitive, and the tests must distinguish that from unrelated command entropy or another draw in the same transition. Ordinary random branches must remain byte-identical.
- **Direct movement can open a mandatory settlement.** The action must use the existing `landOn` path after marking the turn rolled; later asset/money debug commands then obey the pending-decision block.
- **Public pending overrides are visible to all players.** This is an accepted product requirement and keeps client controls consistent with the server's state projection.

## Migration Plan

New games use `core-10`. Upgrade stored `core-9` states by adding `debug: null`; older versions continue through the existing `core-7 → core-8 → core-9` steps before reaching core-10. No database or protocol migration is in this task.
