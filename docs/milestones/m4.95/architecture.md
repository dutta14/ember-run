# M4.95 Trees up close: architecture

Roadmap row: [ROADMAP.md, Phase 4](../../ROADMAP.md). Audit findings: [fidelity-audit.md](../../fidelity-audit.md#findings-after-m493-owner-2026-12-23), **W17** (near conifers) and **W3 reopened** (aspen crowns). The owner's screenshots of 2026-12-23 show a close spruce as stacked green cardboard and an aspen as green balls on a stick.

This is presentation only:
- `src/sim` isn't touched, and GOLDEN, seeds and rules stay the same.
- The 2D (Pixi) renderer is out of scope.
- The far ridge impostors (`ridges.ts`) are out of scope; M4.94 made them pass.

## Baseline (before)

| # | What the screenshots show | Root cause in code |
| --- | --- | --- |
| 1 | A close spruce or fir reads as stacked cardboard: flat green slabs, no needles, no depth between whorls | `treeKit.ts` `lobe()`: each branch is 6 triangles (4 at LOD1), a solid "upper surface + belly" wedge. The crown is about 12 whorls of 4–6 of these around a dark core cone, about 620 triangles in all. There is no texture or alpha anywhere on a tree, so every edge is a polygon edge and every surface is one smooth colour ramp |
| 2 | Conifer light is flat: each slab is one value | `crownNormal` bends normals out from the axis, but each slab is so large that the ramp reads as faceted planes. Nothing breaks the light up inside a branch |
| 3 | An aspen crown is 5–8 lumpy green balls on a stick | `aspen()` / `aspenClump()`: each leaf mass is an ico(1) sphere (80 triangles) with value noise. The shader erodes the silhouette with a `discard` on `ed² · noise` (aliased; M4.94 deferred it here). No leaves, no fine branches, no sky through the crown |
| 4 | The mid and far LODs are separate, simpler designs (serrated cones, octahedron blobs) | `spruce()` LOD2 and `aspen()` LOD2. They pop on the LOD switch and won't match the new near look |

Capture the baseline before any change with `scripts/m495-shots.mjs` (new, see Test strategy). Use seeds 1, 5 and 7 at 35, 60 and 389 m, on High, Medium and Low, at 1× and 2×, plus the phone portrait size. Shoot close crops of the nearest pine, fir and aspen in calm and fire light.

## Design of the change

### 1. Card geometry in the tree kit

Trees stay unit-height, non-indexed and pure (no three.js objects), built once per species × LOD and cached, so triangle budgets and determinism remain unit-testable.

- Add a per-vertex **`card`** attribute (vec4) to `TreeGeometryData`, uploaded as `aCard`:
  - `u`, `v`: card-local coordinates, 0…1. `v` runs from the card's root (0) to its tip (1).
  - `kind`: 0 solid (trunk, branches, stubs, core), 1 needle spray, 2 leaf cluster.
  - `seed`: 0…1, per card, for pattern and flutter variety.

  Solid geometry writes `(0, 0, 0, 0)`.
- `Builder` gains `card(p0, p1, p2, p3, attrs, uv, kind, seed, normalOut)`. This is one quad (2 triangles) with card coordinates. It honours `vn` (smooth crown normals) like `tri()`. Existing `tri`/`quad` callers write kind 0.
- Keep `aPart` (part, h, rimK, id) and `aAnchor` meaning exactly as today. Every card carries its whorl/clump `id` and collapse `anchor`, so scorch, ignition wipe, collapse, the gap whorl and survivors keep working unchanged.

### 2. Conifers (pine = spire form, fir = skirt form)

- **LOD0:**
  - Keep the trunk, the dark inner core cone (interior darkness, hides the trunk), the leader and the charred stubs.
  - Replace each `lobe()` with a **branch spray**:
    - A thin branch axis following the existing droop curve, `along()` with sag ∝ d^1.6, built as a 3-sided tube with part 1, so it collapses with the crown. LOD0 only.
    - A layered set of needle cards along the axis: a broad upper card that sweeps out and droops, two side cards angled down like a shallow tent (so the spray has thickness from the side-on camera), and a smaller tip card that droops past the end.
    - Cards overlap along the branch, so the spray reads as layers with gaps between whorls.
  - Whorl count, branches per whorl, missing branches, spacing bias and lean stay driven by `SpruceForm`, so pine and fir keep their M3.5 silhouettes.
  - The designer sets the card counts and sizes inside the triangle budget below.
- **LOD1:** the same spray design with fewer, larger cards per branch (upper and tip only), fewer whorls (the existing `w1 + 2`) and no branch axis tube.
- **LOD2:** a trunk plus 3–4 tiers of **crossed** needle cards (about 3 cards in a star per tier, drooping outward), using the same needle texture. This replaces the serrated cones, so far trees keep the same edge character and the LOD switch doesn't pop.
- **Normals:** card normals blend the smooth crown normal (`crownNormal`) with a little of the card's own face normal, so light wraps the crown while sprays still separate. The designer sets the ratio.

### 3. Aspens

- **LOD0:**
  - Keep the white trunk with its S-bend and the 4–6 forks.
  - Add **second-order fine branches**: 2–3 twigs per fork, 3-sided tubes, part 0, so they stay as the burnt skeleton.
  - Leaf **clusters** at twig ends, and a few along the forks, replace the ico(1) lobes. Each cluster is 5–9 small **leaf cards** facing jittered directions around the cluster centre. Each card's texture holds several (3–6) round-toothed aspen leaves, so a crown reads as hundreds of leaves without hundreds of cards.
  - Clusters are loose, with clear sky between them and fine branches visible inside the crown.
  - The two **survivor** clusters (`id ≥ ASPEN_SURVIVOR`) still shrivel to charred clumps on collapse. All others drop away.
- **LOD1:** fewer, larger clusters with fewer cards each; fork tubes and no twigs.
- **LOD2:** a 3-sided trunk plus 3–4 crossed leaf-cluster cards.
- **Normals:** each leaf card's normal blends the cluster-out normal, the crown-out normal and its face normal, so each cluster reads as a rounded volume.

### 4. Shading: procedural needle and leaf alpha

A new module, `render/three/treeCards.ts`, holds the shared GLSL. It's included by the colour material and the shadow-depth material.

- `float erNeedleSD(vec2 uv, float seed)`: signed distance (positive inside) of a needle spray in card space.
  - A central twig along `v`, with rows of short needles angled forward off both sides.
  - Needle density thins and the outline tapers toward the tip, and the edge is ragged.
  - It must be **cheap**: analytic, hash-based, with no fbm loops, because cards overdraw.
- `float erLeafSD(vec2 uv, float seed, out float leafId)`: signed distance of several rounded, slightly toothed leaves on short petioles in card space, plus a per-leaf id for value and hue variation.
- Coverage uses M4.94's `erCoverage(sd)` (`materials.ts`, `COVERAGE_GLSL`), so edges are resolution-aware.
- **Colour pass (`treeMaterial.ts`):**
  - Cards (`vCard.z > 0.5`) compute coverage **first** and `discard` when it's below about 0.02, before the bark, scorch and noise work.
  - The rest of the crown shading (inner→base→tip ramp, sunlit, scorch wipe, ignition, glow, rim, translucency) runs unchanged. It gains needle and leaf detail: per-needle and per-leaf value jitter, and a darker twig line.
  - The output alpha is the coverage.
  - Aspen's old silhouette `discard` (the `ed² · noise` erosion) is removed. Burning leaves drop out via a per-leaf threshold on `max(burn·below, collapse)`, with survivors excepted.
- **Edges by tier:** this follows M4.94 decision #1, now applied to opaque instanced foliage.
  - The tree material sets `alphaToCoverage` when the active render target is multisampled (High 4×, Medium 2×).
  - Without MSAA (Low, or when post is off), alpha-to-coverage does nothing, so the shader hard-tests coverage at 0.5 instead.
  - The switch is one uniform, `uA2C`, plus the material flag, set when the tier or post state changes. Sorting isn't possible with instancing, so blended transparency is not an option.
- **Aspen backlight:** the current `uAspBack` edge rim is meant for solid lobes. On leaf cards, light through a leaf is a view–sun term (sun behind the leaf relative to the camera) times the leaf's thinness. This applies on High and Medium only, with values from the designer.
- **Flutter:**
  - Aspen leaf cards move in the vertex shader by an amount ∝ `vCard.y` (tip moves, root holds), phased by `vCard.w`. Today's per-lobe flutter becomes per-card.
  - Conifer spray tips get a much smaller flutter on the same term.
  - Both obey `uFlutter` (tier) and reduced motion (`uTime` frozen, as today).
- **Shadows:** `treeDepthMaterial` includes `treeCards.ts` and discards below 0.5 coverage, so High's shadow map shows needle and leaf shadows, not solid rectangles. The `aCard` attribute must reach the depth program.
- **Rim light** (M4.94 `RIM_BODY`) applies to cards unchanged (part 1). The designer checks it doesn't read as a halo on lit card edges.

### 5. Draws, budgets and instancing

- **One instanced draw per species × LOD**, as today (`forest.ts`, 9 meshes, 8 in practice). No new meshes; caps unchanged.
- **Triangle ceilings** (`TRI_BUDGET`; the designer may go lower, never higher without the measurement below):

  | Species | LOD0 | LOD1 | LOD2 |
  | --- | --- | --- | --- |
  | pine, fir | 1,800 | 600 | 160 |
  | aspen | 2,000 | 600 | 160 |

- **Frame time is the real budget.** Cards cost overdraw, not triangles.
  - Measure before and after with a new `scripts/m495-perf.mjs`. It runs a fixed seed and distance in a calm and a fire scene, sustains 10 s, and records the mean and p95 frame time, draw calls and triangles from `__ember.info()`, on High at 1280×720 1× and 2×, Medium 1×, and Low at phone portrait.
  - Report the numbers in the README.
  - If p95 frame time on any tier rises more than **15%** over the baseline, cut card counts (LOD0 first) before handing to QA, and record the trade in `decisions.md`.
  - No hard budget exists until M12 (`tech.md`); this is the milestone's guardrail.
- **Bundle:** geometry is generated at load, so bundle cost is code only. Expect about 2–4 kB gzip. Load-time geometry building must stay under 30 ms in total (measure it in Node).

### 6. Module layout

`treeKit.ts` (654 lines) can't take two rebuilt species. Split it by reason to change:

| File | Owns |
| --- | --- |
| `render/three/flora/builder.ts` | `Builder` (tri, quad, card), `ring`, `tube`, `cone`, `at`, the `TreeGeometryData` and `VAttr` types |
| `render/three/flora/conifer.ts` | `SpruceForm`, `SPIRE`, `SKIRT`, `spruceR`, the spray, and LOD0/1/2 for pine and fir |
| `render/three/flora/aspen.ts` | Aspen trunk, forks, twigs, leaf clusters, survivors, and LOD0/1/2 |
| `render/three/treeKit.ts` | The public face, unchanged exports: `SPECIES`, `Species`, `Lod`, `TRI_BUDGET`, `TRUNK_W`, `GAP_WHORL`, `ASPEN_SURVIVOR`, `buildTree` (+cache), `treeHash`, `pickSpecies`, `spruceR` |
| `render/three/treeCards.ts` | `CARD_GLSL`: `erNeedleSD`, `erLeafSD` |
| `render/three/treeMaterial.ts` | `aCard`/`vCard`, the coverage-first card path, aspen leaf burn-out and backlight, flutter per card, `uA2C`, depth-material alpha test |
| `render/three/forest.ts` | Upload `aCard`; `setAlphaToCoverage(on)` on the tree materials |
| `render/three/ThreeRenderer.ts` | One call to `forest.setAlphaToCoverage(…)` where tier/post samples change. At most +10 lines |
| `src/config.ts` | `ART.TREE_CARDS` (needle and leaf pattern constants, card size ranges, backlight, flutter), with comments citing M4.95 |
| `scripts/m495-shots.mjs` | Before/after shots and close crops |
| `scripts/m495-perf.mjs` | Frame-time probe |

Nothing imports the old private helpers outside `treeKit.ts`, so the split is safe. `forest.ts`, `trees.ts`, `backdrop.ts` and `backdropRows.ts` keep importing from `./treeKit`.

## Risks

- **Overdraw on phones.** Near crowns can cover a third of a phone screen.
  - Mitigations: coverage-first early discard, a cheap analytic pattern, and Low on LOD1 for the gameplay row (fewer, larger cards).
  - Measure on the phone-portrait Low shot.
- **Low-tier aliasing.** Without MSAA the 0.5 hard test aliases. LOD1 cards use bolder shapes (fewer thin needles), so the stair-steps are on larger features. The designer judges Low at 1×.
- **Shadow acne or holes** from alpha-tested cards in the shadow map (High). Keep `castShadow` on LOD0 only, as today.
- **Burn look regressions.** The burn stages are the most-tested visual in the game (M3.5 §B.7, M4.5 W3/W4/W9, F2). Cards keep `aPart`/`aAnchor`, so the vertex collapse is unchanged. The designer re-checks ignition wipe, glow pockets, collapse, stubs, aspen skeleton and survivors.
- **Contact shadows and the fox band.** The aspen crown must stay above h 0.45 (existing test). Spray cards must not drop into the fox band (h < 0.06 at the lowest whorl tip).
- **E2E that reads tree internals.** `npm run typecheck:e2e` catches renamed fields. If a spec counts triangles, update it and say why.

## Test strategy

- **Unit (Vitest):**
  - Update `treeKit.test.ts`: budgets, LOD ordering, determinism, unit height, parts, trunk coverage, aspen above the fox band.
  - Add tests for the card attribute:
    - every vertex has 4 card floats
    - solid parts are kind 0
    - cards are kind 1 (conifer) or 2 (aspen)
    - u and v lie in 0…1
    - each card quad's 6 vertices share kind and seed
    - LOD0 has more cards than LOD1, and LOD1 more than LOD2
  - Add tests for the design:
    - aspen LOD0 has fine branches (part 0 above the forks) and its leaf cards cluster with gaps (a crown-occupancy check)
    - conifer sprays droop (tip below root)
    - no spray card enters the fox band
  - Add a load-time test: building all 9 geometries takes under 30 ms in Node, with a generous margin for CI.
  - The GLSL patterns aren't unit-tested. Test that the shader strings compile-patch: the program cache keys and the `aCard`/`vCard` declarations are present.
- **E2E (CI only; typecheck locally):** one spec on High and one on Low. Each opens a fixed seed, advances to a calm moment with trees on screen, asserts no WebGL errors and that the tree meshes draw with the expected per-species triangle counts from the renderer info, and attaches screenshots.
- **Visual:** `scripts/m495-shots.mjs` after shots at the baseline seeds and distances, on all tiers, at 1×, 2× and phone. The art director reviews them against the baseline and the owner's screenshots, in calm and fire light, including every burn stage.
