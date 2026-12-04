# Tasks

## 1. Debug state, settings and versioning

- [x] 1.1 Add debug-state and optional `CreateGame` settings validation, rules version `core-10`, and the `core-9 → core-10` upgrade; verify settings validation, ordinary state initialization and upgrade tests from `engine/debug-mode` and `engine/game-lifecycle`.
- [x] 1.2 Apply configured starting capital at `StartGame` and retain existing derived economy formulas; add `debug-adjustment` to balance events and verify ordinary and debug economy tests from `engine/economy` and `engine/debug-mode`.

## 2. Turn duration, pause and movement

- [x] 2.1 Apply debug turn duration to regular and bonus turns while preserving continuation, purchase and auction durations; verify ordinary 45-second behavior and each accepted debug duration from `engine/turn-cycle` and `engine/debug-mode`.
- [x] 2.2 Implement debug pause and resume with remaining-time state and `pendingDeadlines` behavior; verify continuation preservation, payment-open allowance, auction/purchase rejection, and repeated pause/resume rejection from `engine/debug-mode`.
- [x] 2.3 Implement direct token movement followed by normal landing and forced-jail closure effects, without lap rewards or mortgage lap processing; verify jail, ownership, already-rolled and pending-decision rejection cases from `engine/debug-mode`.

## 3. Random overrides

- [x] 3.1 Implement the dice override at the shared gameplay roll seam for manual, timeout and jail rolls; verify one-use replacement, order-roll isolation, event ordering, unchanged override draw state and ordinary RNG behavior from `engine/debug-mode` and `engine/command-execution`.
- [x] 3.2 Implement casino and chance overrides at their draw seams; verify one-use replacement, event adjacency, consumed and unused override RNG properties, and normal outcomes without overrides from `engine/debug-mode` and `engine/command-execution`.

## 4. Debug asset and money commands

- [x] 4.1 Implement debug command envelopes, ordinary-room rejection, `DebugActionApplied`, public event visibility and invariant checks; verify the complete shared and command-specific error contract from `engine/debug-mode`.
- [x] 4.2 Implement money adjustment with integer-quantum validation and `BalanceChanged`; verify unknown/inactive targets, negative-result rejection, pending-decision blocking and unchanged state on rejection from `engine/debug-mode` and `engine/economy`.
- [x] 4.3 Implement asset transfer and house setting with mortgage transfer, lock clearing, group-house blocking and even-building checks; verify every rejection code and state invariant from `engine/debug-mode`.

## 5. Projection and replay integration

- [x] 5.1 Expose debug settings, pending overrides and pause state in every player's projection; verify detached public projections and `DebugOverrideUsed` visibility from `engine/debug-mode`.
- [x] 5.2 Add a scripted replay covering all nine debug commands, pending override recovery, paused deadlines and a core-9 snapshot upgrade; verify replay state/events/deadlines and byte-identical ordinary golden replay from `engine/debug-mode` and `engine/game-lifecycle`.

## Workflow follow-up

- Archive `dbg-core` after implementation and verification are accepted, before the Team Lead starts the exact-head independent review, as required by the task handoff.
