# M4.95 Trees up close: QA report

**Scope:** render only. `git diff --stat src/sim`, `src/render/pixi` and `src/render/three/ridges.ts` are all empty. The GOLDEN test in `world.test.ts` passes without re-pinning.
**Status:** unit tests are green locally, with 2 expected failures (`it.fails`) that encode the open bugs below. The E2E spec is **type-checked only and awaits CI**, because AGENTS.md says not to run Playwright locally. CI has **not** verified any of the E2E criteria yet. Nothing is committed or pushed.

## Commands

| Command | Result |
|---|---|
| `npx tsc --noEmit` | pass |
| `npm run typecheck` (app + `tsconfig.scripts.json`) | pass |
| `npm run typecheck:e2e` | pass |
| `npm run test:run` | First run: 2 unrelated timeouts (`backdropRows.test.ts` pan-overlap at density 1, 5 s limit; the host was loaded). Rerun with `--maxWorkers=3`: **70 files, 1073 passed, 2 expected fail (1075)** |
| `npm run build` | pass (ThreeRenderer chunk 842.23 kB, 243.79 kB gzip) |
| `git diff --stat src/sim` | empty |

## Tests added by QA

| File | Added | Notes |
|---|---|---|
| `src/render/three/treeKit.test.ts` | 11 (9 + 2 `it.fails`) | New `treeKit M4.95 QA` block. Covers: aspen fox-band floor at every LOD; uncached byte-identical rebuild of every species × LOD across position, normal, part, anchor and card; card vertices are part 1 with a finite anchor (conifer anchors on the trunk axis); survivor ids sit on the correct side of the shader's `step(9.5, …)` threshold at every LOD and species; an aspen survivor exists at every LOD; the pine gap whorl is built from needle sprays at LOD0/1 and never tags a crown tier; per-card droop of every LOD0 spray quad; early discard comes before the bark, scorch and backlight work; the colour and depth shaders share `erNeedleSD`, `erLeafSD`, `erCrownSD` and `erCoverageW`. The 2 `it.fails` are BUG-1 and BUG-2. |
| `src/render/three/forest.test.ts` (new) | 6 | Covers: 9 meshes `tree-${sp}-${lod}` whose `aCard` (itemSize 4) equals the generator's data and whose triangle count matches; LOD0-only `castShadow` and a depth material on every mesh; `setAlphaToCoverage(true)` sets the flag on every tree material and `uA2C` to 1; `setAlphaToCoverage(false)` returns to the hard test; a program recompile (`version` bump) happens only on a real change; the depth materials never change. |
| `e2e/m495-trees.spec.ts` (new) | 4 | Seed 7, fox at x ≥ 35, paused (no tier auto-drop), 1280×720. (1) High: every tree mesh's triangle count equals `buildTree` run in Node; LOD0 is drawn; renderer info ≥ Σ count × tris; A2C is on and `uA2C` is 1; flutter is on; no GL errors; wide and close shots attached. (2) Low: same triangle checks; no LOD0 drawn and the gameplay-row LOD is drawn; A2C is off and `uA2C` is 0; flutter is off; shots attached. (3) High → Low → High in one session: A2C, `uA2C` and `post.enabled` follow each switch, with no GL errors across the recompiles. (4) High with reduced motion: `uFlutter`, `uGust` and `uSwayZ` stay 0 over 3 samples; a control with the flag off restores the High values. |

There were no stale tests to update. No existing unit test or E2E spec counts tree triangles or reads forest internals outside `treeKit.test.ts`, and that file's tests were extended, not changed.

## Criteria → verification

Key: **U** = unit test (green locally). **E** = E2E (type-checked, awaiting CI). **V** = visual review (art director or owner; the E2E attaches shots and `scripts/m495-shots.mjs` produces crops). **P** = perf probe (`scripts/m495-perf.mjs`; not run by QA). **R** = code or diff review by QA. **D** = docs.

| # | Criterion (short) | Coverage | Status |
|---|---|---|---|
| 1 | LOD0 conifer layered sprays | V | AD |
| 2 | Needle-textured spray edges | V | AD |
| 3 | Depth between whorls | V | AD |
| 4 | Light wraps the crown | V | AD |
| 5 | Spire vs skirt silhouettes | V | AD |
| 6 | Gap pines show sky through `GAP_WHORL` | U (the gap whorl's needle sprays exist at LOD0/1; no crown tier carries the gap id) + V | **Deviation (decision 25):** the crown tiers (id 7) bridge the gap, so it reads as a subtle notch, not open sky. PM to accept. |
| 7 | Every LOD0 spray droops (tip below its trunk root) | U per-card droop (pass) + U per-whorl `it.fails` | **Fails: BUG-2** (fir's lowest whorl) |
| 8 | Aspen clusters on fine branches | V (+ U twigs, existing) | AD |
| 9 | Individual toothed leaves | V | AD |
| 10 | Sky through the aspen crown | U occupancy ≥ 12% (existing) + V | pass / AD |
| 11 | Aspen LOD0 fine branches (part 0 above the forks) | U (existing) | pass |
| 12 | Backlit leaves on H/M, none on L | V; R: `backlight.k.low` is 0 | AD |
| 13 | Aspen crown above h 0.45 at every LOD | U (extended to LOD1 and LOD2) | pass |
| 14 | No `ed²·noise` erosion | U (`not.toContain('erosion')`, existing) + V | pass / AD |
| 15 | LOD1 a lighter version of the design | V; E (Low draws LOD1 and no LOD0) | AD / CI |
| 16 | LOD2 tiers of crossed cards | V | AD. LOD2 conifers are crown tiers plus the tuft (decision 21), not 3–4 crossed needle tiers |
| 17 | No visible LOD pop | V | AD |
| 18 | Card counts fall with LOD | U (existing) | pass |
| 19 | `card` attribute layout, kinds, u/v, quads share kind and seed | U (existing; kind 3 crown added per decision 21) + U (`aCard` upload in `forest.test.ts`) | pass |
| 20 | Deterministic and unit height | U (uncached rebuild, every species × LOD, all attributes) + U (existing unit-height test) | pass |
| 21 | Scorch wipe on cards | V | AD |
| 22 | Ignition wipe and glow | V | AD |
| 23 | Cards keep their id and collapse anchor | U (every card vertex is part 1 with a finite anchor; conifer anchors on the trunk axis) + V | pass / AD |
| 24 | Stubs and cooling cracks | V | AD |
| 25 | Aspen skeleton, leaf by leaf | V | AD. See BUG-1 for the shadow. |
| 26 | Aspen survivors | U (2 at LOD0, existing; ids agree with the shader threshold at every LOD) + V | pass / AD |
| 27 | Burnt trees share the draw; stubs are part 2 | U (existing part {0,1,2} test) + U (9 meshes only) | pass |
| 28 | Wind sway on new geometry | V | AD |
| 29 | Per-card flutter, on at H/M and off at L | V; E (`uFlutter` 1 on High, 0 on Low) | AD / CI |
| 30 | Reduced motion: no flutter, gusts or z-orbit | **E** (3 samples at 0, plus a control) + V | CI |
| 31 | Reduced flash: no new flicker | V | AD |
| 32 | A2C on High and Medium | U (`setAlphaToCoverage` behaviour) + E (High) + V | pass / CI / AD. Medium isn't covered by E2E (same predicate as High, msaa 2). |
| 33 | Low hard test at 0.5 | E (Low: A2C off, `uA2C` 0) + V | CI / AD |
| 34 | A2C follows the live target across tier switches | U (toggle and recompile only on change) + **E** (High → Low → High) | pass / CI |
| 35 | Dappled High shadows; LOD0 casts | U (LOD0-only `castShadow`; depth material has a `discard`) + V | pass / AD. See BUG-1. |
| 36 | Rim light | V | AD |
| 37 | Fire light | V | AD |
| 38 | Spray cards stay out of the fox band | U (existing: every conifer card vertex y > 0.06 at every LOD) + V | pass. Note that BUG-2 is the cost of this floor. |
| 39 | Low: no WebGL errors, expected triangles, shot | **E** | CI |
| 40 | High: same, shot | **E** | CI |
| 41 | `TRI_BUDGET` met | U (existing) | pass |
| 42 | One draw per species × LOD, `CAP` unchanged | U (exactly 9 named meshes) + R (`CAP` unchanged in the diff) + P (draw calls) | pass / P |
| 43 | p95 ≤ baseline × 1.15 | P (decisions 19 and 26) | not run by QA |
| 44 | Quiet machine or marked unverified | P | not run by QA |
| 45 | Load time < 30 ms | U (90 ms CI margin, existing) | pass |
| 46 | Bundle ≤ 4 KB gzip | P (`npm run build` passes; QA didn't diff before/after) | engineer's README |
| 47 | README numbers | D | engineer |
| 48 | `flora/` split, public exports, consumers import `./treeKit` only | U (the test file imports the public API) + R (no consumer imports `flora/`) | pass |
| 49 | Shared GLSL in both materials; `aCard`; new cache keys | U (existing + shared-function test) | pass |
| 50 | Coverage-first discard | U (the `discard` comes after `erCov = erCoverageW` and before `uSc0`, `uAspTrans` and `diffuseColor.a`) + R | pass |
| 51 | Constants in `ART.TREE_CARDS` | R | pass (spot check) |
| 52 | `ThreeRenderer.ts` grows by ≤ 10 lines | R (1158 → 1160) | pass |
| 53 | Sim unchanged; GOLDEN passes | U (full suite) + empty diff | pass |
| 54 | 2D and `ridges.ts` untouched | empty diff + existing 2D E2E in CI | pass / CI |
| 55 | typecheck, typecheck:e2e, test:run, build | see Commands | pass (test:run with `--maxWorkers=3`) |
| 56 | QA report maps every criterion | this document | done |
| 57 | Owner exit test | V | owner |
| 58 | Art-director pass | V | AD |
| 59 | README, decisions, architecture log, fidelity audit | D | engineer / architect |

## Bugs

### BUG M4.95-QA-1 (Minor, High only): aspen leaves and their shadows drop on different signals: ✅ fixed (decision 28)
- **Where:** `src/render/three/treeMaterial.ts`, `DEPTH_BODY` leaf branch (`float burnK = max(vT0.y, vT0.z)`) compared with the colour pass (`max(max(vT0.x * scorchK, erBelow), vT0.z * 1.8)`).
- **Effect:** a scorched aspen that isn't burning yet loses about half its leaves in colour (scorch × 0.5 drops every leaf with threshold < 0.5) but keeps a **fully leafed dappled shadow** for as long as the scorch lasts. The reverse also happens: once `burn` rises, the shadow drops leaves ahead of the ignition wipe, while the leaves above the front are still drawn. Collapse also runs at ×1.8 in colour but ×1 in depth. Design spec §11 accepted only "a one-frame mismatch" from skipping the ignition noise. This mismatch is sustained.
- **Suggested fix:** in the depth pass, use `max(max(vT0.x * scorchK, vT0.y), vT0.z * 1.8)` (scorch and collapse terms that match the colour pass; burn in place of the noisy wipe). This keeps the depth shader cheap.
- **Test:** `it.fails('drops aspen leaves in the shadow pass on the same scorch signal as the colour pass')` in `treeKit.test.ts`. Flip it to `it` once fixed.

### BUG M4.95-QA-2 (Minor): fir's lowest whorl can't droop below its trunk root: ✅ fixed (decision 29)
- **Where:** `flora/conifer.ts`. `SKIRT.y0` is 0.06, which is under the fox-band soft floor (`conifer.floorY` 0.065), and `softFloor` clamps every card vertex at or above the floor.
- **Effect:** every spray of the fir's bottom whorl (25 quads at LOD0, 8 at LOD1) is pressed flat onto the floor band, and none reaches below its root on the trunk. This breaks criterion 7 ("in every LOD0 spray, the tip card's lowest point lies below the spray's root") and design §15 #3. The existing average-droop unit test hides it. Every other whorl of both species passes.
- **Suggested fix:** the floor (criterion 38) must win. Either raise `SKIRT.y0` to about 0.09 (≥ floorY + 0.03) so the bottom whorl has room to droop, or record the bottom-whorl exception in `decisions.md` and narrow criterion 7.
- **Test:** `it.fails('reaches below the trunk root in every LOD0 conifer whorl …')` in `treeKit.test.ts`. The failure reads `fir whorl at 0.060: expected 0 to be ≥ 5`.

### Observations (not bugs)
- **Aspen survivors per LOD:** LOD0 and LOD1 each have 2 survivor clusters; LOD2 has 1 (id 11). The spec only requires survivors at LOD0. A unit test pins "at least one at every LOD", so a burnt aspen never loses its charred clumps across an LOD switch.
- **LOD1 droop:** 4 of 54 pine and 1 of 56 fir LOD1 spray quads don't droop per card (tilt and roll). Criterion 7 covers LOD0 only.
- **Shadow vs colour A2C:** the depth material never uses A2C and keeps its own 0.5 test. This is intended and pinned by a unit test.
- **Tier switches:** `applyTier` → `setAlphaToCoverage(post.enabled && msaa > 0)` covers context restore and auto-drop too, because both go through `applyTier`. The inset target is always 2× MSAA, so A2C on High and Medium stays valid there, and Low's hard path doesn't depend on MSAA.
- **Determinism and cache:** the cached and uncached builds are identical for every species × LOD and attribute. The cache can't drift.

## Other changes made by QA
- None to production code. Probe scripts lived in a local `scratch/` directory that has been deleted.

## Coverage gaps
- **Most criteria are visual** (1–5, 8, 9, 12, 15–17, 21, 22, 24, 25, 28, 29, 31–33, 35–37, 57, 58). They need the art director and owner, using the shots from `scripts/m495-shots.mjs` and the 4 E2E attachments.
- **Perf** (42–44, 46, 47) wasn't measured by QA. The engineer's numbers are in decisions 19 and 26 and the README.
- **E2E isn't CI-verified.** Medium isn't covered by E2E. No E2E covers burn stages (skeleton, survivors, stubs) or High shadows. Those are visual-only.
- **Shader behaviour** (flutter freezing, per-leaf drop, early discard) is checked from shader strings and uniforms, not from pixels. Pixel-level checks would need a GL harness.
- **E2E risk to watch in CI:** the reduced-motion test reads uniforms on a paused frame. That's valid because `updateForestUniforms` runs on every rendered frame, but if a future change skips forest updates while paused, the control assertion will catch it. The High → Low → High test recompiles the 3 tree programs twice on SwiftShader, which is slow, so the test may need a `test.setTimeout`.
