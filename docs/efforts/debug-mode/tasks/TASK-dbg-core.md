# Team Lead -> Engineer Task Handoff

```yaml
id: TASK-dbg-core
revision: 1
effort: EFF-debug-mode
project: economic-board-game
source_commit: 628812d # main with r2 (PR #129); rebase on main after this design PR merges
owner: team-lead
status: proposed
```

## Outcome

`packages/game-core` supports debug games at rules version `core-10`. A debug game carries its settings, the pending overrides and a pause in core state. Nine `Debug*` commands set and apply them deterministically. Ordinary games are byte-for-byte unchanged.

## Acceptance criteria

Product (handoff `docs/efforts/debug-mode.md` r2; design `docs/efforts/debug-mode/design.md`):

1. **Settings (C3).** `CreateGame` accepts an optional `debug: { startingCapital: Money | null, turnDurationMs: 45000|120000|300000|600000 }`.
   - The capital is a multiple of 10 in 1,000..1,000,000, or null for the formula; invalid values are rejected.
   - `StartGame` uses it, and `lapReward`, the jail fee, the casino cap and the chance amounts follow it through the existing formulas.
   - The turn deadline uses `turnDurationMs`; `CONTINUATION_MS`, the purchase and auction durations are unchanged.
   - The settings are immutable after `StartGame`.
2. **Overrides (C5, C6).**
   - `DebugSetDice {d1,d2}` (1-6) applies to the next `applyRoll` (RollDice, the Timeout auto-roll, a jail attempt, a bonus roll); order rolls stay random.
   - `DebugSetCasino {result}` applies to the next casino bet; `DebugSetChance {card}` (one of the 4) to the next chance draw.
   - Each is used once; setting it again replaces it. A used override does NOT advance `state.rng`.
3. **Pause (C7, I1).** `DebugPause`/`DebugResume` freeze and restore the current turn deadline, including a forced-roll continuation.
   - While paused, `pendingDeadlines` omits the turn target, and resume sets `deadline = now + remainingMs`.
   - Pause is rejected during an auction or purchase decision; their timers are never paused.
4. **Move (C8, G1, G3).** `DebugMoveToken {cell}`: the active player only, before the roll.
   - It's rejected if the player is in jail (`IN_JAIL`).
   - The token is moved with no lap reward and no mortgage lap count; the landing effects apply via `landOn`; the turn counts as rolled, not a double.
5. **Money (C9).** `DebugAdjustMoney {playerId, delta}`: an active player; delta a multiple of 10; the resulting balance >= 0; no debt.
6. **Assets (C10, G2, G5).**
   - `DebugGiveAsset {assetId, playerId}` takes a free or owned asset. It's rejected if the asset's group has houses (`GROUP_HAS_HOUSES`). A mortgage moves with the asset unchanged (advance, laps, pending), and the giver's `lockedTurnId` is cleared.
   - `DebugSetHouses {assetId, count}` takes 0-4. The owner owns the whole group, the even-building invariant holds, and it's rejected on a mortgaged asset.
   - No cost, quota or debt.
7. **Blocking (C11, I2).** During an auction, a purchase decision, or an open rent or bank charge, the move, money, give-asset and set-houses commands are rejected with `DEBUG_BLOCKED_PENDING_DECISION`; overrides and pause are allowed. Every debug command ends with `checkInvariants`.
8. **Events and visibility (C12, G4).**
   - Every debug command emits `DebugActionApplied {actorId, action, details}`.
   - A used override emits `DebugOverrideUsed {kind, value}` next to the normal event.
   - `state.debug` (incl. pending overrides) is PUBLIC in every player's projection.
9. **Ordinary rooms (C2).** With `state.debug === null`, every `Debug*` command is rejected with `NOT_DEBUG_ROOM`. Golden/replay tests of ordinary games are unchanged.
10. **Determinism and versions (C13).** `core-10` in `SUPPORTED_RULES_VERSIONS`, plus an `upgradeState` step `core-9 → core-10` (`debug: null`). Replay of a debug game, from the snapshot plus the log tail, restores settings, pending overrides and a paused timer exactly.

Technical proof (TL):
- A unit test per criterion and per rejection code.
- A property-style test that a used override leaves `state.rng` untouched, and that an unused one doesn't change draws.
- A replay test over a scripted debug game covering every command.
- The ordinary-game golden replay byte-identical.
- An `upgradeState` test from a core-9 snapshot.

## Scope and non-goals

- In scope: `packages/game-core` (state, commands, events, projection, `upgradeState`, rules version) and its tests. An OpenSpec change `dbg-core` with spec deltas for the core debug behaviour.
- Not in scope: the server, protocol and client (the next tasks); the switch; persistence; statistics; the mortgage fast-forward; any ordinary rule change.

## Canonical references

- `docs/efforts/debug-mode.md` r2 (C1-C15, G1-G5 and I1-I4 in the revision history).
- `docs/efforts/debug-mode/design.md` (this PR).
- Stage-6 core: `special-cells.ts`, `turns.ts` (`applyRoll`, `attemptJailRoll`), `deadlines.ts`, `lifecycle.ts`, `mortgage.ts`, `houses.ts`, `invariants.ts`, `projection.ts`.
- `openspec/specs/` as accepted after stage 6.

## Constraints and invariants

- Pure and deterministic. No env reads, no timers, no global randomness.
- Money in integer quanta Q(). Replay is exact.
- No change to any ordinary rule or event.
- `E2E_FIXTURES`/test-seed paths are untouched.

## Dependencies

- Upstream: main with stage 6 (cbb96d4) and this design PR.
- Downstream: TASK-dbg-server consumes the command and event shapes; keep them as in the design, or return changes to the TL first.

## Delegated decisions

The Engineer decides:
- internal helper structure;
- the exact `details` payload of `DebugActionApplied`;
- test organisation.

Return to the TL:
- any change to command or event names or shapes;
- any case where an override can't be applied without advancing `rng`;
- any invariant a debug action can't preserve.

## Required workflow

Explore -> Propose (OpenSpec change `dbg-core`; TL approval) -> Apply in a fresh context -> Verify -> PR -> Review fixes. **The TL starts the independent review after exact-head green CI; do not start it yourself.** Archive the OpenSpec change before the exact-head review.

## Required checks

`pnpm build`, `pnpm test`, lint, `openspec validate --all --strict`, all 4 CI checks green on the exact head. The ordinary-game golden replays are unchanged.

## Escalation conditions

Missing semantics, a conflict with a stage 1-6 rule, a debug action that can't be deterministic, or a needed ordinary-rule change: stop and ask the TL.

## Deliverables

The branch `agent/task-dbg-core`, its PR, evidence in `/srv/agents/evidence/TASK-dbg-core/`, the independent review, and residual risks.

The Engineer accepts the exact revision before editing.
