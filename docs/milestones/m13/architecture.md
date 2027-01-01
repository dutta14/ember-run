# M13: architecture

[← M13](README.md) · How the difficulty curve is measured: read-only samplers on M9.95's Ember Run env, a seeded sweep, and a report the owner previews. No game code changes.

## 1. Where it starts

| Place | What it holds |
| --- | --- |
| `src/agents/ember/env.ts` | `EmberEnv`: owns a private `World`, steps it, drains `w.drainEvents()` each step, builds the contract v1 run row (`heatMax`, steps above `FOX.HEAT_WARN`). `createEnv(maxSteps)`; default `EMBER_MAX_STEPS` 18,000 (5 min). Extras outside the row: `refugeOutcomes()`, `rockClearCanopy()` |
| `src/agents/ember/policies.ts` | `autopilot()` and `random()`, `Policy<EmberObs, Input>`; observation only, window `OBS_WINDOW` (`src/agents/observation.ts`: 18 m behind, 35 m ahead) |
| `src/agents/index.ts`, `scripts/agents/bundle.mjs`, `scripts/agents/run.mjs` | The agents bundle entry, its Node bundling, and M9.95's batch runner (Paper 4's rows) |
| `scripts/m998-bank-rates.mjs` | Precedent for a Node sweep: own bundle step, `worker_threads` shards |
| `scripts/m49-seed-check.check.ts` | The hands-off seed check (vitest; `NO_INPUT`, 400 s cap) |
| `src/sim/burnKind.ts:21` | `wildFrontX(fire)`: rightmost wild-burning column, or −Infinity |
| `src/sim/fire.ts`, `src/sim/director.ts` | `FIRE.ROS_CAP` 14 m/s; `updatePressure` (wind per metre, dryness, spot ramp over 250 m: all distance-driven); rubber band (gap > 85 m ignites 60 m behind the fox, 2 s cooldown, `director.rubberBands`); drift spawns every 6–10 s, 25–45 m ahead |
| `src/sim/terrain.ts`, `src/sim/refugeRegistry.ts` | Terrain refuges `stream` and `rock` (a rock replaces a stream slot), generated lazily per seed by `ensure(x)`, independent of play; pine gap 220–380 m, first stream at 180 m. `w.refuges` iterates in `x0` order: `r.def.{id, kind, x0, x1, shelter}`, `r.state`, `r.count`. `meadow` refuges are created by backburns at runtime |
| `src/sim/embers.ts` | `w.embers.drifts` (`{id, x, y, landed, bornT}`), `w.embers.carried`; `EMBER.LIFE` 14 s; pickup on touch |
| `src/sim/followers.ts`, `src/sim/species.ts`, `src/sim/owlets.ts` | `w.followers.rabbits` (`kind`, `state`, `x`); `canJoin(followers, kind)`; `MAX_LINE` 6; owlets spawn behind the fox from 250 m every 45–75 s (`owletCalling` event with `behind`); `SPECIES.owlet.load.speed` 0.07 per carried owlet |
| `w.fox` | `x`, `heat` (0..1, death at ≥ 1) |
| `docs/design/systems.md` §3.11 | The placeholder the PM fills with targets |

## 2. Modules and data flow

```
scripts/m13-sweep.mjs ── bundles src/agents ──▶ worker_threads (seed shards)
   per seed, per policy:
     createEnv(54000) + onStep(world, events) ──▶ difficulty samplers (pure)
                                                   ├─ stage.ts     stage of t, survival
                                                   ├─ fire.ts      wild head, spread / chase speed, jumps
                                                   ├─ heat.ts      mean, p90, share ≥ HEAT_WARN
                                                   ├─ decisions.ts arrivals, gaps, variety sequence
                                                   └─ spacing.ts   terrain refuge gaps
     ──▶ one per-seed record (JSON, no clock)
   shard files scripts/out/m13/shard-<i>.json
--summary ──▶ SUMMARY.json, report.md, report.html (targets from §3.11 beside measured values)
```

- **Home:** `src/agents/ember/difficulty/` ([decision 3](decisions.md)): `definitions.ts` (the one measurement-definitions object, [decision 5](decisions.md)), the samplers, and `sweep.ts` (runs one seed with one policy and returns the record). Exported from `src/agents/index.ts` for the bundle. Nothing outside `src/agents` imports it, so the player bundle doesn't change.
- **The observer** ([decision 4](decisions.md)): `EmberEnv` calls an optional `onStep(world, events)` after each step with the events it drained. Samplers read; they never call world methods that mutate. The row, `CONTRACT_VERSION` and `scripts/agents/run.mjs` output are unchanged.
- **Policies:** `autopilot` (reference), `random`, the hands-off baseline (`() => ({})`), and R4's personas as named variants of `autopilot` ([decision 16](decisions.md)), each a named policy so `scripts/agents/run.mjs` can also run them for Paper 4.
- **Determinism:** the samplers are pure functions of world state; records are keyed by seed and policy, merged in seed order, rounded to fixed decimals. Running the sweep twice gives byte-identical `SUMMARY.json`.

## 3. Metric definitions

All stage metrics are over the runs alive in that stage. Stages: `[0, 60)`, `[60, 300)`, `[300, 600)`, `[600, cap]` seconds ([decision 9](decisions.md)). A stage with fewer than 20 entrants prints n only.

| Metric | Definition |
| --- | --- |
| Survival | Share of runs alive at 60, 300 and 600 s; entrants per stage; end cause (heat, cap, other) |
| Distance at stage entry | `w.fox.x` at the stage's start, median / p10 / p90 ([decision 10](decisions.md)) |
| Fire spread speed (m/s) | Per whole second, Δ = change in `wildFrontX(fire)`. Seconds with Δ > `FIRE.ROS_CAP` × 1 s, or with a `spotFire` event or a rubber-band increment, are **jumps** and excluded. Mean of the remaining Δ |
| Fire chase speed (m/s) | Net change in `wildFrontX` over the stage ÷ time in stage |
| Jumps | Count per stage of rubber-band ignitions (`director.rubberBands` increments) and spot fires (`spotFire` events) |
| Fire gap (m) | `w.fox.x − wildFrontX(fire)`, median and p10 per stage |
| Heat | `w.fox.heat` per step: mean, p90, share of steps ≥ `FOX.HEAT_WARN` (0.75) |
| Refuge spacing (m) | For consecutive terrain refuges (`stream`, `rock`; meadows excluded) along the trail: `next.def.x0 − prev.def.x1`. Per stage (the stage in which the reference fox reached `prev`) and per 500 m distance band, over every refuge generated up to the furthest distance any run reached. Worldgen is play-independent, so spacing is the same for every policy on a seed |
| Decision arrival | [Decision 12](decisions.md): an entity's first step within `OBS_WINDOW.AHEAD` ahead of `w.fox.x`, once per id; owlets at `owletCalling`; ember drifts only if the mouth is empty and an idle terrain refuge has `ref.def.x0 − drift.x ≤ EMBER.LIFE × fox run speed` |
| Time between decisions (s) | Gaps between consecutive arrivals in the stage: median, p90, longest; arrivals per minute |
| Variety | [Decision 13](decisions.md): first-300 s sequences of `type[+attributes]`; over first-6 prefixes: modal share, distinct share, entropy normalised by `log2(min(N, k^6))`, mean pairwise edit distance |

The PM spec can refine thresholds (k for "worth", the fox run speed used in the ember filter); every threshold lives in `definitions.ts`.

## 4. The report

`report.md` and `report.html` carry the same tables: survival, then one table per metric with a column per stage, the §3.11 target, and where the build sits (within, above, below). Policies side by side: autopilot first, then the baseline, random and personas. The HTML is a static page in `scripts/out/m13/`, served on localhost for the owner's preview like the `scripts/out` index pages. The PM spec carries a short layout note; no design spec ([decision 19](decisions.md)).

## 5. Guards and pins

- GOLDEN, the world digest, sim, terrain and value pins don't move.
- `src/agents/layering.guard.test.ts` holds (imports only `agents/`, `kernel/`, `sim/`, `config/`).
- `src/config/ratchet.guard.test.ts` (`PINNED` 0): ALLOW entries for `definitions.ts` and any persona constants, reason "measurement definition, not game tuning" / "bot policy (agents, not players)". `src/config/inline.guard.test.ts`: EXEMPT for `definitions.ts`; new files otherwise ≤ 3 literals.
- Bundle: player bundle delta reported (expected 0 B).

## 6. Conflicts found at kickoff (R8)

| # | Roadmap or brief | Codebase reality | Resolution |
| --- | --- | --- | --- |
| 1 | 15-min cap "so the 10+ stage exists" | No autopilot run reaches 600 s on d150aac (all heat deaths; median 295 s, max 476 s) | Report the empty stage ([decision 9](decisions.md)); owner question 1 |
| 2 | Decision types "stream" and "refuge" | Every terrain refuge is a stream or a rock; meadows are player-made | Types stream, rock, animal, owlet, ember ([decision 12](decisions.md)) |
| 3 | Stages by time | Pressure scales with distance; the rubber band ties the fire to the fox | Distance at stage entry reported ([decision 10](decisions.md)) |
| 4 | "Fire head" | `world.frontX` includes backburns | `wildFrontX` ([decision 11](decisions.md)) |
| 5 | ROADMAP: origin recode for "the 5 abstained units" | 9 origin abstains, plus 10 other abstained codes | Recode all 19 ([decision 18](decisions.md)) |
| 6 | Brief: seeds "from D19" | Design D19 is the named world; the X/Y seed is the per-closeout RD18 sequence (M9.99 used 20261246) | Start at 20261247 ([decision 18](decisions.md)) |
| 7 | Brief omits personas | M9.95 decision 2 and R4 moved the cautious, greedy and fast personas to M13 | Accepted as autopilot variants ([decision 16](decisions.md)); owner question 2 |
| 8 | Light record plus a PM spec | The light template allows one extra file | Deviation recorded ([decision 1](decisions.md)) |

## 7. Research requests and prerequisites

| Request | Status at M13 |
| --- | --- |
| R1–R3, R5, R8 | Ongoing per milestone; R8 is §6 above |
| R4 headless harness | Built in M9.95. Its personas land here ([decision 16](decisions.md)); Paper 4's analysis gate is M13 and it reads the sweep's records |
| R6 playtest protocol | M15.5; not here |
| R7 fidelity record | M16; not here |

**Prerequisite:** codebook v1.5 committed before any v1.5 coding ([decision 17](decisions.md)). It's not ready: the gap list (1–39) is in `docs/research/full-pass.md`; the codebook is at v1.4.

## 8. Work packages

| WP | Lane | What |
| --- | --- | --- |
| PM | Game | `pm-spec.md`: numbered criteria, the §3.11 target table draft with rationale, report layout note |
| WP-1 | Game | `definitions.ts`, the `EmberEnv` observer, guard entries; proof that the row and digest are unchanged |
| WP-2 | Game | Samplers (stage, fire, heat, decisions, spacing, variety), unit-tested on hand-built worlds and fixed seeds |
| WP-3 | Game | Personas; `scripts/m13-sweep.mjs` with shards and `--summary`; report; the 1,000-seed variety run; §3.11 measured column |
| WP-4 | Owner | Preview of the report on localhost; approves or edits the targets |
| WP-5 | Game | QA ∥ code review; engineer fix pass |
| RA | Research | Codebook v1.5 (all 39 gaps), own commit |
| RB | Research | Recode: supersedes (1,285 units), 19 abstained codes; adjudication from seed 20261247 |
| RC | Research | M13 closeout units on v1.5; Paper 4 analysis from the sweep records |
| Close | Orchestrator | README closeout, architecture log row, ROADMAP ✅, PR, CI, merge on the owner's OK |
