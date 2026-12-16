# Best AI-Powered Workflow Story — case study

> **Status: draft. Complete the JetBrains session section before submitting.**
> This file is the bonus-prize entry (`docs/AI_SHOWCASE.md` in the public repo).
> The bonus is judged on how clearly it shows the use of JetBrains IDEs, Junie or
> JetBrains Air, so the session log below has to be real.

## The build in one paragraph

Fearless Draft Room is a React + TypeScript app with a pure engine, a data
pipeline and a trained model. The work split along a line that turned out to be
the useful lesson: the engine — draft order, Fearless carry-over, scouting maths,
recommendation ranking — is where correctness matters and where 23 unit tests
live; the UI and the docs are where iteration speed matters. An AI coding agent
is good at the second and dangerous at the first unless the constraints are
written down before it starts.

## What made the AI work usable

**Constraints in the repo, not in the prompt.** `.junie/guidelines.md` states the
rules the agent cannot infer: the engine stays free of React and I/O, state is
immutable, Fearless rules live in one file, never fabricate data to fill a
screen, never remove a sample size or an error bar to make the UI tidier. Every
one of those came from a mistake that would otherwise have been repeated.

**Tests as the contract.** The agent proposed engine changes; `npm test` decided.
Two examples worth telling:

- The first win-probability model scored **AUC 0.45** — worse than a coin flip.
  The fix was not a better optimiser, it was a better question: include team
  strength (a chronological Elo pass) so the model predicts games instead of
  noise, which took cross-validated AUC to 0.625. That reframing changed the
  product copy too: the UI now says the model compares two known teams, and
  refuses to present a global champion tier list.
- The counter plan originally suggested the same three champions for every
  opponent threat, because it ranked by model weight alone. A role check —
  a counter has to be legal in the threat's role — made the panel mean something.

**Data honesty as a feature.** The public source has no ban columns. The tempting
move is to fill them. The repo rule is the opposite: show zero bans, explain why,
and support bans in the import path. A judge can check every number in the app
against the committed dataset.

## Where the AI slowed things down

Rate limits. The Leaguepedia API throttles hard, and the first fetch script lost
its progress every time it was killed. The fix was mechanical but easy to miss:
cache every API response by query hash so a re-run resumes. The lesson: when an
agent writes a network pipeline, ask for resumability in the first version, not
the third.

## JetBrains session (fill in)

```
IDE / version:
Junie tasks and what each produced:
  1.
  2.
  3.
What I rejected from the agent and why:
Time saved (rough):
```

## What I would tell another builder

Write the invariants down first. An agent will happily produce a beautiful
dashboard on top of a model that does not work; the thing that saved this project
was a test suite over the engine and a rule that says out loud when the numbers
are weak.
