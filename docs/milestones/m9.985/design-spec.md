# M9.985 design spec: legs, gaits and poses

[← M9.985](README.md) · Art director's spec (designer role). It is the motion and anatomy brief the game engineer builds WP-2 to WP-4 against ([architecture](architecture.md) §2, §5), and the yardstick for the owner's side-by-side (WP-7). It covers the rabbit's new legs, the deer's hip closure (P13), the owls' face plate (P12), the gaits, every follower state as a pose, the parent owl's climb-out beat (P17), the review method and readability.

**Read before writing:** the ROADMAP row, this milestone's README, architecture and decisions, POLISH_ROADMAP P12–P19, asset contract §3–§8, the builders `species/{rabbit,deer,owlet,fox,foxSkeleton,gait,owlMotion,deerFrame}.ts`, the follower states (`actors/followerStates.ts`, `actors/followers.ts`), the motion and pose tables (`config/look/actors/{rabbit,deer,owlet,shared,motion,stage}.ts`), the sim's species table (`sim/species.ts`) and the studio (`studio-api/{states,stage,settings}.ts`, `studio/src/copy.ts`).

**Units.** Each builder works in its own units, and this spec uses them so the numbers drop straight into the code:

| Unit | Animal | Drawn size, desktop 1280×720, calm framing, DPR 1 |
| --- | --- | --- |
| **ru** (rabbit units) | rabbit | 1 ru ≈ 2.85 m drawn ≈ **87 px** (1.5 × the fox unit) |
| **fu** (fox units) | deer, parent owl, fox | 1 fu ≈ 1.9 m drawn ≈ **58 px** (the fox is 0.79 fu ≈ 46 px tall) |
| **ou** (owlet units) | owlet | 1 ou ≈ 1.3 fu ≈ **75 px** (render ×1.3, M96-10) |

Pixel figures are derived from `ACTOR_SCALE` 1.9 and the measured 46 px fox, so they are approximate. WP-7 confirms them on a screenshot. The phone (844×390, `ACTOR_SCALE_SMALL` 2.2, 32 m calm width) draws the fox at about 45 CSS px, so the CSS px figures hold on the phone too; its screen is about 2.5× smaller physically.

**L** is a body length: the rabbit's is 0.38 ru (`FOLLOWER_MOTION_3D.rabbit.look.length`), the deer's 0.9 fu.

**Gait clock.** A gait cycle **u** runs from 0 to 1. The rabbit's bound cycle is one bound, at 2 × `followerHz` (the hoppers' existing rule: about 4.3 Hz at the fox's 8.5 m/s run). The deer's cycle is one full stride at `followerHz` (about 2.9 Hz at 8.5 m/s). All timings below are fractions of u unless given in seconds. **Every number here is a registry tunable** (roadmap row; S1 tunes them). Where I give a range, the first value is the default and the range is the tunable's `.meta.ts` range.

---

## 0. What the owner saw, and what this spec fixes

| Owner's find (studio, 2026-12-29) | Cause | Fix in this spec |
| --- | --- | --- |
| *"rabbit has fewer legs than it should"* (P14) | Two flat hind-foot pads; the fore paws were left inside the chest in M4.5 | §1.1: forelegs (upper and paw), haunch, shank, hock and long foot, one piece per bone |
| *"deer leg has a gap"* (P13) | Each leg top is a flat disc at a hip point 0.05 fu inside the belly, on the body's curved outer edge; as the leg swings, its outer top corner shows below the flank | §1.2: a shoulder and a thigh cap on each upper-leg bone, buried in the torso, painted with the torso's own colour bands |
| *"what's this thing on the owl's face?"*, *"same snout problem"* (P12) | `part()` scales before it rotates, so the disc is 0.08 deep and 0.052 tall: a slab that reads as a big beak side-on | §1.3: a shallow face plate 0.026 deep, round, dark-rimmed and sized from the eyes, on the owlet and the parent owl |
| *"when the owlet is sitting on the fox's back, there shouldn't be this gap right?"* (P15) | The seat follows the fox's whole-body frame, not its bending spine | §3.4: seats ride `socket_back` |
| Fidelity audit M1, *"leg swing only; no spine flex, no head stabilisation, foot slide"* | Sine leg swing, no IK, rigid body | §2: IK gaits with planted feet, spine flex, head steadying |

**Keep:**
- The faceted low-poly look: lofts, `ico(0)`/`ico(1)` and 5–7-sided tapered cylinders, flat-shaded facets, and colour painted per vertex by normal or height.
- Every colour token.
- The rabbit's agouti coat, ears and scut.
- The deer's coat bands, white throat and rump, and dark hooves.
- The owlet's three-band down, big black eyes with catchlights, and splayed ear tufts.
- The M96-10 readability tunes: the owlet at ×1.3, the eye size, and the tuft splay.
- The existing timings that already read well: the owlet's look-around and call, and the cheer and huddle beats. They are now driven through bones, not changed.

---

## 1. Anatomy

### 1.0 Rules for every rigid-skinned body (decision 3)

1. **One piece per bone, weight 1.** A piece's pivot is its bone's head; nothing is weighted to two bones.
2. **Every joint is buried.** At a joint, the child piece's top starts at least **0.25 × its own top width** inside the parent piece, and stays inside across the joint's whole range (the ranges are in each table below). Seen from any orbit angle, **no background pixel shows between a child and its parent**, at zoom 0.35 in the studio. This is P13's done-when, applied to every animal.
3. **Colour is continuous across a joint.** A cap or overlap piece is painted with the parent's own painter, evaluated in **bind-pose body coordinates** (for example `torsoPaint` by height, `coat` by normal), so no colour step appears where one piece enters another.
4. **Facets stay large.** Segments: legs 5 sides, caps and haunches `ico(0)` or `ico(1)`, no piece above 7 radial segments. A new piece must not look smoother than the body it joins.
5. **The far side is the near side mirrored** (contract: `_l` is the animal's left). The game camera sees the animal's right side when it runs +x. Both sides are built; neither is simplified.
6. **Spine split.** The torso is cut into a front piece (on `body`) and a rear piece (on `hind`) at its narrowest ring, so the cut hides in the waist. The pieces overlap by at least 0.06 L. At the cut, the rear piece's ring is 3% smaller than the front piece's, so the rear tucks inside the front when the spine flexes or extends.

### 1.1 The rabbit (P14)

**Bone map.** The quadruped skeleton has two bones per leg (contract §5), but a rabbit's hind leg has three visible segments. The **haunch (the thigh mass) rides on `hind`**. `hind_upper` is the **shank**, pivoting at the knee inside the haunch. `hind_lower` is the **long foot**, pivoting at the hock.

At this scale a rabbit's thigh swing is hidden inside the haunch's silhouette; the shank and foot are what you see move. This map gives the hock a real joint and keeps the two-bone IK. An authored M16 rabbit binds the same way: its `hind_upper` head sits at the knee.

Forelimb: `fore_upper` is the upper arm and forearm as one tapered piece, pivoting at the shoulder inside the chest. `fore_lower` is the paw, pivoting at the wrist.

| Piece | Bone | Pivot (x, y, ±z) ru | Size | Ratio to L | Shape | Colour (existing tokens) |
| --- | --- | --- | --- | --- | --- | --- |
| Front torso (body loft rings x ≥ −0.07) | `body` | — | today's rings | — | today's loft | `coat` (back → flank → belly) |
| Rear torso (rings x ≤ −0.005) | `hind` | (−0.03, 0.13, 0) | today's rings, the joining ring 3% smaller | — | today's loft | `coat` |
| **Haunch** ×2 | `hind` | centre (−0.085, 0.09, ±0.07) | radii 0.075 × 0.065 × 0.03 | 0.20 L long | `ico(1)`, flattened in z | `coat`, so the flank's agouti runs onto it |
| Head (loft, eyes, nose) | `head` | (0.075, 0.205, 0) | today's | — | today's | `headCoat`, eye, ring, nose |
| Ears ×2 | `ear_r`, `ear_l` | today's anchors | today's | — | today's | flank, earIn, rim |
| Scut | `tail_0` (`tail_1` carries no piece) | (−0.155, 0.15, 0) | today's | — | today's | `scut` |
| **Foreleg** ×2 | `fore_upper_*` | shoulder (0.045, 0.12, ±0.03) | length 0.10; width (x) 0.026 at the top → 0.018 at the wrist; depth (z) 0.022 → 0.016 | 0.26 L | 5-sided tapered cylinder, top buried 0.03 in the chest | `flank` on the outer face, grading to `cream` on the front and inner faces below half length (a pale-fronted cottontail leg) |
| **Fore paw** ×2 | `fore_lower_*` | wrist (0, −0.10 along the leg) | 0.035 long × 0.014 tall × 0.02 wide | 0.09 L | `ico(0)`, toe forward | `foot` |
| **Shank** ×2 | `hind_upper_*` | knee (−0.07, 0.07, ±0.058), inside the haunch | length 0.085; width 0.034 at the knee → 0.022 at the hock; depth 0.024 | 0.22 L | 5-sided tapered cylinder; a hock knob (`ico(0)`, r 0.016) set 0.008 behind the line at the bottom, the visible "heel" | `coat`, with the knob in `foot` |
| **Long foot** ×2 | `hind_lower_*` | hock | **0.11 long**; 0.024 tall at the heel → 0.014 at the toes; 0.028 wide | **0.29 L** (a real cottontail is about 0.24 L; this is 20% long, for the read) | `ico(0)` stretched in x, heel at the pivot | `foot` |

**Rest pose (sitting cottontail; the M4.5 A7 read is kept):**
- Both long feet lie flat (sole within 10° of the ground), heel at y 0.015, toes at about x −0.025.
- The hock points straight back and shows as a small knob behind the haunch.
- The shank runs from inside the haunch down and back to the hock at about 40° from horizontal.
- The forelegs stand nearly vertical (5–10° forward of plumb), paws flat at x 0.06–0.09, toes forward.
- Seen side-on from the game camera, the near foreleg sits about 0.01 ahead of the far one, so both show.
- Overall height and silhouette above the legs are unchanged: top 0.30 ru, ears to 0.43 ru.

**Joint ranges** (bone-local, + swings forward / nose up; the burial rule must hold across them):

| Joint | Range |
| --- | --- |
| Shoulder (`fore_upper`) | −35° (back) to +65° (reach) |
| Wrist (`fore_lower`) | −95° (paw folded back) to +20° |
| Knee (`hind_upper`) | −70° (shank back, push-off) to +75° (forward, gathered) |
| Hock (`hind_lower`) | from flat-folded (the rest, about 40° hock angle) to fully open (about 170°, foot in line with the shank at push-off) |
| Spine (`hind` relative to `body`) | −10° (extended, back hollow) to +20° (flexed, back rounded) |

**Readability:** the narrowest visible leg width is 0.018 ru, about 1.6 px at 1×. That is the floor; do not go thinner. The foot reads at about 9.5 × 2 px, the foreleg about 9 × 2 px.

### 1.2 The deer: hip closure (P13)

The deer keeps its leg lengths (`UPPER` 0.24, `CANNON` 0.27), its pivots (`FORE_Y` 0.56, `HIND_Y` 0.535, x ±0.22) and its look.

**Bone map:**

| Bone | Pieces |
| --- | --- |
| `body` | Torso front (rings x ≥ −0.14) |
| `hind` | Torso rear (rings x ≤ −0.06) and the tail cone |
| `head` | Neck, throat patch, skull, muzzle, nose and eyes (pivot `NECK_BASE`) |
| `ear_*` | Ears |
| `fore_upper_*` / `hind_upper_*` | Forearm / gaskin, plus a cap |
| `*_lower_*` | Cannon and hoof |

The torso is cut at the tucked waist (ring x −0.10).

**The fix:** each upper leg gains a muscle cap that starts high inside the torso. The cap rotates with the leg, so its top edge never comes out of the body.

| Cap | Bone | Centre (rel. to pivot) fu | Radii (x, y, z) fu | Shape | Paint |
| --- | --- | --- | --- | --- | --- |
| Shoulder (fore) | `fore_upper_*` | (0, +0.03, 0) | 0.07, 0.10, 0.035 | `ico(1)` | `torsoPaint` at bind-pose body coordinates (the coat band at that height), then `coatPaint` below the belly line, so the cap carries the flank colour down onto the forearm |
| Thigh / ham (hind) | `hind_upper_*` | (−0.01, +0.04, 0) | 0.09, 0.12, 0.04 | `ico(1)` | the same, and the white rump patch's falloff (`torsoPaint`'s x < −0.28 term) must carry onto the cap without a step |

- **Pull the leg pivots in to z ±0.06** (from 0.075), so a cap's outer face sits 0–0.01 outside the torso surface: a slight shoulder and ham bulge, not a shelf.
- **Range the burial rule must hold across:** fore −40° to +45° and hind −45° to +40° (walk, trot, airborne keys, jump), plus the lying fold (`fold` −0.25 fore, `fold2` 1.25 hind). At every angle the cap's top stays at least 0.03 fu inside the torso.
- **Check angles:** P13 was seen side-on, so the gap test is at yaw 0, pitch 0 and pitch −5 (looking slightly up at the belly), in the swing extremes of the trot.

**Hooves and joints read the same as today:**
- The fore knee (carpus) bends only backward (hoof goes back); it never hyperextends more than 5° forward.
- The hind hock always points back. Its rest gaskin slope is 25° (`hockDeg`), and it never inverts.
- The hoof box stays flat to the ground in stance (§2.4).

### 1.3 The owls' face plate (P12)

**One `head()`, two owls:** the owlet at head scale `s` 1.3 and the parent owl at 0.85. The plate replaces the dome slab.

| Property | Target | Today (the bug) |
| --- | --- | --- |
| Depth (forward, +x) | **0.026·s** (≈0.034 ou on the owlet) | 0.08·s |
| Height | **2·discR[0]·s** | 0.052·s |
| Width | **2·discR[1]·s** | 0.18·s |
| Shape | A round-cornered oval, flat to very slightly domed, never cupped outward | A slab |
| Front face position | 0.074–0.078·s from the neck pivot, **behind** the eyes (pupils at 0.082·s) and the beak tip (0.083·s + cone) | Proud of the beak |

**Size the plate from the eyes, not from the old numbers.** The M96-10 tune (`discR` 0.08, 0.09) was set while the axes were swapped. On the correct axes it would make a plate 0.16·s tall on a 0.12·s-tall head. The new defaults:
- `discR` [0] (height radius) **0.05**, range 0.035–0.06.
- `discR` [1] (width radius) **0.075**, range 0.06–0.085.

The plate is then **about 0.83 of the head's height and 0.90 of its width**: an owl's face fills the front of its head. Check in the studio and keep these rules whatever the sliders say:
- A pale ring of at least 0.15 × the pupil radius shows around each eye's outer side.
- The dark rim is a band 15–20% of the plate's radius, **all the way round**. Today's `discPaint` ramps by y only; make it radial in the plate's own frame.
- The plate never crosses the crown's outline seen side-on (its top is at least 0.006·s under the crown).

**Colours:**
- Plate: `OWLET_LOOK.disc` #e2d6c2, still the lightest mass on the bird.
- Rim: `OWLET_COLORS_3D.rim` #2e221a.
- Eyes, catchlights and beak: as today.

**How it must read** (studio zoom 0.5, both owls, calm and fire):

| View | Owlet | Parent owl |
| --- | --- | --- |
| Side-on (yaw 0) | A thin pale crescent at the front of the head, **at most 2.5 px deep at 1×**. The beak tip is the head's forward-most point. No snout, no slab | The same at its smaller scale: no forward block under the brow |
| Three-quarter (yaw ±30, ±45) | A pale oval facing forward, the dark rim visible on the far edge, both eyes inside it | The same |
| Face-on | A round pale face, dark ring, two black eyes, the beak in the centre, tufts above. Reads "owl" at 16 px (the owlet's head at 1×) | The same |
| From above (pitch 35) | The plate's top edge is a thin arc under the crown, not a shelf | The same |

**P18:**
- The beak hinge is centred (z 0), which is correct for a symmetric beak. Read `BEAK_HINGE[2]` and keep its value at 0, or delete it and record that it's gone; either is fine visually.
- The lower mandible opens **25° down** on a call (`setZ` −25), hinged at the mouth corner, so the open beak shows a dark wedge about 2 px tall at 1×.

---

## 2. Gaits

### 2.0 Shared rules

- **Two-bone IK with planted feet**, leg lengths read from the bones (decision 4). A foot in stance is pinned to its ground point.
- **Planted means** that over 60 drawn frames at the run speed, a stance foot slips **≤ 0.03 m drawn along the ground** (≤ 1 px at 1×), and its sole stays **within 0.02 m drawn of the ground**: no float, and no sink beyond the sole. This is the "set distance" of the exit test.
- **Touchdown is the foot arriving, not a stomp.** In the last 10% of swing the foot is descending and slowing; at contact it has no horizontal speed relative to the ground.
- **Liftoff peels.** Heel or hoof heel first, toes last.
- **Body height comes from the legs** (the IK solves it). The rabbit's old whole-body bounce (`hop`) and squash are replaced by the bound's own centre-of-mass path. Squash stays at most 3% on the rabbit's hind touchdown and is off for the deer.
- **Reduced motion:** gaits still play (they are locomotion, not decoration). Head steadying stays on; the cheer and fear flourishes are cut as today.
- **Speed bands blend over 0.5 m/s**, with 0.3 m/s hysteresis so an animal near a threshold doesn't flicker between gaits.

### 2.1 Rabbit: rest, hop and bound

Real rabbits (European rabbit, cottontail) have three gaits:
- **Sitting and stepping:** the forepaws step singly, and the hind feet shuffle together.
- **The slow hop:** the forepaws land one after the other and the hind feet swing up together, landing **beside or just behind** the forepaws.
- **The fast half-bound:** the hind legs push together into a long flight, the forepaws land one after the other, the back rounds as the hind feet swing forward **past** the forepaws, and the hind feet land together **ahead** of the forepaw prints.

The ears and the white scut trail the motion.

| Band | Speed (m/s, ground, drawn) | Gait |
| --- | --- | --- |
| Still | < 0.2 | Rest pose (§1.1); ear twitch idle as today |
| Hop | 0.2 – **2.0** (`rabbitGait.boundV`, range 1.2–3.5) | Slow hop |
| Bound | > 2.0 | Half-bound, its key timings scaled from "slow" at 2.0 m/s to "fast" at 10 m/s and held above |

2.0 m/s sits at a Froude number of about 0.7 on the drawn hind leg (about 0.57 m), where small mammals leave the hop. In play the followers mostly run at the fox's 8.5 m/s, so **the bound is what players see**; the hop shows when joining, slowing and in the studio.

#### 2.1a The bound, key poses

u = 0 is hind liftoff. "Fwd" means ahead of the pivot. Fore-1 is the trailing forepaw; fore-2 is the lead.

| u (slow → fast) | Phase | Spine (hind vs body) | Body pitch | Forelegs | Hind legs | Ears / head / scut |
| --- | --- | --- | --- | --- | --- | --- |
| **0** | **Push-off**: hind toes the last contact | −6° (extended) | +15° nose up | Swinging forward, wrists flexing back to open | Hock fully open (≈ 170°), foot up on the toes (heel 65–80° off the ground), shank 35–45° back of vertical | Ears pressed back (lag, see below); head counter-pitched; scut up +15° |
| 0 → 0.32 (slow) / 0 → 0.38 (fast) | **Extended flight** (the long stretch) | −8° | +15° → −8° | Reach forward and down, 50–60° fwd of vertical at the peak, paws pointing at the ground ahead | Trail back, soles turned up 20–40°, hock open | Ears trail flattest here |
| **0.32 / 0.38** | **Fore-1 touchdown** | 0° | −10° nose down | Fore-1 lands 30–40° fwd, paw flat; fore-2 still reaching | Swinging forward, hocks folding | — |
| **+0.10 cycle, and never less than 0.035 s** | **Fore-2 touchdown** (the visible one-then-the-other) | +4° | −8° | Both down, fore-1 now near vertical | Folding forward under the belly | Ears swing **forward 6–10°** (follow-through), then back |
| to 0.55 / 0.62 | **Fore stance**: the body vaults over the forepaws | rising to +14° | −6° → 0° | Rotate back past vertical; fore-1 lifts first, fore-2 0.10 later (same order as landing), paws flick back (wrist −60°) | Swing forward past the forepaws (fast) or to just behind them (slow) | Head level |
| 0.62 → 0.78 (fast only; **absent when slow**, where the hinds land as fore-2 lifts) | **Gathered flight**: brief, the back at its roundest | **+18°** | 0° | Folded under the chest, wrists folded 80–95° | Feet forward under the chest, soles down | Scut tucked |
| **0.62 (slow) / 0.78 (fast)** | **Hind touchdown**, both feet within 0.02 cycle of each other | +16° | +3° | Off the ground, swinging forward | Long feet land **flat** (rabbits land on the whole foot), **ahead of the forepaw prints by 0.03–0.08 ru when fast, beside to 0.03 ru behind when slow** | 3% squash at most |
| → 1.0 | **Hind stance and push**: the spine unrolls | +16° → −6° | +3° → +15° | Reaching forward for the next stretch | Foot flat to 60% of stance, then the heel rises and the hock opens to push-off | — |

**Duty** (fraction of the cycle a foot is down):

| Leg | Slow (2.0 m/s) | Fast (≥ 10 m/s) |
| --- | --- | --- |
| Hind | 0.38 | 0.22 |
| Each fore | 0.23 | 0.17 |

**Body path:**
- The highest point is mid extended flight: **0.10–0.14 ru above stance height when fast**, about 9–12 px (today's `hop` 0.12), and 0.05 ru when slow.
- The lowest point is hind touchdown: 0.02 ru below stance.

**Ears** follow the head through a spring lag of **70 ms** (critically damped, range 40–120 ms). They lie back by `runLayBackDeg` 38° (range 25–60°) at full bound, and the far ear trails 6° more than the near (today's 8°/14° rest split, kept). They must never pass through the back: the clamp is 75° from upright.

#### 2.1b The hop (slow)

- Cycle at the same clock (2 × `followerHz`), so a 1 m/s hop is about 3.2 Hz.
- The **forepaws step one after the other** (offset 0.15 cycle) and stay down for about 0.45 of the cycle. The hind feet hop forward **together**, landing beside or 0.03 ru behind the forepaws.
- Flight is short (0.10 cycle). The body rises 0.03–0.05 ru.
- The spine humps +10° as the hind feet land, then flattens to 0°.
- The ears stay up near rest with a ±4° bob; the head is steady to ±4°.
- In the hop the scut stays down.

### 2.2 Deer: walk and trot

**Walk — lateral sequence**, the walk of every ungulate: each hind foot is followed by the fore foot **on the same side**, a quarter cycle apart. Footfall order: **LH → LF → RH → RF**. Support alternates between three legs and two. A walking deer **direct-registers**: the hind hoof lands in, or within a hoof's length of, the print the same-side fore hoof just left.

**Trot — diagonal pairs:** LF with RH, then RF with LH, half a cycle apart, the pair's hooves landing within 0.03 cycle of each other (one frame at 60 fps). There is a moment of suspension between pairs once duty is below 0.5.

| Band | Speed (m/s, drawn) | Gait |
| --- | --- | --- |
| Stand | < 0.2 | Square stance: each hoof under its pivot ±0.02 fu, head up, ear flicks as today |
| Walk | 0.2 – **2.0** (`deerGait.trotV`, range 1.4–3.0) | Lateral-sequence walk |
| Trot | > 2.0 | Diagonal trot, from a working trot at 2.0 m/s to an extended trot (long suspension) at ≥ 10 m/s |

2.0 m/s is about Froude 0.4 on the drawn fore leg (1.06 m), where ungulates switch from walk to trot. The deer follows at the fox's 8.5 m/s run, so **the trot is what players see**; it must look like a long, floating, extended trot, not a scurry.

**Footfall table, walk** (u = 0 at LH touchdown; duty 0.65 at 0.5 m/s → 0.58 at 2.0 m/s):

| Leg | Touchdown u | Liftoff u (duty 0.65) |
| --- | --- | --- |
| LH | 0.00 | 0.65 |
| LF | 0.25 | 0.90 |
| RH | 0.50 | 0.15 |
| RF | 0.75 | 0.40 |

Key poses to check, at u = 0, 0.25, 0.5 and 0.75: three hooves down and one in swing. For example at u = 0, LH has just landed reaching forward; RH is in late stance, behind; RF is vertical in mid-stance; LF is early in swing, its knee folding and hoof lifting behind.

**Footfall table, trot** (u = 0 at the LF + RH touchdown; duty 0.45 at 2.0 m/s → **0.25** at ≥ 10 m/s):

| Pair | Touchdown u | Liftoff u (at duty 0.45 / 0.25) |
| --- | --- | --- |
| LF + RH | 0.00 | 0.45 / 0.25 |
| RF + LH | 0.50 | 0.95 / 0.75 |

**Leg shape through the stride:**

| | Walk | Trot |
| --- | --- | --- |
| Stance sweep, centred 0–0.03 fu ahead of the pivot | ±16–22° | ±20–28° |
| Fore knee (carpus) peak flex in swing, folding the cannon back | 50–70° | 80–100° |
| Hind hock extra flex in swing (over the 25° rest) | 25–40° | 40–60° |
| Hoof clearance at mid-swing | 0.06–0.08 fu | 0.10–0.14 fu |
| Swing path | Hoof lifts behind, travels forward low, reaches ahead, lands flat | Same, higher, with the fore cannon nearly horizontal at the top of the fold |
| Hoof in stance | Box flat to the ground ±8°, heel-first liftoff | Same |
| Body (withers) vertical bob | ±0.008 fu, 2× per stride | ±0.012 (working) to ±0.02 fu (extended), lowest at each pair's mid-stance, 2× per stride |
| Body pitch | ±1.5° | ±2° |
| Spine (`hind` vs `body`) | ±2° | ±3° (a deer's back is stiff; never more) |

**Head and neck:**
- **Walk:** the head bobs. Neck pitch nods **down 5°** (range 2–8°) through the first half of each fore leg's stance, lowest at mid-stance, and rises before the next fore touchdown: two nods per stride, in step with the fore feet. This is the deer's equivalent of a horse's walking nod, and it must be visible in the studio side-on at ¼×.
- **Trot:** the head is steady (§2.3). The neck counter-moves the withers' bob, so the muzzle travels almost level.

**Above the extended trot:** a real deer would gallop or bound at the fox's top speeds. A gallop is out of this milestone's scope (the row names the walk and the trot). The extended trot at duty 0.25 keeps every hoof planted at 12 m/s: the stance sweep is about 0.88 m drawn on a 1.06 m leg, about ±28°. **When airborne** (jumps), today's airborne bound keys (`air.deer`) take over unchanged, now through the IK legs.

### 2.3 Head steadying

Animals stabilise the head against the body's pitch and bob; owls do it most strongly. The head bone counter-rotates the body's world pitch (and yaw where noted) by a gain. Past a clamp, it goes with the body (a soft clamp, smoothstep over the last 5°).

| Animal and gait | Gain (pitch) | Head world pitch must stay within | Clamp | Notes |
| --- | --- | --- | --- | --- |
| Rabbit, bound | 0.6 | ±8° (the body swings ±15°) | 25° | Vertical bob is not cancelled: the head rides the arc |
| Rabbit, hop | 0.6 | ±4° | 25° | |
| Deer, walk | 0.5 on top of the nod | skull ±4° besides the 5° nod | 15° | The nod is intended (§2.2) |
| Deer, trot | **0.85** | **±2°**, and the muzzle's vertical bob ≤ 40% of the withers' | 15° | The steady head is the trot's signature |
| Owlet, every state but the call and look-around | **0.9** (pitch and roll), yaw holds the gaze ±5° while the body turns up to 60° | **±3°** | pitch 30°, yaw 90° | Today's `RIDE_STEADY.head` 0.9, now everywhere, not only on the fox |
| Fox | Not touched (decision 4, parity) | — | — | |

### 2.4 Readable timing

- **Every key pose holds at least 2 frames at 60 fps.** Where a phase is shorter (the fore-1 to fore-2 offset at top speed), its minimum duration in seconds wins (0.035 s).
- At 30 fps (phone Low) a fast bound is about 7 frames per cycle. The stretch and the gather must still alternate visibly; check it in the phone shot (§5).

---

## 3. Every state as a pose

The sim's states map to these poses (`actors/followers.ts`; the studio's state in brackets). Times are from the state's start.

| Sim state | Pose here | Studio state |
| --- | --- | --- |
| `idle` | Waiting, then **joining** as it turns `following` | — (game only) |
| `following`, `committed` | **Following** (the gaits) | Run, Jump |
| following in a stream | **Wading** | Wade |
| `sheltered` | **Huddling** (owlet: **perching**) | Huddle |
| `scattered`, `fled` | **Fear** | Fear |
| `banked` | **Cheer** | Cheer |
| `escaping` | Swimming off (today's arithmetic, on the new legs) | Climb out |
| `carried` | **Riding** (owlet only) | Run / Jump / Wade with the owlet on the fox |
| `fetched` | **Picked up** (owlet), **swoop** (parent) | Picked up, Swoop |

**Carried, for the rabbit and deer:** the sim never carries them (`SPECIES.rabbit.carried` and `deer.carried` are false), so there is no pose to build, and the reviewer should not look for one. If a later milestone carries them, that milestone specs it.

### 3.1 Rabbit

| Pose | What it looks like | Numbers |
| --- | --- | --- |
| **Waiting** (idle) | The sitting rest pose, half-turned to the camera (yaw −0.5 rad as today). Ears up; the occasional twitch (today's 2–4 s rhythm); nose and head make a small sniff, pitching up 3° for 0.2 s, every 3–5 s | — |
| **Joining** (first 0.6 s of following) | **Alert** (0–0.15 s): head up 10°, ears straight up and forward 5°, body rises 0.015 ru on straightening forelegs. **Turn** to the run (0.15–0.4 s, yaw eased). **First hop from the sit** (0.4 s on): hind push from the folded rest, the first cycle a hop, blending into the bound by its second cycle | Alert 0.15 s, turn 0.25 s |
| **Following** | §2.1 | — |
| **Jump** (airborne) | Take-off: the push-off pose. Apex: forelegs folded under the chest, hind legs trailing, back straight. Landing: forelegs reach (fore-1 then fore-2), then the hind feet come through. Body pitch keys `air.rabbit.pitch` [+17°, +3°, −14°] kept | Ears lie back to `earBack` −0.35 rad in the air |
| **Wading** (swims: rabbit height < 1.6 × water depth) | Body half under (today's rule). **Dog-paddle:** the forelegs alternate in small forward circles at 2 × `followerHz` (±25° shoulder, wrist flicking back on the stroke), breaking the surface on the reach. Hind legs push together underwater, unseen. Head held up 15° above level, nose clear by at least 0.02 ru. Ears up, laid back 20° | Paddle ±25°; head +15° |
| **Huddling** (sheltered) | **The loaf:** legs tucked (forepaws under the chest, invisible or 0.01 ru showing; hind feet flat under the haunch). Body lowered 15% of its height, back rounded (spine +8°). Ears laid flat along the back, 60–70° back from upright. A breathing swell of 1.5% at 0.6 Hz. One ear lifts to 20° and drops back every 4–7 s | Today's huddle timings kept |
| **Fear** (scattered) | **Startle crouch** (0–0.15 s): body drops 25% of its height, legs folded tight, **ears flat** against the back (75° back), head down 10°, scut down. Then **flight:** the fast bound at its top values, ears flat and scut **up 30°**, showing the white, away from the camera into the forest (today's path, shrink and fade). The crouch is a named pose, **`crouch`**: held still, it is the M15 "frozen crouch" (ASSET_ROADMAP A2) | Crouch 0.15 s; ears 75° |
| **Cheer** (banked) | Two **binkies** in today's 0.64 s (2 × 0.32 s, height `cheerHop` 0.35): a vertical hop where, at the apex, the hind quarters **twist 20° in yaw** against the front (spine yaw on `hind`) and the head flicks 10° the other way, then both untwist for a four-foot landing. Ears up. It is the rabbit's real gesture of joy and reads at gameplay size as a kink in the body | Twist 20°, head 10° |
| **Swimming off** (escaping) | The wading pose, swimming away along the stream; today's path and shrink | — |

### 3.2 Deer

| Pose | What it looks like | Numbers |
| --- | --- | --- |
| **Waiting** | Square stance, head high (neck +0.4 × `ear` as today), ear flicks on their 2.6/3.5 s rhythm. Every 4–8 s the head turns 20° toward the camera for 1 s | — |
| **Joining** (first 0.8 s) | **Alert** (0–0.2 s): head up a further 8°, both ears forward. **Turn** (0.2–0.5 s). **First step with a fore leg** (the side away from the turn), then the walk, blending into the trot by the second stride if the speed asks | Alert 0.2 s |
| **Following** | §2.2 | — |
| **Jump** | Today's airborne keys (`air.deer`) through the IK legs: fores fold tight at the apex (cannons up under the forearm), hinds trail and then reach for the landing | Kept |
| **Wading** (wades: deer height ≥ 1.6 × water depth) | Hooves on the stream bed; the water line falls about at the knee and hock (water 0.55 m drawn vs the knee at about 0.61 m). **High-stepping:** each fore cannon folds to at least 90° and the hoof clears the surface on every swing (peak hoof height ≥ the water line + 0.04 fu), so the leg rises out and plunges back. The trot or walk by speed (the 0.45× water speed is about 3.8 m/s, a working trot), cadence slowed by the speed as today. Head 5° lower, looking at the water; ears forward | Fold ≥ 90°; clearance +0.04 fu |
| **Huddling** (sheltered) | **Lying down, sternal:** forelegs folded under the chest (cannons tucked back, today's `fold` −0.25 / −2.5), hinds folded forward and to the near side (`fold2` 1.25 / −2.6), body lowered `foldDrop` 0.36. Neck up but 15° lower than standing, ears turned out to the sides, slow chewing nod ±2° at 0.8 Hz. **No leg crosses through the torso**; the folded cannons show as a dark line under the belly | Today's fold values |
| **Fear** (scattered) | **Startle** (0–0.2 s): head jerks up 15°, ears forward, a freeze. Then **flight:** the deer **flags**, its tail swinging **up 70–80° on `tail_0`** to flash the white underside and rump, a whitetail's alarm and readable at 70 px. It bounds away using the airborne bound keys in a loop at today's `hopRate`, hinds pushing together and fores landing together | Tail up 75°; startle 0.2 s |
| **Cheer** (banked) | A small **prance:** the forelegs lift together (forehand rising 10° in pitch) and land, with a head toss up 15° and back, twice in today's cheer time | Rise 10°, toss 15° |
| **Swimming off** | The wading pose, walking off along the stream; today's path and shrink | — |

### 3.3 Owlet (bird skeleton)

**Bone map:**

| Bone | Pieces |
| --- | --- |
| `body` | Egg body |
| `head` | Head ball, face plate, eyes, catchlights, upper beak, tufts |
| `wing_upper_*` | Wing stubs |
| `wing_lower_*` | Nothing on the owlet (a chick has no hand to show) |
| `leg_*` | A short feathered leg ("trousers", 0.03 ou, the `buff` down) and the grey taloned toes, so the feet can bend and grip |
| `tail` | A small down tuft, 0.03 ou, in `crown`, so the bone has something visible in a fall or a flap |

**The lower mandible needs a joint, and the bird skeleton (contract §6) has no jaw bone.** My recommendation is an **optional `beak_lower` bone, child of `head`, added to contract §6**. A model without it keeps its beak shut, and the procedural owlet has it. The alternative, the mandible as a separate unskinned child of the head bone, costs a draw per owlet. This is a contract decision; see the owner questions.

| Pose | What it looks like | Numbers |
| --- | --- | --- |
| **Waiting / calling** (idle) | Upright, head half-turned to the camera (today). **Look-around:** every 2.5–5 s the head turns 40–70°, 250 ms in, 500 ms hold, 250 ms back (`lookYaw`, kept), the body still. **Call:** today's `callPose` timing (0.15 s wind-up stretch, 0.22 s call, 0.4 s settle). The body stretches up 6–12% (scale on `body`), the head pitches up 24°, and the **beak opens 25°**. The head-steadying gain is off during the call and the look | Kept |
| **Following** (run) | A **waddle-run:** the legs alternate (±25° from the hip, the feet lifting 0.03 ou) at `followerHz`. The body bobs twice per cycle (today's `hop` 0.02) and rocks ±6° in roll (visible from the front). The **stubs are held out 12° for balance** and, above 4 m/s, flutter ±10° at 2 × cadence. Head steady ±3° | — |
| **Jump** | At take-off the stubs spread 45° up, then two fast beats (±30°, 0.12 s each) up to the apex. Legs tucked at the apex, reaching at landing. Pitch keys `air.owlet` kept | — |
| **Wading** (swims) | Body half under. The stubs paddle alternately ±20° at `followerHz`, tips breaking the surface. Head high and steady, face toward the camera's side | — |
| **Perching** (sheltered) | Sits low: legs folded so the body drops 15%, down **puffed** (body x and z scale 1.05), stubs tucked tight. The face is half-turned to the camera; look-arounds at half rate; no calls | Drop 15%, puff 1.05 |
| **Fear** (scattered) | Crouch 0.12 s (body drops 20%, tufts flatten 20° back, head pulled in 0.01 ou). Then flutter-hops away: the stubs beat ±35° at 8 Hz, legs kicking | — |
| **Cheer** (banked) | Stubs raised 40° and flapped twice (0.16 s each) with a hop; a short call with the beak open (one 0.22 s call) | — |
| **Picked up** (fetched) | From the pickup at 0.5 s: legs dangle 20° forward, the stubs half-open (25°) and flutter ±15° at 6 Hz, head up 15° toward the parent. Today's pick and shrink | — |
| **Riding** (carried) | §3.4 | — |

### 3.4 Riding on the fox (P15)

- **Seat:** each seat is placed by the fox's **`socket_back`** (on its `body` bone, `[0, 0.12, 0]`) times a fixed offset. The offset is re-expressed relative to the socket, so in the fox's rest pose each owlet stands **exactly where it does today** (within 0.005 fu): front seat x 0.06, y 0.555, yaw −42°; back seat x −0.11, y 0.55, scale ×0.92, yaw −55°.
- **Contact:** over 60 drawn frames of each fox pose (run, jump, land, wade), each owlet's two feet stay **within 0.015 fu of the fox's back surface** under them: no gap above it (≤ 0.9 px at 1×) and no sinking below the fur by more than 0.005 fu. This is the exit test's set distance.
- **Body:**
  - The owlet stands upright on bent legs, the **legs absorbing 70%** of the socket's vertical bob (`RIDE_STEADY.bob`) by flexing at the leg bones, feet pinned.
  - The body cancels 55% of the fox's pitch (`steady.body`) and leans 6° into the run.
  - The **head is steady to ±3°** (gain 0.9).
  - Look-arounds continue toward the camera at half rate.
- **Jump and landing:** on take-off the stubs open 20° for balance and the legs extend 10%; on landing the legs flex to absorb the dip. The feet never leave the seat.

### 3.5 The parent owl's swoop and climb-out beat (P17)

The parent stays on the batch path (decision 5); only the wing angle function changes. The swoop ends at **1.2 s** (`OWLET.SWOOP_S`, a sim rule, so it is not moved). Today the climb beat would start at 1.21 s and never plays.

**Default timeline** (it keeps every saved value: `PICK_S` 0.5, `holdS` 0.15, `BEAT_S` 0.28, glide 5°, climb mean 8° and amplitude 22°):

| Time (s) | Phase | Wing angle (flap, + up) |
| --- | --- | --- |
| 0 – 0.35 | Glide in | +5° dihedral |
| 0.35 – 0.65 | Spread hold either side of the pickup (eased over `HOLD_EASE_S` 0.1) | 5° → 0° → 0° |
| 0.65 – 0.93 | **Power beat** (one full 0.28 s stroke, ±50°, sin envelope as today) | 0° → +50° → −50° → back to the top |
| **0.93 – 1.20** | **Climb-out beat**, phase-continuous with the power beat | Amplitude eases 50° → 22° and the mean 0° → 8° over its first 0.10 s; one stroke of 0.28 s (ending 0.01 s after the swoop, under the fade) |

- **Continuity:** the climb stroke starts at the same angle and the same angular velocity the power beat ends on (both at the top of the upstroke). No frame-to-frame jump over 8° at 60 fps anywhere in the swoop.
- What changes from today: the pickup has **one** power beat, not two, and the second beat becomes the climb-out. A real owl lifting prey uses one or two deep beats and then settles into a climbing rhythm.
- The alternative (two power beats, then the climb) only fits by lengthening `SWOOP_S`, which moves a sim value and its pins. It is out of scope unless the owner asks.

---

## 4. Readability at gameplay scale

Desktop High at 1280×720 is primary (D21). The phone at Low (844×390) is secondary. Sizes are CSS px at 1×, calm framing.

| Read | Desktop High must | Phone Low must |
| --- | --- | --- |
| Rabbit (about 26 px tall, 33 px long; 48 px stretched in the bound) | Four legs countable in the game capture stepped frame by frame. In the bound, the **stretch is at least 1.35× the gather's length** (about 48 vs 35 px), so stretch and gather alternate visibly at 1× full speed. Forepaws landing one then the other is visible at ¼× | Stretch and gather alternate at 1×; at least 2 legs separable in the stretch frame |
| Rabbit legs | ≥ 1.6 px wide everywhere; the long foot about 9.5 × 2 px; feet lighter than the grass (`foot` #a48c70 against the meadow greens) | ≥ 1.5 px |
| Deer (about 70 px tall) | Four legs separable side-on in the walk (the near and far legs offset, never one double-thick leg for more than 2 frames). The trot's diagonal pairs read as an "X" then a "V" of legs. Cannons ≥ 2.3 px; hooves read dark | Legs read as moving pairs; no flicker |
| Deer joint | No body-coloured "shelf" or background slit at a hip in any frame (§1.2) | Same |
| Owlet (about 24 px tall, head 16 px) | **The face reads as an owl's:** a pale oval with two black eyes from side-on, three-quarter and front. No beak-like slab. The open beak is visible as a dark wedge on a call | The pale face and two dark eyes read; the eyes ≥ 3 px |
| Rider | No visible daylight between an owlet's feet and the fox's back at 2× in any frame | Same at 1× |
| Fire light | Leg silhouettes hold against the fire's orange (the actor contour keeps working: `OUTLINE` rabbit 0.01–0.028); the deer's flag (white tail) and the rabbit's scut stay the brightest small marks on their animals | Same |
| Smoke and fog | Gait still readable at 20 m in calm fog; in smoke, the silhouette and its rhythm are enough (legs may merge) | — |

**Low may keep the rigid batch path** (decision 6). If it does, the batch must still draw the **new geometry**: the rabbit's four legs swung as rigid limbs, the deer's caps and the owls' face plate. P12–P14 are visible defects on every tier. Only the IK planting and spine flex may be missing on Low.

---

## 5. The owner's side-by-side (WP-7)

**Setup:**
- The **branch** and **`main`** run side by side on localhost: two studio windows and two game windows, each pair tiled left (main) and right (branch).
- The studio pairs are matched on animal, state, light, tier, time, speed and orbit.
- Desktop High at 1280×720 per pane (DPR 1 and 2); phone 844×390 at Low.
- The game shots come from a recorded 60 fps capture so frames can be stepped.

**Studio orbit presets** (yaw as the studio reads it: 0 is side-on, the default is −30):

| Preset | Yaw / pitch / zoom | What it is for |
| --- | --- | --- |
| **G**, game angle | 0 / **8** / 0.5 | What the game shows, close up: gaits, footfall, head bob |
| **S**, belly line | 0 / −5 / 0.4 | Leg-to-body gaps (P13), feet on the ground |
| **Q**, three-quarter | −30 and +30 / 10 / 0.5 | Volume, the far legs, the owl's face at an angle |
| **F**, face | the yaw that faces the animal / 5 / 0.35 | The owl's face plate (P12); the rabbit's forelegs |
| **R**, rear three-quarter | ±150 / 15 / 0.5 | The haunch and ham closure, the scut and tail flag |
| **T**, top | 0 / 35 / 0.6 | The plate's top edge; the owlet on the fox's back (P15) |

Speeds: 1×, then ¼× to see phases, then ⅒× and frame step (`,` and `.`) to count footfalls. Lights: calm and fire (rain and night spot-checked).

**The checklist the owner and the art director run** (each a yes or no; main on the left shows the old behaviour):

| # | Animal and state | Preset, speed | Pass when |
| --- | --- | --- | --- |
| 1 | Rabbit, Run | G, 1× | It **bounds like a rabbit**: a long stretch, the forepaws landing, the back rounding, the hind feet coming through. Not a body bouncing on pads |
| 2 | Rabbit, Run | G, ¼× then frame step | The **forepaws land one after the other** (at least 2 frames apart). The **hind feet push together** and land together, **ahead of** the forepaw prints |
| 3 | Rabbit, rest | F and Q | **Four legs:** two forelegs and two hind legs, each with a haunch, a hock knob and a long flat foot |
| 4 | Rabbit, Run | G, ¼× | The ears trail back and swing forward a little on each landing; the head stays nearly level |
| 5 | Rabbit, Fear | G, 1× | A low, still, ears-flat crouch, then a bolt with the white scut up |
| 6 | Rabbit, Huddle / Cheer / Wade | G, 1× | A loaf with ears flat; two twisting binkies; paddling forelegs with the head up |
| 7 | Deer, Run (trot at 8.5 m/s) | G, ⅒× and step | **Diagonal pairs** land together. Between pairs, a moment with no hoof down. **The head is steady** while the withers bob |
| 8 | Deer, walk (a studio Walk state at 1.5 m/s, which WP-3 adds for the review; in game, a deer joining or slowing) | G, ¼× | **LH → LF → RH → RF**, and the head **nods** twice per stride. The hind hoof lands near the same-side fore print |
| 9 | Deer, any | S and R, step through a whole cycle and the lying fold | **No gap** between any leg and the body; no colour step at a shoulder or ham |
| 10 | Deer, Wade / Fear / Huddle / Cheer | G, 1× | High-stepping out of the water; the startle then the **white tail flag**; lying with legs folded; a small prance |
| 11 | Every animal, Run | G, step 60 frames | Planted feet do not slide or float (QA measures; the owner looks for skating) |
| 12 | Owlet, idle | F, Q and G | **An owl's face** from every angle; side-on, a thin pale crescent and no snout; the beak opens on the call |
| 13 | Parent owl, Swoop | Q and F; the swoop at ¼× | The same face fix; **one power beat at the pickup, then a lighter climbing beat before it fades**, with no snap in the wings |
| 14 | Fox with owlet, Run / Jump / Wade | G and T, step | The owlet's feet **stay on the fox's shoulders** in every frame; its head holds still |
| 15 | Owlet, Run / Fear / Huddle / Cheer / Picked up | G, 1× | Waddle with stubs out; flutter away; puffed perch; flap-and-call; dangling, fluttering pickup |
| 16 | In game, desktop High 1280×720 at 1× and 2× | following at speed, calm and fire | The rabbit's stretch and gather, the deer's trot and the owlet's face read at play size; nothing looks worse than main at 1× |
| 17 | In game, phone 844×390 Low | the same moments | Gaits read as rhythm; owl faces read; nothing flickers or breaks (if Low keeps the batch, the new legs and face are still there) |

The rabbit, deer, owlet and parent owl parity phases are re-pinned only after the owner says yes to rows 1–17 (decision 7).

---

## 6. Thresholds QA measures

| Exit-test check | Threshold |
| --- | --- |
| Feet planted (every follower, 60 frames, run) | Slip ≤ 0.03 m drawn per stance; sole within 0.02 m drawn of the ground |
| Leg-body gap | 0 background px between any child piece and its parent, at every joint, across each joint's range (§1.0 rule 2, §1.1, §1.2), studio zoom 0.35 |
| Rider contact (60 frames each of run, jump, land, wade) | Feet within 0.015 fu above the back, ≤ 0.005 fu below |
| Owlet head steady | Head world pitch and roll within ±3° while the body bobs (call and look-around excluded) |
| Deer trot head | Head pitch within ±2°; muzzle bob ≤ 40% of the withers' |
| Rabbit fore landing | Fore-2 lands ≥ 0.10 cycle and ≥ 0.035 s after fore-1 |
| Trot pairs | Pair touchdowns within 0.03 cycle |
| Walk order | LH, LF, RH, RF, a quarter cycle apart (±0.03) |
| Swoop wings | No frame-to-frame change over 8° at 60 fps; the climb beat starts before 1.2 s |
| Face plate | Depth 0.026·s ±10%; the beak tip forward of the plate in the side view |

---

## 7. Don'ts

- **Don't** smooth-skin, bevel or subdivide; that is M16's job. The faceted, flat-shaded look stays.
- **Don't** add or retune colours. Every colour is an existing token (§1).
- **Don't** let a foot slide to hide a solver limit. Lower the stride or the swing (`strideMax`) and report it.
- **Don't** pass a leg through the body, an ear through the back, or a folded deer leg through the torso.
- **Don't** add a gallop for the deer, a flight cycle for the owlet, or a carried pose for the rabbit and deer (out of scope, §2.2 and §3).
- **Don't** change sim values (`SWOOP_S`, speeds, depths) to make a pose fit.
- **Don't** move the fox: its parity holds, or it keeps its own code (decision 4).
- **Don't** tune `discR` back to 0.08/0.09 on the new axes; size the plate from the eyes (§1.3).

---

## Owner questions (defaults taken; the owner can overrule at WP-7)

1. **The rabbit's hind leg map:** the haunch on `hind`, the shank on `hind_upper`, the long foot on `hind_lower` (§1.1). The alternative adds a third hind bone to the contract. The default keeps the contract and the two-bone IK.
2. **The owlet's beak joint:** an optional `beak_lower` bone in contract §6 (default), or an unskinned mandible (an extra draw per owlet).
3. **P17:** one power beat, then the climb-out (default, keeps every saved timing and the sim). Two power beats would need `SWOOP_S` lengthened, which moves a sim pin.
4. **The deer at speed:** an extended trot up to the fox's top speed (default). A gallop or bound would be a later milestone.
5. **The rabbit's foot at 0.29 L,** 20% longer than life for the read; the owner may prefer 0.24 L.
6. **New flourishes:** the deer's white tail flag in fear and the rabbit's binky in cheer. Both are real behaviours, and both can be removed with one tunable if the owner finds them too much.
7. **Low on the batch path** still shows the new legs and the face plate (§4). The alternative, the old bodies on Low, would leave P12–P14 visible on phones.
