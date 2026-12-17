# Tooling explanation — which JetBrains tools, and what each one did

Project: **Fearless Draft Room** — Cloud9 x JetBrains: Sky's The Limit Hackathon 2026, Category 2 (LoL).

## Licences

The hackathon issued two promotional codes (two months each). Both were redeemed on the JetBrains account **Ali Ahmed / rokbrbso45@gmail.com** on 17 Dec 2026 through JetBrains' official "Redeem Coupon or Promo Code" page — product **All Products Pack** and product **JetBrains AI Ultimate** (the plan that carries the AI Coding Agent, Junie). The codes are not stored in this repository.

## Junie (AI Coding Agent) — the JetBrains tool this project was built with

`@jetbrains/junie-cli`, version **1468.30**, authenticated to the same JetBrains account with a CLI token from junie.jetbrains.com. Two real tasks were run non-interactively against this repository.

**Task 1 — engine orientation (no files changed).** Read `src/engine/draft.ts` and `src/engine/types.ts` and explain how Fearless lockouts are computed. Junie traced `lockoutsForGame` -> `carryOver` and reported that `FearlessMode` decides whether only picks or picks and bans carry over — a correct read of the code. This was the cheap check that it understood the domain before it was allowed to write.

**Task 2 — the missing test file (files changed).** `src/engine/series.ts` had no tests. Prompt: add `src/engine/series.test.ts` covering `addGame` carrying Fearless lockouts from earlier games, `seriesScore` counting wins per side, and `seriesToCSV` emitting one row per game with the model probability; follow the style of `draft.test.ts`; run `npm test`. Junie created the file and ran the suite. Verified independently afterwards: 27 tests across 4 files passing, and `npm run build` clean.

## What Junie did not do

The engine (draft order, Fearless carry-over, scouting maths, win-probability model, recommendation ranking) and all of the UI were written before Junie touched the repo, against the constraints committed in `.junie/guidelines.md`: pure engine, immutable state, never invent data, never hide a sample size. Junie reviewed one module and closed one real test gap. That is the honest split, and it is why this claim rests on a small reviewable diff rather than a story.

## WebStorm

WebStorm 2025.3 (WS-253.28294.332) was installed and the project is configured for it: `.idea/` carries the module config plus run configurations for the dev server, the build and the tests, and `.junie/guidelines.md` carries the project context.

Honest limitation: the command-line inspection run (`bin/webstorm.sh inspect`) did not complete in the Linux container this was built in — the IDE's first-run indexing did not finish inside the process limit of the build environment. No inspection report is claimed. Opening the project in WebStorm and running it from the committed run configuration is the step that remains.
