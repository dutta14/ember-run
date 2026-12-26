# M9 Content registry for every visual: summary

**Status:** In progress. WP-0 (baseline) and WP-1 (handle forms, `acquire`/`release`, generators folder, guard, boot order) on `game/m9`; WP-2 onwards not started.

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
