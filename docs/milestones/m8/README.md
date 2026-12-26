# M8 Asset pipeline + asset contract: summary

**Status:** ✅ Shipped and merged to `main` (PR #10, `5066904`). CI passed on the PR's final commit (`9668e5f`) and on `main` after the merge: build, all 8 E2E shards (including `e2e/m8-assets.spec.ts`) and all 9 `asset-preview` jobs. The skinned stress measurement (criterion 48) is below. *(Status line corrected 2026-12-26 at the owner's request; it previously said the work wasn't pushed and CI hadn't run.)*
- **Tests:** 2,326 unit tests (100 files), including the closed-schema, validator negative-case, loader cache and tier-swap, fixture determinism and contract-doc tests. Parity pins (GOLDEN, `loop.trace` `9975fc25`, render parity, terrain parity, P4, `pine.parity`) unchanged; nothing re-pinned.
- **Scope:** the content pipeline (manifests, registry, loader, contract, validator, fixtures, previews) proved with two fixtures and the debug placement. No player-visible change: production registers only the procedural `fox`, and no actor reads through the registry until M9.
- **Skipped files:** no design spec or copy (no UI or strings); no `asset-report.md` (no real asset landed; the fixtures are engine test data).
- **tech.md:** §5.9 (`content` diagnostics block), §5.10 (the shipped registry and what M9 owes), §5.11 ("An asset"), §5.11.1 (`src/content/`, `render/three/content/`, `urlOptions` flags).

## What changed

- **Manifests and the contract (`src/content/`).** `contract.ts` holds contract v1 (skeletons, sockets, size classes, provisional budgets, licences, generators); `schema.ts` is the closed manifest schema; `manifest.ts` globs `content/**` (fixtures only in dev and test builds, decision 22); `registry.ts` is the read-only `ContentRegistry`. A guard test keeps the sim out of `src/content` and `src/content` out of every layer.
- **Validator (`scripts/assets/`, `npm run assets:check`).** Manifests and every tier's `.glb` against the contract: Khronos validation, axes, scale, origin, skeleton, sockets, budgets, licence. Runs in CI's `build` job. New pinned dev dependencies `@gltf-transform/core` 4.5.1 and `gltf-validator` 2.0.0-dev.3.10 (decision 20).
- **Loader (`render/three/content/`).** `ContentLoader` hands out instances per id and tier from one cached handle, preloads critical entries at boot, loads authored files through a lazy `gltf` chunk, adapts PBR into the Lambert look (decision 9), and `ContentSlot` swaps tiers with no empty frame. `generators.ts` turns `fox` into an entry.
- **Into the running game.** `?debug=1&asset=<id>[&count=n][&turn=deg]` places instances ahead of the fox, lit by the real scene; skinned quadrupeds run the fox's gait through `QuadrupedBinding`. The debug hook's `content` block reports what was drawn.
- **Fixtures and previews.** `npm run assets:fixtures` writes `test-quadruped` (skinned, sockets) and `test-crate` (static) byte-for-byte reproducibly. `scripts/asset-shots.mjs` shoots an 8-angle turntable plus calm and fire shots per tier locally; CI's `asset-preview` job does the same on asset PRs and uploads a workflow artifact (decisions 1, 30, 31).
- **The content-only proof.** `test-crate` landed in a commit that touches only `content/` and `assets/` (`62fd82d`), and the E2E draws it with no code change.
- **Contract doc.** [asset-contract.md](../../design/asset-contract.md) v1; a unit test fails if a bone, socket, size class, licence or budget in `contract.ts` is missing from it.

## Fixtures

| Entry | Motion | Triangles (High / Low) | Files (High / Medium / Low) |
| --- | --- | --- | --- |
| `test-quadruped` (species, small-animal) | skinned, quadruped skeleton, 3 sockets | 240 / 132 | 32,212 / 26,548 / 19,468 B |
| `test-crate` (props, prop-small) | static, plank texture | 108 / 12 | 11,824 / 7,120 / 2,480 B |
| `fox` (production) | procedural generator | 1,196 at every tier | — |



## Baselines (WP-0)

Measured at kickoff `fd0e11b` on the WP-0 machine (macOS, Node 22.21.0, `vite build` 8.4.4).

### Lines

Production = `src/**/*.{ts,tsx}` excluding `*.test.*` and `*.fixture.*` (criterion 44).

| File or group | WP-0 | Goal |
| --- | --- | --- |
| Production `src/**` | 35,633 | ≤ +2% (≤ 36,345) |
| Test lines (no goal) | 16,283 | — |
| `game/loop.ts` (hub) | 239 | ≤ WP-0 |
| `render/three/ThreeRenderer.ts` (hub) | 198 | ≤ WP-0 |
| `render/three/actors.ts` (hub until M9) | 850 | ≤ WP-0 |
| `render/three/actorStage.ts` | 140 | ≤ 250 |

### Bundle per load path

`gzip -9` of every JS file each backend's load path downloads ([M7 decision 23](../m7/decisions.md)): `npm run build`, then `gzip -9 -c <chunk> | wc -c` summed.

| Load path | Chunks | WP-0 |
| --- | --- | --- |
| 3D | `index` + `ThreeRenderer` + `weather` | 341,980 B |
| 2D | `index` + `Renderer` (Pixi) + `weather` | 204,751 B |
| Chunk names | 15 JS chunks (index, ThreeRenderer, Renderer, weather, diagnostics, perimeter, renderTiming, and eight Pixi chunks) | — |

### Import cycles

`npx madge --circular --extensions ts,tsx src`: **3**, unchanged since M7: `sim/terrain.ts > sim/refugeTerrain.ts`, `game/debugHook.ts > render/diagnostics.ts > render/types.ts`, `render/diagnostics.ts > render/types.ts`.

### Procedural content per tier (decision 4)

Measured from today's builders in a throwaway Vitest file (not committed): triangles from each geometry's index or vertex count, bones from the skeleton, draw calls from the meshes a species or layer adds, bytes as glTF would store the mesh (float32 position, normal and colour, `u8×4` joints, float weights, the index if any). Followers, props and refuges have no level of detail, so their numbers are the same at every tier. Trees use LOD 0 at High and Medium and LOD 1 at Low (`SKY_ART.QUALITY.*.lod[0]`, the gameplay row).

| Entry | Size class | Triangles (High / Medium / Low) | Bones | Draw calls | Bytes |
| --- | --- | --- | --- | --- | --- |
| Fox (`species/fox.ts`, skinned) | small-animal | 1,196 | 23 | 2 (lit + contour) | 200,928 |
| Rabbit (instanced parts) | small-animal | 374 | 0 (3 parts) | 3 per species | 34,992 |
| Owlet (instanced parts) | small-animal | 240 | 0 (3 parts) | 5 per species | 25,920 |
| Deer (instanced parts) | large-animal | 710 | 0 (12 parts) | 10 per species | 50,760 |
| Parent owl (instanced parts) | large-animal | 568 | 0 (5 parts) | 4 per species | 43,632 |
| Pine (`flora/conifer.ts`) | tree | 1,462 / 1,462 / 170 | 0 | 1 per species × LOD | 105,264 / 105,264 / 12,240 |
| Fir | tree | 1,418 / 1,418 / 174 | 0 | 1 per species × LOD | 102,096 / 102,096 / 12,528 |
| Aspen | tree | 700 / 700 / 142 | 0 | 1 per species × LOD | 50,400 / 50,400 / 10,224 |
| Prop, largest kind (boulder; log 48, stump 32) | prop-small | 80 | 0 | 1 for every prop | 8,640 |
| Rock outcrop refuge (largest over seeds 1–8) | refuge | 633 | 0 | 1 per refuge | 68,364 |

Provisional contract v1 budgets are these numbers × 1.5 for the largest entry in each size class (decision 4), rounded up; they live once in `src/content/contract.ts` (WP-A) and are listed in the [budgets](#provisional-budgets-contract-v1) below.

### Provisional budgets (contract v1)

Triangles and bones are measured × 1.5. Procedural content has no textures or files, so texture size and file size follow [decision 12](decisions.md): bytes are the measured geometry bytes × 1.5 plus one byte per texel of the tier's largest texture.

| Size class | Triangles (High / Medium / Low) | Bones | Texture (High / Medium / Low) | Bytes (High / Medium / Low) |
| --- | --- | --- | --- | --- |
| small-animal | 1,794 / 1,794 / 1,794 | 35 | 1024 / 512 / 256 | 1,349,968 / 563,536 / 366,928 |
| large-animal | 1,065 / 1,065 / 1,065 | 35 | 1024 / 512 / 256 | 1,124,716 / 338,284 / 141,676 |
| tree | 2,193 / 2,193 / 261 | 0 | 1024 / 512 / 256 | 1,206,472 / 420,040 / 84,328 |
| prop-small | 120 / 120 / 120 | 0 | 512 / 256 / 128 | 275,104 / 78,496 / 29,344 |
| refuge | 950 / 950 / 950 | 0 | 1024 / 512 / 256 | 1,151,122 / 364,690 / 168,082 |

Bones for both animal classes are the quadruped skeleton's 23 × 1.5 (no large animal is skinned today; decision 10 makes them skinned on the same skeleton). M12 replaces every number here with final budgets as a contract version bump.

## After WP-D (engine side)

Same machine and method as the baselines.

| Measure | WP-0 | After WP-D | Note |
| --- | --- | --- | --- |
| Production `src/**` | 35,633 | 36,816 (+1,183, +3.3%) | Over the ≤ 36,345 goal: [decision 28](decisions.md) |
| Test lines | 16,283 | 17,086 | Plus 676 in `scripts/assets/` |
| `game/loop.ts` | 239 | 239 | |
| `render/three/ThreeRenderer.ts` | 198 | 198 | |
| `render/three/actors.ts` | 850 | 850 | |
| `render/three/actorStage.ts` | 140 | 166 | |
| 3D load path (gzip -9) | 341,980 B | 352,649 B (+10,669) | [Decision 23](decisions.md): +8,270 is three.js classes GLTFLoader needs, hoisted into `ThreeRenderer` |
| 2D load path (gzip -9) | 204,751 B | 204,936 B (+185) | `?asset=`/`?count=` parsing in `index` |
| `gltf` chunk (lazy, authored entries only) | — | 14,146 B | Not modulepreloaded; the only chunk with `GLTFLoader` |
| `diagnostics` chunk (`?debug=1` only) | — | 3,910 B | Holds `DebugPlace` and the quadruped binding |
| JS chunks | 15 | 16 | + `gltf` |
| Fixture bytes in `dist/` | — | none | No `.glb`, no fixture JSON (decision 22) |
| Import cycles (madge) | 3 | 3 | Unchanged |
| Vitest | — | 2,318 tests in 99 files | Parity pins untouched |

## Final measures

Same machine and method as the baselines, at the end of WP-H.

| Measure | WP-0 | Final | Goal |
| --- | --- | --- | --- |
| Production `src/**` | 35,633 | 36,829 (+1,196, +3.36%) | ≤ 2% ❌, accepted by the owner ([decision 28](decisions.md)); +13 since WP-D is `?turn=` and `timeRender`'s p50 |
| Test lines (no goal) | 16,283 | 17,118 | Plus 893 lines in `scripts/assets/` (231 of them tests) |
| `game/loop.ts` (hub) | 239 | 239 | ≤ WP-0 ✅ |
| `render/three/ThreeRenderer.ts` (hub) | 198 | 198 | ≤ WP-0 ✅ |
| `render/three/actors.ts` (hub until M9) | 850 | 850 | ≤ WP-0 ✅ |
| `render/three/actorStage.ts` | 140 | 166 | ≤ 250 ✅ |
| Largest new module | — | `debugPlace.ts` 184 lines | ≤ 250 ✅ |
| 3D load path (gzip -9) | 341,980 B | 352,684 B (+10,704) | ≤ 1.5 kB ❌, accepted by the owner ([decision 23](decisions.md)) |
| 2D load path (gzip -9) | 204,751 B | 204,976 B (+225) | URL flag parsing in `index` |
| New chunks | 15 | 16: + `gltf` (14,146 B, lazy) | only the GLTFLoader chunk ✅ |
| Fixture bytes in `dist/` | — | none | ✅ |
| Import cycles (madge) | 3 | 3, none in `src/content` or `render/three/content` | ✅ |

## Skinned stress measurement (criterion 48)

`m495-perf.mjs` on the dev server (fixtures are dev-only), 1280×720 at DPR 1, seed 3, calm at 35 m and fire at 60 m, `FRAME=1` so the held frame shows the fox and the row ([decision 33](decisions.md)); 10 s per sample, `?debug=1&asset=test-quadruped&count=15` against the same URL without `asset`, 3 alternating pairs, every sample started with the 1-minute load below 15 (8.4–14.2). All 15 animals were on screen in every placed sample. Means of the three pairs:

| Case | Draw calls | p50 (ms) | p95 (ms) | Per animal |
| --- | --- | --- | --- | --- |
| High calm | 54 → 84 | 36.4 → 39.5 (+8.3%) | 44.6 → 50.5 (+13.4%) | 2 draws, +0.20 ms p50, +0.40 ms p95 |
| High fire | 55.7 → 85.7 | 34.4 → 36.9 (+7.1%) | 40.8 → 43.8 (+7.4%) | 2 draws, +0.16 ms p50, +0.20 ms p95 |
| Low calm | 29.3 → 59.3 | 18.4 → 19.9 (+8.3%) | 22.0 → 23.9 (+8.5%) | 2 draws, +0.10 ms p50, +0.12 ms p95 |
| Low fire | 30.7 → 60.7 | 17.7 → 17.9 (+1.1%) | 21.0 → 22.3 (+6.0%) | 2 draws, +0.01 ms p50, +0.08 ms p95 |

- **Two draw calls per animal** (the lit body and its contour) at both tiers: every instance is its own skinned mesh. Triangles grow by twice the fixture's count (240 at High, 132 at Low).
- **Low stays under the 10% p95 line on average** (+8.5% calm, +6.0% fire), so no Low-tier mitigation is required. It's close, and noisy: single pairs ranged from −5% to +18%. If M16's real animals are heavier than the fixture, the first lever is still fewer Low bones (a shorter tail chain, decision 10), then sharing one contour pass.
- **High calm's p95** (+13.4%) is pulled by one pair (+40%); the other two were +4% and −0%.
- **Caveats:** numbers compare within this run only. They come from the dev server, not a production build, on this machine's GPU with other processes running; M12 owns budgets. A first run with the default held frame was discarded because the camera had not framed the row ([decision 33](decisions.md)).

## Adding an asset after M8

1. **Read [the asset contract](../../design/asset-contract.md):** scale and axes, origin at the feet, the standard skeleton and sockets for its body plan, the per-tier budgets of its size class, materials, licence.
2. **Add the files:** `assets/<type>/<id>/{high,medium,low}.glb`, exported to the contract (the Low tier is a lighter version of the same model).
3. **Add the manifest:** `content/<type>/<id>.json` (copy `content/fixtures/species/test-quadruped.json` or `content/fixtures/props/test-crate.json`): id, type, size class, height, motion, skeleton, sockets, the three tier files, licence.
4. **Check it:** `npm run assets:check`. Each problem is one line naming the entry or file and what is wrong.
5. **Look at it:** `npm run dev`, then `?debug=1&asset=<id>` (add `&count=15` for a crowd, `&turn=45` to see it from several sides), or `IDS=<id> node scripts/asset-shots.mjs <gitignored screens dir> <dev server URL>` for the turntable and calm and fire shots at every tier. Never commit the images.
6. **Open one pull request per asset.** CI runs `assets:check` and uploads the `asset-preview-<id>-<tier>` artifacts for the reviewer.
7. **Until M9** nothing but the debug placement draws a new entry. From M9 a `static` or `skinned` swap is a manifest edit; `parts` waits for its first crowd consumer.

## Pipeline

| Role | Output |
| --- | --- |
| Architect | [architecture.md](architecture.md): pipeline design, loader, contract, validator, binding, WPs 0–H, owner questions Q1–Q10 |
| PM | [pm-spec.md](pm-spec.md): 48 acceptance criteria |
| Engineers | WP-0 to WP-D (baselines, schema and registry, validator, loader, binding and debug placement), then WP-E to WP-H (fixtures, previews and the CI job, the content-only crate and E2E, contract doc, docs) and the criterion 48 measurement |
| Decisions | [decisions.md](decisions.md): 33 rows; 23 and 28 (bundle and line overruns) accepted by the owner |

## Still weak

- **E2E passed in CI** (PR #10, run 51986592116, all 8 shards). The first run failed on a stale assertion in (f), `world.over` `toBe(false)` where a live run is `null` (the colour change itself had passed); fixed in `372de90`. The `asset-preview` job outgrew its timeout on a three-entry PR and became a per-(entry, tier) matrix (decision 40).
- **The `asset-preview` job hasn't run** on a real asset PR; its runtime on a hosted runner is unknown.
- **The fox manifest lists no sockets**, so socket checks only bite on `test-quadruped`.
- **Preview crops at DPR 1** are small for fine detail.
- **Criterion 48 ran on the dev server**, not a production build.
