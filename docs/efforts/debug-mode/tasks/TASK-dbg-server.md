# Team Lead -> Engineer Task Handoff

```yaml
id: TASK-dbg-server
revision: 1
effort: EFF-debug-mode
project: economic-board-game
source_commit: c796c26 # main with TASK-dbg-core (PR #131); rebase on main after this handoff PR merges
owner: team-lead
status: proposed
```

## Outcome

The server, the protocol and the deployment support debug rooms behind an explicit `DEBUG_ROOMS=1` switch. With the switch off, and in every ordinary room, debug rooms and debug commands are impossible. Production can never enable the switch, and a deploy test proves it.

## Acceptance criteria

Product (handoff `docs/efforts/debug-mode.md` r2 C1-C4, C12-C14; design `docs/efforts/debug-mode/design.md`; core contract = the archived OpenSpec `dbg-core` spec and its rejection table):

1. **Switch (C1).** `DEBUG_ROOMS=1` is read only in `apps/server/src/main-config.ts`.
   - Off or absent: creating a debug room and every `Debug*` command are rejected at the server with `DEBUG_ROOMS_DISABLED`, before reaching the core.
   - The server REFUSES TO START with `DEBUG_ROOMS=1` and `DEPLOY_ENV=production`, with a clear error.
2. **Room creation (C3, C4).** `CreateRoom` accepts an optional `debug` settings object (the capital and turn duration per the core contract) when the switch is on.
   - The room stores a `debug` flag (DB column plus migration) and creates the game with `CreateGame.debug`.
   - Room summaries (lobby, waiting room) and the game state view carry the flag, so the client can mark "Отладка".
   - A server info/health or lobby endpoint tells the client whether debug rooms are enabled, so it shows the toggle only then.
3. **Commands (C5-C11 transport).** The protocol schemas cover the 9 `Debug*` commands and the events `DebugActionApplied`, `DebugOverrideUsed` and `DebugPauseEnded`, exactly as the merged core defines them (the archived `dbg-core` spec plus the rejection table, incl. `TIMER_ALREADY_PAUSED`, `TIMER_NOT_PAUSED`, `ALREADY_OWNER`).
   - **`DebugMoveToken` is `{ cell, diceSum? }`.** `diceSum` is an integer 2..12, required by the core when the landing charges energy rent. Clients must OMIT it (never send `null`; the core rejects null). The protocol schema enforces this. `PROTOCOL_VERSION` 8 -> 9. Ordinary rooms: the server forwards to the core, which returns `NOT_DEBUG_ROOM`; with the switch off, `DEBUG_ROOMS_DISABLED`.
4. **Timers (C7).** The server arms timers only from `pendingDeadlines`: a debug-paused turn arms none, resume re-arms, and `DebugPauseEnded` re-arms the purchase deadline.
5. **Recovery (C13).** Integration test: a debug game with pending dice/casino/chance overrides and a paused timer survives a server restart (snapshot plus log tail). After restart the overrides are still pending, the timer is still paused with the same remaining time, and resume works.
6. **Statistics (C14).** `game_results` gets a `debug` boolean (migration, default false). A finished debug game is stored with `debug = true`. There is no statistics reader today; add a code comment/doc rule plus a test asserting the flag, so any future reader filters `debug = false`.
7. **Deploy (C1, E2).**
   - `deploy/app/compose.yml` passes `DEBUG_ROOMS` and `DEPLOY_ENV` to the server.
   - `deploy/deploy.sh` sets `DEBUG_ROOMS=1` for `staging` and FORCES `DEBUG_ROOMS=0` for `production`, whatever the env file or caller environment says.
   - Local `docker-compose.yml` / dev compose enable it.
   - A guard test in `deploy/tests/test_deploy.py`: the production render has `DEBUG_ROOMS=0` even with `DEBUG_ROOMS=1` injected via the env file and the caller environment; staging has 1.
   - A server unit test for the start refusal.
8. **Ordinary rooms unchanged (C2).** Server tests: an ordinary room on a switch-on server rejects every `Debug*` command (`NOT_DEBUG_ROOM`). A switch-off server rejects debug room creation and every command (`DEBUG_ROOMS_DISABLED`). The existing ordinary-room integration tests are unchanged.

Technical proof (TL): unit and integration tests per criterion; the deploy guard test; all 4 CI checks green on the exact head; `E2E_FIXTURES`/test-seed guards untouched (grep proof in the PR body).

## Scope and non-goals

- In scope: `packages/protocol`, `apps/server` (config, rooms, lobby, db schema/migration, timers wiring, results), `deploy/` (compose, deploy.sh, tests), local compose files, tests.
- Not in scope: core rules (TASK-dbg-core, merged), the client UI (TASK-dbg-client), browser scenarios (TASK-dbg-e2e), any production deploy.

## Canonical references

- `docs/efforts/debug-mode.md` r2; `docs/efforts/debug-mode/design.md`.
- The archived OpenSpec `dbg-core` (the command/event shapes and rejection table) and its merged PR.
- `docs/efforts/deploy-staging-production.md`; `deploy/`.
- `apps/server/src/main-config.ts`, `context/test-context.ts` (test-only guards), `db/game-store.ts`.

## Constraints and invariants

- Persist before broadcast; recovery is from the snapshot plus the log tail.
- The core never reads env.
- `NODE_ENV=test` guards for `E2E_FIXTURES`/`E2E_TEST_SEED` are not weakened.
- Agents never dispatch or approve a production deploy.

## Dependencies

- Upstream: TASK-dbg-core merged on main (core-10).
- Downstream: TASK-dbg-client uses the protocol version 9 schemas and the enabled-flag endpoint. Keep those shapes as stated, or return to the TL first.

## Delegated decisions

The Engineer decides:
- the migration naming;
- the exact enabled-flag endpoint shape (state it in the PR for the client task);
- test organisation.

Return to the TL:
- any change to the core contract;
- any way the production guard could be bypassed;
- anything needing a production config change beyond the switch.

## Required workflow

Explore -> Propose (OpenSpec change `dbg-server`; TL approval) -> Apply in a fresh context -> Verify -> PR -> Review fixes. After Explore, transition `exploring -> proposed` yourself. **The TL starts the independent review after exact-head green CI; do not start it yourself.** Archive before the exact-head review. PR body edits via the REST API (`gh pr edit` fails on this repo), verified by lastEditedAt.

## Required checks

`pnpm build`, `pnpm test`, `pnpm test:integration` (Postgres), lint, `openspec validate --all --strict`, `deploy/tests`, all 4 CI checks green on the exact head.

## Escalation conditions

Missing semantics, a conflict with the core contract, a production-guard gap, or an ordinary-room behaviour change: stop and ask the TL.

## Deliverables

The branch `agent/task-dbg-server`, its PR, evidence in `/srv/agents/evidence/TASK-dbg-server/`, the independent review, and residual risks.

The Engineer accepts the exact revision before editing.
