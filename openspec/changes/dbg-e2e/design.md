# Design

## Context

See proposal.md for motivation and scope. The accepted behavior is defined by `docs/efforts/debug-mode.md` revision 2, its design, archived `dbg-core`, `dbg-server`, and `dbg-client` changes, and the test-ID table in PR #135. The client exposes stable IDs for debug room creation, every panel action, pending overrides, rejection reasons, and debug journal entries. The existing browser suite runs against a Docker Compose stack, and `e2e/mobile-charge-fix.spec.ts` contains the accepted mobile board and charge-sheet pixel metric.

## Goals / Non-Goals

**Goals:** produce observable evidence for every handoff completion item, keep each debug UI action tied to an authoritative accepted projection or event, and keep the CI run repeatable and diagnosable.

**Non-Goals:** alter product behavior, add test-only server fixtures or seeds to the debug scenarios, fork the stage-6 mobile metric, or modify staging configuration.

## Decisions

- Keep the seven local browser scenarios in `e2e/debug-mode.spec.ts` and exercise scenarios 1–6 through the visible UI in two or three independent browser contexts. Use only the published dbg-client test IDs. Acceptance assertions must inspect the authoritative updated projection, pending override list, journal event, or resulting game state; a rendered control alone is insufficient.
- For scenario 7, create an ordinary room through the UI and use the permitted raw protocol client only after obtaining a member token and current revision. Send each of the nine protocol-v9 debug commands and assert the server's `NOT_DEBUG_ROOM` rejection. Also assert the ordinary room has neither debug badge nor panel.
- Implement scenario 6 by stopping and restarting only the server service in the unique Compose project, leaving Postgres intact. Reconnect all browser contexts and verify identical pending overrides and paused remaining time, then inspect the re-armed timer set through observable behavior or server evidence as the existing contracts permit.
- Run the debug spec as a separate step in the existing browser CI job. Preserve the repository's result-count assertion so expected skips and unexpected skips/failures are visible.
- Capture E8 on staging at 390x844 in a dedicated room. Reuse the stage-6 metric implementation directly and save its JSON with the screenshot. Make no deploy or configuration operation.
- Capture app/design screenshot pairs for room creation and the debug panel at 1440x900 and 390x844. Use existing design references and record viewport and artifact pairing in the evidence directory.
- Keep the deferred review follow-ups as test-only edits in their owning packages. Update `ROADMAP.md` only under “Сделано” and describe the delivered debug mode without adding or changing rules.
- No capability delta is appropriate because the work verifies existing behavior and adds internal tests/evidence only; the OpenSpec change therefore declares `skip_specs: true`.

## Risks / Trade-offs

- Browser timing or movement into an unintended cell can make scenarios flaky → use the configured duration and visible state, and wait on observable projection changes rather than fixed sleeps.
- A browser UI action may render while its server command is rejected → require authoritative projection or journal evidence after every debug action.
- Staging UI may differ from the locally tested build → verify `/api/health` SHA and `debugRoomsEnabled` before creating the E8 room; stop if the dependency is not present.
- Docker resources are limited → inspect `free -m`, run one uniquely named stack at a time, and always remove its volumes after local verification.

## Migration Plan

No migration or deployment is required. CI runs the new local browser scenario. E8 is read-only against staging apart from its temporary game room. Remove the local Compose project and volumes after each verification run.

## Open Questions

None.
