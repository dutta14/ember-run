# M9 Content onto the pipeline: architecture

[Roadmap row](../../ROADMAP.md) | [M8 architecture](../m8/architecture.md) | [Asset contract](../../design/asset-contract.md) | [tech.md §5.10](../../design/tech.md#510-current-state-and-planned-architecture-work)

**Status: kickoff answered (2026-12-26).** The owner accepted K1, K3–K6 and K8 and R1, R2, R3, R5 and R8 as recommended, changed K2 (followers rigged like the fox) and closed the reviews behind K7. §2 onwards is the code architecture.

**Goal.** M8 built the registry and proved it with a fixture; production registers one entry (the procedural fox) and nothing reads through it. M9 moves every existing animal, tree species, prop, refuge set piece, piece of biome scenery and sound onto it as **procedural** entries, so the renderer asks for a content ID and never builds a specific animal or object itself. Nothing on screen or in a seeded run changes. Afterwards, replacing a `static` or `skinned` entry with an authored asset is a manifest edit.

**Yardstick (accepted, K8):**
- Production `src/**` grows by **≤ 2%** net. Moving builders behind generator names should be close to zero; the cost is the manifest files and the handle kinds.
- No new module over **250 lines**. `actors.ts` (850 lines, frozen until M9) is split into modules that each fit the cap. `ThreeRenderer.ts` (198) and `loop.ts` stay about 200. Before and after line counts go in the README.
- **3D load path** grows by ≤ **3 kB gzip**. About 60 small manifests are eagerly globbed into the bundle. **2D load path unchanged.**
- GOLDEN, `loop.trace` (`9975fc25`), render parity, terrain parity and pine parity keep their pinned values. M9 touches no sim code.

**Lane:** Game. No authored assets ship in M9, so there is no Asset requests table. **Research requests** are in §1.2.

## 1. Kickoff check: roadmap and specs vs decisions and playtests

Inputs compared: the M9 row, M8 architecture and decisions, the asset contract v1, tech.md §5.10, kernel.md (M9.5), ASSET_ROADMAP.md, the fidelity audit, the decision log and the polish roadmap. **Polish:** no item names M9 under "Fits best with" (P1–P7 map to M12, M16, M16.1, M17, M20.x, M28), so nothing is folded in.

| # | Conflict or gap | Recommendation |
| --- | --- | --- |
| K1 | **The 2D renderer.** The row says "renderers read actors and scenery only through the registry". M8 (architecture K8, decision 8) says content entries are 3D only and Pixi is unchanged. Pixi paints its own species (`pixi/speciesDraw.ts`) and parallax | **Three.js only.** Pixi, the low-end fallback, keeps its painters and stays byte-identical. tech.md states that the registry rule covers the 3D renderer |
| K2 | **Followers: instanced today, skinned by contract.** Rabbits, deer and owlets are instanced rigid limbs (`ActorBuilder` → `SpeciesInstances`, up to 48 rabbits in a few draw calls). M8 decision 10 says gameplay animals are `skinned` by default, and the `parts` adapter waits for M22–M24. The exit criterion says a `skinned` swap must be a manifest edit, so the follower renderer has to accept a per-animal skinned model in place of the instanced batch | **Owner (2026-12-26): followers should be rigged like the fox.** The roadmap already schedules that: [ASSET_ROADMAP A2](../../ASSET_ROADMAP.md#milestones) (M16) replaces the rabbit, deer, owlet and parent owl one at a time with **skinned** models on the standard skeletons, driven by the game's gaits. So M9 builds the road A2 drives on and doesn't change the look early (exit: no visible change). Entries declare `motion: skinned`. The follower view's **primary path is per-animal skinned**, the **same path the fox uses** (quadruped skeleton, the M8 binding, the shared gait), proved with the M8 fixture quadruped in a unit and an E2E test. Today's **instanced rigid-limb batch** stays only as what the *procedural* rabbit, deer and owlet generators return. Once A2 has replaced all three, the batch path and its tests are deleted (logged as a follow-up for M16). The owls need the **bird** binding, which A2 builds with the first rigged owl (M8 decision K3), so their swap is a manifest edit from then on; the README says so |
| K3 | **What a "procedural generator" is allowed to be.** The row says "no renderer file builds a specific animal". Read literally, it forbids the species builders that *are* the procedural entries | Species and object builders stay, renamed and moved under `render/three/content/generators/`, and are reached **only by content ID** through the generator table. "No renderer file builds a specific animal" means no view, stage or hub imports a builder directly; an import guard test enforces it, like M8's layering guard |
| K4 | **Scenery: what is an entry, and the two registries.** M7's biome registry owns each biome's vegetation set and ambience. M8's content registry has a `scenery` type. Much "scenery" is a generated system, not an object: sky quads, ground grid, stream water, ridges, far-forest impostors, fire, smoke and embers | **Content registry = drawable things; biome registry = which things and how they look.** Entries are the discrete drawables listed in §3.3 (animals, pine/fir/aspen, boulder/log/stump, the rock refuge, shrub/tuft/trunk). The biome presentation refers to those IDs instead of builder names. **Not entries** (renderer systems driven by biome parameters): stream and meadow refuges, tree cards (shader code inside each tree), sky, ground, water, ridges and impostors, fire, flame, smoke, embers, shadows. *(Corrected after design review; see §3.3.)* |
| K5 | **Trees, props and refuges are instanced or composed; M8's handle is one model.** M8's `ModelHandle` is a single root with shared resources. Trees are cached per LOD and instanced, with burn colouring and wind; props are one instanced mesh per kind; refuges are composed from the refuge definition | Add **one** handle kind beside `model`: an **instance kit** (geometry and material per tier) that the existing instanced views consume. Burn state and wind stay **view** behaviour, applied to whatever geometry the kit holds, so an authored `static` tree gets them too. Generators receive the **tier**, so procedural trees keep their LOD |
| K6 | **Sounds.** M8 decision 5: audio is procedural only. The bank has 41 synthesized effects (`soundBank.ts`), plus continuous ambience beds and music | **Procedural audio entries only.** One entry per effect ID (41), resolved by `AudioEngine` through the registry. Ambience beds and music stay **systems**: they are continuous synthesis driven by game state, not playable sounds. No decoding, streaming or authored audio |
| K7 | **The visual baseline for "no visible change".** The M4.96 fixes (M96-1 to -14) are recorded as pending the owner's before/after review, and the M4.9 playtest note is open in the decision log. "No visible change" is measured against the current build, not against an accepted look | **Owner (2026-12-26): both closed.** The M4.96 before/after review and the M4.9 playtest are done; the decision log records it. The accepted baseline is **`main` at `b631926`**: render parity, fidelity checks, and before/after shots with `scripts/*-shots.mjs` (kept locally, never committed) |
| K8 | **Yardstick.** M8's yardstick (≤ 2% growth, ≤ 250-line modules) has no M9 version and no exception rule | The yardstick above. An overrun is measured and taken to the owner, as with M8's 3D bundle (decision 27), never assumed |

Notes (no owner decision needed):
- **Deleting procedural versions** is not exercised in M9, because no authored asset ships. The order stays as AGENTS.md and ASSET_ROADMAP state it: gate passed, merged, confirmed in play, then the procedural version and its tests are deleted in a reviewed follow-up.
- **M9.5 boundary:** M9 is the content registry. Generic hazard, carry and system seams and the second proof game are M9.5 (kernel.md).
- **Budgets** stay provisional (contract §10) until M12. M9 records the procedural numbers per entry and invents no limits.
- **The fox:** M8's `DebugPlace` drove previews with a preview gait driver. M9 swaps it for the fox's real pose (tech.md §5.10); CI fix, decision 58: the fox's gait solver (`foxGaitPose`) at a per-instance phase, so previews animate while the fox stands.

### 1.2 Research requests

| ID | Request | Recommendation | Why |
| --- | --- | --- | --- |
| R1 | Decision provenance schema | **Accept** | Docs only: `decisions.md` uses `# \| Decision \| Options considered \| Why \| Raised by \| Kind \| Supersedes` from M9 on |
| R2 | Defect ledger | **Accept** | Docs only: a table in `qa-report.md` |
| R3 | Effort and cost record | **Accept** | Docs only: dates, sessions, models and review loops in the README, which already records models |
| R5 | Pinned-test failure log | **Accept** | M9 is a refactor milestone, the case R5 was written for. Every GOLDEN, trace or parity failure during M9 is logged in `decisions.md` |
| R8 | Kickoff conflict record | **Accept** | This table is that record |

## 2. What exists today

- **Registry (M8):** `content/{schema,contract,registry,manifest}.ts`; one production entry, `content/species/fox.json` (procedural, critical). `ContentLoader` (`render/three/content/loader.ts`) caches one `Promise<ContentHandle>` per (id, tier); `preload(tier)` loads every critical non-audio entry, and **boot awaits it before the first frame** (`boot.ts:60`, via `ActorStage.ready`). Building is always a microtask later than the request, so it never runs inside a constructor (object ids, parity).
- **Boot:** `boot.ts:49–63` compiles shaders **in parallel** with `stage.ready`; anything attached after `ready` would miss the warm-up.
- **Render parity** (`renderParity.test.ts:290`) hashes relative object and material ids, traversal order and buffer contents, and its trace harness (`:193`) calls `ActorsView` methods by name. Pine parity hashes values and presentation outputs, not allocation order.
- **Handle shape:** `ContentModel` is one form today: `instantiate()` → a `ContentInstance` (root, sockets, optional skeleton). Fine for the fox and for authored skinned or static models; it doesn't describe instanced batches.
- **Who builds what directly today:** `actors.ts` (850 lines) calls `buildFoxRig` and `ACTOR_BUILDERS[k]` → `SpeciesInstances`; `Forest` (`forest.ts:97`) builds pine, fir and aspen at distance LODs 0–2 with custom attributes (`aPart`, `aAnchor`, `aCard`) and shader-drawn cards (`treeCards.ts` is shader code over flora geometry); `PropsView` packs boulder (three variants), log and stump into one instanced mesh (`props.ts:36–39, 235`); the refuge layer dispatches three kinds (`refugeKinds/index.ts`: stream, rock, meadow), and only rock has solid geometry, built per refuge definition (`rockOutcrop.ts:185`); `terrain/understorey.ts` and `backdrop.ts` build their pieces inline; `AudioEngine` reads `SOUNDS[id]` directly.

## 3. Design

### 3.1 Boot order: content first, then the scene, then the warm-up

`boot.ts` becomes sequential under the same abort race: **(1)** `stage.ready` (every critical entry for the starting tier), **(2)** the views receive their handles and build their meshes **in today's allocation and add order**, set shadow flags, **(3)** `compileAsync`. The title screen is behind the same gate, as today. This keeps render parity's relative ids and traversal identical. **Render parity is not re-pinned in M9**: a digest change is a bug, logged (R5) and fixed. The trace harness is remapped to the new module methods under the same logical labels, without changing a digest.

### 3.2 One handle, three forms, owned by count

`ContentModel` becomes a discriminated union on `form`:

| Form | Built by | Consumer |
| --- | --- | --- |
| `model` (today's) | fox generator; every authored `skinned` file; authored `static` props and rock | per-instance views (`instantiate()`) |
| `batch` | rabbit, deer, owlet and parent-owl generators: **geometry only** (body and limb shapes) | `SpeciesInstances` |
| `kit` | tree generators (and the authored-tree conform, §3.4), props, understorey and backdrop pieces | `Forest`, `PropsView`, `UnderstoreyView`, backdrop |

A view picks its path by the handle's form, not by `motion`; `motion` stays the contract an authored file meets. **Quality tier and distance LOD are separate:** a tree `kit` for one quality tier carries all three distance LODs, as `Forest` uses them today. **Ownership:** the loader gains `acquire(id, tier)` / `release(handle)` with a reference count; `drop` is replaced by release, so a handle shared by two views is never disposed under one. A **tier change** is atomic per consumer: acquire the new tier, swap when it resolves, release the old; on failure keep the old (the `ContentSlot` rule, extended to kits and batches). Tests: rapid step-down twice before the first resolves; teardown during a load.

### 3.3 Generators and the guard

`content/generators.ts` becomes `render/three/content/generators/` (`fox.ts`, `followers.ts`, `trees.ts`, `props.ts`, `rock.ts`, `scenery.ts`, `index.ts`), typed against the contract's `GeneratorName` list, with signature `(ctx, tier, params)`. Builders that are local functions today (`props.ts`, `understorey.ts`) are **extracted into builder-only modules** first, so a view module contains no geometry construction. A guard test fails if any module other than `generators/*` imports a builder module, directly or through a barrel (`species/index.ts` included). `DebugPlace` narrows by form: it previews `model` handles and `kit` handles (LOD0 copies on a look, `content/placeKit.ts`, decision 60) and reports a `batch` as "not placeable".

**IDs (one manifest each, procedural, `contract: 1`):**

| Type | IDs | Form | Critical |
| --- | --- | --- | --- |
| species | `fox`, `rabbit`, `deer`, `owlet`, `parent-owl` | model, batch ×4 | all |
| trees | `pine`, `fir`, `aspen` (cards are part of each tree's shader, not entries) | kit | all three (pine biome uses aspen in three of four rows, `pine/presentation.ts:72`) |
| props | `boulder`, `log`, `stump` | kit (variants stay inside `boulder`; the packed single mesh is kept) | all |
| refuges | `refuge-rock` | model, fitted per placement (§3.4) | yes |
| scenery | `shrub`, `tuft`, `trunk` | kit | all |
| audio | 41 `sfx-<SoundId>` | n/a | never preloaded |

**Systems, not entries** (decision 4): stream and meadow refuges (water, ground and fire effects), sky, ground, water, ridges and impostors, tree cards, fire, smoke, embers, shadows.

### 3.4 What an authored swap means per consumer

The exit says swapping in an authored `static` or `skinned` asset is a manifest edit. Each consumer states what it accepts, and **each is proved with a fixture in its gameplay view** (dev and test builds only, never production):

| Consumer | Authored form accepted | How | Fixture |
| --- | --- | --- | --- |
| Fox | `skinned` model | today's M8 path; `FoxActor` adds its attachments (snout, ember socket) to the handle's bones and keeps the production look on `ActorsView.uniforms` | M8 fixture quadruped as `fox` |
| Rabbit, deer | `skinned` model | `SkinnedFollowers` (§3.5) | fixture quadruped as `rabbit` |
| Owlet, parent owl | **not in M9** | need the bird binding, built with A2 in M16. **Stated exception to the roadmap row's "every animal"**; the README and ROADMAP row say so | none |
| Trees | `static` model | a **tree conform** in the loader turns it into a `kit`: transforms baked, meshes merged per material; `aPart` from the contract's material names (`trunk`, `foliage`; **asset contract v1.1**), `aAnchor` at the trunk base, `aCard` zero (no cards on an authored tree). Burn colouring, wind and the matched depth material then work as on procedural trees. Each quality tier's file is used for all three distance LODs until the contract adds LOD files | fixture static tree as `pine` |
| Props | `static` model | merged into the packed instanced mesh as its own kind slot; contact shadow kept | fixture static prop as `log` |
| Rock refuge | `static` model | **fitted per placement:** scaled to the refuge definition's footprint and height (bounding box), seated on the ground; the procedural rock keeps its per-definition shape | fixture static rock as `refuge-rock` |
| Understorey, backdrop | not in M9 | kits only; an authored path waits for M16.1's forest-floor system | none |

### 3.5 The actor split (`actors.ts` 850 → modules ≤ 250)

**Motion metadata is separated from geometry.** `ActorBuilder` today mixes shapes with motion facts (scale, hop, cadence, air keys, stride, squash, lanes, top, fold drop, look). M9 splits it: `species/motion.ts` holds a `FollowerMotionSpec` per species (presentation data keyed by content ID, unchanged values), and the `batch` handle holds only geometry. Motion never depends on which draw path is active.

| Module | Owns |
| --- | --- |
| `actors/view.ts` (`ActorsView`) | composition, looks, batches, `update` order, `probeTargets`, `dispose` |
| `actors/fox.ts` (`FoxActor`) | the fox's pose (springs, air, squash, wade) on the fox handle's skeleton, plus its attachments |
| `actors/followers.ts` (`FollowerMotion`) | per-animal memory, hop-in, cheer, scatter, lanes → a `LimbPose` and transform per animal |
| `actors/followerDraw.ts` | `BatchFollowers` (instanced) and `SkinnedFollowers` (pooled per-animal instances) behind one interface |
| `actors/riders.ts` | carried owlets, the parent owl's swoop, owlet calls |

`SkinnedFollowers` uses a pool sized like the batch cap and `poseQuadruped(pose, spec, bones)`, beside `bindQuadruped.ts`. It sets **rest-relative** pitch and yaw per bone (not the one-axis bend `bindQuadruped` applies today), covering gait, airborne and fold. Tests drive rabbit and deer motion specs through gait, airborne and fold states and check the bone rotations.

### 3.6 Audio

`audio/sounds.ts` is the **one resolver**: it reads the audio manifests, checks each `sfx-<id>` names a known recipe, and returns the `SOUNDS` recipe. Both live playback and offline rendering (`AudioEngine.ts:489, 659`) use it; only it imports `SOUNDS`. Ambience and music unchanged. **Load paths:** `manifest.ts` splits its runtime globs by type (`loadManifest('audio')`, `loadManifest('visual')`), so the 3D renderer never carries audio manifests and the audio path never carries visual ones; `assets:check` still validates all of them together. Audio is shared by both renderers, so the audio manifests land on the **2D path too**. WP-0 measures it; if it isn't zero, that's an overrun against decision 8 and goes to the owner with the number (**K9**).

### 3.7 Pinned values

No sim file changes, so GOLDEN and `loop.trace` can't move. Render, terrain and pine parity must pass unchanged (§3.1). Every failure during development is logged in `decisions.md` (R5).

## 4. Work packages

| WP | Scope | Exit |
| --- | --- | --- |
| WP-0 | Baseline at `b631926`: line counts, gzip per load path (3D, 2D), local before-shots at three tiers (never committed), per-entry procedural stats | Numbers in README |
| WP-1 | Handle forms, `acquire`/`release` and atomic tier swap, generators folder and signature, builder-only modules extracted, guard test, `DebugPlace` by form, boot order (§3.1) | Unit tests; render parity unchanged |
| WP-2 | Species: 5 manifests, motion/geometry split, `actors.ts` split, `SkinnedFollowers` + `poseQuadruped`, fox and rabbit fixture swaps | Render parity unchanged; every module ≤ 250 |
| WP-3 | Trees, props, rock, scenery pieces: manifests, kit generators, tree conform (contract v1.1), prop slot, rock fit, views by ID, biome presentation by ID, tree/prop/rock fixture swaps | Pine and render parity unchanged |
| WP-4 | Audio: 41 manifests, `audio/sounds.ts`, split globs; measure 2D | Audio tests unchanged; K9 answered if needed |
| WP-5 | Docs: tech.md §5.10 and file table, asset contract v1.1 (forms, tree material names, rock fit, owl exception), ROADMAP M9 row note, README (yardstick, models, R3) | Docs agree with code |

After each WP: typecheck, affected Vitest, knip.

## 5. Tests

- **Unit:** handle forms; acquire/release counts; tier step-down twice mid-load; teardown mid-load; tree conform (attributes present, burn and wind uniforms bound); prop slot; rock fit; every manifest ID resolves and every generator has a manifest; guard test (builders, barrels, `SOUNDS`); `poseQuadruped` for rabbit and deer through gait, airborne and fold; `FollowerMotion` reproduces today's per-animal transforms on a recorded run; `audio/sounds.ts` for live and offline.
- **Pins:** GOLDEN, `loop.trace` `9975fc25`, render parity, terrain parity, pine parity unchanged, never re-pinned in M9.
- **E2E (CI only; type-check locally):** `e2e/m9-registry.spec.ts`: on a seeded run every drawn actor and scenery piece reports its content ID; each fixture swap (fox, rabbit, tree, prop, rock) draws in its gameplay view, and a skinned follower keeps pace with the line; a seeded run's score and state match the same seed without fixtures.
- **No visible change:** before and after shots at three tiers (local), the M4.5 fidelity checks, the owner's look.
