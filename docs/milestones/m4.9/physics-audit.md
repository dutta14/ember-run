# M4.9 Physics realism audit

**Status:** Read-only audit. No `src` changes were made.
**Scope:** the fox, fire, embers, followers, smoke and weather, water and refuges, and motion presentation.
**Method:**
- Read the sim (`src/sim/*`), `src/config.ts` and the render motion code.
- Ran throwaway Vitest probes (since deleted) against the real `FireGrid` and `moveFox` on flat or ramped `flatTerrain`, using `createRng(1)` and 60 Hz steps.
- Every number below marked **measured** comes from those probes.

**Guiding frame:** in real-world terms, Ember Run's base fire is a *catastrophic-day grassfire*. It runs at roughly 3–5× the real rate of spread (ROS) for the wind it shows, because the chase needs it to keep pace with a fox. **Keep the chase speed. Fix the *shape*.** Players read realism from relationships, not absolute numbers:
- downwind is much faster than upwind, and upwind is still slow but not zero;
- uphill runs, downhill crawls;
- crowns roar, grass flickers;
- gusts surge, water slows you.

Today several of those relationships are missing or inverted.

**Scale:** 1 world unit is 1 m and a fire column is 1 m. Actors are drawn about 1.9× real size (`ACTOR_SCALE`), so body-relative motion reads differently from world numbers. Each section notes this where it matters.

Tag legend:
- **[Sim]**: Sim-rule. It changes outcomes, needs golden-test updates and a seed check (see the Architecture note), and must stay deterministic.
- **[Pres]**: Presentation-only. It is render or animation only and safe for goldens.

---

## 1. Summary: top 10 changes by impact on "feels real"

| # | Change | Tag | Effort | Why it reads as real |
|---|---|---|---|---|
| 1 | **Backing fire exists.** Fire creeps upwind at about 0.2–0.6 m/s in any wind, instead of stopping dead at wind ≥ 1.25. Backburns therefore widen *toward* the wildfire, which is how real firebreaks are burned. | Sim | M | It is the defining behaviour of a backburn. Today a backburn only runs *away* from the wildfire, downwind, which is backwards. |
| 2 | **Wind response curve.** Replace the linear `1 + 0.34·w` with a sublinear, CSIRO-shaped curve. Keep 7.5 m/s at the base wind of 2.5, cut no-wind ROS from 3.35 to about 0.8 m/s, and soft-cap ROS at about 14 m/s, so gusts never outrun `MAX_SPEED`. | Sim | M | Calm air should make fire lazy and gusts should make it surge. Today a 1.7× gust at max wind pushes it to 20 m/s, faster than anything the fox can do. |
| 3 | **Water drag on the fox.** Target speed drops to about 0.45× while wading in streams 0.55 m deep, and the jump launches weaker from water. | Sim | S | The fox currently sprints through streams at full speed (`moveFox` never reads water). Water is the game's main refuge, and it should feel like water. |
| 4 | **Backburn intensity matches its speed.** Backburn-kind fire runs downwind at 6 m/s (at wind 2.5) despite 0.2 intensity. Make it roughly 0.5× wildfire ROS, as a low-intensity creeping line. | Sim | S | Byram: intensity is proportional to ROS. A low, quiet fire that sprints reads as a bug. |
| 5 | **Slope effect closer to McArthur.** `SLOPE_FACTOR` 1.6 → about 2.6 and `SLOPE_MIN` 0.35 → 0.25: uphill runs, downhill crawls. | Sim | S | Measured: upslope 0.2 is only 1.33× flat; real is about 2× per 10° (a gradient of about 0.18). Hills are the game's signature terrain, so they should shape the fire. |
| 6 | **Layer-dependent radiant reach.** Crown fire is felt at 10–15 m and grass at about 4 m, with a near-field 1/d falloff becoming 1/d² farther out. | Sim | M | Measured: a grass front is negligible beyond 4 m and a crown front gives only 0.10 at 10 m. A crown fire should push the fox off from much farther away. |
| 7 | **Sub-cell ignition timing.** Remove the ROS quantisation to 60/N m/s. | Sim | M | Today ROS jumps in steps (6.67 → 7.5 → 8.57 → 10 → 12 → 15 → 20), so gusts land as visible lurches instead of a smooth surge. |
| 8 | **Ladder-fuel crown transition.** Trees torch only with surface flame from shrub ladder fuel or strong heat: `UP_TWO` 1.1 → about 0.35. | Sim | S | Measured: isolated trees crown 66/66 with *zero* shrub. Real crowning needs ladder fuel, and this makes deer trampling (which clears shrub) a real firebreak tool. |
| 9 | **Motion presentation pack:** a progressively bending smoke plume; sprint stride length (removes 16–34% foot slide); rabbit cadence at about 4 Hz; landing squash scaled by impact; embers drift on the wind. | Pres | M | It is the cheapest large perceived-realism win and leaves the goldens untouched. |
| 10 | **Spotting and gust texture:** spot probability depends on moisture; spot distance scales with wind (about 10–80 m); continuous deterministic ±10% wind turbulence between scripted shifts. | Sim | M | Real fire is gusty and spotting is probabilistic. Today wind is perfectly flat between shifts and every spot ignites. |

Also recommended (smaller):
- Owlet load 0.12 → 0.07 [Sim, S]
- Fox `BRAKE` 16 → 12 [Sim, S]
- `MOVE.MAX_SPEED` 16 → 14 [Sim, S]
- Held-jump apex 2.47 → about 2.0 m [Sim, S]
- Longer crown and trunk afterglow [Pres, S]
- Distance-based follower spacing [Sim, M]

---

## 2. Fox movement

Config `FOX` is at `src/config.ts:113-144` and `MOVE` at `:168-181`. The code is `src/sim/fox.ts:76-79` (`slopeTargetSpeed`), `:97-210` (`moveFox`) and `:213-230` (`land`).

**Real red fox (*Vulpes vulpes*):**
- Trot about 10–13 km/h (2.8–3.6 m/s). Sustained lope 6–8 m/s.
- Sprint 45–50 km/h (12.5–14 m/s) for only seconds.
- Vertical jump about 2 m from a standstill. Mousing pounce about 1 m high and 4–5 m long.
- Swims about 1–1.5 m/s, with head high.
- Body length about 0.65 m and mass 5–7 kg. (Sources: Macdonald & Reynolds, *Red Fox* (2004); Sheldon (1992); general mammal-locomotion data, Garland 1983.)

### 2.1 Speeds [Sim]

| Quantity | Current (key, line) | Measured | Real | Gap and recommendation |
|---|---|---|---|---|
| Cruise | `FOX.RUN_SPEED` 7.5 (`config.ts` FOX) | 7.5 m/s (27 km/h) | Lope 6–8 m/s | ✅ This is a plausible sustained lope, so keep it. |
| Push (→ held) | `FOX.PUSH` 2 → 9.5 m/s | 9.5 m/s | — | ✅ Keep. |
| Dash peak | `MOVE.DASH_BOOST` 5 | 12.5 m/s (45 km/h) | 12.5–14 m/s | ✅ This sits exactly on the real fox sprint. |
| Hard cap | `MOVE.MAX_SPEED` 16 | Reachable via downhill + dash + landing boost | 14 m/s ceiling | **16 → 14.** 57 km/h reads as a greyhound. Risk: low. Downhill speed boosts get clipped slightly earlier. |
| 95% of cruise | `FOX.ACCEL` 10 | 0.7 s | Foxes reach a lope in about 2–3 strides (about 0.6–0.8 s) | ✅ Keep. |
| Braking | `FOX.BRAKE` 16 | 7.5 → 0 in 0.47 s (about 1.6 g) | Quadrupeds decelerate about 0.6–1 g on dirt | **16 → 12** (about 1.2 g, a stop in 0.63 s). This adds a slight skid of weight. Risk: low, but it might make the "catches a fox that stops" test (`world.test.ts` ~58) resolve a few frames later, which is still the same outcome. |
| Air control | `FOX.AIR_CONTROL` 0.35 | — | Animals have almost none | Keep. 0.35 is a standard game concession and feels fine. |

### 2.2 Jump arc [Sim]

The relevant keys are:
- `FOX.JUMP_VY` 9, `FOX.GRAVITY` 30, `FOX.JUMP_HOLD_MAX` 0.25 and `FOX.JUMP_HOLD_GRAVITY` 0.4;
- `MOVE.JUMP_CUT` 0.6, `MOVE.APEX_HANG_VY` 1.5 with its ×0.7 multiplier, `MOVE.FALL_GRAVITY` 1.25 and `MOVE.MAX_FALL` 20.

| Jump | Measured | Real |
|---|---|---|
| 1-frame tap (cut) | Apex 0.58 m, airtime 0.38 s, length 3.0 m | A bounding stride is about 0.3–0.5 m high and 2–3 m long ✅ |
| Release-free press (no hold) | Apex about 1.35 m (9²/60) | A running leap is about 1–1.5 m ✅ |
| Full hold | Apex **2.47 m**, airtime 0.85 s, length 6.5 m, landing impact 13.7 (> `LAND_HARD` 12) | About 2 m vertical *or* 4–5 m long, not both together |

- **Gravity 30 m/s² (3.06 g)** is the classic platformer cheat. With the 1.9× actor scale the *body-relative* gravity is about 1.6 g, which is why the jumps already feel weighty rather than floaty. **Keep it.**
- The asymmetric fall (`FALL_GRAVITY` 1.25) plus the apex hang give the right "pounce" silhouette.
- **Gap:** a full hold gives 2.5 m high and 6.5 m long at the same time, about 30% above a real fox's best.
- **Recommendation:** `JUMP_HOLD_MAX` 0.25 → **0.20**. The predicted apex is about 2.1 m and length about 6 m.
- **Gameplay risk:** a 6 m length still clears the widest stream (`TERRAIN.STREAM_W` max 8 m including banks; the wet channel is narrower). Check with the stream-jump seeds. If any stream becomes un-jumpable, the water-drag change (§2.4) already makes wading the intended alternative.
- **Test:**
  - a unit test of apex and length for tap, press and hold in `fox.test.ts`;
  - for every generated stream, assert channel width < held-jump length − 1 m.

### 2.3 Slopes [Sim]

- `FOX.UPHILL_SLOW` 0.35, `MOVE.DOWNHILL_FAST` 0.4, `FOX.MAX_SLOPE` 0.5 and `MOVE.LAND_SLOPE_BOOST` 1 (`fox.ts:76-79`).
- On the steepest hill (gradient about 0.47 from `HILL_AMP` 6 over an 80 m wavelength), the uphill target is 7.5·(1−0.35·0.47) ≈ 6.3 m/s. Real quadrupeds lose about 30–50% of speed on a 25° climb.
- **Recommendation:** UPHILL_SLOW 0.35 → **0.5**, giving about 5.7 m/s on the steepest pitch.
- **Gameplay risk:** this pairs with fire-slope #5. Fire gets faster uphill *and* the fox slows uphill, so hills become real danger beats. That is good drama, but it must be tested on seeds with an early hill. If it is too punishing, ship the fire slope first and leave UPHILL_SLOW alone. **Medium risk.**

### 2.4 Water [Sim], the biggest movement gap

- `moveFox` (`fox.ts:97-210`) never reads `terrain.water`. `foxInWater` only drives soaking (`FOX.SOAK_TIME` 3).
- **Measured:** the fox crosses a 0.55 m-deep (`TERRAIN.WATER_DEPTH`) channel at full 7.5 m/s.
- **Real:** wading at chest depth for a fox (shoulder height about 0.4 m) is swimming. A fox swims at about 1–1.5 m/s, and even a deer at about 2–3 m/s.
- **Recommendation:** add `FOX.WATER_SPEED_MULT` **0.45** (about 3.4 m/s, stylised: faster than real swimming because players hate losing control), `FOX.WATER_ACCEL_MULT` 0.6, and `FOX.WATER_JUMP_MULT` **0.7** on `JUMP_VY`, giving a 0.66 m apex jump out of water.
- **Gameplay risk:**
  - A 5 m channel costs about 0.8 s extra. Fire at 7.5 m/s gains about 6 m, but it cannot cross water and the fox is soaked, so it is net safe.
  - The real risk is in the *stream approach*. Check that "hands-off fox reaches the first stream" (`world.test.ts` ~72) still holds.
- **Test:**
  - `fox.test.ts`: a fox in water converges to 0.45·RUN_SPEED;
  - a golden re-pin;
  - a 40-seed check that the stream-arrival death rate does not rise.

### 2.5 Stamina and dash [Sim], fine as is

- `DASH_TIME` 0.35, `DASH_COST` 0.3, `STAMINA_REGEN` 0.15/s, `SMOKE_REGEN_MULT` 0.3.
- That is about 3 dashes from full and 2 s to regain one. This is a game abstraction with no real analogue except that sprints are short.
- Smoke cutting stamina regeneration is a lovely real touch (CO and hypoxia). **No change.**

---

## 3. Fire behaviour

Config `FIRE` is at `src/config.ts:79-111` and the model in `src/sim/fire.ts:267-363`.

**The model in one line.** Each burning cell emits `EMIT·SPREAD_WEIGHT[l]·fuel0·dt` to cells 1–3 away (weights `FALLOFF` [1, 0.42, 0.16]). That emission is scaled by a wind multiplier (`1 ± WIND_BIAS·|w|`, floored at `UPWIND_MIN`) and a slope multiplier. Heat decays as `exp(−HEAT_DECAY·dt)`, and a cell ignites when heat ≥ `IGNITION_HEAT·(1 + 2·moisture·dryness)` (`fire.ts:337`).

### 3.1 Wind effect on rate of spread [Sim], top-10 #2

**Measured** on flat grass (fuel 0.55, moisture 0.19, dryness 1):

| Wind (game) | 0 | 0.5 | 1 | 1.25 | 2.5 (base) | 3.5 | 5 | 6 (max) | 8 | 10.2 (6 × gust 1.7) |
|---|---|---|---|---|---|---|---|---|---|---|
| Head ROS m/s | 3.35 | 3.9 | 4.9 | 5.3 | **7.5** | 8.55 | 10.95 | 12 | 15 | **20** |
| Backing ROS m/s | 3.35 | 2.3 | 1.5 | **0** | 0 | 0 | 0 | 0 | 0 | 0 |

**Real reference:** the CSIRO grassland model (Cheney, Gould & Catchpole 1998), with U the 10 m wind in km/h:
- ROS ≈ 0.054 + 0.269U km/h for U < 5;
- ROS ≈ 1.4 + 0.838(U−5)^0.844 km/h above that.

So the curve has three properties:
- **Near-zero at calm:** about 0.015 m/s.
- **Sublinear at high wind:** exponent 0.84.
- **Head-to-back ratio:** typically 10–30× at moderate wind (Cruz & Alexander 2019, the "10% rule").

**Gaps:**
1. **No-wind fire is too fast.** At 3.35 m/s it is 45% of cruise, so a calm lull barely slows the fire. A real calm-air grassfire is nearly stationary. This is also why lulls (`SHIFT_RULES` lull 0.3×) don't read as relief.
2. **Linear growth with no ceiling below the fox.** At max wind × gust the fire reaches 20 m/s, faster than `MOVE.MAX_SPEED` 16 and the dash peak of 12.5. The world-seed-1 run died at t ≈ 73 s, three seconds after a gust to wind 5.37. A gust becomes an unavoidable death, which is unreadable and unfair.
3. **EMIT alone cannot fix it.** The calibration sweep (EMIT 5.2 → 1.8) just shifts the threshold: fire stops dead below a wind, then stays linear above it. The *shape* is the problem.

**Recommended model:** compute ROS multipliers through one pure function:

```ts
// src/sim/fireBehaviour.ts (pure, no RNG)
windFactor(w) = clamp((W0 + w)^P / (W0 + Wbase)^P, MIN, CAP)
```

with `FIRE_BEHAVIOUR.WIND` = `{ W0: 0.3, P: 1.1, MIN: 0.12, CAP: 1.9, BASE: 2.5 }`, which gives:

| Wind | 0 | 1 | 2.5 | 4 | 6 | 10.2 |
|---|---|---|---|---|---|---|
| Target head ROS m/s | 0.9 | 3.0 | **7.5** | 10.5 | 13.5 | **14.2 (cap)** |

- Keep the existing heat-transfer grid, and use `windFactor` to *replace* `down` at `fire.ts:274`.
- Because the heat model has an ignition threshold, the factor-to-ROS map is not identity. Calibrate with the test in the Architecture note so the table above is *measured*, not assumed.
- **CAP rule:** max-gust ROS must be ≤ 0.9 × dash peak (≤ 11.3 m/s with a dash ready) *or* ≤ MAX_SPEED − 1.5. I recommend about 13.5–14.2 m/s with the dash as the escape tool. Fire then *can* catch a careless fox in a gust, but always loses to a dashing one.
- **Gameplay risk: medium-high.** This is the biggest feel lever. The base wind stays at 7.5 m/s, so the first 350 m (golden window) changes little. The late game gets *fairer*. Lulls become real breathing room (about 1–3 m/s at wind 0.75–1.8).
- **Test:**
  - a calibration table test (±10%);
  - a new invariant that the head ROS at `DIRECTOR.WIND_MAX × gust` is < `MOVE.MAX_SPEED`;
  - re-pin GOLDEN;
  - re-run the 40-seed wildfire invariant;
  - balance-check the survival distance distribution over about 200 seeds against the current build (it should be within ±15%, with fewer deaths clustered right after gusts).

### 3.2 Backing fire and backburns [Sim], top-10 #1

- **Measured:** backing ROS is **exactly 0 for wind ≥ 1.25**, for both wildfire and backburn kinds.
- **Root cause:** it is not just `UPWIND_MIN` 0.15. The probe swept `UPWIND_MIN` up to 0.6 and backing stayed 0 at wind 2.5 and 6. Steady-state heat on the upwind neighbour is about `EMIT·fuel·up/HEAT_DECAY` = 5.2·0.55·0.6/1.6 ≈ 1.07, which is below the ignition threshold of 1.38 (moisture 0.19). Upwind spread therefore needs `up` ≳ 0.75, which the linear rule can only give at wind ≤ 0.7.
- **Real:** fire *always* backs into the wind, typically at 0.1–0.5 m/s in grass (Cheney & Sullivan, *Grassfires*, 2008), and slower in the heavier fuels on the ground. That is the entire point of a backburn: lit along a control line, it creeps *upwind toward the head fire*, consuming fuel and widening the black. Today a backburn behaves as a mini head fire that runs *away* from the wildfire at 6 m/s.
- Design doc line 72 already says "Backburns… lower and slower". The current behaviour violates it.

**Recommended model:** decouple backing from the heat-threshold race.
- `backingFactor(w)` gives a **guaranteed creep**: each burning cell advances into its upwind neighbour after `1 / BACK_ROS` seconds, where `BACK_ROS = clamp(0.6 − 0.08·|w|, 0.15, 0.6)` m/s × moisture damping.
- Implement it as a deterministic per-cell timer, not more heat, so it is exact and RNG-free.
- Keep the flank or other heat path unchanged.

**Gameplay:**
- A backburn lit 30 m ahead of the wildfire widens toward it by about 0.3 m/s × 20 s ≈ 6 m.
- It is visibly "eating into" the gap, but too slowly to be an exploit. The heavy lifting is still downwind consumption.
- The black now grows in both directions, a readable payoff.

**Risk:** medium.
- Backing wildfire also creeps *behind* the front, toward the start. That is harmless, because the fox is ahead, but it adds burning cells, so watch the active-window cost.
- `fire.test.ts` "downwind > 2× upwind" still holds: the ratio is now about 15–30×.

**Test:**
- a unit test: at wind 2.5, upwind ROS is in [0.2, 0.5];
- re-check the backburn tests in `wildfire.test.ts`;
- the D7 40-seed invariant.

### 3.3 Backburn downwind speed vs intensity [Sim], top-10 #4

- `FIRE.BACKBURN_SPREAD` 0.85 scales emission and `BACKBURN_INTENSITY` 0.2 scales displayed and exposure intensity.
- **Measured:** backburn-kind fire runs downwind at **6.0 m/s** at wind 2.5 and **10 m/s** at wind 6 (80–83% of wildfire), yet it is drawn and felt at 20% intensity.
- **Real:** Byram fireline intensity I = H·w·R, so at the same fuel, ROS ∝ intensity. A low-intensity fire is a slow fire.
- **Recommendation:** set the backburn's *spread* multiplier through `fireBehaviour` to **0.5× wildfire ROS** (about 3.75 m/s at base wind). Leave `BACKBURN_INTENSITY` as it is.
- **Risk:** low-medium. Backburns consume less fuel downwind before the wildfire arrives, so a firebreak needs a slightly earlier drop. That is offset by the backing creep in §3.2. Tune both together.
- **Test:** the backburn tests plus a "backburn ahead of the fox clears ≥ N m in 10 s" check.

### 3.4 Slope [Sim], top-10 #5

- Keys: `FIRE.SLOPE_FACTOR` 1.6 and `SLOPE_MIN` 0.35, with a per-cell gradient at `fire.ts:307/315`.
- **Measured:**

  | Case | ROS | vs flat |
  |---|---|---|
  | Upslope 0.2, wind 2.5 | 10 m/s | 1.33× |
  | Downslope 0.2, wind 2.5 | 4.6 m/s | 0.6× |
  | Upslope 0.4, no wind | 6.2 m/s against 3.35 flat | 1.85× |

- **Real:** McArthur's rule gives about 2× ROS per +10° (a gradient of 0.176), 4× at 20° (0.36), and about 0.5× per −10°. Rothermel's φs = 5.275β^−0.3·tan²θ is a convex (quadratic) curve.
- **Recommendation:** `slopeFactor(s) = s ≥ 0 ? exp(K_UP·s) : max(MIN, exp(K_DN·s))` with K_UP **3.9** (doubling per 0.178), K_DN 3.5 and MIN 0.3. The steepest in-game pitch (0.47) gives 6.2× unclamped. **Clamp it at 3×** so an uphill run never outpaces the wind cap. Multiply it into ROS *with* the windFactor, and apply the same global CAP.
- **Gameplay risk:** medium. Fire now visibly "races up the hill behind you", which is exactly the Alto's-style drama we want. Because of the CAP it can't become unfair. Downhill sections give real relief.
- **Test:**
  - a unit test on ramped `flatTerrain` that the uphill/flat ratio at s = 0.18 is in [1.8, 2.3];
  - a seed sweep of deaths on uphill segments.

### 3.5 Fuel layers, burnout and residence time [Sim + Pres]

- `FIRE.BURN_RATE` [0.26, 0.2, 0.16]/s, `SPREAD_WEIGHT` [1, 1.15, 1.45], `INTENSITY_WEIGHT` [0.5, 0.8, 1.2].
- **Measured:** shrub 0.5 runs at the same 7.5 m/s as grass, and a canopy tree every 5 m also gives 7.5 m/s. Fuel type has no visible ROS effect, because the head is limited by the 1-cell/step quantisation (§3.9) and the grass layer leads.
- **Residence** (fuel ÷ BURN_RATE):

  | Layer | Game | Real |
  |---|---|---|
  | Grass | 0.55/0.26 = **2.1 s** | 5–15 s flaming |
  | Shrub | **2.5 s** | 20–60 s |
  | Crown | **5 s** | Torching 30–90 s; trunks smoulder for minutes |

- **Recommendations:**
  - **[Pres, S]:** add render afterglow, i.e. embers glowing on burnt trunks and shrub stubs for 15–40 s, and a smouldering crown silhouette for 10 s after `CELL_BURNT`. This is where most of the "residence" realism lives visually, at zero sim risk. Drive it from the existing `burntAt` time (or add a render-side timestamp map).
  - **[Sim, S]:** shrub BURN_RATE 0.2 → **0.12** and canopy 0.16 → **0.08**. Shrub then burns about 4 s and crown about 10 s, which lengthens the exposure tail behind the head fire. **Risk:** following too close behind the front hurts longer, and refuge exposure near forest edges rises. Validate the refuge tests and the `meadow` refuge timings (it ignites on burnt ground; see §6).
  - **M17 (defer):** per-fuel ROS tables (grass fastest in wind, forest litter slow under canopy with crown surges) belong with biomes.

### 3.6 Crown fire transition [Sim], top-10 #8

- `FIRE.UP_ONE` 1.6 and **`UP_TWO` 1.1** (`fire.ts:320-322`). Grass heats the canopy *directly*, two layers up.
- **Measured** (probe 2): isolated trees with shrub fuel 0, 0.3 and 0.6 → **crowned 66/66 in every case**.
- **Real:** Van Wagner (1977) crown initiation requires surface intensity I₀ = (0.010·CBH·(460 + 25.9·FMC))^1.5. Grass flame lengths (about 1–2 m) rarely reach a 4–8 m crown base without **ladder fuels** (shrubs, low branches). That is why fuel managers remove the understorey.
- **Recommendation:** `UP_TWO` 1.1 → **0.35**, with UP_ONE unchanged. Grass under a tree is then *unlikely* to torch it in calm air but will under strong wind or slope, while shrub under a tree almost always will.
- **Bonus:** this makes **deer trampling** (`SPECIES` deer `TRAMPLE_SHRUB` 0.35, `trample.ts`) a real ladder-fuel removal mechanic. That is a real-world fire-management idea delivered through nature, which squarely serves the north star.
- **Risk:** medium. Fewer crown fires means fewer crown spots (spotting only comes from canopy), so the director's spot pressure drops. Retune `SPOT_RATE` (§3.7).
- **Test:**
  - a unit test: an isolated tree over grass with shrub 0 crowns in < 30% of seeds at wind 2.5, and with shrub 0.6 in > 90%;
  - a crown-count histogram over 40 seeds.

### 3.7 Spotting [Sim], top-10 #10

- Keys: `FIRE.SPOT_RATE` 0.05, `SPOT_MIN/MAX` 15–45 m, `SPOT_BEHIND_FOX` 12; `fire.ts:324` and `throwSpot` at `:365-371`.
- Behaviour: spots come only from canopy, go only downwind, have a uniform distance, and **every spot ignites** (no fuel or moisture roll).
- **Real:**
  - Short-range spotting (10–100 m) is very common in wind. Long-range spotting runs to km.
  - Ignition probability depends strongly on fuel moisture (about 90% at 3% moisture, < 10% at 20%+; Ganteaume et al. 2009).
  - Distance scales with wind and lofting height (Albini).
- **Recommendation:**
  - spot distance `SPOT_MIN + (SPOT_MAX_AT_W6 − SPOT_MIN)·min(1, w/6)·u`, with the max distance at wind 6 being **70 m**;
  - spot-ignition probability `p = clamp(1.2 − 4·moisture·dryness, 0.15, 0.95)` at the landing cell;
  - keep `SPOT_BEHIND_FOX` as the fairness guard;
  - use a **new derived RNG stream** (`deriveRng(seed, 'spot')`) so adding the roll does not shift every other draw.
- **Risk:** medium. Long spots in high wind are scarier. The fairness guard stays, and the ignition roll offsets it in moist riparian zones, so streams become credible fire stops even against spotting (they are realistic: riparian moisture is 0.45, giving p ≈ 0.15).
- **Test:** spot distance and ignition distribution tests with a fixed RNG; the 40-seed invariant.

### 3.8 Fire stopping at water, firebreaks and ash [Sim]

- Water cells take no heat (`fire.ts` water skip). Heat reaches 3 cells, so a **gap of ≥ 3 m stops fire**.
- **Measured** (probe 2): with gaps of 3–4 m and dense, dry crown at wind 2.5, 6 *and* 10.2, the fire never crossed.
- **Real:**
  - Grass fires breach breaks of about 1.5× flame length when wind-driven.
  - Crown fires routinely jump 10–30 m firebreaks through radiation and short spotting. Recommended break width for crown fire is ≥ 30 m.
  - Water bodies fail mainly to spotting.
- **Gap:** at max wind a 3 m break holding against a crown fire is unrealistic, but it is **good gameplay**: the player's backburn must work.
- **Recommendation:** *keep* the 3-cell heat reach as the deterministic rule. Let **spotting (§3.7) be the only way to breach**, with the ignition roll. This matches reality, where breaches are mostly spot-driven, while keeping firebreaks readable and trustworthy. Optionally, with crown + wind ≥ 5, add a 4th FALLOFF weight of 0.06 on the canopy layer only (reach 4 m).
- **Risk:** low if limited to spotting.
- **Test:** the existing 3-gap and water tests stay green.

### 3.9 ROS quantisation [Sim], top-10 #7

- A newly ignited cell only emits from the *next* step, and ignition is binary per step. The head therefore advances an integer number of cells every N steps, so **ROS ∈ {60/N}**: 6.67, 7.5, 8.57, 10, 12, 15, 20.
- Gust ramps (`weather.ts:44-47` RAMP 1.5 s) therefore produce visible stair-steps in the flame line.
- **Recommendation:** store a fractional "ignition progress" per cell (heat / threshold, carried over). When a cell crosses the threshold mid-step, start its burn with `burnAge = overshoot/rate·dt`, and emit proportionally in the ignition step. Alternatively, compute ROS from `fireBehaviour` and advance a continuous `front` position (`x += ROS·dt`) that ignites cells as it passes, which is the cleanest option and the direction for the world expansion.
- **Risk:** medium. It touches the core loop, and every golden changes. It is deterministic either way.
- **Test:** a calibration test asserting a smooth ROS(w) (no step larger than 0.6 m/s between w and w + 0.25).

### 3.10 Radiant heat exposure [Sim], top-10 #6

- Keys: `fire.ts:233-247` `exposureAt` = Σ I/(1 + d²) with a downwind lean (`EXPOSURE_LEAN` 0.35·|w|/2.5); `FOX.HEAT_RADIUS` 6, `HEAT_GAIN` 0.32, `IN_FIRE_HEAT` 0.45.
- **Measured:**

  | Distance | 1 m | 2 m | 3 m | 4 m | 6 m | 8 m | 10 m | 15 m |
  |---|---|---|---|---|---|---|---|---|
  | Grass front (colI 0.3) | 0.36 | 0.17 | 0.09 | 0.05 | 0.01 | 0 | — | — |
  | Crown front (colI 1.08) | 1.60 | 0.85 | 0.55 | 0.39 | 0.23 | 0.15 | 0.10 | 0.03 |

- **Real:**
  - Near a wide flame front (a line source), radiative flux falls off ≈ 1/d. Only far from it (d ≫ flame width) does it approach 1/d².
  - The pain threshold is about 4.7 kW/m². The Butler & Cohen (1998) safety-zone separation is about **4 × flame height**: grass flames of about 1.5 m give ~6 m, crown flames of about 15–20 m give 60–80 m.
- **Gap:** `1/(1 + d²)` is inverse-square from 1 m on, so the danger zone is a thin skin. Crown fires don't feel much bigger than grass fires: about 2× at 6 m, against a real 10×.
- **Recommendation:** use per-layer length scales, `exposure = Σ I_l · L_l / (L_l + d)^…`. A simple, readable form is `I_l / (1 + (d/L_l)^1.5)` with `L` = [1.5, 2.5, 6] m for grass, shrub and crown. Raise `HEAT_RADIUS` 6 → 15 for the crown layer only (keep the grass cost low).

  | Distance | Crown, new form (≈ ×I) | Crown, current |
  |---|---|---|
  | 6 m | 0.5 | 0.03 |
  | 10 m | 0.32 | — |
  | 15 m | 0.2 | — |

  Add a **low-gain warning band**: exposure < 0.1 only drives the HUD and audio heat cue, not heat gain. The player then *feels* the crown fire coming without being damaged.
- **Gameplay risk:** medium-high. Refuges use `exposureAt` (`refuges.ts:112-126`; `REFUGE.FAIL_EXPOSURE` 0.22 for 0.6 s). Retune the refuge thresholds in the same change: rock refuge `EXPOSURE_RADIUS` 15 ×1.5, `EXPOSURE_INSET` 1.
- **Test:**
  - a unit exposure-profile test per layer;
  - refuge tests;
  - a "fox at 8 m from a crown front heats in < N s" test;
  - the 40-seed invariant.

### 3.11 Wind gusts and lulls [Sim], pairs with #2 and #10

- `sim/weather.ts:44-47` SHIFT_RULES: gust ×1.7 and lull ×0.3 with a 1.5 s ramp and 8–12 s hold. `WEATHER` (`config.ts:938-949`): shifts start after 350 m, every 50–90 s, with a 4 s warning. Between shifts the wind is **perfectly constant**.
- **Real:**
  - The gust factor for a 10 m wind over open country is about 1.3–1.6 (peak 3 s gust / mean). Gust rise times are 1–3 s, and lulls of 0.3× occur.
  - Turbulence is *continuous*, with intensity ~10–20%.
- **Recommendation:**
  - gust 1.7 → **1.5** (plus the ROS cap in §3.1);
  - keep the lull;
  - make the ramp asymmetric: **rise 1.2 s, decay 3 s**, since gusts hit fast and die slowly;
  - add **continuous turbulence**: a deterministic sum of 2–3 sines with seeded phases (no RNG draws per step), amplitude ±8% at periods of 4–11 s.
- **Risk:** low with the ROS cap. Turbulence is sinusoidal and seeded once, so determinism holds.
- **Test:**
  - weather unit tests;
  - turbulence keeps a mean of 1 ±0.01 over 120 s;
  - goldens (all within 350 m are unaffected if turbulence starts with shifts).

---

## 4. Embers (`src/sim/embers.ts`, `EMBER` `config.ts:207-221`)

| Item | Current | Real | Recommendation | Tag |
|---|---|---|---|---|
| Carry life | `EMBER.LIFE` 14 s | A glowing bark or cone ember held in a mouth lasts minutes. A small brand lasts 10–60 s | **Keep 14 s.** It is plausible for a small brand and a good tension timer. | — |
| Drift fall | `DRIFT_FALL` 0.8 m/s straight down from `START_HEIGHT` 4.5 m (`embers.ts:151-164`) | Firebrand terminal velocity is about 1–6 m/s (bark flakes about 1–3 m/s), and brands travel *with the wind* | Fall 0.8 → **1.5 m/s** (about 3 s from 4.5 m) and add sim-side horizontal drift `vx = 0.6·wind` m/s. At base wind the ember lands about 4.5 m downwind of its spawn point. Adjust the spawn distance (`25–45 m` ahead) so landing positions stay the same as today. | Sim, S |
| Drift visual sway | Render ±0.3 m (`actorsFx.ts:88-103`) | Flutter plus a downwind arc | Lean the sway along the wind and add a slight tumble rotation and a flicker brightening with airspeed. | Pres, S |
| Smoulder | `SMOLDER` 9 s on the ground | Ground brands smoulder 10–60 s | Keep 9 s for gameplay. Render a dimming curve (bright → dull red → grey). | Pres, S |
| Drift ignition | Drift embers **never ignite** fuel | A grounded brand in dry grass ignites with probability ∝ dryness | **Defer to the world expansion** (rain and moisture). Uncollected embers starting new fires ahead of the fox is a big design change. | Sim, defer |
| Water | A carried ember goes out in water (`embers.ts:136-138`) | ✅ Correct | Keep. | — |

---

## 5. Followers and animals

Code: `src/sim/followers.ts`, `species.ts`, `owlets.ts` and `trample.ts`; config `FOLLOWER` (`config.ts:223-237`) and `SPECIES` (`:970-976`).

**Real references:**

| Animal | Speeds and gait |
|---|---|
| European rabbit | Cruise hop 3–5 m/s, sprint about 15 m/s for short bursts. Hop cadence about 3.5–5 Hz. Escapes to burrows, not distance. |
| Roe/white-tailed deer | Trot 4–5 m/s, gallop 13–20 m/s, bounding (stotting) leaps 2–3 m high and 6–9 m long. Readily swims and stands in rivers during fires (Yellowstone 1988 accounts). |
| Owlet | Cannot fly (branchers). Adults carry prey of up to about 50% body mass for short distances. |

| Item | Current | Gap | Recommendation | Tag |
|---|---|---|---|---|
| Follower speed | `FOLLOWER.MAX_SPEED` 14; followers replay the fox's breadcrumbs | Fine. Followers keep pace with a fox lope. | Keep. | — |
| Spacing | **Time-delay** breadcrumbs, `DELAY_PER_SLOT` 0.32 s (`followers.ts:74-76, 211-220`) | Spacing ∝ speed: 2.4 m at cruise, 4 m at dash, and **all followers stack on one point when the fox stops**. Real herds keep about 1–2 body lengths regardless of speed. | Use **distance-based** crumbs with a min gap of 1.6 m: slot k follows the crumb at path-distance k·`SLOT_GAP`. When the fox stops, followers bunch to the gap and mill (small idle wander, Pres). | Sim, M |
| Rabbit escape | Followers follow | Rabbits shelter in burrows and at banks and don't swim willingly | **[Pres]** At a stream refuge, rabbits sit on the wet bank edge rather than in the channel. | Pres, S |
| Deer gait and trample | Trample on shrubs (`TRAMPLE_SHRUB` 0.35) | ✅ It is a lovely real link to ladder fuel. | It becomes meaningful with #8. Keep it. | — |
| Owlet load | `LOAD_SPEED` 0.12 and `LOAD_JUMP` 0.06 per bird | Two owlets give −24% speed. An owlet is about 0.2–0.3 kg against a 6 kg fox (about 4% each), so a real penalty is about 3–5% per bird. | `LOAD_SPEED` 0.12 → **0.07**, keep LOAD_JUMP (carrying in the mouth hurts jumping more than running). A stylised penalty is still visible. | Sim, S |
| Swimming | Followers cross at follower speed | No water drag (same as the fox) | Apply the same `WATER_SPEED_MULT`; deer 0.55, rabbit 0.4. | Sim, S (with #3) |
| Scare | `SCARE_RADIUS` 4 | Flight distance for deer is 20–50 m, rabbits 5–15 m | Keep 4 (it is a game rule for gathering). | — |

---

## 6. Water and refuges

Code: `REFUGE` (`config.ts:239-249`), `REFUGE_KINDS` (`:252-295`), `refuges.ts:112-126` and `refugeKinds.ts`; `TERRAIN.WATER_DEPTH` 0.55, `STREAM_W` 5–8, `RIPARIAN` 0.45 over 3 columns.

| Refuge | Current | Real refugia | Verdict |
|---|---|---|---|
| Stream | Water cells take no heat; riparian moisture is 0.45; `SAFE_RADIUS` 10 | Streams and riparian strips are classic refugia. Animals stand in water and moist vegetation resists ignition. Risk comes from radiant heat across narrow channels and from spotting. | ✅ This is a good match. With #6 (crown reach), a narrow stream next to a crowning forest should now *fail*, which is a realistic and teachable outcome. Use `EXPOSURE_INSET` to tune. |
| Rock clearing | `EXPOSURE_RADIUS` 15 × 1.5 | Rock outcrops and screes are real refugia (no fuel), but they offer poor radiant shelter unless behind a rock. | ✅ This is plausible. Optional **[Pres]** touch: animals huddle on the lee (downwind-shadow) side of rocks. |
| Burnt meadow ("the black") | Smoulders 0.05 over 20 s | **The** canonical safety zone in firefighting: "get into the black". | ✅ This is a perfect match. Its residual smoulder of 20 s at 0.05 is realistic for grass ash. |
| Refuge fail | `FAIL_EXPOSURE` 0.22 for 0.6 s | — | This must be retuned together with #6. Keep the *same refuge survival rate* over 40 seeds as the acceptance criterion. |

**Water depth and drag:** see §2.4 (fox) and §5 (followers). Real water-crossing behaviour is one of the most visible missing physics in the game.

---

## 7. Smoke and weather presentation

Code: `src/sim/smoke.ts` and `SMOKE` (`config.ts:952-967`: sample radius 40, falloff 10, TAU 1.5 s); render `render/three/smoke.ts:89-121`, `render/shared/weather.ts:57-79`.

| Item | Current | Real | Recommendation | Tag |
|---|---|---|---|---|
| Plume bend | Every puff uses the *current* smoke wind, so the entire 70 m column re-leans **rigidly** when the wind changes (`smoke.ts:89-121`) | Plumes are advected per parcel. Older, higher puffs keep their old lean, so the column *bends* progressively and lags gusts by seconds. | Store each puff's lateral velocity at spawn (`vx = windAtSpawn·k`), integrate its position, and blend toward the current wind with τ about 2–4 s that grows with height. | Pres, M |
| Rise | Constant rise | Buoyant plumes rise fast near the fire (3–10 m/s) and slow as they mix | Rise ∝ 1/(1 + h/20). | Pres, S |
| Lean vs wind | Linear | Bent-over plume angle ≈ atan(U/w_rise) | Use atan with a minimum of 10° vertical so calm air gives a tall column (a great "calm before the gust" read). | Pres, S |
| Visibility | Smoke density by sample radius 40, falloff 10, TAU 1.5 s | Reasonable | Keep. Optionally tint more orange-brown near crown fires. | — |
| Weather anticipation | `shared/weather.ts:57-79` smoothing | ✅ Good | Mirror the asymmetric sim ramp (§3.11) so grass sway and leaves match a fast gust onset and slow decay. | Pres, S |

---

## 8. Motion presentation

Code: `render/shared/view3d.ts:145-157` (gait), `render/three/actors.ts:290-366` (fox) and `:627-646` (followers), `species/fox.ts`, `species/deer.ts`.

### 8.1 Gait cadence and foot sliding [Pres], part of #9

- `gaitHz = 1.1 + 0.28·v`, capped at 4.2 Hz (`view3d.ts:145`).
- **Real:** Heglund, Taylor & McMahon (1974) give the trot-gallop transition frequency at ≈ 4.5·M^−0.14 Hz. That is about 3.5 Hz for a 6 kg fox, and gallop frequency is nearly constant above the transition. **Stride length, not frequency, carries speed** at a gallop.
- **Check:** at 7.5 m/s the gait is 3.2 Hz with a 2.34 m stride ✅. That is realistic for a fox at about 0.61 m drawn leg length (ACTOR_SCALE 1.9).
- **Gap:** at 12.5–16 m/s the frequency is capped at 4.2 Hz, but the visual stride amplitude (leg swing 18–38°) also caps. **Feet slide by about 16–34%.**
- **Fix:**
  - cap the frequency at about 3.8 Hz above 9 m/s;
  - scale leg swing amplitude and body extension (spine stretch and suspension phase) with `v/(f·legLen)`, so the planted foot speed matches ground speed;
  - add a **gallop suspension** (all feet off the ground) at > 10 m/s.

### 8.2 Rabbit and deer cadence [Pres], part of #9

- Followers' hop phase rate is `(2 + |v|/3)·0.5` Hz (`actors.ts:627`), giving 2.25 Hz at 7.5 m/s.
- Real rabbits hop at about 4 Hz: 2.25 Hz with 3.3 m hops reads as moon-hopping.
- Deer at about 2.25–2.5 Hz is right.
- **Fix:** per-species cadence — rabbit `3 + 0.15·v` (about 4.1 Hz at cruise, about 1.8 m hops), deer `1.6 + 0.12·v`.

### 8.3 Squash, stretch and landing [Pres], part of #9

- `actors.ts:315-325`: landing squash 0.15 over 0.09–0.23 s and take-off stretch 0.12 over 0.12 s. **Both are constant** regardless of landing impact (the sim exposes it; `LAND_HARD` 12, `LAND_DIP_MAX` 1.5).
- **Real:** limb compression scales with impact velocity, and a hard landing shows a deeper crouch plus a head dip.
- **Fix:**
  - squash = `0.06 + 0.12·clamp((impact − 6)/10, 0, 1)`;
  - tail and ear secondary motion with a 1-pole spring (k ≈ 60, damping 0.5) driven by the body's vertical acceleration;
  - a dust puff scaled by impact.

### 8.4 Inertia and secondary motion [Pres]

- Body pitch on slopes and accelerations: lean forward ≈ atan(a/g)·0.5 while accelerating and backward while braking (pairs with BRAKE 12).
- The tail as a 3-segment lag chain. Breathing or flank pulsing scaled by stamina deficit.
- Fire: a flame-height flicker spectrum of 1.5–3 Hz (real pool-fire puffing frequency ≈ 1.5/√D Hz). Crown flames are 2–3× taller, with slower puffing.

---

## 9. Architecture note

**Where changes live:**
1. **`src/sim/fireBehaviour.ts`** (new, *pure*, no RNG, no state). It exports:
   - `windFactor(w)`
   - `slopeFactor(s)`
   - `moistureDamping(m, dryness)`
   - `backingRos(w, m)`
   - `backburnSpreadMult()`
   - `rosCap()`

   It reads a new **`FIRE_BEHAVIOUR`** rules table in `config.ts`, in the same style as `REFUGE_KINDS` and `SPECIES`:

   ```ts
   export const FIRE_BEHAVIOUR = {
     WIND: { W0: 0.3, P: 1.1, MIN: 0.12, CAP: 1.9, BASE: 2.5 },
     SLOPE: { K_UP: 3.9, K_DN: 3.5, MIN: 0.3, MAX: 3 },
     BACKING: { ROS_MAX: 0.6, PER_WIND: 0.08, ROS_MIN: 0.15 },
     BACKBURN_ROS: 0.5,
     ROS_CAP: 14,           // m/s, < MOVE.MAX_SPEED
     RADIANT_L: [1.5, 2.5, 6] as const, // m, per layer
   } as const;
   ```

   `FireGrid.step` (`fire.ts:267`) calls these instead of the inline `down`/`up`/slope math at `:274-277` and `:307/315`. This is in line with the README rule "rules tables, not branches".
2. **`fire.ts` exposure** (`:233-247`): add a per-layer length scale and keep the signature. `refuges.ts` is unchanged except for retuned thresholds.
3. **`fox.ts` water** (`:97-210`): read `terrain.water` once per step; new keys `FOX.WATER_SPEED_MULT`, `WATER_ACCEL_MULT` and `WATER_JUMP_MULT`. Followers share a `waterMult(species)` from `species.ts`.
4. **`weather.ts` turbulence:** seeded sine phases are drawn **once** at weather init from `deriveRng(seed, 'turb')`, so there are no per-step draws.
5. **Spot roll:** `deriveRng(seed, 'spot')`. New randomness *always* goes on its own stream, so existing draws are not shifted.
6. **Render:** all [Pres] items stay in `render/*`, read only Snapshot fields, and need no sim changes. The one exception is impact velocity, which already exists.

**Purity and determinism:** every function above is pure over (config, inputs). No `Math.random`, no wall-clock reads, fixed 60 Hz `dt`.

**Tests that change:**

| Test | Effect |
|---|---|
| `src/sim/world.test.ts:361-373` **GOLDEN** (seeds 1, 7 and 42: steps, rng, front before 350 m) | Re-pin after each Sim change, in **one commit per rule** so drift is attributable. Wind, backing, slope, crown and water all shift it. |
| `src/sim/wildfire.test.ts:72` 40 seeds × 3 min, D7 invariant | Must stay green; check backburn offsets. |
| `world.test.ts` ~58 "catches a fox that stops" and ~72 "hands-off reaches first stream / heat ends before 1500 m" | Expect to still pass. Water drag and slope are the risks. |
| `fire.test.ts`: the 3-gap test, the water test, "downwind > 2× upwind" | Stay green (the ratio rises). |
| `refuges.test.ts` | Retune with #6. |

**New tests:**
- `fireBehaviour.test.ts`: a measured ROS calibration table (head and backing vs wind, slope ratio, backburn ratio, cap below `MAX_SPEED`), using the same front-tracking method as this audit's probe: ignite at the centre, measure the unburned frontier between t = 10 and 30 s.
- `fox.test.ts`: jump apex and length; water speed.
- **Seed check:** a 200-seed survival-distance histogram before and after each Sim change, run as a script and not in CI. Accept within ±15% median distance, and no new death spike within 3 s of a gust.

---

## 10. Recommended M4.9 scope

**Do now (M4.9):** these deliver the relationships players read, with one rules table.

| Order | Item | Tag | Effort |
|---|---|---|---|
| 1 | `fireBehaviour.ts` + `FIRE_BEHAVIOUR` table + calibration test (no behaviour change; lock the current numbers first) | Sim (refactor) | S |
| 2 | Wind curve + ROS cap (#2), gust 1.7 → 1.5 and asymmetric ramp | Sim | M |
| 3 | Backing creep (#1) + backburn ROS 0.5× (#4) | Sim | M |
| 4 | Slope (#5) | Sim | S |
| 5 | Water drag for the fox and followers (#3) | Sim | S |
| 6 | Crown ladder `UP_TWO` 0.35 (#8) + SPOT_RATE retune | Sim | S |
| 7 | Small movement tweaks: BRAKE 12, MAX_SPEED 14, JUMP_HOLD_MAX 0.2, owlet load 0.07 | Sim | S |
| 8 | Presentation pack (#9): plume bend, sprint stride and gallop suspension, rabbit cadence, impact squash, ember wind drift, afterglow | Pres | M |

**Stretch (M4.9 if time allows, else early in the world expansion):**
- Radiant reach per layer (#6) with refuge retune. It is high value but couples to the refuge balance.
- Spot distance with wind and ignition roll (#10), plus continuous turbulence.

**Defer to the world expansion (biomes, weather and rain):**
- Sub-cell or continuous-front ignition (#7). This is a core-loop rewrite best done with the biome fuel tables. A Rothermel-lite ROS per fuel model (grass, heath, conifer litter, broadleaf) is the natural home.
- Per-biome fuel ROS and burnout tables (§3.5): shrub and crown residence in the sim.
- Under-canopy wind reduction (WAF 0.1–0.4) with crown-fire surges.
- Rain, fuel-moisture dynamics and the dryness channel (heat waves). Moisture damping in `fireBehaviour` is the hook.
- Uncollected drift embers igniting fuel (§4).
- Distance-based follower spacing (§5), if M4.9 is full.

**Guard rails for every Sim change:**
1. Base wind 2.5 must still give ROS 7.5 m/s ±0.5, so the chase pace is unchanged.
2. Max-gust ROS must stay < `MOVE.MAX_SPEED` − 1.5.
3. GOLDEN must be re-pinned in a dedicated commit.
4. The 40-seed invariant must stay green.
5. The 200-seed survival median must stay within ±15%.

---

*Probe method (for reproducibility): `FireGrid` on `flatTerrain(1, 1400, fuel 0.55, moisture 0.19)`, all three layers lit at column 600, `step(1/60, wind, dryness 1, createRng(1))`. The head and backing ROS is the change in the burnt or burning frontier between t = 10 s and t = 30 s, divided by 20. Fox numbers come from `moveFox` on flat ground at 60 Hz.*
