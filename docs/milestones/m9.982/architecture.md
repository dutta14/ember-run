# M9.982: architecture

[← M9.982](README.md) · How the rock refuge's procedural mesh is replaced by authored, textured rock, built by a headless Blender script, while everything M9.98 built around it (the sim, the mouth, the slots, the crawl, the apron, the effects) stays. Measured at kickoff on `game/m9.98` (M9.98 closed on local commits; nothing pushed, decision 70).

## 1. Where it starts

| Place | What it holds |
| --- | --- |
| `content/refuges/refuge-rock.json` | `sizeClass: refuge`, `heightM` 9, `motion: static`, `critical: true`, `source: procedural` (generator `refuge-rock`) |
| `src/render/three/content/generators/rock.ts` → `refugeKinds/rockOutcrop.ts` (~900 lines), `rockBoulder.ts`, `rockShade.ts`, `rockMaterial.ts` | The procedural formations: boulder pile (A) and cave knoll (D), picked per rock by `rockFormation(def)` (`render/shared/rockShelter.ts`); smooth shading, vertex colour and AO, a shader noise patch; plus the **dressing**: dark veils inside the opening, the worn mouth patch, and instanced plants from `terrain/understorey.ts` |
| `src/render/three/refugeGround.ts` | Places one model per visible rock; for an **authored** handle it calls `fitRock` (`refugeKinds/rockFit.ts`), which stretches the whole model's bounding box to `x0..x1`, `mass.height` and `mass.depth`, front at `FACE_Z` |
| `src/render/three/content/{loader,gltf,adaptMaterial}.ts` | Authored entries load lazily through `GLTFLoader`; materials are adapted to the game's Lambert look from **base colour and normal map**; disposal is handled |
| `src/render/shared/rockShelter.ts`, `actors/rockCrawl.ts` | The mouth `sx0..sx1` (4 m wide, at least 6 m of rock either side), the opening's width at each depth, and the follower slots fitted to it, in metres from the def (decision 74), so they don't depend on the mesh |
| `docs/design/asset-contract.md` (contract 1) | `refuge` class: 950 triangles per tier; textures 1024 / 512 / 256 px; one `.glb` per tier; origin at the bottom centre, +Y up, faces +Z; base colour and normal map only; no baked light |
| Tooling | `npm run assets:check` (contract validator, also in CI), `?debug=1&asset=<id>`, `scripts/asset-shots.mjs`, CI `asset-preview` (not run: nothing is pushed) |
| Blender | 5.3.1 at `/Applications/Blender.app`, headless works (`Blender -b --python`) |
| Targets | The owner's mockups `A-boulder-pile.png` and `D-cave-hillside.png` (`scripts/out/m998-side-by-side/formations/`, generated here, so allowed as generator or style input under the reference-board rule) |

## 2. The problem with one stretched mesh

`fitRock` scales one mesh to each rock. Rocks vary: span 20–30 m, mass height 4–8 m (lifted with the actor scale, up to `heightM` 9), depth 6–12 m, and the mouth sits anywhere with at least 6 m either side. A single mesh would be stretched by up to ±50% per axis, turning round boulders into eggs or slabs, and its opening would land off the sim's mouth unless the stretch happened to match. Both break what the owner signed off.

## 3. The approach: an authored kit per formation, assembled by code

Each formation is authored as a **kit**: a few pieces sharing one texture set, assembled per rock by deterministic code with only small scaling.

| Formation | Pieces (named nodes in one `.glb` per tier) |
| --- | --- |
| **Pile (A)** | `core_low` and `core_tall` (about 5 m and 8 m drawn height): the huge boulder resting on two big ones, with the dark triangular gap; `trail_l`, `trail_m`, `trail_s`: three clusters of smaller boulders, large to small |
| **Knoll (D)** | `core_low` and `core_tall` (about 5 m and 8 m): the cave mouth framed by leaning rock under a rock head, with the knoll's crown above it; `shoulder_l`, `shoulder_r`: turf slopes with exposed rock running down to the ground; `cap_l`, `cap_r`: end boulder groups |

- **Two core heights.** The assembler picks the core nearer the rock's lifted height and scales it in y by at most ±20%, so 4–9 m is covered without distortion (decision 9).
- **The mouth is a landmark, not a guess.** Each core carries two sockets, `socket_mouth_l` and `socket_mouth_r`, at the opening's two sides at trail level. The assembler places the core so they land on `sx0` and `sx1` (scaling the core in x by at most ±15% to fit the 4 m mouth; the core is authored for exactly 4 m).
- **Wings fill to the span ends.** From each side of the core, the assembler places wing pieces outward until `x0` and `x1`: picks and orders them from the rock's seed, scales each by 0.85–1.15 and flips them in x as needed, overlapping them slightly into the neighbour so no gap shows. The pile trails off toward its ends; the knoll ends in a `cap`.
- **Height and depth** follow the lifted mass height and `mass.depth` with uniform-ish scaling per piece (y and z within ±20% of x), never more than `heightM` 9 overall (plants included, decision 74).
- **Deterministic and render only:** the assembly is a pure function of the def, the tier and the actor scale (decision 66's lift). Nothing in `src/sim` changes; the formation pick stays `rockFormation(def)`.
- **The dressing stays in code,** reused from M9.98: the veils inside the opening (tightened to the authored interior), the worn mouth patch, the apron and its flames, and the instanced plants (placed at the assembled pieces' feet). The authored core models the interior as receding rock faces dark from baked AO, so followers fade into it (R2 row 23 is fixed here: the pile's gap is as dark as the knoll's).

## 4. Contract changes (contract 2, the game lane's)

1. **Refuge kits:** a `refuge` entry may declare `parts` (named nodes) and `sockets` (`socket_mouth_l`, `socket_mouth_r` on `core`). The validator checks that every declared part and socket exists in every tier and that the sockets sit at y = 0 ± 0.05 and are 4 m apart ± 0.1 m.
2. **Two entries:** `refuge-rock-pile` and `refuge-rock-knoll` (authored), each one `.glb` per tier. `refuge-rock` stays the procedural entry until the swap, then is deleted.
3. **The refuge class's budget** is raised to fit a kit as assembled for the largest rock: proposed **High 4,000 / Medium 2,400 / Low 1,200 triangles** for the assembled rock (pieces counted as placed), textures unchanged (1024 / 512 / 256, one base colour and one normal map per formation), file bytes recomputed by the contract's rule. The asset agent reports the actual counts and the game lane re-sets them from measurement. This replaces M9.98's decision 69 budget for the procedural rock.
4. Versioned as contract 2, recorded in decisions, `assets:check` updated, fixtures updated (`make-fixtures.ts`).

## 5. The asset build (asset lane)

`assets/src/refuge-rock/build.py` (Blender 5.x, headless), one script for both formations, from a seed and a parameters block, following the asset agent's scripted-Blender rules (AGENTS.md):
- **Sculpt high:** each boulder or rock mass from a subdivided base with layered noise displacement (rounded granite with chips and cracks for the pile; angular jointed rock for the cave head); the knoll's turf as a smooth draped surface over the rock.
- **Ship low:** decimate or retopologise each piece to its tier's share of the budget; one UV set packed per formation (pieces share an atlas).
- **Bake:** the tangent-space normal map from high to low; the base colour painted procedurally in shader nodes (grey granite, grain, lichen speckle, moss on upward-facing surfaces, turf on the knoll, darker in crevices and inside the mouth via baked AO), then baked. No baked sun.
- **Export:** `assets/refuges/refuge-rock-{pile,knoll}/{high,medium,low}.glb`, embedded images, metres, +Y up, facing +Z, sockets as empties.
- **Judge:** render from the game camera's angle and framing next to the mockup, iterate until the silhouette, proportions and surface match; then check in game with `?debug=1&asset=<id>` and the M9.98 shots script.

## 5b. Asset requests (the asset agent's brief)

| Content ID | Asset row | Body plan | Parts and sockets | Tiers and budget | Needed by |
| --- | --- | --- | --- | --- | --- |
| `refuge-rock-pile` | A3 (rock, pulled forward) | Static, unrigged; granite boulder pile, mockup `A-boulder-pile.png` | `core_low`, `core_tall` (gap 4 m wide at trail level; `socket_mouth_l`, `socket_mouth_r`), `trail_l`, `trail_m`, `trail_s` | High, Medium, Low; assembled largest rock ≤ 4,000 / 2,400 / 1,200 triangles (proposed, §4); one base colour and one normal map at 1024 / 512 / 256 px | WP-3, this milestone |
| `refuge-rock-knoll` | A3 (rock, pulled forward) | Static, unrigged; cave mouth in a grassy rocky knoll, mockup `D-cave-hillside.png` | `core_low`, `core_tall` (cave mouth 4 m wide at trail level, rock head, crown; `socket_mouth_l`, `socket_mouth_r`), `shoulder_l`, `shoulder_r`, `cap_l`, `cap_r` | As above | WP-3, this milestone |

## 6. Work packages

| WP | Lane | What | Done when |
| --- | --- | --- | --- |
| 0 | Game | **Contract 2 and the kit assembler** (`refugeKinds/rockKit.ts`), with a test kit built by `make-fixtures.ts`; `refugeGround` uses the assembler for kit entries; the registry picks `refuge-rock-pile` or `-knoll` by `rockFormation(def)`; while the authored entries are missing, the procedural rock stays | Unit tests: sockets land on `sx0..sx1` at every actor scale; wings reach `x0` and `x1` with no gap; scaling within limits; deterministic; height ≤ `heightM`; disposal. GOLDEN and sim pins unchanged |
| 1 | Asset | **Kit pipeline proof:** one pile `core` end to end (sculpt, bake, export, validate, in game) | `assets:check` passes; seen in game at 1× and 2× on every tier next to the mockup; the art director (designer) accepts the method |
| 2 | Asset | **Both kits, all tiers** | Every piece at every tier passes `assets:check`; previews next to the mockups; budgets reported |
| 3 | Game | **Integrate:** both formations assembled from the kits; dressing fitted (veils to the authored interior, worn patch, plants at piece feet); followers read inside the dark in both | Close-ups at 1× and 2×, calm, fire and apron, every tier, desktop and phone; comparison images with the mockups |
| 4 | Game | **Swap and delete:** remove the procedural rock (`rockOutcrop.ts` formations, `rockBoulder.ts`, `rockShade.ts`, `rockMaterial.ts`, the `refuge-rock` generator and entry) and their tests; keep the dressing and `rockShelter.ts` | Code gone, tests updated; render parity re-pinned only for the rock's draw commands (in its own commit, with the argument); bundle and frame deltas reported |
| 5 | Both | **Records:** decisions, the contract's changelog, the asset report, evidence | README filled |

## 7. Risks

- **Seams between kit pieces.** Mitigation: overlap into the neighbour, matching texel density and colour at the edges, plants at the joins.
- **The bake looks flat in the game's Lambert light.** Mitigation: judge in game, not in Blender; strengthen the normal map and AO; the base colour carries crevice darkness.
- **Texture memory without compression** (KTX2 waits for M16's A0): about 11 MB per formation on High; acceptable on desktop (D21), checked on Low on the phone.
- **Blender determinism:** export the same seed twice and diff; record the version.
- **The owner's eye is the gate.** A preview round on localhost before the swap (WP-3), as in M9.98.
