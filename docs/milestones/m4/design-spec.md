# Ember Run — M4 Design Spec: Depth (deer, owlet, rocks, meadow, wind, smoke)

**Owner:** Design (art direction). **Inputs:** GAME_DESIGN north star, Pillar 6, §3.4, §3.5.1, §3.8, §4.1b; m4/architecture.md (A1–A12 are final); the m3.5 art bible (§B, §C, §F, §G, §H); m3.6 HUD conventions.
**Rule of the milestone:** every new thing is *a creature or a place first, a rule second*. Each one reads without the HUD, never adds a new colour family to the HUD, and keeps the M3.5 §G floor: **≥ 3:1 against what is actually behind it, in all three moods; hue alone never counts.**

Conventions as in m3.5 §0: metres; +x is the running direction; z = 0 is the gameplay plane; `n` is the fire nearness; `s` = `snapshot.smoke`. Sizes are in **fox-local units** (the fox torso centre is at y 0.42 and the actor scale `S` applies to every actor). Colours are named by existing tokens (`FIXED.*`, `ART.*`, CSS `--c-*`). The **three new colours** (deer coat, granite top, parent owl back) are justified where they appear. Easing names are `--ease-*` (CSS) or the M2 §0 easings in the world. Copy keys belong to `copy.md`; this doc only places them.

---

## 1. Deer: a calm, heavy body that clears the brush

**Silhouette (side view, which is what the camera sees).** A doe or yearling, **no antlers**. Antlers add triangles, read as aggressive, and break the line's calm.
The tell at any size is **tall, thin legs + long neck + white rump**. No other actor has that.

| Part | Spec (fox-local; fox for reference) | Colour |
|---|---|---|
| Shoulder height | **0.80** (fox 0.50 → 1.6×) | — |
| Torso | ico(1) ellipsoid 0.42 × 0.17 × 0.14 at y 0.66 (length 0.84 = 1.35× fox) | Coat `#bc9a72` (new: no fawn exists; L 0.35 → 3.09:1 on calm grass `#3e5636`, 4.49:1 on fox band `#2a3c2c`) |
| Belly / chest | lower 30% of the torso by normal (`ny < −0.45`) | `FIXED.rabbitBelly #efe6d8` |
| **Rump patch + tail** | 0.10 disc at the rear plus a 0.07 cone tail, cocked up 20° | `FIXED.rabbitTail #fbf6ee` (9.5:1 on ground; the far-read tell) |
| Neck | cylinder(6) r 0.055 → 0.04, length 0.30, at +50° | Coat |
| Head | cone(5) wedge 0.20 long, muzzle `FIXED.foxDark #3a241a` tip; eye ico(0) 0.016 `FIXED.ink` (no hull) | Coat |
| Ears | 2 flat cones 0.09 × 0.05, splayed ±25° | Coat; inner `FIXED.rabbitEar #e7b7a8` |
| Legs (4) | box 0.035 × 0.42, hoof 0.05 tall | Coat; lower 25% `FIXED.foxDark` |

- **Outline and halo:** the rabbit inks (`ART.OUTLINE.rabbitColor`/`rabbitSoft`, width `[0.012, 0.03]`) and `ART.HALO` (0.065). Legs get a hull, as the fox's do (M3.6 consistency). The dark line plus the halo carry the deer on ash (body vs ash 1.6:1; line vs ash 8.6:1), the same as the rabbit (§G.3).
- **Lane:** deer walk on **z −0.55 / −0.75** (behind the gameplay plane), so they never cover the fox or rabbits. Rabbits keep `FOLLOW_Z`.
- **Poly budget:** body ≤ **620 tris**, hull ≤ **480**. The legs are separate instances of one leg mesh (4 per deer).

**Gaits** (legs swing from a hip pivot; speed from `|vx|`):

| Gait | When | Cycle | Footfall | Body |
|---|---|---|---|---|
| Stand | `|vx| < 0.3` | — | — | Breath 0.4% y at 0.25 Hz; ear flick (one ear, 15°, 180 ms) every 3–6 s (hash) |
| Walk | 0.3–2.5 m/s | 1.10 s | 4-beat (LH, LF, RH, RF at 0, .25, .5, .75) | Head nods 4° per step; bob 0.012 |
| Trot | > 2.5 m/s (following at run speed) | 0.62 s at 6 m/s, `cycle = clamp(3.7/|vx|, 0.45, 0.8)` | Diagonal pairs | Bob 0.03; neck held at 42°, so it is steady and floaty, not frantic |
| Leap (follows the fox's jump path) | airborne | — | Fore legs tuck to −70°, hind legs extend +40° | Rump tail flashes up to 60° (120 ms, `easeOutCubic`) |
| Lie down (refuge) | committed | 700 ms fold, `easeInOutSine` | Legs tuck | Body y → 0.36; head stays up and alert |

- **Trample** (A1): on the **first** frame a following deer enters a new column:
  - **Dust:** 2 puffs from the existing smoke pool, colour `ART.SMOKE.back #c8c0b4`, α 0.35 → 0, size 0.35 → 0.9 m, life 700 ms, rising 0.4 m/s.
  - **Strip:** the column's tufts and shrubs **flatten** (scale y ×0.35, tilt 55° toward +x, over 250 ms `easeOutCubic`). The ground tints toward `ART.GROUND.litter[0] #4a3a26` by 0.35.
  - **Why this works:** the trampled path reads as *darker, flattened brown*. That can never be confused with ash, which is the lightest ground value on screen (§G.2). It is a weaker break than a backburn, and it looks weaker.
- **How heat tolerance reads** (scare ×2.5, so rabbits flinch long before deer do). Animation tells only; no new UI.
  - **Rabbits (existing):** squash-flinch and ears flat.
  - **Deer, heat < 60% of its scare time:** the head stays **level**. Only the ears swivel back 25° (300 ms) and the tail flicks once every 1.6 s. The calm head next to flinching rabbits *is* the message.
  - **Deer, ≥ 60%:** a pre-scatter tell. The head drops 12°, the trot cycle shortens ×0.85 and the rump tail stays raised.
  - **Scatter:** the same exit as the rabbit, but it **bounds** (2 leaps of 2.5 m) toward −z into the forest.

## 2. Owlet: precious cargo

**Model** (≤ **180 tris**, hull ≤ 140). A down ball, 0.17 tall, with ear tufts. Distinct from everything by being **round**.
- **Body:** ico(1) 0.085 × 0.10 × 0.08, `FIXED.rabbitBelly #efe6d8`.
- **Face disc:** flattened ico(0) 0.06, `FIXED.foxTailTip`. **Eyes:** 2 × ico(0) 0.018 `FIXED.driftCore #ffd27a` with a 0.009 `FIXED.ink` pupil (no hull).
- **Tufts:** 2 cones 0.035 at ±20°. **Beak:** `FIXED.foxDark`.
- **Ink:** the rabbit inks.

**On the ground, calling** (A2: it is behind the fox, 6–30 m back, often off screen left):
1. **Motion:** every **1.2 s** it does a call pose. It stretches up y ×1.12 and tilts its head back 18° over 180 ms `easeOutCubic`, then settles over 300 ms `easeInOutSine`. In between it has a slow 2° sway.
2. **Visual cue:** each call emits **2 arcs** in the existing `rings` batch (0 extra draws).
   - Colour `FIXED.sweep #fff3d6`; radius 0.25 → 1.1 m over 900 ms `easeOutCubic`; α 0.7 → 0; stroke 0.05 m; the second arc starts 150 ms later.
   - The arcs are **half rings that open upward**, like sound, not a target. They render after fog (`fog: false`), so they survive smoke (§6).
3. **The marker** (`overlay.ts`, DOM, styled like `.hud-fire`):
   - **When:** the owlet is off screen or `s > 0.35`.
   - **Where:** a 28 px-high plate pinned to the left edge at `top: calc(50% − 56px)`, i.e. 56 px above the "Fire N m behind" chip, so they stack without overlap. Its left inset is `max(var(--hud-inset), var(--safe-l))`.
   - **Contents:** chevronLeft 14 px, then the owlet glyph 16 px in `--c-ink`, then text `fs-13` weight 600 (copy key `hud.owlet.behind`, e.g. "Owlet 12 m back").
   - **In view:** the marker becomes a world pip 0.9 m above the owlet (the same plate, glyph only, 24 px circle).
   - **Motion:** enters with `hud-ember-in` (`--dur-short`, `--ease-out`). The glyph does a 1-step 2 px lift in sync with each call. No colour pulse.
   - **Lifecycle:** removed with a 200 ms fade on pickup or swoop.

**Carried on the fox's back** (max 2):
- **Position:**
  - Owlet 1 sits at fox-local (−0.06, 0.60, 0), in the saddle between shoulder and hip.
  - Owlet 2 sits at (−0.20, 0.58, 0.02).
  - Each is scaled ×0.85 and nestled: its lower 35% is hidden inside the torso.
- **Silhouette rule:** nothing rises above **y 0.70** (the fox's ear base is 0.78). The fox's head–back–tail line stays intact, and the owlet reads as a *bump*, not a rider.
- **Outline:** the owlets join the **fox's** outline and halo materials (the same width ramp), so the fox and its cargo read as one shape. Owlet vs fox body is 2.4:1 by value, but owlet vs fox line is 14.9:1, and the line runs between them.
- **Motion:** each owlet rides with a 60 ms lag spring on the torso bob and does a 6° head swivel every 2–4 s. It never animates wings (it can't fly yet).

**The fox's heavier gait** (per carried owlet `k` = 1, 2; it mirrors the sim's ~12% speed and ~6% jump loss):

| Channel | Change per owlet |
|---|---|
| Stride cycle | ×(1 + 0.08k) longer (`gaitHz` / (1 + 0.08k)) |
| Body bob amplitude | ×(1 + 0.2k) |
| Head | lowered 3°·k |
| Tail droop | +5°·k (via `tailDroop`) |
| Landing squash | ×(1 + 0.12k); the landing dust puff count +1·k |
| Speed lines (M3) | threshold unchanged, so they appear less often (honest) |

The effect reads as *working harder*, never as a sluggish or broken fox.

**Parent-owl swoop** (A2: neutral, gentle, never alarming):
- **Model:** ≤ **360 tris**, ~2.2× the owlet. Back `#6a4a36` (`ART.PROPS.colors.ring`, bark brown: an owl of these woods); face and belly `FIXED.foxCream`. Wings are flat 5-vertex fans tagged by a vertex attribute, so a per-instance `aWing` 0–1 opens them. The parent shares the owlet's InstancedMesh.
- **Arc (1.2 s total)**, a cubic Bézier in world space relative to the owlet O:
  - P0 = O + (−3, 7, −6), the upper back away from the camera;
  - P1 = O + (−1, 1.2, −2);
  - P2 = O + (1.5, 0.6, −1);
  - P3 = O + (5, 8, −9).
  - Progress is `easeInOutSine`. It reaches the owlet at t = 0.5 s, where a 100 ms "pick" makes the owlet parent to the talons.
- **Wings:** a glide in (`aWing` 1), then **two slow flaps** (period 450 ms) on the climb out.
- **Lighting:** the parent is lit by the sky, with **no firelight rim** and no halo (it is not a gameplay actor). It is fogged like the B1 row.
- **Feathers:** 3 soft motes in the `glows` batch, `#efe6d8`, α 0.35, drifting down for 1.5 s.
- **Tone:** no shake, no red, no flash. Audio is a soft wingbeat (T1 audio). Copy is a neutral toast (copy.md).
- **Reduced motion:** no arc. The parent **fades in** at O + (0, 0.5, −0.3) with wings folded (α 0 → 1, 300 ms `--ease-out`). It holds for 300 ms, then the parent and owlet **fade out** together (400 ms `--ease-in`).

## 3. Rock clearing (A5)

**Granite slab.** It is built in `terrain.ts` as part of the ground strip (**0 draws**) and spans the refuge `[x0, x1]` in x and z −2.4 … +2.0.
- **Top:** 0.40 m above the ground, made of 3–5 tilted facets (±4°, hashed per refuge) so it isn't a table.
- **Colours:**
  - Top `#4a4844`. This is new: a granite darker than `ART.PROPS.colors.side`, chosen so every occupant clears 3:1 on it (fox 3.05, rabbit 5.57, owlet 7.38, deer 3.48).
  - Sides `ART.PROPS.colors.base #3a3834`.
  - A **0.12 m sunlit bevel lip** `ART.PROPS.colors.top #9a968c` along the top edges. It defines the shape against the ground (3.99:1 vs `#2a3c2c`), as the ash edge does for gaps.
- **Lichen:** ≤ 15% of the top, as hashed blotches 0.15–0.4 m in two tones, `ART.PROPS.colors.moss #4a5a3a` and `ART.TREE.fir.sunlit #9bb04a` at 60% (vertex colour). **None** within 0.6 m of the occupant spots, which protects the contrast.
- **Tufts:** 4–7 grass tufts in the facet cracks through the existing tuft instancing. They are hardy, so they scorch to `ART.TREE.pine.scorch0` at n > 0.6 and never burn.
- **Bank clearance:** no trees within 6 m (A5) and only boulder props, so the place reads as *open stone in a clearing*.

**Occupants crouched on top:** 4 slots at x = mid ± 0.45 and ± 1.3, z = −0.2 / +0.2 (alternating).
- **Rabbits** huddle (existing pose); the **deer lies down** (§1); **owlets** dismount onto the slab between the slots (they don't use capacity).
- **Landing:** a small grey dust ring in `rings`, `#9a968c`, α 0.5, 0.2 → 0.7 m over 400 ms.

**Refuge language stays kind-agnostic.** The cool light column, the danger ring with its backing, the fail sweep and the banked flare are reused unchanged. *Refuge* reads the same everywhere; the *kind* is told by the ground itself and by the HUD pill icon.

**Heat haze tied to exposure `e`** (`k = smoothstep(0.04, 0.22, e)`, eased τ 0.3 s like `refugeDanger`):
- **High:** the existing shimmer pass gets a slab-shaped mask (top + 1.5 m). Distortion is 0 → **2.5 px at 1×**, at 1.6 Hz of rising noise.
- **All tiers:** the top tints toward `FIXED.hotRing #ffb36b` by 0.22·k (the stone warms). Rising heat motes (2/s·k) use the `glows` batch, `FIXED.emberGlow`, α 0.25.
- **Reduced motion:** no shimmer and no motes; the tint only.

**States:**
- **Empty / idle:** column and ring as a stream; no extra marker. The bevel lip and the clearing do the inviting.
- **Banked (front passes `x1`):** the column flares (existing). Then the occupants **hop down the far side** (+x): rabbits in 2 hops, the deer in one 1.2 m step-down, with 120 ms stagger.
- **Capacity full** (`refugeFull` event):
  1. The ring shows **4 notches** (4 × 0.08 m `FIXED.coolRing` dashes at 12/3/6/9 o'clock), which fill as each slot is taken.
  2. When full, the ring does one 200 ms brightness pulse ×1.3 (`easeOutCubic`). No red: full is not failure.
  3. The overlay shows a one-time plate chip above the slab, 1.6 s, `--c-ink` on `--c-plate`, with the `check` glyph and copy key `refuge.full`.
  4. Followers 5–6 turn their heads toward the slab for 300 ms and keep following.

## 4. Burnt meadow (A6–A8)

**The qualify moment** (the frame `findMeadow` returns a def):
1. **Dashed outline:** a closed rectangle on the ash, x `[x0, x1]` × z −2.2 … +1.8.
   - **Dashes:** 0.60 m on, 0.40 m off, width **0.12 m**, `ART.GROUND.ashEdge #e6e0d6` α 0.85.
   - **Rendering:** dashes are quads in the existing ash-edge mesh path, with the dash pattern done in the shader. **0 draws.**
2. **Draw-on:** dashes reveal **from the span centre outward** along both long sides, then close the short sides.
   - The total is **600 ms**. Each dash goes α 0 → 0.85 and scale-x 0.4 → 1 over **160 ms** `easeOutCubic`; the stagger is 600 ms ÷ the dashes per half.
   - The outline then **breathes** once (α 0.85 → 1 → 0.85, 800 ms `easeInOutSine`) and stays static.
3. **Light column:** the existing cool column grows in over 600 ms (`easeOutCubic`), starting as the outline closes. It now reads *as a refuge*.
4. **Label:** the one-time copy key `refuge.meadow.qualify` ("Burnt ground. Safe for now") through `overlay.ts`.
   - **Placement:** anchored at the span centre, y + 2.2 m; clamped to 15–85% of the screen width and ≥ 72 px below the HUD top plates.
   - **Style:** the firebreak-label style (plate α 0.90, ring `#e6e0d6`, §G.3).
   - **Timing:** holds 2.8 s, then fades over 450 ms `--ease-in`.
   - **Collision:** if a firebreak label is up, the meadow label **replaces** it. One world label at a time; the meadow is the bigger news.

**Smoulder wisps** (match A8's 20 s decay; age `a`):
- **Wisps:** existing smoke pool, `ART.SMOKE2.wisp #8a837c`, one wisp per 2 m every 1.4 s; α 0.35·(1 − a/20); rise 0.6 m/s; size 0.3 → 1.0 m.
- **Glints:** `FIXED.smolder` sparks in the spark pool, ≤ 6 per meadow, gone by a = 8 s.
- **At a = 20 s** the wisps have stopped: the cooled ground *looks* safe at the moment it *is* safer.

**Commit:** after 0.3 s standing still (A7), the dashes **join into a solid line** (gaps close over 300 ms `easeInOutSine`) and the animals settle (rabbit huddle; the deer lies down).
- **Fail** (the wildfire hits a pocket): the line goes to `FIXED.dangerRing` (200 ms), then the existing fail sweep, then `FIXED.failedRing`.
- **Bank:** the animals walk off right across the ash, with 160 ms stagger.

**How it differs from M3's firebreak:**

| | Firebreak (M3) | Burnt meadow (M4) |
|---|---|---|
| Edge mark | Two **solid** edge lines across the gap ends | A **closed dashed** rectangle: an enclosure, a *place* |
| Meaning | "Fire stops here" | "Animals can stay here" |
| Refuge column | None | The cool column + ring (the refuge language) |
| Label | "Firebreak" | "Burnt ground. Safe for now" |
| Wisps | A few seconds (M3) | Fade over 20 s, tied to the exposure floor |

## 5. Wind warning and shift (A10)

**World anticipation during the 4 s warning.** It is uniform-only (0 draws, ≈0 ms). Let `w = easeInOutSine(t/4)`.

| Channel | Gust warning | Lull warning |
|---|---|---|
| Tree sway amplitude (§B.5) | ×(1 + 0.35w), sway freq ×1.15 | ×(1 − 0.5w) |
| Grass and tuft lean | +12°·w downwind | → 3° |
| Smoke shear (`SMOKE2.shear`) | ×(1 + 0.4w): columns **lean** | ×(1 − 0.8w): columns **stand up** |
| Leaf flecks | 10 (H) / 6 (M) / 0 (L) flecks over the warning, in the spark pool as flat quads. `ART.TREE.aspen.tip #6f9a4a` calm → `ART.TREE.pine.scorch0` at n > 0.6. They tumble downwind at 1.5·|wind| m/s | 4 flecks **falling** straight down at 0.4 m/s |

*Birds lifting* is M5.5 (ambient wildlife). Not in M4.

**Active phase** (sim ramp 1.5 s for a gust):
- **Gust:** sway ×1.7, flame lean +8°, smoke shear ×1.7, ember spawn ×1.3 (reduced-flash caps still apply), grass lean 18°.
- **Lull:** sway ×0.3, flame lean 0°, shear ×0.2 (smoke rises straight up, as the GDD describes), and grass lean 3°.
- **Settling:** everything eases back to base over 2 s `easeInOutSine`.

**HUD wind row** (`.hud-wind`, attributes `data-trend="gust|lull"` and `data-phase="warning|active"`). The text comes from copy.md.

```css
.hud-wind { border-radius: var(--r-pill); padding: 2px 6px; margin: -2px -6px;
  transition: color var(--dur-long) var(--ease-out), box-shadow var(--dur-long) var(--ease-out); }
.hud-wind[data-trend="gust"] { color: var(--c-heat-warn); }        /* 12.7:1 on plate */
.hud-wind[data-trend="lull"] { color: var(--c-cool); }             /* 10.8:1 on plate */
.hud-wind[data-trend] .hud-chevrons { color: currentColor; }
.hud-wind[data-phase="warning"] {
  box-shadow: inset 0 0 0 1.5px currentColor;
  animation: hud-wind-warn 1000ms var(--ease-in-out) 4;            /* exactly the 4 s warning */
}
.hud-wind[data-trend="gust"][data-phase="warning"] .hud-chevrons { animation-duration: 625ms; }
.hud-wind[data-trend="lull"] .hud-chevrons { animation-play-state: paused; }
@keyframes hud-wind-warn {
  0%, 100% { box-shadow: inset 0 0 0 1.5px currentColor; }
  50%      { box-shadow: inset 0 0 0 1.5px transparent; }
}
.app[data-reduced-motion="true"] .hud-wind,
.app[data-reduced-flash="true"] .hud-wind { animation: none; }     /* static 1.5px ring stays */
@media (max-width: 480px) { .hud-wind[data-trend] { display: inline-flex; } } /* never hide a warning */
```

- **Active:** steady colour, no ring.
- **Settled:** the attributes are removed, and colour returns to `--c-ink` over `--dur-long`.
- **Why colour is not the only cue:** the ring shape, the copy change and the chevron speed carry the meaning too.

## 6. Smoke visibility (A11)

**Fog vs `s`.** A forward **veil** is added in `materials.ts` alongside §C.4. It works in x, because "how far ahead you see" is horizontal.

```
dx      = worldPos.x − foxX
near    = mix(70, 14, s) ;  far = mix(140, 35, s)          // m ahead of the fox
veilF   = 0.85 · smoothstep(0.15, 1.0, s) · smoothstep(near, far, dx)
k_eff   = k(n) + 0.012 · s                                   // denser depth fog too
fogCol  = mix(ART.FOG.color(n), ART.SMOKE.top[1] #6a5452, 0.55 · s)
color   = mix(color, fogCol, max(fogF, veilF))
```

- **The curve:** at s = 1 the world is **fully veiled at 35 m ahead** and clear inside 14 m. At s < 0.15 nothing changes, so calm runs are untouched.
- **Smoothing:** `s` is eased τ 0.6 s in the renderer, on top of the sim's 1.5 s, and slew-limited under reduced flash (§H).

**What stays readable, and how:**

| Element | Mechanism | Check on `#6a5452` at s = 1 |
|---|---|---|
| Fox | Actor materials take only **25%** of `veilF` (they are always within 14 m anyway). The **halo** alpha becomes `max(haloAlpha(n), smoothstep(0.35, 0.6, s))`, so it's on in smoke even if the fire is far | Halo `#fff1dc` 6.3:1; line 2.6:1 inside the halo |
| Followers (rabbit, deer, carried owlet) | The same 25% cap and halo rule. Trailing deer more than 14 m back are behind the fox, which the veil doesn't cover | As fox |
| Refuge markers (light column, rings, notches, meadow dashes) | `fog: false`, renderOrder ≥ 26 (already after the scene). The column α floor is **0.55** when `s > 0.35` | Cool ring `#8fd3dc` 4.2:1; ash edge 5.3:1 |
| Owlet call arcs and parent | Arcs `fog: false`; the parent is fogged (decorative) | Sweep `#fff3d6` ≥ 6:1 |
| World labels and markers | DOM overlay, above the canvas | Plate rules (§G.3) |
| HUD | DOM; the "Rocks 140 m" pill is the guaranteed distance read | m3.6 plate rules |

## 7. HUD changes (A12: no new meters)

**Glyphs** go in `src/iconPaths.ts`: the 24-grid, 2-unit round stroke, `currentColor`, legible at **12 px**. These are draft paths; the engineer may nudge them by ≤ 1 unit.

```ts
deer:   { paths: ['M5 20v-7a2.5 2.5 0 0 1 2.5-2.5H14', 'M14 10.5 16 6', 'M16 6h3.5l-1.5 2.5', 'M15.5 5.5 14.5 3', 'M17.5 5.5 18.5 3', 'M9 13v7', 'M13 13v7', 'M5 13l-1.5-1'] },
owlet:  { paths: ['M12 5a6 6 0 0 1 6 6v3a6 6 0 0 1-12 0v-3a6 6 0 0 1 6-6z', 'M7.5 7 6 3.5', 'M16.5 7 18 3.5', 'M10 21v-1', 'M14 21v-1'],
          fills: ['M9.5 10.3a1.3 1.3 0 1 1 0 .01z', 'M14.5 10.3a1.3 1.3 0 1 1 0 .01z'] },
rock:   { paths: ['M3 19 7.5 11l3.5 3 3-5.5L21 19z'] },
meadow: { paths: ['M3 19h18', 'M6 19v-3', 'M10 19v-5', 'M14 19v-3.5', 'M18 19v-4.5', 'M10 9.5c0-1.5 1-2 1-3.5', 'M14 10c0-1.2.8-1.8.8-3'] },
```

**The Following row.** It changes from up to 6 identical rabbits to **grouped species**, in species-table order (rabbit, deer):
- **Each group:** glyph 16 px, then `×N` in `fs-13`, weight 600, `--c-ink-2`, 2 px gap; groups are 8 px apart. Example: [rabbit]×3 [deer]×1, then "Following 4".
- **Single animals:** a group with N = 1 drops the "×1".
- **Empty and full:** the empty state (one 40% rabbit) and the full-line underline (`data-count="6"`) are unchanged.
- **Narrow screens:** at ≤ 768 px the glyphs are 12 px; at ≤ 480 px the glyphs are hidden (existing rule) and the text stays.

**The carried-owlet badge** sits after the Following row's text:
- **Shape:** a 20 px circle, bg `--c-plate-solid`, 1.5 px ring `--c-ember` (10.4:1), with the owlet glyph at 14 px in `--c-ink`. With 2 owlets, a `×2` follows in `fs-12` `--c-ink-2`.
- **On pickup:** the `hud-pop` keyframe at `--dur-short` with `--ease-pop`.
- **On dismount:** fades out over `--dur-short`.
- **Visibility:** shown at every width, including ≤ 480 px, because it explains why the fox is slow.
- The sr text comes from copy.md.

**The kind-aware refuge pill** (`.hud-stream` → `.hud-refuge[data-kind]`):
- **Glyphs:** `droplet` (stream), `rock`, `meadow`.
- **Colour:** the icon colour is `--c-cool-ring` for every kind. Refuge colour means *refuge*; the shape tells the kind.
- **Label:** from copy (`refuge.<kind>.name`), e.g. "Rocks 140 m".
- **Meadow:** shows only once the meadow has qualified.
- **Kind change:** a cross-fade over `--dur-short`.

## 8. Tiers (m3.5 §F) and the Pixi fallback

| Feature | High | Medium | Low |
|---|---|---|---|
| Deer / owlet / parent meshes | Full + hull + halo | Same | Same geometry; halo only when `n > 0.5` or `s > 0.35` |
| Trample dust / flatten | 2 puffs + flatten | 1 puff + flatten | Flatten + tint only |
| Owlet call arcs | 2 arcs | 2 | 1 |
| Parent swoop | Arc + flaps + motes | Arc + flaps | Arc, wings fixed open |
| Rock haze | Shimmer mask + tint + motes | Tint + motes | Tint |
| Meadow wisps / glints | 1 per 2 m / 6 | 1 per 3 m / 4 | 1 per 4 m / 0 |
| Wind flecks / sway anticipation | 10 / full | 6 / no z-orbit | 0 / pine and fir only (§F.1) |
| Smoke veil | Full | Full | Full; it is a single mix and helps Low |

**Pixi fallback** (lookup tables, no inline kind branches):
- **Deer:** a `Graphics` side profile in the same palette (ellipse body, 4 line legs at 2 px, neck line, white rump dot), 2 px dark outline; a 2-frame leg swap at the trot cycle.
- **Owlet:** a cream circle with tufts.
- **Carried owlet:** a bump on the fox sprite's back.
- **Parent swoop:** a 1.2 s linear-alpha flyby of a dark-brown V.
- **Rock:** a polygon in the §3 colours with the bevel lip as a 2 px stroke.
- **Meadow:** dashed `#e6e0d6` lines drawn on in the same 600 ms.
- **Wind:** the parallax haze tint lean only.
- **Smoke:** `HAZE` front alpha += 0.45·s over x > fox + 14 m.
- **Markers:** from `iconPaths.ts`.

## 9. Accessibility

- **Contrast** (on the final framebuffer; extend the §G.3 probe to `deer`, `owlet`, `rock` and `meadowDash`, at the 6 scenes plus one "rock + smoke" scene):

| Pair | Ratio |
|---|---|
| Deer coat vs calm grass / fox band / smoke ground | 3.09 / 4.49 / 5.22 |
| Deer line vs ash | 8.6 |
| Fox / rabbit / owlet / deer on granite `#4a4844` | 3.05 / 5.57 / 7.38 / 3.48 |
| Bevel lip vs ground body | 3.99 |
| Meadow dash vs grass / smoke fog | 6.2 / 5.3 |
| HUD gust / lull / badge ring on plate | 12.7 / 10.8 / 10.4 |

- **Reduced motion:**
  - The swoop becomes a cross-fade (§2).
  - The owlet stops its call stretch; the arcs stay, slowed to 1500 ms. The marker lift is removed.
  - Deer leaps and bounds become single 300 ms translations.
  - No leaf flecks; sway anticipation follows §H (a static lean that changes over 4 s, not oscillation).
  - No meadow breathe; the draw-on becomes a 300 ms fade of the whole outline.
  - No rock shimmer; no HUD pulse.
- **Reduced flash:**
  - No HUD ring pulse; the full-capacity pulse is ×1.1.
  - Gust ember spawn ×1.0.
  - The veil and `s` are slew-limited at 0.25/s, so luminance swings stay within the §H 3 Hz / 25% rule.
  - Meadow glints off.
- **Never colour alone:** wind uses ring + copy + chevrons; the pill uses icon shape + label; refuge-full uses notches + chip.
- **Screen-reader announcements** (owlet calling, pickup, swoop, refuge full, meadow qualified, wind warning and shift) are owned by `pm-spec.md`/`copy.md`. The visual timing here is aligned with them, so announce on the same event.

## 10. Budgets

**Draw calls: +4 in total** (High; Medium and Low are the same).

| Addition | Δ |
|---|---|
| Deer body + legs (one InstancedMesh, legs as instances) | +1 |
| Deer hull: **outline and halo as two instances per deer** (per-instance width and colour attributes) | +1 |
| Owlet + parent body (shared InstancedMesh, `aWing`) | +1 |
| Owlet + parent hull (outline and halo instances; the parent uses none) | +1 |
| Rock slab (terrain strip), meadow dashes (ash-edge mesh), arcs, notches, dust, wisps, flecks (existing batches), veil and wind (uniforms) | 0 |

**Triangles per actor:**

| Actor | Body | Hull |
|---|---|---|
| Deer | ≤ 620 | ≤ 480 |
| Owlet | ≤ 180 | ≤ 140 |
| Parent owl | ≤ 360 | — |

- **Worst case on screen:** 2 deer + 2 carried owlets + 1 calling owlet + 1 parent ≈ **3.6 k tris**.
- **Particles:** ≤ 40 extra live (inside existing pool caps).
- **Frame cost:** ≤ 0.3 ms CPU on High; the p95 ≤ 20 ms gate (architecture §8) holds.
