# Tooling explanation — which JetBrains tools, and what each one did

> **Status: to be completed in WebStorm before submission.**
> The project is fully set up for JetBrains (`.idea/` run configurations and
> `.junie/guidelines.md` are committed), but the recorded session below must be
> filled in from an actual WebStorm + Junie session — the rules require the
> project to be built with at least one JetBrains tool, and judges read this
> file. Do not submit this file with the placeholder text still in it.

## Planned / configured

| Tool | What it does in this project |
| --- | --- |
| **WebStorm** | The project is a TypeScript + React app, so WebStorm is the IDE: full type checking across `src/engine` and `src/components`, refactors across the engine API, and the committed run configurations (`dev server`, `build`, `tests`) so the whole loop runs from the gutter. |
| **Junie (AI coding agent)** | Project context is in `.junie/guidelines.md`: engine purity, immutability, "never fabricate data", honest statistics. Intended use: drafting new engine functions with tests, and the repetitive parts of the data pipeline. |
| **JetBrains Air** | Optional. Intended for reviewing Junie's diffs against the engine tests before accepting them. |

## Fill this in from the real session

```
Session date:
IDE + version:
License used (All Products Pack code from hackathon registration):

What Junie did (task → what it produced → what I changed):
1.
2.
3.

What WebStorm did that mattered:
- e.g. "renamed SeriesGame.ourSide across 6 files with the refactor tool"
- e.g. "run configurations drove dev/test/build without leaving the IDE"

Evidence committed: .idea/ (run configurations, module config), .junie/guidelines.md
```

## Rules requirement

> "Your project must be built using at least one JetBrains tool: a JetBrains IDE
> (such as IntelliJ IDEA, PyCharm, WebStorm, Rider or DataGrip), JetBrains Air
> (standalone app, IDE plugin, web or CLI) or AI Coding Agent Junie."

Registering for the hackathon issues one All Products Pack code and one AI
Ultimate code (the AI Ultimate needs an active IDE license or trial to activate).
Claim them, open this project in WebStorm, and run the checklist above before
submitting.
