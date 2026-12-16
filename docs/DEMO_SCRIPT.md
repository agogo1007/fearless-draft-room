# Demo video script — 3 minutes, screen recording, no face, no voice

Record at 1440×900 or 1920×1080, browser at 100% zoom. Captions on screen (the
video has no narration). Keep the mouse slow and deliberate; every click should
land before the caption changes.

Target length 2:40. Hard limit 3:00.

| Time | Screen | Caption (on-screen text) | Action |
| --- | --- | --- | --- |
| 0:00–0:12 | Title card over the Draft Room screenshot | "Fearless Draft Room — one draft became five" | — |
| 0:12–0:30 | Draft Room, empty | "The professional 20-step draft order: 10 bans, 10 picks, both phases." | Hover the ban and pick rows on both sides |
| 0:30–0:55 | Draft Room, mid-draft | "Every slot ranks the legal champions: model impact in this board state, plus how much the opponent wants them." | Draft 11 slots by clicking the top recommendation each time |
| 0:55–1:10 | Draft Room, complete | "Live win probability with a 95% band — and the model's training size and cross-validated AUC on screen." | Point at the bar, the band, the model line |
| 1:10–1:30 | Scouting Report | "Scouting from 443 real pro games: pick rate, presence, win rate, roles — each with its sample size." | Scroll the champion table, then the first-pick bars |
| 1:30–1:55 | Scouting Report, Fearless shift panel | "The Fearless shift: which comfort picks disappear in game 3, and what replaces them." | Point at the two lists, then the counter plan |
| 1:55–2:15 | Series Plan | "Game 1 to game 5, with the pool burning down: 173 champions available in game one, far fewer by game five." | Point at the burn-down bars, then a game card |
| 2:15–2:30 | Series Plan exports | "One click to the coach's CSV, the stage one-pager, the raw JSON." | Click Download coach one-pager, show the file |
| 2:30–2:40 | Data & Model | "Honest by design: the model card, the data provenance, and an import path for GRID." | Point at AUC, games, Elo table |
| 2:40–2:50 | End card | "Fearless Draft Room — MIT licensed, runs from a static bundle, no backend." | — |

## Recording steps

1. `npm run build && npm run preview`
2. Browser full screen at http://localhost:4173
3. Draft game 1 by clicking the top recommendation each slot (this is the fastest
   honest demo: the tool drafts for you)
4. Screen-record with OBS (or the OS recorder), 30 fps, capture the browser only
5. Upload to YouTube, public, title: "Fearless Draft Room — Cloud9 x JetBrains hackathon demo"
6. Paste the URL into the Devpost "Demo video" field

## A cut is already in the repo

`demo/fearless-draft-room-demo.mp4` (65 s, 1440×810, captions, no voice) is
generated from the real app by `node scripts/make-demo-video.mjs`. It is a
legitimate submission video on its own; a live OBS recording following the
storyboard above is stronger for the Presentation criterion, because judges can
see the tool respond in real time. Either way it has to go on YouTube as a public
video before submission.

## Shot list files

Ready-made stills for the video are in `screenshots/` (regenerate with
`node scripts/capture-screens.mjs`).
