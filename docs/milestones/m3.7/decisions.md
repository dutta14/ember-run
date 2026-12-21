# M3.7 decisions

Append-only log. Engineers A and B both append here. Re-read the file before writing.

## Engineer B: world detail

1. **Props are one draw.** `props.ts` puts boulders, rock clusters, fallen logs and stumps in a single `InstancedMesh` built from one merged geometry. A per-vertex `aKind` is matched against a per-instance `iKind`, and vertices of the other kinds collapse to a point. The cost is +1 draw (+1 in A's shadow pass; the mesh sets `castShadow` with a matching depth material).
   - Placement is pure and deterministic per 64 m chunk (`chunkProps`, using the §C.7 steps and sizes in `ART.PROPS`).
   - The whole footprint (log length × yaw plus radius) stays outside the run band z ∈ [−1.5, 3.0]. Back-side props are nudged back rather than dropped.
   - Props are kept 6 m from refuges and off water, and logs stay 10 m from water.
   - Tier density comes from `ART.TIER.props`. Logs char and show crack glow when burnt, and rocks only take the fire tint.
2. **Ground detail lives in the shader, not in geometry.** The ground's unused `aEm.w` now carries a surface kind (grass, ash, burning, bank). A chained `onBeforeCompile` (cache key `…-gd`, so A's material changes still apply first) adds litter drifts, soil pockets, needle flecks (High only) and blade-scale value noise to the grass. Ash gets grey mottling, charcoal specks and pale flecks. All of it is multiplicative over the CPU colour, so the ash strip, its charred rim and the meadow drifts are unchanged. Detail fades by z −34…−6, so the back floor doesn't shimmer, and it is off on Low (`litter` 0).
3. **Glow line, the "harsh diagonal strip".** It was the burning-ground emissive on every row of a burning 1 m column; the meander made it diagonal.
   - Back rows now fade over 12 m, and the emissive base was lowered to 0.45 + 1.1·I.
   - A scrolling fbm mask breaks the glow into patches at 0.12–1.6×. It is frozen under reduced motion.
   - The backburn leading edge is now two jittered, lower blobs per column with a smooth-noise flicker (steady at 0.8 under reduced flash), instead of one 1.6 × 0.5 bar.
4. **Smoke volumes.** The existing `iMisc.z` slot carries a volume factor, 0 for legacy wisps and haze.
   - Volume puffs get cauliflower lobes from a rotating noise domain (`ART.SMOKE2.roll` rad/s, frozen via `uFrozen` under reduced motion).
   - They are lit two-tone: sky-lit tops (`ART.SMOKE.top` by n), shaded cores, and a fire-lit underside (`ART.SMOKE2.fire`).
   - Column puffs follow §D.4: decelerating rise (1 − e^(−2.4·age)), growth 1 + 2.2·age^0.6, and wind shear x += w·(0.4 + y/25).
   - Trunk and crown puffs also use the growth law and volume shading.
   - Smoke still uses the one existing batch, so there is no draw change.
5. **Mid-LOD spruces.** LOD1 gets w1 + 2 whorls, per-branch height jitter of ±0.35 of the whorl gap (broken whorls), angle jitter 1.3, a 16% skip rate and lengths of 0.7–1.3. It stays inside the 220-tri LOD1 budget (treeKit tests pass). LOD0 and LOD2 are unchanged.
6. **Spot fires grow in (visual only).** `FlameFront` flags a cell as a spot when it ignites with no burning neighbour on either side or below. Its growth follows `spotRamp`: flare to 0.42 in 0.18 s, dip to 0.28, then a smoothstep to 1 over 1.4 s (`ART.SPOT`). Under reduced flash it is a monotonic ramp with no flare. Crown puffs over a spot also follow it (`front.growth`). The sim is untouched.
7. **Grass.** On tiers with litter detail, there is a second, smaller, more scattered tuft per row. The base skip dropped from 35% to 20%, sizes follow a squared hash for more small tufts, and calm tufts vary between dry gold and fresh green (fading with n). The tuft instance cap is GRID_COLS × 8. It is still one draw.
8. **Measurement caveat.** The fps numbers on this machine swing with load. The unchanged *before* build measured 60 fps on High at first and 40–56 fps on the retake, and a build with B's ground detail and props disabled measured High 43 fps avg. So the High fps drop in the after run is not attributable to B. Draw calls and leak counts are reliable.

## Engineer A: light and grade

1. **Lights were already blended.** `applyAtmosphere` already lerps hemi sky/ground, sun colour/intensity and exposure calm→fire by `n` (§E.1); item 1 needed no change. The sun direction, colours and calibration are untouched (decision #5: NeutralToneMapping stays; the grade runs after it).
2. **Grade = a procedural 32³ LUT, two variants, blended by `gradeBlend(n)` = smoothstep(0.1, 0.9, n)** (`grade.ts`, built once at start in code, no asset). The GLSL ternary for the split tone `(tint − 0.5)` was implemented as `(tint − luma(tint))`, a chroma-only shift. Read literally, the warm-paper mid tint brightens mid grey ~14%, which fails §E.4's own "mid grey ±0.04" identity check. Hue protection (cyan/teal ×0.3) and the fire-LUT neutral keep (ash/grey ≥ 70% neutral) are as specified. Grade slew is 0.5/s under reduced flash.
3. **One final pass does tone map → rays add → LUT → vignette.** `GradePass` replaces `OutputPass` as the renderToScreen pass. The rays are added in HDR before tone mapping; the LUT and vignette are display-referred. The vignette moved out of the `sky.ts` overlay into this pass on High/Medium: an off-centre ellipse at (0.6, 0.5), tinted calm→fire, α = 0.10 + 0.30·smoothstep(0.2, 1, n). On Low (no composer) the overlay keeps drawing it, so there is no LUT on Low, matching §F.1.
4. **Shadows. High: a 1024² sun map, PCFShadowMap radius 3** (three r187 removed PCFSoftShadowMap; PCF is now Vogel-disk soft). The frustum is a fixed light-space box around the camera (±32 m x, −16…+4 m z), snapped to whole texels so it doesn't swim. `autoUpdate` is off with one `needsUpdate` per frame. Intensity is 0.55→0.30 by n (`ART.SHADOW`).
   - Casters: forest LOD0 (`Forest.setShadows`), the fox torso and the rabbit body instanced mesh (one shadow draw each; the fox's ~13 part meshes would cost ~13 draws), and B's props mesh (B sets `castShadow`).
   - Receivers: the ground and the LOD0 trees.
   - **Medium:** `TreeBlobs`, one InstancedMesh of downsun ellipses under near standing trees, capped at 48 (`TREE_BLOB_CAP`; 0 on High and Low).
   - Actors keep their existing blob shadows on every tier (contact grounding even where the map is soft).
5. **The shadows are deliberately quiet.** The sun is ~25% of total light (SUN_CAL 0.42 against the hemi), and SUN_DIR (0.55, 0.42, 0.72) points toward the camera, so cast shadows fall back-left onto the floor behind the trees. They read as darker ground pools and trunk contact, not crisp silhouettes. Turning the sun up would have broken the M3.5 calibrated contrast probes (all still PASS).
6. **God rays: High only, half resolution, 24 taps, luminance mask** (no depth texture is available in the chain, so "sky or flame" is approximated by HDR luminance ≥ 0.7…1.1). The source is the sun, moving to the projected fire front for n 0.6→0.85 (fixed under reduced motion), clamped 0.1–0.9 UV, and off when off-screen. The weight scales with a smoke-density proxy: the smoke pool fill ratio with an EMA of τ 0.5 s, read-only because smoke.ts is B's. Iteration 1 (unnormalised sum) washed the crown-fire shot orange. It is now normalised by Σdecay, so the shafts peak ≈ 0.25 HDR, and halved under reduced flash.
7. **Perf / decision #27 applied.** High at 2× DPR missed 25 ms p95, so `HIGH_RETINA_DPR` = 1.25 now caps High on desktop screens with DPR ≥ 2. Measured back to back against an M3.6 HEAD build on the same (loaded) machine, large fire, High:
   - 1×: base p95 18.6 ms, A 18.7 ms (target ≤ 20 ✓);
   - 2× before the cap: base 51.3, A 65.6;
   - 2× with the cap: A 50.2 ms, back to parity with the baseline but still above 25 ms. The 2× base itself misses on this machine; the CPU time in `render()` is only 4–7 ms, so it is GPU/fill bound.
8. **Draw calls are over the 80 budget on High** (max 89, against 81 for M3.6 HEAD and 104 in A's first iteration): +16 tree LOD0 shadow draws minus the caster cut, +1 rays, plus B's props. Medium max is 82 (+1 blobs plus B), Low 64. Further cuts would need merging the LOD0 tree batches for the depth pass (out of scope).

## Engineer B: fix pass

9. **One-hot ground surface.** The surface kind moved from a scalar in `aEm.w` (interpolating 0 → 2 passed through "ash") to a one-hot `aSurf` vec3 (grass, ash, burning; bank is all zero) via `writeSurf`. A fragment between two kinds now only blends those two. This fixes the ash mottling on stream banks, the burn flicker on ash beside water and the ash band on grass↔burn edges. A unit test covers it.
10. **Smoulder, not lava.**
    - Burning-ground emissive is lower (0.35 + 0.8·I).
    - The shader multiplier is 0.45–1.05×, down from 0.12–1.62×, with sparse patches (smoothstep 0.52–0.82 of a slower fbm).
    - Char darkens to 0.55× between patches.
    - The glow fades up to 45% toward the camera (z 2…12).

## Owner bug: point flashes

11. **God-ray ghost dots.** The owner saw "point flashes". The 24-tap radial blur turned every small bright pixel into a row of separate ghost dots toward the light: the white fox tail tip, the rabbits, sparks and water glints. These blinked as their source flickered. Confirmed by raising the ray weight 10×, which showed a dotted trail from the fox tail.
    - **Fix (`post.ts`):** each pixel dithers its first tap, so the copies merge into a continuous shaft. Only pixels within about 0.2–0.5 UV of the ray source (sun or sky glow, flames) can emit rays.
    - **Result:** at 10× weight the trail is gone, and the soft shafts remain.
