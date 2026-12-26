# M7 Biome-ready config: architecture

[Roadmap row](../../ROADMAP.md) | [tech.md §5.11](../../design/tech.md#511-change-rules-and-extension-points) | [world.md §3.8](../../design/world.md) | [M6 architecture](../m6/architecture.md)

**Goal.** Replace `src/config.ts` (1,392 lines, 39 exports, imported by 158 files) with small typed modules grouped by reader. Add a **biome registry**. Each biome entry has a `gameplay` half that the sim reads and a `presentation` half that the renderers and audio read. Pine forest becomes the first entry with every value unchanged. M7 also defines the blend model, so in M17 a biome built on existing systems needs only data.

**Yardstick (proposed, Q3):**
- No module under `src/config/` or `src/biomes/` is over **250 lines**.
- `src/config.ts` is **deleted**. No re-export barrel replaces it.
- Production `src/**` (35,031 lines, excluding tests) grows by **≤ 2%**.
- The three parity guards keep their pinned values (§6).

**Lane:** Game only. There is no asset work, so there is no Asset requests table.

**The one design rule.** Blending never draws from an `Rng`, and a pure (unblended) position returns the registry object itself. A pine-only world therefore reads the same numbers, in the same order, with the same draws as today. Bit-for-bit parity follows from the structure, not from tuning.

## 1. Kickoff check: roadmap and specs vs decisions and playtests

No playtest since M4.96 touches config or biomes. Owner playtests for M2–M4.9 are still pending and raise nothing here. No decision in D1–D12 or in the log through 2026-12-24 conflicts with M7. The items below come from comparing the roadmap with the specs and the code. K2–K6 need the owner; K1 and K7–K10 are drift to fix in WP-H.

| # | Conflict or gap | Recommendation |
| --- | --- | --- |
| K1 | The row says `config.ts` is "about 1,100 lines". It is 1,392 lines with 39 exports and 158 importing files (sim 38, render 83, game 19, ui 9, audio 7, e2e 2, counting tests) | Fix the number in WP-H. Drift only |
| K2 | The row puts **fuel models** in the gameplay half. The M17 row assigns "**per-biome fuel and fire tables** (Rothermel-lite ROS per fuel model, residence time, under-canopy wind)" to M17, deferred from the M4.9 physics audit. Making `FIRE`/`FIRE_BEHAVIOUR` per-biome in M7 would add a per-cell lookup to the `fire.ts` hot path and do M17's physics work early | M7's gameplay half holds **fuel loads** (grass, shrub, canopy and tree ranges), **moisture**, **terrain shape**, **refuge mix**, **wildlife spacing** and a **wind multiplier**. Fire-behaviour tables stay global rules tables. M17 adds `fuelModel` to the half and a per-column model index. That is sim code, which the M17 row already scopes. **Q1** |
| K3 | The row says "rules tables (`SPECIES`, `REFUGE_RULES`, `FIRE_BEHAVIOUR`, …) stay the single source". Today `SPECIES` exists twice: numbers in `config.ts:1356` and rules in `sim/species.ts:45`, which imports the first as `TUNE`. `FIRE_BEHAVIOUR` is a rules table stored in `config.ts:119` whose only reader is `sim/fireBehaviour.ts` | Merge config `SPECIES` into the `sim/species.ts` rows. Move `FIRE_BEHAVIOUR` into `sim/fireBehaviour.ts`. Biome entries never restate a rules-table number. **Q2** |
| K4 | Done-when: "adding a biome means … no edits to sim or renderer code". Several biome features are **new systems** with no code yet: habitat (an animal appears only in its biome and the transition zone, world.md §3.8.2), the seeded per-biome encounter on its own RNG stream (§3.8.1), rain relief at boundaries (M17), per-biome soundscapes (M24.1), undergrowth sets (M16.1), and the ridgeline pond and big jumps (M19) | Read the criterion as: **a biome that uses existing systems needs only a registry entry.** Each new system is built once, in its own milestone, against the M7 blend contract (§5.4), and from then on also needs only data. M7 adds no speculative hooks for those systems (knip rule). **Q4** |
| K5 | The presentation half is defined as "palette, vegetation set, ground materials, ambience". Many `ART` values are baked once at construction: the grade LUT, ridge vertex colours, grass geometry, sky cloud constants, species crown ramps and the sun direction. Making them blend means rebuilding GPU resources | Only values that are read **per frame** or **per placed item** become per-biome (§2.2 lists them exactly). Everything else stays global. "Ground materials" in M7 means ground **colours** (`GROUND`). Promoting a baked value later is a renderer change, which the milestone that needs it owns. **Q5** |
| K6 | M17's done-when is "no seams". In M7 the palette blends at the fox's x for the whole view, so ground 40 m ahead shows the colour at the fox. Placed items (trees) blend at their own x | With a transition of **240 m**, about 3× the calm view width, the view-wide palette changes by at most about 0.3 of a full blend per screen. That reads as gradual. If M17's art gate finds a seam, M17 adds a per-column ground tint (a renderer change). **Q6** |
| K7 | AGENTS.md (game engineer) says gameplay numbers live in "rules tables and config.ts (moving to typed biome and content modules in M7)". tech.md §5.1, §5.11 ("A biome: Gameplay data: `config.ts`, then the M7 biome registry…") and §5.11.1 name `config.ts` | Expected drift. WP-H rewrites them |
| K8 | Presentation values also live **outside** `config.ts`: the M1 palette in `render/shared/palette.ts:32–59` (`SKY`, `PARALLAX`, `HAZE`, `TERRAIN_COLORS`), a foliage ramp literal in `render/three/lighting.ts:48` (`0x2f5a40, 0x3c4030, 0x2c1c18`) and the wind-bed literals in `audio/scene.ts:113–114` (−40 dB, 320 Hz) | These are palette and ambience by the row's definition. They move into the pine presentation entry unchanged (§2.2) |
| K9 | `ART.TREE.shares` already gives the pine forest 10–15% aspen per row | No conflict: the pine vegetation set moves as it is. The M17 aspen grove is a different share table. Note only |
| K10 | M11 may replace live-`World` renderer reads with snapshots (tech.md §5.10) | The schedule is pure, immutable data on `World` (`world.biomes`). Renderers build their own sampler from it, so a snapshot only has to carry the schedule. Note only |

## 2. Inventory of `src/config.ts`

### 2.1 Every export

Layers read the export in production code (tests in brackets). Class: **G** gameplay (sim), **P** presentation, **E** engine/tuning, **U** UI/feel. Per-biome **B**, global **—**, or split (part per-biome).

| Export (lines) | Size | Read by | Class | Per-biome? | Target |
| --- | --- | --- | --- | --- | --- |
| `SIM` (8–20) | 13 | game, render, sim | E | — | `config/engine.ts` |
| `LAYER`, `LAYERS` (22–23) | 2 | sim, render, pixi | E | — | `config/engine.ts` |
| `WORLD` (25–38) | 14 | sim | G | — | `config/world.ts` |
| `TERRAIN` (40–83) | 44 | sim ×3; render ×2 (`WATER_DEPTH` only) | G | **split** | per-biome keys → `BiomeGameplay` (§4.2); rest → `config/world.ts` |
| `FIRE` (85–117) | 33 | sim, render | G | — (K2) | `config/fire.ts` |
| `FIRE_BEHAVIOUR` (119–146) | 28 | `sim/fireBehaviour.ts` only | G rules | — (K2) | into `sim/fireBehaviour.ts` (K3) |
| `FOX` (148–198) | 51 | sim, ui | G | — | `config/fox.ts` |
| `MoveTuning`, `MOVE`, `MOVE_M2` (200–252) | 53 | sim | G | — | `config/fox.ts` |
| `LANDING` (254–259) | 6 | sim | G | — | `config/fox.ts` |
| `EMBER` (261–280) | 20 | sim, ui, audio | G | — | `config/fox.ts` |
| `FOLLOWER` (282–295) | 14 | sim, render | G | — | `config/animals.ts` |
| `REFUGE` (298–308) | 11 | sim, game, render | G | — | `config/animals.ts` |
| `REFUGE_KINDS` (311–354) | 44 | sim, render | G | **split** | `rock.CHANCE` → `BiomeGameplay.refuges` (refuge mix); rest → `config/animals.ts` |
| `DIRECTOR` (356–373) | 18 | sim, audio | G | — | `config/fire.ts`. The wind multiplier is new and per-biome (§4.2) |
| `SCORE`, `ObjectiveId`, `ObjectiveDef`, `LEVEL_1_OBJECTIVES` (375–394) | 20 | sim, game, ui | G | — | `config/world.ts` |
| `RENDER` (396–415), `FRAMING` (417–451), `INSET` (453–480) | 83 | render, game | P view | — | `config/view.ts` |
| `FIRE_FX` (482–513), `RENDER3D` (515–555) | 74 | render | P | — | `config/view.ts` |
| `ART` (557–1143) | 587 | render-three 45 files, pixi 2, shared 1, e2e 2 | P | **split** | §2.2 keys → `BiomePresentation`; rest → five `config/art/*.ts` (§3) |
| `QUALITY` (1146–1157), `HIGH_RETINA_DPR` (1320) | 13 | render | E | — | `config/engine.ts` |
| `UI` (1159–1173), `FEEL` (1175–1207), `HAPTICS` (1209–1218) | 60 | game, ui, render | U | — | `config/ui.ts` |
| `AUDIO` (1220–1252), `MUSIC` (1254–1316) | 96 | audio, game | P audio | — | `config/audio.ts` |
| `WEATHER` (1324–1335) | 12 | sim, audio, render-shared | G | — | `config/fire.ts` |
| `SMOKE` (1338–1353) | 16 | sim | G | — | `config/fire.ts` |
| `SPECIES` (1356–1363) | 8 | `sim/species.ts` + 1 test | G | — | merged into `sim/species.ts` (K3) |
| `DEER` (1366–1371) | 6 | sim | G | — | `config/world.ts` (it references `WORLD.FOX_START_X`) |
| `OWLET` (1374–1392) | 19 | sim, game, render, audio, ui | G | — | `config/animals.ts` |

`config.ts:2` has `import type { Species } from './sim/model'` (used by `ART.LOOK.liftBy`). It moves with `LOOK` to `config/art/actors.ts`. It is the only config → sim edge, it is type-only, and it creates no cycle.

### 2.2 Exactly what becomes per-biome in M7

**Gameplay half** (all read in `sim/terrain.ts`, `sim/refugeTerrain.ts` and `sim/director.ts`):

| Group | Keys (from `TERRAIN` unless noted) | Read where | How it blends |
| --- | --- | --- | --- |
| `shape` | `HILL_AMP`, `HILL_WAVELENGTH`, `HILL_OCTAVES`, `BUMP_AMP`, `BUMP_WAVELENGTH` | `terrain.ts:125–128` `baseHeight` | Blend the **heights**, not the parameters (octaves are an integer) |
| `fuel` | `GRASS_MIN/MAX`, `SHRUB_CHANCE/MIN/MAX`, `CANOPY_MIN/MAX`, `TREE_H_MIN/MAX`, `TREE_GAP_MIN/MAX`, `BANK_TREE_GAP_MIN/MAX` | `terrain.ts:219–238` | Mix: lerp. Integer bounds are rounded |
| `moisture` | `MOISTURE_MIN/MAX`, `RIPARIAN_MOISTURE` | `terrain.ts:218` | Mix |
| `refuges` | `STREAM_GAP_MIN/MAX`, `STREAM_W_MIN/MAX`, `rock` chance (`REFUGE_KINDS.rock.CHANCE`) | `terrain.ts:137,195`, `refugeTerrain.ts:113–124` | Mix (rounded bounds; the chance lerps, and the single `kindRng` roll is unchanged) |
| `wildlife` | `RABBIT_GAP_MIN/MAX` | `terrain.ts:245` | Mix (rounded) |
| `wind` | `MULT` (new; pine = `1`) | `director.ts:33` | Mix. `x * 1 === x`, so pine wind is unchanged |

Global (in `config/world.ts`): `CHUNK`, `FLAT_END`, `FLAT_BLEND`, `FIRST_STREAM_X`, `STREAM_DIP`, `WATER_DEPTH`, `BANK_ZONE`, `RIPARIAN_ZONE`, `FIRST_RABBIT_X`, `START_STAND_TO`, and `rock.FROM_X`. `FROM_X` is a run-distance gate, not a property of the biome.

**Presentation half.** Only values read per frame or per placed item (K5):

| Group | From | Read where (today) | How it blends |
| --- | --- | --- | --- |
| `SKY` | `ART.SKY` (all) | `lighting.ts:63`, `skyAnchor.ts:66`, `scenery.ts:76`, `terrain/ground.ts:173` (module constant → per frame) | Mix at the fox's x, per frame |
| `LIGHT` | `ART.LIGHT` minus `dir`, `treeSunRef` | `lighting.ts:64` | Mix at the fox's x |
| `FOG` | `ART.FOG` (all) | `lighting.ts:62` | Mix at the fox's x |
| `HAZE` | `ART.HAZE` (all) | `lighting.ts:81` | Mix at the fox's x |
| `GROUND` | `ART.GROUND` (all) | `terrain/ground.ts:30,209–210,503–504`, `terrain/shared.ts:50–53` (module constants → per frame), `pixi/terrainView.ts:291,307` | Mix at the fox's x |
| `ATMOS` | `palette.ts` `SKY`, `PARALLAX`, `HAZE`, `TERRAIN_COLORS` + `lighting.ts:48` foliage ramp (K8) | `atmosphere(n)` (both backends), `lighting.writeColors` | Mix at the fox's x |
| `vegetation` | `ART.TREE.shares` (4 rows), `ART.TREE.aspenRefugeM` | `trees.ts:43–45`, `backdrop.ts:102` | **Pick** per tree, at the tree's x (§5.2) |
| `ambience` | `windDb: -40`, `windHz: 320` (`audio/scene.ts:113–114`) | `updateScene` | Mix at the fox's x |

These stay global in M7 (K5) and move to the `config/art/*` files: `LIGHT.dir` and `treeSunRef` (as `SUN`), `GRADE` (baked LUT), `RIDGES` and `RIDGE_NEAR` (baked vertex colours), `GRASS` (baked geometry), `SKY_CLOUD`, `SKY_FIRE` and `SKY_ANCHOR`, `IMPOSTOR*`, `BACKDROP` (row layout), the `TREE` species ramps (per **species**, not per biome; the M17 aspen grove reuses `aspen`), and everything about fire, actors and tiers.

## 3. Target module layout

No `index.ts` barrels. Importers name the module they need (knip; tech.md §5.11).

### 3.1 `src/config/`: global tuning (was `config.ts`)

| File | Holds | Lines (est.) |
| --- | --- | --- |
| `engine.ts` | `SIM`, `LAYER`, `LAYERS`, `QUALITY`, `HIGH_RETINA_DPR` | ~40 |
| `world.ts` | `WORLD`, `TERRAIN` (global keys), `DEER`, `SCORE`, `ObjectiveId`, `ObjectiveDef`, `LEVEL_1_OBJECTIVES` | ~70 |
| `fire.ts` | `FIRE`, `DIRECTOR`, `WEATHER`, `SMOKE` | ~85 |
| `fox.ts` | `FOX`, `MoveTuning`, `MOVE`, `MOVE_M2`, `LANDING`, `EMBER` | ~135 |
| `animals.ts` | `FOLLOWER`, `REFUGE`, `REFUGE_KINDS` (without `rock.CHANCE`), `OWLET` | ~90 |
| `view.ts` | `RENDER`, `FRAMING`, `INSET`, `FIRE_FX`, `RENDER3D` | ~160 |
| `ui.ts` | `UI`, `FEEL`, `HAPTICS` | ~60 |
| `audio.ts` | `AUDIO`, `MUSIC` | ~100 |
| `art/sky.ts` → `SKY_ART` | `SUN` (`dir`, `treeSunRef`), `VIGNETTE`, `GRADE`, `SHADOW`, `RAYS`, `RAY_AIR`, `SKY_CLOUD`, `SKY_FIRE`, `SKY_ANCHOR`, `RIDGES`, `RIDGE_NEAR`, `IMPOSTOR`, `IMPOSTOR_CALM_L`, `TIER` | ~150 |
| `art/ground.ts` → `GROUND_ART` | `WATER`, `WATER_FOAM`, `ASH`, `FLOOR_FAR`, `GROUND_APRON_Z`, `GRASS`, `LANE`, `EMBER_BED`, `EDGE`, `PROPS`, `PROP_FIRE`, `ROCK_FIRE`, `CHAR` | ~140 |
| `art/trees.ts` → `TREE_ART` | `TREE` (species ramps, `scorchTau`, `char`), `ASPEN`, `TREE_CARDS`, `FG`, `FG_TRUNK`, `BACKDROP`, `AFTERGLOW` | ~200 |
| `art/fire.ts` → `FIRE_ART` | `FLAME`, `SMOKE`, `FIRELIGHT`, `SMOKE2`, `SPOT`, `FLAME2`, `CROWN_TONGUE`, `SPARK_STREAK`, `PLUME`, `EMBER_DRIFT`, `BANK_BURST`, `EMBER_CARRY` | ~95 |
| `art/actors.ts` → `ACTOR_ART` | `OUTLINE`, `HALO`, `LOOK`, `OWLET_LOOK`, `OWL_WING`, `MOTION` (+ `import type { Species }`) | ~140 |

`ART` key names stay the same inside each group, so the rename is mechanical: `ART.FLAME.x` → `FIRE_ART.FLAME.x`. The engineer may move a key between art files if a file would pass 250 lines. The rule is to group by the renderer module that reads the key. Private `type Key3` (`config.ts:1143`) goes to whichever art file uses it.

Rules tables (K3): `FIRE_BEHAVIOUR` and the fuel-physics part of `FIRE` become pine's `FireTable` (`src/biomes/pine/fire.ts`, §5.5). Config `SPECIES` numbers are inlined into the `sim/species.ts` rows (about +4 net), and the `SPECIES as TUNE` alias goes away.

### 3.2 `src/biomes/`: the registry (new)

`src/biomes/` imports **nothing** from `sim/`, `render/`, `audio/`, `game/` or `three`. Both sides depend on it, and it depends on neither, so it cannot create a cycle.

| File | Holds | Lines (est.) |
| --- | --- | --- |
| `schedule.ts` | `BiomeId`, `BiomeSchedule`, `BiomeBlend`, `PINE_ONLY`, `blendAt()`, `pickSide()`, `validateSchedule()` | ~70 |
| `sampler.ts` | `BiomeSampler<T>`: resolves cycle ids to defs once, then `at(x)` / `blend(x)` | ~50 |
| `gameplay.ts` | `BiomeGameplay` type, `BIOME_GAMEPLAY` registry, `mixGameplay()` | ~90 |
| `presentation.ts` | `BiomePresentation` type, `BIOME_PRESENTATION` registry, `mixPresentation()`, `mixRgbLinear()` | ~150 |
| `pine/gameplay.ts` | `PINE_GAMEPLAY` (the values from §2.2, unchanged) | ~40 |
| `pine/presentation.ts` | `PINE_PRESENTATION` (`SKY`, `LIGHT`, `FOG`, `HAZE`, `GROUND`, `ATMOS`, `vegetation`, `ambience`, unchanged) | ~110 |

The sim imports `schedule`, `sampler` and `gameplay` only. `gameplay.ts` never imports `presentation.ts` (§4.3). A biome is `pine/` + one row in each registry. M17 adds `aspen/gameplay.ts`, `aspen/presentation.ts`, two registry rows and the schedule (§4.4).

### 3.3 Totals vs the yardstick

| | Before | After (est.) |
| --- | --- | --- |
| Largest config module | `config.ts` 1,392 | `art/trees.ts` ~200 |
| Largest biome module | — | `presentation.ts` ~150 |
| Production `src/**` | 35,031 | ~+500 (+1.4%): ~400 new biome lines and ~+150 split import lines, minus moved `palette.ts` and `lighting.ts` literals |
| Tests | — | +3 new files (§6, §7), reported separately as in M6 Q3 |

## 4. Biome registry design

### 4.1 Types (`src/biomes/schedule.ts`)

```ts
/** A registry key. Kept as string so a biome added only in tests needs no type edit; the registries are checked against each other (§6 P5). */
export type BiomeId = string;

/** Biome k (k ≥ 0) covers world x in [k·lengthM, (k+1)·lengthM), biome 0 from −∞; its id is cycle[k % cycle.length]. */
export interface BiomeSchedule {
  readonly cycle: readonly BiomeId[];
  readonly lengthM: number;
  /** Blend zone at the start of every biome after the first: [k·lengthM, k·lengthM + transitionM). */
  readonly transitionM: number;
}

/** a, b: indices into `cycle`; t ∈ [0, 1). t === 0 means "pure a" (b === a). Reused, never allocated per call. */
export interface BiomeBlend { a: number; b: number; t: number }

export const PINE_ONLY: BiomeSchedule = { cycle: ['pine'], lengthM: 1500, transitionM: 240 };

export function blendAt(s: BiomeSchedule, x: number, out: BiomeBlend): BiomeBlend;
/** Stable a-or-b choice for a placed item: b with probability t, from an integer hash of `key` (no Rng). */
export function pickSide(blend: BiomeBlend, key: number): number;
/** Throws on an empty cycle, lengthM ≤ transitionM, or transitionM ≤ 0. */
export function validateSchedule(s: BiomeSchedule): void;
```

`blendAt` costs O(1) and has no branches beyond the zone test: `k = max(0, floor(x / lengthM))` and `into = x − k·lengthM`. If `k > 0 && into < transitionM`, then `a = (k−1) % n`, `b = k % n` and `t = smoothstep(0, 1, into / transitionM)`. Otherwise `a = b = k % n` and `t = 0`. When `cycle[a] === cycle[b]`, it also returns `t = 0`. Because `PINE_ONLY` has a one-entry cycle, every position is pure pine.

`smoothstep` keeps the blended terrain height C¹ (no kink in slope at a boundary). It is defined locally in `schedule.ts`; there is no import from `render/shared/palette.ts`.

### 4.2 The two halves

```ts
// src/biomes/gameplay.ts — numbers only, the SCREAMING keys keep their config names
export interface BiomeGameplay {
  readonly shape: { HILL_AMP: number; HILL_WAVELENGTH: number; HILL_OCTAVES: number; BUMP_AMP: number; BUMP_WAVELENGTH: number };
  readonly fuel: { GRASS_MIN: number; GRASS_MAX: number; SHRUB_CHANCE: number; SHRUB_MIN: number; SHRUB_MAX: number;
    CANOPY_MIN: number; CANOPY_MAX: number; TREE_H_MIN: number; TREE_H_MAX: number;
    TREE_GAP_MIN: number; TREE_GAP_MAX: number; BANK_TREE_GAP_MIN: number; BANK_TREE_GAP_MAX: number };
  readonly moisture: { MOISTURE_MIN: number; MOISTURE_MAX: number; RIPARIAN_MOISTURE: number };
  readonly refuges: { STREAM_GAP_MIN: number; STREAM_GAP_MAX: number; STREAM_W_MIN: number; STREAM_W_MAX: number; ROCK_CHANCE: number };
  readonly wildlife: { RABBIT_GAP_MIN: number; RABBIT_GAP_MAX: number };
  readonly wind: { MULT: number };
  readonly fire: FireTable; // §5.5: read once per world in M7, not mixed
}
export const BIOME_GAMEPLAY: Readonly<Record<BiomeId, BiomeGameplay>> = { pine: PINE_GAMEPLAY };
/** Writes a·(1−t)+b·t into `out` for every group except `shape` (copied from a; terrain blends heights from def(a).shape and def(b).shape, §5.1 rule 2). Integer-bounded keys (*_GAP_*, STREAM_W_*) are Math.round-ed. */
export function mixGameplay(a: BiomeGameplay, b: BiomeGameplay, t: number, out: BiomeGameplay): void;

// src/biomes/presentation.ts
type Rgb = number; type Ramp3 = readonly [Rgb, Rgb, Rgb]; type Ramp2 = readonly [Rgb, Rgb]; type Ramp3N = readonly [number, number, number];
export interface BiomePresentation {
  readonly SKY: { top: Ramp3; mid: Ramp3; horizon: Ramp3; sunDisc: Ramp3; sunDiscA: Ramp3N; sunR: Ramp3N; haloCol: Ramp3; haloA: Ramp3N; cloudLit: Ramp3; cloudShade: Ramp3; cloudA: Ramp3N };
  readonly LIGHT: { sun: Ramp3; sunI: Ramp3N; hemiSky: Ramp3; hemiGround: Ramp3; hemiI: Ramp3N; exposure: Ramp3N };
  readonly FOG: { color: Ramp3; k: Ramp3N; max: Ramp3N; h0: Ramp3N; inscatter: Ramp3N; smoke: Rgb };
  readonly HAZE: { calm: Rgb; k: number; smokeKeep: number };
  readonly GROUND: { meadow: Rgb; patch: Rgb; grass: Ramp2; litter: Ramp2; soil: Ramp2; body: Rgb; ash: Rgb };
  readonly ATMOS: { sky: {…}; parallax: readonly [Ramp3, Ramp3, Ramp3, Ramp3]; haze: Ramp3; terrain: {…}; foliage: Ramp3 };
  readonly vegetation: { shares: readonly (readonly [number, number, number])[]; aspenRefugeM: number };
  readonly ambience: { windDb: number; windHz: number };
}
export const BIOME_PRESENTATION: Readonly<Record<BiomeId, BiomePresentation>> = { pine: PINE_PRESENTATION };
/** Colours mix in linear light (sRGB → linear → lerp → sRGB, rounded to 8 bits); scalars mix linearly; `vegetation` is not mixed (picked, §5.2). */
export function mixPresentation(a: BiomePresentation, b: BiomePresentation, t: number, out: BiomePresentation): void;
```

`mixGameplay` and `mixPresentation` are written out field by field, not generated by walking the object. Colours and scalars are both `number`, so only the code knows which is which. A completeness test (§6 P5) catches a field that someone adds to a type but forgets to mix.

### 4.3 How each layer reads its half

```ts
// src/biomes/sampler.ts
export class BiomeSampler<T> {
  readonly blend: BiomeBlend = { a: 0, b: 0, t: 0 };
  constructor(readonly schedule: BiomeSchedule, registry: Readonly<Record<BiomeId, T>>, mix: (a: T, b: T, t: number, out: T) => void);
  /** Pure position → the registry object itself; blend → `mix` into one scratch (structuredClone of defs[0], made once). Valid until the next call. */
  at(x: number): T;
  /** The blend at x (reused object), for picks. */
  blendAt(x: number): BiomeBlend;
  /** defs[i] for a blend index. */
  def(i: number): T;
}
```

The constructor calls `validateSchedule` and resolves every `cycle` id once. An id missing from the registry throws, with the id in the message. Because of this, there is no `?? fallback` on lookups in hot paths.

- **Sim.** `WorldOptions` gains `biomes?: BiomeSchedule` (default `PINE_ONLY`) and `World` exposes `readonly biomes: BiomeSchedule`. `World` builds `new BiomeSampler(schedule, BIOME_GAMEPLAY, mixGameplay)` and passes it to `Terrain` (constructor parameter).
  - `Terrain.generateColumn(c)` calls `const g = this.biome.at(c)` once, at the top. It reads every per-biome key from `g` and makes no other `at()` call before its last read.
  - `planStream(x0)` reads stream width at `x0`. The gap after a stream reads at the stream's `x1`, where the draw happens today.
  - `pickTerrainKind` gets the rock chance from `this.biome.at(x0).refuges.ROCK_CHANCE` as a parameter. `REFUGE_TERRAIN.rock.placement.chance` is deleted.
  - `director.update` takes `windMult`. `World.step` passes `this.terrain.biome.at(fox.x).wind.MULT`.
  - Nothing in `sim/` imports `biomes/presentation.ts`. WP-G adds a guard test: a source scan of `src/sim/**` and `src/biomes/gameplay.ts` / `pine/gameplay.ts`.
- **Renderers.** The 3D `Frame` gains `look: BiomePresentation`. In `fillFrame`, if `sampler?.schedule !== world.biomes`, the sampler is rebuilt (this happens only on a new run). Then `f.look = sampler.at(world.fox.x)`. Consumers replace `ART.SKY` with `f.look.SKY`, and so on. `atmosphere(n, out)` becomes `atmosphere(n, pal: BiomePresentation['ATMOS'], out)`. The Pixi renderer holds its own sampler the same way and passes `look.ATMOS`. Placed items use `sampler.blendAt(x)` + `pickSide` (§5.2).
- **Audio.** `GameAudio` (game layer) holds a presentation sampler. It adds `windDb` and `windHz` to `SceneInput` from `at(fox.x).ambience`. `updateScene` reads them in place of the literals.
- **Determinism.** The registry, schedule, sampler and mixers are pure, and no `Rng` is passed in. No `RNG_STREAMS` row is added in M7. The world.md §3.8.1 encounter stream (`seed ^ salt(biomeId)`) is M17's first new row.

### 4.4 Where a biome lives over x (M7 → M17)

M7 has one schedule, `PINE_ONLY`. M17 sets the production default to, for example, `{ cycle: ['pine', 'aspen'], lengthM: 1500, transitionM: 240 }`. That is a one-line data change in `schedule.ts`, not in sim or render code. If M17 wants a seeded order instead of a cycle, it changes `blendAt` in `src/biomes/schedule.ts`. That file is still neither sim nor renderer, and the signature stays the same.

## 5. Blending

### 5.1 Three rules, all `Rng`-free

1. **Mix (continuous values).** Numeric parameters lerp by `t`: scalars linearly, colours in linear light, integer bounds rounded after the lerp, chances and weights linearly. Existing draws consume the mixed numbers. `rng.range(a, b)` and `rng.chance(p)` each make one draw whatever `a`, `b` or `p` is, so mixing never changes how many draws a column makes.
2. **Blend outputs where the parameters don't lerp.** Terrain height is `hA(x)·(1−t) + hB(x)·t`. Each `h` is today's `baseHeight` formula with that biome's `shape`, so integer octaves and noise frequencies never interpolate. A pure position computes only `hA` with today's exact operation order.
3. **Pick (discrete placed things).** A placed item with a stable integer id (a tree column, a backdrop tree id, and later props, undergrowth and wildlife habitat) chooses side `a` or `b` with `pickSide(blend, id)`, so P(b) = t. It then uses that biome's own table unchanged. In M7 this applies only to tree species: pick a side, then `pickSpecies(id, def(side).vegetation.shares[row])`. A discrete set is never lerped. Any future discrete content (M8–M9 content ID lists, M16.1 undergrowth sets) follows rule 3.

### 5.2 Exactness at a pure position

`BiomeSampler.at` returns the registry object (`PINE_GAMEPLAY` and `PINE_PRESENTATION`), not a copy. `pickSide` with `t = 0` returns `a` without hashing. Pine-only code reads the same `number` values as `config.ts` did, through one extra property hop. Multiplying by `wind.MULT = 1` is exact in IEEE 754.

### 5.3 Performance

| Path | Cost in a pine-only world | Cost in a transition |
| --- | --- | --- |
| `generateColumn` (256 columns per `ensure` chunk) | One `blendAt` (about 6 flops) + a return of the def | + `mixGameplay` (~30 lerps) per column; no allocation |
| `baseHeight` | Unchanged + `blendAt` | ×2 noise evaluation inside the 240 m zone only |
| 3D `fillFrame` / Pixi frame | One `at(fox.x)` | `mixPresentation` (~170 numbers, ~70 sRGB↔linear conversions) once per frame |
| Trees (gameplay row and backdrop rows) | `blendAt` + early return per tree | + one integer hash per tree |
| Audio scene (≤ 30 Hz) | One `at(fox.x)` | One mix |

The scratch objects are built once per sampler, and a sampler is rebuilt only when `world.biomes` changes (a new run). Nothing is allocated per frame or per cell. M7 precomputes nothing per chunk: an O(1) `blendAt` is cheaper than storing and reading per-column arrays. If M17 needs per-column biome facts (habitat, fuel-model index), it adds a `Uint8Array` beside `refugeKindAt`.

### 5.4 The contract later milestones fill with data

- **M16.1 undergrowth, M8–M9 scenery and props:** content-ID lists in `presentation`, picked with rule 3.
- **M17 fuel models:** a second `FireTable` in the registry, picked per column with rule 3 (§5.5).
- **M17 rain relief:** at the boundary `x = k·lengthM` (`blendAt` already knows it).
- **M24.1 soundscapes:** more `ambience` fields, mixed with rule 1.
- **world.md §3.8.2 habitat:** an animal may spawn where `def(a)` or `def(b)` lists it.

### 5.5 Fire tables: one per biome, shaped now, filled in M17 (owner, Q1)

Per-biome fire behaviour is M17 work, but M7 shapes today's single table so that M17 only adds data and the per-column pick.

- **`FireTable`** (type in `src/biomes/gameplay.ts`) holds the fuel-physics numbers: from `FIRE`, `BURN_RATE`, `EMIT`, `SPREAD_WEIGHT`, `INTENSITY_WEIGHT`, `FALLOFF`, `UP_ONE`, `UP_TWO`, `DOWN`, `IGNITION_HEAT`, `HEAT_DECAY`, `SPOT_RATE`, `EXPOSURE_LEAN`; and all of `FIRE_BEHAVIOUR` (`WIND`, `SPREAD_CAP`, `SLOPE`, `BACKING`, `BACKBURN`). Key names are unchanged.
- **Global guarantees stay global** in `src/config/fire.ts`: `ROS_CAP` (fire never outruns the fox; the existing assertion against `MOVE.MAX_SPEED` stays), `SPOT_MIN`, `SPOT_MAX`, `SPOT_BEHIND_FOX` and `BACKBURN_INTENSITY`. These are fairness rules, not properties of a fuel. The engineer may move a key between the two groups only with a one-line reason in `decisions.md`.
- **`BiomeGameplay.fire: FireTable`.** Pine's value is `PINE_FIRE` in `src/biomes/pine/fire.ts`, with every number copied verbatim. It is the single source; `FIRE_BEHAVIOUR` no longer exists as a global.
- **The sim reads the table once per world.** `World` resolves `def(0).fire` from the schedule at construction and passes it to `Fire` (constructor) and to the pure `fireBehaviour.ts` functions (an explicit `table: FireTable` parameter). No per-cell or per-step registry lookup, no `blendAt` in `fire.ts`. The hot path swaps a module constant for one field read, and the perf parity check (±5%, as in M6) covers it.
- **Not mixed in M7.** `mixGameplay` copies `fire` from side `a`. The completeness test (§6 P5) lists `fire` as an intentional non-mixed group. A test biome with a different `fire` table must still give a pine-only world identical results (it is never read).
- **The M17 contract:** add an aspen `FireTable`, then replace "once per world" with a per-column pick (rule 3: `pickSide(blendAt(x), column)`), stored as a `Uint8Array` table index beside `refugeKindAt`, so the per-cell read stays one index lookup. Fuel physics is never lerped, because a blend of two calibrated spread curves is not a calibrated curve.

## 6. Parity proof

All of these are written and green on untouched code **before** the first move (WP-0). Their pinned values are never edited during M7.

| # | Guard | What it pins |
| --- | --- | --- |
| P1 | `src/sim/world.test.ts` GOLDEN (existing) | Steps, `rng.state()` and front for seeds 1, 7 and 42 to 340 m |
| P2 | `src/game/loop.trace.test.ts`, `src/render/three/renderParity.test.ts` (existing, M6) | Loop order and every renderer call, uniform and GL write. Wiring `f.look` changes **values read**, not calls. No new part method is called per frame; the sampler runs inside `fillFrame`. If a pin moves, the wiring is wrong |
| P3 | **New** `src/sim/terrainParity.test.ts` | GOLDEN stops at 350 m, before the first rock (600 m) and the second stream. For seeds 1, 7, 42 and 1234, `ensure(6000)`, then pin an FNV-1a hash of the bytes of every per-column `Float32Array`/`Uint8Array` on `Terrain` (`height`, `moisture`, the fuels, tree heights, `refugeKindAt`, …), the refuge list (kind, x0, x1, bedY), deer and rabbit spawn xs, and `baseHeight` at 64 sample x. Also pin `director` wind and dryness at 0, 500, 1,000 and 3,000 m |
| P4 | **New** `src/biomes/pine.parity.test.ts` (written against `config.ts` and then re-pointed) | A stable-JSON FNV hash per value path, from a fixed table of `old path → new path`. Examples: `TERRAIN.HILL_AMP → BIOME_GAMEPLAY.pine.shape.HILL_AMP`, `ART.SKY → BIOME_PRESENTATION.pine.SKY`, `ART.FLAME → FIRE_ART.FLAME`, `SPECIES.deer → sim SPECIES.deer` numbers. Every value export of the 39 appears (types are covered by `typecheck`), and the hashes never change. `palette.ts` constants are private, so it pins `atmosphere(n)` for n ∈ {0, 0.25, 0.5, 0.75, 1}, and `updateScene` for three fixed inputs (wind bed literals) |
| P5 | **New** (WP-D/E) `src/biomes/registry.test.ts` | (a) `BIOME_GAMEPLAY` and `BIOME_PRESENTATION` have the same keys. (b) Mixer completeness: build `other` from pine with **every** numeric leaf changed, then `mix(pine, other, 0.5)` must differ from pine at every leaf (except `vegetation`, which is picked). (c) `mix(…, t = 0)` equals `a` leaf by leaf. (d) `blendAt` edges: k = 0, exact boundary, end of zone, same-id cycle |

Every WP also checks: `git diff` shows no change to any pinned value, GOLDEN is untouched, `npm run typecheck`, `npm run test:run -- --maxWorkers=3`, `npm run knip`, `npm run build` (same chunk names; `index` and `ThreeRenderer` gzip sizes recorded), and `npx madge --circular --extensions ts,tsx src` still reports exactly the 3 known cycles.

## 7. The test biome

The test biome exists only in test files. It is added the way M17 will add a biome: as a registry row.

```ts
vi.mock('../biomes/gameplay', async (orig) => {
  const m = await orig<typeof import('../biomes/gameplay')>();
  return { ...m, BIOME_GAMEPLAY: { ...m.BIOME_GAMEPLAY, test: TEST_GAMEPLAY } };
});
// same for ../biomes/presentation with TEST_PRESENTATION
const TEST: BiomeSchedule = { cycle: ['pine', 'test'], lengthM: 400, transitionM: 100 };
```

`TEST_GAMEPLAY` and `TEST_PRESENTATION` are fixtures in `src/biomes/testBiome.fixture.ts`. They are deliberately far from pine: moisture 0.6–0.8, `HILL_AMP` 0, rock chance 1, `wind.MULT` 0.5, shares `[0, 0, 1]` (all aspen), a clearly different sky, and `windDb` −30. On this schedule, pine runs to 400, pine→test blends over 400–500, test runs 500–800, test→pine blends over 800–900, and pine resumes after 900. No sim, renderer or audio file is edited to add it.

**Gameplay** (`src/sim/biome.test.ts`, seeds 1, 7 and 42):
1. Every terrain array, refuge and spawn for x < 400 is identical to a `PINE_ONLY` world with the same seed. Blending is local and no draw shifts.
2. Over 520–780: moisture lies in the test range, there are no hills (`baseHeight` is ≈ bumps only), and every refuge placed there is a rock.
3. Across 400–500, mean moisture per 20 m bin rises monotonically. `|height(c+1) − height(c)|` at the boundaries stays below the pine-only maximum (no step).
4. The director's wind at fox x = 650 is half the pine-only value at the same distance.
5. A full `World` run on `TEST` over 1,000 m is deterministic: two runs give equal snapshots and `rng.state()`.

**Visuals** (`src/render/three/biomeLook.test.ts`, reusing the `renderParity.test.ts` fake-GL harness. The pinned parity file itself is untouched):
1. With the fox at 300 (pure pine), `f.look` is `PINE_PRESENTATION` (identity), and the frame's fog, sky and hemisphere uniforms equal a `PINE_ONLY` run.
2. At 450, every per-biome uniform (fog colour, sky top, hemi sky, exposure, ground litter) lies strictly between its pine and test values in linear light.
3. At 650, those uniforms equal a run with a test-only cycle.
4. For trees on the gameplay row in 520–780, every species is aspen. In 400–500, the aspen fraction rises with t (binned). For x < 400, species match pine-only.
5. **2D:** `atmosphere(n, look.ATMOS)` from the Pixi renderer's sampler is between pine and test at 450.
6. **Audio:** `updateScene` with the fox at 650 gives a wind bed from `windDb` −30.

There is no E2E test. Injecting a test-only biome into the production bundle would need a production hook, and the unit tests above drive the real `World`, `ThreeRenderer` and `atmosphere` (Q7).

## 8. Work packages

Every WP is green on its own, under the checks at the end of §6. Each WP is one commit, and nothing is pushed without the owner. Run CI E2E with `gh workflow run ci.yml --ref game/m7` after WP-C, WP-F and WP-G. The full suite runs after WP-G.

| WP | Scope | Files | Risk | Extra proof |
| --- | --- | --- | --- | --- |
| **0** | Baseline: line counts, gzip sizes, the madge cycle list. Write P3 and P4 against untouched code and pin them | `sim/terrainParity.test.ts`, `biomes/pine.parity.test.ts` | Low | P1–P4 green on untouched code |
| **A** | Split `config.ts` → `src/config/*` (non-art) **verbatim**. Codemod the imports. Merge config `SPECIES` into `sim/species.ts` (Q2). `FIRE_BEHAVIOUR` and the fuel-physics part of `FIRE` become `PINE_FIRE` with the `FireTable` plumbing (§5.5) | 8 new + ~110 importers, `e2e/*` (2) | Low (mechanical) | P1–P4; `npm run typecheck:e2e` |
| **B** | Split `ART` → `config/art/*` (five groups), key names unchanged. Codemod `ART.K` → `GROUP_ART.K`. Delete `config.ts` | 5 new + ~60 render files | Low | P2 byte-identical; P4 |
| **C** | Biome core: `schedule.ts`, `sampler.ts`, `gameplay.ts`, `pine/gameplay.ts`, the P5 tests (gameplay part). Move the §2.2 gameplay keys out of `config/world.ts` and `config/animals.ts` | `src/biomes/*`, `config/world.ts`, `config/animals.ts` | Low | P4 re-pointed with the same hashes |
| **D** | Sim wiring: `WorldOptions.biomes`, `World.biomes`, sampler → `Terrain`; `generateColumn`, `baseHeight` (rule 2), `planStream`, `pickTerrainKind` chance parameter, `director` `windMult` | `sim/world.ts`, `terrain.ts`, `refugeTerrain.ts`, `director.ts` | **High** (draw order, float order) | P1 and P3 unchanged; read-order review: one `at()` per column, before any draw |
| **E** | Presentation core: `presentation.ts`, `pine/presentation.ts`, `mixRgbLinear`, P5 (presentation part). Move `ART.SKY`, `LIGHT` (minus `SUN`), `FOG`, `HAZE`, `GROUND`, `TREE.shares`/`aspenRefugeM`, the `palette.ts` M1 tables, the `lighting.ts` foliage literal and the `audio/scene.ts` wind literals into pine | `src/biomes/*`, `config/art/*`, `render/shared/palette.ts`, `lighting.ts`, `audio/scene.ts` | Medium (module-level `Color` constants) | P4; P2 |
| **F** | Render and audio wiring: `Frame.look` + sampler in `fillFrame`; Pixi sampler; consumers in §2.2 read `f.look` per frame (`ground.ts` and `terrain/shared.ts` constants become per-frame `setHex` into existing scratch `Color`s); trees and backdrop use rule 3; `GameAudio` → `SceneInput.windDb/windHz` | `render/three/{frame,lighting,skyAnchor,scenery,trees,backdrop}.ts`, `terrain/{ground,shared,understorey}.ts`, `render/pixi/{Renderer,terrainView}.ts`, `render/shared/palette.ts`, `game/gameAudio.ts`, `audio/scene.ts` | **High** (per-frame paths, parity hashes) | P2 unchanged; `m495-perf` before vs after within ±5% p50/p95; CI `m494-calm-scene`, `m495-trees`, `m37-visual` |
| **G** | Test biome (§7): fixture, sim, render, 2D and audio tests; the import-boundary guard (§4.3) | `biomes/testBiome.fixture.ts`, `sim/biome.test.ts`, `render/three/biomeLook.test.ts` | Low | All §7 assertions; full CI suite |
| **H** | Docs: tech.md §5.1 row, §5.11 "Adding a biome" row (now: `src/biomes/<id>/` + two registry rows + the schedule), §5.11.1 module map (`src/config/`, `src/biomes/`); AGENTS.md game-engineer wording (K7); ROADMAP M7 row line count (K1); the decisions log; `docs/milestones/m7/README.md` with line counts | docs only | Low | — |

## 9. Risks and edge cases

| Risk | Mitigation |
| --- | --- |
| **Float order drift.** Rewriting `baseHeight` or a draw expression changes a value by 1 ulp, and GOLDEN or P3 breaks far from the cause | The pure path keeps the exact expression (`(raw − anchor) * s` with the same operand order). Reads go through `g.shape.HILL_AMP`, never a re-derived constant. P3 covers 6 km × 4 seeds |
| **Draw-order drift.** A sampler call between two draws that itself draws, or a new conditional draw | Samplers never take an `Rng` (structural). D review checklist: the draw sequence in `generateColumn` is byte-identical in the diff |
| **Scratch aliasing.** Holding `at(x)` across a second `at()` call | Documented on `at`. One call per column at the top. The renderer reads `f.look` only within the frame |
| **Integer bounds.** `rng.int(a, b)` with a fractional `a` returns non-integers (`rng.ts:51`) | `mixGameplay` rounds every int-bounded key. A P5 test asserts integer outputs at t = 0.37 |
| **Module-level colour constants** (`C_MEADOW`, `C_PATCH`, `C_TRAMPLE`, `C_BANK_DRY`, `C_HZ_CALM`, the initial uniforms) | WP-F turns them into per-frame `setHex` writes into the **same** `Color` objects, so there is no allocation and P2 is unaffected (values, not calls) |
| **Render-parity pin moves** because wiring added a part call | Sampling lives inside `fillFrame` (not a recorded part). If a pin still moves, stop and report. Do not re-pin |
| **Hot path.** A per-tree `mixPresentation` would be ~170 lerps × 100 trees | Trees use `blendAt` + `pickSide`, never `at()`. `mixPresentation` runs once per frame, and only inside a transition |
| **Lazy chunks.** `render/three/*` importing a `game/*` value, or `src/biomes` growing a `three` import | `biomes/` imports nothing (§3.2 rule, guard test). WP-B and WP-F check `vite build` chunk names |
| **Cycles.** Today: `sim/terrain ↔ refugeTerrain`, `debugHook → diagnostics → types`, `diagnostics ↔ types` | `biomes/` is a leaf. `config/*` modules import only `config/world.ts` (`DEER` → `WORLD`) and the type-only `Species`. madge must list the same 3 after each WP |
| **knip.** Over-exported mixers or types; test-only exports | Export only what crosses a module. `testBiome.fixture.ts` matches knip's test entry (`src/**/*.test.*` imports it). No barrel |
| **Bundle.** Two registries + mixers in `index` | Expect ≤ +1.5 kB gzip summed over `index` + `ThreeRenderer` (measured per WP; M12 owns budgets) |
| **Codemod breadth** (158 files, 2 E2E specs) | WP-A and WP-B use a script with a fixed `export → module` map. `typecheck` + `typecheck:e2e` catch misses. No hand edits beyond the map |
| **`structuredClone` scratch** keeps readonly tuples as plain arrays | The scratch type is the same interface. Tuples are cloned as arrays of the same length (checked by P5 b) |
| **Biome 0 starts at −∞** | `WORLD.MIN_X` and the title scene behind the start always sample pure biome 0 |

## 10. Open questions for the owner

**Resolved by the owner 2026-12-25:** Q2–Q8 as recommended. Q1: per-biome fire tables are M17, but M7 must build the single pine table so it's extensible (§5.5). Q2 is amended accordingly: `SPECIES` merges into `sim/species.ts`; `FIRE_BEHAVIOUR` becomes part of `PINE_FIRE`, not a move into `sim/fireBehaviour.ts`.

| # | Question | Recommendation |
| --- | --- | --- |
| Q1 | K2: do per-biome **fire tables** (fuel models, ROS, residence time) belong in M7 or M17? | **M17.** M7's gameplay half holds fuel loads, moisture, shape, refuge mix, wildlife spacing and a wind multiplier. Fire-behaviour tables stay global rules tables. Reword the M7 row's "fuel models" to "fuel loads" |
| Q2 | K3: merge config `SPECIES` into `sim/species.ts` and move `FIRE_BEHAVIOUR` into `sim/fireBehaviour.ts`? | **Yes.** It makes the row's "rules tables stay the single source" literally true. `REFUGE_KINDS` stays in `config/animals.ts` because three layers read it |
| Q3 | Yardstick: ≤ 250 lines per config/biome module, `config.ts` deleted with no barrel, production growth ≤ 2%, tests reported separately? | **Yes.** No barrel because of knip and the no-dead-code rule. A barrel would only hide the split |
| Q4 | K4: may "no edits to sim or renderer code" mean "a biome that uses existing systems", with each new system (habitat, encounter stream, rain relief, soundscape layers) built once in its own milestone? | **Yes.** Otherwise M7 would have to build M17–M24.1 systems speculatively |
| Q5 | K5: limit per-biome presentation in M7 to values read per frame or per placed item (§2.2), and keep baked values (grade LUT, ridge colours, grass geometry, clouds, sun direction) global? | **Yes.** Each later milestone promotes what its art needs and pays the rebuild cost knowingly |
| Q6 | K6: default transition width, and whether the palette blends view-wide at the fox's x? | **240 m, view-wide.** It is about 3× the calm view, so it reads as gradual. M17's art gate decides if a per-column ground tint is needed |
| Q7 | Unit tests only for the test biome (no E2E, no `?biome=` debug flag in production)? | **Yes.** The tests drive the real `World`, `ThreeRenderer` and `atmosphere`. A debug flag would ship test content. M17 can add `?biome=` with real biomes if playtests need it |
| Q8 | Schedule shape: a fixed cycle (`['pine', 'aspen']`, 1,500 m each) or a seeded order? | **Cycle in M7.** The data shape is enough for pine → aspen → pine. M17 may swap `blendAt` for a seeded order inside `src/biomes/schedule.ts` without touching sim or render |
