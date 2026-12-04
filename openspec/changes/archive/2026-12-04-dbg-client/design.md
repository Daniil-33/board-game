# Design

## Context

See proposal.md for motivation and specs for observable behavior. The client has a fetch-backed lobby API, a session store that validates the stored room summary, and an async game-screen route. The client currently lacks the health endpoint, the protocol create payload, debug room markers, and event-feed labels. Protocol v9 already exports debug room settings, commands, summary flags, health response schema, and game projection debug state. The accepted layout is a compact side-column panel on desktop and a mobile-nav bottom sheet following the stage-6 game-dialogs pattern.

## Goals / Non-Goals

**Goals:** Integrate existing v9 contracts; keep debug behavior gated by discovery and authoritative room state; keep panel modules out of initial route chunks; preserve current room recovery across the v9 localStorage schema change.

**Non-Goals:** Change protocol/core/server behavior, derive game rules in the client, build the downstream browser scenarios, or alter ordinary-room controls.

## Decisions

- **Fetch discovery in the lobby API/runtime client.** Parse `/api/health` using the protocol health schema and default absent/invalid discovery to unavailable. This keeps the switch explicit and uses the configured API origin consistently. Do not infer server capability from an individual room.
- **Keep settings and controls schema-driven.** Use protocol unions/types for supported durations and action payloads. Validate capital as whole quanta in range before invoking create; empty input maps to null. Derive action availability from the authoritative view and the archived `dbg-core` rejection table. For energy rent, include `diceSum` only when the target requires it.
- **Put debug UI behind dynamic imports in the async game experience.** The marker can be passed as a primitive flag into the existing top bar. The controls widget is loaded only for a debug projection and mounted in the desktop side column or under mobile navigation. Use the existing responsive dialog/game-dialog pattern for sheet overflow and reduced-motion behavior.
- **Use the public projection as the only source of debug state.** Pending overrides and pause remainder render from `view.debug`; commands only submit intents. Translate core rejection codes locally, with unknown rejections displayed through the existing inline client message treatment.
- **Repair legacy storage before clearing the room pointer.** If `Value.Check(RoomSummarySchema, storedRoom)` fails but a valid room id remains, retain the pointer and fetch `GET /api/rooms/{id}`. Apply the result only to the same current room entry, following existing lookup lifetime guards. If the refreshed room is unavailable, use existing room cleanup behavior.
- **Journal through the shared event formatter.** Add Russian text and actor lookup for debug events; override entries are generated from `DebugOverrideUsed`, so setting an override does not prematurely create a journal row.
- **Stable test ids form the e2e seam.** Use documented `data-testid` values for the settings toggle/inputs, each action group, responsive panel opener, pending overrides, rejection reason and journal entries; enumerate them in the PR for TASK-dbg-e2e.

## Risks / Trade-offs

- [Discovery request adds a lobby request] → fetch once per client startup/session and fail closed; ordinary rooms do not submit debug payloads.
- [Panel content can exceed a phone viewport] → constrain scrolling to the inner sheet card and keep its host unclipped, as the accepted stage-6 pattern requires.
- [Server and projection can change between client prediction and submission] → treat local availability as guidance only and render the authoritative server rejection inline.
- [Old room records may be malformed beyond the missing debug flag] → attempt a by-id refresh only when the room id validates, then rely on the current response schema and existing unavailable-room cleanup.

## Migration Plan

No server migration is needed. Deploy the client alongside protocol v9. On rollback, the v9 server remains compatible with ordinary client requests; debug controls are only offered when the health endpoint confirms availability.

## Open Questions

None. The task handoff fixes the UX, control set, validation, and compatibility behavior.
