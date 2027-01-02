# M13.5: Tune the first minutes to the curve

**Status:** 🚧 WP-3, owner preview of candidate `212efce` · **Branch / merge:** `game/m13.5` (from `main` 95f43c2); merge waits for the owner (preview and re-pin) · **Record:** full, without a design spec or copy doc ([decision 1](decisions.md))

## Scope

Tune the first minute and minutes 2–5 toward the targets in [design/systems.md §3.11](../../design/systems.md#311-difficulty-curve) that M13 — Difficulty curve wrote down and measured. The changes are **tuning values only**, made through the M9.97 config registry (`src/config/rules/` and the pine biome's data). There are no new systems, sim rules, controls, visuals, HUD, audio or copy ([decision 2](decisions.md)).

Targets ([decision 3](decisions.md)):
- every 0–60 s and 60–300 s row
- a heat warning that shows at least 3 s before a heat death (`warnS`)
- at most one spot fire in the first minute (`spots`)
- at least 90 % of hands-off runs alive at 60 s (`idle60`)

The 300–600 s stage is reported, not targeted ([decision 4](decisions.md)), and decision variety stays with M17–M20 ([decision 5](decisions.md)). Each candidate is measured with the M13 sweep and logged below ([decision 6](decisions.md)). See the [ROADMAP row](../../ROADMAP.md) and the [architecture](architecture.md).

**Exit test** (ROADMAP): the reference autopilot's 0–60 s and 60–300 s rows and the warning-time row read "within", or the owner accepts each named miss. At the preview, the owner confirms the first minutes feel fair and heat deaths are seen coming. No sim rule or control changed: only registry values differ from `main`. → *pending*

## Kickoff checks

| # | Conflict or question (R8) | Resolution |
| --- | --- | --- |
| 1 | §3.11 and M13 decision 14 give tuning to M17–M20; the owner pulls stages 1–2 forward | M13.5 tunes only stages 1–2 plus three named rows. Later stages and variety stay with M17–M20 ([decisions 3–5](decisions.md)). §3.11 gets a one-line status note |
| 2 | Stage-1 `chase` ≤ 0.8 over ~616 m needs a gap of ~150 m by 60 s. The rubber band (one constant, 85 m) and the stage-1 `gap` target (30–80 m) both cap it | Expected named miss; keep the target ([decision 12](decisions.md)). Owner question 1 |
| 3 | `warnS` is measured from `FOX.HEAT_WARN`, so lowering the threshold passes the row without changing the fox | Hold at 0.75 ([decision 10](decisions.md)). Owner question 2 |
| 4 | A longer warning conflicts with M4.9 Track F (standing in flames kills in ~1–1.5 s) if it comes from slower contact heat | Radiant build-up only; contact lethality held ([decision 11](decisions.md)) |
| 5 | The record rule asks for full (the player feels it; GOLDEN re-pins), but nothing visual or written changes | Full, without a design spec or copy doc ([decision 1](decisions.md)). Owner question 3 |
| 6 | `spacing` and `perMin` are set by world generation, which also sets variety (M17–M20) | In bounds only for those stage-1/2 rows, with variety reported ([decision 5](decisions.md)) |
| 7 | Paper 4's data is per build; the M9.95 run-row hashes will move | Record before and after ([decision 15](decisions.md)) |
| 8 | M13's docs are frozen | Not edited. Its "Still weak" hand-offs stay as written; this README records what M13.5 takes on |

- **Polish items that fit here:** none (no POLISH_ROADMAP item names M13.5).
- **Should it stay?** n/a: tuning only, no new system.
- **Research prerequisites:** none beyond the usual closeout.

**Research requests** ([docs/research/instrumentation.md](../../research/instrumentation.md)):

| Request | Here? | How |
| --- | --- | --- |
| R1 decisions table | Yes | [decisions.md](decisions.md), every decision with options, raised by, kind |
| R2 defect ledger | Yes | [below](#defect-ledger-r2) |
| R3 effort | Yes | [below](#effort-r3) |
| R4 agent harness | Already exists | The M13 sweep and its personas are the measuring tool; nothing new |
| R5 pinned-test failures | Yes | Expected re-pins listed in [architecture.md](architecture.md#pins-that-tuning-moves); logged in [decisions.md](decisions.md) R5 |
| R6 | Not due | M15.5 |
| R7 | Not due | M16 |
| R8 kickoff conflicts | Yes | The table above |

## Plan

1. **WP-1: lever audit and baseline.** Confirm the [levers table](architecture.md#levers) against the code. Run the default sweep at `main` 95f43c2 into `scripts/out/m13.5-baseline` and check it reads the same numbers as M13's [frozen report](../m13/report/report.md) ([decision 7](decisions.md)). Record the M9.95 run-row hashes.
2. **PM spec** (`pm-spec.md`): numbered criteria for each targeted row, the named-miss rule, and what the owner checks at the preview.
3. **WP-2: iterate.** Work one lever family per iteration, in the order from the architecture: fire speed, spots, heat warning, then `perMin` and `spacing`. Each candidate runs the 200-seed sweep and adds one row to the iteration log below. Pins that fail are listed, not edited ([decision 8](decisions.md)).
4. **WP-3: owner preview.** Run `npm run dev -- --port 5199` in this checkout, and show the candidate's report (`scripts/out/m13.5`) beside M13's ([decision 9](decisions.md)). The owner approves the values, accepts or rejects each named miss, and may edit targets ([decision 13](decisions.md)).
5. **WP-4: re-pin** in its own commit: GOLDEN, value pins, parity and scenario tests, with old → new values in R5.
6. **QA ∥ code review**, then the engineer's fix pass. QA audits the E2E seeded scenarios in CI.
7. **Research closeout**: the usual units, plus Paper 4's before and after hashes ([decision 15](decisions.md)).
8. README closeout, architecture log row, ROADMAP ✅, PR, CI, then merge on the owner's OK.

**Sweep check at kickoff** ([decision 16](decisions.md)): `node scripts/m13-sweep.mjs --seeds 1-20 --out scripts/out/m13.5-probe` at 95f43c2 ran 120 runs (20 seeds × 6 policies) in 21.8 s on 7 workers, with 0 errors; the probe folder was then deleted. A full 200-seed sweep takes about 2 min (M13: 102–160 s on 7 workers).

## Iteration log

One row per candidate (seeds 1–200, all six policies; autopilot except `idle60`, which is baseline). Stage cells are 0–60 s / 60–300 s. Rows 1–10 ran on an uncommitted working tree over `5a0a80c` (docs-only on top of 95f43c2); each "Values changed" cell is that row's full diff from the row it builds on ("on N"), or from row 0. Pins were run at rows 9 and 11 only. Eleven logged iterations of the twelve allowed (decision 26).

| # | Commit | Family | Values changed | `spread` | `chase` | `gap` | `spots` | `heatMean` · `heatP90` (60–300 s) | `heatWarn` | `gapMedian` | `perMin` | `spacing` | `idle60` | `alive300` | `warnS` | Within (of 32) | Pins failing | Kept |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| M13 | `3b66583` | — | — (frozen report) | 7.6 ▲ / 9.5 ▲ | 0.94 ▲ / 1.02 ▲ | 54 ✓ / 23 ✓ | 7.0 ▲ | 0.00 · 0.00 ▼ | 0.0 % ✓ / 0.1 % ▼ | 5.3 ✓ / 4.6 ▼ | 10.0 ▲ / 10.7 ▲ | 300 ▲ / 298 ✓ | 78 % ▼ | 46 % ▼ | 0.3 s ▼ | 17 | — | — |
| 0 | `5a0a80c` | — | — (baseline, same sim as 95f43c2) | 7.6 ▲ / 9.5 ▲ | 0.94 ▲ / 1.02 ▲ | 54 ✓ / 23 ✓ | 7.0 ▲ | 0.00 · 0.00 ▼ | 0.0 % ✓ / 0.1 % ▼ | 5.3 ✓ / 4.6 ▼ | 10.0 ▲ / 10.7 ▲ | 300 ▲ / 298 ✓ | 78.0 % ▼ | 46.0 % ▼ | 0.3 s ▼ | 17 | — | — |
| 1 | wt `5a0a80c` | fire speed | `DIRECTOR.WIND_START` 2.5 → 1.5 | 5.3 ✓ / 8.6 ▲ | 0.93 ▲ / 1.02 ▲ | 73 ✓ / 39 ✓ | 4.0 ▲ | 0.00 · 0.00 ▼ | 0.0 % ✓ / 0.0 % ▼ | 5.3 ✓ / 4.6 ▼ | 10.1 ▲ / 10.6 ▲ | 300 ▲ / 298 ✓ | 100.0 % ✓ | 94.5 % ✓ | 0.3 s ▼ | 20 | not run | superseded by 2 (broke rubber bands: stage 1 6 > 4) |
| 2 | wt `5a0a80c` | fire speed | `DIRECTOR.WIND_START` 2.5 → 1.5; `DIRECTOR.RUBBER_BAND_BEHIND` 60 → 40; `DIRECTOR.RUBBER_BAND_GAP` 85 → 95 | 5.2 ✓ / 8.5 ▲ | 0.94 ▲ / 1.02 ▲ | 65 ✓ / 34 ✓ | 4.0 ▲ | 0.00 · 0.00 ▼ | 0.0 % ✓ / 0.0 % ▼ | 5.4 ✓ / 4.7 ▼ | 10.0 ▲ / 10.6 ▲ | 300 ▲ / 299 ✓ | 100.0 % ✓ | 95.0 % ✓ | 0.3 s ▼ | 20 | not run | kept |
| 3 | wt `5a0a80c` | fire speed | `DIRECTOR.WIND_PER_M` 0.5/500 → 0.5/1000 | 4.7 ✓ / 7.2 ✓ | 0.92 ▲ / 1.02 ▲ | 67 ✓ / 47 ✓ | 3.5 ▲ | 0.00 · 0.00 ▼ | 0.0 % ✓ / 0.0 % ▼ | 5.3 ✓ / 4.8 ▼ | 10.1 ▲ / 10.2 ▲ | 300 ▲ / 298 ✓ | 100.0 % ✓ | 100.0 % ▲ | 0.3 s ▼ | 20 | not run | reverted (broke variety: distinct 4.5 %, entropy 0.21; `alive300` 100 %) |
| 4 | wt `5a0a80c` | spots | on 3: `DIRECTOR.SPOT_RAMP_M` 250 → 1000 (meta 125–500 → 125–4000) | 4.8 ✓ / 7.2 ✓ | 0.93 ▲ / 1.02 ▲ | 68 ✓ / 47 ✓ | 1.0 ✓ | 0.00 · 0.00 ▼ | 0.0 % ✓ / 0.0 % ▼ | 5.3 ✓ / 4.8 ▼ | 10.1 ▲ / 10.3 ▲ | 300 ▲ / 299 ✓ | 100.0 % ✓ | 100.0 % ▲ | 0.3 s ▼ | 21 | not run | reverted (built on 3) |
| 5 | wt `5a0a80c` | heat warning | on 4: `FOX.HEAT_GAIN` 0.32 → 0.64; `FOX.HEAT_COOL` 0.12 → 0.06; `FOX.COOL_EXPOSURE` 0.12 → 0.06 | 4.8 ✓ / 7.2 ✓ | 0.93 ▲ / 1.02 ▲ | 68 ✓ / 47 ✓ | 1.0 ✓ | 0.00 · 0.00 ▼ | 0.0 % ✓ / 0.0 % ▼ | 5.3 ✓ / 4.8 ▼ | 10.1 ▲ / 10.3 ▲ | 300 ▲ / 299 ✓ | 100.0 % ✓ | 100.0 % ▲ | 0.2 s ▼ | 21 | not run | reverted (`warnS` 0.3 → 0.2 s; built on 3) |
| 6 | wt `5a0a80c` | spots | on 2: `DIRECTOR.SPOT_RAMP_M` 250 → 1000 (meta 125–500 → 125–4000) | 5.2 ✓ / 8.5 ▲ | 0.94 ▲ / 1.02 ▲ | 66 ✓ / 32 ✓ | 1.0 ✓ | 0.00 · 0.00 ▼ | 0.0 % ✓ / 0.0 % ▼ | 5.3 ✓ / 4.6 ▼ | 10.1 ▲ / 10.7 ▲ | 300 ▲ / 299 ✓ | 100.0 % ✓ | 97.0 % ▲ | 0.3 s ▼ | 20 | not run | kept (trades `alive300` 97 % ▲) |
| 7 | wt `5a0a80c` | fire speed | on 6: `DIRECTOR.WIND_PER_M` 0.5/500 → 0.5/900 | 4.9 ✓ / 7.3 ✓ | 0.93 ▲ / 1.02 ▲ | 67 ✓ / 45 ✓ | 1.0 ✓ | 0.00 · 0.00 ▼ | 0.0 % ✓ / 0.0 % ▼ | 5.3 ✓ / 4.8 ▼ | 10.0 ▲ / 10.3 ▲ | 300 ▲ / 299 ✓ | 100.0 % ✓ | 100.0 % ▲ | 0.3 s ▼ | 21 | not run | reverted (broke variety: distinct 4.5 %, entropy 0.23) |
| 8 | wt `5a0a80c` | perMin · spacing | on 6: pine `STREAM_GAP_MIN`/`MAX` 220/380 → 180/320; pine `RABBIT_GAP_MIN`/`MAX` 120/200 → 160/260 | 5.2 ✓ / 8.2 ▲ | 0.94 ▲ / 1.02 ▲ | 66 ✓ / 35 ✓ | 1.0 ✓ | 0.00 · 0.00 ▼ | 0.0 % ✓ / 0.0 % ▼ | 5.3 ✓ / 4.6 ▼ | 9.6 ▲ / 10.3 ▲ | 255 ✓ / 248 ✓ | 100.0 % ✓ | 97.0 % ▲ | 0.3 s ▼ | 20 | not run | reverted (broke a hold row: stage-2 `gapMax` 25.2 ▲) |
| 9 | wt `5a0a80c` | perMin · spacing | on 6: pine `STREAM_GAP_MIN`/`MAX` 220/380 → 180/320 | 5.2 ✓ / 8.1 ▲ | 0.94 ▲ / 1.02 ▲ | 66 ✓ / 35 ✓ | 1.0 ✓ | 0.00 · 0.00 ▼ | 0.0 % ✓ / 0.0 % ▼ | 5.3 ✓ / 4.4 ▼ | 10.6 ▲ / 11.2 ▲ | 253 ✓ / 250 ✓ | 100.0 % ✓ | 94.0 % ✓ | 0.3 s ▼ | 22 | `refuges.test` (undefended fails 8/12), `world.test` ×2 (stopped fox, hands-off fox), plus the value and digest pins | reverted (broke scenario rules, decisions 24, 28) |
| 10 | wt `5a0a80c` | fire speed | on 9: `DIRECTOR.WIND_START` 1.5 → 1.75 | 6.0 ▲ / 8.4 ▲ | 0.94 ▲ / 1.02 ▲ | 66 ✓ / 30 ✓ | 2.0 ▲ | 0.00 · 0.00 ▼ | 0.0 % ✓ / 0.0 % ▼ | 5.3 ✓ / 4.4 ▼ | 10.6 ▲ / 11.3 ▲ | 253 ✓ / 250 ✓ | 100.0 % ✓ | 93.0 % ✓ | 0.3 s ▼ | 20 | not run | kept (`spots` 2.0 ▲ fixed next) |
| 11 | `212efce` | spots | `DIRECTOR.SPOT_RAMP_M` 1000 → 2000 | 6.0 ▲ / 8.4 ▲ | 0.94 ▲ / 1.02 ▲ | 67 ✓ / 35 ✓ | 1.0 ✓ | 0.00 · 0.00 ▼ | 0.0 % ✓ / 0.0 % ▼ | 5.3 ✓ / 4.4 ▼ | 10.6 ▲ / 11.3 ▲ | 253 ✓ / 250 ✓ | 100.0 % ✓ | 89.0 % ✓ | 0.3 s ▼ | 21 | 42 unit + 4 E2E held, listed in [R5](decisions.md#pinned-test-failures-r5) (decision 29) | kept: **candidate** |

**Guard rails** (tolerances: variety modal ≤ 60 %, distinct ≥ 5.0 %, entropy ≥ 0.24, edit ≥ 0.71, decision 20; rubber bands ≤ 4 / 10, decision 22):

| # | `alive60` | `gap` p10 (s1 / s2) | stage-1 `heatMean` · `heatP90` · `heatWarn` | Hold rows within (of 17) | Rubber bands (s1 / s2) | Variety modal · distinct · entropy · edit | Persona order at 300 s | `alive600` | Stage-3 `spread` | Sweep time, workers |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 0 | 100.0 % | 29 / 12 | 0.00 · 0.00 · 0.0 % | 17 | 2.0 / 5.0 | 55.0 % · 7.5 % · 0.29 · 0.86 | A > R > C > G > F | 0.0 % | 11.7 | 108.9 s, 7 |
| 1 | 100.0 % | 51 / 12 | 0.00 · 0.00 · 0.0 % | 17 | 6.0 / 9.0 | 58.0 % · 5.0 % · 0.23 · 0.79 | A > C > G > R > F | 0.5 % | 10.8 | 114.6 s, 7 |
| 2 | 100.0 % | 42 / 12 | 0.00 · 0.00 · 0.0 % | 17 | 4.0 / 6.0 | 57.5 % · 5.0 % · 0.24 · 0.86 | A > C > G > R > F | 0.5 % | 10.9 | 116.6 s, 7 |
| 3 | 100.0 % | 43 / 15 | 0.00 · 0.00 · 0.0 % | 17 | 4.0 / 9.0 | 60.5 % · 4.5 % · 0.21 · 0.71 | A > F > G > R > C | 76.0 % | 9.6 | 207.4 s, 7 |
| 4 | 100.0 % | 43 / 16 | 0.00 · 0.00 · 0.0 % | 17 | 4.0 / 9.0 | 60.5 % · 4.5 % · 0.21 · 0.73 | A > G > F > R > C | 72.0 % | 9.5 | 202.6 s, 7 |
| 5 | 100.0 % | 43 / 16 | 0.00 · 0.00 · 0.0 % | 17 | 4.0 / 9.0 | 60.5 % · 4.5 % · 0.21 · 0.73 | A > G > F > R > C | 70.0 % | 9.5 | 197.8 s, 7 |
| 6 | 100.0 % | 43 / 12 | 0.00 · 0.00 · 0.0 % | 17 | 4.0 / 6.0 | 59.5 % · 5.0 % · 0.24 · 0.82 | A > C > G > R > F | 1.5 % | 10.9 | not recorded, 7 |
| 7 | 100.0 % | 43 / 15 | 0.00 · 0.00 · 0.0 % | 17 | 4.0 / 9.0 | 57.0 % · 4.5 % · 0.23 · 0.81 | A > G > F > R > C | 59.5 % | 9.9 | not recorded, 7 |
| 8 | 100.0 % | 43 / 12 | 0.00 · 0.00 · 0.0 % | 16 | 4.0 / 7.0 | 18.5 % · 11.5 % · 0.51 · 1.89 | A > C > G > F > R | 1.0 % | 10.5 | not recorded, 7 |
| 9 | 100.0 % | 43 / 12 | 0.00 · 0.00 · 0.0 % | 17 | 4.0 / 7.0 | 50.5 % · 5.5 % · 0.30 · 1.04 | A > C > G > R > F | 1.0 % | 10.5 | not recorded, 7 |
| 10 | 100.0 % | 42 / 12 | 0.00 · 0.00 · 0.0 % | 17 | 4.0 / 5.0 | 50.5 % · 5.0 % · 0.30 · 1.07 | A > C > G > R > F | 1.0 % | 10.5 | not recorded, 7 |
| 11 | 100.0 % | 42 / 12 | 0.00 · 0.00 · 0.0 % | 17 | 4.0 / 6.0 | 53.0 % · 5.0 % · 0.29 · 1.05 | A > C > G > R > F | 1.0 % | 10.5 | not recorded, 7 |

## Values changed

| Key | File | Old | New | Meta range | Moves | Log # |
| --- | --- | --- | --- | --- | --- | --- |
| `refuges.STREAM_GAP_MIN` | `src/biomes/pine/gameplay.ts` | 220 | 180 | unchanged | stage-1/2 `spacing`, `perMin` | 10 (tried 8, 9) |
| `refuges.STREAM_GAP_MAX` | `src/biomes/pine/gameplay.ts` | 380 | 320 | unchanged | stage-1/2 `spacing`, `perMin` | 10 (tried 8, 9) |
| `DIRECTOR.RUBBER_BAND_BEHIND` | `src/config/rules/fire.ts` | 60 | 40 | unchanged | rubber bands (relights) at the slower wind | 2 |
| `DIRECTOR.RUBBER_BAND_GAP` | `src/config/rules/fire.ts` | 85 | 95 | unchanged | rubber bands, stage-1 `gap` | 2 |
| `DIRECTOR.SPOT_RAMP_M` | `src/config/rules/fire.ts` | 250 | 2000 | 125–500 → 125–4000 | stage-1 `spots` | 6, 11 |
| `DIRECTOR.WIND_START` | `src/config/rules/fire.ts` | 2.5 | 1.75 | unchanged | stage-1/2 `spread`, `gap`, `spots`, `idle60`, `alive300` | 2, 10 |

## Owner preview

1. `npm run dev -- --port 5199` on this checkout (`game/m13.5` at the candidate).
2. `python3 -m http.server 8013 --directory scripts/out/m13.5` → <http://localhost:8013/report.html>, beside M13's frozen [report.html](../m13/report/report.html).

Play <http://localhost:5199/?seed=1>, then `?seed=2` … `?seed=5`, as fresh runs in that order.

What to look for, in order:
1. **Seeing the heat warning before death.** When a run ends in heat, the heat meter turned to the flame-alert state, the heartbeat and tunnel started, and there was time to act (dash, reach water, turn off the fire's line) before the end. A death with no warning, or one that felt like a flash, is a fail. *Expect a fail here: the lead is still about 0.3 s (named miss).*
2. **First-minute spot fires.** In the first minute, at most one fire starts ahead of the fox; the main fire reads as smoke and glow behind, not flames at the heels.
3. **Fire pace.** Minute 1: the fox pulls ahead without trying. Minutes 2–5: the fire is close enough to see and hear, a stop to bank costs ground that can be won back, and the fire doesn't seem to jump forward out of nowhere (rubber-band relights).
4. **Hands-off minute** (one seed of his choice): leave the controls for 60 s; the fox should still be alive.

What the bot saw (candidate `212efce`; stage-1 = first 60 s):

| Seed | Policy | End (s) | Stage-1 spot fires | Stage-1 rubber bands | `warnS` (s) |
| --- | --- | --- | --- | --- | --- |
| 1 | autopilot | 350.3 | 2 | 3 | 0.25 |
| 2 | autopilot | 546.3 | 1 | 4 | 0.32 |
| 3 | autopilot | 353.1 | 0 | 3 | 0.43 |
| 4 | autopilot | 338.9 | 1 | 4 | 0.32 |
| 5 | autopilot | 385.3 | 1 | 3 | 0.32 |
| 1 | baseline (hands-off) | 146.8 | 2 | 1 | 0.32 |
| 2 | baseline (hands-off) | 154.9 | 0 | 1 | 0.33 |
| 3 | baseline (hands-off) | 103.5 | 1 | 2 | 0.22 |
| 4 | baseline (hands-off) | 177.2 | 0 | 1 | 0.30 |
| 5 | baseline (hands-off) | 207.8 | 1 | 1 | 0.32 |

Every run above ends in heat. Seed 1 autopilot sees 2 spot fires in its first minute (the median is 1.0).

**Named misses** ([table](#named-misses)): `warnS`; stage-2 `heatMean`, `heatP90`, `heatWarn`; stage-1 `spread`; stage-2 `spread`; stage-1 and stage-2 `chase`; stage-1 and stage-2 `perMin`; stage-2 `gapMedian`.

**Flags:**
- Variety distinct share is exactly on its tolerance, 5.0 % (decision 35).
- `alive600` falls from 0 % to 1.0 %; stage 3 is reported, not targeted.
- Persona order at 300 s moves from A > R > C > G > F to A > C > G > R > F. Random no longer sits second, and no persona beats the autopilot.
- `fireBehaviour.test.ts` "head ROS at cruise pace" is coupled to `WIND_START`. It needs an owner call (decision 30).
- `WIND_START` stops at 1.75 because the scenario rules need it (decision 28).

## Evidence

**Machine and outputs:** macOS (8 cores, shared; load average about 17–27 during the final sweep), Node 22.21.0, 7 workers. Outputs are in `scripts/out/m13.5-baseline`, `scripts/out/m13.5-i1` … `m13.5-i11` and `scripts/out/m13.5` (final), all git-ignored.

**Frozen report:** pending. After the re-pin, `report/report.md` and `report.html` come from the sweep at the re-pin commit (decision 25), beside [M13's](../m13/report/report.md) (`3b66583`).

| Check | Result |
| --- | --- |
| Baseline agrees (criterion 34) | `node scripts/m13-sweep.mjs --out scripts/out/m13.5-baseline` at `5a0a80c` (95f43c2's sim): 1,200 runs in 108.9 s on 7 workers, 0 errors, and every row matches M13's frozen report. `SUMMARY.json` sha1 `b97173c1` |
| Final sweep | `node scripts/m13-sweep.mjs --out scripts/out/m13.5` at `055fe99` (values of `212efce`): 1,200 runs in 118.1 s on 7 workers. `SUMMARY.json` sha1 `a34a5d4c`, identical to row 11's in every number except the build |

### Where the candidate sits

21 of 32 targeted rows are within (M13: 17). Report counts: within 25, above 9, below 15.

| Stage | Row | M13 (baseline) | Candidate |
| --- | --- | --- | --- |
| 0–60 s | `spread` | 7.6 ▲ | 6.0 ▲ |
| 0–60 s | `chase` | 0.94 ▲ | 0.94 ▲ |
| 0–60 s | `gap` | 54 · 29 ✓ | 67 · 42 ✓ |
| 0–60 s | `spots` | 7.0 ▲ | 1.0 ✓ |
| 0–60 s | `heatMean` | 0.00 ✓ | 0.00 ✓ |
| 0–60 s | `heatP90` | 0.00 ✓ | 0.00 ✓ |
| 0–60 s | `heatWarn` | 0.0 % ✓ | 0.0 % ✓ |
| 0–60 s | `firstAnimal` | 1.9 ✓ | 1.9 ✓ |
| 0–60 s | `firstEmber` | 8.0 ✓ | 8.0 ✓ |
| 0–60 s | `firstRefuge` | 12.3 ✓ | 12.3 ✓ |
| 0–60 s | `allThree` | 100.0 % ✓ | 100.0 % ✓ |
| 0–60 s | `gapMedian` | 5.3 ✓ | 5.3 ✓ |
| 0–60 s | `gapP90` | 10.2 ✓ | 9.9 ✓ |
| 0–60 s | `gapMax` | 17.3 ✓ | 18.8 ✓ |
| 0–60 s | `perMin` | 10.0 ▲ | 10.6 ▲ |
| 0–60 s | `firstRefugeAt` | 160 ✓ | 160 ✓ |
| 0–60 s | `spacing` | 300 ▲ | 253 ✓ |
| 0–60 s | `alive60` | 100.0 % ✓ | 100.0 % ✓ |
| 0–60 s | `idle60` (baseline) | 78.0 % ▼ | 100.0 % ✓ |
| 60–300 s | `spread` | 9.5 ▲ | 8.4 ▲ |
| 60–300 s | `chase` | 1.02 ▲ | 1.02 ▲ |
| 60–300 s | `gap` | 23 · 12 ✓ | 35 · 12 ✓ |
| 60–300 s | `heatMean` | 0.00 ▼ | 0.00 ▼ |
| 60–300 s | `heatP90` | 0.00 ▼ | 0.00 ▼ |
| 60–300 s | `heatWarn` | 0.1 % ▼ | 0.0 % ▼ |
| 60–300 s | `gapMedian` | 4.6 ▼ | 4.4 ▼ |
| 60–300 s | `gapP90` | 12.5 ✓ | 11.8 ✓ |
| 60–300 s | `gapMax` | 19.4 ✓ | 19.7 ✓ |
| 60–300 s | `perMin` | 10.7 ▲ | 11.3 ▲ |
| 60–300 s | `spacing` | 298 · 237 · 366 ✓ | 250 · 194 · 306 ✓ |
| 60–300 s | `alive300` | 46.0 % ▼ | 89.0 % ✓ |
| whole run | `warnS` | 0.3 s ▼ | 0.3 s ▼ |

### Named misses

| Row | Candidate vs target | Why values can't close it | Tried (log #) |
| --- | --- | --- | --- |
| `warnS` | 0.3 s vs ≥ 3 s | Exposure falls off as 1/(1+d²) and passes the warning level only about 1 s before contact. Contact is held lethal (decision 11) and `HEAT_WARN` is held (decision 10). The fix is a rule change, a radiant pre-heat term (decision 33) | 5, plus probes |
| Stage-2 `heatMean` · `heatP90` · `heatWarn` | 0.00 · 0.00 · 0.0 % vs above 0 | Same cause: there's no radiant heat at a survivable gap | 5, plus probes |
| Stage-1 `spread` | 6.0 vs 2.5–5.5 | At `WIND_START` 1.5 it is 5.2 ✓, but that flips the refuge and hands-off scenario rules; 1.75 is the floor (decision 28) | 1, 2, 9, 10 |
| Stage-2 `spread`, `chase` | 8.4, 1.02 vs 4.0–7.5, ≤ 1.0 | Slowing stage 2 (`WIND_PER_M`) gets 7.2 ✓, but breaks variety (distinct 4.5 %) and pushes `alive300` to 100 % (decision 35) | 3, 7 |
| Stage-1 `chase` | 0.94 vs ≤ 0.8 | Pre-accepted (decisions 12, 17): the rubber band and the `gap` target cap it | — |
| Stage-1/2 `perMin` | 10.6 / 11.3 vs 4–8 / 6–10 | Set by the ember drift. `DRIFT_EVERY` probes broke `firstEmber`, `allThree` and stage-1 `gapMedian` while barely moving `perMin`; the stream-gap change for `spacing` raised it | 8, 9, plus probes |
| Stage-2 `gapMedian` | 4.4 vs 5–10 | Moves with stream spacing (4.6 → 4.4 with closer streams); none of the fire-speed rows lifted it above 4.8 | 3–10 |

### Guard rails

| Check | Result |
| --- | --- |
| Only registry values (criterion 38) | `git diff --stat 5a0a80c 212efce`: `src/config/rules/fire.ts` 4 values, `fire.meta.ts` 1 range, `src/biomes/pine/gameplay.ts` 2 values. No other source changes. Later commits change tests and docs only |
| Held values | `HEAT_WARN`, `IN_FIRE_HEAT`, `IN_FIRE_BASE`, `PINE_FIRE.WIND.HEAD`, `EMIT`, `ROS_CAP`, `WIND_MAX`, `FIRST_STREAM_X`, `FIRST_RABBIT_X`, `FEEL.HEAT_ON`/`OFF` are unchanged, and their value pins pass |
| Contact lethality (decision 11) | Unchanged; `IN_FIRE_*` and the fox heat tests pass |
| Studio | Studio tests (shown-means-drawn included) pass in the unit suite; `npm run typecheck:studio` is clean |
| Variety (decision 20) | M13 55.0 % · 7.5 % · 0.29 · 0.86 → candidate 53.0 % · 5.0 % · 0.29 · 1.05 vs tolerance ≤ 60 % · ≥ 5.0 % · ≥ 0.24 · ≥ 0.71: within, with distinct on the edge |
| Rubber bands (decision 22) | 2 / 5 → 4 / 6 per run (ceilings 4 / 10): within |
| Scenario tests (decision 24) | `refuges.test.ts` and the `world.test.ts` rules pass unchanged at the candidate. Five single-seed fixtures moved seed and are held (decision 31) |
| Persona order at 300 s | A 46 > R 44.5 > C 40.5 > G 15.5 > F 13 % (M13) → A 89 > C 88.5 > G 73.5 > R 69.5 > F 56 %. Random stays below the autopilot |
| Stage 3 (reported) | `spread` 11.7 → 10.5, `alive600` 0 → 1.0 %, `perMin` 11.7 ✓ |
| Hands-off alive at 60 s | 78 % → 100 % (median baseline end 170.8 s) |
| Determinism | The final sweep equals row 11's `SUMMARY.json` in every number except the build |
| Bundle | 7 numbers changed and no code; not measured separately |

### Paper 4 hashes

`node scripts/agents/run.mjs --game ember --policy <autopilot or random> --seeds 1-10`, sha1 of the rows file:

| Build | Autopilot | Random | With the `build` field stripped |
| --- | --- | --- | --- |
| M13's record | `0d948298` | `21b26a69` | — |
| `5a0a80c` (95f43c2's sim) | `f853c6b5` | `d9b8fc9d` | `fd86365d` / `5b0d6000` |
| `212efce` (candidate) | `714e21d8` | `ca0e82bb` | `4ea03d9d` / `1e4c4298` |

M13's recorded hashes don't reproduce (decision 27).

### Tests

| Check | Result |
| --- | --- |
| Unit suite | 3,867 passed, 1 expected failure, 39 skipped (the held set); 197 files, 2 of them wholly held. The other 3 held tests still run in renderParity with the moved phases filtered out, making 42 in all (decision 29) |
| New unit test | `src/sim/heatWarning.test.ts`: seed 1 hands-off ends in heat, and the ≥ 3.0 s lead is an `it.fails` expected failure (decision 34) |
| Held E2E | 4 seeded scenarios that no longer happen on their seed (`m15-camera` inset, `m4-refuges` and `m999-exit` seed-3 meadow, `m9982-rock-kit` seed-7 pile) are skipped by the same fixture, to move seed at the re-pin (criterion 55, decision 31) |
| New E2E | `e2e/m135-heat-warning.spec.ts`: seed 1 hands-off, at least 2.5 sim seconds from the warning state to run-over, as a `test.fail()` expected failure (decision 34). CI only |
| typecheck, typecheck:e2e, typecheck:studio, knip, build | Clean. The repo has no lint script |
| CI | [53233588364](https://github.com/dutta14/ember-run/actions/runs/53233588364) (green on 74994d7) |

## Defect ledger (R2)

*Pending.*

## Effort (R3)

*Pending.*

## Research closeout

*Pending.*

## Still weak

*Pending.*
