# Proposal

## Why

Debug rooms can already be created and driven by protocol v9, but the browser does not expose their settings or actions. This change completes the accepted debug workflow in the client while keeping all debug presentation behind server discovery and the room's authoritative debug marker.

## What Changes

- Discover server debug availability and expose validated debug room settings during room creation.
- Mark debug rooms in the lobby, waiting room, and game header.
- Add a lazy-loaded desktop debug panel and mobile navigation bottom sheet for the nine accepted debug actions, public pending overrides, and inline rejection reasons.
- Format debug events in the journal in Russian, including actor and readable details.
- Refresh an invalid legacy stored-room summary by id so the v9 `debug` requirement does not discard the current-room pointer.
- Preserve ordinary-room behavior and initial-route bundle size; keep debug UI in an async chunk.

Out of scope: server, protocol, and game-core changes; debug end-to-end scenarios and staging design-pair evidence; mortgage fast-forward; any change to ordinary game rules. For game rules, see ROADMAP.md §“Отладочный режим” and GAME-BREAKDOWN.md §“Классическая игра” and §“Особые клетки”.

## Capabilities

### New Capabilities
- `client/debug-mode`: discover, create, identify, operate, and journal debug rooms in the browser.

### Modified Capabilities
- `client/session`: preserve the stored room pointer and refetch its summary when a previously stored summary fails the current protocol schema.
- `client/game-screen`: show the debug room marker and provide debug controls and event journal presentation only for debug projections.

## Impact

Affected areas are `apps/client` lobby/session/API client, waiting room, game screen, mobile navigation, event feed, and client tests. The implementation uses protocol v9 schemas and `debug` projection/summary fields already present in `@game/protocol` and `@game/game-core`; no API or dependency changes are expected. The debug widget is dynamically imported below the existing async game-screen boundary.
