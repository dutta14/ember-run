# M9.985: PM spec

[← M9.985](README.md) · What "one skeleton for every animal" means as testable behaviour: the rabbit, deer and owlet move onto the standard skeletons with real gaits, and P12–P19 are closed. Read with [architecture.md](architecture.md) and [decisions.md](decisions.md).

**Baseline:** `27dcea0` (M9.985 kickoff) on `game/m9.985`. "Before" means that commit (rock round 3, WP-0, excluded).

**Tags:**

| Tag | Meaning |
| --- | --- |
| `[unit]` | A Vitest test in `src/` that fails without the change |
| `[e2e]` | A Playwright spec in `e2e/`. It never runs locally (AGENTS): `npm run typecheck:e2e` locally, then green CI at the first push |
| `[evidence]` | An owner preview on localhost (studio close-ups and the game). Shots are described in the README; no images go in git |
| `[review]` | Checked by code review or QA by reading code or docs |

**Symbols used below:**

- `S` is the actor scale: 1 in the studio's model space, 1.9 on desktop (1280×720) and 2.2 on the phone (844×390). Every distance tolerance is given in metres in model space and multiplied by `S` when measured in the world.
- A **window** is 60 consecutive frames at a fixed `dt` of 1/60 s, sampled at follower speeds 0, 0.5× and 1× `FOLLOWER.MAX_SPEED`, and at the fox's speed cap for P15.
- **Fixed seeds:** the seeds already used by `renderParity.test.ts` and `m98-frame-budget.spec.ts`; no new seeds.

---

## 1. Goal

Every follower is a skinned model on a standard skeleton whose feet stay on the ground, whose legs stay joined to its body and whose head stays steady. M16's authored models can then drop onto the same bones with no new motion code, and the owner's four Character Studio findings (P12–P15) and three engineering findings (P16–P19) are closed.

## 2. User stories

1. As a **player**, I want the rabbits and deer I rescue to run like animals (a rabbit bounding on four legs, a deer walking and trotting on planted hooves), so that the line behind my fox feels alive rather than sliding.
2. As a **player**, I want an owlet riding my fox to sit on its shoulders through every jump and wade, so that the rescue reads as carrying, not floating.
3. As a **player**, I want the owls' faces to read as owls from any angle, so that nothing looks like a snout.
4. As the **owner**, I want to tune every gait and pose value live in the studio and see each one change the drawn frame, so that I can art-direct motion without a code change.
5. As the **owner**, I want to judge the new motion side by side with the old on localhost before any parity is re-pinned, so that nothing ships unseen.
6. As a **future asset agent (M16)**, I want procedural bodies isolated in one folder and driven through the same pose code as authored models, so that swapping in an authored rabbit, deer or owlet means replacing one generator.
7. As a **QA engineer**, I want `reset()` to give the same frames as a fresh view, so that replays and studio playback are deterministic.

## 3. Acceptance criteria

### 3.A Procedural bodies in one place (WP-1)

1. Every procedural species body (fox, rabbit, deer, owlet, parent owl) is built under `src/render/three/content/generators/procedural/<species>/`, and no file outside that folder imports from it except the content entry (registry or `loader.ts`) that names it. `[review]`
2. A guard test (extending `generators.guard.test.ts`) scans `src/` and fails if any file outside `generators/procedural/` other than the listed content entries imports a procedural body; a planted bad import in the test's fixture makes it fail. `[unit]`
3. In a scratch copy, deleting one generator folder (for example `procedural/deer/`) makes `npm run typecheck` report errors only in that species' content entry, and in no other file. The result is recorded in the README. `[review]`
4. WP-1 lands as its own commit with no visual change: every render-parity hash, including the rabbit, deer, owlet and parent owl, is unchanged in that commit. `[unit]`

### 3.B Rigid-skinned bodies (WP-2)

5. The rabbit and deer each render as **one `SkinnedMesh` per animal copy** on the quadruped skeleton (asset contract §5 bone names and rest-pose rules), and the owlet on the bird skeleton (§6: `body`, `head`, `wing_upper_l/r`, `wing_lower_l/r`, `leg_l/r`, `tail`). `[unit]`
6. Every vertex of a procedural body has exactly one non-zero skin weight, equal to 1, on the bone its piece belongs to (rigid weighting, one piece per bone). `[unit]`
7. Each species' merged body is drawn in **one draw call per animal copy**, its material included (no extra draw for eyes, ears or beak). `[unit]`
8. Each body stays within its current triangle budget in `species.test.ts` (the whole rabbit with its new legs ≤ 380; the owlet rig ≤ 240; parent owl ≤ 640; deer at its design-spec budget). Any increase needs a decision row first. `[unit]`
9. Procedural followers use the skinned follower pool (`followerDraw.ts`); the batch `LimbPose` channels for the rabbit, deer and owlet are deleted, and knip passes. The parent owl's batch path stays (decision 5). `[unit]` `[review]`
10. Skinned bodies keep the actor look: ember tint, soak sheen, contour, rim and fog match the batch path's material inputs (same `LOOK` values feed both). Checked side by side at the same pose. `[evidence]`

### 3.C The rabbit's legs (P14)

11. The rabbit has **four legs**: two forelegs (upper and lower, with a paw) and two hind legs, each made of a haunch, a hock and a long foot, one faceted piece per bone, in the existing faceted style. `[unit]`
12. P14 done-when: in the studio's close-up, all four legs read from the side, front and three-quarter views, at rest and mid-bound. `[evidence]`
13. At rest (sitting), the forelegs and hind feet still sit inside a cottontail silhouette (M4.5 A7's intent): no leg piece sticks out past the body outline by more than the paw. `[evidence]`

### 3.D Legs joined to the body (P13 and all species)

14. **Leg-body gap is 0** (tolerance 0.002 m × `S`): at every pose sampled (each follower state, gait phases 0 to 1 in 1/16 steps, rest), the top of each upper-leg piece (shoulder or thigh) stays inside or touching the body piece's hull, for the deer, rabbit and the authored `test-quadruped`. The test measures each top vertex's distance outside the body hull. `[unit]`
15. P13 done-when: in the studio's close-up, the deer's legs stay joined to its body through walk, trot, wading, huddling, fear and cheer, seen side-on and from below. `[evidence]`

### 3.E Shared gait solver and planted feet (WP-3)

16. One quadruped gait solver (two-bone IK; planted feet; leg lengths read from the bones) poses the rabbit, deer, fox (if decision 4 holds) and `test-quadruped`. No species hard-codes a leg length that the bones already give. `[review]`
17. **Fox parity holds exactly:** with the shared solver, every fox render-parity hash and `fox.test.ts`/`species.test.ts` fox assertion is unchanged. If it can't be, the fox keeps its current code, and that is recorded as a decision; the criterion is then that the fox's code and hashes are untouched. `[unit]`
18. **Planted feet:** in every window, for each foot in stance, the foot's world position moves **≤ 0.010 m × `S` horizontally** and stays **within 0.005 m × `S` of the ground height** (never further below it). The check runs for the rabbit, the deer (walk and trot) and `test-quadruped`, at the three speeds, at `S` = 1, 1.9 and 2.2. A foot in swing is exempt. `[unit]`
19. Changing a bone's length (±20 % on the upper or lower leg in a test skeleton) still passes criterion 18 with no retuning: the gait reads lengths from the bones. `[unit]`
20. **Rabbit bound:** in one cycle, the hind feet push off together and land after the forefeet; the forefeet reach forward and land first; there is a flight phase with no foot in stance; and the spine bones flex (spine pitch changes by at least the tunable `spineFlex` minimum across the cycle). The test checks the stance order and the spine angle. `[unit]`
21. **Deer walk and trot:** at low speed, the deer walks (four-beat, at least two hooves in stance at every frame); above the tunable switch speed it trots (diagonal pairs in stance together, within 0.05 of the cycle). The switch has hysteresis, so standing at the switch speed doesn't flicker (no more than one change in a 60-frame window at constant speed). `[unit]`
22. Stride length × cadence equals ground speed (within 2 %) for the rabbit and deer at the three speeds, so the feet don't skate. `[unit]`
23. The rabbit's bound and the deer's walk and trot read as those gaits at play distance at 1× and 2×, on desktop and phone. `[evidence]`

### 3.F Head steadying

24. While the rabbit or deer moves at a constant speed, the head bone's **world pitch and roll stay within ±3°** of their cycle mean, while the body (spine root) pitch varies by at least twice that in the same cycle (so the head really is steadied, not simply still). Checked over a window at each speed. `[unit]`
25. The owlet's head world pitch and roll stay within ±3° of their mean while it rides the running fox (P15 poses) and during the swoop's carried phase. Look-around yaw is exempt (it is the point of the pose). `[unit]`
26. Head steadying applies within each state's head pose; it doesn't override a state's deliberate head move (fear's look-back, cheer's toss, call). `[review]`

### 3.G Every follower state is a skeleton pose

27. For the **rabbit and deer**, each follower state (**joining, following, wading, huddling, fear, cheer, carried**) has a skeleton pose (bone rotations plus IK targets) from `followerStates`' state and time. Where a state doesn't apply to a species (the rabbit and deer are never `carried` in the sim), the test records it as unreachable rather than drawing a default pose. `[unit]`
28. For each state that applies, a test drives the state for a window and asserts it differs from following (at least one bone off by ≥ 5°), with no NaN bone and no pose jump between frames larger than the tunable transition limit. `[unit]`
29. State transitions blend over each state's tunable blend time: no bone rotates more than 30° between two consecutive frames at 60 Hz across every state-to-state transition the sim can produce. `[unit]`
30. Wading: the body lowers and the stride shortens as `followerStates` reports depth; feet in water aren't held to criterion 18's ground height, only to the riverbed (the terrain height). `[unit]`
31. Every state reads as itself in the studio's close-up and at play distance for the rabbit and deer. `[evidence]`
32. **Authored `test-quadruped`** (`content/fixtures/species`) is posed by exactly the same pose and gait code as the procedural rabbit and deer (no species branch in the pose layer); a test swaps it in for the rabbit and runs criteria 14, 18 and 28 on it. `[unit]`

### 3.H The owlet on the bird skeleton (WP-4)

33. The bird skeleton's runtime binding (asset contract §6) binds a skinned model by bone name, fails loudly on a missing bone (an error naming it, as `bindQuadruped` does), and is used by the owlet. `[unit]`
34. The owlet's **look-around** (head yaw only), **call** (beak open; see criterion 44), **swoop flap** (wings), **perch** (legs folded, wings closed) and **ride** each drive the bird bones; a test drives each for a window and checks the bones it moves are the right ones (for example, call moves the beak and head but not the wings). `[unit]`
35. Each owlet pose reads as itself in the studio's close-up and at play distance. `[evidence]`
36. The parent owl stays on the batch path (decision 5): its code path, draws and capacity (4) are unchanged except for the P12 and P17 fixes. `[review]`

### 3.I Riders on `socket_back` (P15)

37. A riding owlet is parented to the fox's `socket_back` bone, not the whole-body frame (`fox.body`). `[review]`
38. **Riding feet:** in every window, through the fox's run, jump, land and wade, the owlet's lowest foot point stays **within 0.015 m × `S`** of the `socket_back` seat point (the seat point is the `socket_back` position plus the seat offset), and never below the fox's back surface. Checked for both ride seats (front and back), at `S` = 1, 1.9 and 2.2. `[unit]`
39. P15 done-when: in the studio and in the game, the owlet's feet stay on the fox's shoulders in run, jump, land and wade; no gap is visible at 1× or 2×. `[evidence]`
40. P4's half still holds: with an owlet aboard, the fox's head stays visible from the game camera at every tier. `[evidence]`
41. `riders.pin.test.ts` is updated deliberately in the re-pin commit only (criterion 59) with the reason in the commit message. `[review]`

### 3.J Polish items

42. **P12:** the owlet's and the parent owl's facial disc is a shallow face plate, **0.026 m deep (± 0.002 m) in model space**, round and dark-rimmed. `discR[0]` sets its height and `discR[1]` its width (a test changes each and checks only that axis changes). `[unit]`
43. **P12 done-when:** both owls' faces read as owl faces from the front, side and three-quarter views in the studio, and side-on at play distance there is no slab or snout. `[evidence]`
44. **P18:** the beak hinge reads all three `owletLook.BEAK_HINGE` values (a test changes `[2]` and the hinge moves), or `[2]` is deleted from the config and its `.meta.ts`, and the choice is recorded as a decision. `[unit]` `[review]`
45. **P16:** `LOOK.ember`, `soak.sheenPow`, `soak.sheenI` and `contour.maxL` are uniforms (or read on rebuild). A test changes each through the registry and sees the uniform (or rebuilt material) change with no page reload. `[unit]`
46. **P16 done-when:** the studio no longer lists these four as `BAKED`; each is listed under every animal that draws it; the shown-means-drawn check passes with them listed. `[unit]`
47. **P17:** the parent owl's climb-out wingbeat plays inside the swoop at the saved timing (it starts before `OWLET.SWOOP_S` ends), and the wing angle is continuous across the switch from the pickup beats to the climb: no jump larger than 5° between consecutive 60 Hz frames. `[unit]`
48. **P17 done-when:** in the studio, the parent owl beats its wings on the climb-out with no snap. `[evidence]`
49. **P19:** after `reset()` on `ActorsView` and `FoxActor`, replaying the same inputs draws the same frames as a freshly built view. A test compares the bone matrices and instance buffers frame by frame for 120 frames after the fox's jump and a follower line in each state; they must be bit-identical. `[unit]`
50. **P19 done-when:** the studio drops its fresh-view-per-replay workaround, and a studio replay of fox Jump twice gives the same frames (the S1.1 replay check passes). `[unit]` `[review]`
51. Replay determinism across the new pose layer: two runs from the same seed and inputs give identical render-parity hashes, including every new gait phase and blend state. `[unit]`

### 3.K Studio tuning

52. Every new gait and pose value (stride, duty, lift, spine flex, walk-trot switch and hysteresis, head-steady gain, state blend times, the owlet's look-around, call, flap, perch and ride values, ride seat offsets) is a registry tunable with a `.meta.ts` entry giving its label, kind, range and step. No number in the pose layer is unregistered except named physical constants recorded in a comment. `[review]`
53. The S1 registry test passes, and each new tunable appears under every animal it applies to (S0 decision 18: shared values appear under each animal). `[unit]`
54. The shown-means-drawn check covers every new tunable: changing it at its range ends changes the drawn frame. `[unit]`
55. In the studio, the owner moves a gait slider and a pose slider for each of the rabbit, deer and owlet and sees the change live. `[evidence]`

### 3.L Performance (WP-6)

56. The load is measured at the run's **maximum followers**: a full line (`FOLLOWER.MAX_LINE`, 6) of mixed rabbits and deer, a riding owlet, a parent owl in a swoop, and every placed animal visible on the fixed seed's busiest frame. The scene is named in the README. `[review]`
57. At that load, each tier stays within the **provisional M9.8 targets** (`src/game/frameBudget/targets.ts`): **High ≤ 84 draws and ≤ 285,606 triangles; Medium ≤ 71 and ≤ 152,379; Low ≤ 47 and ≤ 53,802.** Desktop High p95 frame time is **within +1.0 ms of the baseline** at the same load (High p95 was already over 16.7 ms before M9.98, so the delta is the gate). Measured on desktop High first, then Low on the phone (D21; see Q1). `[e2e]` `[evidence]`
58. If Low misses its target with skinned followers, Low keeps the rigid batch path (decision 6): the measurement, the choice and the test that pins Low's path are recorded as a decision, and Low still passes criteria 42–51. `[review]`

### 3.M Pins, re-pin and records

59. **Pins that don't move:** GOLDEN, `loop.trace`, sim and terrain parity, the config value snapshot, and the fox's render-parity hashes. `src/sim` and `src/agents` have no diff against the baseline. `[unit]` `[review]`
60. **Re-pin:** the rabbit, deer, owlet and parent owl render-parity phases are re-pinned in **one commit** of their own, made only after the owner signs off the side-by-side (studio and game on localhost). The commit message names the reason and the sign-off date, and no other file changes in it. `[review]`
61. The owner's side-by-side covers every tier, 1× and 2×, calm and fire, desktop and phone (390 px), reduced motion and reduced flash, for the rabbit, deer, owlet and parent owl. `[evidence]`
62. Reduced motion: under reduced motion, gaits keep planted feet and head steadying, and decorative motion (look-around, ear flicks, cheer toss) is damped exactly as it is today. `[unit]`
63. `npm run test:run`, `npm run typecheck`, `npm run typecheck:e2e`, `npm run knip` and lint pass locally; the full E2E suite is green in CI at the first push. `[unit]` `[e2e]`
64. An E2E spec (`e2e/m9985-skeletons.spec.ts`) checks in the running game that followers render as skinned meshes on the expected tiers, that a riding owlet sits on `socket_back`, and that there is no console error. `[e2e]`
65. The player bundles are reported (sizes per chunk against the baseline) in the README, and any growth beyond the tech.md budget has a decision. `[review]`
66. P12–P19 rows in `docs/POLISH_ROADMAP.md` are marked done with links to the README; the README records R1–R5, the decisions taken (fox solver, P18 choice, Low path), and the M16 hand-off (which file each authored model replaces). `[review]`

## 4. Content spec

**No player-facing text is added, changed or removed.** The only new strings are studio labels for the new tunables, in their `.meta.ts` entries: short, sentence case, naming the motion ("Hind push", "Spine flex", "Walk to trot speed"), and units where they help ("(m)", "(s)", "(°)").

## 5. Edge cases

| Case | Expected |
| --- | --- |
| Follower at speed 0 (huddling, waiting) | All feet in stance, criterion 18 holds, no foot drifts; the head steadies |
| Speed right at the walk-trot switch | Hysteresis; ≤ 1 gait change per 60-frame window (criterion 21) |
| Very steep or stepped terrain under a foot | IK reaches the ground height; if out of reach, the leg extends fully and the foot is flagged as swing (no knee popping backwards, no NaN) |
| Frame `dt` spike (tab refocus, 0.25 s) | Gait phase advances once, clamped as the fox's is; no foot teleports more than one stride |
| A follower joins mid-cycle | It starts at its own phase from its id, so a line never moves in lockstep; deterministic per seed |
| Owlet boards or leaves the fox mid-jump | It snaps to `socket_back` on boarding with its feet on the seat in the first frame; leaving hands off to the parent's swoop pose with no bone jump > 30° |
| Two owlets on the two seats | Both follow `socket_back` plus their seat offsets; neither intersects the other |
| An authored model missing a bone | Binding fails loudly naming the bone; the procedural body stays (no missing animal) |
| An authored model with different leg proportions | The gait reads the new lengths; criterion 18 still holds (criterion 19) |
| Tier change mid-run (High to Low with a batch fallback) | The animal switches path without losing its gait phase; no missing frame |
| `reset()` mid-swoop or mid-ride | All gait, blend, seat and flap state clears; the next play equals a fresh view (criterion 49) |
| A tunable set to its range ends | No NaN, no inverted joint; feet still planted within criterion 18 for stride and duty values in range |
| Reduced motion | Criterion 62 |

## 6. Out of scope

- **Authored rabbit, deer and owlet models.** That is M16; this milestone makes them drop-in.
- **Smooth (multi-bone) skin weights.** Rigid weights keep the faceted look and are what M16's swap replaces.
- **The parent owl's skeleton.** It stays on the batch path until M16 A2 (decision 5).
- **New gaits** (the rabbit's walk, the deer's gallop) and new follower states. Only the listed gaits and states.
- **Final performance budgets.** M12 sets them; this milestone measures against the provisional M9.8 targets.
- **Sim changes** (speeds, lines, states, capacities). Render only.
- **The fox's motion**, except where decision 4's shared solver reproduces it exactly.
- **P4's banked meadow ring.** It stays with M28.

## 7. Open questions

- **Q1: Where is performance measured?** The ROADMAP row says "on the owner's phone", but D21 (and decision 6) make desktop High primary and check the phone at Low. **Default:** desktop High is the gate (criterion 57) and the phone is checked at Low, with the ROADMAP wording corrected at closeout. The owner can overrule this.
- **Q2: Which skeleton does the carried owlet use in the parent's talons?** The parent owl stays batched, but the owlet becomes skinned. **Default:** the owlet stays skinned and is placed each frame at the parent's batch talon point, with criterion 25's head steadying. The parent owl's look doesn't change.
