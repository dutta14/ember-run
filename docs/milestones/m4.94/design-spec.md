# M4.94 Calm-scene fidelity: design spec (art direction)

Executes [architecture.md](architecture.md). Look: *grounded stylized* (D8). The target is a **luminous late-summer afternoon**: a clear sky with a warm glow over the far ridges, soft cumulus, a visible sun up to the right, light that rakes in from the right, and layers that recede toward the sky's colour. Fire moods keep their current colours (§7).

**Baseline problems (from the screenshots in `screens/`).**
- On desktop the visible sky is only the top **7–14%** of the frame, above the far ridge (R4). That strip shows the dark `top` stop (`#35587a`, L\* 36), so the far ridge (about L\* 69) is lighter than the sky behind it.
- Clouds are smeared streaks, and the far forest edge and crests stair-step.
- The middle rows are one silhouette repeated.

Every value below is calm (n = 0) unless marked otherwise. Triples are [calm, n = 0.5, n = 1]. **Only calm entries change.** Lightness is CIE L\* of the final sRGB pixel, measured on screenshots at the seeds and distances in `scripts/m494-shots.mjs`, with a tolerance of ±3 unless stated.

## 1. Render layers, back to front

1. **Sky quad** (`sky.ts`, renderOrder −1000): horizon-anchored gradient, then the sun halo and disc, then the calm cloud field, then the fire deck (weighted by `fireK`).
2. **Ridges R4 → R1** (`ridges.ts`, −900…−897, now transparent with depth write): smooth-normal slopes, a coverage-edged tip band, and on R1 the coverage-edged spruce "saw" row.
3. **Backdrop rows B3 (z −60), B2 (−30), B1 (−12)** (`backdrop.ts`, in the shared Forest), with calm fog drawn toward the aerial colour.
4. **Gameplay row, actors, terrain**: unchanged, except the new `SUN_DIR` and the rim light on near trees.
5. **Smoke, flames, god rays, overlay**: unchanged. Ridges must still draw before all of them.

## 2. Sky

### Gradient
**Band and anchor.**
- `uHorizonY` = the projected screen y of the farthest **drawn** ridge layer, taken at its mean crest height at `camX`, plus `glowBelow = 0.015` (fraction of frame height).
  - The farthest drawn layer is R4 on High and Medium. **On Low it is R3**, because Low hides R4.
  - Placing the anchor slightly below the mean crest lets the glow show through the saddles.
- Clamp `uHorizonY` to `[0.06, 0.60]`.
- Compute the gradient position as `tb = clamp(q.y / uHorizonY, 0, 1)`.

**Stops.** Keep the current shape: `top` at tb 0, then an eased blend to `mid` at tb 0.55, then `mid → horizon` with `pow(…, 1.4)` up to tb 1.

**New calm stops (`ART.SKY`):**

| Stop | Old | **New calm** | L\* | Why |
| --- | --- | --- | --- | --- |
| top | `#35587a` | **`#6f9cc8`** | 63 | A clear afternoon blue, not navy. Still about 28 L\* darker than the glow, so the sky has depth |
| mid | `#a8c4cc` | **`#a9c8d8`** | 79 | Slightly bluer, so the aerial colour sampled near it reads cool, not sage |
| horizon | `#f4ecd4` | **`#f2e5c6`** | 91 | A warm cream glow, the "late summer" note |

**Where the glow falls.** The brightest part (L\* ≥ 86) covers the lowest **30% of the band**, from just above the far crest up to about tb 0.70. With a typical desktop band of 0.10 H, that's a 0–0.03 H strip (0–22 css px at 720 p) above the mean crest. Higher peaks may cover it locally; saddles show it.

### Clouds: calm field, replacing the two `erCloud` bands
Coordinates are in frame-height units: `p = vec2((q.x + uCloudX) * aspect, q.y) * vec2(1.0, 2.0) * 6.0`. That gives a 2:1 horizontal-to-vertical aspect and a base period of H/6 (120 px at 720 p).

**Form.**
- A domain warp: `p += 0.35 * (fbm2(p * 0.5 + 11) - 0.5) * 2`.
- Then the shape fbm with gain 0.5 and lacunarity 2.05.
- Then `k = smoothstep(cover, cover + 0.20, f)` with `cover = 0.55` (`ART.SKY_CLOUD.cover` 0.52 → 0.55).
- The result should read as rounded cumulus and altocumulus puffs, 100–240 px wide and 50–120 px tall at 720 p, with soft edges. Never streaks.

**Coverage.** 25–35% of the visible band has cloud alpha > 0.5, averaged over the seed 1 and seed 7 shots. At least 20% of the band stays clear sky at every x.

**Fade.**
- `alpha = k · cloudA · smoothstep(0.0, 0.15, tb) · (1 − smoothstep(0.62, 0.90, tb))`.
- This keeps the glow clear for tb > 0.9 and avoids hard cuts at the top of the frame.

**Lighting.**
- Take a second sample offset `0.025 H` toward the sun: `dir = normalize(uSun.xy − q)`. Then `lit = clamp(0.5 + (k − kSun) * 4.0, 0, 1)`, and multiply by `(1 − 0.35 · smoothstep(0.3, 1.0, k))` so the dense cores sit lower and darker.
- Colour: `mix(shade, litCol · (1 + 0.4 · toSun), lit)`.
- Calm colours: `cloudLit` `#f4e8d8` → **`#fbf3e4`** (L\* 96). `cloudShade` `#9fb0b8` → **`#a7b3c2`** (L\* 72; a cool blue-grey base, never muddy grey).
- `cloudA` calm 0.55 → **0.80**.

**Tiers.**

| Tier | Warp | Shape octaves | Sun-offset sample |
| --- | --- | --- | --- |
| High | 2 octaves | 5 | yes |
| Medium | 2 octaves | 4 | yes |
| Low | none | 3 | no: `lit = 1 − 0.5·k` (denser means darker) |

`uClouds` 0 still hides all clouds.

**Drift.**
- `uCloudX` drifts at **0.0025 uv/s** (about 3 px/s at 1280 wide), signed by the wind. It was 0.004.
- The camX parallax stays at 0.0005.
- Reduced motion: no drift. Parallax remains, because it is camera-locked, not autonomous motion.

**Fire deck.** `erSkyDeck` stays exactly as is in look, but its alpha is multiplied by `smoothstep(0.1, 0.5, fireK)`, so calm never shows two cloud systems. The calm field is multiplied by `(1 − smoothstep(0.1, 0.5, fireK))`.

## 3. Sun

**Position.**
- `uSun.y = clamp(uHorizonY · 0.45, r + 0.012, 0.22)`, so the disc sits a little above mid-band, is never clipped by the top edge, and never drops into the lower frame.
- `uSun.x`: **0.74** on landscape and **0.68** on portrait (aspect < 1).
- At 0.74 the disc stays clear of the desktop HUD: the distance chip is at x 0.46–0.54 and the stats panel at x 0.87–0.98.

**Size.** `r = 0.028 · min(W, H)` css px, about 20 px on desktop and 11 px on a phone.
- `ART.SKY.sunR` calm becomes this min-dimension fraction.
- Fire entries keep their current visual size: convert them, don't resize.

**Occlusion and fade.**
- If the band is too thin, the ridges may cover up to 40% of the disc, which looks natural.
- Below `uHorizonY < 0.06 + 2r`, the disc alpha fades to 0 over a further 0.02 H.

**Disc.** `sunDisc` calm `#fff1d0` → **`#fff6e0`**. `sunDiscA` calm 0.6 → **0.95**. Edge `1 − smoothstep(0.85, 1.0, d)`: crisp but anti-aliased.

**Halo** (two terms, both additive, calm):
- Core: `exp(−d · 1.2) · 0.30`, `#fff1d0`.
- Wide: `exp(−d · 0.18) · haloA`, with `haloA` calm 0.10 → **0.12** and `haloCol` calm **`#ffe9c2`**.
- The halo stays under L\* 97 at 3r from the centre, so there's no blown disc of white.

**Draw order.** Draw the disc and halo **before** the cloud field, so clouds can pass in front of the sun. Cloud lit tops within 4r of the sun get the `toSun` silver lining.

**`SUN_DIR` = `normalize(0.76, 0.50, 0.42)`.** That is an elevation of about 30° and an azimuth of about 61° to the right of the camera axis. It was `(0.55, 0.42, 0.72)`, mostly toward the camera.
- **Why:** strictly, a sun visible in the frame is behind the scene. A fully backlit scene would turn every face the player sees into shadow. The painterly cheat (Firewatch does the same) keeps a modest frontal component (z 0.42). Faces toward the camera stay readable at about 42% sun. Slopes and crowns facing right get 76%, and faces facing left get no sun.
- **Lit/shade split:**
  - Tree crowns: lit right half vs shaded left half at a luminance ratio of **1.6–1.9×**. The shaded side's L\* is never below 18, so form survives.
  - Ridge slopes (smooth normals): lit-to-shade ratio **R1 1.35, R2 1.25, R3 1.15, R4 1.08**. The ratio compresses with distance because aerial tint flattens it, and that compression is the depth cue.
  - Slopes read as broad soft planes. No facet seams between columns.
- **Shadows (High):** shadows now fall to the left and back, at about 1.7× object height. The shadow-map frustum must still contain every caster in frame, with no clipped shadows at the right edge.

**Exposure** (calm only; the n = 0.5 and n = 1 entries are unchanged):

| Setting | Old | New |
| --- | --- | --- |
| `LIGHT.sunI` | 1.8 | **2.0** |
| `LIGHT.hemiI` | 0.9 | **1.0** |
| `LIGHT.hemiSky` | `#c4dcd8` | **`#cfe0e4`**: cool sky fill in the shade, against warm sun |
| `LIGHT.exposure` | 1.0 | **1.04** |

- Note that `forest.shared.uSunK` divides by `sunI[0]`. Keep the tree response identical by holding that divisor at 1.8 (a named constant) or by re-checking the crown values.
- **Gate:** the calm wide frame's mean L\* is between the baseline and baseline + 8, never darker. The gameplay row and the fox are no darker than baseline − 2 L\*.

**Rim light on near trees** (`treeMaterial.ts`; gameplay row and B1 only):

`rim = rimCol · rimK · pow(1 − sat(N·V), 3.0) · sat(N·Lh) · (1 − n) · shadow`, where `Lh = normalize(SUN_DIR.x, 0.5·SUN_DIR.y, 0)`.

| Setting | Value |
| --- | --- |
| `rimCol` | `#ffd9a0`, multiplied by `(0.5 + 0.5·albedo)`, so it tints the edge instead of painting it white |
| `rimK` | High **0.28**, Medium **0.18**, Low **0** |
| Width | Exponent 3: about 1–4 css px on screen at the near LOD, 0–2 at the mid LOD. Varies with crown shape; never a constant-width outline |
| Cap | The rim term is ≤ 0.15 linear **and** ≤ 0.6 × the pixel's direct sun term. It never appears on the left (shaded) half, on trunks in shadow, on actors, or in fire (×(1 − n)) |

The test against the old sticker halo (D-halo): **if you can trace a continuous light outline around a crown, it fails.**

## 4. Haze

**Aerial colour.**
- `aerial = mix(erSkyAt(min(tFrag, aerialT)), erSkyAt(1.0), horizonBias)`, with `aerialT` **0.62** and `horizonBias` **0.20**.
- In calm this resolves to about **`#bacfd4`** (L\* 82): a pale cool blue-grey taken from the sky.
- It replaces `RIDGE_AERIAL` and `IMPOSTOR.aerialCalm` in calm. `aerialFire` and the `uFogCol + uInscat` path drive n > 0, as today.

**Per-layer tint.** Keep `RIDGES[*].tint` and `desat` unchanged (calm 0.72 / 0.55 / 0.38 / 0.22). With the lighter aerial colour they land on the value ladder below. If a layer misses its target, tune that layer's calm tint by at most ±0.06.

**Calm fog.** `fogToHorizon` **0.40**: after the W13 haze blend, the calm fog colour lerps 0.40 toward the aerial colour, to about `#a6b4bc` (L\* 73).
- Fade it out with `(1 − 2n)` like the HAZE term.
- When smoke rises above `HAZE.smokeKeep`, it wins, as today.

**Value ladder** (calm, sampled mid-slope, not on crests or clouds):

| Layer | Target L\* | Step to the layer in front |
| --- | --- | --- |
| Sky just above the far crest | 86–91 | — |
| R4 | 75 | ≥ 6 L\* darker than the sky directly above its crest |
| R3 | 65 | 8–12 |
| R2 | 54 | 8–12 |
| R1 slope and saw | 44 | 8–12 |
| B3 crowns | 40 | ≥ 3 below R1 at the same y |
| B2 crowns | 34 | ≥ 3 below R1 at the same y |
| B1 crowns | 28 | ≥ 3 below R1 at the same y |

Hue drifts from cool (far) to neutral-green (near). No layer may read beige in calm.

## 5. Edges

**Coverage.** Use `erCoverage(sd)` for the impostor outline, the top cut and the tip band. Transition width = 1 `fwidth` of the signed distance, about 1–1.5 device px at every pixel ratio.
- **Not blurrier:** an edge wider than 2 device px reads as soft-focus and fails.

**Tip-band whorls.** Replace `0.7 + 0.3·fract(tipT·5 + h)` with:

`0.88 + 0.08 · sin(6.2832 · (tipT · 3.0 + h))`

That's 3 smooth whorl swells per tip height at ±0.08 amplitude (it was 5 hard terraces at 0.3). The tip silhouette should read as a soft, slightly lumpy spruce spire at distance, never a step pyramid.

**Impostor whorls.**
- Keep 7–10 whorls, but soften the sawtooth drop: `wf = fract(...)` becomes `wf · (1 − smoothstep(0.80, 1.0, fract(...)))`.
- The noise jitter on the width stays at ±0.03.
- The minimum stem width of 0.012 becomes a coverage-friendly ≥ 0.6 px. Thinner stems fade out instead of flickering.

**Acceptance** (crops at 1× and 2×, with High at its 1.5× desktop ratio):
- No stair-step run longer than 1 device px along any crest or spruce edge.
- No dark or light fringe where ridge layers overlap or against the sky.
- No column seams.
- No crawling when the camera pans (watch 5 s at 1×).
- Identical on Low, which has no MSAA.

## 6. Middle rows (`backdrop.ts`) and the far saw (`ridges.ts`)

**Clump field.** A 2-octave fbm on world x, seeded per run and per row.
- Clearings where the field is < `clear`: no trees there.
- Dense stands where the field is > 0.65: spacing × 0.70.
- Heights: `H = lerp(hMin, hMax, 0.55·clump + 0.45·h01)`. At a clump's edge (field within 0.08 of `clear`), trees are a further ×0.85, so stands read as domed groups.

| Row (z) | Wavelength | `clear` | Clearing width | Clearing share | Spacing jitter | Tall tree | Tall H |
| --- | --- | --- | --- | --- | --- | --- | --- |
| B1 (−12) | 28 m | 0.30 | 4–10 m | 6–10% of length | ±35% | 1 in 16 | 1.25 × hMax |
| B2 (−30) | 40 m | 0.32 | 6–16 m | 10–14% | ±35% | 1 in 12 | 1.35 × hMax |
| B3 (−60) | 60 m | 0.34 | 10–24 m | 12–18% | ±35% | 1 in 12 | 1.35 × hMax |

- Depth jitter stays at ±2 m.
- No two adjacent trees in a row may differ in height by less than 4%, so there are no "twins".
- Species shares are unchanged.
- The B1 burn proxy is unchanged: clumping is deterministic and independent of n.
- Instance caps are unchanged; thin the densest clumps first.

**Far saw (R1).**
- Keep the clump field (`/38`, clearing < 0.42).
- Heights follow the clump: edges ×0.6 → centres ×1.15.
- Emergent spires, 1 in 10, at 1.5× height. Width jitter ±30%.
- The skyline of the saw should read as rolling stands with notches and the occasional spire, **never a comb**: no more than 4 consecutive tips within ±10% height.

## 7. States

| | Calm (n = 0) | Mid (n = 0.5) | Fire (n = 1) |
| --- | --- | --- | --- |
| Sky stops | New calm stops | `ART.SKY` unchanged (lerped from the new calm values for 0 < n < 0.5) | Unchanged plus `SKY_FIRE` |
| Anchor | Yes | Yes | Yes. The fire horizon `#c0461e` now shows above the ridges, which is intended; check it doesn't go magenta (b ≤ 0.6 r rule kept) |
| Clouds | Calm field | Blends to the deck as `fireK` rises | Deck only, unchanged |
| Sun disc | 0.95 alpha | Unchanged triple | Unchanged triple |
| Haze | Sky aerial, fog 0.40 toward it | Old fog path from n ≥ 0.5 | Unchanged |
| Rim | High/Medium on | ×0.5 | Off |

**Must not change in fire.** These stay as they are:
- Flame ramps, firelight, the ember glow on ridges, smoke fog, grade LUTs, and fire fog colours.
- The fire is behind the fox, on the left, so firelight on the left of the crowns now complements the sun on the right. Check that the two don't fight.

## 8. Responsive

- **Desktop 1280×720:** band about 0.07–0.14 H; sun (0.74, ≈0.05 H).
- **Phone portrait 390×844:** the band is taller. Sun x 0.68, y clamped ≤ 0.22 H. Clouds keep height units, so about 3 forms show across the width. The disc must not sit under a HUD chip; if it does, move x in steps of 0.04 toward 0.60.
- **Refuge inset:**
  - Compute its own `uHorizonY` from the inset camera, falling back to 0.35 of the inset height if the far ridge is outside the inset.
  - The sun disc is hidden in the inset (alpha 0; the halo stays).
  - Clouds use the Low path. The rim light follows the tier.
  - Inset fog uses `insetN`, as today.
- **Title screen:** same anchoring and sun. Clouds drift unless reduced motion is on. The title text and its backing must keep ≥ 4.5:1 contrast over the now-lighter sky; if not, raise the backing's opacity, not the sky's darkness.

## 9. Accessibility

- **Reduced motion:** no cloud drift. No halo or rim pulsing (none is specified).
- **Reduced flash:** the sun and halo are static. No glints or lens flares are added.
- **HUD contrast:** the sky is now about L\* 63–91 behind the top HUD. Panel text must stay ≥ 4.5:1 and the bars' non-text contrast ≥ 3:1. Check the distance chip and stats panel at their lightest backgrounds, at 1× and 2×.
- **Gameplay readability:** the fox, followers, fire front and refuges stay at least as readable as the baseline. The sky change must not compete with the fire glow at the left edge.

## 10. New config (`ART.SKY_ANCHOR`, M4.94)

```
SKY_ANCHOR: { glowBelow: 0.015, bandMin: 0.06, bandMax: 0.60, aerialT: 0.62, horizonBias: 0.20,
  fogToHorizon: 0.40, sunBandY: 0.45, sunYMax: 0.22, sunX: [0.74, 0.68], sunRMin: 0.028,
  cloud: { freq: 6.0, aspect: 2.0, warp: 0.35, soft: 0.20, fade: [0.15, 0.62, 0.90], drift: 0.0025,
    oct: { high: 5, medium: 4, low: 3 } },
  rim: { col: 0xffd9a0, k: { high: 0.28, medium: 0.18, low: 0 }, pow: 3.0, cap: 0.15, capVsSun: 0.6 } }
```

## 11. Art-direction gate (after-shots: High, Medium and Low; 1× and 2×; seeds 1 and 7; 35, 90, 200 and 389 m; calm and fire-lit)

1. **Sky:** the visible band runs from blue at the top to a cream glow at the crest, not navy. The glow shows in the saddles.
2. **Sun:** the disc is visible, round, crisp and not clipped. It sits upper right, clear of the HUD, on desktop and phone.
3. **Light:** crowns and ridge slopes are lit on the right and shaded on the left, at the ratios in §3. No flat facets on the ridges.
4. **Clouds:** soft 2:1 puffs at 25–35% coverage. No streaks, and none crossing the glow. Low reads as clouds, not smudges.
5. **Haze:** the value ladder in §4 holds, every layer is darker than the sky above it, and no beige appears in calm.
6. **Edges:** no stair-steps on crests or far spruces at 1× or 2×, and none on Low. Edges aren't soft-focus, and nothing crawls on pan.
7. **Rows:** clearings, stands and occasional tall trees in B1–B3. No repeated silhouette across the frame, and no comb on the saw.
8. **Rim:** a warm edge on the sun side only. No traceable outline, and none on actors or in fire.
9. **Exposure:** the calm frame is no darker than baseline. The fox reads at least as well.
10. **Fire:** the n = 1 frames match baseline except for the anchored horizon and the new light direction. Firelight still dominates near the front.
11. **Inset and title:** gradient anchored, no disc in the inset, text contrast met.
12. **Reduced motion and flash:** clouds still, nothing pulsing.
