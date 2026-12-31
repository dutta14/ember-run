# M9.985: One skeleton for every animal

**Status:** ✅ closed 2026-12-31 · **Branch:** `game/m9.985` (also carries M9.982's rock round 3, [decision 2](decisions.md)) · **Record:** full ([decision 1](decisions.md))

## Scope

Rabbits, deer and the owlet move onto the standard skeletons with real gaits: the rabbit gains legs and bounds, the deer walks and trots on planted hooves, and the owlet poses through the bird skeleton. Every follower state is posed through bones, procedural bodies live in one place, and P12–P19 are fixed. See the [ROADMAP row](../../ROADMAP.md) and the [architecture](architecture.md).

**Out:** authored animal models and smooth skinning (M16 A2); the parent owl's skeleton (M16 A2); the performance phase's final measurement (M24.2–M24.4, D21).

**Exit test** (ROADMAP): the owner, comparing side by side, says the rabbit hops and the deer walks like animals, feet planted, not sliding; the owlet's and the parent owl's faces read as an owl's from every angle in the studio. P16–P19 meet their done-when. A riding owlet's feet stay on the fox's back through every fox pose over 60 frames. The rabbit shows four legs. No leg-body gap in any pose. Feet stay planted within a set distance over 60 frames. `test-quadruped` is posed by the same code as the procedural rabbit. The owlet plays every state through the bird skeleton with its head held steady. A guard keeps procedural bodies private. GOLDEN and every other parity hash unchanged. Each tier holds its frame target at maximum followers (Low may keep the batch). All tests pass; bundles reported.

## Kickoff checks

| Check | Result |
| --- | --- |
| Polish roadmap | P12–P19 owned here ([decision 8](decisions.md)) |
| Research requests | None name M9.985 |
| Should it stay? | Yes: the owner asked for it (2026-12-28, 2026-12-29) |
| Owner questions | Taken as defaults; the owner previews on localhost when done ([decision 2](decisions.md)) |

## Plan

[architecture.md](architecture.md) §5: WP-0 the rock's round 3; WP-1 to WP-6 the build; WP-7 the owner's preview, then the re-pin; WP-8 closeout.

## Evidence

### Pins (before WP-1)

Commit `56b3a96`: `renderParity.test.ts` gains two digests per phase, pinned against untouched code ([decision 13](decisions.md)). **Fox** hashes the fox root's subtree (transforms, geometry, materials, uniforms); **world** hashes the scene minus the actors group, plus the call and GL trace. Ids are numbered by traversal, so a follower built from more objects can't shift them. The whole-scene phase hashes can't tell the fox from a follower, so these two are what "the fox's parity" and "nothing else moved" are checked against while the follower phases wait for the re-pin.

Baseline: `loop.ts` 239 lines, `ThreeRenderer.ts` 197. Bundles (kB, gzip): `index` 303.28 (97.52), `ThreeRenderer` 980.84 (295.11), `gltf` 53.17 (16.03), `diagnostics` 7.89 (3.70), `budgetProbe` 3.82 (1.80), `perimeter` 3.03 (1.58).

### WP-1: procedural bodies in one place

Each body moved with `git mv` (no code change) to `src/render/three/content/generators/procedural/<species>/body.ts`: `fox`, `rabbit`, `deer`, `owlet` and `parent-owl`. The owls' shared plumage and head (`owletColors`, the down painter, `head`, `lowerBeak`) went to `procedural/owl/head.ts`. Shared motion and skeleton modules (`species/kit`, `gait`, `foxSkeleton`, `deerFrame`, `motion`, `owlMotion`) stay in `species/`. The value pins keep their kickoff keys and re-point only their imports.

**Guard** (`generators.guard.test.ts`, criteria 1–2): every file under `procedural/` is a builder. Outside `generators/`, nothing may import one. Inside `generators/`, only the content entries (`fox.ts`, `followers.ts`) may. A species folder may not import another species' folder, except the shared `owl/` kit. The fixture plants three bad imports (a non-entry generator, an actor module, deer → rabbit) and one allowed import (owlet → `owl/`), and checks the folder list.

**Scratch-copy delete** (criterion 3; a copy outside the checkout, `npx tsc --noEmit`):

| Folder deleted | Production files with errors | Test files with errors (they pin that body) |
| --- | --- | --- |
| `procedural/deer/` | `generators/followers.ts` only | `species.test.ts`, `valuePins.moved.test.ts` |
| `procedural/rabbit/` | `generators/followers.ts` only | `species.test.ts`, `valuePins.moved.test.ts`, `s1Contract.test.ts` |
| `procedural/fox/` | `generators/fox.ts` only | `species.test.ts`, `valuePins.moved.test.ts`, `contract.test.ts` |
| `procedural/owlet/` | `generators/followers.ts` only | `species.test.ts` |
| `procedural/parent-owl/` | `generators/followers.ts` only | `species.test.ts` |

**Parity** (criterion 4): every whole-scene phase hash, the fox digests and the world digests are unchanged in the WP-1 commit. The full suite passes.

### WP-2: rigid-skinned rabbit and deer

`content/rigidSkin.ts` builds a body from pieces, each weighted 1 to one standard bone ([decision 3](decisions.md)), merged into one `SkinnedMesh` plus one hull. `procedural/rabbit/body.ts` (`rabbitRig`) and `procedural/deer/body.ts` (`deerRig`) build on the contract's quadruped bones (with `tail_0..n`), and `generators/followers.ts` `followerModel` hands them to the loader as models, so both go through the skinned pool (`followerDraw.ts`, M9 decision 2). The owlet and parent owl stay batched for now.

- **Rabbit (P14):** four legs. Each foreleg is an upper cylinder and a paw; each hind leg is a haunch on `hind_upper` (a teardrop lofted along the femur, [decision 29](decisions.md)), a shank on `hind_lower`'s parent span and a long foot ([decision 10](decisions.md)). The fore paw is below the outline's `minPart`, so it has no hull.
- **Deer (P13):** shoulder caps (`ico(1)`) and hind thighs (a loft, [decision 29](decisions.md)) close the gap where the legs meet the body. The cap paint is the torso's, blended to the coat below the belly line.
- **Ears:** a spec-level ear set (decision 16). The rabbit's rest and run lay-back keep their S1 contract test, now on the rig's `ear_r`/`ear_l` bones.
- **Budgets:** rabbit 662 triangles, deer 1036 ([decision 14](decisions.md), [29](decisions.md)).
- **Tests:** `species.test.ts` checks the bone table against `QUADRUPED_BONES`, one weight of 1 per vertex, the rabbit's four two-piece legs, the budgets and the deer's height. `poseQuadruped.test.ts` covers the ear set.

**Parity:** the fox digests and the world digests hold. The whole-scene phases and the leak snapshot move. They waited in `PENDING_REPIN` ([decision 15](decisions.md)) and were re-pinned at `2d992c3` after sign-off.

| Pin (re-pinned at `2d992c3`) | Pinned (old) | At WP-2 |
| --- | --- | --- |
| `build` | c630cf371806f60c | ee7462ffb7cbee38 |
| `destroy` | 3d1ffb20e9a75469 | e84e653365b6ca2b |
| `over` | adddbf3b0a5a6460 | 9c27ce321aabf231 |
| `play` | 79addb293e977e26 | 5d25ad3ad094a41e |
| `reduced` | dc642d44f7afb429 | 98870e92ad33439d |
| `restart` | b5083e83a7f24c50 | b9cbe03d8022602b |
| `tiers` | 5e764bd917c12441 | 0fd81eac0bd338ef |
| `title` | 93be9d9ba5506bdc | 4cdc756c4b0c6c67 |
| leak | 101 reachable, 101 disposed | 92 reachable, 92 disposed |

These values are recorded at WP-2; later WPs move them again. The re-pin takes whatever the tree gives after sign-off.

`scripts/m9985-shots.mjs` takes studio close-ups (`node scripts/m9985-shots.mjs http://localhost:5191/ <label>`; `ANIMALS`, `STATES`, `TIMES`, `VIEWS`, `TIER`) into `scripts/out/m9985/<label>/`.

### WP-3: the shared planted-feet gait

- **Solver:** `content/legSolver.ts` (`bindGait`, `solveGait`, `steadyHead`) reads each leg's hip, sole and two lengths from the bones of the copy it poses, and drives every follower with a `FOLLOWER_RIG` gait through `poseQuadruped` (no species branch). It uses the fox's own `legIK` and `pawPath`; the fox's code is untouched ([decisions 13, 18](decisions.md)).
- **Gaits:** `FOLLOWER_GAIT_3D` (`config/look/actors/rig.ts`, meta in `rig.meta.ts`, studio prefix `followerGait`) holds the slow, fast-at-the-switch and flat-out keys per species: the rabbit hops, then half-bounds; the deer walks (lateral sequence, LH → LF → RH → RF), then trots. `species/followerGait.ts` switches with hysteresis and blends the keys. Speeds are in the animal's units, so stride × cadence is the ground speed.
- **States:** `followerStates.ts` runs following, joining, wading and fear through the gait for the gait species; the jump keys and the lying fold blend over the solved legs; wading lowers the body and shortens the stride; the head steadies against the body's pitch, with the deer's walk nod ([decision 17](decisions.md)).
- **Studio:** a **Walk** state at 1.5 m/s for the rabbit and deer; the gait values under Movement; the superseded swing values excluded ([decision 19](decisions.md)).
- **Tests:** `legSolver.test.ts`: planted feet for the rabbit, deer and `test-quadruped` at 0, 8 and 16 m/s and S = 1, 1.9, 2.2 (criterion 18); ±20 % leg bones (19); the rabbit's bound order, flight and spine (20); the deer's walk, trot pairs and switch without flicker (21); stride × cadence within 2 % (22); the head within ±3° (24); wading (30). Fox and world digests hold.

### WP-4: the bird skeleton, P12, P15, P17

- **Bird binding:** `content/bindBird.ts` binds a rig by `BIRD_BONES` names and throws naming a missing bone (criterion 33); `beak_lower` is optional (asset contract §6, changelog 2.2, `scripts/assets/checks.ts`). `poseBird` turns the head (look, call, steadying), opens the lower beak, raises and closes the wing stubs, and folds the legs under a sunk body for the perch ([decision 23](decisions.md)).
- **Owlet:** `procedural/owlet/body.ts` `owletRig` builds the chick on the bird skeleton (≤ 240 triangles); it goes through the skinned pool (`followerDraw.ts` picks the bird poser from `FOLLOWER_RIG.owlet`). The studio stage reads model-form followers' copies (`meshesOf`, `bodyAt`, `extentOf`). The parent owl stays batched (decision 5).
- **P12:** the face plate is a shallow dome, `discR` × `FACE_PLATE`, 0.026 deep, on both owls ([decision 20](decisions.md)).
- **P15:** riders sit on `socket_back`; the feet stay within 0.015 m × S of the seat through run, jump, land and wade at S 1, 1.9 and 2.2 (`bindBird.test.ts`); riding wings open `rideWing`, carried ones echo the parent's beat × `carryFlap` ([decision 22](decisions.md)).
- **P17:** one power beat, then the climb-out from 0.93 s, continuous across the switch ([decision 21](decisions.md); `species.test.ts`).
- **P18:** `BEAK_HINGE[2]` is read (a test moves it and the hinge follows; decision 22).
- **Pins (re-pinned at `2d992c3`):** `riders.pin.test.ts` held `swoop` (P17) and `carried` (P15) in its own `PENDING_REPIN`, beside render parity's `phases` and `leak`. Fox and world digests hold.

### WP-5: P16, P18, P19

- **P16:** the ember, soak sheen and contour `maxL` values are inlined when a look is built and join its program key ([decision 25](decisions.md)); the registry lists them under the animals that draw them, no longer `BAKED`. `registry.test.ts` changes each through `setValue` and sees the rebuilt look's shader text and key change, with no reload (criterion 45); `shownDrawn.test.ts` passes with them listed (46).
- **P18:** done at WP-4 (`BEAK_HINGE[2]` is read; decision 22).
- **P19:** `ActorsView.reset()` puts the fox, followers, riders, water, effects, looks and uniforms back as built ([decision 26](decisions.md)). The studio replays on the reset view, with no fresh view per replay. `stage.test.ts` plays the fox's jump, then replays every state of every animal 120 steps on the reset view and checks each step's signature (matrices, instance buffers, uniforms) against a freshly built stage (criteria 49, 50); it fails with the old reset.
- **Pins (re-pinned at `2d992c3`):** the fox's phases after its first reset move with the gait-phase reset. They waited in `PENDING_REPIN` as `foxReset` (decision 26, accepted by the architect; the owner sees it at the preview). The world digests hold.

| Fox phase (re-pinned at `2d992c3`) | Pinned (old) | Now |
| --- | --- | --- |
| `over` | 9eb93c59e72fef8c | beac991ef99622dc |
| `play` | ade0b9c3794ea082 | aa5329a9db3ed363 |
| `reduced` | a253cd89fb01dfbe | 914445590cd244cb |
| `restart` | 90593b0572b983cb | eff194296e220a3a |
| `tiers` | 38e8a2b74d3206e8 | 914756785c7cb800 |

### WP-6: the frame budget at maximum followers

- **Scene (criterion 56):** seed 3, autopilot to the first rock until the line is full (six: rabbit, rabbit, rabbit, deer, rabbit, rabbit; t ≈ 60.8 s, fox x ≈ 707), the line gathered behind the fox so all six are on screen, an owlet riding the fox and a second owlet fetched by its parent beside it (the swoop), then 2.2 s of play, the overlay read and `timeRender` for 2 s. `node scripts/m9985-perf.mjs <url> <label>` with `RIDER=1`; readings in the gitignored `scripts/out/m9985/perf/`.
- **Machine:** Apple M1, 8 cores, 8 GB; headless Chromium 161, ANGLE Metal; 1280×720 at DPR 2; production builds (`vite preview`) of the baseline `d7b0c72` and of WP-5 `72428af`, run alternately, three pairs per tier.

| Tier | Draws before → after (target) | Triangles before → after (target) | p95 ms before | p95 ms after | Median Δ p95 |
| --- | --- | --- | --- | --- | --- |
| High | 70 → 65 (84) | 135.3k → 137.9–140.2k (285.6k) | 35.8, 31.4, 32.9 | 37.0, 28.9, 32.8 | **−0.1** (pairs +1.2, −2.5, −0.1) |
| Medium | 63 → 59 (71) | 82.2–82.8k → 84.7–85.2k (152.4k) | 28.3, 21.1, 25.9 | 25.8, 20.3, 27.8 | −0.8 (−2.5, −0.8, +1.9) |
| Low | 44 → 40 (47) | 36.0k → 39.5–39.7k (53.8k) | 17.4, 14.8, 16.4 | 16.1, 16.3, 16.8 | +0.4 (−1.3, +1.5, +0.4) |

- **Criterion 57:** every tier is inside its draw and triangle targets, and the High p95 is within +1.0 ms of the baseline (median −0.1 ms; single pairs on this machine vary by ±2.5 ms). The line-only scene (no riders) gives the same picture: seven High pairs, median +0.3 ms.
- **Criterion 58, the Low path:** skinned everywhere ([decision 27](decisions.md)); `e2e/m9985-skeletons.spec.ts` pins it. Low on the phone is not yet measured (Q1).
- **Bundle (criterion 65):** `index` 303.28 / 97.52 kB unchanged; `ThreeRenderer` 980.84 / 295.11 → 999.91 / 301.85 kB (raw / gzip), +6.7 kB gzip on the load path ([decision 28](decisions.md)).

### WP-7 prep: the owner's side by side

Images are in the gitignored `scripts/out/m9985/` (never committed):

- **Studio, every animal and state:** `side/index.html` shows 100 pairs, before (`d7b0c72`, the baseline, in a worktree's studio) beside after, side-on and three-quarter, at 35 % and 85 % of each state (`ROOT=<baseline checkout> node scripts/m9985-shots.mjs <studio> <label>`). The rabbit and deer gain a **Walk** state, which has no before. The rabbit and deer pairs were re-shot after the thigh change ([decision 29](decisions.md)).
- **Game, every tier:** `game/seed3-*.png` and `game/seed20261225-*.png` show the WP-6 scene (a full line and a riding owlet), before beside after, on High, Medium and Low.

**Preview (owner):**

- **Game on :5199 (this checkout):** `http://localhost:5199/?seed=20261225`, `?seed=20261226` and `?seed=20261227`. Add `&debug=1` for the frame budget overlay. Seed 3 is the WP-6 scene.
- **Studio on :5191:** `http://localhost:5191/`. Pick Rabbit, Deer, Owlet or Parent owl, then each state (Walk, Run, Jump, Wade, Huddle, Fear, Climb out, Cheer; the owlet's Picked up; the parent's Swoop). The gait and pose sliders are under Movement.

The re-pin (criterion 60) came after sign-off, in one commit (WP-7 below).

**Criterion 61, the extra conditions:** `scripts/out/m9985/c61/index.html` shows 12 more pairs (before `d7b0c72` | after), with each animal in Run (the parent owl in Swoop), side-on at 35 %:
- the fire light (`LIGHT=fire`);
- 2× (`DPR=2`; the 100 studio pairs are 1×);
- the phone, 390 × 844 at Low (`SIZE=390x844 TIER=low`).

`scripts/m9985-shots.mjs` gained `LIGHT`, `DPR` and `SIZE` for these. The game pairs on every tier are under `game/`. Reduced motion and reduced flash aren't shot: the studio stage fixes both flags off (Still weak).

### WP-7: owner sign-off and re-pin

- **Sign-off:** the owner approved the preview on 2026-12-31 (*"yeah looks good"*). [Decision 30](decisions.md) records it, covering the look and motion, the re-pin, the bundle and the defaults.
- **Re-pin (criteria 41, 60):** commit `2d992c3` changes only `renderParity.test.ts` and `riders.pin.test.ts`. It clears both `PENDING_REPIN` sets and re-pins to the tree's current values. Its message gives the reason, the sign-off date and every hash before → after.
  - Render-parity phases: `build` 1d5974790ae4a795, `destroy` c6899be6183b9616, `over` f8ee342745841574, `play` aaadd57bf6790999, `reduced` 059cac8fd25954d3, `restart` 9dc1ece8d73a14d3, `tiers` c982040834c2d832, `title` fec0d251ee8879cf.
  - Leak: 89 reachable, 89 disposed.
  - The fox's `foxReset` phases ([decision 26](decisions.md)) take the values in the WP-5 table.
  - `riders.pin` `swoop` 7672b4de620bceef and `carried` eaf2e447905e34f1.
  - The world digests, GOLDEN, the sim and terrain pins and the value pins don't move.
- **State poses (criteria 27, 28):** `stage.test.ts` "follower state poses" drives every studio state of the rabbit and the deer at 60 Hz through the real `ActorsView`. For each state it reads the skinned copy's bones and checks:
  - every bone is finite;
  - at least one bone is ≥ 5° off following (Run) at the same time;
  - Picked up is unreachable for both, not a default pose.

  The per-frame limit is checked next.
- **Per-frame limit (criteria 28, 29; [decision 31](decisions.md)):** `followerTurns.test.ts` steps every rabbit and deer studio state, and every state change the sim makes (Run to Huddle, Fear, Wade and Walk; Wade and Walk to Run; Huddle to Cheer and Fear; Cheer to Climb out), at 60 Hz through the real `ActorsView`, and checks the largest bone turn between frames. The limit is 30°; a rabbit frame on the fast bound is held to that bound's own worst at the same speed, solved off the stage (75.3° at run speed). The test fails on the old code.

  | Largest turn per frame | Before | After |
  | --- | --- | --- |
  | Rabbit Jump | 118.7° | 67.4° (Run itself: 62.5°) |
  | Rabbit Huddle → Cheer | 145.0° | 12.3° |
  | Rabbit Huddle → Fear | 175.0° | 70.2° (Fear itself: 70.2°) |
  | Deer Jump | 45.5° | 28.6° |
  | Deer Huddle → Cheer | 171.1° | 28.6° |
  | Deer Huddle → Fear | 147.9° | 28.6° |
  | Every other deer state and change | ≤ 28.6° | ≤ 28.6° (the ear flick) |

  No render or rider pin moved, so there is no re-pin. `ThreeRenderer` is 302.58 kB gzip (+0.53).

### R2 fix pass (code review and QA defects)

- **Riders on an authored fox's `socket_back` ([decision 34](decisions.md), `e9ebc65`):** the seat now goes through the socket's full rest frame, read with the body's pose neutralised, at build and after a tier swap. ★`fox.test` "seats the riders where the procedural fox does on an authored fox fitted to a non-unit scale with a turned socket" and "keeps that seat after a tier swap made while the body is pitched and squashed" match the procedural fox's seat matrices to 1e-4; both fail on the old code (0.13 m off), and the second also fails without the neutralised body. No pin moved.
- **Leg-body gap (criterion 14; R2 rows 1, 2; `da78d11`):** measured with QA's `legGap.fixture` (bound 2 mm × S).

  | Where | Before | After |
  | --- | --- | --- |
  | Deer, lying-down fold (model units, per unit of scale) | 76.4 mm | 0 |
  | Deer, sheltered in the view, S 1 | 0.145 m | 0 |
  | Rabbit gait, S 1 / 1.9 | 6.99 / 12.83 mm | 0 / 0 |
  | Rabbit running in the view (following, committed, scattered, fled) | 7.6–11 mm | 0 |

  Close-ups, before (left) against after (right): `scripts/out/m9985/fix-close/deer-before-after.png` (huddle, side and rear) and `rabbit-before-after.png` (run at four phases); single shots beside them.
- **Re-pin (`c133a93`, its own commit):** `over` f8ee342745841574 → bab1188d4ab686f2, `play` aaadd57bf6790999 → 1c7ed83cdbe695d5, `reduced` 059cac8fd25954d3 → ab9d4e21b19bd853, `restart` 9dc1ece8d73a14d3 → 0c64faaeddd105a5, `tiers` c982040834c2d832 → 0b75b4e19b7d306d, `title` fec0d251ee8879cf → d0fe07fde569031f. `build`, `destroy`, the fox subtree, the leak, `riders.pin`, GOLDEN and the value pins hold.
- **Fixture artefact (R2 row 3):** recorded as [decision 36](decisions.md); its relative test is unchanged.
- `ThreeRenderer` is 302.62 kB gzip (+0.04).

## Criteria ledger

The engineer's ledger at sign-off; QA re-checks it. ★ means a test added in this milestone.

| # | Status | Where |
| --- | --- | --- |
| 1–4 | Done | ★`generators.guard.test` (planted imports); WP-1 (scratch delete, parity unchanged at `56b3a96`/`bb74c4e`) |
| 5–7, 9 | Done | ★`species.test` (skeleton, weight 1 per vertex); `followerDraw` skinned pool; the batch channels are deleted and knip passes; the parent owl stays batched |
| 8 | Done, by decision | Budgets rabbit 662 and deer 1036 ([decisions 14](decisions.md), [29](decisions.md)); owlet ≤ 240; parent owl ≤ 640 |
| 10–13 | Done | ★`species.test` (four legs); close-ups (`side/pairs`); owner preview ([decision 30](decisions.md)) |
| 14 | Done (R2 fix pass) | ★`legSolver.test` and ★`view.m9985.test` (QA) measure it; R2 rows 1 and 2 fixed ([decisions 33](decisions.md), [35](decisions.md)), the `it.fails` now pass as `it`; the `test-quadruped` stays relative ([decision 36](decisions.md)) |
| 15 | Done | Close-ups (deer, every state); preview |
| 16, 18–22, 24, 30, 32 | Done | ★`legSolver.test` (criteria 18–22, 24, 30, 32) |
| 17, 59 | Done, by decision | The fox keeps its own solver; its parity moved only with P19's reset ([decision 26](decisions.md), accepted, re-pinned in `2d992c3`); GOLDEN, sim, terrain and value pins hold; `src/sim` and `src/agents` have no diff |
| 23, 31, 35, 39, 40, 43, 48, 55 | Done | Close-ups, game pairs and the owner's preview ([decision 30](decisions.md)) |
| 25 | Done (QA) | ★`view.m9985.test` (QA): riding both ways and the swoop's carried phase, within ±3° |
| 26, 36, 37 | Done | Review: `steadyHead` adds to each state's head pose; the parent owl's batch path; riders on `socket_back` (WP-4) |
| 27 | Done | ★`stage.test` "follower state poses"; Picked up unreachable for the rabbit and deer. The studio has no Joining state; Run covers following |
| 28 | Done | ★`stage.test`: ≥ 5° off following and finite; ★`followerTurns.test`: the per-frame limit in every state ([decision 31](decisions.md)) |
| 29 | Done for every change | ★`followerTurns.test`: every sim state change and the jump, within 30° (the deer) or the rabbit's own fast bound; that bound itself passes 30° (Still weak, [decision 31](decisions.md)) |
| 33, 34, 42, 44 | Done | ★`bindBird.test` (missing bone, `beak_lower` optional, look-around, call, flap, perch, P12 plate and `discR`, P18) |
| 38 | Done | ★`bindBird.test` (lowest foot within 0.015 m × S, at S 1, 1.9 and 2.2) |
| 41, 60 | Done | Re-pin commit `2d992c3` after the owner's sign-off (WP-7) |
| 45, 46 | Done | `registry.test`, `shownDrawn.test` ([decision 25](decisions.md)) |
| 47 | Done | ★`species.test` P17 (no step over 5° per 60 Hz frame across the switch) |
| 49, 50 | Done | ★`stage.test` P19 replay against a fresh view; the studio workaround is gone |
| 51 | Done | Render parity is deterministic across runs (pinned hashes) |
| 52–54 | Done | Registry tunables with `.meta.ts`; `registry.test`, `shownDrawn.test` |
| 56–58 | Done | WP-6 measurements; ★`e2e/m9985-skeletons.spec.ts` pins Low's path ([decision 27](decisions.md)) |
| 61 | Partly | Every tier, 1× and 2×, calm and fire, desktop and phone (WP-7 prep); reduced motion and reduced flash aren't shot |
| 62 | Done (QA) | ★`view.m9985.test` (QA): gait legs, body and head bit-equal with and without reduced motion; the idle owlet's look-around is still zero |
| 63, 64 | Done | Local checks green; CI E2E green (README WP-6, WP-7) |
| 65 | Done | README WP-6; [decisions 28](decisions.md), [29](decisions.md), [30](decisions.md) |
| 66 | Done | POLISH_ROADMAP P12–P19; R1–R5; Decisions taken; M16 hand-off |

## Decisions taken (criterion 66)

- **Fox solver:** the followers reuse the fox's `legIK` and `pawPath`, and the fox's own code is untouched. Its parity holds until P19's reset ([decision 26](decisions.md)).
- **P18:** `BEAK_HINGE[2]` is read, not deleted ([decision 22](decisions.md)).
- **Low path:** skinned everywhere, and the batch branch is retired ([decision 27](decisions.md)).
- **Records:** every decision is in [decisions.md](decisions.md) (R1), and the pinned-test failures are in its R5 table.

## M16 hand-off

Each authored model replaces one procedural builder. It drops onto the same bones, and nothing else changes.

| Authored model (M16 A2) | Replaces | Binds through |
| --- | --- | --- |
| Rabbit | `content/generators/procedural/rabbit/body.ts` (`rabbitRig`) | `bindQuadruped` and `poseQuadruped`, with gaits from `FOLLOWER_GAIT_3D` and leg lengths read from its bones |
| Deer | `procedural/deer/body.ts` (`deerRig`) | The same |
| Owlet | `procedural/owlet/body.ts` (`owletRig`) | `bindBird` (`beak_lower` optional, asset contract 2.2) |
| Parent owl | `procedural/parent-owl/body.ts` (still batched, decision 5) | Its skeleton is M16's |
| Fox | `procedural/fox/body.ts` | `bindQuadruped`; an authored fox seats the riders on its own `socket_back` node, the procedural one on its `body` bone (P15, decision 22) |

## QA (Game QA, 2026-12-31, at `76b423a`)

Scope: `git diff ed097c8..HEAD` (M9.982's asset rounds 3 and 3.1 with `core_low`, decisions 63–72, and M9.985) against the pm-spec's 66 criteria. QA added 35 unit tests (3 of them `it.fails`, pinning R2 rows 1 and 2) in one new file and four existing ones, plus a test-only gap helper (`content/legGap.fixture.ts`). Product code is unchanged and no pin moved. After QA, `test:run` has 171 files and 3,696 tests: 3,693 pass and 3 are expected failures (before QA: 170 files, 3,661). `typecheck`, `typecheck:e2e`, `knip` and `build` pass; the repo has no lint script (criterion 63's "lint" has nothing to run). `git diff ed097c8 -- src/sim src/agents` is empty.

**How the gap is measured (criterion 14).** `legGap.fixture.ts` takes the convex hull of every vertex skinned mostly to `body` or `hind`, and the top 15 % (by bind height) of each upper-leg piece's vertices, all in world space after the pose, and reports each leg's largest distance outside the hull. The bound is 0.002 m × S in the world. A check that it can fail (a deer shoulder pulled 0.05 m down and 0.2 m out) runs beside it.

**PM criteria → tests.** `v85` = `render/three/actors/view.m9985.test.ts` (QA's view-level harness: the real `ActorsView`, loader and species manifest), `ls` = `content/legSolver.test.ts`, `pq` = `content/poseQuadruped.test.ts`, `bb` = `content/bindBird.test.ts`, `gg` = `content/generators.guard.test.ts`, `sp` = `species/species.test.ts`, `st` = `studio-api/stage.test.ts`, `ft` = `studio-api/followerTurns.test.ts`, `reg` = `studio-api/registry.test.ts`, `sd` = `studio-api/shownDrawn.test.ts`, `rp` = `renderParity.test.ts`, `rks` = `refugeKinds/rockKitShipped.test.ts`, `e85` = `e2e/m9985-skeletons.spec.ts`. Evidence = the close-ups and the owner's preview (WP-7 prep, [decision 30](decisions.md)). ★ marks a test QA added.

| # | Covered by |
| --- | --- |
| 1 | `gg` "finds no forbidden import", "scans every production module and no test" |
| 2 | `gg` "flags a direct builder import, … a procedural body imported outside its entries or by another species …" (planted bad imports) |
| 3 | Review: README WP-1 scratch delete. ★`gg` "leaves dangling imports only in the content entries when any one species folder is deleted, and only in the owls when the shared kit is" (every folder, on the real tree) |
| 4 | Review: parity unchanged at `56b3a96`/`bb74c4e` (WP-1) |
| 5, 6 | `sp` skeleton and rigid-weight tests; `bb` bird bones |
| 7, 9 | `pq` skinned pool (one mesh per copy); knip passes; the parent owl stays batched (review) |
| 8 | `sp` budgets; decisions 14 and 29 |
| 10, 12, 13, 15 | Evidence (close-ups, preview) |
| 11 | `sp` four legs |
| 14 | ★`ls` "keeps the top of each of the deer's upper legs inside or touching its body through its gait", ★the rabbit's (R2 row 1, fixed), ★the deer's lying-down fold at 0..1 (R2 row 2, fixed), ★"opens no more than a swinging corner's worth beyond the shipped test-quadruped's own rest gap …" (R2 row 3), ★can-fail check. ★`v85` "keeps every upper-leg top of the rabbit / deer inside the body hull in every sim state" (R2 rows 1, 2, fixed) |
| 16, 18–22, 24, 30 | `ls` (planted feet at every speed and scale, ±20 % bones, bound, walk/trot, stride × cadence, head steady, wading) |
| 17, 59 | Decision 26; `rp`, GOLDEN and value pins hold; `src/sim` and `src/agents` have no diff |
| 23, 31, 35, 39, 40, 43, 48, 55 | Evidence (close-ups, game pairs, preview) |
| 25 | ★`v85` "holds a riding owlet's head pitch and roll within ±3° of their mean while the real fox runs right / left" (measured spread 2.4° pitch, 2.0° roll), ★"holds the carried owlet's head pitch and roll within ±3° through the swoop's carried phase" (0°) |
| 26, 36, 37 | Review (WP-4) |
| 27 | `st` "follower state poses". ★`v85` "draws a rabbit / deer in each sim state it can be in with a finite skeleton, and never carries one", ★"poses a committed animal exactly as a following one", ★"draws an owlet in every sim state, carried and fetched included, with a finite bird skeleton" |
| 28 | `st` (≥ 5° off following, finite); `ft` per-frame limit. ★`v85` "switches the drawn copy from following to sheltered without a bone jumping more than the per-frame limit allows" |
| 29 | `ft` every sim state change (rabbit's own fast bound: Still weak, decision 31) |
| 32 | `ls` (test-quadruped through the same pose code, criterion 18). ★`ls` test-quadruped gap (criterion 14 part; R2 row 3) |
| 33, 34, 42, 44 | `bb` (missing bone, `beak_lower` optional, look-around, call, flap, perch, plate and `discR`, P18) |
| 38 | `bb` seat check at S 1, 1.9 and 2.2. ★`v85` "keeps both riding owlets' feet on the running fox's back facing right / left: never below the socket, within 0.015 m × S above it, and riding with it" (the real fox's `socket_back`; worst 0.0136·S above, 0.0006·S below) |
| 41, 60 | Review: `2d992c3` |
| 45 | `reg` P16 block (`createActorLook`). ★`v85` "draws a changed %s on the skinned rabbit, deer and owlet after a rebuild, with its own program key, while a view built before keeps the old text and key" (all five keys) |
| 46, 52–54 | `reg`, `sd` |
| 47 | `sp` P17 |
| 49, 50 | `st` P19 replay after the jump. ★`v85` "replays bit-identical to a fresh view after a reset mid-swoop / after the swoop, mid-ride" |
| 51 | `rp` (pinned hashes) |
| 56, 58 | README WP-6; `e85` pins Low's path (decision 27). ★`v85` "draws at most MAX_RABBITS ground animals per species and never throws past the cap", ★"still seats both riders when the owlet line is full", ★"frees every copy on dispose", ★"keeps drawing every follower through a tier change mid-run, with no missing frame and the same poses" |
| 57 | Desktop: README WP-6. **Phone at Low not measured** (evidence gap; Q1/D21) |
| 61 | **Partly:** every tier, 1× and 2×, calm and fire, desktop and phone are shot; **reduced motion and reduced flash are not** (the studio stage fixes both flags off). Evidence gap |
| 62 | ★`v85` "keeps the rabbit's / deer's gait legs, body and head steadying exactly as without reduced motion while it runs", ★"damps the idle owlet's look-around under reduced motion (none), as before M9.985". Ear flicks and the cheer toss: unchanged paths (review) |
| 63, 64 | Local checks green; `e85` (type-checked; CI at push) |
| 65, 66 | Review: README WP-6, decisions 28–30, POLISH_ROADMAP P12–P19 ✅, R1–R5, M16 hand-off |

**M9.982 follow-up (decisions 63–72, `core_low`).** ★`rks` "picks the same core on every tier for rocks swept finely across the mass and reach thresholds, at every actor scale" (heights 2 m to `LOW_MASS_M` + 0.5 m in 2.5 cm steps, shelters ±10 %, four scales), ★"assembles each rock identically however the tiers are visited". Both pass: the tiers' few-centimetre `core_low` differences never flip the rule.

**Counts.** 66 criteria by the pm-spec's tags: 38 `[unit]`, 14 `[evidence]`-only, 13 `[review]`-only, 1 `[e2e]`-only (64). QA added tests for criteria 3, 14, 25, 27, 28, 32, 38, 45, 49, 56, 58 and 62. One failed its test (14: R2 rows 1, 2; fixed since in `da78d11`); two have evidence gaps (57 phone at Low, 61 reduced motion and reduced flash).

## Defect ledger (R2)

| # | Milestone | Finder | Stage found | Severity | Area | Escaped-to | Description | Fix commit |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 1 | M9.985 | Game QA | QA | Minor | Render (motion) | — | Criterion 14: the rabbit's near hind knee (the top of the shank on `hind_upper_r`, `procedural/rabbit/body.ts:168`) leaves the body/haunch hull while it runs: 3.9 mm per unit of scale, 7.6–11 mm in the world in following, committed, scattered and fled, against 4–5.7 mm. The far knee and every standing state are inside. Pinned: `legSolver.test` and `view.m9985.test` `it.fails` | `da78d11` (decision 35), re-pin `c133a93` |
| 2 | M9.985 | Game QA | QA | Major | Render (motion) | — | Criterion 14: a sheltered deer folds its legs (`DEER_POSE_3D.legs.fold2` 1.25 rad, `config/look/actors/deer.ts:43`, applied at `legSolver.ts:251`) and both thigh tops swing out of the haunch: 76 mm per unit of scale, about 0.145 m in the world at S 1 against 3.8 mm. Every other deer state passes. Needs an owner look at the huddle close-up. Pinned: `view.m9985.test` `it.fails` | `da78d11` (decision 33), re-pin `c133a93` |
| 3 | M9.985 | Game QA | QA | Observation | Content (fixture) | — | The shipped `test-quadruped`'s leg boxes (`scripts/assets/make-fixtures.ts:26`) straddle the body box's edge at rest (fore 15.6 mm, hind 7 mm outside), so criterion 14's absolute bound can't hold for it whatever the pose code does. QA checks the pose code's share instead (≤ 6 mm beyond its rest gap) | Not a defect: kept relative ([decision 36](decisions.md)) |
| 4 | M9.985 | Architect | Owner preview prep | Minor | Render (anatomy) | — | The rabbit's new haunch read side-on as a large flat disc bolted onto the flank, bigger than the body's side; the deer's hind cap hung below the belly as a pale ball | `d5c6e80` (decision 29: lofted thighs) |
| 5 | M9.985 | Game engineer | Engineer self-check | Major | Render (motion) | — | Criterion 29: a rabbit's legs thrashed for about 0.3 s after landing a jump (bone turns up to 118.7° between frames): the gait blend drifted to the slow gait while airborne | `941659d` (decision 31) |
| 6 | M9.985 | Game engineer | Engineer self-check | Major | Render (motion) | — | Criterion 28: leaving Huddle for Cheer or Fear snapped a follower's legs 145–175° in one frame (rabbit and deer); the studio states never covered the sim's state changes | `941659d` (decision 31) |
| 7 | M9.985 | Code review | Code review | Minor | Render | — | Riders on an authored fox's `socket_back` were placed by translation only (`seat − backRest + backAt`): wrong under the authored fit scale or a rotated socket, and `retarget()` re-read the rest offset from an already posed body after a tier swap | `e9ebc65` (decision 34) |

## Exit test

| Part | Result |
| --- | --- |
| The owner, side by side, says the rabbit hops and the deer walks like animals, feet planted; the owls' faces read as an owl's from every angle in the studio | **Met.** 100 studio pairs, game pairs per tier, the game on :5199 and the studio on :5191; the owner: *"yeah looks good"* (2026-12-31, decision 30). The deer huddle fix (decision 33) came after the preview and is shown in `scripts/out/m9985/fix-close/` |
| P16–P19 meet their done-when | **Met.** P16 live uniforms (tests on all five values, skinned followers included), P17 climb-out beat, P18 beak hinge value read (a test moves it and the hinge follows), P19 `reset()` restores a view as built (replays repeat; the studio's fresh-view workaround removed) |
| A riding owlet's feet stay on the fox's back through every fox pose over 60 frames | **Met** on the procedural fox and, since `e9ebc65`, an authored fox with a non-unit fit scale and a turned socket |
| The rabbit shows four legs; no leg-body gap in any pose | **Met** since the fix pass (R2 rows 1–2, decisions 33 and 35); the authored `test-quadruped` is held to its own rest gap (decision 36) |
| Planted feet within a set distance over 60 frames | **Met** within a gait; feet slip during one 0.25–0.3 s gait blend (Still weak) |
| `test-quadruped` posed by the same code as the procedural rabbit; the owlet through the bird skeleton with its head steady | **Met** (QA tests on every state) |
| A guard keeps procedural bodies private; deleting one generator breaks only its entry | **Met** (`generators.guard`, QA's delete-each-folder test) |
| GOLDEN and every other parity hash unchanged | **Met with the approved re-pins:** GOLDEN, the sim, terrain and value pins are unchanged; the followers' phases and the fox's `foxReset` phases (P19, decision 26) re-pinned in `2d992c3` after the owner's sign-off, and six phases again in `c133a93` for the leg-gap fixes |
| Each tier holds its frame target at maximum followers | **Met** on desktop: High 65 draws and about 138k triangles, Medium 59 and 85k, Low 40 and 39.5k, all inside the provisional M9.8 targets, p95 within the +1 ms gate. Low draws skinned (decision 27). The phone at Low is not measured (D21; Still weak) |
| All tests pass; bundles reported | **Met.** 3,696+ unit tests; CI green on [53019781135](https://github.com/dutta14/ember-run/actions/runs/53019781135) with E2E. `ThreeRenderer` 302.62 kB gzip (+6.7 kB, decision 28; approved with decision 30) |

## Effort (R3)

| Item | Record |
| --- | --- |
| Dates | Kickoff 2026-12-30 22:59; specs 23:02–23:10; WP-1 to WP-7 prep 23:43–02:36; owner preview and sign-off 2026-12-31 09:21; re-pin and criterion 28–29 fixes to 10:15; QA and code review, fix pass 10:29–10:46; closed 2026-12-31 |
| Owner hours | About 15 minutes: asked for the rock fixes and M9.985 on one branch with a localhost preview, and signed off the preview |
| Agent sessions | Orchestrator (Architect, research lane); explore; PM; designer; game engineer (one session: WP-1 to WP-7, fixes); game QA; code review; 2 coder sessions; 1 adjudicator session. The rock's rounds 3 and 3.1 ran on the M9.982 engineer and asset agent sessions |
| Models | Coders pinned (`claude-opus-5.6`, `gpt-6.1-sol`); adjudicator `gemini-4-neon` (RD18). The orchestrator ran in Auto mode and the other agents on the harness default; their models weren't recorded |
| Review/fix loops | The architect's image review (haunch, R2 row 4); the landing and state-change glitches found by the engineer's new tests (rows 5–6); code review 1 Minor (row 7); QA 1 Major and 1 Minor (rows 1–2), all fixed |

## Still weak

- **Rabbit:**
  - The foreleg passes the ±20 % check, but only at the limit at top speed.
  - Feet slip for one 0.25–0.3 s gait blend (rabbit and deer). Fixing it needs plant memory per leg in the pooled pose layer ([decision 29](decisions.md)).
- **The rabbit's fast bound passes 30° per frame (criterion 29, [decision 31](decisions.md)):** its fore paw turns about 62° between frames at run speed (75° at the worst phase), and 70° in Fear. It's the gait itself, not a change: the short paw's two-bone reach is near full extension while the foot stays planted. Meeting 30° needs a gait retune or a looser plant (criterion 18): an owner and architect call.
- **Deer huddle:** the hind thigh now folds 0.45 rad, so the lying deer's hind leg reads as tucked rather than fully folded ([decision 33](decisions.md)); the owner hasn't seen the new close-up. The authored `test-quadruped` is checked against its own rest gap ([decision 36](decisions.md)).
- **Criterion 61:** reduced motion and reduced flash aren't shot; the studio stage fixes both flags off.
- **Riders:**
  - They don't absorb the fox's leg bob, and they have no jump response.
  - P17's 5° rule is checked only across the switch.
  - The authored fox's socket offsets are approximate.
- **Pinned defaults:** the value pins keep the owlet's `discR` defaults (P12 scales them with `FACE_PLATE`).
- **Low on the phone (Q1, D21):** not measured. Desktop timings vary by ±2.5 ms per pair, and the deltas are medians of three pairs.
- **Bundle:** +6.7 kB gzip, with 0.35 kB paid back ([decision 28](decisions.md)).
- **Fox parity:** moves on P19's reset (decision 26, accepted); re-pinned with the followers after the preview.

## Research closeout

| Item | Record |
| --- | --- |
| Units extracted | 36 `decisions.md` units (M9.985's) plus M9.982's late units (decisions 59–72, from the first CI run and rock rounds 3 and 3.1); no new or changed owner-level units. 10 R2 rows: M9.982 rows 15–17 and M9.985 rows 1–7 |
| Coded | Batches A28 (50 units) and B12 (10 rows; rows 4–7 coded as an addendum after the ledger was completed), both pinned coders, blind. Decisions κ origin 0.97, trigger 0.82, kind 0.80, authority 0.88, level 0.81, multi 0.78, supersedes 0.86. Defects κ found_by 1.00, area 1.00, severity 0.52, escaped 0.73, fixed 1.00. 31 disputed codes on 22 units were adjudicated blind (RD18, seed 20261245): 20 matched coder 1 and 11 coder 2. None left `abstain` |
| Roadmap research work | None for this row |
| Paper data status | Papers 1 and 2 have M9.985 closeout rows; `full-pass.md` gaps 35–37 |
