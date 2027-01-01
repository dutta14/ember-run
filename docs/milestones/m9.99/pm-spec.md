# M9.99: PM spec

[← M9.99](README.md) · What "saved animals leave over the burnt ground" means as testable behaviour: at every refuge kind the followers climb out onto the ground and walk off across burnt ground, then fade; rabbits and deer leaving a stream shake dry, each in its own way; the fox shakes dry after a stream, visual only; D6's swim downstream is removed; P21 (riders move with the fox's stride) is closed. Read with [architecture.md](architecture.md) and [decisions.md](decisions.md).

**Baseline:** `4373a54` (M9.99 kickoff) on `game/m9.99`. "Before" means that commit. The performance baseline is M9.985's merge, `69df406`.

**Tags:**

| Tag | Meaning |
| --- | --- |
| `[unit]` | A Vitest test in `src/` that fails without the change |
| `[e2e]` | A Playwright spec in `e2e/`. It never runs locally (AGENTS): `npm run typecheck:e2e` locally, then green CI at the first push |
| `[evidence]` | The owner's preview on localhost (studio close-ups and the game). Shots are described in the README; no images go in git |
| `[review]` | Checked by code review or QA by reading code or docs |

**Symbols used below:**

- `S` is the actor scale: 1 in the studio's model space, 1.9 on desktop (1280×720) and 2.2 on the phone (844×390). Every distance tolerance is in metres in model space, multiplied by `S` when measured in the world.
- A **leaver** is the render-side copy of an animal from the moment the sim marks it `escaping` until it has faded (architecture §2.2). Its **phases** are `climbOut`, `shake` (stream rabbits and deer only), `pause` (the same slot under reduced motion), `walkOff` and `fade`.
- **Escape start** is the sim time the sim marks the animal `escaping` (its `stateT`, `FOLLOWER.ESCAPE_DELAY` = 0.8 s after the bank). **Sim removal** is `FOLLOWER.ESCAPE_S` = 3.5 s after escape start. Neither value moves.
- **Water at a point** `(x, z)`: the column `col = floor(x − meander(z))` (`render/three/terrain/shared.ts`) satisfies `terrain.isWater(col)`, the same mapping the props use. **Ground height** at `(x, z)` is `floorY(terrain, x, z)`. **Burnt at a point**: that column has burnt (`fire.burntAt[col] ≥ 0`). **Burning at a point**: that column is burning now.
- A **footprint** is the leaver's root and each foot's world position (four feet for the rabbit and deer, two for the owlet).
- A **window** is 60 consecutive frames at a fixed `dt` of 1/60 s.
- **Fixed seeds:** stream: seed 1 (`m3-feel.spec.ts`, banks 3 rabbits and a deer at a backburned stream); rock: seed 6, refuge id 2 (`m998-rock-shelter.spec.ts`, `m4-refuges.spec.ts`); meadow: seed 3 (`m4-refuges.spec.ts`, the backburn 30 m before stream 1); plus the render-parity and M9.985 WP-6 seeds. No new seed unless one of these stops reaching its moment; then the replacement and the reason are recorded (AGENTS: seeds are fixtures).

---

## 1. Goal

When a refuge banks, the player sees every animal they saved climb out onto solid ground and walk away across the ground their backburn cleared, so the rescue ends on land, never on water, and the backburn reads as the animals' way out.

## 2. User stories

1. As a **player**, I want the animals I sheltered to climb out and walk away over the burnt ground once the fire has passed, so that I see they really are safe and that my backburn made the path.
2. As a **player**, I want animals coming out of a stream to shake themselves dry on the bank, a rabbit and a deer each in their own way, so that the scene feels alive and physical.
3. As a **player**, I want my fox to shake off the water after a stream, without it ever costing me speed, a jump or a frame of control, so that the polish never fights the run.
4. As a **player with reduced motion on**, I want the shakes replaced by a still moment, so that nothing jitters on screen.
5. As a **player**, I want an owlet riding my fox to sway and settle with the fox's stride and dip on a landing, so that it reads as riding, not glued on.
6. As the **owner**, I want to tune every shake, walk-off and rider-spring value live in the studio and see it change the drawn frame, so that I can art-direct the exit without a code change.
7. As the **owner**, I want to see every refuge kind's exit and both shakes on localhost before anything is re-pinned or merged, so that nothing ships unseen (decisions 2, 7).
8. As a **QA engineer**, I want leavers to be capped, disposed and deterministic, and the fox's shake proven to change nothing but pixels, so that the exit can never cost frames, leak memory or change a run.

## 3. Acceptance criteria

### 3.A The exit, every refuge kind (WP-1)

1. The exit is defined per refuge kind in a table keyed by `RefugeKind` (stream, rock, meadow today), typed so that adding a kind to `RefugeKind` without an exit row fails `npm run typecheck`; a test enumerates every `RefugeKind` and asserts each has an exit row. `[unit]`
2. A leaver starts on the first drawn frame where the sim reports the animal `escaping`, starting from where the animal was drawn on the previous frame (no jump: root moves ≤ 0.05 m × `S` between those two frames). An animal the renderer never drew as `escaping` (for example, skipped by a fast-forward) never spawns a leaver: nothing pops in. `[unit]`
3. When the sim removes the animal at sim removal, its leaver carries on from the same pose and position on the next frame (root moves ≤ 0.05 m × `S`, no bone rotates more than 30° between the two frames). `[unit]`
4. **Phase order:** each leaver passes through its kind's phases in order, never backwards: stream rabbit and deer `climbOut → shake → walkOff → fade`; stream owlet, rock and meadow `climbOut → walkOff → fade`; under reduced motion `shake` is replaced by `pause`. `[unit]`
5. **Stream:** the leaver leaves the water across the bank nearer the backburn first (the lower-`x` bank, `x0` side), unless that bank isn't burnt and the far bank is; it reaches dry ground by the end of `climbOut`. `[unit]`
6. **Stream, never on the water:** while any part of the footprint is over water during `climbOut`, every foot in stance is on the stream bed (within 0.005 m × `S` of the bed height) and the body stays below the waterline as it was while sheltering; no foot ever stands on the water's surface. `[unit]`
7. **Rock:** the leaver comes out of its crack slot through the crack's mouth (M9.98 slots), onto the ground in front of the mouth, then walks off; no footprint point enters the drawn outcrop's footprint (its hull expanded by 0.05 m × `S`) during `walkOff`. The M9.98 "ease deeper and shrink" escape is removed. `[unit]`
8. **Backburned meadow:** the leaver rises from its huddle perch on the ash and walks off across the strip. `[unit]`
9. **Owlet** (dismounted at a stream or rock and banked there): climbs out with its existing ground motion and walks off like the others; it doesn't shake (Q1). `[unit]`
10. Every refuge kind's exit reads as "out onto the burnt ground and away", at play distance at 1× and 2×, desktop and phone. `[evidence]`

### 3.B Placement: on the ground, never on or in water

11. **The measurable test.** For each fixed seed (stream, rock, meadow), a headless test runs the sim to the bank, drives the renderer at 60 Hz until the last leaver has faded, and samples every leaver's footprint on every frame from the end of `climbOut` to the end of `fade`. On every sample: `[unit]`
    - **no water:** no footprint point is in water, and the root's horizontal distance to the nearest water column edge (in meander-adjusted `x`) is ≥ 0.10 m × `S`;
    - **on the ground:** every foot in stance is within 0.005 m × `S` of the ground height, no foot is ever more than 0.005 m × `S` below it, and the root is no higher above the ground than the species' rest root height plus its tunable walk lift;
    - at `S` = 1.9 and 2.2.
12. The same test, on the planted-feet measure of M9.985 criterion 18, passes for every leaver through `shake`, `pause` and `walkOff`: a foot in stance moves ≤ 0.010 m × `S` horizontally while in stance. (In `shake` and `pause` all feet are in stance.) `[unit]`
13. **Across burnt ground:** every `walkOff` sample is burnt at the root's point. If no burnt column lies within the tunable search reach (default 3 m × `S`) of the refuge's chosen bank, the leaver walks off over the nearest dry, non-burning ground instead, still never on water, and the fallback is reported in the diagnostics. `[unit]`
14. **Never into fire:** no `walkOff` sample is burning at the root's point. If the path ahead would enter a burning column, the leaver turns to keep `x` within the non-burning columns; if it can't, it starts `fade` at once. `[unit]`
15. Once the refuge banks, the owner sees every follower on the ground and none on or in the water after the climb out, at each refuge kind. `[evidence]`

### 3.C The walk: away from the trail, then a fade

16. **Direction:** during `walkOff`, `z` never increases between frames, and the heading stays within ±35° of −`z` (into the scenery, away from the trail at `FOX_Z`). No leaver crosses the fox's lane. `[unit]`
17. **Distance:** each leaver's net −`z` displacement during `walkOff` is ≥ 2.0 m × `S` before `fade` starts. `[unit]`
18. **Gait, no skating:** the rabbit and deer walk off on their M9.985 gaits (the deer walks, below its walk–trot switch; the rabbit uses its slow bound); stride length × cadence equals the walk-off ground speed within 2 % (M9.985 criterion 22). `[unit]`
19. **Spacing:** leavers from one refuge fan out: during `walkOff` no two leavers' roots come closer than half the larger body's length. Each leaver's spread and start delay come from its id (`h01`), so the group never moves in lockstep. `[unit]`
20. **Timing bounds** (measured from escape start, sim time; defaults in §4): `[unit]`
    - `climbOut` lasts 0.4–1.0 s;
    - `shake` or `pause` lasts 0.5–0.9 s for a rabbit and 0.9–1.5 s for a deer;
    - `climbOut` plus `shake` ends within 3.0 s of escape start, so it falls inside the camera's existing 3.5 s focus on the refuge (`reactions.ts`);
    - `walkOff` lasts 2.5–4.0 s;
    - `fade` lasts 0.4–0.8 s, opacity or scale falling monotonically to 0;
    - the leaver is gone 4.0–8.0 s after escape start, so it always outlives sim removal (no abrupt end at 3.5 s) and never lives more than 4.5 s past it.
21. **Fade:** in `fade` the leaver keeps walking (no stop and vanish), its alpha or shrink falls monotonically, and on the frame after it reaches 0 its copy is free (criterion 26). `[unit]`
22. D6's swim is gone: no leaver at any refuge ever travels +`z` along the stream (total +`z` displacement over the whole exit ≤ 0, and no frame-to-frame +`z` step > 0.05 m × `S`), and no leaver's `y` follows the stream bed's downstream fall (`floorOffset`). `[unit]`

### 3.D Leaver limits

23. **Cap:** at most `LEAVER_CAP` leavers are drawn at once per tier (a registry tunable per tier; defaults in §4). When a new leaver would exceed the cap, the oldest leaver starts a fast fade (≤ 0.25 s) and its copy is reused; no leaver ever disappears in one frame. `[unit]`
24. Leavers draw from the same per-species skinned pool as followers (`MAX_RABBITS` per species, plus ride seats for carried species); live followers always win: if a species' pool is full, the oldest leaver of that species fast-fades first, and a live follower is never left undrawn because of a leaver. `[unit]`
25. Over a 120 s fixed-seed run with at least two banked refuges, the drawn follower count returns to exactly the live (sim) count within 8.0 s of each bank's last escape start; no copy leaks. `[unit]`
26. `dispose()` frees every leaver copy and any leaver-only geometry or material; the M9.985 "frees every copy on dispose" test passes with leavers alive at dispose. `[unit]`
27. **Replays repeat (P19):** after `reset()` on `ActorsView`, there are no leavers, and replaying the same seed and inputs gives bit-identical bone matrices, instance buffers and leaver diagnostics frame by frame for 240 frames across a bank, the shakes and the walk-off, equal to a freshly built view. No `Math.random` or wall-clock time in the exit code. `[unit]`
28. **Tier change** (High → Medium → Low and back) mid-exit keeps every leaver's phase, position and clock: no leaver restarts, pops or vanishes, and the cap shrinks by fast-fading the oldest extras. `[unit]`
29. **Pause:** the leaver clock runs on sim time, so while the game is paused no leaver moves, shakes, dries or fades; on resume each continues from the same pose. Under a long frame (0.25 s `dt` spike or catch-up), positions follow the leaver's path for the elapsed time (no teleport off it, no skipped phase left half-drawn). `[unit]`
30. Run over, restart and the title screen: a restart clears every leaver; on run over the scene freezes with the rest of the world (no leaver walks on). `[unit]`

### 3.E Shake dry: rabbits and deer (WP-2)

31. `shake` is a skeleton pose state on M9.985's pose layer (bone rotations plus IK targets), blended in and out over its tunable blend time: no bone rotates more than 30° between consecutive 60 Hz frames entering or leaving it. `[unit]`
32. **The rabbit's shake** is a quick whole-body shiver with an ear flick: the spine root's roll oscillates at a dominant frequency of 8–12 Hz (default 10), peak amplitude 12–25°; the head, spine and tail bones peak within ±0.02 s of each other (whole body, no wave); each ear bone flicks at least once with a peak ≥ 20° from rest. `[unit]`
33. **The deer's shake** is a slower ripple from head to tail: each spine-chain bone's roll oscillates at 3.5–5.5 Hz (default 4.5), peak 6–15°, and the peaks travel from the neck to the tail: each bone further back peaks 0.03–0.08 s after the one in front, so the tail peaks ≥ 0.06 s after the neck. `[unit]`
34. **A test tells them apart** from the bone tracks alone, without the species label: the rabbit's dominant frequency is ≥ 1.6× the deer's, and the deer's head-to-tail lag is ≥ 3× the rabbit's. The test classifies one shake of each correctly and fails if both used the same signature. `[unit]`
35. Through `shake` all four feet stay planted (criterion 12) and the root stays over its stance (no drift > 0.02 m × `S`). `[unit]`
36. The owner can tell a rabbit's shake from a deer's at play distance and in the studio close-up. `[evidence]`

### 3.F Wet fur, drying

37. Wetness is per animal copy, not per species family: a wet leaver darkens only itself; dry followers of the same species stay dry, and a wading follower doesn't darken a dry leaver (Q2). `[unit]`
38. A stream leaver's soak is ≥ 0.9 from escape start to the start of `shake` (fur at ≤ 0.75× its dry albedo through the existing soak path, `diffuseColor × (1 − 0.28 × soak)`), falls monotonically through `shake` to ≤ 0.35 by its end, and reaches 0 by the start of `fade`. Under reduced motion the same curve runs through `pause`. `[unit]`
39. Rock and meadow leavers are never wet (soak 0 throughout); a stream owlet leaver dries on the same curve, its fall spread over `walkOff`. `[unit]`
40. Wet fur reads darker on the bank and visibly dries through the shake, in calm and fire light. `[evidence]`

### 3.G Reduced motion: a still pause

41. Under reduced motion a stream rabbit or deer leaver plays `pause` instead of `shake`, for the same duration: every bone stays within 1° of the standing rest pose, the ears don't flick, feet stay planted, and the fur dries on criterion 38's curve. `[unit]`
42. Toggling reduced motion mid-shake switches to `pause` for the remaining time with no bone moving more than 30° between frames; toggling it off mid-pause doesn't start a shake late. `[unit]`
43. Under reduced motion the climb out and walk-off keep their gait (M9.985 criterion 62's damping applies; feet stay planted). `[unit]`

### 3.H The fox's shake (WP-3)

44. **Trigger:** the shake runs off the sim's `inWater` and `soakT` read by the renderer. When the fox leaves water (`inWater` true → false) with `soakT > 0`: `[unit]`
    - **running shiver:** if it is moving faster than `STAND_SPEED`, one quick shiver starts within 0.3 s of the exit (once it is grounded, if it jumped out);
    - **standing shake:** if, while `soakT > 0`, it is grounded and at or below `STAND_SPEED` for `STAND_HOLD` s, one full standing shake starts;
    - at most one shiver and one standing shake per exit; entering water again cancels both (blend out ≤ 0.1 s) and re-arms them.
45. **Standing shake:** a full-body shake at 4–6 Hz (default 5), 0.8–1.2 s, spine-root roll peak 15–30°, travelling from the head to the tail (tail peaks ≥ 0.05 s after the neck); the legs keep the stand pose (feet planted within criterion 12's measure). `[unit]`
46. **Running shiver:** 0.25–0.45 s through the body and tail only, peak ≤ 40 % of the standing shake's; the leg bones are bit-identical to the same frame without the shiver (the gait is untouched). `[unit]`
47. If the fox moves (speed above `STAND_SPEED` or a jump) during the standing shake, the overlay blends to 0 within 0.1 s (≤ 6 frames); the movement itself starts on exactly the frame it would without the shake (criterion 49). `[unit]`
48. **Overlay only:** the shake is applied after the gait pose to bone local rotations only; it never writes to the sim, the frame's world, the fox's root transform, the camera, or any input path. A guard test fails if the shake module imports anything from `src/sim` other than `import type`. `[unit]` `[review]`
49. **Visual-only proof, frame by frame:** a test replays one scripted input trace (fixed seed; through a stream, out running, a stop on the bank, a jump during the standing shake, run on, a second stream exit) twice: shake on, and shake forced off through its tunables (amplitudes 0). On every frame: `[unit]`
    - the full sim state (fox `x`, `y`, `vx`, `vy`, `grounded`, `inWater`, `soakT`, every follower, the event list) is bit-identical;
    - **input-to-movement timing:** for every input edge (press or release), the number of frames until the fox's velocity first changes is identical;
    - the fox's root world matrix and the camera's matrix are identical; only bones in the overlay's set (spine, neck, head, tail, ears) may differ.
50. **Reduced motion:** neither the standing shake nor the shiver plays (overlay exactly 0 on every bone, every frame); the fox's fur still reads darker in water and dries on its existing curve (`foxTrail.ts` soak, unchanged). `[unit]`
51. A riding owlet stays seated through the fox's shake and shiver: M9.985 criterion 38's 0.015 m × `S` feet tolerance holds on every frame. `[unit]`
52. The owner sees the standing shake when the fox stops on a bank and the shiver when it runs out, and feels no change in control. `[evidence]`

### 3.I D6's swim removed

53. The D6 swim branch in `actors/followerStates.ts` (escaping stream animals following the meander toward +`z`, bobbing and shrinking) and the M9.98 escaping branch in `actors/rockCrawl.ts` are deleted, with their now-unused tunables (for example `FOLLOWER_POSES_3D.shelter.dz`, `dzMinValues`, `y2`, `y3`, `hop3`, `hopSinX2`, `yaw4`, `yawSinX`, `ear6`, `shrinkMinValues`, `ttMaxValues`) and `.meta.ts` entries; knip passes; each removal is a row in `decisions.md`. The `actorsWater.ts` clip-plane term kept only for downstream swimmers is deleted if nothing else needs it (decision row either way). `[review]`
54. **`e2e/m3-feel.spec.ts`:** the test "banked rabbits escape downstream" is rewritten (stale by D17, not weakened) as "banked animals climb out and walk off over the burnt ground". It keeps its sim assertions, which still hold because the sim is unchanged (the whole banked group escapes together, the refuge banks once, the sim removes them 2.5–4.5 s later), and adds, through a new opt-in diagnostics block (criterion 66): at least one leaver seen in each of `climbOut`, `shake` and `walkOff` at seed 1's stream; no sampled leaver in water; `z` non-increasing across its `walkOff` samples; zero leavers by 9 s after escape start. `[e2e]`
55. **`src/game/feedback.test.ts`:** "holds the saved message back until the rabbits start their escape downstream" is renamed to say the message waits for the climb out (escape start); its assertions don't change, because the cue's timing doesn't (sim event `rabbitsEscaping`). The `rabbitsEscaping` comments in `game/feel.ts`, `game/feedback.ts`, `config/rules/animals.ts` and `actorsWater.ts` drop "downstream" and cite D17. `[unit]` `[review]`
56. Every other test that pinned D6's render (for example escaping-pose cases in `view.m9985.test.ts` and `studio-api/states.test.ts`) is updated to the leaver and listed in `qa-report.md` as stale by D17 with the old and new assertion. `[review]`

### 3.J P21: riders move with the fox's stride (WP-4)

57. A rider's seat follows `socket_back` through a damped spring (stiffness and damping registry tunables): while the fox runs at constant speed, the seat's offset from the rigid seat point varies (RMS ≥ 0.002 m × `S` over a window) and lags the socket's vertical motion by 1–6 frames. `[unit]`
58. On a jump's take-off and landing the seat dips and recovers: at landing the vertical offset reaches ≤ −0.004 m × `S` within 4 frames, then settles to |offset| ≤ 0.001 m × `S` within 0.5 s, with at most one overshoot. `[unit]`
59. **P21 done-when, feet:** in every fox pose (run, jump, land, wade, the shake and shiver), the rider's feet stay within 0.015 m × `S` of the back (M9.985 criterion 38), at `S` = 1, 1.9 and 2.2, both seats; the spring's offset is clamped so this always holds. `[unit]`
60. **Reduced motion** turns the sway off: the seat is exactly the rigid M9.985 seat on every frame. **Replays repeat:** spring state clears on `reset()` and two replays give identical seats (P19). `[unit]`
61. The P21 row in `docs/POLISH_ROADMAP.md` is marked done with a link to the README. `[review]`
62. The owner sees the owlet sway and settle with the stride and dip on a landing, in the studio and the game. `[evidence]`

### 3.K Studio (WP-5)

63. The studio adds two states: **`shake`** (rabbit and deer: their shake; fox: the standing shake) and **`walkOff`** (rabbit, deer, owlet: the walk-off on burnt ground). The fox's running shiver is a third state, **`shiver`** (fox only) (Q3). Each state is unavailable, never faked, for the animals it doesn't apply to (the owlet and parent owl for `shake` and `shiver`; the fox and parent owl for `walkOff`). `[unit]`
64. `climbOut` is re-pointed to the new climb out (from the studio's stream refuge onto the bank), replacing the D6 swim it showed. Each state's `duration` comes from the game's own timings. A studio replay of each new state twice gives the same frames (S1.1 replay check). `[unit]`
65. Every new timing, frequency, amplitude, lag, blend, speed, distance, spread, search reach, cap and spring value (§4 list) is a registry tunable with a `.meta.ts` entry (label, kind, range, step); it appears under every animal it applies to (S0 decision 18); the S1 registry test passes; the shown-means-drawn check covers each (changing it at its range ends changes the drawn frame); and no number in the new code is unregistered except named physical constants with a comment (ratchet and inline guards pass). `[unit]` `[review]`

### 3.L Diagnostics and E2E

66. `__ember.diagnostics({ leavers: true })` adds an opt-in `leavers` block (tech.md §5.9): per leaver its id, species, refuge kind, phase, phase age, root `x`, `y`, `z`, ground height there, `inWater`, `onBurnt`, the fallback flag (criterion 13), soak and alpha. A plain debug snapshot without the option stays byte-identical. `[unit]`
67. A new spec, `e2e/m999-exit.spec.ts`, plays the rock (seed 6) and meadow (seed 3) banks and checks through the `leavers` block that each leaver climbs out, walks off with `z` non-increasing, is never in water or off burnt ground on any sample, and is gone by 9 s after escape start; and that, with the reduced-motion setting on (`open`'s settings), a stream leaver at seed 1 shows `pause`, not `shake`. No console errors. `[e2e]`

### 3.M Performance (WP-5)

68. The load is measured at **maximum followers plus leavers**: M9.985's WP-6 scene (seed 3, the full line of six, an owlet riding, a second owlet fetched by its parent) with every tier's `LEAVER_CAP` of leavers walking off in view at the same time. If no fixed seed reaches that naturally, a debug-only setting places the leavers (0 B in the production bundle). The scene and frame are named in the README. `[review]`
69. At that load, each tier stays within the **provisional M9.8 targets** (`src/game/frameBudget/targets.ts`): **High ≤ 84 draws and ≤ 285,606 triangles; Medium ≤ 71 and ≤ 152,379; Low ≤ 47 and ≤ 53,802.** Desktop High p95 frame time is **within +1.0 ms of the `69df406` baseline** at the same scene without leavers (median of at least three alternating pairs). Measured on desktop High first, then Medium and Low; the phone at Low is checked, as at M9.985 (D21). `[e2e]` `[evidence]`
70. If a tier misses its target, that tier's `LEAVER_CAP` is lowered until it passes, the measurement and the new cap are a decision row, and criteria 23–30 still pass at the lower cap. The cap is never lowered below 2. `[review]`
71. The exit adds no per-frame allocation in the hot path (a test or a heap-profile reading over 600 frames with leavers shows no growth attributable to the exit), and the player bundle sizes per chunk are reported against `69df406` in the README, with a decision for any growth beyond tech.md's budget. `[unit]` `[review]`

### 3.N Pins, re-pin and records (WP-6, WP-7)

72. **Pins that don't move:** GOLDEN (`world.test.ts`), `loop.trace`, sim and terrain parity, the stingers pin, and the config value pins of every kept value. `src/sim` and `src/agents` have no diff against `4373a54`. Deleted D6 values leave the value-pin table by its deletion convention (row removed, count updated, decision cited); no kept value's hash is edited. `[unit]` `[review]`
73. **Re-pin:** the render-parity phases that move (leavers, the shakes, P21) and `riders.pin.test.ts` are re-pinned in **one commit** of their own, made only after the owner's localhost preview. The commit message names the reason, lists every moved hash and the sign-off date, and no other file changes in it. Before that commit, any hash that moves for a reason other than the leavers, the shakes or P21 is a bug. `[review]`
74. **The owner's preview** covers: each refuge kind's exit in the game (the three fixed seeds); the rabbit's and deer's shakes and the fox's standing shake and shiver in studio close-ups; before and after; every tier; 1× and 2×; calm and fire; desktop and phone (390 px); reduced motion and reduced flash. `[evidence]`
75. **Each tier holds the frame target from the M9.8 overlay** in the owner's preview at the maximum scene (the ROADMAP exit test). `[evidence]`
76. `npm run test:run`, `npm run typecheck`, `npm run typecheck:e2e`, `npm run knip`, lint and `npm run build` pass locally; the full E2E suite is green in CI at the first push. `loop.ts` and `ThreeRenderer.ts` stay at about 200 lines (counts before and after in the README). `[unit]` `[e2e]` `[review]`
77. Records: D17's row in `docs/design/decisions.md` names M9.99 as built; `docs/design/refuges.md` "After banking" matches what shipped (the owlet included); tech.md is reviewed (leavers: a renderer-owned actor with its own clock, and the new diagnostics block); the README records R1–R5, the decisions taken (cap per tier, Q1–Q5), and the ROADMAP row is ticked only at close. `[review]`

## 4. Content spec

**No player-facing text is added, changed or removed.** `src/copy.ts` checked against D6:

| Key | Text | Verdict |
| --- | --- | --- |
| `toast.banked`, `toast.banked_one`, `toast.bankedProtected*`, `toast.bankedMeadow*` | "{n} safe. The fire passed." / "The stream held." / "Your backburn held." / "Saved by your backburn" | **Unchanged.** This is the "Rabbits saved" cue: it fires on the sim's `rabbitsEscaping` event at escape start, now the start of the climb out, so it still lands on the visible payoff. None of it mentions the swim |
| `toast.failed` | "Too hot. They fled downstream." / "Too hot. They ran for cover." | **Unchanged.** Failure copy for a refuge that failed (animals scatter), not D6's saved exit; D17 covers saved animals only (Q4) |
| Hints, objectives, how-to, run-over | — | Nothing describes where saved animals go. Unchanged |

Other cues on `rabbitsEscaping` keep their timing: the camera's 3.5 s focus on the refuge and the audio stinger (Q5).

**Studio labels** are the only new strings, in `.meta.ts`: short, sentence case, naming the motion, with units where they help. Defaults (each a tunable; ranges in `.meta.ts`):

| Group | Tunable (label) | Default |
| --- | --- | --- |
| Exit | Climb-out time (s) | 0.7 |
| | Walk-off time (s) | 3.0 |
| | Walk-off distance (m) | 2.5 |
| | Walk-off spread (°) | 25 |
| | Start delay per animal (s) | 0.12 |
| | Fade time (s) | 0.6 |
| | Burnt ground search reach (m) | 3 |
| | Leavers at once: High / Medium / Low | 8 / 8 / 6 |
| | Fast fade when replaced (s) | 0.25 |
| Rabbit shake | Shake time (s) / speed (Hz) / roll (°) / ear flick (°) | 0.7 / 10 / 18 / 30 |
| Deer shake | Shake time (s) / speed (Hz) / roll (°) / head-to-tail delay (s per bone) | 1.2 / 4.5 / 10 / 0.05 |
| Wet fur | Damp left after the shake / drying time (s) | 0.3 / 2.5 |
| Fox shake | Standing shake time (s) / speed (Hz) / roll (°) | 1.0 / 5 / 22 |
| | Shiver time (s) / strength (share of the standing shake) | 0.35 / 0.35 |
| | Standing speed (below this the fox counts as stopped) / hold (s) | 0.5 / 0.15 |
| Rider spring | Stiffness / damping / take-off dip / landing dip / max offset (m) | tuned in WP-4; max offset 0.012 |

## 5. Edge cases

| Case | Expected |
| --- | --- |
| A stream banks with no backburn (the front passed on its own) | The near bank is burnt by the passing front; criterion 5. If neither bank is burnt yet (a safety-valve bank), the dry fallback of criterion 13 |
| The bank's next columns are still burning | Criterion 14: the leaver keeps to non-burning columns or fades early; never walks into flames |
| Two refuges bank within one leaver lifetime (a meadow right before a stream) | Both groups leave; the per-tier cap applies across both; the oldest fast-fade (criterion 23) |
| A full line recruited while leavers are still walking | Live followers win the pool (criterion 24); the frame budget holds (criteria 68–70) |
| The fox runs on and the refuge scrolls off screen | Leavers keep their clock and are culled with the rest; they're freed on time (criterion 25) |
| A fast-forward (`fastForward`, catch-up) jumps past escape start | No leaver for an animal never drawn escaping (criterion 2); if it jumps mid-exit, the leaver's pose is the path at the elapsed time, and a finished one is freed at once |
| Paused mid-shake | Frozen; resumes from the same frame (criterion 29) |
| Reduced motion toggled mid-shake | Criterion 42 |
| Tier change mid-exit | Criterion 28 |
| Restart, title, run over mid-exit | Criterion 30 |
| A tunable at its range ends (shortest climb out, longest walk, cap 2) | No NaN, no foot below ground, criteria 11 and 16 still hold; timing bounds of criterion 20 are checked at defaults |
| The fox stops in the water (sheltering), then walks out slowly | Below `STAND_SPEED` on the bank for `STAND_HOLD`: the standing shake; no shiver if it never ran |
| The fox jumps out of the water | The shiver waits for landing (criterion 44); a standing shake can still follow if it stops while damp |
| The fox re-enters water mid-shake | Cancelled within 0.1 s; re-armed on the next exit |
| `soakT` runs out before the fox stops | No standing shake (it's dry) |
| The fox crosses a non-refuge stream | Same as a refuge stream: it shakes; followers in line don't (only leavers shake) |
| An owlet riding through the fox's shake | Stays seated (criterion 51) |
| A deer at a rock | Comes out of the mouth like the rabbits; no shake (dry) |
| An authored model (M16) for the rabbit or deer | The shake drives the same bone names on the standard skeleton; no species branch in the pose layer |

## 6. Out of scope

- **Any sim change:** `ESCAPE_DELAY`, `ESCAPE_S`, the `escaping` state, events and scoring stay as they are (decision 3). GOLDEN doesn't move.
- **Followers shaking while still in the line** after wading, and a shake for the owlet or the parent owl (Q1).
- **The M27 rain ending's use of the shake.** M9.99 builds the shake so it can be reused; M27 wires it.
- **Copy changes,** including the failure toast (Q4), and audio changes (Q5).
- **Where scattered (failed) animals go.** D17 covers saved animals only.
- **New refuge kinds** (M5 pond): criterion 1 makes adding one a typed row.
- **Final performance budgets** (M12). Measured against the provisional M9.8 targets.
- **Authored models** (M16).

## 7. Open questions

Each has a default the team builds to unless the owner overrules it at the preview.

- **Q1: Does a wet owlet shake?** The ROADMAP names rabbits and deer. **Default:** no; a stream owlet climbs out, walks off and dries over the walk (criteria 9, 39).
- **Q2: Wetness per animal or per species?** Today `ActorWater.soakBy` is per species family, so a wet leaver would darken every rabbit. **Default:** per animal copy (criterion 37), as each skinned copy is its own draw.
- **Q3: The fox's shake in the studio: one state or two?** **Default:** two, `shake` (standing) and `shiver` (running), so each can be replayed and tuned on its own.
- **Q4: "Too hot. They fled downstream."** It is failure copy, not D6's exit, but it still names downstream. **Default:** unchanged in M9.99; the Copywriter flags it for the owner at the preview.
- **Q5: The escape stinger** (`audio/scene.ts`: up to three "plop"s on `rabbitsEscaping`) sounds like animals entering water, and plays at rocks and meadows too. **Default:** unchanged in M9.99 (no audio scope); logged as a polish item at closeout.
- **Q6: Should the climb out start at the bank, not at escape start?** Between the bank and escape start (0.8 s) stream animals cheer in the water, as now. **Default:** no; the climb out starts at escape start (architecture §2.1), and criterion 11's "never in water" runs from the end of `climbOut`.
- **Q7: Stale D6 comments inside `src/sim`** (`followers.ts` `stepEscapes`, `types.ts` `rabbitsEscaping`). **Default:** left as they are, so `src/sim` has no diff (criterion 72); recorded in `decisions.md` and fixed in the next milestone that edits the sim.
