# M9.98: architecture

[← M9.98](README.md) · How the rock refuge becomes an outcrop with a shelter and a sparse apron, in the sim, the renderer and the measurement. Measured at kickoff on `main` (`c320d8f`). The heat numbers and the banking band are the physics consultant's ([physics-note.md](physics-note.md)); this document fixes the shapes and the seams.

## 1. Where it starts

| Place | What it holds |
| --- | --- |
| `config/rules/animals.ts` `REFUGE_KINDS.rock` | `FROM_X` 600, `W_MIN`/`W_MAX` 6–9, 2–3 boulders raised 0.6–1.1 m with a `MAX_STEP` of 0.35, `CLEAR_M` 6, `EXPOSURE_RADIUS` 15, `EXPOSURE_MULT` 1.5, `CAPACITY` 4, close call 0.18 / 50. `biomes/pine/gameplay.ts`: `ROCK_CHANCE` 1/3 |
| `sim/refugeTerrain.ts` | The rock row: plans the boulders (`RockBoulder`: `x0`, `x1`, `top`, `foot`), the column height is the boulder top, surface `slab`, `treeClearM` |
| `sim/terrain.ts` | `RefugeDef` (`boulders` for rocks); zero ground, shrub and canopy fuel in the span; no trees within `CLEAR_M` |
| `sim/refugeKinds.ts` | The rock rules: commit when grounded; exposure at the span's middle × 1.5; banks when the wildfire front reaches `x1`; close call |
| `render/three/refugeKinds/{rock,rockOutcrop}.ts`, `render/shared/perch.ts`, `render/three/content/generators/rock.ts`, `content/refuges/refuge-rock.json` | Boulder meshes on the sim heights, lichen, cracks, a moss skirt, tufts, the heat shimmer, the landing dust; followers perched on boulder tops |
| Tests | `terrain.test` (placement, fuel, trees), `refugeKinds.test` (commit, capacity), `refugeZone.test`, `rockFit.test`, `e2e/m4-refuges.spec.ts` (seed 6, refuge 2 is a rock at about x 730) |
| Pins that read rocks | `terrainParity` (seeds 1, 7, 42 and 1234 to 6 km, hashing boulders). Possibly `lateGame.parity` (chained refuges). GOLDEN ends at 340 m (none) |
| Measurement | `scripts/agents/run.mjs` reports whole-run totals only |

## 2. The new rock, in the sim

**Shape** (`RefugeDefOf<'rock'>`, replacing `boulders`):

```
x0 ────────────── span 20–30 m along the trail ────────────── x1
     apron (A m before)      [ shelter mouth sx0..sx1 ]      apron (A m after)
```

- `x0`, `x1`: the outcrop's extent along the trail, `SPAN_MIN`–`SPAN_MAX` (20–30 m, from the kind RNG stream).
- `shelter: { x0, x1 }`: the crack's mouth, about 3–5 m wide, placed by the kind RNG with at least `MOUTH_INSET` metres of rock on either side. It is where the line commits and where the animals huddle.
- `mass: { height, depth, seed }`: render-only shape parameters (how tall and how far back the rock runs, and a seed for the facets), carried on the def so the renderer and M16's authored rock read one source. The sim never reads them.
- **Ground:** the trail stays at the base height through the span (no raised boulders), so the fox runs past at ground level (decision 3). A low rock shelf (≤ the fox's step height) is allowed for the look, and the engineer records it if used.
- **Fuel:** in the span, no canopy and no shrub; thin, patchy ground fuel (grass and lichen) per column, with seeded bare holes. In the apron (`APRON_M` either side), canopy 0 and reduced shrub. Trees are cleared from `x0 − CLEAR_M` to `x1 + CLEAR_M`. All numbers come from the physics note, and the fire grid needs no new code: it already burns by fuel per column. If "low and patchy" needs a fire-grid change, the engineer stops and the architect decides.
- **Placement:** unchanged in rule (`FROM_X`, the biome's `ROCK_CHANCE`, never twice in a row). The slot takes the span's width in place of the stream's, and the main RNG sequence must not depend on the kind (the existing `streamW` draw stays).

**Rules** (`REFUGE_RULES.rock`):
- `canCommit`: the fox is grounded with its body over `shelter.x0 … shelter.x1`. The line peels off into the crack (followers walk to the mouth, then settle inside).
- `capacity`: the stream's (decision 4).
- `exposure`: radiant heat sampled at the mouth, times the shelter's cut (physics note). It replaces `EXPOSURE_MULT` 1.5. The approach danger comes from the existing follower fire rules on the way in, plus any crawl-in time the physics note sets.
- `extraBank`: the wildfire front passes `x1` (kept). Valve and close call: kept unless the physics note changes them.
- Pure functions in `refugeKinds.ts` and `refugeTerrain.ts`, as today. New numbers go in `REFUGE_KINDS.rock` with meta (labels and ranges), and old keys are deleted (`W_MIN`, `W_MAX`, `RAISE_*`, `MAX_STEP`, `THREE_FROM_W`, `EXPOSURE_MULT`, `RockBoulder`), each recorded in the decisions.

## 3. The new rock, on screen

- **The outcrop** (`refugeKinds/rockOutcrop.ts`, rewritten; the `refuge-rock` content generator builds it from the def):
  - a faceted granite mass rising `mass.height` above the trail and running `mass.depth` back from it, with jointed blocks, a stepped face and weathering, in D13's painterly realism within the procedural style;
  - lichen and moss on the shaded faces;
  - a dark, readable crack mouth at trail level with an overhang lip.
  It must read as a landmark from the moment it enters the view. The art director (designer agent) sets the target and checks close-ups at 1× and 2×, in calm and fire light, on every tier.
- **The apron:** sparse grass tufts, bare soil and lichen patches on the near side and around the mouth, matching the sim's patchy fuel. The fire there draws low (ground fire), never in crowns, which follows from the fuel. The engineer confirms it visually and in diagnostics.
- **The followers go in:** on commit, each follower walks to the mouth and into the crack, then settles in it partly visible (heads, ears and eyes catching light), so the player sees them sheltered. This replaces the boulder-top perch (`perch.ts` rock branch). It is posed through the existing follower state path (`actors/followers.ts`), with no sim change beyond the commit point.
- **Effects:** the heat shimmer moves to the mouth and is scaled by the sheltered exposure. The landing dust and stone scrape play at the mouth.
- **Distance:** the ground is built 160 m ahead and refuge effects 120 m ahead. The outcrop's mesh is built with the ground, so it shows before the effects do. The engineer checks the framing shows it from far enough to read as a landmark and records the distance.
- **Budget:** one or two draw calls added per visible rock through the shared batches, and triangles within each tier's budget (tech.md). The M9.8 overlay must hold every tier's frame target with a rock and fire on screen.

## 4. Work packages

| WP | What | Done when |
| --- | --- | --- |
| 0 | **Baselines:** bank rates per kind on a seeded batch (needs WP-1's measurement on today's code); the frame times per tier at a rock with the M9.8 overlay; the "before" screenshots for the side by side | Numbers in the README |
| 1 | **Measurement:** per-kind refuge outcomes in `src/agents/ember/` (banked, failed, reached late; counts and rates by kind), reported by a script (`scripts/m998-bank-rates.mjs`) over a fixed seed list, autopilot policy | It runs on main and on the branch with the same seeds and reports per kind |
| 2 | **Sim:** the new def, generator, fuel and rules, tests first (placement, span, shelter, fuel pattern, commit at the mouth, capacity, sheltered exposure, banking) | Unit tests pass; `terrainParity` re-pinned in its own commit with a diff of rock defs only (decision 6); GOLDEN unchanged; other pins checked |
| 3 | **Render:** outcrop, apron, crack mouth, followers crawling in, effects; authored-rock fit test and the content generator updated | Close-ups checked by the art director; render parity re-pinned only if a rock is in its runs (own commit, with the reason) |
| 4 | **Tuning:** the physics consultant's numbers in; the batch shows rocks banking within the band of streams | Rates reported before and after |
| 5 | **E2E:** `m4-refuges` (seed and x of the rock may move; find a seed that still meets one and record it), plus a spec that followers end inside the shelter and that the rock banks when the front passes | CI green |
| 6 | **Docs:** `refuges.md` rock column, D16 status, `fidelity-audit.md` rock lines, `tech.md` if contracts changed, M16 A3's rock row (the authored rock's new shape) | No live doc describes the boulder strip as current |
| 7 | **Side by side:** before and after, same seed and moment, calm and with fire alongside, on a localhost page (not committed) | The owner signs off (decision 7) |

## 5. Out of scope

- The climb-down after banking (M9.99).
- The authored rock (M16 A3).
- The heat-tick sound.
- Any other refuge kind.
- New fire-grid behaviour (§2's stop rule).
