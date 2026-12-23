# Actor fidelity spec: one standard for every animal

**Owner:** Design (art direction). **Status:** proposed, 2026-12-20.
**Applies to:** the fox, rabbit, deer, owlet (on the ground and carried) and parent owl, in the Three.js renderer. The Pixi fallback keeps its 2 px line (see §9).
**Inputs:** GAME_DESIGN north star ("High fidelity is the product"), §4.1b, §4.3, D8 (grounded stylized); m3.5 design spec §G and decisions 6/19/25; m3.6 decision 11; m4 design spec §1–§2, §6; `actors.ts`, `species/*`, `materials.ts` (`actorLambert`, `outlineMaterial`, `haloMaterial`), `view3d.ts` (`haloAlpha`, `outlineK`), `scripts/m37-shots.mjs` (contrast probe).

> *"The whole design of this app needs to be high fidelity. That is the sole USP of this app, since the game itself is simple."* (owner)

## 0. Scope: what lands in M4 and what lands in M4.5

The owner has put a **M4.5 Fidelity pass** before M17. This spec is split so M4 can ship its own new animals without placeholders, and M4.5 brings the whole cast up to one standard.

| Tag | Meaning |
|---|---|
| **[M4]** | Required before M4 ships. Only for M4's own new assets: the deer, the owlet (carried and calling), the parent owl. These parts still use today's line and halo, which M4.5 replaces. |
| **[M4.5]** | The shared standard: the halo is replaced (§2), and form, surface, faces and motion are applied to all five actors. |

**Owlet, in short.** The M4 minimum for the owlet is §5.4 parts **O1–O6**: the new carried seat and pose, the size, the facial disc and eyes, the calling idle and the head stabilisation. Its mottling, feather faceting, LOD and rim are **[M4.5]**.

**Why the owlet failed.** The M4 design spec §2 told the owlet to "read as a bump, not a rider". It capped the owlet at y 0.70 and hid its lower 35% inside the torso. `RIDE_SEATS` puts it at y 0.51, with the fox's back at about 0.56. So about **0.07 fox units** (≈ 4 px at 1×) shows above the back line, and it's the same beige as the fox's cream. **This spec reverses that rule:** the owlet rides *on top of* the fox, upright and facing forward, and is clearly visible.

---

## 1. Units, scale and pixel maths

- **Units:** sizes are **fox-local units** (u) unless they say m or px, as in the M4 design spec. The fox's torso centre is at y 0.42, and the actor scale `S` applies to every actor.
- **Pixels per unit:** at 1280×720 in calm (zoom 1.65×), the fox from paw to ear tip (≈ 0.84 u) is ≈ 46 px tall, so **1 u ≈ 55 px at 1×** and **≈ 110 device px at 2×**. In fire moods the camera pulls back, to about **38 px/u**. Use the pull-back value for any "must read" minimum.
- **Today's halo:** line 0.01–0.03 u plus halo 0.065 u is ≈ **5 px at 1× and 10 px at 2×** of cream ring around every actor. That's the sticker look (see `m4/screens/t1-deer-v2-3d.png` and `t2-rock-v2-fire-3d-zoom.png`).
- **Minimum readable feature:** 2 px at 1× in the pulled-back fire framing, which is **≥ 0.055 u**. Anything smaller is a 2× detail only: it may exist, but nothing may depend on it.

---

## 2. Readability without the sticker halo [M4.5]

Readability comes from **light and value**, the way a painter or a film DP would get it, not from a sticker border. There are five layers. Each switches on only when it's needed, and the cheapest correct one wins.

| # | Layer | Always on? | Job |
|---|---|---|---|
| R1 | Coat-tinted contour (thin, dark) | Yes | Separates the actor from bright and mid backgrounds, and defines the shape at 2× |
| R2 | Fire-side warm rim (Fresnel) | When the fire is near (n > 0) | Lights the edge facing the fire. Against a fire background it's the **light edge** that used to come from the halo |
| R3 | Sky-side cool rim (Fresnel) | Yes, by mood | Separates the top of the back from dark forest; adds volume |
| R4 | Contact shadow | Yes | Puts the actor on the ground; it's also the darkest value under the feet |
| R5 | Backlit edge and local backdrop (adaptive) | Only when the measured contrast would fail | The safety net that replaces the halo's guarantee |

### 2.1 R1: the contour

- **What it is:** an inverted hull, as today, but its width is set in **screen pixels**, not metres. It no longer grows with distance or zoom into a fat ring.
- **Vertex shader:** project `outlineNormal` to clip space and offset `gl_Position.xy` by `normalize(nClip.xy) · uPx · 2 / uViewport · gl_Position.w`. `uViewport` is the drawing-buffer size, so DPR is built in.

| | 1× (CSS px) | 2× (device px) | Fire mood n = 1 |
|---|---|---|---|
| Fox, deer, parent owl | 1.0 px | 2.0 px | 1.25 px / 2.5 px |
| Rabbit, owlet | 0.85 px | 1.75 px | 1.1 px / 2.25 px |

- **Colour, coat-tinted and never black:** `contour = coat · 0.22` (linear), clamped so that **luminance L ≤ 0.030**. The hull reads the same vertex colour as the body, so it uses `vertexColors`; an albedo-tinted line reads as the coat's own shadow, not as ink.
  - Resulting hexes (sRGB): fox `#3b1a0c`, fox legs and socks `#1c120d`, rabbit `#2e261d`, deer `#33231a`, owlet `#2f2720`, parent owl `#241a14`.
  - Where the coat is white (tail tip, chest, rump, facial disc), the clamp to L 0.030 still gives a warm dark grey. It never draws a white line.
- **Calm:** α 0.85, mixed over the background as a coloured line. It stays opaque in the depth sense; the softening is done by the colour mix, as in M3.6.
- **Fire:** α 1.0 from n ≥ 0.5.
- **Parts that get a contour:** only silhouette parts ≥ `minPart` (0.03 u), as in M3.6 decision 11. Eyes, nose, beak and markings never get one.
- **Removed:** the world-unit `ART.OUTLINE.fox/rabbit` width ramp, and the "ink vs soft" colour pair. Both are replaced by `ART.CONTOUR { px: [1.0, 1.25], pxSmall: [0.85, 1.1], k: 0.22, maxL: 0.03 }`.

### 2.2 R2 and R3: Fresnel rims (in `actorLambert`)

The current shader has one rim: the fire rim, hard-wired to `−normal.x` (the fire is assumed to be behind the fox on −x). The new shader has two rims, each with a light direction:

```glsl
float fres  = 1.0 - saturate(dot(N, V));
float warmK = pow(fres, uWarmPow) * saturate(dot(N, uFireDirV) * 0.7 + 0.3);   // faces the nearest fire light
float coolK = pow(fres, uCoolPow) * saturate(N.y * 0.7 + 0.3);                  // faces the sky
totalEmissiveRadiance += uWarmCol * warmK * uWarmI + uCoolCol * coolK * uCoolI;
```

- **`uFireDirV`:** the view-space direction to the hottest active fire-light slot (from `LightSlot`). When there's no slot, use (−1, 0.2, 0).
- **Per-mood values:**

| Mood | Warm colour | Warm power | Warm intensity | Cool colour | Cool power | Cool intensity |
|---|---|---|---|---|---|---|
| Calm, n < 0.15 | `#ffcf9a` (sun) | 3.0 | 0.18 | `#bcd6f2` | 3.0 | 0.30 |
| Fire approaching, n 0.3–0.6 | `#ffb36b` (`ART` rim) | 2.5 | 0.70 | `#b0c4dc` | 3.0 | 0.18 |
| Crown fire / escape, n ≥ 0.8 | `#ffa04d` | 2.0 | 1.25 | `#9fb2c8` | 3.5 | 0.08 |
| Smoke veil, s > 0.35 | `#ff9a5a` | 2.2 | 0.90 | `#c8b8a8` (smoke-lit) | 3.0 | 0.12 |
| Soaked (any mood) | unchanged × 0.6 | | | `#8fd3dc` (M2 soak) | 3.0 | 0.45 |

- **Blending:** interpolate by `n` and `s` with the same `smooth01` curves `grade.ts` uses, so the actor's light always matches the world grade.
- **Albedo lift (`uLift`):** keep it, capped at **0.25** (it reaches 0.5 today). The rims now do the separating, and a high lift flattens form.
- **Hue protection:** the rim colours are inside the LUT's protected range (m3.5 §E.3). Check `#ffa04d` doesn't shift by more than 6° of hue through the fire LUT.

### 2.3 R4: contact shadow

- **Shape:** one soft ellipse per actor, under the body centre, with a radial falloff `(1 − r²)²`. It's not a hard disc.
- **Size:** 1.15 × body length by 0.45 × body length. Peak α **0.55** in calm and **0.40** in fire, because firelight fills shadows. Use multiply blending, colour `#0b0806`.
- **Height:** when the actor is airborne (jump, hop or bound), scale the shadow by `1 / (1 + 1.5·h)` and its α by `1 / (1 + 3·h)` (h in u).
- **Tiers:** High keeps the shadow-map cast shadows (fox torso and rabbit body) **and** adds this contact shadow underneath. Medium and Low get this shadow only. It reuses the existing blob-shadow instanced mesh, so it costs **no extra draws**.

### 2.4 R5: adaptive backlit edge and backdrop, driven by the contrast sensor

These two only switch on when contrast would otherwise fail, so their strength is driven by a **runtime contrast sensor**.

**The sensor (`ContrastSensor`, new, renderer-side):**
- **Input:** a 128 × 72 downsample of the pre-grade HDR frame. On High and Medium, reuse the bloom's first mip; on Low, a 1-draw blit.
- **Readback:** `readRenderTargetPixelsAsync` every 4th frame, which has no stall. The cost is ≤ 37 KB per read.
- **Background luminance:** for each actor (the fox, each drawn follower, each carried owlet), project its screen bounding box. Compute `bgL` as the median luminance, after the Neutral tone map and the LUT approximation, of the cells in a ring 1–2 cells outside the box.
- **Body luminance:** `bodyL` is known per actor from its albedo × the current lighting. A CPU estimate is enough here, because the probe is the final gate.
- **Low-tier fallback:** with no readback, use `bgL ≈ fireBgL(n, s)`, the measured curve from §8.

**R5a, backlit edge:**
- **When:** `bgL ≥ 0.12`, which means a fire, a flame wall, pale ash or a bright sky is behind the actor.
- **Look:** add a third Fresnel term, `pow(fres, 4.0)`, which keeps it to ≈ 1 px on the silhouette.
- **Colour:** `#ffe2bf`, with its intensity ramping 0 → 1.6 over bgL 0.12 → 0.30.
- **Why it's different from the halo:** it's *inside* the silhouette, only on edges facing away from the camera, and warm. The animal looks backlit by the fire, which is physically what's happening. The halo was a uniform ring *outside* the animal.
- **Fade:** 250 ms ease-out. It must never pop.

**R5b, local backdrop:**
- **When:** contrast would still fail. Predict `max(contrast(bodyL, bgL), contrast(contourL, bgL), contrast(backlitL, bgL)) < 3.3`. The 0.3 margin is there because the probe measures the graded frame.
- **Look:** a soft dark radial sprite behind the actor, pushed 0.6 m back along the view ray, as the halo is today (`haloMaterial`'s push trick).
  - Colour `#0d0a08`; size 1.6 × the bounding-box diagonal; falloff `(1 − r²)^1.5`; α up to **0.40** and never more.
  - It's tone-mapped and fogged at 0.35, so it reads as local shade or smoke, not a cut-out.
- **Fade:** in over 300 ms and out over 600 ms (ease-out), with hysteresis: on below 3.3, off above 3.8.
- **Expected use:** the band where both a dark line and an orange body fail, mid-tone fire backgrounds with bg L 0.05–0.12 (m3.5 decision 19). It should be visible in **< 15%** of fire-scene frames, and **never in calm**.

### 2.5 How the probe measures it (`scripts/m45-actor-shots.mjs`, which extends m37)

- **Existing probe:** keep the body / outline / halo metric as a regression gate. The "outline" bucket, the darkest 10%, now sees the contour and the backdrop.
- **Retire:** the halo bucket and its cream pixel signature (`d[i] > 232 …`). It currently over-counts the fox's own white tail and chest (m3.5 decision 25 caveat).
- **New perimeter metric (the real gate):**
  1. Debug-only hook `window.__ember.actorMask(id)`: renders that actor alone with a flat white override material into a same-size target and returns the mask. Debug draws don't count toward the budget.
  2. Walk the mask boundary and take **64 evenly spaced samples**.
  3. At each sample, the **inner value** is the luminance percentile of the 0–3 px band inside the edge that is furthest from the background (P10 if the background is brighter, P90 if it's darker). The **outer value** is the median of the 4–10 px band outside the edge, ignoring pixels belonging to other actors.
  4. `edgeRatio = contrast(inner, outer)`.
- **Pass rule:** for every actor in every scene: **≥ 90% of samples ≥ 3.0:1**, **the median ≥ 3.5:1** and **no run of more than 6 consecutive samples under 2.0**. That last check stops a whole leg or ear vanishing.
- **Report format:** `edge:<actor>:<scene>:<dpr> p90 … median … minRun …`.

### 2.6 When the halo can be removed entirely

1. **Build behind a flag:** R1–R5 go in behind `?halo=0`. The halo stays the default until step 3.
2. **Run the matrix:** the §8 scene matrix × {High, Medium, Low} × {1×, 2×} × {halo on, halo off}.
3. **Delete the halo when all of these hold:**
   - With the halo off, every actor passes the §2.5 perimeter gate in every cell of the matrix, **on two consecutive runs**.
   - The legacy probe is ≥ 3:1 everywhere it was in M3.7 (no regression).
   - The art-direction review (docs/README.md fidelity gate) passes the close-ups.
   - Then delete `haloMaterial`, `ART.HALO`, `haloAlpha`, `smokeHaloAlpha`'s use in actors, and the halo instances in `SpeciesInstances`. That's −1 draw per species family and −2 for the fox.
4. **If any cell fails:** tune R2/R5 for that scene. Do **not** bring the halo back. The backdrop α cap may go to 0.5 for **that scene only**, with a decision log entry.

---

## 3. Shared standard: form, surface, faces, motion [M4.5 unless tagged]

### 3.1 Form
- **Build:** the silhouette is built from **anatomical masses**, not primitives on sticks. Each torso is a lofted ring mesh along a spine curve: 8–10 rings × 8–10 sides, with ribcage, waist and haunch radii. It replaces today's one `ico()` ellipsoid.
- **Legs:** two segments (upper and lower), with a visible joint: elbow and hock. Hind legs have a backward hock. Paws and hooves are separate small masses.
- **Joins:** a neck flows into the shoulders with no visible seam at 2×. No part may intersect another visibly; overlap is hidden inside.
- **Silhouette checkpoint (every actor):** at 1× in fire framing, filled black on white, a stranger can name the species. The per-animal checks are in §5.

### 3.2 Surface
- **Shading:** keep flat shading (D8, painterly facets). Colour comes from **continuous vertex-colour functions**, not the hard `ny < −0.4` thresholds used today (they give the "pasted-on" white patches).
- **Dorsal–ventral ramp:** `c = mix(ventral, dorsal, smoothstep(−0.35, 0.55, ny))`, then darken the dorsal stripe by 12% where `ny > 0.75`.
- **Fur and feather faceting:** per-vertex value jitter of ±4% (hash of the rest position), and a hue jitter of ±2° on coats only. The facet edge length on torsos is **0.04–0.06 u**: 2–3 px at 1× (reads as smooth), 4–6 px at 2× (reads as fur planes).
- **Markings:** they're vertex-colour regions with a **feathered edge** 0.02–0.03 u wide (lerp over 2–3 rings), never a hard step. They're listed per animal in §5.
- **Albedo values (sRGB, these fix the palette):** they're listed per animal. Keep `FIXED.fox #e07a3a` as the fox's mid-coat, so the fox's identity and every contrast row that uses it hold.

### 3.3 Faces (must read at gameplay zoom)
- **Eye:** a dark almond, ≥ **0.05 u** long (fox and deer), plus a **catchlight**.
  - The catchlight is a 0.012–0.016 u quad, **unlit** and **fog-free**, colour `#fff8ec` at α 0.9, placed upper-front (toward the camera and the key light).
  - At 1× it reads as a glint, about 1 px. At 2× it reads as a highlight.
- **Nose, muzzle and beak:** a separate dark mass with its own value step of ≥ 3:1 against the surrounding coat.
- **Face read test:** at 1× fire framing, the direction the face points and where the eye is must be obvious in a 32 × 32 px crop. At 2×, the eye and its catchlight are visible.

### 3.4 Motion
- **Shared rules:**
  - Every appendage (tail segments, ears, head, owlet tufts) is a **critically damped spring** (`springStep`), driven by the parent bone's acceleration. That gives overlap and follow-through for free.
  - No part stops dead. Every gait has a body bob, a pitch and a slight roll (±2°).
  - Footfalls plant, with no foot sliding: the foot's world x holds still during stance, within ±0.01 u.
- **Reduced motion:** every secondary amplitude × 0.4; idle variety rate × 0.5; tail and ear springs kept, but at half amplitude. The gait itself stays, because it carries gameplay readability.

### 3.5 Triangle budget and LODs (High-tier totals ≤ 6,000 body triangles)

**Worst on-screen cast:** fox + line of 6 (e.g. 2 deer + 4 rabbits) + 2 carried owlets + 1 calling owlet + 1 parent owl.

| Actor | LOD0 (High, < 18 m from camera) | LOD1 (Medium, or > 18 m, or picture-in-picture inset) | LOD2 (Low) | Worst-case count × LOD0 |
|---|---|---|---|---|
| Fox | 1,200 | 700 | 420 | 1 × 1,200 |
| Deer (body + 4 legs + neck + head) | 900 | 520 | 300 | 2 × 900 |
| Rabbit | 380 | 220 | 140 | 4 × 380 |
| Owlet | 240 | 150 | 90 | 3 × 240 |
| Parent owl | 640 | 380 | 220 | 1 × 640 |
| **Total** | | | | **5,880** |

- **Contour hulls:** these re-draw the same geometry in a second pass, about **70%** of the parts. That's about 4k extra rasterised triangles, which is negligible, and it isn't counted in the 6k.
- **Draw calls:** don't add any. Species stay instanced (`SpeciesInstances`). The fox's ~13 part meshes should be **merged into 3 skinned groups** (body, legs, tail) with a small bone palette. That saves ~10 draws, which pays for M4.5's world items.
- **LOD switch:** by camera distance, with 1.5 m of hysteresis, and a 150 ms cross-fade via a dithered alpha (the `alphaHash` style). No pop.

---

## 4. Lighting contract
- **Lights:** actors keep the sun, the hemisphere light and the fire lights. Fog is 0.35 of the scene's, and the veil 0.25 (unchanged).
- **Value target on screen:** the darkest dorsal value ≥ L 0.035, so the back never crushes into the contour. The brightest ventral value is ≤ L 0.72 in calm, so the white parts don't bloom; this needs a check with High bloom on.
- **Bloom:** the actor's rim emission must stay under the bloom threshold. Clamp emissive luminance ≤ 0.85 pre-tone-map. **No glowing animals.**

---

## 5. Per-animal specifications

### 5.1 Fox (red fox, *Vulpes vulpes*) [M4.5]

**Proportions** (height at the shoulder **0.50 u**):

| Part | Spec |
|---|---|
| Torso | Lofted, 0.62 u from chest to haunch. Deep chest (r 0.15), a tucked waist (r 0.10), haunch r 0.13. The back line is level, dipping 0.01 at the waist |
| Neck | 0.14 u, leaning 35° forward. Its ruff (cream) is wider than the head |
| Head | A wedge 0.24 u long: skull 0.13 wide, tapering to a fine muzzle 0.04. The stop (brow) is visible as a 10° break |
| Ears | 0.13 tall, 0.08 wide at the base. Black backs, cream inner fur. Set high and close |
| Legs | Front: 0.30 long, straight, with a carpal pad. Hind: a femur and a backward hock at 0.12 u high. The legs are thin, 0.035 u |
| Tail (brush) | 0.42 u long, **thickest at 40% of its length** (r 0.075), 10 segments (6 today). The white tip is 18% of the length |

**Silhouette checkpoints:** pointed ears, a fine muzzle, a long low body, a big brush tail held just below the back line while running.

**Surface** (vertex colours):
- Dorsal `#c4602a`, mid-coat `#e07a3a`, flank highlight `#ec8a48`.
- Ventral and chest: cream `#f3e6d2`, feathered up the throat to the jaw line. The cheek blaze reaches to under the eye.
- **Socks:** black `#20140e` from the paw up to 55% of the leg, feathered over 0.04 u. **Ear backs:** `#20140e`. **Tail tip:** `#f6efe4`. **Dark tail line:** a `#9c4a22` dorsal stripe on the tail's first half.

**Face:**
- Eye: almond, 0.055 × 0.03 u, amber `#c98a2a` with a 0.02 u black pupil slit and a catchlight.
- Black nose, 0.03 u. A dark lip line along the muzzle (`#3a2418`).
- A white muzzle and cheeks, so the face reads at 1× as "white mask, dark eye, black nose tip".

**Motion:**
- **Run (rotary gallop):** cycle = `1 / gaitHz` (unchanged speed coupling). Footfalls are LH 0, RH 0.10, LF 0.45, RF 0.55. One suspension phase at 0.70–0.95, with all four legs gathered.
  - The spine flexes ±6° (gathered ↔ extended). The body bobs 0.025 u, with the low point at the hind push.
  - Head stabilisation: the head pitch counters the body pitch by 70%, so the eyes travel level. **This is the single biggest "real animal" cue.**
- **Tail:** a 10-bone spring chain, 35 ms of lag per bone, damping 0.85. When the fox is running, the tail is level and streaming, curving up 8° at the tip. Braking flicks the tail forward 15° with follow-through. On jump take-off, it lifts 20° and trails.
- **Ears:**
  - A spring on head acceleration, ±6°.
  - **Fire-near:** both ears rotate back 25° when n > 0.6.
  - **Calm idle:** an independent ear flick every 3–7 s.
- **Idle (after 1.5 s still):**
  - Breathing: a 0.6% chest scale at 0.3 Hz.
  - A look-back toward the fire every 4–8 s: the head yaws 35° over 400 ms, holds 600 ms, returns over 500 ms.
  - A sit after 6 s: hindquarters down over 500 ms, front legs straight, tail curled around the paws.

### 5.2 Rabbit (European rabbit / cottontail) [M4.5]

**Proportions** (body length 0.38 u, sitting height 0.30 u):
- **Body:** a lofted pear, heavier at the haunch (r 0.13) than the chest (r 0.09).
- **Head:** round, 0.12 u, with a short blunt muzzle.
- **Ears:** 0.17 u long and 0.05 wide, with a visible thickness (two-sided, 0.012 u). The tips are rounded, not cones.
- **Hind feet:** long, 0.14 u, visible flat on the ground when sitting.

**Silhouette checkpoints:** long upright ears, a rounded back, the hind foot flat on the ground, a white scut.

**Surface:**
- Dorsal stripe `#9a8268` agouti, ticked with ±6% value jitter. Flank `#b49c80`, ventral `#efe6d8`.
- **Scut (tail):** a top that matches the coat, a bright `#fbf6ee` underside, raised when it flees.
- **Ear rims:** `#3a2e24` along the edge (0.01 u); inner ear `#e7b7a8` at 60%.
- **Note:** today's rabbit is `#d8c8b0`, a beige that sits close to the owlet and the deer. The agouti coat gives it its own value and stops it reading as a beige blob.
- **Contrast check:** flank `#b49c80` (L ≈ 0.35) vs calm ground `#3e5636` (L 0.08) is **3.1:1 by body alone**. The darker dorsal stripe (L 0.23, 2.2:1) is only on top, where the cool rim (R3) lifts it. Don't go darker than the flank value without re-running §2.5.

**Face:** a big dark eye, 0.04 u (rabbit eyes are large and set on the side), with a 1 px catchlight and a cream eye ring `#e8dccb` 0.008 u. A pink-grey nose `#b48a84` with a 0.6 Hz twitch when idle.

**Motion:**
- **Hop (half-bound):** keep today's cycle, but squash only 6% (it's larger today, which reads as rubber). It takes off from the hind feet, which extend fully. The front feet land first, then the hind feet land ahead of them (that's the rabbit's signature).
  - The ears are springs and trail 12° on take-off. The scut flashes up on every hop when the rabbit is fleeing or scared.
- **Idle:** a nose twitch; an ear swivel every 2–5 s; a quick sit-up on the haunches (500 ms) to scan every 6–10 s.
- **Flinch:** ears flat, body squashed −10%, both over 120 ms.
- **Huddle:** a loaf pose, ears folded flat along the back.

### 5.3 Deer (white-tailed doe / yearling) [M4: items D1–D4; the rest is M4.5]

The v2 deer (`t1-deer-v2-3d.png`) fixed the "oval on sticks", but it still reads as a cut-out. **The M4 minimum is D1–D4.**

- **D1 [M4]: proportions.** Shoulder height 0.80 u. The torso is lofted, with a deep chest (r 0.17), a visible shoulder hump and a haunch higher than the withers by 0.02. The neck is thick at its base (0.08), thinning to 0.045 at the head. The head is a long, tapered wedge, 0.22 u long. The large ears are 0.11 × 0.06 (a deer's ears are big, and they're today's weak point).
- **D2 [M4]: legs.** These must read as real legs at 1×:
  - Forelegs: a straight cannon, a visible knee at 55% of the height, a fetlock and a dark hoof, 0.035 u.
  - Hind legs: a thigh mass that flows into the haunch, and a hock at 0.30 u high, angled back 30°.
  - The thickness tapers from 0.06 at the top to 0.028 at the cannon. No uniform sticks.
- **D3 [M4]: markings.**
  - Coat: dorsal `#94704c`, flank `#bc9a72` (keep the M4 coat: 3.09:1 on calm grass by body), ventral `#efe6d8`.
  - **White throat patch:** 0.06 u, under the jaw.
  - **White rump patch and tail underside:** the tail is down (dark top) in calm and **flagged up** (white) when scared, scattering or leaping.
  - White eye ring and muzzle band, 0.012 u. A dark nose, `#1e1612`.
- **Budget [M4]:** D1–D3 raise the deer rig from the current test budget (body 620) to the §3.5 LOD0 total of 900 for the whole rig. Update `species.test.ts`.
- **D4 [M4]: face.** An eye 0.05 u with a catchlight, set on the side of the head at 40% of the head length from the poll.
- **D5 [M4.5]: motion.**
  - Walk (4-beat) and trot (diagonal) as in the M4 spec §1, plus head stabilisation (60%) and a neck counter-swing.
  - Ears are independent springs. One ear swivels back toward the fire when n > 0.4.
  - On a leap (bound), the forelegs fold tight to the chest and the hind legs extend fully, with the tail flagged.
- **D6 [M4.5]:** the rims, the contour and the halo removal (§2), and the LODs (§3.5).

**Silhouette checkpoints:** tall thin jointed legs, a long neck held at 40–50°, big ears, the white flag.

### 5.4 Owlet (Eurasian eagle-owl or barn-owl chick, downy) [M4: O1–O6; M4.5: O7–O9]

- **O1 [M4]: size and form.**
  - On the ground: 0.24 u tall (×1.4 today's 0.17).
  - The body is an upright egg, wider at the bottom (r 0.10). The head is **wide and flat on top** (0.16 wide × 0.10 tall), sitting on the body with no neck visible. The facial disc is the front of the head.
  - Two short, soft ear tufts, 0.04 u, angled 25° outward. Wing stubs fold against the sides. Two small taloned feet, grey `#7a7068`, 0.03 u each.
- **O2 [M4]: the carried seat and pose.**
  - **Upright on the shoulders, face forward (+x), standing on the fox's back** above the shoulder blades.
  - **Seat 1:** feet at fox-local (**+0.06, 0.565, 0**), which is the top of the back at that x. The owlet's base sinks **0.01 u** into the fur and no more.
  - **Seat 2:** (**−0.10, 0.56, +0.03**), 92% scale, yawed 8° toward the camera, so both faces show and the pair reads as two birds.
  - **Carried scale:** 0.92 of the ground size, so the top is at ≈ **0.79 u**. That's **0.23 u, or ≈ 13 px at 1× and 9 px at fire framing,** above the fox's back line. The fox's head (top 0.84 at x 0.33) stays clear: there's a 0.25 u gap at the shoulder, so the fox keeps its own outline.
  - **The M4 spec's y-0.70 cap and its "bump, not a rider" rule are revoked.**
  - **Pose:** the body is upright. It leans into the motion by 6° (the opposite of the fox's pitch, so it stays balanced). Its feet grip, with talons visible at 2×. Wing stubs open slightly (±10°) on landings, for balance.
- **O3 [M4]: the facial disc and eyes.** They read at 1×.
  - **Disc:** heart-shaped or round, 0.13 u wide, colour `#f4ecdf`, with a **dark rim ring** of `#6a5242`, 0.012 u, round the disc edge. The rim is what makes "owl" readable at 1×.
  - **Eyes:** 0.042 u each, 0.05 u apart. Iris `#f2b632`, pupil `#120c08` 0.024 u, plus a catchlight (§3.3).
  - **Beak:** a small, hooked, dark grey `#4a423c` cone, 0.022 u, pointing down.
- **O4 [M4]: value separation from the fox and the ground.**
  - The body down is **mid grey-buff** `#b8a990` with **darker bars** `#8a7a66` (see O7 for M4.5 mottling; in M4 use a 3-band vertical gradient, light belly `#d8ccb8` → buff → darker crown `#8a7a66`).
  - The white facial disc against a darker head gives the owlet an internal contrast of ≥ 3:1. It is **not** the fox's cream: the fox's chest is `#f3e6d2` at L 0.80, and the owlet's mid body is `#b8a990` at L 0.40.
  - The fox's own contour runs between them (2.1).
- **O5 [M4]: head stabilisation (carried).** The owlet's head counter-rotates the fox's pitch and bob **by 90%**. Owls really hold their heads still, so the owlet's eyes stay level while the fox gallops under it. Its body takes 40 ms of spring lag from the torso.
  - Every 2.5–5 s it turns its head 40–70° toward the camera or the fire. The turn takes 250 ms, holds 500 ms, then returns.
  - **This one cue makes it a live passenger, not a bump.**
- **O6 [M4]: calling idle on the ground.** The M4 spec's 1.2 s cadence and arcs stay. The pose changes:
  1. **Pre-call** (150 ms, `easeOutCubic`): the body leans forward 10°, the head lowers 0.01 u, the down puffs (scale 1.06).
  2. **Call** (220 ms): the head lifts and tilts back 18°, and the **beak opens** (the lower beak is a separate 0.015 u part, rotating 25°). The tufts flick back 15°, and both wing stubs lift 20°.
  3. **Settle** (400 ms, `easeInOutSine`). The `owletChirp` sound is synced to the start of the call.
  4. **Between calls:** sway 2°; a head turn every 2–4 s toward the fox's last direction; a blink (a 60 ms eyelid quad) every 3–6 s.
  - **Scared** (n > 0.5): the calls quicken to 0.9 s, the down stays puffed and the tufts lie flat.
- **O7 [M4.5]: down texture.** Mottling is hashed spots 0.02–0.03 u in `#8a7a66` on the crown and back (35% coverage), feathered. On the breast, faint horizontal bars at 0.03 u spacing. Faceting is softer than the fox's: value jitter ±2% only, since down is soft.
- **O8 [M4.5]:** the rims, the contour and the halo removal (§2), and the LODs (§3.5).
- **O9 [M4.5]: carried secondary motion.** The tufts are springs, and the wing stubs flare on the fox's jump take-off and landing (±25°, 200 ms).

**Silhouette checkpoints:** a big round head as wide as the body, two tufts, two big eyes inside a ringed disc. On the fox it reads as "an owl chick riding on the fox", not a growth on the fox's back.

### 5.5 Parent owl (adult, decorative, swoop only) [M4: P1–P3; M4.5: P4]

- **P1 [M4]: form.**
  - Adult proportions: 2.2× the owlet, a less round body, a longer tail.
  - **Wings:** real wings in the swoop, a 1.9 u span. Each wing is a 3-segment card chain (arm, hand, primaries) with **5 separate primary feathers** at the tip, so the fingered wingtip reads. They are **not** today's ellipsoid paddles.
  - Talons are extended on the pickup.
- **P2 [M4]: surface.**
  - Back `FIXED.owlBack`, barred with `#4a3a2c` stripes 0.04 u across the wings. Underwing `#d8ccb8` with dark bars.
  - Facial disc as the owlet's, at 2.2×. Eyes as the owlet's, with a catchlight.
- **P3 [M4]: motion.** The swoop is a glide (wings held at 5° dihedral) → 2 deep wingbeats at pickup, 0.28 s each, with full downstroke and upstroke and the primaries spreading on the downstroke → climb out.
- **Lighting and outline:** no outline (not a gameplay actor), but it **gets R2 and R3** so it sits in the same light as everything else. This changes the M4 spec ("no firelight rim"): a dull owl flying through firelight is a fidelity bug.
- **P4 [M4.5]:** the LOD and contour rules, and the feather faceting (±3% value jitter per feather card).

---

## 6. Owlet: what M4 ships vs what M4.5 adds (summary)

| | M4 (must ship, no placeholder) | M4.5 |
|---|---|---|
| Size and form | O1: 0.24 u, a wide head, tufts, feet, wing stubs | LOD set |
| Carried | O2: upright on the shoulders, facing forward, top ≈ 0.79 u; seat 2 offset and yawed | O9: tuft and wing secondary motion |
| Face | O3: a ringed facial disc, irises, pupils, catchlights, a hooked beak | — |
| Value | O4: buff 3-band gradient, distinct from the fox's cream | O7: mottling and bars |
| Motion | O5: head stabilisation and look-arounds; O6: calling idle with an opening beak and blinks | — |
| Readability | Keeps today's fox line and halo (the M4 spec §2 rule) | R1–R5 replace the halo (§2) |

---

## 7. Implementation notes for engineers
- **Lofted torsos:** add `loft(spine: Vec3[], radii: number[], sides: number)` to `species/kit.ts`. It returns a `Shape` with the same `part`/painter contract, so builders stay declarative. The painter receives `(x, y, z, nx, ny, nz, t)`, where `t` is the spine parameter 0–1, so markings can use `t`.
- **Contour and rims:** change only `materials.ts`, in `outlineMaterial` (px width and coat tint) and `actorLambert` (two rims plus the backlit term). Add the uniforms to `ActorUniforms`. The program cache keys change: `er-actor2-*` and `er-contour-*`.
- **Catchlights and eyelids:** one shared instanced quad mesh for all actors, unlit and fog-free (+1 draw on High, merged with the existing spark/ember overlay if that's possible).
- **Owlet carried:** update `RIDE_SEATS` and the carried scale in `owlet.ts`. The head-stabilisation counter-rotation goes in the carried update in `actors.ts`, where the torso bob is already known.
- **2D fallback (Pixi) [M4.5]:** match the new colours and the owlet's carried position and facial disc. It keeps its 2 px dark line. It **must not** gain a cream halo.

---

## 8. Acceptance [M4 rows: deer, owlet, parent owl; M4.5: all]

**Close-up shots:** `scripts/m45-actor-shots.mjs`. It extends m37's flow: `?seed=N&debug=1&renderer=3d`, `window.__ember`, and a new debug `__ember.focus(actorId, zoom)` that dollies to the actor.

For each actor, capture these six shots:
- **C1:** calm at 1×.
- **C2:** calm at 2×.
- **F1:** fire-lit (n ≥ 0.8, with a flame wall behind the actor) at 1×.
- **F2:** fire-lit at 2×.
- **A1:** on ash, 1×.
- **S1:** in the smoke veil (s ≥ 0.5), 1×.
- Each shot is taken at **gameplay zoom** *and* at a **3× close-up**. Save them to `docs/milestones/m4.5/screens/actors/<actor>-<shot>-<zoom>.png` (owlet, deer and parent owl at M4: `docs/milestones/m4/screens/fidelity/`).

**Pass criteria.** Each line is a checkable statement. The probe checks the automated rows; the art-direction reviewer ticks the rest.

**All actors [M4.5]:**
1. With `?halo=0`, the §2.5 perimeter gate passes in every scene × tier × DPR, and the legacy probe shows no regression.
2. There is no continuous light ring outside any silhouette in any shot. A pixel scan for the cream signature (`#fff1dc` ± 12) in a 3–10 px band outside the mask counts **0**.
3. The contour, measured across the edge on the 2× close-up, is 1.5–3 device px everywhere. It is never thicker than the thinnest leg.
4. In C1/C2, no backdrop (R5b) is visible: the sensor log shows α = 0.
5. The catchlight is visible in every 2× close-up, and the eye is visible in every 1× gameplay shot.
6. The tri counts at LOD0 are within §3.5 (a unit test in `species.test.ts`), and the High worst-cast total is ≤ 6,000.
7. Draw calls on High are ≤ the M4 baseline (no increase).
8. **Motion:** a 2 s capture at 60 fps (a frame strip) shows the tail tip lagging the root by ≥ 2 frames, ears moving independently of the head, and foot slide ≤ 0.01 u during stance.

**Owlet [M4]:**
9. Carried, in C1 at 1× gameplay zoom: the owlet's head top is ≥ 12 px above the fox's back line, and the facial disc (lighter) with two dark eye dots is distinguishable in a 24 × 24 px crop.
10. Carried, in F1 at 1×: the owlet's silhouette is separate from the fox's ears and head (a visible background gap ≥ 3 px).
11. Carried with 2 owlets: both faces are visible, and the two heads don't overlap.
12. In a 2 s carried capture while running, the owlet's eye height varies ≤ 30% as much as the fox's torso does (the head stabilisation works).
13. On the ground and calling: the beak-open frame and the arcs are both visible in the same 1× frame, and the call cadence is 1.2 s ± 0.05.
14. A blind check: 3 of 3 reviewers, shown only the C1 1× crop, say "owl" or "owlet" unprompted.

**Deer [M4]:**
15. In C2: knees and hocks are visible as joints; the legs taper; the white throat and rump read.
16. In F1 (scared): the tail is flagged up (white visible).
17. A blind check: 3 of 3 call it a deer from the 1× crop and describe it as "a real deer, stylised", not "cartoon".

**Parent owl [M4]:**
18. In the mid-swoop frame at 1×: separate primary feathers are visible at both wingtips, and the facial disc reads.
19. In the fire-scene swoop: the warm rim is visible on the leading edges.

**Fox and rabbit [M4.5]:**
20. Fox C1 at 1×: the black socks, the white tail tip and the white mask are visible. In a 2 s run capture, the head path is smoother than the torso path (stabilisation).
21. Rabbit C1 at 1×: the coat reads as agouti, not beige, and the white scut flashes in the flee capture.
