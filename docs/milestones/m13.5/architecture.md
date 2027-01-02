# M13.5: architecture

[← M13.5](README.md) · The levers, what each one moves, and what stays out of bounds. Values are at `main` 95f43c2.

## Shape

No new code path. Every candidate is a change of values in the M9.97 registry, measured with `scripts/m13-sweep.mjs`. Dependencies don't change, nothing is added to the player's import graph, and the studio is unaffected: it shows only look and actor modules (`CHARACTER_MODULES`, `src/studio-api/registry.ts`), never `src/config/rules/`. A value outside its `.meta.ts` range needs the range widened in the same commit, or the registry guard fails.

## Where the build sits (M13 frozen report, autopilot, seeds 1–200)

| Row | 0–60 s | 60–300 s |
| --- | --- | --- |
| `spread` (m/s) | 7.6 vs 2.5–5.5 ▲ | 9.5 vs 4.0–7.5 ▲ |
| `chase` | 0.94 vs 0.40–0.80 ▲ | 1.02 vs 0.85–1.00 ▲ |
| `gap` median · p10 (m) | 54 · 29 ✓ | 23 · 12 ✓ |
| `spots` | 7.0 vs ≤ 1 ▲ | |
| `heatMean` · `heatP90` | 0.00 · 0.00 ✓ | 0.00 · 0.00 vs 0.08–0.20 · 0.30–0.55 ▼ |
| `heatWarn` | 0.0 % ✓ | 0.1 % vs 0.5–3 % ▼ |
| `gapMedian` (s) | 5.3 ✓ | 4.6 vs 5–10 ▼ |
| `perMin` | 10.0 vs 4–8 ▲ | 10.7 vs 6–10 ▲ |
| `spacing` (m) | 300 vs 150–260 ▲ | 298 ✓ |
| `idle60` (baseline) · `alive300` | 78 % vs ≥ 90 % ▼ | 46 % vs 75–95 % ▼ |
| `warnS` (all stages) | 0.3 s vs ≥ 3 s ▼ | |

The reference fox reaches stage 2 at about 636 m (about 10.3 m/s from x = 20), so the fire's distance-driven pressure is what stage 2 sees.

## Levers

In bounds unless marked. "Metric" is the row it should move most.

| Key | Value | File | Metric it moves | Risk |
| --- | --- | --- | --- | --- |
| `DIRECTOR.WIND_START` | 2.5 | `src/config/rules/fire.ts` | `spread`, `chase` (both stages); `spots` (spot chance scales with wind / 2.5) | Primary lever. The pine head table gives ROS ≈ 8.55 m/s at wind 2.5, 3.35 at 1, 2.5 at 0.75. Slower fire means more rubber-band relights, which the player may read as the fire "teleporting" |
| `DIRECTOR.WIND_PER_M` | 0.5 / 500 m | same | stage-2 `spread`, `chase`; stage 3 follows | Meta marks it computed (`tunable: false`); changing it needs the meta flag revisited |
| `DIRECTOR.WIND_MAX` | 6 | same | late stages only | Reported, not targeted (decision 4) |
| `DIRECTOR.DRYNESS_PER_M` · `DRYNESS_MIN` | 1 / 4000 · 0.4 | same | `spread`, ignition; `spots` landing | Dryness also changes how backburns take; check backburn rows in the persona table |
| `DIRECTOR.SPOT_RAMP_M` | 250 | same | `spots` (spotScale = min(1, d / 250) · (1 + d / 1500)) | A longer ramp delays spots into stage 2, which raises stage-2 `perMin` |
| `DIRECTOR.SPOT_ESCALATION_PER_M` | 1 / 1500 | same | stage-2 spots, `perMin` | — |
| `DIRECTOR.RUBBER_BAND_GAP` · `BEHIND` · `IDLE` · `COOLDOWN` | 85 · 60 · 6 · 2 | same | `gap`, `chase` | One constant for every distance: raising the gap for stage 1 also raises stage 2's (target 20–50 m). See decision 12 |
| `DIRECTOR.REIGNITE_AFTER` · `AHEAD` | 3 · 20 | same | `spots`, early `gap` | — |
| `FIRE.SPOT_MIN` · `SPOT_MAX` · `SPOT_BEHIND_FOX` | 15 · 45 · 12 | same | how far spots throw; `spots` counts | Shorter throws land behind the head and stop counting as threat; a smaller `BEHIND_FOX` would land spots on the fox |
| `FIRE.ROS_CAP` | 14 | same | late `spread` | Guard: must stay below `MAX_SPEED − 1.5`. Not a stage-1/2 lever |
| `WEATHER.FROM_M` | 350 | same | stage-2 `spread` and heat | Weather starts inside the first minute (at 350 m); moving it later calms stage 2's opening |
| `PINE_FIRE.SPOT_RATE` | 0.09 | `src/biomes/pine/fire.ts` | `spots` | Biome data; `pine.parity.test.ts` pins it |
| `PINE_FIRE.EXPOSURE_LEAN` | 0.35 | same | radiant heat ahead of the head → `heatMean`, `heatP90`, `warnS` | Biome data; more lean also heats the fox at streams (refuge outcomes) |
| `PINE_FIRE.EMIT` | 5.2 | same | ember count, visual density | Drives emitted particles: visible. Out of bounds unless the owner OKs it |
| `PINE_FIRE.WIND.HEAD` table | see file | same | `spread` | **Out of bounds:** the table is a calibration (`fireBehaviour.test.ts`). Use `WIND_START` instead |
| `FOX.HEAT_GAIN` | 0.32 | `src/config/rules/fox.ts` | `heatMean`, `heatP90`, `heatWarn`, `warnS` | Too high and exposure alone kills before contact, moving deaths into the first minute (`idle60`) |
| `FOX.HEAT_RADIUS` | 6 | same | pre-contact heat, so `warnS` | Exposure falls off as 1 / (1 + d²), so a wider window adds little; try after `HEAT_GAIN` |
| `FOX.HEAT_COOL` · `COOL_EXPOSURE` | 0.12 · 0.12 | same | heat holding between scares; `heatMean`, `heatWarn` | Slower cooling makes heat stack across refuges; the stage-3 rows follow |
| `FOX.IN_FIRE_HEAT` | 0.45 | same | contact lethality, `warnS` | Held (decision 11) |
| `FOX.IN_FIRE_BASE.WILD` · `BACKBURN` | 0.4 · 0 | same | contact lethality, `warnS` | Held (decision 11; M4.9 Track F; `fox.test.ts:74`) |
| `FOX.HEAT_WARN` | 0.75 | same | `warnS`, `heatWarn` by definition | Held (decision 10): lowering it games the metric; it also drives the HUD icon (`Hud.tsx`), the `heatWarning` event, and `FEEL.HEAT_ON` / `HEAT_OFF` (0.75 / 0.7) for the heartbeat and tunnel |
| `EMBER.DRIFT_EVERY_MIN` · `MAX` | 6 · 10 s | `src/config/rules/fox.ts` | `perMin`, `gapMedian` | Changes the decision sequence: variety is reported (decision 5) |
| `WORLD.START_FIRE_FROM` · `TO` | −20 · −5 | `src/config/rules/world.ts` | start gap (about 25 m), early `gap`, `idle60` | World layout: `terrainParity.test.ts` and GOLDEN move |
| `TERRAIN.START_STAND_TO` | 0 | same | `spots` (a dense stand behind the start makes the opening a crown fire) | World layout; visible (fewer trees behind the start). In bounds as a value, flagged at the preview |
| `TERRAIN.FIRST_STREAM_X` · `FIRST_RABBIT_X` | 180 · 70 | same | `firstRefugeAt`, `firstAnimal` (both within) | Don't move: those rows already pass |
| pine `STREAM_GAP_MIN` · `MAX` | 220 · 380 | `src/biomes/pine/gameplay.ts` | `spacing` (median about 300; stage 1 wants 150–260, stage 2 220–320) | One uniform gap serves both stages; a 180–320 gap (median about 250) fits both. Moves variety and `perMin` |
| pine `RABBIT_GAP_MIN` · `MAX` | 120 · 200 | same | `perMin`, `gapMedian` | Variety moves; reported |

**Order of work (WP-2).** Fire speed first (`WIND_START`, then `WIND_PER_M`, `WEATHER.FROM_M`), since it moves every other row. Then spots (`SPOT_RATE`, `SPOT_RAMP_M`, `START_STAND_TO`), then the heat warning (`HEAT_GAIN`, `EXPOSURE_LEAN`, `HEAT_COOL`), then `perMin` and `spacing`. One family per iteration, so each README row can say which value moved which number.

## The heat warning

`warnS` is 0.3 s because heat goes from about 0 to 1 almost only through contact: `heat += (exposure · HEAT_GAIN + inFlames · IN_FIRE_HEAT + inFire) · dt` (`src/sim/fox.ts`), and contact adds about 0.85/s or more, so 0.75 → 1 takes about 0.3 s. For the warning to show 3 s before death, heat has to be at or above 0.75 for 3 s first, which only radiant exposure can do without touching contact lethality.

| Lever | In bounds? | Effect |
| --- | --- | --- |
| Radiant heat before contact (`HEAT_GAIN`, `EXPOSURE_LEAN`, `HEAT_RADIUS`, `HEAT_COOL`, `COOL_EXPOSURE`) | **Yes**, chosen (decision 11) | Heat rises while the head closes in, so a fox that is being caught crosses 0.75 before the flames reach it. Risk: too much radiant heat kills without contact, or keeps heat high at every stream |
| Contact heat (`IN_FIRE_HEAT`, `IN_FIRE_BASE.WILD`) | Held | Slower contact stretches the warning only by letting the fox live in the flames, which M4.9 ruled out |
| `HEAT_WARN` threshold | Held, owner's call (decision 10) | Moves the metric, not the fox |

If no value set gets `warnS` to 3 s without a stop-in-front fox surviving or `idle60` falling, the row is a named miss and the fix is a rule change (below) for a later milestone.

## Out-of-scope rule changes

Named so the README's "Still weak" can hand them on, not built here:

- A rubber band whose trigger gap depends on distance or stage (would let stage-1 `chase` pass; decision 12).
- A different exposure falloff than 1 / (1 + d²), or a separate radiant pre-heat term in `src/sim/fox.ts`.
- Any change to how spots pick a landing cell, or a first-minute spot ban coded in the director.
- Per-stage wind curves that aren't a start value plus a per-metre slope.

## Pins that tuning moves

Expected to fail during WP-2, listed in the README, and re-pinned in one commit after the owner's approval (decision 8):

- GOLDEN in `src/sim/world.test.ts` (seeds 1, 7, 42 to 340 m: steps, RNG, `frontX`).
- `src/config/valuePins.test.ts`: one FNV hash per key changed.
- `src/biomes/pine.parity.test.ts` if pine values change.
- `src/render/three/renderParity.test.ts` if the fire or world it draws changes.
- `src/sim/terrainParity.test.ts` if world layout values change.
- Scenario tests with thresholds, for example `src/sim/refuges.test.ts` ("fails when the wildfire reaches a stream with no backburn", "usually fails without a backburn" ≥ 70 % of 12 seeds, "banks with one" ≥ 80 %). A failing scenario is a finding first: if a tuned fire no longer reaches an undefended stream, that is a gameplay change the owner sees at the preview, not just a number to re-pin.
- `fox.test.ts:74` and `fireBehaviour.test.ts` only if a held value moves (it shouldn't).
- `scripts/m49-seed-check` stays frozen as M13 decided; its hands-off numbers are reported as moved.
- E2E seeded scenarios (`e2e/*.spec.ts` with heat or fire timing) run in CI only; QA audits them there.

Not moved: `src/agents/ember/difficulty/recorder.test.ts` compares a run with and without an observer, not against a stored digest.
