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
