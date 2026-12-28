# Refuges

[← Game design](../GAME_DESIGN.md) · Section numbers match the original single-file design doc, so references like "GAME_DESIGN §3.4" still point here.

## 3.5 Refuges
- **Types:** stream (M1, built); rock clearing and burnt meadow (M4); pond (M19). Specs below, added 2026-12-20 at the owner's request: *"add details for each of these in the right milestones so that they can be built."*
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
- **Scoring:** 100 × (1 + km) per animal, plus the backburn bonus within `PROTECT_RANGE`.
- **After banking (D6):** animals leave safely away from the fire.

**How to build it:**
- **Code:** add `kind: 'stream' | 'rock' | 'meadow' | 'pond'` to `RefugeDef`. Per-type tuning goes in a new `REFUGE_KINDS` config block. Per-type logic stays in pure functions in `refuges.ts`.
- **Renderer:** 3D draws each kind (`render/three/refuge.ts`); 2D uses a simple flat version.
- **HUD and copy:** keys like `refuge.<kind>.name` in `copy.ts` ("Stream", "Rocks", "Pond", "Burnt ground").
- **Tests:** each kind gets unit tests (banking, failing, capacity, generation determinism) and at least one [E2E] test.

| | **Stream** (built) | **Rock clearing** (M4) | **Burnt meadow** (M4) | **Pond** (M19) |
|---|---|---|---|---|
| **Core idea** | Soak in water; the fuel at the bank is the danger | No fuel to burn, but no water to cool you | A refuge *you create* by backburning | The big-haul refuge, hard to reach |
| **Where it comes from** | Terrain generation, every 220–380 m | Terrain generation: replaces about 1 in 3 streams from 600 m onward, never twice in a row | Created by the player: a burnt, no-longer-burning strip ≥ 14 m wide with no water | Terrain generation in wetland and valley biomes (introduced in M19), about 1 per biome segment, 14–22 m wide |
| **Capacity** | Follower line (max 6) | Max 4: the rocks are small | Max 6 | Follower line (max 6), same as a stream |
| **What threatens it** | Burning trees at the bank (exposure) | **Radiant heat only.** Banks have no trees within 6 m, so no flame contact, but exposure builds from any fire within 15 m at 1.5× the stream rate. Animals shelter on top, not soaked | **Smoulder heat:** low constant exposure of 0.05/s while the ground is < 20 s since burning. Fails if the wildfire reaches any unburnt pocket inside the strip | Dense brush ring: banks get 1.5× shrub fuel, so a hot approach. Boggy shallows slow the fox to 60% for the last 8 m |
| **How it banks** | Base rules | Base rules (including the 90 s safety valve), plus banking immediately once the fire front passes the rock's right edge | Base rules; the approach counts as burnt by construction. Banks when the wildfire front passes, or after 45 s (shorter valve) | Base rules, with a longer valve of 120 s because it's big |
| **Scoring** | Base | Base × 1.0, plus "Close call" if exposure peaked > 0.18 | Base × 1.2: you built it. Counts toward "Backburns held" | Base |
| **What it adds to play** | — | **Timing:** arrive just ahead of the fire, not early. Pairs with the hare in M25 | **Creation:** backburning becomes refuge-building, not just protection. The advanced move | **A place, not a rule:** the most beautiful refuge, reached through a boggy approach |
| **Visual and readability** | Water, ripples, huddle | Grey granite slabs with lichen and a few hardy grass tufts. Animals crouch on top. A shimmering heat haze grows with exposure | Pale ash ground with black stubble (as M3) and a soft dashed outline once it qualifies, with a one-time "Burnt ground. Safe for now" label. Wisps of smoulder fade as it cools | Wide still water with reeds and lily pads, plus a mud ring around it. Animals swim in the middle |
| **After banking** | Climb out onto the backburned bank and walk off across the burnt strip (D17, M9.98; was: swim downstream, D6) | Animals climb down off the rocks and walk off across the burnt ground (D17) | Animals walk off right across the ash | Animals swim to the far bank and slip into reeds |
| **New sounds** | — | Stone scrape on landing; rising tick of heat | Soft hiss of smoulder | Splash, frogs, reeds |
| **Key tests** | Existing | It can't fail from bank-tree flames; it fails if you wait with fire within 15 m for long enough; it banks when the front passes; it never spawns twice in a row | It qualifies only at ≥ 14 m wide, fully burnt and not burning; an unburnt pocket hit by fire fails it; smoulder decays; the score multiplier; [E2E] backburn → label → shelter → bank | The fox slows in the shallows; the longer valve; spawns only in wetland and valley biomes |

**Open questions for the M4 and M19 PMs** (defaults in brackets):
- Can animals shelter on rocks *and* a burnt meadow in the same run? [yes]
- Does the burnt-meadow refuge need you to *stop* on it, like water? [yes, grounded and standing still for 0.3 s]
- Do pond lily pads count as jumpable platforms? [no, decorative only]
