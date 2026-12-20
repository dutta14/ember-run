# Ember Run — M1 Visual & Interaction Design Spec

Inputs: `ember-run-design.md`, `ember-run-architecture.md`, `ember-run-pm-spec.md` (its OQ recommendations are treated as decisions). This spec is the contract for `src/render/*` (Part A) and `src/ui/*` + `src/index.css` (Part B). Copy strings come from the PM content table (§4 of the PM spec) and the Copywriter's output. Where this spec names a string, it uses the PM's string ID.

Conventions:
- World sizes are in **meters (m)**. Convert with `PX_PER_M` (§A9). Screen-space sizes are in **CSS px** and scale with `uiScale = clamp(viewportHeight / 720, 0.6, 1.5)` unless marked "fixed".
- Colors are sRGB hex. "calm → near" means the value lerps with fire nearness `n` (§A2).
- `lerp3(a, b, c, n)`: from a to b over n ∈ [0, 0.5], then from b to c over n ∈ [0.5, 1]. Lerp per channel in sRGB. This is intentionally simple and deterministic.
- Every contrast ratio below was computed with the WCAG 2.1 relative-luminance formula. §B12 has the table.

---

# PART A — The game world (PixiJS 8)

## A1. Layer stack (back → front)

| z | Container | Blend | Contents | Parallax factor (normal / reduced motion) |
|---|---|---|---|---|
| 0 | `skyLayer` | normal | Full-screen vertical gradient quad (3 stops) | 0 (screen-fixed) |
| 1 | `ridgeFar` (L1) | normal | Smooth far ridges | 0.05 / 0.05 |
| 2 | `ridgeMid` (L2) | normal | Mid ridges + sparse pine tips | 0.15 / 0.15 |
| 3 | `forestFar` (L3) | normal | Dense small pine silhouettes | 0.30 / 0.30 |
| 4 | `forestNear` (L4) | normal | Larger pine silhouettes | 0.50 / **0.30** |
| 5 | `hazeBack` | normal | Full-screen haze tint between parallax and the playfield | 0 |
| 6 | `terrainView` | normal | Ground body, ground top band, grass tufts, ash, water, shrubs, trees | 1.0 |
| 7 | `glowLayer` | **add** | Per-cluster fire glow sprites, ember glows, refuge cool beacon | 1.0 |
| 8 | `actorsView` | normal | Rabbits, fox, tail trail, carried ember, ember drifts, refuge markers | 1.0 |
| 9 | `flameLayer` | **add** | Flame sprites, sparks | 1.0 |
| 10 | `smokeLayer` | normal | Smoke puffs | 1.0 |
| 11 | `frontGlow` | **add** | Left-edge front glow (screen-space) | 0 |
| 12 | `hazeFront` | normal | Foreground smoke haze + vignette (screen-space) | 0 |

Flames draw in front of the fox on purpose: a fox inside a burning column reads as "in danger" without extra UI.

## A2. Fire nearness and atmosphere

```
gap   = fox.x - fire.frontX               // snapshot.fireGap
nRaw  = clamp(1 - gap / 90, 0, 1)
n     = n + (nRaw - n) * (1 - exp(-dt / 0.6))   // render-side EMA, tau 0.6 s
```
The EMA stops the palette jumping when the rubber band ignites a spot behind the fox. Use `n` for everything in Part A. Keep it in `palette.ts` and expose `atmosphere(n)`, which returns all derived colors for the frame. Recompute only when |Δn| > 0.002.

### A2.1 Sky gradient (screen-space quad, stops at 0%, 55% and 100% of viewport height)

| Stop | Calm (n = 0) | Amber (n = 0.5) | Fire-near (n = 1) |
|---|---|---|---|
| Top (0%) | `#1d3b4a` | `#3a2f3a` | `#2a0f12` |
| Mid (55%) | `#5f8a8b` | `#b0603a` | `#8a2a1c` |
| Horizon (100%) | `#f2c28b` | `#ffb05a` | `#ff7a2e` |

Color per stop = `lerp3(calm, amber, near, n)`. Build the gradient as a 1×256 generated texture stretched to the screen. Regenerate it only when `n` changes by more than 0.002. This is the "dawn teal → amber → deep red" arc.

### A2.2 Parallax silhouettes (base colors before haze)

| Layer | Calm | Amber | Fire-near |
|---|---|---|---|
| L1 far ridges | `#6f8f95` | `#a06a55` | `#7a3a30` |
| L2 mid ridges | `#4f7076` | `#7d4a3c` | `#5e2a26` |
| L3 far forest | `#35555a` | `#55342f` | `#431e1d` |
| L4 near forest | `#24403f` | `#3a2622` | `#2e1414` |

### A2.3 Haze (atmospheric depth and smoke)

```
hazeColor  = lerp3(#cfd8cf, #e0a070, #b8583a, n)
hazeAmount = 0.15 + 0.45 * n
layerColor = mix(baseColor, hazeColor, hazeAmount * depthWeight)
depthWeight: L1 1.0 · L2 0.75 · L3 0.5 · L4 0.3
```
- `hazeBack` (z5) is a full-screen rect of `hazeColor`, with alpha `0.04 + 0.18 * n`.
- `hazeFront` (z12) is a full-screen vertical gradient of `hazeColor`: alpha `0.10 * n` at the bottom and 0 at the top. This is low smoke hugging the ground.

### A2.4 Vignette (part of `hazeFront`)

- A radial gradient texture generated once: 512×512, transparent center, color `#1a0806` at the edge.
- Draw it full-screen with its center offset to 60% x and 50% y, so the left side (fire side) is heavier.
- Alpha = `smoothstep(0.3, 1.0, n) * 0.45`. It's 0 until the fire is fairly close.

### A2.5 Terrain colors

Terrain lerps toward fire colors only by `nt = n * 0.6`. The playfield keeps its identity, so safe/danger cues stay stable.

| Element | Calm | Fire-near (at nt = 0.6) | Notes |
|---|---|---|---|
| Ground body (fuel) | `#2f4a3a` | `#3a2a20` | Polygon from the top band down to the screen bottom |
| Ground top band (fuel), 0.30 m thick | `#5b7a4f` | `#7a5a36` | Has grass tufts on top |
| Grass tufts | `#6f8f5c` | `#93703f` | See §A4.4 |
| Ash ground body | `#1c1a1b` | `#1c1a1b` | Fixed. Doesn't lerp. |
| Ash top band, 0.30 m | `#211e20` | `#211e20` | Fixed. Flat edge. |
| Ash speckles | `#8a837c`, alpha 0.5 | same | See §A6 |
| Smolder dots (burnt < 6 s ago) | `#ff7a2e`, alpha 0.7 → 0 over 6 s | same | Static alpha under reduced flash |
| Water body | `#3f8fa0` | `#3f7f8f` | Stays cool on purpose |
| Water surface line, 2 px fixed | `#bfeaf0` | `#d8d0c0` | |
| Water highlight dashes | `#dff6f8`, alpha 0.8 | `#ffd9b0`, alpha 0.6 | Fire reflection is only a hint |
| Pine foliage (alive) | `#2b4a3c` | `#33241e` | |
| Pine trunk | `#3a2c22` | `#2a1c16` | |
| Pine foliage (burning) | `mix(alive, #ff8a3d, 0.25 + 0.35 * burnFrac)` | | `burnFrac` = 1 − fuel / initialFuel for the canopy cell |
| Pine (burnt / charcoal) | `#1b1716` | `#1b1716` | Shape changes too (§A4.1) |
| Shrub (alive) | `#3d5a3f` | `#4a3324` | |
| Shrub (burnt stubs) | `#1b1716` | | |

Measured contrast (shape cues are primary; these are the backup):
- Fuel top band vs ash top band: 3.42:1 calm, 2.63:1 near.
- Water vs ash: 4.44:1.

## A3. Parallax ridge generation

Generate each layer once per 2,048 px "tile" of layer-space x, from a seeded 1D fbm (`noise.ts`) using the terrain seed XOR the layer index. Cache tiles as `Graphics` and recycle them as they scroll. Sizes below are at 720 px viewport height. Multiply them by `uiScale`.

| Layer | Baseline (from top) | Amplitude | Wavelength | Octaves | Silhouette detail |
|---|---|---|---|---|---|
| L1 | 58% | 70 px | 900 px | 3 (gain 0.45) | Smooth, rounded ridgelines. No trees. |
| L2 | 64% | 55 px | 600 px | 3 (gain 0.5) | Ridges plus sparse pine tips: 1 per 40–90 px, 10–18 px tall, 6–9 px wide |
| L3 | 70% | 30 px | 420 px | 2 | Dense pines along the edge: 1 per 10–22 px, 24–48 px tall, width = 0.42 × height. Single triangles. |
| L4 | 76% | 18 px | 300 px | 2 | Pines: 1 per 18–40 px, 50–110 px tall, built from 2 stacked triangles (lower 0.45 × height wide, upper 0.32 × height) |

Each layer polygon fills to the bottom of the screen. Layers never draw outlines. Flat fills only.

## A4. Silhouette construction (world, meters)

Render-only scale: `ACTOR_VISUAL_SCALE = 1.3`, or **1.6** when viewport height < 480 px. It applies to the fox, rabbits, ember drifts and refuge markers only, never to terrain or trees. It doesn't touch collision. It keeps the 0.9 m fox readable on phones, where it would otherwise be about 13 px.

### A4.1 Pine tree (from `Tree {x, height H, trunkW}`)

- **Trunk:** rect `trunkW × 0.30H` from the ground up, color trunk.
- **Foliage:** `tiers = H >= 8 ? 4 : 3`. Foliage span `S = 0.78H`, starting at `0.22H`. `step = S / (tiers + 0.6)`.
  - For tier k = 0 (bottom) … tiers−1:
    - `baseY = 0.22H + k * step`
    - `apexY = min(H, baseY + 1.6 * step)`
    - `halfW = 0.20H * (1 - 0.22k)`
  - Draw each tier as an isosceles triangle `(x − halfW, baseY) (x + halfW, baseY) (x, apexY)`. Draw bottom tier first.
- **Sway (alive):** apex x offset `0.04 m * sin(t * 1.3 + x * 0.7) * (0.5 + wind / 6)`. Under reduced motion: 0.
- **Burning:** foliage tint as in §A2.5, plus crown flames (§A5.3).
- **Burnt (charcoal):** the shape changes so it reads without color.
  - The trunk stays, narrowed to 0.8 × `trunkW`, full height `0.92H`.
  - Foliage is replaced by 3 pairs of bare branch strokes. They're 2 px fixed width at `0.45H`, `0.62H` and `0.78H`, each 0.18H long, angled 35° upward.
  - Everything is `#1b1716`.
  - Transition from burning to burnt over 0.6 s: foliage alpha 1 → 0 while the branches fade in. Under reduced motion, swap instantly.

### A4.2 Shrub

- 3 overlapping circles in a dome.
- Radius `r = 0.35 + 0.35 * shrubFuel` m.
- Circle centers at (−0.6r, 0.55r), (0, 0.8r), (0.6r, 0.5r) relative to the ground.
- Once burnt: 2–3 stubs (1.5 px wide, 0.15–0.3 m tall, `#1b1716`). Pick the count with a deterministic hash of the column, not the RNG.

### A4.3 Ground

- **Top band:** 0.30 m thick, following `heightAt(x)`. Sample it per 1 m column for visible columns, plus 2 extra columns each side.
- **Body:** fills down to the screen bottom.
- **Fuel and ash:** fuel columns and ash columns draw their own band color. Where a fuel column meets an ash column, the boundary is a hard vertical cut, not a blend. That makes the burnt gap's edge read crisply.

### A4.4 Grass tufts (fuel only — the key "unburned" texture)

- Place a tuft every 0.5 m on fuel ground, with x jitter ±0.12 m from a column hash.
- Each tuft has 3 blades. Each blade is a thin triangle with a 0.04 m base, height `(0.18 + 0.17 * groundFuel) m`, leaning −15°, 0° and +12°.
- Blade tips sway `0.02 m * sin(t * 2 + x)` (0 under reduced motion).
- Ash, water and burning columns have **no tufts**.
- Result: unburned ground has a spiky, textured edge. Burnt ground has a dead-flat, darker edge with light speckles.

### A4.5 Fox (nose-to-rump 0.90 m, before visual scale; origin at the feet)

| Part | Shape | Size (m) | Position (m, relative to origin, +x = facing) | Color |
|---|---|---|---|---|
| Body | ellipse | 0.62 × 0.30 | center (−0.02, 0.42) | `#e07a3a` |
| Chest / throat | ellipse | 0.22 × 0.20 | center (0.20, 0.38) | `#f6e6d2` |
| Head | circle | r 0.15 | (0.34, 0.55) | `#e07a3a` |
| Snout | triangle | 0.16 long, 0.12 tall at base | base at head front, tip at (0.56, 0.50) | `#e07a3a` |
| Muzzle tip | triangle | 0.06 long | front of snout | `#f6e6d2` |
| Nose | circle | r 0.025 | snout tip | `#1a120d` |
| Ears ×2 | triangles | 0.10 wide × 0.14 tall | on top of head at x 0.28 and 0.38 | `#e07a3a`, tips (top 40%) `#3a241a` |
| Eye | circle | r 0.022 | (0.40, 0.58) | `#1a120d` |
| Legs ×4 | rounded rects | 0.05 × 0.24 | hips at x −0.22/−0.14 (back) and 0.12/0.20 (front), y 0.30 | `#3a241a` |
| Tail | tapered ribbon, 8 points | length 0.55, width 0.16 at the base → 0.04 | from (−0.32, 0.45), trailing | `#e07a3a`; last 25% `#fbf3e8` |

**Animation:**
- **Run cycle:** leg pairs swing ±35° at `freq = 1.6 * |vx| / 2` Hz, front and back in antiphase. The body bobs `0.03 m * |sin|`.
- **Airborne:** front legs at +40° and back legs at −30° (stretched). Body rotation = `atan2(vy, vx) * 0.4`, clamped to ±20°.
- **Grounded:** body rotation matches the terrain slope angle × 0.8.
- **Tail:** each point follows the one before with spring lag (`k = 0.35` per frame at 60 fps; scale by dt). It droops by gravity 0.05 m per point when slow.
- **Walking back / brake:** set `facing = −1` only when vx < −0.5. Flip on x with a 120 ms squash (scaleX 1 → 0.8 → −1).
- **Dash:** body stretches scaleX 1.15 and scaleY 0.9 for the dash duration. Three afterimage copies of the body silhouette at alpha 0.25 / 0.15 / 0.08, spaced 0.25 m behind. No afterimages under reduced motion.
- **Run-over:** the fox leaps up and right (vx 6, vy 7 in render space, ignoring terrain) over 600 ms and fades to alpha 0. Never show a collapse.

**Lighting and separation:**
- **Fire rim light:** a duplicate of the body + head silhouette, offset −0.03 m in x, tinted `#ffb36b`, alpha `0.6 * n`, drawn under the main body. It reads as light from the left.
- **Outline:** when `n > 0.3`, draw a 1.5 px screen-space stroke `#1a120d` at alpha `0.6 * smoothstep(0.3, 0.7, n)`. Fox orange vs the fire-near horizon is only 1.15:1, and the outline restores separation.
- **Soaked** (`soakT > 0`): a 1.5 px stroke `#8fd3dc` at alpha `0.9 * soakT / 3`. Droplet particles: 3 per second, `#bfe9ef`, 0.04 m, fall 2 m/s, live 0.5 s. Both the outline and the droplets mark immunity.

### A4.6 Rabbit (nose-to-tail 0.40 m, origin at the feet)

| Part | Shape | Size (m) | Position | Color |
|---|---|---|---|---|
| Body | ellipse | 0.30 × 0.18 | (0, 0.12) | `#d8c8b0` |
| Belly | ellipse | 0.16 × 0.08 | (0.04, 0.08) | `#efe6d8` |
| Head | circle | r 0.085 | (0.13, 0.20) | `#d8c8b0` |
| Ears ×2 | ellipses | 0.04 × 0.14 | base at (0.10, 0.27) and (0.13, 0.27), tilted back 20° and 10° | `#d8c8b0`, inner `#e7b7a8` (0.02 × 0.10) |
| Eye | circle | r 0.015 | (0.17, 0.22) | `#1a120d` |
| Tail puff | circle | r 0.05 | (−0.15, 0.15) | `#fbf6ee` |

- **Hop:** y offset `0.12 m * |sin(phase)|`, with `phase += dt * 2π * (2 + |vx| / 3)`. Ears tilt back +15° at the hop apex. Under reduced motion the amplitude is 0.06 m.
- **Idle:** sits still. Ears twitch (rotate 8° for 150 ms) every 2–4 s, from a hash of the rabbit id.
- **Recruit flourish:** a single 0.25 m hop plus a small ring burst. The ring is `#fbf6ee`, alpha 0.6 → 0, radius 0.2 → 0.6 m, over 350 ms.
- **Scatter:** the rabbit runs up and right at 9 m/s and fades out over 800 ms. Never show harm.
- **Fire separation:** the same `n > 0.3` outline rule as the fox (rabbit vs the near horizon is 1.59:1).

### A4.7 Tail trail

- A ribbon of the last 14 tail-tip positions, sampled every 16 ms of render time (not sim steps).
- Width: 0.10 m at the newest point, down to 0.
- Color `#fbf3e8`, alpha 0.35 at the newest point, down to 0.
- Visible only when |vx| > 5 m/s. Fade in and out over 150 ms.
- Reduced motion: off.

### A4.8 Embers

- **Carried ember** (at the snout tip, +0.02 m up):
  - Core: circle, r 0.05 m, `#fff1c2`.
  - Glow (additive, radial texture): r 0.35 m, `#ff9a3d`, alpha 0.8.
  - Flicker: core and glow alpha × (0.85 + 0.15 · noise(t · 6)).
  - **Fading** (life ≤ 3 s): glow r → 0.20 m, color → `#c2562a`, flicker at 6 Hz with ±35% alpha.
  - **Reduced flash:** no flicker in either state. Fading is shown only by the smaller, dimmer glow (alpha 0.5).
- **Ember drift pickup:** a 4-point star or diamond, so it's distinct from round spark dots. Size 0.18 m tall × 0.12 m wide.
  - Core `#ffd27a`, with a 1.5 px fixed outline `#fff3d6`.
  - Glow r 0.6 m, `#ff8a3d`, alpha 0.5, additive.
  - Falls at 0.8 m/s with x sway `0.3 m * sin(t * 1.5)`.
  - On the ground it rests and pulses scale 0.9 ↔ 1.1 at 1.2 Hz. Over its last 3 s alpha goes 1 → 0.3, then it disappears with a 200 ms fade.
  - Reduced motion: no sway, no pulse. Reduced flash: the pulse is fine (1.2 Hz < 3 Hz) but drop its amplitude to 0.95 ↔ 1.05.
- **Ember drop (backburn lit):**
  - An expanding ring at the drop point: `#fff3d6`, radius 0.1 → 1.2 m, alpha 0.9 → 0, 300 ms, `easeOutCubic`.
  - Reduced flash: the ring is stroke-only at alpha 0.5, and the bloom is skipped.

### A4.9 Refuge marker and beacon

**Cool beacon** (draw it whenever the refuge is on screen, plus 20 m beyond the right edge):
- A vertical gradient rect over the water span `[x0, x1]`, from the water surface up 6 m.
- Color `#8fd3dc`: alpha 0.18 at the bottom → 0 at the top. Draw it in `glowLayer` (additive).
- Shimmer: 3 sparkle dots at a time on the water surface. Each is `#dff6f8`, 0.05 m, and lives 1.2 s (alpha 0 → 1 → 0), at random-by-hash x within the span.
- Reduced motion: no sparkles. The beacon stays.
- This is the only cool vertical light in a warm scene, so you can spot it from far away.

**Marker badge** (in `actorsView`, at center x, 3.2 m above the water surface, after visual scale):
- Plate: circle 30 px (fixed screen px × `uiScale`), `#0d161c` at alpha 0.78.
- Ring: 2.5 px, color by state.
- Icon: 16 px, `#f5efe4`.
- Count text: Manrope 700, 12 px, `#f5efe4`, as a pill to the right of the badge (padding 2 × 6 px, same plate).

| State | Icon (shape) | Ring | Extra |
|---|---|---|---|
| `idle` | Water drop | Solid `#8fd3dc` | Bobs ±0.1 m at 0.5 Hz (static under reduced motion) |
| `sheltering` | Hourglass + count | **Danger ring** (below) | — |
| `banked` | Check + count | Solid `#8fd3dc`, 3 px | Single scale pop 1 → 1.2 → 1 over 300 ms (`cubic-bezier(.34,1.56,.64,1)`). After 4 s, shrinks to 70% and alpha 0.6. |
| `failed` | Arrow pointing up-right ("away") | Dashed `#9a948c` (6 px dash, 4 px gap) | Count pill hidden. After 3 s, alpha 0.5. |

**Danger ring (sheltering):**
- `danger = max(exposure / REFUGE_FAIL, failAccum / 1.0)`, clamped to [0, 1]. Expose `danger` per refuge in the snapshot (render-only consumer).
- Ring color: `lerp3(#8fd3dc, #ffb36b, #ff6a3d, danger)`.
- Ring width: `2.5 + 1.5 * danger` px.
- **Non-color cue 1:** a clockwise arc over the ring shows `failAccum / 1.0`. It's 4 px, `#fff3d6`, starting at 12 o'clock. It's the "time left" sweep.
- **Non-color cue 2:** when `danger ≥ 0.7`, a small flame glyph (10 px) badge sits at the ring's top-right. The ring pulses width ±1 px at 1.5 Hz. Reduced flash: no pulse.

Contrast vs the plate: idle ring 10.9:1, hot ring 6.43:1, failed ring 6.08:1.

## A5. Fire VFX

Generated textures (built once in `textures.ts`):
- `softDisc`: 64×64 radial, alpha 1 at the center → 0 at r = 32, falloff `(1 − r)²`.
- `flameTongue`: 32×64 teardrop. Radial alpha, with the top 40% tapered to a point.
- `smokePuff`: 128×128. 5 overlapping soft discs (a deterministic layout), plus a 0.7 blur look baked in through layered alphas.

### A5.1 Flame gradient (color over a particle's life, t ∈ [0, 1])

| t | Color | Alpha | Scale (× base size) |
|---|---|---|---|
| 0.00 | `#fff6d5` (core) | 0.0 → 0.9 by t = 0.08 | 0.6 |
| 0.25 | `#ffd36b` | 0.9 | 1.0 |
| 0.55 | `#ff9a3d` | 0.75 | 0.9 |
| 0.80 | `#e2462a` | 0.4 | 0.7 |
| 1.00 | `#7a1f1a` (tip) | 0.0 | 0.5 |

Interpolate linearly between keys. Store it in a 1×64 lookup table for speed.

### A5.2 Particle emitters per burning column

`intensity` ∈ [0, 1] per layer from `FireGrid`. Spawn rate = base rate × intensity × `qualityScale`. `qualityScale` = 1, or 0.5 under reduced motion.

| Emitter | Texture | Spawn / s / column | Base size (m) | Life (s) | Velocity (m/s) | Blend |
|---|---|---|---|---|---|---|
| Ground flame | `flameTongue` | 4 | 0.6–1.0 | 0.45–0.70 | up 1.2, x = wind × 0.35 ± 0.2 | add |
| Shrub flame | `flameTongue` | 5 | 0.9–1.4 | 0.50–0.80 | up 1.6, x = wind × 0.35 | add |
| Canopy flame | `flameTongue` | 8, spread along the foliage span | 1.4–2.4 | 0.60–1.00 | up 2.4, x = wind × 0.4 | add |
| Spark | `softDisc` | ground 0.3 · shrub 0.6 · canopy 2.0 (×3 during crown flare) | 0.06–0.10 | 1.0–1.8 | up 2–4, x = wind × 0.8; wobble x ±0.4 at 3 Hz | add |
| Smoke | `smokePuff` | ground 0.2 · shrub 0.4 · canopy 0.8 | 1.5 → 5.0 over life | 3–5 | up 1.0, x = wind × 0.6 | normal |
| Smolder smoke (burnt < 6 s ago) | `smokePuff` | 0.2 | 0.8 → 2.5 | 2–3 | up 0.6, x = wind × 0.4 | normal |

- **Spark color:** `#ffd27a` → `#ff6a2a` over life. Alpha 1 → 0 over the last 40% of life.
- **Smoke color:** `mix(#2b2224, #6b4a3e, clamp(distanceFromFront / 40, 0, 1))`. Smoke near the front is dark, and further away it's warm-lit. Alpha 0 → 0.35 at t = 0.2 → 0.
- **Smolder smoke color:** `#8a837c`, max alpha 0.25. The light wisps over ash help say "already burnt".
- **Flame flicker:** each sprite multiplies alpha by `0.85 + 0.15 * noise(seed + t * 10)` and x-scale by `0.9 + 0.1 * noise(...)`. Reduced flash: no flicker multiplier.
- **Ember drift glow** (§A4.8) and **carried ember glow** don't come from these pools.

**Budget (hard cap 600 alive, 300 under reduced motion):**

| Pool | Cap | Reduced motion |
|---|---|---|
| Flames | 360 | 180 |
| Sparks | 120 | 60 |
| Smoke | 100 | 50 |
| Misc (droplets, rings, sparkles) | 20 | 10 |

- Pools are preallocated `Sprite[]` with no per-frame allocation.
- When a pool is full, skip the spawn. Don't recycle the oldest, which would cause visible popping.
- Spawn only for columns within `[camLeft − 4 m, camRight + 4 m]`. Smoke uses `camLeft − 12 m`, because it drifts in.

### A5.3 Crown-fire look

When the canopy cell of a tree column is burning:
1. Foliage tints (§A2.5). Canopy flames spawn uniformly across the triangle tiers. Flame size × 1.25 so the plume reaches about 1.5 × tree height.
2. Crown glow: a `softDisc` at the foliage center, radius 6 m, `#ff8a3d`, alpha `0.35 * intensity`, additive.
3. **Crown flare** on the first ignition of a canopy cell:
   - Sparks × 3 for 1.5 s.
   - Crown glow alpha +0.25 for 150 ms (`easeOutQuad`).
   - Camera shake (§A9) if within 20 m of the fox.
   - Reduced flash: no alpha bump. Reduced motion: no shake.
4. Spot-fire throw (a canopy → ground spot event, if the sim emits it, otherwise inferred from new ground ignitions > 10 m ahead of the front):
   - One spark arcs from the source tree to the landing column on a parabola over 0.6 s. Size 0.12 m, `#ffd27a`.
   - It telegraphs "danger now ahead". Under reduced motion it still draws, because it carries gameplay information.

### A5.4 Glow sprites

- **Clusters:** group burning columns in runs of 4. Each cluster gets one `softDisc`.
- **Radius:** ground 3 m, shrub 4 m, canopy 6 m. Use the largest layer burning in the cluster.
- **Color:** `#ff8a3d`. Alpha = `0.25 + 0.20 * meanIntensity`.
- **Flicker:** alpha × (0.85 + 0.15 · noise(t · 9)), which is about 8–12 Hz perceived.
- **Reduced flash:** no noise. Alpha is low-passed with an EMA, τ = 0.4 s. That keeps luminance swings under 3 Hz.

### A5.5 Front glow (left edge, screen-space, `frontGlow`)

- A horizontal gradient rect at the left edge, full height.
- Width = `lerp(12%, 35%, n)` of the viewport width.
- Color: `#ff6a2a` at the left edge, alpha `0.55 * (0.4 + 0.6 * n)`, falling to 0 at the right end. Use an ease-out alpha curve (`(1 − u)²`).
- A second layer, `#ffd27a`, at 30% of that width and 50% of that alpha, for a hot core.
- **Front off-screen** (`frontX < camLeft`): add a "wall" so the player still sees the threat.
  - A vertical band 24 px wide at the very left edge.
  - Alpha `0.35 + 0.3 * n`.
  - Clipped to below the sky-top 20%, so it looks like light from behind the trees.
- **Breathing:** alpha × (1 + 0.08 · sin(t · 2π · 0.5)).
- **Reduced flash:** static. No breathing.

## A6. Readability: safe vs dangerous (never red vs green alone)

| State | Primary cue (shape / pattern) | Secondary cue (luminance) | Motion cue |
|---|---|---|---|
| **Fuel (dangerous if fire reaches it)** | Spiky grass-tuft edge. Shrub domes. Full stacked-triangle pines. | Mid luminance top band (`#5b7a4f`) | Tufts and pines sway gently |
| **Burning** | Upward-pointing flame tongues, rising spark dots, tall plumes on trees | Brightest pixels in the scene (additive) | Continuous upward motion |
| **Burnt / ash (safe ground)** | Dead-flat edge with no tufts. Speckle pattern: 1 light dot (`#8a837c`, alpha 0.5, 0.05 m) per 0.7 m on the top band, jittered by hash. Pines become bare-branch skeletons. Shrubs become stubs. | Darkest ground in the scene: 3.42:1 vs fuel band (calm), 2.63:1 (near) | Faint grey smolder wisps for 6 s after burning, then still |
| **Water (safe + refuge)** | Terrain dips. Flat horizontal surface line with 2–3 horizontal highlight dashes, each 0.4–0.9 m. No vegetation. Refuge marker and cool beacon above. | 4.44:1 vs ash | Dashes drift slowly at 0.15 m/s (static under reduced motion) |

Rule of thumb for engineers: safe surfaces are **flat and horizontal**. Fuel is **spiky and textured**. Fire is **pointed and rising**. Keep that grammar for anything new.

## A7. Fox/rabbit vs background contrast

| Pair | Ratio | Mitigation |
|---|---|---|
| Fox `#e07a3a` vs calm ground body | 3.25:1 | — |
| Fox vs L4 calm / near | 3.73 / 5.72:1 | — |
| Fox vs horizon calm / near | 1.83 / 1.15:1 | Outline rule (`n > 0.3`) plus rim light. The horizon is mostly hidden by ridges. |
| Rabbit `#d8c8b0` vs ground | 5.93:1 | — |
| Rabbit vs near horizon | 1.59:1 | Outline rule |
| Charcoal tree vs near / calm horizon | 6.84 / 10.9:1 | — |

## A8. Debug overlay

With `?debug=1`, draw a DOM `<pre>` at the bottom-left showing fps, seed, frontX, wind, fox x, heat and refuge states. Use `--fs-12` monospace on `--c-plate`. It's not focusable and is `aria-hidden="true"`.

## A9. Camera

- **Scale:** `PX_PER_M = 24 * clamp(viewportHeight / 720, 0.6, 1.5)`. The clamp stops phones in landscape (320 px tall) dropping to 10.7 px/m. With it, they show about 39 m of width at 568 px. **This is a small refinement of the architecture's "scale with height". Engineering accepts it.**
- **Horizontal anchor:** the fox sits at 35% of viewport width from the left. When the aspect ratio is < 1.4 (narrow or tall windows), use 30%, to keep look-ahead room.
- **Look-ahead:** `targetCamX = fox.x + clamp(0.35 * fox.vx, -2, 4)` m, anchored at the screen-x above.
- **Horizontal smoothing:** `camX += (targetCamX - camX) * (1 - exp(-dt / 0.18))`.
- **Vertical:**
  - The ground baseline sits at 72% of viewport height from the top.
  - `targetCamY` is the mean of `terrain.heightAt` sampled at fox.x − 5, fox.x, fox.x + 5, fox.x + 10 and fox.x + 15. The camera follows the terrain trend, not jumps.
  - Smoothing: `camY += (targetCamY - camY) * (1 - exp(-dt / 0.35))`.
  - **Top push:** if the fox's screen-y would be above 20% of viewport height, raise `camY` immediately so it stays at 20%. No smoothing, so the fox never leaves the screen.
- **Interpolation:** smoothing runs in render time on interpolated fox state. That avoids jitter at 120 and 144 Hz.
- **Shake (trauma model):**
  - `trauma` ∈ [0, 1], decaying 1.8/s.
  - Offset = `maxShake * trauma² * noise(t * 22)` on x and y independently, with `maxShake` = 4 px.
  - Triggers: crown flare within 20 m (+0.5), heat crossing up through 0.85 (+0.35), dash start (+0.1).
  - **Never** on refuge failed, scatter or run-over. Emotional beats stay calm.
  - Reduced motion: none.
- **Run-over:** camera tracking freezes at the current values. The fox animates out (§A4.5). The UI dialog opens at +600 ms.
- **Title screen:** the camera sits at x = 0 with n = 0. The fox sits idle at x = 14 m, the tail sways, and a rabbit sits at x = 19 m. Parallax auto-drifts at 0.6 m/s (0 under reduced motion).

## A10. Reduced-motion and reduced-flash summary

The flags come from the game settings, not only the media query. `reducedMotion === null` → follow `matchMedia('(prefers-reduced-motion: reduce)')` live.

| Effect | Normal | Reduced motion | Reduced flash |
|---|---|---|---|
| Camera shake | §A9 | Off | Unchanged |
| Particle caps | 600 | 300 (½ spawn rates) | Sparks max alpha 0.7, spark spawn × 0.5 |
| L4 parallax | 0.5 | 0.3 | Unchanged |
| Tail trail, dash afterimages | On | Off | Unchanged |
| Tree / grass sway, water drift, sparkles, marker bob | On | Off | Unchanged |
| Rabbit hop amplitude | 0.12 m | 0.06 m | Unchanged |
| Flame / glow / ember flicker | Noise | Unchanged | Off; glow EMA τ 0.4 s |
| Front glow breathing | 0.5 Hz | Unchanged | Static |
| Crown flare bump, ember drop bloom | On | Unchanged | Off |
| Refuge danger ring pulse | 1.5 Hz | Unchanged | Off |
| Smolder dot fade | Smooth | Unchanged | Smooth (no pulsing) |
| Spot-fire arc spark | On | On (gameplay information) | On, max alpha 0.7 |

Apply changes the next frame. Pools shrink by refusing spawns until under the new cap. Don't kill live sprites.

---

# PART B — DOM UI (Solid overlay)

## B1. Typography

- **Font:** [Manrope](https://fonts.google.com/specimen/Manrope), variable 200–800. It's calm, geometric and humanist, has open apertures, and supports `tnum` (tabular figures) for the counters.
  - Load it in `index.html` with `<link rel="preconnect" href="https://fonts.googleapis.com">`, `<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>`, then `css2?family=Manrope:wght@200..800&display=swap`.
- **Fallback:** `system-ui, -apple-system, "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif`.
- **Numbers:** all numerals use `font-variant-numeric: tabular-nums` so counters don't jitter.
- **Scale** (major third, base 16):

| Token | Size / line-height | Use |
|---|---|---|
| `--fs-display` | `clamp(40px, 6.5vw, 72px)` / 1.0 | Title name only. Weight 300, uppercase, letter-spacing 0.24em. |
| `--fs-32` | 32 / 1.15 | Run-over heading, Run-over score value (bumped to 44 at ≥768). Weight 600. |
| `--fs-28` | 28 / 1.2 | Dialog headings (Paused, Settings). Weight 600, letter-spacing −0.01em. |
| `--fs-24` | 24 / 1.1 | HUD distance (primary number). Weight 700. |
| `--fs-20` | 20 / 1.4 | Tagline. Weight 500. |
| `--fs-18` | 18 / 1.2 | Primary button. Weight 700, letter-spacing 0.04em. |
| `--fs-16` | 16 / 1.45 | Body, ghost buttons (weight 600), setting labels (600), hints (600). |
| `--fs-14` | 14 / 1.4 | HUD score, toasts (600), setting descriptions (400), objective items (500). |
| `--fs-13` | 13 / 1.3 | Overlines and stat labels: uppercase, weight 700, letter-spacing 0.12em. HUD meter labels. |
| `--fs-12` | 12 / 1.3 | Meter numeric values (700), touch button labels (700, letter-spacing 0.06em), count pills. |

Minimum rendered text is 12 px. At `max-height: 420px` (phone landscape), `--fs-24` → 20, `--fs-display` → 36px, and `--fs-28` → 24.

## B2. CSS variables (define on `:root` in `src/index.css`)

```css
:root {
  /* type */
  --font-ui: "Manrope", system-ui, -apple-system, "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif;
  --fs-display: clamp(40px, 6.5vw, 72px);
  --fs-32: 32px; --fs-28: 28px; --fs-24: 24px; --fs-20: 20px; --fs-18: 18px;
  --fs-16: 16px; --fs-14: 14px; --fs-13: 13px; --fs-12: 12px;
  --ls-overline: 0.12em; --ls-display: 0.24em; --ls-button: 0.04em;

  /* ink (text on dark plates) */
  --c-ink: #f5efe4;          /* primary text */
  --c-ink-2: #c9c2b6;        /* secondary text */
  --c-ink-3: #b7c6cc;        /* tertiary / cool muted */
  --c-ink-inverse: #1b1209;  /* text on accent */

  /* surfaces */
  --c-plate: rgba(13, 22, 28, 0.78);         /* HUD plates (with blur) */
  --c-plate-fallback: rgba(13, 22, 28, 0.86);/* when backdrop-filter unsupported */
  --c-plate-solid: #0d161c;
  --c-panel: rgba(13, 22, 28, 0.90);         /* dialog panels */
  --c-scrim: rgba(8, 12, 15, 0.55);          /* pause scrim */
  --c-scrim-warm: rgba(20, 8, 6, 0.60);      /* run-over scrim */
  --c-line: rgba(245, 239, 228, 0.18);       /* dividers, meter outlines */
  --c-line-strong: rgba(245, 239, 228, 0.70);/* ghost button borders */
  --c-track: rgba(255, 255, 255, 0.14);      /* meter tracks */

  /* accent + semantics */
  --c-accent: #ffc27a;        /* primary button bg (dawn amber) */
  --c-accent-hover: #ffd59e;
  --c-accent-active: #f0b066;
  --c-cool: #7fd6c9;          /* stamina fill, water/refuge, success with icon */
  --c-cool-ring: #8fd3dc;     /* refuge ring (world + HUD icon) */
  --c-ember: #ffb36b;         /* ember meter fill */
  --c-heat: #ffa057;          /* heat meter fill */
  --c-heat-warn: #ffd089;     /* warn outline + warn text */
  --c-hatch: rgba(13, 22, 28, 0.55); /* heat-warn hatch stripes */
  --c-focus: #fff3d6;
  --c-focus-halo: #0d161c;

  /* spacing (4-pt) */
  --sp-1: 4px; --sp-2: 8px; --sp-3: 12px; --sp-4: 16px; --sp-5: 20px;
  --sp-6: 24px; --sp-8: 32px; --sp-12: 48px; --sp-16: 64px;
  --hud-inset: 24px;  /* overridden per breakpoint */

  /* radii */
  --r-sm: 6px; --r-md: 10px; --r-lg: 16px; --r-xl: 20px; --r-pill: 999px;

  /* elevation */
  --shadow-plate: 0 2px 12px rgba(0, 0, 0, 0.25);
  --shadow-panel: 0 16px 48px rgba(0, 0, 0, 0.45), 0 2px 8px rgba(0, 0, 0, 0.3);
  --blur-plate: blur(8px) saturate(120%);
  --blur-scrim: blur(6px);

  /* motion */
  --dur-micro: 120ms; --dur-short: 200ms; --dur-med: 300ms; --dur-long: 450ms;
  --ease-out: cubic-bezier(0.2, 0.8, 0.2, 1);
  --ease-in: cubic-bezier(0.4, 0, 1, 1);
  --ease-in-out: cubic-bezier(0.65, 0, 0.35, 1);
  --ease-pop: cubic-bezier(0.34, 1.56, 0.64, 1);

  /* touch */
  --touch-lg: 72px; --touch-md: 64px; --touch-pause: 48px;

  /* safe areas */
  --safe-t: env(safe-area-inset-top, 0px);
  --safe-r: env(safe-area-inset-right, 0px);
  --safe-b: env(safe-area-inset-bottom, 0px);
  --safe-l: env(safe-area-inset-left, 0px);

  /* z */
  --z-hud: 10; --z-touch: 20; --z-toast: 30; --z-dialog: 40; --z-rotate: 50;
}
```

**Global rules:**
- `html, body, #app` are `height: 100%`, `margin: 0`, `overflow: hidden`, `background: #1d3b4a`, `color: var(--c-ink)`, `font-family: var(--font-ui)`, `-webkit-font-smoothing: antialiased`.
- The stage is `touch-action: none; user-select: none; -webkit-user-select: none; -webkit-touch-callout: none; overscroll-behavior: none`.
- `@supports not (backdrop-filter: blur(1px))`: plates use `--c-plate-fallback`.
- Reduced settings drive **data attributes**, not only media queries, so a user override wins. `.app[data-reduced-motion="true"]` sets every `--dur-*` to `0.01ms` except `--dur-micro`, which becomes `100ms` and is used for opacity only. `.app[data-reduced-flash="true"]` disables the pulse keyframes.
- `.sr-only` is the standard visually-hidden pattern (`position:absolute; width:1px; height:1px; overflow:hidden; clip:rect(0 0 0 0); white-space:nowrap`).

## B3. Shared interactive styles

### Buttons (`.btn`, plus `.btn--primary`, `.btn--ghost`, `.btn--quiet`)

| State | Primary | Ghost | Quiet (e.g. "Quit to title") |
|---|---|---|---|
| Base | bg `--c-accent`, text `--c-ink-inverse` (11.65:1), height 56 px (52 px in dialogs), padding 0 28 px, radius `--r-pill`, `--fs-18` / 700 | bg transparent, 1.5 px border `--c-line-strong` (6.88:1 vs panel), text `--c-ink`, height 48–52 px, radius `--r-pill`, `--fs-16` / 600 | No border, text `--c-ink-2`, underline offset 4 px on hover |
| Hover (`@media (hover:hover) and (pointer:fine)` only) | bg `--c-accent-hover` (13.42:1) | bg `rgba(245,239,228,0.08)`, border `--c-ink` | Text `--c-ink`, underline |
| Focus-visible | Shared focus ring (below) | Same | Same |
| Active (`:active`) | bg `--c-accent-active` (9.77:1), `transform: scale(0.97)` | bg `rgba(245,239,228,0.14)`, scale 0.97 | Text `--c-ink` |
| Disabled / `aria-disabled="true"` | No visual change during the 600 ms run-over lockout, which is too short to read and would flicker. Ignore activation. `cursor: default`. | Same | Same |

- Transition `background-color, border-color, transform` with `var(--dur-micro) var(--ease-out)`.
- Minimum hit area is 48×48 px everywhere. Full-width buttons in dialogs are `width: 100%`.

### Focus ring (every focusable)

```css
:focus-visible {
  outline: 3px solid var(--c-focus);
  outline-offset: 2px;
  box-shadow: 0 0 0 2px var(--c-focus-halo);
}
```
The dark halo sits in the 2 px offset gap. The light ring is outside it. That gives ≥ 3:1 against any background: the light ring is 12.88:1 vs the panel and the halo is 14.54:1 vs the pale sky. Don't remove `outline` anywhere without this replacement. Inside the HUD, only the Pause button can take focus.

### Checkbox (Settings)

- A native `<input type="checkbox">` with `appearance: none`, 24×24 px.
- 2 px border `--c-ink`, radius `--r-sm`.
- Checked: bg `--c-accent` and a check glyph (an inline SVG background, stroke `--c-ink-inverse`, 2.5 px).
- The whole row is a `<label>` with min-height 56 px, so the tap target is the full row.
- Hover (hover-capable only): row bg `rgba(245,239,228,0.06)`.
- Focus-visible: the ring goes on the checkbox, not the row.

## B4. App shell & component hierarchy

```html
<div id="app" class="app"
     data-screen="title|playing|paused|runOver"
     data-input="kbd|touch"
     data-touch="true|false"
     data-reduced-motion="true|false"
     data-reduced-flash="true|false">

  <div class="app-stage" tabindex="-1" role="application"
       aria-roledescription="game" aria-label="Ember Run"
       aria-describedby="app-controls-desc">        <!-- Pixi canvas mounts here; inert when a dialog is open -->
    <canvas aria-hidden="true"></canvas>
  </div>
  <p id="app-controls-desc" class="sr-only">{title.controls.kbd or .touch}. Escape pauses.</p>

  <!-- playing | paused -->
  <section class="hud" aria-label="Run status">…(B5)</section>
  <div class="hud-hint-slot">…</div>              <!-- hints (B5.8) -->
  <div class="hud-toasts" aria-hidden="true">…</div> <!-- toasts are visual; the announcer speaks -->
  <div class="touch" data-visible="true|false">…(B9)</div>

  <!-- screens -->
  <main class="title">…(B6)</main>                  <!-- title only -->
  <div class="pause" role="dialog" aria-modal="true" aria-labelledby="pause-heading">…(B7)</div>
  <div class="runover" role="dialog" aria-modal="true" aria-labelledby="runover-heading">…(B8)</div>
  <div class="rotate" role="dialog" aria-modal="true" aria-labelledby="rotate-heading">…(B10)</div>

  <div class="sr-only" role="status" aria-live="polite" aria-atomic="true" id="announcer"></div>
</div>
```

- **Modal dialogs:** when one is open, set `inert` on `.app-stage`, `.hud` and `.touch`. Focus is trapped (Tab and Shift+Tab cycle inside the panel).
- **Title:** the HUD and touch controls aren't rendered. The stage stays non-interactive behind the title.

## B5. HUD (in-run)

### B5.1 Regions

| Region | Class | Contents |
|---|---|---|
| Top-left | `.hud-tl` | Meter stack: Heat, Stamina, Ember (only while carrying), Soaked chip |
| Top-center | `.hud-tc` | Distance (primary) and Score below it |
| Top-right | `.hud-tr` | Pause button. Below it: Following, Saved, Wind, Next stream |
| Left edge, vertical center | `.hud-fire` | Fire-gap indicator |
| Upper-middle (28% from top, centered) | `.hud-hint-slot` | One hint at a time |
| Bottom-center | `.hud-toasts` | Up to 2 toasts |

Every region is offset by `max(var(--hud-inset), var(--safe-*))`. Every text-bearing element sits on a plate: `background: var(--c-plate)`, `backdrop-filter: var(--blur-plate)`, `box-shadow: var(--shadow-plate)`, `border-radius: var(--r-md)`, padding 8 × 12 px.

### B5.2 Positions per breakpoint

| | ≤ 480 px wide | 481–767 | 768–991 | ≥ 992 |
|---|---|---|---|---|
| `--hud-inset` | 8 px | 12 px | 20 px | 24 px |
| Meter width (track) | 96 px | 120 px | 160 px | 200 px |
| Meter track height | 8 px | 8 px | 10 px | 10 px |
| Meter label | Visually hidden; icon only (the aria label stays) | Visible | Visible | Visible |
| Meter numeric value | Visible | Visible | Visible | Visible |
| Top-center | Distance only (score hidden, shown in Pause) | Distance + score | Distance + score | Distance + score |
| Top-right stack | Pause, then one row: Following · Saved | Pause, one row: Following · Saved; second row: Wind · Stream | Stacked rows: Following, Saved, Wind, Stream | Same as 768 |
| Following icons | Count only: rabbit icon + "3" | Up to 6 rabbit glyphs (12 px) + number | Glyphs (14 px) + "Following 3" | Same as 768 |
| Fire-gap indicator | Icon + number | Icon + "18 m" | Icon + "18 m" | Icon + "18 m" |
| Toast bottom offset | 16 px (no touch) / 112 px (touch) | Same | 24 / 120 px | 32 / 128 px |

**Short-height override** `@media (max-height: 420px)` (typical phone landscape, any width):
- Use the 481–767 column, with `--hud-inset: 8px`.
- Meter track 6 px. Distance `--fs-20`.
- The hint slot moves to 18% from the top.
- When `data-touch="true"`, toasts sit 96 px from the bottom.

Rule: no HUD plate may overlap the vertical band from 25% to 85% of viewport height between 25% and 70% of viewport width. That band is where the fox and its line run.

### B5.3 Meter component (`Meter.tsx`, class prefix `.hud-meter`)

```html
<div class="hud-meter hud-meter--heat" data-state="normal|warn">
  <svg class="hud-meter-icon" aria-hidden="true" width="18" height="18">…flame…</svg>
  <span class="hud-meter-label" id="hud-heat-label">Heat</span>
  <div class="hud-meter-track" role="meter"
       aria-labelledby="hud-heat-label"
       aria-valuemin="0" aria-valuemax="100" aria-valuenow="42"
       aria-valuetext="42 percent">
    <div class="hud-meter-fill" style="transform: scaleX(0.42)"></div>
  </div>
  <span class="hud-meter-value" aria-hidden="true">42</span>
</div>
```

- **Layout:** a CSS grid with columns `18px auto 1fr auto`, gap 8 px, row height 24 px. The four meters stack with 6 px gaps on one plate.
- **Track:** `--c-track` bg, `--r-pill`, 1 px inset `--c-line`.
- **Fill:** `transform-origin: left; transform: scaleX(v)`, radius `--r-pill`. No CSS transition: the value updates every frame, so it's already smooth.
- **Value:** `--fs-12` / 700, tabular, min-width 3ch, right-aligned. Heat and stamina show 0–100. Ember shows seconds, e.g. "9 s".

| Meter | Icon | Fill | Fill vs track (worst bg) | States |
|---|---|---|---|---|
| Heat | Flame | `--c-heat` | 3.03:1 | `warn` (≥ 0.75): fill becomes hatched `repeating-linear-gradient(135deg, var(--c-heat) 0 6px, var(--c-hatch) 6px 9px)`. Icon swaps to flame + "!" badge. Plate gets a 1.5 px `--c-heat-warn` outline that pulses opacity 1 → 0.4 → 1 at 1.2 Hz (`--ease-in-out`). Value text turns `--c-heat-warn`. aria-valuetext becomes "{n} percent, too hot". **Reduced flash:** no pulse, static outline. |
| Stamina | Running paw / bolt | `--c-cool` | 3.74:1 | **Too low** (dash attempted < 0.3): the plate outline `--c-ink` pulses twice (2 × 240 ms, opacity 0 → 1 → 0). Reduced flash: a static outline for 800 ms. A threshold tick sits at 30% (2 px `--c-ink-2` vertical mark inside the track) so the player can see "enough to dash". **Smoky** (regen reduced): a cloud glyph (14 px) appears after the label. aria-valuetext becomes "{n} percent, smoky". |
| Ember (carrying only) | Ember diamond | `--c-ember` | 3.61:1 | Max is 14 s. aria-valuenow = round(life / 14 × 100). aria-valuetext = "{s} seconds left". **Fading** (≤ 3 s): the fill switches to a dotted mask (`radial-gradient` dots, 4 px pitch), the plate gets a dashed `--c-ember` outline, and the value text turns `--c-heat-warn`. Enter: opacity 0 → 1 + translateY(−4 → 0 px), `--dur-short` `--ease-out`. Exit: opacity → 0, `--dur-micro` `--ease-in`. |
| Soaked chip | Droplet | — | — | A pill: `--c-cool` 1.5 px border, text "Soaked" `--fs-12` / 700 `--c-ink`, followed by a 3 s shrinking underline bar (width 100% → 0, linear, matching `soakT`). Not a meter. aria-hidden. Soaked entry is announced via the toast/announcer only if the copy defines it (the toast is visual only per PM). |

### B5.4 Distance & score (`.hud-tc`)

- Plate, centered, padding 6 × 16 px.
- `.hud-distance`: `--fs-24` / 700, tabular, e.g. "812 m". The unit "m" is `--fs-14` / 600 `--c-ink-2`.
- `.hud-score`: `--fs-14` / 600 `--c-ink-2`, tabular, with a small star glyph before it.
- **Score increase:** count up to the new value over 400 ms `--ease-out`. Distance-only increments are instant. A `.hud-score-pop` "+100" pill floats from the score: `--fs-12` / 800 on `--c-accent` with `--c-ink-inverse` text, translateY 0 → −12 px, opacity 1 → 0, 700 ms `--ease-out`. Reduced motion: instant value, no float. The pop shows for 700 ms, fading only.
- `aria-hidden="true"` on both: they're not announced per frame. Score and distance are announced at run-over, and Pause shows them.

### B5.5 Top-right stack (`.hud-tr`)

- **`.hud-pause`:** an icon button (two bars), 40×40 px visible inside a 48×48 hit area (`::after` inset −4 px) on fine pointers, and 48×48 on coarse. It uses the plate styling, `aria-label` "Pause". **Visible for all input modes** (it helps mouse users). It's the only HUD element in the Tab order.
- **`.hud-following`:** up to 6 rabbit glyphs (filled `--c-ink`), then the text "Following {n}". When the line is full (6), the glyphs get a 1 px `--c-ink` underline bar and the toast `toast.lineFull` fires. When n = 0, the glyphs are hollow outlines at 40% opacity and the text is "Following 0", so it teaches the mechanic.
- **`.hud-saved`:** check-circle glyph (`--c-cool`) + "Saved {n}". On increase, the glyph does a scale pop 1 → 1.25 → 1 over 300 ms `--ease-pop` (opacity flash only under reduced motion).
- **`.hud-wind`:** an arrow glyph pointing in the wind direction (always right in M1) + chevrons for strength (1 below 2.5 m/s, 2 below 4.5, 3 otherwise) + text "Wind {n}" (n = round m/s). `aria-label="Wind {n} metres per second, blowing right"`. Chevrons drift 2 px right and back at 0.8 Hz (static under reduced motion).
- **`.hud-stream`:** droplet glyph `--c-cool-ring` + "Stream {n} m". Hidden (not rendered) when there's no refuge ahead. When n ≤ 40 and an ember is carried, the plate gets a 1.5 px `--c-ember` outline (static) as a "backburn window" cue. That's a shape cue, an outline, not color alone, and it's paired with the hint.
- Rows are each a plate, right-aligned, 6 px gap, `--fs-14` / 600, tabular numbers. Each has a 14–16 px icon with 6 px gap.

### B5.6 Fire-gap indicator (`.hud-fire`)

- A plate at the left edge, vertically centered, radius `0 var(--r-md) var(--r-md) 0` (flush to the edge), padding 6 × 10 px.
- Contents: a flame glyph + "{gap} m", `--fs-14` / 700.
- When gap < 20 m (n > 0.78): 1–2 left-pointing chevrons appear before the flame, and the text becomes `--c-heat-warn`.
- `role="img"`, with `aria-label="Fire {n} m behind"` updated at most every 2 s. It isn't live.
- Hidden when gap > 90 m (the fire is far).

### B5.7 Toasts (`.hud-toasts`, items `.hud-toast`)

- Centered stack, max 2 visible. A new toast pushes the older one up by its height + 8 px.
- Plate, radius `--r-pill`, padding 8 × 16 px, max-width `min(420px, 100vw - 32px)`. Content: 18 px icon + text `--fs-14` / 600 `--c-ink`, single line, ellipsis.
- **Icon by kind:**
  - Positive: check, rabbit or star.
  - Caution: flame or "!" — scattered, failed, too hot, ember out.
  - Info: ember, droplet.
  - Caution toasts also get a 1.5 px `--c-heat-warn` left border (3 px wide), so the kind isn't shown by icon color alone.
- **Timing:** 2,400 ms on screen. Objective toasts last 3,500 ms and are larger (`--fs-16` with an "Objective complete" overline).
- **Enter:** opacity 0 → 1 + translateY(8 → 0 px), `--dur-short` `--ease-out`.
- **Exit:** opacity → 0 + translateY(0 → −4 px), 160 ms `--ease-in`.
- **Reduced motion:** opacity only, 100 ms.
- **Queueing:** toasts of the same type within 1.5 s merge (e.g. "2 rabbits joined you") and restart the timer.
- The container is `aria-hidden="true"`. The announcer (§B11) speaks instead, to avoid double output.

### B5.8 Hints (`.hud-hint`)

- One at a time, in `.hud-hint-slot`, centered.
- Plate with a 1 px `--c-line-strong` border, radius `--r-lg`, padding 10 × 18 px, `--fs-16` / 600, max-width 440 px.
- Key names render as `<kbd class="hud-kbd">`: 1 px `--c-ink-2` border, radius 4 px, padding 1 × 6 px, `--fs-13` / 700, bottom border 2 px (a keycap look).
- **Enter:** opacity + translateY(−6 → 0), `--dur-med` `--ease-out`. **Exit:** opacity only, `--dur-short`.
- Hints are also sent to the announcer (polite).

## B6. Title screen (`TitleScreen.tsx`, prefix `.title-`)

```html
<main class="title" aria-labelledby="title-name">
  <div class="title-scrim" aria-hidden="true"></div>
  <div class="title-col">
    <h1 id="title-name" class="title-name">Ember Run</h1>
    <p class="title-tagline">{title.tagline}</p>
    <div class="title-actions">
      <button class="btn btn--primary title-play">Play</button>
      <button class="btn btn--ghost title-settings" aria-haspopup="dialog">Settings</button>
    </div>
    <section class="title-objectives obj" aria-labelledby="obj-heading">
      <h2 id="obj-heading" class="obj-heading">Level 1</h2>            <!-- or "Level 1 complete" -->
      <ul class="obj-list">
        <li class="obj-item" data-done="true">
          <svg class="obj-icon" aria-hidden="true">check-circle | empty-circle</svg>
          <span class="obj-text">Save 3 rabbits in one run</span>
          <span class="sr-only">, Done</span>                       <!-- or ", Not yet" -->
        </li>…
      </ul>
    </section>
    <p class="title-best">Best: <span class="title-best-num">1,240</span></p>   <!-- hidden if 0 -->
    <p class="title-controls">{controls summary with <kbd>}</p>
  </div>
  <p class="title-storage" role="note">{title.storageWarning}</p>    <!-- only if storage unavailable -->
</main>
```

- **Background:** the live canvas idle scene (§A9). The scrim is `linear-gradient(90deg, rgba(13,22,28,.72) 0%, rgba(13,22,28,.50) 40%, rgba(13,22,28,0) 70%)`, full-screen. At ≤ 767 px it's a vertical scrim instead: `rgba(13,22,28,.60)` top → `.35` bottom.
- **`.title-col` (≥ 992):** left offset `max(8vw, 48px + var(--safe-l))`, vertically centered, max-width 480 px, flex column.
- **Gaps:** name → tagline 12 px. Tagline → actions 32 px. Actions → objectives 32 px. Objectives → best 16 px. Best → controls 16 px.
- **Name:** `--fs-display` / 300 / uppercase / `--ls-display`, color `--c-ink`, with `text-shadow: 0 2px 24px rgba(0,0,0,.35)`.
- **Tagline:** `--fs-20` / 500 `--c-ink`.
- **Actions:** a row with a 12 px gap. Play has min-width 200 px; Settings min-width 140 px. At ≤ 480 px they stack full-width.
- **Objectives card:** plate (`--c-plate`, blur), radius `--r-lg`, padding 16 × 20 px.
  - `.obj-heading`: `--fs-13` overline, `--c-ink-2`.
  - Items: `--fs-14` / 500, 8 px vertical gap, icon 20 px.
  - Done: check-circle filled `--c-cool`, with the text in `--c-ink`.
  - Not yet: empty circle, 1.5 px `--c-ink-2` stroke, text `--c-ink-2` (5.4:1 worst).
  - Level complete: the heading reads "Level 1 complete" with a star glyph, and the card gets a 1.5 px `--c-accent` border.
- **Best:** `--fs-14` / 600 `--c-ink-2`. The number is `--c-ink` / 700, tabular.
- **Controls:** `--fs-13` / 500 `--c-ink-2`, on its own plate (padding 8 × 12 px), with `kbd` styled like §B5.8. Show the keyboard text, or the touch text when `data-input="touch"`.
- **Storage warning:** fixed at the bottom-left, inset `max(16px, var(--safe-b))`. Plate, `--fs-13` / 500 `--c-ink`, with a 16 px "!" glyph.
- **Short height (≤ 420 px):** `.title-col` becomes a 2-column grid. Left: name, tagline, actions. Right: objectives, best, controls. 24 px gap. `overflow-y: auto` on `.title` for 200% zoom.
- **Enter** (app load or returning from Run over / Quit): the column fades in (opacity 0 → 1, translateY 12 → 0) over `--dur-long` `--ease-out`. Children stagger 60 ms. Reduced motion: opacity only, 100 ms.
- **Exit on Play:** opacity → 0 over `--dur-short` `--ease-in`. The HUD fades in over `--dur-med` starting at +100 ms. The sim starts immediately on press (the PM's "run begins immediately"). The fade is cosmetic.
- **Tab order:** Play → Settings. The objectives, best and controls aren't focusable. They're read in document order by screen readers.
- **Focus:** Play on load and whenever the title is shown. If returning from Settings, focus goes to the Settings button.

## B7. Pause (`PauseMenu.tsx`, prefix `.pause-`) and Settings (`.pause-settings`, shared with Title)

```html
<div class="pause" role="dialog" aria-modal="true" aria-labelledby="pause-heading">
  <div class="pause-scrim" aria-hidden="true"></div>
  <div class="pause-panel">
    <!-- view: menu -->
    <h2 id="pause-heading" class="pause-heading">Paused</h2>
    <p class="pause-stats">812 m · Score 1,240 · Saved 2</p>
    <div class="pause-actions">
      <button class="btn btn--primary">Resume</button>
      <button class="btn btn--ghost">Restart</button>
      <button class="btn btn--ghost" aria-haspopup="dialog">Settings</button>
      <button class="btn btn--quiet">Quit to title</button>
    </div>
    <section class="obj">…compact list…</section>
    <!-- view: settings (replaces menu content; heading id swaps to settings-heading and aria-labelledby updates) -->
  </div>
</div>
```

- **Scrim:** `--c-scrim` + `backdrop-filter: var(--blur-scrim)` over the frozen frame.
- **Panel:** centered, width `min(400px, 100vw - 32px - safe-l - safe-r)`, max-height `calc(100dvh - 32px)`, `overflow-y: auto`. Padding 32 px (24 px at ≤ 767). Bg `--c-panel`, radius `--r-xl`, shadow `--shadow-panel`, 1 px `--c-line` border.
- **Contents:**
  - Heading: `--fs-28` / 600.
  - Stats line: `--fs-14` / 600 `--c-ink-2`, tabular, 8 px below the heading.
  - Actions: column, 10 px gap, 24 px below. All `width: 100%`, height 52 px. "Quit to title" is quiet, height 48 px.
  - Objectives: 24 px below, separated by a 1 px `--c-line` divider, `--fs-14`.
- **Short height (≤ 420 px):** the panel width becomes `min(640px, …)`, as a 2-column grid. Left: heading, stats, actions. Right: objectives.
- **Open:** scrim opacity 0 → 1 over `--dur-short` `--ease-out`. Panel opacity 0 → 1 + scale 0.96 → 1 over `--dur-med` `--ease-out`. **Close:** both fade out over `--dur-short` `--ease-in`, then the game resumes. The sim resumes at the start of the close animation, with the accumulator reset. **Reduced motion:** opacity only, 100 ms.
- **Tab order:** Resume → Restart → Settings → Quit to title (cycles).
- **Keys:** `Esc` / `P` = Resume. In the settings view, `Esc` = Back.
- **Focus:** Resume on open. On resume, focus goes to `.app-stage`. On Restart, focus goes to `.app-stage`. On Quit, focus goes to Title → Play.

### Settings view (same component inside Title as its own dialog, and inside Pause as a view swap)

```html
<h2 id="settings-heading" class="pause-heading">Settings</h2>
<fieldset class="pause-settings">
  <legend class="sr-only">Comfort settings</legend>
  <label class="pause-setting">
    <input type="checkbox" aria-describedby="set-rm-desc" />
    <span class="pause-setting-text">
      <span class="pause-setting-label">Reduced motion</span>
      <span id="set-rm-desc" class="pause-setting-desc">Less camera movement and fewer particles</span>
      <span class="pause-setting-source">Matching your device setting</span>   <!-- only when value is null (OS-derived); copy TBC by Copywriter -->
    </span>
  </label>
  <label class="pause-setting">…Reduced flash…</label>
</fieldset>
<button class="btn btn--ghost">Back</button>
```

- Rows: grid `24px 1fr`, gap 16 px, padding 12 × 8 px, radius `--r-md`, 8 px gap between rows.
  - Label: `--fs-16` / 600.
  - Description: `--fs-14` / 400 `--c-ink-2`.
  - Source note: `--fs-12` / 500 `--c-ink-3` (5.43:1 worst).
- Back: full width, 24 px below.
- **View swap** (menu ⇄ settings): crossfade, outgoing opacity → 0 over 120 ms, incoming opacity 0 → 1 + translateX(8 → 0 px) over `--dur-short` `--ease-out`. The panel height animates with `--dur-short` `--ease-in-out` (a FLIP or `height` transition on the wrapper). Reduced motion: instant swap.
- **Focus:** open → the first checkbox. Back → the Settings button that opened it.
- **Tab order:** Reduced motion → Reduced flash → Back.
- Changes apply on `change` with no Save button. They're persisted immediately.
- **On Title:** Settings opens as a dialog with the same panel styles (`.pause` classes, reused), scrim `--c-scrim`.

## B8. Run Over (`RunOver.tsx`, prefix `.runover-`)

```html
<div class="runover" role="dialog" aria-modal="true" aria-labelledby="runover-heading">
  <div class="runover-scrim" aria-hidden="true"></div>
  <div class="runover-panel">
    <h2 id="runover-heading" class="runover-heading">The fire caught up</h2>
    <p class="runover-sub">The fox slipped away to rest.</p>
    <p class="runover-best" data-visible="true"><svg aria-hidden="true">star</svg>New best!</p>
    <dl class="runover-stats">
      <div class="runover-stat runover-stat--score"><dt>Score</dt><dd>1,240</dd></div>
      <div class="runover-stat"><dt>Distance</dt><dd>812 m</dd></div>
      <div class="runover-stat"><dt>Rabbits saved</dt><dd>3</dd></div>
      <div class="runover-stat"><dt>Ran off</dt><dd>1</dd></div>
      <div class="runover-stat"><dt>Refuges protected</dt><dd>1</dd></div>
      <div class="runover-stat" data-visible="n>0"><dt>Still sheltering</dt><dd>2</dd></div>
    </dl>
    <section class="obj">…items; completed-this-run get data-new="true"…</section>
    <div class="runover-actions">
      <button class="btn btn--primary" aria-disabled="true→false after 600ms">Run again</button>
      <button class="btn btn--ghost">Title</button>
    </div>
  </div>
</div>
```

- **Scrim:** `--c-scrim-warm` + blur 6 px.
- **Panel:** same construction as Pause, width `min(480px, …)`, padding 32 px.
- **Heading:** `--fs-32` / 600. Sub: `--fs-16` / 400 `--c-ink-2`, 6 px below.
- **New best:** an inline pill 16 px below the sub: bg `--c-accent`, text `--c-ink-inverse`, `--fs-12` / 800 uppercase, letter-spacing 0.08em, radius `--r-pill`, padding 4 × 10 px, with a star glyph. It's labelled by text, so it doesn't rely on color.
- **Stats:** grid with 2 columns, 16 px row gap and 24 px column gap, 24 px below.
  - `dt`: `--fs-13` overline `--c-ink-2`.
  - `dd`: `--fs-24` / 700 tabular, margin 0.
  - The score stat spans both columns, with `dd` at `--fs-32` (44 px at ≥ 768).
- **Objectives:** items with `data-new="true"` get a 3 px `--c-accent` left border, 8 px left padding, and a trailing "New" text tag (`--fs-12` / 800, `--c-accent` 1.5 px border pill). Screen readers hear "…, Done, new this run".
- **Actions:** a row with a 12 px gap. Run again is flex 1. At ≤ 480 px they stack full-width.
- **Short height:** 2 columns. Left: heading, sub, best, stats. Right: objectives and actions.
- **Sequence:**
  1. t = 0: run over. Camera freezes, and the fox leaps out (600 ms).
  2. At +600 ms the dialog opens. Scrim fade `--dur-med`. The panel rises (translateY 16 → 0) and fades in over `--dur-long` `--ease-out`.
  3. Stats count up from 0 over 500 ms `--ease-out`, staggered 60 ms per stat.
  4. The new-best pill pops (scale 0.8 → 1, `--ease-pop`, 300 ms) after the score finishes counting.
  - **Reduced motion:** the dialog appears at +600 ms with an opacity-only fade (100 ms), and values show final at once.
- **Lockout:** from dialog mount, the buttons carry `aria-disabled="true"` and ignore activation for 600 ms, and ignore any key already held at mount (per the PM). There's no visual change.
- **Focus:** Run again, on mount. Run again → `.app-stage`. Title → Play.
- **Tab order:** Run again → Title (cycles). `Esc` / `P` do nothing here.

## B9. Touch controls (`TouchControls.tsx`, prefix `.touch-`)

Visible when `data-touch="true"`, set from `(pointer: coarse)` or the first `touchstart`, then sticky for the session. When hidden it's `display: none`, so the buttons are removed from hit testing.

```html
<div class="touch" data-visible="true">
  <button class="touch-btn touch-brake" aria-label="Brake" tabindex="-1">…icon…<span class="touch-label">Brake</span></button>
  <button class="touch-btn touch-ember" aria-label="Ember" data-state="idle|available|carrying|fading" tabindex="-1">…</button>
  <button class="touch-btn touch-dash" aria-label="Dash" data-low="true|false" tabindex="-1">…</button>
</div>
```

The Pause button is the HUD's `.hud-pause`, 48×48 on coarse pointers. The touch buttons are `tabindex="-1"` because keyboard users have keys for these actions.

| Button | Position (from the safe-area edge) | Visible size | Hit area | Thumb zone |
|---|---|---|---|---|
| Brake | left 20 px, bottom 20 px | 72 px circle | 80×80 (`::after` inset −4) | Left thumb |
| Dash | right 20 px, bottom 20 px | 72 px circle | 80×80 | Right thumb, primary |
| Ember | right 20 + 72 + 16 = 108 px, bottom 44 px (raised 24 px into the thumb arc) | 64 px circle | 72×72 | Right thumb, secondary |
| Pause | top-right HUD corner | 48 px | 48×48 | Out of reach on purpose (no accidental pauses) |
| Jump | Anywhere on the stage not covered by a button | — | Full screen | Either thumb |

- **Short height (≤ 420 px):** Brake and Dash 64 px (hit 72), Ember 56 px (hit 64). Offsets become 16 px.
- **Look:**
  - Bg `rgba(13,22,28,0.55)` + `backdrop-filter: blur(6px)`, 1.5 px border `--c-line-strong`.
  - Icon 28 px (24 at short height), `--c-ink`.
  - Label below the icon, inside the circle, `--fs-12` / 700, letter-spacing 0.06em.
  - Label text vs the plate: ≥ 8.34:1 worst case at 0.78 alpha. At 0.55, text is guaranteed by the text-shadow `0 1px 2px rgba(0,0,0,.6)`, and the label is supplementary to the icon and aria-label.
- **States:**
  - **Pressed** (`data-pressed="true"`, set on `pointerdown`, cleared on `pointerup`, `pointercancel` or `lostpointercapture`): bg `rgba(245,239,228,0.22)`, `transform: scale(0.94)`, 60 ms `--ease-out`. Don't use `:active`, because it's unreliable with multi-touch.
  - **Dash `data-low="true"`** (stamina < 0.3): the icon opacity is 0.5 and the border becomes dashed. Pressing still sends the input, and the HUD stamina "too low" cue fires.
  - **Ember `available`** (in reach of a flame or drift, if the snapshot exposes `emberInReach`; otherwise skip this state): a 2 px `--c-ember` ring + a 6 px dot badge at the top-right. The ring pulses opacity at 1 Hz (static under reduced flash).
  - **Ember `carrying`:** the icon is filled `--c-ember`. A conic-gradient ring (`--c-ember`, 4 px) depletes clockwise with ember life.
  - **Ember `fading`:** the ring becomes dashed.
  - **Hover:** none. These only show on touch.
- **Events:**
  - `pointerdown` → `setPointerCapture`, `preventDefault`, `stopPropagation` (so they never fire jump).
  - Brake is held: pressed while captured.
  - Dash and Ember are edge presses on `pointerdown`.
  - Stage `pointerdown` that isn't on a button = jump press. Hold = `jumpHeld` until up or cancel.
  - Multi-touch is supported via per-pointer tracking.
- **Fade in** on first show: opacity 0 → 1, `--dur-med`.

## B10. Rotate overlay (`.rotate`)

- Full-screen, solid `#0d161c`, z `--z-rotate`.
- A centered phone glyph (64 px, `--c-ink-2` stroke) rotates 0 → 90° over 1,200 ms `--ease-in-out`, repeating 2 times with a 600 ms pause. Reduced motion: static at 90° with a curved arrow.
- Heading `--fs-24` / 600, 16 px below. Body `--fs-16` `--c-ink-2`, 8 px below.
- Focus goes to the heading (`tabindex="-1"`). There are no buttons. It's dismissed by orientation; the game stays paused, and the Pause dialog shows underneath once rotated.

## B11. Announcer (`Announcer.tsx`) & live-region policy

- **One** region: `role="status" aria-live="polite" aria-atomic="true"`. This follows the PM's decision. **No assertive announcements in M1.** Assertive would interrupt menu reading, and nothing in M1 needs an instant response from a screen-reader user, since real-time play is out of scope for screen readers.
- **Queue:** minimum 1.5 s between messages. Same-type messages inside the window merge (`followerJoined` ×2 → `toast.followersJoined`).
- **Priority** (a higher one jumps the queue but never cuts off the message in progress): runOver > heat warning (`toast.tooHot`) > refugeFailed > refugeBanked > objectiveComplete > sheltered > followerScattered > emberOut / emberFading > emberPicked > followerJoined > hints.
- **Clearing:** set `textContent = ''`, then the message on the next animation frame, so repeats are re-read.

| Event | Message ID | Politeness | Also visual |
|---|---|---|---|
| followerJoined | toast.followerJoined / followersJoined | polite | Toast + HUD |
| followerScattered | toast.scattered | polite | Toast |
| sheltered | toast.sheltered | polite | Toast + marker |
| refugeBanked | toast.banked / bankedProtected | polite | Toast + marker + score pop |
| refugeFailed | toast.failed | polite | Toast + marker |
| emberPicked | toast.emberPicked | polite | Toast + meter |
| emberDropped | toast.emberDropped | polite | Toast + ring |
| emberOut | toast.emberOutExpired / emberOutWater | polite | Toast |
| Ember fading (once per ember) | toast.emberFading | polite | Meter state |
| Heat crosses 0.75 upward | toast.tooHot | polite (top priority) | Meter warn |
| objectiveComplete | toast.objective | polite | Objective toast |
| Low stamina dash (first per run) | toast.lowStamina | polite | Meter cue |
| runOver | "{runOver.heading.heat}. Score {s}, {d} metres, {n} rabbits saved." | polite, once | Dialog (`aria-labelledby` heading only, no `aria-describedby`, to avoid double reading) |
| Hints | hint.* | polite (lowest) | Hint plate |
| Not announced | closeCall, nothingToBurn, noEmber, lineFull, soaked, idleFled | — | Toast only (fast, frequent or low value) |

## B12. Contrast verification (WCAG 2.1, computed)

Plate `#0d161c` at α 0.78 composited over the brightest and darkest scene pixels: calm sky top `#1d3b4a`, calm horizon `#f2c28b`, pale dawn `#f6e3c4`, near-fire horizon `#ff7a2e`, near-fire sky top `#2a0f12`, front-glow core `#ffb547`, and flame core `#fff3c4` (worst case).

| Text / UI | Worst case (on flame core) | On calm horizon | On near-fire horizon | Requirement | Pass |
|---|---|---|---|---|---|
| `--c-ink` `#f5efe4` | 8.34 | 9.62 | 11.37 | 4.5 | ✅ |
| `--c-ink-2` `#c9c2b6` | 5.40 | 6.23 | 7.36 | 4.5 | ✅ |
| `--c-ink-3` `#b7c6cc` | 5.43 | — | — | 4.5 | ✅ |
| `--c-heat-warn` `#ffd089` (warn text) | 6.65 | 7.67 | 9.07 | 4.5 | ✅ |
| `--c-ember` `#ffb36b` | 5.41 | 6.25 | 7.38 | 4.5 (if used as text) | ✅ |
| `--c-cool` `#7fd6c9` | 5.62 | 6.48 | 7.66 | 4.5 | ✅ |
| Heat fill `#ffa057` vs track | 3.03 | — | — | 3.0 (non-text) | ✅ |
| Stamina fill vs track | 3.74 | — | — | 3.0 | ✅ |
| Ember fill vs track | 3.61 | — | — | 3.0 | ✅ |
| Primary button text on `--c-accent` (default / hover / active) | 11.65 / 13.42 / 9.77 | | | 4.5 | ✅ |
| Ghost button border (`--c-line-strong`) vs panel | 6.88 | | | 3.0 | ✅ |
| Focus ring `#fff3d6` vs panel; halo vs pale sky | 12.88; 14.54 | | | 3.0 | ✅ |
| Panel (α 0.90) `--c-ink` worst | 12.41 | | | 4.5 | ✅ |

**Rejected values** (don't use them on plates): α 0.60 gave `--c-ink-2` 2.91:1 on the flame core, and `#9fb4bd` gave 4.42:1. That's why the plate is α 0.78 and `--c-ink-3` is `#b7c6cc`. Where `backdrop-filter` is unsupported, α 0.86 only improves these numbers.

## B13. Motion summary

| Element | Duration | Easing | Reduced motion |
|---|---|---|---|
| Title enter (stagger 60 ms) | 450 ms | `--ease-out` | Opacity 100 ms |
| Title exit / HUD enter | 200 / 300 ms | in / out | Opacity 100 ms |
| Dialog open (scrim / panel) | 200 / 300 ms | `--ease-out` | Opacity 100 ms |
| Dialog close | 200 ms | `--ease-in` | Opacity 100 ms |
| Settings view swap | 120 out + 200 in | out / in-out | Instant |
| Run-over delay → open | 600 ms delay, 450 ms rise | `--ease-out` | 600 ms delay, opacity 100 ms |
| Stat count-up | 500 ms, stagger 60 ms | `--ease-out` | Instant |
| Toast enter / exit | 200 / 160 ms | out / in | Opacity 100 ms |
| Hint enter / exit | 300 / 200 ms | out / in | Opacity 100 ms |
| Meter fill | None (per frame) | — | — |
| Ember meter appear / disappear | 200 / 120 ms | out / in | Opacity 100 ms |
| Heat warn outline pulse | 833 ms cycle (1.2 Hz) | in-out | Unchanged (it's not motion). Reduced flash: static. |
| Stamina too-low pulse | 2 × 240 ms | in-out | Unchanged. Reduced flash: static 800 ms. |
| Score count-up / pop | 400 / 700 ms | `--ease-out` | Instant / opacity only |
| Saved pop | 300 ms | `--ease-pop` | Opacity only |
| Button hover / active | 120 ms | `--ease-out` | Unchanged (color only); scale removed |
| Touch pressed | 60 ms | `--ease-out` | Color only, no scale |

No UI animation runs at or above 3 Hz luminance change. The fastest repeat is the 1.5 Hz refuge ring in the world, and it's off under reduced flash.

## B14. Focus & tab order map

| Screen | Initial focus | Tab order | Esc / P | Focus on exit |
|---|---|---|---|---|
| Title | Play | Play → Settings | — (ignored) | Play → `.app-stage` |
| Title › Settings dialog | Reduced motion checkbox | RM → RF → Back | Esc = Back | Back → Title Settings button |
| Playing | `.app-stage` | Stage → Pause button (HUD) | Opens Pause | — |
| Pause | Resume | Resume → Restart → Settings → Quit to title | Resume | Resume / Restart → stage; Quit → Title Play |
| Pause › Settings | Reduced motion checkbox | RM → RF → Back | Esc = Back | Back → Pause Settings button |
| Run over | Run again (activation locked 600 ms) | Run again → Title | Ignored | Run again → stage; Title → Play |
| Rotate | Heading (`tabindex="-1"`) | None | — | → Pause Resume once landscape |

`.app-stage:focus-visible` shows no ring: the whole screen is the game. Use `outline: none` there only. It's not interactive content, it's a key sink.

## B15. Icon set (inline SVG, 24-unit grid, 2 px stroke, round caps and joins, `currentColor`)

flame, flame-alert (flame + "!"), droplet, rabbit (side profile, ears up), check, check-circle, circle (empty), hourglass, arrow-away (up-right arrow), wind-arrow, chevron, star, ember (4-point diamond), pause (2 bars), dash (double right chevron), brake (left chevron + vertical bar), smoke (cloud), phone (rotate), bolt (stamina). Put them all in `src/ui/icons.tsx` as small components with `aria-hidden="true"` and `focusable="false"`. The world marker icons (§A4.9) use the same path data drawn with Pixi `Graphics` (`render/` may import plain path-data constants from a shared, Pixi-free and Solid-free `src/iconPaths.ts`).

## B16. Implementation notes for the engineer

1. **Snapshot needs:** fields beyond the architecture's snapshot are render-only and optional, and the UI degrades gracefully without them:
   - per-refuge `{state, count, danger, failAccum}`;
   - `emberInReach: boolean`;
   - `smoky: boolean`;
   - `staminaLowPulse` (an event).
   Add them to `Snapshot` in `sim/types.ts` and keep them pure.
2. **Store throttling:** meter values come from the per-frame store. Text and aria attributes update at ≤ 20 Hz, and `aria-valuenow` changes only when the rounded integer changes.
3. **One-shot fonts:** don't block first paint on the font. `display=swap` is enough, and the system fallback metrics are close.
4. **Testing hooks (QA):** meters expose `role="meter"` with names, dialogs expose `role="dialog"` with names, and toasts carry `data-kind`. Assert on roles and text, not classes.
