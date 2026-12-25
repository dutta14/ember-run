# M5 Typed test diagnostics: architecture

Roadmap row: [ROADMAP.md, Phase 5](../../ROADMAP.md). Testing architecture: [tech.md §5.9–5.11](../../design/tech.md#59-testing-architecture).

**Goal.** No E2E spec reads private renderer internals. Tests read one typed, read-only, JSON-plain **diagnostics snapshot** (`window.__ember.diagnostics()`), or they check what the player sees. Renaming a private renderer field then breaks only the producer, as a compile error, and never a test. Turning off an effect under test still fails a test.

**Non-goals and constraints**
- **Presentation and test seam only.**
  - `src/sim` isn't touched.
  - GOLDEN, seeds and rules tables stay the same.
  - No gameplay, visual or copy change.
- **No new effects, tiers or renderer behaviour.** The only runtime additions are:
  - the producer;
  - three tiny "last value" records (inset sky, fox look smoke weight, cloud drift; see §3);
  - the debug-only render-timing probe (§3.2). With no timing window open, it costs one null check per frame.
- **Gating today.** `installDebugHook()` runs only when `url.debug` is set (`?debug=1`, `loop.ts:282`). The hook's code ships in the main bundle, but nothing in it runs for players. M5 keeps that gate. The render timer is created only inside `installDebugHook()`, so for players it stays `null`. The 3D producer lives in `src/render/three/`, so it ships only in the lazily loaded Three chunk and runs only when a test or script calls it.
- **Budget.** ≤ 2 kB gzip in total, including the timing probe. Nothing new is computed per frame except the three records, plus the timer while a timing window is open.
- **Dev scripts are in scope** for 4 of the 9 scripts that read `__ember.renderer` (decision 1; §4 WP-E).
- **`info()` stays as it is.** `RendererDebugInfo` / `info()` is already typed (zoom, inset, draw calls, `foxBox`, …). M5 doesn't merge it into diagnostics, because that would be churn with no gain for the tests.

## 1. Kickoff check: roadmap vs decisions

Both items are resolved in [decisions.md](decisions.md).

| # | Conflict or gap | Resolution |
| --- | --- | --- |
| K1 | M96-16 (snap the camera after `advance`) was moved to M5 by the [M4.96 architecture](../m4.96/architecture.md) and [PM spec](../m4.96/pm-spec.md). It isn't in the M5 roadmap row | **In M5** (decision 2), as an opt-in `advance(…, { settle: true })` (§3.1). It's off by default, so E2E behaviour doesn't change. WP-D adds it to the roadmap row |
| K2 | 9 dev scripts (`scripts/*.mjs`) read `__ember.renderer`. The roadmap row only covers E2E | **Option B** (decision 1). Migrate `m496-shots`, `m495-shots`, `m45-actor-shots` and `m495-perf`; the other 5 get a "pre-M5 one-off" header comment (WP-E) |

There are no other conflicts with [decisions.md](../../design/decisions.md) or the latest playtests.

## 2. Inventory: every private renderer read in `e2e/`

`e2e/helpers.ts` has **no** renderer reads; it only re-exports the `EmberDebugHook` type.

| Count | What |
| --- | --- |
| 21 | access sites, across **7 spec files** |
| ≈ 40 | distinct private fields read |
| 4 | sites that mutate renderer state (`setFlags` ×2, `setQuality` ×2) |
| 1 | site that monkey-patches a private method |
| 2 | specs that import `three` types to describe the internals |

Key for the Replacement column:

| Code | Meaning |
| --- | --- |
| **D** | Typed diagnostics fact (§3) |
| **P** | Player-visible check (DOM or pixels) |
| **C** | The existing Settings UI path |

### 2.1 Quality and effects

All rows here come from `m37-visual:69–131`, a probe of the local `R3` interface used by 9 tests.

| Reads | What the test proves | Replacement |
| --- | --- | --- |
| `tier` | The renderer is on the picked tier | D `tier` |
| `post.enabled` | The composer runs on High and Medium, and not on Low | D `effects.post` |
| `composer.passes[-1] === grade && grade.renderToScreen` | The grade is the final pass, drawn to the screen | D `effects.grade.final` |
| `grade.material.name === 'ErGrade'` | The grade uses the M3.7 shader | Dropped: it's a shader name. `grade.final` + `grade.lut` cover it |
| `uLutOn`, `uLutA/B.image` sizes | The LUT grade is on, with two 32³ LUTs | D `effects.grade.lut`, `effects.grade.lutSize` |
| `uG` | The calm→fire blend tracks `smoothstep(0.1, 0.9, n)` and slews ≤ 0.5/s under reduced flash | D `effects.grade.blend` |
| `uVigA`, `sky.overlayU.uVignetteA` | The grade draws the vignette on High and Medium; the overlay draws it on Low | D `effects.vignette: { source, alpha }` |
| `rays.enabled`, `uRaysOn`, `rays.weight`, `rays.src` | Rays are High-only, halved under reduced flash, and the source moves to the fire (but stays on the sun under reduced motion) | D `effects.godRays: { on, composited, weight, source }` |
| `sky.sun.x/y` | The ray source is the sun when calm | D `sky.sun` (the test computes `1 − y`) |
| `sun.castShadow`, `shadow.mapSize.x` | There's a 1024² shadow map on High only | D `effects.shadows: { mode, mapSize }` |
| `treeBlobs.mesh.count/visible` | There are ≤ 48 blob shadows on Medium and none on High or Low | D `layers.treeBlobs` |
| `smoke.fx.uFrozen` | Reduced motion freezes the smoke roll | D `effects.smokeFrozen` |
| `r.n` | The fire nearness that drives the grade | D `nearness` |
| `gl.getPixelRatio()` | High caps the DPR at 1.25 on a 2× desktop | **P**: the test already checks the canvas backing store (`cw ≈ css × 1.25`), so just drop the private read |

### 2.2 World layers and instances

| File:line | Reads | What the test proves | Replacement |
| --- | --- | --- | --- |
| m37-visual:69–131 | `props.mesh.count/castShadow`; `scene.getObjectByName('props')`; instance z | Props are one shadow-casting instanced mesh in the scene, thinner on lower tiers and never in the run band | D `layers.props` + `detail.propZ` |
| m2-renderer:206 | `terrain.shrubs.count` + instance-matrix x, every rAF | No shrub in the scrolling overlap vanishes | D `detail.shrubX`, read every rAF |
| m45-fidelity:193 | Parent chain of `terrain.ground/water/shrubs/tufts` up to `scene`; `.count` | The ground, water, shrubs and tufts are in the scene, and shrubs and tufts are drawn | D `layers.{ground,water,shrubs,tufts}` |
| m45-fidelity:218 | `ground.geometry.getAttribute('aSurf')` | Ground the fire has passed shows as burnt | D `detail.groundSurface` |
| m45-fidelity:338 | `terrain.water.visible`, `waterCount` | The stream water is drawn | D `layers.water` |

### 2.3 Forest

All rows here are in `m495-trees`.

| Line | Reads | What the test proves | Replacement |
| --- | --- | --- | --- |
| 48 | `forest.meshes[]`: name, visible, count, `position.count`, `material.alphaToCoverage` | Each species × LOD mesh has exactly the generator's triangles. LOD0 draws near on High and never on Low. Alpha-to-coverage follows the multisampled target | D `forest.meshes[]` |
| 48 | `forest.shared.uA2C/uFlutter/uGust/uSwayZ` | The shader's alpha-to-coverage switch follows the target. Wind motion is off under reduced motion and comes back without it | D `forest.alphaToCoverage`, `forest.motion` |
| 48 | `post.enabled`, `tier` | High uses the composer; Low doesn't | D `effects.post`, `tier` |
| 124, 133 | **mutates** `setQuality('low'/'high')` | A live tier switch recompiles the trees cleanly | **C**: the Settings quality radio, as `m37-visual:452` already does (the scene is paused) |
| 151 | **mutates** `setFlags({ reducedMotion: false })` | Control arm: motion comes back with the setting off | **C**: the Settings "Reduce motion" checkbox |

### 2.4 Sky, ridges, inset

All rows here are in `m494-calm-scene`.

| Line | Reads | What the test proves | Replacement |
| --- | --- | --- | --- |
| 44 | `sky.sun` (x, y, r, α); `anchorU.uHorizonY/uCloudOct`; visible `ridges.meshes` | The sky is anchored in its band; the sun is visible, above the crest and clear of the HUD; each tier gets its octave and ridge count | D `sky.{horizonY, cloudOctaves, sun}`, `ridges.drawn` |
| 152 | `skyU.uCloudX − frame.camX × 0.0005` | Clouds don't drift under reduced motion, and do drift without it | D `sky.cloudDrift`: the drift term alone |
| 166 | **mutates** `setFlags(…)` mid-run | Control arm | **C**: Escape → Settings → "Reduce motion" → Back → Resume |
| 236 | **monkey-patches** `skyAnchor.apply`, reading `sun.w` and `uHorizonY` when `inset` | The inset sky is anchored and shows no sun disc | D `inset.sky`, recorded at the inset's own anchoring (§3) |
| 289, 292 | `frame.n`; each ridge's `uN` uniform; `sky.sun.w` | Near the fire, the ridge haze is `n` and the sun dims to its fire value | D `nearness`, `ridges.haze[]`, `sky.sun.alpha` |

### 2.5 Actors

| File:line | Reads | What the test proves | Replacement |
| --- | --- | --- | --- |
| m45-fidelity:136 | Scene traverse; `customProgramCacheKey()` = `er-contour-fox`, `er-actor2-*`, `er-halo-*` | The M4.5 contour and lit look are in the scene; the legacy halo is absent unless `?halo=1` | D `actors.layers`, per family. **No program keys** |
| m45-fidelity:160 | `actors.halo === null` | The legacy halo isn't built | D `actors.layers.fox.legacyHalo` |
| m45-fidelity:260 | `species.deer/owlet.meshes[].count` | A deer and an owlet are drawn | D `actors.drawn` |
| m4-weather:116, 122 | `foxLook.uniforms.uWarmPow` | In thick smoke, the fox switches to its smoke rim look | D `actors.foxLook.smoke` |

### 2.6 Labels and clock

| File:line | Reads | What the test proves | Replacement |
| --- | --- | --- | --- |
| m3-feel:47 | `clock`, `fbT0` | The Firebreak label fades in over 0.4 s, holds to 7 s and is gone by 8 s, on the renderer clock | D `labels.firebreakAgeS`. The opacity check stays **P** |

### 2.7 `three` type imports in `e2e/`

- `m45-fidelity.spec.ts:2` and `m494-calm-scene.spec.ts:2` import `three` types only to describe internals. Both imports go.
- `m495-trees.spec.ts:3` imports `buildTree` as an **independent oracle** for triangle counts. It isn't a renderer read, so it stays.

### 2.8 Out of scope: the specs' own scratch globals on `window`

- **Not renderer reads.** These `(window as unknown as {__x})` casts are recorders the specs create themselves.
- **Not covered by the exit test.** "The debug hook has no `unknown` fields" is about the **`EmberDebugHook` type only**, so these stay.
- **One exception:** `__m494Inset` goes away with §2.4.

| File | Scratch globals |
| --- | --- |
| helpers.ts | `__announced`, `__tl`, `__tlf`, `__toasts`, `__toastRemounts` |
| hotfix-fire | `__hotfix` |
| journey | `__fresh`, `__w0`, `__t0` |
| m1-core | `__dash`, `__built` |
| m15-camera | `__m15Frames`, `__m15Counting`, `__fireOut` |
| m2-renderer | `__lose`, plus the `getContext` / WebGL2 prototype patches (browser API, not the renderer) |
| m3-feel | `__fbRows`, `__scanToasts` |
| m4-followers | `__animal` |
| m4-refuges | `__meadowLabel`, `__meadow` |
| m4-weather | `__hudWind`, `__windLog` |
| m45-fidelity | `__made`, `__rows`, `__marker` |
| m49-embers | `__qa`, `__r89`, `__meter89`, `__r190`, `__r259`, `__emberStates`, `__dropTaps` |
| m49-physics | `__death` |
| m494-calm-scene | `__m494Inset` (removed by M5) |
| m496-ui | `__soakedMax`, `__soakedFrames` |
| m36-title | `__w0` |
| m37-visual | `__m37probe`, `__m37rows` (already a typed `declare global`) |

**The hook's own loose fields today:**

| Field | Today | M5 |
| --- | --- | --- |
| `renderer` (`loop.ts:95`) | `unknown` | Removed |
| `phase` | `string \| null` | `AutopilotPhase \| null` |

## 3. The diagnostics contract (code architecture)

| Module | Role | Imports |
| --- | --- | --- |
| `src/render/diagnostics.ts` (new, types only) | `RenderDiagnostics`, `DiagnosticsOptions` and the unions. Imported by E2E, the loop and both renderers | Types only: `QualityTier`, `RenderMode`, sim `Species`, tree `Species`. **Never `three`** |
| `src/render/three/diagnostics.ts` (new) | `readThreeDiagnostics(src: ThreeDiagSource, opts)`: a pure mapper over a narrow structural source. It also builds `debugInfo`, which moves out of the hub | Three types, for the source interface only |
| `ThreeRenderer.ts` | `diagnostics(opts)` hands over one `ThreeDiagSource`, built once in the constructor, with getters for primitives such as `tier`, `n` and `clock` | n/a |
| `pixi/Renderer.ts` | `diagnostics()` returns `{ kind: '2d' }` | n/a |
| `src/game/debugHook.ts` (new, types only) | Takes over `EmberDebugHook`, `AdvanceOptions`, `AdvanceResult`, `RenderTimingOptions`, `RenderTiming`, `ScreenPoint` and `declare global { Window.__ember }` from `loop.ts`. The install stays in `loop.ts`; M6 moves it | Types only |
| `src/game/renderTiming.ts` (new) | `RenderTimer`: it collects per-frame samples during a timing window and reduces them to `RenderTiming` (§3.2). It has no DOM, GL or Three dependency, so it's unit-testable | `debugHook` types |
| `render/types.ts` `GameRenderer` | Adds:<br>• `diagnostics(opts?): RenderDiagnostics` (required)<br>• `snapCamera?(world): void`<br>• `syncGpu?(): void`, a debug-only GPU fence (§3.2)<br>• `projectToScreen?(points): ScreenPoint[]` (for `m495-shots`) | n/a |

**Dependency direction.**
- At runtime, E2E imports nothing new; it only imports types.
- The producer reads renderer parts and never writes them.
- The three records are written where the value is already computed, outside the hub files:
  - **`inset.sky`:** in `SkyAnchor.apply` when `inset`, and cleared on `resetRun`.
  - **Fox look smoke weight (`smokeK`):** in `applyMood`, next to the uniform writes.
  - **Cloud drift:** on `SkyQuads`, where `uCloudX` is set.

```ts
export type RenderDiagnostics = ThreeDiagnostics | { kind: '2d' };
export interface DiagnosticsOptions { detail?: boolean } // opt-in O(instances) arrays
export type ShadowMode = 'map' | 'blobs' | 'none';
export type LayerId = 'ground' | 'water' | 'shrubs' | 'tufts' | 'props' | 'treeBlobs';
export interface LayerStat { attached: boolean; visible: boolean; count: number; castShadow: boolean }
export interface ActorLayers { lit: boolean; contour: boolean; legacyHalo: boolean }
```

### Field list (`ThreeDiagnostics`, `kind: '3d'`)

| Field | Type | Meaning | Used by | Computed from |
| --- | --- | --- | --- | --- |
| `tier` | `QualityTier` | The active tier | m37, m495 | `tier` |
| `mode` | `RenderMode` | The last drawn mode | scripts | `lastMode` |
| `nearness` | `number` 0..1 | Smoothed fire nearness | m37, m494 | `frame.n` |
| `effects.post` | `boolean` | The composer runs | m37, m495 | `post.enabled` |
| `effects.grade` | `{ final; lut: boolean; lutSize: number; blend: number }` | The grade is the last on-screen pass; whether the LUT is on; the LUT edge size (`-1` if the two LUTs differ); the calm→fire blend | m37 | Composer passes, grade uniforms |
| `effects.vignette` | `{ source: 'grade' \| 'overlay'; alpha: number }` | Who draws the vignette, and its alpha | m37 | Grade `uVigA` vs overlay `uVignetteA` |
| `effects.godRays` | `{ on; composited: boolean; weight: number; source: [number, number] }` | Whether the pass is enabled; whether the grade adds it; its weight; the source in UV, y up | m37 | `post.rays`, `uRaysOn` |
| `effects.shadows` | `{ mode: ShadowMode; mapSize: number }` | Shadow map, blob shadows or none | m37 | `sun.castShadow`, `frame.art.shadows` |
| `effects.smokeFrozen` | `boolean` | The smoke roll is frozen | m37 | `smoke.fx.uFrozen` |
| `layers` | `Record<LayerId, LayerStat>` | In the scene graph, visible, instance count, casts shadow | m37, m45 | Terrain, props and tree-blob meshes |
| `forest.meshes` | `{ species; lod: 0 \| 1 \| 2; visible; count; triangles; alphaToCoverage }[]` | One entry per species × LOD mesh | m495 | `forest.meshes`. The producer parses the mesh names |
| `forest.alphaToCoverage` | `boolean` | The shader's alpha-to-coverage path is on | m495 | `forest.shared.uA2C` |
| `forest.motion` | `{ flutter; gusts; swayZ: boolean }` | The wind-motion switches as applied | m495 | `forest.shared` |
| `sky` | `{ horizonY; cloudOctaves; cloudDrift: number; sun: { x; y; r; alpha } }` | The anchored horizon, the cloud path, the drift term (0..64) and the sun disc | m37, m494 | `sky`, `skyAnchor`, the drift record |
| `ridges` | `{ drawn: number; haze: number[] }` | The visible ridge count, and the haze weight of each drawn ridge | m494 | `ridges.meshes` |
| `inset` | `{ id: number; sky: { horizonY; sunAlpha } \| null }` | The inset refuge (−1 = none) and its last anchored sky | m494 | `insetId`, the inset-sky record |
| `actors.layers` | `Record<'fox' \| Species, ActorLayers>` | Which look layers are built and attached | m45 | Looks, contour, halo |
| `actors.drawn` | `Record<'fox' \| Species, number>` | Drawn instances per family | m45, scripts | Species mesh counts |
| `actors.drawnKinds` | `Species[]` | Drawn followers, in draw order | scripts | `actors.rabbitKinds` |
| `actors.foxLook` | `{ smoke: number; backlit: number }` | The smoke-rim weight 0..1 as applied, and the backlit fade | m4-weather | The `smokeK` record, `look.backlit` |
| `labels.firebreakAgeS` | `number \| null` | Seconds since the Firebreak label triggered, on the render clock | m3-feel | `clock − fbT0`; `null` while `fbT0 < 0` |
| `detail?` | `{ shrubX: number[]; propZ: number[]; groundSurface: { grass; ash; burning } }` | Only with `{ detail: true }`: instance positions, and ground vertices per surface kind | m2, m37, m45 | Instance matrices, `aSurf` |

**Rules**
- Every field is a number, a boolean, a string union, or a small array or record of those, so `JSON.stringify` round-trips it.
- No uniform, material, shader or program names.
- Each call builds a fresh object, on demand only.
- `detail` is O(instances): a few hundred shrubs and props, and a few thousand ground vertices.

### 3.1 Hook changes (`EmberDebugHook`)

| Change | Why |
| --- | --- |
| **Remove** `readonly renderer: unknown` | The exit criterion |
| **Add** `diagnostics(opts?): RenderDiagnostics \| null` (`null` while no renderer is up) | The typed snapshot |
| **Add** `probeActors(): Promise<ActorProbeResult> \| null`, typing the existing `actorProbe` | `m45-actor-shots` (decision 1) |
| **Add** `AdvanceOptions.settle?: boolean`: after stepping, call `renderer.snapCamera?.(world)` | M96-16 (decision 2). Off by default |
| **Add** `snapCamera(): boolean`: snap now, outside `advance`; `false` if the renderer has no rig | `m496-shots` snaps after paused steps |
| **Add** `projectToScreen(points: [number, number, number][]): ScreenPoint[] \| null`, where `ScreenPoint = { x; y: number /* CSS px */; depth: number /* NDC z */ }` | `m495-shots` places labels at world points. The script stops building a `three` vector from the private camera |
| **Add** `timeRender(opts: RenderTimingOptions): Promise<RenderTiming> \| null` (§3.2) | `m495-perf` (decision 1) |
| **Tighten** `phase` to `AutopilotPhase \| null` | No loose types |

There are **no setter commands**. All 4 mutations move to the real Settings UI. That's the player's own path, and `m37-visual` already proves it's cheap. If CI time disagrees (§5), the fallback is one typed `setReducedMotion(on)` on the hook that calls `GameController.setReducedMotion`, never the renderer.

### 3.2 Render-timing probe (`m495-perf`)

**Today.** `m495-perf` replaces `__ember.renderer.render` with a wrapper. The wrapper times each call and forces a GPU sync with a 1-px `gl.readPixels` on the private `WebGLRenderer`. That reads two private fields and swaps out a private method, so it has to go.

**M5.** The loop times its own call to `renderer.render`, at the one call site (`loop.ts:930`). Nothing in the renderer is wrapped or read.

```ts
// src/game/debugHook.ts
export interface RenderTimingOptions {
  seconds: number;       // wall-clock window, 0.5..30
  gpuSync?: boolean;     // default true: fence the GPU after each draw, so samples include GPU time
  warmupFrames?: number; // dropped from the front; default min(10, n >> 3), same as the script today
}
export interface RenderTiming {
  frames: number;        // kept samples
  meanMs: number; p95Ms: number; maxMs: number;
  gpuSynced: boolean;    // false if the renderer has no syncGpu (2D path)
  tier: QualityTier | null; mode: RenderMode;
  drawCalls: number; triangles: number; // from info() at the end of the window
}
```

| Part | Where | What it does |
| --- | --- | --- |
| `RenderTimer` | `src/game/renderTiming.ts` | `start(opts)` returns a promise. `sample(ms)` pushes one value. `finish()` drops the warm-up frames, sorts, and resolves `{ frames, meanMs, p95Ms, maxMs }`. It uses the same p95 index as today (`floor(n × 0.95)`), so numbers stay comparable with the M4.95–M4.96 logs |
| Loop call site | `loop.ts`, inside the existing `try`, right around `renderer.render(…)` | Set `const t0 = timer?.active ? performance.now() : 0` just before the draw. After the draw: `if (timer?.active) { if (timer.gpuSync) renderer.syncGpu?.(); timer.sample(performance.now() − t0); }`. That's +3 lines. `timer` is a `RenderTimer \| null` field set only by `installDebugHook()` |
| `syncGpu()` | `ThreeRenderer` (2 lines) | A 1-px `readPixels` into a reused 4-byte buffer: exactly the fence the script uses today, now owned by the renderer. Pixi doesn't implement it |
| `timeRender()` | Hook | It's `null` with no renderer. It rejects if a window is already open. It closes on `seconds`, or early on `restart`, a renderer swap or 2D fallback, and then resolves with what it has. It fills in `tier`, `mode`, `drawCalls` and `triangles` from `info()` and `diagnostics()` |

**Why it's in the loop and not the renderer.**
- It times the real call, the same frame the player gets.
- It needs no knowledge of the renderer's internals.
- It works on both paths. On 2D the CPU-only timing comes back with `gpuSynced: false`.

**Measurement parity.** The sample covers the same span as the old wrapper: `render` plus the 1-px fence, with nothing else from the loop. QA runs the old and new `m495-perf` once on the M4.95 scenes at High/1× and records both in qa-report.md, before the old script code is deleted. Any gap beyond the run-to-run noise is a bug.

## 4. Migration plan

| WP | Work | Files | Done when |
| --- | --- | --- | --- |
| **A. Contract and producers** | **Producers:** the types, the Three producer (with `debugInfo` moved into it), the Pixi `{ kind: '2d' }` and the three records.<br>**Hook:** types moved to `game/debugHook.ts`; add `diagnostics`, `probeActors`, `settle`, `snapCamera`, `projectToScreen` and `timeRender`.<br>**Timing:** `RenderTimer`, the loop call site and `ThreeRenderer.syncGpu` (§3.2) | `render/diagnostics.ts`, `render/three/diagnostics.ts` (+ test), `render/types.ts`, `ThreeRenderer.ts`, `pixi/Renderer.ts`, `three/skyAnchor.ts`, `three/sky.ts`, `three/look/applyMood.ts`, `game/debugHook.ts`, `game/renderTiming.ts` (+ test), `game/loop.ts` | `npm run typecheck` and Vitest pass, including the producer and timer tests below |
| **B. Migrate specs** | One commit per file, in this order: m4-weather, m3-feel, m2-renderer, m45-fidelity, m495-trees, m494-calm-scene, m37-visual.<br>**Per file:** replace each §2 row, delete the local `R3` and the `three` imports, and update the header comments that list private reads.<br>**`helpers.ts`:** add `diag3(page, opts?)`, which asserts `kind === '3d'` | `e2e/*.spec.ts`, `e2e/helpers.ts` | `npm run typecheck:e2e` passes; CI green, once the owner allows a push |
| **C. Remove and guard** | **Remove:** drop `renderer` and its getter. Lands after WP-E, so no migrated script breaks in between.<br>**Guard:** add `src/game/debugHook.guard.test.ts`:<br>(1) it reads every `e2e/*.ts` **and the 4 migrated scripts** (`scripts/{m496-shots,m495-shots,m45-actor-shots,m495-perf}.mjs`) and fails on `/\.renderer\b/`, `/from 'three'/` or `/__ember[!?]?\.\w+\s+as\s/`;<br>(2) a type-level check: `NoUnknown<EmberDebugHook>` must be `never`, where `NoUnknown<T> = {[K in keyof T]: unknown extends T[K] ? K : never}[keyof T]` | guard test | Planting a `.renderer` read makes the guard fail. Check once, then revert |
| **D. Docs** | **tech.md:** §5.9 (diagnostics is the only renderer seam for tests; note what `detail` costs), §5.10 (remove the M5 bullet), §5.11.1 (add the new modules).<br>**AGENTS.md:** replace the QA line "until then, keep private-field reads few and documented" with "Read renderer state only through `__ember.diagnostics()`; prefer player-visible checks."<br>**Other:** the ROADMAP row (K1), the README architecture log row, and the optional CI mutation run as an owner step in the README (decision 3) | docs | Reviewed |
| **E. Migrate dev scripts** (decision 1) | **`m496-shots`:** `rig.snap` → `snapCamera()` or `advance({ settle: true })`; `actors.rabbitKinds` → `diagnostics().actors.drawnKinds`.<br>**`m495-shots`:** `rig.camera` + `Vector3.project` → `projectToScreen()`.<br>**`m45-actor-shots`:** `lastMode` → `diagnostics().mode`; `actorProbe` → `probeActors()`; the `kind` check → `diagnostics()?.kind`; `rabbitKinds` → `actors.drawnKinds`.<br>**`m495-perf`:** the `render` wrapper and the `gl` reads → `timeRender({ seconds })`; `info()` stays. The log line format is unchanged, so old and new logs diff cleanly.<br>**The other 5** (`m45-gate-shots`, `m49-gate-shots`, `m35-pacing`, `w-shots`, `w-fix2-shots`): add a header comment, `// Pre-M5 one-off: reads __ember.renderer, removed in M5. Port to __ember.diagnostics() before rerunning.` No other change | `scripts/*.mjs` | Each migrated script runs once locally against `npm run dev` (they're scripts, not Playwright tests, so AGENTS.md allows it); m495-perf parity recorded (§3.2); `grep -l '__ember.renderer' scripts/` lists only the 5 marked files |

**Producer unit tests** (`render/three/diagnostics.test.ts`) build a fake `ThreeDiagSource` from plain objects, plus a real `InstancedMesh` and `BufferGeometry` (these work headless). Cases:
- **Mutation:** turn off each effect under test in the source and check the matching fact flips. The effects are god rays, the shadow map, the LUT grade, blob shadows, the smoke freeze, flutter, alpha-to-coverage, the legacy halo and the fox smoke rim.
- **Detail:** `detail` is absent unless asked for.
- **Plain data:** `JSON.parse(JSON.stringify(d))` deep-equals `d`, so no Three object can leak.
- **Forest parsing:** all 9 tree meshes parse their species and LOD.

**Timer unit tests** (`game/renderTiming.test.ts`): warm-up frames are dropped; mean, p95 and max match a hand-computed set; a second `start` while one is open rejects; an early close resolves with the samples so far; zero samples gives `frames: 0` and no `NaN`.

**Proving the exit test**

| Exit criterion | How it's proven |
| --- | --- |
| No spec reads internals | The WP-C grep guard. With `renderer` gone from the hook type, a direct read is also a `typecheck:e2e` error |
| Renaming a private field breaks no test | The only reader is `render/three/diagnostics.ts`, and `tsc` checks it against the real classes. QA shows this once in qa-report.md: rename `ThreeRenderer.n` locally, and only the producer stops compiling. No spec changes |
| Turning off an effect still fails a test | The producer mutation tests above, run locally. No throwaway CI push in M5 (decision 3). The CI mutation run (god rays forced off on High, expecting `m37-visual` to fail) is listed in the README as an optional owner step |
| No `unknown` fields | The WP-C type-level check |

## 5. Risks

| Risk | Mitigation |
| --- | --- |
| CI E2E time (M4.93: < 10 min) | **Diagnostics are cheap:** they run on demand and are O(layers); only m2, m37 and m45 ask for `detail`.<br>**The UI path costs little:** about 3 clicks per toggle, which m37 already pays.<br>**Check:** compare the WP-B CI time with the M4.96 baseline. If the suite gets more than 30 s slower, use the `setReducedMotion` fallback |
| Tests that genuinely need pixels | Kept as they are: m494 `lowerHalf`, the m37 canvas backing store and the m3-feel label opacity. M5 adds no new pixel assertions, because software GL on CI makes them flaky |
| The 2D (Pixi) path | `diagnostics()` returns `{ kind: '2d' }`. No spec needs more, and `diag3` fails with a clear message on 2D |
| The refuge inset | The inset shares `SkyQuads`, and the main view re-anchors the sky right after the inset draws. That's why `inset.sky` is recorded at the inset's own `apply` and isn't read off the shared sky |
| `advance` / `fastForward` | Unchanged by default; `settle` is opt-in. Diagnostics describe the last *drawn* frame, so call `nextFrames` after a fast-forward (as today) |
| The timing probe skews perf numbers or runs for players | It's created only in `installDebugHook()`, so players pay one null check per frame. It samples only the `render` call and the same 1-px fence as before, and parity is checked once (§3.2). It never runs in E2E |
| Script migration leaves a broken script behind | WP-E's done-when grep, and the WP-C guard covers the 4 migrated scripts. The 5 marked scripts are knowingly broken, and their header says so |
| Semantics drift (for example `vignette.source`) | Defined here and unit-tested. The producer owns each mapping, not each spec |

## 6. Hub files

| File | Lines before | M5 rule |
| --- | --- | --- |
| `src/render/three/ThreeRenderer.ts` | 1,161 | **No net growth.** It gains `diagnostics()`, the source object and three one-line delegates (`syncGpu`, `snapCamera`, and `projectToScreen` to the camera rig), and loses the `debugInfo` body (about 25 lines) to the producer |
| `src/game/loop.ts` | 1,288 | **Shrinks.** The hook types and `declare global` (about 60 lines) move to `game/debugHook.ts`. The install grows by about 15 lines (`snapCamera`, `projectToScreen`, `timeRender`, `diagnostics`), and the render call site by +3. Net: about −40 |
| `src/render/three/actors.ts` | 847 | Unchanged |
| `e2e/helpers.ts` | 489 | At most +15 lines (`diag3`) |

The engineer reports the before and after counts at handoff.

## 7. Open questions for the owner

> **Resolved 2026-12-24** (orchestrator, under the owner's delegation): Q1 → B (gate scripts + `m495-perf`), Q2 → yes, CI mutation run → optional owner step. See [decisions.md](decisions.md).

Both questions are closed. The decisions are recorded here so the body reads on its own.

1. *(The "mark the other 5" part is superseded by [decision 7](decisions.md): they are deleted.)* **Q1. Dev scripts (K2) → B.** Migrate `m496-shots`, `m495-shots`, `m45-actor-shots` and `m495-perf`. `m495-perf` uses the typed render-timing probe (§3.2). Perf comparisons are needed through M10–M12. The other 5 (`m45-gate-shots`, `m49-gate-shots`, `m35-pacing`, `w-shots`, `w-fix2-shots`) get a "pre-M5 one-off" header comment. Work: WP-E.
2. **Q2. M96-16 (K1) → yes.** The camera snap lands in M5 as the opt-in `advance({ settle: true })`, off by default (§3.1).
3. **CI mutation run → no throwaway push.** Producer unit tests prove the "effect off fails a test" half of the exit test. The CI run is an optional owner step in the README (WP-D).

No open questions remain.
