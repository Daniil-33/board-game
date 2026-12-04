# Debug mode: Team Lead technical design

Effort: `EFF-debug-mode`.
- Handoff: `docs/efforts/debug-mode.md` revision 2 (PR #129).
- Accepted by the Team Lead on 2026-12-03 (decisions/2026-12.md).
- Criterion numbers (C1..C15) and completion items (E1..E8) refer to the handoff.

This document holds only the decisions delegated to the Team Lead and the interpretations it states. Product rules come from the handoff, `ROADMAP.md` "Отладочный режим" and the accepted stage 1-6 specs.

## Facts checked against `main` (`cbb96d4`)

- **Randomness has exactly three draw sites:**
  - the dice: `applyRoll` in `turns.ts:146-150`, shared by `RollDice`, the `Timeout` auto-roll and jail attempts (`attemptJailRoll`);
  - the chance card: `special-cells.ts:38`;
  - the casino result: `special-cells.ts:72`.

  Board generation and order rolls (`setup.ts`, `board/generate.ts`) are separate and stay random (C5).
- **Economy:** fixed once at `StartGame` (`lifecycle.ts:144-151`). `startingCapital(n)` gives the capital; `lapReward`, the jail fee, the casino cap and the chance amounts all derive from `state.economy` (`money.ts`, `special-cells.ts:34,40-41`).
- **Turn deadline:** set in one place, `after(now, TURN_DURATION_MS)` (`turns.ts:81`). `pendingDeadlines` (`deadlines.ts`) is the host contract for timers.
- **Rules version:** `core-9`, with the pure `upgradeState` chain (`lifecycle.ts:11-15`), the stage-6 pattern.
- **Results:** `game_results` is written in `apps/server/src/db/game-store.ts:189`.
- **Deploy:** staging and production share `deploy/app/compose.yml`, which sets `NODE_ENV: production` and takes a per-environment env file via `deploy/deploy.sh`.
- **Test paths:** `E2E_FIXTURES` and `E2E_TEST_SEED` are NODE_ENV=test-only (`main-config.ts`, `context/test-context.ts`). This design does not touch them.

## Versions and stored games

| Item | Choice |
| --- | --- |
| Rules version | `core-10`, bumped once by the core task. `upgradeState` gains a neutral `core-9 → core-10` step: `debug: null`. |
| Protocol | `PROTOCOL_VERSION` is bumped in the server/protocol task. Client and server ship together. |
| Stored games | Snapshot upgrade, as in stage 6. Ordinary rooms get `debug: null`, so they are unchanged. |

## Switch and production guard (C1, C2, E2)

- **Server switch** `DEBUG_ROOMS=1`, read only in `apps/server/src/main-config.ts` (the core never reads env).
  - Off, or absent: debug room creation and every `Debug*` command are rejected at the server with `DEBUG_ROOMS_DISABLED`. Room summaries carry no debug flag, so the client shows no controls.
  - The server REFUSES TO START with `DEBUG_ROOMS=1` when `DEPLOY_ENV=production` (defence in depth).
- **Deploy:**
  - `deploy/app/compose.yml` passes `DEBUG_ROOMS: ${DEBUG_ROOMS:-0}` and `DEPLOY_ENV`.
  - `deploy/deploy.sh` exports `DEBUG_ROOMS=1` only for `staging`, and forces `DEBUG_ROOMS=0` for `production`, whatever the env file says.
  - Local dev and compose (`docker-compose.yml`, `docker-compose.dev.yml`) set `DEBUG_ROOMS=1`.
- **Guard test** in `deploy/tests/test_deploy.py`: rendering the production deploy (dry run / `docker compose config`) yields `DEBUG_ROOMS=0`, even with `DEBUG_ROOMS=1` in the env file or the caller's environment; and the server start check refuses the production combination. CI runs it.

## Room settings (C3, C4)

- `CreateGame` gains an optional `debug` object: `{ startingCapital: Money | null, turnDurationMs: 45000 | 120000 | 300000 | 600000 }`. It's validated in the core: the capital is a multiple of 10 in 1,000..1,000,000, or null for the formula. Absent means an ordinary room (`state.debug = null`).
- `StartGame` uses `debug.startingCapital ?? startingCapital(n)`. `lapReward`, the jail fee, the casino cap and the chance amounts follow through the existing formulas (C3 [CTO]).
- The turn deadline uses `state.debug?.turnDurationMs ?? TURN_DURATION_MS` (the `turns.ts:81` seam). `CONTINUATION_MS`, the purchase and auction durations are unchanged.
- The settings are fixed at `StartGame` (no command changes them later). The server stores the room's debug flag with the room, so the lobby, waiting room and header can mark it (C4).

## Debug state and commands in the core (C5-C13)

`state.debug: DebugState | null`, public in the projection (G4: visible to everyone from the moment it's set):

```
DebugState = {
  settings: { startingCapital: Money | null, turnDurationMs: number },
  nextDice: [d1, d2] | null,          // C5, used once
  nextCasino: 'win' | 'loss' | null,  // C6, used once
  nextChance: 'gain-5'|'loss-5'|'gain-10'|'loss-10' | null,  // C6, used once
  paused: { remainingMs: number } | null   // C7
}
```

**Overrides:** each draw site checks its override first, clears it, and does NOT advance `state.rng` when it's used. Replay stays exact: the override is state set by a logged command.

**Commands:** all `Debug*`; `allowedActors: ['player']` (any active member of a debug room, C5 "all players"); rejected with `NOT_DEBUG_ROOM` when `state.debug === null` (C2, enforced in the core AND at the server).

| Command | Payload | Effect / rejection |
| --- | --- | --- |
| `DebugSetDice` | `{d1,d2}` 1-6 | sets `nextDice` (replaces) |
| `DebugSetCasino` | `{result}` | sets `nextCasino` |
| `DebugSetChance` | `{card}` | sets `nextChance` |
| `DebugPause` / `DebugResume` | `null` | I1: freezes the turn deadline, including a forced-roll continuation (stores the remaining ms); `pendingDeadlines` omits the turn target while paused; resume sets `deadline = now + remaining`. Purchase and auction timers are unaffected; pause is rejected during an auction or purchase decision (`TIMER_NOT_PAUSABLE`). |
| `DebugMoveToken` | `{cell, diceSum?}` | C8 (r2 of this design: `diceSum` 2..12 is REQUIRED when the landing charges energy rent to another active player, used only for that rent; omit it otherwise; `null` is rejected): active player, before the roll; rejected in jail (G1, `IN_JAIL`). Sets the position with no lap reward and no mortgage lap (G3); applies `landOn`; turn rolled, not a double. |
| `DebugAdjustMoney` | `{playerId, delta}` | C9: a multiple of 10; the result is >= 0, no debt. |
| `DebugGiveAsset` | `{assetId, playerId}` | C10: free or owned; rejected if the asset's group has houses (G5, `GROUP_HAS_HOUSES`); a mortgage moves unchanged, with the giver's `lockedTurnId` cleared (G2). |
| `DebugSetHouses` | `{assetId, count}` | C10: 0-4; the owner owns the whole group; the even-building invariant holds; rejected on a mortgaged asset. |

**I2 blocking:** during an auction, a purchase decision, or an open rent or bank charge (`state.charge`), the move, money, give-asset and set-houses commands are rejected (`DEBUG_BLOCKED_PENDING_DECISION`). Overrides and pause stay allowed.

**Events (C12).** Reading of C12: "overrides are shown when they are used, not when they are set" refers to the JOURNAL entry. A pending override is visible in the panel and projection from the moment it is set (r2 G4; CTO 20261203T204435Z).

**Events:**
- opening a purchase decision or an auction while debug-paused AUTO-ENDS the pause (deadline = now + remaining) and emits `DebugPauseEnded { reason: 'purchase' | 'auction' }` (r2 of this design; keeps I1 "purchase and auction timers keep running");
- every `Debug*` command emits `DebugActionApplied { actorId, action, details }`; the journal shows it marked "отладка";
- an override that is consumed emits `DebugOverrideUsed { kind, value }` next to the normal event (`DiceRolled` / `CasinoResolved` / `ChanceDrawn`);
- the journal entry is written on USE (G4).

**Invariants:** every debug command ends with `checkInvariants` (C11). Debug actions skip costs, quotas and turn ownership only; they never bypass invariants.

## Recovery and statistics (C13, C14)

- All debug state lives in the core state, so snapshot + log replay restore settings, pending overrides and a paused timer. No server-side debug state beyond the room flag.
- The server re-arms timers from `pendingDeadlines`, which omits a paused turn.
- Statistics: `game_results` rows of debug games are stored with `debug = true` (a new column), and every statistics query filters them out. Chosen over not storing them, so debug results stay inspectable.

## Client (C15)

- **Room creation:** an "Отладка" toggle with the capital and turn-duration fields, shown only when the server reports debug rooms enabled.
- **"Отладка" markers:** in the lobby list, the waiting room and the game header.
- **Debug panel**, in the accepted design system:
  - desktop: a compact collapsible panel in the side column (no page scroll at 1440x900);
  - mobile (I4): a bottom sheet opened from the mobile navigation, in the stage-6 `game-dialogs` pattern (overflow on the inner card, PR #125);
  - controls: dice, casino, chance, pause/resume, a cell picker, money give/take, asset and houses;
  - unavailable actions show the core's reason.

## Tasks, order and integration

1. **TASK-dbg-core**: `core-10`. Debug state, the 9 commands, the 2 events, the override hooks, pause in `pendingDeadlines`, the C3 settings, invariants, projection, `upgradeState`; unit and replay tests per criterion; ordinary-room rejection tests (C2).
2. **TASK-dbg-server**: depends on 1.
   - the switch plus the production refusal; the room debug flag (persistence, lobby summary); the `CreateRoom` debug settings; protocol schemas plus the version bump; server-side rejection when off or in an ordinary room;
   - `game_results.debug` with filtering;
   - integration tests: a restart with pending overrides and a paused timer;
   - deploy: the staging switch, the production guard test, local compose.
3. **TASK-dbg-client**: depends on 2's protocol. Room creation, markers, the panel (desktop and mobile), journal entries; client unit tests.
4. **TASK-dbg-e2e**: depends on 1-3.
   - the 7 browser scenarios E4.1-E4.7 (2-3 clients, a debug room on a local stack with `DEBUG_ROOMS=1`; no `E2E_FIXTURES` needed);
   - **E8 on staging:** a chance loss + bank charge at 390x844 with the stage-6 metric (40/40 board, sheet in viewport), driven by the debug actions;
   - the design pairs; ROADMAP "Сделано".

Each task is one PR through review, `pr-merge-gate` and post-merge main CI. Staging auto-deploys `main` with debug rooms ON after task 2.

## Risks

- **Debug paths leaking into ordinary rooms (handoff risk):** covered by core AND server rejection tests (C2) plus the production guard (E2).
- **Override consumption order:** each override is used exactly at its draw site; the tests assert that `state.rng` is unchanged when an override is used, and advanced when it isn't.

## Revision history

- 1 (PR #130): initial TL design.
- 2: aligned with the merged core (PR #131, `c796c26`; the archived OpenSpec `dbg-core` holds the full rejection table). Changes:
  - `DebugMoveToken {cell, diceSum?}` for energy rent (TL decision on review RVW-003; the CTO was informed);
  - the pause auto-ends when a purchase decision or auction opens, with the event `DebugPauseEnded`;
  - additional codes `TIMER_ALREADY_PAUSED`, `TIMER_NOT_PAUSED` and `ALREADY_OWNER`;
  - `NOT_DEBUG_ROOM` precedes payload validation;
  - a debug pause clears when its turn closes.
