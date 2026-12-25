# Ember Run — M7 Product Spec: Biome-ready config

Source of truth for *how*: [`architecture.md`](architecture.md) (module layout §3, registry §4, blending §5, fire tables §5.5, parity §6, test biome §7, work packages §8). Decisions: [`decisions.md`](decisions.md) (1–8, final). Architecture guide: [tech.md §5.11](../../design/tech.md#511-change-rules-and-extension-points). This doc owns **what must be true at the end and how we prove it**.

Roadmap row: [ROADMAP.md, M7](../../ROADMAP.md). **Refactor plus a data registry.** With the production schedule (`PINE_ONLY`), seeds, GOLDEN, every number, every pixel, every sound and the lazy chunk names are unchanged. No design spec or copy pass: M7 adds no UI and no player-facing strings.

Verification tags (each criterion has at least one):

| Tag | Meaning |
| --- | --- |
| **[Unit]** | Vitest, local (`npm run test:run -- --maxWorkers=3`). Pinned guards: `src/sim/world.test.ts` GOLDEN (P1), `src/game/loop.trace.test.ts` and `src/render/three/renderParity.test.ts` (P2), new `src/sim/terrainParity.test.ts` (P3), new `src/biomes/pine.parity.test.ts` (P4). New: `src/biomes/registry.test.ts` (P5), `src/biomes/schedule.test.ts`, `src/sim/biome.test.ts`, `src/render/three/biomeLook.test.ts`, `src/biomes/layering.guard.test.ts`. Fixture: `src/biomes/testBiome.fixture.ts` |
| **[E2E]** | Playwright in GitHub CI only, never locally. M7 adds **no** E2E spec (decision 7). Existing specs are type-checked locally and CI-verified via `gh workflow run ci.yml --ref game/m7` only when the owner allows a push |
| **[Type]** | `npm run typecheck` and `npm run typecheck:e2e` pass |
| **[Knip]** | `npm run knip` passes |
| **[Build]** | `npm run build`; chunk list and `gzip -9` sizes of `index`, `ThreeRenderer` and the Pixi chunk vs the WP-0 baseline (same method as M6 QA) |
| **[Script]** | `scripts/m495-perf.mjs` before (WP-0) and after (WP-F, re-run after WP-G) against the same machine; `wc -l`; `npx madge --circular --extensions ts,tsx src`; `grep` |
| **[Review]** | Diff or doc check in code review / QA report |

**Pinned means pinned.** P1–P4 pins are written once and never edited during M7. "`git log -p` on the file shows one add" is the proof for each (P4 may additionally change its *import paths and new-path column*, never a hash).

---

## 1. Goal

Gameplay and presentation tuning move from one 1,392-line `config.ts` into small typed modules plus a two-half biome registry with a defined blend, so that in M17 a biome built on existing systems is added as data only, and players notice nothing.

## 2. User stories

1. As a **player**, I want no change at all: the same forest, terrain, fire, wind, light, sounds, frame rate, and a download within 1.5 kB of today.
2. As a **game engineer adding the aspen grove in M17**, I want to create `src/biomes/aspen/` with a gameplay entry, a presentation entry and a fire table, add one row to each registry and change the schedule in `src/biomes/schedule.ts`, so I never open a file under `src/sim`, `src/render` or `src/audio`.
3. As a **game engineer tuning a value**, I want to find it in a ≤ 250-line module named after the system that reads it (`config/fire.ts`, `config/art/trees.ts`, `biomes/pine/gameplay.ts`), so I don't scroll a 1,400-line file or guess which of two `SPECIES` tables wins.
4. As a **physics consultant in M17**, I want fuel physics already shaped as a per-biome `FireTable` with fairness guarantees (`ROS_CAP`, spot distances) kept global, so a second fuel model is a new table, not a restructure, and can never make fire outrun the fox.
5. As a **content author in M8–M9 / M16.1**, I want a written rule for how discrete content (tree species, later props and undergrowth) is chosen in a transition, so my ID lists plug into `pickSide` without new blend code.
6. As a **code reviewer**, I want pinned parity tests written against the untouched code, so "every value unchanged" is a red/green fact, not a read of a 160-file diff.
7. As a **QA agent**, I want a test-only biome that proves blending in sim, 3D, 2D and audio through the real `World`, `ThreeRenderer` frame path, `atmosphere` and `updateScene`, so the M7 done-when is tested, not asserted.

## 3. Acceptance criteria

### 3.A Parity proof first (architecture §6, WP-0)

1. **P3 terrain parity** `src/sim/terrainParity.test.ts` lands in WP-0 **before any code moves** and passes on untouched code. For seeds 1, 7, 42 and 1234 it runs `ensure(6000)` and pins one FNV-1a hash per seed over: the bytes of every per-column typed array on `Terrain` (heights, moisture, every fuel array, tree heights, `refugeKindAt`, and any other per-column array present at kickoff; the test enumerates them so a missed array is a review finding), the refuge list (kind, x0, x1, bed y), deer and rabbit spawn xs, and `baseHeight` at 64 fixed sample xs. It also pins director wind and dryness at x = 0, 500, 1,000 and 3,000 m. **[Unit]** + **[Review]**
2. **P4 value snapshot** `src/biomes/pine.parity.test.ts` lands in WP-0 against `config.ts` and passes on untouched code. It holds a fixed table of `old path → new path` covering **every value export** of `config.ts` (all 39 exports minus pure types) and pins a stable-JSON FNV hash per path. It also pins `atmosphere(n)` for n ∈ {0, 0.25, 0.5, 0.75, 1} (the private `palette.ts` tables), the `lighting.ts` foliage ramp as observed through `writeColors` (or an equivalent exported read), and `updateScene` output for three fixed inputs (the −40 dB / 320 Hz wind-bed literals). As WPs move values, only the import and new-path column change; **no hash changes**. **[Unit]** + **[Review]**
3. P1 (GOLDEN) and P2 (`loop.trace.test.ts`, `renderParity.test.ts`) pins are unchanged at every WP commit. If a P2 pin moves, the wiring is wrong: stop and report; never re-pin (architecture §9). **[Unit]** + **[Review]** (`git log -p` on the three files shows no M7 edit to a pinned value)
4. The WP-0 commit records the baselines the later criteria compare against, in the m7 README draft or the commit message: production and test line counts (counting method in criterion 41), `gzip -9` sizes of `index`, `ThreeRenderer` and the Pixi chunk, the chunk name list, `npx madge` cycle list, and `m495-perf` output. **[Review]**
5. Every existing unit test passes with no edit to its assertions. Allowed test-file edits: import paths and symbol renames forced by the split (`ART.X` → `GROUP_ART.X`, `config` → `config/*`), and the `SPECIES` config test re-pointed at `sim/species.ts`. **[Unit]** + **[Review]**

### 3.B Player-facing parity (production schedule `PINE_ONLY`)

6. **Nothing changes for the player.** After every WP: GOLDEN (P1), the loop trace hash and render parity hashes (P2), terrain parity (P3) and the value snapshot (P4) all pass with their WP-0 pins. **[Unit]**
7. `PINE_ONLY` is `{ cycle: ['pine'], lengthM: 1500, transitionM: 240 }` and is the only schedule constructed by production code (`WorldOptions.biomes` defaults to it; no URL flag, debug hook option or setting selects another). **[Unit]** (`schedule.test.ts`: a default `World` exposes `world.biomes === PINE_ONLY`) + **[Review]** (`grep -rn "BiomeSchedule\b" src --include=*.ts | grep -v test` shows only `schedule.ts`, `sampler.ts`, `world.ts` and renderer/audio sampler holders)
8. In a pine-only world, every `BiomeSampler.at(x)` returns the registry object itself (`toBe(PINE_GAMEPLAY)` / `toBe(PINE_PRESENTATION)`), for x ∈ {`WORLD.MIN_X`, 0, 1500, 1,500,000}. **[Unit]** (`schedule.test.ts`)
9. The existing visual E2E specs (`m37-visual`, `m45-fidelity`, `m494-calm-scene`, `m495-trees`) and the full suite pass in CI on `game/m7` after WP-F and WP-G, when the owner allows a push. Until then, record "⏳ CI" in qa-report.md. **[E2E]**

### 3.C Config split (WP-A, WP-B)

10. `src/config.ts` is **deleted**; no file named `src/config.ts`, `src/config/index.ts` or `src/biomes/index.ts` exists, and no module re-exports another module's values (decision 3). **[Script]** (`test ! -e src/config.ts && test ! -e src/config/index.ts && test ! -e src/biomes/index.ts`; `grep -rn "export \* from\|export {[^}]*} from" src/config src/biomes` empty) + **[Knip]**
11. Global tuning lives in exactly the modules of architecture §3.1: `config/engine.ts`, `world.ts`, `fire.ts`, `fox.ts`, `animals.ts`, `view.ts`, `ui.ts`, `audio.ts`, and `config/art/{sky,ground,trees,fire,actors}.ts` exporting `SKY_ART`, `GROUND_ART`, `TREE_ART`, `FIRE_ART`, `ACTOR_ART`. Keys inside each art group keep their `ART` names. A key may move between art files only to keep a file ≤ 250 lines, grouped by the renderer module that reads it; each such move is listed in decisions.md. **[Review]** + **[Unit]** (P4 new-path column)
12. Config `SPECIES` numbers are inlined into the `sim/species.ts` rows; the `SPECIES as TUNE` alias and the config `SPECIES` export no longer exist; there is exactly one `SPECIES` value export under `src/sim` (decision 2). **[Script]** (`grep -rn "export const SPECIES" src/sim src/config src/biomes` → one hit, `src/sim/species.ts`; `grep -rn "as TUNE" src` empty) + **[Unit]** (P4)
13. `FIRE_BEHAVIOUR` no longer exists as an export anywhere (decision 2). **[Script]** (`grep -rn "FIRE_BEHAVIOUR" src e2e` empty)
14. The import codemod is mechanical: importers change only import lines and `ART.K` → `GROUP_ART.K` / `TERRAIN.K` → biome reads as listed in architecture §2.2. No other expression is rewritten in WP-A/WP-B. **[Review]** (WP-A/WP-B diffs filtered for non-import changes)
15. **E2E specs keep type-checking.** `e2e/m494-calm-scene.spec.ts` and `e2e/m495-trees.spec.ts` (today `import { ART } from '../src/config'`) and any other `e2e/**` file reading a config or private `src/` path are updated to the new module paths with no assertion change; `npm run typecheck:e2e` passes after WP-A, WP-B, WP-E and at the end. No Playwright run locally. **[Type]** + **[Review]**

### 3.D Biome registry and schedule (WP-C, WP-E)

16. `src/biomes/` contains `schedule.ts`, `sampler.ts`, `gameplay.ts`, `presentation.ts`, `pine/gameplay.ts`, `pine/presentation.ts`, `pine/fire.ts` (plus tests and `testBiome.fixture.ts`) with the exports and types of architecture §3.2, §4.1–4.3 and §5.5. `BiomeId` is `string`. **[Review]** + **[Type]**
17. `BIOME_GAMEPLAY` and `BIOME_PRESENTATION` have the same key set; production registries contain only `pine`. **[Unit]** (`registry.test.ts` P5a)
18. The pine gameplay half holds exactly the §2.2 gameplay keys (`shape`, `fuel`, `moisture`, `refuges` incl. `ROCK_CHANCE`, `wildlife`, `wind.MULT = 1`, `fire`) with values equal to the old `TERRAIN` / `REFUGE_KINDS.rock.CHANCE` values; those keys no longer exist in `config/world.ts` or `config/animals.ts`, and `REFUGE_TERRAIN.rock.placement.chance` is deleted. **[Unit]** (P4) + **[Script]** (`grep -n "HILL_AMP\|MOISTURE_MIN\|RABBIT_GAP_MIN\|CHANCE: 1 / 3" src/config` empty)
19. The pine presentation half holds exactly the §2.2 presentation groups (`SKY`, `LIGHT` minus `dir`/`treeSunRef`, `FOG`, `HAZE`, `GROUND`, `ATMOS` incl. the old `palette.ts` M1 tables and the `lighting.ts` foliage ramp, `vegetation` = `TREE.shares` + `aspenRefugeM`, `ambience` = `{ windDb: -40, windHz: 320 }`). The moved literals no longer appear in `palette.ts`, `lighting.ts` or `audio/scene.ts`. Everything listed as global in §2.2 (`SUN`, `GRADE`, `RIDGES`, `GRASS`, `SKY_CLOUD`, species ramps, …) stays in `config/art/*`. **[Unit]** (P4) + **[Script]** (`grep -n "0x2f5a40\|-40\b\|320" src/render/three/lighting.ts src/audio/scene.ts` shows none of the moved literals)
20. **`blendAt` contract** (`schedule.test.ts`), for schedule `{ cycle: ['p','q'], lengthM: 1000, transitionM: 240 }`:
    - x < 0 and x ∈ [0, 1000): `a = b = 0`, `t = 0` (biome 0 covers −∞).
    - x = 1000 exactly: `t = 0` and the sampler returns def(`a`) = `p` (pure previous biome).
    - x = 1120: `a = 0`, `b = 1`, `t = 0.5` exactly (smoothstep midpoint).
    - x = 1240 and x ∈ [1240, 2000): `a = b = 1`, `t = 0`.
    - x = 2000 + 120: `a = 1`, `b = 0`, `t = 0.5` (cycle wraps).
    - t is non-decreasing across [1000, 1240] sampled every metre, and `t(x)` is smoothstep of `(x − 1000)/240`.
    - Same-id cycle `['p','p']`: `t = 0` everywhere.
    - x = 1e9: no NaN, a and b within the cycle.
    - `blendAt` returns the `out` object passed in (no allocation). **[Unit]**
21. **`validateSchedule` / sampler construction** throw for: an empty cycle, `transitionM ≤ 0`, `lengthM ≤ transitionM`, and a cycle id missing from the registry. The missing-id message contains the id. Hot-path lookups have no `?? fallback`. **[Unit]** (`schedule.test.ts`) + **[Review]**
22. **`pickSide` contract:** returns `a` when `t = 0` without hashing; otherwise returns `b` iff `u(key) < t`, where `u` is a fixed integer hash of `key` mapped to [0, 1). Consequences tested: same key and t → same side every call; for a fixed key, side is monotonic in t (once `b`, stays `b` for larger t); over 10,000 consecutive keys, the share of `b` at t ∈ {0.25, 0.5, 0.75} is within ±0.02 of t. No `Rng` is taken or created. **[Unit]** (`schedule.test.ts`)
23. **Mixer completeness and exactness** (`registry.test.ts`, P5b–d): (b) with `other` = pine with every numeric leaf changed, `mix(pine, other, 0.5)` differs from pine at every leaf except the declared non-mixed groups (`gameplay.shape`, copied from `a`; `gameplay.fire`, copied from `a`; `presentation.vegetation`, picked); the test lists those three explicitly so a new unmixed field fails it. (c) `mix(a, b, 0)` equals `a` leaf by leaf (`Object.is`). (d) integer-bounded keys (`*_GAP_*`, `STREAM_W_*`) are integers at t = 0.37. Colours mix in linear light and round to 8-bit channels: `mixRgbLinear(0x000000, 0xffffff, 0.5)` equals `0xbcbcbc` (sRGB of linear 0.5), and t = 0 / t = 1 return the inputs exactly. **[Unit]**
24. **Scratch reuse:** in a transition, two `at(x)` calls with different x return the same scratch object (`toBe`), and that object is not any registry entry; structuredClone'd tuples keep their lengths. **[Unit]** (`schedule.test.ts` or `registry.test.ts`)

### 3.E Fire tables (architecture §5.5, decision 1)

25. `FireTable` (type in `src/biomes/gameplay.ts`) holds exactly: from `FIRE`, `BURN_RATE`, `EMIT`, `SPREAD_WEIGHT`, `INTENSITY_WEIGHT`, `FALLOFF`, `UP_ONE`, `UP_TWO`, `DOWN`, `IGNITION_HEAT`, `HEAT_DECAY`, `SPOT_RATE`, `EXPOSURE_LEAN`; and all of the old `FIRE_BEHAVIOUR` (`WIND`, `SPREAD_CAP`, `SLOPE`, `BACKING`, `BACKBURN`), key names unchanged. Any deviation (a key moved between the table and the globals) has a one-line reason in decisions.md. **[Review]** + **[Type]**
26. `PINE_FIRE` in `src/biomes/pine/fire.ts` holds those values verbatim and is the single source; `BIOME_GAMEPLAY.pine.fire === PINE_FIRE`. **[Unit]** (P4 paths `FIRE.BURN_RATE → PINE_FIRE.BURN_RATE`, `FIRE_BEHAVIOUR.* → PINE_FIRE.*`)
27. The fairness guarantees stay global in `config/fire.ts`: `ROS_CAP`, `SPOT_MIN`, `SPOT_MAX`, `SPOT_BEHIND_FOX`, `BACKBURN_INTENSITY`; the existing `ROS_CAP` vs `MOVE.MAX_SPEED` assertion still exists and passes. **[Unit]** + **[Script]** (`grep -n "ROS_CAP" src/biomes` empty)
28. **Read once per world.** `World` resolves the fire table from the schedule's biome 0 at construction and passes it to `Fire` (constructor) and to every `fireBehaviour.ts` function that used `FIRE_BEHAVIOUR` (explicit `table: FireTable` parameter). `src/sim/fire.ts` and `src/sim/fireBehaviour.ts` import nothing from `biomes/schedule` or `biomes/sampler` and call no `at`/`blendAt`. **[Script]** (`grep -n "blendAt\|sampler\|\.at(" src/sim/fire.ts src/sim/fireBehaviour.ts` empty of biome calls) + **[Review]**
29. **Not mixed in M7.** On the test schedule (criterion 35), the fire table used in every cell, including the pure test stretch, is `PINE_FIRE` (biome 0), even though `TEST_GAMEPLAY.fire` has different numbers; a `PINE_ONLY` world registered alongside the test biome produces the P3 pins. **[Unit]** (`sim/biome.test.ts`)

### 3.F Sim wiring (WP-D)

30. `WorldOptions.biomes?: BiomeSchedule` (default `PINE_ONLY`), `World.biomes` is `readonly` and is the object passed in. `World` builds one gameplay `BiomeSampler` and passes it to `Terrain` by constructor. **[Unit]** + **[Type]**
31. `Terrain.generateColumn(c)` calls `this.biome.at(c)` **once**, at the top, before its first `Rng` draw, and reads every per-biome key from that result; the draw sequence in `generateColumn` is otherwise byte-identical in the diff. `baseHeight` follows rule 2 (blend heights, not parameters; pure positions compute only `hA` with today's exact operand order). `planStream` reads width at `x0` and the post-stream gap at `x1`; `pickTerrainKind` takes the rock chance as a parameter; `director.update` takes `windMult`, which `World.step` reads at `fox.x`. **[Review]** (read-order checklist in qa-report.md) + **[Unit]** (P1, P3)
32. Nothing in the sim draws from, creates or receives an `Rng` for biome purposes; no `RNG_STREAMS` row is added. **[Script]** (`grep -rn "Rng\|Math.random\|deriveRng" src/biomes --include=*.ts | grep -v test` empty; `git diff <kickoff> -- src/sim/rng.ts` empty) + **[Unit]** (P1)
33. **Determinism:** the same seed and schedule give the same run. Two `World`s on the test schedule (criterion 35) with the same seed, driven by the same autopilot until the fox passes x = 1,300, end with equal snapshots and equal `rng.state()`. **[Unit]** (`sim/biome.test.ts`)

### 3.G Render and audio wiring (WP-F)

34. The 3D `Frame` gains `look: BiomePresentation`, set in `fillFrame` from a presentation sampler at `world.fox.x`; the sampler is rebuilt only when `world.biomes` is a different object (new run with a new schedule), never per frame. Every per-frame consumer in §2.2 reads `f.look.*`; module-level colour constants in `terrain/ground.ts` and `terrain/shared.ts` become per-frame `setHex` writes into the same pre-built `Color` objects. The Pixi renderer holds its own sampler and passes `look.ATMOS` to `atmosphere(n, pal, out)`. `GameAudio` adds `windDb`/`windHz` to `SceneInput`, and `updateScene` reads them. Trees and backdrop rows use `blendAt` + `pickSide` per tree, never `at()`. **[Review]** + **[Unit]** (P2, criterion 37)

### 3.H The test biome (architecture §7, decisions 4, 6, 7)

35. **Fixture and schedule.** `src/biomes/testBiome.fixture.ts` exports `TEST_GAMEPLAY`, `TEST_PRESENTATION` and `TEST_SCHEDULE = { cycle: ['pine', 'test'], lengthM: 800, transitionM: 240 }`. The production transition width (decision 6) is used deliberately. Zones: pine for x < 800; pine→test blend over [800, 1040); pure test over [1040, 1600); test→pine over [1600, 1840); pine from 1840. Fixture values are far from pine: moisture 0.6–0.8 (riparian 0.9), `HILL_AMP` 0, `ROCK_CHANCE` 1, `wind.MULT` 0.5, `vegetation.shares` all `[0, 0, 1]` (all aspen), a `fire` table with every number changed, every `SKY`/`LIGHT`/`FOG`/`HAZE`/`GROUND`/`ATMOS` colour visibly different from pine (each channel differs by ≥ 0x30), `ambience = { windDb: -30, windHz: 480 }`. Tests inject it with `vi.mock` on `biomes/gameplay` and `biomes/presentation` (registry row added, nothing else). **[Review]**
36. **Gameplay blend** (`src/sim/biome.test.ts`, seeds 1, 7, 42):
    - (a) Every per-column array value, refuge and spawn with x < 800 is identical to a `PINE_ONLY` world with the same seed (blending is local; no draw shifts).
    - (b) Pure test stretch [1040, 1600): every non-riparian column's moisture ∈ [0.6, 0.8]; `baseHeight` peak-to-peak ≤ 2 × the fixture's `BUMP_AMP` + 0.01 (no hills); every refuge whose kind is rolled there is a rock, except where the global "never two rocks in a row" rule forces a stream; across the three seeds at least one rock falls in that stretch.
    - (c) Transition [800, 1040): each non-riparian column's moisture lies within `[lerp(0.08, 0.6, t), lerp(0.3, 0.8, t)]` at that column's t; the mean moisture of the four 60 m bins strictly increases; on [1600, 1840) it strictly decreases.
    - (d) No seam in the ground: the largest `|height(c+1) − height(c)|` over [780, 1060] and [1580, 1860] is ≤ the larger of the pine-only and test-only worlds' largest step + 0.1 m.
    - (e) Wind: `director.update` with the same state gives wind at fox x = 1,300 equal to exactly 0.5 × the pine-only value, at x = 500 exactly the pine-only value, and at x = 920 (t = 0.5) exactly 0.75 ×.
    - (f) Return to pine (x ≥ 1840): `baseHeight` equals the `PINE_ONLY` value at every sampled x; the gameplay sampler returns `PINE_GAMEPLAY` itself; every non-riparian moisture value is in pine's [0.08, 0.3]. (Placed items after the return may sit at different x than in a pine-only world, because stream and tree gaps drawn in the test stretch carry over; that is expected, not a parity break.) **[Unit]**
37. **Visual blend** (`src/render/three/biomeLook.test.ts`, reusing the `renderParity.test.ts` fake-GL harness without touching that file):
    - (a) Fox at x = 500: `f.look` is `PINE_PRESENTATION` (`toBe`), and the fog colour, sky top, hemisphere sky, exposure and ground litter uniforms equal a `PINE_ONLY` run.
    - (b) Fox at x = 920: each of those uniforms lies strictly between its pine and test value on every channel, and equals `mixPresentation` at t = 0.5 (linear light).
    - (c) Fox at x = 1,300: those uniforms equal a run with schedule `{ cycle: ['test'], … }`.
    - (d) Trees: every gameplay-row and backdrop tree with x in [1040, 1600) is aspen; for x < 800 species equal the `PINE_ONLY` run; in [800, 1040) each tree's side equals `pickSide(blendAt(x), id)` and the aspen share over the three 80 m bins is non-decreasing.
    - (e) 2D: the Pixi renderer's `atmosphere(n, look.ATMOS)` at x = 920 is strictly between pine and test for n ∈ {0, 1}, and equals pine at x = 500.
    - (f) Audio: `updateScene` with the fox at 1,300 sets the wind bed from −30 dB / 480 Hz; at 920 from −35 dB / 400 Hz; at 500 from −40 dB / 320 Hz. **[Unit]**
38. **Data only.** Adding the test biome edits no non-test file: the WP-G diff touches only `src/biomes/testBiome.fixture.ts`, `*.test.ts` files and the layering guard. `git diff <WP-F> <WP-G> --stat -- src/sim src/render src/audio src/game` lists only `*.test.ts` files. **[Review]** + **[Script]**

### 3.I Layering

39. `src/biomes/layering.guard.test.ts` scans source text and fails if: any file under `src/biomes/` (non-test) imports from `sim/`, `render/`, `audio/`, `game/`, `ui/` or `three`/`pixi`; any file under `src/sim/` imports `biomes/presentation` or `biomes/pine/presentation`; `biomes/gameplay.ts`, `biomes/pine/gameplay.ts` or `biomes/pine/fire.ts` import `presentation`; any `src/config/**` file imports outside `src/config/` except the type-only `Species` import in `config/art/actors.ts`. The test is shown to fail by temporarily adding a forbidden import (noted in qa-report.md, not committed). **[Unit]** + **[Review]**
40. No `render/three/*` value enters the `index` chunk and no `three` import enters `src/biomes`: the build's chunk list is unchanged vs WP-0 (same names, none added or removed). **[Build]**

### 3.J Size, structure and hygiene (decision 3)

41. **Line goals (soft, measured at the end, recorded in the m7 README and docs/README log):** every module under `src/config/` and `src/biomes/` (non-test) ≤ 250 lines (`wc -l`); production `src/**` (`.ts`/`.tsx`, excluding `*.test.*` and `*.fixture.*`) grows ≤ 2% vs the WP-0 count (architecture cites 35,031); test lines reported separately with no goal. A miss is reported with its reason, not hidden. **[Script]** + **[Review]**
42. **Hubs don't grow:** `game/loop.ts`, `render/three/ThreeRenderer.ts` and `render/three/actors.ts` each end ≤ their WP-0 line count (loop.ts 239 and ThreeRenderer.ts 198 at M6 close). Before/after recorded in the m7 README. **[Script]**
43. **Cycles:** `npx madge --circular --extensions ts,tsx src` reports ≤ 3 cycles after WP-A, WP-D, WP-F and at the end, none of them new (same list as WP-0 or a subset); none involves `src/config` or `src/biomes`. **[Script]**
44. **No dead code:** `npm run knip` passes after every WP; `testBiome.fixture.ts` is reached only from tests; each module exports only what another file imports; each removed export or deleted symbol (`config.ts`, `FIRE_BEHAVIOUR`, config `SPECIES`, `REFUGE_TERRAIN.rock.placement.chance`, the moved literals) is listed in decisions.md. **[Knip]** + **[Review]**

### 3.K Performance and bundle

45. **Frame time:** `m495-perf` on the M4.95 scenes at High/1×, WP-0 vs after WP-F (and re-checked at the end), alternating ABBA rounds as in M6: mean and p95 per held frame within ±5%. Both outputs in qa-report.md; a larger gap is re-run once to rule out noise before filing. **[Script]**
46. **Hot path:** no new per-frame, per-column, per-cell or per-tree allocation (object/array literals, closures, `structuredClone`, `new Color`) in `fillFrame`, any part `update`, `Terrain.generateColumn`, `baseHeight`, `Fire` step, `director.update`, `updateScene` or tree placement. Scratch objects are built once per sampler. **[Review]** + **[Unit]** (criterion 24 identity; `blendAt` returns `out`)
47. **Bundle:** `gzip -9` of `index` + `ThreeRenderer` grows **≤ 1.5 kB** in total vs WP-0, and the Pixi chunk grows ≤ 0.5 kB; chunk names unchanged (criterion 40). An overrun is reported with its cause and goes to the owner, as in M6 decision 7. **[Build]**

### 3.L Docs (WP-H)

48. `docs/design/tech.md`: §5.1 layer table row (line ~63) names `src/config/*`, `src/biomes/*` and the rules tables instead of `src/config.ts`; §5.11 "A biome" row (line ~248) reads: add `src/biomes/<id>/` (gameplay, presentation, fire), one row in each registry, and the schedule in `src/biomes/schedule.ts`, with the mix/blend/pick rules and a link to architecture §5; §5.11.1 module map (line ~295) lists `src/config/` and `src/biomes/`. Any other tech.md statement the change makes false is updated. **[Review]** + **[Script]** (`grep -n "config\.ts" docs/design/tech.md` returns no line describing current code)
49. `AGENTS.md` game-engineer "Data, not branches" bullet names `src/config/*` and the biome registry (`src/biomes/`) instead of "`config.ts` (moving to … in M7)". **[Review]** + **[Script]** (`grep -n "config\.ts" AGENTS.md` returns only the `playwright.config.ts` mention)
50. `docs/ROADMAP.md` M7 row gets ✅ and its line count is corrected to 1,392 (K1). `docs/README.md` architecture log gets an M7 row: status, unit test count, before/after line counts (largest config module, production growth %), bundle delta, perf result, "`src/sim` behaviour unchanged, GOLDEN not re-pinned", and links (summary, architecture, PM, decisions, QA). `docs/milestones/m7/README.md` exists in the M6 summary format with a line-count table and a short "Adding a biome after M7" walkthrough naming real files and symbols. **[Review]**
51. `decisions.md` records every code-level removal and any yardstick miss accepted by the owner. If any later roadmap row or design spec is made inaccurate by M7 (e.g. M17's "built on the M7 registry" wording, world.md §3.8 references to config), it is updated and logged (AGENTS.md "Keep specs current"). **[Review]**

## 4. Content spec

**None player-facing.** No copy keys, UI, visuals or sounds change, and `src/copy.ts` is untouched (`git diff <kickoff> -- src/copy.ts` empty).

Developer-facing error text (thrown at schedule/sampler construction, never reachable with `PINE_ONLY`) must name the problem and the offending value; exact wording is the engineer's. Required content:

| Condition | Message must include |
| --- | --- |
| Unknown cycle id | The id in quotes, e.g. `Unknown biome "aspen" in schedule cycle` |
| Empty cycle | `cycle` and `empty` |
| `transitionM ≤ 0` or `lengthM ≤ transitionM` | Both numbers |

Docs text is specified by criteria 48–51.

## 5. Edge cases

| Case | Required behaviour |
| --- | --- |
| x behind the start (`WORLD.MIN_X`, title scene) | Pure biome 0; sampler returns the registry object |
| x exactly on a boundary `k·lengthM` | `t = 0`, pure previous biome (criterion 20) |
| x at `k·lengthM + transitionM` | Pure new biome |
| Very large x (long Zen run, 1e6+ m) | No NaN or out-of-range index; cycle wraps |
| Cycle of one id, or repeated adjacent ids (`['p','p']`) | `t = 0` everywhere; no mixing cost |
| Two `at()` calls in one column / frame | Not allowed by design: one call per column at the top, one per frame in `fillFrame`; the scratch is reused (criterion 24) |
| Integer bounds in a blend (`rng.int` with fractional bounds) | Rounded by `mixGameplay` (criterion 23d) |
| Restart with the same schedule | Sampler not rebuilt; no allocation |
| New `World` with a different schedule object | Renderer and audio samplers rebuild once on the next frame |
| 3D → 2D fallback mid-run | Pixi builds its own sampler from `world.biomes`; same look values at the same x |
| Audio never unlocked | Reading `ambience` creates no `AudioContext` (M6 criterion still holds) |
| Quality tier Low/Medium/High | `f.look` is tier-independent; tiers change only what they changed before |
| Reduced motion / reduced flash | Unaffected; blending is not motion and has no flash |
| Registry entry missing in one half | P5a fails in tests; construction throws in any world using it |
| A future field added to `BiomeGameplay`/`BiomePresentation` but not to its mixer | P5b fails |
| Test biome's `fire` table | Never read in M7 (criterion 29) |

## 6. Out of scope

| Item | Why |
| --- | --- |
| Per-biome fire behaviour, per-column fuel-model pick | M17 (decision 1); M7 only shapes `FireTable` |
| Any real second biome, aspen art or content | M17 + A5 |
| Habitat, per-biome encounter RNG stream, rain relief, soundscape layers, undergrowth sets | Their own milestones build them against the §5.4 contract (decision 4) |
| Per-biome baked values (grade LUT, ridges, grass geometry, clouds, sun direction) | Decision 5 |
| Per-column ground tint | Only if M17's art gate finds a seam (decision 6) |
| Seeded biome order | Decision 8 |
| `?biome=` flag, debug-hook biome option, new E2E spec | Decision 7 |
| Splitting `actors.ts`; renaming `ART` keys; retuning any value | M9 / not needed / would break the parity proof |
| Bundle trimming beyond the M7 cap | M12 owns budgets |

## 7. Open questions

None blocking. Clarifications this spec adds (override in decisions.md if wrong):

1. **Test schedule uses the production 240 m transition** (`lengthM: 800, transitionM: 240`) instead of architecture §7's 400/100, so the tests prove decision 6's width and the pure test stretch (560 m) is long enough to always contain a refuge. **Recommended: accept.**
2. **Architecture §7 gameplay assertion 2 ("every refuge there is a rock") is softened** to respect the existing global "never two rocks in a row" rule (criterion 36b). **Recommended: accept;** the rule is gameplay fairness and must not change.
3. **Return-to-pine parity is per-column, not placement-for-placement** (criterion 36f): stream and tree gaps drawn in the test stretch legitimately shift later placements. **Recommended: accept;** full identity is required only before the first transition.
4. **`m495-perf` uses Playwright's `chromium` directly.** M6 ran it locally as a dev script (not the E2E runner, which refuses locally). **Recommended: same as M6** (local, ABBA rounds); if the owner reads AGENTS.md's rule as covering it, run it via a CI workflow dispatch instead and record that.
5. **Bundle cap +1.5 kB gzip** (index + ThreeRenderer) and **+0.5 kB** Pixi, taken from architecture §9's estimate. **Recommended: accept;** overruns go to the owner as in M6.
