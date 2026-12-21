# M4.9 decisions

M4.9 has two parts: automatic ember pickup (owner request), and a physics realism audit and pass (see `physics-audit.md`).

## Ember pickup (owner: "picking up the ember should be automatic instead of E. Only releasing the ember should be E")

| # | Decision | Why |
|---|---|---|
| E-1 | **Pickup is automatic** in `stepEmbers` whenever the fox carries nothing and `emberSource()` finds one: a drift it touches, or flames within `EMBER.PICKUP_RADIUS`. E only drops. | Owner request. Both sources become automatic, because E no longer picks up at all. |
| E-2 | **Re-pickup lockout:** `EMBER.REPICK_LOCK` = 1.5 s after a successful drop. | A drop lights the cell under the fox, which is "flames within reach". Without the lockout the fox would re-grab its own backburn on the next step, and a toast would fire on every drop. 1.5 s at run speed carries the fox well past the 2.5 m reach. |
| E-3 | **The drift reach is a vertical column:** `DRIFT_REACH_ABOVE` 1.2 m and `DRIFT_REACH_BELOW` 3 m around the fox's mouth (it used to be ±1.2 m). | Owner: "if the fox jumps or crosses the ember". A tap jump peaks at about 1.35 m, so a fox jumping over a landed drift used to miss it. |
| E-4 | **E with nothing carried** still emits `noEmber`, at most once every 2 s, with new copy: "No ember yet. Run through one to carry it." | It tells the player how pickup works now, instead of failing silently. |
| E-5 | **`emberInReach` removed** from Snapshot, the HUD store, the hint context and the touch button state. The `grabEmber` hint, its copy, and the touch button's "available" ring and CSS are deleted. | Nothing can be "in reach but not taken" any more, so these were dead code. |
| E-6 | **Copy:** the keyboard controls read "E drop ember". The touch button label is "Drop". The touch backburn hint is "Tap Drop…". The drift hint is "Glowing ember ahead. Run through it to carry it." | The controls describe the only thing the key now does. |
| E-7 | `World.grantEmber` (autopilot/debug) uses `EMBER.LIFE` instead of a literal 14. | Removes a duplicated tuning value next to the change. |
| E-8 | **Accepted side effect:** with flames within 2.5 m, an ember that expires is re-taken straight away, so two toasts fire ("Your ember went out", then "Ember in mouth"). | This only happens in the danger zone right at the fire. It will be revisited with the physics pass if it reads as noisy. |

**Determinism:** the change is to sim rules. Seeds that pass a drift or the fire now carry an ember without pressing E. No golden test needed updating (the full Vitest run passes). The E2E spec `m1-core` was updated to rely on auto-pickup; it was not run, per the owner rule.

## Movement (Track M)

Audit items #3 (water drag) and #7 (small tweaks), plus the owner's mid-milestone change: *"the fox needs to be a bit faster in general, it's a fox after all."* The owner's speed targets override the audit's speed rows.

| # | Decision | Value | Why |
|---|---|---|---|
| M-1 | **Faster fox (owner).** Cruise `FOX.RUN_SPEED` 7.5 → 8.5 m/s. `PUSH` stays +2, so held push is 10.5. `MOVE.DASH_BOOST` stays 5, so the dash peaks at 13.5. | 8.5 / 10.5 / 13.5 m/s | Owner request. 8.5 m/s is still a fast lope, and the 13.5 dash sits inside a real fox's 12.5–14 m/s sprint. |
| M-2 | **`FOX.ACCEL` 10 → 11.3**, scaled with cruise. | 95% of cruise in 0.71 s (was 0.71 s) | Owner: the time to cruise should feel the same. |
| M-3 | **`MOVE.MAX_SPEED` stays 16** (the audit asked for 14). | 16 | Guard rail 2: max-gust fire ROS must be < `MAX_SPEED` − 1.5. Track F caps ROS at 14, and 14 < 14.5 holds at 16 but fails at 14 (12.5). Owner confirmed 16 is fixed. `MOVE_M2` is unchanged (Infinity). |
| M-4 | **Track F coordination:** Track F raises the base-wind (2.5) head-fire ROS to match the new cruise of 8.5, so the chase tension is unchanged. | ROS ≈ 8.5 at wind 2.5 | Without it, the faster fox pulls away and the director rubber-bands the fire. This is why `wildfire.test.ts` "banks within SAFETY_VALVE… (seed 3)" currently fails with Track M alone: it was checked against HEAD fire, and it fails only when `RUN_SPEED` is 8.5. It passes again with a mocked faster fire (`WIND_BIAS` 0.42 or 0.5), so it should go green once Track F lands. Guard rail 1 (7.5 ± 0.5) becomes 8.5 ± 0.5. |
| M-5 | **`FOLLOWER.MAX_SPEED` 14 → 16** (= `MOVE.MAX_SPEED`). | 16 m/s | Scaled about proportionally with the fox (14 × 8.5/7.5 ≈ 15.9). Followers replay breadcrumbs with a time delay, so they must be able to match the fox's top speed, or lines stretch after downhill dashes. Species have no separate land speeds. Carried owlets ride the fox, so they need no change. |
| M-6 | **Water drag on the fox** through a `MEDIA` rules table in `fox.ts` (`land` / `water` rows: speed, accel, jump, drag). `moveFox` reads `foxInWater` once per step. New keys: `FOX.WATER_SPEED_MULT` 0.45, `WATER_ACCEL_MULT` 0.6, `WATER_JUMP_MULT` 0.7, and `WATER_DRAG` 20 m/s². | Wading 3.8 m/s (0.45 × 8.5) | Audit §2.4. `WATER_DRAG` is a fourth key, added because the M3 coast decel (4 m/s²) let a running entry slide through a 5 m stream at nearly full speed. Now the splash checks a running entry to wading speed within about 0.35 s. The multiplier applies to every target (run, push, dash, walk back). Braking in water uses `max(BRAKE, WATER_DRAG)`, because water helps you stop. The fox is never dragged while it leaps over water. |
| M-7 | **Followers wade per species:** `SPECIES[k].water` (rabbit 0.4, deer 0.55, owlet 0.4), read through `waterSpeedMult(kind, wading)`. `wadingAt(terrain, x, y)` is shared with `foxInWater`. There are no species branches. | Caps 6.4 / 8.8 / 6.4 m/s in water | Audit §5. The cap only bites when an animal is catching up, because the crumbs already slow with the wading fox. |
| M-8 | **Stream refuges still work.** There is no bank wall in `moveFox`: a grounded fox steps up onto the bank. So exiting a stream needs no jump, and the weaker water launch (press apex 0.66 m, full hold about 1.2 m) is feel only. Stream commits need only `grounded && inWater`. | — | Checked against 40 seeds of autopilot `stay`/`runOn`: no deaths within 30 m of the target stream, before or after. The time to leave a sheltering stream went from 1.3 to 1.5 s (`stay`) and from 1.8 to 1.6 s (`runOn`, less overshoot). The mean distance is within ±2%. Autopilot leaps of non-target streams (dash + hold) never landed in water across 40 seeds × 90 s (98 leaps). Measured at 7.5 cruise, before M-1. |
| M-9 | **`FOX.BRAKE` 16 → 12.** | Stop from cruise in 0.71 s / 3.0 m (was 0.48 s / 1.7 m at 7.5) | Audit §2.1: about 1.2 g, a slight skid of weight. "catches a fox that stops" still passes. |
| M-10 | **`FOX.JUMP_HOLD_MAX` 0.25 → 0.15** (the audit said 0.2). | Full-hold apex 2.02 m (was 2.47) | The audit predicted about 2.1 m at 0.2, but 0.2 measured 2.29 m. 0.15 hits the 2.0 m target. At 7.5 m/s the length went from 6.5 to 5.6 m, and the landing impact from 13.7 to 12.1 (barely a dip). Taps are unchanged (one step: 0.58 m / 3.0 m; 80 ms: 1.06 m). The widest channel (8 m) was never clearable from cruise without a dash, before or after. Wading is the intended alternative (audit §2.2). The fire's D7 "gap jump" is spotting, not fox movement, and is unaffected. |
| M-11 | **Owlet `LOAD_SPEED` 0.12 → 0.07** (`LOAD_JUMP` stays 0.06). | Two owlets: −14% speed (was −24%) | Audit §5: an owlet is about 4% of a fox's mass. A stylised penalty is still visible. |

**GOLDEN drift (expected, not re-pinned):** with only Track M applied on HEAD, `world.test.ts` GOLDEN reads seed 1 `{ steps: 2013, rng: 3731374351, front: 277 }`, seed 7 `{ steps: 1999, rng: 2512246111, front: 278 }` and seed 42 `{ steps: 1988, rng: 2880740650, front: 287 }`. These will drift again when Track F lands. Re-pin once at the end, in its own commit.

## Motion (Track P)

Presentation only (`src/render/**`, `ART.MOTION/PLUME/EMBER_DRIFT/AFTERGLOW`, `FIRE_FX.CRACK_COOL_S`). Pure motion math lives in `render/three/species/gait.ts`; `actors.ts` only wires it.

- **Fox stride, no foot slide.** Cadence comes from the actual ground speed: `hz = hz0 + perV·v`, smooth-capped at `hzMax` 3.8 Hz, so stride length grows with speed after the cap. Each paw follows a paw path (stance sweeps back at exactly `v/scale`) solved with analytic two-bone IK against `FOX_LIMB`. A planted paw now holds still to 3 decimals at 16 m/s (test). The duty factor falls from 0.62 at a walk to 0.2 at a sprint. Between `gallopV` 6 and 10 m/s the gait blends into a gallop with a suspension rise (`suspensionU`), and a crouch keeps over-long strides on the ground. The fixed `gaitHz` and `plantedLeg` helpers are gone. Cadence follows MAX_SPEED or stream slow-downs automatically.
- **Followers.** Cadence and stride come from `followerHz`/`followerStride` using `ActorBuilder.cadence` and `strideM`, with no species branches. The rabbit hops about 4.1 Hz at 7.5 m/s (two hops per phase cycle; the audit's "2.25 Hz" read the phase rate). The deer's stride is set so its hoof sweep matches ground speed up to `strideMax` 2, which is about 11.7 m/s.
- **Airborne pose (owner bug: "deer legs walking in the air").** For followers, the pose is driven by the render height above ground (`> air.airH`). For the fox, it's driven by its grounded flag. The gait clock holds while airborne, so the gait resumes in phase on landing. `air` ramps over `blendS` 0.1 s. `jump` 0→0.5→1 is low-passed from vertical speed (rising, apex, falling) and indexes 3-key tables per builder (`ART.MOTION.air.<species>`). Take-off: hinds drive back and fores fold. Apex: fores tuck under the chest and hinds trail extended. Descent: fores reach forward and down. Body pitch follows the same keys. Fox and deer have leg keys; rabbit and owlet use pitch only (their hop is already a body arc). Viewed as a 24-frame, 40 ms sequence at dpr 2, before and after.
- **Landing squash** scales with impact speed: `base + perImpact·clamp((v−i0)/range)`, held for `holdS` then eased over `recoverS`. Followers dip by the same factor.
- **Plume.** The column integrates a wind-history ring (`histStep` 0.25 s × 96). Each height samples the wind at its rise lag, and a power-law shear `u(h) = max(floor, (h/hRef)^0.3)` applies. The plume is buoyant and upright near the source and leans progressively with height. A gust bends the plume from the bottom up instead of tilting it rigidly. The crown, preheat and wisp lateral terms use `ph^bendExp`.
- **Embers and sparks** relax toward the wind (`EMBER_DRIFT.k·wind` at `rate`), with fire sparks plus juice puffs and ember-flash sparks. Dust puffs drift more weakly (`dustK`).
- **Afterglow.** Ground and trunk cooling `FIRE_FX.CRACK_COOL_S` goes 14 → 30 s. A burnt crown keeps an ember glow for `AFTERGLOW.crownS` 10 s (it was a 0.9 s collapse flash).
- Perf: no new allocations per frame (scratch objects and ring buffers are preallocated). Draw calls are unchanged.
- Weak or open: the deer still slides above about 11.7 m/s (stride cap). The Pixi 2D plume doesn't use the bend. The hop scene recruited only one follower.

## Fire (Track F)

Audit items #1 (backing), #2 (wind curve and cap), #4 (backburn), #5 (slope) and #8 (crown ladder), plus the owner's speed-up. All spread-rate *shape* lives in the pure `sim/fireBehaviour.ts`, read from the `FIRE_BEHAVIOUR` rules table (piecewise-linear curves, not branches). `fire.ts` only calls it. The refactor landed first with **no behaviour change**: a fire-only fingerprint matched the old code exactly.

| # | Decision | Value | Why |
|---|---|---|---|
| F-1 | **`fireBehaviour.ts` + `FIRE_BEHAVIOUR` table.** Removed `FIRE.WIND_BIAS`, `UPWIND_MIN`, `SLOPE_FACTOR`, `SLOPE_MIN` and `BACKBURN_SPREAD`. | `windFactor`, `upwindFactor`, `slopeFactor`, `spreadMult`, `backingRos`, `backburnSpreadMult` | Audit §9: tunable fire physics belongs in one pure module and is unit-testable without a world. |
| F-2 | **Owner change: base-wind ROS follows the fox.** Guard rail 1 becomes 8.5 ± 0.5 m/s at wind 2.5, because cruise went 7.5 → 8.5. | 8.55 m/s | This keeps the chase tension unchanged (see M-4). |
| F-3 | **Head wind curve** `WIND.HEAD`, sublinear: `[0,0.62] [0.75,0.85] [1,1] [2.5,2.12] [4,2.6] [6,3.25] [9,3.35]`. | ROS 1.05 / 2.5 / 3.35 / 8.55 / 10 / 13.3 / 13.85 m/s at wind 0 / 0.75 / 1 / 2.5 / 4 / 6 / 9 | Audit #2: the old bias was linear, which meant 20 m/s at max wind × gust, outrunning the fox. Point w4 was first 2.85 (12 m/s). The seed check measured hands-off survival time −17%, so it was softened to 2.6. |
| F-4 | **Soft cap.** `SPREAD_CAP` 3.35 on wind × slope emission. `ROS_CAP` is 14 (asserted). | Max ROS 13.85 < 14 < `MAX_SPEED` − 1.5 = 14.5 | Guard rail 2: a dashing fox can always out-run the head. |
| F-5 | **Gust 1.7 → 1.5, asymmetric ramp** (`ShiftRules.rampOutS`). | Ramp in 1.2 s, ramp out 3 s. Lull stays 1.5 / 1.5. | Audit #2: gusts hit fast and die slowly. The warning timing and copy are unchanged, and `rampS` still means ramp-in, as the render reads it. |
| F-6 | **Backing creep.** A deterministic per-cell timer on the ground layer walks upwind at `clamp(0.6 − 0.08·|w|, 0.15, 0.6)` × moisture damping (0 at moisture ≥ 0.45). It stops at water, bare and burnt cells. | 0.55 / 0.5 / 0.4 / 0.3 / 0.15 m/s at wind 0.75 / 1 / 2.5 / 4 / ≥ 6 | Audit #1: old fire never backed once wind was > 1.25, and ran 2–3 m/s upwind in light air. This uses no RNG and no heat, so it doesn't depend on the heat threshold. Riparian banks don't creep. |
| F-7 | **Backburn emission** `BACKBURN.EMIT` 0.57. | Ratio 0.50 at wind 2.5 (4.3 m/s) | Audit #4: the old ratio was 0.80. Backburns now widen upwind toward the wildfire through creep (F-6). |
| F-8 | **Slope** `exp(K_UP·s)` uphill, `exp(K_DN·s)` downhill, clamped to [0.3, 3]. | K_UP 3, K_DN 2.5. 10° upslope 1.99× at wind 1. Downslope 0.43× at wind 1 and 0.58× at wind 2.5. | Audit #5. The old ratio was about 1.35× up and 0.6× down. The upslope ratio drops to 1.6× at wind 2.5, because of the cap. |
| F-9 | **Crown ladder** `FIRE.UP_TWO` 1.1 → 0.35. `SPOT_RATE` 0.05 → 0.09. | Crowned columns −58%; spots 175 → 167 (20 seeds × 90 s, wind 3) | Audit #8: an isolated tree with no shrub doesn't torch from grass (test). Shrub-laddered trees still crown. The spot rate was raised so spotting stays about the same with fewer crowns. |
| F-10 | **Calibration probe** uses a 5 m ignition line (cols 596–600), measuring front tracking between t = 10 and 30 s. | — | The heat-threshold race is very sensitive near threshold: a single cell at emission 0.62 goes out, while a line spreads at 1.05 m/s. The 5 m line is the realistic case (a fire front). |
| F-11 | **Seed-check metric.** Survival **time** is the primary ±15% metric. Distance is secondary, because the fox is faster (owner). | `scripts/m49-seed-check.check.ts` (not in CI) | Distance rises with speed by design. |

**Calibration** (flat grass, moisture 0.1). Head ROS is quantised by the 1 m grid and the 60 Hz tick.

| Metric | Before | After | Target |
|---|---|---|---|
| Head ROS, wind 0 | 3.35 | 1.05 | ≈ 0.9 |
| Head ROS, wind 1 | 5.0 | 3.35 | — |
| Head ROS, wind 2.5 (base) | 7.5 | 8.55 | 8.5 ± 0.5 |
| Head ROS, wind 6 (max) | 12 | 13.3 | < 14 |
| Head ROS, wind 9 (max × gust; the old gust was 6 × 1.7 = 10.2) | 16.35 (20 at 10.2) | 13.85 | < 14 |
| Backing ROS, wind 0.75 / 2.5 / 6 | 2 / 0 / 0 | 0.55 / 0.4 / 0.15 | 0.15–0.6 |
| Upslope 10° ÷ flat (wind 1) | 1.33 | 1.99 | ≈ 2 |
| Downslope 10° ÷ flat (wind 1 / 2.5) | 0.62 / 0.64 | 0.43 / 0.58 | ≤ 0.6 |
| Backburn ÷ wildfire (wind 2.5) | 0.80 | 0.50 | ≈ 0.5 |

The "Before" column used a single-cell probe. The "After" column uses the 5 m line.

**Seed check** (200 seeds, the same N for both. Baseline = frozen pre-M4.9 worktree. After = the working tree with Tracks F + M + P):

| Mode | Build | Time median / p10 / p90 (s) | Distance median / p10 / p90 (m) | Deaths ≤ 3 s after a gust onset / during a gust |
|---|---|---|---|---|
| Hands-off | Baseline | 96.7 / 63.2 / 133.3 | 720 / 467 / 998 | 4 / 56 |
| Hands-off | After | 102.3 (+6%) / 54.0 / 143.8 | 855 (+19%) / 445 / 1201 | 3 / 38 |
| Hold right | Baseline | 153.9 / 73.5 / 190.9 | 1458 / 694 / 1812 | 6 / 91 |
| Hold right | After | 164.8 (+7%) / 129.0 / 203.1 | 1690 / 1323 / 2101 | 2 / 47 |

There is no new death spike near gusts; gust deaths roughly halved.

**GOLDEN drift (expected, not re-pinned):** Tracks F + M, `world.test.ts` GOLDEN: seed 1 `{ steps: 2013, rng: 3580176378, front: 346 }`, seed 7 `{ steps: 1999, rng: 1426488495, front: 288 }`, seed 42 `{ steps: 1988, rng: 3953831132, front: 299 }`. `windTrend` is null.

**Open items from the first pass:** all are resolved in the follow-up below.

### Fire (Track F) follow-up

| # | Decision | Value | Why |
|---|---|---|---|
| F-12 | **In-flames heat floor** `FOX.IN_FIRE_BASE`: heat per second for standing in any burning column (any layer), on top of `IN_FIRE_HEAT × intensity`. It is read in `exposeFox` (see F-18 for the grounded and kind rules); soaked foxes take no heat as before. | 0.4 /s | Owner bug: with F-9 (fewer torching trees), a thin grass front was survivable, so stopping and waiting it out became a strategy. Stop-and-wait now dies in **40/40** seeds (was 23/40; the pre-M4.9 baseline was 31/40). Time in flames to death: median 1.1 s, max 1.47 s. A head-on run through a full grass front at cruise costs 0.96 of the bar from cold (0.43 before). A jump over flames costs 0.30, unchanged. Walking back through the front (loop test): 39/40 deaths (17/40 before F-12; 34/40 on the baseline). The 0.3 setting left a 2.25 s tail; 0.5 killed a cruise crossing outright. Refuges are unchanged: water soaks, and rock and meadow have no fuel, so they never burn. |
| F-13 | **Test** `world.test.ts` "kills a fox that stops in the open and waits for the wildfire to pass, in at least 39 of 40 seeds". The fox stops at x ≥ 100 outside any refuge or water and waits 40 s. | ≥ 39/40 | Acceptance for F-12. It fails at `IN_FIRE_BASE` 0 (23/40). |
| F-14 | **Firebreak watch:** a burning backburn column now counts as a gap (`isGapCol` in `game/feel.ts`), not only burnt ones. The test expectations for the held edge move to the creep-widened edge: 80 → 77 and 300 → 296. | — | Backing creep (F-6) keeps the backburn's upwind edge alight while it walks toward the wildfire. When the wildfire met a still-burning edge, the stall hold (1.2 s) didn't fit before the wild front burnt out, so the second firebreak's "fire stopped" cue never fired. A burning backburn cell can't be taken by the wildfire, so it is a real break. The test intent is unchanged (stopped once, first-only, held state); only the edge column moved. |
| F-15 | **`flameFront.test.ts`** measures from 3 s instead of 2 s. | 3–12 s window | At wind 1 (3.35 m/s), a one-cell ignition needs about 3 s to settle into its cadence. The 0.1 m/frame bound is unchanged. |
| F-16 | **Calm ROS stays 1.05 m/s** (target 0.8–1.0). | `WIND.HEAD[0]` 0.62 | It sits on the spread threshold. With the 5 m probe, 0.615 gives 0.95, but 0.61 stalls the head (0 m/s, creep only). Lowering it would halve the margin to a stalled calm fire, so it is not a trivial change. |

**Seed check after the follow-up** (200 seeds, time is the primary metric):

| Mode | Build | Time median / p10 / p90 (s) | Distance median / p10 / p90 (m) | Deaths ≤ 3 s after a gust onset / during a gust |
|---|---|---|---|---|
| Hands-off | Baseline | 96.7 / 63.2 / 133.3 | 720 / 467 / 998 | 4 / 56 |
| Hands-off | After follow-up | 90.9 (−6%) / 51.2 / 137.5 | 754 (+5%) / 426 / 1143 | 7 / 36 |
| Hold right | Baseline | 153.9 / 73.5 / 190.9 | 1458 / 694 / 1812 | 6 / 91 |
| Hold right | After follow-up | 157.4 (+2%) / 122.4 / 196.5 | 1627 (+12%) / 1256 / 2031 | 6 / 52 |

Hands-off deaths ≤ 3 s after a gust onset are 7 vs 4 (3.5% vs 2%, small counts). Deaths during a gust fell 56 → 36, so this is not a gust spike.

**GOLDEN after the follow-up (not re-pinned, unchanged by F-12):** seed 1 `{ steps: 2013, rng: 3580176378, front: 346 }`, seed 7 `{ steps: 1999, rng: 1426488495, front: 288 }`, seed 42 `{ steps: 1988, rng: 3953831132, front: 299 }`. `windTrend` is null. At the time, the full `npx vitest run` gave 896 passed and 3 failed: the 3 GOLDEN cases, before the orchestrator re-pinned them to these values. See the review fixes below for the current count.

### Fire (Track F) review fixes

| # | Decision | Value | Why |
|---|---|---|---|
| F-17 | **Hard ROS ceiling on actual spread.** `FireGrid` stores `arrivedAt` per cell. A cell may heat-ignite only once `time ≥ min over lit cells within FALLOFF reach of capArrival(arrivedAt, d) = arrivedAt + d·cellSize/ROS_CAP` (pure, in `fireBehaviour.ts`). It applies to every fuel, moisture, dryness and direction. On ignition, `arrivedAt = max(due, time − dt)` keeps sub-tick timing. | `ROS_CAP` 14 m/s | Review: `SPREAD_CAP` only capped the wind × slope multiplier, so fuel load and the ignition threshold still pushed the head past it. Calibration fuel is unchanged (wind 1 / 2.5 / 6 / 9 give 3.35 / 8.55 / 13.30 / 13.85). Wind 9 before → after: grass 0.6 / moisture 0.1 goes 17.15 → ≤ 14; grass 0.7 / moisture 0.08 goes 20 → ≤ 14; grass 0.8 at `DRYNESS_MIN` goes 24 → ≤ 14. `fireBehaviour.test` asserts head ≤ `ROS_CAP` and < `MAX_SPEED` − 1.5 across the `GRASS_MAX`, `MOISTURE_MIN`, `DRYNESS_MIN` and shrub corners × wind 2.5 / 6 / 9. |
| F-17a | **Guard rail 1 across fuel** (base wind 2.5). | — | Calibration fuel gives 8.55. Average grass at `DRYNESS_MIN` (late run) gives 10.0, which is ≤ cruise + push (10.5) and is tested. Flat default fuel (grass 0.6 / moisture 0.1) gives 10.9. Max-grass / min-moisture patches reach 13.35 locally, and grass 0.8 at `DRYNESS_MIN` gives 13.95. These patches are short, and the ceiling holds them below `MAX_SPEED` − 1.5. |
| F-18 | **`IN_FIRE_BASE` applies only to a grounded fox and depends on fire kind.** It becomes a table `{ WILD: 0.4, BACKBURN: 0 }`, which `exposeFox` reads through `IN_FIRE_KINDS` using `FireGrid.burningKindAt` (it takes the max over the kinds burning at the column). It applies only when `fox.grounded`. | WILD 0.4 /s, BACKBURN 0 | Review: a tap jump (0.58 m apex) never cleared the old `< 1.2 m` gate, and standing in your own low backburn cost ≥ 0.4/s (about 0.05/s before F-12). Now a tap jump over flames takes no base heat. Standing in your own backburn costs < 0.1/s, from the intensity terms only. All three cases are tested in `fox.test`. Stop-and-wait still dies in at least 39/40 seeds (the world test passes). |
| F-19 | **Firebreak cues use burnt-only cells.** `feel.ts` gains `BackburnMode = 'burnt' \| 'alight'`. `frontStalledAtGap` uses `'alight'` (a burning backburn still counts as a gap, from F-14). `firebreakAt` and `spotCrossedGap` use `'burnt'` (the default). | — | Review: counting burning cells fired the firebreak marker, the audio duck and the story cue about 0.5 s after the drop, and `sparksJumped` fired over a still-burning strip. New `feel.test`: after 1 s of backburn only, there is no firebreak cue and `firebreakAt` is null. That test fails with the alight mode. |

**Seed check after the review fixes** (200 seeds; time is primary):

| Mode | Build | Time median / p10 / p90 (s) | Distance median / p10 / p90 (m) | Deaths ≤ 3 s after a gust onset / during a gust |
|---|---|---|---|---|
| Hands-off | Baseline | 96.7 / 63.2 / 133.3 | 720 / 467 / 998 | 4 / 56 |
| Hands-off | After review fixes | 92.2 (−5%) / 47.3 / 136.0 | 761 (+6%) / 392 / 1130 | 6 / 35 |
| Hold right | Baseline | 153.9 / 73.5 / 190.9 | 1458 / 694 / 1812 | 6 / 91 |
| Hold right | After review fixes | 172.5 (+12%) / 135.3 / 209.6 | 1778 (+22%) / 1397 / 2168 | 4 / 49 |

Both time medians are within ±15%. The hold-right distance rise is expected because the fox is faster (8.5 cruise). There is no gust death spike.

**GOLDEN after the review fixes:** unchanged by F-17 to F-19, and it still matches the re-pinned values: seed 1 `{ 2013, 3580176378, 346 }`, seed 7 `{ 1999, 1426488495, 288 }`, seed 42 `{ 1988, 3953831132, 299 }`. The full `npx vitest run` gives **918 passed, 0 failed**. Two 5 s timeouts under load passed when re-run on their own.

### Code-review fix pass (Track P)

- **Structure only, behaviour unchanged.** `species/gait.ts` now owns the motion state machines:
  - `stepAir(mem, airborne, vy, dt)`: one `AirState` shared by the fox and the followers (`RabbitMem extends AirState`).
  - `foxGait(...)`: duty, travel, bob, crouch, nod and flex into a caller-owned `GaitFrame`.
  - `gaitCrouch(legs, ...)`.
  - `foxLegTarget(leg, frame, paw, out)`: IK stance and swing, rest, and the air-key blend.
  - `landDrop`, `ramp01`.
  - The fox's legs are a `FOX_LEGS: GaitLeg[]` table in `species/fox.ts`.
  - The fox's landing squash now uses the same `landEnvelope` as the followers (identical math).
  - `actors.ts`: 902 → 847 lines. The new bank clamp adds about 4 lines; the rest of the fox block is head, tail and ears.
- **Magic numbers moved to config:**
  - `ART.PLUME`: `life` 16, `lifeVar` 6, `riseK` 2.4, `trunkRise` 20, `wispLean` 2.4.
  - `ART.MOTION.fox`: `trotLowU` 0.05, `galH2` 0.6, `galH1` 0.4, `kneeFlip` 0.25, `nod` 3°, `nodU` 0.2, `flex` 6°, `flexU` 0.82, `trotLoadK` 0.2.
- **Dead code:**
  - `legAmplitude` and its test are deleted.
  - `ActorBuilder.cadence` is optional; the fox builder no longer carries one (`followerHz(undefined)` → 0).
- Verified with before/after `cr-*` captures (dash gallop and deer jump frames, viewed side by side). The poses are the same; phase offsets come from the real-time lead-in.

### Motion-gate P1 fixes (Track P)

- **P1-1, deer landing reach.** `air.deer.legs` landing keys: `foreUp` 0.75, `foreLo` 0.05, `hindUp` 0.4, `hindLo` 0.7. The forelegs now reach forward and down in the last ~120 ms instead of hanging straight. I kept `blendS` at 0.1.
- **P1-2, stream bank exit.** `ART.MOTION.wade { pitchMax: 0.4 (23°), margin: 1 m, easeS: 0.15 }`. Within 1 m of the stream span (`ActorWater.nearStream`), the fox's slope/air body pitch is clamped through `wadePitch`, eased over 0.15 s. The 45° sit-up becomes a step out.
- **P1-5, deer slide.** `MOTION.strideMax` 2 → 2.4, so the stride covers up to about 14 m/s.
- I viewed `gate-fix-sheet-deer-land-zoom.png` (held jump frames 14–19, before/after) and `gate-fix-sheet-wade-fox.png` (wade frames 16–23, before/after).
- P1-3 (follower passes through the fox) and P1-4 (hot rocks) are untouched; they were outside this pass.
