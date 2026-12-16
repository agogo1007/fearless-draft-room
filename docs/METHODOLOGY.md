# Methodology

## The problem

Fearless Draft is the format professional League of Legends moved to, and it
breaks the tool coaches actually use. A spreadsheet holds one draft well. It
holds five drafts badly, and it cannot express the thing that decides Fearless
series: the pool shrinks. By game four, ten champions the opponent picked in
games one to three are unavailable to them — and ten of ours are unavailable to
us. The question "what do they pick in game four?" is not a lookup, it is a
subtraction.

So the tool is built around one number a coach cannot compute in their head: what
is still legal, for both teams, in this game of this series.

## The draft engine

`src/engine/draft.ts` holds the professional order as data: 20 slots, six bans in
phase one, six picks, four bans in phase two, four picks. Blue holds first pick,
red holds last pick. Every rule is a pure function over an immutable state, which
is why the whole thing is unit-tested without a browser.

Fearless is enforced in the engine, not in the UI. `lockoutsForGame(games, n,
mode)` unions the carry-over of every completed game before `n`, so the picker
cannot offer an illegal champion even if a future UI has a bug. Three modes:
off, picks carry (the standard rule), and picks plus bans carry (stricter, used
in some scrim blocks).

## The scouting report

For a chosen opponent, over every game in the dataset:

- **pick rate** = their picks of a champion / their games
- **presence** = games where they picked *or* banned it / their games
- **win rate when picked**, with the number of games it is based on
- **roles** — from the role the player actually played, not from champion tags
- **first-pick priority** — how often a champion is their earliest pick
- **role pools** — the champion distribution inside each role

Every rate ships with a Wilson score interval. This is deliberate: a coach
reading "73%" off four games will over-prepare, and a tool that hides the sample
size teaches bad habits. The counter plan only considers champions with two or
more picks, and it matches the threat's role, because an answer that cannot be
played in the same role is not an answer.

## The Fearless shift

Games are split into early (1–2) and late (3+). For every champion the report
computes the share of the team's picks in each bucket, then ranks the champions
whose share drops hardest (comfort picks that Fearless removes) and whose share
rises hardest (the picks that replace them). This is the category's own example
question — *how does their draft shift in a Fearless game 3, 4 or 5?* — answered
from data instead of intuition.

Limitation, stated plainly: game number comes from the source's game id, and the
sample for a single opponent is small (tens of games). The panel shows the game
counts behind each column so a coach can discount accordingly.

## The win-probability model

Features: for each game, +1 for every champion on blue, −1 for every champion on
red, plus the Elo difference between the two teams divided by 400. Target: blue
win. Fit: L2-regularised logistic regression, batch gradient descent, 4000
epochs, written out as JSON so the browser scores a draft with no dependencies.

Two decisions worth defending:

**Team strength is in the model.** A draft-only model that ignores who is playing
does not predict outcomes; it predicts noise. The Elo pass is chronological — a
game only sees results from before it — so nothing leaks forward. The consequence
is that the model answers "given these two teams, which draft is ahead", which is
the question a coach asks, not "is Jinx a good champion".

**Champions below the sample threshold get no weight.** With a few hundred games,
a champion picked twice would otherwise get its own parameter and memorise the
training set. `--min-games 12` drops them; unknown champions simply score 0.

Metrics are 5-fold stratified cross-validation, reported in the app and in the
model card: AUC 0.625, log loss 0.669, accuracy 0.634 on 443 games. Champion
presence alone was 0.45 — below chance — and that number is in the docs rather
than hidden, because it tells a coach exactly how much to trust the champion
weights: a little, not a lot.

The UI puts a 95% band around every probability, widened when the model was
trained on few games. A point estimate without an error bar is a lie about
precision.

## What is deliberately not here

- **Ban data.** Leaguepedia's public API does not expose bans, so the bundled
  snapshot has none and the app says so. The shape supports bans; import a GRID
  or Oracle's Elixir export to fill them.
- **Macro/warding analysis.** The category allows it as supporting context; the
  data source used here does not carry event-level telemetry. Doing it badly
  would have been worse than not doing it.
- **A "best champion" ranking.** The model compares two drafts between two known
  teams. Presenting a global tier list would be overclaiming.

## Reproducing

```bash
npm run data:fetch -- --scope league   # Leaguepedia, cached, rate-limit aware
npm run data:train -- --min-games 12 --l2 0.08
npm test
```

The fetch script caches every API response by query hash, so a re-run after a
rate limit resumes instead of starting over. That also means the committed
dataset can be audited request by request.
