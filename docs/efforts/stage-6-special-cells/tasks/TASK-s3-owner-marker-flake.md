# Team Lead -> Engineer Task Handoff

```yaml
id: TASK-s3-owner-marker-flake
revision: 1
effort: EFF-stage-6-special-cells # CTO rulings 20261203T092001Z (item 1) and 20261203T145805Z (item 2): a test-only task after TASK-s6-e2e, before the stage-6 acceptance
project: economic-board-game
source_commit: dfb1f55c21a0a69dfedd1551d80065fa9de4e3d3 # main after PR #122 (TASK-s6-e2e)
owner: team-lead
status: ready
```

## Outcome

Two test-robustness items, one Engineer, one PR, test-only.

### Item 1: stage 3 owner marker

The stage 3 owner-marker check `expectOwner` (`e2e/stage3.spec.ts:441-475`, the canvas poll at :453-459) is robust. A correctly drawn owner marker always passes, and a missing or wrong-colour marker always fails. Sampling and the predicate are redesigned from MEASURED sample distributions, not tuned until green.

Background (TASK-s6-mobile-charge-fix investigation, `/srv/agents/evidence/TASK-s6-mobile-charge-fix/root-cause.md` § "Stage 3 marker poll"):
- CI job `139038587994` (run `45565321705`, artifact `15000486016`) failed at `e2e/stage3.spec.ts:188` -> `expectOwner`. At cell 32 exactly 12 of 24 sample groups matched the owner colour; the predicate needs MORE than half (`matches > samples.length / 2`, :458).
- The marker is visible in the captured board image, and the retry passed.
- The predicate sits at its boundary: a pixel-sampling design problem, not a rendering defect.

### Item 2: seed-129 jail banner (CTO 20261203T145805Z)

`e2e/compose.spec.ts:138 › seed 129: setup tie, three doubles jail before movement and first final-rule jail attempt` failed in CI run `47131819518` (job `144343279512`, docs-only PR #126 on main `dfb1f55`).
- `assertBoardBannerGeometry` (`e2e/helpers.ts:54`, called at `compose.spec.ts:186`) timed out polling the canvas `data-banner-bounds`.
- The error context shows "В тюрьме · попытка 2 из 3", while the test asserts the FIRST final-rule jail attempt.
- Evidence: `/srv/agents/evidence/EFF-stage-6-special-cells/flake-compose129-pr126/`.
- TL hypothesis: the server turn deadline fired during an idle gap and advanced the jail attempt, so the banner was gone.

Item 2 acceptance:
- **(a) Confirm the mechanism first** from the trace and server/scenario logs, showing the deadline event with timestamps relative to the test's actions. Until then it's a hypothesis. Report it to the TL before changing the test.
- **(b) Deterministic fix:** the banner assertion is deterministic relative to the game state.
  - Drive the sequence without idle gaps, or control the deadline through the existing test-only seeded configuration.
  - NEVER lengthen waits or timeouts as the fix; NO production behaviour change.
- **(c) Audit** every other seeded compose spec for the same assert-after-idle pattern and LIST them in the PR body. Fix the ones that share the risk.
- **(d) Prove it:**
  - the `compose-browser-seeded` job set 10x green locally (fresh stacks);
  - a demonstration that the OLD test fails when the deadline is forced early, and the new one passes under the same forcing.

## Acceptance criteria (item 1)

1. **Measure first.** Collect `markerSamples` distributions for owned and unowned cells:
   - across all stage 3 owner checks, in at least 10 local runs at 1440x900 (and 390x844 where the spec checks mobile);
   - plus the available CI artifacts, including job 139038587994's `marker-failure-*.json`.
   - Report per cell: total groups, matching groups, and how far each group's pixels are from the target colour.
   - Record it all in `/srv/agents/evidence/TASK-s3-owner-marker-flake/`.
2. **Redesign from the data.** Choose the sample geometry (from `cellRect` and the marker's drawn position) and the predicate, so that:
   - for owned cells, the worst measured case clears the threshold with a stated margin;
   - for unowned or other-owner cells, the best measured case is below it with a stated margin.

   State both margins in the PR body. **Relax nothing without evidence**: any threshold change needs measured evidence that the marker is visibly present in the cases it newly accepts.
3. **Discrimination proof** (permanent or scratch, recorded in evidence): with the marker not drawn, or drawn in another player's colour (e.g. a scratch override of the marker colour), `expectOwner` FAILS. The unowned case still fails when a marker is present.
4. **Reliability:** `e2e/stage3.spec.ts` green in at least 10 consecutive local runs on fresh stacks, plus CI green on the exact head.
5. **Diagnostics stay:** a failure still writes the `marker-failure-*.png/json` attachments with the sample geometry and per-group distances.
6. `pnpm build`, `pnpm test`, client lint, E2E typecheck and `openspec validate --all --strict` pass. All 4 CI checks green on the exact head. No green skip: the stage 3 run has the same result-count guard as the seeded cases if it runs in a guarded job; otherwise say why not.

## Scope and non-goals

In scope:
- `e2e/compose.spec.ts` and other seeded specs found in the item-2 audit (test code only);
- `e2e/stage3.spec.ts` (`expectOwner`, `markerSamples` and helpers);
- shared e2e helpers if the sampler moves there;
- evidence.

Not in scope:
- any production code (client renderer, board layout, server);
- other stage specs, except a shared sampler used identically;
- changing what the scenarios assert, other than the owner-marker check's mechanism.

## Constraints and invariants

- **No production code changes.** If the data shows the marker is NOT drawn reliably (a real render defect), STOP and escalate to the TL.
- No waits, retries or poll-timeout increases as the fix: the fix is in sampling geometry and predicate design.
- Local stacks: `free -m` first; one stack; a unique project name; inline `POSTGRES_PASSWORD=ephemeral-ci-database` (no .env); `docker compose down -v`.
- **Records rule (CTO):** handoffs and archived OpenSpec changes change only by a new revision. The PR body includes `git diff <your base> HEAD -- docs/efforts openspec/changes/archive` with empty output.
- **CI re-run rule** (CTO 20261203T092001Z): until this task lands, a stage3 CI re-run is allowed only for the exact expectOwner boundary, recorded by the TL; any other failure blocks.

## Required workflow

1. Explore and measure (item 1 AC1; item 2 (a)). Report the distributions, the confirmed item-2 mechanism and the proposed designs to the TL BEFORE changing either test; transition `exploring -> proposed` yourself.
2. Apply on the TL's go.
3. Verify (AC3-AC6).
4. PR.
5. **The TL starts the independent review after exact-head green CI. Do not start one yourself.** No self-review, no merge, no pushes while a review is open.

## Escalation conditions

Escalate to the TL if:
- the measurements show a real render defect (the marker sometimes not drawn);
- a production code change seems necessary;
- the stage 3 scenario itself must change.

## Deliverables

- The branch `agent/task-s3-owner-marker-flake` and its PR.
- Evidence in `/srv/agents/evidence/TASK-s3-owner-marker-flake/` (distributions, the design rationale, the discrimination proof, the 10x runs).
- The independent review report.
