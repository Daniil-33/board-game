# Proposal

## Why

The debug-mode core, server, and client are merged, but the effort still lacks repeatable browser evidence that the full feature works across clients, survives a real server restart, and remains unavailable in ordinary rooms. End-to-end evidence is required before the CTO can accept EFF-debug-mode.

## What Changes

- Add seven Playwright scenarios for debug-room setup, overrides, movement, rent, money and timer controls, restart recovery, and rejection of all debug commands in ordinary rooms.
- Add staging evidence for the mobile chance-loss and bank-charge flow, plus paired application/design screenshots for debug room creation and the debug panel.
- Add the deferred test-only review follow-ups from dbg-core and dbg-server, update the completed-work roadmap entry, and run the prescribed local and CI checks.

Out of scope: core, protocol, server, or client product behavior changes; staging deployments or configuration changes; production access; and changes to ordinary game rules. A product defect or missing test contract returns to the Team Lead for separate disposition.

## Capabilities

### New Capabilities

None. This change adds verification, evidence, and documentation for already accepted behavior; it does not introduce system behavior.

### Modified Capabilities

None. Existing behavior contracts remain unchanged.

## Impact

Affected files are limited to `e2e/`, the existing browser CI workflow, test-only server/core/deploy tests, `ROADMAP.md`, and evidence under `/srv/agents/evidence/TASK-dbg-e2e/`. E8 uses the already deployed staging build and creates only its own room.
