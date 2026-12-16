# Fearless Draft Room

A draft-prep cockpit for professional League of Legends coaches, built for the
**Cloud9 × JetBrains: Sky's The Limit Hackathon 2026** — Category 2 (LoL):
Macro Scouting & Draft Management System.

Fearless Draft changed the job. When every champion picked in game one is gone
in game two, a coach is no longer preparing one draft — they are preparing five,
against a champion pool that shrinks every game. Spreadsheets cannot hold that,
and a scouting report that stops at "they pick Yone a lot" does not answer the
question a coach actually asks at 3 a.m.: *what is left for them in game four?*

This app answers that in one screen.

## What it does

**1. A real draft board, Fearless-aware.**
The full 20-step professional draft order (10 bans, 10 picks, both phases), with
a Fearless engine underneath it: champions picked in earlier games of the series
are locked automatically, so the picker shrinks from 173 champions in game one to
roughly 130 by game five. A stricter mode carries bans too, for leagues and scrim
blocks that use it.

**2. A scouting report built from real pro games.**
Pick rate, presence, win rate when picked, roles, first-pick priority, and role
pools for any opponent in the dataset — each with its sample size and a Wilson
confidence interval, because a champion picked twice is not a tendency.

**3. The Fearless shift, measured.**
Which comfort picks disappear once the pool burns down (games 1–2 vs games 3+),
and which new picks appear in their place. This is the insight the category asks
for, computed from the same games the coach is preparing against.

**4. Recommendations with reasons.**
Every slot on the clock ranks the legal champions by two things: how much the
model says they move the win chance *in this exact board state*, and how much
the opponent wants them. A strong champion is a pick; a strong champion that is
also the opponent's comfort pick is a pick that denies them.

**5. Live win probability, with its error bar.**
A logistic model over champion presence plus a team-strength (Elo) term, trained
on the bundled games, cross-validated, and shown with a 95% band. The model card
says plainly what it can and cannot do.

**6. A series plan you can hand to a player.**
Games 1–5 side by side, Fearless lockouts counted per game, and exports: the CSV
a coach already keeps, a Markdown one-pager for the stage monitor, and the raw
series JSON.

## Data

The bundled dataset is **real professional match data**: 443 games, 29 teams,
patches 25.15 – 26.20, pulled from Leaguepedia's public Cargo API by
`scripts/fetch-leaguepedia.mjs` (the script is in the repo and caches every
response locally, so the snapshot is reproducible request by request). Champion
pool and class tags come from Riot's Data Dragon CDN.

Leaguepedia does not expose ban columns through `cargoquery`, so bans are empty
in this snapshot and the app says so instead of inventing them. The dataset shape
carries bans; import a GRID or Oracle's Elixir export from the **Data & Model**
tab and every ban column lights up.

Game statistics are Riot Games property. Leaguepedia data is CC-BY-SA 3.0. This
project is not endorsed by Riot Games.

## The model, honestly

`scripts/train-model.mjs` fits L2-regularised logistic regression on blue-side
wins: one weight per champion, plus a coefficient on the Elo difference between
the two teams. The Elo pass is chronological, so a game only ever sees results
from before it.

Champion presence alone scores **below chance** on this sample (CV AUC ≈ 0.45):
at pro level both teams draft strong champions, and with a few hundred games the
champion signal is mostly noise. Adding team strength takes the cross-validated
AUC to **0.625**. So the model is honest about what it knows — it compares drafts
between two known teams; it does not rank champions in a vacuum. That is why the
UI shows the training size, the AUC, and a 95% band next to every percentage.

Numbers in this README come from the bundled snapshot; re-run
`npm run data:train` after refreshing the data and they will change.

## Run it

```bash
npm install
npm run dev        # http://localhost:5173
npm test           # 23 unit tests over the draft engine, analysis and model
npm run build      # static bundle in dist/, portable (relative asset paths)
npm run preview    # serve the built bundle on :4173
```

Refresh the data and retrain (needs network; the fetch is rate-limited and
cached, so a re-run resumes where it stopped):

```bash
npm run data:champions
npm run data:fetch -- --scope league
npm run data:train -- --min-games 12 --l2 0.08
```

## Using it in a draft

1. Pick your team and the opponent. The scouting report and the model both follow
   that choice.
2. Choose the format (Fearless picks, Fearless picks + bans, or standard).
3. Draft game one in the **Draft Room**. Click a champion to place it in the slot
   on the clock; the recommendations panel updates every slot.
4. Mark the result, hit **Next game**, and the engine carries the Fearless
   lockouts forward automatically.
5. Export the plan from the **Series Plan** tab.

## Layout

```
src/engine/        pure TypeScript, no React: draft order and Fearless rules,
                   scouting analysis, win-probability model, recommendations,
                   series exports. This is where the tests live.
src/components/    DraftBoard, Scouting, SeriesPlan, DataPanel
src/data/          model.json (trained weights + metrics + team Elo)
public/data/       dataset.json (games), champions.json (pool)
scripts/           data fetch, champion fetch, model training, screen capture
docs/              methodology, tooling, submission text, demo script
```

## JetBrains tooling

The project is configured as a JetBrains project: `.idea/` holds the run
configurations for dev server, build, tests and the data scripts, and
`.junie/guidelines.md` holds the project context an AI coding agent needs.
`docs/TOOLING.md` explains what each tool did.

## Licence

MIT — see [LICENSE](LICENSE).
