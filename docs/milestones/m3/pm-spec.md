# Ember Run — M3 Product Spec: Feel (juice, haptics, first audio pass)

Source of truth: [`architecture.md`](architecture.md) for scope and module layout, [`GAME_DESIGN.md`](../../GAME_DESIGN.md) §1 (pillars 1 Flow and 5 Atmosphere), §3.1, §3.9 and §6. The current state is in the [M2 README](../m2/README.md). Numbers come from `src/config.ts` or the architecture unless marked **[PM default]**. Every [PM default] is a starting value that lives in `config.ts`; engineering may tune it as long as the AC that cites it still passes. Items that depend on an open question are marked **(→OQn)**, and the AC assumes the recommended answer in §7.

Tags:
- **[U]** Vitest unit test (`sim/`, `game/feel.ts`, `game/haptics.ts`, `audio/scene.ts`, `audio/AudioEngine.ts` with a fake `AudioContext`, settings).
- **[C]** Solid component test.
- **[B]** Scripted browser check (Playwright, `scripts/m3-qa.mjs`, using `?debug=1`).
- **[M]** Manual check on a real device.
- **[P]** Playtest.

---

## 1. Goal

Every press, landing and fire moment answers back through motion, light, touch and sound, so a run feels good enough that players start another one without being asked.

**Exit test (§6 "players want one more run"), made concrete in §3.12:**
- At least 4 of 5 new players start a run on their own after being told they can stop.
- At least 4 of 5 prefer the M3 build over the same build with feel turned off (`?feel=0`) in a blind A/B.
- The automated "no dead action" check (§3.10 rule 2) passes: every action and key event in the matrix produces a visual and an audio cue.

## 2. User stories

1. As a **player**, I want late jump presses and early jump presses to still count, so that the fox does what I meant instead of what I timed.
2. As a **player**, I want a tap to hop and a hold to leap, with clearly different heights, so that I control my line precisely.
3. As a **player**, I want landing well on a downslope to give me speed, and a careless big drop to cost me a little, so that a good line feels rewarding (pillar 1).
4. As a **player**, I want every jump, landing, dash, pickup and recruit to have a visible and audible "snap", so that nothing I do feels dead.
5. As a **player**, I want to hear the fire grow louder and move across my speakers as it closes in, so that I sense danger before I read a meter (pillar 5).
6. As a **player who banks a refuge**, I want a small celebration I can see, hear and feel, so that saving the rabbits lands emotionally.
7. As a **phone player**, I want short, gentle vibrations on key moments, and a way to turn them off.
8. As a **player in a shared space**, I want to mute instantly with `M` and set master, effects and ambience volumes separately, and have those choices remembered.
9. As a **player sensitive to motion or flashing**, I want camera kicks, speed lines and flashes toned down or removed by the settings I already use.
10. As a **deaf or hard-of-hearing player**, I want every sound to have a visual or announced counterpart, so that I miss nothing important without audio.
11. As a **keyboard or screen-reader user**, I want the volume controls to behave like real sliders, and the mute key to tell me whether sound is now on or off.
12. As a **player on a low-end phone**, I want sound to cost me no frames.

## 3. Acceptance criteria

### 3.1 Movement feel (sim)

All tuning lives in `FOX` in `config.ts`. **Hard constraint:** every existing test in `src/sim/` stays green with its assertions unchanged. That includes the refuge and backburn scenario tests (`refuges.test.ts`: "usually fails without a backburn and usually banks with one", seed sweeps), the pace test in `world.test.ts` ("hands-off fox reaches the first stream, heat ends the run before 1500 m") and determinism. If a feel change breaks one of these, the tuning is wrong, not the test. The sim stays deterministic: `?seed=` plus the same inputs still gives identical snapshots, and nothing in `feel.ts`, audio or haptics writes to the world.

1. **[U] Coyote time (verify, keep 0.10 s).**
   - A jump press up to 0.10 s (6 steps) after the fox leaves the ground by running off a crest starts a full jump.
   - A press at 0.12 s or later after leaving the ground does nothing.
   - Coyote time never applies after a jump: once the fox has jumped, a second press in the air doesn't jump again (no double jump).
2. **[U] Jump buffer (verify, keep 0.10 s).**
   - A press up to 0.10 s before touchdown jumps on the touchdown step or the next step (≤ 1 step, 16.7 ms, after touchdown).
   - A press 0.12 s or more before touchdown is dropped: the fox lands and doesn't jump.
   - A buffered jump with the button still held counts as held (a buffered press can become a full leap).
   - Buffered jumps work landing on water too, so the player can bounce through a stream without stopping in it (and so without sheltering, M1 §3.6).
3. **[U] Variable jump height (verify and lock in).**
   - A one-step tap reaches an apex of 1.35 m ± 0.1 above flat ground.
   - Holding for the full `JUMP_HOLD_MAX` (0.25 s) reaches 2.45 m ± 0.15.
   - Apex height strictly increases for holds of 0.05, 0.10, 0.15, 0.20 and 0.25 s. Holding longer than 0.25 s adds nothing.
   - Releasing early does not cut velocity: no jump-cut in M3 **(→OQ1)**.
   - M1 guarantees still hold: a tap jump clears one burning column, and a full-speed held jump clears a 6 m stream.
4. **[U] Landing recovery (new).** Impact speed = `−vy` on the touchdown step.
   - **Hard landing:** impact ≥ 13 m/s **[PM default] `LAND_HARD_VY`**. That's a fall of about 2.8 m, for example off a crest or down into a stream bed. A full leap on flat ground lands at about 12.2 m/s and is **not** hard, so the core move is never punished **(→OQ2)**.
   - On a hard landing on flat or uphill ground, `vx` is multiplied by `1 − dip`. The dip scales linearly from 0.12 at 13 m/s to 0.20 at 18 m/s and above **[PM default] `LAND_DIP_MIN`, `LAND_DIP_MAX`**. Normal acceleration recovers it. There's no stun and no input lockout.
   - **No dip** when the landing ground slopes down in the direction of travel (slope ≤ −0.12), when landing in water, or while a dash is active (`dashT > 0`).
   - Walking back (`vx < 0`): no dip.
5. **[U] Dash timing.**
   - **Startup:** the impulse applies on the same sim step as the press. There are no startup frames, as in M1.
   - **Active:** 0.35 s at +6 m/s on the target, unchanged.
   - **Recovery (new):** when `dashT` reaches 0, while `vx` is above the target the fox slows at 6 m/s² **[PM default] `DASH_RECOVER_DECEL`** instead of the normal 10 m/s², so the dash glides out instead of snapping back. Braking overrides this (it uses `BRAKE`).
   - The cost (0.3), stamina regen and low-stamina behavior are unchanged. A dash during a dash is allowed if stamina allows. It restarts the 0.35 s timer and adds the impulse once.
6. **[U] Downhill speed reward (new).**
   - **Carry:** while grounded on a downslope (slope < −0.05) with `vx` above the slope target, the fox slows at only 2 m/s² **[PM default] `DOWNHILL_CARRY_DECEL`**, so speed earned on a descent isn't stripped away on the next gentle section.
   - **Slope landing:** touching down on a downslope (slope ≤ −0.12) with impact ≥ 7 m/s adds +1.2 m/s **[PM default] `SLOPE_LAND_BOOST`** to `vx`. This is the "good line" reward.
   - **Cap:** outside a dash, `vx` never exceeds 12.5 m/s **[PM default] `MAX_RUN_SPEED`**. During a dash, the cap is `MAX_RUN_SPEED + DASH_BOOST`.
   - On flat ground and uphill, behavior is identical to M1.
7. **[U] Regression scenario.** Over seeds 1–20 with autopilot, these stay within ±10% of their M2 values: the mean time to reach the first stream, and the share of runs that bank with a backburn. Values outside that band need a decisions.md entry.

### 3.2 Feel cues (`game/feel.ts`, pure)

1. **[U]** `feel.ts` turns the previous and current fox state plus the drained events into a list of `FeelCue`s, once per rendered frame. It has no DOM, no audio and no randomness. Given the same inputs, it gives the same cues.
2. **[U] Cue types and triggers:**

| Cue | Trigger | Payload |
|---|---|---|
| `jump` | Fox leaves the ground through a jump (not by walking off a crest) | — |
| `land` | Airborne → grounded | `impact` (m/s), `tier`: soft < 7, medium 7–11, hard ≥ 11 (visual tiers, separate from the sim's 13 m/s dip), `surface`, `slopeBoost` boolean |
| `dash` | Dash applied | — |
| `dashDenied` | `lowStamina` event | — |
| `speed` | Continuous: `vx ≥ 10` m/s, or dash active | `level` 0–1 (0 at 10 m/s, 1 at 13 m/s or dashing) |
| `emberPicked` / `emberDropped` / `emberOut` / `emberDenied` | Matching events (`emberDenied` = `noEmber` or `nothingToBurn`) | source / x / reason |
| `followerJoined` / `followerScattered` / `lineFull` | Matching events | id |
| `sheltered` / `refugeBanked` / `refugeFailed` | Matching events | refugeId, n, protected |
| `nearMiss` | The fox is airborne over a burning ground column (intensity > 0.2) with < 2 m clearance, at most once per 1.5 s; or the `heatWarning` event (strong) | `strength`: 0.5 (hop) or 1 (heat warning) |
| `closeCall` | `closeCall` event | — |
| `spotFire` | `spotFire` event | `toX` |
| `objective` | `objectiveComplete` event | id |
| `runOver` | `runOver` event | — |

3. **[U]** `idleFled` produces no cue (M1: an idle rabbit flees silently).
4. **[U]** No cues are produced while paused, during a renderer swap, or on frames where the sim didn't step.

### 3.3 Visual juice

Delivered through the optional `GameRenderer.cue(c)` method. The sim never knows about it. "3D" = Three.js renderer, "2D" = PixiJS fallback. RM = reduced motion (effective, M1 §3.11), RF = reduced flash. Strengths are **[PM default]** and live in config.

| # | Effect | Trigger | Strength | 3D | 2D | Under RM | Under RF |
|---|---|---|---|---|---|---|---|
| 1 | Landing squash + dust puff | `land` | Squash: soft 5%, medium 12%, hard 20% height, 120 ms recovery. Dust: soft none, medium 6 particles, hard 14. Slope boost adds a forward-sweeping puff | ✅ (extend M2 squash, scale by impact) | ✅ | Squash halved, dust count halved, no camera kick | Unchanged |
| 2 | Jump stretch | `jump` | 10% vertical stretch, 100 ms | ✅ (extend M2 stretch) | ✅ | 5% | Unchanged |
| 3 | Dash streak | `dash` | Tail streak behind the fox for the dash duration, fading over 150 ms after | ✅ | ✅ cheap version (3 ghost copies at 40/25/10% alpha) | Streak only, no ghosts | Unchanged |
| 4 | Speed lines | `speed.level > 0` | Up to 12 thin horizontal lines in the foreground, opacity ∝ level, max 35% | ✅ | ❌ | **Off** | Unchanged |
| 5 | Ember pickup flash | `emberPicked` | Warm glow at the mouth, 0 → peak → 0 over 250 ms | ✅ | ✅ | Unchanged | Glow rises and falls over ≥ 400 ms with no sharp peak; no luminance swing above 3 Hz |
| 6 | Follower join pop + trail sparkle | `followerJoined` | Rabbit scales 1.0 → 1.25 → 1.0 over 200 ms; 6 sparkles along its path over 0.6 s | ✅ | ✅ pop only | Pop at 1.1×, no sparkles | Sparkles non-flashing (steady fade) |
| 7 | Refuge banked burst | `refugeBanked` | Adds a radial burst of 24 particles and a soft ring over the existing M1.5/M2 bloom, 1.2 s | ✅ | Existing M1.5 bloom and sparkles only | 8 particles, no ring expansion | No bloom spike; steady glow |
| 8 | Near-miss heat vignette | `nearMiss` | Warm vignette pulse at the screen edge, 30% (hop) or 50% (heat warning) opacity, 400 ms | ✅ | ✅ | Unchanged (no motion) | Steady tint held for 600 ms, no pulse |
| 9 | Camera micro-kick | Hard `land`, `dash` | Land: 0.12 m down then back over 150 ms. Dash: 0.15 m back along x, 180 ms | ✅ | Optional | **Off** | Unchanged |
| 10 | HUD stamina-empty pulse | `dash` leaves stamina < 0.3, or `dashDenied` | One outline pulse, 300 ms (CSS). Extends M1's "too low" cue | DOM, both | DOM, both | Static outline for 600 ms, no scale | Static outline |
| 11 | HUD heat-critical pulse | heat ≥ 0.75 (`HEAT_WARN`), until heat < 0.70 | 1 Hz outline pulse on the heat meter (CSS) | DOM, both | DOM, both | Static outline, no scale | Static outline, no luminance swing |
| 12 | Close-call relief | `closeCall` | Vignette cools out over 500 ms plus a single soft sparkle at the fox | ✅ | ✅ vignette only | Unchanged | Unchanged |

1. **[U/C]** Each row above is triggered only by its cue, and respects RM/RF exactly as listed. The settings are read live: toggling mid-run takes effect on the next frame.
2. **[M]** Juice never hides the fox, the fire front, a refuge marker or the HUD. Speed lines and the vignette sit behind the HUD and outside the middle 40% of the frame.
3. **[B]** With `?debug=1`, `window.__ember.feel` exposes a per-cue counter, so the browser checks can assert each cue fired.
4. **[M]** Juice particles come from the existing pools and caps (`FIRE_FX`, `QUALITY.misc`). On the Low tier, juice particle counts are halved. Nothing in juice allocates per frame.

### 3.4 Haptics (`game/haptics.ts`)

1. **[U] Gate.** A vibration plays only when all of these hold:
   - `navigator.vibrate` exists;
   - the primary pointer is coarse (`matchMedia('(pointer: coarse)')`);
   - the **Vibration** setting is on;
   - the document is visible;
   - the screen is Playing (or the run just ended, for the run-over pattern).
   
   Desktop never vibrates, including touch-screen laptops with a fine primary pointer.
2. **[U] Patterns (ms)** **[PM default]**:

| Moment | Cue | Pattern |
|---|---|---|
| Hard landing | `land` with `tier = hard` | `[12]` |
| Dash | `dash` | `[18]` |
| Ember pickup | `emberPicked` | `[10, 40, 10]` |
| Refuge banked | `refugeBanked` | `[20, 80, 20, 80, 40]` |
| Run over | `runOver` | `[60, 120, 30]` |

3. **[U] Rate limit.** At least 100 ms between the start of two patterns. Refuge banked and run over always play and replace whatever is running. A lower-ranked pattern arriving within 100 ms is dropped, not queued.
4. **[U]** On pause, tab hidden or quitting to the title, `navigator.vibrate(0)` cancels any running pattern.
5. **[U]** If `navigator.vibrate` throws or returns `false`, haptics disable themselves for the session with no error and no message.

### 3.5 Audio: sound IDs

Procedural Web Audio only. No audio files ship in M3. IDs are abstract (`SoundId` union in `soundBank.ts`), so M29 can swap in samples without touching callers. Priority runs from 5 (highest) to 1. "Loop" voices are reserved (§3.6 rule 4).

| ID | Bus | Trigger | Priority | Character (rough) |
|---|---|---|---|---|
| `amb.fireRoar` | Ambience | Loop. Level from fire nearness and intensity | Loop | Low filtered brown noise, slow swell, felt more than heard |
| `amb.fireCrackle` | Ambience | Loop. Density from nearby burning columns, including spot fires | Loop | Sparse random clicks and pops (noise bursts, 2–8 kHz), denser and brighter nearer |
| `amb.wind` | Ambience | Loop. Level from fox speed × wind strength | Loop | Band-passed noise with slow gusting, airy |
| `amb.water` | Ambience | Loop. Within 25 m of a stream, peaks in it | Loop | Gentle bubbling burble, high-passed |
| `ember.carry` | Effects | Loop while carrying. Sputters when `emberFading` | Loop | Quiet hiss with a soft tick, close to the fox |
| `heat.heartbeat` | Effects | Loop while heat ≥ 0.75, until < 0.70. Rate 70 → 110 bpm as heat goes 0.75 → 1 | Loop | Low, soft double thump, felt rather than alarming |
| `fox.step` | Effects | Each gait contact while grounded and moving (§3.7 rule 4). Param `surface`: grass / ash / water | 1 | Grass: soft brushed tick. Ash: dry crunch, slightly hollow. Water: small splash |
| `fox.jump` | Effects | `jump` cue | 2 | Short soft pushoff, a breathy "hup" from filtered noise |
| `fox.land` | Effects | `land` cue. Param `impact`, `surface` | 2 (soft/medium), 3 (hard) | Thud whose weight and low end scale with impact. Water landing = splash |
| `fox.slopeBoost` | Effects | `land` with `slopeBoost` | 3 | Short rising whoosh layered on the land |
| `fox.dash` | Effects | `dash` cue | 3 | Fast filtered-noise whoosh, sweeping up then away |
| `fox.dashDenied` | Effects | `dashDenied` cue | 2 | Muted puff, short and low. Clearly "not now", never a buzzer |
| `fox.splash` | Effects | `soaked` event without a `sheltered` event in the same frame | 2 | Bright splash with a short tail |
| `ember.pickup` | Effects | `emberPicked` | 3 | Sizzle up, then settles into `ember.carry` |
| `ember.drop` | Effects | `emberDropped` | 3 | Soft whump of ignition with a crackle tail |
| `ember.out` | Effects | `emberOut` (water: steam fizz; expired: dying hiss) | 3 | Fizz / hiss down |
| `ember.denied` | Effects | `emberDenied` | 2 | Muffled dry tick |
| `follower.join` | Effects | `followerJoined` | 4 | Soft rising two-note chirp, pitch varies slightly per rabbit |
| `follower.lineFull` | Effects | `lineFull` | 2 | Single soft low chirp |
| `follower.scatter` | Effects | `followerScattered` | 4 | Soft descending rustle of leaves. Never harsh, never a cry |
| `refuge.sheltered` | Effects | `sheltered` | 4 | Water plop and a calm, low major chord swell |
| `refuge.banked` | Effects | `refugeBanked` | 5 | Gentle rising chime arpeggio, 4 notes, ~1.2 s. Protected banks add a fifth, higher note |
| `refuge.failed` | Effects | `refugeFailed` | 5 | Soft descending rustle with a low muted tone. Sad, not punishing |
| `heat.closeCall` | Effects | `closeCall` | 4 | Exhale-like noise swell that resolves to a soft single chime |
| `fire.spot` | Effects | `spotFire` | 3 | Distant low whoomph, panned to the landing spot |
| `ui.objective` | Effects | `objective` | 4 | Two bright notes, distinct from the banked arpeggio |
| `run.over` | Effects | `runOver` | 5 | Calm low swell that fades with the beds. No sting |
| `ui.click` | Effects | Any button, checkbox or radio activation in menus | 3 | Short soft wooden tick |
| `ui.preview` | Effects / Ambience | Volume slider changes (§3.9 rule 6) | 3 | A `ui.click` for Master and Effects; a 600 ms wind swell for Ambience |

1. **[U]** `audio/scene.ts` maps every cue and event above to its ID. A test asserts every `GameEventType` except `idleFled` maps to a sound (`heatWarning` maps to starting `heat.heartbeat`), so a new event type can't ship without sound.
2. **[U]** Rate limits per ID: the same one-shot ID plays at most once per 50 ms (steps excepted), and at most 2 instances of `follower.join`, `ember.*` or `fox.land` play at once. Merged events (several rabbits joining in one frame) play one sound with a slightly richer variant, not a stack.
3. **[U]** Synthesis uses noise buffers generated once at init from a fixed seed. Nothing in audio uses `Math.random` in a way that affects the sim. Small per-play pitch variation (±3%) uses a local audio-only RNG.
4. **[M]** Every sound reads as calm and hopeful (GAME_DESIGN §1 tone). Nothing is shrill, alarming or a buzzer. Fail and scatter sounds are softer than banked.

### 3.6 Audio: mixer (`AudioEngine.ts`)

1. **[U] Buses.** `effects → master`, `ambience → master`, `master → compressor/limiter → destination`. Settings map to bus gains (§3.9). The limiter ceiling is −1 dBFS.
2. **[U] Ducking.**
   - `refuge.banked`, `refuge.failed`, `follower.scatter`, `heat.closeCall`, `ui.objective` and `run.over` duck the ambience bus by −6 dB. `follower.join` and `refuge.sheltered` duck by −3 dB.
   - Attack 40 ms, held for the stinger's length, release 500 ms.
   - Overlapping ducks take the deepest, never stack below −9 dB.
3. **[U] Pan and distance.**
   - Each positional one-shot gets a `StereoPannerNode` value from its on-screen horizontal position: `pan = clamp((screenX − 0.5) × 1.6, −0.8, 0.8)`. Screen position comes from the shared framing math, so both renderers give the same pan.
   - Off-screen sources clamp to ±0.8. No cue is ever hard-panned to one ear.
   - Fire beds pan toward the fire front's screen position and attenuate with distance: full at ≤ 3 m, silent at ≥ 80 m **[PM default]**, with the same shaping exponent as the 3D nearness curve (1.8).
   - Fox sounds (steps, jump, land, dash, ember) follow the fox's screen-x.
4. **[U] Voice cap and stealing.**
   - At most **24** simultaneous voices. Loops (4 `amb.*`, `ember.carry`, `heat.heartbeat`) are reserved: they count toward the cap but are never stolen.
   - When a one-shot would exceed the cap, it steals the lowest-priority voice, oldest first, if that voice's priority is ≤ the new one's. Otherwise the new sound is dropped.
   - `fox.step` (priority 1) never steals; it's dropped.
   - A stolen voice fades out over 20 ms (no click).
   - Finished voices disconnect and release their nodes. The live node count returns to the loop baseline within 2 s of the last one-shot ending.
5. **[U] Smoothing.** All continuous parameters (bed gains, filters, pan) change with `setTargetAtTime` and a time constant ≥ 0.15 s. There are no per-frame node creations for beds.

### 3.7 Audio: scene mapping (`audio/scene.ts`, pure)

1. **[U]** Fire roar level rises monotonically as the front approaches (same intensity), and is 0 at ≥ 80 m.
2. **[U]** Crackle density rises with the number and intensity of burning columns within 40 m of the fox. Spot fires ahead add crackle panned right of the fox.
3. **[U]** Wind level = `0.2 + 0.8 × clamp(|vx| / 13)` × `(0.6 + 0.4 × clamp((wind − 2.5) / 3.5))` **[PM default]**. Standing still in calm wind is quiet but not silent.
4. **[U] Footsteps.** One `fox.step` per 1.6 m of ground distance covered **[PM default] `STEP_M`** (about 4.7 per second at 7.5 m/s), in either direction. None while airborne, none below 0.5 m/s.
   - `surface` is water in a water column, ash on a burnt column (ground fuel 0 and burnt), otherwise grass. A surface change takes effect on the next step.
5. **[U]** Water bed: 0 beyond 25 m from the nearest stream, rising to full in the water.

### 3.8 Audio: lifecycle

1. **[B] First-gesture unlock.** No `AudioContext` exists before the first user gesture (pointerdown, keydown or touchend) on the page. The first gesture creates it and calls `resume()`. A page load with no gesture never creates one and logs no autoplay warning.
2. **[U/B] One context per session.** The same `AudioContext` lives for the whole page session: restarts, quitting to the title and renderer swaps reuse it.
3. **[U/B] Pause.** On pause, gameplay buses fade to silence over 150 ms and the context is then suspended **(→OQ5)**.
   - While paused, the context may resume only to play `ui.click` and `ui.preview` in the Pause and Settings screens, and it suspends again 1 s after the last UI sound. Loops stay silent while paused.
4. **[U/B] Tab hidden.** The context is suspended within one `visibilitychange`, with no exception for UI sounds. The game is already auto-paused (M1). Returning to the tab doesn't resume the context until the player resumes play or uses a UI control.
5. **[U/B] Resume.** Resuming play resumes the context and fades beds back in over 300 ms from their current scene levels. A `resume()` rejection is swallowed, and the next gesture retries.
6. **[U] Run over.** Beds and loops fade to 0 over 1.5 s while `run.over` plays. The run-over screen has only UI sounds. Pressing Run again fades beds in over 1 s from the new run's scene.
7. **[U] Quit to title.** Beds and loops stop over 300 ms. The title has no ambience in M3 **(→OQ6)**.
8. **[B] Renderer swap** (context-loss fallback while paused, or a new view at run start): no audio node is created or destroyed by the swap. Pan keeps working from the new renderer's framing.
9. **[B] No growth.** Over 20 restarts (Run again or Pause → Restart) with a fixed seed, measured at each run start: `__ember.audio.contexts` stays 1, `__ember.audio.voices` equals the loop baseline, and `__ember.audio.nodes` is within ±2 of run 1.
10. **[U] Unavailable audio.** If `AudioContext` is missing or its constructor throws, the game runs silently with no console error. Settings shows `settings.sound.unavailable`, and `M` announces it (§4).
11. **[U]** When Sound is off, or Master is 0, no voices are created and the context is suspended, so muted play costs no audio CPU.

### 3.9 Settings

Settings gain a **Sound** group after **View** and before **Back**, and a **Vibration** checkbox at the end of the group. They stay reachable from Title and Pause.

1. **[C] Controls and defaults** **[PM default]**:

| Control | Type | Default | Range |
|---|---|---|---|
| Sound | Native checkbox | On | On/off |
| Master volume | Native `input type="range"` | 80 | 0–100, step 5 |
| Effects volume | Native `input type="range"` | 80 | 0–100, step 5 |
| Ambience volume | Native `input type="range"` | 60 | 0–100, step 5 |
| Vibration | Native checkbox; shown only when the haptics gate's device checks pass (vibrate support + coarse pointer) | On | On/off |

2. **[U] Gain mapping.** Bus gain = `(value / 100)²`. 0 is exactly silent. Sound off sets the master to 0 without changing the stored slider values, so turning it back on restores them.
3. **[C] Live apply.** Slider changes apply to the mix on `input` (while dragging), with gain smoothing of ~50 ms. They are persisted on `change` (release or key step), not on every `input` event.
4. **[C]** Sliders stay enabled while Sound is off. Changing them stores the value, and the group description shows `settings.sound.offNote`.
5. **[U] `M` key.**
   - Toggles Sound on any screen (Title, Playing, Paused, Settings, Run over).
   - Ignored with Ctrl, Meta or Alt held (so Cmd+M still minimizes on macOS), on key repeat, and while focus is in a text input (there are none today; this guards the future).
   - It's a user gesture, so it may also create the context.
   - It persists like the checkbox, and the checkbox reflects it immediately if Settings is open.
   - It is **not** a game key: it doesn't suppress browser defaults and doesn't count as gameplay input.
6. **[C] Preview.** On `change`, Master and Effects play `ui.preview` (a click) at the new level, and Ambience plays a 600 ms wind swell. Previews are throttled to one per 150 ms and don't play when Sound is off.
7. **[U] Persistence.** The values are stored in the existing `emberrun.settings` record as new fields: `sound`, `volMaster`, `volEffects`, `volAmbience`, `vibration`. The version stays `v: 1`, using the existing field-wise merge **(→OQ12)**.
   - A missing field takes its default.
   - Wrong type → default. Numbers are rounded to the nearest 5 and clamped to 0–100. `NaN` or `Infinity` → default.
   - Unknown fields are ignored and dropped on the next save.
   - If storage is unavailable, settings work in memory and the existing `settings.savedSession` note shows.
8. **[C]** The existing `settings.saved` confirmation shows after a Sound or Vibration change, as for other settings.

### 3.10 Accessibility and "no dead action"

1. **[U] Audio is never the only channel.** For every row in §3.5, a visual cue (§3.3), toast or announcement already exists or is added. The test from §3.5 rule 1 also checks each sound ID has a matching visual cue or feedback entry.
2. **[B] No-dead-action matrix.** With `?debug=1`, a scripted run presses each control and forces each event. For each one, within the same rendered frame there must be at least one visual cue counter increment (`__ember.feel`), and at least one sound scheduled (`__ember.audio.played`) with Sound on:
   - Jump (tap), jump (hold), landing (each tier), dash, dash denied, ember pickup, ember drop, ember denied, ember out (water and expired), follower join, line full, soaked, sheltered, banked, failed, scattered, close call, spot fire, objective, run over, pause (UI click), menu button (UI click), `M` (announcement).
3. **[C] Slider semantics.** Each volume control is a native range input with:
   - a visible `<label>`;
   - `aria-valuetext` of `{n}%` (and `settings.volume.off` at 0);
   - arrow keys ±5, PageUp/PageDown ±10, Home/End 0/100 (native behavior, verified);
   - a visible focus ring with contrast ≥ 3:1;
   - a hit area of at least 44×44 CSS px for the thumb on touch.
   
   Tab order: Sound → Master → Effects → Ambience → Vibration → Back.
4. **[C] `M` is announced.** Each toggle announces `announce.soundOn` or `announce.soundOff` through the existing polite announcer, and shows the matching toast during play. It's not throttled away: the newest state always wins (a fast double press announces only the final state).
5. **[C]** The keyboard controls line on the title includes `M` (§4).
6. **[M]** RM and RF rules in §3.3 hold in both renderers. No new effect flashes more than 3 times per second.
7. **[M]** HUD pulses don't change the meter's `aria-valuenow` and don't create announcements. Heat warning announcements stay as in M1.

### 3.11 Performance

1. **[B] Audio CPU on the main thread.** `scene.ts` plus the engine's per-frame update take ≤ 0.3 ms p95 per frame on desktop, and ≤ 1.0 ms p95 under 4× CPU throttle (measured with `performance.now()` around the audio update, exposed in `?debug=1`).
2. **[B] No frame cost from audio.** With the same seed and autopilot over 60 s:
   - p95 frame time with Sound on is within +0.5 ms of Sound off (desktop);
   - under 4× CPU throttle, average fps with Sound on is within 2 fps of Sound off;
   - sound being on never triggers a quality-tier downgrade that Sound off doesn't.
3. **[B] Init cost.** Noise buffer generation and graph setup on first gesture take ≤ 50 ms total and never cause a frame over 50 ms during play. If they would, they're done on the Play press, before the first run frame.
4. **[U]** At most 8 one-shot voices start per frame. Extra sounds in the same frame are dropped by priority.
5. **[M]** On a mid-range phone, with the fire close and 6 rabbits following, there's no audible crackling or dropout over 60 s.
6. **[B]** Juice keeps M2's budgets: ≤ 150 draw calls (speed lines and burst are pooled; ≤ 3 extra draw calls total), and 60 fps on desktop High.

### 3.12 Exit test protocol: "one more run" (§6)

1. **[P] Tooling.** `?feel=0` turns off juice, haptics and audio (sim tuning stays on, so both arms play identical physics) **(→OQ9)**. `?debug=1` logs per-run start time, end time and how each run started (Run again, Restart, Play) to the console for the facilitator.
2. **[P] Recruits.** 5 people new to Ember Run, at least 2 on phones with the ringer on and sound up, and the rest on laptops with headphones or speakers. Vibration on for phone players.
3. **[P] Part A, blind A/B** (about 12 min). Each player plays 2 runs on "A" and 2 on "B" (`?feel=1` vs `?feel=0`, labelled only A and B), with the same fixed seed. Order counterbalanced: players 1, 3 and 5 start with the M3 feel build.
   - Ask: "Which one would you rather keep playing, and why?" and "How did the fox feel to control?" (1–5).
   - **Pass:** ≥ 4 of 5 choose the M3 build, and the median control rating for it is ≥ 4.
4. **[P] Part B, "one more run"** (on the M3 build). After the A/B, the player plays one more required run. When it ends, the facilitator says, word for word: "That's everything we need. You can stop now, or keep playing if you like," and steps away from the screen for up to 5 minutes.
   - Record: whether they start another run, how many voluntary runs they play in the 5 minutes, and seconds from the run-over screen to their first voluntary Run again press.
   - **Pass:** ≥ 4 of 5 start at least one voluntary run. The median time to Run again is tracked, not gating (target ≤ 8 s).
5. **[P] Part C, dead-action interview.** Ask: "Was there anything you did where the game didn't seem to react?" Each mention is logged as a bug. **Pass:** no mention by 2 or more players of the same action.
6. **[P] Fail handling.**
   - Part A fails: collect the "why" answers and iterate on juice and audio.
   - Part B fails but A passes: the problem is likely in the loop or difficulty, not feel. Log it for M4 planning, but M3 doesn't ship as "passed".
   - M3's playtest may share a session with M2's pending playtest (M2 parts first) **(→OQ10)**.

## 4. Content spec (new strings only, in `src/copy.ts`; the Copywriter finalizes)

Voice: calm and plain, as in M1/M2. No audio jargon (bus, dB, context) in player-facing copy.

| ID | Where | Placeholder | Limit |
|---|---|---|---|
| `settings.sound` | Settings, Sound group legend | Sound | 16 |
| `settings.sound.desc` | Under the legend | Fire, wind and footsteps tell you how close danger is. | 90 |
| `settings.sound.toggle` | Checkbox label | Sound | 16 |
| `settings.sound.toggle.desc` | Checkbox description (keyboard players see the `M` hint via `KbdText`) | Press M to turn sound on or off at any time. | 60 |
| `settings.sound.offNote` | Group description while Sound is off | Sound is off. Your volume levels are kept. | 60 |
| `settings.sound.unavailable` | Replaces the group description when audio can't start; controls disabled | Sound isn't available in this browser. | 60 |
| `settings.volume.master` | Slider label | Master volume | 20 |
| `settings.volume.effects` | Slider label | Effects | 20 |
| `settings.volume.effects.desc` | Slider description | Footsteps, jumps, rabbits and chimes. | 50 |
| `settings.volume.ambience` | Slider label | Ambience | 20 |
| `settings.volume.ambience.desc` | Slider description | Fire, wind and water. | 50 |
| `settings.volume.value` | `aria-valuetext` and visible value | {n}% | 5 |
| `settings.volume.off` | `aria-valuetext` and visible value at 0 | Off | 5 |
| `settings.vibration` | Checkbox label | Vibration | 16 |
| `settings.vibration.desc` | Checkbox description | Short buzzes when you land hard, dash, grab an ember or save rabbits. | 80 |
| `toast.soundOn` | Toast during play, after `M` | Sound on | 16 |
| `toast.soundOff` | Toast during play, after `M` | Sound off. Press M to turn it back on. | 40 |
| `announce.soundOn` | Polite announcer, after `M` on any screen | Sound on | 24 |
| `announce.soundOff` | Polite announcer, after `M` on any screen | Sound off | 24 |
| `announce.soundUnavailable` | Polite announcer, after `M` when audio can't start | Sound isn't available in this browser | 50 |

**Changed strings** (the Copywriter keeps the existing wording otherwise):
- `title.controls.kbd`: append ` · M sound` (total ≤ 100 characters).
- `title.controls.kbd.sr`: append "M turns sound on or off."

Debug overlay text and `__ember` counters are not player-facing and stay out of `copy.ts`.

## 5. Edge cases

| # | Case | Expected behavior |
|---|---|---|
| 1 | First gesture is the Play click | Context is created on that click. The run starts at once; init work never delays the first frame past 50 ms (§3.11 rule 3). |
| 2 | First gesture is `M` before any sound has played | Toggles Sound off (default was on). The context may be created and then suspended. Nothing plays. |
| 3 | First gesture happens with Sound already off (persisted) | No context is needed. It's created lazily the first time Sound is turned on. |
| 4 | Browser blocks `resume()` (autoplay policy, iOS) | Game continues silently. The next gesture retries. No error, no toast. |
| 5 | iOS ring/silent switch on silent | Web Audio stays muted by the OS. This is expected and respected; we don't force playback mode. Haptics are unavailable on iOS Safari anyway (no `navigator.vibrate`), so the Vibration setting is hidden. |
| 6 | Context `interrupted` (iOS phone call, Siri) | Treated as suspended. Resumes on the next resume or gesture. The game is auto-paused by blur as in M1. |
| 7 | Headphones unplugged / output device changes mid-run | The browser handles routing. No crash, no reset of settings. |
| 8 | `AudioContext` constructor missing or throws | Silent game, `settings.sound.unavailable`, controls disabled, `M` announces `announce.soundUnavailable`. |
| 9 | Tab hidden during a stinger | Context suspends. The stinger doesn't replay on return. |
| 10 | Tab hidden for an hour | Context stays suspended; returning shows the paused game. No burst of queued sounds on resume. |
| 11 | Pause during the refuge-banked chime | Chime is cut with the 150 ms fade. It isn't replayed on resume. |
| 12 | Pause then Settings → move a slider | Context resumes briefly for the preview, then suspends 1 s later (§3.8 rule 3). |
| 13 | Run ends while carrying an ember with heat critical | `ember.carry` and `heat.heartbeat` stop with the 1.5 s fade. `run.over` plays once. |
| 14 | 6 rabbits join in one frame (unlikely but possible) | One `follower.join` sound (richer variant), one haptic-free pop per rabbit, one merged toast (M1). |
| 15 | 30 one-shots requested in one frame | ≤ 8 start (§3.11 rule 4). The rest are dropped by priority. The voice cap is never exceeded. |
| 16 | Footsteps at the voice cap | Dropped silently. They never steal. |
| 17 | Fox walks back (`vx < 0`) | Footsteps continue by distance. No landing dip. Speed lines off. |
| 18 | Fox stands still in the water | No footsteps. Water bed full. Splash only on entry. |
| 19 | Leap clean over a stream | No `fox.splash`, no shelter sound. Landing sound uses the far-bank surface. |
| 20 | Buffered jump on touching water | Jumps (§3.1 rule 2). The water landing still plays a splash, but there's no soak unless the fox's water-check passes as in M1. |
| 21 | Hard landing on a downslope | No dip (§3.1 rule 4). Slope-landing boost applies if impact ≥ 7 m/s. Visual tier hard; haptic plays. |
| 22 | Hard landing during a dash | No dip. Camera kick and haptic still play. |
| 23 | Dash pressed with stamina just under 0.3 | `dashDenied` sound + stamina pulse + existing once-per-run announcement. No haptic. |
| 24 | Vibration on but device lacks vibrate | Setting hidden. Calls never made. |
| 25 | Touch-screen laptop with a mouse | Fine primary pointer → no vibration, Vibration setting hidden. |
| 26 | Reduced motion toggled mid-dash | Speed lines and camera kick stop on the next frame. |
| 27 | Reduced flash on and a refuge banks | No bloom spike, steady glow, chime and haptic unchanged. |
| 28 | `M` held down | One toggle; repeats ignored. |
| 29 | `M` pressed twice within 200 ms | Final state applies. Announcer says only the final state. |
| 30 | Cmd+M / Ctrl+M | Ignored by the game. Browser/OS default happens. |
| 31 | Stored `volMaster: "loud"` or `250` or `-5` or `null` | `"loud"`/`null` → 80. `250` → 100. `-5` → 0. Others kept. |
| 32 | Stored settings from M2 (no sound fields) | Defaults for the new fields; existing fields kept. |
| 33 | Two tabs, both playing | Each has its own context and mix. Last settings write wins (M1). |
| 34 | 3D context lost mid-run → 2D swap while paused | Audio untouched. Pan uses the 2D framing after the swap. |
| 35 | 20 restarts in a row | §3.8 rule 9: one context, voice baseline, node count ±2. |
| 36 | 10-minute autopilot run | Node and voice counts stay bounded. No loop is ever duplicated. |
| 37 | Very long frame (GC hitch) | Sim catches up by up to 5 steps (M1). Feel coalesces cues from all steps into one frame; landing sounds don't double. |
| 38 | Master 0 but Sound on | Treated as muted for CPU (§3.8 rule 11). Checkbox still shows On. |
| 39 | `?feel=0` | No juice, no haptics, no audio context. Sim identical. Settings still editable and persisted. |
| 40 | Screen reader user mutes with `M` while the announcer queue is busy | The sound-state message jumps ahead of hints but behind run-over (priority between `tooHot` and `refugeFailed`). |

## 6. Out of scope (M3)

| Item | Why |
|---|---|
| Music, adaptive layers | GAME_DESIGN §6 puts it in M29. A score needs the final atmosphere and biomes to design against. |
| Recorded samples, voice | M29. Procedural keeps the download at zero, and abstract sound IDs make the upgrade a drop-in. |
| Per-biome ambience, rain, night sounds | Biomes and weather arrive in M17–M20. |
| Captions or on-screen sound indicators | Every sound already has a visual or announced counterpart (§3.10 rule 1). Captions add HUD clutter for no extra information in M3. |
| Mono audio toggle | Pan is capped at ±0.8 so nothing is single-ear only. Revisit if playtests show a need. |
| HRTF / 3D positional audio, reverb | CPU cost on phones, little value in a side-on view. Stereo pan + distance is enough. |
| HUD mute button | `M` and Settings cover it. A HUD button competes with touch controls for space **(→OQ7)**. |
| Title-screen ambience | Polish, not feel. The first gesture usually is Play **(→OQ6)**. |
| Jump-cut on release, double jump, wall or air moves | Would change jump arcs that the M1 guarantees and refuge tests depend on **(→OQ1)**. |
| Follower footsteps and per-rabbit sounds beyond join/scatter | Voice budget. Rabbit motion is already readable visually. |
| Gamepad rumble, iOS haptics | No gamepad support yet; iOS Safari has no vibrate API. |
| Analytics for "one more run" | No backend (M1 decision). The playtest is observed in person with debug logs. |

## 7. Open questions (each has a recommended default; engineering proceeds with it)

1. **OQ1 — Jump-cut on release.** Releasing jump early could cut upward velocity for a snappier hop.
   - **Recommended:** no. The hold-to-reduce-gravity model already gives a 1.8× apex ratio, and a cut would shrink tap hops below "clears one burning column". Revisit if playtesters say hops feel floaty.
2. **OQ2 — Hard-landing threshold for the speed dip.** 11 m/s (matches the visual "hard" tier) or 13 m/s?
   - **Recommended:** 13 m/s for the sim dip, 11 m/s for visuals and haptics. Full leaps should feel heavy but never cost speed.
3. **OQ3 — Shape of the downhill reward.** Carry + slope-landing boost, or only a higher `DOWNHILL_FAST`?
   - **Recommended:** carry + boost (§3.1 rule 6). Raising `DOWNHILL_FAST` alone rewards slope, not the line, and would shift the pace test more.
4. **OQ4 — Heartbeat trigger.** The architecture lists "close call (heartbeat thump)" with the close-call event, which fires on *recovery*.
   - **Recommended:** the heartbeat is a loop while heat ≥ 0.75, and the close-call event plays a relief sound. Danger sounds like danger; escape sounds like relief.
5. **OQ5 — UI sounds while paused.** The architecture suspends the context on pause, which would silence volume previews in Pause → Settings.
   - **Recommended:** suspend gameplay audio on pause, but allow brief resumes for UI and previews (§3.8 rule 3). Tab-hidden is always fully suspended.
6. **OQ6 — Title ambience.** A soft wind bed on the title after the first gesture.
   - **Recommended:** not in M3. Revisit in M29 with music.
7. **OQ7 — Touch players have no `M` key.** Should the HUD get a mute button?
   - **Recommended:** no. Pause → Settings is two taps. Revisit if the playtest shows phone players struggling.
8. **OQ8 — Default volumes.** Master 80, Effects 80, Ambience 60.
   - **Recommended:** ship these. Ambience sits under effects so cues stay readable over the roar. Tune after the playtest.
9. **OQ9 — `?feel=0` flag.** Needed for the blind A/B in §3.12.
   - **Recommended:** yes, URL-only, not in Settings. It turns off juice, haptics and audio but not sim tuning, so both arms have identical physics.
10. **OQ10 — Combine with M2's pending playtest?**
    - **Recommended:** yes, same session, M2 parts first, then M3 parts, with a 2-minute break. Different recruits for M3 are better but not required if M2's 5 haven't played M3.
11. **OQ11 — Should reduced motion also turn off haptics?**
    - **Recommended:** no. Haptics have their own setting, as audio does (architecture). The Vibration description says what it does.
12. **OQ12 — Bump the settings version for the new fields?**
    - **Recommended:** no. Keep `v: 1`. The field-wise merge already handles missing fields, and bumping would add a migration for no benefit.

## E2E coverage

Added by QA for M3.5 (see [m3.5/qa-report.md](../m3.5/qa-report.md)). Run with `npm run e2e`. [E2E] marks criteria with an asserting Playwright test; the others stay covered by unit tests (`npx vitest run`), the scripts in `scripts/` or the manual/playtest protocol.

| Criterion | Tag | Test (file › name) |
|---|---|---|
| Decisions 17 / M3.5 AC 27: Firebreak pill once | [E2E] | `e2e/m3-feel.spec.ts` › the backburn shows the Firebreak label over the gap exactly once |
| Decisions 16, 19: "The fire stopped at your firebreak" announced | [E2E] | `e2e/m3-feel.spec.ts` › the fire stopping at the firebreak is announced through the polite live region once |
| Decisions 18 (D6): banked rabbits escape downstream | [E2E] | `e2e/m3-feel.spec.ts` › banked rabbits escape downstream: they are seen escaping, then removed |
| Decisions 20 (D7b): "Sparks jumped the gap!" once | [E2E] | `e2e/m3-feel.spec.ts` › "Sparks jumped the gap!" is shown and announced once when a spot fire lands near the fox |
| Decisions 31: HUD "Fire stopped N m behind" | [E2E] | `e2e/m3-feel.spec.ts` › the HUD reads "Fire stopped N m behind" while the front is held at the firebreak |
| Run-over "Saved by your backburn" | [E2E] | `e2e/m3-feel.spec.ts` › the run-over screen credits the backburn under "Saved by your backburn" |
| §3.8.1 First-gesture unlock; §3.8.2 one context; §3.8.9 no growth | [E2E] | `e2e/m3-feel.spec.ts` › no AudioContext exists before a gesture, and exactly one, running, after Play and restarts |
| §3.8.3 Pause; §3.8.5 Resume | [E2E] | `e2e/m3-feel.spec.ts` › pause fades the game buses and keeps the context running for UI sounds; resume restores them |
| §3.10 Toast/announcer hygiene | [E2E] (BUG-1 regression, fixed) | `e2e/m3-feel.spec.ts` › a toast already on screen is not re-mounted (and re-animated) when another toast arrives or expires |
| §3.1 Movement feel, §3.2 cues, §3.4 haptics, §3.5–3.7 audio IDs/mixer/scene, §3.11 perf, §3.12 playtest | unit / manual | Not E2E: pure modules with unit tests; haptics and loudness are not observable in headless Chromium |
