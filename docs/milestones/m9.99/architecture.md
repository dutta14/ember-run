# M9.99: architecture

[← M9.99](README.md) · How saved animals leave over the burnt ground, shake dry and walk off, drawn by the renderer only.

## 1. Where it starts

| Place | What it holds |
| --- | --- |
| `src/sim/followers.ts:300-346` (`stepEscapes`) | After a refuge banks: wait `ESCAPE_DELAY`, mark banked animals `escaping`, zero `vx`, remove them after `ESCAPE_S`. Not a path: the sim never says where they go |
| `actors/followerStates.ts:70-73, 145-160` | D6's swim: escaping stream animals follow the meander toward +z, bob and shrink |
| `actors/rockCrawl.ts:36-42, 192-204` | Rock: banked animals cheer in the crack; escaping ones ease deeper and shrink |
| `src/sim/meadow.ts`, `src/sim/terrain.ts` | Backburned meadow spans `[x0, x1)`; terrain refuge spans; the rock's mouth range |
| `actorsWater.ts:54-55, 168`; `foxTrail.ts:32-44`; `look/materials.ts:127-143` | Follower wetness (`wetNow`, `soakBy`), the fox's `uSoak` from the sim's `inWater` and `soakT`, the soak tint and sheen (live since P16) |
| `actors/fox.ts:144-266`, `species/gait.ts` | The fox's gait and pose (renderer only; input and movement are in `src/sim/fox.ts`) |
| `followerGait.ts`, `content/legSolver.ts`, `actors/followers.ts:214-245` | M9.985's skeleton pose layer with state blends |
| `src/studio-api/states.ts` | Studio states; `climbOut` maps to `escaping` |
| `actors/riders.ts:43-83` | Riders seat on `socket_back` with no spring (P21) |

## 2. The approach: the renderer owns the exit; the sim is untouched

1. **A render-side exit choreography per follower,** started when the sim marks it `escaping`. Phases: **climb out** (from the perch, the water or the crack's mouth onto the ground on the burnt side), **shake** (stream only: rabbits and deer, on the bank), **walk off** (across the burnt ground, away from the trail), **fade**.
2. **The renderer keeps "leavers" after the sim removes them.** When `ESCAPE_S` ends, the sim drops the animal; the renderer keeps a pooled leaver with its own clock until it has walked off and faded. So `ESCAPE_S` and GOLDEN don't move, and the exit can take as long as it reads well. Leavers are capped and disposed like followers; replays repeat (P19).
3. **Where they go:** to the nearest burnt ground beside the refuge, then away from the trail (−z, into the scenery) over burnt ground. The burnt side comes from the sim's fire and terrain data the renderer already reads. Every point on the path is on the ground; none is on or in water.
4. **Per kind:** stream: out of the water onto the burnt bank, shake, walk off. Rock: out of the crack's mouth (M9.98's slots), walk off. Backburned meadow: up from the huddle, walk off across the strip. Any other kind: from its perch to the ground, walk off.
5. **Shake dry** is a skeleton pose state on M9.985's pose layer: the rabbit's quick whole-body shiver with an ear flick; the deer's slower ripple from head to tail. Fur reads darker while wet (the existing soak path), drying through the shake. **Reduced motion:** a still pause instead of the shake.
6. **The fox shakes too,** as a visual overlay on its pose. After a stream (the sim's `soakT`), if it is stopped on the bank, a full standing shake; if running, a quick shiver through the body and tail. **Visual only:** the overlay is applied after the gait pose and never reads or writes sim state. A test compares a run with the shake against one without: identical sim state and input-to-movement timing, frame by frame.
7. **D6's swim is removed** (render path, its tests, `m3-feel`'s downstream checks rewritten to the walk-off).
8. **P21 is folded in:** the rider's seat follows `socket_back` through a damped spring with take-off and landing response; reduced motion turns it off.
9. **Studio:** new states `shake` (rabbit, deer, fox standing and running) and `walkOff`; `climbOut` re-pointed to the new climb-out. Every timing and amplitude is a registry tunable.

## 3. Pins

- GOLDEN, the sim, terrain and value pins don't move; `src/sim` and `src/agents` stay untouched.
- Render parity and `riders.pin` move (leavers, shake, P21). They are re-pinned in their own commit **after the owner's localhost preview.**

## 4. Work packages

| WP | What |
| --- | --- |
| WP-1 | The leaver pool and exit path per refuge kind (climb out, walk off, fade); D6's swim removed |
| WP-2 | Follower shake (rabbit, deer), wet fur through the shake, reduced-motion pause |
| WP-3 | The fox's standing and running shake overlay, plus the input-timing proof |
| WP-4 | P21 rider spring |
| WP-5 | Studio states and tunables; performance at maximum followers plus leavers on every tier |
| WP-6 | Preview prep (game seeds per refuge kind, studio close-ups, before/after images); owner preview; re-pin |
| WP-7 | QA and code review, fix pass, research closeout (D18 seed 20261246), README closeout |
