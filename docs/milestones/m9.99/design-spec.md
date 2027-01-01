# M9.99 design spec: out over the ash

[← M9.99](README.md) · Art director's spec (designer role) for the motion and staging of WP-2 to WP-5: saved animals leave over burnt ground, the rabbit and the deer shake dry, the fox shakes standing and on the run, and P21's rider spring. Engineers build to it. The owner signs off on localhost (decision 8).

**Read before writing:** [README](README.md), [architecture](architecture.md), [decisions](decisions.md), [D17](../../design/decisions.md), P21 in [POLISH_ROADMAP](../../POLISH_ROADMAP.md), [M9.985 design spec](../m9.985/design-spec.md) (the rig, the cadences and the studio presets this spec reuses).

**Units and clock.** Lengths are in metres drawn unless marked: **ru** is the rabbit's model unit (1 ru ≈ 2.85 m drawn ≈ 87 px on Desktop High's calm view), **fu** the fox's (1 fu ≈ 1.9 m ≈ 58 px), **ou** the owlet's. **S** is the actor's drawn scale (`ACTOR_SCALE` 1.9, 2.2 on small screens, times the species scale). Times are in seconds from the start of the named phase; **t_e** is time since the follower became `escaping`. Angles are degrees. Every number is a registry tunable in `src/config/look/` with a `.meta.ts` range: the first value is the default, the bracket is the range. On Desktop High the calm view is about 32 m wide (≈ 40 px/m): a rabbit is ≈ 26 px tall and 33 px long, a deer ≈ 70 px tall, the fox ≈ 46 px.

**What is fixed (the sim, untouched, decision 1).** Banked → escaping after `FOLLOWER.ESCAPE_DELAY` 0.8 s; escaping lasts `ESCAPE_S` 3.5 s, then the sim removes the animal. Everything below is drawn by a render-side **leaver** that takes over the animal's last drawn pose when the sim marks it escaping and lives on after the sim removes it (architecture §2). The fox's shake is an overlay on drawn bones only: it never touches position, speed, input, `soakT` or heat.

---

## 0. What the owner asked, and what changes

| Today | After M9.99 |
|---|---|
| Banked stream animals swim downstream (+z, toward the camera) and shrink away (D6) | They climb out on the burnt bank, shake dry, then walk away from the trail (−z) across visible ash and fade (D17) |
| Rock animals ease deeper into the crack and shrink | They come out of the mouth, walk along the face over the burnt apron, round the near end and walk off −z over ash, then fade |
| Meadow animals shrink in place | They stand up from the huddle and walk off −z across the burnt strip, then fade |
| The fade is a scale-down ("shrink") | The fade is a dithered opacity fade at full size, shadow fading with it. **Nothing shrinks** |
| The fox drips after water | The fox also shakes: a full body shake when it stops wet, a quick shiver when it runs out wet |
| Riders are rigid on the fox's back | Riders sit on a stiff spring: a small lag over the stride, a dip on take-off and landing (P21) |

The story the owner should read without being told: **the line came through the fire because the fox burned a way out, and now they walk off over that burnt ground, alive.**

---

## 1. Exit staging

### 1.1 Shared timeline (all kinds)

| Phase | Window | What is drawn |
|---|---|---|
| Cheer | banked → +0.64 s (existing) | Unchanged |
| Hold | to t_e = 0 | Unchanged huddle |
| **Climb out** | t_e 0 → `climb` | Kind-specific (§1.2–1.4); staggered by lane `k × 0.22` [0.12–0.35] s so they never move as one block |
| **Shake** (stream only) | `climb` → `climb + shake` | §2 |
| **Walk off** | after shake (or after climb) | The fan (§1.5) at the walk pace (§1.6) |
| **Fade** | the last 0.9 [0.6–1.4] s of the walk, while still walking | Dithered opacity 1 → 0, shadow with it (§1.8) |

A leaver lives about 6 s (rabbit 0.9 + 0.7 + 3.2 + stagger; deer 1.0 + 1.3 + 3.6 + stagger), cap 7.5 [6–9] s. When the sim removes the animal at 3.5 s the leaver carries on; nothing pops.

### 1.2 Stream

The fire came from −x, so the −x (approach) bank is the burnt one: the refuge only banks when the approach is burnt or the fire was held (`fireHeld`). **Climb out on the −x bank**, the side the fox ran in from.

- **Exit point:** on the −x bank, 1.1 [0.9–1.4] m back from the water's edge at that z, so the feet are on dry bank, never on the slope.
- **Shake spot z:** lane i stands at `z = −0.4 − i × 0.9` [0.7–1.2] m (i in bank order, deer take two lanes). The huddle sits at `HUDDLE_Z` −0.8…0.8, so they step out of the water slightly toward −z and spread along the bank.
- **Climb:** rabbit 0.9 [0.7–1.2] s, a wading hop to the edge then one hop up the bank (peak 0.12 ru above the bank line). Deer 1.0 [0.8–1.3] s, three walk steps, the third a high step (front knee lifts 1.4× its walk lift), body pitches up 8° then levels.
- **Wet:** the coat stays wet (§2.4) and a drip trail (the existing `drop` kind, 1 per 0.25 s, max 2 per animal) marks the climb.
- **Then shake (§2), then walk off (§1.5).**

If the −x bank is unburnt at the exit point (a `fireHeld` bank can leave a green pocket), use the +x bank if it is burnt; if neither is, see the fallback (§1.7).

### 1.3 Rock

The outcrop blocks −z, and both aprons are burnt by the time it banks (the front passed `x1`).

- **Out of the mouth:** each animal walks out of its row in reverse order (the deepest last), 0.25 s apart, to the threshold (`FACE_Z + 0.4`) then onto the apron.
- **Along the face:** turn toward the **nearer end** of the outcrop (a tie goes to −x, the side the fox came from), walk along the face at z = `FACE_Z + 0.5` [0.3–0.8] over the burnt apron, single file, 1.4 [1.1–1.8] m apart.
- **Round the end and away:** 1.0 m past the end, turn to the fan heading (§1.5) and walk off −z behind the rock. The fade starts once the animal is 1.5 m past the end, so they disappear behind the outcrop's flank, not in front of it.
- **No shake** (dry). One glance back allowed at the end of the face (§1.6).
- If the walk along the face is longer than 9 m, the leaver fades after its life cap; QA flags any rock where more than one animal fades on the face (it means the mouth is too far from both ends; M9.98 guarantees ≥ 6 m).

### 1.4 Backburned meadow

The meadow *is* the burnt strip.

- **Stand up:** 0.35 [0.25–0.5] s from the huddle crouch to standing, ears up.
- **Turn** in place over 0.3 s to the fan heading.
- **Walk off** −z (§1.5) across the strip; the strip already runs from `MEADOW_3D.Z0` −2.2 back, and the burnt ground is drawn across all z for those columns, so they walk on ash all the way.
- **No shake.** Glances as §1.6.
- Note: `docs/design/refuges.md` says meadow animals "walk off right across the ash". D17 and decision 2 (−z) win; refuges.md gets updated in the next spec pass (owner question 7).

### 1.5 Path, spacing and fan (all kinds)

- **Heading:** `θ0` = 20° [10–35] from −z toward −x (away from the trail, slightly back toward where they came from, over the most ash). Lane i adds `+6°` [3–10] × (i − mid) so the line **fans out**, plus a ±6° per-animal jitter from `h01(id)`.
- **Lateral spacing:** lane starts ≥ 1.2 [1.0–1.6] m apart; next to a deer, 1.8 m.
- **Start stagger:** 0.18 [0.1–0.3] s per lane on top of the climb stagger.
- **Distance:** rabbit about 3.2 s × 1.2 m/s ≈ 3.8 m; deer about 3.6 s × 1.4 m/s ≈ 5 m.
- **Stay on ash:** the walk stops early (and the fade begins) 1.5 [1–2.5] m before any unburnt column. Columns whose ash warmth is above 0.3 [0.2–0.5] (still glowing) are avoided by bending the heading up to ±15°; they walk *past* embers, never through flame.
- **No overlap:** two leavers' footprints never come closer than 0.5 m; the later one slows (never stops) to keep the gap.

### 1.6 Pace, gait and glances

| | Rabbit | Deer |
|---|---|---|
| Pace | 1.2 [0.9–1.5] m/s | 1.4 [1.1–1.7] m/s |
| Gait | **Hop** (slow gait), below `switchV` 2 m/s minus hysteresis, so it never flips to the run | **Walk**, same rule |
| Accel from shake | 0 → pace over 0.4 s | 0 → pace over 0.6 s |
| Glance | Head yaw toward the fox (+x) 50° [35–70]: 0.25 s in, 0.4 s hold, 0.3 s back, **while hopping**, at 1.0–1.4 s into the walk | **Halts** (0.3 s ease), head up 10°, looks back 0.8 [0.6–1.2] s, resumes |
| Who glances | About half the leavers (`h01(id) < 0.5`), at most 2 per refuge | Same pool |

The glance is aimed at the fox's current drawn position, clamped to the yaw limit. Owlets that dismounted and banked waddle off with the same rules (pace 0.8 m/s, no shake, no glance).

### 1.7 Fallback

If no burnt column lies within 6 m of the refuge on either side (should not happen: a bank requires a burnt approach or a held fire), the leavers climb out on the nearer bank and walk −z along it on whatever ground is there, and the leaver writes one `leaver.noAsh` diagnostics fact. QA treats any such fact on the seeded batch as a bug to report, not a fail.

Pond (M19, planned) is not built. When it lands: swim to the far side of the pond, climb out on the burnt side, then the same shake and walk-off. `refuges.md`'s "slip into reeds" conflicts with D17; flagged (owner question 7).

### 1.8 The fade

- **How:** per-instance opacity 1 → 0 with a screen-door dither (blue-noise, stable per animal so it doesn't crawl), at full size. The contact shadow fades with the same value. The parent owl already uses material opacity; followers get an instance attribute.
- **When:** while still walking, over the last 0.9 [0.6–1.4] s of the walk, curve `smoothstep`.
- **Never:** scale down, sink into the ground, or stop then fade.
- **Reduced motion:** the same fade (it is not motion), but the walk is shortened to 1.5 s so they leave sooner.

### 1.9 Readability: "the backburn was the way out"

- They walk **through** the char: the ground under their feet is the drawn ash, darker than the green +x bank or the unburnt meadow edge.
- **Ash puffs** at footfalls: a new `ash` fx kind, a grey puff (the ash colour, no new colour), 0.25 m wide, rising 0.15 m, life 0.4 s, one per footfall on a rabbit's landing and on every other deer step, max 2 live per animal. Off under reduced motion and on Low.
- **Wet fur** reads darker against the pale ash (§2.4) for the stream exit, the clearest cue that these are the animals that were just in the water.
- **No new UI.** The existing bank toast stays.

**Camera.** No main-camera change: the camera is the player's. In the main view leavers recede up-screen and slightly left, behind the fox's path. The picture-in-picture **inset** is where the owner watches the walk-off: its linger (`INSET.LINGER_S` 2.5 s) today ends before they leave. Extend it while any leaver of that refuge is visible, up to 8 [5–10] s after the bank, and yield at once to a newly live refuge (owner question 1). No inset framing change: its camera already looks back over the refuge toward −z.

---

## 2. Shake dry (stream exits only)

Played on the bank spot after the climb, standing still, feet planted. It writes bone rotations only (body, hind, head, ears, and a new `tail_0` for the deer); legs stay planted. It needs a `shake` channel on the follower pose (roll per joint). On the rigid batch path (Low, M9.985 decision 6) the shake is an **instance roll** about the body's long axis plus the ear channel, same timing.

### 2.1 Rabbit: quick whole-body shiver plus an ear flick (0.7 [0.5–0.9] s)

| Key | t | Pose |
|---|---|---|
| Set | 0 → 0.08 | Crouch 0.02 ru, ears back 10° |
| Shiver | 0.08 → 0.44 | Whole body at **9 [7–11] Hz**, in phase. Body roll ±14° [8–18], hind roll ±10° lagging 0.15 cycle, head roll ±8° in counter-phase. Envelope up over 0.06 s, decay over the last 0.1 s |
| Ear flick | 0.44 → 0.56 | Both ears roll out 35° [20–45] and back in 0.12 s; the near ear 0.03 s first |
| Settle | 0.56 → 0.7 | Back to standing, one sniff (head pitch −6° and back) |

Droplets: **6** [4–8], spawned 0.15–0.4 s, radial in the roll plane, 1.5–2.2 m/s, up 1.5 m/s, life 0.45 s.

### 2.2 Deer: slower ripple head to tail (1.3 [1.0–1.6] s)

| Key | t | Pose |
|---|---|---|
| Set | 0 → 0.15 | Feet set, head lowers 10° |
| Ripple | 0.15 → 1.05 | A travelling wave at **3.2 [2.6–4] Hz**. Head roll ±18° [12–24]; body ±9° delayed 0.08 s; hind ±7° delayed 0.16 s; tail ±30° delayed 0.24 s. Each bone has its own envelope (rise 0.12 s, decay 0.2 s), so the wave visibly travels. Ears lag passively ±25° (ear spring) |
| Settle | 1.05 → 1.3 | Head back up, one tail flag flick (25° up and down) |

Droplets: **8** [6–10], sequenced head → body → rump with the wave, 1.2–1.8 m/s, life 0.55 s.

### 2.3 Telling them apart

| | Rabbit | Deer |
|---|---|---|
| Rhythm | Fast buzz, 9 Hz | Slow roll, 3.2 Hz |
| Shape | Whole body at once | A wave head → tail you can follow |
| Signature | Ear flick at the end | Tail flag at the end |
| Length | 0.7 s | 1.3 s |
| Spray | One burst | A sweep front to back |

At gameplay scale the rabbit's shake reads as a blur-and-pop; the deer's as a visible wave. If the owner cannot tell them apart at preset G (§6), widen the frequency gap before raising amplitude.

### 2.4 Wet fur drying through the shake

Per-animal `wet` 0..1 as an instance attribute (today's soak is per species family). Fallback if instancing does not allow it: family soak = max of its drawn leavers.

| Moment | wet |
|---|---|
| In the water | 1 |
| On the bank after the climb | 0.85 |
| End of the shake | 0.35 (linear through the shake) |
| End of the walk | 0 |

The look is today's soak shader (albedo × (1 − 0.28 × wet) plus the cool sheen); no new colour.

### 2.5 Reduced motion

No shake, no droplets: a **still pause** on the bank, rabbit 0.5 [0.3–0.8] s, deer 0.8 [0.5–1.0] s, ears still. Drying follows the same values over the pause. Glances become one slower glance (0.5 s in, 0.6 s hold, 0.5 s back). Walk-off is shortened (§1.8).

---

## 3. The fox's shake

An overlay applied after the gait pose and before `authored.apply`. It may write **body roll, head, ears and tail** rotations only. Never root, `B.position`, legs, feet or the sim position. It never changes speed, input, jump timing, `soakT` or heat gain. Its only state effect is a render-side dry multiplier on the drawn `uSoak`.

Note: the authored-swap `sample()` copies z bends only, so roll won't show under `?swap=`. That is a known gap, not a bug.

### 3.1 Standing: full body shake head to tail (0.95 [0.8–1.2] s)

**Trigger:** within the `soakT` window after leaving water, grounded, |vx| < 0.3 m/s for ≥ 0.25 s, drawn soak ≥ 0.2. Once per wet exit. M27's rain ending calls the same shake.

| Key | t | Pose |
|---|---|---|
| Anticipation | 0 → 0.1 | Legs stay; body dips 3° pitch, head lowers 8°, ears back 15° |
| Wave | 0.1 → 0.8 | **4.5 [3.8–5.5] Hz**, each region lagging 0.05 s: head roll ±28° [18–34], body ±16°, hind ±12°, tail lateral ±35° travelling down the 10 bones. Ears flap on their springs |
| Flick | 0.8 → 0.95 | Tail flicks up 20° and settles; head comes back up |

**Droplets: 10** [6–12], with the wave, 1.8–2.6 m/s. The dry multiplier goes 0 → 0.7 over the wave.

**Input cancels it:** any move or jump fades the overlay out in 0.1–0.12 s; movement starts on the same frame as without a shake.

### 3.2 Running: a quick shiver layered on the gait (0.4 [0.3–0.5] s)

**Trigger:** the fox leaves the water with |vx| > 1; fires 0.35 s after exit. Deferred while airborne, skipped if `soakT` has run out. Once per wet exit.

- Body roll ±6° [3–9] at 7 Hz, added to the gait's roll.
- Tail lateral ±12° travelling along the chain.
- One ear flick.
- **4** droplets.
- The dry multiplier drops soak by 35%.

A standing shake can still follow if the fox stops while still wet.

**Riders** roll with the socket. The owlets' wing stubs open 30° during either shake.

---

## 4. P21's rider spring

A damped spring on each rider's seat relative to `socket_back`, so the owlet reads as sitting on a moving animal.

| Tunable | Default | Range | Why |
|---|---|---|---|
| Stiffness k (ω²) | 1400 | 600–2400 | f_n ≈ 6 Hz, well above the 3.5 Hz stride at 8.5 m/s: about 50° lag, amplitude ≈ 0.95, no resonance |
| Damping ζ | 0.7 | 0.55–0.9 | One small overshoot, no wobble |

- **What lags:** the owlet's body over its pinned feet. A vertical leg-flex offset clamped to ±0.025 ou × S, and body pitch clamped to ±8°.
- **Feet stay put:** the foot plane may spring by at most 0.010 m × S normal to the back and 0.005 m × S along it, so the feet are always within **0.015 m × actor scale** of the back.
- **Take-off:** a velocity impulse of −0.6 ou/s (a dip), then the legs extend 10% and the stubs open 20°.
- **Landing:** an impulse proportional to `landImpact`, dip max 0.06 ou, recovered in about 0.25 s with one small overshoot.
- Uses `springStep` at 1/120 s substeps (same as the tail).
- **Reduced motion:** off. The seat is rigid, as today.
- Reset on `reset()` so replays repeat exactly (P19). `riders.pin.test.ts` is re-pinned after the owner's preview (decision 8).

---

## 5. Studio states to add

| State id | Copy | Animals | Duration | Stage |
|---|---|---|---|---|
| `shakeDry` | "Shake dry" (already in `copy.ts`) | rabbit, deer, fox (standing) | Rabbit 0.7, deer 1.3, fox 0.95 + 0.3 tail | Dry bank by the stream, wet = 0.85 at start |
| `shakeRun` | "Shake on the run" (copywriter to confirm) | fox | One run cycle + 0.4 s shiver, looped | Flat ground, running |
| `walkOff` | "Walk off" (copywriter) | rabbit, deer, owlet | Climb + shake + walk + fade, about 6 s | Stream with a **burnt** land material (the ash look) on the −x side |
| `climbOut` | Unchanged copy | rabbit, deer, owlet | Now the climb only (no swim, no shrink) | Stream |

`climbOut`'s duration today assumes the shrink (`goneAt(ESCAPE_S …)`); it becomes the climb length. The stage needs one new prop: the ground on the −x side drawn as ash for `walkOff` and `shakeDry`. A **reduced motion** toggle on these states shows the still pause.

---

## 6. Owner's localhost preview

**Setup:** `npm run dev` on this branch. Game at `http://localhost:5199/?seed=N`; add `&debug=1` for the frame overlay. Studio at its usual port. Desktop High first, then the phone on Low (set in the game's settings).

**Seeds:**

- **Seed 1:** the autopilot backburns 12 m before stream 1 and banks 3 rabbits and a deer: the stream exit, both shakes and the fox's shake.
- **Seed 6:** refuge 2 is a rock at about x 730: the rock exit.
- **Seed 3:** a backburn 30 m before stream 1 makes a meadow at about 423–439 m: the meadow exit. The fox also stands still here.

**Studio presets (from M9.985):** G 0/8/0.5 (gameplay), S 0/−5/0.4 (side), Q ±30/10/0.5 (quarter), F face/5/0.35, R ±150/15/0.5 (rear), T 0/35/0.6 (top).

| # | Animal and state | Preset, speed | Pass when |
|---|---|---|---|
| 1 | Seed 1, the stream bank | Game, 1× | They climb out on the burnt side, never toward the camera, never swim off |
| 2 | Seed 1, the walk-off | Game, 1× and inset | They walk away from the trail over ash, fanned out, never in a clump, and fade at full size while walking |
| 3 | Rabbit `shakeDry` | G, S, F; 1× and 0.25× | A fast whole-body buzz, then an ear flick; spray in one burst; fur visibly lighter after |
| 4 | Deer `shakeDry` | G, S, R; 1× and 0.25× | A slow wave you can follow from head to tail, ending with a tail flag |
| 5 | Rabbit and deer side by side | G, 1× | You can tell which is which with the sound off, without looking at their bodies |
| 6 | Rabbit, deer `walkOff` | Q, T | Hop for the rabbit, walk for the deer, no gait flicker; a glance back for about half; ash puffs at footfalls |
| 7 | Seed 6, the rock | Game, 1× | Out of the mouth, along the face, round the near end, fade behind the rock |
| 8 | Seed 3, the meadow | Game, 1× | Stand up, turn, walk off −z on ash; nothing shrinks |
| 9 | Fox `shakeDry` | S, F, R | Head-to-tail shake, ears flap, tail flick; feet never slide |
| 10 | Fox `shakeRun` | S, G | A quick shiver; the run stride is unchanged |
| 11 | Seed 1, the fox stops on the bank | Game | It shakes; pressing a key moves it at once |
| 12 | Owlet riding, run and jump | S, 0.25× | It sways a little behind the stride; dips on take-off and landing; feet stay on the back |
| 13 | Reduced motion on, items 1–12 | Any | Still pauses, no droplets, no puffs, no spring; the fade still works |
| 14 | Phone Low, seed 1 | Game | The shakes still read (instance roll), the walk-off is visible, the frame rate holds |

---

## 7. Readability at gameplay scale

| Desktop High must | Phone Low must |
|---|---|
| The walk-off reads as "away from me, over the burnt ground" in the main view and the inset | The walk-off reads in the inset; in the main view at least the start of it |
| The rabbit and deer shakes are told apart by rhythm alone | The shakes read as an instance roll and an ear flick; the rhythm difference still holds |
| Droplets visible against the ash for the first 0.2 s | Droplets optional (shared pool) |
| Wet fur visibly darker on the bank, lighter after the shake | Same |
| The fox's standing shake reads as a full-body shake at 46 px | The roll reads; the tail wave may blur |
| The rider spring is visible on landing, invisible at a steady run except for a slight lag | Off on Low (rigid seat) unless the frame budget allows |

---

## 8. Performance

- **Droplets:** from the shared `ActorFx` pool (`MAX_FX` 48). Budget: rabbit 6, deer 8, fox standing 10, fox running 4. The shakes are staggered by the climb stagger, so a 4-animal bank plus the fox uses at most about 24 slots. When the pool is full, droplets drop silently (existing behaviour). Under reduced motion, none.
- **Ash puffs:** the same pool, max 2 live per animal; off on Low and under reduced motion.
- **Leavers:** pooled, cap 8 live; the oldest fades out early if a ninth arrives. Each leaver is an existing instance with a pose; no new draw calls.
- **Spring:** a few floats per rider, 1/120 s substeps.
- **Budget:** no measurable frame-time change on High (within the overlay's noise) and ≤ 0.3 ms on Low with a 4-animal bank shaking.

---

## 9. Thresholds QA measures

| # | Measure | Threshold |
|---|---|---|
| 1 | Leaver foot height above drawn ground during the walk-off | 0 ± 0.02 m × S; never in water after the climb |
| 2 | Leaver ground under the feet during the walk | Burnt for ≥ 95% of the walk on seeds 1, 3, 6 |
| 3 | Leaver drawn scale through the fade | Constant (no shrink) |
| 4 | Fade length | 0.9 s ± one frame |
| 5 | Minimum distance between two leavers | ≥ 0.5 m |
| 6 | Droplets per shake | Rabbit 6, deer 8, fox standing 10, running 4 (or fewer if the pool is full) |
| 7 | Fox position and speed with the shake on vs off | Identical, frame for frame (the sim is untouched) |
| 8 | Fox input to first movement during a standing shake | Same frame as without the shake |
| 9 | Rider feet to back distance | ≤ 0.015 m × S at all times |
| 10 | Reduced motion | No droplets, no puffs, no spring, still pauses |

---

## 10. Don'ts

- Never shrink, sink or pop an animal to remove it; fade it at full size.
- Never swim them off downstream or toward the camera.
- Never let them walk on unburnt ground or through flame.
- Never touch the sim, `soakT`, heat, the fox's position or speed.
- Never move the main camera for this.
- Never add a new colour; the ash puffs use the ash colour, the wet look uses the existing soak look.
- Never write leg or foot bones in a shake.

---

## Owner questions (defaults taken, change any)

1. **Extend the inset linger while leavers are visible?** Default: yes, up to 8 s, and yield to a newly live refuge.
2. **Does the owlet shake?** Default: no, it waddles off.
3. **Rock route:** along the face to the nearer end (default) or straight back through the rock's shadow?
4. **How many glance back?** Default: about half, at most 2 per refuge.
5. **Ash puffs at footfalls?** Default: on (High and Medium).
6. **The rabbit's walk-off gait:** hop (default) or walk?
7. **`refuges.md`'s pond and meadow wording** conflicts with D17. Default: updated at the next spec pass, not in this file.
8. **The fox's running-shake state name and copy:** default `shakeRun`, "Shake on the run", pending the copywriter.
