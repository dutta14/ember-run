# M4.9 Ember feel and real-world physics: summary

**Status:** ✅ Shipped. 920 unit tests pass, tsc (app and scripts) is clean, and the build succeeds. Art-director motion gate: **SHIP WITH NOTED P1s** (`motion-review.md`). Code review: 3 bugs and 5 architecture items, all fixed. E2E specs authored in `e2e/m49-embers.spec.ts` and `e2e/m49-physics.spec.ts`; TypeScript checked, verified green on GitHub-hosted CI in M4.92 ([CI run 51240380175](https://github.com/dutta14/ember-run/actions/runs/51240380175)). Owner playtest pending.

**Owner asks:**
- "picking up the ember should be automatic instead of E. Only releasing the ember should be E"
- "a pass/audit on the physics of the game to make it more real-life"
- "the fox needs to be a bit faster in general, it's a fox after all"
- "when the deer jumps, its legs are flailing and looks like walking in the air"

**Process:** a physics audit (`physics-audit.md`, read-only) → architecture (`architecture.md`; scope = the audit's items 1–8, because the owner wasn't available to choose) → three parallel tracks (Fire, Movement, Motion) → a gameplay fix (stop-and-wait survival) → the art-director motion gate → code review with a bug gate and an architecture gate → a fix pass → the GOLDEN re-pin in its own commit.

## What changed

| Area | Change |
|---|---|
| **Embers** | Pickup is automatic: run or jump through a drift, or pass within 2.5 m of flames. E only drops. A 1.5 s lockout after a drop stops the fox re-grabbing its own backburn. Drift reach is a column, so jumping over a landed drift takes it. The copy now says "E drop ember" and the touch button says "Drop". (`decisions.md` E-1…E-8) |
| **Fox speed** (owner) | Cruise 7.5 → **8.5 m/s**, push 10.5, dash peak 13.5. `MAX_SPEED` stays 16. Followers scaled to match. |
| **Fire: wind** | A sublinear wind curve: calm fire is lazy (about 1 m/s), base wind 2.5 gives 8.55 m/s (matching the fox), and gusts surge (×1.5, ramping in 1.2 s and out over 3 s). **There is a hard 14 m/s ceiling on actual spread for every fuel**, so the fire can never outrun the fox. |
| **Fire: backing and backburns** | Fire now creeps upwind at 0.15–0.55 m/s in any wind, so backburns widen *toward* the wildfire. Backburns run at about 0.5× the wildfire's speed. |
| **Fire: slope and crowns** | Uphill 10° is about 2× flat; downhill about 0.5×. Lone trees need shrub ladder fuel to torch, so deer trampling becomes a firebreak tool. Spotting was retuned so it stays about as frequent. |
| **Heat** | Standing in wildfire flames is lethal in about 1.1 s (grounded only; your own backburn is exempt). Stopping and letting the fire pass no longer works: the fox dies in 40/40 seeds, against 23/40 mid-pass and 31/40 before M4.9. |
| **Water** | The fox wades at 0.45× (3.8 m/s), with a weaker jump from water. Followers wade per species (rabbit 0.4, deer 0.55, owlet 0.4) via `SPECIES`. |
| **Movement tweaks** | Brake 16 → 12 (a stop in 0.71 s), a full-hold jump apex of 2.0 m (was 2.47), and a lighter owlet load (two owlets cost −14%, was −24%). |
| **Motion** (presentation only) | Airborne poses: the deer pushes off, tucks and reaches to land, with no air-walking. Stride and cadence follow ground speed with no foot sliding, including a gallop suspension phase. Rabbits hop at about 4 Hz. Landing squash scales with impact. The smoke plume bends progressively with wind. Embers drift on the wind. Afterglow is longer (trunks 30 s, crowns 10 s). The fox steps cleanly out of streams. |

## Code architecture

- **`src/sim/fireBehaviour.ts`** (new, pure) + the **`FIRE_BEHAVIOUR`** rules table. It holds wind, slope, backing, backburn and `capArrival`; `fire.ts` calls it. The calibration test covers the fuel corners (`GRASS_MAX`, `MOISTURE_MIN`, `DRYNESS_MIN`, shrub).
- **Water:** a `MEDIA` table in `fox.ts` and `SPECIES[k].water`, with no species branches.
- **Heat:** `FOX.IN_FIRE_BASE` is a per-fire-kind table, not a branch.
- **Render:** `render/three/species/gait.ts` (new) holds `stepAir`, the fox gait and leg solve, stride and airborne poses, shared by all species through the builder tables. `actors.ts` is 847 lines, down from 902 mid-pass. Smoke and motion tuning are in `ART.PLUME` / `ART.MOTION`.
- **Determinism:** no new RNG streams; existing streams are untouched. GOLDEN was re-pinned in its own commit (fewer steps to 340 m, because the fox is faster).
- **Tooling:** the seed check (`scripts/m49-seed-check.check.ts`) runs outside CI. `tsconfig.scripts.json` type-checks the scripts through `npm run typecheck`. `@types/node` added for dev only.

## Guard rails (results)

| Rail | Result |
|---|---|
| Base-wind ROS 8.5 ± 0.5 | ✅ 8.55 on calibration fuel. On average grass late in a run (driest), 10.0, under the fox's push of 10.5 |
| Max wind + gust ROS < `MAX_SPEED` − 1.5 (14.5) | ✅ ≤ 14 on every fuel (hard ceiling) |
| Backing ROS > 0 at all winds | ✅ 0.15–0.55 m/s |
| Slope: up 10° about 2×, down ≤ 0.6× | ✅ 1.99× / 0.43–0.58× |
| Seed check, survival-time median within ±15% (200 seeds) | ✅ hands-off −5%, hold-right +12%. Deaths during gusts fell (56 → 35, 91 → 49) |
| 40-seed D7 invariant | ✅ |

## Logged P1s (carried forward)

1. Followers clip through the fox during a dash.
2. Rocks glow salmon at the fire line again (the M4.5 fix regressed or was never fully done).
3. Raised ash ledge at the stream bank, and a light band across ash in fire (carried from M4.5).
4. Calm-air ROS is 1.05 m/s (target 0.8–1.0); the setting sits on a knife edge, so it was left as is.
5. Max-grass, min-moisture patches can still reach about 13–14 m/s locally at base wind (under the cap, but above cruise).
6. The deer's feet slide again above about 14 m/s; the 2D fallback plume doesn't bend; the crown afterglow (10 s) wasn't verified on screen.
7. Two back-to-back toasts when an ember expires right next to the fire (decision E-8).

**Deferred to the world expansion:** sub-cell ignition, per-biome fuel tables, under-canopy wind, rain and moisture, drifts igniting fuel. The stretch items (radiant reach per layer, wind-driven spotting distance) go to the start of the world expansion.

## Files

- `physics-audit.md`
- `architecture.md`
- `decisions.md`: E-*, M-*, P-*, F-*
- `motion-review.md`
- `screens/`: local only
