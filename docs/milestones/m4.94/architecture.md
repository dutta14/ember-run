# M4.94 Calm-scene fidelity: architecture

Owner-found on 2026-12-23: a wide calm view on **High** 3D (desktop, Retina) fails the fidelity bar. Roadmap row: [ROADMAP.md, Phase 4](../../ROADMAP.md). Audit findings: [fidelity-audit.md, findings after M4.93](../../fidelity-audit.md#findings-after-m493-owner-2026-12-23).

Presentation only. `src/sim` is not touched; GOLDEN, seeds and every rules table stay the same. The 2D (Pixi) renderer is out of scope.

## Baseline (before)

Captured with `scripts/m494-shots.mjs` (High and Low, 1280×720 at 2×, seeds 1 and 7, 35–389 m). Local only, in `screens/` (gitignored).

| # | What the screenshots show | Root cause in code |
| --- | --- | --- |
| 1 | Ridge crests and far spruces stair-step, even on High with 4× MSAA | `render/three/ridges.ts` cuts the far spruce impostors (`erImpKeep`) and the crest tree-tip band with `discard`. MSAA only smooths triangle edges, so per-pixel cut-outs are fully aliased. The tip band also builds 5 hard terraces per tip (`fract(tipT * 5.0)`), which read as steps at a distance. High's 1.5× desktop pixel ratio (decision #27) magnifies them |
| 2 | Far ridges are lighter than the sky behind them | The sky gradient runs across the whole screen (`sky.ts`, `t = 1 - vUv.y`), but the ridges cover most of it. The visible sky is the dark `top` colour (`ART.SKY.top[0]` `#35587a`); the light horizon colours are hidden behind the ridges. Ridges fade toward a fixed blue-grey (`ART.RIDGE_AERIAL` `#9aaabb`), unrelated to the sky they sit against |
| 3 | Clouds are smeared horizontal streaks | `erCloud` samples fbm with `q.y * 6.0` against `q.x * 2.2 * aspect`, inside two narrow bands (`0.18–0.28`, `0.34–0.42`), so every form is stretched about 6:1 |
| 4 | No visible sun; flat light | The sun disc is at `uSun = (0.78, 0.3)` in screen space, which is behind the ridges. `SUN_DIR = (0.55, 0.42, 0.72)` points mostly toward the camera, so the scene is front-lit and every surface the player sees has about the same brightness. Ridge normals are per-triangle (`dFdx/dFdy`), so slopes light in flat facets |
| 5 | The middle tree rows repeat | `backdrop.ts` rows B1–B3 place pines at a fixed spacing with a uniform `hMin`–`hMax` height, so the rows read as one silhouette repeated |

## Design of the change

### 1. Anti-aliased cut-outs (one shared helper)

- Add `COVERAGE_GLSL` to `render/three/materials.ts`: `float erCoverage(float sd)` returns `clamp(0.5 + sd / max(fwidth(sd), 1e-4), 0, 1)` for a signed distance `sd` (positive inside). It's resolution-aware, so it holds at every pixel ratio and tier and needs no MSAA.
- `ridges.ts`:
  - `erImpKeep` becomes `erImpCoverage` and returns the signed distance to the spruce outline (`hw - |u|`, and the top cut), not a bool.
  - The tip band returns a signed distance too (`0.5 * tw - |fx|`). The terrace term changes from a hard `fract` to a smooth, lower-amplitude whorl modulation (values in the design spec).
  - `gl_FragColor.a = coverage`; `discard` only below `0.004`.
  - The ridge material becomes `transparent: true`, `depthWrite: true`, `blending: NormalBlending`. Ridges keep their `renderOrder` (−900 + i), so in three's transparent pass they still draw first, far to near, before smoke and flames; nearer opaque geometry has already written depth, so ridges behind trees stay hidden. This works on Low, which has no MSAA.
- Audit every other `discard` in `render/three` (`treeMaterial.ts` aspen leaf edge, `forest.ts`, `batch.ts`, `shadows.ts`):
  - Particles in `batch.ts`, and the round blob shadows in `forest.ts` and `shadows.ts`, already fade their alpha to zero before discarding; they stay as they are.
  - The aspen leaf-edge cut in `treeMaterial.ts` uses the same helper if it's opaque, with `alphaToCoverage` on MSAA tiers. If that costs more than the frame budget allows, it moves to M4.95, which rebuilds the aspen crown anyway; record which in `decisions.md`.

### 2. The sky is anchored to the horizon line

- `ThreeRenderer` already projects world points (`this.project`). Each frame, project the far ridge layer (R4, `ART.RIDGES[0].z`) at its mean crest height at `camX`, and pass the resulting screen y to the sky as `uHorizonY` (0 = top, 1 = bottom).
- `SKY_FRAG` computes the gradient over the **visible** sky: `t = clamp(q.y / uHorizonY, 0, 1)`, so `top` is at the top of the frame and `horizon` sits just above the far ridges. The light glow is visible again.
- Add `SKY_GLSL` (shared): `vec3 erSkyAt(float t)` for the 3-stop gradient, used by the sky and the ridges.

### 3. Haze takes the sky's colour

- Ridges get `uSkyTop`, `uSkyMid`, `uSkyHorizon`, `uHorizonY` and `uViewPx` (render-target pixel size). In the fragment shader, the aerial colour is the sky colour just behind the fragment, biased toward the horizon colour: `aerial = mix(erSkyAt(tFrag), erSkyAt(1.0), uHorizonBias)`. That replaces `uAerial` (`ART.RIDGE_AERIAL`) and `uImpAerial`. Fire moods keep the existing `uFogCol + uInscat` path through `uN`.
- The calm scene fog colour (`applyAtmosphere`, `ART.FOG.color[0]`) is blended toward the same horizon colour by a configured factor, so the middle tree rows and the ridges recede toward one colour. Fire and smoke fog are unchanged.
- New config, all render-side: `ART.SKY_ANCHOR` with `horizonBias`, the calm `fogToHorizon` factor and the sky band fade. The design spec gives the values.

### 4. Clouds

- Replace the two narrow `erCloud` bands with one cloud field across the visible sky band (`0 … uHorizonY`): domain-warped fbm at a **2:1** horizontal-to-vertical aspect (not 6:1), larger soft forms, lit tops and shaded bases from the sun position, fading out toward the horizon and toward the top.
- Tiers: High and Medium get two octave layers; Low keeps one cheap layer (the `uClouds` switch already exists). The existing fire-mood deck and the `uCloudX` parallax and drift stay; reduced motion still stops the drift.

### 5. A visible sun

- The sun disc is placed in the visible band, above the ridges: `uSun.y` is derived from `uHorizonY` (a configured fraction of the band) instead of a fixed 0.3. `uSun.x` stays configured (upper right). God rays already read `this.sky.sun`, so they follow.
- `SUN_DIR` becomes a side light from the upper right, matching the disc's side of the screen, so tree crowns and ridge slopes have a lit right side and a shaded left side. Exact vector in the design spec. Check the High shadow map (`shadows.ts`, which reads the sun light) still frames correctly, and that `ART.LIGHT` intensities keep overall exposure.
- Ridge lighting gets smooth normals: `build()` computes a per-column normal from the crest slope (`crest(x ± step)`) and writes it as a vertex attribute (`aNormal`, 3 floats per vertex, same buffer pattern as `aInfo`). The fragment shader uses it instead of `dFdx/dFdy`, keeping the derivative normal only for the rock/slope mask.
- Rim light on near trees: `treeMaterial.ts` adds a view-dependent rim term on the sun side, on High and Medium (`f.art.translucency > 0`), capped so it never reads as the old sticker halo (D-halo, M4.5).

### 6. Break up the middle rows

- `backdrop.ts` `updatePines`: per row, a low-frequency fbm on world x (seeded by the run seed and row) drives **clumping**: dense stands, thinner stretches and occasional clearings with no trees. Height uses the same field plus per-tree jitter, with rare taller trees (about 1 in 12) up to `1.35 × hMax`. Spacing jitters ±35%. All deterministic from `h01` and the seed, as today.
- Instance caps in `forest.ts` don't grow: clearings free instances for denser clumps. If a row would exceed its cap, the densest clumps thin first.
- The far impostor row in `ridges.ts` (the "saw") gets the same treatment for heights, so the far forest edge isn't a comb.

## Files

| File | Change |
| --- | --- |
| `src/render/three/materials.ts` | `COVERAGE_GLSL`, `SKY_GLSL` |
| `src/render/three/ridges.ts` | Coverage instead of `discard`, smooth whorl tips, sky-anchored aerial colour, smooth normals, transparent material |
| `src/render/three/sky.ts` | Horizon-anchored gradient, new cloud field, sun in the visible band |
| `src/render/three/ThreeRenderer.ts` | Horizon projection, sky and ridge uniforms, `SUN_DIR`, calm fog toward the horizon. Keep the additions small: if the hub grows by more than ~40 lines, move the atmosphere wiring into `render/three/look/` |
| `src/render/three/backdrop.ts` | Clumped, varied middle rows |
| `src/render/three/treeMaterial.ts` | Rim light; aspen edge coverage (or deferred to M4.95) |
| `src/config.ts` | `ART.SKY_ANCHOR`, sun direction and any changed `ART` values, with comments citing M4.94 |
| `scripts/m494-shots.mjs` | Before/after review shots (exists) |

No new modules beyond the shared GLSL snippets; no changes to `src/sim`, `src/game` or the UI.

## Budgets and risks

- **Frame time:** the M4.5 budgets. The new work is per-pixel on the sky (one quad) and ridges (4 strips), plus one vertex attribute. Measure p95 frame time on High at desktop size before and after with the existing frame-pacing probe; report in the README.
- **Bundle:** shader strings only; expect well under 1 KB compressed.
- **Draw calls:** unchanged.
- **Transparent ridges:** the risk is draw order against other transparent effects (smoke, god rays). Ridges keep the lowest transparent `renderOrder`; verify in fire scenes and the refuge inset.
- **Sun direction:** changes the look of every lit surface. The art director reviews calm and fire scenes, the actors and the refuge inset, not only the sky.
- **Tests that read renderer internals:** some E2E specs read private renderer fields (M5 replaces them). Run `npm run typecheck:e2e`; if a spec asserts on `uSun` or ridge materials, update it and say why in the QA report.

## Test strategy

- **Unit (Vitest):** `erCoverage` maths mirrored in TypeScript is not worth testing. Test what's pure: the horizon-y helper (given camera and ridge config, returns a value in 0…1 and moves with the camera), the sun-in-band helper, and the backdrop row generator (deterministic for a seed; has clearings; respects caps; heights within bounds; rare tall trees present over a long span).
- **E2E (CI only, typecheck locally):** one spec opens High with a fixed seed, fast-forwards to a calm moment, and asserts through the renderer that the sun disc is above the horizon line and the far ridges draw (the debug hook's renderer info), attaching a wide screenshot to the report. One spec on Low (`quality: 'low'`) checks the scene still renders with the new materials and no WebGL errors.
- **Visual:** `scripts/m494-shots.mjs` after shots at the same seeds and distances as the baseline, High, Medium and Low, 1× and 2×, reviewed by the art director against the baseline and owner references.
