# Team Lead -> Engineer Task Handoff

```yaml
id: TASK-dbg-client
revision: 1
effort: EFF-debug-mode
project: economic-board-game
source_commit: d22aa77 # main with TASK-dbg-server (PR #133); rebase on main after this handoff PR merges
owner: team-lead
status: proposed
```

## Outcome

The web client lets members create and use debug rooms on servers that enable them:
- an "Отладка" option at room creation;
- "Отладка" markers;
- a compact debug panel driving all nine debug actions;
- journal entries for debug events.

Ordinary rooms and servers with debug rooms off show nothing new.

## Acceptance criteria

Product (handoff `docs/efforts/debug-mode.md` r2 C3, C4, C12, C15; design `docs/efforts/debug-mode/design.md` r2 § Client; contracts = the merged protocol v9 and the core `dbg-core` spec/rejection table):

1. **Discovery.** The client reads `/api/health.debugRoomsEnabled`. When false or absent, no debug UI appears anywhere.
2. **Room creation (C3).** In `LobbyScreen` room creation, an "Отладка" toggle reveals:
   - the starting capital (a multiple of 10, 1,000..1,000,000; empty = the formula);
   - the turn duration: 45 s / 2 min / 5 min / 10 min.
   Client-side validation mirrors the server. The request sends `CreateRoomRequest.debug`.
3. **Markers (C4).** An "Отладка" badge in the lobby room list, the waiting room (`RoomScreen`) and the game header (`game-top-bar`), driven by the summary/state `debug` flag.
4. **Debug panel (C15, I4).** Available only in debug rooms, built with the accepted design system.
   - **Desktop:** a compact collapsible panel in the side column; NO page scroll at 1440x900.
   - **Mobile:** a bottom sheet opened from `mobile-nav`, in the stage-6 `game-dialogs` pattern (scrolling on the inner card; host unclipped, per PR #125); usable at 390x844.
   - **Controls:**
     - dice (two 1-6 inputs);
     - casino win/loss;
     - chance (the 4 cards);
     - pause/resume (with the remaining time shown when paused);
     - a cell picker (`DebugMoveToken`, with a `diceSum` input shown/required when the target is an energy asset owned by another active player; the field is OMITTED otherwise, never sent as null);
     - money give/take per active player;
     - give asset (asset + player);
     - set houses (0-4).
   - **Pending overrides (G4)** are shown to everyone from the moment they are set (from the public projection).
   - **Unavailable actions** show the core's reason: disabled with the reason where it can be predicted from the state; otherwise the server rejection's reason is shown inline.
5. **Journal (C12).** `DebugActionApplied`, `DebugOverrideUsed` and `DebugPauseEnded` appear in the event feed marked "отладка", with the actor and a readable Russian description. Overrides show on USE.
6. **Stored room pointer across the v9 upgrade** (from review REV-dbg-server-ab2f2cf RVW-005). `RoomSummarySchema` now requires `debug`, so a pre-v9 summary in localStorage fails `Value.Check` (`entities/session/session.ts:59`). When the check fails, refetch the room summary from the server (by its id) instead of silently dropping the current-room pointer. Add a test.
7. **Ordinary rooms unchanged (C2).** No panel, no badge, no extra requests. Bundle: the debug UI lives in a lazy chunk; initial-route chunks don't grow; report the delta (TL bundle method).

Technical proof (TL):
- client unit tests for the form validation, panel visibility and diceSum logic, the journal formatting and the badge;
- a smoke browser check of the panel at 1440x900 and 390x844 on a local `DEBUG_ROOMS=1` stack (the full scenarios are TASK-dbg-e2e);
- the bundle table.

## Scope and non-goals

- In scope: `apps/client` (lobby, room, game screen, mobile-nav, event-feed, a new debug-panel widget, the API client) and client tests.
- Not in scope: server/protocol/core changes; the 7 browser completion scenarios, the design pairs and E8 on staging (TASK-dbg-e2e).

## Canonical references

- The handoff r2; design r2; the archived OpenSpec `dbg-core` and `dbg-server` changes.
- The accepted design system (visual-design effort docs); the stage-6 mobile `game-dialogs` pattern (PR #125 fix).

## Constraints and invariants

- The client never sends a debug command to an ordinary room or when discovery is false.
- `prefers-reduced-motion` is respected.
- Desktop 1440x900 has no page scroll.
- The debug UI is in a lazy chunk.

## Dependencies

- Upstream: TASK-dbg-server merged (protocol v9, `/api/health.debugRoomsEnabled`, room summaries with `debug`).
- Downstream: TASK-dbg-e2e drives this UI by test ids; name and document them in the PR.

## Delegated decisions

The Engineer decides:
- the panel layout within the design system;
- the test ids;
- the copy wording (Russian, consistent with the existing UI).

Return to the TL:
- any protocol/contract mismatch;
- any design-system gap;
- anything needing a server change.

## Required workflow

Explore -> Propose (OpenSpec change `dbg-client`; TL approval) -> Apply in a fresh context -> Verify -> PR -> Review fixes. After Explore, transition `exploring -> proposed` yourself. **The TL starts the independent review after exact-head green CI; do not start it yourself.** Archive before review. PR body edits via the REST API, verified by lastEditedAt.

## Required checks

`pnpm build`, `pnpm test`, client lint, `openspec validate --all --strict`, the bundle table, all 4 CI checks green on the exact head.

## Escalation conditions

A contract mismatch, a design-system gap, or a need for server/core changes: stop and ask the TL.

## Deliverables

The branch `agent/task-dbg-client`, its PR, evidence in `/srv/agents/evidence/TASK-dbg-client/`, the independent review, and residual risks.

The Engineer accepts the exact revision before editing.
