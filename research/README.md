# research/

Tools and coded data for the research lane ([docs/research/](../docs/research/README.md), [AGENTS.md § Research lane](../AGENTS.md#research-lane)). Nothing here is part of the game: no game code imports it, and the game's Vitest suite and knip don't scan it.

| Path | What it is |
| --- | --- |
| [tools/extract-decisions.mjs](tools/extract-decisions.mjs) | Extracts every decision unit from `docs/milestones/*/decisions.md` (read-only) into `data/`. Deterministic and judgment-free |
| [tools/extract-decisions.check.mjs](tools/extract-decisions.check.mjs) | Its checks |
| [tools/repoint-duplicates.mjs](tools/repoint-duplicates.mjs) | Re-points owner-level `duplicate` codes under codebook v1.5's R-v ([RD20](../docs/research/decisions.md)): joins only units the v1.4 codes already joined, picks each set's canonical unit by date, source and line, and logs every change. Mechanical, no coder; `node research/tools/repoint-duplicates.mjs` |
| [tools/repoint-duplicates.check.mjs](tools/repoint-duplicates.check.mjs) | Its checks |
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
