# Ember Run — M9 Product Spec: Content onto the pipeline

Source of truth for *how*: [`architecture.md`](architecture.md) (kickoff §1, research requests §1.2, boot order §3.1, handle forms §3.2, generators and guard §3.3, authored swap per consumer §3.4, actor split §3.5, audio §3.6, pins §3.7, work packages §4, tests §5). Decisions: [`decisions.md`](decisions.md) (1–12, settled). Contract: [asset-contract.md](../../design/asset-contract.md). Architecture guide: [tech.md §5.10–5.11](../../design/tech.md#510-current-state-and-planned-architecture-work). This doc owns **what must be true at the end and how we prove it**.

Roadmap row: [ROADMAP.md, M9](../../ROADMAP.md). **Every animal, tree, prop, rock refuge, scenery piece and sound effect the 3D game draws or plays becomes a procedural content entry, reached by ID.** Nothing on screen, in the speakers or in a seeded run changes. No design spec or copy pass: M9 adds no UI and no player-facing strings. Its "users" are the player (who must notice nothing), the asset agent (for whom a swap becomes a manifest edit) and the owner (who reviews no-visible-change and the yardstick).

Verification tags (each criterion has at least one):

| Tag | Meaning |
| --- | --- |
| **[Unit]** | Vitest, local (`npm run test:run -- --maxWorkers=3`). Pinned guards: `src/sim/world.test.ts` GOLDEN, `src/game/loop.trace.test.ts` (`9975fc25`), `src/render/three/renderParity.test.ts`, `src/sim/terrainParity.test.ts`, `src/biomes/pine.parity.test.ts`. New or extended: loader (forms, acquire/release, tier swap), generators, guard, tree conform, prop slot, rock fit, `poseQuadruped`, `FollowerMotion`, `audio/sounds.ts`, manifest coverage, boot order |
| **[E2E]** | Playwright in GitHub CI only, **never locally**. One new spec, `e2e/m9-registry.spec.ts`, driven through `?debug=1`, fixed seeds and `__ember.diagnostics().content`. Type-checked locally (`npm run typecheck:e2e`); CI-verified with `gh workflow run ci.yml --ref game/m9 -f grep="m9"` and then the full suite, only when the owner allows a push |
| **[Measure]** | `npm run build` and `gzip -9` per load path (M7 method), `wc -l`, `grep`, `git diff`/`git log -p` against WP-0 (`b631926`) |
| **[Owner]** | The owner's review: local before/after shots (`scripts/*-shots.mjs`, never committed), the M4.5 fidelity checks, and play |
| **[Review]** | Diff or doc check in code review / QA report. `npm run typecheck`, `npm run typecheck:e2e` and `npm run knip` pass after every WP |

**Pinned means pinned.** GOLDEN, `loop.trace` (`9975fc25`), render parity, terrain parity and pine parity are not edited in M9 (`git log -p b631926.. -- <file>` shows no change to a pinned value). M9 touches no file under `src/sim`. A pin failure is a bug to fix, never a re-pin.

---

## 1. Goal

The 3D renderer asks for a content ID and never builds a specific animal or object itself, so replacing a `static` or `skinned` entry with an authored model is a manifest edit, while players notice nothing.

## 2. User stories

1. As a **player**, I want no change at all: the same fox, followers, forest, props, refuges, sounds, frame rate and run for the same seed, on both renderers.
2. As the **asset agent**, I want to replace `fox`, `rabbit`, `deer`, `pine`, `fir`, `aspen`, `boulder`, `log`, `stump` or `refuge-rock` by editing its manifest and adding `.glb` files, with no `src/` change, and to read in the contract exactly what each consumer accepts.
3. As the **asset agent in M16 (A2)**, I want followers already drawn on the fox's skinned path, so my rigged rabbit and deer drop in. I want the contract to tell me plainly that owls wait for the bird binding.
4. As the **owner**, I want before/after evidence that nothing visible changed, and a README that shows the yardstick numbers against their limits, so I can accept the refactor without re-reading the diff.
5. As a **game engineer after M9**, I want a guard test that fails if a view imports a builder, so the rule can't erode.
6. As the **research lane**, I want decisions, defects, effort and pin failures recorded in fixed formats (R1, R2, R3, R5) as they happen.

## 3. Acceptance criteria

### 3.A Baseline (WP-0)

1. Before any code change, the README records at `b631926`: production `src/**` lines (excluding `*.test.*`, `*.fixture.*`), line counts of `actors.ts`, `ThreeRenderer.ts` and `loop.ts`, `gzip -9` totals of the 3D and 2D load paths, and per-entry procedural stats (triangles per tier, draw calls) for every ID in criterion 14. **[Measure]**
2. Before-shots are taken locally at High, Medium and Low, calm and fire-lit, on the same seed and spot, and kept outside the repo. **[Owner]** + **[Measure]** (`git ls-files | grep -iE '\.(png|jpe?g|webp)$'` adds nothing)

### 3.B Handles and loader (WP-1)

3. `ContentModel` is a discriminated union on `form`: `model` (today's `instantiate()`), `batch` (follower geometry only) and `kit` (geometry and material per quality tier; a tree kit holds distance LODs 0–2). Each view picks its path by `form`, never by `motion`. **[Unit]** + **[Review]** (no `any`/`unknown` in the union)
4. `ContentLoader.acquire(id, tier)` returns a handle and increments its count; `release(handle)` decrements and disposes only at zero. `drop` no longer exists. A handle shared by two views stays drawable after one releases it. **[Unit]**
5. **Tier step-down is atomic per consumer:** acquire the new tier, keep drawing the old until it resolves, swap in one frame, then release the old. No frame draws a slot empty. Applies to `model`, `batch` and `kit` alike. **[Unit]** + **[E2E]** (criterion 39f)
6. **Step-down twice before the first resolves:** the consumer ends on the last tier requested; the middle handle is never installed and its count returns to zero. **[Unit]**
7. **Failure on swap:** if the new tier's load fails, the old handle keeps drawing and one error is recorded in `content.errors`. **[Unit]**
8. **Teardown during a load:** a result that resolves after renderer destroy or restart is released and disposed, never installed, and records no error. After destroy every count is zero. **[Unit]**

### 3.C Generators and the guard (WP-1)

9. Generators live in `src/render/three/content/generators/` (`fox.ts`, `followers.ts`, `trees.ts`, `props.ts`, `rock.ts`, `scenery.ts`, `index.ts`), each keyed by a `GeneratorName` from the contract and typed `(ctx, tier, params)`. Builders that were local functions in `props.ts` and `understorey.ts` are moved into builder-only modules; no view module constructs geometry for a content ID. **[Review]** + **[Type]**
10. **Guard test:** fails if any module outside `generators/*` imports a builder module, directly or through a barrel (`species/index.ts` included), or if any module other than `audio/sounds.ts` imports `SOUNDS`. Shown failing once for each rule with a temporary forbidden import (noted in `qa-report.md`, not committed). **[Unit]**
11. Every production manifest's generator exists in the table, and every generator in the table is named by at least one production manifest. **[Unit]** + **[Review]** (`knip` passes)
12. `DebugPlace` previews `model` handles as in M8, and `kit` handles (procedural or authored trees) as lit copies of their first piece (LOD0) at the entry's height, with no rig and no sockets (decision 60). For a `batch` ID it places nothing and records the "not placeable" error once (§4). **[Unit]** + **[E2E]**
13. `DebugPlace` drives placed quadrupeds from the fox's gait solver (`foxGaitPose`: the `foxGait` and `foxLegTarget` functions `FoxActor` runs) instead of M8's preview gait driver, each instance on its own phase of one clock and at least at a trot, so every instance animates even while the fox stands (M8 pm-spec 33d and its `?count=15` check). The preview driver class is deleted and the removal is logged in `decisions.md` (decisions 28, 58). **[Unit]** + **[E2E]** + **[Review]**

### 3.D Manifests

14. Production `content/` holds exactly these entries, one file each, procedural, `"contract": 1`: species `fox`, `rabbit`, `deer`, `owlet`, `parent-owl`; trees `pine`, `fir`, `aspen`; props `boulder`, `log`, `stump`; refuges `refuge-rock`; scenery `shrub`, `tuft`, `trunk`; audio 41 × `sfx-<SoundId>`. Every visual entry is `critical: true`; every audio entry is `critical: false`. `npm run assets:check` passes. **[Unit]** (`manifest.test.ts`: production ID list equals this list) + **[Measure]**
15. `fox`, `rabbit` and `deer` declare `motion: skinned`, `skeleton: quadruped`; `owlet` and `parent-owl` declare `motion: skinned`, `skeleton: bird`. Trees, props, rock and scenery declare `motion: static`. **[Unit]**
16. Stream and meadow refuges, tree cards, sky, ground, water, ridges, impostors, fire, flame, smoke, embers and shadows have **no** entry and stay renderer systems (decision 4). Far rows and impostors that draw a tree read its tree ID. **[Review]**
17. The pine biome's presentation refers to `pine`, `fir`, `aspen`, `boulder`, `log`, `stump`, `shrub`, `tuft` and `trunk` by content ID, not by builder name. **[Unit]** (pine parity unchanged) + **[Review]**

### 3.E Boot order (WP-1, decision 10)

18. `boot.ts` runs in this order under the existing abort race: (1) `stage.ready` resolves every critical visual entry for the starting tier; (2) views receive handles and build meshes in today's allocation and add order and set shadow flags; (3) `compileAsync`. The title screen stays behind the same gate. A unit test with a fake stage records the three steps in order and shows an abort at each step stops the rest. **[Unit]**
19. No visual content is attached after `compileAsync` starts. **[Unit]** + **[E2E]** (`content.preloaded` lists every critical visual ID at the first drawn frame)
20. Audio manifests are never preloaded; nothing in boot awaits them. **[Unit]**

### 3.F Species (WP-2)

21. `src/render/three/actors.ts` no longer exists. `actors/view.ts`, `actors/fox.ts`, `actors/followers.ts`, `actors/followerDraw.ts` and `actors/riders.ts` own what architecture §3.5 assigns, each ≤ 250 lines. **[Measure]** + **[Review]**
22. `species/motion.ts` holds one `FollowerMotionSpec` per follower ID with values equal to today's `ActorBuilder` motion fields; `batch` handles hold geometry only. **[Unit]** (spec values equal a snapshot taken at `b631926`)
23. `FollowerMotion` reproduces today's per-animal transforms and limb poses on a recorded seeded run, frame for frame. **[Unit]**
24. `poseQuadruped(pose, spec, bones)` sets rest-relative pitch and yaw per bone. For `rabbit` and `deer` specs it is tested through gait, airborne and fold, and checks each bone's rotation. **[Unit]**
25. `BatchFollowers` and `SkinnedFollowers` sit behind one interface. `SkinnedFollowers` pools instances up to the batch cap and allocates nothing per frame after warm-up. **[Unit]** + **[Review]**
26. With procedural entries the followers draw through `BatchFollowers`; with a `skinned` `model` handle they draw through `SkinnedFollowers`. The choice comes from the handle's form alone. **[Unit]**
27. `ThreeRenderer.ts` and `loop.ts` end at or below their WP-0 line counts. **[Measure]**

### 3.G Trees, props, rock and scenery (WP-3)

28. `Forest`, `PropsView`, `UnderstoreyView` and the backdrop take `kit` handles by ID and keep their instancing, burn colouring, wind and depth material. Render and pine parity are unchanged. **[Unit]**
29. **Tree conform:** an authored `static` tree becomes a `kit` with transforms baked, meshes merged per material, `aPart` from material names `trunk` and `foliage`, `aAnchor` at the trunk base and `aCard` zero. Burn and wind uniforms are bound. One quality tier's file serves all three distance LODs. A tree with a material named anything else fails with the §4 message. **[Unit]**
30. **Prop slot:** an authored `static` prop is merged into the packed instanced mesh as its own kind slot, with its contact shadow. `boulder` keeps its three variants inside one entry. **[Unit]**
31. **Rock fit:** an authored `static` rock is scaled to each refuge definition's footprint and height by bounding box and seated on the ground; two definitions of different size give two different scales. The procedural rock keeps its per-definition shape. **[Unit]**

### 3.H Authored swap per consumer (fixtures, dev and test builds only)

32. Fixtures for the swaps come from `npm run assets:fixtures` and stay under `content/fixtures/` and `assets/fixtures/`: the M8 `test-quadruped`, the M8 `test-crate`, plus a static tree (materials `trunk` and `foliage`) and a static rock. A re-run is byte-identical. After `npm run build`, `dist/` contains no `.glb` and no fixture ID. **[Measure]**
33. Each swap is selected by `?debug=1&swap=<id>:<fixture-id>` (§4) and draws in its **gameplay view**, not the debug placement: `test-quadruped` as `fox`; `test-quadruped` as `rabbit`; the static tree as `pine`; `test-crate` as `log`; the static rock as `refuge-rock`. For each, `content.drawn[<id>].kind` is `authored`, the instance count is > 0 and `content.errors` is empty. **[E2E]**
34. With `test-quadruped` as `fox`, `FoxActor` attaches the snout and ember socket to the handle's bones and the fox keeps the production look uniforms. **[Unit]** + **[E2E]**
35. With `test-quadruped` as `rabbit`, every skinned rabbit stays within 0.05 m of the x its batch twin would draw at, sampled over 60 drawn frames, and its sampled bone rotation changes between frames. **[E2E]**
36. A seeded run with any swap gives the same score, distance, animals saved and run-end cause as the same seed with no swap. **[Unit]** (headless replay) + **[E2E]**
37. **Owl exception:** an entry for `owlet` or `parent-owl` with `source.kind: authored` fails `assets:check` with the §4 message, and so does an authored `shrub`, `tuft` or `trunk`. The contract, README and ROADMAP M9 row state both exceptions and their milestones (M16 A2; M16.1). **[Unit]** + **[Review]**
38. `deer` accepts a skinned model on the same path as `rabbit` (unit-tested with the fixture spec swapped to `deer`); `boulder` and `stump` accept a static model on the same path as `log`. **[Unit]**

### 3.I E2E (`e2e/m9-registry.spec.ts`)

39. One `test.describe.serial` per journey, Low unless the tier is under test, fixed seed, no screenshots. Through `__ember.diagnostics().content` it asserts:
    - (a) on a seeded run with no swap, every visual ID in criterion 14 that the scene draws appears in `content.drawn` with `kind: procedural`;
    - (b) `fox`, `rabbit` and `pine` report `form` `model`, `batch` and `kit`;
    - (c) each swap in criterion 33;
    - (d) the follower pace check in criterion 35;
    - (e) the seeded outcome check in criterion 36;
    - (f) at High, Quality → Low via the settings UI mid-run: every drawn entry's `tier` becomes `low` and `missingFrames` stays 0;
    - (g) `content.errors` is empty and the page logs no console or WebGL error.
    **[E2E]**
40. The existing seeded E2E suite passes unchanged on CI. **[E2E]**

### 3.J Audio (WP-4)

41. `content/audio/` holds 41 entries, `sfx-<SoundId>`, one per `SoundId`, no more and no fewer. **[Unit]** (set of IDs equals `SoundId`)
42. `audio/sounds.ts` is the only resolver: it reads the audio manifests, checks each names a known recipe, and returns the `SOUNDS` recipe. An audio entry naming an unknown recipe is a load problem with one error, never a throw. **[Unit]**
43. Live playback and offline rendering (`AudioEngine`) both go through `audio/sounds.ts`. For every effect, the offline render through the resolver equals the render from the recipe directly, sample for sample. Existing audio tests pass unchanged. **[Unit]**
44. Ambience beds and music have no entries and are unchanged (`git diff b631926 --` their modules shows no behaviour change). **[Review]** + **[Unit]**
45. `manifest.ts` exposes `loadManifest('audio')` and `loadManifest('visual')`; the 3D chunk carries no audio manifest and the audio path carries no visual manifest. `assets:check` still validates all of them together. **[Measure]** (`grep` of built chunks) + **[Unit]**

### 3.K Pins, yardstick and no visible change

46. GOLDEN, `loop.trace` (`9975fc25`), render parity, terrain parity and pine parity pass with their kickoff pins after every WP and are never re-pinned. `git diff b631926 -- src/sim` is empty. **[Unit]** + **[Measure]**
47. The render parity trace harness calls the new module methods under the same logical labels, and its digests are unchanged. **[Unit]** + **[Review]**
48. Production `src/**` grows ≤ 2% net over the WP-0 count. **[Measure]**
49. No new module is over 250 lines. **[Measure]**
50. The 3D load path grows ≤ 3,000 B `gzip -9` over WP-0. **[Measure]**
51. The 2D load path is unchanged, and `git diff b631926 -- src/render/pixi` is empty. If the audio manifests make the 2D path grow, the README records the byte delta and the owner's answer to **K9** is a numbered row in `decisions.md` before M9 closes. **[Measure]** + **[Owner]**
52. Any yardstick overrun is reported in the README with its number and reason and taken to the owner; none is assumed accepted. **[Review]**
53. After-shots match the before-shots (criterion 2) at all three tiers, calm and fire; the M4.5 fidelity checks pass; the owner sees no change in play. **[Owner]**
54. Reduced motion, reduced flash and the 2D renderer (explicit or fallback) behave exactly as at `b631926`. **[E2E]** (existing specs) + **[Owner]**

### 3.L Docs (WP-5)

55. `asset-contract.md` becomes **v1.1** (additive; entries keep `"contract": 1`), with a changelog row covering: handle forms per consumer, tree material names `trunk`/`foliage`, rock fit, the owl and understorey/backdrop exceptions, and the **replacement rule** (an authored asset that passes the gate at every tier replaces the procedural one, which is deleted with its tests in a reviewed follow-up; Low is a lighter version of the same asset). `contract.test.ts` checks the new names. **[Unit]** + **[Review]**
56. tech.md §5.10 describes the shipped state, says the registry rule covers the 3D renderer only (decision 1), and §5.11 / §5.11.1 replace `actors.ts` and `ACTOR_BUILDERS` with the new modules and generators. **[Review]**
57. The ROADMAP M9 row notes the Pixi scope and the owl exception, and gets ✅ at close. ASSET_ROADMAP A2 (or the M16 row) logs the follow-up: delete the batch path and its tests once A2 has replaced rabbit, deer and owlet. **[Review]**
58. `docs/milestones/m9/README.md` records WP-0 and final numbers for every yardstick line, hub and `actors/*` line counts before and after, per-entry stats, and a short "Swapping a model after M9" walkthrough per consumer. **[Review]**

### 3.M Research records (R1, R2, R3, R5)

59. **R1:** every row in `decisions.md` uses `# | Decision | Options considered | Why | Raised by | Kind | Supersedes`, with **Raised by** and **Kind** from the R1 vocabularies. Every removal (no-dead-code rule) is a row. **[Review]**
60. **R2:** `qa-report.md` has a defect ledger table with one row per defect found in M9: milestone, finder, stage found, severity, area, escaped-to, fix commit. If none, the table says so. **[Review]**
61. **R3:** the README records start and end dates, owner hours (estimate), number of agent sessions, models used, and number of review/fix loops. **[Review]**
62. **R5:** every GOLDEN, trace or parity failure during M9 development is a row in `decisions.md`: which test, the triggering change, real regression or expected re-pin (in M9, always regression), and the fix commit. If none occurred, `decisions.md` says so. **[Review]**

## 4. Content spec

**None player-facing.** `src/copy.ts` is untouched (`git diff b631926 -- src/copy.ts` empty).

**URL param:** `swap=<id>:<fixture-id>[,<id>:<fixture-id>…]`, only with `?debug=1` and only in dev and test builds (the fixture glob is DEV-only). Without `debug=1` it is ignored. An unknown ID, an unknown fixture or a form the consumer can't accept records one error and leaves the procedural entry drawing.

**Debug hook** (`ThreeDiagnostics.content`, extends M8's block, plain data): `drawn: Record<string, { form: 'model' | 'batch' | 'kit'; kind: 'procedural' | 'authored'; tier: QualityTier; instances: number; missingFrames: number }>`. The 2D diagnostics stay `{ kind: '2d' }`.

**Messages:**

| Case | Exact template |
| --- | --- |
| Not placeable | `Content id "rabbit" is a batch; only models and kits can be placed` |
| Authored bird | `<json>: authored "owlet" needs the bird binding (M16 A2); contract v1.1 accepts procedural birds only` |
| Authored scenery | `<json>: authored "shrub" has no consumer until M16.1; contract v1.1 accepts procedural scenery only` |
| Tree material | `<glb>: tree material "bark" is not "trunk" or "foliage"` |
| Unknown sound recipe | `<json>: sound "sfx-nope" names no recipe` |
| Swap rejected | `Swap "rabbit:test-crate": rabbit accepts a skinned model, got static` |
| Unknown swap fixture | `Unknown swap fixture "nope" for "fox"` (Architect, QA finding 4) |

## 5. Edge cases

| Case | Required behaviour |
| --- | --- |
| Tier steps down twice before the first load resolves | Ends on the last tier; middle handle never installed (criterion 6) |
| New tier fails to load | Old handle keeps drawing; one error (criterion 7) |
| Restart or destroy while a handle loads | Late result released, not installed, no error (criterion 8) |
| Two views share one handle; one is torn down | The other keeps drawing (criterion 4) |
| Critical visual entry fails at boot | Existing 3D → 2D fallback with `notice: 'fallback2d'` (M8 rule) |
| Abort during any boot step | Later steps don't run (criterion 18) |
| Authored owl or understorey entry | `assets:check` fails (criterion 37) |
| Authored tree with other material names | `assets:check` or conform fails with the tree-material message |
| `swap=` without `debug=1`, or in a production build | Ignored |
| 2D renderer | No content code runs for visuals; audio resolves through `audio/sounds.ts` as on 3D |
| Audio unlocked late or muted | Same as `b631926`; no manifest is awaited |
| Reduced motion / reduced flash | Unchanged |

## 6. Out of scope

| Item | Why |
| --- | --- |
| Pixi (2D) on the registry | Decision 1: Pixi keeps its painters, byte-identical |
| Authored audio (decode, streaming) | M8 decision 5; decision 6 |
| `parts` runtime adapter | Built with its first crowd consumer (M22–M24) |
| Bird binding, authored owlet and parent owl | M16 A2 builds it with the first rigged owl |
| Authored path for understorey and backdrop pieces | Waits for M16.1's forest-floor system |
| Any authored production asset; deleting procedural versions | No asset ships in M9; the asset lane starts with A1 |
| Deleting the instanced follower batch path | After A2 replaces all three followers (M16) |
| Final budgets | M12; contract budgets stay provisional |
| Generic hazard, carry and system seams; the proof game | M9.5 (kernel.md) |

## 7. Open questions

None blocking. **K9** is answered by measurement: if WP-4 shows the audio manifests grow the 2D load path, the owner decides with the number (criterion 51).
