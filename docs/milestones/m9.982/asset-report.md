# M9.982 asset report: refuge-rock-pile and refuge-rock-knoll

Asset agent, branch `asset/a3-refuge-rock` (local only; contract 2 merged from `game/m9.982` at 4b64df8).

## Method

One deterministic headless Blender script, `assets/src/refuge-rock/build.py` (seed 9820 plus the `PARAMS` block), builds both formations and all three tiers:

```
Blender -b --factory-startup --python assets/src/refuge-rock/build.py -- --formation all --seed 9820
```

1. **Sculpt high.** Each stone is a subdivided icosphere. Its shape comes from four things:
   - a jittered coarse polyhedron ("facets", which give the crisp planes);
   - cut planes;
   - layered noise displacement;
   - chips and crack grooves.

   Cores are assembled from named stones: pile T, R, L plus fill; knoll leaning blocks LC and RC, a heavy head, a turf crown and base boulders. Each core has a tunnel interior at least 2.4 m deep. Contract-2 limits are applied in-sculpt:
   - the front is no more than 0.24 m ahead of the socket line;
   - depth is no more than 8.1 m behind it.
2. **Cull.** A 4-direction ray-cast inside test removes buried faces. They are used neither for the bake nor for the low.
3. **Low.** Decimate each piece to its share of the tier budget, then join all pieces into one atlas and smart-project it at 66°.
4. **Bake** from high to low, with cage 0.4 m and ray 1.2 m:
   - tangent-space normal map;
   - ray-traced AO;
   - a procedural base colour (granite tone, grain, lichen, moss on upward faces, crevice and interior darkening) baked as emission. It contains no directional light.

   The normal map is clamped to z ≥ 0.5. Medium and Low maps are box-filtered from the High bake with numpy.
5. **Export.** One `.glb` per tier, with one material `rock` and two images (base colour JPEG q88, normal PNG). A post-process gives the duplicated `socket_mouth_l` / `socket_mouth_r` names under each core.

Preview renders come from `assets/src/refuge-rock/preview.py`. It uses the game camera framing and `max_bounces = 0`, in neutral light and in an orange fire side light.

## Pieces and triangles (from the GLBs)

| Part | High | Medium | Low |
| --- | ---: | ---: | ---: |
| pile `core_low` | 999 | 600 | 300 |
| pile `core_tall` | 1,250 | 750 | 372 |
| pile `trail_l` | 729 | 437 | 218 |
| pile `trail_m` | 579 | 347 | 174 |
| pile `trail_s` (repeats) | 429 | 258 | 129 |
| **pile file** | **3,986** | **2,392** | **1,193** |
| knoll `core_low` | 1,000 | 598 | 298 |
| knoll `core_tall` | 1,250 | 748 | 373 |
| knoll `shoulder_l` | 419 | 252 | 126 |
| knoll `shoulder_r` | 559 | 335 | 168 |
| knoll `cap_l` | 370 | 221 | 111 |
| knoll `cap_r` | 369 | 221 | 110 |
| **knoll file** | **3,967** | **2,375** | **1,186** |

Every file fits the per-file budget (4,000 / 2,400 / 1,200). The split is about core 40% (one core: 1,250 of about 3,100 assembled) and wings 60%.

**Assembled** example at High, for a 25 m span:
- Pile: core_tall plus both sides' trails, 1,250 + 2 × (729 + 579) + 3 × 429 ≈ 5,150.
- Knoll: core_tall + 559 + 419 + 370 + 369 = 2,967.

The assembled pile can therefore exceed 4,000 when `trail_s` repeats. That is the game lane's call (see Requests).

## Shape facts (layout-*.json)

| | Pile | Knoll |
| --- | --- | --- |
| `core_low` / `core_tall` height | 5.72 / 7.47 m (0.77) | 6.83 / 8.78 m (0.78) |
| Front ahead of the socket line | ≤ 0.23 m | ≤ 0.21 m |
| Depth behind the socket line | 6.53 / 7.10 m | 8.10 / 8.11 m |

- Sockets: y = 0, exactly 4.00 m apart, `_l` at the lower x.
- Wings run up to 0.49 m ahead of their face line. The knoll's `shoulder_r` is 9.0 m deep.

## Textures, size, GPU memory

| Tier | Maps per formation | GPU memory, RGBA8 + mips, per formation | Pile file | Knoll file | Byte cap |
| --- | --- | ---: | ---: | ---: | ---: |
| High | 1024² base + 1024² normal | ≈ 11.2 MB | 1,499,912 B | 1,586,952 B | 2,528,925 |
| Medium | 512² × 2 | ≈ 2.8 MB | 521,272 B | 597,432 B | 783,352 |
| Low | 256² × 2 | ≈ 0.7 MB | 194,508 B | 225,012 B | 260,604 |

## Build time and determinism

- Build time on this Mac (Blender 5.3.1, Cycles CPU bake): `--formation all` takes 1 min 53 s – 1 min 58 s (pile about 50 s, knoll about 68 s).
- Determinism: two full builds with seed 9820 into separate directories produced **byte-identical** files for all six. The sha256s are:

| File | sha256 |
| --- | --- |
| pile/high | aa3b4f66e4b22df01c65485d0f96bf2bae4859226d4cf2d83ad7ed6a09911ce0 |
| pile/medium | 9e218c2ba21245a8766b6855aaddf90f5ca7081f908b95820dbe0eab210adbff |
| pile/low | 9c78489e8152feee2f3488d9474abeb855915d6b3020c060b78de66821bba1d6 |
| knoll/high | 01448abc8b1a1e51c27fd94b710ced98b29b8bb609077ab856c3a14595c571bd |
| knoll/medium | 1592a33e27f6d350846e4bee48a049d83a15f28f9e571d72159d62f6408a41f5 |
| knoll/low | 2bbce8181ba9250bdbaf7af7d2c2b17c838b5cb82ef4f7afdcc3e0b0fd1e3531 |

## Licence

- `origin: authored`, MIT, author "Ember Run (assets/src/refuge-rock/build.py)".
- Tool: Blender 5.3.1, headless with `--factory-startup`. The generator command and seed are recorded in the manifests.
- Style references: the owner's mockups `scripts/out/m998-side-by-side/formations/A-boulder-pile.png` and `D-cave-hillside.png`. They were generated in this project and are used as reference only, with no pixels used. They are recorded as `inputs` in both manifests.

## Validation

- `assets:check`, with `assets/src/` excluded: **64 entries, 24 files, contract v2, OK**.
  - The unfiltered `npm run assets:check` fails only because `scripts/assets/validate.ts` requires every file under `assets/` to be a `.glb`. AGENTS.md puts generator scripts in `assets/src/<id>/`. This is a tool fix for the game lane.
- Vitest (`src/content src/render/three scripts`): 646 pass, 1 fail. `src/content/manifest.test.ts` pins the list of shipped ids and needs the two new ids.

## Design-spec §6.4 checklist (self-assessed, preview renders only)

Measurements are from the Blender previews (High, game framing, no bounce light), not from in-game frames. The art director's in-game measurements supersede them.

| # | Item | Self-assessment | Evidence |
| --- | --- | --- | --- |
| 1 | Silhouette | **Partial pass.** Stepped and off-centre, not a dome. The pile is rounder than the mockup's crisp facets. | `*-assembled-high-neutral.png` |
| 2 | Massing | **Partial pass.** Pile: T leans on R with L lower. Knoll: frame of leaning blocks under a heavy head, turf on top. The ratios were not measured in game. | Same |
| 3 | Opening | **Pass (previews).** At trail level, no step. Asymmetric: the pile gap is a wedge, the knoll opening flattened and pointed. 4.0 m at the sockets. No sky through at 0° yaw; ±35° not yet checked in game. | `*-core_tall-high-neutral.png` |
| 4 | Scale | **Pass.** Tops 7.47 m (pile) and 8.78 m (knoll); ≤ 9 m. | layout-*.json |
| 5 | Surface | **Partial.** Reads as granite, not putty. The lit-face CV measured 0.29–0.36 in neutral light, above the 0.10–0.25 window. UV density varies about 5×, but no seam is visible at preview size. | Renders, CV script |
| 6 | Moss and turf | **Partial.** Moss only on upward faces and soft. On the pile it concentrates on T's top. The knoll turf is a slab with planar sides, less soft than the mockup. | Renders |
| 7 | Seams | **Untested in game.** No black texels after the cull fix. Wings descend outward. | `knoll-pieces-high-neutral.png` |
| 8 | Flip and scale | **Untested.** Mirrored wings flip normal-map handedness; the game should check that they still read raised. | — |
| 9 | Interior | **Pass (previews).** Face to mouth: pile 117 : 1 neutral and 19 : 1 orange; knoll 42 : 1 and 22 : 1. Follower fade is not measurable here. | Luminance script |
| 10 | Calm | **Untested in game.** The mouth is the darkest region in the previews. | — |
| 11 | Fire | **Weak (preview light).** The preview's orange light is saturated, with a hotspot on the ground. This is not the game's fire rig; judge it in game. | `*-orange.png` |
| 12 | Distance | **Untested in game.** | — |
| 13 | Low and phone | **Likely pass.** Low keeps the same parts and silhouette: per-piece decimation from the same sculpt, and the same sockets. | GLBs |
| 14 | Next to the mockup | **Partial.** Same place, same kind of rock. The pile is taller and smoother than mockup A; the knoll's crown is smoother than D. | Side-by-side previews |
| 15 | Contract | **Pass,** with the `assets/src` exclusion noted. Parts and sockets in every tier; budgets reported above. | `assets:check` run |

## Still weak

- The pile is smoother and rounder than the mockup's low-poly facets. More facet weight, or fewer noise octaves, is the next lever.
- Moss concentrates on T's top. It needs more patches on the R and L shoulders.
- The knoll turf is a flat-sided slab. The mockup shows a soft hill with more exposed rock blocks along the crown.
- Lit-face CV is about 0.3, above the window. Grain contrast should drop about 20%.
- Base-colour mean is about (77, 77, 66) sRGB, under the #7a776f target. It may read right under game exposure; to check in game.
- The UV atlas has many small islands, with texel density varying about 5× (back faces lowest).
- The preview orange light is untuned.
- The pile follows the spec's 8 m `core_tall`, which looks taller than mockup A.

## Requests to the game lane

1. `scripts/assets/repo.ts` / `validate.ts`: exclude `assets/src/**` from the ".glb only" rule. AGENTS.md mandates generator sources there.
2. `src/content/manifest.test.ts:30`: add `refuge-rock-knoll` and `refuge-rock-pile` to the pinned ids.
3. Socket names are duplicated across the two cores. three.js renames duplicates `socket_mouth_l_1` and so on, so find sockets through each core's children.
4. The face line is the socket z (also in `layout-*.json`). Piece origins are at the foot, at the bbox bottom centre.
5. Mirrored wings: check that the normal map still reads raised (handedness flips under negative scale).
6. Assembled budget vs file budget: the pile with repeated `trail_s` can exceed 4,000 assembled; set the assembled cap from the numbers above.
7. Wings can sit up to 0.49 m ahead of their face line, and the knoll's `shoulder_r` is 9.0 m deep. Neither is limited by contract 2 today.

## Round 2 (art director review, round 1)

The interface is unchanged: the same nodes, sockets, the one `rock` material with two images at 1024 / 512 / 256 px, and the same budgets. The manifests need no edits. Generator: `build.py --formation all --seed 9820`.

### Changes

**Pile (kept; tightened)**
- **Facets:** each boulder is now built by `facet_hull`, a convex hull of radially biased points (`uniform(1 − 0.3r, 1 + 1.3r)`). That gives broad flat facets with sharp-ish edges, and the edges are baked into the normal map (high source marked sharp at 9°).
- **Grain:**
  - lichen mix 0.65 → 0.5;
  - AO term `0.62 + 0.38·ao` → `0.7 + 0.3·ao`.
  - Lit-face CV is now **0.242** (round 1 was above 0.25). Over 1.5 m crops of the brightest quartile the CV is 0.14 / 0.17 / 0.21 (p10 / p25 / p50).
- **Moss:**
  - the upward threshold drops from 0.37 to 0.33 and the normal smoothstep is widened to (0.40, 0.75);
  - moss now sits on the tops of T, R, L and the trail boulders: 17% of all texels, about 30% of the upward-facing area.
- **See-through:** I added a wedge stone `W` in the L–T contact and flared the tunnel (0.4). There's no background through the pile at 0° (crop checked).
- **Texel density:**
  - UV margin 10 → 4 px; back faces scaled 0.35 (was 0.5) with a wider back threshold (`n.y < −0.5`);
  - front-face density went from about 22 to **about 30 texels/m** (High).

**Knoll (reworked against mockup D)**
- **Dome:**
  - The crest is Hermite segments peaking at 1.0 H over the cave (x = 0.8 m). It falls to 0.60 H at the core's ends, with crest slopes of about 23° (left) and 28° (right).
  - The shoulders carry it to the ground:
    - `shoulder_r`: about 24° average to 0.30 H, then rolls off under the cap;
    - `shoulder_l`: about 26° to a 0.40 H terrace, hidden behind `cap_l`.
  - There are no vertical turf faces in the assembled rock.
  - **Deviation:** the design spec's core/shoulder junction is 0.80–0.90 H; I lowered it to 0.60 H to meet the ≤ 30° dome request.
- **Turf drape:**
  - over the rock frame, the turf front is a ragged lip (z −0.8 ± 0.35 fbm, about 0.15 m below the rock tops);
  - at the open ends it comes down to a toe at the ground;
  - rock shows only at the frame and in three half-buried outcrops on the shoulders.
- **Frame:**
  - seven leaning faceted blocks (L1, L2, LO, R1, R2, RO, HB) under one heavy head `HA`;
  - hidden backing blocks (BK, BKL, BKR, BKT, BKa, BKb) sit wholly behind the tunnel, so nothing shows through;
  - the mouth is a flattened pointed arch: apex/H 0.55 (`core_tall`) and about 0.57 (`core_low`, `low_yscale` 0.8).
- **Base boulders:** the caps are `boulder_cluster` groups of mixed sizes, partly sunk, not in a row; small boulders also cluster at the frame's feet.
- **Turf colour:**
  - the turf is in the #5e6533 range, with large soft patches (patch noise scale 0.3 → 0.17);
  - moss threshold 0.5 → 0.4;
  - the turf toe is exempt from foot darkening and contact AO.

### Triangles per part (from the GLBs)

| Pile | High | Medium | Low |
|---|---:|---:|---:|
| core_low | 999 | 599 | 300 |
| core_tall | 1,249 | 749 | 374 |
| trail_l | 729 | 437 | 218 |
| trail_m | 579 | 347 | 174 |
| trail_s | 430 | 258 | 128 |
| **file** | **3,986** | **2,390** | **1,194** |

| Knoll | High | Medium | Low |
|---|---:|---:|---:|
| core_low | 1,000 | 600 | 300 |
| core_tall | 1,250 | 750 | 374 |
| shoulder_l | 419 | 251 | 126 |
| shoulder_r | 560 | 336 | 168 |
| cap_l | 370 | 221 | 110 |
| cap_r | 369 | 221 | 111 |
| **file** | **3,968** | **2,379** | **1,189** |

### Files, build time, determinism

| File | Bytes | sha256 (prefix) |
|---|---:|---|
| pile/high.glb | 2,093,976 | 57f28eefc95f38ce |
| pile/medium.glb | 660,216 | 4252618a152e60af |
| pile/low.glb | 223,772 | 72f814fcdc952c4d |
| knoll/high.glb | 2,266,268 | b323a0ec3d1dfcef |
| knoll/medium.glb | 716,720 | 02a090e62cec6344 |
| knoll/low.glb | 242,180 | ffa54e1dda60c784 |

- Every file is under contract 2's byte caps (2,528,925 / 783,352 / 260,604).
- GPU memory is unchanged from round 1 (same texture sizes).
- **Build time:** 226 s for both formations and all tiers (pile 94 s, knoll 130 s); the second run took 258 s.
- **Determinism:** two runs with seed 9820 into separate directories gave **byte-identical** files (all six sha256s match).
- **`assets:check`:** passes for both kits and manifests. The only reported problems are under `assets/src/**` (previews and scripts), pending the game lane's exclusion.

### Shape facts (layout-*.json)

| Piece | Height (m) | Width (m) | Sockets (x, at y = 0) |
|---|---:|---:|---|
| pile core_low | 5.72 | 15.1 | −2.71 / 1.29 |
| pile core_tall | 7.58 | 18.7 | −2.78 / 1.22 |
| knoll core_low | 6.45 | 15.7 | −2.08 / 1.92 |
| knoll core_tall | 8.42 | 15.4 | −1.98 / 2.02 |
| knoll shoulder_l / shoulder_r | 4.99 / 4.92 | 4.7 / 6.6 | — |
| knoll cap_l / cap_r | 2.39 / 2.66 | 5.9 | — |

- Both cores' sockets are 4.00 m apart.
- Knoll `core_low` ends at 3.84 m, against the shoulders' 4.9–5.0 m. Assembled with `core_low`, the shoulders need about a **24% sink** (the contract allows ≤ 30%).

### Texel density

- Front faces are about 30 texels/m on the pile and about 18 on the knoll (High, 1024 px). The knoll's dome and shoulders roughly double its surface area.
- The design spec asks for 64–80 texels/m. One 1024² atlas per formation can't reach that: the pile kit has about 870 m² of surface and the knoll about 1,730 m², which caps a fully packed atlas at about 35 and 25 texels/m.
- Getting there needs either a larger texture or a tiling detail map, both of which are contract changes. Painted detail and the baked facets carry the look at 1×.

### Measurements on the High preview renders (game camera, Lambert-like neutral light)

| | Pile | Knoll |
|---|---|---|
| Interior : face, calm | 29 : 1 | 11 : 1 |
| Interior : face, orange side light | 23 : 1 | 23 : 1 |
| Lit-face CV, 1.5 m crop | 0.242 | 0.19–0.24 on single block faces; median 0.31 over crops that cross block edges |
| Mouth apex / H | — | 0.55 (`core_tall`) / 0.57 (`core_low`) |
| Shoulder slope, average | — | 24° (r) / 26° (l) |

### §6.4 checklist, round 2 (self-assessed from preview renders; the in-game verdict is the art director's)

| # | Item | Pile | Knoll | Evidence |
|---|---|---|---|---|
| 1 | Silhouette | Pass | Pass, with a noted deviation | Pile: stepped, summit off centre. Knoll: a dome peaking over the cave at 1.0 H, junction at 0.60 H, not the spec's 0.80–0.90 H (on the AD's instruction). |
| 2 | Massing | Pass | Pass | Pile: T leans on R with the gap offset. Knoll: 7 blocks under the head HA, turf cap, clustered caps. |
| 3 | Opening | Pass | Pass | Pile: a triangular wedge. Knoll: a flattened pointed arch at 0.55–0.57 H. Both asymmetric, at trail level, 4.00 m sockets, no see-through at 0°. ±35° yaw is not yet checked in game. |
| 4 | Scale | Pass | Pass | Both ≤ 9 m (7.58 m and 8.42 m). |
| 5 | Surface | Pass | Partial | Pile CV 0.242 with crisp facets. Knoll faces 0.19–0.24, but crops that cross block edges read above 0.25. Texel density is below the spec (see above). |
| 6 | Moss and turf | Pass | Pass | Moss on upward faces only, soft and patchy. Ragged turf lip; colour in the #5e6533 range. Meadow match ±8% is to be measured in game. |
| 7 | Seams | Pass (previews) | Partial | Knoll `core_low` has vertical turf end walls at its seams: hidden when assembled, but visible in the isolated view. Its shoulders need about a 24% sink. |
| 8 | Flip and scale | Not checked | Not checked | Needs the game's mirroring (see the normal-map handedness request). |
| 9 | Interior | Pass | Pass | 29 : 1 / 23 : 1 and 11 : 1 / 23 : 1 (calm / fire). |
| 10 | Calm | Pass (previews) | Pass (previews) | Mouth darkest; silhouette against the backdrop needs the game. |
| 11 | Fire | Pass | Pass | Orange renders: warm left flanks, moss not neon or black. |
| 12 | Distance | Not checked | Not checked | In-game only. |
| 13 | Low and phone | Pass (geometry) | Pass (geometry) | Same pieces, sockets and opening on every tier; the per-part budgets scale 1 : 0.6 : 0.3. |
| 14 | Next to the mockup | Pass | Pass | Side-by-side previews (below). |
| 15 | Contract | Pass | Pass | `assets:check` passes for kits and manifests; all parts and sockets in every tier. |

### Previews (gitignored, `assets/src/refuge-rock/preview/`)

- **Pile:** `pile-assembled-high-neutral.png`, `pile-assembled-high-orange.png`, `pile-core_tall-high-neutral.png`, `pile-core_low-high-neutral.png`
- **Knoll:** `knoll-assembled-high-neutral.png`, `knoll-assembled-high-orange.png`, `knoll-core_tall-high-neutral.png`, `knoll-core_low-high-neutral.png`
- Each has a `.render.png` (the render alone).

### Still weak (round 2)

- **Texel density:** about 30 (pile) and 18 (knoll) texels/m, against the spec's 64–80. This is a limit of the contract's texture size, not the authoring.
- **Knoll `core_low` isolated view:** its seam turf end walls show. They're hidden when assembled, but only with about a 24% shoulder sink.
- **Knoll mouth edge:** a narrow lit strip of tunnel wall shows just inside the frame on the right.
- **Knoll turf colour:** a little darker and more olive than the mockup's sunlit turf; check it in game against the meadow (±8%).
- **Knoll lit-face CV:** high where crops cross block edges.
- **Not yet checked in game:** ±35° yaw see-through, flip and 0.85/1.15 scale, and 60 m distance shimmer.

## Round 3 (decision 63: the remaining asset gaps fixed)

Branch `asset/a3-refuge-rock-r3` (from `origin/main` `ed097c8`). The interface is unchanged: the same nodes, sockets 4.00 m apart, one `rock` material with two images at 1024/512/256 px, and the same per-file budgets. Core heights are unchanged in `PARAMS`. The knoll's `core_tall` measures 8.40 m against 8.42 m before; its solid shell trims 2 cm.

### Changes

1. **Staircase (pile trails, knoll caps)**
   - **Pile trails** are re-authored as low, flat stone runs that fall away outward. Each piece's inner end sits at or under its neighbour's outer end.

     | Piece | Height before | Height now | Ends (inner, outer) |
     |---|---:|---:|---|
     | `trail_l` | 2.67 m | 1.02 m | 1.02 / 0.61 m |
     | `trail_m` | 1.74 m | 0.65 m | 0.65 / 0.43 m |
     | `trail_s` | 0.99 m | 0.42 m | 0.42 / 0.32 m (a genuinely low stone, safe to repeat) |

   - **Knoll caps:**
     - Both ends of each cap sit near 0.7–0.8 m, with one bigger boulder mid-group, so the alternation `cap_l`/`cap_r` (and a flipped repeat) never steps up.
     - `cap_l` 2.39 → 1.63 m, ends 0.78 / 0.74 m; `cap_r` 2.66 → 1.70 m, ends 0.69 / 0.70 m.
     - Turf now drapes only boulders taller than 1.6 m.
2. **The knoll's Low tier**
   - **Closed shell:** the turf shell is solid, with no back or underside to see through.
     - It is thin only along the front of the frame, as a 0.75 m overhanging lip.
     - It falls to the ground 1.6 m back.
     - It clears the cave roof over the mouth.
     - Nothing hollow shows from ±35° (previews below).
   - **Per-part decimation** (`decimate_parts`, knoll Medium and Low): each loose part (a block, a boulder, the turf shell, the tunnel) is collapsed on its own, so no vertex is dragged across parts. That removes the spikes, slivers and jagged turf edges of the old global collapse.
     - Each part's share of the target is ∝ tris^0.75 × a kind boost: rock 1.0, turf 1.6, tunnel 2.5.
     - Core parts centred within 3.2 m of the mouth get a further ×2.5, so the frame keeps the opening's shape.
     - Parts that would get fewer than 10 triangles are dropped, except the tunnel's: they back the game's veils and stay whole.
   - A vertex-group-weighted decimate was tried first. It collapsed the dome, so it was dropped.
   - The Low budget now leans toward the cores (`tris_tier.low`).
3. **The knoll's upper turf**
   - The turf base colours are greener and lighter: `turf` #5a6831, `turf_green` #4e6634, `turf_dry` #6c703c, `turf_hollow` #43562a.
   - The upper turf keeps only half its baked occlusion.
   - The aim is a linear green lead of about 0.2–0.4, so the game's meadow pull, lift and sky fill (decision 51) land near the meadow without turning chartreuse.
4. **Preview tool:** `preview.py --yaw DEG` orbits the camera for the ±35° checks.

### Triangles per part (build report)

| Pile | High | Medium | Low |
|---|---:|---:|---:|
| core_low | 999 | 599 | 300 |
| core_tall | 1,249 | 749 | 374 |
| trail_l | 730 | 438 | 218 |
| trail_m | 580 | 348 | 174 |
| trail_s | 430 | 258 | 128 |
| **file** | **3,988** | **2,392** | **1,194** |

| Knoll | High | Medium | Low |
|---|---:|---:|---:|
| core_low | 999 | 543 | 333 |
| core_tall | 1,249 | 679 | 408 |
| shoulder_l | 419 | 251 | 103 |
| shoulder_r | 560 | 334 | 128 |
| cap_l | 370 | 214 | 84 |
| cap_r | 370 | 218 | 86 |
| **file** | **3,967** | **2,239** | **1,142** |

The game's assembled-budget test (every plannable rock, every actor scale, ≤ 4,000 / 2,400 / 1,200) passes.

### Files, build time, determinism

| File | Bytes | sha256 (prefix) |
|---|---:|---|
| pile/high.glb | 2,065,064 | 33ac9396655cdebb |
| pile/medium.glb | 650,772 | 35caffbeb5b8ff26 |
| pile/low.glb | 221,980 | a3f90a43e9ab9fb1 |
| knoll/high.glb | 2,270,980 | 654d02be32f9539c |
| knoll/medium.glb | 718,812 | 9a103d944a19de06 |
| knoll/low.glb | 245,960 | 31d2634288966fec |

- **Byte caps:** every file is under contract 2's caps. GPU memory is unchanged (same texture sizes).
- **Build time:** 213 s for both formations and all tiers (pile 82 s, knoll 127 s).
- **Determinism:** two runs with seed 9820 into separate directories gave byte-identical files (all six sha256s match).
- **`npm run assets:check`:** 62 entries, 21 files, contract v2, OK.
- **`npx vitest run src/render/three/`:** 43 files, 551 tests pass. That includes `rockKitShipped.test.ts`: sockets, staircase, heads visible, veils backed, ±35° sight lines and the assembled budget.

### Staircase: joints over 10 %

Measured with a probe that applies the `STAIR_OVER` rule to the test file's grid of every plannable rock, at every tier. The game's own test checks the pile at High.

| Formation | Before (High / Medium / Low) | Now |
|---|---|---|
| Pile | 25 / 32 / 47 | **0 / 0 / 0** (worst 0.00 m) |
| Knoll | 48 / 46 / 51 | **0 / 0 / 0** (worst 0.00 m) |

### Upper turf against the meadow (in game)

**Method:**
- `scripts/m998-shots.mjs close`, calm, R1 close-up (knoll), 1280 × 515, DPR 1.
- CIE76 ΔE of the mean of the turf-masked pixels (G − max(R, B) > 2), against the mean of the meadow foot box (250, 455, 950, 505).
- The crown box is (260, 145, 720, 300) and the crest box (330, 150, 700, 215).

| Tier | Crown before | Crown now | Crest before | Crest now |
|---|---:|---:|---:|---:|
| High | 9.0 | **4.1** | 5.9 | **6.4** |
| Medium | 8.8 | **4.2** | 6.0 | **6.3** |
| Low | 9.0 | **2.8** | 5.2 | **4.3** |

- All regions are ≤ 8 on every tier.
- The upper turf now sits at or slightly above the meadow's lightness (L 29–36 against 30–31) instead of under it (23–30).
- My boxes are not necessarily the game lane's: they measured 10.7 / 10.8 / 14.1 before. **Please re-measure with your tool.**

### §6.4 checklist, round 3

| # | Item | Pile | Knoll | Change since round 2 |
|---|---|---|---|---|
| 1 | Silhouette | Pass | Pass, with the noted deviation | The pile trails are lower, so the pile steps down cleanly to the ground. |
| 2 | Massing | Pass | Pass | Unchanged. |
| 3 | Opening | Pass | Pass | ±35° is now checked in game tests: every sight line ends on rock or veil, every tier. |
| 4 | Scale | Pass | Pass | Unchanged. |
| 5 | Surface | Pass | Partial | Unchanged (texel density). |
| 6 | Moss and turf | Pass | **Pass** | The meadow match is now measured: ΔE ≤ 8 in game. |
| 7 | Seams | Pass | **Pass** | Zero staircase joints on every plannable rock. |
| 8 | Flip and scale | Pass (game tests) | Pass (game tests) | Mirrored lighting and all actor scales are covered by `rockKitShipped`. |
| 9 | Interior | Pass | Pass | Veils are backed by rock at High and Low. |
| 10 | Calm | Pass | Pass | |
| 11 | Fire | Pass | Pass | Orange previews. |
| 12 | Distance | Not checked | Not checked | In-game only. |
| 13 | Low and phone | Pass | **Pass** | The knoll's Low is a closed shell, with clean blocks and no hollow at ±35°. |
| 14 | Next to the mockup | Pass | Pass | Previews below. |
| 15 | Contract | Pass | Pass | `assets:check` passes. |

### Previews (gitignored, `assets/src/refuge-rock/preview/r3-final/`)

- **High, beside the mockup:** `pile-assembled-high-neutral.png`, `pile-assembled-high-orange.png`, `knoll-assembled-high-neutral.png`, `knoll-assembled-high-orange.png`. Each has a `.render.png` (the render alone).
- **Low:** `pile-assembled-low-neutral.png`, `knoll-assembled-low-neutral.png`.
- **Knoll Low `core_tall` at ±35°:** `knoll-core_tall-low-yaw-35.png`, `knoll-core_tall-low-yaw0.png`, `knoll-core_tall-low-yaw35.png`.
- **In game (gitignored):** `scripts/out/m998/close/a3-r3final/calm-R1-{high,medium,low}-1x.png`.

### Still weak (round 3)

- **Knoll Low, close up:**
  - one lit tunnel-wall triangle shows inside the mouth's right edge;
  - a thin sliver remains on the left base boulder;
  - the blocks are coarse (they're 1,142 triangles for the whole kit).
- **Knoll turf at High:** it reads slightly yellow-green (chartreuse) in the crest after the game's lift. ΔE is within target, but the hue sits on the warm side of the meadow.
- **Knoll per-part decimation:** it's sensitive. The mouth boost (×2.5) and tunnel boost (2.5) were tuned against the game's heads, veils and ±35° tests: ×3.2 failed ±35°, and 1.5 hid a back-row owlet. Re-run those tests after any knoll change.
- **Texel density:** still below the spec (a contract texture-size limit).

## Round 3.1 (decisions 67–70)

### 1. The hole in the knoll's `core_low` left inner wall

**Root cause.** It wasn't the tunnel. At Low (and partly at Medium), `decimate_parts` gave each part a share of the tier budget by its triangle count and dropped any part whose share fell under `part_min` (10). The 46-face left lower frame block (core-local x −5.52 to −2.02, y 0 to 2.94, z 0.84 to 3.99) fell under that and was dropped. The block backs the tunnel wall, so its loss left the 0.4 × 0.85 m opening that the game's +35° rays went through.

**Fix** (`build.py`, `decimate_parts`):
- Only genuine pebbles (fewer than 2 × `part_min` faces as authored) may be dropped.
- Every other part keeps at least `part_min` triangles.
- All of the tunnel's parts stay as authored.

**Result.** Through-rays: none. The narrow diagonal slit in the tunnel wall, which existed on every tier including High in round 3, is now backed by rock about 1.5 m behind it. In the game's test, `gapRays` is 0, so the `WALL_GAP` pin (`expect(gapRays).toBeGreaterThan(0)`) now fails, as intended; the game lane should remove it. With the pin disabled, `rockKitShipped.test.ts` passes 31/31.

### 2. The turf hue on the knoll's `core_tall`

The miss was hue: the game's warm light suppresses blue (screen/base about r 0.69, g 0.61, b 0.33), so the round-3 turf landed yellow-olive on screen.

I shifted all four shared turf colours bluer and slightly brighter:

| Colour | Round 3 | Round 3.1 |
|---|---|---|
| `turf` | 0x5a6831 | 0x60825c |
| `turf_green` | 0x4e6634 | 0x56805e |
| `turf_dry` | 0x6c703c | 0x6c8462 |
| `turf_hollow` | 0x43562a | 0x4a6c50 |

The `turf_dry` crest is no longer yellow, which removes the lime read at High. The baked occlusion is unchanged.

**ΔE against the meadow**, measured with the game's own method: `scripts/m998-shots.mjs close`, `turfDE`, `ACTOR_SCALE=1.9`, calm moment, dev server, CIE76. Values are High / Medium / Low.

| Rock (`ROCKS`) | Core | Before (round 3) | After (round 3.1) |
|---|---|---|---|
| R6 `6:0` | `core_tall` | 9.0 / 8.7 / 6.7 | **5.8 / 5.6 / 4.0** |
| R4 `4:0` | `core_low` | 3.3 / 4.0 / 4.7 | 1.4 / 3.0 / 3.3 |
| R3b `3:1` | `core_low` | 3.3 / 3.8 / 4.3 | 1.4 / 2.9 / 3.4 |
| R3 `3:2` | `core_low` | 7.3 / 9.5 / 9.0 | 6.8 / 9.2 / 8.4 |

My before-values for R6 read about 0.5 under the game lane's (9.5 / 8.9 / 7.3), so the after-values have that much margin to spare.

I tried five palettes:
- **Bluer only:** R6 6.9 / 6.7 / 5.8.
- **Brighter only:** R6 7.5 / 7.5 / 5.8.
- **Bluer and brighter:** the best for every rock (the table above).

### Outputs

The pile is byte-identical to round 3. The knoll:

| Tier | File triangles | Bytes | sha256 (first 16 characters) |
|---|---:|---:|---|
| High | 3,967 | 2,288,948 | 1323c1b8f2d570e3 |
| Medium | 2,330 | 729,636 | 806ddf7d79545f05 |
| Low | 1,178 | 251,400 | 801b01dbed6875ef |

Medium went from 2,239 to 2,330 and Low from 1,142 to 1,178 because no blocks are dropped now. Both are still within the 2,400 and 1,200 budgets.

- **Determinism:** two full builds with seed 9820 produced six of six identical files (sha256). A full build takes about 5.5 min.
- **Tests:**
  - `npm run assets:check`: 62 entries, 21 files, contract v2, OK.
  - `npx vitest run src/render/three/refugeKinds`: 68 passed, 1 failed. The failure is the `WALL_GAP` pin only (`gapRays` is 0).
  - `npx vitest run src/render/three/`: 567 passed, 1 failed (the same pin), 2 skipped.

### Previews

These are gitignored, in `assets/src/refuge-rock/preview/r3.1/`:
- `knoll-assembled-high-{neutral,orange}.png`, beside the mockup;
- `knoll-assembled-low-neutral.png`;
- `knoll-core_tall-high-neutral.png`;
- `knoll-core_low-low-yaw{-35,0,35}.png`.

### Still weak

- **R3 `3:2` (`core_low`):** it still misses (Medium 9.2, Low 8.4). This rock was already outside the target before this round; it is not one of the rocks named in decision 70. The gap there is mostly lightness against an unusually bright, green patch of meadow (g 74–76), not hue.
- **The turf in Blender's neutral light:** it now reads slightly cool, blue-green, against the mockup. It is tuned for the game's warm light, where it matches the meadow.
- **The knoll Low tier:** still coarse up close (the 1,200-triangle budget).
