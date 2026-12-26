# M7 Biome-ready config: summary

**Status:** ✅ Shipped. E2E awaits the first CI run of `game/m7`. Frame-time parity holds (`m495-perf`, below).
- **Tests:** 2204 unit tests (88 files), including two new pinned parity tests (terrain P3, config values P4) written against the untouched code before anything moved, a tests-only biome that blends with pine in the sim, 3D, 2D and audio, and a layering guard.
- **Code review:** no significant issues. **QA:** no product bugs; two test gaps fixed by QA, record-keeping and yardstick findings resolved in [decisions 23–26](decisions.md).
- **Scope:** refactor plus the biome registry. `src/sim` behaviour is unchanged and GOLDEN wasn't re-pinned; every P1–P4 pin is identical to its first version.
- **Skipped files:** no design spec or copy, because M7 has no UI, visuals or strings.
- **tech.md:** reviewed and updated (§5.1 layer table and biomes, §5.3 fire tables, §5.9 parity, §5.10 budgets, §5.11 adding a biome, §5.11.1 module map).

## What changed

- **`src/config.ts` is gone.** Global tuning is split by the system that reads it into `src/config/{engine,world,fire,fox,animals,view,ui,audio}.ts`, and renderer art into `src/config/art/{sky,ground,trees,fire,actors}.ts` (`SKY_ART`, `GROUND_ART`, `TREE_ART`, `FIRE_ART`, `ACTOR_ART`, key names unchanged). No barrel; `config/` imports only `config/`.
- **Rules tables are the single source.** Config `SPECIES` merged into `sim/species.ts`; `FIRE_BEHAVIOUR` and the fuel-physics part of `FIRE` became pine's `FireTable` (`PINE_FIRE`).
- **Biome registry (`src/biomes/`).** `schedule.ts` (`BiomeSchedule`, `PINE_ONLY`, `blendAt`, `pickSide`, `validateSchedule`), `sampler.ts` (`BiomeSampler`), `gameplay.ts` (`BiomeGameplay`, `FireTable`, `BIOME_GAMEPLAY`, `mixGameplay`), `presentation.ts` (`BiomePresentation`, `BIOME_PRESENTATION`, `mixPresentation`, `mixRgbLinear`), and pine as the first entry in `pine/{gameplay,presentation,fire}.ts`.
- **Sim wiring.** `World` takes `biomes` (default `PINE_ONLY`), builds a gameplay sampler for `Terrain` (one `at()` per column, before any draw), refuge placement and the director's wind multiplier, and reads the fire table once per world.
- **Render and audio wiring.** The 3D `Frame` carries `look` (the presentation at the fox); the Pixi renderer and `GameAudio` hold their own samplers; trees pick a biome side per tree. Samplers are rebuilt only for a new schedule.
- **Guards.** `layering.guard.test.ts` fails if the sim imports the presentation half, if `biomes/` imports a layer or a graphics library, or if `config/` imports outside itself. The presentation mixer's colour/scalar classification is exhaustive and test-enforced ([decision 26](decisions.md)).

## Line counts

Production = `src/**/*.{ts,tsx}` excluding `*.test.*` and `*.fixture.*` (criterion 41).

| File or group | Before (WP-0) | After | Goal |
| --- | --- | --- | --- |
| `src/config.ts` | 1,392 | **deleted** | split, no barrel ✅ |
| `config/engine.ts` · `world.ts` · `fire.ts` · `fox.ts` | — | 36 · 63 · 66 · 135 | ≤ 250 ✅ |
| `config/animals.ts` · `view.ts` · `ui.ts` · `audio.ts` | — | 95 · **158** (largest) · 61 · 100 | ≤ 250 ✅ |
| `config/art/sky.ts` · `ground.ts` · `trees.ts` · `fire.ts` · `actors.ts` | — | 84 · 143 · 134 · 70 · 141 | ≤ 250 ✅ |
| `biomes/schedule.ts` · `sampler.ts` · `gameplay.ts` · `presentation.ts` | — | 65 · 51 · 131 · 133 | ≤ 250 ✅ |
| `biomes/pine/gameplay.ts` · `presentation.ts` · `fire.ts` | — | 31 · 85 · 49 | ≤ 250 ✅ |
| `biomes/testBiome.fixture.ts` (tests only) | — | 122 | — |
| `game/loop.ts` (hub) | 239 | 239 | ≤ WP-0 ✅ |
| `render/three/ThreeRenderer.ts` (hub) | 198 | 198 | ≤ WP-0 ✅ |
| `render/three/actors.ts` (hub until M9) | 847 | 850 | ≤ WP-0 (accepted: import split only, [decision 24](decisions.md)) |
| Production `src/**` | 35,031 | 35,633 | **+1.72%** (≤ 2% ✅) |
| Test lines (no goal) | 14,986 | 16,161 | — |

## Adding a biome after M7

A biome that uses existing systems is data only; no sim, renderer or hub edits.

1. Create `src/biomes/<id>/gameplay.ts` exporting a `BiomeGameplay` (fuel loads, moisture, terrain `shape`, refuge mix incl. `ROCK_CHANCE`, wildlife spacing, `wind.MULT`), with `fire` set to its `FireTable`.
2. Create `src/biomes/<id>/fire.ts` with the biome's `FireTable` (copy `PINE_FIRE`'s shape). Until M17 adds the per-column pick, only biome 0's table is read.
3. Create `src/biomes/<id>/presentation.ts` exporting a `BiomePresentation` (sky, light, fog, haze, ground colours, `ATMOS` for 2D, `vegetation.shares`, `ambience`).
4. Add one row keyed `<id>` (`BiomeId` is a string) to each of `BIOME_GAMEPLAY` (`biomes/gameplay.ts`) and `BIOME_PRESENTATION` (`biomes/presentation.ts`).
5. Put the biome in the production schedule in `biomes/schedule.ts` (e.g. `{ cycle: ['pine', '<id>'], lengthM: 1500, transitionM: 240 }`).
6. A **new presentation field** goes into the type, every biome's entry, and exactly one of `COLOURS` or `SCALARS` in `presentation.ts`; `registry.test.ts` fails otherwise.
7. Copy the shape of `testBiome.fixture.ts` / `sim/biome.test.ts` / `render/three/biomeLook.test.ts` to prove the blend.

A new **system** (habitat, an encounter stream, new scenery layers) is built once in its own milestone against the blend contract ([architecture §5.4](architecture.md#54-the-contract-later-milestones-fill-with-data)), and is data from then on.

## The blend model

Biomes repeat along x in a fixed cycle; each transition is 240 m. Three rules, none of which uses `Rng` ([architecture §5](architecture.md#5-blending)):

1. **Mix:** numbers lerp by `t` (colours in linear light, rounded to 8-bit sRGB; integer bounds rounded). Each draw still consumes one random number, so seeds don't shift.
2. **Blend outputs:** terrain height is `hA·(1−t) + hB·t`, each from its own biome's shape.
3. **Pick:** placed items (trees today) choose side a or b with `pickSide(blend, id)`, so P(b) = t; discrete sets are never lerped.

At a pure position the sampler returns the registry object itself, so pine-only runs read the same numbers as before. Fire tables are never mixed.

## Budgets

| | Before (WP-0) | After |
| --- | --- | --- |
| Bundle, 3D load path (gzip -9; index + ThreeRenderer + `weather`) | 339,116 B | +2.87 kB, of which **+1.14 kB** is M7's own code; the rest is `GROUND_ART` moving out of the shared `weather` chunk. Accepted ([decision 23](decisions.md)) |
| Bundle, 2D load path (index + Pixi Renderer + `weather`) | 206,933 B | **−2.18 kB** |
| Budget method | named chunks | per load path from now on ([decision 23](decisions.md)) |
| Chunk names | 15 | same 15 |
| Frame time (`m495-perf`) | No case consistently outside ±5% | ✅ 3 alternating `main`/M7 pairs, run only when the 1-min load was < 15 (6–14): high 1× calm 35.4 → 33.8 ms, high 1× fire 37.0 → 33.1, high 2× calm 49.4 → 45.6, high 2× fire 48.9 → 46.2, medium calm 26.3 → 24.0, medium fire 28.5 → 27.3, low mobile calm 11.4 → 12.7 (rounds +12%, −16%, +46%: one outlier), low mobile fire 12.8 → 12.3. No case slower in all three rounds; draw calls identical (54/47/24). Run locally as a dev script under decision 9, as in M6. A first attempt was discarded: the load average hit 76 from another process mid-run |
| Import cycles (madge) | 3 | same 3, none in `config/` or `biomes/` |

WP-0 baselines (criterion 4) were reconstructed by QA from a worktree at `0262a38`; see [qa-report.md](qa-report.md).

## Pipeline

| Role | Output |
| --- | --- |
| Architect | [architecture.md](architecture.md): config inventory, module layout, registry and blend design, fire tables, parity plan, WPs 0–H |
| PM | [pm-spec.md](pm-spec.md): 51 acceptance criteria |
| Engineers | WP-0 to WP-G (parity pins, config split, biome core, sim and render wiring, test biome), then the fix pass (exhaustive colour/scalar classification) and WP-H docs |
| QA | [qa-report.md](qa-report.md): 18 edge-case tests, parity provenance, baselines; no product bugs |
| Code review | No significant issues; the mixer classification gap was hardened ([decision 26](decisions.md)) |

## Still open

- **First CI run** of `game/m7` for the existing visual E2E specs (criterion 9).
- ~~`m495-perf`~~ done (criterion 45): parity holds.
