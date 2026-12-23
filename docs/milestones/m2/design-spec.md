# Ember Run — M2 Visual Design Spec: 2.5D renderer (Three.js)

Inputs: [`GAME_DESIGN.md`](../../GAME_DESIGN.md) §4.1–4.3, [M2 architecture](architecture.md), [M1 design spec](../m1/design-spec.md) (palette, nearness, DOM UI), [M1.5 README](../m1.5/README.md) and its screens. This spec is the visual contract for `src/render/three/**`. **The DOM UI (M1 Part B) does not change.** Where a value already exists in M1 or `src/config.ts`, this spec reuses it by name.

**North star:** *Alto's Odyssey composition, Firewatch color blocking, a fire that lights the world.* Flat-shaded low-poly, big soft color fields, depth from fog instead of detail, and exactly one warm light source that matters: the fire.

---

## 0. Conventions

- **Units:** world in meters (1 unit = 1 m), +x = running direction, +y = up, +z = toward the camera. Gameplay plane is **z = 0**. Angles in degrees. Screen sizes in CSS px at the stated viewport.
- **Colors** are sRGB hex. `THREE.ColorManagement.enabled = true`. Every hex goes through `Color.setHex()` (sRGB → linear working space). Vertex colors are written as linear values from a `Color` object, never raw hex bytes.
- **Nearness `n`** ∈ [0, 1]: exactly M1 §A2 (`1 − gap/90`, EMA τ 0.6 s), from the shared `atmosphere(n)`. `lerp3(calm, amber, near, n)` means M1's piecewise lerp (calm→amber over 0–0.5, amber→near over 0.5–1). `nt = 0.6·n` for the playfield, as in M1 §A2.5.
- **Easing names:** `easeOutCubic`, `easeOutQuad`, `easeInOutSine`, `easeOutBack(1.7)`, `pop` = `cubic-bezier(.34,1.56,.64,1)` (M1 `--ease-pop`).
- **Reference viewports:** desktop **1280×720** (uiScale 1) and phone landscape **844×390** (uiScale 0.6, "small" because height < 480).
- **Calibration rule (applies everywhere lit):** with n = 0, a lit flat-shaded face whose normal is (0, 0, 1) must land within ±8% relative luminance of its M1 hex on screen. Tune `hemi`/`sun` intensities (§3) to satisfy this once, against the pine foliage `#2b4a3c` and ground band `#5b7a4f`. This keeps the M1 palette and the M1.5 contrast work valid in 3D.

---

## 1. Camera & composition

### 1.1 Lens and rig

| Property | Value |
|---|---|
| Type | `PerspectiveCamera`, vertical FOV **30°** (all viewports) |
| Pitch | **−8°** (looking down), roll 0°, yaw 0° (pure side-on) |
| Near / far | 0.5 m / 1,200 m |
| Rig | Camera position = `T + D·(0, sin 8°, cos 8°)`, then `lookAt(T)`. `T` is the **target point on z = 0**; `D` is the **dolly distance** along the view axis. |

At the target point the visible world on z = 0 is `H_vis = 2·D·tan 15° = 0.5359·D` tall and `W_vis = H_vis·aspect` wide. Pixels per meter at z = 0: `ppm = viewH / (0.5359·D)`.

### 1.2 Zoom → dolly distance (reuses `render/shared/framing.ts`)

`targetFraming()` and `smoothDamp()` are used unchanged. The 2D "zoom" is converted so the **same meters are visible horizontally at z = 0**:

```
W_2d = viewW / (BASE_PX_PER_M · uiScale · zoom)     // what 2D shows
D    = W_2d / (0.5359 · aspect)                     // = viewH / (12.862 · uiScale · zoom)
```

The spring runs on `zoom` (as in 2D: `SMOOTH_S` 0.7 s, `SMOOTH_S_REDUCED` 1.1 s); `D` is derived from the smoothed zoom every frame. Do not spring `D` separately.

**3D calm zoom.** The 3D renderer passes its own `calmZoom` into `targetFraming` (the input already allows it):

| Viewport | calmZoom (3D) | Calm W_vis | Calm D | Calm ppm | Widest (ZOOM_MIN) W / D |
|---|---|---|---|---|---|
| 1280×720 | 1.65 (= `ZOOM_CALM`) | 32.3 m | **33.9 m** | 39.6 | 86 m / **90.3 m** |
| 844×390 (small) | `viewW / (basePpm · 32)` → **1.83** | **32.0 m** | **27.6 m** | 26.4 | capped at **72 m** / 62 m |
| Generic small (h < 480) | calm W_vis = 32 m | 32 m | — | — | cap W_vis at 72 m |

New 3D config (in `src/config.ts`, `RENDER3D`): `CALM_W_SMALL = 32`, `MAX_W_SMALL = 72`, `PITCH = -8`, `FOV = 30`. Rationale: M1.5 phones showed 47 m calm, which is why actors were 25 px. 32 m with a 0.30 anchor still gives 22 m (≈ 3 s at run speed) of look-ahead.

### 1.3 Fox screen position, vertical framing, look-ahead

| Item | Calm (`wide` = 0) | Wide (`wide` = 1) |
|---|---|---|
| Fox anchor (fraction of width from left) | 0.35 (0.30 when aspect < 1.4, and on all small viewports) | `ANCHOR_WIDE` 0.55 |
| Ground under fox, fraction from top — desktop | **0.70** | **0.76** (gives the smoke column sky) |
| Ground under fox — small viewports | **0.62** (clears bottom toasts + touch buttons; fixes "HUD crowds the huddle") | **0.70** |

- **Target x:** `T.x = camX + (0.5 − anchor)·W_vis`, with `camX` the smoothed look-ahead point: `targetCamX = fox.x + clamp(0.35·vx, −2, 4)`, `camX += (targetCamX − camX)·(1 − exp(−dt/0.18))`.
- **Target y:** `groundTrend` = mean of `heightAt(fox.x + {−5, 0, 5, 10, 15})`, smoothed `τ = 0.35 s`. `T.y = groundTrend + (baseline − 0.5)·H_vis`. (Calm desktop: T.y = ground + 3.6 m; camera sits **≈ 8.3 m above the gameplay line**. Widest: ≈ 25 m above.)
- **Top push:** if the fox's head would project above 20% from the top, raise `T.y` immediately (no smoothing), exactly as M1 §A9.
- **Interpolation:** everything uses the interpolated fox pose (`alpha`), evaluated in render time.

### 1.4 Shake (trauma)

- Same trauma model and triggers as M1 §A9 (crown flare within 20 m +0.5, heat crossing 0.85 +0.35, dash start +0.1; decay 1.8/s). **Never** on refuge failed, scatter, banked or run-over.
- 3D shake is **rotational**, not positional (keeps parallax honest): pitch ±0.18°, yaw ±0.18°, roll ±0.35°, each `max · trauma² · noise(t·22 + seed_axis)`. At calm desktop 0.18° ≈ 4 px, matching M1.
- Reduced motion: off.

### 1.5 Title-screen camera

- n = 0, fox idle at x = 14 m, one rabbit sitting at x = 19 m (as M1).
- `D = 40 m`, pitch −6°, ground at **0.74** from top (title wordmark needs the upper sky), fox at 0.62 of width (lower-right third, away from the centered title stack).
- Slow truck: target x drifts +0.6 m/s; plus yaw sway `±2.5°·sin(2π·t/24)` (easeInOutSine feel). Backdrop parallax comes from perspective, nothing faked.
- Sun disc (§3.6) visible upper right. Grass and trees sway.
- Reduced motion: no drift, no yaw sway; static composition.

### 1.6 Run-over camera

1. t = 0 (`runOver`): tracking freezes (camX, T.y, zoom held).
2. Fox leaps up-right and fades (§6.6).
3. 0–2,400 ms: dolly out `D × 1.12` and pitch −8° → −5° (tilts up toward the smoke column), `easeOutCubic`. No shake.
4. +600 ms: DOM Run Over dialog opens (unchanged).
5. Reduced motion: steps 3 skipped (hard hold).

---

## 2. Scene depth layout

### 2.1 Rows (back → front)

| Row | z (m) | Contents | Material / fog | Burns? |
|---|---|---|---|---|
| Sky | screen-space | 3-stop gradient (M1 §A2.1) + sun disc (§3.6) | Unlit, no fog | — |
| **R3** far mountains | −320 | Ridge mesh: 1D fbm, peaks 70–140 m above ground trend, wavelength 260 m, 3 octaves gain 0.45. Smooth ridgelines, 1 vertex / 8 m | `MeshBasic`, color = M1 L1 hazed with depthWeight 1.0 | No |
| **R2** mid ridges | −200 | Ridge 40–80 m, wavelength 160 m, + sparse pine tips (1 per 9–18 m, 6–10 m tall single cones) | `MeshBasic`, M1 L2, depthWeight 0.75 | No |
| **R1** near ridge / forest band | −110 | Ridge 18–40 m, wavelength 90 m, dense cone band on top (1 per 3–5 m, 8–14 m) | `MeshBasic`, M1 L3, depthWeight 0.5 | No |
| **B3** far forest | −60 (±6 jitter) | Instanced single-tier cones, 1 per 2–4 m, 8–15 m tall, on back floor | Lambert flat, depth fog | No |
| **B2** mid forest | −30 (±4) | Instanced 2-tier pines, 1 per 1.8–3 m, 6–12 m | Lambert flat, depth fog | Tint only: emissive `#ff6a2a × 0.25·glow(x)` near burning x |
| **B1** near forest | −12 (±2) | Instanced 3/4-tier pines (same geometry as gameplay trees), 1 per 2.5–4.5 m, 7–14 m | Lambert flat, depth fog | **Yes, proxy** (§5.6) — sells the size of the fire |
| Back floor | −3 → −70 | Ground ribbon: height = sim height low-passed (20 m window) + 0.04·(−z−3); no low-pass within 4 m of water so stream channels continue into depth | Lambert flat, vertex colors, depth fog | Ash where sim x is burnt, out to z = −16 |
| **Gameplay strip** | −3 → +3 | Exact sim heightfield, grass tufts, shrubs, sim trees, water, actors | Lambert flat, no fog | Yes (sim) |
| Foreground apron | +3 → +20 | Ground, height = sim low-passed (10 m) − 1.0·((z−3)/17); same burnt state by x | Lambert flat, vertex colors darkened 15% at z = +20 | Ash by x |
| **F** foreground props | +3.5 → +7 | Trunks, grass/fern clumps, rocks (§2.3) | `MeshBasic` silhouettes, no fog | Trunks char by x (color only) |

All procedural rows use the seeded rng (terrain seed XOR row index), are built in 64 m chunks (R1–R3: 256 m chunks), cached and recycled as the camera moves. Instance colors per row get ±5% lightness jitter by hash.

**Sim tree placement:** sim trees keep their x. Trunk center `z = −(0.20·H + 0.3) ± 0.3` (hash) so the widest bottom cone's front edge stays at z ≤ −0.3, **always behind the fox**. Shrubs at z = −0.6. Grass tufts in 4 rows at z = −2.2, −1.0, +0.4, +1.6 (x jitter ±0.12 m).

**Water ribbon:** each stream is a water surface spanning `[x0, x1]` on the gameplay strip and continuing as a ribbon from z = −40 (narrowing to 60% width, meandering ±3 m sine over 40 m) to z = +20. The stream visibly flows *toward the camera*: this is what "going downstream" means in 2.5D.

### 2.2 Fog (custom depth fog, not distance fog)

FogExp2 would fog the actors whenever the camera dollies out. Instead, fog depends on **distance behind the gameplay plane**, so dollying never changes how foggy the fox is. Implement via `onBeforeCompile` on the shared fog chunk:

```
depth   = max(0, -worldPos.z - 2.0)
fogF    = min(fogMax, 1 - exp(-k · depth))
color   = mix(color, fogColor, fogF)
```

| Param | Calm (n = 0) | Amber (n = 0.5) | Near (n = 1) |
|---|---|---|---|
| `k` | 0.012 | 0.020 | 0.030 |
| `fogMax` | 0.86 | 0.90 | 0.93 |
| `fogColor` | `mix(hazeColor, skyHorizon, 0.35)` with M1 `hazeColor = lerp3(#cfd8cf, #e0a070, #b8583a, n)` and M1 horizon stop | | |

Resulting fog at calm / near: B1 (−12) 11% / 26%, B2 (−30) 29% / 57%, B3 (−60) 50% / 82%. Ridges (R1–R3, `MeshBasic`, fog off) instead use M1 §A2.3: `mix(baseLayer, hazeColor, (0.15 + 0.45n)·depthWeight)` — identical to 2D, so the skyline matches the 2D fallback.

**Low ground smoke (n > 0.3):** a screen-space gradient of `hazeColor`, alpha `0.10·n` at the bottom → 0 at 40% height (M1 `hazeFront`), drawn after the scene in every tier.

### 2.3 Foreground props (depth without hiding gameplay)

| Prop | Size | Spacing (hash) | Color calm → near | Notes |
|---|---|---|---|---|
| Trunk | 0.35–0.6 m wide, 14 m tall (always exits the top of frame), 5-sided, slight 2° lean | 1 per 35–70 m, z +4 to +7 | `#1a1614` → `#120c0b` | Rim-lit edge: 1-face strip `#ffb36b` at alpha `0.5·n` on the fire side (left) |
| Grass / fern clump | 0.5–1.1 m tall, 5–9 blades | 1 per 6–12 m, z +3.5 to +5 | `#1e2b22` → `#1a120e` | Sways like tufts (§4.6) |
| Rock | 0.6–1.4 m, icosahedron detail 0, flattened y 0.55 | 1 per 25–50 m | `#232526` → `#1a1514` | — |

Rules:
- At run speed a trunk at z = +5 crosses the fox's screen box in **≈ 0.23 s**. When `|vx| < 2 m/s` and a trunk's projected bbox overlaps the fox's projected bbox (+8 px), fade the trunk to alpha 0.25 over 200 ms (`easeOutQuad`), back over 300 ms. Implement as screen-door dither (no sort issues).
- Never place trunks within 12 m of a refuge's x-span, nor within the x-range shown by the inset.
- Clumps project below the fox's feet line by construction (closer ground is lower on screen at −8° pitch); max clump height 1.1 m keeps tips under the fox's belly line at calm framing.
- Burnt x: trunks keep shape but go `#0e0a09`; clumps become 3 stubs `#1b1716`.

---

## 3. Lighting

### 3.1 Light rig (fixed count; never add/remove lights at runtime)

| Light | Count | Notes |
|---|---|---|
| `HemisphereLight` | 1 | Sky/ground fill |
| `DirectionalLight` (sun) | 1 | No shadow map |
| `PointLight` pool (fire) | 6 / 4 / 2 (High / Medium / Low) | Unused lights: intensity 0, never removed |

### 3.2 Hemisphere + sun by nearness (`lerp3`)

| Param | Calm (n = 0) | Amber (n = 0.5) | Near (n = 1) |
|---|---|---|---|
| Hemi sky color | `#bcd6d2` | `#f0b48a` | `#c8644a` |
| Hemi ground color | `#3a4a3a` | `#4a3226` | `#3a1c16` |
| Hemi intensity | 0.95 | 0.85 | 0.70 |
| Sun color | `#ffd9a8` | `#ffb070` | `#ff8050` |
| Sun intensity | 1.7 | 1.3 | 0.75 (smoke blots the sun) |
| Sun direction (from target toward sun) | normalize(+0.55, +0.42, +0.72) — low dawn sun ahead-right of the fox, slightly toward camera | same | same |

Intensities are starting values; the **calibration rule** (§0) wins. The sun direction never changes in M2 (day/night is M20). Fire comes from the left, sun from the right: actors get warm rim on the left and soft dawn key on the right, which is the Firewatch two-light look.

### 3.3 Fire point lights

| Param | Value |
|---|---|
| Assignment | Cluster burning columns in 4 m bins. Score = Σ intensity × layer weight (ground 1.0, shrub 1.6, canopy 3.0, backburn ×0.7) × view weight (1.0 in view, 0.5 within 10 m outside). Top-N clusters get lights. |
| Position | Cluster center x; y = ground + (0.8 ground / 1.5 shrub / 0.6·treeH canopy); **z = +1.5** (slightly toward camera so front faces and the fox are lit) |
| Color | ground `#ff8a3d`, canopy `#ff7a2a`, backburn `#ffa050` (more yellow, reads "controlled") |
| Intensity (candela, physical) | ground 25, shrub 45, canopy 90, × cluster mean intensity |
| `distance` / `decay` | 26 m / 2 |
| Reassignment | Position springs to new cluster (smoothDamp 0.15 s); intensity fades in 250 ms / out 250 ms. Never pops. |
| Flicker | `I × (0.82 + 0.18·fbm(t·7 + seed))` + slow breathing `× (1 + 0.06·sin(2π·0.5t))` |
| Reduced flash | No fbm, no breathing; intensity low-passed by EMA τ 0.4 s (keeps luminance changes < 3 Hz) |
| Inset pass | When the inset is visible on High/Medium, move the lowest-scored light to the strongest cluster within the inset's x-range before the inset pass, and restore after (uniform change only, no recompile). Low: inset uses emissive only. |

### 3.4 Actor rim (replaces M1's outline + duplicate rim sprite)

Actor materials (`onBeforeCompile` on Lambert) add:
```
rim  = pow(1 - saturate(dot(N, V)), 2.5) · saturate(-N.x · 0.8 + 0.4)
col += rimColor · rim · (0.15 + 0.85·n)
rimColor = #ffb36b (fire side) ;  soaked adds #8fd3dc · pow(1 - dot(N,V), 3) · 0.45 (§6.4)
```
Plus an **inverted-hull outline** (back faces, `#1a120d`, normals pushed out by `0.022 m · smoothstep(0.3, 0.7, n)`, 0 at calm). This restores the separation M1 needed (fox vs near horizon is 1.15:1).

### 3.5 Shadows

**No shadow maps** in any tier. Instead:
- **Blob shadows** under the fox and each rabbit: one instanced quad on the ground (oriented to terrain slope), soft radial texture `(1 − r)²`, color `#0d0a08`. Radius 0.45 m × actor scale (fox), 0.25 m × scale (rabbit). Alpha `0.38 − 0.16·n` (smoke makes light diffuse). Airborne: radius × `1 − 0.5·smoothstep(0, 3, height)`, alpha × same. Offset +x `0.15·n` m (fire light is from the left). In water: alpha × 0.4.
- **Baked trunk AO:** ground vertex colors darken 12% within 0.8 m of any sim tree trunk (applied at chunk build).

### 3.6 Sky, sun disc, tone mapping, color space

- **Sky:** screen-space quad, M1 §A2.1 stops at 0%, 55%, 100% of viewport height — identical to 2D. Rendered first, `depthWrite false`.
- **Sun disc:** screen-space at (78% x, 30% y) desktop / (80%, 22%) small; radius 4.5% of viewH. Calm `#fff1d0`, alpha 0.55, soft edge 30%. Near: color → `#ff8a5a`, alpha → 0.35, and smoke billboards pass in front of it (drawn before smoke) — the iconic red sun behind smoke. Parallax 0.02 of camera x.
- **Tone mapping:** `THREE.NeutralToneMapping` (Khronos PBR Neutral; preserves the palette's hues, unlike ACES which pushes orange to yellow). Exposure `1.00` calm → `0.92` near (`lerp` by n) so flames have headroom above the darkened scene.
- When the composer is active, renderer `toneMapping = NoToneMapping` and tone mapping runs as the last effect (`ToneMappingEffect`, mode NEUTRAL) so bloom works on HDR values. On Low (no composer) the renderer applies it directly. The result must look identical apart from bloom.
- **Output:** `renderer.outputColorSpace = SRGBColorSpace`. Unlit backdrop/sky/UI-like elements (`MeshBasic`, sprites, refuge column, marker) set `toneMapped: false` so their hex values land exactly on screen.
- **Antialiasing:** context `antialias: true` (used on Low). Composer multisampling 4 (High) / 2 (Medium).

---

## 4. Materials & low-poly style

### 4.1 Shading table

| Object | Material | Shading | Color source |
|---|---|---|---|
| Terrain strip, floor, apron | Lambert (+ burn/speckle chunk) | **Flat** | Vertex colors |
| Gameplay pines, B1–B3 pines, shrubs, tufts | Lambert (+ burn chunk, instanced attrs) | **Flat** | Per-tier vertex colors × instance color |
| Fox, rabbits | Lambert (+ rim, soak, ember glow) | **Flat** | Vertex colors |
| Water | Custom `ShaderMaterial` | **Smooth** (analytic normals) | Uniforms |
| Ridges, foreground props | `MeshBasic` | n/a (unlit silhouettes) | Uniform color by n |
| Flames, sparks, glows, refuge column | Custom, additive, `depthWrite false` | Unlit | Ramp texture |
| Smoke | Custom, normal blend, `depthWrite false` | Unlit + fake lighting | Uniforms |

Lambert has no roughness. If an engineer must swap to `MeshStandardMaterial` for any lit object, use `roughness 0.92, metalness 0` (water excluded). No textures anywhere except: 1 flame mask (64×128), 1 soft disc (64×64), 1 smoke noise (128×128, tileable), 1 marker atlas (§7.5). All generated in code.

### 4.2 Pine construction (gameplay trees and B1; from `Tree {x, H, trunkW}`)

Built once as a unit geometry (H = 1) and scaled per instance by H. Two `InstancedMesh`es: 3-tier (H < 8) and 4-tier (H ≥ 8). Each vertex carries a `part` attribute (0 trunk, 1 foliage, 2 branch) and `tierY` (0..1) for the burn shader.

| Part | Geometry | Dimensions (× H unless noted) |
|---|---|---|
| Trunk | `CylinderGeometry`, 5 radial segments | height 0.62H from ground; radius bottom `trunkW/2` (m), top `0.35·trunkW` (m) |
| Foliage tier k (0 = bottom) | `ConeGeometry`, **7** radial segments, 1 height segment, closed base | `step = 0.78H / (tiers + 0.6)`; base y `0.22H + k·step`; cone height `1.6·step`; radius `0.20H·(1 − 0.22k)` (same silhouette as M1 §A4.1) |
| Tier rotation | each tier yawed `k·(360/7)/2` so facets interleave | — |
| Charcoal branches | 3 pairs of 4-sided boxes, `0.05 m × 0.18H × 0.05 m`, 35° up, at 0.45H, 0.62H, 0.78H, alternating ±z by 30° | Scaled to 0 while alive (vertex shader `branchK`) |

Per-instance variation (hash of tree x): yaw 0–360°, radius ×(0.92–1.08), lean ±2° toward +x·wind sign.

**Alive colors** (vertex color × instance tint):

| Element | Calm albedo | Near (nt = 0.6) | Detail |
|---|---|---|---|
| Foliage tier k | `#2b4a3c` lightened `+4%·k` (L in HSL) | `#33241e` same step | Bottom-facing faces −10% (flat shading does the rest) |
| Trunk | `#3a2c22` | `#2a1c16` | — |
| B1/B2/B3 instances | same, then fog | | |

Sway (alive): vertex shader offsets x by `0.04 m·sin(t·1.3 + x·0.7)·(0.5 + wind/6)·tierY²`. Reduced motion: 0.

### 4.3 Burn states (per-instance attributes: `burn`, `heat`, `ageS`)

| State | Trigger | Duration | Albedo | Emissive (color × strength) | Geometry |
|---|---|---|---|---|---|
| **Alive** | — | — | §4.2 | 0 | Full crown |
| **Igniting** | canopy cell starts burning | **1.2 s** | lerp alive → `#5a3a22`, wiping **bottom-up**: face mixes when `tierY < p·1.15`, p = 0→1 (`easeOutQuad`) | `#ff7a2e × 0.6·p`, same bottom-up wipe | Full crown |
| **Burning** | canopy burning, `b = burnFrac` (1 − fuel/initial) | until cell burnt | `mix(#3a2418, #1b1716, b)` | Inner glow: `#ff6a20 × (0.6 + 0.8·intensity)` on faces with `normal.y < 0.2` (undersides/inner facets), ×0.4 on upward faces; × flicker `0.85 + 0.15·noise(t·9 + x)` | Crown radius × `1 − 0.45·b` (vertex shader pulls foliage toward axis); trunk unchanged |
| **Collapse** | cell burnt | **0.9 s** (`easeInOutSine`) | foliage → `#1b1716` | foliage emissive → 0 | Foliage scales to 0 toward each tier's base; `branchK` 0 → 1 |
| **Charcoal + cracks** | after collapse | cracks cool over **14 s** (`FIRE_FX.CRACK_COOL_S`) | trunk + branches `#1b1716`, trunk radius × 0.8, height 0.92H | Cracks: `crack = step(0.78, fbm(vec2(pos.y·3.0, atan(pos.z,pos.x)·2.0)))`; color ramp by `c = 1 − ageS/14`: `#ffb060` (c = 1) → `#ff5a1e` (0.6) → `#8a1a10` (0.25) → 0; strength `1.6·c^1.6` | Skeleton |
| **Cold** | ageS > 14 | — | `#1b1716` | 0 | Skeleton |

- Reduced motion: collapse is instant (single frame swap).
- Reduced flash: no flicker term on burning glow; cracks never flicker in any mode.
- **No glow outline on burning trees** (fixes the M1.5 "stylized outline" weakness): the tree burns from the inside via emissive facets, with flames (§5) on top.

### 4.4 Ground (strip, floor, apron)

Strip vertex rows at z = −3, −1.5, 0, +1.5, +3 per 1 m column; back and front rows get height jitter ±0.08 m (hash) for low-poly facets. Front/back skirts are not needed (floor and apron continue the surface).

| Surface | Calm | Near (nt = 0.6) | Rule |
|---|---|---|---|
| Grass top (fuel) | `#5b7a4f` | `#7a5a36` | Tufts on top (§4.6) |
| Floor / apron (fuel) | `#2f4a3a` | `#3a2a20` | Apron darkens 15% toward z = +20 |
| Ash top | `#211e20` | fixed | **Hard cut** at the fuel/ash column boundary (no blend) |
| Ash floor/apron | `#1c1a1b` | fixed | Same x boundary, so the burnt gap reads as a dark swathe in depth |
| Ash speckles | `#8a837c`, alpha 0.5 | fixed | Fragment: `step(0.93, hash(floor(worldPos.xz·4)))` on ash only |
| Scorch lip | `#4a2c1c` | fixed | 0.5 m on the ash side of each fuel/ash edge |
| Smolder (burnt < 6 s) | emissive `#ff7a2e × 0.7·(1 − age/6)` on speckle cells | — | Reduced flash: same (it's a smooth fade, no pulse) |
| Bank faces (within 1.5 m of water, below grass line) | `#4a3e30` | `#3e2e22` | Wet earth, so the stream edge reads |

Burnt state updates per 64 m chunk only when any column in it changes (dirty flag), rewriting the color attribute range.

### 4.5 Water

| Param | Value |
|---|---|
| Base color (deep → shallow at bank) | `#2f6f80` → `#3f8fa0` (shallow within 0.6 m of bank; M1 water body) |
| Fresnel | `F = 0.04 + 0.96·(1 − N·V)^5` (grazing view at −8° gives F ≈ 0.55) |
| Reflection color | `mix(skyMid, skyHorizon, 0.6)` from `atmosphere(n)` |
| Fire reflection | `+ fireGlow · 0.6 · F · exp(−|x − nearestBurningX| / 12)`, fireGlow = `#ff8a3d`; **capped so the water's hue stays cool:** total warm contribution ≤ 0.35 of final |
| Final | `mix(base, reflection, 0.35 + 0.25·F) + highlights` |
| Ripples | 2 octaves scrolling normal noise; scales 0.8 m and 0.3 m; scroll **+z 0.15 m/s** (downstream, toward camera) and +x 0.05 m/s; normal tilt amplitude 0.08 |
| Highlight dashes | `step(0.86, noise(worldPos.x·1.2, worldPos.z·4 − t·0.15))`; calm `#dff6f8` α 0.8 → near `#ffd9b0` α 0.6 (M1) |
| Edge foam | 0.15 m band at the bank: `#bfeaf0`, α 0.5 |
| Refuge failed | Desaturate final ×0.3 toward `#6f7a7c` over 800 ms (§7.4) |
| Reduced motion | Ripple and dash scroll frozen (static pattern) |

Water keeps ≥ 4.4:1 luminance contrast vs ash (M1 value) at every n; verify with the calibration screenshot.

### 4.6 Shrubs and grass tufts

- **Shrub:** 3 icosahedrons (detail 0) per column, radius `r = 0.35 + 0.35·shrubFuel` m, centers (−0.6r, 0.55r, −0.6), (0, 0.8r, −0.8), (0.6r, 0.5r, −0.5). Color calm `#3d5a3f` → near `#4a3324`. Burning: same albedo/emissive curves as pine foliage. Burnt: 2–3 stubs, 4-sided cones 0.04 m × 0.15–0.3 m, `#1b1716`.
- **Grass tuft:** one 3-blade geometry (blades 0.04 m base, height `0.18 + 0.17·grassFuel` m, lean −15°/0°/+12°, each blade yawed ±25° so tufts read in depth). Color `#6f8f5c` → `#93703f`. Instanced, 1 draw call; scaled to 0 on ash, burning or water columns. Tip sway `0.02 m·sin(t·2 + x)`; 0 under reduced motion.

---

## 5. Fire

### 5.1 Flame cards

All flames share **one** instanced mesh of quads (1 draw call for the main view): additive blending, `depthWrite false`, `depthTest true`, **cylindrical billboards** (rotate about world Y only, so flames stay upright at any pitch). Cards are persistent per burning cell (deterministic placement from a column hash) and scale with the cell's intensity; the shader supplies the motion. Pivot at the card's bottom center.

**Shader:**
```
mask   = teardrop(uv)                       // 64×128 generated texture: round base, tip tapers in top 40%
n1     = noise(uv·vec2(2.0, 1.2) + vec2(seed, -t·1.6))      // scroll up 1.6 uv/s
n2     = noise(uv·vec2(4.0, 2.5) + vec2(seed·3., -t·2.7))
shape  = mask · smoothstep(0.15, 0.55, n1·0.65 + n2·0.35 + (1 - uv.y)·0.55)
uvx'   = uv.x + (n1 - 0.5)·0.18·uv.y        // tips lick sideways
heat   = (1 - uv.y)·0.7 + shape·0.3          // 1 = core, 0 = tip
color  = ramp(heat)                          // 1×64 LUT
alpha  = shape · intensity · tierAlpha
lean   = uv.y² · wind · 0.12 (m per m of height, downwind)
```

**Color ramp (heat 1 → 0):** `#fff6d5` core (1.0) → `#ffd36b` (0.75) → `#ff9a3d` (0.45) → `#e2462a` (0.2) → `#7a1f1a` tip (0.0). Same keys as M1 §A5.1. Output HDR: multiply rgb by `1.0 + 1.4·heat` before tone mapping so only the core crosses the bloom threshold.

| Layer | Card size w × h (m) | Placement | Cards per burning cell H / M / L |
|---|---|---|---|
| Ground (grass) | 0.7 × (1.1–1.6) | y = ground, z ∈ {−1.2, +0.6} | 3 / 2 / 1 |
| Shrub | 1.0 × (1.8–2.6) | y = ground + 0.2, z = −0.6 | 3 / 2 / 1 |
| Canopy (per burning tree) | 2.0 × (3.5–5.5) | distributed over foliage tiers (y from 0.22H to H), z = tree z + 0.4 | 6 / 4 / 2 |
| Crown plume (per burning tree) | 3.0 × 1.5H | y = 0.55H, centered on crown | 1 / 1 / 1 |
| Backburn (any layer) | × 0.7 height, ramp shifted: heat × 0.85 (more orange, fewer white cores) | as layer | as layer |

Height variation and phase come from the hash; the card's height also scales `0.6 + 0.4·intensity`. Crown flare (first canopy ignition): plume card height × 1.25 for 400 ms (`easeOutQuad`) — reduced flash: × 1.1.

### 5.2 The front "wall"

The fire front is composed in **three depth layers** so it has volume and silhouettes trees against flame (Firewatch move):

| Layer | z | x-range | Cards | Brightness |
|---|---|---|---|---|
| Back wall | −6 | `[frontX − 20, frontX]` | 1 per 1.5 m, 3.5 × (5–9) m, height × `max intensity in range` | `tierAlpha` 0.6; fog applies |
| Gameplay flames | per layer (§5.1) | sim cells | §5.1 | 1.0 |
| Foreground licks | +1.2 | `[frontX − 6, frontX]`, ground layer only | 1 per 1 m, 0.6 × 0.9 m | 0.8 |

- The B1 proxy row (§5.6) adds burning near-forest behind the back wall.
- **Minimum wall:** whenever any wild fire is burning within the view, the back wall is at least 5 m tall over its range, even if only grass burns. This fixes M1.5's "the fire is small at the start of a run". Backburns never get a back wall.
- A **base glow** quad (soft disc, stretched 24 × 6 m, `#ff8a3d`, additive, alpha `0.35 + 0.25·meanIntensity`) sits at z = −1.5 along the front, under all flames. Same flicker/reduced-flash rules as lights (§3.3).

### 5.3 Sparks and embers (instanced points or tiny quads, 1 draw call)

| Param | Value |
|---|---|
| Size | 0.06–0.12 m world; never below 2 px on screen (clamp in vertex shader) |
| Rise speed | 2–4 m/s up, x = wind × 0.8 m/s |
| Curl | lateral `±0.5 m/s` from curl noise at ~3 Hz |
| Lifetime | 1.0–2.2 s |
| Color | `#ffd27a` → `#ff6a2a` over life; alpha 1 → 0 over last 40%; HDR ×1.6 at birth |
| Spawn / s / burning cell | ground 0.3, shrub 0.6, canopy 2.0 (× 3 for 1.5 s on crown flare) |
| Reduced flash | Max alpha 0.7, spawn × 0.5 (M1) |

**Ember drift pickup** and **carried ember**: M1 §A4.8 shapes and colors, built as a flat 4-point star mesh (drift, 0.18 × 0.12 m, faces camera) with a soft additive glow billboard (r 0.6 m drift, 0.35 m carried). Not part of the spark pool.

### 5.4 Spot-fire arcs

- Event `spotFire {fromX, toX}`: one bright ember (0.18 m, `#ffd27a`, HDR ×2.5) flies a parabola from the source crown top to the landing column over **0.6 s** (`linear` in x, gravity-shaped y). Apex height = crown top + `0.35·|toX − fromX|` (min 6 m). z goes −1 → 0.
- **Trail:** 12-point ribbon, 0.4 s long, 0.10 m → 0 wide, same ramp, additive.
- **Landing:** ring on ground radius 0.2 → 1.6 m, `#fff3d6`, alpha 0.9 → 0, 350 ms `easeOutCubic`; one pool light pulses to 60 cd for 300 ms.
- Reduced motion: still drawn (gameplay info). Reduced flash: no light pulse, ember HDR ×1.2, ring alpha 0.5 stroke-only.

### 5.5 Smoke

Instanced spherical billboards, normal blending, sorted back-to-front once per frame (by z, then age), `depthWrite false`.

**Shader:** soft disc × tileable noise (128²) scrolled at 0.05 uv/s and rotated at ±0.1 rad/s per puff (curl). Fake lighting:
```
up      = uv.y                              // 0 bottom, 1 top
lit     = mix(underColor, topColor, smoothstep(0.2, 0.9, up))
under   = fireGlow #ff8a3d · glowK          // glowK = (1 - heightAboveGround/25) · meanFireIntensity, ≥ 0
topCol  = mix(#2b2224, #6b4a3e, clamp(distFromFront/40, 0, 1))   // M1 smoke color
color   = topCol + under·(1 - up)·0.8
alpha   = disc·noise · lifeAlpha · maxAlpha
```

| Element | Size over life (m) | Rise | Life | Max α | Count H / M / L |
|---|---|---|---|---|---|
| **Column** (above the front) | 6 → 18 | 3–5 m/s (`FIRE_FX.PLUME_RISE`), to 70 m (`PLUME_HEIGHT`); x drift `wind·1.2·(y/20)` m/s → bends downwind | 10–14 s | 0.55 | 60 / 40 / 24 |
| Per-cell smoke | 1.5 → 6 | 1.0 m/s | 3–5 s | 0.35 | 60 / 40 / 26 |
| Smolder wisps (ash < 6 s) | 0.8 → 2.5 | 0.6 m/s | 2–3 s | 0.25, color `#8a837c` | 20 / 14 / 8 |
| Sky haze sheets (n > 0.3) | 30 × 12 m, at z −20…−40 | drift x `wind·0.4` | 20 s | `0.15·n` | 20 / 16 / 12 |

- Column base sits at z −4 … −10 (behind the gameplay flames), so flames always draw on top of smoke.
- Column density: spawn rate × (0.4 + 0.6·n) and × the front's intensity. Minimum column height 40 m whenever wild fire burns (read from far away, §4.1 principle 2).
- The sun disc is drawn before smoke, so smoke passes in front of it.

### 5.6 B1 near-forest burn proxy

B1 trees have no sim state. They burn from the sim front's x so the forest *behind* the line burns too:
- x within `[frontX − 12, frontX + 2]`: Burning (§4.3, b from distance), 2 canopy cards each (High/Medium), 1 (Low), `tierAlpha` 0.7.
- x < `frontX − 12` and the sim column at that x is burnt: Collapse → Charcoal (cracks cool 14 s).
- Backburn-only areas: B1 stays alive (backburns are low ground fire).
- Purely visual; never shown on the gameplay strip.

### 5.7 Heat shimmer (High only)

- Region: projected screen bbox of x ∈ `[frontX − FIRE_FX.SHIMMER_BEHIND (16), frontX + SHIMMER_AHEAD (8)]`, y ∈ `[ground, ground + 14 m]`, feathered 15% on all edges.
- Offset: `SHIMMER_PX (9) · (viewH/720) · strength` px max, strength = `0.4 + 0.6·meanIntensity`; noise UV scale 0.6 at 1.2 Hz scrolling upward; refraction mask fades to 0 inside the bottom 10% (ground stays crisp).
- Off under reduced motion, Medium, Low.

### 5.8 Bloom and vignette

| Param | High | Medium | Low |
|---|---|---|---|
| Bloom (mipmap, `postprocessing` `BloomEffect`) | on | on | **off** |
| Luminance threshold / smoothing | 0.82 / 0.12 | 0.85 / 0.12 | — |
| Intensity | 1.1 | 0.8 | — |
| Radius | 0.70 | 0.60 | — |
| Reduced flash | intensity × 0.5 | × 0.5 | — |

**Vignette** (every tier, drawn as a screen-space quad with the low smoke, not a post pass): M1 §A2.4 exactly — `#1a0806`, center (60% x, 50% y), alpha `smoothstep(0.3, 1.0, n)·0.45`.

**Front off-screen hint** (M1 §A5.5): keep the screen-space left-edge glow in every tier (it is the only cue when the front is out of frame on phones). Breathing off under reduced flash.

---

## 6. Characters

All parts are code-built, flat-shaded Lambert with vertex colors; dimensions below are **unscaled meters** (origin at the feet, +x = facing, z = across). The whole rig is then scaled by the actor scale (§6.5). Animated parts are separate meshes parented in a small hierarchy (fox ≈ 13 draw calls incl. outline; rabbits instanced per part, ≈ 6 draw calls for all of them).

### 6.1 Fox (nose-to-rump 0.90 m, ear tip 0.77 m)

| Part | Primitive | Size (m) | Position (center) | Color |
|---|---|---|---|---|
| Body | `IcosahedronGeometry(1, 1)` scaled | radii 0.31 × 0.15 × 0.13 | (−0.02, 0.42, 0) | `#e07a3a`; belly faces (normal.y < −0.4) `#f6e6d2` |
| Chest | Icosahedron(1,1) | 0.11 × 0.10 × 0.10 | (0.18, 0.38, 0) | `#f6e6d2` |
| Neck | Cylinder, 6 seg | r 0.07, len 0.14, tilted 40° forward | (0.24, 0.48, 0) | `#e07a3a` |
| Head | Icosahedron(1,1) | 0.15 × 0.13 × 0.12 | (0.33, 0.56, 0) | `#e07a3a`, cheeks (lower 35%) `#f6e6d2` |
| Snout | Cone, 4 seg, pointing +x | r 0.07, len 0.18 | base at (0.42, 0.53, 0) | `#e07a3a`, underside + tip 0.06 `#f6e6d2` |
| Nose | Icosahedron(0.025, 0) | — | snout tip (0.56, 0.52, 0) | `#1a120d` |
| Ears ×2 | Cone, 3 seg | r 0.055, h 0.14 | (0.29, 0.70, ±0.06), splayed ±10° | `#e07a3a`, top 40% `#3a241a`, inner face `#f6e6d2` |
| Eyes ×2 | Icosahedron(0.022, 0) flattened | — | (0.42, 0.59, ±0.075) | `#1a120d` |
| Legs ×4 | Box, pivot at hip | 0.05 × 0.26 × 0.05 | hips: back x −0.20, front x 0.16; y 0.32; z ±0.06 | upper 50% `#e07a3a`, lower 50% `#3a241a` (socks) |
| Paws ×4 | Box | 0.07 × 0.03 × 0.05 | leg ends | `#3a241a` |
| Tail ×6 segments | Cylinder 6 seg, truncated | each 0.095 long (total 0.57); radii 0.06, 0.085, 0.09, 0.085, 0.065, 0.035 | chain from (−0.32, 0.45, 0) | `#e07a3a`; segment 5 half and 6 `#fbf3e8` |

### 6.2 Fox animation

| Behavior | Spec |
|---|---|
| **Gait frequency** | `f = clamp(1.1 + 0.28·|vx|, 1.1, 4.2)` Hz (7.5 m/s → 3.2 Hz). Phase accumulates `φ += 2π·f·dt` (never reset, so speed changes don't pop). |
| **Leg swing** | Front pair vs back pair in antiphase; left/right offset 0.12 cycle (gallop read). Amplitude: ±18° walk (|vx| < 2) → ±38° run (|vx| ≥ 6), linear between. Lower-leg "tuck": legs shorten 12% (scaleY) during the forward swing half. |
| **Body** | Bob `0.03 m·|sin φ|`; pitch `±4°·sin(φ)`; stretch scaleX `1 + 0.04·sin(2φ)`. Head counter-rotates 60% of body pitch (stable gaze). |
| **Idle** (|vx| < 0.2) | Breathing scaleY `1 ± 0.015` at 0.4 Hz; ear flick 8° for 150 ms every 3–5 s (hash); tail sways ±10° at 0.3 Hz. |
| **Tail spring** | Each segment angle (z-rotation, plus 30% y-rotation for depth) is a damped spring toward its parent: stiffness `k` 180 → 90 s⁻² from base to tip (linear), damping ratio ζ = 0.55. Rest target: −12° droop per segment at rest, 0° at |vx| ≥ 6 (streams level). Running adds a traveling wave `6°·sin(φ − 0.9·i)`. Integrate with semi-implicit Euler, substep if dt > 1/60. |
| **Slope** | Grounded body rotation = terrain angle × 0.8 (M1). |
| **Jump** | Anticipation squash scaleY 0.88 / scaleXZ 1.06, 60 ms → takeoff stretch scaleY 1.12 / XZ 0.94, 120 ms `easeOutQuad` → airborne pose (front legs +40°, back −30°, body rotation `atan2(vy, vx)·0.4`, clamp ±20°) → landing squash 0.85 / 1.10 for 90 ms → return over 140 ms `easeOutBack(1.7)`. Volume-preserving (scaleXZ = 1/√scaleY). |
| **Turn (facing flip)** | When vx < −0.5: yaw 0° → 180° over 160 ms `easeInOutSine` (3D turn, not a mirror flip). |
| **Dash** | Body scaleX 1.15 / scaleY 0.9 for dash duration. **Streak:** 5 additive horizontal quads behind the fox (0.03 m tall, 0.6–1.2 m long, at heights 0.2–0.6 m), `#fff3d6` α 0.5 → 0 over 250 ms. Tail trail ribbon (M1 §A4.7, 14 points, `#fbf3e8` α 0.35) while |vx| > 5. |
| **Carrying ember** | Ember mesh at snout tip + 0.02 m (§5.3). Fox material uniform `emberGlow` adds `#ff9a3d × 0.5 × (1 − dist(fragPos, snout)/0.4)²` (warm light on face and chest). Fading (≤ 3 s): glow radius 0.2 m, `#c2562a`, flicker 6 Hz ±35% (none under reduced flash; dimmer α 0.5 instead). |
| **Soaked** (`soakT > 0`) | Albedo × 0.72 and hue-shift fur toward `#a8582a` (body), `#cbbfae` (cream) — reads "wet, darker". Cool fresnel rim `#8fd3dc × 0.45` (immunity cue). Drips: 3/s, 0.04 m, `#bfe9ef`, fall under 9.8 m/s², life 0.5 s, from random body points. Over the last 1 s of soak, lerp back. |
| **Run-over** | Leap up-right (vx 6, vy 7 m/s, gravity 9.8) over 600 ms, alpha → 0 (dithered). Never a collapse. |

### 6.3 Rabbit (nose-to-tail 0.40 m, ear tip 0.36 m)

| Part | Primitive | Size (m) | Position | Color |
|---|---|---|---|---|
| Body | Icosahedron(1,1) scaled | 0.15 × 0.10 × 0.09 | (0, 0.12, 0) | `#d8c8b0`; belly faces `#efe6d8` |
| Haunch ×2 | Icosahedron(1,0) | 0.07 × 0.06 × 0.04 | (−0.07, 0.08, ±0.06) | `#cdbda4` |
| Head | Icosahedron(1,1) | 0.085 × 0.08 × 0.075 | (0.12, 0.21, 0) | `#d8c8b0` |
| Ears ×2 | Cone 4 seg, flattened z ×0.45 | base r 0.025, h 0.14 | base (0.10, 0.27, ±0.03), tilted back 20° / 10° | `#d8c8b0`; front face `#e7b7a8` |
| Eye ×2 | Icosahedron(0.015, 0) | — | (0.17, 0.22, ±0.05) | `#1a120d` |
| Nose | Icosahedron(0.01, 0) | — | (0.20, 0.20, 0) | `#c98a80` |
| Tail puff | Icosahedron(1,0) | r 0.05 | (−0.15, 0.15, 0) | `#fbf6ee` |
| Fore paws | Box | 0.03 × 0.06 × 0.03 | (0.08, 0.03, ±0.03) | `#cdbda4` |

**Follower z-lanes** (so rabbits never hide behind the fox or each other): follower i ∈ 0..5 sits at z = `[+0.30, −0.30, +0.50, −0.10, +0.20, −0.40][i]`.

### 6.4 Rabbit animation

| Behavior | Spec |
|---|---|
| **Following hop** | `phase += dt·2π·(2 + |vx|/3)`; y = `0.12 m·|sin phase|` (pre-scale); per-rabbit phase offset by id hash. Contact squash scaleY 0.80 / XZ 1.12 for 70 ms; takeoff stretch 1.15 / 0.93; apex: ears tilt back +15°. Ears are springs (k 220 s⁻², ζ 0.4) so they flop on landing. |
| **Idle (not yet joined)** | Sitting; ear twitch 8° for 150 ms every 2–4 s; nose wiggle scaleY ±10% at 6 Hz for 0.5 s every 3–6 s. |
| **Recruit** | One 0.25 m hop + ring `#fbf6ee` α 0.6 → 0, r 0.2 → 0.6 m, 350 ms (M1). |
| **Enter water** | From the bank edge, an arc hop to its huddle slot: **450 ms**, apex 0.5 m (pre-scale) above the higher of bank/slot, `easeOutQuad` up / `easeInQuad` down. Rabbits stagger 120 ms each. Slots spread across the stream width in x and in **z ∈ {−0.8, −0.3, +0.3, +0.8}** (the stream has depth, so the huddle reads as a group, not a line). |
| **Splash** | On entry: ring on water r 0.1 → 0.9 m, `#dff6f8` α 0.8 → 0, 400 ms `easeOutCubic`; 8 droplets (0.04 m, `#bfe9ef`) launched vy 2.5 m/s, ±1.2 m/s lateral, life 0.5 s. |
| **Huddle** | Body sinks so the water line sits at 40% of body height (belly under). Bob `y = 0.025·sin(2π·0.6t + id)`; ear twitch every 2–4 s; heads face the fire (−x) at 30% yaw. **Shiver** when refuge danger > 0.5: x jitter ±0.01 m at 14 Hz × danger; ears flatten back 30° × danger. |
| **Cheer** (banked) | 2 hops, apex 0.35 m (pre-scale), 320 ms each, staggered 80 ms per rabbit, ears straight up, then sit facing the camera (yaw 70°) for 1.5 s. |
| **Scatter** | Turn away from camera (yaw toward −z/+x) over 150 ms, hop off along direction (+0.6, 0, −0.8) at 9 m/s into B1; after 0.6 s fade over 0.5 s (fog swallows them). Never show harm. |

Reduced motion: hop amplitude halved (0.06 m), no shiver jitter (ear flatten stays — it's the non-motion cue), no ear springs (rigid), splash ring kept, droplets off.

### 6.5 Actor scale and minimum on-screen sizes

| Scale (render-only, never touches collision) | Desktop (h ≥ 480) | Small (h < 480) |
|---|---|---|
| Fox `ACTOR_SCALE_3D` | **1.55** | **1.85** |
| Rabbit = fox scale × `RABBIT_SCALE_3D` | × **1.5** | × **1.5** |
| Wide-framing boost | × `(1 + 0.25·wide)` for all actors | same |

Resulting heights (feet → ear tip) at **calm framing**:

| Viewport | ppm | Fox | Rabbit |
|---|---|---|---|
| 1280×720 | 39.6 | 1.19 m → **47 px** (≥ 40 ✓) | 0.84 m → **33 px** |
| 844×390 | 26.4 | 1.42 m → **38 px** (≥ 36 ✓, was ~25) | 1.00 m → **26 px** |
| 1280×720 widest (D 90.3) | 14.9 | 1.49 m → 22 px | 1.04 m → 16 px |
| 844×390 widest (W 72 m) | 11.7 | 1.78 m → 21 px | 1.25 m → 15 px |

Acceptance: at calm framing, fox ≥ 40 px (desktop) and ≥ 36 px (844×390); rabbits ≥ 24 px on both. Measure in Playwright via projected bbox (expose `debugInfo.foxPx`).

### 6.6 Actor readability rules

- Actors draw after the gameplay strip and before flames; flames in front of a fox inside a burning column remain correct (danger read).
- Rim + inverted-hull outline (§3.4) whenever n > 0.3.
- Fox orange `#e07a3a` must never sit on a same-luminance flame: the outline thickness reaches full 0.022 m at n ≥ 0.7, and the fox's shadow-side faces stay ≤ 40% luminance of the flame core behind it.

---

## 7. Refuge visuals

All refuge visuals key off the shared `RefugeSnapshot` (`state`, `count`, `danger`, `failAccum`, `protected`) and the `sheltered` / `refugeBanked` / `refugeFailed` events.

### 7.1 Light column (every refuge, from 120 m ahead until 40 m behind the camera's left edge)

- Open `CylinderGeometry`, 16 radial segments, radius `(x1 − x0)/2 + 0.3`, centered on the water at z = 0, height **9 m**.
- Additive, `toneMapped false`, `depthWrite false`, fog off (must read through smoke from far away).
- Color `#8fd3dc`. Alpha by height: 0.22 at the water → 0 at the top (`(1 − y/9)^1.5`), and × `0.6 + 0.4·(1 − |dot(N, V)|)` so the column's edges glow brighter than its middle (volumetric look).
- Inner streaks: noise bands scrolling **up at 0.3 m/s**, ±20% alpha.
- Sparkles on the water: 3 at a time, `#dff6f8`, 0.05 m, life 1.2 s (M1). Reduced motion: no streak scroll, no sparkles; column stays.
- It is the only cool vertical light in a warm scene. Never tint it warm.

### 7.2 Danger ring (state = `sheltering`)

- Flat `RingGeometry` (48 segments) lying on the water surface (+0.02 m): inner radius `(x1 − x0)/2 + 0.4`, width `0.12 + 0.10·danger` m. Squashed in z to 0.55 so it reads as an ellipse on the water at −8° pitch.
- Color `lerp3(#8fd3dc, #ffb36b, #ff6a3d, danger)`, unlit, `toneMapped false`, intensity HDR × `(0.6 + 0.8·danger)` (bloom picks it up only when hot).
- **Warming curve:** `danger` is eased on the render side with τ 0.3 s, so the ring warms smoothly.
- **Non-color cue 1:** clockwise arc over the ring (from 12 o'clock as seen on screen) shows `failAccum / 1.0`, 0.06 m wide, `#fff3d6`.
- **Non-color cue 2:** at `danger ≥ 0.7`, width pulses ±0.03 m at 1.5 Hz and a flame glyph appears in the marker (§7.5). Reduced flash: no pulse.

### 7.3 Banked payoff sequence (t = 0 at `refugeBanked`)

| t (ms) | Element | Animation |
|---|---|---|
| 0 → 150 | Light column | alpha 0.22 → **0.60**, radius × 1.25, `easeOutQuad` (reduced flash: → 0.35 over 400 ms) |
| 0 → 300 | Marker | pop 1 → 1.2 → 1, `pop` easing; icon → check, pill "Safe N" (existing copy) |
| 0 → 600 | Water bloom ring | r (half-width) → 3.0 m, `#dff6f8` α 0.8 → 0, `easeOutCubic` (reduced flash: α 0.5, stroke only) |
| 0 → 300 | Danger ring | color → solid `#8fd3dc`, width → 0.18 m; arc sweep fades out |
| 100 → 1,500 | Sparkles | 24 motes rise from the water 0.5 → 4 m, 0.06 m, `#dff6f8`, twinkle α 0 → 1 → 0 (0.4 Hz, under 3 Hz) |
| 200 → 1,200 | Rabbits | Cheer (§6.4), staggered 80 ms |
| 150 → 2,500 | Light column | settles 0.60 → **0.30** (`easeInOutSine`), stays at 0.30 while on screen |
| 4,000 | Marker | shrinks to 70%, α 0.6 (M1) |
| Protected (`protected = true`) | extra | Ring of 8 small amber glints `#ffc27a` around the column at 2 m height for 1.2 s — the "your backburn did this" flourish |

No camera shake. If on screen, the shelter pull-back hold (`SHELTER_HOLD_S`) keeps it framed; otherwise the inset shows it (§8).

### 7.4 Failed grey-out (t = 0 at `refugeFailed`)

| t (ms) | Element | Animation |
|---|---|---|
| 0 → 600 | Light column | alpha → 0, `easeOutQuad` |
| 0 → 800 | Water | desaturate × 0.3 toward `#6f7a7c` (§4.5) |
| 0 → 300 | Ring | → dashed `#9a948c` (12 dashes, 60% duty), width 0.12 m, no glow |
| 0 → 150 | Rabbits | start scatter (§6.4) |
| 0 | Marker | icon → "away" arrow, count pill hidden; after 3 s α 0.5 |

Calm, quiet, never red. No shake, no flash.

### 7.5 Marker billboard

- `Sprite`, `sizeAttenuation: false`, `depthTest: false`, renders last in the main pass; anchored 3.2 m × actor scale above the water center.
- Screen size: plate 30 px × uiScale (min 24 px), as M1 §A4.9: plate `#0d161c` α 0.78, ring 2.5 px by state, icon 16 px `#f5efe4`, count pill (Manrope 700, 12 px).
- Texture: one 1024×256 canvas atlas generated at init at 2× pixel density from the M1 SVG icon paths (`Path2D`): states idle / sheltering / sheltering-hot (flame glyph) / banked / failed × counts 0–6. Sheltering ring color is *not* baked: the ring is a separate tinted sprite so it can lerp with `danger`.
- Idle bob ±0.1 m at 0.5 Hz (static under reduced motion).

---

## 8. Picture-in-picture inset (3D)

Visibility, refuge pick, rect and linger use `render/shared/framing.ts` unchanged (`pickInsetRefuge`, `insetRect`, `INSET.LINGER_S` 2.5 s, `INSET.FADE_S` 0.25 s).

### 8.1 Camera: three-quarter view (fixes 14 px rabbits)

Side-on framing can't make rabbits big *and* show the fire 20 m away. A 3D camera can: look down the line from in front of the refuge, so the huddle is in the foreground and the approaching fire recedes behind it.

| Param | Value (xc = refuge center x, wy = water y) |
|---|---|
| FOV | 34° vertical |
| Position | (xc + 5.5, wy + 2.6, **+7.5**) |
| Look-at | (xc − 9.0, wy + 1.4, −1.5) → yaw ≈ 58° from side-on, pitch ≈ −5° |
| Distance to huddle | ≈ 9.7 m |
| What's in frame | Huddle in the right third, lower half; the gameplay line receding to the left: burnt gap (8–25 m back) and the fire front within ~45 m, with the smoke column above |
| Excluded | Foreground props (layer mask); post-processing |
| Drift | Slow orbit yaw ±2° over 12 s (`easeInOutSine`); none under reduced motion |
| Atmosphere | Inset-local nearness `n_i = clamp(1 − (xc − frontX)/90, 0, 1)` (EMA τ 0.6 s): set fog/sky/hemi uniforms before the inset pass, restore after |

Terrain/backdrop chunk caches must retain `[xc − 70, xc + 10]` while an inset is live.

### 8.2 Size per breakpoint and actor boost

| Viewport | Inset rect (from `insetRect`) | Inset ppm at huddle | Rabbit (× `INSET_ACTOR_BOOST_3D` **1.3**) |
|---|---|---|---|
| 1920×1080 | 400 × 225 | 38 | 41 px |
| 1280×720 | 384 × 216 | 36.4 | **40 px** |
| 844×390 (touch) | **205 × 115** | 19.4 | **25 px** (≥ 24 ✓, was 14) |

- **Phone room:** on small viewports, while an inset is live, the calm fox anchor eases 0.30 → **0.42** through the anchor spring (`INSET_ANCHOR_SMALL = 0.42`), so `insetRect` has room right of the Brake button (otherwise it would hide). Ahead view stays ≥ 18 m.
- The inset actor boost applies only in the inset pass (scale the rabbit/fox instance matrices before the pass, restore after).
- Rendering: render the inset into a `WebGLRenderTarget` at inset size × min(DPR, 1.5) (Low: × 1.0), then composite it with a screen-space quad using a rounded-rect SDF mask (radius 10 px) so corners match the DOM frame and opacity can fade. Scissor-only rendering is acceptable on Low with square corners.

### 8.3 Frame and label (M1 tokens, DOM, `aria-hidden="true"`)

| Element | Style |
|---|---|
| Frame | 2 px border, radius `--r-md` (10 px), `--shadow-plate`. Border color by state: sheltering = the ring color (`lerp3(#8fd3dc, #ffb36b, #ff6a3d, danger)`), banked = `--c-cool-ring`, failed = `#9a948c` dashed |
| Label pill | top-left, 8 px inset; `--c-plate` bg + `--blur-plate`; `--fs-12` weight 700, `--c-ink`; padding 2 × 8 px; radius `--r-pill`. Text from the existing inset copy keys (e.g. "Stream 2 · 3 sheltering") |
| Show / hide | opacity 0 → 1 and scale 0.96 → 1 over `INSET.FADE_S` (250 ms), `--ease-out`; hide reverses with `--ease-in`. Reduced motion: opacity only, 100 ms |

Screen-reader announcements stay with the existing Announcer (unchanged).

---

## 9. Quality tiers

| Feature | **High** | **Medium** | **Low** |
|---|---|---|---|
| DPR cap | 2.0 desktop / 1.5 phone | 1.25 | 1.0 |
| Post (composer) | Bloom + shimmer + tone map | Bloom + tone map | **None** (renderer tone mapping) |
| MSAA | 4× | 2× | context AA |
| Fire point lights | 6 | 4 | 2 |
| Flame cards cap (main view) | 700 | 480 | 300 |
| Cards per burning cell | §5.1 H | §5.1 M | §5.1 L |
| Sparks cap | 400 | 260 | 160 |
| Smoke cap | 160 | 110 | 70 |
| Misc (droplets, sparkles, splash, rings) | 80 | 60 | 40 |
| **Total particles** | **1,340** (≤ 1,500) | 910 | 570 |
| Back wall cards | 1 per 1.5 m | 1 per 2 m | 1 per 3 m |
| B1 proxy burning | 2 cards/tree | 2 | 1 |
| Backdrop rows | B1–B3 + R1–R3 | B1, B2, B3 (B3 density ½) + R1–R3 | B1, B2 (½ density) + R1–R3 |
| Grass tufts | 4 rows | 3 rows | 2 rows (z −1.0, +0.4) |
| Foreground props | all | trunks + clumps | trunks only |
| Water | full shader | full | 1 ripple octave, no edge foam |
| Actor outline (inverted hull) | yes | yes | yes |
| Inset | RT, local light | RT, local light | RT at DPR 1, emissive only, 0.5 particle scale |
| Tree burn shader (emissive, cracks) | yes | yes | yes |

**Low still tells every story beat:**
1. *Fire is big:* back wall (min 5 m), crown plume cards, smoke column (min 40 m) and B1 proxy burning remain. Without bloom, flame cores are already near-white `#fff6d5` from the ramp.
2. *Fire lights the forest:* 2 point lights on the top clusters + emissive inner-glow trees + base glow quad.
3. *Burnt vs fuel:* ash hard cut, speckles, skeleton trees, tufts gone — all shape cues, no post needed.
4. *Rabbits enter the water and huddle:* full actor animation, splash ring, z-spread huddle.
5. *Refuge danger/bank/fail:* column, ring (color + arc + glyph), payoff timing, grey-out — none depend on post.
6. *Off-screen refuge:* inset stays on.
7. *Nearness journey:* sky, fog, hemi/sun, vignette (screen quad) and low smoke all run on Low.

Tier switching (from `quality.ts`) applies at the next frame; particle pools shrink by refusing spawns (never kill live particles); composer is created lazily for High/Medium and disposed when dropping to Low.

---

## 10. Reduced motion and reduced flash (3D)

Flags come from settings (`RenderFlags`), applied next frame, in every tier.

| Effect | Normal | Reduced motion | Reduced flash |
|---|---|---|---|
| Camera shake | rotational trauma | **Off** | unchanged |
| Zoom/anchor spring | 0.7 s | 1.1 s | unchanged |
| Title drift / yaw sway, run-over dolly, inset orbit | on | **Off** | unchanged |
| Heat shimmer | High only | **Off** | unchanged |
| Tree / tuft / clump sway, water scroll, column streaks, sparkles, marker bob | on | **Off** | unchanged |
| Tree collapse | 0.9 s | instant | unchanged |
| Particle caps | tier | × 0.5 | sparks α ≤ 0.7, spawn × 0.5 |
| Fox tail trail, dash streaks | on | **Off** | unchanged |
| Rabbit hop amplitude / shiver / ear springs | full | ½ / off (ear flatten kept) / rigid | unchanged |
| Flame shader noise scroll | 1.6 / 2.7 uv/s | × 0.5 (flames still move: they're gameplay info) | unchanged |
| Point light flicker + breathing | on | unchanged | **Off**; EMA τ 0.4 s |
| Tree burning glow flicker, base glow flicker, ember flicker | on | unchanged | **Off** |
| Crown flare (plume bump, spark ×3) | ×1.25 | unchanged | ×1.1, no spark burst |
| Bloom intensity | tier | unchanged | × 0.5 |
| Spot-fire arc | full | **kept** | ember HDR ×1.2, no landing light pulse |
| Banked column flare | 0.60 in 150 ms | unchanged | 0.35 over 400 ms |
| Danger ring pulse | 1.5 Hz | unchanged | **Off** |
| Front-glow breathing | 0.5 Hz | unchanged | **Off** |

Rule: no full-screen or large-area luminance change faster than 3 Hz under reduced flash (WCAG 2.3.1); flame cards are small-area and keep their (slowed, smooth) noise.

---

## 11. Key frames (compare screenshots against these)

Capture with `scripts/m15-shots.mjs`-style Playwright + `?debug=1` autopilot, `?renderer=3d`, at 1280×720 and 844×390.

### KF1 — Calm dawn run (n ≈ 0, ~40 m in, nothing burning in frame)
Sky: deep teal `#1d3b4a` at top through sage to a warm peach horizon `#f2c28b`; pale sun disc upper right. Three ridge silhouettes step back in increasingly hazy blue-grey; B3/B2 forest rows read as soft teal-green bands, B1 as distinct dark-green pines. The gameplay strip is a sunlit grass ribbon with spiky tufts, pines just behind it, shrubs, a darker apron below fading toward the bottom edge. Fox at 35% width, ground line at 70% height, **47 px tall**, mid-gallop, tail streaming level, sunlit on its right side; a soft blob shadow under it. One foreground trunk may be crossing the frame (not over the fox). No orange anywhere except the fox. At far left, a faint warm edge glow (front off-screen hint) only if the fire is within ~60 m.

### KF2 — Fire close behind, crown fire (gap ≈ 15 m, n ≈ 0.85)
Camera pulled back (D ≈ 60–75 m), fox at ~50% width, ground at ~75%. Left 40% of frame is fire: a three-layer wall — dim tall back-wall flames at z −6 with charcoal B1 trunks silhouetted against them, bright gameplay flames, and 2–3 crowning pines whose crowns glow from inside and carry 5 m flame cards rising above them, cores blooming white-yellow, tips dark red. A smoke column climbs from behind the front to the top of the frame, bending right with the wind, its underside lit orange, its top dark plum; the sun is a dull red disc behind it. Sky is deep red-maroon; fog has turned B2/B3 into amber silhouettes. Fire light rakes the ground and the fox from the left (warm rim + thin dark outline). Sparks drift right. Shimmer ripples the trees just ahead of the front (High). Vignette darkens the left edge. A spot-fire arc may be mid-flight with its trail.

### KF3 — Rabbits hopping into the stream (on screen, n ≈ 0.4)
Shelter pull-back holds the stream in frame. The water ribbon runs from the backdrop toward the camera, teal with warm-peach highlight dashes. Three rabbits, mid-arc in a 120 ms stagger, leave the bank: one airborne with ears trailing, one landing in a splash ring with droplets, one already sitting belly-deep at a different z-depth. The cool light column rises from the water, the ellipse ring on the water is still cool `#8fd3dc`, the marker shows the hourglass and "3". Rabbits are ≥ 33 px (desktop) / 26 px (phone). The fox is landing in the water a few meters right, fur darkened (soaked) with a cool rim and drips.

### KF4 — Fire dies at the burnt gap, seen in the inset (main view running ahead)
Bottom-left inset, 384×216 (desktop) / 205×115 (phone), rounded frame tinted amber (danger ~0.4), label "Stream N · 3 sheltering". Three-quarter view: the huddle big in the right foreground (rabbits ≥ 40 px desktop / ≥ 25 px phone) bobbing in teal water, ring amber with a partial white arc. Receding to the left: a long dark ash swathe with speckles and black skeleton trees with fading orange cracks (the backburn), and at its far end the main fire wall — flames shrinking and guttering as they reach the ash, smoke column leaning over. The main view meanwhile shows the fox running in calm-ish amber light.

### KF5 — Banked payoff (on screen or in inset, t ≈ 400 ms after `refugeBanked`)
The light column has flared to its brightest (wider, near-white cyan core, edges glowing), a bloom ring is spreading across the water, cyan motes rise, and the rabbits are mid-cheer hop with ears straight up. The ring is solid cool cyan; the marker has just popped to a check with "Safe 3". If protected, amber glints circle the column. Behind, the burnt gap is cold and the fire is gone from that stretch; only grey smolder wisps rise. Overall the frame is the coolest, calmest image in the run — the emotional payoff is *relief*, so no shake, no red.

---

## 12. Render order (main pass)

1. Sky quad + sun disc · 2. Ridges R3 → R1 · 3. B3 → B1 (opaque) · 4. Back floor, gameplay strip, apron, shrubs, tufts · 5. Sim trees · 6. Blob shadows · 7. Actors (+ outline hulls) · 8. Water · 9. Refuge column + ring (additive) · 10. Smoke (back-to-front) · 11. Back wall + gameplay flames + base glow (additive, one instanced mesh) · 12. Sparks, ember drifts, spot arcs · 13. Foreground props · 14. Marker sprites · 15. Screen quads: low smoke, vignette, front-edge glow · 16. Post (High/Medium) · 17. Inset composite.

## 13. Design acceptance checklist

- [ ] Calibration rule (§0) passes at n = 0 for foliage and grass band.
- [ ] Fox ≥ 40 px (1280×720; target 47) and ≥ 36 px (844×390) at calm; rabbits ≥ 24 px everywhere at calm and in the inset.
- [ ] KF1–KF5 captured in High and Low at both viewports; Low frames still show every element named in §9's story-beat list.
- [ ] Burnt vs fuel distinguishable in a greyscale screenshot (shape + luminance).
- [ ] Under reduced flash, no frame-to-frame luminance swing > 10% over > 25% of the screen at > 3 Hz (measure via Playwright frame diff).
- [ ] Draw calls ≤ 150 incl. inset (`debugInfo.drawCalls`), lights ≤ 6, particles ≤ 1,500.
