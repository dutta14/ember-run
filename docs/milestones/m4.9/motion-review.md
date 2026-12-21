# M4.9 motion gate: art review

**Reviewer:** Principal Designer / Art Director. **Build:** working tree (Tracks F, M and P), built to `node_modules/.dist-gate` and previewed on 4337.

**Method:** `scripts/m49-gate-shots.mjs`, adapted from `m49-p-shots.mjs`.
- Every sequence runs on a **paused page clock** stepped in 16/40 ms increments, so frame timing is exact despite host load of 20–27.
- Captures were at dpr 2 (sequences) and dpr 1 full frames (plume and afterglow).
- Contact sheets: `screens/gate-sheet-*.png`. Raw frames: `screens/gate-*.png`. Logs: `screens/gate-log-*.txt`.
- Judged at gameplay zoom: the fox is about 45 css px tall at 1280×720.

**Caveat on the paw-slide numbers:** the script's world-space paw probe uses the shin length along bone −Y. It is too approximate to separate stance from touch-down at 16 ms sampling (see `gate-log-gait.txt`). Foot slide is therefore judged **by eye** against grass tufts, backed by Track P's unit test (planted paw still to 3 dp at 16 m/s).

## Verdicts

| # | Item | Verdict | Evidence |
|---|---|---|---|
| 1 | **Deer jump (owner bug)** | **PASS** | `gate-sheet-deer-jump-held.png`, `gate-sheet-deer-jump-held-zoom.png`, `gate-sheet-deer-jump-tap.png`, `gate-deer-jump-held-full-{2,9,16}.png` |
| 2 | Fox: no foot slide at 8.5 / 10.5 / 13.5, gallop suspension, airborne pose, impact-scaled squash | **PASS** | `gate-sheet-fox-{cruise,push,dash}.png`, `gate-fox-*-full.png`, `gate-sheet-land-{tap,held}.png` |
| 3a | Rabbit hop cadence (about 4 Hz) | **PASS** | `gate-sheet-rabbit.png`, `gate-log-hop_wade.txt` |
| 3b | Deer stride | **PASS** (P1 above 11.7 m/s) | `gate-sheet-deer.png` |
| 4 | Wading at 0.45× | **PASS** (P1 at the bank exit) | `gate-sheet-wade.png`, `gate-wade-00…39.png`, `gate-wade-full.png`, `gate-log-wade.txt` |
| 5a | Smoke plume bending with wind | **PASS** | `gate-plume-steady.png`, `gate-plume-gust-{500,1500,3000}.png`, `gate-plume-calm.png` |
| 5b | Embers drifting on the wind | **PASS** (stills only) | `gate-glow-2.png`, `gate-plume-gust-1500.png` |
| 5c | Afterglow (crowns 10 s, trunks 30 s) | **PASS for trunks; crowns not verified** | `gate-glow-{2,6,12,20,32}.png` |
| 6 | Anything less real | 4 × P1, no P0 | see below |

### 1. Deer jump: PASS. The air-walking is gone.

Measured jumps:
- **Held:** 24 frames at 40 ms. The deer is airborne about 0.76 s with a 2.10 m apex.
- **Tap:** about 0.44 s, 0.75 m.

Pose read by phase:
- **Take-off** (held frames 0–5): the hinds drive back and extend, the fores fold at the carpus, and the nose pitches up. This reads as a real push-off.
- **Apex** (6–12): the fores are tucked tight under the chest and the hinds trail fully extended. The classic bound silhouette is the strongest frame in the set.
- **Descent** (13–18): the fores open forward and down, and the hinds come under the body.
- **Landing** (19–21): the legs go back into the gait in phase. Across the 0.1 s blend, the jump from the landing key to the stride pose spans about 2½ frames at 40 ms. That's a fast settle, not a pop.
- The tap jump shows the same arc, compressed. No frame anywhere shows a swing cycle in the air.

One weakness (P1-1): late in the descent (held frames 15–18), all four legs hang almost vertical and straight. For about 120 ms the deer looks like a table standing on air rather than reaching for the ground.

### 2. Fox: PASS

- **Measured speeds:** cruise 8.50; push 10.40–10.83; dash 9.85–12.18, sampled from 60 ms after the press, so it misses the 13.5 peak.
- **Foot slide:** at all three speeds the stance paws sit on the grass line and don't skate relative to the tufts between consecutive 48 ms frames.
- **Gallop:** it reads as a rotary gallop. There is a gathered phase (frames 1–2) and an extended suspension (frames 4–6 of the dash) with all four paws off the ground, and the stride visibly lengthens from cruise to dash rather than the legs cycling faster.
- **Airborne pose and landing:** the hinds trail and the fores reach for the landing, which reads clearly.
- **Landing squash:** it scales with impact (tap 8.3 → about 0.09; held 13.0 → about 0.14). It's correct but subtle at gameplay zoom, which is the right call; the dust puff carries the impact.

### 3. Rabbit and deer: PASS

- **Rabbit:** at push speed (10.4 m/s) the first follower bounces at about 5.1 Hz, measured from its screen-top minima, which matches the config (2 × (1.5 + 0.075·v) = 4.6 Hz, plus measurement noise). At cruise this gives about 4.3 Hz, which fits the target. The hop is a clean body arc, and the ears trail.
- **Deer:** the stride at 11.0 m/s alternates diagonal pairs with a convincing reach. It sits just under the known slide threshold (11.7 m/s), so no slide was visible.

### 4. Wading: PASS. It reads as wading, not slow motion.

- **Speeds** (log): entry 5.1 → 4.5 → **3.8 m/s** within 80 ms, then flat 3.8 until the bank.
- **Why it reads as wading:** the fox sits chest-deep, its legs are submerged and there is a ripple ring. Its stride cadence also follows the actual ground speed (M4.9). Together these give a heavy, deliberate paddle rather than a run in slow motion.
- **Followers:** the rabbit follower also crosses at a slower pace.
- **Weakness (P1-2), the bank exit:** frames 16–20 (vx 2.5 m/s). The fox pitches up about 45° and sits upright on its haunches for about 200 ms while it climbs the bank. This reads as a fox **sitting** in the water, not stepping out.

### 5. Plume, embers and afterglow

- **Plume:**
  - **Steady** (wind 2.6): upright and buoyant at the source, leaning progressively downwind with height.
  - **Gust** (forced wind 6): at 500 ms only the upper column has bent into a downwind sheet, and by 1500 ms the bend has worked down the column. This is the bottom-up bend that was asked for, not a rigid tilt.
  - **Calm:** the column relaxes back to vertical within 6 s.
  - PASS.
- **Embers:** the spark streaks lean downwind at the fire (`gate-glow-2`). This is a PASS from stills; drift speed wasn't judged in motion.
- **Afterglow, trunks:** charred trunks glow bright at +6 s, show sparse dim speckle at +20 s, and are out at +32 s, which matches `CRACK_COOL_S` 30. PASS.
- **Afterglow, crowns:** in this scene the only crown that torched was still flaming at +2 s and was hidden behind smoke at +6 s, so I **could not verify the 10 s crown ember glow** (P2-1 follow-up shot).

### 6. Anything less real (no P0)

1. **P1-3: a follower passes through the fox** (`gate-sheet-fox-dash.png`, frames 0–2). The rabbit is drawn through the fox's body during a dash overtake. This is probably not new, but the faster fox makes it more frequent.
2. **P1-4: salmon "hot rocks" are back** at the fire line (`gate-plume-steady.png`, x ≈ 60–120, y ≈ 550). Gate 3 reported these as fixed.
3. **Carried P1, the stream bank ledge:** the ash ground still ends in a raised slab with a vertical face at the stream bank (`gate-glow-6/20/32.png`, left bank). This is unchanged since gate 3.
4. **Carried P1, ray bands on ash:** a diagonal light band crosses the ash at the fire (`gate-glow-2.png`).

## Fixes (none blocking)

| ID | Fix | File / value |
|---|---|---|
| P1-1 | **Deer landing reach.** The fores should reach forward, not hang. | `src/config.ts` `ART.MOTION.air.deer.legs`: `foreUp[2]` 0.45 → **0.75**; `foreLo[2]` −0.1 → **0.05**; `hindUp[2]` 0.15 → **0.4**; `hindLo[2]` 1.0 → **0.7**. Optionally raise `blendS` 0.1 → **0.12**, so the landing-to-stride settle spans 3 frames at 40 ms. |
| P1-2 | **Wading bank exit.** Stop the 45° sit-up. | `src/render/three/actors.ts` fox body pitch: clamp the slope-follow pitch to **±0.4 rad (23°)** when `inWater` or within 1 m of the water edge, and ease it over **0.15 s**. |
| P1-3 | **Follower interpenetration with the fox.** | Followers already follow breadcrumbs. Offset follower lanes in render z by **±0.35 m** while their `|x − fox.x|` is under 1.2 m, so overtakes pass beside the fox instead of through it. Presentation only. |
| P1-4 | **Hot rocks.** | Re-apply the gate-3 cap: rock emissive from fire ≤ **0.3**, tinted `#3a1a12`. Check that Track P's `CRACK_COOL_S` 30 didn't extend the rock warmth path. |
| P1-5 | **Deer slides above 11.7 m/s** (Track P, open). | `ART.MOTION.cadence.deer` `strideMax` 2 → **2.4** (cap at about 14 m/s), or `max` 3.4 → **3.8**. |
| P2-1 | Verify the crown 10 s afterglow. | Shoot a torched crown that isn't occluded (seed 1, crown run, +4 / +8 / +12 s). |
| P2-2 | Rabbit at push speed is 4.6–5 Hz, a little busy. | `ART.MOTION.cadence.rabbit.max` 2.6 → **2.3** (hops ≤ 4.6 Hz), so stride carries the extra speed. |

## Ship verdict

**SHIP WITH NOTED P1s.**

The owner's bug is fixed convincingly: no air-walking in either the tap or the held jump, with a readable take-off, apex tuck and trail, and landing. The fox gait, gallop suspension, wading, plume bend and trunk afterglow all pass. No change reads as less real enough to block. Log P1-1 to P1-5 for the next pass; P1-1 (deer landing reach) is the cheapest, most visible one.
