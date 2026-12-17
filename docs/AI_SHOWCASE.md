# Best AI-Powered Workflow Story — case study

Bonus-prize entry for **Fearless Draft Room** (Category 2, LoL). Tools: JetBrains AI Coding Agent **Junie** (CLI v1468.30) on a JetBrains account carrying the hackathon's All Products Pack and AI Ultimate licences, with project constraints committed in `.junie/guidelines.md`.

## The lesson in one line

An AI coding agent is fast and confident, so the only thing that makes it useful on a statistics product is written constraints and a test suite that can contradict it.

## What the constraints had to say

`.junie/guidelines.md` was written before the agent touched the repo, because every rule in it comes from a way this kind of project goes wrong:

- **The engine stays pure.** Everything in `src/engine/` is free of React and I/O so it can be tested without a browser. An agent "fixing the UI" by moving logic into a component destroys that.
- **State is immutable.** `DraftState` and `SeriesGame` are returned from pure functions, never mutated in place.
- **Never invent data to fill a screen.** The public data source has no ban columns. The tempting fix is to fabricate them; the rule is to show zero and say why.
- **Never remove a sample size or an error bar to make the UI tidier.** A coach reading "73%" off four games will over-prepare.

## Where the AI genuinely helped

**Orientation on unfamiliar code.** First task: read the two core engine files and explain how Fearless lockouts are computed, changing nothing. Junie traced `lockoutsForGame` -> `carryOver` -> `FearlessMode` correctly — a cheap way to check it had the right model of the domain before it wrote anything.

**Closing a real gap.** Second task: `src/engine/series.ts` — the module that serialises a series plan to CSV and Markdown — had no tests, exactly the hole that is easy to leave and expensive to find later. Junie wrote `src/engine/series.test.ts` covering lockout carry-over between games, per-side score counting, and the CSV row shape including the model probability, then ran the suite. Re-run independently: 27 tests, 4 files, all passing; build type-checks clean. Small, reviewable diff — which is the point.

## Where the AI would have hurt

The win-probability model. The first version scored **AUC 0.45** on cross-validation — worse than a coin flip — because it modelled champion presence only. The fix was not a better optimiser, it was a better question: add a chronological team-strength (Elo) term so the model predicts games instead of noise, which took cross-validated AUC to 0.625. An agent handed "make the model better" would have tuned hyper-parameters on a broken feature set and reported a nicer number. What caught it was a metric with a floor, and a rule that the weak number goes in the README rather than away.

## What I would tell another builder

Write the invariants down first, put the numbers where a judge can check them, and give the agent work with a pass/fail signal — a test file, a failing case, a metric. "Improve the dashboard" gets you a prettier dashboard on top of a model that does not work. "This module has no tests; cover these three behaviours and make the suite pass" gets you something you can verify in a minute.
