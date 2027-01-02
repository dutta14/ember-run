# M13.5: Tune the first minutes to the curve

**Status:** 🚧 kickoff · **Branch / merge:** `game/m13.5` (from `main` 95f43c2); merge waits for the owner (preview and re-pin) · **Record:** full, without a design spec or copy doc ([decision 1](decisions.md))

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

One row per candidate (seeds 1–200, all policies; autopilot except `idle60`, which is baseline). Stage cells are 0–60 s / 60–300 s.

| # | Commit | Values changed | `spread` | `chase` | `gap` | `spots` | `heatMean` · `heatP90` (60–300 s) | `heatWarn` | `perMin` | `spacing` | `idle60` | `alive300` | `warnS` | Pins failing |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| M13 | `3b66583` | — (frozen report) | 7.6 / 9.5 | 0.94 / 1.02 | 54 / 23 | 7.0 | 0.00 · 0.00 | 0.0 / 0.1 % | 10.0 / 10.7 | 300 / 298 | 78 % | 46 % | 0.3 s | — |

## Evidence

*Pending.*

## Defect ledger (R2)

*Pending.*

## Effort (R3)

*Pending.*

## Research closeout

*Pending.*

## Still weak

*Pending.*
