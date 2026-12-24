# Ember Run — M4.94 Product Spec: Calm-scene fidelity

Source of truth for *how*: [`architecture.md`](architecture.md). Visual values (colours, sun vector, cloud scale, clump sizes): `design-spec.md`. This doc owns **what the player sees and how we prove it**.

Roadmap row: [ROADMAP.md, Phase 4](../../ROADMAP.md). Findings W5, W11, W13, W15, W16: [fidelity-audit.md, findings after M4.93](../../fidelity-audit.md#findings-after-m493-owner-2026-12-23). Gate: [README, fidelity gate](../../README.md#fidelity-gate-owner-rule-2026-12-20), "Wide calm scene" bullet.

**Presentation only.** `src/sim`, seeds, GOLDEN, rules tables, gameplay, HUD and UI copy are unchanged. The 2D (Pixi) renderer is untouched.

Verification tags (every criterion has exactly one primary tag):
- **[Unit]** Vitest on a pure helper (horizon-y, sun-in-band, backdrop row generator).
- **[E2E]** Playwright spec in `e2e/m494-calm-scene.spec.ts`, fixed `?seed=`, driven through `window.__ember`. Written and type-checked locally (`npm run typecheck:e2e`); **runs only in GitHub CI**, never locally. Screenshots are `info.attach` only.
- **[Visual]** `scripts/m494-shots.mjs` after-shots at the baseline seeds and distances (seeds 1 and 7; 0, 35, 90, 200, 389 m), reviewed by the art director against `screens/before-*.png`. Screens stay local (gitignored).
- **[Perf]** the existing frame-pacing probe and `npm run build` size output, reported in the milestone README.

---

## 1. Goal

When the fire is behind and the player looks out over the forest, the wide calm view reads as a real, lit place, with a sky, a sun, haze and a varied forest, instead of a dark, flat, stair-stepped backdrop.

## 2. User stories

1. As a **player on a Retina laptop at High**, I want the far ridges and spruce silhouettes to have clean edges, so the scene looks crafted, not broken.
2. As a **player on a phone or a Low-tier machine**, I want the same clean edges without MSAA, so the cheaper tier still looks finished.
3. As a **player in a calm stretch**, I want to see a sky that brightens toward the horizon, a sun, and hills that fade into that sky, so I can feel the distance and the time of day.
4. As a **player running for minutes**, I want the forest behind the trail to change (dense stands, clearings, a tall tree) so the world doesn't look tiled.
5. As a **player who has turned on reduced motion or reduced flash**, I want clouds that hold still and no new flicker, so the new sky is comfortable.
6. As a **player near the fire**, I want the fire moods (orange sky, smoke, refuge inset) to read exactly as well as before, so the calm-scene work never costs me readability when it matters.
7. As **the owner**, I want to compare the same seed and spot before and after on High at desktop size and see the fixes without hunting for them.

## 3. Acceptance criteria

### 3.1 Clean edges (W5)
1. Far ridge crests, the crest tree-tip band and the far spruce impostors show **no stair-stepped edges** at High, Medium and Low, at 1× and 2× device pixel ratio (High's shipped 1.5× included). Zoomed 4× on the `crest` shot, edges show a 1–2 px soft transition, not hard pixel steps. **[Visual]**
2. Crest tree tips no longer show five hard terraces per tip; whorls read as a soft, irregular spruce top at the wide framing. **[Visual]**
3. On **Low (no MSAA)**, criteria 1–2 hold. **[Visual]**
4. Ridges still sit **behind** every nearer object (middle rows, near trees, actors, fire cards, smoke) and in front of the sky, in calm and fire scenes, with no tree visible through a ridge and no ridge drawn over smoke. **[Visual]**
5. Every other `discard` cut-out in `render/three` is audited. Each one either uses the shared coverage edge, already fades alpha to zero before discarding, or (aspen leaf edge only) is moved to M4.95 with a row in `decisions.md`. **[Visual]** for the result, plus a list in the engineer handoff.

### 3.2 Sky anchored to the horizon (W11)
6. In a calm scene the visible sky runs from the darker top colour at the top of the frame to the light horizon colour just above the far ridges: a visible **horizon glow** sits directly above the ridge line in every wide shot. **[Visual]**
7. The horizon line the sky uses follows the far ridge's projected crest: the horizon-y helper returns a value in 0…1 for every camera position in the run, and moves when the camera's vertical framing changes. **[Unit]**
8. The sky never shows a band, seam or step where the gradient ends; below the horizon line it holds the horizon colour. **[Visual]**

### 3.3 Haze takes the sky's colour (W13)
9. In a calm scene, far layers fade toward the sky colour **directly behind them**, biased to the horizon colour: the farthest ridge is close in value and hue to the sky just above it, and each nearer layer is a step darker and more saturated. No layer fades to the old fixed blue-grey. **[Visual]**
10. The calm fog on the middle tree rows recedes toward the same horizon colour, so middle rows and ridges read as one atmosphere. **[Visual]**
11. In fire moods (fire near, smoke veil), the fire haze path is unchanged: ridges and rows take the fire fog and in-scatter colour, the orange read is at least as strong as the baseline, and the fox, followers, fire front and refuge markers stay readable. **[Visual]**, compared against M4.5/M4.9 fire shots at the same seeds.

### 3.4 Clouds (W11)
12. Calm clouds are **soft, rounded forms** across the visible sky band, wider than tall (about 2:1, never stretched streaks), with lighter tops on the sun side and shaded bases, fading out toward the horizon and the top of the frame. **[Visual]**
13. Clouds drift slowly with the existing parallax and drift; with **reduced motion** on, the drift stops (clouds still move with camera parallax only, as today). **[E2E]** reads the sky's drift offset across rendered frames with reduced motion on and asserts it doesn't advance; **[Visual]** for the look.
14. High and Medium show two cloud layers; Low shows one cheaper layer. Low clouds still read as soft forms, not streaks. **[Visual]**

### 3.5 A visible sun and a light direction (W15)
15. In a calm scene a **sun disc is visible in the sky band**, in the upper right, above the far ridge line, at desktop 1280×720 and phone portrait 390×844 framings, at every tier. **[E2E]** (High, fixed seed: sun screen y < horizon y, and the disc lies inside the viewport) and **[Unit]** (sun-in-band helper: for any horizon y in 0…1 and any aspect ratio from 390×844 to 3840×1080, the sun is inside the frame and above the horizon).
16. On **High**, god rays radiate from the visible disc and move with it. Medium and Low have no god rays (unchanged). **[Visual]**
17. Tree crowns and ridge slopes show a **lit right side and a shaded left side**, consistent with the sun's side of the screen. Ridge slopes shade smoothly, with no flat triangle facets. **[Visual]**
18. Near trees on High and Medium have a subtle rim on the sun side. It never reads as the old outline/sticker halo (M4.5 D-halo). Low has no rim. **[Visual]**
19. Overall exposure of the calm scene is within the baseline's range: the fox, followers and HUD contrast are not reduced, and nothing clips to white except the sun disc and its glow. **[Visual]**
20. The High shadow map still covers the play area after the sun direction change: the fox and near trees cast shadows on the ground, with no clipped or missing shadows. **[Visual]**

### 3.6 Varied middle rows (W16)
21. Each middle row (B1–B3) and the far impostor row show **clumps, thinner stretches and clearings**, and visibly varied heights, including occasional taller trees. No two screen-widths of a row read as the same silhouette. **[Visual]**
22. The row generator is **deterministic**: the same seed and row give the same tree positions and heights every time; a different seed gives a different layout. **[Unit]**
23. Over a long span (at least 1 km) for several seeds, each row has at least one clearing, heights stay within `hMin` … `1.35 × hMax`, about 1 in 12 trees is a tall tree (tolerance agreed in the test), and spacing stays within ±35% of nominal. **[Unit]**
24. A row never exceeds its instance cap in `forest.ts`; when a dense clump would, it thins rather than dropping trees off one end. **[Unit]**
25. No clearing is wide enough to leave a whole screen-width of a row empty at the desktop framing (max clearing width is a configured value, tested). **[Unit]**

### 3.7 No regressions
26. The **refuge picture-in-picture inset** renders with correct sky, ridges and layering, in calm and fire scenes, at every tier. **[Visual]**
27. **Fire scenes** (fire near, fire passing a refuge, weather smoke veil) are not regressed: compare against the existing fidelity shots. **[Visual]**
28. **Reduced flash**: no new pulsing or flicker is introduced; the sun disc and god rays don't flash. **[Visual]** Reduced motion: see criterion 13.
29. The scene renders on **Low** with the new materials and **no WebGL errors or console errors** for a calm run segment. **[E2E]** (`quality: 'low'`, fixed seed, fast-forward to a calm moment, render real frames, assert renderer info shows ridges drawing and no console errors; attach a wide screenshot).
30. On **High**, the same check holds and the wide screenshot is attached to the CI report for the art director. **[E2E]**
31. The **2D renderer** is untouched: no file under the Pixi renderer changes, and existing 2D E2E specs pass in CI. **[E2E]** (existing suite) plus diff check in code review.
32. Sim unchanged: GOLDEN in `world.test.ts` passes without re-pinning; no file under `src/sim` changes. **[Unit]** (existing suite).

### 3.8 Performance
33. High at 1× desktop: p95 frame time ≤ 20 ms (M4.5 budget), measured before and after on a quiet machine with the frame-pacing probe. If the host is loaded, the number is marked unverified, as in M4.5. **[Perf]**
34. Draw calls are **unchanged** from the baseline at every tier. **[Perf]** (renderer info, before/after).
35. Bundle growth ≤ 1 KB gzip (shader strings and config only); total stays within the M4.5 budget. **[Perf]**

### 3.9 Exit test and gate
36. **Owner exit test:** on the same seed and spot as the owner's report (seed 7 at 35 m and seed 1 at 389 m), before and after on High at desktop size (1280×720 at 2×), the owner sees no stair-stepped edges and the far layers read as receding into the sky. **[Visual]**
37. **Art-director pass** on the wide calm scene at High, Medium and Low, at 1× and the shipped desktop pixel ratio, per the README fidelity gate. The verdict is pass, or fail with specific fixes that are fixed in this milestone. "Still weak" may not contain stair-stepping, haze that doesn't match the sky, or rows of identical shapes. **[Visual]**
38. The architecture log, `decisions.md` (including any spec deviations and the aspen-edge decision), milestone README (exit-test result, perf numbers, still weak) and `docs/design/tech.md` review are done per the README definition of done.

## 4. Content spec

- **No new on-screen strings.** No HUD, menu, settings, toast, announcement or ARIA text changes. `copy.ts` is not touched. There is no Copywriter deliverable beyond confirming this.
- No new settings or toggles: the change rides the existing quality tiers and the existing reduced-motion and reduced-flash flags.
- Doc copy only: the milestone README and `decisions.md`, in the project's plain-English style.

## 5. Edge cases

| Case | Expected behaviour |
| --- | --- |
| **Phone portrait (390×844)** | The visible sky band is short; the sun stays inside the frame and above the ridge line (criterion 15). The horizon glow is still visible. Clouds may be fewer but are never cut into slivers. |
| **Very wide windows (e.g. 3840×1080, 21:9)** | The sun stays in the upper right inside the frame; clouds keep 2:1 forms (not stretched with aspect); rows show no repeat across the extra width; edges stay soft. |
| **Start of a run (0 m) and the camera dolly-in** | The horizon line is valid from the first frame (no one-frame jump of the sky or sun); the gradient, sun and haze are already in place. |
| **Title screen backdrop** | The 3D scene behind the title shows the new sky, sun and haze with no seam or pop when the run starts. Menus and their contrast are unchanged. |
| **Fire nearness transitions** | Moving between calm and fire moods blends smoothly: no flash or step in ridge haze, sky or sun as the fire mood comes and goes. The sun disc fades under the fire/smoke deck as it does today. |
| **Weather smoke veil** | The veil still mutes the sky, sun and far layers as before; the sun doesn't punch through a dense veil. |
| **Low tier, no MSAA** | Soft edges come from shader coverage, not MSAA, so Low is as clean as High (criterion 3). One cloud layer, no god rays, no rim. |
| **Reduced motion** | Cloud drift stops; nothing else in the sky animates. |
| **Reduced flash** | No new pulsing; god-ray and sun brightness are steady. |
| **WebGL context loss / fallback to 2D** | Behaviour unchanged: the automatic 2D fallback still triggers and the 2D scene looks exactly as before. If the context is restored in 3D, the sky, ridges and rows rebuild with the same layout (deterministic). |
| **Seeds with long clearings** | A clearing never exceeds the configured maximum width (criterion 25); the far impostor row and the ridges still fill the view behind it, so the screen never shows an empty band. |
| **Camera pull-back for refuge moments** | The horizon line updates with the framing; the sun and gradient stay above the ridges. |
| **Refuge inset (picture-in-picture)** | Renders with the same sky and transparent ridges in the right order (criterion 26). |

## 6. Out of scope

- **Rebuilding tree models** (conifer branch sprays, aspen leaf clusters, new LODs): **M4.95**. Rim light on near trees ships here only as a lighting term. The aspen leaf-edge coverage may move to M4.95 (criterion 5).
- **Everything else on screen** (ground, grass, fire, smoke, actors, HUD, water, rocks): **M4.96**'s fresh audit. We fix regressions this milestone causes, nothing more.
- **The 2D (Pixi) renderer**: unchanged.
- **New content**: no new species, trees, biomes, times of day, weather or audio.
- **Day/night or moving sun**: the sun is fixed per scene.
- **Typed renderer diagnostics**: M5. E2E reads private fields only where the architecture allows, documented in the spec.

## 7. Open questions

None blocking. Values the design spec must supply: the sun screen position and `SUN_DIR` vector, `ART.SKY_ANCHOR` (`horizonBias`, `fogToHorizon`, band fade), cloud scale and colours, clump scale and maximum clearing width, and the whorl modulation amplitude.
