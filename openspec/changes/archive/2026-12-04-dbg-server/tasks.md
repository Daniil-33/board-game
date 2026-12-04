# Tasks

## 1. Configuration and room flow

- [x] 1.1 Add `DEBUG_ROOMS` parsing and production startup refusal in
  `main-config.ts`; verify enabled/disabled/default behavior, staging enable,
  missing `DEPLOY_ENV`, and clear production refusal (guard keys on
  `DEPLOY_ENV`, not `NODE_ENV`).
- [x] 1.2 Thread the switch into server/lobby/WebSocket dependencies; reject
  disabled debug room creation and all nine disabled debug commands before the
  core; verify ordinary rooms on enabled servers return `NOT_DEBUG_ROOM`.
- [x] 1.3 Add optional validated debug settings to `CreateRoom`, persist the
  room flag, pass settings to `CreateGame`, and return the marker in every room
  summary; expose `/api/health.debugRoomsEnabled`.

## 2. Protocol and persistence

- [x] 2.1 Bump protocol 8 to 9 and add schemas/tests for the nine core debug
  commands and three debug events, including omitted-only `diceSum` behavior.
- [x] 2.2 Add the room and result debug columns, migration and Kysely schema;
  persist the flag through terminal results and document/test the future
  statistics filter rule.

## 3. Timer and recovery proof

- [x] 3.1 Preserve `pendingDeadlines` as the sole timer source; add tests for
  paused turn, resume, and purchase deadline after automatic pause end.
- [x] 3.2 Add an integration recovery scenario with pending dice, casino and
  chance overrides plus a paused turn; restart from snapshot plus log tail,
  compare pending state and remaining time, then resume successfully.
- [x] 3.3 Recover a debug room with the switch off: normal game commands still
  work, summaries remain marked `debug: true`, and only `Debug*` commands are
  rejected with `DEBUG_ROOMS_DISABLED`.

## 4. Deployment guard

- [x] 4.1 Pass the switch and deploy environment through application Compose;
  force staging=1 and production=0 in `deploy.sh` after env selection; enable
  local Compose files.
- [x] 4.2 Add deploy rendering guard that invokes actual `deploy.sh` handling
  and real `docker compose config` for hostile caller/env-file values; verify
  production=0 and staging=1. Ensure it runs in CI job `ci`.

## 5. Verification and delivery

- [x] 5.1 Run required unit, integration, build, lint, strict OpenSpec and
  deploy checks; inspect the final diff and prove test fixture/seed guards are
  untouched.
- [x] 5.2 Archive the OpenSpec change before exact-head independent review.
