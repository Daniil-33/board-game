# Tasks

## 1. Deferred review follow-ups

- [x] 1.1 Add a game-store test proving `snapshot.debug != null` agrees with a debug room; verify with the focused server integration test.
- [x] 1.2 Assert after debug-room restart that a paused turn arms no timer; verify with the focused server integration test.
- [x] 1.3 Confirm `DebugRoomsDeployTests` is already a top-level test class separate from health tests; focused deploy coverage remains in that class.
- [x] 1.4 Rename the ordinary-room rejection test to describe server-side `NOT_DEBUG_ROOM`; verify with the focused server integration test.
- [x] 1.5 Add energy-rent `diceSum` coverage for every sum from 2 through 12; verify with the focused core test.

## 2. Local browser evidence

- [x] 2.1 Implement debug browser scenarios 1–5 using two or three UI clients and published test IDs; assert authoritative acceptance/projection for every debug action and verify the spec locally.
- [x] 2.2 Implement scenario 6 using a server-container restart while Postgres remains available; verify all clients recover identical pending overrides and the paused timer.
- [x] 2.3 Implement scenario 7 with UI checks and a protocol-v9 client for all nine `NOT_DEBUG_ROOM` rejections; verify the ordinary room exposes no debug badge or panel.
- [x] 2.4 Add the spec to browser CI with the expected/skipped/unexpected result-count check; verify three consecutive local spec runs and the full relevant CI job. Evidence: `/srv/agents/evidence/TASK-dbg-e2e/local-runs/`, `/srv/agents/evidence/TASK-dbg-e2e/ci-order/`; CI run 47298717893 at `5851dd0` passed the browser CI step.

## 3. Evidence and documentation

- [x] 3.1 Capture E8 on staging at 390x844 using only debug actions, save the screenshot and reused stage-6 metric JSON, and verify the metric shows 40/40 board cells and the charge sheet/action within the viewport. Evidence: `/srv/agents/evidence/TASK-dbg-e2e/e8/` (preflight, SHA-labeled screenshot, aggregate metric JSON; staging SHA matches `origin/main`).
- [x] 3.2 Capture app/design pairs for room creation and the debug panel at 1440x900 and 390x844; verify the desktop screenshots have no page scroll and all files are paired and documented. Blank-image guard passed for all eight PNGs; app `/version.txt` matches producer head `fd1a07baffff02107987398eb671b0529d4fc3ce`.
- [x] 3.3 Add the debug-mode completion entry under ROADMAP.md “Сделано”; verify the entry describes shipped scope without adding rules.

## 4. Integration verification

- [x] 4.1 Run `pnpm build`, `pnpm test`, `pnpm test:integration`, lint, and `openspec validate --all --strict`; record commands and results. All passed; evidence/results were reported via `agentctl` on 2026-12-04.
- [x] 4.2 Review the final diff against TASK-dbg-e2e acceptance criteria, verify all four required CI checks pass on the exact head, and record residual risks and evidence locations. Evidence: CI run 47298717893 at `5851dd0` passed 4/4 checks; local evidence in `/srv/agents/evidence/TASK-dbg-e2e/local-runs/` and `/srv/agents/evidence/TASK-dbg-e2e/ci-order/`. Final review-fix head CI is tracked on PR #137.

## Workflow follow-up

- Archive this OpenSpec change after implementation verification and before the Team Lead starts independent review.
- The Team Lead starts the independent review after exact-head CI is green; the Engineer does not initiate it.
