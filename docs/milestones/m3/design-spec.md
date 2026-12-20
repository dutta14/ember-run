# Ember Run — M3 Design Spec: Feel (movement, juice, haptics, sound)

Inputs: [`GAME_DESIGN.md`](../../GAME_DESIGN.md) §1 (pillars 1 Flow, 5 Atmosphere), §3.1, §3.9, §3.10; [M3 architecture](architecture.md); [M2 design spec](../m2/design-spec.md) (3D look, camera, characters, refuge payoff); [M1 design spec](../m1/design-spec.md) Part B (DOM tokens, Settings layout). Where a value already exists in those specs or `src/config.ts`, this spec reuses it by name and only states the delta.

**North star:** *Alto's Odyssey on a warm evening.* Everything the fox does lands with a soft, physical "yes". Feedback is quick and small, never loud or sharp; the biggest moments (a refuge banking) are the *quietest-feeling* and most musical. Danger is told by warmth, density and pulse, never by alarms.

**Feel budget rules (apply everywhere)**
1. Every player action gets feedback within **1 frame** (visual) and **≤ 20 ms** (audio, scheduled at `ctx.currentTime + 0.005`).
2. No feedback element is the *only* channel: every sound has a visual (and announcer text where M1/M2 already provide it); haptics are always redundant.
3. Emotional beats (sheltered, banked, failed, scattered, run over) get **no camera kick, no shake, no haptic buzz except banked/run-over taps**.
4. Under **reduced motion**: no camera kicks, no speed lines, no streaks, no FOV changes; squash/stretch halved; particles halved. Under **reduced flash**: no luminance change > 10% over > 25% of the screen faster than 3 Hz; flashes become slower fades at lower alpha.
5. Audio is never harsh: nothing above **−6 dBFS per voice**, almost no energy above 7 kHz, no square waves, no un-enveloped starts (every voice has ≥ 2 ms attack to avoid clicks).

---

## 0. Conventions

- Units as M2 §0 (m, s, +x = running direction). Screen px are CSS px at 1280×720 unless stated; scale by `viewH/720` (clamped `RENDER.SCALE_MIN..MAX`).
- **Impact** `I` (m/s) = speed into the ground along the ground normal at touchdown: `I = max(0, −(vy − s·vx)) / √(1 + s²)` with `s = terrain.slopeAt(x)` (dy/dx at the landing point, sign as in sim).
- **Normalized impact** `i = clamp((I − 6) / 9, 0, 1)` (I = 6 → 0, I = 15 → 1). Every landing effect below scales with `i`.
- **Landing class:** light `I < 8` · medium `8 ≤ I < 12` · hard `I ≥ 12`.
- **Speed** `v = |vx|`. **Fast threshold** `V_FAST = 10.5 m/s` (only reachable downhill, with Push on a slope, or dashing). **Full speed** `V_FULL = 14 m/s`. `speedT = clamp((v − V_FAST)/(V_FULL − V_FAST), 0, 1)`.
- **Nearness** `n` is the M1/M2 shared fire nearness (`1 − gap/90`, EMA τ 0.6 s). Audio uses this exact value so sound and picture agree.
- **Surface** under the fox at a footfall/landing: `water` if `foxInWater` or the column is water; else `ash` if the column's ground fuel is burnt (`burntAt ≥ 0`) or burning; else `grass`. **Fresh ash** = `now − burntAt < 8 s` (still warm: allows ember specks).
- **Easing names** as M2 §0. `easeOutBack(k)` = overshoot k. Colours are sRGB hex.
- **dBFS** values for sounds are **peak level of that voice at its bus input with all sliders at 100%**. `gain = 10^(dB/20)`.
- **Renderer column** in tables: **3D** = Three.js only; **Both** = 3D and Pixi 2D (cheap subset).

---

## A. Movement feel (sim tuning, all in `src/config.ts`)

### A.1 Current numbers (measured from `FOX` + `moveFox`)

| Move | Today | Feel today |
|---|---|---|
| Tap jump (~80 ms real press) | apex ≈ **1.76 m**, air ≈ 0.64 s | Too close to the long leap: "tap = short hop" doesn't read |
| Held leap (0.25 s hold) | apex ≈ **2.48 m**, air ≈ 0.86 s, 6.4 m at 7.5 m/s | Good height; the fall is as slow as the rise (floaty-heavy, no "drop") |
| Release | returns to full gravity only | Weak variable height |
| Landing | instant, no consequence | Dead: hard and soft landings are identical |
| Dash | +6 m/s instantly for 0.35 s, then −6 m/s at `ACCEL` 10 m/s² (0.6 s) | Good kick, abrupt tail ("brakes on") |
| Downhill | target ×1.3 at slope ≥ 0.5 (9.75 m/s) | Reward exists but vanishes the instant the slope flattens (vx snaps to target at 10 m/s²) |
| Coyote / buffer | 0.1 s / 0.1 s | ✅ Verified good (6 frames). Keep. |

### A.2 Target feel

- **Jump:** instant takeoff (no input delay, ever). A tap is a *hop* (~1.1 m, about the fox's own height); holding gives a *leap* (~2.5 m) with a soft **hang at the apex** and a quicker, confident **drop**. Air time ratio hop:leap ≈ 1 : 1.65.
- **Land:** light landings are silent-ish and keep all speed. Hard flat landings cost a *tiny* bit of speed (felt, not punished). Landing **onto a downslope cleanly** gives a small speed gift: this is the Alto "good line" reward.
- **Dash:** a sharp start, a long gliding tail. It should feel like the fox *leans into* the run, not like a rocket.
- **Downhill:** speed builds over a slope and is **carried** over the next crest; uphill bleeds it slowly instead of snapping. Sustained top speed (no dash) stays below rabbit `FOLLOWER.MAX_SPEED` (14) so the line keeps up.

### A.3 Recommended constants (new names marked ★)

| Constant | Now | Recommend | Effect |
|---|---|---|---|
| `JUMP_VY` | 9 | 9 | unchanged |
| `GRAVITY` | 30 | 30 | unchanged (rise) |
| `JUMP_HOLD_MAX` | 0.25 | 0.25 | unchanged |
| `JUMP_HOLD_GRAVITY` | 0.4 | 0.4 | unchanged |
| ★ `JUMP_CUT` | — | **0.6** | On release while `jumpHolding && vy > 0`: `vy *= JUMP_CUT` (once). Tap apex 1.76 → **≈ 1.08 m**. |
| ★ `APEX_HANG_VY` | — | **1.5** m/s | While airborne and `|vy| < APEX_HANG_VY`: gravity × `APEX_HANG_GRAVITY`. |
| ★ `APEX_HANG_GRAVITY` | — | **0.7** | ≈ 0.13 s of soft hang at the top. |
| ★ `FALL_GRAVITY` | — | **1.25** | Multiplier when `vy < 0` (stacks with apex hang: 0.875 inside the hang band). |
| ★ `MAX_FALL` | — | **20** m/s | Terminal speed (long drops off crests stay readable). |
| ★ `COAST_DECEL` | — | **4** m/s² | Grounded, not braking, `vx > target`: use this rate instead of `ACCEL`. Carries downhill and dash speed. |
| `DOWNHILL_FAST` | 0.3 | **0.4** | Downhill target up to 10.5 m/s (12.5 with Push). |
| `DASH_BOOST` | 6 | **5** | Compensates for the longer coast tail (net dash distance ≈ +6 m vs +3.9 m today). |
| `DASH_TIME` | 0.35 | 0.35 | unchanged |
| ★ `LAND_HARD` | — | **12** m/s | Impact threshold for the speed dip. |
| ★ `LAND_DIP_MAX` | — | **1.5** m/s | `vx −= LAND_DIP_MAX · clamp((I − 12)/4, 0, 1)` on hard landings, **only if `s ≥ −0.08`** (none on downslopes). Recovered by `ACCEL` in ≤ 0.15 s. |
| ★ `LAND_SLOPE_BOOST` | — | **1.0** m/s | "Clean landing": touchdown with `s ≤ −0.1` and `I < 6` → `vx += 1.0` (respecting `MAX_SPEED`). Emits a `cleanLanding` cue. |
| ★ `MAX_SPEED` | — | **16** m/s | Hard clamp on `|vx|` (dash + downhill + push + boost). |
| `COYOTE`, `JUMP_BUFFER` | 0.1 / 0.1 | 0.1 / 0.1 | Verified; add tests that a press 0.09 s before landing and 0.09 s after leaving a crest both jump. |

Resulting curves (flat ground, 7.5 m/s):

| | Hop (80 ms press) | Leap (held) |
|---|---|---|
| Apex | 1.08 m | 2.49 m |
| Rise / hang / fall | 0.19 / 0.13 / 0.20 s | 0.40 / 0.13 / 0.32 s |
| Air time / distance | 0.52 s / 3.9 m | 0.85 s / 6.4 m |
| Impact `I` on flat / `i` | ≈ 9 m/s / 0.33 (medium) | ≈ 13.6 m/s / 0.84 (hard, dip 0.6 m/s) |

Guardrails for engineering: sustained max without dash = 10.5 + `PUSH` 2 = 12.5 < 14 ✓. Any scenario test that scripts a jump over a spot fire must still clear it with the hop height (1.08 m clears ground flames; if a test assumed tap ≈ 1.7 m, switch it to a held jump). Refuge/backburn tests must stay green.

### A.4 Visual timing that sells the movement (render-only, both renderers)

The sim takes off the same frame the button is pressed; anticipation is therefore **overlapped**, never delaying.

| Phase | Fox body (volume preserving `XZ = 1/√Y`) | Duration / easing |
|---|---|---|
| Takeoff anticipation | scaleY **0.90** (rendered at the takeoff frame while already rising) | 0 → 40 ms, hold |
| Takeoff stretch | scaleY 0.90 → **1.12** (hop) / **1.16** (when hold is still down at 60 ms) | 40 → 140 ms `easeOutQuad` |
| Apex | scaleY → 1.00, front legs reach forward +40°, tail lifts 10° | during `APEX_HANG` band, `easeInOutSine` |
| Fall | scaleY **1.05**, front legs +25° reaching down | from `vy < −2` |
| Landing squash | scaleY `1 − 0.22·i` (min **0.78**) | attack 1 frame; hold `40 + 40·i` ms |
| Recovery | → 1.0 | `120 + 60·i` ms `easeOutBack(1.7)`; `i > 0.8` adds one settle bob (0.98 → 1.0, 90 ms) |
| Clean landing | squash fixed 0.94, **no** dip, tail whips +12° then back (spring) | 80 ms + 160 ms |
| Dash | M2 §6.2 (scaleX 1.15 / Y 0.9) + body pitch −6° (nose down) for 120 ms, then 0° over 230 ms | `easeOutCubic` |
| Reduced motion | all scale deltas × 0.5, no `easeOutBack` (use `easeOutCubic`), no settle bob | — |

Rabbits reuse the same landing squash formula at 70% amplitude on their own touchdowns (they already squash per M2 §6.4; just scale by their impact).

---

## B. Visual juice per cue

### B.0 Cue list (from `feel.ts`) and where it renders

| Cue | Trigger | Visual (section) | 3D | 2D |
|---|---|---|---|---|
| `jump` | takeoff | B.1 anticipation + takeoff dust | ✓ | ✓ |
| `land {i, surface, slope}` | touchdown | B.1 squash, B.2 dust/splash, B.6 kick | ✓ | ✓ (kick as 2D offset) |
| `cleanLanding` | A.3 | B.2 grass ripple + B.4 speed-line burst | ✓ | ✓ |
| `footstep {surface}` | gait phase (D.4) | ash footfall puffs only | ✓ | ✓ |
| `dash` | dash start | B.3 streak + air ring, B.6 kick + FOV | ✓ | streak (existing afterimages) + 2D kick |
| `speed {speedT}` | continuous | B.4 speed lines | ✓ | ✓ |
| `emberPicked` | event | B.7 | ✓ | ✓ (glow sprite) |
| `emberDropped` | event | M1/M2 ignition bloom + B.7b | ✓ | ✓ |
| `followerJoined {index}` | event | B.8 | ✓ | ✓ |
| `sheltered {refugeId, n}` | event | B.9 | ✓ | ✓ |
| `refugeBanked {protected}` | event | B.10 | ✓ | ✓ (M1.5 bloom) |
| `refugeFailed`, `followerScattered` | event | M2 §7.4 / §6.4 unchanged (no juice added: calm) | ✓ | ✓ |
| `nearMiss` | B.11 rule | B.11 heat vignette pulse | ✓ | ✓ |
| `heatCritical on/off` | heat ≥ 0.85 / < 0.75 | B.12 HUD | DOM | DOM |
| `staminaEmpty` | `lowStamina` event | B.12 HUD | DOM | DOM |
| `closeCall` | event | B.12 meter "exhale" + existing toast | DOM | DOM |
| `runOver` | event | M2 §1.6 unchanged | ✓ | ✓ |

All juice particles draw from the existing **misc** pool (`QUALITY.*.misc` 80/60/40); juice may use at most **40 / 30 / 20** of it so refuge sparkles always have room. Under reduced motion every count below is × 0.5 (round up, min 1).

### B.1 Takeoff

- **Dust kick** (grounded takeoff only, not from water): `2` puffs (+1 if held leap), same look as B.2 with `i = 0.2`, launched **backward** (−x) at 1.2 m/s.
- From water: 4 droplets (B.2 water, `i = 0.3`), no ring.

### B.2 Landing dust / splash (scaled by `i`)

| Param | Grass | Ash | Water |
|---|---|---|---|
| Shape | soft round billboard (reuse smoke texture at 1/4 res), depthWrite off, fog on | same | ring + droplets (M2 §6.4 splash, enlarged) |
| Count | `round(2 + 6i)` (2–8) | `round(2 + 6i)` | droplets `round(4 + 8i)` |
| Start radius | `0.10 + 0.18i` m | `0.12 + 0.18i` m | droplets 0.04–0.06 m; ring r 0.15 m |
| End radius | × 2.4 (`easeOutCubic`) | × 2.6 | ring r `0.8 + 0.8i` m (`easeOutCubic`), squashed z × 0.55 |
| Lifetime | `380 + 260i` ms | `420 + 300i` ms | ring 400 ms; droplets 500 ms |
| Colour | `#b9b58c` (dusty pollen, reads lighter than grass band `#5b7a4f`) | `#8c8781` → `#6e6a66` over life | ring `#dff6f8`, droplets `#bfe9ef` |
| Alpha | 0.55 → 0 (`easeInQuad`) | 0.6 → 0 | ring 0.8 → 0; droplets 0.9 → 0 last 30% |
| Velocity | x: ±(0.8 + 1.6i) m/s outward, bias −0.3·vx; y: 0.4 + 0.8i; z: ±0.4 | same | droplets vy `2 + 2i`, lateral ±1.5, gravity 9.8 |
| Drag / gravity | drag 4 /s, gravity 1.5 m/s² down | drag 3 /s, gravity 1.0 | — |
| Extras | `i > 0.5`: 3 grass flecks `#6f8f5c` 0.05 × 0.015 m, tumbling 540°/s, life 450 ms | **Fresh ash** and `i > 0.4`: 2 ember specks `#ffb36b` 0.03 m, rise 1 m/s, life 500 ms (reduced flash: α 0.6) | Fox gets M2 soaked drips immediately |
| Nearness tint | `mix(c, c·0.75 + #ff9a5a·0.25, nt)` for grass and ash | same | none (water stays cool) |

- **Clean landing** (grass): instead of dust, a **grass ripple**: tufts within ±1.5 m bend +20° away from the fox and spring back (k 120, ζ 0.5), plus 2 small puffs at `i = 0.15`. Ash: 2 puffs. Reduced motion: puffs only.
- **Ash footfalls** (`footstep` on ash, `v > 6`): 1 puff, radius 0.08 → 0.2 m, life 300 ms, α 0.35, behind the paw. This is how burnt ground *feels* different underfoot. Grass footfalls: none (tufts already sway).
- 2D: same counts/colours as flat circles (`Graphics` pooled), radius in px = m × ppm.

### B.3 Dash streak (replaces M2 §6.2 streak numbers)

- **7** additive horizontal quads behind the fox, heights 0.15–0.65 m (actor-scaled), lengths 0.6–1.6 m (longest in the middle), thickness 0.03 m, `#fff3d6`, α 0.55 → 0 over **260 ms** `easeOutQuad`, emitted in the first 120 ms of the dash (3 frames of spawn).
- **Air ring:** an ellipse ring (plane facing camera, squashed x × 0.5) at the fox's rump, r 0.2 → 0.8 m, stroke 0.04 m, `#fff3d6`, α 0.4 → 0, **200 ms** `easeOutCubic`.
- **Ground kick** (if grounded): 4 dust puffs (B.2, `i = 0.4`), launched backward 2 m/s.
- Tail ribbon (M2) α 0.35 → 0.55 for the dash duration.
- Reduced motion: streak and ring **off**; ground kick kept at 2 puffs. Reduced flash: streak α max 0.35.
- 2D: 4 afterimages (existing) + air ring as a stroked ellipse.

### B.4 Speed lines (both renderers; screen-space overlay)

| Param | Value |
|---|---|
| Activation | `v > V_FAST` (10.5 m/s) for ≥ 150 ms (ignores 1-frame spikes); off when `v < 10` (hysteresis) |
| Density | spawn rate `4 + 14·speedT` lines/s; live cap **24** (High), 16 (Medium/Low) |
| Placement | two horizontal bands: **12–34%** and **74–92%** of viewport height (clear of the fox band 40–70% and the top HUD row). x spawn at 70–100% of width |
| Motion | travel left at `(1800 + 900·speedT) × viewH/720` px/s; slight downward drift `−30 px/s × slope` (lines follow the hill) |
| Shape | 1.5 px tall (2 px at DPR 1), length `60 + 100·speedT` px, rounded ends, horizontal (± 2° random) |
| Colour | `#fff3d6`; above n 0.6 use `#ffe1b8` (warmer, still pale) |
| Alpha | per line 0 → `0.18 + 0.17·speedT` (max **0.35**) → 0 over its life (triangle, peak at 30%) |
| Fade | the whole layer fades in 200 ms `easeOutQuad`, out 350 ms `easeInQuad` |
| Clean-landing burst | 6 lines at once, α 0.3, even below V_FAST |
| Reduced motion | **off** |
| Reduced flash | α max 0.2, no burst |

Render as one instanced screen-space quad batch after the vignette (M2 §12 step 15), before post. 2D: one `Graphics` redraw per frame.

### B.5 Footstep visuals

Covered in B.2 (ash footfall puffs only).

### B.6 Camera micro-kicks (none under reduced motion)

All kicks are **additive offsets on top of** the M2 framing spring and never change the spring targets.

| Kick | Trigger | Amplitude | Attack | Return | Renderers |
|---|---|---|---|---|---|
| Landing dip | `land` with `i > 0.35` (not into water) | target shifts **down** `5 px × i × viewH/720` (content moves up), converted to m via ppm | 60 ms `easeOutQuad` | 240 ms `easeOutCubic` | Both |
| Dash lunge | `dash` | look-ahead target **−0.35 m** (fox surges forward on screen) | 80 ms `easeOutQuad` | 420 ms `easeInOutSine` | Both |
| Dash FOV punch | `dash` | FOV 30° → **31.2°** (apply after D is computed; don't re-derive D) | 100 ms `easeOutQuad` | 500 ms `easeInOutSine` | 3D only |
| Speed FOV | continuous | FOV `+1.5° × speedT`, spring τ 0.4 s | — | — | 3D only |
| 2D equivalent of FOV | dash / speed | zoom × `0.985` / × `(1 − 0.02·speedT)` | same | same | 2D |

- Remove the M1/M2 "dash start +0.1 trauma" shake trigger: the lunge replaces it (shake on a voluntary action reads as a hit).
- Kicks never stack beyond 1× (a new kick of the same type restarts from the current offset).
- Never on: sheltered, banked, failed, scattered, close call, run over.

### B.7 Ember pickup flash

| Element | Spec | Renderers |
|---|---|---|
| Flash sprite | additive disc at snout, `#ffd59e`, r 0.2 → **0.9 m**, α 0.9 → 0, **220 ms** `easeOutCubic` | Both |
| Face glow | fox `emberGlow` ×1.6 → ×1.0 over 150 ms | 3D |
| Sparks | 6 sparks `#ffb36b` from snout, up-forward cone ±35°, 2–3 m/s, life 400 ms (spark pool) | Both |
| Ember meter | M1 enter (opacity + translateY) | DOM |
| Reduced flash | r → 0.6 m, α 0.5, 320 ms; no sparks; no glow overshoot | — |
| Reduced motion | sparks 3 | — |

**B.7b Ember drop (backburn lit):** keep M1/M2 ignition bloom; add a ground ring of 5 ash-coloured puffs (B.2 ash, `i = 0.3`) spreading ±1 m. **Ember out (water):** 4 steam puffs `#e6eef0` α 0.4, rise 1.2 m/s, life 600 ms. Reduced flash: bloom off (as M1).

### B.8 Follower-join pop + sparkle

| t (ms) | Element | Spec |
|---|---|---|
| 0 → 260 | Rabbit pop | scale 1 → **1.18** → 1, `pop` easing (with M2 recruit hop) |
| 0 → 350 | Ring | M1/M2 recruit ring unchanged (`#fbf6ee`, r 0.2 → 0.6 m) |
| 0 → 500 | Sparkles | 5 motes `#fbf6ee`, 0.04 m, arc from the rabbit toward its line slot (bezier, apex +0.4 m), α 1 → 0 last 40% |
| 0 → 1200 | Trail sparkle | the new follower emits 1 mote / 120 ms behind it, `#fff3d6`, 0.03 m, α 0.6 → 0, life 400 ms |
| 0 → 300 | HUD | the new rabbit glyph in `.hud-following` pops 1 → 1.25 → 1 (`--ease-pop`) |
| Line full | extra | all 6 glyphs do a 40 ms-staggered 1 → 1.12 → 1 ripple (reduced motion: underline fade only) |

Reduced motion: no scale pop or ripple, ring kept, 2 sparkles fading in place, no trail. 2D: same with sprites.

### B.9 Sheltered splash ring

M2 §6.4 splash per rabbit (staggered 120 ms) stays. Add:
- a **second ring** 120 ms after each first ring: r 0.1 → 0.6 m, α 0.5 → 0, 400 ms (reads as "plop-ripple");
- light column α 0.22 → **0.32** → 0.22 over 600 ms (`easeOutQuad` up 150 ms, `easeInOutSine` down) on the **last** rabbit's splash — the "they're in" beat, synchronised with the chord (D.11);
- fox landing in water: splash ring r 0.2 → 1.4 m (B.2 water at `i` of the landing, min 0.4).
Reduced motion: droplets off (as M2), rings kept. Reduced flash: column bump → 0.28 over 400 ms.

### B.10 Refuge-banked burst (extends M2 §7.3; audio/haptic sync points)

| t (ms) | Visual | Audio (D.12) | Haptic |
|---|---|---|---|
| 0 | column flare starts (M2), marker pop, water bloom ring, danger ring → cool; **note mote burst 1**: 6 motes `#dff6f8` from the water | note 1 | tap |
| 110 | mote burst 2 (6 motes, 15% higher start) | note 2 | tap |
| 220 | mote burst 3 | note 3 | tap |
| 330 | mote burst 4 + **second bloom ring** (r → 2.0 m, α 0.5) | note 4 | tap (longer) |
| 100 → 1500 | M2 24 rising motes (now reduced to 12, since the bursts add 24) | dyad sustain | — |
| 200 → 1200 | rabbits cheer (M2) | — | — |
| protected, 450 | amber glints (M2) begin | protected sparkle note | — |
| 150 → 2500 | column settles 0.60 → 0.30 (M2) | ambience duck release | — |

Mote bursts: 0.06 m, rise 1.5–2.5 m/s, life 900 ms, twinkle α at 0.4 Hz (< 3 Hz). Reduced flash: M2 rule (column → 0.35 over 400 ms), mote α max 0.6, no second bloom ring. Reduced motion: motes rise at half speed, no twinkle. **No camera kick or shake.** In the inset: identical, actor-boosted.

### B.11 Near-miss heat vignette pulse

- **Near-miss rule** (`feel.ts`): fox `exposure ≥ 0.5` for < 0.6 s and then `< 0.2` within 1 s while `heat < 0.85` (e.g. leaping over a spot fire), **or** the `heatWarning` event. Cooldown 1.2 s.
- **Pulse:** an additional screen-space edge vignette (same quad as M2 §5.8, separate uniform): colour ramp edge `#ff8a3d` → inner `#1a0806`, center biased toward the fire side (fox-relative fire direction; default left: center (62%, 50%)), alpha **0 → 0.22** in 90 ms `easeOutQuad`, hold 60 ms, → 0 over **600 ms** `easeOutCubic`.
- Reduced flash: peak **0.12**, attack 250 ms, release 800 ms (luminance change stays slow and < 10%).
- Reduced motion: unchanged (it's not motion). Both renderers (2D uses its vignette sprite).

### B.12 HUD pulses (DOM, CSS only; extends M1 §B5.3)

| Cue | Normal | Reduced motion | Reduced flash |
|---|---|---|---|
| **Stamina empty** (`lowStamina`) | existing 2 × 240 ms outline pulse **+** track nudge `translateX` 0 → −3 → 3 → −2 → 0 px over 240 ms (`--ease-in-out`); the 30% threshold tick brightens to `--c-ink` for 800 ms | outline pulse only (opacity is not motion) | static outline 800 ms (M1) + tick brightens |
| **Stamina ready** (stamina crosses up through `DASH_COST` after a `lowStamina` in the last 5 s) | fill `filter: brightness(1.25)` for 120 ms, back over 300 ms `--ease-out` | same | brightness 1.12, 400 ms |
| **Heat critical** (≥ 0.85) | M1 warn state, but outline pulse rate **follows the heartbeat** (D.14: 70–100 bpm = 1.17–1.67 Hz, < 3 Hz), plus outer glow `0 0 12px rgba(255,160,87,0.35)` breathing α 0.35 ↔ 0.15 in sync; value text `--fs-12` → weight 800 | same (opacity/glow only, no scale) | static outline + static glow α 0.25 |
| **Close call** (event) | heat plate "exhale": glow fades 0.35 → 0 over 900 ms, the `+50` score pop (M1) | same | same |

Implementation: drive the heartbeat phase as a CSS custom property `--hb-period` on `.hud-meter--heat` (updated ≤ 4 Hz), keyframes `hud-heat-beat`. `.app[data-reduced-flash="true"]` disables the keyframes (M1 rule).

---

## C. Haptics (`navigator.vibrate`, touch only)

Gate: `data-touch="true"` **and** `'vibrate' in navigator` **and** setting Vibration = on (default **on**). Never on desktop/keyboard, even if supported. iOS Safari has no Vibration API: the setting row is hidden there (F.4).

| Cue | Pattern (ms) | Rationale |
|---|---|---|
| Land hard (`I ≥ 12`, not into water) | `[14]` | One short thud: the body *feels* the drop; light/medium landings are too frequent to buzz |
| Dash | `[8, 30, 12]` | A "rev-and-go" double tick; distinct from a landing |
| Ember pickup | `[6, 40, 6]` | Two tiny ticks, like a sizzle — light, not alarming |
| Refuge banked | `[10, 100, 10, 100, 10, 100, 24]` | Four taps exactly on the four chime notes (0/110/220/330 ms): the payoff is felt as rhythm, not buzz |
| Run over | `[20, 140, 40]` | Soft and slow; a closing, not a punishment |

Rules: max one pattern per **150 ms** (higher-priority wins: banked > run over > land hard > dash > ember); total on-time ≤ 70 ms per pattern; `navigator.vibrate(0)` on pause, tab hidden and run over + 2 s. Not vibrated (deliberately): footsteps, follower join, sheltered, failed/scattered (emotional beats stay calm), heat critical (no nagging), UI.

---

## D. Sound design

### D.1 Palette and loudness

- **Character:** soft, organic, warm. Wood, breath, water, embers and small bells. Think felt mallets and pine needles, not metal and glass.
- **Spectrum:** most energy 80 Hz – 4 kHz. Master high-shelf −3 dB at 7 kHz; per-voice lowpass ≤ 6 kHz unless stated. No sources above 2.5 kHz fundamental. Oscillators: sine and triangle only (sawtooth only through a ≤ 1.2 kHz lowpass); **no square waves**.
- **Harmony:** everything tonal is in **D major pentatonic** (D E F♯ A B). Chimes resolve upward. Failure sounds are untuned (noise) or a single falling sigh — never a minor chord, buzzer or alarm.
- **Loudness targets** (defaults: Master 70, Effects 80, Ambience 70): calm running ≈ **−28 LUFS-S**, fire close ≈ **−20 LUFS-S**, banked moment ≈ **−18 LUFS-S** momentary; sample peak after limiter ≤ **−1 dBFS**. With all sliders at 100%, about +6 dB louder. QA: `?debug=1` shows master RMS (AnalyserNode, 300 ms window) for spot checks.

### D.2 Synthesis building blocks (`synth.ts`)

- **Noise buffers** (generated once at startup, seeded, 4 s mono, 2 decorrelated copies each): **white**; **pink** (Paul Kellet 7-pole filter on white, normalized to −3 dBFS peak); **brown** (leaky integrator 0.98 on white, normalized −3 dBFS). Play from a random offset each time (seeded per voice) to avoid identical starts.
- **Crackle buffers** (pre-rendered at startup, 6 s, seeded): *sparse* = Poisson clicks at 6/s, *dense* = 40/s. Each click = 2–14 ms white burst × exponential decay, bandpassed (center 1.2–4 kHz random, Q 1.5), amplitude random −18…−3 dB re buffer peak; 15% of clicks are "pops" (sine 180–320 Hz, 25 ms decay). Normalize buffer to −6 dBFS.
- **Envelope notation:** `A/D/S/R` in ms; `S` as level in dB re peak; one-shots are `A/D` with `D` = time to −60 dB (implement with `setTargetAtTime(0, t, D/6.9)` after a linear attack). Stop the source at `A + D + 20 ms` (or `R + 20` for sustained voices). Every start/stop ramps ≥ 2 ms.
- **Pitch randomization:** stated as ± cents on `detune` (oscillators/buffers) or ±% on filter frequency (noise).
- **Pan:** `StereoPannerNode`. **Fox-local pan** `p_fox = 0.5·(2·foxScreenX/viewW − 1)` (≈ −0.15 at the 0.35 anchor). **World pan** `p(x) = clamp(2·screenX/viewW − 1, −1, 1) × 0.7` (never hard-panned; headphone comfort).
- **Distance (fire point sources):** `g = 1 / (1 + (d/12)²)` and lowpass `6000 → 1200 Hz` as `d` goes 0 → 60 m.

### D.3 Ambience beds (continuous, never voice-stolen)

All bed parameters are smoothed with `setTargetAtTime(·, τ = 0.15 s)` per frame (audio params updated at ≤ 30 Hz).

**Fire roar** (1 voice)
- Source: brown noise (stereo: two decorrelated copies, panned −0.3/+0.3 then through the bed panner).
- Filter: lowpass, cutoff `180 + 420·n` Hz, Q 0.7 → second lowpass 900 Hz (slope); lowshelf +4 dB at 90 Hz.
- Gain (dBFS): `−∞` for n < 0.05; else `−46 + 30·n^1.3` (n 0.5 → −34, n 1 → **−16**). Add `+4·crownFlare` dB (decaying 1.5 s) on crown-flare events within 30 m.
- "Breathing": gain LFO 0.18 Hz (random-walk between 0.12–0.3 Hz), depth ±2 dB.
- Pan: `−0.75 + 0.55·n` (far = from behind-left; close = surrounding, −0.2). If the front is ahead of the fox (spot fire), use world pan of the nearest burning column.
- Priority: bed (reserved). Max 1.

**Fire crackle** (2 voices: sparse + dense buffers, looping)
- Source: crackle buffers, `playbackRate` 0.93 (sparse) / 1.07 (dense) so loops never align.
- Mix: sparse gain `(1 − smoothstep(0.4, 0.8, n))`, dense gain `smoothstep(0.3, 0.9, n)`.
- Filter: bus lowpass `2200 + 3800·n` Hz, Q 0.5; highpass 300 Hz.
- Gain: `−∞` for n < 0.1; `−44 + 26·n` dBFS (n 1 → **−18**). Fresh-ash surface under the fox adds a local sparse layer at −36 dBFS (embers ticking underfoot).
- Pan: as roar, ±0.15 spread between the two voices.
- Max 2.

**Wind** (2 voices, stereo pair)
- Source: pink noise ×2 decorrelated, panned −0.6 / +0.6.
- Filter: bandpass center `320 + 55·v` Hz (v = |vx| m/s), Q 0.8; plus a **whistle** layer (shared voice, same noise) bandpass `1600 + 40·v` Hz, Q 6, gain `−48 + 14·speedT` dBFS (only audible when fast).
- Gain: `−40 + 8·(wind / DIRECTOR.WIND_MAX) + 12·clamp((v − 4)/10, 0, 1)` dBFS (calm run ≈ −34; downhill fast ≈ −26). Gusts: random walk 0.1–0.3 Hz, ±3 dB, plus +4 dB swell on `dash` (A 60 / R 500).
- Title screen: fixed −36 dBFS, v = 0.
- Max 2.

**Stream water** (1 voice; nearest refuge only)
- Source: pink noise → three parallel bandpasses **600, 1400, 2600 Hz** (Q 4, 5, 6), each amplitude-modulated by its own random-walk LFO 3–8 Hz depth ±6 dB ("babble") → sum → lowpass 3500 Hz.
- Gain: `−20 + 20·log10((1 − smoothstep(3, 40, d))²)` dBFS where `d` = |fox.x − stream center| m (≤ 3 m → −20; 20 m ≈ −28; ≥ 40 m silent). In water: +3 dB, lowpass 3500 → 2200 Hz (closer, rounder).
- Pan: world pan of the stream center; off-screen ahead → +0.7.
- A banked refuge's water keeps playing (it's the calm place); a failed one drops −6 dB over 800 ms.
- Max 1.

### D.4 Footsteps (gait-synced, `scene.ts`)

- Trigger at gait phase crossings **0.10** (back pair) and **0.60** (front pair) of the M2 gait cycle (`f = clamp(1.1 + 0.28|vx|, 1.1, 4.2)` Hz) while grounded and `|vx| > 0.3`. Each trigger is one voice with a built-in **flam**: two hits 22 ms apart (2nd at −4 dB) = left/right paws. The front pair is −2 dB vs the back pair.
- Level scales with speed: `+0` dB at 7.5 m/s, `−6` dB at walk (< 2 m/s), `+2` dB above 11 m/s.
- Pan `p_fox`. Pitch/filter random per hit. Priority **2**, max **2** concurrent (oldest stolen).

| Surface | Recipe | A/D (ms) | dBFS | Random |
|---|---|---|---|---|
| Grass | white noise → bandpass 1100 Hz Q 1.2 → lowpass 3000 Hz; + sine 140 Hz thump 25 ms at −8 dB re hit | 2 / 45 | **−32** | filter ±15%, level ±2 dB |
| Ash | white noise → bandpass 2200 Hz Q 2 → lowpass 4500 Hz (crunchier); + sine 90 Hz thump 30 ms at −6 dB; 20% chance of one crackle grain (−8 dB) | 1 / 55 | **−31** | filter ±20%, level ±2 dB |
| Water | white noise → bandpass sweep **1600 → 700 Hz** over 120 ms, Q 1.5; + bubble: sine **500 → 900 Hz** exp over 50 ms at −8 dB | 5 / 160 | **−29** | sweep ±10%, bubble ±200 cents |

### D.5 Movement one-shots

| Sound | Source | Filter | A/D (ms) | dBFS | Random | Pan | Prio | Max |
|---|---|---|---|---|---|---|---|---|
| **Jump** | pink noise "hup" breath + grass/ash footstep (surface) at +2 dB | bandpass sweep **800 → 1400 Hz** over 90 ms, Q 1.5; lowpass 4 kHz | 6 / 110 | **−30** | ±10% sweep | `p_fox` | 3 | 2 |
| Jump (held leap, at 0.2 s of hold) | add airy tail: pink noise | bandpass 1800 Hz Q 0.9, gain swell | 80 / 300 | −36 | ±10% | `p_fox` | 2 | 1 |
| **Land light** (`I < 8`) | surface footstep at +3 dB + sine thump **110 → 60 Hz** exp over 80 ms | thump lowpass 400 Hz | 2 / 90 | **−29** (thump −32) | ±80 cents | `p_fox` | 2 | 2 |
| **Land medium** | as light at `+3·i` dB | — | 2 / 120 | −27 | ±80 cents | `p_fox` | 3 | 2 |
| **Land hard** (`I ≥ 12`) | sine thump **90 → 45 Hz** exp 140 ms + brown noise body (lowpass 500 Hz) + surface noise 200 ms; ash: +4 crackle grains over 250 ms; grass: + rustle (pink, bandpass 2.4 kHz Q 1, 180 ms, −36) | lowpass 2.5 kHz overall | 3 / 220 | **−22** | ±60 cents | `p_fox` | 3 | 1 |
| **Land in water** | big splash: white noise bandpass **1200 → 500 Hz** over 250 ms Q 1.2 + 3 bubbles (sine 450–900 Hz up-sweeps, 40 ms, staggered 30 ms, −10 dB) | lowpass 3.5 kHz | 4 / 300 | **−23** | ±15% | `p_fox` | 3 | 1 |
| **Clean landing** | soft "swish": pink noise bandpass **2000 → 900 Hz** over 200 ms Q 1 + triangle **D5 587.33 Hz** at −18 dB re swish, A 5 / D 260 | lowpass 4 kHz | 10 / 260 | **−30** | ±5 cents tone | `p_fox` | 3 | 1 |
| **Dash whoosh** | pink noise | bandpass **400 → 1800 → 900 Hz** (0/120/320 ms), Q 1.2; lowpass 5 kHz | 40 / 280 | **−24** | ±8% sweep | pan sweeps `p_fox − 0.3 → p_fox + 0.3` over 300 ms | 3 | 1 (restart) |
| Low stamina (dash refused) | pink noise "dry puff" | bandpass 700 Hz Q 1.2 | 8 / 140 | −34 | ±10% | `p_fox` | 2 | 1 |

### D.6 Ember sounds

| Sound | Recipe | A/D/S/R (ms) | dBFS | Random | Pan | Prio | Max |
|---|---|---|---|---|---|---|---|
| **Ember pickup sizzle** | white noise → bandpass **3200 Hz Q 0.9** → lowpass 6 kHz (sizzle) + sine "pop" **320 → 480 Hz** over 60 ms (−4 dB re sizzle) + 6 crackle grains spread over 250 ms | sizzle 5 / 350; pop 2 / 60 | **−26** | ±10% filter, ±50 cents pop | `p_fox` | 4 | 1 |
| **Carried-ember hiss** (loop while carrying) | pink noise → bandpass **2400 Hz Q 0.7** → lowpass 5 kHz; gain AM 7 Hz ±2 dB (flicker); sparse crackle buffer at −10 dB re hiss | A 200 / S / R 250 | **−38** | — | `p_fox` | bed-like (reserved) | 1 |
| Carried hiss — fading (≤ 3 s) | filter slides 2400 → **1600 Hz** over the last 3 s; random gate dips −6 dB at 4–8 Hz (sputter); level −38 → −44 | — | — | — | — | — | — |
| Ember out — water | white noise bandpass **4000 → 1500 Hz** over 300 ms Q 1 ("tss") + sine bloop 300 → 180 Hz 80 ms | 3 / 320 | −28 | ±10% | `p_fox` | 3 | 1 |
| Ember out — expired | pink noise puff, bandpass 900 Hz Q 1 | 10 / 200 | −34 | ±10% | `p_fox` | 2 | 1 |
| **Ember drop whump** (backburn lit) | brown noise → lowpass sweep **300 → 1200 → 400 Hz** (0/120/600 ms) Q 0.9 (the bloom) + sine **70 → 45 Hz** exp 250 ms (−2 dB) + 8 crackle grains accelerating over 600 ms; ducks ambience (E.2) | 15 / 600 | **−20** | ±60 cents sub | world pan of drop x | 4 | 2 |
| Nothing to burn / no ember | triangle **A3 220 Hz** muted pluck, lowpass 800 Hz | 3 / 120 | −34 | ±20 cents | `p_fox` | 2 | 1 |
| Spot fire lands (within 40 m) | soft whump: brown noise lowpass 250 → 700 → 300 Hz over 400 ms + 4 crackle grains | 20 / 450 | −26 × distance gain | ±10% | world pan of `toX` | 3 | 2 |

### D.7 Followers and refuges

| Sound | Recipe | A/D (ms) | dBFS | Random | Pan | Prio | Max |
|---|---|---|---|---|---|---|---|
| **Follower join chirp** | two triangle blips: blip 1 glide **base → base × 1.5** over 60 ms, blip 2 starts at +70 ms, **base × 1.26 → base × 1.68** over 60 ms; lowpass 3 kHz Q 0.7. `base` steps up the pentatonic by join index 0–5: **D5 587.33, E5 659.26, F♯5 739.99, A5 880, B5 987.77, D6 1174.66 Hz** | 4 / 90 each | **−28** | ±15 cents | world pan of rabbit | 4 | 2 |
| Line full | after the chirp, a soft triangle dyad **D5 + A5**, lowpass 2.5 kHz | 10 / 500 | −32 | — | center | 3 | 1 |
| **Sheltered plop** (per rabbit, at each splash, staggered 120 ms) | sine **380 → 1050 Hz** exponential over 45 ms (water drop) + white noise bandpass 1200 Hz Q 1 for 60 ms at −6 dB re plop | 2 / 90 | **−28** | ±150 cents | world pan of refuge | 4 | 4 |
| **Sheltered chord** (once, 150 ms after the last plop) | 4 voices triangle → lowpass **1800 Hz Q 0.5**, each detuned ±4 cents (chorus): **D4 293.66, F♯4 369.99, A4 440, E5 659.26** | A 180 / D 2200 (S none) | **−24** (sum) | — | refuge pan, spread ±0.2 across voices | 4 | 1 |
| **Refuge banked arpeggio** | see D.8 | — | — | — | — | 5 | 1 |
| **Refuge failed** | pink noise **descending rustle**: bandpass sweep **2200 → 600 Hz** over 700 ms Q 1, AM by random 12–20 Hz (leaves); + soft sigh: sine **A2 110 → G2 98 Hz** glide over 900 ms, lowpass 400 Hz, −6 dB re rustle | rustle 30 / 800; sigh 120 / 1000 | **−28** | ±10% sweep | refuge pan (inset: −0.6) | 4 | 1 |
| **Follower scattered** (each) | short rustle: same recipe, 2400 → 900 Hz over 300 ms + 2 tiny hop taps (grass footstep −8 dB, 90 ms apart) | 20 / 350 | **−32** | ±15% sweep, ±2 dB | world pan of rabbit | 3 | 3 |

### D.8 Refuge banked chime arpeggio (the signature sound)

- **Bell voice:** additive sines per note with partial ratios **1, 2.0, 3.0, 4.2** at **0, −10, −20, −30 dB**; partial decays D = 2400, 1400, 700, 350 ms; A = 4 ms; then lowpass 5 kHz. (Ratio 4.2 is the only inharmonic partial: gives "bell", stays soft.)
- **Notes and onsets:** **A4 440 Hz @ 0 ms**, **D5 587.33 @ 110**, **F♯5 739.99 @ 220**, **A5 880 @ 330** (the last at +2 dB, D 3000 ms).
- **Sustain dyad:** at 330 ms, a soft triangle pad **D4 293.66 + A4 440**, lowpass 1200 Hz, A 250 / D 2600, −12 dB re bells.
- **Protected bonus:** at t = 0 a low bloom sine **D3 146.83 Hz** (A 200 / D 1800, −10 dB re bells); at **450 ms** an extra bell **B5 987.77 Hz** (−6 dB) — the "your backburn did this" sparkle, synced to the amber glints.
- **Level:** loudest bell partial peak **−16 dBFS**; whole sound ≤ −12 dBFS summed.
- **Random:** none (it's the motif; it must be recognisable). Per-note ±3 cents only.
- **Pan:** notes spread **−0.25, −0.08, +0.08, +0.25** around the refuge pan; if shown in the inset: refuge pan −0.4, −3 dB, lowpass 3.5 kHz ("over there").
- Priority **5**, max 1 (a second banked within 1 s queues 400 ms later). Ducks ambience (E.2).

### D.9 Heat, close call, run over

| Sound | Recipe | Env | dBFS | Notes | Prio | Max |
|---|---|---|---|---|---|---|
| **Heartbeat** (loop while heat ≥ `CLOSE_CALL_HIGH` 0.85; fades over 2 beats once heat < 0.75) | "lub": sine **62 → 45 Hz** exp over 80 ms + brown noise lowpass 150 Hz (−10 dB); "dub" 180 ms later: sine **55 → 42 Hz**, −4 dB re lub | lub 4 / 120, dub 4 / 100 | **−20** | BPM = `70 + 30·clamp((heat − 0.85)/0.15, 0, 1)`; schedule beats 100 ms ahead on the audio clock; centered (inside the fox). The HUD pulse (B.12) reads the same phase | 5 | 1 |
| Heat critical "tunnel" | not a voice: ambience bus lowpass 18 kHz → **2.5 kHz** (A 400 / R 1500) while heartbeat plays | — | — | focus effect; SFX unaffected | — | — |
| **Close call relief** (event) | exhale: pink noise bandpass **900 → 500 Hz** over 700 ms Q 0.8 + single bell (D.8 voice) **A5 880** at −10 dB re exhale | exhale 200 / 700 | **−28** | plays as the heartbeat fades | 3 | 1 |
| **Run over fade** | all beds → silent over **2400 ms** (`setTargetAtTime τ 0.5 s`); master lowpass 18 kHz → **600 Hz** over 1800 ms; soft pad: sine **D3 146.83 + A3 220**, lowpass 600 Hz, A 400 / D 3000; at +2400 ms wind returns at −38 dBFS (menu bed), fade-in 1500 ms; lowpass resets | pad 400 / 3000 | pad **−26** | timing matches M2 §1.6 dolly; nothing harsh, no stinger | 5 | 1 |
| Objective complete | bell (D.8 voice) dyad **D5 + A5**, 80 ms apart | 4 / 1800 | −22 | with the objective toast | 4 | 1 |

### D.10 UI sounds (UI bus; play from menus and HUD)

| Sound | Recipe | A/D (ms) | dBFS | Random | Notes |
|---|---|---|---|---|---|
| Hover | triangle **900 Hz**, lowpass 2 kHz | 2 / 25 | **−38** | ±30 cents | `(hover:hover) and (pointer:fine)` only; throttle 80 ms; buttons, radios, switches, slider thumbs |
| Click / activate | triangle **520 Hz** + white noise click 4 ms bandpass 2 kHz Q 1 (−10 dB) — a wooden tap | 2 / 60 | **−30** | ±20 cents | `click` on buttons, radio select |
| Toggle on | two triangle notes **A4 440 → D5 587.33**, 50 ms apart | 2 / 80 each | −32 | — | switch / checkbox checked; also M key (sound on: plays *after* unmute fade-in) |
| Toggle off | **D5 587.33 → A4 440** | 2 / 80 each | −32 | — | unchecked (M key mute: plays *before* the mute fade) |
| Slider step | triangle, pitch maps value 0–100 → **392–784 Hz** (G4–G5) | 2 / 40 | −36 | — | on each value change, throttled 60 ms; Effects/Ambience sliders also preview (F.3) |
| Pause open / close | brown noise swell lowpass 600 Hz (paper rustle) | 30 / 180 | −34 | — | the pause *dialog* only |

UI priority **1**, max **2**. UI never ducks anything.

### D.11 Priority and voice pool summary

- Pool **24 voices**. **Reserved (never stolen): 7** = roar 1, crackle 2, wind 2, water 1, carried hiss 1. Heartbeat beats are short one-shots at priority 5. One-shots share **17**.
- Stealing: when full, steal the **lowest priority, oldest** voice with a 10 ms fade; a new sound never steals a higher-priority voice (it is dropped instead). Per-sound `Max` is enforced first (steal oldest of the same sound).
- Priority scale: **5** banked arpeggio, heartbeat, run over · **4** sheltered plop/chord, ember pickup/drop, follower join, refuge failed, objective · **3** dash, jump, land medium/hard/water, clean landing, close call, scattered, ember out (water), spot fire · **2** footsteps, land light, low stamina, ember expired, nothing-to-burn · **1** UI.

---

## E. Mixer

### E.1 Graph and levels

```
voices ─▶ [sfx bus  0 dB trim] ─▶ sfxComp ─┐
UI     ─▶ [ui bus  −6 dB trim] ─▶ (effects slider) ─┤
beds   ─▶ [ambience bus −4 dB trim] ─▶ ambLP (tunnel) ─▶ duckGain ─┤
                                             ┌───────────────────────┘
                                             ▼
                     masterGain (Master slider × mute) ─▶ HP 30 Hz (Q 0.7) ─▶ high-shelf 7 kHz −3 dB ─▶ runOverLP ─▶ limiter ─▶ destination
```

- Slider → gain: `gain = (v/100)²` (perceptual; 70 → −6.2 dB, 50 → −12 dB, 0 → silent). Effects slider scales sfx **and** ui buses; Ambience slider scales the ambience bus.
- **Defaults:** Master **70**, Effects **80**, Ambience **70**, Sound **on**, Vibration **on** (touch).
- All slider/mute changes ramp with `setTargetAtTime(τ = 0.03 s)`; mute (switch or M) fades out over **120 ms**, unmute fades in over **250 ms**.
- **sfxComp** (glue): `DynamicsCompressorNode` threshold **−20 dB**, knee 10, ratio **3**, attack **8 ms**, release **200 ms**.
- **Limiter** (master): threshold **−3 dB**, knee 0, ratio **20**, attack **2 ms**, release **150 ms**; makeup none. Target: it should only touch the banked arpeggio over a roaring fire.

### E.2 Ducking (gain automation on `duckGain`; overlapping ducks take the deepest, never sum)

| Trigger | Ambience duck | Attack | Hold | Release |
|---|---|---|---|---|
| Refuge banked | **−6 dB** | 60 ms | 1200 ms | 1200 ms |
| Sheltered chord | −4 dB | 80 ms | 800 ms | 900 ms |
| Refuge failed | −3 dB | 100 ms | 600 ms | 900 ms |
| Ember drop whump | −3 dB | 20 ms | 200 ms | 500 ms |
| Objective complete | −3 dB | 60 ms | 600 ms | 800 ms |
| Heat critical | no gain duck; **tunnel lowpass** (D.9) | 400 ms | while active | 1500 ms |
| Run over | to silence (D.9) | 2400 ms | — | — |
| Pause | ambience + sfx → silent | 150 ms | while paused | 300 ms on resume |

**Lifecycle note for engineering:** the architecture suspends the context on pause; UI sounds in the Pause dialog need a running context. Recommended: on pause, fade ambience and sfx to silence (above) and keep the context running for UI; suspend only on `visibilitychange → hidden` or after 30 s in pause. Resume order: context resume → buses fade in. First gesture (any key/pointer on Title) creates/resumes the context; Title wind bed fades in over 1500 ms.

---

## F. Settings UI: Sound section

### F.1 Placement and structure

Inside the existing `SettingsView` (Title dialog and Pause view swap), **between** the comfort fieldset (Reduced motion / Reduced flash) and the Graphics radio group. Same `.pause-settings` family, legend styled like Graphics.

```html
<fieldset class="pause-settings pause-settings--sound" aria-describedby="{id}-snd-desc">
  <legend class="pause-settings-legend">Sound</legend>

  <!-- on/off -->
  <label class="pause-setting pause-setting--switch">
    <span class="pause-setting-text">
      <span id="{id}-snd" class="pause-setting-label">Sound</span>
      <span id="{id}-snd-desc" class="pause-setting-desc">Press M to turn sound on or off</span>
    </span>
    <input type="checkbox" role="switch" class="ui-switch"
           checked aria-labelledby="{id}-snd" aria-describedby="{id}-snd-desc" />
  </label>

  <!-- three sliders -->
  <div class="pause-slider" data-muted="false">
    <div class="pause-slider-head">
      <label id="{id}-vol-master" for="{id}-vol-master-input" class="pause-setting-label">Master volume</label>
      <output class="pause-slider-value" for="{id}-vol-master-input" aria-hidden="true">70%</output>
    </div>
    <input id="{id}-vol-master-input" type="range" class="ui-range"
           min="0" max="100" step="5" value="70"
           aria-valuetext="70 percent" style="--fill: 70%" />
  </div>
  <div class="pause-slider">…Effects volume…</div>
  <div class="pause-slider">…Ambience volume…</div>

  <p class="pause-settings-desc pause-sound-note" aria-live="polite">{note when Sound is off}</p>

  <!-- touch + supported only -->
  <label class="pause-setting pause-setting--switch">
    <span class="pause-setting-text">
      <span id="{id}-vib" class="pause-setting-label">Vibration</span>
      <span id="{id}-vib-desc" class="pause-setting-desc">Small taps for landings, dashes and saved rabbits</span>
    </span>
    <input type="checkbox" role="switch" class="ui-switch" aria-labelledby="{id}-vib" aria-describedby="{id}-vib-desc" />
  </label>
</fieldset>
```

Copy strings are drafts for the Copywriter (add to `copy.ts` as `settings.sound*`, `settings.vibration*`, `toast.soundOn/Off`).

### F.2 Visual spec (existing tokens only)

| Element | Spec |
|---|---|
| Fieldset | `margin-top: 20px`, `gap: 4px` (as `--radio`) |
| Switch row `.pause-setting--switch` | grid `1fr 44px`, gap 16 px, align-items center, min-height 56 px, padding 12 × 8 px, radius `--r-md`; hover bg `rgba(245,239,228,0.06)` (hover-capable only). The whole row is the label → tap target is the full row |
| Switch `.ui-switch` | `appearance:none`, 44 × 24 px, radius `--r-pill`, border 2 px `--c-ink`, bg transparent; thumb `::before` 16 × 16 px circle `--c-ink` at left 2 px. **On:** bg + border `--c-accent`, thumb `--c-ink-inverse` translated +20 px. Transition `background-color, border-color` `--dur-micro` `--ease-out`; thumb `transform` 160 ms `--ease-out` (reduced motion: none). Off state also differs by thumb position + fill, not colour alone |
| Slider block `.pause-slider` | padding 8 px 8 px 4 px; head is a flex row `justify-content: space-between`, label `--fs-16`/600, value `--fs-14`/700 `--c-ink-2` tabular, min-width 4ch, right-aligned; 4 px between head and range |
| Range `.ui-range` | `appearance:none`, width 100%, **height 44 px** (touch target), bg transparent, cursor pointer |
| Track (`::-webkit-slider-runnable-track`, `::-moz-range-track`) | height 6 px, radius `--r-pill`, bg `linear-gradient(to right, var(--c-accent) 0 var(--fill), var(--c-track) var(--fill))`, 1 px inset `--c-line`. Firefox may use `::-moz-range-progress` for the fill |
| Thumb | 22 × 22 px circle, bg `--c-ink`, 3 px border `--c-plate-solid` (separates it from the amber fill), shadow `--shadow-plate`; centered on the track |
| Hover (fine pointer) | thumb halo `0 0 0 6px rgba(245,239,228,0.12)` |
| Active (dragging) | halo `0 0 0 8px rgba(245,239,228,0.18)`, thumb scale 1.08 (no scale under reduced motion) |
| Focus-visible | remove the input outline **only** while replacing it on the thumb: thumb `box-shadow: 0 0 0 2px var(--c-focus-halo), 0 0 0 5px var(--c-focus)` (M1 ring geometry, ≥ 3:1 everywhere) |
| Value 0 | value text "Off" in `--c-ink-3`; fill empty |
| **Sound off** | `data-muted="true"` on the blocks: fill colour → `--c-ink-3`, value text → `--c-ink-3`; sliders **stay operable** (set levels while muted; no audio preview). The note line shows "Sound is off. Your levels are saved." `--fs-13` `--c-ink-3` |
| Contrast | thumb `--c-ink` vs panel 14+:1; amber fill vs track ≥ 3:1 (M1 B12 values); `--c-ink-3` on panel 5.43:1 |
| Short height (≤ 420 px, 2-column pause) | the Sound fieldset stays in the settings view's single column; slider block padding 4 px, range height 40 px |

### F.3 Behaviour and states

- Changes apply live on `input` (gain ramps 30 ms) and persist on `change` (same storage pattern as other settings). No Save button.
- **Preview:** releasing the Effects slider plays the ember pickup sizzle at the new level; releasing Ambience plays the wind + water beds for 1.2 s (fade in 150 / out 400); releasing Master plays the click. Only if Sound is on and the context is running. On Title this is also the first-gesture context start.
- Slider step ticks (D.10) play on keyboard steps only (dragging would machine-gun; the preview covers it).
- Switching Sound **on** restores the previous levels; it never resets sliders. If all three sliders are 0 while Sound is on, the note reads "All volumes are at 0."
- Vibration on → immediately `vibrate([10])` as a sample (touch only).

### F.4 Accessibility

- Native `<input type="range">` gives the slider role, `aria-valuemin/max/now` automatically; set **`aria-valuetext`** to "{n} percent" (or "Off" at 0). The visible `<output>` is `aria-hidden` to avoid double reading. The label is a real `<label for>`.
- Switch: `<input type="checkbox" role="switch">` → announced "Sound, switch, on". Don't use `aria-pressed`.
- **Keyboard:** Tab order: Reduced motion → Reduced flash → **Sound → Master → Effects → Ambience → (Vibration)** → Graphics… → View… → Back. Space toggles switches. Sliders: ←/↓ −5, →/↑ +5, **PageDown/PageUp −20/+20**, **Home 0**, **End 100** (handle PageUp/PageDown explicitly; browsers differ). Arrow keys in the dialog never reach the game.
- The Vibration row renders **only** when `data-touch="true"` and `'vibrate' in navigator`.
- Hit areas: switch rows ≥ 56 px tall, ranges 44 px tall (WCAG 2.5.5).
- Reduced motion: switch thumb jumps (no slide), no thumb scale; reduced flash: no change needed.

### F.5 M-key toggle and toast

- `KeyM` toggles Sound anywhere (Title, playing, paused, Run Over); ignored with Ctrl/Meta/Alt. It is a user gesture, so it may create/resume the context.
- **Playing:** a toast via the existing toast system, kind **info**, speaker icon (`speaker` / `speaker-off`, 18 px, B15 icon style): "Sound off · M to turn on" / "Sound on". Repeated presses within `MERGE_WINDOW_MS` **replace** the toast and restart its timer (no stacking). Announced politely by the announcer ("Sound off" / "Sound on").
- **Title / Pause / Run Over:** no toast; if Settings is open the switch updates; the announcer still speaks.
- Add `M` to the controls description (`app-controls-desc`) and the title controls copy: "M mutes."
- Touch players use the Settings switch (no on-screen mute button in M3).

---

## G. Reduced motion / reduced flash summary (M3 additions)

| Effect | Normal | Reduced motion | Reduced flash | Renderers |
|---|---|---|---|---|
| Fox squash/stretch | A.4 | × 0.5, no overshoot | unchanged | Both |
| Takeoff / landing dust | B.1/B.2 | counts × 0.5 | ash specks α 0.6 | Both |
| Grass ripple (clean landing) | on | off (puffs only) | unchanged | 3D (2D: puffs) |
| Dash streak + air ring | on | **off** (ground kick 2 puffs) | streak α ≤ 0.35 | Both |
| Speed lines | on | **off** | α ≤ 0.2, no burst | Both |
| Camera kicks (land, dash) | on | **off** | unchanged | Both |
| FOV punch / speed FOV | on | **off** | unchanged | 3D |
| Ember pickup flash | 0.9 m, 220 ms, sparks | sparks 3 | 0.6 m, α 0.5, 320 ms, no sparks | Both |
| Follower pop / sparkles / trail | on | ring + 2 static sparkles | unchanged | Both |
| Sheltered second ring / column bump | on | rings kept, no droplets | bump → 0.28 over 400 ms | Both |
| Banked mote bursts | on | half speed, no twinkle | α ≤ 0.6, no 2nd bloom ring | Both |
| Near-miss vignette | 0.22, 90 ms attack | unchanged | 0.12, 250 ms attack | Both |
| HUD stamina nudge | on | off | static outline | DOM |
| HUD heat heartbeat pulse | synced pulse + glow | unchanged (opacity) | static | DOM |
| Switch thumb slide | 160 ms | instant | unchanged | DOM |
| Audio / haptics | — | unaffected (own settings) | unaffected | — |

---

## H. Design acceptance checklist

- [ ] Hop apex 1.0–1.15 m and leap apex 2.4–2.6 m (unit tests on `moveFox` with scripted 80 ms / 300 ms holds); coyote/buffer 0.09 s cases jump; refuge/backburn scenario tests green.
- [ ] `feel.ts`: landing `I`/`i`/class correct on flat and slopes; clean landing only on `s ≤ −0.1, I < 6`; near-miss rule + 1.2 s cooldown; stamina-ready rule.
- [ ] Every action in B.0 produces a visual within 1 frame and a sound within 20 ms (Playwright + `?debug=1` cue log).
- [ ] Reduced motion: zero camera offset and FOV delta across a scripted 30 s run (debug counters); no speed lines.
- [ ] Reduced flash: frame-diff rule from M2 §13 holds during banked, ember pickup and near-miss.
- [ ] Banked arpeggio notes and onsets exactly A4/D5/F♯5/A5 at 0/110/220/330 ms (fake-context schedule test); haptic taps align.
- [ ] Bed gains follow D.3 formulas at n = 0, 0.5, 1 and v = 0, 7.5, 14 (pure `scene.ts` tests).
- [ ] Voice pool never exceeds 24; reserved beds never stolen; 20 restarts don't grow live nodes.
- [ ] Settings: Tab order, `aria-valuetext`, PageUp/PageDown/Home/End, M toast replaces not stacks, Vibration row only on touch + supported; values persist across reloads.
- [ ] Default mix: calm run ≈ −28 LUFS-S, fire close ≈ −20, no sample peak above −1 dBFS (debug RMS/peak meter spot check).
