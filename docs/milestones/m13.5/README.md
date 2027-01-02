# M13.5: Tune the first minutes to the curve

**Status:** ✅ Closed out 2027-01-01: the owner approved the preview of candidate `1c9696e` (the values of `212efce` plus the radiant pre-heat rule, [decision 36](decisions.md), with refuge cover, [decision 41](decisions.md); [decision 42](decisions.md)); re-pinned at `c33fe62` (CI [53259444218](https://github.com/dutta14/ember-run/actions/runs/53259444218) green); QA `9fb3bb6`, fix pass `61a1dbf` · **Branch / merge:** `game/m13.5` (from `main` 95f43c2); merge waits for the owner's explicit OK · **Record:** full, without a design spec or copy doc ([decision 1](decisions.md))

## Scope

Tune the first minute and minutes 2–5 toward the targets in [design/systems.md §3.11](../../design/systems.md#311-difficulty-curve) that M13 — Difficulty curve wrote down and measured. The changes are **tuning values only**, made through the M9.97 config registry (`src/config/rules/` and the pine biome's data). There are no new systems, sim rules, controls, visuals, HUD, audio or copy ([decision 2](decisions.md)), with one exception: [decision 36](decisions.md) adds one named sim rule, radiant pre-heat, for the heat-warning lead, and the owner may still take it out at the preview.

Targets ([decision 3](decisions.md)):
- every 0–60 s and 60–300 s row
- a heat warning that shows at least 3 s before a heat death (`warnS`)
- at most one spot fire in the first minute (`spots`)
- at least 90 % of hands-off runs alive at 60 s (`idle60`)

The 300–600 s stage is reported, not targeted ([decision 4](decisions.md)), and decision variety stays with M17–M20 ([decision 5](decisions.md)). Each candidate is measured with the M13 sweep and logged below ([decision 6](decisions.md)). See the [ROADMAP row](../../ROADMAP.md) and the [architecture](architecture.md).

**Exit test** (ROADMAP): the reference autopilot's 0–60 s and 60–300 s rows and the warning-time row read "within", or the owner accepts each named miss. At the preview, the owner confirms the first minutes feel fair and heat deaths are seen coming. No sim rule or control changed: only registry values differ from `main` (amended by decision 36: one named sim rule, the radiant pre-heat, with refuge cover, decision 41). → **met**, see [Exit test](#exit-test)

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
5. **WP-4: re-pin** in its own commit: GOLDEN, value pins, parity and scenario tests, with old → new values in R5. Done: `c33fe62` (CI 53259444218).
6. **QA ∥ code review**, then the engineer's fix pass. QA audits the E2E seeded scenarios in CI.
7. **Research closeout**: the usual units, plus Paper 4's before and after hashes ([decision 15](decisions.md)).
8. README closeout, architecture log row, ROADMAP ✅, PR, CI, then merge on the owner's OK.

**Sweep check at kickoff** ([decision 16](decisions.md)): `node scripts/m13-sweep.mjs --seeds 1-20 --out scripts/out/m13.5-probe` at 95f43c2 ran 120 runs (20 seeds × 6 policies) in 21.8 s on 7 workers, with 0 errors; the probe folder was then deleted. A full 200-seed sweep takes about 2 min (M13: 102–160 s on 7 workers).

## Iteration log

One row per candidate (seeds 1–200, all six policies; autopilot except `idle60`, which is baseline). Stage cells are 0–60 s / 60–300 s. Rows 1–10 ran on an uncommitted working tree over `5a0a80c` (docs-only on top of 95f43c2); each "Values changed" cell is that row's full diff from the row it builds on ("on N"), or from row 0. Pins were run at rows 9, 11, 22 and 23 only. Rows 12–22 tune the radiant pre-heat rule (decision 36); rows 12–21 ran on an uncommitted working tree over `49e0ab3` with the rule added. Row 23 adds refuge cover (decision 41) with no value change. 23 logged iterations in all, 11 over the cap of 12 (decision 26; the overage is [decision 38](decisions.md)). One further sweep (row 12's values, autopilot and baseline only, 24.5 s) isn't logged, since it isn't a full six-policy sweep.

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
| 11 | `212efce` | spots | `DIRECTOR.SPOT_RAMP_M` 1000 → 2000 | 6.0 ▲ / 8.4 ▲ | 0.94 ▲ / 1.02 ▲ | 67 ✓ / 35 ✓ | 1.0 ✓ | 0.00 · 0.00 ▼ | 0.0 % ✓ / 0.0 % ▼ | 5.3 ✓ / 4.4 ▼ | 10.6 ▲ / 11.3 ▲ | 253 ✓ / 250 ✓ | 100.0 % ✓ | 89.0 % ✓ | 0.3 s ▼ | 21 | 42 unit + 4 E2E held, listed in [R5](decisions.md#pinned-test-failures-r5) (decision 29) | kept: values candidate (row 22 builds on it) |
| 12 | wt `49e0ab3` | pre-heat | rule added (decision 36) on 11: `FOX.PRE_HEAT_RANGE` 14, `PRE_HEAT_GAIN` 1.2, `PRE_HEAT_CEIL` 0.95 | 6.0 ▲ / 8.4 ▲ | 0.94 ▲ / 1.02 ▲ | 67 ✓ / 35 ✓ | 1.0 ✓ | 0.03 · 0.09 ▼ | 0.0 % ✓ / 0.7 % ✓ | 5.3 ✓ / 4.3 ▼ | 10.6 ▲ / 11.3 ▲ | 253 ✓ / 250 ✓ | 100.0 % ✓ | 88.5 % ✓ | 3.4 s ✓ | 23 | not run | tried |
| 13 | wt `49e0ab3` | pre-heat | on 12: `PRE_HEAT_RANGE` 14 → 20 | 6.0 ▲ / 8.4 ▲ | 0.94 ▲ / 1.02 ▲ | 67 ✓ / 35 ✓ | 1.0 ✓ | 0.30 · 0.95 ▲ | 0.0 % ✓ / 24.6 % ▲ | 5.3 ✓ / 4.3 ▼ | 10.6 ▲ / 11.3 ▲ | 253 ✓ / 250 ✓ | 100.0 % ✓ | 88.5 % ✓ | 10.3 s ✓ | 22 | not run | tried: warning most of stage 2 |
| 14 | wt `49e0ab3` | pre-heat | on 13: `PRE_HEAT_GAIN` 1.2 → 0.8 | 6.0 ▲ / 8.4 ▲ | 0.94 ▲ / 1.02 ▲ | 67 ✓ / 35 ✓ | 1.0 ✓ | 0.25 · 0.95 ▲ | 0.0 % ✓ / 18.7 % ▲ | 5.3 ✓ / 4.3 ▼ | 10.6 ▲ / 11.3 ▲ | 253 ✓ / 250 ✓ | 100.0 % ✓ | 88.5 % ✓ | 9.3 s ✓ | 22 | not run | tried |
| 15 | wt `49e0ab3` | pre-heat | on 12: `PRE_HEAT_RANGE` 14 → 16 | 6.0 ▲ / 8.4 ▲ | 0.94 ▲ / 1.02 ▲ | 67 ✓ / 35 ✓ | 1.0 ✓ | 0.19 · 0.82 ▲ | 0.0 % ✓ / 11.8 % ▲ | 5.3 ✓ / 4.3 ▼ | 10.6 ▲ / 11.3 ▲ | 253 ✓ / 250 ✓ | 100.0 % ✓ | 88.5 % ✓ | 8.4 s ✓ | 23 | not run | tried |
| 16 | wt `49e0ab3` | pre-heat | on 12: `PRE_HEAT_RANGE` 14 → 17; `PRE_HEAT_GAIN` 1.2 → 1.6 | 6.0 ▲ / 8.4 ▲ | 0.94 ▲ / 1.02 ▲ | 67 ✓ / 35 ✓ | 1.0 ✓ | 0.26 · 0.95 ▲ | 0.0 % ✓ / 20.9 % ▲ | 5.3 ✓ / 4.3 ▼ | 10.6 ▲ / 11.3 ▲ | 253 ✓ / 250 ✓ | 100.0 % ✓ | 88.5 % ✓ | 9.8 s ✓ | 22 | not run | tried |
| 17 | wt `49e0ab3` | pre-heat | on 12: `PRE_HEAT_RANGE` 14 → 15; `PRE_HEAT_GAIN` 1.2 → 2.0 | 6.0 ▲ / 8.4 ▲ | 0.94 ▲ / 1.02 ▲ | 67 ✓ / 35 ✓ | 1.0 ✓ | 0.21 · 0.91 ▲ | 0.0 % ✓ / 15.0 % ▲ | 5.3 ✓ / 4.3 ▼ | 10.6 ▲ / 11.3 ▲ | 253 ✓ / 250 ✓ | 100.0 % ✓ | 88.5 % ✓ | 9.1 s ✓ | 22 | not run | tried |
| 18 | wt `49e0ab3` | pre-heat | on 12: `PRE_HEAT_CEIL` 0.95 → 0.85 | 6.0 ▲ / 8.4 ▲ | 0.94 ▲ / 1.02 ▲ | 67 ✓ / 35 ✓ | 1.0 ✓ | 0.03 · 0.09 ▼ | 0.0 % ✓ / 0.6 % ✓ | 5.3 ✓ / 4.3 ▼ | 10.6 ▲ / 11.3 ▲ | 253 ✓ / 250 ✓ | 100.0 % ✓ | 88.5 % ✓ | 3.7 s ✓ | 23 | not run | tried |
| 19 | wt `49e0ab3` | pre-heat | on 12: `PRE_HEAT_RANGE` 14 → 14.5; `PRE_HEAT_GAIN` 1.2 → 1.0 | 6.0 ▲ / 8.4 ▲ | 0.94 ▲ / 1.02 ▲ | 67 ✓ / 35 ✓ | 1.0 ✓ | 0.03 · 0.10 ▼ | 0.0 % ✓ / 0.6 % ✓ | 5.3 ✓ / 4.3 ▼ | 10.6 ▲ / 11.3 ▲ | 253 ✓ / 250 ✓ | 100.0 % ✓ | 88.5 % ✓ | 3.2 s ✓ | 23 | not run | tried |
| 20 | wt `49e0ab3` | pre-heat | on 18: `PRE_HEAT_GAIN` 1.2 → 1.6; `PRE_HEAT_CEIL` 0.85 → 0.8 | 6.0 ▲ / 8.4 ▲ | 0.94 ▲ / 1.02 ▲ | 67 ✓ / 35 ✓ | 1.0 ✓ | 0.07 · 0.30 ✓ | 0.0 % ✓ / 1.8 % ✓ | 5.3 ✓ / 4.3 ▼ | 10.6 ▲ / 11.3 ▲ | 253 ✓ / 250 ✓ | 100.0 % ✓ | 88.5 % ✓ | 5.5 s ✓ | 24 | not run | tried |
| 21 | wt `49e0ab3` | pre-heat | on 20: `PRE_HEAT_GAIN` 1.6 → 1.8 | 6.0 ▲ / 8.4 ▲ | 0.94 ▲ / 1.02 ▲ | 67 ✓ / 35 ✓ | 1.0 ✓ | 0.09 · 0.42 ✓ | 0.0 % ✓ / 3.1 % ▲ | 5.3 ✓ / 4.3 ▼ | 10.6 ▲ / 11.3 ▲ | 253 ✓ / 250 ✓ | 100.0 % ✓ | 88.5 % ✓ | 6.3 s ✓ | 24 | not run | tried: stage-2 `heatWarn` 3.1 % |
| 22 | `d8dec66` | pre-heat | on 20: `PRE_HEAT_GAIN` 1.6 → 1.7 | 6.0 ▲ / 8.4 ▲ | 0.94 ▲ / 1.02 ▲ | 67 ✓ / 35 ✓ | 1.0 ✓ | 0.08 · 0.36 ✓ | 0.0 % ✓ / 2.4 % ✓ | 5.3 ✓ / 4.3 ▼ | 10.6 ▲ / 11.3 ▲ | 253 ✓ / 250 ✓ | 100.0 % ✓ | 88.5 % ✓ | 5.8 s ✓ | 25 | 41 unit + 5 E2E held: row 11's set less the cruise-pace probe (decision 36b), plus `m998-rock-shelter` (decision 40); the rule moved no other unit test | kept (row 23 adds cover) |
| 23 | `1c9696e` | pre-heat cover | rule: no pre-heat in a refuge's shelter zone (decision 41) on 22; no values | 6.0 ▲ / 8.4 ▲ | 0.94 ▲ / 1.02 ▲ | 67 ✓ / 35 ✓ | 1.0 ✓ | 0.08 · 0.36 ✓ | 0.0 % ✓ / 2.4 % ✓ | 5.3 ✓ / 4.3 ▼ | 10.6 ▲ / 11.3 ▲ | 253 ✓ / 250 ✓ | 100.0 % ✓ | 88.5 % ✓ | 5.8 s ✓ | 25 | 41 unit + 4 E2E held: row 22's set less `m998-rock-shelter`, which passes unchanged again | kept: **candidate** |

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
| 12 | 100.0 % | 42 / 12 | 0.00 · 0.00 · 0.0 % | 17 | 4.0 / 6.0 | 53.0 % · 5.0 % · 0.29 · 1.05 | A > C > G > R > F | 1.0 % | 10.5 | not recorded, 7 |
| 13 | 100.0 % | 42 / 12 | 0.00 · 0.00 · 0.0 % | 17 | 4.0 / 6.0 | 53.0 % · 5.0 % · 0.29 · 1.05 | A > C > G > R > F | 1.0 % | 10.5 | not recorded, 7 |
| 14 | 100.0 % | 42 / 12 | 0.00 · 0.00 · 0.0 % | 17 | 4.0 / 6.0 | 53.0 % · 5.0 % · 0.29 · 1.05 | A > C > G > R > F | 1.0 % | 10.5 | not recorded, 7 |
| 15 | 100.0 % | 42 / 12 | 0.00 · 0.00 · 0.0 % | 17 | 4.0 / 6.0 | 53.0 % · 5.0 % · 0.29 · 1.05 | A > C > G > R > F | 1.0 % | 10.5 | not recorded, 7 |
| 16 | 100.0 % | 42 / 12 | 0.00 · 0.00 · 0.0 % | 17 | 4.0 / 6.0 | 53.0 % · 5.0 % · 0.29 · 1.05 | A > C > G > R > F | 1.0 % | 10.5 | not recorded, 7 |
| 17 | 100.0 % | 42 / 12 | 0.00 · 0.00 · 0.0 % | 17 | 4.0 / 6.0 | 53.0 % · 5.0 % · 0.29 · 1.05 | A > C > G > R > F | 1.0 % | 10.5 | not recorded, 7 |
| 18 | 100.0 % | 42 / 12 | 0.00 · 0.00 · 0.0 % | 17 | 4.0 / 6.0 | 53.0 % · 5.0 % · 0.29 · 1.05 | A > C > G > R > F | 1.0 % | 10.5 | not recorded, 7 |
| 19 | 100.0 % | 42 / 12 | 0.00 · 0.00 · 0.0 % | 17 | 4.0 / 6.0 | 53.0 % · 5.0 % · 0.29 · 1.05 | A > C > G > R > F | 1.0 % | 10.5 | not recorded, 7 |
| 20 | 100.0 % | 42 / 12 | 0.00 · 0.00 · 0.0 % | 17 | 4.0 / 6.0 | 53.0 % · 5.0 % · 0.29 · 1.05 | A > C > G > R > F | 1.0 % | 10.5 | not recorded, 7 |
| 21 | 100.0 % | 42 / 12 | 0.00 · 0.00 · 0.0 % | 17 | 4.0 / 6.0 | 53.0 % · 5.0 % · 0.29 · 1.05 | A > C > G > R > F | 1.0 % | 10.5 | not recorded, 7 |
| 22 | 100.0 % | 42 / 12 | 0.00 · 0.00 · 0.0 % | 17 | 4.0 / 6.0 | 53.0 % · 5.0 % · 0.29 · 1.05 | A > C > G > R > F | 1.0 % | 10.5 | 98.2 s (the final sweep, identical), 7 |
| 23 | 100.0 % | 42 / 12 | 0.00 · 0.00 · 0.0 % | 17 | 4.0 / 6.0 | 53.0 % · 5.0 % · 0.29 · 1.05 | A > C > G > R > F | 1.0 % | 10.5 | 146.6 s (ran over `8e21cdb`; the final sweep at `1c9696e`, 122.3 s, is identical), 7 |

## Values changed

| Key | File | Old | New | Meta range | Moves | Log # |
| --- | --- | --- | --- | --- | --- | --- |
| `refuges.STREAM_GAP_MIN` | `src/biomes/pine/gameplay.ts` | 220 | 180 | unchanged | stage-1/2 `spacing`, `perMin` | 10 (tried 8, 9) |
| `refuges.STREAM_GAP_MAX` | `src/biomes/pine/gameplay.ts` | 380 | 320 | unchanged | stage-1/2 `spacing`, `perMin` | 10 (tried 8, 9) |
| `DIRECTOR.RUBBER_BAND_BEHIND` | `src/config/rules/fire.ts` | 60 | 40 | unchanged | rubber bands (relights) at the slower wind | 2 |
| `DIRECTOR.RUBBER_BAND_GAP` | `src/config/rules/fire.ts` | 85 | 95 | unchanged | rubber bands, stage-1 `gap` | 2 |
| `DIRECTOR.SPOT_RAMP_M` | `src/config/rules/fire.ts` | 250 | 2000 | 125–500 → 125–4000 | stage-1 `spots` | 6, 11 |
| `DIRECTOR.WIND_START` | `src/config/rules/fire.ts` | 2.5 | 1.75 | unchanged | stage-1/2 `spread`, `gap`, `spots`, `idle60`, `alive300` | 2, 10 |
| `FOX.PRE_HEAT_RANGE` (new, decision 36) | `src/config/rules/fox.ts` | — | 14 m | 4–30 | `warnS`, stage-2/3 heat rows | 12–22 |
| `FOX.PRE_HEAT_GAIN` (new) | `src/config/rules/fox.ts` | — | 1.7 /s | 0–3 | `warnS`, stage-2/3 heat rows | 12–22 |
| `FOX.PRE_HEAT_CEIL` (new) | `src/config/rules/fox.ts` | — | 0.8 | 0.5–0.99 | how hot pre-heat alone gets (never lethal) | 18, 20–22 |

**The rule** (`preHeat` in `src/sim/fox.ts`, decision 36): with the wildfire head (`wildFrontX`, backburns never count) `gap` m behind the fox and `0 ≤ gap < PRE_HEAT_RANGE`, the fox gains `PRE_HEAT_GAIN × (1 − gap / PRE_HEAT_RANGE)` heat per second, a linear ramp from 0 at 14 m to 1.7/s at contact, skipped while soaked like every other heat gain, and skipped while the fox stands in the shelter zone of a refuge that hasn't failed (`inShelter` in `src/sim/refugeKinds.ts`: the same `[x0, x1)` where that refuge's animals count as sheltered, so a rock's crack mouth or a stream's or meadow's span; decision 41). It never lifts heat past `PRE_HEAT_CEIL` (0.8), so pre-heat alone can't kill: only contact does (decision 11). Cooling is untouched (−0.12/s whenever exposure is under `COOL_EXPOSURE`), so a fox that pulls out of range cools at the usual rate. `HEAT_WARN` stays 0.75 (decision 18).

## Owner preview

1. `npm run dev -- --port 5199` on this checkout (`game/m13.5` at the candidate; the running dev server picks up the new rule on reload).
2. `python3 -m http.server 8013 --directory scripts/out/m13.5` → <http://localhost:8013/report.html>, beside M13's frozen [report.html](../m13/report/report.html).

Play <http://localhost:5199/?seed=1>, then `?seed=2` … `?seed=5`, as fresh runs in that order.

What to look for, in order:
1. **Seeing the heat warning before death.** When a run ends in heat, the heat meter turned to the flame-alert state, the heartbeat and tunnel started, and there was time to act (dash, reach water, turn off the fire's line) before the end. A death with no warning, or one that felt like a flash, is a fail. *With the pre-heat, the meter should climb and turn to warning while the flames are still a body length or more behind (about 14 m out it starts), and hold there at 0.8 while the fire stays close. The autopilot's median lead is 5.8 s; hands-off, which closes fastest, gets 1.1–3.9 s on seeds 1–5.* Also check the opposite: running a few metres ahead of the fire without being caught should feel tense, not doomed (the meter holds at 0.8 and drops once you pull away).
2. **First-minute spot fires.** In the first minute, at most one fire starts ahead of the fox; the main fire reads as smoke and glow behind, not flames at the heels.
3. **Fire pace.** Minute 1: the fox pulls ahead without trying. Minutes 2–5: the fire is close enough to see and hear, a stop to bank costs ground that can be won back, and the fire doesn't seem to jump forward out of nowhere (rubber-band relights).
4. **Hands-off minute** (one seed of his choice): leave the controls for 60 s; the fox should still be alive.

What the bot saw (candidate `1c9696e`; stage-1 = first 60 s):

| Seed | Policy | End (s) | Stage-1 spot fires | Stage-1 rubber bands | `warnS` (s) |
| --- | --- | --- | --- | --- | --- |
| 1 | autopilot | 349.3 | 2 | 3 | 6.87 |
| 2 | autopilot | 545.3 | 1 | 4 | 8.43 |
| 3 | autopilot | 351.8 | 0 | 3 | 4.47 |
| 4 | autopilot | 337.9 | 1 | 4 | 3.35 |
| 5 | autopilot | 384.3 | 1 | 3 | 9.03 |
| 1 | baseline (hands-off) | 145.9 | 2 | 1 | 1.77 |
| 2 | baseline (hands-off) | 153.1 | 0 | 1 | 3.88 |
| 3 | baseline (hands-off) | 102.6 | 1 | 2 | 2.23 |
| 4 | baseline (hands-off) | 176.3 | 0 | 1 | 1.13 |
| 5 | baseline (hands-off) | 206.8 | 1 | 1 | 2.40 |

Every run above ends in heat, about 1 s earlier than at `212efce` (a fox already at 0.8 when the flames reach it dies sooner). Seed 1 autopilot sees 2 spot fires in its first minute (the median is 1.0). At `212efce` every `warnS` was 0.22–0.43 s.

**Named misses** ([table](#named-misses)): stage-1 `spread`; stage-2 `spread`; stage-1 and stage-2 `chase`; stage-1 and stage-2 `perMin`; stage-2 `gapMedian`.

**Flags:**
- Variety distinct share is exactly on its tolerance, 5.0 % (decision 35).
- `alive600` falls from 0 % to 1.0 %; stage 3 is reported, not targeted.
- Persona order at 300 s moves from A > R > C > G > F to A > C > G > R > F. Random no longer sits second, and no persona beats the autopilot. The pre-heat costs the random persona most (`alive300` 69.5 → 60.0 %): a fox that dithers near the front reaches it already hot.
- Stage 3 (reported, not targeted) runs hot with the pre-heat: `heatMean` 0.38, `heatP90` 0.80, `heatWarn` 22.0 % against 0.15–0.3, 0.45–0.7, 2–6 %. The stage-3 fire gap (median 13 m) sits inside the 14 m range.
- **Refuges cover the fox from the pre-heat** (decisions 40, 41): a fox that waits in a rock's crack as the front passes survives again (seed 6's rock: peak heat 0.51, the rock banks at 74.0 s). Without cover it died there. Try it once.
- `fireBehaviour.test.ts` "head ROS at cruise pace" now probes the calibration wind 2.5 as a literal (decision 36b), so it passes and is off the pending list.
- `WIND_START` stops at 1.75 because the scenario rules need it (decision 28).

## Evidence

**Machine and outputs:** macOS (8 cores, shared; load average about 17–27 during the final sweep), Node 22.21.0, 7 workers. Outputs are in `scripts/out/m13.5-baseline`, `scripts/out/m13.5-i1` … `m13.5-i22`, `scripts/out/m13.5-values-055fe99` (the values-only final), `scripts/out/m13.5-d8dec66` (the pre-heat without cover) and `scripts/out/m13.5` (final), all git-ignored.

**Frozen report:** [report/report.md](report/report.md) and [report.html](report/report.html), the owner-previewed sweep at `1c9696e` (decision 46: the re-pin commit's and HEAD's sweeps equal it byte for byte once the build id is normalised), beside [M13's](../m13/report/report.md) (`3b66583`). [systems.md §3.11](../../design/systems.md#311-difficulty-curve) links it.

| Check | Result |
| --- | --- |
| Baseline agrees (criterion 34) | `node scripts/m13-sweep.mjs --out scripts/out/m13.5-baseline` at `5a0a80c` (95f43c2's sim): 1,200 runs in 108.9 s on 7 workers, 0 errors, and every row matches M13's frozen report. `SUMMARY.json` sha1 `b97173c1` |
| Final sweep | `node scripts/m13-sweep.mjs --out scripts/out/m13.5` at `1c9696e` (values of `212efce` plus the pre-heat with refuge cover): 1,200 runs in 122.3 s on 7 workers, 0 errors. `SUMMARY.json` sha1 `924c43ad`, identical to row 23's in every number except the build. Against `d8dec66` (no cover, kept in `scripts/out/m13.5-d8dec66`, sha1 `25247eb4`) every targeted row, verdict, survival number and `warnS` is equal; only heat shares move, by at most 0.5 points (stage-3 `heatWarn` 22.1 → 22.0 %, the greedy and fast persona columns), because the sweep's policies seldom stop in a shelter zone as the head closes. The values-only final (`055fe99`, 118.1 s, sha1 `a34a5d4c`) is kept in `scripts/out/m13.5-values-055fe99` |

### Where the candidate sits

25 of 32 targeted rows are within (values only: 21; M13: 17). Report counts: within 29, above 12, below 8.

| Stage | Row | M13 (baseline) | Values only (`212efce`) | Candidate (`1c9696e`) |
| --- | --- | --- | --- | --- |
| 0–60 s | `spread` | 7.6 ▲ | 6.0 ▲ | 6.0 ▲ |
| 0–60 s | `chase` | 0.94 ▲ | 0.94 ▲ | 0.94 ▲ |
| 0–60 s | `gap` | 54 · 29 ✓ | 67 · 42 ✓ | 67 · 42 ✓ |
| 0–60 s | `spots` | 7.0 ▲ | 1.0 ✓ | 1.0 ✓ |
| 0–60 s | `heatMean` | 0.00 ✓ | 0.00 ✓ | 0.00 ✓ |
| 0–60 s | `heatP90` | 0.00 ✓ | 0.00 ✓ | 0.00 ✓ |
| 0–60 s | `heatWarn` | 0.0 % ✓ | 0.0 % ✓ | 0.0 % ✓ |
| 0–60 s | `firstAnimal` | 1.9 ✓ | 1.9 ✓ | 1.9 ✓ |
| 0–60 s | `firstEmber` | 8.0 ✓ | 8.0 ✓ | 8.0 ✓ |
| 0–60 s | `firstRefuge` | 12.3 ✓ | 12.3 ✓ | 12.3 ✓ |
| 0–60 s | `allThree` | 100.0 % ✓ | 100.0 % ✓ | 100.0 % ✓ |
| 0–60 s | `gapMedian` | 5.3 ✓ | 5.3 ✓ | 5.3 ✓ |
| 0–60 s | `gapP90` | 10.2 ✓ | 9.9 ✓ | 9.9 ✓ |
| 0–60 s | `gapMax` | 17.3 ✓ | 18.8 ✓ | 18.8 ✓ |
| 0–60 s | `perMin` | 10.0 ▲ | 10.6 ▲ | 10.6 ▲ |
| 0–60 s | `firstRefugeAt` | 160 ✓ | 160 ✓ | 160 ✓ |
| 0–60 s | `spacing` | 300 ▲ | 253 ✓ | 253 ✓ |
| 0–60 s | `alive60` | 100.0 % ✓ | 100.0 % ✓ | 100.0 % ✓ |
| 0–60 s | `idle60` (baseline) | 78.0 % ▼ | 100.0 % ✓ | 100.0 % ✓ |
| 60–300 s | `spread` | 9.5 ▲ | 8.4 ▲ | 8.4 ▲ |
| 60–300 s | `chase` | 1.02 ▲ | 1.02 ▲ | 1.02 ▲ |
| 60–300 s | `gap` | 23 · 12 ✓ | 35 · 12 ✓ | 35 · 12 ✓ |
| 60–300 s | `heatMean` | 0.00 ▼ | 0.00 ▼ | 0.08 ✓ |
| 60–300 s | `heatP90` | 0.00 ▼ | 0.00 ▼ | 0.36 ✓ |
| 60–300 s | `heatWarn` | 0.1 % ▼ | 0.0 % ▼ | 2.4 % ✓ |
| 60–300 s | `gapMedian` | 4.6 ▼ | 4.4 ▼ | 4.3 ▼ |
| 60–300 s | `gapP90` | 12.5 ✓ | 11.8 ✓ | 11.8 ✓ |
| 60–300 s | `gapMax` | 19.4 ✓ | 19.7 ✓ | 19.7 ✓ |
| 60–300 s | `perMin` | 10.7 ▲ | 11.3 ▲ | 11.3 ▲ |
| 60–300 s | `spacing` | 298 · 237 · 366 ✓ | 250 · 194 · 306 ✓ | 250 · 194 · 306 ✓ |
| 60–300 s | `alive300` | 46.0 % ▼ | 89.0 % ✓ | 88.5 % ✓ |
| whole run | `warnS` | 0.3 s ▼ | 0.3 s ▼ | 5.8 s ✓ |

### Named misses

| Row | Candidate vs target | Why values can't close it | Tried (log #) |
| --- | --- | --- | --- |
| Stage-1 `spread` | 6.0 vs 2.5–5.5 | At `WIND_START` 1.5 it is 5.2 ✓, but that flips the refuge and hands-off scenario rules; 1.75 is the floor (decision 28) | 1, 2, 9, 10 |
| Stage-2 `spread`, `chase` | 8.4, 1.02 vs 4.0–7.5, ≤ 1.0 | Slowing stage 2 (`WIND_PER_M`) gets 7.2 ✓, but breaks variety (distinct 4.5 %) and pushes `alive300` to 100 % (decision 35) | 3, 7 |
| Stage-1 `chase` | 0.94 vs ≤ 0.8 | Pre-accepted (decisions 12, 17): the rubber band and the `gap` target cap it | — |
| Stage-1/2 `perMin` | 10.6 / 11.3 vs 4–8 / 6–10 | Set by the ember drift. `DRIFT_EVERY` probes broke `firstEmber`, `allThree` and stage-1 `gapMedian` while barely moving `perMin`; the stream-gap change for `spacing` raised it | 8, 9, plus probes |
| Stage-2 `gapMedian` | 4.3 vs 5–10 | Moves with stream spacing (4.6 → 4.4 with closer streams); none of the fire-speed rows lifted it above 4.8. The pre-heat takes 0.1 more (the autopilot's runs end slightly sooner) | 3–10, 12 |

Closed by the pre-heat rule (decision 36): `warnS` 0.3 → 5.8 s, and stage-2 `heatMean` · `heatP90` · `heatWarn` 0.00 · 0.00 · 0.0 % ▼ → 0.08 · 0.36 · 2.4 % ✓. The hands-off lead is shorter (median 2.3 s; the target is on the autopilot).

### Guard rails

| Check | Result |
| --- | --- |
| Only registry values (criterion 38), plus decision 36's one rule | `git diff --stat 5a0a80c 212efce`: `src/config/rules/fire.ts` 4 values, `fire.meta.ts` 1 range, `src/biomes/pine/gameplay.ts` 2 values. `82e6111` adds the pre-heat: `src/sim/fox.ts` (`preHeat` and its two lines in `exposeFox`), `src/sim/worldSystems.ts` (passes `wildFrontX` to `exposeFox`), 3 new `FOX` values and their `.meta` ranges. `61e7752` adds refuge cover (decision 41): `src/sim/refugeKinds.ts` (`inShelter`), `src/sim/worldSystems.ts` (passes `inShelter(w.refuges, w.fox.x)`) and `src/sim/fox.ts` (the `sheltered` parameter). No other source changes; the other commits change tests and docs only (the closeout corrects `preHeat`'s comment, decision 44) |
| Held values | `HEAT_WARN`, `IN_FIRE_HEAT`, `IN_FIRE_BASE`, `PINE_FIRE.WIND.HEAD`, `EMIT`, `ROS_CAP`, `WIND_MAX`, `FIRST_STREAM_X`, `FIRST_RABBIT_X`, `FEEL.HEAT_ON`/`OFF` are unchanged, and their value pins pass |
| Contact lethality (decision 11) | Unchanged; `IN_FIRE_*` and the fox heat tests pass. Pre-heat alone stops at 0.8 (unit test), so no run ends without contact |
| Studio | Studio tests (shown-means-drawn included) pass in the unit suite; `npm run typecheck:studio` is clean |
| Variety (decision 20) | M13 55.0 % · 7.5 % · 0.29 · 0.86 → candidate 53.0 % · 5.0 % · 0.29 · 1.05 vs tolerance ≤ 60 % · ≥ 5.0 % · ≥ 0.24 · ≥ 0.71: within, with distinct on the edge |
| Rubber bands (decision 22) | 2 / 5 → 4 / 6 per run (ceilings 4 / 10): within |
| Scenario tests (decision 24) | `refuges.test.ts` and the `world.test.ts` rules pass unchanged at the candidate. Five single-seed fixtures moved seed (decision 31); re-pinned at `c33fe62` with every threshold kept (R5) |
| Persona order at 300 s | A 46 > R 44.5 > C 40.5 > G 15.5 > F 13 % (M13) → A 89 > C 88.5 > G 73.5 > R 69.5 > F 56 % (values only) → A 88.5 > C 87 > G 71.5 > R 60 > F 51 % (candidate). Random stays below the autopilot |
| Stage 3 (reported) | `spread` 11.7 → 10.5, `alive600` 0 → 1.0 %, `perMin` 11.7 → 11.8 ✓. Heat with the pre-heat: `heatMean` 0.38 ▲, `heatP90` 0.80 ▲, `heatWarn` 22.0 % ▲ (values only: 0.01 · 0.00 · 0.3 %, all ▼) |
| Hands-off alive at 60 s | 78 % → 100 % (median baseline end 170.8 s values only, 167.0 s candidate) |
| Determinism (criterion 51) | At `9fb3bb6`: 7 workers (270 s, shared with the 1-worker run), 1 worker (1,027 s) and a `--summary` re-merge of the 7-worker shards give byte-identical `SUMMARY.json` · `report.md` · `report.html`, sha1 `76218b13` · `6ddc15f8` · `89306f65`. The final sweep also equals row 22's `SUMMARY.json` in every number except the build; the pre-heat's determinism test passes (decision 46) |
| Re-pin sweep equals the candidate (criterion 62) | `scripts/out/m13.5` (`1c9696e`: `924c43ad` · `32d0aeef` · `4536f080`) and the `9fb3bb6` sweep differ only in the build id, which appears once in each file; normalised, both hash `d105ba70` · `f32e66d9` · `a72d1d83`. Only tests, docs and the removed fixture changed after `1c9696e` |
| Bundle (criterion 52) | `npm run build` at `95f43c2` and HEAD, gzip per chunk (node zlib): `index` 96,771 → 96,926 B (+155; raw 303,290 → 303,699, +409: the pre-heat, `inShelter` and the values); `ThreeRenderer` 310,903 → 310,906 (+3), `diagnostics` 3,695 → 3,697, `perimeter` 1,580 → 1,578, `gltf` 15,917 and `budgetProbe` 1,800 unchanged. Raw sizes of every other chunk are identical; their names move only because they import the main chunk. 6 JS chunks both sides, no new chunk. The comment fix leaves `index-Dpjw7R5E.js` byte-identical |
| tech.md (criterion 66) | Reviewed §5.3 (system list) and §5.11 (module map): the exposure system still owns fox heat and reads `wildFrontX` and `inShelter` itself, so no system, order or boundary changes; no update needed (decision 45) |

### Paper 4 hashes

`node scripts/agents/run.mjs --game ember --policy <autopilot or random> --seeds 1-10`, sha1 of the rows file:

| Build | Autopilot | Random | With the `build` field stripped |
| --- | --- | --- | --- |
| M13's record | `0d948298` | `21b26a69` | — |
| `5a0a80c` (95f43c2's sim) | `f853c6b5` | `d9b8fc9d` | `fd86365d` / `5b0d6000` |
| `212efce` (values only) | `714e21d8` | `ca0e82bb` | `4ea03d9d` / `1e4c4298` |
| `d8dec66` (pre-heat, no cover) | `07c3447d` | `f94282b3` | `a622d91f` / `4175250e` |
| `1c9696e` (candidate, pre-heat with cover) | `f9631fdd` | `3498bd8d` | `efafaa30` / `f3814f74` |

M13's recorded hashes don't reproduce (decision 27). "Stripped" is the sha1 of the rows, each without its `build` field, re-serialised compactly and joined by newlines (no trailing one).

### Tests

| Check | Result |
| --- | --- |
| Unit suite | 3,928 tests in 193 files at `61a1dbf` (QA `9fb3bb6` adds 17): 3,927 passed and one load timeout (`foxShake.proof.test.ts`, load average above 200 with the 1-worker sweep) that passes alone with `view.m999.qa.test.ts` (15/15). At `c33fe62`: 3,911 passed, 0 skipped ( the re-pin: the 41 held tests (decision 29) move to current output and `pendingRepin.fixture.ts` is gone; old → new in [R5](decisions.md#pinned-test-failures-r5)). At `1c9696e`: 3,873 passed, 38 skipped (the held set) |
| Pre-heat rule tests | `src/sim/fox.test.ts` › "radiant pre-heat (M13.5 decision 36)", 6 tests: no pre-heat at or beyond `PRE_HEAT_RANGE` or with the head ahead; a monotone ramp to the full gain at contact; capped at `PRE_HEAT_CEIL` (still at or above `HEAT_WARN`, one warning event, never lethal); cools by exactly `HEAT_COOL` per second out of range; none while soaked; deterministic. Decision 41 adds 2: a sheltered fox with the head inside the range gains no pre-heat while the same fox in the open does, and `inShelter` counts seed 6's rock mouth but not the outcrop's near end or a failed rock |
| Warning-lead unit test | `src/agents/ember/heatWarning.test.ts` (moved from `src/sim/`, decision 39): autopilot seeds 1–5 all end in heat with a median lead of at least 3.0 s (measured 6.87, 8.43, 4.47, 3.35, 9.03), and seed 2 hands-off ends in heat with at least 3.0 s (3.88). A normal test now; decision 34's expected failure is gone |
| Cruise-pace probe | `src/sim/fireBehaviour.test.ts` "keeps calibration-wind head ROS at the fox cruise pace" probes wind 2.5 as a literal (decision 36b): a test change, not a re-pin |
| Held E2E | 4 seeded scenarios that no longer happened on their seed were skipped by the same fixture until the re-pin `c33fe62` moved their seeds (criterion 55, decision 31): `m15-camera` inset 16 → 1, `m4-refuges` and `m999-exit` meadow 3 → 2, `m9982-rock-kit` pile 7 → 12; all pass in 53259444218. `m998-rock-shelter` was held for a run (decision 40) and passes unchanged again with refuge cover (decision 41) |
| Warning-lead E2E | `e2e/m135-heat-warning.spec.ts`: seed 2 hands-off (sweep death 153.1 s), at least 3 sim seconds from the warning state to run-over. A normal test now (decision 39); it checks the death in the sim (`fox.heat` ≥ 1), since the run-over heading reads the score. CI only; passes in 53243503363 |
| typecheck, typecheck:e2e, typecheck:studio, knip, build | Clean. The repo has no lint script |
| CI | [53259444218](https://github.com/dutta14/ember-run/actions/runs/53259444218) (green on c33fe62, the re-pin; all 8 E2E shards). Before that: [53246378634](https://github.com/dutta14/ember-run/actions/runs/53246378634) (green on e5c3338, the refuge-cover candidate; `m998-rock-shelter` passes unchanged), then 53243503363 (green on 2b555dd, pre-heat without cover). Earlier runs on the pre-heat: 53239069789 (the E2E predicate missed its argument; `m998-rock-shelter` ended in heat, decision 40), 53240571933 (the frame hook went in 6.7 s before the death; CI frames step the sim between evaluates), 53242306165 (the heading reads the score, not the cause). Values-only candidate: [53233588364](https://github.com/dutta14/ember-run/actions/runs/53233588364) (green on 74994d7) |

## QA

QA (`9fb3bb6`) tested the build after the re-pin and added 17 tests:
- `fox.test.ts`: the pre-heat's edges: a head behind or level with the fox, no wildfire (only a backburn burning), the `PRE_HEAT_RANGE` boundary, heat at or above `PRE_HEAT_CEIL` left alone and never overshot, soaked, step-size independence, and an escaping fox cooling below `HEAT_WARN` within 1 s. Cover in a stream, rock and meadow, none once failed, and several refuges.
- `feel.test.ts`: the pre-heat alone keeps the heat-critical latch (heartbeat and tunnel) on.
- `config/registry.test.ts`: the three `PRE_HEAT_*` keys are tunable rules, and their whole range keeps the pre-heat finite and non-lethal. `studio-api/registry.test.ts`: no rules key is shown under any animal.

QA found one minor bug: a spot fire ahead of the fox hides the main head from the pre-heat (R2 #1). The architect accepted it without a fix (decision 43). QA's three documentation findings are R2 #2–4. The code review found no significant issues.

## R2 fix pass

`61a1dbf`:
- **`preHeat` comment** (`src/sim/fox.ts`): a head level with the fox gives the full gain (decision 37); the spot-fire case is named (decisions 43, 44). Comment only: no pin moves and the main chunk is byte-identical.
- **Criterion-38 guard-rails row** now lists `61e7752`'s source changes (`refugeKinds.ts` `inShelter`, `worldSystems.ts`, `fox.ts`).
- **systems.md**: §3.6 describes the pre-heat and refuge cover; the §3.11 status note says "registry values plus one sim rule" and links the frozen report.
- **refuges.md**: §3.5.1 adds cover from the pre-heat to the shared rules; the stream gap reads 180–320 m.

The closeout then records decisions 43–47, closes the evidence gaps (criteria 51, 52, 62, 63–66), freezes the report and logs polish P23.

## Exit test

| Part | Result |
| --- | --- |
| The reference autopilot's 0–60 s and 60–300 s rows and `warnS` read "within", or the owner accepts each named miss | **Met:** 25 of 32 targeted rows within, `warnS` 5.8 s ✓; the owner accepted the [named misses](#named-misses) at the preview (decision 42) |
| At the preview the owner confirms the first minutes feel fair and heat deaths are seen coming | **Met:** *"looks good"* (2027-01-01, decision 42) after playing on :5199 and reading both reports |
| No sim rule or control changed; only registry values differ from `main` | **Met as amended:** registry values plus one named sim rule, the radiant pre-heat (decision 36), with refuge cover (decision 41), both approved at the preview; no control changed |
| CI | CI green: run 53270191912 on `5b20d1d` (build, e2e 1–8, e2e-studio, asset-plan) |

## Defect ledger (R2)

| # | Milestone | Finder | Stage found | Severity | Area | Escaped-to | Description | Fix commit |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 1 | M13.5 | qa | QA | Minor | sim | none | A spot fire ahead of the fox is the rightmost wild column, so the pre-heat gap goes negative and the main head behind adds nothing; at most 0.13 s less pre-heat in the last 6 s before a heat death over 40 + 40 seeds. Accepted, not fixed; handed to M20 (decision 43) | — (accepted, decision 43) |
| 2 | M13.5 | qa | QA | Trivial | docs | engineer | `preHeat`'s comment said a head level with the fox gives no pre-heat; the code gives the full gain there (decisions 37, 44) | `61a1dbf` |
| 3 | M13.5 | qa | QA | Minor | docs | engineer | The README guard-rails row for criterion 38 said no other source changes, missing `61e7752`'s `refugeKinds.ts`, `worldSystems.ts` and `fox.ts` changes (decision 45) | `61a1dbf` |
| 4 | M13.5 | qa | QA | Minor | docs | engineer | systems.md §3.11's status note still said M13.5 changed registry values only, and §3.6 and refuges.md didn't describe the pre-heat or refuge cover (decision 45) | `61a1dbf` |
| 5 | M13.5 | engineer | re-pin | Minor | render | none | Seed 1's first pile past the edge (1678 m) spans a ground dip and its core floats 0.14 m (`refugeGround`); logged as polish P23 for M16 (decision 47) | — (P23) |
| 6 | M13.5 | ci | CI | Minor | tests | ci: 53239069789 | The heat-warning E2E's fast-forward predicate missed its death-time argument | `cdcdbf7` |
| 7 | M13.5 | ci | CI | Major | sim | ci: 53239069789 | The pre-heat killed a fox waiting in a rock's crack (`m998-rock-shelter`, seed 6, heat death at 71.9 s): the rule ignored cover (decisions 40, 41) | `61e7752` |
| 8 | M13.5 | ci | CI | Minor | tests | ci: 53240571933 | The heat-warning E2E's frame hook went in 6.7 s before the death because CI frames step the sim between evaluates | `2a7aa2d` |
| 9 | M13.5 | ci | CI | Minor | tests | ci: 53242306165 | The heat-warning E2E read the run-over heading, which reflects the score, not the cause of death | `2b555dd` |

The four E2E seeded scenarios that moved in CI 53232158077 are stale pins, not defects (R5, decision 31).

## Effort (R3)

| Item | Record |
| --- | --- |
| Dates | 2027-01-01 kickoff → 2027-01-01 closeout |
| Commits | 29 on `game/m13.5` from `95f43c2`, this closeout included (none research-only) |
| Agents | Orchestrator and Architect: Auto mode (harness-selected). Kickoff, PM, engineer, QA and fix pass: general-purpose agents (Auto, harness-selected). Code review: the code-review agent |
| Iterations | 23 logged sweep rows (decision 38), each a 1,200-run sweep |
| Owner time | Not measured; one preview (game on :5199, reports on :4985) |

## Research closeout

| Item | Record |
| --- | --- |
| Units extracted | 48 decision units (M13.5's 47 plus M13's late decision 56) and 2 new owner-level units (the M13.5 ROADMAP row and its decision-log entry); other owner-level changes were line shifts only. 9 R2 rows. Two retired, never-coded roadmap units left out (RD17) |
| Coded | Batches A31 (50 units) and B15 (9 rows) on codebook v1.5, both pinned coders, blind. Decisions κ origin 1.00, trigger 0.79, kind 0.64, authority 0.77, level 0.80, multi 0.46, supersedes 0.91, duplicate 1.00. Defects κ found_by 0.82, escaped −0.10 (4 of 9 agree: CI ran on the branch before QA and review, v1.6 gap 55), every other dimension 1.00. D20 (seed 20261266): 41 codes on 30 units adjudicated blind by gemini-4-neon, 27 matched coder 1 and 14 coder 2; no abstain left. Data: `research/data/*.v1.5-m13.5.jsonl` |
| Roadmap research work | None for this row |
| Paper data status | Papers 1 and 2 have M13.5 closeout rows; v1.6 gaps 55–58 ([recode plan](../../research/v1.5-recode-plan.md)) |

## Still weak

- **Hand-off to M17–M20 (M20, weather and spot fires): a spot fire ahead of the fox hides the main head from the pre-heat** (decision 43). The rule reads the rightmost wild column, so a spot ahead makes the gap negative. Impact today is at most 0.13 s in the last 6 s before a heat death. M20 should make the pre-heat read the nearest wild head behind the fox when it tunes spot fires.
- **The pre-heat alone never arms a close call.** `PRE_HEAT_CEIL` 0.8 is under `CLOSE_CALL_HIGH` 0.85, so a fox that only feels the head approaching, then escapes, logs no close call. That may be right (no contact, no close call), but nobody decided it; M17–M20 tuning should.
- **Seed 1's first pile floats 0.14 m over a ground dip** (polish P23, M16). The core sits on the crack floor while the wings follow the lowest ground; M16's authored rocks refit placement.
- **The hands-off warning lead is short:** median 2.3 s against the autopilot's 5.8 s. The target is on the autopilot; a player who stops dead gets less warning.
- **Variety sits on its edge:** distinct openings 5.0 % against a floor of 5.0 % (decision 20). Any later change that narrows openings fails it.
- **Stage 3 runs hot with the pre-heat:** `heatMean` 0.38, `heatP90` 0.80 and `heatWarn` 22.0 % all read above target. The stage is reported, not targeted (decision 4), and goes to M17–M20.
- **Five named misses stay** (stage-1 and stage-2 `spread`, stage-1 `chase`, `perMin`, stage-2 `gapMedian`): values alone can't close them without breaking other rows (see [Named misses](#named-misses)).
- **Sweep times were taken on a shared, busy machine** (load average 17–27 for the final sweep, above 200 during the closeout), so they are upper bounds; the outputs are byte-identical regardless.
