# Data

[← research/](../README.md)

| File | What it is | Produced by |
| --- | --- | --- |
| `decisions.raw.jsonl` | One line per decision unit in `docs/milestones/*/decisions.md`: `id` (`<milestone>#<n>`), `milestone`, `section`, `format`, `line`, and whichever of `localId`, `typeRaw`, `decision`, `options`, `value`, `why`, `attributionRaw`, `ref` the source had. Columns the tool doesn't recognise are kept under `extra`. A row with more cells than its header (an unescaped `|` in the text) has `cellMismatch: true` and its `raw` line instead of mapped fields: **coders read `raw` for these units** | `tools/extract-decisions.mjs` |
| `pilot-sample.json` | The 30 units for the codebook pilot (seed 20261226, drawn once from the M1–M8 pool and frozen: re-extraction keeps it and fails if an id stops resolving, [RD12](../../docs/research/decisions.md); [codebook procedure](../../docs/research/codebook.md#procedure)) | same |

| `owner-decisions.raw.jsonl` | Owner-level decisions recorded outside milestone `decisions.md` files ([RD13](../../docs/research/decisions.md)): `id` (stable, RD14: `owner:<source>:<row id>` where the source has one, such as `D12`, `m6.K1` or `M4.9`, otherwise `owner:<source>:<hash of the text>`, so edits elsewhere never renumber and a reworded rule becomes a new unit), `source` (`design-table`, `decision-log`, `kickoff-question`, `owner-rule`, `roadmap`), `file`, `line`, the source's fields (question, decision, answer, resolution, text, scope, date), and the `rule` that matched it. 154 units on 2026-12-27 (M9.6 closeout): 12, 52, 63, 17 and 10. Re-extraction keeps any unit it no longer finds, marked `retired: true`, so coded labels never lose their unit | `tools/extract-owner-decisions.mjs` |
| `pilot-a6-sample.json` | The 30 units for the A6 and owner-unit pilot (codebook v1.3): 15 milestone units by simple random sampling (excluding the v1.1 pilot) and 15 owner-level units stratified by source; seed 20261227, drawn once and frozen ([RD15](../../docs/research/decisions.md)) | `tools/draw-a6-pilot.mjs` |
| `defects.raw.jsonl` | One line per R2 defect-ledger row (codebook Part B units) in `docs/milestones/*/{qa-report.md,README.md}`: `id` (`<milestone>:r2#<n>` by row order; milestone docs are frozen), `milestone`, `file`, `line`, `localId` (the row's own number, `localIdReused` when the ledger repeats it, as M9.5's does), `milestoneRaw`, `finder`, `stageFound`, `severity`, `area`, `escapedTo`, `fixCommit`. 25 rows on 2026-12-27: M9 16, M9.5 3, M9.6 6 | `tools/extract-defects.mjs` |
| `decisions.coded.{principal,coder}.v1.3-a6pilot.jsonl` | Both coders' labels for the 30 A6 pilot units (codebook v1.3, A1–A6, flags, `duplicate`), with `coder` and `model` (`claude-opus-5.6`, `gpt-6.1-sol`) on every line | [pilot](../../docs/research/pilot.md#a6-owner-unit-and-part-b-pilot-v13) |
| `defects.coded.{principal,coder}.v1.3-bpilot.jsonl` | Both coders' labels for the 25 R2 rows (Part B, B1–B5), same fields | same |
| `{decisions,defects}.adjudicated.v1.3-*.jsonl`, `adjudication-log.v1.3-pilot.jsonl` | Final codes under v1.4's rules, and one line per disagreement: both codes, the final code and the rule that settled it | same |
| `{decisions,defects}.coded.{principal,coder}.v1.4-full.jsonl` | The full pass ([RD17](../../docs/research/decisions.md), [report](../../docs/research/full-pass.md)): every decision unit (838) and R2 row (40), both pinned coders, blind, with `batch`, `codebook`, `coder`, `model`, `confidence`, `evidence` and `missing_rule` on every line | Coder 1 (`claude-opus-5.6`), research coder (`gpt-6.1-sol`) |
| `{decisions,defects}.adjudicated.v1.4-full.jsonl`, `adjudication-log.v1.4-full.jsonl` | Final codes (agreed codes kept, disagreements adjudicated) and one line per disagreement: both codes, the final code, which coder it matched, the reason and any missing rule. Defects' `duplicate` is coder 2's single-coded value | Adjudicator `gemini-4-neon`, blind to coder identity ([RD18](../../docs/research/decisions.md)) |
| `{decisions,defects}.{coded.principal,coded.coder,adjudicated}.v1.4-m9.8.jsonl`, `adjudication-log.v1.4-m9.8.jsonl` | M9.8's research closeout: its 25 new decision units (17 `decisions.md` rows, 8 owner-level) as batch A18 and its 3 R2 rows as B02, same procedure as the full pass (blind, pinned coders, blind adjudication) | same |
| `{decisions,defects}.{coded.principal,coded.coder,adjudicated}.v1.4-m9.95.jsonl`, `adjudication-log.v1.4-m9.95.jsonl` | M9.95's research closeout: 36 decision units (21 `decisions.md` rows, 15 new or changed owner-level units, batch A19) and 6 R2 rows (batch B03), both pinned coders blind; 24 disagreeing units adjudicated blind by `gemini-4-neon` (RD18, X/Y order randomised with seed 20261236) | Coders and adjudicator subagents, assembled by the Principal Researcher |
| `{decisions,defects}.{coded.principal,coded.coder,adjudicated}.v1.4-m9.96.jsonl`, `adjudication-log.v1.4-m9.96.jsonl` | M9.96's research closeout: 26 decision units (11 `decisions.md` rows, 15 new or changed owner-level units from the plan changes merged before it and the M9.96 row, batch A20) and 1 R2 row (batch B04), both pinned coders blind; 13 disagreeing units adjudicated blind by `gemini-4-neon` (RD18, X/Y order randomised with seed 20261237) | Coders and adjudicator subagents, assembled by the Principal Researcher |
| `{decisions,defects}.{coded.principal,coded.coder,adjudicated}.v1.4-m9.97.jsonl`, `adjudication-log.v1.4-m9.97.jsonl` | M9.97's research closeout: 35 decision units (34 `decisions.md` rows and the M9.97 roadmap row as amended at kickoff, batch A21) and 9 R2 rows (batch B05), both pinned coders blind; 16 disagreeing units adjudicated blind by `gemini-4-neon` (RD18, X/Y order randomised with seed 20261238) | Coders and adjudicator subagents, assembled by the Principal Researcher |
| `{decisions,defects}.{coded.principal,coded.coder,adjudicated}.v1.4-s0.jsonl`, `adjudication-log.v1.4-s0.jsonl` | S0's research closeout (the first studio row, `docs/studio-milestones/s0/`): 38 decision units (18 `decisions.md` rows and 20 new or changed owner-level units from the M9.97 follow-up docs PR, batch A22) and 16 R2 rows (batch B06), both pinned coders blind; 41 disagreeing units adjudicated blind by `gemini-4-neon` (RD18, X/Y order randomised with seed 20261239) | Coders and adjudicator subagents, assembled by the Principal Researcher |
| `{decisions,defects}.{coded.principal,coded.coder,adjudicated}.v1.4-s1.jsonl`, `adjudication-log.v1.4-s1.jsonl` | S1's research closeout (`docs/studio-milestones/s1/`): 34 decision units (batch A23) and 21 R2 rows (batch B07), both pinned coders blind; 16 disagreeing units adjudicated blind by `gemini-4-neon` (RD18, X/Y order randomised with seed 20261240); 4 defect rows keep area `abstain` | Coders and adjudicator subagents, assembled by the Principal Researcher |
| `{decisions,defects}.{coded.principal,coded.coder,adjudicated}.v1.4-s1.1.jsonl`, `adjudication-log.v1.4-s1.1.jsonl` | S1.1's research closeout (`docs/studio-milestones/s1.1/`): 19 decision units (15 milestone, 4 owner-level; batch A24) and 27 R2 rows (batch B08), both pinned coders blind; 25 disagreeing units adjudicated blind by `gemini-4-neon` (RD18, X/Y order randomised with seed 20261241); no `abstain` left | Coders and adjudicator subagents, assembled by the Principal Researcher |
| `{decisions,defects}.{coded.principal,coded.coder,adjudicated}.v1.4-m9.975.jsonl`, `adjudication-log.v1.4-m9.975.jsonl` | M9.975's research closeout (`docs/milestones/m9.975/`): 38 decision units (34 milestone, 4 owner-level; batch A25) and 15 R2 rows (11 M9.975, 4 changed S1.1 rows; batch B09). Both pinned coders, blind; 16 disagreeing units adjudicated blind by `gemini-4-neon` (RD18, X/Y order randomised with seed 20261242); no `abstain` left | Coders and adjudicator subagents, assembled by the Principal Researcher |
| `{decisions,defects}.{coded.principal,coded.coder,adjudicated}.v1.4-m9.98.jsonl`, `adjudication-log.v1.4-m9.98.jsonl` | M9.98's research closeout (`docs/milestones/m9.98/`): 91 decision units (76 milestone, 15 owner-level; batch A26) and 35 R2 rows (batch B10). Both pinned coders, blind; 52 disagreeing units adjudicated blind by `gemini-4-neon` (RD18, X/Y order randomised with seed 20261243); 4 `origin` codes left `abstain` (physics consultant, v1.5 gap 28) | Coders and adjudicator subagents, assembled by the Principal Researcher |
| `{decisions,defects}.{coded.principal,coded.coder,adjudicated}.v1.4-m9.982.jsonl`, `adjudication-log.v1.4-m9.982.jsonl` | M9.982's research closeout (`docs/milestones/m9.982/`): 58 decision units (all milestone; batch A27) and 14 R2 rows (batch B11). Both pinned coders, blind; 32 disagreeing units adjudicated blind by `gemini-4-neon` (RD18, X/Y order randomised with seed 20261244); none left `abstain` | Coders and adjudicator subagents, assembled by the Principal Researcher |
| `{decisions,defects}.{coded.principal,coded.coder,adjudicated}.v1.4-m9.985.jsonl`, `adjudication-log.v1.4-m9.985.jsonl` | M9.985's research closeout (`docs/milestones/m9.985/`), also holding M9.982's late units (decisions 59–72, R2 rows 15–17): 50 decision units (batch A28) and 10 R2 rows (batch B12, its last 4 rows coded as an addendum). Both pinned coders, blind; 22 disagreeing units adjudicated blind by `gemini-4-neon` (RD18, seed 20261245); none left `abstain` | Coders and adjudicator subagents, assembled by the Principal Researcher |
| `agents/<game>-<policy>.<build>.jsonl` | Paper 4's first agent batches (M9.95): one run row per seed from `scripts/agents/run.mjs` (key order and fields in [M9.95 architecture §3](../../docs/milestones/m9.95/architecture.md#3-run-rows)). Forager `autopilot`, `random`, `greedy` on seeds 1–1000; Ember Run fair `autopilot` and `random` on seeds 1–200. Rebuild any file with `node scripts/agents/run.mjs --game <game> --policy <policy> --seeds <range> --out <file>` at that build commit; the bytes match | Principal Researcher, M9.95 closeout |
| `decisions.coded.principal.v1.1-pilot.jsonl` | Coder 1's labels for the 30 pilot units (codebook v1.1): origin, trigger, kind, authority, multi, supersedes, confidence, evidence, model | Principal Researcher ([pilot](../../docs/research/pilot.md)) |
| `decisions.coded.coder.v1.1-pilot.jsonl` | Coder 2's blind labels for the same units, same fields, plus `missing_rule` when it abstained (model `gpt-6.1-sol`) | Research coder persona |
| `decisions.adjudicated.v1.1-pilot.jsonl` | The adjudicated label per unit and dimension | Principal Researcher |
| `adjudication-log.v1.1-pilot.jsonl` | One line per disagreeing unit: each coder's codes, the adjudicated code, the v1.2 rule and the reason | Principal Researcher |

Coded data for the full pass follows the same naming (`decisions.coded.<coder>.<codebook version>.jsonl`). Agreement is computed with `node research/tools/agreement.mjs <a> <b>` (Cohen's κ and PABAK per dimension). The defect ledger arrives with paper 2's extraction.

## Extraction summary

**Re-extracted 2026-12-27 through M9.6** (branch `research/catch-up` on `game/m9.6`): **673 units across 20 milestones** (675 after M9.6's closeout added decisions 11–12). M1–M8 are byte-identical to the first extraction; M9 (60), M9.5 (38) and M9.6 (10) are new. All 108 new units use the R1 schema, so every one carries `Raised by`, `Kind` and `Supersedes` (in `attributionRaw` and `extra`). M9.5 #38 sits after a blank line that splits it from its table and is flagged `table-orphan`, mapped to the right header. The pilot sample is unchanged (RD12).

First extraction (2026-12-26, `main` at `5066904`): **565 decision units across 17 milestones** (M4.92 and M4.93 have no decisions file). 399 of them (71%) carry some attribution text in a mapped field; M3.7, M4 and M4.9 carry none, so their origin must come from context.

| Milestone | Units | Format | With attribution text |
| --- | --- | --- | --- |
| m1 | 15 | table | 15 |
| m1.5 | 6 | table | 6 |
| m2 | 45 | table | 45 |
| m3 | 34 | table (1 flagged `cellMismatch`) | 33 |
| m3.5 | 38 | table | 38 |
| m3.6 | 15 | table | 15 |
| m3.7 | 19 | numbered list | 0 |
| m4 | 68 | numbered list | 0 |
| m4.5 | 111 | table (1 orphan row) | 89 |
| m4.9 | 52 | table (39) + bold bullets (13) | 0 |
| m4.94 | 21 | table | 17 |
| m4.95 | 29 | table | 29 |
| m4.96 | 27 | table | 27 |
| m5 | 7 | table | 7 |
| m6 | 12 | table | 12 |
| m7 | 26 | table | 26 |
| m8 | 40 | table | 40 |
| m9 | 60 | table (R1 schema) | 60 |
| m9.5 | 38 | table (R1; 1 orphan row) | 38 |
| m9.6 | 10 | table (R1) | 10 |

**Extraction audit.** Every table row and numbered or bold-bullet item in every file is accounted for. Excluded on purpose: metric tables (no "Decision" column: M2's render metrics, M4.9's seed checks) and plain, non-bold bullets (notes). One M4.5 row (`U-13`) sits after a paragraph with no header of its own; it's kept, mapped to the most recent decision header with the same number of columns, and flagged `table-orphan`. One M3 row (#7) contains an unescaped `|` (`|vy|`) and is kept raw with `cellMismatch`.

**Code review (2026-12-26)** found three field-mapping bugs in the first extraction, all fixed before any coding: M4.9's `Value` column was dropped (31 rows), U-13 was mapped to the wrong header, and M3 #7 was split by its `|vy|`. Unit counts were unaffected. Each fix has a regression check. The earlier estimate of "about 290 decisions" (research audit, 2026-12-25) was wrong: it came from a grep that missed three of the five formats.
