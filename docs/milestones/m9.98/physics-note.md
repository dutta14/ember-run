# M9.98 physics note: a rock refuge that makes sense

Author: physics consultant (same frame as `docs/milestones/m4.9/physics-audit.md`: the base fire is a catastrophic-day grassfire at about 3–5× real rate of spread; keep the chase speed, fix the shape). Tags: **[Sim]** changes what the simulation computes, **[Pres]** changes only what is drawn or written.

Binding inputs: decisions 2–8 and architecture §2 of this milestone, D16, `docs/design/refuges.md`. The stop rule holds. Nothing below needs fire-grid code. Every number here is reached with fuel per column and the refuge rule alone.

## How the numbers were measured

Throwaway probes (since deleted) ran the real `FireGrid`, `exposureAt` and `World` + `EmberEnv` + `autopilot()`. The new rock was monkeypatched in: an outcrop span from the kind RNG, a 4 m mouth, apron fuel written after the terrain draws, and the shelter rule below. Baseline is current `game/m9.98` HEAD.

| Run (autopilot) | Stream: reached → banked | Rock: reached → banked | Rock fails |
|---|---|---|---|
| Today, seeds 1–400 | 3126 → 1688 (**54.0 %**) | 823 → 811 (**98.5 %**) | 7 |
| New rock, CRAWL 1.0 s, seeds 1–80 | 53 % | 98.8 % | 1 |
| New rock, CRAWL 1.5 s, seeds 1–200 | 53.2 % | **89.5 %** | 39 |
| New rock, CRAWL 2.0 s, seeds 1–200 | 53.2 % | **78.1 %** | 88 |
| New rock, CRAWL 2.0 s, seeds 201–400 | 54.4 % | **80.5 %** | 73 |
| New rock, CRAWL 2.5 s, seeds 1–200 | 53.2 % | **70.5 %** | 120 |
| New rock, bare mouth (no fuel at the foot), CRAWL 1.0 | 51.5 % | 98.2 % | 0 |

Two things come out of this. First, today's rock is a free bank: 98.5 % against 54 % for a stream. Second, under the new rule only the crawl-in window decides the outcome. SHELTER_MULT anywhere in 0.2–0.5 gave identical results, because the sheltered exposure never got near 0.22. That is the right shape: inside the crack you are safe, and the risk is getting in.

---

## 1. Why animals survive at an outcrop

Four physical reasons, in order of weight:

1. **The rock blocks the radiant view.** Radiant flux scales with the view factor between the flame sheet and the receiver. An animal 1–2 m inside a crack 0.5–1 m wide sees the flames only through the slot. Its view factor drops from about 0.5 (open ground, flame wall alongside) to about 0.05–0.15. That is a 70–90 % cut in radiant load. This is the main effect. (Butler & Cohen 1998, *IJWF* 8:73, for flame-to-receiver geometry; rock-crevice view factors are a geometric estimate, *verify* if quoted externally.)
2. **Thin fuel means a short flame.** Granite tors carry lichen, moss and grass in soil pockets, with no shrub layer and no canopy. A grass and lichen fire at a few hundred kW/m has a Byram flame length of L = 0.0775·I^0.46, about 1–1.5 m. The 5–10 m flames come from the crowning pine stand. Butler & Cohen's rule puts a safe distance at about 4× flame height. Against a 1.5 m flame that is 6 m. Against a 20 m crown flame it is 80 m.
3. **Rock has thermal mass.** Granite's thermal diffusivity is about 1.1×10⁻⁶ m²/s, so a 60 s flame front heats only the top ~8 mm. A crack's walls and floor stay near ambient. That is the same physics that keeps soil 5 cm down survivable (Bradstock & Auld 1995, *J Appl Ecol* 32:76).
4. **The crack holds cool air.** Air in a deep crevice is not entrained into the plume, and the hot gases rise over the top. Outcrops and rock piles are documented fauna refugia (Clarke 2002, *J Biogeography*; Robinson et al. 2013, *J Appl Ecol* 50:1321).

The danger is the approach. On the open apron, with low flames alongside, the line takes full radiant load (≈1.7 kW/m² is tolerable indefinitely; ≈4.7 kW/m² is painful in 15–20 s). Every second spent outside the crack is spent at that load.

**[Pres]** What to show: a mass much taller than the flames, with a dark slot at its foot. A thin, broken skirt of grass burns at knee height right up to the rock. The pines stand well back. Copy line, if wanted: "Fire can't see into rock. Get in before it reaches you."

**Testable:** with the line inside the mouth, the sheltered exposure is ≤ 0.25 × the open exposure at the mouth on every tick after the crawl window.

## 2. Sheltered exposure rule

Replace `exposureAt(mid, 15) × 1.5` with:

```
open      = fire.exposureAt(mouthMid, SHELTER_RADIUS, wind)
crawling  = now − latestArrival.stateT < CRAWL_S     // latest follower to become sheltered here
exposure  = crawling ? open : open × SHELTER_MULT
```

- **[Sim] Sample point: the mouth centre**, `(shelter.x0 + shelter.x1)/2`. That is where the animals are. The span centre would be wrong: it can sit 10 m away from the crack.
- **[Sim] SHELTER_RADIUS = 15 m** (unchanged). This radius reaches the apron and its edge. Tree canopy is at ≥ APRON_M + CLEAR_M ≥ 18 m from the outcrop edge (§3). The mouth sits ≥ MOUTH_INSET 6 m further in, so canopy is ≥ 24 m from the sample point. That is outside the radius, so crown flame contributes exactly 0. This is intended: the rock mass blocks it.
- **[Sim] SHELTER_MULT = 0.25** (meta range 0.15–0.4). This is the view-factor cut from §1. It makes no difference to bank rate across 0.2–0.5 (measured). Keep it low enough that a crack never fails once the line is in.
- **[Sim] CRAWL_S = 2.0 s** (meta range 1.5–2.5). Squeezing a family into a crack takes seconds. During that time the line takes the open rate. Measured bank rate: 1.0 s → 98.8 %, 1.5 s → 89.5 %, 2.0 s → 78–80 %, 2.5 s → 70.5 %. 2.0 s puts the rock in the band (§5). The clock restarts for each later arrival: a straggler re-exposes the mouth, which makes the line's timing real. Failures at 2.0 s cluster where the fire's head was within −7…+6 m of the outcrop's near edge when the line committed. They are late arrivals, not random ones.

Open mouth exposure measured over 420 rocks (seeds 1–200) as the low apron fire passes the mouth: 40 % of rocks peak < 0.1 (a lull or gust stalled the thin fuel), 8 % peak 0.2–0.3, and 52 % peak 0.3–0.42. No rock exceeded 0.42. Against `FAIL_EXPOSURE` 0.22 / `FAIL_TIME` 0.6 s:

| Case | Open at mouth | Rule value | Above 0.22 for | Outcome |
|---|---|---|---|---|
| **Well ahead** (line in, crawl over, front ≥ 20 m away; low fire later passes the mouth) | 0 while crawling; peak 0.30–0.42 later | 0 while crawling; then 0.42 × 0.25 = **0.105** | 0 s | **Banks.** Peak 0.105 < close call 0.18, no bonus |
| **Front alongside** (low fire on the apron reaches the mouth while the last animal is still arriving) | 0.30–0.42 | 0.30–0.42 (crawling) | the fire's ~1–1.5 s pass at the mouth, inside the 2 s window ≥ 0.6 s | **Fails.** If the pass is shorter than 0.6 s or the peak is < 0.22: survives, with a close call if the peak is > 0.18 |
| **Crown fire at the apron's far edge** (crowning stand at outcrop edge − 18 m, during crawl) | 0. Crown columns are ≥ 24 m from the mouth, beyond the 15 m radius. Even with the radius ignored, 10 crown columns at I ≈ 2.2 from 24–34 m give Σ 2.2·1.35/(1+d²) ≈ 0.04 | ≤ 0.04 | 0 s | **Banks.** The crown fire is not the threat here. The grass at your feet is |

**Testable:** (a) with no burning column within 15 m of the mouth centre, rock exposure is 0. (b) With a burning column at the mouth and the latest arrival < CRAWL_S ago, exposure equals `exposureAt(mouthMid, 15)`. 1 tick after CRAWL_S, it equals 0.25× that. (c) A rock never fails when every arrival came ≥ CRAWL_S before any column within 15 m of the mouth ignited.

## 3. Apron fuel

All of this is written **after** the main terrain draws, from a per-refuge hash (`hash01(id·K, col)`). The main RNG stream is untouched by the fuel, and only the wider span shifts it (decision 6).

| Zone | Ground | Shrub | Canopy | Trees | Height |
|---|---|---|---|---|---|
| Span `[x0, x1)`, including the mouth | 0.22 + 0.12·h (0.22–0.34) | 0 | 0 | none | base trail height |
| Apron `APRON_M` = 8 m each side | 0.25 + 0.15·h (0.25–0.40) | 0 | 0 | none | base |
| `x0 − CLEAR_M … x1 + CLEAR_M`, outside the apron | biome default | biome default | 0 (no trees) | none | biome |

Main bed for comparison: grass 0.4–0.7, shrub 35 % at 0.2–0.8, canopy 0.6–1.0.

- **[Sim] No sim bare holes in the carry path.** This changes the architecture's "seeded bare holes", and it is the main finding of this note. Measured on a 40 m strip: one bare column at 25 % frequency stops thin fuel within 6–13 m at every wind. A 3-column gap stops any fire. Holes turn the apron into a firebreak. The fire then never reaches the mouth (bare-mouth run: 98 % bank), and the rock becomes the free bank we are removing. **[Pres] Draw the patchiness**: bare granite, gravel and lichen patches where `h < 0.3` (about 30 % of columns, in runs of 1–3 m). Those columns are the low end of the load range, so the art matches the sim's thin spots.
- **Fire behaviour this produces**: column intensity 0.12–0.27, against up to ~1.6 in the main bed. Measured carry: 0.22–0.35 load runs at wind ≥ 3.1 m/s (director wind at x ≥ 600) at 4–8 m/s, slower than the 9 m/s grass front. It stalls in lulls (wind × 0.3). The ground fire reached the outcrop's far end on 76 % of rocks. The rest stall, which is the "patchy" read for free.
- **[Sim] No crown fire in or near the apron, by construction.** Canopy ignites only on a column with canopy fuel > 0, from heat ≥ `IGNITION_HEAT` 1.0×(1 + 2·moisture·dryness), fed by `UP_ONE` 1.6 (shrub), `UP_TWO` 0.35 (ground) and lateral canopy `FALLOFF` [1.0, 0.42, 0.16] (3 columns). With canopy = 0 over `[x0 − CLEAR_M, x1 + CLEAR_M]`, and CLEAR_M 18 > APRON_M + 3, no canopy cell exists within 3 columns of the apron, so crown spread cannot enter it. Spotting ignites only layer 0 (ground), so it cannot put a crown fire there either. Measured: 0 canopy ignitions in the apron or span over 420 rocks, and the nearest burning canopy was 18 m from the outcrop edge. Shrub is 0 in the apron, so `UP_ONE` has nothing to lift.
- **[Pres]** Under the flame, this ground fire should read as knee-high (≤ 0.6 m drawn), broken and smoky. It is not a wall.

**Testable:** for every rock, `canopyFuel = 0` and `treeAt = 0` on `[x0 − CLEAR_M, x1 + CLEAR_M)`. `shrubFuel = 0` and `0.22 ≤ groundFuel ≤ 0.40` on `[x0 − APRON_M, x1 + APRON_M)`. Over a seed list, no canopy cell in that range ever burns.

## 4. Geometry

- **[Sim] SPAN_MIN/MAX = 20 / 30 m** (agreed in the architecture). A granite tor's footprint is 10–50 m. The probe used integer draws from the kind RNG.
- **[Sim] Mouth width = 4 m** (meta range 3–5). That is about 3 fox lengths at `ACTOR_SCALE` 1.9: wide enough to read and to stop in at autopilot braking.
- **[Sim] MOUTH_INSET = 6 m**, so the mouth sits at `x0 + kindRng.int(6, S − 6 − 4)`. On a 20 m span that leaves positions 6–10 m in. There is always ≥ 6 m of rock on either side for the art to wrap around the slot, and the mouth is far enough in that canopy is outside the 15 m radius (§2).
- **[Sim] APRON_M = 8 m.** At a 4–8 m/s ground fire that is 1–2 s of travel: the "late" window, matched to CRAWL_S.
- **[Sim] CLEAR_M = 18 m from the outcrop edge (it includes the apron).** It must be ≥ APRON_M + 3 for the crown argument, and ≥ 15 − MOUTH_INSET + safety for the radius argument. It also keeps the tree line out of the 15 m sample. Today's 6 m becomes 18.
- **[Sim] Trail height: keep the sim trail flat at the base ground height across the span and the mouth.** No raised shelf in the sim. The fox's grounding snaps any step-up while grounded, and a drop > 0.6 m makes it airborne (`kernel/body.ts`). A shelf adds no physics and risks airborne frames at the mouth, where autopilot must stop. **[Pres]** A drawn lip ≤ 0.3 m is fine.
- **[Pres] Mass: height 4–8 m above the trail, depth 6–12 m** (into the screen), with a seeded silhouette. Real tors run 3–15 m. 4 m is the minimum that reads as "taller than the flames": drawn flames ≤ 0.6 m on the apron and up to ~8 m on crown fire behind it. At `BASE_PX_PER_M` 24 and zoom 0.62–1.65 (15–40 px/m), 4–8 m is 60–320 px, readable at both ends. The crack is drawn as a dark slot, 1.5–2.5 m tall, over the mouth columns.

**Testable:** `x1 − x0 ∈ [20, 30]`. `shelter.x1 − shelter.x0 = 4`. `shelter.x0 − x0 ≥ 6` and `x1 − shelter.x1 ≥ 6`. Fox `grounded` stays true on every tick it spends in `[x0 − APRON_M, x1 + APRON_M]` while running at ground level.

## 5. The banking band

**Metric.** For kind *k*: bank rate *r_k* = (refuges of kind *k* that end `banked`) / (refuges of kind *k* that **reached** ≥ 1 follower, i.e. emitted `sheltered`). It is counted per refuge, not per animal. Inputs: `EmberEnv` + `autopilot()`, default biome, seeds **1–200** (fixed list), run to episode end. Count only refuges whose x1 < the fox's max x at episode end.

**Band [Sim]:**

- **r_rock − r_stream ∈ [+15, +35] percentage points**, and
- **r_rock ∈ [0.65, 0.90]**.

Why these numbers: a rock rewards timing. It must beat a stream for a line that arrives early, because the crack is a better refuge than a creek under crowning bank trees. It must not be free: today's 98.5 % against 54 % is a +44 pp free bank. Below +15 pp it is a trap, no better than a stream despite asking for more precision. Above 0.90 the crawl window stops mattering. Above +35 pp, streams become the wrong choice whenever both are available.

**Seed count.** Rocks are reached about 2.05 times per seed and streams about 7.8 times. With 200 seeds, n_rock ≈ 410 and n_stream ≈ 1560. The 95 % binomial half-width at p = 0.8 is 1.96·√(0.16/410) = **±3.9 pp** for the rock. For the difference: 1.96·√(0.16/410 + 0.25/1560) = **±4.6 pp**. The band is 20 pp wide around a predicted +26, so a correct build sits inside it with margin above the CI. Seed-to-seed clustering looked small: seeds 1–200 and 201–400 gave 78.1 % and 80.5 %. Use seeds 1–200 for the gate. 400 seeds (±3.2 pp on the difference) is optional for tuning.

**Prediction** (CRAWL_S 2.0, SHELTER_MULT 0.25, fuel per §3): stream **53–54 %**, unchanged (streams are not touched). Rock **78–81 %**, difference **+24 to +27 pp**. Rock failures make up about 20 % of reached rocks and occur at commit-to-front gaps of ≤ ~8 m. If the gate lands above 0.90, raise CRAWL_S toward 2.5. If it lands below 0.65, lower it toward 1.5.

**Precondition (WP-1/2):** the autopilot must stop **at the mouth**. The refuge observation currently carries only `dx`/`dxEnd` of the def. It needs the shelter's `dx`/`dxEnd`, or the def's x0/x1 for targeting must be the mouth. Otherwise the gate measures policy overshoot, not physics.

**Testable:** a gate script over seeds 1–200 prints r_rock, r_stream and their difference, and asserts the band.

## 6. What stays

- **[Sim] Keep `extraBank`: banks when the wild front passes x1**, with x1 now the outcrop's far end (not the mouth). Physically, once the head is past the whole outcrop, the mouth sees only burnt-out fuel and smouldering. The ground fire reached x1 on 76 % of rocks. The rest bank through the generic clear-and-approach-burnt rule or the valve.
- **[Sim] Keep the 90 s `SAFETY_VALVE`** (bank if exposure ≤ 0.22). It covers fires that stall in a lull before the apron, which happens on about 24 % of rocks. The rule's sheltered exposure is ≤ 0.105, so the valve is always eligible after the crawl.
- **[Sim] Keep close call at 0.18 / 50.** The rule value is > 0.18 only during the crawl window, at an open exposure of 0.18–0.42 that did not stay > 0.22 for 0.6 s. That is exactly a "caught at the mouth, got in" event, the moment the bonus should reward. After the crawl the maximum is 0.105, so the bonus cannot fire for an early line.
- **[Sim] CAPACITY: 4 → Infinity** (a crack holds a family; the cap now comes from timing). SCORE_MULT 1, FROM_X 600 and ROCK_CHANCE 1/3 are unchanged.
- `FAIL_EXPOSURE` 0.22, `FAIL_TIME` 0.6 and cumulative `failAccum` are shared with the other kinds. Unchanged.

## 7. Constants (`REFUGE_KINDS.rock`)

| Key | Old | New | Unit | Meta range |
|---|---|---|---|---|
| CAPACITY | 4 | Infinity | animals | — |
| SPAN_MIN / SPAN_MAX | W 6 / 9 | 20 / 30 | m | 18–24 / 26–34 |
| MOUTH_W | — | 4 | m | 3–5 |
| MOUTH_INSET | — | 6 | m | 5–8 |
| APRON_M | — | 8 | m | 6–10 |
| CLEAR_M (from outcrop edge, includes apron) | 6 | 18 | m | ≥ APRON_M + 10 |
| SPAN_GROUND_MIN / MAX | 0 | 0.22 / 0.34 | fuel load | 0.18–0.26 / 0.30–0.38 |
| APRON_GROUND_MIN / MAX | biome (0.4–0.7) | 0.25 / 0.40 | fuel load | 0.22–0.28 / 0.35–0.45 |
| SPAN_SHRUB, APRON_SHRUB | 0 / biome | 0 / 0 | fuel load | 0 |
| CANOPY (span..±CLEAR_M) | 0 in span | 0 | fuel load | 0 |
| BARE_DRAW_BELOW (render only) | — | h < 0.3 | hash | 0.2–0.4 |
| EXPOSURE_RADIUS (at mouth centre) | 15 (span mid) | 15 (mouth mid) | m | 12–15 |
| EXPOSURE_MULT → SHELTER_MULT | 1.5 | 0.25 | × | 0.15–0.4 |
| CRAWL_S | — | 2.0 | s | 1.5–2.5 |
| CLOSE_CALL_PEAK / POINTS | 0.18 / 50 | 0.18 / 50 | exposure / pts | — |
| MASS_HEIGHT [Pres] | RAISE 0.6–1.1 | 4–8 | m | 3–10 |
| MASS_DEPTH [Pres] | — | 6–12 | m | 4–15 |
| W_MIN, W_MAX, RAISE_*, MAX_STEP, THREE_FROM_W | as listed | deleted | — | — |
