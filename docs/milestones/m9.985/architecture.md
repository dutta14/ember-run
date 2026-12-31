# M9.985: architecture

[← M9.985](README.md) · How the rabbit, deer and owlet move onto the standard skeletons, with real gaits, while M16's authored models can later drop onto the same bones.

## 1. Where it starts

| Place | What it holds |
| --- | --- |
| `species/foxSkeleton.ts`, `species/gait.ts`, `content/bindQuadruped.ts` | The fox: a skinned quadruped rig, two-bone IK legs with planted paws, gait targets from bone lengths |
| `species/{rabbit,deer,owlet}.ts`, `content/generators/followers.ts` | Faceted bodies built as batch geometry. The rabbit is one rigid body with two hind-foot pads and moving ears (P14); the deer swings rigid leg pieces on a sine, with gaps at the hips (P13); the owlet and parent owl share `head()`, whose facial disc is swapped by `part()`'s scale-then-rotate (P12) |
| `actors/followerStates.ts`, `actors/followers.ts`, `species/motion.ts`, `species/owlMotion.ts` | Follower states (joining, following, wading, huddling, fear, cheer, carried) and owl poses, written as `LimbPose` channels on the batch path |
| `actors/followerDraw.ts`, `content/poseQuadruped.ts` | M9 decision 2's skinned follower pool, posed with `poseQuadruped`; today used only when an authored model is swapped in (`test-quadruped`) |
| `actors/riders.ts` | Riders seat on the fox's whole-body frame, not `socket_back` (P15) |
| `look/materials.ts` | `LOOK.ember`, `soak.sheenPow`, `soak.sheenI`, `contour.maxL` written into shader text at load (P16) |
| `actors/view.ts` | Batch instances per species (`SpeciesInstances`), the skinned pool cap (`MAX_RABBITS` plus riding seats), parent owl batch capacity 4 |
| Asset contract §3–§6 | The quadruped and bird skeletons' bone names and rest-pose rules; the bird binding waits for its first consumer, the owlet |

## 2. The approach

**One path for every follower: procedural or authored, an animal is a skinned model on a standard skeleton.**

1. **Procedural bodies become rigid-skinned models.** Each species' faceted pieces are built once, each piece skinned at weight 1 to one standard bone, and merged into one `SkinnedMesh` per species (one draw per animal copy). Only this builder is thrown away at M16; everything else drives bones.
2. **The rabbit gains legs (P14):** forelegs and jointed hind legs (haunch, hock, long foot), one piece per bone, same faceted style. **The deer's leg tops close into the hips (P13).**
3. **One quadruped gait solver,** generalised from the fox's: two-bone IK with planted feet, leg lengths read from the bones, so M16's proportions carry over. Gaits: the rabbit's bound (hind push, fore reach and land, spine flex); the deer's walk and trot. Head steadying for both. **The fox keeps its own pins:** the shared solver must reproduce the fox's pose exactly (a parity test), or the fox stays on its current code.
4. **Every follower state is a skeleton pose.** `followerStates` keeps deciding *what* state and *where*; a new pose layer turns state plus time into bone rotations and IK targets. Batch-only `LimbPose` channels are retired for the three species.
5. **The bird skeleton gets its runtime binding** (asset contract §6). The owlet's look-around, call (beak open), swoop flap, perch and ride run through it, with head steadying. **The parent owl stays on the batch path until M16 A2,** but takes the P12 disc fix (it shares `head()`) and the P17 climb-out fix.
6. **Riders seat on `socket_back` (P15),** so a riding owlet follows the spine.
7. **Polish folded in:** P16 (the four baked shader values become uniforms, read live), P18 (the beak hinge is read, or deleted), P19 (`reset()` clears state, so replays repeat).
8. **Procedural geometry lives in one place:** `content/generators/procedural/<species>/`. A guard fails if anything else imports a procedural body; deleting one generator breaks only its content entry.
9. **Tunables:** every gait and pose number is a registry tunable with a `.meta.ts` range, so the studio tunes them. Values shared by all animals appear under each animal (S0 decision 18).

## 3. Performance

Followers move from instanced batches to pooled skinned copies. Measure at the run's maximum follower count on desktop High first, then Low (D21). **Low may keep the rigid batch path** if skinned followers miss the provisional M9.8 target; that is decided from the measurement and recorded.

## 4. Pins

- GOLDEN, the sim and terrain pins, the value pins and the fox's parity hashes **do not move**; `src/sim` and `src/agents` are untouched.
- The rabbit, deer, owlet and parent owl draw differently by design. Their render-parity phases are re-pinned **in their own commit, after the owner signs off a side-by-side** (studio and game on localhost).

## 5. Work packages

| WP | What | Who |
| --- | --- | --- |
| WP-0 | Rock round 3 (M9.982 decision 63) lands first on this branch | asset agent, game engineer |
| WP-1 | `procedural/<species>` move and import guard, with no visual change (parity holds) | game |
| WP-2 | Rigid-skinned procedural bodies on the quadruped skeleton for the rabbit (new legs) and deer (hip fix); skinned pool for procedural followers | game |
| WP-3 | Shared gait solver (fox parity proof), rabbit bound, deer walk and trot, head steadying, every follower state as a pose; tunables | game |
| WP-4 | Bird skeleton binding; owlet on it; P12 disc fix (owlet and parent); riders on `socket_back`; P17 | game |
| WP-5 | P16, P18, P19 | game |
| WP-6 | Performance at maximum followers, every tier; Low decision | game |
| WP-7 | Owner preview on localhost (studio close-ups and game); then the re-pin commit | architect, game |
| WP-8 | QA and code review, fix pass, research closeout, README closeout | QA, review, architect |
