# M4.9 architecture: Ember feel and real-world physics

**Owner request:** "a pass/audit on the physics of the game to make it more real-life", plus automatic ember pickup (shipped as `5dfc780`, see `decisions.md` E-1…E-8).

**Input:** `physics-audit.md`. The scope is the audit's §10 "Do now", items 1–8. Both stretch items (radiant reach per layer, and wind-driven spot distance with turbulence) are deferred to the start of the world expansion along with the §10 defer list. The owner wasn't available to choose a scope, so this follows the audit's recommendation.

**Principle:** keep the chase pace and fix the *shape*. Players read realism from relationships: downwind ≫ upwind > 0, uphill runs and downhill crawls, calm is lazy and gusts surge, water slows you, crowns need ladder fuel.

## Tracks (parallel, disjoint files)

| Track | Items | Owns |
|---|---|---|
| **F, Fire** | 1. `fireBehaviour.ts` + `FIRE_BEHAVIOUR` table + calibration test (lock current numbers first). 2. Wind curve and ROS cap, gust 1.7 → 1.5 with an asymmetric ramp. 3. Backing creep and backburn ROS 0.5×. 4. Slope. 6. Crown ladder `UP_TWO` → about 0.35 and a `SPOT_RATE` retune | `src/sim/fire.ts`, `src/sim/fireBehaviour.ts` (new), `src/sim/weather.ts` (gust only), `FIRE`/`FIRE_BEHAVIOUR`/`WIND` config blocks, fire/wildfire/weather tests |
| **M, Movement** | 5. Water drag for the fox and followers. 7. `BRAKE` 12, `JUMP_HOLD_MAX` 0.2, owlet load 0.07, **faster fox** (cruise 8.5, `MAX_SPEED` stays 16) | `src/sim/fox.ts`, `src/sim/followers.ts`, `src/sim/species.ts`, `FOX`/`MOVE`/`MOVE_M2`/`FOLLOWER` config, fox/follower/species tests |
| **P, Presentation** | 8. Smoke plume bending with wind, sprint stride and gallop suspension (no foot slide), rabbit cadence about 4 Hz, landing squash scaled by impact, embers drifting on wind, longer crown/trunk afterglow | `src/render/**` only. Reads Snapshot fields; **no sim changes** |

## Code-architecture rules (the code-review gate enforces these)

- **Rules tables, not branches.** All fire-behaviour constants live in `FIRE_BEHAVIOUR`. `fireBehaviour.ts` is pure: no state, no RNG, no wall clock. `fire.ts` calls it instead of inline maths. Species water behaviour goes on the `SPECIES` table, not in `if (kind === …)` branches.
- **Sim purity and determinism.** Any new randomness uses its own `deriveRng(seed, '<stream>')`; existing streams are never shifted. Fixed 60 Hz `dt`.
- **`world.ts` stays an orchestrator.** No new rules logic in it.
- **Presentation never feeds back into the sim.** Track P may only read the Snapshot, plus existing render-side state.
- Shared helpers: `render/three/colorMath.ts` for colour/easing.

## Guard rails (acceptance)

1. **Owner: "the fox needs to be a bit faster in general".** Fox cruise 7.5 → 8.5 m/s, push 10.5, dash peak about 13.5, `MAX_SPEED` stays 16. The fire matches: base wind 2.5 gives head-fire ROS 8.5 ± 0.5 m/s, so the chase *tension* is unchanged while the whole game moves faster.
2. Max wind plus max gust gives ROS < `MOVE.MAX_SPEED` − 1.5.
3. Backing ROS is > 0 at every wind, within 0.15–0.6 m/s.
4. Upslope 10° is about 2× flat; downslope ≤ 0.6× flat.
5. The fox wades at about 0.45× in streams.
6. GOLDEN in `world.test.ts` is re-pinned **at the end, in its own commit**, with the reason recorded. The 40-seed D7 invariant (`wildfire.test.ts`) stays green.
7. Seed check: the 200-seed survival median **time** stays within ±15% of before (distance rises with speed and is secondary) (script, not CI; numbers recorded in `decisions.md`).
8. Process: tsc plus scoped Vitest during the work, and the full Vitest run once at the end. No E2E (owner rule).

## Out of scope

Sub-cell ignition, per-biome fuel tables, under-canopy wind reduction, rain and moisture dynamics, drifts igniting fuel, and distance-based follower spacing. All of these go to the world expansion.
