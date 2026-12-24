# Ember Run — M4.95 Product Spec: Trees up close

Source of truth for *how*: [`architecture.md`](architecture.md). Visual values (card counts and sizes, needle and leaf pattern constants, normal blend ratios, backlight, flutter): `design-spec.md`. This doc owns **what the player sees and how we prove it**.

Roadmap row: [ROADMAP.md, Phase 4](../../ROADMAP.md). Findings **W17** (near conifers) and **W3 reopened** (aspen crowns): [fidelity-audit.md, findings after M4.93](../../fidelity-audit.md#findings-after-m493-owner-2026-12-23). Gate: [README, fidelity gate](../../README.md#fidelity-gate-owner-rule-2026-12-20).

**Presentation only.** `src/sim`, seeds, GOLDEN, rules tables, gameplay, HUD and UI copy are unchanged. The 2D (Pixi) renderer and the far ridge impostors (`ridges.ts`) are untouched.

Verification tags (every criterion has exactly one primary tag):
- **[Unit]** Vitest on the pure tree kit (`treeKit.test.ts` and new tests beside the `flora/` modules), and on shader-string patching.
- **[E2E]** Playwright spec in `e2e/m495-trees.spec.ts`, fixed `?seed=`, driven through `window.__ember`. Written and type-checked locally (`npm run typecheck:e2e`); **runs only in GitHub CI**, never locally. Screenshots are `info.attach` only.
- **[Visual]** `scripts/m495-shots.mjs` after-shots at the baseline seeds and distances (seeds 1, 5 and 7; 35, 60 and 389 m), on High, Medium and Low, at 1×, 2× and phone portrait (390×844), with close crops of the nearest pine, fir and aspen in calm and fire light, reviewed by the art director against the `before-*` shots and the owner's screenshots of 2026-12-23. Screens stay local (gitignored).
- **[Perf]** `scripts/m495-perf.mjs` (new) and `npm run build` size output, reported in the milestone README.

Tier facts this spec relies on (`ART.TIER`, `src/config.ts`):

| Tier | Gameplay row LOD | MSAA | Flutter | Translucency | Shadows | Rim |
| --- | --- | --- | --- | --- | --- | --- |
| High | LOD0 | 4× | on | 2 | shadow map (LOD0 casts) | on |
| Medium | LOD0 | 2× | on | 1 | blob | on |
| Low | **LOD1** | **none** | off | 0 | actors only | off |

---

## 1. Goal

When the player runs past a tree, a close spruce or fir reads as a real conifer with needles and depth, and a close aspen as a light, open crown of leaves on branches, in calm and fire light, at every tier, instead of stacked green cardboard and green balls on a stick.

## 2. User stories

1. As a **player on a Retina laptop at High**, I want the conifers I run past to show drooping, needled branch sprays with dark gaps between whorls, so the forest looks like a real forest, not cardboard cut-outs.
2. As a **player passing an aspen stand**, I want to see small leaves on thin branches, with sky through the crown and light glowing through the leaves, so aspens read as a different, lighter tree than the conifers.
3. As a **player on a phone or a Low-tier machine**, I want the same tree shapes with clean edges and no stutter, so the cheaper tier still looks finished and runs smoothly.
4. As a **player watching the fire take the forest**, I want trees to scorch, ignite, collapse and smoulder exactly as before, and aspens to drop their leaves to a charred skeleton, so the fire's progress stays readable and dramatic.
5. As a **player with reduced motion on**, I want leaves and needles that hold still, so the new detail doesn't add movement I've asked to avoid.
6. As a **player at any distance**, I want trees to change detail as they recede without visibly popping, so the forest feels continuous.
7. As **the owner**, I want to compare the same seed and spot before and after, at 1× and 2×, and see that the near trees no longer read as cardboard or balls, without the game getting slower.
8. As **the M16/M17 asset agent**, I want these trees to be a clear, measured procedural baseline (look, triangle counts, frame time), so the authored pine and aspen have a concrete bar to beat.

## 3. Acceptance criteria

### 3.1 Conifer look (W17)
1. At LOD0, a close pine or fir crown is made of **layered branch sprays**, not solid slabs: each branch shows an upper needle layer that sweeps out and droops, side layers angled down so the spray has thickness when seen from the side-on camera, and a tip that droops past the branch end. **[Visual]**
2. Spray edges are **needle-textured**: up close the outline breaks into individual short needles along a darker twig line, thinning and tapering toward the tip, with no straight polygon edge visible along any spray. **[Visual]**
3. **Depth between whorls:** darker gaps separate whorls, the dark inner core shows between sprays, and the trunk is hidden behind the crown except at the base and in gap pines. **[Visual]**
4. **Light wraps the crown:** the sun side of each crown is lighter and the far side darker as a rounded volume, while individual sprays still separate from one another; no flat, single-value facets read at 1× or 2×. **[Visual]**
5. Pine keeps its **spire** silhouette and fir its **skirt** silhouette (whorl count, branch count, missing branches, spacing and lean still come from `SpruceForm`), so the two species remain distinguishable at gameplay zoom. **[Visual]**
6. Gap pines (1 in 3) still show sky through whorl `GAP_WHORL`. **[Visual]**
7. Conifer sprays **droop**: in every LOD0 spray, the tip card's lowest point lies below the spray's root on the trunk. **[Unit]**

### 3.2 Aspen look (W3 reopened)
8. At LOD0, an aspen crown reads as **loose clusters of small leaves on visible fine branches**: the white S-bent trunk, its 4–6 forks, and 2–3 thin twigs per fork are visible inside the crown. **[Visual]**
9. Each leaf cluster shows **individual rounded, slightly toothed leaves** with per-leaf value and hue variation, so a crown reads as hundreds of leaves. No ico-sphere lobe, ball or blob outline remains. **[Visual]**
10. **Sky through the crown:** clear gaps between clusters let the sky or background show through, at 1× and 2×. **[Visual]**, backed by a **[Unit]** crown-occupancy check (leaf-card coverage of the crown's bounding volume, sampled on a grid, has at least one empty cell between clusters on every LOD0 aspen; threshold set in the test).
11. LOD0 aspen has **fine branches**: part-0 geometry exists above the fork height. **[Unit]**
12. **Backlit leaves** on High and Medium: when the sun is behind the crown relative to the camera, leaves glow warmer and lighter through, and front-lit leaves don't. Low shows no backlight. The old edge rim (`uAspBack`) no longer reads as a halo on leaf cards. **[Visual]**
13. The aspen crown stays **above the fox band**: the lowest crown vertex is above h 0.45 at every LOD (existing test, extended to LOD1 and LOD2). **[Unit]**
14. The old aspen silhouette `discard` (`ed² · noise` erosion) is gone; aspen edges come only from leaf coverage. **[Unit]** (shader string no longer contains the erosion term) and **[Visual]** (no aliased, nibbled outline).

### 3.3 LODs
15. **LOD1** is a lighter version of the same design: conifers have fewer, larger needle cards per branch (upper and tip only) and no branch tube; aspens have fewer, larger clusters on forks without twigs. At Low, where the gameplay row is LOD1, a close tree still reads as needled sprays or leaf clusters, not slabs or blobs. **[Visual]**
16. **LOD2** is a trunk plus 3–4 tiers of crossed cards (needle cards for pine and fir, leaf-cluster cards for aspen), replacing the serrated cones and octahedron blobs. **[Visual]**
17. **No visible pop** on an LOD switch: at the distances where a row moves between LODs, edge character, colour and silhouette match closely enough that the art director can't spot the switch in a slow pan. **[Visual]**
18. **Card counts fall with LOD:** LOD0 has more cards than LOD1, and LOD1 more than LOD2, for every species. **[Unit]**
19. Every geometry has a `card` attribute of 4 floats per vertex; solid parts (trunk, branches, stubs, core, twigs) are kind 0, conifer cards kind 1 and aspen cards kind 2; u and v lie in 0…1; and all 6 vertices of each card quad share kind and seed. **[Unit]**
20. Geometry stays **deterministic and unit-height**: two builds of the same species × LOD are byte-identical, and every geometry spans y 0…1 (within the existing test tolerance). **[Unit]**

### 3.4 Burn stages (no regressions)
21. **Scorch wipe:** a soft, bottom-up wipe to muted brown climbs needle and leaf cards the same way it climbed the old crown, with no banding between whorls or clusters. **[Visual]**
22. **Ignition wipe and glow:** the noise-broken ignition front and glow pockets climb the new crowns; outer tips char first; the front reads as fire on needles and leaves, not an orange slab. **[Visual]**
23. **Collapse:** every card keeps its whorl or cluster `id` and collapse `anchor`, so crowns collapse toward their whorl or cluster bases exactly as today (same timing, same direction). **[Unit]** (every crown-card vertex has part 1 and a valid anchor) and **[Visual]**.
24. **Charred stubs and cooling cracks:** after collapse, conifers show the same charred stubs and the bark-masked crack network, cooling over `CRACK_COOL_S`, with the M4.9 afterglow unchanged. **[Visual]**
25. **Aspen skeleton:** a burning aspen's leaves drop out leaf by leaf as the burn climbs (per-leaf threshold), leaving the white-then-charred trunk, forks and twigs as the skeleton; the fine branches stay (part 0). **[Visual]**
26. **Aspen survivors:** the two survivor clusters (`id ≥ ASPEN_SURVIVOR`) shrivel to small charred clumps on the skeleton instead of vanishing; all other clusters drop away. **[Unit]** (survivor cards exist on LOD0 with id ≥ `ASPEN_SURVIVOR`) and **[Visual]**.
27. Burnt and charred trees still share the **same instanced draw** as live trees (no extra meshes for burnt states). **[Unit]** (stub geometry is part 2 in the same buffer, as today).

### 3.5 Motion and reduced motion
28. **Wind sway** (trunk bend, gusts, High's z-orbit) works as today on every new geometry, with the branch tubes, cards and twigs moving with the crown, not detaching from it. **[Visual]**
29. **Aspen flutter** is per card: leaf tips move and roots hold, phased by card seed, so the crown shimmers rather than moving as one block. Conifer spray tips flutter much less. Both are on at High and Medium and off at Low. **[Visual]**
30. **Reduced motion:** no flutter on any card, no gusts or z-orbit, trees hold a static downwind lean, and collapse is instant, exactly as today. **[E2E]** (High, reduced motion on: the tree shared `uFlutter`, `uGust` and `uSwayZ` uniforms read 0 across rendered frames) and **[Visual]** for the still crown.
31. **Reduced flash:** no new pulsing or flicker; aspen backlight and conifer rim stay steady; ignition and glow behave exactly as before under reduced flash. **[Visual]**

### 3.6 Tiers and edges
32. **High and Medium (MSAA):** the tree material uses alpha-to-coverage, so needle and leaf edges show a soft 1–2 px transition at 1× and 2× (zoom 4× on the close crop), with no hard stair-steps and no dark or light fringe. **[Visual]**
33. **Low (no MSAA) and post off:** the shader hard-tests coverage at 0.5; edges may step on fine needles, but at 1× on the phone-portrait shot no tree reads as broken, noisy or shimmering while the camera moves. **[Visual]**, art director's call.
34. The alpha-to-coverage switch follows the **live render target**: it turns on when the target is multisampled and off when it isn't, including when the tier changes mid-session or post-processing toggles, with no stale state. **[E2E]** (switch High → Low in one session and assert the tree materials' alpha-to-coverage flag and `uA2C` follow, with no WebGL errors).
35. **High shadows:** the shadow map shows needle and leaf shadows (broken, dappled), not solid rectangles or solid cones; LOD0 alone still casts; no new shadow acne or holes on the ground or the fox. **[Visual]**
36. **Rim light** (M4.94) on High and Medium sits on the sun side of near crowns and doesn't read as a halo or outline on card edges; Low has none. **[Visual]**
37. **Fire light:** in fire scenes, near crowns pick up the fire light and in-scatter as before; needles and leaves read under orange light and smoke; the fox, followers, fire front and refuge markers stay as readable as the baseline at the same seeds. **[Visual]**
38. **Contact shadows and fox band:** no spray card drops into the fox band (every LOD0/LOD1 conifer vertex of a card above h 0.06), and contact shadows under near trees are unchanged. **[Unit]** for the band, **[Visual]** for the contact shadow.
39. The scene renders with the new trees and **no WebGL or console errors** on **Low** for a calm run segment with trees on screen, and the tree meshes draw with the expected per-species triangle counts. **[E2E]** (`quality: 'low'`, fixed seed, fast-forward to a calm moment, render real frames; attach a close screenshot.)
40. The same check holds on **High**, and the close screenshot is attached to the CI report for the art director. **[E2E]**

### 3.7 Performance and budgets
41. **Triangle ceilings** (`TRI_BUDGET`) are met, and may be lower, never higher: **[Unit]**

    | Species | LOD0 | LOD1 | LOD2 |
    | --- | --- | --- | --- |
    | pine, fir | ≤ 1,800 | ≤ 600 | ≤ 160 |
    | aspen | ≤ 2,000 | ≤ 600 | ≤ 160 |

42. **One instanced draw per species × LOD**, as today: no new tree meshes, instance caps (`CAP` in `forest.ts`) unchanged, and total draw calls unchanged from the baseline at every tier in calm and fire scenes. **[Perf]** (renderer info, before/after) with **[Unit]**/code review confirming no new meshes.
43. **Frame-time guardrail:** `scripts/m495-perf.mjs` runs a fixed seed and distance in a calm and a fire scene, sustains 10 s, and records mean and p95 frame time, draw calls and triangles from `__ember.info()`, before and after, on **High 1280×720 at 1× and 2×, Medium at 1×, and Low at phone portrait**. For every tier and scene, **after p95 ≤ baseline p95 × 1.15**. If any configuration exceeds this, card counts are cut (LOD0 first) until it passes, and the trade is recorded in `decisions.md`. **[Perf]**
44. Both runs are on the same quiet machine and build mode; if the host is loaded, the numbers are marked unverified (as in M4.5) and rerun before the milestone closes. **[Perf]**
45. **Load time:** building all 9 tree geometries takes **under 30 ms** in total in Node. **[Unit]** (with a generous CI margin set in the test, and the measured local number reported in the README).
46. **Bundle:** growth ≤ 4 KB gzip (generator code, GLSL strings, config). **[Perf]** (`npm run build` before/after).
47. The **README** reports: per-species × LOD triangle counts before and after, draw calls, the full p95/mean table from criterion 43, the load-time number, and bundle delta. **[Perf]**

### 3.8 Architecture and code constraints
48. `treeKit.ts` is split as the architecture lays out: `flora/builder.ts`, `flora/conifer.ts`, `flora/aspen.ts`, with `treeKit.ts` keeping its public exports unchanged (`SPECIES`, `Species`, `Lod`, `TRI_BUDGET`, `TRUNK_W`, `GAP_WHORL`, `ASPEN_SURVIVOR`, `buildTree`, `treeHash`, `pickSpecies`, `spruceR`), and `forest.ts`, `trees.ts`, `backdrop.ts` and `backdropRows.ts` still import only from `./treeKit`. The split lands first, with no behaviour change (existing `treeKit.test.ts` passes untouched before the rebuild). **[Unit]**
49. Shared needle and leaf GLSL (`erNeedleSD`, `erLeafSD`) lives in `render/three/treeCards.ts` and is included by both the colour and shadow-depth materials; coverage uses M4.94's shared `erCoverage`. Shader patching includes the `aCard`/`vCard` declarations and changes the program cache keys. **[Unit]**
50. Cards compute coverage **first** and discard low coverage before bark, scorch and noise work (code review). The patterns are analytic and hash-based, with no fbm loops. **[Unit]** (shader string check for the early-discard ordering) plus code review.
51. New visual constants live in `ART.TREE_CARDS` in `src/config.ts`, with comments citing M4.95; no magic numbers in the generators or GLSL beyond what the existing modules already hold. Code review.
52. `ThreeRenderer.ts` grows by **at most 10 lines** (one `forest.setAlphaToCoverage(…)` call path). Hub-file line counts (`ThreeRenderer.ts`, `loop.ts`, `actors.ts`) are reported before and after. Code review.
53. **Sim unchanged:** no file under `src/sim` changes; GOLDEN in `world.test.ts` passes without re-pinning. **[Unit]** (existing suite) plus diff check.
54. The **2D renderer** and `ridges.ts` are untouched: no diff under the Pixi renderer or in `ridges.ts`, and the existing 2D E2E specs pass in CI. **[E2E]** (existing suite) plus diff check.

### 3.9 Tests
55. `npm run typecheck`, `npm run typecheck:e2e`, the full `npm run test:run` and `npm run build` pass. Any existing test or E2E spec that counts tree triangles or reads tree internals is updated, with the reason given in the QA report (stale by design, citing this milestone). **[Unit]**
56. `qa-report.md` maps every criterion above to its test or review, and states whether CI has verified the E2E ones. **[Unit]** (document check by code review).

### 3.10 Exit test, gate and docs
57. **Owner exit test:** on the owner's report spots (seeds 1, 5 and 7 at 35, 60 and 389 m), before and after on High at desktop size (1280×720 at 2×), **a close spruce or fir reads as a real conifer with needles and depth, and a close aspen as a light, open crown of leaves on branches**, in calm and fire light. **[Visual]**
58. **Art-director pass** on the close crops of pine, fir and aspen at High, Medium and Low, at **1× and 2×**, plus phone portrait, in calm and fire light and across every burn stage (scorch, ignition, collapse, stubs, cooling cracks, aspen skeleton and survivors). The verdict is pass, or fail with specific fixes that are fixed in this milestone. "Still weak" may not contain cardboard slabs, ball-shaped crowns, solid-rectangle shadows, visible LOD pops or broken burn stages. **[Visual]**
59. The milestone README (exit-test result, perf table, triangle and bundle numbers, still weak), `decisions.md` (any card-count trade from criterion 43, any spec deviation), the architecture log and the `docs/design/tech.md` review are done per the README definition of done. The fidelity audit marks W17 and W3 resolved or records what remains, and notes that the M16 (A4) and M17 (A5) authored trees must beat this baseline. Doc review.

## 4. Content spec

- **No new on-screen strings.** No HUD, menu, settings, toast, announcement or ARIA text changes. `copy.ts` is not touched. There is no Copywriter deliverable beyond confirming this.
- No new settings or toggles: the change rides the existing quality tiers and the existing reduced-motion and reduced-flash flags.
- Doc copy only: the milestone README, `decisions.md`, `qa-report.md` and the fidelity-audit status, in the project's plain-English style.

## 5. Edge cases

| Case | Expected behaviour |
| --- | --- |
| **Phone portrait, Low (390×844)** | Gameplay row on LOD1, no MSAA: bolder cards with 0.5 hard-tested edges. Crowns still read as sprays and leaf clusters; no shimmer while running. A near crown covering a third of the screen stays within the frame-time guardrail (criterion 43). |
| **2× and higher device pixel ratio** | Edges stay 1–2 device px soft on High and Medium (coverage is resolution-aware); needles don't turn into noise or sparkle. |
| **Tier change or post toggled mid-session** | Alpha-to-coverage and `uA2C` follow the live target immediately (criterion 34); no frame of solid rectangles or fully cut-out crowns. |
| **WebGL context loss / restore** | Restored 3D rebuilds the same geometry (deterministic) with the correct alpha-to-coverage state. Fallback to 2D behaves as before. |
| **Tree burning while the camera is close** | Scorch, ignition, glow, collapse and stubs play on the new crowns with the old timing; aspen leaves drop leaf by leaf; survivors shrivel. No card is left floating after collapse. |
| **Burnt tree at LOD1 or LOD2** | Collapses and chars like LOD0 (same anchors); LOD2 crossed cards burn out without leaving bright rectangles. |
| **Gap pine** | Sky shows through `GAP_WHORL` at every LOD that has it today. |
| **Reduced motion** | No flutter, gusts or z-orbit; static lean; instant collapse (criterion 30). |
| **Reduced flash** | No new flicker; backlight and rim steady (criterion 31). |
| **Strong backlight (sun behind an aspen)** | Leaves glow, but never clip to white or bloom into a blob; the crown still shows its gaps. |
| **Fire light behind a crown** | Needle and leaf edges don't halo; the fox in front stays readable against it. |
| **Shadow map on High** | Card shadows are dappled; no acne stripes on ground or trunks; no shadow holes under the fox. |
| **Title screen backdrop** | The same new trees appear behind the title with no pop when the run starts. |
| **Refuge inset (picture-in-picture)** | Trees in the inset render with the same cards and correct edges for the inset's target (no alpha-to-coverage mismatch). |
| **Backdrop rows B1–B3** | Use the new LOD1/LOD2 automatically via `buildTree`; row placement and density are unchanged. |
| **Perf guardrail missed** | Card counts drop (LOD0 first) until p95 is within +15%; the trade is recorded in `decisions.md`. The look is then re-reviewed, not assumed. |

## 6. Out of scope

- **Authored GLB trees:** the authored pine (**M16**, A4) and aspen (**M17**, A5). This milestone builds the procedural baselines they must beat.
- **Far ridge impostors** (`ridges.ts`): passed in M4.94; untouched.
- **Backdrop row placement, density and clumping** (`backdropRows.ts`): M4.94; only the tree geometry those rows draw changes.
- **The 2D (Pixi) renderer**: unchanged.
- **The sim**: no change to tree positions, heights, species choice, fuel, fire spread, GOLDEN or seeds.
- **New species, foreground trunks (`fgTrunk.ts`), grass, shrubs, ground, fire, smoke, actors, water, HUD**: M4.96's fresh audit. We fix regressions this milestone causes, nothing more.
- **Textures or image assets:** needles and leaves are procedural GLSL; no texture files are added.
- **Blended (sorted) transparency for foliage:** not possible with instancing; edges use alpha-to-coverage or alpha test only.
- **Raising draw calls or instance caps**, and new hard per-biome budgets (M12, `tech.md`).
- **Typed renderer diagnostics**: M5. E2E reads private fields only where the architecture allows, documented in the spec.

## 7. Open questions

None blocking. Assumptions made (override in the design spec or `decisions.md` if wrong):

- **E2E spec name:** `e2e/m495-trees.spec.ts`.
- **Bundle ceiling:** ≤ 4 KB gzip, the top of the architecture's 2–4 kB estimate.
- **Perf baseline:** the guardrail compares against the baseline captured by `scripts/m495-perf.mjs` on the same machine before any change, not against the M4.5 20 ms budget; the absolute High p95 is still reported.
- **Low-tier edges:** some stepping on fine needles at Low is accepted; the art director's verdict at 1× on phone portrait decides (criterion 33).
- **Reduced motion:** keeps today's behaviour (static lean, instant collapse, no flutter), applied to cards.
- **Fox band for sprays:** h 0.06 at the lowest whorl tip, from the architecture's risk list.

Values the design spec must supply: card counts and sizes per LOD, the needle and leaf pattern constants, the normal blend ratios (crown vs card face; cluster vs crown vs face for aspen), backlight colour and strength for High and Medium, flutter amplitudes for aspen and conifer, and the leaf burn-out threshold curve.
