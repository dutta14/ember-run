# Refuges

[← Game design](../GAME_DESIGN.md) · Section numbers match the original single-file design doc, so references like "GAME_DESIGN §3.4" still point here.

## 3.5 Refuges
- **Types:** stream (M1, built); rock (M4, rebuilt as an outcrop with a sheltering crack in M9.98, D16) and burnt meadow (M4); pond (M19). Specs below, added 2026-12-20 at the owner's request: *"add details for each of these in the right milestones so that they can be built."*
- **States:** idle → sheltering → banked (saved) or failed (the animals scatter).
- **When a refuge fails:** if it gets too hot, because trees right at the bank burn hard, the animals scatter.
- **When a refuge banks:** once all the ground to its left has burnt and the fire has passed.
- **Why backburning matters:** a backburn 8–25 m before the stream removes the fuel near the bank. That's how a dangerous refuge becomes safe. The main strategy depends on this.

### 3.5.1 Refuge types: build specs

**What every type shares** (today's stream rules in `src/sim/refuges.ts`, which become the base for all types):
- **Joining:** a refuge holds the follower line when the fox lands on it (grounded, not mid-leap).
- **States:** idle → sheltering → banked or failed.
- **Banking:** banks when the approach (`REFUGE.APPROACH` = 40 m to its left) has fully burnt and nothing has burned within `SAFE_RADIUS` for `CLEAR_TIME`. It also banks via the `fireHeld` rule, or via the `SAFETY_VALVE` (90 s) on current exposure.
- **Failing:** fails when exposure > `FAIL_EXPOSURE` (0.22) for `FAIL_TIME` (0.6 s).
- **Cover from the pre-heat (M13.5):** while the fox stands in the shelter zone of a refuge that hasn't failed (a rock's crack mouth; a stream's or meadow's `[x0, x1)`, the same span where its animals count as sheltered; `inShelter` in `src/sim/refugeKinds.ts`), the radiant pre-heat (§3.6) adds nothing, so waiting out the front in a refuge stays survivable. Flame exposure still applies ([M13.5 decision 41](../milestones/m13.5/decisions.md)).
- **Scoring:** 100 × (1 + km) per animal, plus the backburn bonus within `PROTECT_RANGE`.
- **After banking (D17, M9.99; was D6):** animals leave over the burnt ground, away from the trail (−z), and fade; nobody swims off. Drawn by the renderer only (`actors/leavers.ts`), so the sim is unchanged.

**How to build it:**
- **Code:** add `kind: 'stream' | 'rock' | 'meadow' | 'pond'` to `RefugeDef`. Per-type tuning goes in a new `REFUGE_KINDS` config block. Per-type logic stays in pure functions in `refuges.ts`.
- **Renderer:** 3D draws each kind (`render/three/refuge.ts`).
- **HUD and copy:** keys like `refuge.<kind>.name` in `copy.ts` ("Stream", "Rocks", "Pond", "Burnt ground").
- **Tests:** each kind gets unit tests (banking, failing, capacity, generation determinism) and at least one [E2E] test.

| | **Stream** (built) | **Rock outcrop** (M4; rebuilt M9.98) | **Burnt meadow** (M4) | **Pond** (M19) |
|---|---|---|---|---|
| **Core idea** | Soak in water; the fuel at the bank is the danger | A crack in a big bare outcrop blocks the radiant heat; thin fuel around it burns low. The danger is arriving late | A refuge *you create* by backburning | The big-haul refuge, hard to reach |
| **Where it comes from** | Terrain generation, every 180–320 m in pine (220–380 before M13.5) | Terrain generation: replaces about 1 in 3 streams from 600 m onward, never twice in a row. 20–30 m along the trail, a 4 m crack mouth at least 6 m in from either end, an 8 m thin-fuel apron either side and no trees within 18 m of either edge | Created by the player: a burnt, no-longer-burning strip ≥ 14 m wide with no water | Terrain generation in wetland and valley biomes (introduced in M19), about 1 per biome segment, 14–22 m wide |
| **Capacity** | Follower line (max 6) | No cap (M9.98 decision 4): the crack holds the whole line; the limit is timing | Max 6 | Follower line (max 6), same as a stream |
| **What threatens it** | Burning trees at the bank (exposure) | **Arriving late.** No canopy near it, so no flame contact. Radiant heat is sampled at the mouth over 15 m; inside the crack the line takes 0.25× of it, except for `CRAWL_S` (1.75 s) after the latest animal crawls in, when it takes the full open heat | **Smoulder heat:** low constant exposure of 0.05/s while the ground is < 20 s since burning. Fails if the wildfire reaches any unburnt pocket inside the strip | Dense brush ring: banks get 1.5× shrub fuel, so a hot approach. Boggy shallows slow the fox to 60% for the last 8 m |
| **How it banks** | Base rules | Base rules (including the 90 s safety valve), plus banking immediately once the fire front passes the outcrop's right edge (`x1`) | Base rules; the approach counts as burnt by construction. Banks when the wildfire front passes, or after 45 s (shorter valve) | Base rules, with a longer valve of 120 s because it's big |
| **Scoring** | Base | Base × 1.0, plus "Close call" if exposure peaked > 0.18 | Base × 1.2: you built it. Counts toward "Backburns held" | Base |
| **What it adds to play** | — | **Timing:** get the line into the crack before the fire is alongside; once inside it holds. Pairs with the hare in M25 | **Creation:** backburning becomes refuge-building, not just protection. The advanced move | **A place, not a rule:** the most beautiful refuge, reached through a boggy approach |
| **Visual and readability** | Water, ripples, huddle | A granite tor rising 4–8 m above the trail and running back into the scenery, with a dark crack at trail level; bare grus and sparse straw tufts on the apron. Animals crawl into the crack and stay visible there. Fire on the apron is low and broken; rings, glints, shimmer, marker and inset sit at the mouth | Pale ash ground with black stubble (as M3) and a soft dashed outline once it qualifies, with a one-time "Burnt ground. Safe for now" label. Wisps of smoulder fade as it cools | Wide still water with reeds and lily pads, plus a mud ring around it. Animals swim in the middle |
| **After banking** | Climb out onto the backburned bank and walk off across the burnt strip (D17, M9.99; was: swim downstream, D6) | Animals come out of the crack and walk off across the burnt ground (D17, M9.99) | Animals stand up where they sheltered and walk off across the ash, away from the trail (−z), then fade (D17, M9.99) | Animals swim to the near bank, climb out onto the burnt ground, shake dry like a stream's and walk off over it (D17; built at M19) |
| **New sounds** | — | Stone scrape at the mouth on entering (no heat tick: dropped at M9.98) | Soft hiss of smoulder | Splash, frogs, reeds |
| **Key tests** | Existing | No canopy burns within `CLEAR_M`; the sheltered heat (0.25×) and the crawl window; it banks when the front passes `x1`; it never spawns twice in a row; bank rate within decision 11's band of streams (`scripts/m998-bank-rates.mjs`); [E2E] the line ends inside the crack, drawn there (`m998-rock-shelter`) | It qualifies only at ≥ 14 m wide, fully burnt and not burning; an unburnt pocket hit by fire fails it; smoulder decays; the score multiplier; [E2E] backburn → label → shelter → bank | The fox slows in the shallows; the longer valve; spawns only in wetland and valley biomes |

**Open questions for the M4 and M19 PMs** (defaults in brackets):
- Can animals shelter on rocks *and* a burnt meadow in the same run? [yes]
- Does the burnt-meadow refuge need you to *stop* on it, like water? [yes, grounded and standing still for 0.3 s]
- Do pond lily pads count as jumpable platforms? [no, decorative only]
