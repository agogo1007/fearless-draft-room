# Devpost submission — exact fields

Competition: **Cloud9 x JetBrains: Sky's The Limit Hackathon 2026**
Site: https://cloud9.devpost.com/
Deadline: **12 January 2027, 11:00 AM Pacific** (9:00 PM Cairo)
Category entered: **Category 2 (LoL): Macro Scouting & Draft Management System**

## Fields

**Project name**
Fearless Draft Room

**Elevator pitch (tagline, ~200 chars)**
A Fearless-ready draft room for pro LoL coaches: the real 20-step draft board,
an opponent scouting report with sample sizes, and a live win-probability model
that knows the pool shrinks every game.

**Category**
Category 2 (LoL): Macro Scouting & Draft Management System

**"Built with" tags**
react, typescript, vite, node.js, jetbrains-webstorm, junie

**Inspiration**
Fearless Draft turned one draft into five. A coach preparing a series is not
asking "what do they pick?" — they are asking "what is left for them in game
four, and what is left for us?" Spreadsheets cannot subtract a champion pool.
That gap is where this started.

**What it does**
- Full professional draft board (20 slots, 10 bans, both phases), with a Fearless
  engine that locks every champion picked in an earlier game of the series, and
  an optional stricter mode that carries bans too.
- Scouting report for any opponent in the dataset: pick rate, presence, win rate
  when picked, roles, first-pick priority and role pools — each with its sample
  size and a Wilson confidence interval.
- The Fearless shift: which comfort picks disappear in games 3+ and which appear
  in their place, computed from the games being prepared against.
- Per-slot recommendations that combine the model's impact in the exact board
  state with how much the opponent wants that champion.
- Live win probability with a 95% band, a visible model card, and team strength
  (Elo) in the model so it predicts games rather than noise.
- Series plan exports: the coach's CSV, a Markdown one-pager, the raw JSON.

**How we built it**
React + TypeScript + Vite, no backend: the app is a static bundle that reads two
JSON files, so it runs from GitHub Pages, a laptop, or a USB stick at a LAN
event. The domain logic lives in `src/engine` as pure functions with 23 unit
tests — the draft order, the Fearless carry-over, the scouting maths, the model
and the recommendation ranking are all tested without a browser. Data comes from
Leaguepedia's public Cargo API via a cached, rate-limit-aware fetch script, and
the champion pool from Riot's Data Dragon CDN. The model is trained offline by
`scripts/train-model.mjs` and shipped as JSON weights, so scoring a draft in the
browser is arithmetic, not a service call.

**Challenges**
Two honest ones. First, champion-presence-only win models do not work: cross
validated AUC came out at 0.45 — below chance — because at pro level both teams
draft strong champions. Adding a chronological Elo term took it to 0.625, and
that changed the product: the model compares drafts between two known teams, and
the UI says so instead of pretending to rank champions in a vacuum. Second, the
public data source does not expose bans, so the app shows zero bans and explains
why rather than inventing them; the dataset shape supports bans and the import
path fills them from a GRID or Oracle's Elixir export.

**What's next**
Ban ingestion from GRID telemetry, per-player champion pools (the data carries
player ids), a live-draft overlay for broadcast, and a scrim mode where both
sides can be drafted by the coach to rehearse a game-five pool.

**Built With**
react, typescript, vite, node.js, jetbrains-webstorm, junie

**Try it out / testing instructions**
Repository: `<GITHUB URL>` — `npm install && npm run dev`, or `npm run build`
then `npm run preview` for the static bundle. No login, no API keys, no network
at runtime. Judges can draft a full series immediately: the dataset and the
trained model are committed.

**Demo video**
`<YOUTUBE URL>` — 3 minutes, screen recording with captions, no face, no voice.

**Bonus prize: Best AI-Powered Workflow Story**
`<LINK TO docs/AI_SHOWCASE.md IN THE PUBLIC REPO>`

## What submitting accepts, in the entrant's name

From the Official Rules (https://cloud9.devpost.com/rules):

1. **The rules as a contract.** "SUBMISSION OF ANY ENTRY CONSTITUTES AGREEMENT TO
   THESE OFFICIAL RULES AS A CONTRACT BETWEEN ENTRANT … THE HACKATHON SPONSOR, AND
   DEVPOST."
2. **Licence to the entry.** A non-exclusive licence for the Sponsor, Devpost and
   JetBrains to use the entry for judging, and the right to promote the
   submission and use the entrant's name, likeness, voice and image for
   promotional purposes for three years.
3. **Publicity and personal information.** Consent to display the submission and
   to use name, likeness, photograph, voice, opinions and hometown/country for
   promotion, worldwide, without further payment.
4. **Ownership warranty.** That the entry is original work, solely owned by the
   entrant, and does not violate anyone's IP — including that Riot-derived
   material follows Riot's developer policies.
5. **Release and indemnity** of the Sponsor, Devpost, JetBrains and GRID, plus
   binding arbitration in New York and a waiver of certain damages.
6. **Devpost Terms of Service** and the Devpost privacy policy.
7. **Eligibility warranty**: above the age of majority where he lives, not in an
   excluded country, not an employee/agent of the promotion entities. Egypt is
   not on the excluded list (the list names Brazil, Quebec, Russia, Crimea, Cuba,
   Iran, North Korea and comprehensively sanctioned countries); the age of
   majority in Egypt is 21 and he is 22.
8. **Prize conditions**: identity/qualification verification, winner affidavit
   and tax forms (W-8BEN for non-US residents), and responsibility for fees,
   taxes and any visa needed for the GDC trip.

## Pre-submission checklist

- [ ] Public repo on GitHub/GitLab/Bitbucket with `LICENSE` at the root
- [ ] Repo contains `.idea/` and `.junie/` (encouraged as supporting evidence)
- [ ] Working demo link (GitHub Pages works: `npm run build`, publish `dist/`)
- [ ] `docs/TOOLING.md` completed from a real WebStorm + Junie session
- [ ] 3-minute video on YouTube, public, unlisted is not enough
- [ ] Devpost account registered for the hackathon, JetBrains codes claimed
- [ ] Bonus case study link points at a public file
