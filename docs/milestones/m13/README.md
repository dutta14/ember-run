# M13: Difficulty curve

**Status:** 🚧 kickoff · **Branch / merge:** `game/m13` (from `main` d150aac) · **Record:** light (measurement only: nothing a player sees or hears changes, no GOLDEN re-pin; adds: `architecture.md` and `pm-spec.md`, a deviation, [decision 1](decisions.md))

## Scope

Write down how hard a run should feel over time, so M17–M20 tune every biome and weather event to one curve. Per stage (the first minute, minutes 2–5, 5–10 and 10+): fire head speed, the fox's heat, time between meaningful decisions, refuge spacing, and decision variety. The targets are provisional numbers in [design/systems.md §3.11](../../design/systems.md), and a seed sweep reports where the current build sits against them. Measurement is read-only; tuning the game is out of scope (M17–M20). Research: codebook v1.5 from the full-pass gap list, then recoding. See the [ROADMAP row](../../ROADMAP.md) and the [architecture](architecture.md).

**Exit test** (ROADMAP): The curve is written down with measurable targets per stage, including decision variety, and the seed sweep reports where the current build sits against it. → *pending*

## Kickoff checks

| # | Conflict or question (R8) | Resolution |
| --- | --- | --- |
| 1 | The brief caps runs at 15 min "so the 10+ stage exists"; on d150aac no autopilot run reaches 600 s (200 of 200 die of heat; median 295 s, max 476 s; 92 alive at 300 s) | Report the empty stage as the finding ([decision 9](decisions.md)); owner question 1 |
| 2 | "Stream" and "refuge" as separate decision types; every terrain refuge is a stream or a rock, and meadows are made by the player | Types stream, rock, animal, owlet, ember ([decision 12](decisions.md)) |
| 3 | Stages are by time; the fire's pressure grows with the fox's distance and the rubber band ties the fire to the fox | Distance at stage entry reported beside each stage ([decision 10](decisions.md)) |
| 4 | "Fire head": `world.frontX` includes backburns | `wildFrontX` ([decision 11](decisions.md)) |
| 5 | ROADMAP: origin for "the 5 abstained units"; the adjudicated data has 9 origin abstains and 10 other abstained codes | Recode all 19 ([decision 18](decisions.md)) |
| 6 | Brief: adjudication seeds "from D19"; design D19 is the named world | The per-closeout RD18 sequence continues at 20261247 ([decision 18](decisions.md)) |
| 7 | R4's cautious, greedy and fast personas were moved to M13 by M9.95 decision 2; the ROADMAP row doesn't name them | Accepted as autopilot variants, secondary ([decision 16](decisions.md)); owner question 2 |
| 8 | A light record may add one full-record file; M13 adds two | Deviation recorded ([decision 1](decisions.md)); owner question 3 |

- **Polish items that fit here:** none (no POLISH_ROADMAP item names M13).
- **Should it stay?** Yes. M15.7 re-runs the sweep against this curve, and M17–M20 tune to it. `scripts/m49-seed-check` stays frozen ([decision 21](decisions.md)).
- **Research requests:** R4: its personas accepted ([decision 16](decisions.md)); Paper 4's analysis gate is here. R1–R3, R5, R8 as every milestone; R6 (M15.5) and R7 (M16) aren't due.
- **Research prerequisites:** codebook v1.5 must be committed before any v1.5 coding ([decision 17](decisions.md)); not ready yet (the codebook is at v1.4; the gaps are in `docs/research/full-pass.md`).

## Plan

1. **PM spec** (`pm-spec.md`): numbered criteria, the draft §3.11 target table with a rationale per number, and a short report-layout note.
2. **WP-1:** the measurement-definitions object, the `EmberEnv` observer hook, guard entries; tests that the run row and world digest are unchanged with the observer attached.
3. **WP-2:** samplers for stage and survival, fire head, heat, decision arrivals and gaps, refuge spacing, variety.
4. **WP-3:** R4 personas; `scripts/m13-sweep.mjs` (seeds 1–200, workers, shards in `scripts/out/m13/`, `--summary`); `report.md` and `report.html`; the one-off 1,000-seed variety run; the measured column in §3.11.
5. **WP-4:** the owner previews the report on localhost and approves or edits the targets.
6. **WP-5:** game QA ∥ code review, then the engineer's fix pass. No E2E scenario changes: nothing player-facing changes.
7. **Research lane, from the start, in parallel** ([decision 20](decisions.md)): RA codebook v1.5 (all 39 gaps) in its own commit; RB recode (supersedes for 1,285 units in batches of ≤ 100; 19 abstained codes), blind, adjudicated blind from seed 20261247; RC M13's closeout units and Paper 4's analysis.
8. README closeout, architecture log row, ROADMAP ✅, PR, CI, merge on the owner's OK.

**Code architecture:** new `src/agents/ember/difficulty/` (definitions, samplers, one-seed runner), an optional observer on `src/agents/ember/env.ts`, persona policies in `src/agents/ember/policies.ts`, exports in `src/agents/index.ts`, and `scripts/m13-sweep.mjs`. Dependencies point from `src/agents` to `src/sim` and `src/config` only; nothing in the player's import graph changes. Details in [architecture.md](architecture.md).

## Evidence

Machine: macOS, Node, 7 worker threads, shared and busy (load average 30–45), so times are upper bounds. Outputs are local under `scripts/out/m13/` and `scripts/out/m13-1000/` (gitignored); preview with `python3 -m http.server 8013 --directory scripts/out/m13` and open `report.html`.

**Frozen report:** [report.md](report/report.md) and [report.html](report/report.html) are the owner-previewed report from the default sweep at `3b66583` (record version 3), committed as the milestone's record (decision 56). `scripts/out/` stays ignored; `node scripts/m13-sweep.mjs` at that commit regenerates both byte for byte.

### The game lane (WP-1 to WP-3)

| Check | Result |
| --- | --- |
| Default sweep (`node scripts/m13-sweep.mjs`, seeds 1–200 × autopilot, baseline, random, cautious, greedy, fast; `f8d6ab3`) | 1,200 runs, 0 errors, 102–160 s on 7 workers (350 s on 1); `SUMMARY.json` `b1a89c16`, `report.md` `d7ad1b95`, `report.html` `9844cd1c` (sha1) |
| Default sweep again with the end-of-run heat view (decision 46b; `a6aee48`, record version 2) | 1,200 runs, 0 errors, 118 s on 7 workers; `SUMMARY.json` `4b67cfaf`, `report.md` `3521facb`, `report.html` `19c6120b` (sha1), the same from a `--summary` re-merge and a 3-worker sweep. Every stage and variety value as at `f8d6ab3`; the one new verdict is `warnS` (below) |
| Default sweep after the fix pass (decisions 49–55; `3b66583`, record version 3) | 1,200 runs, 0 errors, 114 s on 7 workers; `SUMMARY.json` `0993a113`, `report.md` `6b04e2ec`, `report.html` `8ed7efa0` (sha1), the same from a `--summary` re-merge. **No number moved:** `SUMMARY.json` differs from `a6aee48`'s only in `recordVersion`, `build` and `definitions`; the report only in its header, the verdict-count label (decision 54) and the definitions object. No seed dies on a boundary step or has an arrival on its first step, so decisions 51 and 53 change nothing measured |
| Determinism (criterion 34; at `61604b7`) | Two 7-worker sweeps, a 1-worker sweep and a `--summary` re-merge: `SUMMARY.json`, `report.md` and `report.html` byte-identical across all four (`d4d9207f`, `79bacc62`, `7bdeb64d`). No clock, host or worker count in any output |
| Variety run (`--seeds 1-1000 --policies autopilot,random,baseline --out scripts/out/m13-1000`; `f8d6ab3`) | 3,000 runs, 0 errors, 237 s on 7 workers. Table below |
| Read-only (group B) | Unit tests: run rows byte-identical with and without the recorder (autopilot and baseline); world digest (snapshot, RNG state, fox, score, director) identical to a run with an observer that reads nothing; a recorder handed a deep write-trapping proxy of the world over a seed-1 run never writes. `git diff 9b7a945 -- src/sim src/config/rules src/biomes src/kernel src/render src/audio src/game` is empty; GOLDEN (`src/sim/world.test.ts`) passes unchanged |
| M9.95 run rows (`node scripts/agents/run.mjs --game ember --policy <autopilot or random> --seeds 1-10`) | sha1 `0d948298` (autopilot) and `21b26a69` (random) before the milestone, at `f8d6ab3` and at `a6aee48` |
| Bundle (decision 15) | `npm run build` (at `f8d6ab3` and again at `a6aee48`): every `dist/**/*.js` byte-identical (same hashes; `index-CmrGzlmf.js` 303.29 kB, `ThreeRenderer-aC8BKeWt.js` 1,029.06 kB); `dist/` 7,656,079 B before and after: **0 B** |
| Checks | `npm run typecheck`, `npm run typecheck:e2e`, `npm run knip`, `npm run build` pass; unit suite 191 files, 3,861 tests (M13 adds 9 test files); 3,868 at `a6aee48`; 192 files, 3,901 tests at `3b66583` (the fix pass adds `scripts/m13-sweep.test.ts`, and QA's three `it.fails` now pass as `it`); under load one existing 5 s timeout (`foxShake.proof.test.ts`) can trip and passes alone. There is no lint script. No E2E change (nothing player-facing) |

**Where the build sits (autopilot, seeds 1–200, `f8d6ab3`).** Verdicts: within 22 · above 11 · below 15 · too few runs 0 · no data 11 (the 10+ stage: no autopilot run reaches 600 s); `a6aee48` adds `warnS` (below), so the report reads below 16. ✓ within, ▲ above, ▼ below; "—" is no data.

| Metric | 0–60 s | 60–300 s | 300–600 s | 600 s on |
| --- | --- | --- | --- | --- |
| `spread` | 7.6 vs 2.5–5.5 ▲ | 9.5 vs 4.0–7.5 ▲ | 11.7 vs 6.0–9.0 ▲ | — vs 7.5–10.0 |
| `chase` | 0.94 vs 0.40–0.80 ▲ | 1.02 vs 0.85–1.00 ▲ | 1.04 vs 0.90–1.00 ▲ | — vs 0.95–1.00 |
| `gap` | 54 · 29 vs 30–80 · ≥ 15 ✓ | 23 · 12 vs 20–50 · ≥ 8 ✓ | 12 · 5 vs 15–35 · ≥ 5 ▼ | — vs 10–30 · ≥ 3 |
| `spots` | 7.0 vs ≤ 1 ▲ |  |  |  |
| `heatMean` | 0.00 vs ≤ 0.05 ✓ | 0.00 vs 0.08–0.20 ▼ | 0.02 vs 0.15–0.30 ▼ | — vs 0.25–0.40 |
| `heatP90` | 0.00 vs ≤ 0.15 ✓ | 0.00 vs 0.30–0.55 ▼ | 0.00 vs 0.45–0.70 ▼ | — vs 0.60–0.85 |
| `heatWarn` | 0.0 % vs ≤ 0.5 % ✓ | 0.1 % vs 0.5–3 % ▼ | 0.7 % vs 2–6 % ▼ | — vs 5–12 % |
| `firstAnimal` | 1.9 vs ≤ 10 ✓ |  |  |  |
| `firstEmber` | 8.0 vs ≤ 25 ✓ |  |  |  |
| `firstRefuge` | 12.3 vs 12–30 ✓ |  |  |  |
| `allThree` | 100.0 % vs ≥ 90 % ✓ |  |  |  |
| `gapMedian` | 5.3 vs 5–12 ✓ | 4.6 vs 5–10 ▼ | 4.7 vs 4–8 ✓ | — vs 3–7 |
| `gapP90` | 10.2 vs ≤ 18 ✓ | 12.5 vs ≤ 15 ✓ | 11.6 vs ≤ 12 ✓ | — vs ≤ 10 |
| `gapMax` | 17.3 vs ≤ 25 ✓ | 19.4 vs ≤ 25 ✓ | 17.3 vs ≤ 20 ✓ | — vs ≤ 15 |
| `perMin` | 10.0 vs 4–8 ▲ | 10.7 vs 6–10 ▲ | 11.0 vs 8–12 ✓ | — vs 9–14 |
| `firstRefugeAt` | 160 vs 120–200 ✓ |  |  |  |
| `spacing` | 300 vs 150–260 ▲ | 298 · 237 · 366 vs 220–320 · ≥ 180 · ≤ 380 ✓ | 290 · 358 vs 260–360 · ≤ 450 ✓ | — vs 300–420 · ≤ 500 |
| `alive60` | 100.0 % vs ≥ 99 % ✓ |  |  |  |
| `idle60` | 78.0 % vs ≥ 90 % ▼ |  |  |  |
| `alive300` |  | 46.0 % vs 75–95 % ▼ |  |  |
| `alive600` |  |  | 0.0 % vs 30–60 % ▼ |  |
| `aliveCap` |  |  |  | 0.0 % vs 5–25 % ▼ |

**Headline gaps.** (1) The fire is too fast from the first minute: head speed 7.6 / 9.5 / 11.7 m/s against 2.5–5.5 / 4.0–7.5 / 6.0–9.0, and the chase ratio is already 0.94 in the first minute (target 0.40–0.80), so the gap never opens. (2) Runs are too short: 46 % alive at 300 s (75–95 %), 0 % at 600 s (30–60 %); every run of every policy ends in heat, median 295 s. (3) Yet heat is near zero while alive: mean 0.00 and 0.02 in the two stages with data, against 0.08–0.20 and 0.15–0.30, so death comes as a cliff, not a climb. (4) The first minute is too busy and too spotty: 7 spot fires (≤ 1) and 10 decisions a minute (4–8). (5) The first refuge sits right (160 m), but spacing is flat at about 300 m from start to 7 km, too far for the first minute and too close for the 10+ target. (6) Hands-off dies too early: 78 % alive at 60 s (≥ 90 %).

**Decision variety (first 300 s, first six decisions).**

| Seeds | Policy | Modal share (≤ 10 %) | Distinct share (≥ 60 %) | Entropy (≥ 0.80) | Edit distance (≥ 3.0) | Fewer than 6 |
| --- | --- | ---: | ---: | ---: | ---: | ---: |
| 1–200 | autopilot (also at `a6aee48`) | 55.0 % ▲ | 7.5 % ▼ | 0.29 ▼ | 0.86 ▼ | 0 |
| 1–1,000 | autopilot | 52.2 % ▲ | 2.3 % ▼ | 0.24 ▼ | 0.90 ▼ | 0 |
| 1–1,000 | random | 56.5 % | 3.1 % | 0.21 | 0.84 | 0 |
| 1–1,000 | baseline | 54.3 % | 4.4 % | 0.28 | 1.27 | 76 |

The 1,000-seed run confirms the 200: about half of all seeds open *animal → ember → stream → animal → owlet → animal*, and the top five openings cover 90 % of seeds. Survival at 1,000 seeds: autopilot 50.3 % at 300 s, 0.2 % at 600 s; baseline 79.0 % at 60 s.

**Heat at the end of a run (decision 46b; seeds 1–200, `a6aee48`).** Over each heat death's last 10 s, by the stage it happened in. Warning time is from the first step of the last unbroken stretch at or above `HEAT_WARN` (0.75) to the death (decision 47).

| Policy | Ended in | Heat deaths | Mean heat | p90 heat | At or above warning | Warning time (s): median (p10–p90) |
| --- | --- | ---: | ---: | ---: | ---: | ---: |
| autopilot | Minutes 2–5 | 108 | 0.07 | 0.29 | 3.5 % | 0.3 (0.2–0.3) |
| autopilot | Minutes 5–10 | 92 | 0.08 | 0.35 | 3.7 % | 0.3 (0.2–0.3) |
| autopilot | All stages | 200 | 0.08 | 0.32 | 3.6 % | **0.3 vs ≥ 3 ▼** |
| baseline | All stages (44 in the first minute) | 200 | 0.07 | 0.29 | 3.4 % | 0.3 (0.2–0.3) |
| random | All stages (3 at 10+) | 200 | 0.09 | 0.45 | 4.4 % | 0.3 (0.3–0.6) |
| cautious · greedy · fast | All stages | 200 each | 0.07 · 0.08 · 0.08 | 0.29 · 0.32 · 0.37 | 3.2 · 3.2 · 3.4 % | 0.3 each |

Heat deaths are sudden for every policy: the fox is cool for most of its last 10 s (mean 0.08), and the warning shows for a median 0.3 s (18 steps) before the end, a tenth of the provisional 3 s. That is the grounded-in-wildfire term (`FOX.IN_FIRE_BASE.WILD` 0.4/s plus the intensity terms) taking heat from 0.75 to 1 in about a third of a second once the head reaches the fox; exposure alone never builds a long warning. So stage heat near 0 and "every run ends in heat" are one finding: death comes as a cliff. Full table in `report.md` § Heat at the end of a run.

**Personas (seeds 1–200).** Alive at 300 s: autopilot 46.0 %, cautious 40.5 %, greedy 15.5 %, fast 13.0 %; none reaches 600 s. Fast covers the most ground (median 3,332 m) but saves the fewest (11 animals, 0 refuges protected); greedy loses most by waiting for animals. Play style moves survival far more than it moves the fire: spread per stage varies by at most 1.4 m/s across personas.

## Exit test

| Part | Result |
| --- | --- |
| The curve is written down with measurable targets per stage | **Met:** [systems.md §3.11](../../design/systems.md#311-difficulty-curve) has target ranges for the four stages (fire spread and chase, heat incl. end-of-run warning, decisions and gaps, refuge spacing, survival) plus first-minute rows, provisional until the owner approves them (decision 46a) |
| Including decision variety | **Met:** modal opening share, distinct share, normalised entropy and edit distance, with targets |
| The seed sweep reports where the build sits | **Met:** `scripts/m13-sweep.mjs` (200 seeds × 6 policies; 1,000 seeds for variety), report on localhost; 22 within, 11 above, 16 below, 11 no data. Read-only proven (run rows, world digest, bundle byte-identical) |
| CI | Green: run 53117505794 on `ea638a8` |

## Defect ledger (R2)

| # | Milestone | Finder | Stage found | Severity | Area | Escaped-to | Description | Fix commit |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 1 | M13 | code-review | code review | Major | tooling | engineer | A worker failure rejected the sweep while other workers kept writing shards; old `SUMMARY.json` and reports survived; `--summary` merged a partial shard set silently (decision 49) | `3b66583` |
| 2 | M13 | qa | QA | Major | tooling | engineer | `--workers 2.5` dropped seeds; `0` and text silently ran on one worker (decision 50) | `3b66583` |
| 3 | M13 | qa | QA | Minor | metrics | engineer | A heat death on a boundary step filed its end-of-run heat in a stage it never entered and dropped its quiet tail (decision 51) | `3b66583` |
| 4 | M13 | qa | QA | Minor | report | engineer | A multi-line error broke `report.md`'s Errors quote (decision 52) | `3b66583` |
| 5 | M13 | qa | QA | Minor | report | engineer | The HTML error banner didn't wrap a long token, scrolling the page sideways at 390 px (decision 52) | `3b66583` |
| 6 | M13 | qa | QA | Trivial | metrics | engineer | First-step arrivals stamped t = 0 while later steps used `w.steps × DT` (decision 53) | `3b66583` |
| 7 | M13 | code-review | code review | Trivial | report | engineer | `summarize`'s `reference` parameter was ignored by the report; "Autopilot verdicts" counted the baseline's `idle60` row (decision 54) | `3b66583` |

## Effort (R3)

| Item | Record |
| --- | --- |
| Dates | 2026-12-31 kickoff → 2027-01-01 closeout |
| Commits | 20 on `game/m13` from `d150aac` (4 research-only) |
| Agents | Orchestrator and Architect: Auto mode (harness-selected). Kickoff, PM, engineer, fix pass, QA and Principal Researcher: general-purpose agents (Auto). Code review: the code-review agent. Research coders `claude-opus-5.6` (principal) and `gpt-6.1-sol` (coder), adjudicator `gemini-4-neon`, all pinned (RD18) |
| Recode load | 1,315 decision units and 209 defect rows in 18 batches, six coder sessions, one adjudicator session |
| Owner time | Not measured; one report preview |

## Research closeout

| Item | Record |
| --- | --- |
| Units extracted | 55 decision units (m13#1–55, all milestone; no owner-level change: the owner-decision pool is unchanged) and 7 R2 rows (m13:r2#1–7). Re-extracted with the three extractors; 39/39 research checks pass |
| Coded | First closeout coded natively on codebook v1.5: A30 (55 units, every Part A dimension incl. v1.5 `supersedes`) and B14 (7 rows incl. `duplicate` and `defect`), both pinned coders blind. κ origin 0.97, trigger 1.00, kind 0.67, authority 1.00, level 0.90, multi 0.82, supersedes 1.00 (6 yes); B14 1.00 on every dimension. D19 (seed 20261265): 18 codes on 15 units adjudicated blind by gemini-4-neon, 10 matched coder 1 / 8 coder 2; no abstain left. Data: `research/data/*.v1.5-m13.jsonl` |
| Roadmap research work | Codebook v1.5 (decisions 17, 18; RD19, RD20): gaps 1–39 answered (`supersedes` defined, `researcher` origin, joint attributions, duplicate tie-break, B2 `tools`, B-r `defect` flag, etc.). Recode of 1,315 units in 18 batches: `supersedes` κ 0.52 → 0.78 (reliable; `yes` 366 → 245, 27.8 % → 18.6 %); Part B `duplicate` κ 0.95 and `defect` 1.00 (21 duplicates, 3 not defects: 209 → 185 defects; QA's share of finds 49.8 % → 45.4 %); owner `duplicate` re-pointed by script (93 of 209). 85 codes adjudicated blind. Process deviations (context and batch order) recorded and judged low threat. v1.6 gaps 40–54 logged ([plan](../../research/v1.5-recode-plan.md)) |
| Paper data status | Paper 1: `supersedes` now reliable (κ 0.78 recode, 1.00 on M13); analyses use v1.5 `supersedes`. Paper 2: 192 defects on v1.5 (185 + M13's 7); v1.4 tallies double-counted duplicates. Both papers' data current through M13 |

## Still weak

- **Variety is driven by the world, not the player.** The token stream is what arrives within 35 m ahead; arrivals depend on the fox's position, not its choices, so autopilot and random open identically on most seeds (both 55 % on the same modal opening). The metric can't yet tell "different choices" from "different timing", and the alphabet's *worth* and *pressed* tags are the only play-dependent part.
- **Hand-off to M17–M20: decision variety comes from world generation** (decision 46c). Openings follow what the world puts ahead of the fox: 52.2 % of 1,000 seeds share one opening (*animal → ember → stream → animal → owlet → animal*), the top five cover 90 %, distinct openings are 2.3 %, and autopilot and random open the same way on most seeds. More varied openings need the generator to vary what arrives and in what order in the first 300 s (biome mix, animal, ember and refuge placement); M13 records this and fixes nothing.
- **The 10+ stage has no data.** No autopilot run reaches 600 s (2 of 1,000 at the variety run), so every 10+ target reads "no data" and its spacing is measured only by distance band. The verdicts there wait for M17–M20 pressure changes.
- **Heat deaths give almost no warning** (decision 46b). The end-of-run view shows the median heat death has 0.3 s at or above `HEAT_WARN` (target ≥ 3 s, provisional) for every policy: the fox goes from cool to dead once the fire head reaches it. The view measures it; making the warning readable (fire-contact heat, the warning threshold, or pressure that builds heat before contact) is tuning for M17–M20 and the owner.
- **Autopilot is the reference and isn't a human.** It decides on the observation only, but it never hesitates; `idle60` and the personas bracket it, nothing more.
- **Times were taken on a shared, busy machine** (load 30–45), so sweep times are upper bounds; the outputs are byte-identical regardless.
- **Targets are provisional** until the owner approves them at the report preview (decision 46a; report shown 2027-01-01).
