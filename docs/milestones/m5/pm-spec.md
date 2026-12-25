# Ember Run — M5 Product Spec: Typed test diagnostics

Source of truth for *how*: [`architecture.md`](architecture.md) (field names, modules, work packages). Decisions: [`decisions.md`](decisions.md). Testing architecture: [tech.md §5.9–5.11](../../design/tech.md#59-testing-architecture). This doc owns **what must be true at the end and how we prove it**.

Roadmap row: [ROADMAP.md, Phase 5](../../ROADMAP.md). **Test seam only.** `src/sim`, seeds, GOLDEN, rules tables, copy, UI and every pixel the player sees are unchanged. No design spec or copy pass (decision 4).

Verification tags (each criterion has one primary tag):

| Tag | Meaning |
| --- | --- |
| **[Unit]** | Vitest, run locally (`npm run test:run`): `render/three/diagnostics.test.ts`, `game/renderTiming.test.ts`, `game/debugHook.guard.test.ts`, existing tests |
| **[Type]** | `npm run typecheck` and/or `npm run typecheck:e2e` pass locally |
| **[Guard]** | The WP-C guard test (grep + type-level `NoUnknown<EmberDebugHook>`), part of Vitest |
| **[E2E]** | Playwright in GitHub CI only, never locally. Authored and type-checked in M5; CI-verified when the owner allows a push |
| **[Script]** | A dev script run once locally against `npm run dev` (allowed: scripts aren't Playwright) |
| **[Build]** | `npm run build` size output vs the M4.96 baseline commit |
| **[Review]** | Doc or diff check in code review / QA report |

---

## 1. Goal

Engineers can refactor the renderer (M6–M10) without breaking E2E: specs read one typed, JSON-plain `window.__ember.diagnostics()` snapshot or check what the player sees, a private-field rename breaks only the producer at compile time, turning off an effect under test still fails a test, and players see nothing different.

## 2. User stories

1. As a **game engineer splitting `ThreeRenderer.ts` in M6**, I want renaming or moving any private renderer field to break only `render/three/diagnostics.ts` as a compile error, so I never chase red E2E for a refactor with no behaviour change.
2. As a **game QA agent writing a spec**, I want a typed `diagnostics()` with stable, named facts (tier, effects, layer counts, actor looks), so I can assert renderer behaviour without knowing shader or uniform names.
3. As a **QA agent**, I want a guard that fails the moment anyone adds `__ember.renderer`, a `three` import or an `as` cast on the hook in `e2e/`, so the seam can't silently erode.
4. As **the owner running `m495-perf`, `m496-shots`, `m495-shots` or `m45-actor-shots`**, I want them to keep working through typed hook calls (`timeRender`, `snapCamera`, `advance({ settle })`, `projectToScreen`, `probeActors`) with the same output format, so before/after comparisons across M10–M12 stay valid.
5. *(Superseded by [decision 7](decisions.md): the scripts are deleted.)* As **the owner looking at an old one-off script**, I want a header telling me it's pre-M5 and how to port it, so I don't waste a run discovering it's broken.
6. As a **player**, I want no change at all: same look, same frame rate, same download size within a tiny budget, and no debug code running unless `?debug=1`.

## 3. Acceptance criteria

### 3.A Contract and types

1. `src/render/diagnostics.ts` exports `RenderDiagnostics = ThreeDiagnostics | { kind: '2d' }`, `DiagnosticsOptions { detail?: boolean }`, `ShadowMode`, `LayerId`, `LayerStat`, `ActorLayers`, with every field named and typed exactly as the architecture's §3 field list. **[Type]**
2. `src/render/diagnostics.ts` and `src/game/debugHook.ts` import types only, and neither imports `three` (directly or transitively). **[Guard]** (grep on both files) + **[Review]**
3. `GameRenderer` (`render/types.ts`) gains required `diagnostics(opts?)` and optional `snapCamera?`, `syncGpu?`, `projectToScreen?`. Both renderers compile against it. **[Type]**
4. `EmberDebugHook`, `AdvanceOptions`, `AdvanceResult`, `RenderTimingOptions`, `RenderTiming`, `ScreenPoint` and the `Window.__ember` global live in `src/game/debugHook.ts`; `loop.ts` imports them and keeps only the install. **[Type]** + **[Review]**
5. Every snapshot round-trips: `JSON.parse(JSON.stringify(d))` deep-equals `d`, for a default call and a `{ detail: true }` call. **[Unit]**
6. No snapshot value is, or contains, a uniform, material, shader or program name; string fields are only the declared unions (`kind`, `tier`, `mode`, `vignette.source`, `shadows.mode`, `forest.meshes[].species`, `actors.drawnKinds[]`). **[Unit]** (asserts every string leaf is in its union)

### 3.B 3D producer (`render/three/diagnostics.ts`)

7. `readThreeDiagnostics` is a pure mapper over `ThreeDiagSource`; it never writes renderer state (two consecutive calls with no frame between them deep-equal). **[Unit]**
8. **Mutation coverage:** for each of god rays, shadow map, LUT grade, blob shadows, smoke freeze, flutter, alpha-to-coverage, legacy halo and fox smoke rim, turning the effect off in the fake source flips exactly its fact (`effects.godRays.on`, `effects.shadows.mode`, `effects.grade.lut`, `layers.treeBlobs.count/visible`, `effects.smokeFrozen`, `forest.motion.flutter`, `forest.alphaToCoverage`, `actors.layers.fox.legacyHalo`, `actors.foxLook.smoke`). One test per effect. **[Unit]**
9. `detail` is absent from the result unless `{ detail: true }`; with it, `shrubX`, `propZ` and `groundSurface { grass, ash, burning }` are present. **[Unit]**
10. All 9 tree meshes parse to a `{ species, lod }` pair; `triangles` equals `position.count / 3` for non-indexed geometry (index count / 3 otherwise). **[Unit]**
11. `effects.grade.lutSize` is the LUT edge (32) when both LUTs match and `-1` when they differ; `labels.firebreakAgeS` is `null` while the label hasn't triggered. **[Unit]**
12. The three "last value" records are written only where the value is already computed: `inset.sky` in `SkyAnchor.apply` when `inset` (cleared on `resetRun`), `smokeK` in `applyMood`, cloud drift on `SkyQuads`. No other per-frame work is added. **[Review]**
13. `debugInfo` moves into the producer module; `info()` output is unchanged (existing `info()` tests and callers pass untouched). **[Unit]**

### 3.C 2D producer

14. `pixi/Renderer.diagnostics()` returns exactly `{ kind: '2d' }`; Pixi implements none of `syncGpu`, `snapCamera`, `projectToScreen`. **[Unit]** + **[Type]**
15. `e2e/helpers.ts` `diag3(page, opts?)` returns a `ThreeDiagnostics` and fails with a message naming the actual `kind` when it is `'2d'` or `null`. helpers.ts grows ≤ 15 lines. **[Type]** + **[Review]**

### 3.D Hook surface (`EmberDebugHook`)

16. `renderer` is gone from the type and the install (lands after WP-E). Any `__ember.renderer` read is a `typecheck:e2e` error. **[Type]**
17. `phase` is typed `AutopilotPhase | null` (from `game/autopilot.ts`). **[Type]**
18. `NoUnknown<EmberDebugHook>` is `never`: no hook field is `unknown` or `any`. **[Guard]**
19. `diagnostics(opts?)` returns `RenderDiagnostics | null`; `null` only while no renderer is up. **[Unit]** (hook install over a stub controller) or **[E2E]** first-frame read
20. `advance(n, { settle: true })` steps exactly as `advance(n)` (same `AdvanceResult`, same world state) and then calls `renderer.snapCamera?.(world)`. Without `settle`, or with `settle: false`, behaviour is byte-for-byte today's. **[Unit]**
21. `snapCamera()` returns `true` after snapping when the renderer has a rig, `false` otherwise (2D or no renderer); it never steps the sim. **[Unit]**
22. `projectToScreen(points)` returns one `ScreenPoint { x, y, depth }` per input in CSS px and NDC z, in input order; `null` with no renderer or on 2D. A point at the camera target projects within 1 px of the canvas's centre-of-view as computed by the rig. **[Unit]** (projection helper) + **[Script]** (`m495-shots` labels land on the same objects as the M4.95 shots)
23. `probeActors()` returns the typed `ActorProbeResult` promise, or `null` with no renderer. **[Type]** + **[Script]**
24. `timeRender(opts)`: `null` with no renderer; rejects if a window is already open; rejects `seconds` outside 0.5..30; drops `warmupFrames` (default `min(10, n >> 3)`); p95 uses `floor(n × 0.95)`; closes early on restart, renderer swap or 2D fallback and resolves with samples so far; zero samples gives `frames: 0` and no `NaN`. **[Unit]** (`renderTiming.test.ts`)
25. No setter commands are added. The 4 mutations (`setQuality` ×2, `setFlags` ×2) move to the Settings UI. The only permitted fallback is a typed `setReducedMotion(on)` calling `GameController.setReducedMotion`, used only if criterion 44 trips. **[Review]**

### 3.E Migrated E2E specs: same behaviour, proven without internals

Each spec keeps every behaviour in the architecture's §2 table for it; only the read changes. No assertion is loosened, no test deleted except the `ErGrade` shader-name check (covered by `grade.final` + `grade.lut`). One commit per file in WP-B order. All **[E2E]** + **[Type]**.

| # | Spec | Must still prove |
| --- | --- | --- |
| 26 | `m4-weather` | In thick smoke the fox switches to the smoke rim look (`actors.foxLook.smoke` rises), and not in clear air |
| 27 | `m3-feel` | Firebreak label fades in over 0.4 s, holds to 7 s, gone by 8 s on the render clock (`labels.firebreakAgeS`); opacity stays a player-visible check |
| 28 | `m2-renderer` | No shrub in the scrolling overlap vanishes, read every rAF (`detail.shrubX`) |
| 29 | `m45-fidelity` | Ground, water, shrubs, tufts attached and drawn (`layers`); burnt ground shows as burnt (`detail.groundSurface`); stream water drawn; contour + lit look present and legacy halo absent unless `?halo=1` (`actors.layers`); a deer and an owlet are drawn (`actors.drawn`). `three` import removed |
| 30 | `m495-trees` | Per species × LOD triangle counts equal `buildTree` (kept as oracle); LOD0 near on High, never on Low; alpha-to-coverage follows the target; wind motion off under reduced motion and back without it; live tier switch recompiles cleanly, **driven by the Settings quality radio and "Reduce motion" checkbox** |
| 31 | `m494-calm-scene` | Sky anchored in band; sun visible, above crest, clear of HUD; tier octaves and ridge count; no cloud drift under reduced motion, drift without (control arm via Escape → Settings → Reduce motion → Back → Resume); inset sky anchored with no sun disc (`inset.sky`, `__m494Inset` removed); ridge haze = `nearness`, sun dims near fire. `three` import removed |
| 32 | `m37-visual` | All 9 probe tests: tier, post on High/Medium only, grade final + LUT 32³, blend tracks `smoothstep(0.1, 0.9, n)` and slews ≤ 0.5/s under reduced flash, vignette source by tier, rays High-only / halved under reduced flash / sun-anchored under reduced motion, 1024² shadow map High-only, ≤ 48 blobs Medium-only, smoke frozen under reduced motion, props shadow-casting and out of the run band, High DPR cap via canvas backing store only. Local `R3` removed |

33. Every header comment in those 7 files that listed private reads is updated to name the diagnostics fields used. **[Review]**

### 3.F Regression guard

34. `src/game/debugHook.guard.test.ts` scans every `e2e/*.ts` plus `scripts/{m496-shots,m495-shots,m45-actor-shots,m495-perf}.mjs` and fails on `/\.renderer\b/`, `/from 'three'/` or `/__ember[!?]?\.\w+\s+as\s/`, naming file and line. `m495-trees`' `buildTree` import (not `three`) passes. **[Guard]**
35. Planting one `__ember.renderer` read in an E2E file makes the guard fail; reverting makes it pass. Done once, recorded in qa-report.md. **[Guard]** + **[Review]**
36. **Rename proof:** renaming `ThreeRenderer.n` locally fails `npm run typecheck` only in `render/three/diagnostics.ts` (and the renderer itself); `typecheck:e2e` and every spec are untouched. Recorded once in qa-report.md, then reverted. **[Type]** + **[Review]**

### 3.G Dev scripts

37. `m496-shots` uses `snapCamera()` / `advance({ settle: true })` and `diagnostics().actors.drawnKinds`; produces the same shot set as M4.96. **[Script]**
38. `m495-shots` uses `projectToScreen()`; no private camera or `Vector3`. **[Script]**
39. `m45-actor-shots` uses `diagnostics().mode`, `diagnostics()?.kind`, `probeActors()`, `actors.drawnKinds`. **[Script]**
40. `m495-perf` uses `timeRender({ seconds })` and `info()`; the log line format is unchanged. **Parity:** old and new script run once each on the M4.95 scenes at High/1×, both recorded in qa-report.md; any p95 gap beyond run-to-run noise is a bug. **[Script]**
41. *(Superseded by [decision 7](decisions.md): the 5 scripts are deleted instead.)* The other 5 (`m45-gate-shots`, `m49-gate-shots`, `m35-pacing`, `w-shots`, `w-fix2-shots`) gain exactly the header `// Pre-M5 one-off: reads __ember.renderer, removed in M5. Port to __ember.diagnostics() before rerunning.` and nothing else. `grep -l '__ember.renderer' scripts/` lists exactly those 5. **[Review]** (grep)

### 3.H Zero player impact

42. Without `?debug=1`, `installDebugHook()` never runs: `window.__ember` is undefined, the render timer is `null`, and the per-frame cost is one null check plus the three records. **[E2E]** (an existing no-debug page: `__ember` undefined) + **[Review]**
43. Bundle delta ≤ 2 kB gzip total (main + Three chunk), including the timing probe; the 3D producer ships only in the lazy Three chunk. **[Build]**
44. `src/sim` has no diff; GOLDEN in `world.test.ts` unchanged; full `npm run test:run` green. **[Unit]** + `git diff --stat src/sim` empty
45. No visual change: no shader, material, colour, geometry, copy or layout file changes beyond the three record writes; `m496-shots` at one calm and one fire seed on High and Low match M4.96 by eye. **[Script]** + **[Review]**
46. Hub files: `ThreeRenderer.ts` no net growth (baseline 1,161), `loop.ts` shrinks (baseline 1,288, target ≈ −40). Before/after counts in the handoff. **[Review]**

### 3.I Perf of the suite

47. Diagnostics run on demand only, O(layers); only m2, m37 and m45 request `detail`. **[Review]**
48. CI E2E wall time stays under the M4.93 10-minute budget and within +30 s of the M4.96 baseline run; if over +30 s, switch the reduced-motion toggles to the `setReducedMotion` fallback (criterion 25). **[E2E]** (CI timing, when pushed)

### 3.J Docs

49. tech.md §5.9: diagnostics is the only renderer seam for tests; prefer player-visible checks; `detail` costs O(instances). §5.10: the M5 bullet removed. §5.11.1: the new modules added. **[Review]**
50. AGENTS.md line 85: "until then, keep private-field reads few and documented" replaced by "Read renderer state only through `__ember.diagnostics()`; prefer player-visible checks." **[Review]**
51. ROADMAP M5 row gets ✅ and the opt-in camera snap (K1) in its scope. docs/README.md architecture log gets an M5 row, plus the optional CI mutation run (god rays forced off on High, expect `m37-visual` to fail) as an owner step (decision 3). **[Review]**

## 4. Content spec

N/A. M5 adds no UI, strings, copy keys or visuals (decision 4). The only text is the 5-script header comment (criterion 41) and docs edits (3.J), both specified verbatim above.

## 5. Edge cases

| Case | Required behaviour |
| --- | --- |
| **2D fallback mid-run** | Next `diagnostics()` returns `{ kind: '2d' }`; `diag3` fails naming `'2d'`; an open `timeRender` window closes early and resolves with samples so far; `snapCamera()` → `false`; `projectToScreen` → `null` |
| **Renderer not loaded yet / null** | `diagnostics()`, `timeRender()`, `projectToScreen()`, `probeActors()` return `null`; `snapCamera()` → `false`; `advance({ settle: true })` steps normally and skips the snap. Nothing throws |
| **WebGL context lost** | `diagnostics()` never throws (it reads CPU-side state only); it reports the last state until the loop swaps to 2D, then `{ kind: '2d' }`. `syncGpu` on a lost context is a no-op, never throws |
| **Inset hidden / never shown** | `inset.id === -1`. `inset.sky` is `null` until the inset first anchors in this run, then holds its last value until `resetRun` clears it; specs check `id` before `sky` |
| **Low tier (no post)** | `effects.post: false`, `grade.final: false`, `vignette.source: 'overlay'`, `godRays.on` and `composited` `false`, `shadows.mode: 'none'`. If the grade isn't built, `lut: false`, `lutSize: -1`, `blend: 0`. `shadows.mapSize` is `0` whenever `mode !== 'map'` |
| **Reduced motion** | `smokeFrozen: true`; `forest.motion` all `false`; `sky.cloudDrift` constant across frames; `godRays.source` stays on the sun |
| **Called while paused** | Returns the last drawn frame; repeated calls deep-equal; calling advances nothing (no sim step, no render) |
| **`timeRender` on 2D** | Resolves with CPU-only samples, `gpuSynced: false`, `tier: null`, `mode` as drawn; `drawCalls`/`triangles` from Pixi `info()` if present, else `0` |
| **`timeRender` while paused** | No frames drawn → resolves at `seconds` with `frames: 0`, no `NaN` |
| **`settle` when camera already settled** | Snap is idempotent: camera state and the next `diagnostics()` are identical to not snapping; no sim change |
| **Two `timeRender` calls overlap** | Second rejects; first is unaffected |
| **`detail` on 3D vs 2D** | 2D ignores `opts` and returns `{ kind: '2d' }` |
| **`?halo=1`** | `actors.layers.fox.legacyHalo: true`; default `false` |

## 6. Out of scope

| Item | Why |
| --- | --- |
| Merging `info()` / `RendererDebugInfo` into diagnostics | Already typed; churn with no test gain (architecture) |
| Spec-owned scratch globals (`__tl`, `__qa`, …; §2.8) | Not renderer reads; exit test covers the `EmberDebugHook` type only. Only `__m494Inset` goes |
| Porting the 5 one-off scripts | Milestone-specific captures nobody reruns (decision 1); marked instead |
| New pixel assertions | Software GL on CI makes them flaky; existing pixel checks stay as they are |
| Setter commands on the hook | Settings UI is the player's path and already cheap in m37 |
| Moving the hook install out of `loop.ts` | M6 (split the hubs) |
| A throwaway CI mutation push | Owner push rule (decision 3); producer unit tests prove it, CI run is an optional owner step |
| Any sim, gameplay, visual, copy or tier change | Test seam only |

## 7. Open questions

None. Clarifications this spec adds where the architecture is silent (engineer implements as stated; override in `decisions.md` if wrong):

- `effects.shadows.mapSize` is `0` when `mode !== 'map'`; a missing grade reports `lut: false, lutSize: -1, blend: 0`.
- `inset.sky` persists while the inset is hidden until `resetRun`.
- `RenderTiming.tier` is `null` on 2D; `drawCalls`/`triangles` fall back to `0` if 2D `info()` lacks them.
- `timeRender` rejects `seconds` outside 0.5..30 rather than clamping.
