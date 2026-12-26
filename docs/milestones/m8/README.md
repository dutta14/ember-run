# M8 Asset pipeline + asset contract: summary

**Status:** 🚧 In progress (WP-0 to WP-D landed; WP-E to WP-H to come). The rest of this summary is written as the work packages land.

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
