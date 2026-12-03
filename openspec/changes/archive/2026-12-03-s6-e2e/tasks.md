## Apply and verify

- [x] 1. Implement the seven three-client deterministic scenarios using UI actions and accepted selectors; no raw websocket commands are needed.
- [x] 2. Add current-head capture hooks and collector pairs for casino, chance, jail choice, and jail status at 1440×900 and 390×844; label mobile pairs nearest and preserve the PR #120 deviation note.
- [x] 3. Run the seeded stage 6 split at least five times, with each case on its own fresh fixture stack and database volume: seed 3 for cell 30, casino win, and jail release; seed 0 for casino loss and forced jail fee; seed 16 for chance gain; seed 4 for chance loss and voluntary jail fee; seed 129 for redeem lock, restart, and mobile casino decision.
- [x] 4. Run the existing `compose-browser-fixtures` and stage 3–5 plus `load-split.spec.ts` regressions unchanged.
- [x] 5. Run the required build, unit, lint, and strict OpenSpec checks.
- [x] 6. Inspect the record/archive diff and prepare the complete evidence index.
- [x] 7. Update ROADMAP stage 6 completion with PR links, then open the scoped PR with scenario/spec/CI mapping, evidence path, seeded-run count, and records-diff output.

Delivery gates: exact-head CI green, independent review, and Team Lead acceptance. Do not merge.
