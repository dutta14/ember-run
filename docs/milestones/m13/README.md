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

| Check | Result |
| --- | --- |

## Defect ledger (R2)

| # | Milestone | Finder | Stage found | Severity | Area | Escaped-to | Description | Fix commit |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |

## Effort (R3)

| Item | Record |
| --- | --- |
| Dates | 2026-12-31 kickoff → |

## Research closeout

| Item | Record |
| --- | --- |

## Still weak
