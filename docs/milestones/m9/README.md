# M9 Content registry for every visual: summary

**Status:** Built; QA and code review done, and every finding fixed in one engineer fix pass ([qa-report.md](qa-report.md) R2 ledger, decisions 51–55). WP-0 to WP-5 on `game/m9` (not pushed). The yardstick overruns and K9 are accepted provisionally by the Architect (decision 56) pending the owner's confirmation; E2E runs on CI when the owner says to push.

## Baselines (WP-0)

Measured at kickoff `b631926` (`git diff b631926 -- src` empty at measurement) on the WP-0 machine (macOS, Node 22.21.0, `vite build` 8.4.4), with the same methods as [M8](../m8/README.md#baselines-wp-0).

### Before-shots (criterion 2)

Taken locally by the owner or QA with the `scripts/*-shots.mjs` scripts (High, Medium and Low; calm and fire-lit; same seed and spot) and kept outside the repo. No image is committed: `git ls-files | grep -iE '\.(png|jpe?g|webp)$'` adds nothing.

### Lines

Production = `src/**/*.{ts,tsx}` excluding `*.test.*` and `*.fixture.*` (criterion 48).

| File or group | WP-0 | Goal |
| --- | --- | --- |
| Production `src/**` | 36,878 | ≤ +2% (≤ 37,615) |
| Test lines (no goal) | 17,316 | — |
| `game/loop.ts` (hub) | 239 | ≤ WP-0 |
| `render/three/ThreeRenderer.ts` (hub) | 198 | ≤ WP-0 |
| `render/three/actors.ts` | 850 | shrinks (WP-2) |
| `render/three/actorStage.ts` | 166 | ≤ 250 |

### Bundle per load path

`gzip -9` of every JS file each backend's load path downloads ([M7 decision 23](../m7/decisions.md)): `npm run build`, then `gzip -9 -c <chunk> | wc -c` summed.

| Load path | Chunks | WP-0 | Goal |
| --- | --- | --- | --- |
| 3D | `index` (88,386) + `ThreeRenderer` (260,133) + `weather` (4,112) | 352,631 B | ≤ +3,000 B (≤ 355,631) |
| 2D | `index` (88,386) + `Renderer` (Pixi, 112,476) + `weather` (4,112) | 204,974 B | unchanged |
| Chunk names | 16 JS chunks (the M8 fifteen plus the lazy `gltf` chunk, 14,227 B, off both load paths; `diagnostics` 4,040 B) | — | — |

### Import cycles

`npx madge --circular --extensions ts,tsx src`: **3**, unchanged since M7: `sim/terrain.ts > sim/refugeTerrain.ts`, `game/debugHook.ts > render/diagnostics.ts > render/types.ts`, `render/diagnostics.ts > render/types.ts`.

### Procedural content per tier (criterion 1)

Measured from today's builders in a throwaway Vitest file (not committed): triangles from each geometry's index or vertex count, draw calls from the meshes a species or layer adds (a part with an outline hull adds a contour draw). Followers, props, refuges and scenery have no level of detail, so their numbers are the same at every tier. Trees use LOD 0 at High and Medium and LOD 1 at Low (`SKY_ART.TIER.*.lod[0]`, the gameplay row); the full LOD 0 / 1 / 2 chain is in brackets.

| Entry | Triangles (High / Medium / Low) | Draw calls |
| --- | --- | --- |
| `fox` (skinned, 23 bones) | 1,196 | 2 (lit + contour) |
| `rabbit` (instanced parts) | 374 | 3 per species |
| `deer` (instanced parts) | 710 | 10 per species |
| `owlet` (instanced parts) | 240 | 5 per species |
| `parent-owl` (instanced parts) | 568 | 4 per species |
| `pine` | 1,462 / 1,462 / 170 (LODs 1,462 / 170 / 28) | 1 per species × LOD |
| `fir` | 1,418 / 1,418 / 174 (LODs 1,418 / 174 / 28) | 1 per species × LOD |
| `aspen` | 700 / 700 / 142 (LODs 700 / 142 / 22) | 1 per species × LOD |
| `boulder` (all three variants) | 80 | 1 for every prop |
| `log` | 48 | (shared prop draw) |
| `stump` | 32 | (shared prop draw) |
| `refuge-rock` (largest over seeds 1–8) | 633 | 1 per refuge |
| `shrub` | 320 | 1 (instanced) |
| `tuft` | 18 | 1 (instanced) |
| `trunk` (foreground trunk) | 298 | 1 (instanced) |

## Progress

### WP-1 (handles, generators, guard, boot order)

- **Handles.** `ContentModel` is discriminated on `form` (`model` today; `batch` with WP-2, `kit` with WP-3: decision 13). `ContentLoader.acquire`/`release` count references and free at zero; `ContentSlot` swaps each consumer in one step and then releases the old tier (decisions 14, 15).
- **Generators.** `render/three/content/generators/` (`fox.ts`, `index.ts`) with `(ctx, tier, params)`. Prop and understorey builders moved into builder-only modules (`propKinds.ts`, `propGeometry.ts`, `terrain/understoreyGeometry.ts`).
- **Guard.** `content/generators.guard.test.ts`: builders only from `generators/*` (direct or through a barrel), `SOUNDS` only from `audio/sounds.ts`; today's importers sit on a commented allow-list that WP-2, WP-3 and WP-4 shrink to empty (decision 19).
- **Boot.** `stage.ready`, then `compileAsync`, under one abort race (decision 17; the attach step lands with WP-2).
- **Deferred to WP-2:** `DebugPlace` narrowing by form and the fox's real pose (decision 16).

### Yardstick after WP-1

| Measure | WP-0 | After WP-1 | Goal |
| --- | --- | --- | --- |
| Production `src/**` lines | 36,878 | 36,937 (+59, +0.16%) | ≤ 37,615 |
| `loop.ts` / `ThreeRenderer.ts` / `actors.ts` / `actorStage.ts` | 239 / 198 / 850 / 166 | unchanged | — |
| 3D load path | 352,631 B | 352,703 B (+72) | ≤ 355,631 |
| 2D load path | 204,974 B | 204,982 B (+8) | unchanged |
| Import cycles | 3 | 3 | — |
| Unit tests | — | 2,355 (105 files) | — |

The 2D load path's +8 B is chunk-hash noise: `index`, `Renderer` and `weather` are byte-identical to WP-0 once the hashed chunk names inside them are normalised; only the embedded `ThreeRenderer-<hash>` and `index-<hash>` names changed. `git diff b631926 -- src/sim src/render/pixi` is empty. Pins unchanged (R5 log in [decisions](decisions.md)).

### WP-2 (species)

- **Entries.** Five procedural species manifests (`fox`, `rabbit`, `deer`, `owlet`, `parent-owl`), all critical and `motion: skinned` (owls on `bird`). `generators/followers.ts` returns the new **`batch`** form (geometry only); motion metadata lives in `species/motion.ts` and `species/owlMotion.ts`, values unchanged.
- **Actors.** `actors.ts` (850 lines) is gone: `actors/view.ts`, `fox.ts`, `followers.ts`, `followerDraw.ts`, `riders.ts`, plus `parts.ts`, `foxTrail.ts` and `followerStates.ts` (decision 23). The fox draws from the fox handle; `ContentInstance` names bones and sockets by lookup (decision 20).
- **Skinned followers.** `SkinnedFollowers` and `poseQuadruped` draw a skinned `model` handle per animal; the batch path stays for procedural entries and owls (decisions 2, 25–27).
- **Boot.** `stage.ready` (critical species at `startTier`), then the views attach in today's order, then `compileAsync`, under one abort race (decision 22).
- **Debug.** `?debug=1&swap=<id>:<fixture>` (dev and test builds only; `dist/` holds no fixture ID); `diagnostics({ content: true })` adds `content.drawn` (decisions 21, 30). `DebugPlace` places models only and follows the gameplay fox's pose; `FoxGaitDriver` is deleted (decision 28).
- **Tiers.** Species follow the quality tier: an authored entry rebuilds from the new tier's handle through the atomic swap; a procedural entry records the tier (decision 31).
- **Guard.** WP-2's allow-list rows are removed; WP-3's eight rows and WP-4's `AudioEngine.ts` row remain.
- **E2E.** `e2e/m9-registry.spec.ts` (type-checked here; runs on CI). Every check is live, including 39f's tier.

### Yardstick after WP-2

| Measure | WP-0 | After WP-2 | Goal |
| --- | --- | --- | --- |
| Production `src/**` lines | 36,878 | 37,880 (+1,002, +2.72%) | ≤ 37,615 (**over by 265**, decision 32) |
| `loop.ts` / `ThreeRenderer.ts` / `actorStage.ts` | 239 / 198 / 166 | 239 / 198 / 161 | ≤ WP-0 / ≤ WP-0 / ≤ 250 |
| `actors.ts` | 850 | deleted | shrinks |
| `actors/` modules | — | `view` 250, `fox` 248, `followerStates` 220, `followers` 201, `riders` 145, `followerDraw` 125, `parts` 97, `foxTrail` 66, `speciesTiers` 64, `foxSwap` 37, `backdrops` 30 | each ≤ 250 |
| 3D load path | 352,631 B | 356,934 B (`index` 88,386 + `ThreeRenderer` 264,435 + `weather` 4,113; +4,303) | ≤ 355,631 (**over by 1,303**, decision 32) |
| 2D load path | 204,974 B | 204,978 B (`index`, `Renderer` and `weather` byte-identical to WP-0 with hashed chunk names masked; +4 is name entropy) | unchanged |
| Import cycles | 3 | 3 | — |
| Unit tests | — | 2,382 (107 files) | — |

`git diff b631926 -- src/sim src/render/pixi` is empty. Pins unchanged (R5 log in [decisions](decisions.md)).

### WP-3 (trees, props, rock, scenery)

- **Entries.** Ten procedural manifests, all critical: `pine`, `fir`, `aspen` (trees), `boulder`, `log`, `stump` (props), `refuge-rock` (refuges), `shrub`, `tuft`, `trunk` (scenery); generators in `generators/{trees,props,rock,scenery}.ts`.
- **Kits.** The `kit` form (geometry pieces; the view keeps materials, burn, wind and the matched depth material: decision 34). `Forest` (three distance LODs per tree), `PropsView` (one packed mesh, a slot per id: decision 37), the understorey and the backdrop trunks claim kits at boot in the pre-M9 order.
- **Rock.** `refuge-rock` is a model built per placement; an authored rock is fitted to the def's span, height and depth (`fitRock`, decision 35).
- **Swaps.** `?debug=1&swap=` takes trees (`pine:test-tree`, through the tree conform: decision 38), props (`log:test-crate`) and the rock (`refuge-rock:test-rock`); the loader's `ACCEPTS` table refuses the wrong form or motion (decision 39). `content.drawn` counts every scenery id (decision 40). New fixtures: `test-tree`, `test-rock` (decision 41).
- **Tiers.** `ContentTiers` (from `SpeciesTiers`) serves actors and scenery; authored kits and models swap atomically, procedural kits record the tier (decision 36).
- **Biome.** `biomes/pine/content.ts` names the pine biome's ids; the 3D views read species and prop ids from it (criterion 17, decision 42).
- **Guard.** Every WP-3 allow-list row is gone; only WP-4's `audio/AudioEngine.ts → audio/soundBank.ts` (`SOUNDS`) remains.
- **E2E.** `e2e/m9-registry.spec.ts` covers every visual id (preload, procedural kind and form, tier) and the static swaps (kind authored, copies drawn, no errors, same seeded outcome). Type-checked here; runs on CI.

### Yardstick after WP-3

| Measure | WP-0 | After WP-3 | Goal |
| --- | --- | --- | --- |
| Production `src/**` lines | 36,878 | 38,399 (+1,521, +4.12%) | ≤ 37,615 (**over by 784**, decision 43) |
| `loop.ts` / `ThreeRenderer.ts` / `actorStage.ts` | 239 / 198 / 166 | 239 / 198 / 161 | ≤ WP-0 / ≤ WP-0 / ≤ 250 |
| `actors/` modules | — | `view` 250, `fox` 248, `followerStates` 220, `followers` 201, `followerDraw` 150, `riders` 145, `parts` 97, `foxTrail` 66, `foxSwap` 37, `backdrops` 30 (`speciesTiers` moved to `content/tiers.ts`) | each ≤ 250 |
| 3D load path | 352,631 B | 359,583 B (`index` 88,390 + `ThreeRenderer` 267,080 + `weather` 4,113; +6,952) | ≤ 355,631 (**over by 3,952**, decision 43) |
| 2D load path | 204,974 B | 204,980 B (`index`, `Renderer` and `weather` byte-identical to WP-0 with hashed chunk names masked) | unchanged |
| Lazy chunks | `gltf` 14,227 B | `gltf` 14,773 B (tree conform), `diagnostics` 3,219 B | off both load paths |
| Import cycles | 3 | 3 | — |
| Unit tests | — | 2,398 (110 files) | — |

`git diff b631926 -- src/sim src/render/pixi` is empty. `dist/` holds no `.glb` and no fixture id. Pins unchanged (R5 log in [decisions](decisions.md)).

### WP-4 (sounds)

- **Entries.** 41 procedural `audio` manifests, `content/audio/sfx-<SoundId>.json`, one per `SoundId`, generator `sfx`, not critical (decision 45). `manifest.test.ts` checks the id set equals the sound bank's both ways.
- **Resolver.** `audio/sounds.ts` resolves every audio entry to its recipe once, through `ContentRegistry`; live playback (`AudioEngine.play`) and the offline render both call `sound(id)`. An entry that names no recipe is an error line, never a throw; an id with no entry plays nothing (`play` returns `false`).
- **Loaders.** `content/audioManifest.ts` (audio JSON only, type-only imports) and `content/visualManifest.ts` (everything else, GLBs, dev fixtures); `manifest.ts` keeps `parseManifest` (decision 44). `index` holds no visual manifest and `ThreeRenderer` no `sfx-` id. `assets:check` still validates all 60 entries together. Ambience and music are unchanged.
- **Guard.** `audio/sounds.ts` is the only importer of `SOUNDS`; the allow-list is deleted and the guard asserts zero violations (decision 46).

### WP-5 (docs)

tech.md §5.10, §5.11 and §5.11.1 describe the shipped registry (3D and audio only) and what M16, M16.1 and M22–M24 still owe; [asset contract](../../design/asset-contract.md) v1.1 (additive, entries keep `"contract": 1`; `contract.test.ts` now also checks every generator name); the ROADMAP M9 row notes the scope and the owl exception; ASSET_ROADMAP A2 logs the batch-path deletion.

## Final measures

Same methods and machine as WP-0, re-measured after the fix pass. Unit tests 2,472 in 112 files (2,406 in 111 after WP-5, 2,463 after QA; 2,355 in 105 after WP-1); production lines exclude `*.test.*` and `*.fixture.*`.

| Measure | WP-0 | Final | Goal |
| --- | --- | --- | --- |
| Production `src/**` lines | 36,878 | 38,599 (+1,721, +4.67%) | ≤ 37,615 (**over by 984**, decisions 49, 55) |
| Test lines (no goal) | 17,316 | 18,748 | — |
| `game/loop.ts` (hub) | 239 | 239 | ≤ WP-0 |
| `render/three/ThreeRenderer.ts` (hub) | 198 | 198 | ≤ WP-0 |
| `render/three/actors.ts` | 850 | deleted | shrinks |
| `render/three/actors/` | — | `view` 248, `fox` 248, `followerStates` 220, `followers` 201, `riders` 145, `followerDraw` 125, `parts` 97, `foxTrail` 66, `foxSwap` 37, `backdrops` 30 | each ≤ 250 |
| `render/three/actorStage.ts` | 166 | 170 | ≤ 250 |
| 3D load path | 352,631 B | 361,572 B (`index` 89,852 + `ThreeRenderer` 267,599 + `weather` 4,121; +8,941; 361,003 before the fix pass) | ≤ 355,631 (**over by 5,941**, decisions 49, 55) |
| 2D load path | 204,974 B | 206,384 B (`index` 89,852 + `Renderer` 112,411 + `weather` 4,121; +1,410; 206,398 before the fix pass) | unchanged (**+1,410**, K9, decision 48) |
| Lazy chunks | `gltf` 14,227 B | `gltf` 14,834 B (tree conform), `diagnostics` 3,287 B | off both load paths |
| JS chunks | 16 | 16 | — |
| Import cycles | 3 | 3 | — |

The 2D growth is all WP-4: up to WP-3 the 2D path was byte-identical to WP-0 with hashed chunk names masked. Masked against WP-3, `index` grows 1,473 B (the 41 sound manifests, their glob keys, `ContentRegistry` and `sounds.ts`; the sound bank was already there), `Renderer` shrinks 60 B and `weather` grows 2 B; those two differ from WP-3 only in minified import names, because `index`'s exports were renamed. Pixi's own code is unchanged: `git diff b631926 -- src/sim src/render/pixi` is empty.

Per-entry triangles and draw calls are the WP-0 table above: every generator builds the pre-M9 geometry (pine and render parity unchanged), so no procedural entry changed. `dist/` holds no `.glb` and no fixture id. Pins unchanged after every WP (R5 log in [decisions](decisions.md)).

## Swapping a model after M9

Each swap is a manifest edit: replace the entry's `source` with `{ "kind": "authored", "tiers": { … } }`, add the three GLBs under `assets/<type>/<id>/`, run `npm run assets:check`, and try it first in a dev build with `?debug=1&swap=<id>:<fixture-id>`. When it passes the fidelity gate at every tier, the procedural generator and its tests are deleted in a reviewed follow-up (asset contract §1, replacement rule).

| Consumer | Entry | What the game does with an authored file |
| --- | --- | --- |
| The fox (`actors/fox.ts`, `foxSwap.ts`) | `fox`: `skinned`, `quadruped`, `socket_mouth` | Fitted to the fox's height; the gait drives the contract skeleton through `QuadrupedBinding`; the carried ember rides `socket_mouth` |
| Rabbit and deer (`actors/followerDraw.ts`) | `rabbit`, `deer`: `skinned`, `quadruped` | A pool of skinned copies replaces the instanced batch; `poseQuadruped` writes each animal's state and gait onto the bones |
| Owlet and parent owl | `owlet`, `parent-owl`: `skinned`, `bird` | **Not swappable in M9:** the bird binding ships with M16 A2; until then they draw the procedural batch |
| Trees (`Forest`) | `pine`, `fir`, `aspen`: `static`, materials `trunk` and `foliage` | The tree conform merges it into a kit; burn colouring, wind and the depth material work as on the procedural tree; one file per tier serves all three distance LODs |
| Props (`PropsView`) | `boulder`, `log`, `stump`: `static` | The prop's slot in the packed mesh draws the authored geometry at the same placements |
| The rock refuge (`RefugeLayer`) | `refuge-rock`: `static` | One authored rock, fitted to each placement's span, height and depth |
| Understorey and backdrop trunks | `shrub`, `tuft`, `trunk` | **Not swappable in M9:** kits only until M16.1's forest-floor system |
| Sounds (`audio/sounds.ts`) | `sfx-<SoundId>` | **Procedural only** (contract §15); authored audio needs a milestone decision |

## Models used (R3)

| Item | Record |
| --- | --- |
| Dates | Kickoff 2026-12-26 (`b631926`); WP-0 to WP-5 built the same day |
| Owner hours | Owner answers at kickoff (K1–K8, research requests); not estimated further here |
| Agent sessions | One orchestrated session: the Architect (GitHub Copilot CLI in Auto mode, model chosen per turn) wrote the architecture and ran the pipeline; the PM spec, and each work package (WP-0 to WP-5), were done by Copilot general-purpose sub-agents. WP-4 and WP-5 were one engineer session |
| Models | Auto mode does not record which model served each turn, so no per-role model is claimed here |
| Review/fix loops | Architecture: one design-review revision before the PM spec. Code: one loop. QA (4 findings, 1 fixed in QA) and code review (2 findings) ran in parallel; one engineer fix pass fixed the remaining 3 QA findings and both review findings (`818c0f1..3b73b17`) |
