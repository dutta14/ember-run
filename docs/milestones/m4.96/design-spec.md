# M4.96 Burnt ground, fire contact and UI polish: design spec (art direction)

This spec carries out [architecture.md](architecture.md) and [pm-spec.md](pm-spec.md). The look stays *grounded stylized* (D8). The finding IDs, audit shots and root causes are in [fidelity-audit.md, M4.96 audit](../../fidelity-audit.md#m496-audit-2026-12-23). The audit shots are in `screens/`.

**Target.** Burnt ground looks like burnt earth: charcoal with an ember line where it still burns. Fire grows out of glowing ground. The brightest things on screen are the flames, the carried ember's core and the sun. Everything else in fire light is darker and warmer, never pinker or whiter. The UI reads cleanly over any scene, and nothing behind a panel competes with it.

**Baseline problems (from the audit shots).**
- **Ash is snow.** `ART.ASH.base` `#9c9893` is L\* 63, with dense flecks of `#e8e6e0` and self-light 0.32. The meadow reads as a pale grey-pink snowfield, and the stubble reads as black spikes on it (`a-meadow-high-2x`).
- **Shimmer wobbles the world.** The shimmer band runs 24 m wide, from the ground to 6 m above it, at an amplitude of 0.0016. Trees and ridges bend with no flame nearby (`a-rock-fire-high-2x`).
- **Flames stand on paper.** Sheet cards end in a straight horizontal base (`a-rock-fire-high-2x`, y ≈ 910).
- **The carried ember is an orb.** The halo quad is 0.7·S across at α 0.85, which is several times the fox's head (`a-fire-stopped-high-zoom-2x`).
- **Rocks glow salmon; logs are slabs.** Rocks get flat Lambert, point light, bloom and the `0x3a1a12` tint, so they turn salmon. The log crack floor of 0.12 makes the whole surface glow (`a-crop-hotprops-high-2x`).
- **The far floor is pale.** The back floor's fog runs above the impostors', so a pale band sits behind the trees (`a-burnt-high-2x`, y 550–650).
- **Water has paper chunks.** Foam is unlit `#dfe8e4` and never fades with size, distance or angle, so the stream shows white paper chunks (`a-stream-fire-high-2x`).
- **A hairline crosses the frame.** A foreground trunk narrows to about 1 px at full opacity (`a-crop-line-high-2x`).
- **Owls don't read.** The owlet is a 12 px mushroom, and the owl swoop is a brown-and-white smear (`a-actor-owlet1`, `a-crop-owl-swoop-high-2x`).
- **The UI competes with the scene.** The title wordmark shows through Settings, and the panel has no scroll cue. The run-over labels wrap and push the values out of line. The title actors walk behind the menu. The prompt contrast is low. A focus box shows on tap. Two Soaked toasts stack.

**Conventions.**
- Lightness is CIE L\* of the final sRGB pixel, measured on the after-shots, ±3 unless stated.
- Colours are sRGB hex. Shaders get them linearised (`lin()` / `Color.setHex`), as today.
- `n` is the fire grade (0 is calm, 1 is full fire).
- `S` is the actor scale (`rig.actorScale`).
- "Steady" means no time term at all, not a smaller one.
- Every new number goes in `src/config.ts` with its M96 ID in a comment (§12).

---

## 1. Value ladder in fire light (the rule every section below obeys)

| Element | Target in fire (n = 1) | Rule |
| --- | --- | --- |
| Flame cores, carried-ember core | Brightest; may bloom | Only these, the sun and spark cores exceed the bloom threshold (0.95 linear luminance, High and Medium) |
| Ground glow strip, ember warmth, log cracks | 0.25–0.45 linear peak | Below the bloom threshold. Reads as ember light, never as a bar |
| Rock rim, warm-lit fur | ≤ 0.8 linear | Lit edge only |
| Burnt ground (ash) | L\* 15–30 | Darker than in calm; warms near live edges, never pink-grey |
| Water body and foam | Foam ≤ body + 15 L\* | Tinted by the fire reflection; no white |
| Far floor | ≤ the impostor crowns standing on it − 4 L\* | Never a pale band |

---

## 2. Ground (M96-1, M96-6, M96-8)

### 2.1 Ash colours (M96-1), `ART.ASH`

| Key | Old | **New** | L\* | Where |
| --- | --- | --- | --- | --- |
| `base` | `#9c9893` | **`#3f3c39`** | 25.5 | Top-face ash (`C_ASH_TOP`) |
| `floor` | `#86837e` | **`#37342f`** | 21.8 | Floor and body ash (`C_ASH_FLOOR`) |
| `dark` | `#6a6764` | **`#2c2a28`** | 17.2 | Mottle low end |
| `patch` *(new)* | — | **`#6e6a65`** | 45.0 | Sparse mid-grey ash patches (the only light value) |
| `fleck` | `#e8e6e0` | **`#6e6a65`** (= `patch`) | 45.0 | Flecks are never lighter than the patch |
| `char` | `#1d1b1a` | unchanged | 10.0 | Char specks, charred rim, stubble |
| `ember` *(new)* | — | **`#6a2a14`** | 26.1 | Ember warmth at live edges (§2.3) |

**Fragment detail (`ground.ts`, lines 102–111):**
- **Mottling** stays `(0.8 + 0.3·m1)(0.9 + 0.16·m2)` and is applied between `dark` and `base`.
- **Patches:** `p = smoothstep(0.62, 0.78, erNoise(gp·0.35 + 17))`, which mixes toward `patch` by `0.6·p`. Coverage is about 12–18% of the ash area, in soft 1.5–4 m blobs. There are no hard edges.
- **Flecks:** `smoothstep(0.90, 0.97, erNoise(gp·8 + 41)) · 0.15`, from (0.82, 0.93)·0.55. Fleck density drops by about 70% and amplitude by 73%. `ART.ASH.fleckK` 0.55 → **0.15** and `fleckLo/Hi` **0.90 / 0.97** go in config.
- **Char specks:** unchanged (`smoothstep(0.8, 0.9)·0.8` toward `char`).
- **Desaturation:** stays at 40% saturation. With the new base this lands at a warm-neutral charcoal, not pink.

**Self-light** (lines 341–344): `sl = (back ? 0.12 : 0.32) · (1 − n)`. It is exactly 0 at n = 1, and fades with the grade so nothing pops.

**Smoulder emissive** (age < 6 s): the colour and level are unchanged. The flicker `sin(time·5…)` is ×0 under reduced flash (steady at its mean).

### 2.2 Stubble on ash (M96-1, `understorey.ts`)

| Setting | Old | **New** |
| --- | --- | --- |
| Colour | `C_STUBBLE` = `char` `#1d1b1a` | **`#2a2725`** (L\* 16), each instance ±0.04 lightness via `h01(c, 520 + r + j)` |
| Height (y scale, burnt) | `sc·(0.20 + 0.45·h)` | **`sc·(0.14 + 0.30·h)`** |
| Width scale | `sc·0.8` | unchanged |
| Density | `stubblePer` 3 | unchanged |

The contrast against `base` is about 9 L\*: a low, dark texture, not spikes. At Low (litter < 1), two tufts per row remain, same colour.

### 2.3 Ember warmth at live edges (M96-1)

- **Weight:** `w = 1 − smoothstep(0.5, 3.0, d)`, where d is the distance in metres (columns) from the ash cell to the nearest `CELL_BURNING` cell in the same layer.
  - It is computed per vertex column in the existing ground colour pass, with no new texture and no new draw.
  - Cold burnt edges have w = 0.
- **Colour:** mix the ash toward `ember` `#6a2a14` by `0.55·w`.
- **Emissive:** add `#ff5a1e × 0.10·w` (linear), so the peak is about 0.12 linear, well under bloom.
- **Steady:** no time term in any mode, so reduced flash needs no branch.
- **Tiers:** the same at every tier.

### 2.4 Far ground band (M96-6, `ground.ts` back floor −70…−3)

| Setting | Value |
| --- | --- |
| Fog cap | `erF_floor = min(erF, impostorFog(depth))`. This is the same `applyDepthFog` with the impostors' `uFogMax`/`uFogK`, so at any depth the floor is fogged no more than the trees standing on it |
| Aerial tint | `horizon(n) × 0.6`, where `horizon(n)` is the sky horizon stop lerped by n (calm `#f2e5c6` × 0.6 = **`#918977`**, L\* 57, darker than `ART.IMPOSTOR.aerialCalm` `#8a9aac` L\* 62). Fire uses the `SKY_FIRE` horizon × 0.6. A pure helper is exported for the unit test |
| Floor albedo (back, grass) | The existing lerp toward `body` by `0.25 + 0.4·depthK` → **`0.35 + 0.45·depthK`** |
| Target | Floor L\* ≤ the B3 crown L\* − 4 at the same screen x, in calm (crowns about 40, so floor ≤ 36) and fire. Measured on `a-burnt-high-2x` at y 550–650 and `a-wide-high-s2-calm120-2x` |

### 2.5 Frame bottom (M96-8)

- **Apron:** `ROWS_Z` gains **30 and 40** after 24 (front apron +40 m). The same body colour and the same depth fog.
- **Clear colour:** `gl.setClearColor(TERRAIN_COLORS.groundBody[0] lerped to [1] by n)`, set every frame. Calm is `#2f4a3a` and fire is `#3a2a20`. The colour comes from `palette.ts` with no literal. It must be the colour after the same grade as the ground. If the tone-mapped ground differs by more than 4 L\*, use the graded value from the existing grade helper.
- **Target:** no band of any colour in the bottom 4 px on `a-crop-bottomedge-high-2x` (seed 4, about 1,105 m), at camera-height extremes and on all tiers.

---

## 3. Fire (M96-2, M96-3; optional M96-18, M96-21)

### 3.1 Heat shimmer (M96-2, High only, `post.ts` `ShimmerShader`)

| Setting | Old | **New** |
| --- | --- | --- |
| `FIRE_FX.SHIMMER_BEHIND` | 16 m | **4 m** |
| `FIRE_FX.SHIMMER_AHEAD` | 8 m | **4 m** |
| `FIRE_FX.SHIMMER_TOP_M` *(new)* | gy + 6 | **gy + 4** (flame-top height used to project `uTop`) |
| `FIRE_FX.SHIMMER_AMP` *(new)* | 0.0016 | **0.0006** UV at full strength |
| `FIRE_FX.SHIMMER_FREQ` *(new)* | ×1 | **×3**: `sin(y·270 − t·9) + sin(y·159 + x·120 − t·6)`, `cos(x·210 + t·7)`. Temporal rates are unchanged |
| Vertical band | `uTop − 0.25` … `uTop + 0.35` | **`uTop − 0.03` … `uTop + 0.05`** (screen UV), each end feathered over **0.015** |
| x feather | 0.04 | **0.015** |
| Luminance weight *(new)* | — | `wL = smoothstep(0.5, 1.0, luma(src))`. `src` is the un-displaced HDR linear pixel; luma is Rec.709. Trees, ridges, smoke and terrain (< 0.5) get zero offset; flame tongues move |
| Strength | `0.4 + 0.6·min(1, burning/40)` | unchanged; × `wL` × band weight |

- **Rule:** the haze is visible only on the flames' own upper tongues and just above them. No pixel more than 2 m from a flame moves.
- **Pure helper:** `shimmerWeight(xWorld, yUV, luma)` returns 0 outside ±4 m, outside the vertical band, and below luma 0.5. It is exported for `post.test.ts`.
- **Off:** on Medium and Low, under reduced motion (strength uniform 0), and on the title when no front exists. All of these are as today.

### 3.2 Flame sheet bases (M96-3, `batch.ts` sheet branch, `fire.ts` ground cards)

**Base erosion (shader).** Replace the sheet-base term with:

```
nb    = erNoise(vec2(uv.x * 5.0 + seed * 17.0, seed * 3.1));      // per-card, NOT time-animated
base  = smoothstep(0.0, 0.18, uv.y - 0.02 + 0.10 * (2.0 * nb - 1.0));
shape *= mix(base, smoothstep(0.0, 0.3, uv.y), aloft);
```

- The bottom 18% of the card is eroded by ±0.10.
- The noise is a single value-noise tap, identical on all tiers. It doesn't depend on `uOct`.
- There is no time term, so the base doesn't swim. Reduced motion changes nothing here.

**Jitter (`fire.ts`, lines 246–253).** Both offsets are stable per card and use no `Math.random` and no time:
- `dy = (h01(col·3 + l, k + 90) − 0.5) · 0.30` (±0.15 m)
- `dz = (h01(col·3 + l, k + 130) − 0.5) · 0.60` (±0.3 m), on top of the existing z of 0.6 / −1.2

### 3.3 Ground glow strip (M96-3), in the existing `glows` batch (+0 draw calls)

| Setting | Value |
| --- | --- |
| Where | One `pushC` per **odd** burning ground column (the even columns already carry the ember bed), on the GROUND layer only |
| Quad | w **2.8 m**, h **0.45 m**, at y = gy + 0.08, z = −0.3, rot 0, soft falloff m1 **1.0** (wide soft ellipse) |
| Colour | `FIRE_FX.GLOW_STRIP.col` **`#ff6a2a`** |
| α | `0.30 · (0.6 + 0.4·I)`, where I is the cell intensity 0..1 |
| Peak | ≤ 0.45 linear on the brightest overlap of two strips plus the ember bed, under the 0.95 bloom threshold. On Low (no bloom) it reads as a dim ember line |
| Motion | **Steady** in every mode. I changes only with the sim, and the existing bed breathing `br` stays as is |
| Batch cap | `glows` 80 → **120** (each burning odd column adds one) |
| Tiers | Same on all tiers |

### 3.4 Spot-fire tufts (optional M96-18, `fire.ts` small cards)

A spot fire with on-screen height < 30 px (cell intensity < 0.35 and no neighbour burning) draws **3 narrow cards** instead of 1:

| Card | x offset | w | h | Ramp |
| --- | --- | --- | --- | --- |
| 1 | −0.20 m | 0.38 m | 0.65·H | `wildRamp`, same seed + 0 |
| 2 | 0 | 0.45 m | 1.00·H | seed + 1 |
| 3 | +0.22 m | 0.34 m | 0.80·H | seed + 2 |

- H is the old card height.
- Each card gets the §3.2 base erosion and jitter.
- The cards share the existing batch, so there are no new draws.
- On Low, the cards keep their count but use the one flame octave.

### 3.5 Fire-stopped beat (optional M96-21, render only)

- **Collapse:** `collapse(t) = R + (1 − R)·(1 − smoothstep(0, 2.0, t))`, with **R = 0.35**.
  - t is the seconds since the "Fire stopped" event for columns within 6 m of the held front.
  - It returns 1 before the stop and never falls below R while the cell burns.
  - This is a pure helper. It scales card height and α·(0.5 + 0.5·collapse). Card width is unchanged.
- **Steam:** one puff per stopped bank. Colour `#b8b4ae`, α 0.25, w 1.6 → 3.0 m, rising 1.2 m over 2.5 s, ease-out (`1 − (1 − k)²`), in the smoke batch.
- **Reduced motion:** no shrink. The cards cross-fade α to the residual over **300 ms linear**, at their final height, and the steam puff is static (fades 300 ms in and 1.5 s out).
- **Reduced flash:** neither the residual flames nor the steam carry any flicker term.

---

## 4. Props, water, foreground (M96-5, M96-7, M96-9)

### 4.1 Hot rocks (M96-5, `props.ts` lines 383–399, `materials.ts`)

| Setting | Old | **New** |
| --- | --- | --- |
| `ART.ROCK_FIRE.tint` | `#3a1a12` | **`#2a2522`** (soot, L\* 15) |
| `ART.ROCK_FIRE.mix` | 0.75 | **0.85** (by heat) |
| `ART.ROCK_FIRE.k` | 0.3 | unchanged |
| Burnt soot colour | — | **`#24211f`** for rocks in burnt cells |
| `ART.PROP_FIRE.lightK` *(new)* | 1.0 | **0.5**: prop point-light diffuse gain |
| Rim weighting *(new)* | — | Point-light diffuse × `smoothstep(0.2, 0.7, N·L)`, so only faces turned toward the fire catch it as a warm rim |
| `ART.PROP_FIRE.lumaCap` *(new)* | — | **0.8** linear: lit prop colour luminance is clamped (hue kept) before bloom |

The result is a sooty, dark rock (L\* 15–25) with a 1–4 css px warm rim (`#c0603a`-ish after the light) on the fire side. It never has a salmon face.

### 4.2 Burning logs (M96-5)

| Setting | Old | **New** |
| --- | --- | --- |
| Base colour | `C_CHAR` | `char` `#1d1b1a` (charcoal), unchanged |
| Crack floor | 0.12 (shared with trunks) | **0** for props. This is a new `uCrackFloor` uniform; trunks keep 0.12 |
| Crack mask | `smoothstep(0.58, 0.78, noise)` | **`smoothstep(0.62, 0.80, noise)`** for props |
| Emissive gain | `#ff5a1e × 1.4 × crack²` | **`× 1.1 × crack²`** |

About 15% of the log surface glows, in thin veins. The rest is charcoal. No flat orange-red slab remains.

### 4.3 Stream foam (M96-7, `terrain/water.ts` lines 146–150)

| Setting | Old | **New** |
| --- | --- | --- |
| Foam colour | `uFoam` `#dfe8e4`, unlit | `foamC = mix(uFoam · uLight, uReflFire · 0.55, fk)`, where fk is the fire grade |
| Edge foam α | ×0.75 | **`mix(0.25, 0.55, uCalm)`** (≤ 0.25 in fire) |
| Fleck α | ×0.35 | **≤ 0.22** (`0.22·mix(0.8, 1.0, uCalm)`) |
| Size fade *(new)* | — | `px = 0.38 / fwidth(p.x)` (fleck feature size in px); `× (1 − smoothstep(24, 48, px))` |
| Grazing fade *(new)* | — | `× smoothstep(0.08, 0.30, viewDir.y)` |
| Distance fade *(new)* | — | `× (1 − smoothstep(20, 45, viewDist))` on flecks (edge foam keeps its bank line) |
| Glints | uFoam | uFoam·uLight; **×0.5 at n = 1** (lerp by n) |

- **Calm** keeps its value: edge foam α 0.55 at gameplay distance is subtle but visible on the bank.
- **Fire:** foam stays ≤ body + 15 L\*.

### 4.4 Foreground trunk (M96-9, `fgTrunk.ts`)

- **Opacity:** `fgTrunkOpacity(scale) = smooth01(0.35, 0.65, scale)`. It multiplies the existing premultiplied alpha.
- **Cull** (instance hidden) when `scale < 0.35` **or** when the projected width is < **8 css px**.
- The trunk is therefore fully transparent before it is thin. Nothing pops, because opacity is already 0 at the cull point.
- Existing `fgTrunkScreenScale` cases stay as they are; the new helper is tested at 0.34 (→ 0), 0.5 and 0.7 (→ 1).

---

## 5. Actors (M96-4, M96-10)

### 5.1 Carried ember (M96-4, `actorsFx.ts` `carriedEmber`)

| Setting | Old | **New** (`ART.EMBER_CARRY`) |
| --- | --- | --- |
| Halo quad side | `r·2` (0.70·S fresh) | **`r·0.8`** (0.28·S fresh, 0.16·S fading). The visible glow (m1 1.4 falloff) is ≤ 0.9 × the fox head width (skull 0.13 fox units at `S`) |
| Halo α | 0.85·flick | **0.42·flick** fresh, **0.30·flick** fading; reduced flash: **0.42** / **0.25** steady |
| Halo z | `at.z + 0.05` | **`at.z − 0.10`** (behind the head) |
| Core size | 0.10·S | **0.08·S** fresh, **0.06·S** fading, at the mouth, `at.z + 0.06` (in front) |
| Core α | `min(1, flick)` | unchanged; reduced flash 1.0 steady |
| Flicker | fresh 0.85 + 0.15·noise; fading 1 + 0.35·sin(12πt) | unchanged; **0 under reduced flash** (already) |
| Face light (`ember` Vector4) | `glowA` | **Decoupled:** keep the old formula (0.85-based) for the light, so the fox's face lighting is unchanged |

- **Fresh vs fading at phone size:** the fading core is 25% smaller, the halo 43% smaller and 30% dimmer, with the `emberFade` colour. They are distinguishable without flicker.
- **Lost in water:** the halo disappears with the ember, as today.

### 5.2 Owlet readable at 12 px (M96-10, `species/owlet.ts`)

At gameplay scale an owlet is 12–14 css px tall. After ×1.3 it is 16–18 px, so the head is about 6–7 px wide. At that size the three features must each be at least 1.5 px and contrast with their neighbour by at least 25 L\*.

| Part | Old | **New** |
| --- | --- | --- |
| Render scale | `owletBase.scale` 1/1.5 | **1.3/1.5**. Render only; the sim is untouched |
| Parent owl scale | `owletBase.scale × 2.2` | **`(1/1.5) × 2.2` literal** (unchanged absolute size) |
| Facial disc colour | `#c9b9a2` (L\* 76) | **`#e2d6c2`** (L\* 86) |
| Disc size (dome y, z radii) | 0.068·s, 0.076·s | **0.080·s, 0.090·s** |
| Disc rim ramp | `(y − 0.1)/0.45` | **`(y − 0.20)/0.20`**: a thinner dark rim, so the pale face is larger |
| Eyes (pupil radius) | 0.036·s | **0.042·s** |
| Eye spacing (`ez`) | 0.035·s | **0.041·s**: a clear pale gap between the two dots |
| Pupil colour | `#120c08` | unchanged (contrast with the disc is about 80 L\*) |
| Ear tufts (cone r × h) | 0.020·s × 0.045·s | **0.026·s × 0.070·s** |
| Ear tuft colour | `bar` `#4a3c30` | **`#2e2419`** (L\* 15) |
| Ear tuft splay | 20° out | **26° out**; the tips clear the crown by ≥ 0.05·s, so the silhouette has two points |
| Body (`buff` `#7a6a58`) | | Unchanged. The disc must be the lightest mass on the bird |
| Ride seats (`RIDE_SEATS`) | 0.92, 0.92·0.92 | **0.80, 0.80·0.92** (riding owlets at ×1.04 their baseline size; the fox's head and ears stay clear) |

**Fire light:** in `a-actor-*-fire` the disc must still measure ≥ L\* 55. If it doesn't, the disc alone takes a 0.06 linear emissive lift, kept off under reduced flash (it is steady anyway).

### 5.3 Owl swoop (M96-10, `owlet.ts` wings, `actors.ts` `drawSwoop`)

| Part | Old | **New** |
| --- | --- | --- |
| Leading edge *(new)* | — | A card along the front of the arm and hand, 0.014 thick and 0.02 deep, **`#241a12`** (L\* 11) |
| Primaries colour | alternating `back` / `backBar` | **all `#3b2e24`** (L\* 20), tips **`#5a4a3c`** on the last 20% of each |
| Primary fan | `(−8 + k·13)°` | **`(−10 + k·16)°`**, so there are visible gaps between the fingers |
| Primary width | 0.016 | **0.020** |
| Coverts (arm/hand top) | barred `back` / `backBar` | unchanged (mid brown, about L\* 35), between the dark edge and the primaries |
| Underparts | `under` `#d8ccb8` | unchanged |
| Pose in swoop | flap from `swoopPose` | At the pickup ±0.15 s, hold **flap 0** (fully spread, span ≈ 0.7·scale). The two 0.28 s beats stay outside that window. Reduced motion: wings spread and static, as now |
| Bank | 0.45 rad toward the camera | unchanged (shows the wing tops) |

**Read:** a dark "M" leading edge, mid-brown coverts and five dark fingers with gaps.

---

## 6. UI (M96-11 to M96-14)

### 6.1 Settings and sheets (M96-11). **Decision: dim the title *and* make dialog panels opaque**

- **Why both.** The title Settings dialog sits outside `.title-col`, so dimming the column is free and removes the source: high-contrast gradient type. But pause → Settings sits over the HUD in fire, where the "200 m" pill reads through, and the phone sheets live *inside* `.title-col` (a dim there would dim the sheet). So the panel must also be opaque.
- **Desktop popovers** (How to play and Goals beside the wordmark) never overlap it and keep `--c-panel` 0.90 with blur.

| Token / rule | Value |
| --- | --- |
| `--c-panel-opaque` *(new, `index.css`)* | `rgba(13, 22, 28, 0.97)` |
| `.pause-panel` (pause menu, pause → Settings, title Settings) | `background: var(--c-panel-opaque)` |
| `.title-flyout` in the sheet media query `(max-width: 479px), (max-height: 479px)` | `background: var(--c-panel-opaque)` (blur kept) |
| `.runover-panel` | unchanged `--c-panel` |
| Title dim | `.title[data-settings="open"] .title-col { opacity: 0.12; }` (the `inert` stays). Also hide `.title-motes` (`visibility: hidden`) |
| Dim transition | `.title-col { transition: opacity var(--dur-short) var(--ease-out); }`, 200 ms `cubic-bezier(0.2, 0.8, 0.2, 1)` both ways |
| Reduced motion | `.app[data-reduced-motion="true"] .title-col { transition: none; }`: instant dim and restore |
| Close | Back, Esc or scrim → opacity 1 over 200 ms; focus returns to the Settings button (as today) |

### 6.2 Scroll cue (M96-11): `.pause-panel` and the sheet `.title-flyout`

**Structure.** The cue is the last child of the scroll container:

```
<div class="scroll-cue" aria-hidden="true"><Icon name="chevron" size={16} /></div>
```

A pure helper, `scrollMore(el)`, sets `data-more="true|false"` on the container. It is true when `el.scrollHeight − el.clientHeight − el.scrollTop > 8`. The helper is driven by:
- `scroll` (passive)
- a `ResizeObserver` (resize and orientation)
- a `MutationObserver` (subtree, childList, characterData), for example when the sound-off note appears

The helper does nothing when content fits.

| Property | Value |
| --- | --- |
| Position | `position: sticky; bottom: 0; display: block; height: 48px; margin-top: -48px; margin-inline: calc(-1 * var(--panel-pad));`, where `--panel-pad` is 32px (24px ≤ 767px). `pointer-events: none;` |
| Fade | `background: linear-gradient(to bottom, rgba(13, 22, 28, 0) 0%, rgba(13, 22, 28, 0.97) 75%);` (ends at the panel colour) |
| Chevron | 16 px, `color: var(--c-ink-2)`, rotated 90° (points down), centred, 8 px above the cue's bottom edge. No bounce animation |
| Show / hide | `opacity: 1` when `[data-more="true"]`, otherwise `opacity: 0`; `transition: opacity 150ms var(--ease-out)`. Reduced motion: `transition: none` |
| Bottom corners | The cue inherits the panel's bottom radius (`border-radius: 0 0 var(--r-xl) var(--r-xl)`) |
| Focus clearance | `scroll-padding-bottom: 56px` on the container, so a tabbed-to control scrolls fully clear of the fade |
| End state | Scrolled within 8 px of the bottom, the cue is at opacity 0 and the last control (Back) is fully visible and clickable |
| Copy | No visible text. Slot `[COPY: scrollCue.label — optional, Copywriter decides; if added, sr-only off and not announced on scroll]` |

### 6.3 Run-over grid (M96-12, `dialogs.css`)

The grid moves to subgrid rows, so values align per row even when a label wraps at 200% zoom:

```
.runover-stats { display: grid; grid-template-columns: 1fr 1fr; column-gap: 24px; row-gap: 16px; }
.runover-stat  { display: grid; grid-row: span 2; grid-template-rows: subgrid; row-gap: 4px; }
.runover-stat dt { align-self: end; }
.runover-stat dd { align-self: start; margin: 0; }
```

- Remove the M4.5 flex rule (`display: flex; dd { margin-top: auto }`).
- The score stat keeps `grid-column: 1 / -1`.
- `dt` keeps 13 px, 700, `--ls-overline`, uppercase. It has no `nowrap`: the Copywriter's short label keeps it to one line at 390 px, and at large text it may wrap with the values still aligned.
- **Fallback** (no subgrid): the current flex rule, inside `@supports not (grid-template-rows: subgrid)`.
- **Label slot:** `runOver.protected` → `[COPY: short backburn label, ≤ 14 characters uppercase so it fits one line in a 160 px column at 13 px / 0.12em]`.

### 6.4 Title screen (M96-13)

| Item | Value |
| --- | --- |
| Actor lane | `RENDER3D.TITLE_GROUND_LINE` 0.74 → **0.86**. At heights ≤ 479 px it is **0.93** (the rig reads `this.h`). The fox's and rabbit's feet sit ≥ 24 css px below the bottom of `.title-links` (or `.title-best` when shown) at 1280×720, 390×844 and 844×390 |
| Prompt label | The pulse keyframes change from 0.9 ↔ 0.55 to **1 ↔ 0.85** (2.4 s, `--ease-in-out`). Reduced motion: static 1 |
| Prompt local scrim | `--title-prompt-scrim` rgba(13,22,28,0.55) → **0.65** |
| Prompt text shadow | `0 1px 8px rgba(0, 0, 0, 0.6)` (it matches the link row) |
| "·" separators | `opacity: 0.6` → **1**, colour `--c-ink-2` `#c9c2b6` |
| Contrast target | Each is ≥ 4.5:1 against the brightest backdrop pixel within 8 px, measured on `a-ui-title-2x`. Computed worst cases: ink at 0.85 ≈ 8.8:1; ink-2 separators ≈ 7.5:1 |
| Heading ring | `.title-flyout-heading { width: fit-content; border-radius: var(--r-sm); }`. When opened by pointer or on first launch, focus with `h.focus({ preventScroll: true, focusVisible: false })` **and** set `data-quiet` on the heading (cleared on blur). `.title-flyout-heading[data-quiet]:focus-visible { outline: none; box-shadow: none; }`. When opened by keyboard: `outline: 3px solid var(--c-focus); outline-offset: 4px; box-shadow: 0 0 0 2px var(--c-focus-halo);`, hugging the text, not the full width |
| Touch controls | Initial input mode = `matchMedia('(pointer: coarse)').matches ? 'touch' : 'kbd'`, decided at first render. The existing input-mode rule switches on the first key or touch after that. Width never decides |

### 6.5 Soaked toast (M96-14, `game/feedback.ts`)

- **Rule:** a `soaked` event while any `soaked` row is still in `toastList` (not only the newest, at any age up to its expiry) refreshes that row in place:
  - `expiresMs = now + UI.TOAST_MS`
  - text unchanged (no variant swap)
  - position unchanged
  - no publish-triggered re-entry animation; the row's `id` is kept, so `ToastStack` doesn't re-animate
- **Visual:** a refresh is invisible apart from the longer life. There is no pulse and no count, so reduced flash needs nothing.
- Other toast types merge and stack exactly as before.
- **Copy:** `[COPY: toast.soaked — no change; Copywriter confirms no merged string]`.

### 6.6 Low-tier smoke at the fire base (optional M96-17)

- **Isolate first:** toggle trunk puffs vs water-edge steam on `a-stream-fire-low-2x` and record the result in `decisions.md`.
- **Grade:**
  - The offending puffs take the smoke ramp's `lit` colour × **0.55** on Low (single flame octave).
  - α is capped at **0.35**, and puff size at **1.2 ×** the local flame height.
  - Target: no puff brighter than L\* 60 at the flame base in fire on Low.
- High and Medium are unchanged.

---

## 7. States

| | Calm (n = 0) | Fire (n = 1) |
| --- | --- | --- |
| Ash | `base` `#3f3c39`, self-light 0.32 (0.12 back) | Self-light 0. Ember warmth within 3 m of burning cells. L\* 15–30 |
| Far floor | Aerial `#918977`; fog ≤ impostors | Aerial = `SKY_FIRE` horizon × 0.6; fog ≤ impostors |
| Clear colour | `#2f4a3a` | `#3a2a20` (lerp by n) |
| Shimmer | Off (no front) | High only, thin band, luminance-weighted |
| Glow strip | — | Steady, 0.30·(0.6 + 0.4·I) |
| Rocks | Unchanged | Soot `#2a2522` mix 0.85, warm rim, luma ≤ 0.8 |
| Foam | Edge α 0.55, `#dfe8e4`·uLight | Edge α ≤ 0.25, tinted toward `uReflFire`·0.55, glints ×0.5 |
| Owlet disc | `#e2d6c2` | ≥ L\* 55 (§5.2) |

## 8. Tiers

| Item | High | Medium | Low |
| --- | --- | --- | --- |
| Ash colours, flecks, warmth, stubble colour | ✓ | ✓ | ✓ (stubble 2 per row) |
| Far floor cap, apron, clear colour | ✓ | ✓ | ✓ |
| Shimmer | ✓ (§3.1) | off | off |
| Sheet erosion and jitter | ✓ | ✓ | ✓ (one noise tap, octave-independent) |
| Glow strip | ✓, under bloom 0.95 | ✓, under bloom 0.95 | ✓, no bloom, dim ember line |
| Prop light cap, log cracks | ✓ | ✓ | ✓ |
| Foam fades | ✓ | ✓ | ✓ (`fwidth` is available on WebGL2 and Low) |
| fgTrunk fade and cull | ✓ | ✓ | ✓ |
| Halo, owlet, owl | ✓ | ✓ | ✓ |
| M96-18 tufts | 3 cards | 3 cards | 3 cards, 1 octave |
| M96-17 smoke grade | unchanged | unchanged | ✓ |

## 9. Responsive

| Breakpoint | Rule |
| --- | --- |
| ≥ 992 px | Desktop popovers 0.90 + blur (unchanged). Title Settings dims the column. Actor lane 0.86 |
| 768–991 px | As desktop. Panel padding 32 px, cue margin-inline −32 px |
| 480–767 px | Panel padding 24 px, cue margin-inline −24 px. Run-over grid 2 columns |
| < 480 px wide, or ≤ 479 px tall | Flyouts become sheets at `--c-panel-opaque`, with the cue on the sheet. Actor lane 0.93 when ≤ 479 px tall. Run-over actions stack (unchanged) |
| Pointer | `(pointer: coarse)` decides the touch text, never width. A fine-pointer window narrower than 480 px lists keys |

## 10. Accessibility

- **Reduced motion:**
  - Shimmer strength is 0.
  - The title dim, cue fade and flyout swaps are instant.
  - The prompt is static at opacity 1.
  - The M96-21 collapse is a 300 ms fade with no shrink.
  - The owl's wings are static.
  - Sheet bases have no time term in any mode.
- **Reduced flash:**
  - The glow strip, ember warmth and steam are steady.
  - The ember halo is 0.42 / 0.25 steady.
  - The ash smoulder flicker is ×0.
  - The Soaked refresh has no pulse.
- **Focus:**
  - The global `:focus-visible` (3 px `--c-focus`, offset 2 px, 2 px `--c-focus-halo`) is unchanged.
  - The heading ring shows only on keyboard opening (§6.4).
  - Focus order and restore are unchanged.
- **Cue:** `aria-hidden`, not focusable, `pointer-events: none`, with `scroll-padding-bottom` 56 px.
- **Dimmed title:** `inert` stays (so it is out of the a11y tree and unfocusable).
- **Contrast:** the prompt and separators are ≥ 4.5:1 (§6.4). Run-over `dt` `--c-ink-2` on the 0.90 panel is about 9:1 (unchanged).
- **Run-over:** the `dt`/`dd` pairing and reading order are unchanged.

## 11. String slots (Copywriter)

| Slot | Where | Constraint |
| --- | --- | --- |
| `runOver.protected` | §6.3 | ≤ 14 chars uppercase-styled; means refuges protected by the backburn |
| `scrollCue.label` (optional) | §6.2 | Default none; if added, not announced on scroll |
| `toast.soaked` | §6.5 | No change; confirm no merged string |
| `title.controls.touch`, `title.prompt.touch` | §6.4 | No change; confirm the list matches the touch controls |

## 12. New config (M4.96)

```
// ART.ASH (M96-1)
ASH: { base: 0x3f3c39, floor: 0x37342f, dark: 0x2c2a28, patch: 0x6e6a65, fleck: 0x6e6a65,
  char: 0x1d1b1a, ember: 0x6a2a14, mottle: [0.15, 0.6], stubblePer: 3,
  fleckK: 0.15, fleckLo: 0.90, fleckHi: 0.97, patchFreq: 0.35, patchLo: 0.62, patchHi: 0.78, patchK: 0.6,
  stubble: 0x2a2725, stubbleH: [0.14, 0.30], warmNear: 0.5, warmFar: 3.0, warmMix: 0.55, warmEmit: 0.10,
  selfLight: [0.32, 0.12] }  // × (1 − n): calm front/back self-light, 0 at n = 1 (was selfLightFire: 0)
FLOOR_FAR: { aerialK: 0.6, bodyLerp: [0.35, 0.45] }          // M96-6 (fog cap = impostor fog)
GROUND_APRON_Z: [30, 40]                                       // M96-8
// FIRE_FX (M96-2, M96-3)
SHIMMER_AHEAD: 4, SHIMMER_BEHIND: 4, SHIMMER_TOP_M: 4, SHIMMER_AMP: 0.0006, SHIMMER_FREQ: 3,
SHIMMER_BAND: [-0.03, 0.05], SHIMMER_FEATHER: 0.015, SHIMMER_LUMA: [0.5, 1.0],
SHEET_BASE: { band: 0.18, erode: 0.10, noiseFreq: 5, jitterY: 0.15, jitterZ: 0.3 },
GLOW_STRIP: { col: 0xff6a2a, w: 2.8, h: 0.45, y: 0.08, z: -0.3, a: 0.30, aI: [0.6, 0.4] }, GLOWS_CAP: 120,
SPOT_TUFTS: { maxI: 0.35, x: [-0.20, 0, 0.22], w: [0.38, 0.45, 0.34], h: [0.65, 1.0, 0.80] },       // M96-18
STOP_COLLAPSE: { residual: 0.35, s: 2.0, nearM: 6, steam: 0xb8b4ae, steamA: 0.25, rmFadeMs: 300 },  // M96-21
// Props, water, foreground (M96-5, -7, -9)
ROCK_FIRE: { k: 0.3, mix: 0.85, tint: 0x2a2522, soot: 0x24211f }
PROP_FIRE: { lightK: 0.5, rimLo: 0.2, rimHi: 0.7, lumaCap: 0.8, shrubEm: [0.3, 0.5], crackFloor: 0, crackLo: 0.62, crackHi: 0.80, crackGain: 1.1 }  // shrubEm: burning shrub emissive (was 1.2 + 2·I)
WATER_FOAM: { edgeA: [0.25, 0.55], fleckA: 0.22, fireTint: 0.55, sizePx: [24, 48], graze: [0.08, 0.30], dist: [20, 45], glintFire: 0.5,
  backZ: [4, 16], backFres: 0.3, backDim: 0.6, backFog: 0.6 }  // back-slope water (behind the strip)
FG_TRUNK: { cullScale: 0.35, fadeTo: 0.65, minPx: 8 }
// Actors (M96-4, M96-10)
EMBER_CARRY: { haloK: 0.8, haloA: 0.42, haloAFade: 0.30, haloARfFade: 0.25, haloZ: -0.10, core: 0.08, coreFade: 0.06 }
OWLET_LOOK: { scale: 1.3, disc: 0xe2d6c2, discR: [0.080, 0.090], rim: [0.20, 0.20], pupilR: 0.042, eyeZ: 0.041,
  tuft: [0.026, 0.070], tuftCol: 0x2e2419, tuftSplay: 26, tuftY: 0.124, ride: 0.80 }
OWL_WING: { edge: 0x241a12, primary: 0x3b2e24, tip: 0x5a4a3c, fan: [-10, 16], primaryW: 0.020, holdS: 0.15 }
BANK_BURST: { a: 0.4, aReduced: 0.25, width: 0.05, moteK: 0.45 }  // refuge-banked rings on charcoal ash (was 0.85 / 0.45, 0.08, 0.6)
// RENDER3D (M96-13)
TITLE_GROUND_LINE: 0.86, TITLE_GROUND_LINE_SHORT: 0.93
```

CSS tokens: `--c-panel-opaque: rgba(13, 22, 28, 0.97)`, and `--title-prompt-scrim` 0.55 → 0.65.

## 13. Art and UI review gate (after-shots: High, Medium and Low; 1× and 2×; desktop 1280×720 and phone 390×844; calm and fire-lit)

Each after-shot is compared with its audit shot in `screens/`.

1. **Ash (M96-1).** `a-meadow-high-2x` (and its Medium and Low siblings) and `a-burnt-high-2x`.
   - The ground is charcoal (sample L\* 15–30), with soft mid-grey patches at no more than about 18%.
   - No speckled-snow area.
   - No pink-grey anywhere.
2. **Ash in fire (M96-1).** `a-stream-fire-high-2x`, `a-fire-stopped-high-2x`: the ash is darker than in the calm shot (no self-light), and there is a dull red-orange band within about 3 m of the still-burning cells only.
3. **Stubble (M96-1).** `a-meadow-high-2x`: low dark texture, no black spikes. The fox, rabbits and dashed meadow boundary separate from the ground at phone size.
4. **Far floor (M96-6).** `a-burnt-high-2x` y 550–650, `a-actor-medium-calm-2x`, `a-wide-high-s2-calm120-2x`, `a-actor-high-owl-2x`: no band behind the trees lighter than the crowns, and floor L\* ≤ crowns − 4.
5. **Frame bottom (M96-8).** `a-crop-bottomedge-high-2x` (seed 4, about 1,105 m): the bottom 4 px are ground-coloured on all tiers.
6. **Shimmer (M96-2).** `a-rock-fire-high-2x` (tree at x ≈ 300), `a-fire-stopped-high-2x`, `a-wide-high-s2-mid200-2x`, `a-crown-fire-high-2x`:
   - Trunks, ridges and terrain are crisp.
   - Haze shows only on the flame tops.
   - Medium, Low and reduced motion show none.
7. **Sheet bases (M96-3).** `a-rock-fire-high-2x` (y ≈ 910), `a-fire-close-high-2x`, `a-stream-fire-*`, `a-wide-high-s1-calm60-2x`: no straight horizontal flame base anywhere. The bases are ragged, and in the motion shots they don't swim.
8. **Glow strip (M96-3).** The same shots:
   - A low warm line under every burning stretch.
   - No bloom halo wider than the strip on High or Medium.
   - A dim ember line, not an orange bar, on Low.
9. **Hot rocks (M96-5).** `a-crop-hotprops-high-2x`, `a-fire-close-high-2x`, `a-stream-fire-*`, `a-actor-low-fire-2x`: sooty dark rocks with a warm fire-side rim. No salmon faces and no blown blobs.
10. **Logs (M96-5).** `a-meadow-high-2x`, `a-crop-hotprops-high-2x`: charcoal logs with thin glowing veins. No flat orange slab.
11. **Foam (M96-7).**
    - In fire (`a-stream-fire-high-2x`, `a-firebreak-high-2x`, `a-motion-fire-high-3-2x`, `a-stream-fire-high-m390`): no white paper or ice chunks, foam is tinted warm, and none near the camera on phone.
    - In calm (`a-meadow-high-2x`, `a-rock-fire-low-2x`): no white ribbon on back slopes, and the bank foam is still visible.
12. **Foreground trunk (M96-9).** `a-crop-line-high-2x`, `a-ui-howto-2x`, `a-actor-high-calm-2x`, `a-rock-fire-low-2x` (left edge): no hairline at any point, and in motion the trunk fades out rather than popping.
13. **Carried ember (M96-4).** `a-fire-stopped-high-zoom-2x`, `a-wide-high-s2-calm120-fox-2x`, `a-actor-low-fire-2x`, `a-meadow-high-2x`, `a-rock-fire-high-2x`:
    - The fox's face is visible.
    - A small bright core sits at the mouth.
    - A soft halo behind the head is smaller than the head.
    - Fading reads as smaller or dimmer at phone size.
    - Reduced flash shows no flicker.
14. **Owlets (M96-10).** `a-actor-high-calm-2x` (x 1320 and 1415) and `a-actor-medium-calm-2x`, calm and fire-lit, all tiers:
    - Two tufts, a pale face and two dark eye dots read at 1×.
    - None reads as a mushroom.
    - A riding owlet doesn't cover the fox's head or ears.
15. **Owl swoop (M96-10).** `a-crop-owl-swoop-high-2x`, `a-actor-medium-calm-2x`: spread wings with a dark leading edge and five separated dark primaries. It reads as a bird, not a smear.
16. **Title Settings (M96-11).** `a-ui-settings-2x`, `a-ui-settings-m390`:
    - No wordmark or menu text is legible through the panel.
    - The title column is at opacity 0.12 and inert.
    - It is restored on close, instantly under reduced motion.
17. **Pause Settings and sheets (M96-11).** `a-ui-pause-settings-2x` and the How to play and Goals sheets on m390: the HUD and title don't read through (panel 0.97), and the sheet backdrop still closes on tap.
18. **Scroll cue (M96-11).** The same three shots plus a scrolled-to-bottom pair:
    - The fade and chevron show while there is more content below.
    - They hide within 8 px of the bottom.
    - There is no cue when the content fits.
    - The Back button is fully visible and clickable at the bottom.
19. **Run-over (M96-12).** `a-ui-runover-2x`, `a-ui-runover-m390`, including with "Still sheltering": every label is on one line, and the value tops in each row are within 1 px.
20. **Title (M96-13).** `a-ui-title-2x` and phone portrait and landscape:
    - The fox and rabbit walk below the menu row, at least 24 px clear.
    - The prompt and "·" measure ≥ 4.5:1 (report the numbers).
21. **How to play (M96-13).** `a-ui-howto-m390`:
    - No focus box when opened by tap or on first launch.
    - A ring hugging the heading text when opened by keyboard.
    - Touch controls are listed on a coarse pointer from first load.
22. **Toasts (M96-14).** `a-ui-hud-fire-2x`, `a-ui-hud-fire-m390`: at most one Soaked row in every sampled frame, and it doesn't re-animate on refresh.
23. **Optional M96-18.** `a-crop-hotprops-high-2x`, `a-rock-fire-high-2x`: small spot fires read as 2–3 staggered flame tongues, not cones.
24. **Optional M96-21.** `a-stream-fire-high-2x`, `a-motion-fire-high-3-2x`:
    - After "Fire stopped", the flames sink to about 35% over about 2 s and still burn.
    - A steam puff rises at the bank.
    - Reduced motion: a fade with no shrink.
25. **Optional M96-17.** `a-stream-fire-low-2x`: no soft white balls at the flame base, and the source is recorded in `decisions.md`.
26. **Value ladder (all).** In every fire-lit shot, the only bloomed elements are the flame cores, the ember core, sparks and the sun (§1).
27. **No regression.** Calm water, fox readability, focus order, HUD contrast and the 2D renderer are unchanged from the baseline shots.
