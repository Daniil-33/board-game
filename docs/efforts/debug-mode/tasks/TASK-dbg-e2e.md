# Team Lead -> Engineer Task Handoff

```yaml
id: TASK-dbg-e2e
revision: 1
effort: EFF-debug-mode
project: economic-board-game
source_commit: beab5a7 # main with TASK-dbg-core, -server, -client (PR #135)
owner: team-lead
status: proposed
```

## Outcome

Browser evidence that the debug mode works end to end, the effort's completion
evidence (handoff r2 § Completion evidence) and the small follow-ups deferred
from the core and server reviews. After this task the CTO can accept
EFF-debug-mode.

## Acceptance criteria

Contracts: handoff `docs/efforts/debug-mode.md` r2 (C1-C15, completion
evidence 1-8); design r2; the archived OpenSpec `dbg-core`, `dbg-server`,
`dbg-client`; the "Test IDs" table in the body of PR #135 (dbg-client).

1. **Seven browser scenarios** (completion evidence 1-7), in a new
   `e2e/debug-mode.spec.ts`. Each runs with 2-3 browser clients in a debug
   room on the local compose stack with `DEBUG_ROOMS=1`. It drives only the
   UI and the dbg-client test ids: no `E2E_FIXTURES`, no test seed, no direct
   socket commands (except scenario 7, below).
   Every debug action a scenario performs must be shown ACCEPTED by the
   server: assert the command acknowledgement (outcome `accepted`) or the
   authoritative projection change, not only a UI state. In TASK-dbg-client a
   panel that rendered correctly had every command rejected by the core.
   1. A custom starting capital and turn duration; the lap reward derived from
      the chosen capital is asserted (C3).
   2. A set double, a set casino win and a set negative chance card. Each is
      visible as pending to every client, then appears in the journal as
      "отладка" only when used (C5, C6, C12).
   3. A token moved to a cell, with its landing effect (purchase offer or
      rent). The move counts as rolled and gives no lap reward (C8).
   4. A full group with houses given to a player, then a dice override lands
      another player there and the rent equals the expected amount (C10).
   5. Money given and taken (a take below zero is rejected with the reason
      shown inline), then a pause showing the remaining time, and a resume
      (C7, C9).
   6. A server restart (stop/start the compose server container) with pending
      overrides and a paused timer. After reconnect, every client sees the
      same pending overrides, and the timer is still paused (C13).
   7. An ordinary room in the same stack: the UI shows no panel and no badge.
      The client never sends debug commands in an ordinary room, so this
      scenario alone may use a raw protocol test client (a WebSocket speaking
      protocol v9 with a member's token). It sends each of the 9 debug
      commands, with a valid revision expectation, and asserts
      `NOT_DEBUG_ROOM` for every one (C2).
2. **E8 on staging** (completion evidence 8). On https://stage.focusima.space
   at 390x844, a debug room reproduces a chance loss followed by a bank charge
   using only debug actions. Evidence: the screenshot plus the stage-6 metric
   from `e2e/mobile-charge-fix.spec.ts` (all 40 board cells drawn; the charge
   sheet and its last action inside the viewport). Reuse that metric code; do
   not fork it. The run is read-only for staging except for its own room:
   no deploys and no configuration changes.
3. **Design pairs** (app screenshot + design reference) at 1440x900 and
   390x844 for room creation with debug options and for the debug panel
   (desktop panel, mobile sheet). The 1440x900 shots show no page scroll.
4. **ROADMAP.md "Сделано"** gains the debug-mode entry (it lists what was
   built, not new rules).
5. **Deferred review follow-ups** (no behaviour change):
   - dbg-server RVW-002: a post-restart assertion that a paused turn arms no
     timer;
   - dbg-server RVW-003: a game-store test of `snapshot.debug != null`
     consistency for debug rooms;
   - dbg-server RVW-004: move `DebugRoomsDeployTests` out of `HealthTests`
     into its own test class;
   - dbg-server RVW-001: rename the misnamed test "leaves ordinary-room debug
     rejection to core" to match what it asserts (server-side
     `NOT_DEBUG_ROOM`);
   - dbg-core RVW-007 (optional): extra energy-rent `diceSum` tests.
6. **Bundle.** No client product code is expected to change. If any client file changes, the debug UI stays in lazy chunks and the PR reports the initial-route gzip delta against a CLEAN baseline: a fresh worktree with its own install, never a symlinked `node_modules` (CTO ack 2026-12-04).
7. **CI.** The new spec runs in an existing browser job (or a new step inside
   it) with an `assert-playwright-result-counts.py` expected/skipped/
   unexpected check. All 4 checks are green on the exact head. E8 runs
   against staging and is NOT part of CI.

## Scope and non-goals

- In scope: `e2e/`, the CI workflow step for the new spec, `ROADMAP.md`
  "Сделано", and the test-only follow-ups in item 5 (server tests,
  `deploy/tests`, core tests).
- Not in scope: any product code change in core, server, protocol or client.
  If a scenario fails because of a product defect, stop and report it to the
  TL with the failing evidence. The fix is a separate task.

## Constraints and invariants

- `E2E_FIXTURES` / `E2E_TEST_SEED` stay `NODE_ENV=test`-only and unused by
  the debug spec.
- No production access; no agent-triggered deploy. Staging is used only for
  E8.
- Local stacks: `free -m` first, one stack at a time, `down -v` afterwards.
- Never write credentials into evidence.

## Dependencies

- Upstream: TASK-dbg-client merged and deployed to staging (the E8 run needs
  the panel on staging; check `/api/health` reports the merge sha and
  `debugRoomsEnabled: true`).

## Delegated decisions

The Engineer decides the spec structure, helpers, and how the CI step
restarts the server for scenario 6. Return to the TL: any product defect, any
missing or unstable test id, and any scenario that cannot be driven through
the UI alone.

## Required workflow

Explore -> Propose (OpenSpec change `dbg-e2e`; TL approval) -> Apply in a
fresh context -> Verify -> PR -> Review fixes. **The TL starts the
independent review after exact-head green CI; do not start it yourself.**
Archive before review. PR body edits go through the REST API, verified by
lastEditedAt.

## Required checks

`pnpm build`, `pnpm test`, `pnpm test:integration`, lint, `openspec validate
--all --strict`, the new spec locally (3 consecutive green runs to show it
isn't flaky), E8 evidence on staging, and all 4 CI checks green on the exact
head.

## Deliverables

The branch `agent/task-dbg-e2e`, its PR, evidence in
`/srv/agents/evidence/TASK-dbg-e2e/` (scenario results, E8 screenshot +
metric JSON, design pairs), the independent review, and residual risks.

The Engineer accepts the exact revision before editing.
