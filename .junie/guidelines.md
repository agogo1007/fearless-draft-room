# Project guidelines for AI coding agents (Junie / JetBrains Air)

## What this project is

A React + TypeScript + Vite single-page app: a League of Legends draft room and
scouting cockpit for professional coaches, built for the Cloud9 × JetBrains
hackathon (Category 2, LoL). It runs entirely in the browser — no backend, no
runtime network calls. Data ships as static JSON in `public/data/`.

## Ground rules

- **The engine is pure.** Everything in `src/engine/` must stay free of React and
  of I/O. It is unit-tested; UI code is not. New behaviour goes into the engine
  with a test, then into a component.
- **Immutability.** Draft state, series state and reports are plain objects
  returned from pure functions. Never mutate a `DraftState` or a `SeriesGame` in
  place; return a new one.
- **Fearless rules live in `src/engine/draft.ts`.** Do not special-case them in
  components. If the UI needs to know whether a champion is legal, call
  `unavailableChampions(state)`.
- **No silent data invention.** The dataset has no ban columns from the current
  source. Never fabricate bans, opponents or ratings to make a screen look
  fuller. Show the gap or leave it out.
- **Honest statistics.** Every rate shown to a coach carries its sample size; the
  win-probability model shows its training size, cross-validated AUC and a 95%
  band. Do not remove those to make the UI tidier.

## Commands

- `npm run dev` — dev server on :5173
- `npm test` — vitest over `src/engine/*.test.ts`
- `npm run build` — type-check then Vite build into `dist/`
- `npm run data:train -- --min-games 12 --l2 0.08` — retrain the model

## Style

- TypeScript strict mode is on; `noUnusedLocals` and `noUnusedParameters` are on,
  so unused code fails the build.
- Components take props, hold local UI state, and receive all domain data from
  `App.tsx`. Keep data fetching in `App.tsx` only.
- CSS is a single hand-written stylesheet (`src/styles.css`) using the custom
  properties at the top. No CSS framework, no inline colour literals.

## Data shape

`public/data/dataset.json`:

```json
{
  "meta": { "source": "...", "retrievedAt": "...", "gameCount": 443 },
  "teams": ["Cloud9", "..."],
  "games": [{
    "id": "...", "date": "...", "patch": "26.20", "gameNumber": 1,
    "blueTeam": "Cloud9", "redTeam": "Team Liquid", "winner": "blue",
    "bluePicks": [{ "champion": "Jinx", "role": "Bot", "player": "..." }],
    "redPicks": [], "blueBans": [], "redBans": []
  }]
}
```

Any transform that produces this shape makes every screen work with no code
change.
