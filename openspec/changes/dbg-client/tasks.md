# Tasks

## 1. Discovery and room creation

- [x] 1.1 Add health discovery and protocol-backed debug room creation settings; verify enabled/disabled discovery, capital bounds, empty-capital mapping, and request payload with client unit tests. Implements `client/debug-mode` §Debug discovery and room creation.
- [x] 1.2 Add the Russian debug toggle, capital field, and duration choices to the lobby creation dialog; verify keyboard/mobile form behavior and existing ordinary create requests with lobby tests. Implements `client/debug-mode` §Debug discovery and room creation.

## 2. Stored room recovery

- [x] 2.1 Preserve a valid stored room id when its legacy summary fails schema validation and refetch by id; add the required migration regression test and verify refreshed current-room recovery. Implements `client/session` §Identity survives a reload.

## 3. Markers and debug controls

- [ ] 3.1 Add debug markers to lobby, waiting room, and game header using summary/projection flags; verify each location and ordinary-room absence with client tests. Implements `client/game-screen` §Debug room markers and panel.
- [ ] 3.2 Implement debug command form validation, pending state, availability and rejection reasons from the projected view and core rejection codes; verify all nine actions and the conditional omission/requirement of `diceSum` with unit tests. Implements `client/debug-mode` §Debug action controls and `client/game-screen` §Debug room markers and panel.
- [ ] 3.3 Add the desktop side-column panel and mobile-nav bottom sheet with test ids and lazy import; verify debug-only visibility, reduced-motion handling, and responsive behavior in client tests. Implements `client/debug-mode` §Lazy debug UI and `client/game-screen` §Debug room markers and panel.

## 4. Journal and integration verification

- [ ] 4.1 Add Russian actor/action/override/pause event formatting; verify all three debug event types and override-on-use timing in journal tests. Implements `client/debug-mode` §Debug journal entries and `client/game-screen` §Debug event journal.
- [ ] 4.2 Run `pnpm build`, `pnpm test`, client lint, and `openspec validate --all --strict`; record each result and the bundle comparison against the handoff's TL bundle method.
- [ ] 4.3 Run the local `DEBUG_ROOMS=1` smoke check at 1440x900 and 390x844; record evidence of no desktop page scroll and a usable mobile bottom sheet.

## Workflow follow-up

- Archive the change as required by the task handoff before requesting independent review.
- Document all stable `data-testid` values in the PR for TASK-dbg-e2e.
