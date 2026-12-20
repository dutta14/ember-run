# Ember Run — M3.5 Design Spec: Visual fidelity (art direction)

Inputs: [`GAME_DESIGN.md`](../../GAME_DESIGN.md) §4.1b (readable backburns), §4.2 (2.5D contract), §4.3 (colour journey), §7 D8 (*grounded stylized*), M3.5 roadmap row; [M3.5 architecture](architecture.md); [M2 design spec](../m2/design-spec.md) (rows, fog, light rig, pine, burn states, fire cards, smoke); [M3 design spec](../m3/design-spec.md) (format, reduced-motion/flash rules, loudness); `src/render/shared/palette.ts` (`FIXED`, `SKY`, `HAZE`, flame keys) and the 3D-only stops in `ThreeRenderer.ts` (`SKY3D`, `LAYERS3D`). Where a value already exists, this spec names it and states only the delta. Anything not mentioned is unchanged.

**North star:** *Firewatch's colour blocking, lit by a real fire, on an Alto evening.* Forms are true to life: pines droop, firs spire, aspens clump, ridges erode, flames lick and tear, and smoke billows and shears. Every surface is still painted in flat, deliberate value blocks, so nothing is photographic. The scene reads in three value planes: **pale sky and haze** at the back, **mid-value ridges and forest** in the middle, and **dark gameplay-row silhouettes** with **bright actors, ash and fire** on top.

**What's wrong today** (from `m2/screens/3d-01`, `3d-02` and `m3/screens/00–02`):
1. Trees are identical stacked cones with no species, no light direction, and no sway.
2. Ridges are flat paper cut-outs: one colour each, no slope and no AO.
3. Flames are tinted cards with soft blobs, and the wildfire and backburn differ mostly in height.
4. Near the fire, a single orange cast floods everything. The fox's orange sits on orange (1.42:1 against flame body), and the ash strip reads pink rather than grey-white.

**Art budget rules (apply everywhere)**
1. **Value before hue.** Each gameplay element has a guaranteed *luminance* relationship (§G), and hue is only a second channel.
2. **Cool means safe and controlled; warm means danger.** Refuges, water, backburn roots and the soaked fox stay cool even under the fire grade (§E.3 hue protection).
3. **One material per batch.** No new draw call unless it's listed in §F.2. The budget is ≤ 80 on High (today: 58).
4. **No textures from files.** Noise comes from ALU (`hash`, value noise, fbm) or from the existing generated 128² tileable noise. A 32³ LUT is the only new texture.
5. Every animated term has a **reduced-motion** and a **reduced-flash** answer in §H. No exceptions.

---

## 0. Conventions

- Units and axes as in M2 §0: metres, +x is the running direction, z = 0 is the gameplay plane, and negative z is behind it. Colours are **sRGB hex**. Shader maths is in linear space (`Color.setHex` converts).
- **`n`** is the shared fire nearness (`nearnessFromGap`, EMA τ 0.6 s). Every three-key table is evaluated with `lerp3(a, b, c, n)` (calm n = 0, approaching n = 0.5, under smoke n = 1), the same as M2.
- **`w`** is the sim wind speed in m/s (the HUD "Wind 2.6"). Its sign is the downwind direction. **`ŵ`** = `sign(w)`.
- **`H`** is the tree height (from the sim `Tree.H` or the backdrop hash). **`h`** = `y_local / H` ∈ [0, 1] (the vertex's normalised height).
- **Hash jitter** `j(id, k)` ∈ [0, 1) is `h01(treeId * 31 + k)`. Ranges are written `a…b`, which means `a + (b − a)·j`.
- **Easing names** are as in M2 §0. Durations are in ms or s.
- **Intensities** are pre-calibration values (`HEMI_CAL`, `SUN_CAL` still apply). The **calibration rule** (M2 §0) wins, *except* the contrast floors in §G, which are hard requirements.
- **Contrast** means the WCAG relative-luminance ratio, measured on the **final tone-mapped, graded framebuffer** (§G.3 probe), not on albedo.
- **Tier columns:** **H / M / L** = High / Medium / Low (`QUALITY`).

---

## A. Look targets: three reference moods

These three frames are the art bible. Every other value in this spec is tuned so the game lands on them at n = 0, 0.5 and 1. They replace M2 §3.2 and the `SKY3D` stops.

### A.1 Mood boards (in words)

| | **Calm forest** (n = 0) | **Fire approaching** (n = 0.5) | **Under the smoke** (n = 1) |
|---|---|---|---|
| Feeling | Cool early morning in a mountain valley. Long light from the right; mist pools in the distant valleys. | The sky behind you turns to rust. The sun goes copper, the haze thickens and the forest backs glow on the left. | A brown-red ceiling with a red disc of sun. The fire is the brightest thing in the world. Black trunks stand against orange; ash glows pale. |
| Reference | Firewatch "Day 1" teal-and-cream; Alto's Odyssey dawn | Firewatch "Day 76" smoke-orange | Firewatch "the fire" (rust ceiling, silhouetted pines), Alto sandstorm desaturation |
| Key light | Sun, ahead-right | Sun (weaker, warmer) plus firelight from the left | Firelight (key) from the left; the sun is a red fill |

### A.2 Sky, sun, fog and exposure

| Param | Calm (n = 0) | Approaching (n = 0.5) | Under smoke (n = 1) | Notes |
|---|---|---|---|---|
| Sky top (`SKY3D.top`) | `#35587a` | `#3b3256` | `#2a1420` | Cooler and bluer than M2 when calm, for more separation from the green forest |
| Sky mid (`SKY3D.mid`) | `#8fb0b4` | `#a87a70` | `#6e3428` | |
| Sky horizon (`SKY3D.horizon`) | `#f0dcb4` | `#f6a860` | `#ff7a2e` | |
| Sun disc colour / α | `#fff1d0` / 0.60 | `#ffc89a` / 0.45 | `#ff8a5a` / 0.35 | Smoke billboards still pass in front (M2 §3.6) |
| Sun disc radius | 4.5% viewH | 4.8% | 5.4% | The sun looks bigger through smoke because of the haze glow halo |
| Sun halo (new: soft additive disc 3× the radius) | `#fff1d0` α 0.10 | `#ffb070` α 0.18 | `#ff6a3a` α 0.24 | Same draw as the disc (second quad in the sky shader) |
| Cloud bands lit / shade (§C.5) | `#f4e8d8` / `#9fb0b8` | `#f6c49a` / `#8a6a70` | `#c8704a` / `#4a2a2a` | |
| Cloud band α | 0.55 | 0.45 | 0.20 (smoke replaces clouds) | |
| Directional sun colour | `#ffe2b8` | `#ffb070` | `#ff7848` | |
| Sun intensity | 1.80 | 1.25 | 0.60 | Smoke blots the sun |
| Hemi sky colour | `#c4dcd8` | `#d6b0a0` | `#9a6a70` | |
| Hemi ground colour | `#34442f` | `#4a3226` | `#3a1c16` | |
| Hemi intensity | 0.90 | 0.75 | 0.50 | |
| Fog colour | `#a8bcb4` | `#b88a74` | `#7a4a3e` | Replaces the `mid/horizon` mix |
| Fog `k` / `fogMax` | 0.010 / 0.72 | 0.013 / 0.76 | 0.017 / 0.82 | |
| Fog height scale `H0` (§C.4) | 40 m | 55 m | 80 m | Smoke fills higher |
| Sun in-scatter strength (§C.4) | 0.30 | 0.22 | 0.10 | |
| Grade | Calm LUT | 50/50 blend | Fire LUT | §E.3 |
| Tone-mapping exposure | 1.00 | 0.96 | 0.90 | Gives the flames headroom |
| Vignette α (§E.4) | 0.10 | 0.22 | 0.40 | |

Sun direction is unchanged: `normalize(+0.55, +0.42, +0.72)`.

### A.3 Value map (what has to be darkest and lightest)

| Plane | Calm luminance (L, 0–1) | Under smoke L | Rule |
|---|---|---|---|
| Sky and haze | 0.35–0.75 | 0.06–0.45 | Always lighter than the R1 ridge |
| Ridges R4 → R1 | 0.30 → 0.12 | 0.10 → 0.04 | Each layer is ≥ 12% darker than the one behind it |
| B2/B3 forest | 0.08–0.14 | 0.03–0.06 | |
| **Fox band** (§G.1: B1 and gameplay-row pixels behind the fox's screen box) | **≤ 0.055** | **≤ 0.035** | Hard cap, enforced by the understorey rule (§B.6) |
| Ground strip (unburnt) | 0.05–0.09 | 0.02–0.04 | |
| Fox body (lit) | ≈ 0.30 | ≈ 0.30–0.40 (firelit) | |
| Ash top | ≥ 0.45 | ≥ 0.40 | §G.2 |
| Rabbits | ≈ 0.59 | ≥ 0.45 | |
| Flame core | ≥ 0.85 (HDR, blooms) | same | Only wildfire cores bloom |

---

## B. Trees

### B.1 Species overview

There are 3 species × 3 variants (`variant = floor(j(id, 1)·3)`), built once as unit-height merged geometry by `treeKit.ts`. Each species is one `InstancedMesh` per row.

| | **Pine** (lodgepole/ponderosa) | **Fir** (subalpine) | **Aspen** (quaking) |
|---|---|---|---|
| Share in gameplay row / B1 / B2 / B3 | 55 / 50 / 45 / 40 % | 30 / 35 / 45 / 60 % | 15 / 15 / 10 / 0 % |
| Selection | `j(id, 0)` against the cumulative shares above | | |
| Placement exceptions | — | — | Never within 8 m of a refuge's x-span, and never within 6 m of another aspen in the gameplay row (pale trunks, §G.1) |
| Silhouette | Tall bare trunk; a crown of drooping, uneven whorls in the top 55% | A narrow spire with dense whorls from 12% H to the tip, ending in a sharp leader | A pale straight trunk; a rounded, clumped crown in the top 50% |
| H/W ratio (crown) | 2.6–3.2 | 4.2–5.0 | 1.6–2.0 |
| Height range (backdrop hash; gameplay uses sim H) | 9–16 m | 7–13 m | 6–10 m |
| Triangles (LOD0 / LOD1 / LOD2) | ≤ 360 / 140 / 48 | ≤ 300 / 120 / 40 | ≤ 340 / 130 / 44 |

LOD use: LOD0 in the gameplay row and B1; LOD1 in B2; LOD2 in B3. Low uses LOD1 everywhere (§F).

### B.2 Silhouette construction (unit height; `h` = local y)

**Pine.**
- **Trunk:** 6-sided, 3 height segments, `0 → 0.96`. Radius bottom `trunkW/2`, top `0.25·trunkW`. Root flare: the bottom ring × 1.35. Lean jitter: `±2.5°`.
- **Whorls:** `5 + floor(j·3)` tiers (5–7), spaced between `h = 0.42` and `0.97` with spacing jitter `±18%`.
  - Each whorl is an **8-sided drooping skirt** of 3 rings: **collar** at the trunk; **shoulder** at 55% radius, raised `+0.012`; **rim** at full radius, **dropped** `−0.035…−0.055` (the droop). Plus an underside fan back to the trunk.
  - Whorl radius `r_k = 0.16·(1 − 0.62·t_k)^0.85` (t_k = 0 bottom, 1 top) `× 0.85…1.15`.
  - Per-rim-vertex radial jitter `±22%` and y jitter `±0.012`, so the rim is ragged. Each whorl is yawed by `j·360°`.
  - **Gaps:** 1 in 3 trees drops one middle whorl (`j < 0.33`), so sky shows through. This is the key "real pine" read.
- **Leader:** 5-sided cone, `h 0.93 → 1.00`, radius 0.018.
- **Branch stubs** (charred only, `branchK`): 4 pairs at `h 0.45, 0.58, 0.71, 0.84`; 4-sided; length `0.6·r_k`; angled 20° *down*.

**Fir.**
- **Trunk:** 5-sided, `0 → 0.90`; radius bottom `trunkW/2`, top 0.2·trunkW.
- **Whorls:** `8 + floor(j·3)` tiers (8–10), spaced between `h = 0.10` and `0.96`.
  - 7-sided, 2-ring skirts: collar plus rim, with the rim dropped `−0.02`.
  - `r_k = 0.115·(1 − 0.85·t_k)` `× 0.92…1.08`, rim jitter `±12%`. Tight and regular, so the spire reads clean.
- **Leader:** `h 0.94 → 1.00`, radius 0.012.
- **Branch stubs:** 5 pairs from `h 0.2` to `0.8`, 15° down.

**Aspen.**
- **Trunk:** 6-sided, 4 segments, `0 → 0.78`, radius `0.8·trunkW/2` (slimmer). A gentle S-bend: x offset `0.015·sin(πh·1.5)`.
- **Two forks** at `h 0.55` and `0.66`: 5-sided, length 0.18, 35° up, opposite sides.
- **Crown:** `5 + floor(j·3)` **clumps** (5–7). Each is an icosahedron (detail 0, 20 tris), flattened y × 0.8, radius `0.07…0.11`.
  - Centres lie in an ellipsoid at `(0, 0.74, 0)` with radii `(0.17, 0.17, 0.12)`.
  - Per-vertex jitter `±18%`.
  - The lowest clump sits at `h ≥ 0.50`, so the crown is always above the fox band.
- **Branch stubs (charred):** the forks plus 3 pairs of twigs at the clump centres.

**All species:**
- Per-instance scale x/z `0.92…1.08`.
- Yaw `0…360°`.
- Every vertex carries `part` (0 trunk, 1 crown, 2 stub), `h`, `rimK` (0 at the collar → 1 at the rim, for the colour ramp and sway), and `clump` (aspen clump id for flutter phase).
- The M2 sim-tree z placement rule stays: the crown front edge is at z ≤ −0.3.

### B.3 Crown colour ramps (albedo; vertex colour × instance tint)

The crown colour per vertex is:

```
c = mix(inner, base, rimK)                // inside and toward the trunk is darker
c = mix(c, tip, smoothstep(0.55, 1.0, h) · 0.6 + rimK · 0.25)   // tips and upper whorls are lighter
c *= 0.85 + 0.15·j(id,2)                 // ±7.5% per-tree value jitter
// in the shader (lit):
sunK = saturate(dot(N, sunDir)) · (0.5 + 0.5·rimK)
c = mix(c, sunlit, sunK · 0.55 · sunIntensityNorm)
```

| Species | Base | Inner | Tip | Sunlit | Near-fire base (n = 1) | Near-fire tip |
|---|---|---|---|---|---|---|
| Pine | `#1f3a2c` | `#122219` | `#3f6a45` | `#8aa860` | `#1e1a16` | `#3a2a20` |
| Fir | `#18322e` | `#0e1f1c` | `#33605a` | `#7a9e7c` | `#191716` | `#302622` |
| Aspen | `#4a6a32` | `#2a3f1e` | `#7f9e48` | `#c4c86a` | `#2a2418` | `#4a3a26` |

- The near-fire columns replace the `lerp3(0x2f5a40, 0x3c4030, 0x2c1c18)` crown tint. Interpolate albedo by `n`; firelight (§D.6) supplies the orange, not the albedo.
- Fog is applied after lighting (M2 §2.2), so B2/B3 crowns naturally go blue-grey.
- **Crown translucency** (H/M): the backlit rim glows when a fire light is behind the crown relative to the camera.
  ```
  back  = saturate(dot(-V, L_fire)) · pow(1 - saturate(dot(N, V)), 2.0) · rimK
  c    += fireColor · back · 0.6 · lightAtten
  ```
  It's evaluated for the nearest 2 fire lights only (`uFireL[2]`). This is the "lit from within" look of crowns between you and the fire.

### B.4 Bark (fragment shader, `part = 0` and stubs)

Bark noise is in object space: `p = vec2(atan(z, x) · trunkR_m, y_m)`, so the pattern is the same scale on every tree.

| Species | Groove | Plate | Lit plate | Pattern |
|---|---|---|---|---|
| Pine | `#2a1c14` | `#4a3326` | `#6a4a36` | Vertical plates: `s = fbm(p · vec2(6.0, 1.2))`, then `groove = smoothstep(0.45, 0.55, s)`, giving deep furrows. Every 2.5 m there's a 0.15 m warmer band (`#5a3a28`), standing in for ponderosa "jigsaw" plates. |
| Fir | `#22191a` | `#3a302c` | `#56463e` | Smoother: `fbm(p · vec2(10.0, 2.0))`, threshold 0.6 (fine, shallow). Resin streak: 1 in 4 trees gets a thin `#7a5a2a` vertical line. |
| Aspen | `#2a2420` (lenticels) | `#cfc8b8` | `#e6e0d2` | Horizontal lenticels: `step(0.82, noise(p · vec2(3.0, 22.0)))`. Black base: `mix(plate, #2a2420, smoothstep(0.9, 0.0, y_m) · 0.85)` over the bottom 0.9 m. Near fire (n = 1), the plate goes to `#8a8078`. |

- The lit plate is used where `dot(N, sunDir) > 0.35`, so the plates catch the sun as flat blocks.
- **Charred bark** (all species): `#1b1716`, with the bark groove pattern reused as a **crack mask** for the M2 crack ramp. Cracks follow the bark instead of the M2 fbm, which is more believable.
- **Low tier:** no fragment noise. Use vertex colour stripes instead (alternate trunk faces `plate` / `groove`).

### B.5 Sway (vertex shader)

```
A      = kSpecies · |w| · (H / 10)                        // tip amplitude (m)
fall   = pow(h, 1.8) · mix(0.6, 1.0, rimK)                // trunk base fixed; rims move more
gust   = 0.65 + 0.35 · sin(2π·0.08·t − x · 0.08 / max(1, |w|) · 2π)   // gust wave rolls downwind
phase  = j(id, 3) · 2π
sway   = A · fall · gust · (0.35 + sin(2π·f·t + phase))   // biased downwind (never flips fully upwind)
pos.x += ŵ · sway
pos.z += 0.25 · A · fall · sin(2π·f·1.37·t + phase)       // slight elliptical orbit
```

| Species | `kSpecies` (m of tip travel per m/s of wind at H = 10 m) | Base frequency `f` | Extra |
|---|---|---|---|
| Pine | 0.030 | `0.32 · sqrt(10/H)` Hz | — |
| Fir | 0.022 | `0.38 · sqrt(10/H)` Hz | — |
| Aspen | 0.040 | `0.45 · sqrt(10/H)` Hz | **Leaf flutter** on crown verts: `±0.012 m · sin(2π·2.6·t + clump·1.7)` in x and y, whatever the wind (aspens tremble). |

- **Worked example:** with w = 3 m/s, a 12 m pine's tip moves about 0.11 m, peak to peak about 0.15 m (`sway` swings between −0.65A and +1.35A). That's readable but calm.
- **Fire indraft:** within 25 m of a burning column, crowns lean toward the fire by `1.5° · heat01` (a static bend, eased with τ 0.8 s). Fire pulls air in, and this sells it without extra particles.
- **Burning trees:** sway amplitude × 1.6 and frequency × 1.3, from convective turbulence.
- **Charred trees:** sway × 0.3, so the skeletons are nearly rigid.
- **Backdrop rows** use the same function with `t` offset by row. B3 gets amplitude × 0.5, because distance hides it.
- **Reduced motion:** see §H.

### B.6 Understorey rule (protects the fox band)

Real forests are darkest at the base. Encode it, which also enforces §G.1:
- For **B1, B2 and gameplay-row trees** (all parts), multiply albedo by `mix(0.55, 1.0, smoothstep(0.0, 2.6, y_m))`. That's the world height above the tree's ground, not `h`.
- **Fog on B1 fragments below 2.6 m** is capped at `0.10`. Without the cap, fog would lift these pixels into the fox band.
- **Firelight on B1 below 2.6 m** is × 0.6. Fire still rims the trunks, but the band stays dark.

### B.7 Burn stages

The four stages are driven by `aScorch` (new, from the layer heat), the existing ignition wipe `p`, `burnFrac b`, and `ageS`.

| Stage | Trigger | Timing | Crown albedo | Crown emissive | Bark | Geometry |
|---|---|---|---|---|---|---|
| **1. Green** | — | — | §B.3 | 0 | §B.4 | Full crown |
| **2. Scorched** | `aScorch = smoothstep(0.15, 0.7, heat01)`, eased **up** with τ 1.5 s and **never decreasing** (browning is permanent) | Usually 2–6 s before ignition; it may stop partway if the fire stops at a gap (the tree stays browned, which is a nice tell) | Bottom-up wipe: a vertex is scorched when `h < aScorch·1.2`. Its colour goes to `mix(green, scorch, aScorch)`, where scorch is pine `#6b5a2e` → `#8a5a2a` (top of the wipe is rust), fir `#5a4a2a` → `#7a4a26`, aspen `#9a7a2a` → `#a8602a`. Desaturate the remainder by `0.4·aScorch`. | Faint: `#ff6a20 × 0.08·aScorch` on `rimK > 0.7`, from radiant heat | Unchanged | Full; sway × `(1 + 0.3·aScorch)` |
| **3. Burning** | Canopy cell ignites. The M2 **igniting** wipe (1.2 s, bottom-up) runs from the scorched colour, not from green. | Until the cell is burnt | M2: `mix(#3a2418, #1b1716, b)` | M2 inner glow `#ff6a20 × (0.6 + 0.8·I)` on undersides and inner faces (`rimK < 0.5`: × 1.0; rims: × 0.4); flicker §D.6 | `mix(bark, #1b1716, b)`, with M2 cracks starting at `b > 0.5` | Crown radius × `(1 − 0.45·b)`. Rim vertices drop 0.02·H·b (needles curling). |
| **4. Charred** | Cell burnt | M2 collapse 0.9 s (`easeInOutSine`), then cracks cool over **14 s** (`FIRE_FX.CRACK_COOL_S`) | Crown scales to 0 toward each whorl/clump base | M2 crack ramp `#ffb060 → #ff5a1e → #8a1a10 → 0`, masked by bark grooves (§B.4) | `#1b1716`, radius × 0.8, height × 0.92 | Species stubs (`branchK` 0 → 1 over the collapse). Pine stubs angle down, fir stubs are shorter and denser, and aspen keeps its forks. |
| **Cold** | ageS > 14 | — | — | 0 | `#1b1716`, lit plate `#2e2826` (charcoal still catches the sun as a dull sheen) | Skeleton |

- **Backdrop B1 proxy** (M2 §5.6) uses the same stages, with `aScorch` from the distance to the front: `smoothstep(18, 4, x − frontX)`.
- **B2** gets scorched and burning tint only (no geometry change).
- **B3** gets tint only.

### B.8 Far canopy impostor band (R1 crest)

A single strip mesh (geometry, not a texture) along the R1 crest:
- A sawtooth of tree tips: spacing `3…5 m`, tip height `8…14 m` above the crest, and every 3rd tip rounded (an aspen clump: 3-vertex arc).
- The base is buried 4 m below the crest. About 2 triangles per tip.
- Colour is the R1 layer colour × 0.82, after aerial perspective (§C.3), so it reads as forest on the ridge.
- 1 draw call, built per 256 m chunk.

---

## C. Hills and terrain

### C.1 Ridge layers (replaces M2 §2.1 R1–R3; adds R4)

Each ridge is a **heightfield strip**: a grid of `nx × 6` vertices.
- **Rows:** z = front edge, 25% toward the crest, crest, crest + 6%, back slope, and back base. Depth is `0.12 × layer z`.
- **Displacement:** the crest row is displaced by the noise below, the rows in front fall off with `smoothstep`, and the back rows drop away. This gives real slope normals.
- **Shading:** flat (faceted), lit by sun and hemi, with fog off and aerial perspective in the material (§C.3).

| Layer | z (m) | Height above trend | Noise character | Wavelength | Octaves / gain / lacunarity | x spacing | Notes |
|---|---|---|---|---|---|---|---|
| **R4** far range (new) | −420 | 110–200 m | **Ridged multifractal**: `1 − |fbm|`, squared, giving sharp crests and saddles | 340 m | 4 / 0.50 / 2.1 | 10 m | Snowless, faint and blue. Peaks at 2–3 per screen width. |
| **R3** mountains | −320 | 70–140 m | 60% ridged + 40% fbm | 260 m | 4 / 0.48 / 2.0 | 8 m | |
| **R2** mid ridges | −200 | 40–80 m | **Domain-warped fbm**: warp offset `0.35λ · fbm(x/λ·0.5)`, giving uneven shoulders and spurs | 160 m | 4 / 0.45 / 2.0 | 6 m | Sparse pine tips (M2) become fir-spire silhouettes (LOD2) |
| **R1** near ridge | −110 | 18–40 m | Smooth rolling fbm plus a gentle terrace: `h += 0.08·sin(h·0.6)` | 90 m | 3 / 0.45 / 2.0 | 4 m | Carries the canopy impostor (§B.8) |

### C.2 Slope shading and AO (ridge and back-floor fragment)

```
slope = 1 - N.y                                  // 0 flat, 1 vertical
rock  = smoothstep(0.35, 0.55, slope + (noise(p·0.05) - 0.5)·0.15)   // ragged rock boundary
alb   = mix(flatCol, rockCol, rock)
alb   = mix(alb, crestCol, smoothstep(0.85, 1.0, crestK) · (1 - rock))  // dry grass on crests
ao    = 1 - 0.28 · saturate(-curv · 4.0)        // per-vertex concavity from the 2D second derivative
alb  *= ao
```

| Layer | `flatCol` (needles and grass) | `rockCol` | `crestCol` | Shade-side multiplier (`dot(N, sun) < 0`) |
|---|---|---|---|---|
| R4 | `#5a7468` | `#6e7c80` | `#7a8a78` | 0.78 |
| R3 | `#46604e` | `#5e686a` | `#6a7a5a` | 0.74 |
| R2 | `#34503c` | `#525a58` | `#5e7048` | 0.70 |
| R1 | `#2a4432` | `#4a4e4a` | `#52683e` | 0.66 |
| Back floor (z −3 → −70) | `#2e4630` / litter `#4a3a26` | `#4a4844` | — | 0.70 |

- **Near fire:** the flat and crest colours mix toward `#3a2a22` by `0.6·n`. Rock is unchanged, so rock faces read grey against browned slopes.
- **Fire glow on ridges** (H/M): faces whose x is within ±80 m of `frontX` get `+ #ff6a2a × 0.22 · n · saturate(N.x·−0.6 + 0.4) · (1 − aerial)`. That's a warm wash on slopes facing the fire.

### C.3 Aerial perspective (per layer; replaces M1 `DEPTH_WEIGHT` for 3D)

```
lit   = shade(alb)                                 // sun + hemi
grey  = dot(lit, vec3(0.2126, 0.7152, 0.0722))
lit   = mix(lit, vec3(grey), desat)
lit   = mix(lit, fogCol + inscatter, tint)
```

| Layer | `desat` calm → n = 1 | `tint` (toward fog colour) calm → n = 1 | Final calm colour ≈ | Final n = 1 ≈ |
|---|---|---|---|---|
| R4 | 0.70 → 0.80 | 0.80 → 0.90 | `#9cb2b0` | `#7a5048` |
| R3 | 0.55 → 0.70 | 0.62 → 0.78 | `#7e9a94` | `#6a4038` |
| R2 | 0.40 → 0.60 | 0.45 → 0.65 | `#5e7a6c` | `#56322c` |
| R1 | 0.28 → 0.50 | 0.28 → 0.50 | `#3e5a48` | `#42241f` |
| Canopy impostor | as R1 | as R1 × 0.82 | `#334a3c` | `#361d19` |

Checks: each layer is ≥ 12% darker (in L) than the one behind it in both moods (§A.3). The sky horizon is lighter than R4 in all moods.

### C.4 Height and distance fog (materials.ts upgrade; all lit, fogged materials)

```
depth    = max(0, -worldPos.z - 2.0)
heightK  = mix(1.0, exp(-max(0, worldPos.y - groundY) / H0), 0.5)    // denser in valleys
fogF     = min(fogMax, 1 - exp(-k · depth)) · heightK
toSun    = max(0, dot(normalize(worldPos - camPos), sunDir))
inscat   = sunColor · pow(toSun, 8.0) · inscatterK
color    = mix(color, fogColor + inscat, fogF)
```

- `groundY` is the M2 low-passed ground height at x.
- `k`, `fogMax`, `H0` and `inscatterK` come from §A.2.
- **Valley mist** (calm only, H/M): `fogF += 0.10 · (1 − n) · exp(−max(0, y − groundY) / 6)` on R1/R2. That's soft white mist pooled at the ridge feet. It fades out as n rises, and smoke takes over.
- **Smoke tint near the front:** `fogColor = mix(fogColor, #5a3a34, 0.35 · smoothstep(40, 0, |x − frontX|) · n)`, so the fog thickens and browns over the burning section.

### C.5 Sky cloud bands (sky.ts)

- Two horizontal bands in the sky shader, at screen y **18–28%** and **34–42%** (feathered 30%).
- Shape: `fbm(vec2(u·2.2 + t·0.004·ŵ, v·6.0))`, with 4 octaves. Threshold `smoothstep(0.48, 0.62, f)`.
- **Two-tone lighting:** the lit colour on the sun side (the upper edge of each puff, `∂f/∂v < 0`) and the shade colour on the underside (§A.2). Sun-side lit colour × `(1 + 0.25·toSun)` near the disc.
- Parallax: 0.01 of camera x. Drift: `0.004 uv/s · ŵ`.
- Low tier: one band, a static gradient smear, no fbm.

### C.6 Ground strip, floor and apron detail

- **Litter shader** (gameplay strip, back floor to z −16, apron):
  - `m1 = fbm(xz · 1.2)` and `m2 = noise(xz · 6.5)`, mixed as `mix(grass, litter, smoothstep(0.45, 0.65, m1))`.
  - Then `mix(.., soil, smoothstep(0.7, 0.8, m2) · 0.5)`.
  - Unburnt **calm** colours: grass `#3e5636`, needle litter `#4a3a26`, soil `#2e241c`. Ground body is `#2a3c2c`.
  - **Near** (n = 1): grass `#3a2a22`, litter `#3e2a1e`, soil `#241a14`.
  - These replace `TERRAIN_COLORS.groundTop` / `grass` for 3D only. They're deliberately darker than M2 (`#5b7a4f`) for the fox band.
- **Slope tint** on the gameplay strip: faces with `slope > 0.35` mix toward `#4a4844` by 40% (exposed rock and soil on climbs).
- **Ash strip** (M3 kept): §G.2 colours, plus an ash detail texture:
  - `ash = mix(#c4beb4, #a8a198, noise(xz·3.0))`, with stubble specks `#141110` where `noise(xz·14.0) > 0.86`.
  - Smoulder: `#ff7a2e × (1 − ageS/8)` where `noise(xz·5.0 + t·0.1) > 0.9` (fresh ash only).
- **Baked trunk AO** (M2 §3.5): unchanged, and also applied around props (§C.7) at 0.6 m and 10%.

### C.7 Props (instanced, deterministic per 64 m chunk; `props.ts`)

| Prop | Rows / z | Density | Scale | Geometry | Colours (calm → n = 1) | Rules |
|---|---|---|---|---|---|---|
| **Boulder** | Back strip z −2.6 … −1.6; back floor z −3 … −20 | 1 per 9–16 m (strip), 1 per 6–10 m (floor) | 0.3–0.9 m (strip), 0.6–1.8 m (floor) | Icosahedron detail 0, y × 0.6, per-vertex jitter ±18% (≈ 20 tris) | Top `#8a867c`, sides `#5a5852`, base `#3a3834`. Moss on the top 30% (calm only): `#4a5a3a`. → `#5a524c` / `#3e3834` / `#2a2420` | Partly sunk (25%). Gets the `rock` slope-shade rules. |
| **Rock cluster** | Back floor | 1 per 30–50 m | 3–5 small boulders within 1.5 m | as above | as above | — |
| **Fallen log** | Back strip z −2.4 … −3.0 only; back floor | 1 per 35–60 m (strip), 1 per 20–35 m (floor) | Length 2.2–4.5 m, radius 0.18–0.30 m | 6-sided cylinder, 2 segments, end caps showing growth rings (`#6a4a36` centre) | Bark `#4a3326` (pine bark shader, H/M), moss streak on top `#4a5a3a`. → `#2a1c14` | Yaw within ±25° of the x-axis. **Burns:** shares the column burn state, goes charcoal with M2 cracks, and never shows flame cards (keeps the draw count). |
| **Stump** | Back strip and floor | 1 per 25–40 m | H 0.3–0.6 m, r 0.15–0.25 m | 6-sided, top cap with rings | Bark plus top `#8a6a48` | — |

**Readability guardrail:** no prop within `z ∈ [−1.5, +3.0]`. Nothing new appears on the run line, so a log can never read as "jump this". No prop within 6 m of a refuge's x-span, and no log within 10 m of a stream bank. The foreground apron props stay as in M2 §2.3.

---

## D. Fire

### D.1 Flame colour ramps by temperature

The flame shader computes **temperature `T` ∈ [0, 1]** per fragment (§D.2) and looks it up in a 1×64 ramp. There's one ramp row per kind, packed in a 2×64 texture, so the batch keeps a single material.

**Wildfire ramp** (replaces the M2 ramp; T = 1 is hottest):

| T | 1.00 | 0.85 | 0.70 | 0.55 | 0.40 | 0.25 | 0.12 | 0.00 |
|---|---|---|---|---|---|---|---|---|
| Colour | `#fffbe8` | `#fff0b0` | `#ffd36b` | `#ffad42` | `#ff8a2a` | `#e2462a` | `#9a2a1c` | `#3a2a28` (soot) |
| α | 1.0 | 1.0 | 0.95 | 0.9 | 0.85 | 0.7 | 0.4 | 0.0 |

HDR: `rgb *= 1.0 + 1.8·T²`. Only T > 0.75 crosses the bloom threshold (0.82), so cores bloom and bodies don't.

**Backburn ramp** (a controlled, low-intensity burn; it **must never be confused** with the wildfire):

| T | 1.00 | 0.80 | 0.60 | 0.40 | 0.20 | 0.00 |
|---|---|---|---|---|---|---|
| Colour | `#ffd890` | `#ffb560` | `#f08a3a` | `#c25a26` | `#7a3a20` | `#b8b0a4` (pale smoke) |
| α | 0.85 | 0.85 | 0.8 | 0.65 | 0.35 | 0.0 |

- HDR: `rgb *= 1.0 + 0.25·T`. The peak stays **below** the bloom threshold, so **a backburn never blooms**.
- **Blue root:** fragments with `uv.y < 0.10` and `T > 0.5` mix toward `#7fb8d8` by `0.55·(1 − uv.y/0.10)`. That's the clean-combustion blue base of a real low grass fire, and it doubles as the "cool means controlled" colour language.

Distinction is carried by **five channels**, because the two ramps are close in luminance (1.01:1 at the body):

| Channel | Wildfire | Backburn |
|---|---|---|
| Height | M2 heights, × 1.1 | × **0.45** |
| Core | White-yellow, blooms | No white, no bloom |
| Root | Red-orange | **Blue line** |
| Motion | Tall tongues tearing upward (§D.2) | Low, lazy, leaning **downwind 35°** with the M3 chevron flicker |
| Smoke | Dark, billowing column | Thin and pale (`#c8c0b4`), and low |

### D.2 Flame shape (flame.ts; same batched cylindrical quads)

```
// uv: x ∈ [-1,1] across, y ∈ [0,1] up; s = per-card seed; Hm = card height (m)
q      = vec2(uv.x · w_m, uv.y · Hm)                          // metres
warp   = vec2(fbm(q·0.9 + vec2(s, -t·Vs·0.6)), fbm(q·0.9 + vec2(s+7., -t·Vs·0.6))) - 0.5
q2     = q + warp · Wk
f      = fbm(q2 · vec2(Tx, Ty) + vec2(s, -t·Vs))              // 3 octaves (H), 2 (M)
profile= (1 - uv.y)^0.7 · (1 + 0.25·sin(π·min(uv.y·2.0,1.0)))  // taper with a bulge at 25%
edge   = profile - abs(uv.x + lean(uv.y))                      // width envelope
tongue = smoothstep(0.0, 0.25, edge + (f - 0.5)·0.55 - uv.y·0.35)
tear   = step(0.62, uv.y) · smoothstep(0.55, 0.75, f) · 0.6     // detached tongues near the top
shape  = saturate(tongue - tear)
T      = saturate(shape · (1.25 - uv.y) · (0.8 + 0.4·I))       // I = cell intensity
alpha  = ramp.a(T) · shape · tierAlpha
lean(y)= y² · w · 0.12 · ŵ                                      // downwind bend (M2); backburn: y · tan(35°) · ŵ
```

| Param | Wildfire | Backburn |
|---|---|---|
| Card heights (ground / shrub / canopy / plume) | 1.2–1.8 / 2.0–3.0 / 4.0–6.5 / 1.6H m | × 0.45 (no canopy or plume cards: backburns are ground fire) |
| Width `w_m` | 0.7 / 1.0 / 2.0 / 3.0 m | × 1.2 (wider and lower) |
| Turbulence scale `Tx, Ty` (cycles/m) | 1.8, 1.1 | 1.2, 0.8 |
| Scroll speed `Vs` (m/s upward) | 2.2 (3.4 for the 2nd octave) | 1.4 |
| Domain warp `Wk` (m) | 0.22 | 0.12 |
| Tear threshold | 0.62 (tongues break off) | Off |
| Brightness flicker | `× (0.88 + 0.12·noise(t·9 + s))` (7–11 Hz) | `× (0.92 + 0.08·noise(t·5 + s))` |
| Layering | Alpha body (normal blend) + additive core pass in the **same** draw (premultiplied: `rgb·α`, `α·(1 − 0.6·T)`), so cores add and bodies occlude | Alpha only |

- The **front wall**, **foreground licks** and **base glow** from M2 §5.2 are kept with the new shader.
- **Gutter at the gap** (M3): when the front hits burnt ground, the wall's `I` drops with an `easeInQuad` over 1.2 s, tear goes to 0, and `Vs` × 0.6. The flames visibly lose energy before going out.

### D.3 Embers (spark pool; M2 §5.3 delta)

| Param | Value |
|---|---|
| Size | 0.04–0.10 m (core). Never below 2 px. |
| **Motion streak** | Quad stretched along screen-space velocity. Length = `|v|·0.035 s`, aspect ≤ 4:1, tail α → 0. (H/M; Low uses round points.) |
| Lifetime | Random `1.2 + 2.3·j³` s (most are short, a few linger) |
| Rise | 1.5–4.0 m/s, decaying `× exp(−age/2.5)` (buoyancy fades) |
| Drift | x = `w·(0.6 + 0.4·age)` m/s (sheared downwind) |
| Curl turbulence | 2D curl noise, 0.6 m/s at a spatial scale of 1.5 m and 1.5 Hz. Embers spiral upward, not in straight lines. |
| Colour over life | `#fff1c2` (0) → `#ffb04a` (0.25) → `#e0522a` (0.6) → `#6a1a10` (0.9) → α 0. HDR × 1.6 at birth, × 1.0 by 0.25. |
| Twinkle | α × `(0.75 + 0.25·noise(t·14 + id))` (H/M) |
| **Long fliers** | 8% of spawns: life 4–5.5 s, drift × 1.8, carried 15–25 m downwind. They foreshadow spot fires without being gameplay. |
| Backburn embers | Spawn × 0.25, life × 0.5, colour capped at `#ffb04a` |
| Pickup and carried embers (`FIXED.drift*`) | Unchanged (gameplay objects are never restyled) |

### D.4 Smoke (smoke pool; M2 §5.5 delta)

Two-tone lighting per puff:

```
up      = uv.y·0.6 + (1 - dist_from_centre)·0.4                // fake sphere normal
skyLit  = mix(smokeShade, smokeTop, smoothstep(0.35, 0.95, up))
fireK   = saturate(1 - heightAboveGround / 30) · meanFireI · (H/M: × lightAtten of nearest fire light)
under   = fireCol · fireK · (1 - up)^1.5 · 1.2
dens    = noise·disc · (0.6 + 0.4·ageK)                         // older puffs are thicker
color   = (skyLit + under) · (1 - 0.35·dens)                    // self-shadowing: dense cores darken
alpha   = dens · lifeAlpha · maxAlpha
```

| Colour | Calm (n = 0) | n = 1 |
|---|---|---|
| `smokeTop` (sky-lit tops) | `#b8b4ae` | `#6a5452` |
| `smokeShade` (body) | `#5a5250` | `#2b2224` |
| `fireCol` (underlight) | `#ff8a3d` | `#ff7a2a` |

| Element | Size over life | Growth | Rise | Wind shear | Life | Max α (calm → n = 1) |
|---|---|---|---|---|---|---|
| **Column** | r0 = 3 m | `r = r0·(1 + 2.2·age^0.6)` (≈ 6 → 18 m) | `3.5 m/s · exp(−y/45)`, reaching 70 m (`PLUME_HEIGHT`) | x += `w·(0.4 + y/25)` m/s: the column leans over, then streams downwind | 10–14 s | 0.45 → 0.65 |
| Per-cell | r0 = 0.8 m | `(1 + 2.0·age^0.6)` | 1.0 m/s | `w·0.6` | 3–5 s | 0.30 → 0.40 |
| Smoulder wisps | 0.4 m | `(1 + 1.5·age^0.6)` | 0.6 m/s | `w·0.4` | 2–3 s | 0.25, colour `#8a837c` |
| **Backburn smoke** | 0.6 m | `(1 + 1.6·age^0.6)` | 0.8 m/s | `w·0.8` (lies low) | 3–4 s | 0.22, colour `#c8c0b4`, no underlight |
| Sky haze sheets | 30 × 12 m | — | — | `w·0.4` | 20 s | `0.15·n` |

- Puff rotation is ±0.1 rad/s (H/M) and noise scroll is 0.05 uv/s, both as in M2.
- **Fire stopped** (M3): the column colour lerps `smokeShade → #8a837c` and `smokeTop → #c8c0b4` over 3 s (`easeOutSine`), and the spawn rate → 0 over 4 s.

### D.5 Firelight colour and flicker (M2 §3.3 delta)

| Param | Value |
|---|---|
| Colour: ground / shrub / canopy | `#ff8a3d` / `#ff7a2a` / `#ff6a20` |
| Colour: backburn | `#ffb060` (yellower, reads "controlled"; M2 value nudged) |
| Intensity | M2 values × 1.15 (the scene is darker now) |
| `distance` / `decay` | **32 m** / 2 (up from 26, so light reaches B1 crowns and the ridge foot) |
| Flicker | `I × (0.78 + 0.22·fbm(t·6 + seed))` × breathing `(1 + 0.06·sin(2π·0.4t))`. Lights in the same cluster share the seed, so they don't strobe against each other. |
| Reach | Crowns (§B.3 translucency plus Lambert), bark, ridges (§C.2 wash), props, smoke underlight (§D.4) and ground. The fox and rabbits are unchanged (rim, M2 §3.4). |
| Ash | Firelight on ash fragments × **0.45**, then a chroma clamp (§G.2) |

### D.6 Burning-crown glow flicker

The M2 inner-glow flicker `0.85 + 0.15·noise(t·9 + x)` stays. Add a **slow surge** `× (1 + 0.2·smoothstep(0.6, 1.0, noise(t·0.7 + x)))`, so crowns visibly flare and settle, which is a real crown-fire rhythm.

### D.7 God rays (post.ts; **High only**)

Screen-space radial blur (GPU Gems 3 ch. 13 style) at **half resolution**, composited additively:

| Param | Value |
|---|---|
| Source position | At n < 0.6, the sun disc. At n ≥ 0.6, it lerps (over n 0.6 → 0.85) to the screen position of the brightest fire cluster (clamped 10% inside the frame). |
| Occlusion mask | Pixels with luminance > 0.70 **and** depth = sky or flame; everything else (trees, smoke, ridges) is black. Trees and smoke cut the shafts. |
| Samples / decay / density / weight / exposure | 24 / 0.94 / 0.80 / `0.35·(0.2 + 0.8·smokeDensity)` / 0.22 |
| Tint | Calm `#fff1d0`, fire `#ff9a5a` (lerp by n) |
| `smokeDensity` | Mean α of the column puffs on screen, EMA τ 0.5 s |
| Off when | The source is off screen by > 20% of the width, or the inset pass is running |

---

## E. Lighting and grade

### E.1 Sun and hemisphere

Values come from §A.2, which replaces M2 §3.2 and the `applyAtmosphere` hex triples. The rig is unchanged (1 hemi, 1 sun, and the fire light pool).

### E.2 Shadows

| | High | Medium | Low |
|---|---|---|---|
| Method | 1 × `DirectionalLight` shadow map **1024²**, `PCFSoftShadowMap` | Instanced blob decals (M2 §3.5) | Blob decals for the **fox and rabbits only** |
| Casters | Gameplay-row and B1 trees, the fox, rabbits, props (not B2/B3, ridges, flames or smoke) | Fox, rabbits, gameplay trees (ellipse 0.9·crown radius × 0.35, offset along the sun) | Fox, rabbits |
| Receivers | Ground strip, back floor to z −16, props, trunks | Ground | Ground |
| Frustum | Ortho, fitted to the view: x `[camX − 32, camX + 32]`, y 0–24 m, near/far fitted. Texel snapped to stop shimmering. | — | — |
| Softness | `shadow.radius 3`, `blurSamples 8`, `bias −0.0004`, `normalBias 0.02` | Decal edge `(1 − r)²` | Same |
| Shadow strength (`shadow.intensity`) | 0.55 calm → 0.30 at n = 1 (smoke diffuses the sun) | Decal α `0.38 − 0.16·n` (M2) | Same |
| Firelight shadows | None (point lights never cast) | — | — |

### E.3 Colour grade: procedural 32³ LUT (grade.ts)

Built once per LUT in code, applied in the post chain **after** tone mapping and **before** the vignette. The blend factor is `g = smoothstep(0.1, 0.9, n)`, so the calm grade holds for longer.

Per-colour pipeline used to bake each LUT entry (input is display-referred sRGB):

```
l   = luma(c)
// split-tone
sh  = smoothstep(0.45, 0.0, l);  hi = smoothstep(0.55, 1.0, l);  md = 1 - sh - hi
c   = c · (1 + (shadowTint - 0.5)·2·sh·sStr + (midTint - 0.5)·2·md·mStr + (hiTint - 0.5)·2·hi·hStr)
c   = lift + c·(1 - lift)                                            // lifted blacks (painterly)
c   = (c - 0.5)·contrast + 0.5                                       // around mid grey
c   = mix(vec3(luma(c)), c, saturation)
// hue protection (keeps "cool means safe" under the warm grade)
hp  = cyanTeal(c) : 1 at hue 175–205°, feathered 20° → apply only (1 - 0.7·hp) of the tint delta
```

| Param | **Calm LUT** | **Fire LUT** |
|---|---|---|
| Shadow tint / strength | `#2a4a5a` (cool teal) / 0.35 | `#3a1a2a` (plum) / 0.45 |
| Mid tint / strength | `#f6efe4` (warm paper) / 0.15 | `#ffcfa8` (amber) / 0.30 |
| Highlight tint / strength | `#ffe6c0` (cream) / 0.25 | `#ffc890` (peach) / 0.35 |
| Lift (black floor) | 0.030 | 0.040 |
| Contrast | 1.06 | 1.12 |
| Saturation | 0.92 (painterly mute) | 1.04 (but see protection) |
| Hue protection | Cyan/teal 0.7 | Cyan/teal 0.7, and **neutral greys with L > 0.45 keep ≥ 70% neutrality** (ash and rabbits stay pale, §G.2) |

Unit tests (architecture): monotonic in luma for every hue row, output in [0, 1], and the identity check `LUT(mid grey) ≈ mid grey ± 0.04` for calm.

**Tone mapping:** keep **`NeutralToneMapping`** (the M2 §3.6 decision). The architecture's "ACES filmic" curve would shift oranges toward yellow and wash out the two-ramp fire distinction. The LUT's contrast and lift supply the filmic feel instead. Exposure follows §A.2.

### E.4 Vignette

The colour lerps from `#0d1a1e` (calm, cool) to `#1a0806` (fire, M2). α comes from §A.2, `0.10 + 0.30·smoothstep(0.2, 1.0, n)`. Centre stays at (60%, 50%). The shape is an ellipse with aspect 1.3, inner radius 0.45 and outer radius 1.05 (in normalised half-diagonal units), with a `smoothstep` falloff. The M3 near-miss pulse stacks on top, unchanged.

### E.5 Bloom

M2 §5.8 values stay. The threshold is unchanged at 0.82 (High), and the new HDR multipliers (§D.1) are tuned so only wildfire cores, ember births, spot-fire arcs and the refuge banked bloom cross it.

---

## F. Tiers

### F.1 Feature matrix

| Feature | High | Medium | Low |
|---|---|---|---|
| Tree species | 3 | 3 | 3 |
| Tree LOD (gameplay+B1 / B2 / B3) | 0 / 1 / 2 | 0 / 1 / 2 | 1 / 2 / 2 |
| Tree density (backdrop rows) | 100% | 85% | 60% |
| Sway | Full, plus aspen flutter and gusts | Full, no z-orbit | Pine and fir only, no gusts |
| Bark noise | Fragment fbm | Fragment, 1 octave | Vertex stripes |
| Crown translucency | 2 lights | 1 light | Off |
| Scorch stage | ✓ | ✓ | ✓ (colour only) |
| Ridge layers | 4 (R4–R1) | 4 | 3 (no R4) |
| Valley mist | ✓ | ✓ | Off |
| Cloud bands | 2 fbm | 2 fbm (3 octaves) | 1 static |
| Ground litter shader | 2 noise layers | 1 layer | Vertex colour only |
| Props | 100% | 70% | 40%, boulders only |
| Flame shader | 3 oct + warp + tear + additive core | 2 oct + warp, no tear | Mask × 1 scrolling noise + ramp (both kinds keep their ramps, height and root) |
| Ember streaks / curl / twinkle | ✓ ✓ ✓ | ✓ ✓ ✗ | ✗ ✗ ✗ (round points, straight rise) |
| Smoke two-tone / self-shadow / rotation | ✓ ✓ ✓ | ✓ ✓ ✓ | ✓ ✗ ✗ |
| Firelight on crowns and ridges | ✓ | ✓ | Emissive only (M2) |
| Shadows | 1024 map | Blobs | Fox and rabbit blobs |
| God rays | ✓ (half-res) | ✗ | ✗ |
| Grade LUT | ✓ | ✓ | ✗ (palette-only path as M2; vignette kept) |
| Bloom / shimmer | M2 | M2 | M2 |

### F.2 Draw-call budget (High, main view; today 58)

| Addition | Δ |
|---|---|
| Trees: 3 species × (gameplay, B1, B2) instead of 1 mesh per row, plus B3 fir and pine (2) | +7 |
| Charred skeleton mesh per species (was 1) | +2 |
| R4 ridge | +1 |
| Canopy impostor | +1 |
| Props (boulder, log, stump) | +3 |
| Shadow map pass (≈ 6 casters batched) | +6 |
| God rays (mask + blur + composite merged into 2) | +2 |
| LUT pass (merged into the existing tone-mapping effect pass) | 0 |
| **Total** | **≈ 80** (≤ 80 budget). If over: merge the props into 1 mesh with per-instance type (−2). |

Medium ≈ 66 and Low ≈ 58.

---

## G. Readability guardrails

**The rule:** each gameplay element must be **at least as distinct as in M3, and ≥ 3:1** against what's actually behind it, in all three moods. Hue alone never counts.

### G.1 Fox

- **Body vs background:** ≥ **3.0:1** against the fox band, enforced by the §A.3 cap (L ≤ 0.055 calm, ≤ 0.035 smoke) via the understorey rule (§B.6) and the darker ground (§C.6).
- **Outline always on** (changes M2 §3.4): an inverted hull `#1a120d`, width **0.016 m calm → 0.026 m at n = 1**. The outline handles bright backgrounds (flame, pale aspen trunks, the sky on a jump), and the body handles dark ones. Requirement: `max(body:bg, outline:bg) ≥ 3:1` along the whole perimeter, and `body:bg ≥ 3:1` on ≥ 80% of it.
- **Rim:** M2 rim `#ffb36b` stays, with strength `0.25 + 0.75·n` (was 0.15 floor). Cream chest and tail tip unchanged.
- **Soaked:** the M2 cool rim `#8fd3dc` is hue-protected by the LUT (§E.3).

### G.2 Ash strip

| Element | Value | Rule |
|---|---|---|
| Ash top (calm) | `#c4beb4` (was `#b6afa5`) | |
| Ash shading | Firelight × 0.45; after lighting, `c = mix(c, vec3(luma(c)), 0.6·n)` (chroma clamp) | On screen at n = 1: L ≥ 0.40 and HSV saturation ≤ 0.22. It must read grey-white, never pink. |
| Ash edge line | `#e6e0d6`, 0.12 m wide, α 0.85, at both strip edges (M3 edge marker restyled) | Shows the gap width (6.2:1 against calm ground) |
| Stubble | `#141110` (M3) | |

### G.3 Contrast checks (WCAG ratios; "before" is measured from M2/M3 values, "after" from this spec)

| Pair | Mood | Before (M2/M3) | After (target) | Pass ≥ 3:1 |
|---|---|---|---|---|
| Fox body `#e07a3a` vs ground behind the fox | Calm | 1.83 (`#58704a`-ish lit ground) | **3.94** (`#2a3c2c` ground body, the fox band) | ✓ |
| Fox body vs B1 crowns at fox height (fogged) | Calm | 2.6 (`#2f5a40`) | **4.39** (understorey `#1e3529`, L ≤ 0.055) | ✓ |
| Fox body vs near-fire ground | Under smoke | 2.10 (`#7a5a36`) | **4.57** (`#3a2a22`) | ✓ |
| Fox body vs near crowns | Under smoke | — | **5.49** (`#2a1c18`) | ✓ |
| Fox outline `#1a120d` vs flame body `#ff9a3d` | Any | 1.42 (body only, outline 0 at calm) | **8.75** | ✓ |
| Fox outline vs flame core `#ffd36b` | Any | 2.11 | **13.0** | ✓ |
| Rabbit `#d8c8b0` vs calm ground | Calm | 2.95 (vs `#5b7a4f`) | **4.95** (`#3e5636`) | ✓ |
| Rabbit vs ash `#c4beb4` | Any | **1.33** ✗ | Rabbit outline `#2a2018` (new, 0.012 m inverted hull, always on) vs ash: **7.3**. Body vs ash stays low by design, so the outline carries it. | ✓ (outline) |
| Rabbit vs water `#2f6f80` | Any | 3.46 | 3.46 (unchanged) | ✓ |
| Ash `#c4beb4` vs unburnt ground | Calm | 2.23 (`#b6afa5` vs `#5b7a4f`) | **4.39** (vs `#3e5636`) | ✓ |
| Ash (lit, clamped ≈ `#d0c2b0`) vs unburnt ground | Under smoke | ≈ 2.9 | **7.84** (vs `#3a2a22`) | ✓ |
| Ash edge `#e6e0d6` vs ground | Calm | — | **6.2** | ✓ |
| Refuge cool ring `#8fd3dc` vs near ground | Under smoke | 6.98 | 8.16 | ✓ |
| Refuge cool ring vs flame behind it | Any | **1.26** ✗ | New **dark backing ring** `#0d161c` α 0.6, 1.35× the ring radius and 0.10 m wide, drawn just under the cool ring in the same ring batch: cool vs backing **10.9**, backing vs flame **8+** | ✓ |
| Refuge light column | Under smoke | — | Unchanged hues, LUT hue-protected; column `#bfeef4` vs sky `#6e3428`: **≥ 7** | ✓ |
| Firebreak label ink `#f5efe4` on plate | Over flame / ash / sky | 9.2–10.6 (plate α 0.78) | Plate α **0.90** whenever `n > 0.3` or ash/flame is under the label: **12.2–13.1**. Plate vs background ≥ 6.9. The ring changes from `#c9c2b6` to `#e6e0d6` (matches the ash edge, tying label to gap). | ✓ |

**Verification probe** (`?debug=1`, Playwright): after the post pass, read back an 8 px ring around the fox and rabbit screen bboxes and the label box, compute the median L of the ring and of the body (sprite mask), and assert the ratios above at the 6 architecture screenshot scenes. Log a failure as `contrast:<actor>:<ratio>`.

### G.4 Other guardrails

- **No warm-hued gameplay object becomes warmer:** the fox, embers and pickups keep their `FIXED` hex values. The grade's hue protection plus the always-on outline keep them separable.
- **Backburn vs wildfire:** §D.1's five channels. Acceptance is a blind test: 5 of 5 people name the kind from a 2 s clip with the HUD hidden.
- **Fire stopping** (M3) must still be obvious: the gutter (§D.2), smoke going pale (§D.4) and scorched-but-unburnt trees beyond the gap (§B.7) all reinforce it.
- **Foreground occluders** keep the M2 fade rule. No new foreground props.

---

## H. Reduced motion and reduced flash

| Effect | Normal | Reduced motion | Reduced flash |
|---|---|---|---|
| Tree sway, gusts, aspen flutter | §B.5 | **Off.** Trees hold a **static downwind lean** of `0.5·A` (so they aren't unnaturally rigid in wind), with no change over time | Unchanged |
| Fire indraft lean | 1.5° eased | Static, applied instantly | Unchanged |
| Scorch wipe | τ 1.5 s | Unchanged (a slow colour change, not motion) | Unchanged |
| Ignite wipe / collapse | 1.2 s / 0.9 s | Wipe unchanged; collapse instant (M2) | Unchanged |
| Flame turbulence (warp, scroll, tear) | §D.2 | **Frozen:** `t` is fixed per card (seeded phase), so the shape is static. **Brightness still flickers:** `× (0.9 + 0.1·noise(t·2))` (≤ 2 Hz) | Flicker amplitude ±5% and ≤ 2 Hz. Core HDR × 0.7. Crown flare × 1.1 (M2). |
| Burning-crown glow surge | §D.6 | Unchanged (brightness, not motion) | Surge off. M2 flicker off. |
| Firelight flicker | §D.5 | Unchanged | No fbm or breathing; EMA τ 0.4 s (M2) |
| Embers | Curl, streaks, twinkle | Count × 0.5 (M3). No curl, no streaks; straight rise at 0.6× speed | Max α 0.7, HDR ≤ 1.2, no twinkle, spawn × 0.5 |
| Smoke | Rise, growth, shear, rotation | Rise and shear × 0.5. No rotation or noise scroll. Growth kept. | Unchanged |
| Cloud drift / valley mist | Slow drift | Static | Unchanged |
| God rays | Follows the source | Static source (the sun only, no switch to fire) | Weight × 0.5; `smokeDensity` EMA τ 1.5 s |
| Grade blend `g` and exposure | Follows n | Unchanged | Slew-limited: `g` ≤ 0.5/s, exposure ≤ 0.1/s (no fast whole-screen luminance swings) |
| Vignette | §E.4 | Unchanged | M3 near-miss rule (0.12, 250 ms attack) |
| Bloom | M2 | Unchanged | Intensity × 0.5 (M2) |
| Shadow-map texel snapping | Snapped | Snapped (avoids crawl) | — |

Global check (M2 §13 rule, unchanged): no luminance change > 10% over > 25% of the screen faster than 3 Hz under reduced flash. Verify it during the crown-fire close-up and run-over scenes.

---

## I. Music mood note (for the audio engineer)

**One line:** *a warm morning held still.* It's spacious, consonant and gently bright: the feeling of watching light move through trees, never of loss. It sits under the fire, not against it.

| Aspect | Direction |
|---|---|
| **Time** | **Tempo-free.** No pulse, no grid, no repeating rhythm. Every event time is drawn from a seeded RNG. Chord changes every **8–16 s** (uniform), with a crossfade overlap of 3–5 s so you never hear a "change". |
| **Key** | **D Lydian** (D E F♯ G♯ A B C♯), centred on D. Lydian's raised 4th (G♯) gives the bright, floating, "open sky" colour; avoid minor tonics. Drift to **D Ionian** (G natural) at most 1 change in 6, as a warmer "home". |
| **Chord palette** (weights) | **Dmaj9** (D A C♯ E F♯), 30% — the home chord. **E/D** (D | E G♯ B), 22% — the Lydian signature, light and lifting. **Aadd9/C♯** (C♯ E A B), 15%. **F♯m7/D** (D | F♯ A C♯ E), 13% — gentle shade, not sad, because D stays under it. **Bm9** (B D F♯ A C♯), ≤ 10%, never twice in a row — the only darker colour; the 9th keeps it warm. **Gmaj7** (G B D F♯), 10% (only in the Ionian drift). |
| **Voice leading** | Keep a **D pedal** (D2 or D3) under ≥ 70% of chords. Move upper voices by step or common tone only. Spread voicings over D2–A4, with no thirds below D3. Melodic motion favours rising 4ths and 5ths. Avoid descending minor-2nd sighs (the "sad" gesture). |
| **Pad timbre** | 2–3 detuned voices (±5–7 cents): a **triangle** pair plus one quiet **saw** at −12 dB for grain. Low-pass at **900 Hz** (Q 0.5), "breathing" ±200 Hz over a 20–30 s random walk. Attack **3–4 s**, release **6 s**. Slow stereo drift ±0.3 at 0.03 Hz. It should sound like warm air, not a synth. |
| **Sparse notes** (bells and plucks) | From the **D major pentatonic** set (D E F♯ A B; it's within D Lydian, so it never clashes) in octaves 4–5, with C♯5 allowed over Dmaj9 and Aadd9. Timbre: a soft bell (sine + inharmonic partial at ×2.76, −14 dB, decaying 2× faster) or a muted pluck (filtered noise burst into a short Karplus-Strong-style delay). Attack 4–8 ms, decay 2.5–5 s, low-pass 3.5 kHz. |
| **Density** | On average **1 note per 4–7 s** (Poisson λ ≈ 0.18/s). Minimum gap 0.8 s. Occasional 2–3 note figures (15% of events), spaced 0.25–0.6 s and rising. 20% chance after any note of a **6–12 s silence** (pad only). Never more than 3 notes in any 4 s. Voices ≤ 8 total (architecture). |
| **Space** | The FDN reverb: 4 lines, **RT60 ≈ 4.5 s**, predelay 30 ms, damping above 4 kHz, wet 35% on bells and 20% on pads. Wide but soft. Nothing above 6 kHz carries energy. |
| **Loudness** | Default Music slider 40 → bed ≈ **−34 LUFS-S**, that is **~6 dB under the calm ambience** (M3: calm ≈ −28). Bells peak ≤ −24 dBFS at the bus input, and pads sit 4–6 dB under the bells' peaks. Near the fire, the music **does not get louder or darker**: the fire bed rises over it (M3 ducking) and the music holds as a steady thread. Banked refuge: duck −4 dB for 1.5 s so the M3 chime arpeggio (A4 D5 F♯5 A5, which is in key) shines. |
| **Must not** | Beat, bass pulse, minor-key tonic, tremolo faster than 0.5 Hz, audible loop seams, anything that sounds like danger. The music is the fox's calm, not the fire's threat. |

---

## J. Design acceptance checklist

- [ ] The six architecture screenshot scenes (`docs/milestones/m3.5/screens/`) match the §A moods. Side by side with `m2/screens/3d-01, 3d-02` and `m3/screens/00–02`, it reads as "a different, better game".
- [ ] Three species are recognisable at gameplay zoom: name each from a silhouette crop (5 of 5 testers).
- [ ] Triangle budgets hold (`treeKit` unit tests): pine ≤ 360, fir ≤ 300, aspen ≤ 340 at LOD0. Species choice is deterministic from `h01(treeId)`.
- [ ] Sway: tip travel ≈ `kSpecies·|w|·H/10` (±15%) in a debug probe, and 0 net motion under reduced motion.
- [ ] Scorch appears before ignition, stays after the fire stops at a gap, and never reverses.
- [ ] Ridges: 4 layers, each ≥ 12% darker than the one behind it, in all moods.
- [ ] Wildfire and backburn pass the blind 2 s clip test. Backburn pixels never cross the bloom threshold.
- [ ] Every §G.3 contrast row passes in the debug probe at all six scenes, on every tier.
- [ ] Ash on screen at n = 1: L ≥ 0.40 and saturation ≤ 0.22.
- [ ] Draw calls ≤ 80 (High), 60 fps average and 5th percentile with the autopilot. GPU memory flat over 20 restarts.
- [ ] Every §H row is verified with the settings toggled. Reduced flash passes the frame-diff rule in the crown-fire and run-over scenes.
- [ ] Music: no pulse is perceptible, there's no audible seam over 10 minutes, it sits ≈ 6 dB under the calm ambience at default, and 3 listeners describe it as calm or warm (not sad).
