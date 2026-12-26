# research/

Tools and coded data for the research lane ([docs/research/](../docs/research/README.md), [AGENTS.md § Research lane](../AGENTS.md#research-lane)). Nothing here is part of the game: no game code imports it, and the game's Vitest suite and knip don't scan it.

| Path | What it is |
| --- | --- |
| [tools/extract-decisions.mjs](tools/extract-decisions.mjs) | Extracts every decision unit from `docs/milestones/*/decisions.md` (read-only) into `data/`. Deterministic and judgment-free |
| [tools/extract-decisions.check.mjs](tools/extract-decisions.check.mjs) | Its checks |
| [data/](data/README.md) | Extracted and coded data |

## Commands

```bash
node research/tools/extract-decisions.mjs          # re-extract; prints counts per milestone
node --test 'research/tools/*.check.mjs'           # checks (named *.check.mjs so Vitest never collects them)
```

Node 22, no dependencies.

## Rules

- Never edits a milestone doc; re-extraction must reproduce the committed data byte for byte unless the docs changed.
- Never holds transcripts or playtest notes (they stay outside the repo; RD5).
