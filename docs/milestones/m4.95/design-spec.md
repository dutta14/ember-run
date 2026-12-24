# M4.95 Trees up close: design spec (art direction)

Executes [architecture.md](architecture.md) and makes [pm-spec.md](pm-spec.md) achievable. Look: *grounded stylized* (D8). The target is **a real forest at arm's length**: a close spruce or fir is a stack of drooping, needled branch sprays with dark air between the whorls; a close aspen is a loose, bright crown of small leaves on thin grey-white twigs, with sky through it and light glowing through the leaves on the sun side. Fire moods keep their current colours and burn stages (§10).

**Baseline problems (from `screens/before-*`).**
- **Conifers:** each branch is one solid wedge. At 2× (`before-high-s3-35m-2x-pine.png`, `-fir.png`) the crown is a stack of flat green slabs with straight polygon edges, one value per slab and no needles. On Low (`before-low-s6-35m-2x-pine.png`) the LOD1 crown is 4–6 floating slabs on a bare pole.
- **Aspen:** the crown is 5–7 lumpy green balls (`before-high-s6-35m-2x-aspen.png`), opaque, no leaves, no twigs, no sky through it. In fire (`before-high-s6-60m-2x-aspen.png`) the balls stay a flat lime and read as plastic.
- **Far rows:** LOD2 serrated cones and octahedron blobs are a different design from the near trees.
- Wavy S-bent trees near the fire in High shots are the heat-shimmer post effect, not geometry. Judge geometry on Medium or calm frames.

**Units.** Tree geometry is unit height (H = 1). Card sizes are in H unless stated. Pattern units are **card lengths** (the card's v extent = 1). "px" means device pixels unless marked css px. Branch length is `L`; whorl or cluster ids, anchors and the droop curve `along(d, lat, dy)` are as in today's `lobe()`.

**Guiding rule: constant screen grain.** A needle row or a leaf should be about **2–5 css px** on screen in *every* row it's drawn in. LOD1 and LOD2 cards are bigger in H, but their trees are smaller on screen, so the grain matches and rows never read as different designs. Where the grain would drop under ~2 px, the pattern fades to its ragged envelope (§3.4) instead of sparkling.

## 1. Card system

- **Card = one quad** (`Builder.card`, 2 triangles, 6 vertices), carrying `aCard = (u, v, kind, seed)`. u runs across the card (0…1), v runs root (0) → tip (1). kind 1 = needle spray, 2 = leaf cluster. seed is one hash per card, 0…1.
- **Two-panel card:** the LOD0 conifer upper card is two quads sharing one seed, v 0–0.5 and 0.5–1, so it can bend along the droop. It counts as one card.
- **Fixed aspect.** `aCard` has no slot for the card's aspect, so the generator builds every card at a fixed aspect and the shader assumes it:
  - needle cards: **width = 0.62 × length** (`needle.aspect`)
  - leaf cards: **square** (aspect 1)
- **Winding.** The card's face normal (before blending, §7) points away from the trunk (conifer) or away from the cluster centre (aspen). The *front face* is the top or outer side; the back face is the underside (§8.3).
- **Attributes.** Every card vertex carries its whorl or cluster `id`, its collapse `anchor`, `part` 1 and a per-vertex `rimK` (values per card below). Solid geometry writes `aCard = (0, 0, 0, 0)`.

## 2. Conifers, LOD0

### 2.1 Whorls (unchanged)
Whorl count, branches per whorl, missing branches, spacing bias, lean, branch yaw, length and droop all stay driven by `SpruceForm` and today's rng keys, so pine keeps SPIRE and fir keeps SKIRT and the branch counts don't change:

| Species | Branches (LOD0) | Full sprays (t ≤ 0.75) | Short sprays (t > 0.75) |
| --- | --- | --- | --- |
| pine (SPIRE) | 55 | 45 | 10 |
| fir (SKIRT) | 53 | 42 | 11 |

`t` is the whorl's crown fraction, `(y − y0) / (yLeader − y0)`, as today.

### 2.2 Full spray (one per branch, t ≤ 0.75)
Branch frame: yaw `a`, length `L`, droop `D` (today's value), and `along(d, lat, dy)` from `lobe()`, extended so `d > 1` keeps following the same `d^1.6` sag. Roll angles turn a card about its own spine; + rolls the outer (+lat) edge up.

| Piece | Spine from → to | Length · width | Roll | rimK root → tip | Kind |
| --- | --- | --- | --- | --- | --- |
| **Axis tube** | `along(0)` → `along(0.5)` → `along(0.95)` | radius 0.008 → 0.005 → 0.0025 | — | 0 → 0.08 → 0.15 | 0, part 1, 3 sides × 2 segments |
| **U, upper** (two-panel) | `along(0, 0, +0.03L)` → `along(0.5, 0, +0.03L)` → `along(1.0, 0, +0.02L)` | L · 0.62L | ±(8° + 10°·rng), sign alternating per branch | 0.10 → 0.55 → 0.90 | 1 |
| **S+, side** | `along(0.15, +0.10L, −0.02L)` → `along(0.80, +0.40L, −0.10L)` | ≈0.72L · 0.45L | outer edge rolled **40° down** | 0.25 → 0.70 | 1 |
| **S−, side** | mirror of S+ (lat negative) | ≈0.72L · 0.45L | outer edge 40° down | 0.25 → 0.70 | 1 |
| **T, tip** | `along(0.70, 0, −0.01L)` → `along(1.15, 0, −0.10L)` | ≈0.5L · 0.31L | ∓15° (opposite sign to U) | 0.80 → 1.00 | 1 |

Why this layout:
- **U** is the lit layer you see from the slightly-high camera. It sweeps out and follows the droop because it bends at d 0.5.
- **S±** are drooping side shoots hanging under U's edges. Each has its own twig down its centre (the needle pattern draws the twig at u 0.5, so a side card can't be hinged on the axis). Rolled 40° down, they face the side-on camera and give the spray its **thickness**, about 0.08–0.12 L, so no spray reads as a line when it points left or right.
- **T** overlaps U's last 30% and droops past the branch end. Its lowest point is always below the spray root (PM 7): at the smallest droop (`droopHi · 0.75` = 0.15) T's tip is ≥ 0.27 L below the root.
- **Overlap.** U covers the axis; S± sit under U from 15% to 80%; T overlaps U from 70%. From the camera, a spray is at most **3 cards deep** (U, one S, T). Overdraw is held there.
- **Tube.** It shows only between the cards and at the root. It's part 1, so it collapses with the crown, and kind 0 with rimK 0–0.15, so it takes the dark `inner` ramp: a shadowed twig, with no new colour attribute.

### 2.3 Short spray (top whorls, t > 0.75)
Branches here are short (L ≈ 0.02–0.05), so a full spray would be sub-pixel clutter:
- Tube: 3 sides × 1 segment, `along(0)` → `along(0.9)`.
- **U** as one panel, `along(0)` → `along(1.0)`.
- **T** as in §2.2.
- No S cards.

### 2.4 Leader, core, trunk and stubs
- **Leader (art review 2):** no cone. The tip is a **needled tuft**: three crossed vertical needle cards, yaw 0°/60°/120°, spine (0, 0.91) → (0, 1.0), width 0.55 × the needle aspect, id 6. The smooth leader cone read as a green spike.
- **Core (art review 2):** the dark core cone is gone. The camera-facing crown tiers (§6.5) are the dark inner mass at LOD0 (tier radius 0.62 × spruceR, rimK 0.1, top tier at 0.92 under the tuft) and hide the trunk to the tip.
- **Upper crown (art review 2):** whorls above crown fraction 0.6 get 5 sprays (`conifer.upper.m`), and six extra short-spray whorls (`upper.extra` 0.74 → 0.915, length R × (1.0 + 0.5·rng), id 6) fill the top third. Above t 0.6 the tier radius narrows to × 0.6 at the tip (`upper.tierR`), so the short sprays make the silhouette there, not the tier. Short-spray floor `short.minLen` 0.06. The gap whorl (one pine in three) still collapses its own sprays; the tiers (id 7) bridge it, so the gap is a subtle notch, not a bare band.
- **Trunk and stubs:** unchanged.

### 2.5 Depth between whorls
- Whorl spacing is about 0.065–0.075 H. A full spray's vertical extent at its root third is ≤ 0.035 H. So **at least 45% of the spacing near the trunk is open**, and the dark core shows through.
- Toward the branch tips the droop closes the gaps, as in a real spruce. The silhouette edge then reads as layered, overlapping fronds.

### 2.6 Fox-band floor
- Replace today's `max(0.004, y)` in `along()` with a **soft floor** at `floorY = 0.065`:

  `y' = y ≥ floorY + 0.03 ? y : floorY + 0.03 · exp((y − floorY − 0.03) / 0.03)`

  This is C1-smooth and never below 0.065. PM 38 asks for > 0.06.
- It applies to every card and tube vertex at LOD0 and LOD1.
- Fir's lowest skirt now sweeps out just above the fox band instead of touching the ground. That's correct: the fox must stay readable there.

### 2.7 Triangle arithmetic, LOD0

| | Pine | Fir |
| --- | --- | --- |
| Trunk (6 sides × 3 segments) | 36 | 36 |
| Core cone (6) + leader cone (4) | 10 | 10 |
| Stubs (3 levels × 2 × 6) | 36 | 36 |
| Leader tuft (2 cards) | 4 | 4 |
| Full sprays × 22 (tube 12 + U 4 + S± 4 + T 2) | 45 × 22 = 990 | 42 × 22 = 924 |
| Short sprays × 10 (tube 6 + U 2 + T 2) | 10 × 10 = 100 | 11 × 10 = 110 |
| **Total** | **1,176** | **1,120** |
| Cards (U counts once) | 202 | 192 |

- Ceiling 1,800. Worst case if every branch slot were filled as a full spray (12 whorls × 6): 72 × 22 + 86 = 1,670, still under.
- **Don't spend the headroom.** Overdraw, not triangles, is the budget.

## 3. Needle pattern: `erNeedleSD`

### 3.1 Shape, in words
Card space: the twig runs up the centre line (u 0.5) from the root (v 0) to the tip (v 1). All distances are in card lengths; x = |u − 0.5| × 0.62 is the lateral distance from the twig.

- **Twig:** a centre band of full width **0.045 at the root → 0.014 at the tip**, drawn in the darker twig colour (§8.2).
- **Needles:** straight, tapered needles leave both sides of the twig, angled **48° forward** (toward the tip).
  - **11 rows per side**, so row spacing along the twig is 1/11 ≈ 0.091. The two sides are offset by half a row, which makes them alternate.
  - Needle full width is **0.060 at the base → 0.016 at the tip**, tapering linearly. Near the twig the needles nearly touch (about 89% cover). Toward their tips gaps open (about 24% cover). So each spray has a dense core strip and a **combed, see-through fringe**.
- **Envelope:** each needle reaches out to the envelope half-width
  `env(v) = 0.31 · mix(0.55, 1.0, smoothstep(0, 0.25, v)) · (1 − 0.85 · smoothstep(0.55, 1.0, v))`.
  That's narrow at the root, full width from v 0.25 to 0.55, then tapering to a narrow tip (0.15 of full width at v 1). The tip closes on `(1 − v) · 0.5`.
- **Ragged edge.** Each needle's length is jittered **±25%** by a per-needle hash, so the outline is a fringe of uneven needle tips, never a smooth curve:
  - **8%** of needles are "missing": they're cut to 45% length.
  - Toward the tip the spray **thins**: from v 0.70 to 1.0, up to **40%** of needles drop out.
- **Value jitter:** per needle, ±14% (§8.2).

The shape is analytic. Needles are parallel lines, so the needle under a fragment is found with one `floor`. There's one hash per fragment, no loops and no fbm.

### 3.2 Pseudo-GLSL (`treeCards.ts`)
```glsl
// ART.TREE_CARDS.needle, baked as consts. sin 48° = 0.7431, cot 48° = 0.9004.
const float NA = 0.62, NR = 11.0, SA = 0.7431, CA = 0.9004;
float erEnv(float v) {
  return 0.5 * NA * mix(0.55, 1.0, smoothstep(0.0, 0.25, v)) * (1.0 - 0.85 * smoothstep(0.55, 1.0, v));
}
// sd > 0 inside. n = (tipT: 0 at the twig → 1 at the needle tip, needle hash, twig sd).
// bold: 1.0 with alpha-to-coverage, 1.35 on the hard-test path (§6.3). fb: footprint fallback range (§3.4).
float erNeedleSD(vec2 uv, float seed, float bold, vec2 fb, out vec3 n) {
  float v = uv.y;
  float x = abs(uv.x - 0.5) * NA;
  float side = step(0.5, uv.x);
  float env = erEnv(v);
  float sdTwig = 0.5 * mix(0.045, 0.014, v) * bold - x;
  // Needle rows: lines from (0, vk) along (sin48, cos48). Row coordinate r, nearest row k.
  float r = (v - x * CA) * NR + 0.5 * side;
  float k = floor(r + 0.5);
  float perp = abs(r - k) * SA / NR;                    // distance to that needle's centre line
  float h = erHash(vec2(k + 37.0 * side, seed * 97.0));
  float vk = (k - 0.5 * side) / NR;                     // where the needle leaves the twig
  float L = env * (0.75 + 0.5 * h) / SA;                // ±25% length: the ragged edge
  L *= mix(1.0, 0.45, step(h, 0.08));                   // 8% missing needles
  L *= 1.0 - step(fract(h * 7.31), 0.4 * smoothstep(0.70, 1.0, v));  // tip thinning
  float t = x / SA;
  float tn = clamp(t / max(L, 1e-4), 0.0, 1.0);
  float hw = 0.5 * mix(0.060, 0.016, tn) * bold;
  float sdN = min(min(hw - perp, L - t), vk);           // inside the width, before the tip, after the root
  // Footprint fallback: rows closer than ~2 px fade to the smooth, lumpy envelope.
  float fp = fwidth(v) * NR;
  float sdE = env * (0.88 + 0.12 * sin(v * 25.0 + seed * 40.0 + side * 2.0)) - x;
  float sd = max(sdTwig, mix(sdN, sdE, smoothstep(fb.x, fb.y, fp)));
  sd = min(sd, (1.0 - v) * 0.5);
  n = vec3(sdTwig > 0.0 ? 0.0 : tn, h, sdTwig);
  return sd;
}
```
- `erHash` is the existing `NOISE_GLSL` hash.
- Cost is roughly 30 ALU and one `fwidth`. It runs before any other crown work (§6.1).

### 3.3 Burn coupling
- In the ignition wipe and on collapse, needles **shrink to their bases**: `L *= 1 − 0.6 · max(burn · below, collapse)`.
- The spray thins to twigs and stubs of char as it burns. The shader passes this in as a scale on `L`.

### 3.4 Footprint fallback
- **Silhouette (art review 2):** the fallback envelope is a root-wide wedge, width `needle.fallbackEnv[0]` (0.95) at the root tapering by 0.8 to the tip, with fine swept serration sized to `fallbackTeeth.px` (3 px a2c, 4 px hard) per tooth, clamped to 4–22 teeth per card length, octave-blended, depth 0.5 × envelope. Teeth fade out under ~1.5 px. The twig colour fades with the needles. The earlier lens envelope with 3 coarse teeth read as a broad fern leaflet at distance.
- `fp` is rows per device px. With alpha-to-coverage, needles fade to the envelope over **fp 0.35 → 0.75**, that is, from row spacing about 2.9 px down to 1.3 px.
- On the hard-test path (§6.3) the fade runs over **fp 0.25 → 0.55**.
- Result:
  - LOD0 near trees at 2× show individual needles.
  - At 1× they show a combed fringe.
  - B1 and B2 rows show ragged, lumpy sprays.
  - Nothing sparkles while panning.

## 4. Aspen, LOD0

### 4.1 Skeleton (part 0, kind 0; it stays as the burnt skeleton)
- **Trunk:** unchanged (6 sides × 4 segments, S-bend, black base and lenticels).
- **Forks:** unchanged. The same 6-fork table, 4 sides × 2 segments.
- **Twigs: 17**, each 3 sides × 2 segments.

  | Forks | Twigs | Attach at (fraction along the fork) |
  | --- | --- | --- |
  | 0–3 | 3 each | 0.45, 0.75, 1.0 |
  | 4–5 | 2 each | 0.6, 1.0 |
  | Leader | 1 | from the trunk top (0.80) up to 0.90 |

  - **Direction:**
    - Side twigs take the fork's horizontal heading turned **±(35° + 20°·rng)**, alternating sign along the fork, with an elevation of **15° + 10°·rng**.
    - The end twig (at 1.0) continues the fork, turned ±10°.
    - The outer half of each twig **sags 0.15ℓ** below straight, as twigs bend under their leaves.
  - **Length:** ℓ = fork length × (0.5 + 0.2·rng), clamped to **0.045–0.11**.
  - **Radius:** root max(0.0022, 0.5 × the fork radius at the attach point) → ×0.7 at the middle → ×0.4 at the tip.
  - **Anchor:** the attach point.
  - Twigs use the bark path like the forks: white-grey, darkening to char when burnt.
- **Stubs:** unchanged (3).

### 4.2 Leaf clusters: 30 at LOD0

| Clusters | Where | Count |
| --- | --- | --- |
| Twig-end | twig tip + twig direction × 0.4 r_c + (0, 0.15 r_c, 0) | 17 |
| Twig-mid | on the 10 longest side twigs, at 0.55 along, offset 0.6 r_c out and up | 10 |
| Fork-inner | forks 0–2 at 0.5 along, offset (0, 0.8 r_c, 0) | 3 |
| **Total** | | **30** |

- The leader twig's end cluster is the crown top.
- **Radius:** r_c = **0.036 × (0.8 + 0.4·rng)**, so 0.029–0.043.
- **Cards per cluster:** **4 + floor(rng·4)**, so 4–7, mean 5.5. That's about 165 cards and about 740 leaves per crown.
- **Survivors:** the end cluster of fork 0's end twig and the crown-top cluster take `id = ASPEN_SURVIVOR + k` and always get 7 cards. All other clusters take `id = k % 7`.
- **Anchor:** the cluster centre minus (0, 0.6 r_c, 0), as today.
- **Fox band:** cluster centres are clamped to y ≥ **0.54**, so the lowest card vertex is ≥ 0.47 (PM 13 asks for > 0.45).

### 4.3 Leaf cards in a cluster
For card i of n in a cluster with centre c and crown centre C = (0, 0.72, 0):

| Step | Value |
| --- | --- |
| Direction | `dir_i` = the Fibonacci-sphere direction i of n, jittered ±0.25 rad, then `normalize(dir_i + 0.35·crownOut(c) + (0, 0.25, 0))`: biased up and outward |
| Size | s = **0.040 × (0.85 + 0.3·rng)**, square |
| Centre | c + dir · 0.55 r_c |
| Face normal | `n_c = normalize(dir.x, 0.35 + 0.3·dir.y, dir.z)`: leaves stand nearly vertical, as aspen leaves hang on flat petioles, so the side-on camera sees them face-on |
| v axis (root → tip) | `t = normalize(dir + (0, −0.4, 0))` projected onto the card plane: leaves point outward and droop. If the projection is shorter than 0.2, use world −y projected instead |
| u axis | `n_c × v̂` |
| Root edge | centre − v̂ · s/2 |
| rimK | 0.35 + 0.65 · smoothstep(−0.3, 0.8, dot(dir, crownOut(c))): outer leaves lit, inner leaves darker |

### 4.4 Sky through the crown
- **Rendered target:** front view, High, calm. Inside the crown's outline hull, leaf coverage is **50–65%**. There are **at least 3 clear holes**, each ≥ 0.025 H across, through which sky or background shows. At least one fork and four twig segments are visible inside the crown.
- **Unit-test proxy** (PM 10):
  - Rasterise the LOD0 leaf-card quads (full rectangles, pattern ignored) onto the x–y plane, on a **0.02 H grid** over the crown's bounding box.
  - Among cells inside the crown's convex hull, **≥ 12% must be empty**.
  - **≥ 3** of those empty cells must have all 4 neighbours inside the hull.
- **If it's too dense,** drop twig-mid clusters first (10 → 6). Never shrink the leaves.

### 4.5 Triangle arithmetic, LOD0
| Piece | Tris |
| --- | --- |
| Trunk (6 × 4) | 48 |
| Forks 6 × 16 | 96 |
| Twigs 17 × 12 | 204 |
| Stubs 3 × 6 | 18 |
| Leaf cards ≈165 × 2 | ≈330 (worst case 30 × 7 × 2 = 420) |
| **Total** | **≈696** (worst case 786); ceiling 2,000 |

## 5. Leaf pattern: `erLeafSD`

### 5.1 Shape, in words
- **Stem:** a twiglet up the card centre from v 0 to v 0.55, full width **0.028**, in the petiole colour.
- **Leaves:** **3–6** per card, `n = 3 + floor(hash(seed)·4)`. They fill the slots below in order: blade base (u, v), angle from +v (+ = toward +u) and size.

  | Slot | Base u, v | Angle | Size |
  | --- | --- | --- | --- |
  | 1 (terminal) | 0.50, 0.58 | 0° | 1.00 |
  | 2 | 0.46, 0.42 | −55° | 0.92 |
  | 3 | 0.54, 0.46 | +50° | 0.95 |
  | 4 | 0.47, 0.24 | −80° | 0.85 |
  | 5 | 0.53, 0.28 | +75° | 0.88 |
  | 6 | 0.50, 0.40 | −15° | 0.80 (sits behind the terminal leaf) |

  Per leaf, the angle is jittered ±12° and the size ±10%.
- **Petiole:** from each blade base back toward the stem, **0.11** long and **0.010** half-width. Aspen petioles are long and flat, which is why the leaves quake.
- **Blade:** R = **0.15 × size**, centred at 0.95 R along the midrib. Aspen's broad, nearly round blade:
  - **Pointed tip:** `r(θ) = R · (1 + 0.22 · max(cos θ, 0)^12)`, where θ is measured from the tip.
  - **Slightly flattened base:** `× (1 − 0.08 · max(−cos θ, 0)^2)`.
  - **Fine round teeth:** subtract `0.035 R · (0.5 + 0.5 · sin 26θ)`. That gives 13 crenate teeth per side. The teeth fade out near the tip (`× (1 − max(cos θ, 0)^6)`).
- **Leaf size on screen:**
  - LOD0 leaf diameter is 0.3 × 0.040 ≈ 0.012 H, about 4–5 css px on a near tree at 1× and about 9 px at 2×.
  - Teeth show at 2× (they need R ≥ 4 px, fully on at 8 px).
  - The tip point and petiole show at both 1× and 2×.

### 5.2 Pseudo-GLSL
```glsl
const vec4 LS[6] = vec4[6](
  vec4(0.50, 0.58,  0.00, 1.00), vec4(0.46, 0.42, -0.96, 0.92), vec4(0.54, 0.46,  0.87, 0.95),
  vec4(0.47, 0.24, -1.40, 0.85), vec4(0.53, 0.28,  1.31, 0.88), vec4(0.50, 0.40, -0.26, 0.80));
// sd > 0 inside. lf = (leafId, blade sd of the best leaf, |midrib distance|). burnK: per-leaf drop (§10.5).
// toothK: 0..1 tooth strength (footprint and tier, §6.3).
float erLeafSD(vec2 uv, float seed, float burnK, float toothK, out vec3 lf) {
  float n = 3.0 + floor(erHash(vec2(seed * 53.0, 1.0)) * 4.0);
  float sdSP = 0.014 - max(abs(uv.x - 0.5), max(-uv.y, uv.y - 0.55));   // stem
  float best = -1.0, second = -1.0, bi = 0.0, bR = 0.0; vec2 bq = vec2(0.0);
  for (int i = 0; i < 6; i++) {
    if (float(i) >= n) break;
    vec4 s = LS[i];
    float hi = erHash(vec2(seed * 31.0 + float(i), 7.0));
    float thr = 0.05 + 0.80 * fract(hi * 5.17);                    // this leaf's drop threshold
    if (burnK > thr) continue;                                     // dropped, petiole included
    float a = s.z + (hi - 0.5) * 0.42;                             // ±12°
    float R = 0.15 * s.w * (0.9 + 0.2 * fract(hi * 13.1))          // ±10%
            * (1.0 - 0.35 * smoothstep(thr - 0.25, thr, burnK));   // curl before dropping
    vec2 d = vec2(sin(a), cos(a));
    vec2 p = uv - s.xy;
    vec2 q = vec2(dot(p, vec2(d.y, -d.x)), dot(p, d));            // leaf-local, y along the midrib
    sdSP = max(sdSP, 0.010 - length(q - vec2(0.0, clamp(q.y, -0.11, 0.0))));  // petiole
    float c = R - length(q - vec2(0.0, 0.95 * R));                // coarse round blade
    if (c > best) { second = best; best = c; bi = float(i); bq = q; bR = R; }
    else second = max(second, c);
  }
  // Detail on the best (nearest-covering) blade only: tip point, flattened base, teeth. One atan per fragment.
  vec2 cq = bq - vec2(0.0, 0.95 * bR);
  float l = length(cq), ct = cq.y / max(l, 1e-4), th = atan(cq.x, cq.y);
  float rr = bR * (1.0 + 0.22 * pow(max(ct, 0.0), 12.0)) * (1.0 - 0.08 * pow(max(-ct, 0.0), 2.0));
  rr -= toothK * 0.035 * bR * (0.5 + 0.5 * sin(th * 26.0)) * (1.0 - pow(max(ct, 0.0), 6.0));
  float blade = bR > 0.0 ? rr - l : -1.0;
  lf = vec3(floor(seed * 97.0) + bi, blade, abs(bq.x) / max(bR, 1e-4));
  return max(sdSP, max(second, blade));   // other leaves stay coarse circles: at 4–9 px only the nearest leaf's edge is resolvable
}
```
How it works:
- **Union** of the stem, petioles and coarse blades.
- The **nearest blade** (largest coarse sd) gets the detailed outline: tip point, flattened base, teeth.
- Cost is ≤ 6 short iterations plus one `atan` and two `pow`s.
- No textures and no fbm.

### 5.3 Leaf colour
Applied in the crown ramp after the species ramp, per `leafId` hash `hl`:

| Term | Value |
| --- | --- |
| Value jitter | × (0.85 + 0.30·hl) |
| Yellower leaves | 12% of leaves (`fract(hl·3.7) < 0.12`): mix toward **0xb8b44a** by 0.45 |
| Darker leaves | 10% (`fract(hl·5.3) < 0.10`): × 0.85 |
| Midrib | +8% value within `abs(q.x) < 0.06R`, only when the leaf is larger than 6 px (2× near trees) |
| Edge darkening | × mix(0.92, 1.0, smoothstep(0, 0.25R, blade)) |
| Petiole and stem | mix toward **0x5a5a32** by 0.6 |
| Underside (`!gl_FrontFacing`) | mix toward **0xa8b48a** by 0.35. Aspen undersides are pale, so a turning leaf flashes lighter |

- Remove the M4.94 aspen flecks and the erosion `discard` (`ed²·(0.55 + ln) > …`). Leaves now supply the broken texture.

## 6. LOD1, LOD2 and the Low tier
Rows use a fixed LOD per tier (`ART.TIER.lod`): High/Medium [0, 1, 2], Low [1, 2, 2]. On **Low, LOD1 is the gameplay row**, seen as close as LOD0 is on High, but with no MSAA and a hard alpha test.

### 6.1 Conifer LOD1: same whorls (pine 27 branches, fir 28)
> **Art review 2:** each branch is now **one** needle card, ×1.2 length, rolled ±45° (`conifer.lod1`), on top of 10 crown tiers (§6.5, radius 0.9 × spruceR). The U + pendant-T pair below read as fern/palm fronds; the tiers carry the conical layered mass and the single tilted spray serrates its edge. Pine 170 / fir 174 tris. The original spec text follows for reference.

- **U:** a single panel, `along(0, 0, +0.02L)` → `along(1.0, 0, +0.02L)`. L · 0.62L, roll ±12°, rimK 0.15 → 0.9.
- **T (pendant):** `along(0.60, 0, −0.02L)` → `along(1.25, 0, −0.12L)`. ≈0.65L · 0.40L, **rolled 90°** so it hangs as a vertical plane under the branch end. This gives the spray thickness side-on without S cards. rimK 0.6 → 1.0.
- No tube. The core cone shows between sprays.
- Leader tuft as on LOD0. Trunk 6 × 2, core and leader as today.
- **Fullness on Low.** LOD1 has half the branches, so the cards are **×1.25 L in length** (width follows the aspect). Baseline Low shots read as floating slabs; the bigger cards overlap their neighbours and close the crown.

| | Pine | Fir |
| --- | --- | --- |
| Trunk 12 + core 6 + leader 4 + stubs 15 | 37 | 37 |
| Leader tuft | 4 | 4 |
| Branches × 4 | 27 × 4 = 108 | 28 × 4 = 112 |
| **Total** | **149** | **153** (ceiling 600) |

### 6.2 Conifer LOD2: four tiers of half-cards
> **Art review 2:** superseded. LOD2 is trunk + **8 crown tiers** (§6.5, radius 1.12 × spruceR, top tier 0.97, pointed) + the leader tuft: 28 tris. The half-card fronds read as rounded cypress columns; the tiers give the ridge-impostor spire silhouette. The original spec text follows for reference.

- Trunk 6 tris.
- **4 tiers.** Tier heights y_k:
  - pine **[0.12, 0.34, 0.55, 0.74]**
  - fir **[0.09, 0.30, 0.52, 0.72]**
- Each tier has **3 vertical planes** at yaw ψ_k + j·60° (ψ_k = 0.7k rad). Each plane is split at the trunk into **2 half-cards**, so 6 per tier.
- A half-card's root is on the axis at y_{k+1} + 0.04 (top tier: 0.95). Its tip is at radius R_k = spruceR(y_k + 0.02) × 1.1, height y_k. So it's a drooping frond seen edge-to-centre, with v running root → tip along the slope.
- Card width is the needle aspect. Floor at y 0.065.
- Leader tuft (4 tris).
- Total **6 + 48 + 4 = 58 tris**, 26 cards, both species (ceiling 160).
- **Normals:** LOD2 now gets crown normals (§7), replacing today's flat facets.

### 6.3 Aspen LOD1 and LOD2
- **LOD1:**
  - Trunk 16 tris; 3 forks (0–2) × 12 = 36. No twigs.
  - **9 clusters:** the 3 fork tips, 3 fork middles, the crown top, and 2 fillers at today's blob positions 3 and 5.
  - r_c **0.05**, **5 cards** each, card **0.058**. Leaves are about 0.017 H, the same on-screen size as LOD0 in its row.
  - Total **16 + 36 + 90 = 142** (ceiling 600).
  - Survivors: the fork-0 tip cluster and the crown top.
- **LOD2:**
  - Trunk 6 tris.
  - **4 clusters** at today's blob centres, each **2 crossed vertical cards** of size **0.13**, with the root at the bottom.
  - Total **22** (ceiling 160).
  - **Fox band:** every LOD1 and LOD2 cluster centre is clamped to y ≥ **0.54** (`aspen.minY`), and LOD2 cards span the centre −0.06 → +0.07. So the lowest leaf vertex is ≥ 0.47 at every LOD (PM 13).
  - The pattern is the same `erLeafSD`, with leaves about 0.04 H. On screen in B2/B3 that's about 3–4 px, so the leaf grain stays continuous.

### 6.4 Low tier: bolder shapes for the hard test
When `uA2C = 0` (Low, or post off), the card pattern changes as follows:

| Change | Value |
| --- | --- |
| Needle width and twig | × **1.35** (`bold`) |
| Needle fallback | earlier: fp **0.25 → 0.55** |
| Signed-distance dilation | `sd += 0.5·fwidth(sd)` before the test, so thin features don't break into dashes |
| Alpha test | `discard` if coverage < **0.5** |
| Leaf teeth | off (`toothK = 0`) |
| Leaf radius | × **1.15**. A hard edge reads smaller than an AA edge, so a bigger blade keeps the crown full |
| Aspen backlight | off (k 0, §8.4) |
| Flutter | off (`uFlutter 0`, unchanged) |

### 6.5 Crown tiers (card kind 3, art review 2)
- One **camera-facing** trapezoid per tier (vertex billboard about the tree axis, horizontal only; pushed `crown.push` 0.04 toward the camera so the trunk never shows through). Tiers per LOD **[9, 10, 8]** (LOD0 9 for perf, §12: its mass sits behind the sprays), attach heights evenly from y0 to `crown.top` **[0.92, 0.95, 0.97]**; the last tier is pointed.
- Tier half-width at the attach point `topW` 0.18 × R, flaring with exponent `shape` 0.7 to R at the bottom; height = 1.7 × whorl spacing + 0.55 × R, so each tier overlaps the one below (layered whorl edges).
- Radius R = spruceR × `crown.r` **[0.62, 0.9, 1.12]** per LOD (LOD0 is the inner mass behind the sprays; LOD1/2 are the silhouette).
- `erCrownSD`: side sawtooth teeth hanging down and out, sized to `teethPx` [3, 4] px per tooth (3–16 per side), depth 0.4 × half-width; the lower edge rises to the trunk with 5 pendant tips per side, depth 0.1.
- Colour: needle base ramp, value × 0.72 at the axis → 1 at the edge, × 0.55 under the tier above (→ 1 by v 0.45), rimK per LOD **[0.1, 0.6, 0.75]**, tip lift × 0.4, sun rim × 0.25. Always darker than the ridges behind.
- Normal: cone normal from the lateral fraction, up-tilt 0.3. Burn: width × (1 − 0.3 → 0.6) through ignition → collapse. Whorl id 7 (never the gap whorl).

## 7. Normals
- **Conifer card normal:** `N = normalize(mix(faceN, crownOut, wc))`.
  - crownOut is `normalize(x, 0.35, z)` from the trunk axis at the vertex height (today's crown normal).
  - wc = **0.70** at LOD0, **0.80** at LOD1, **0.85** at LOD2.
  - The face share keeps each spray's lit top / shadowed underside; the crown share keeps the cone's overall light.
- **Aspen card normal:** `N = normalize(0.45·clusterOut + 0.35·crownOut + 0.20·faceN)` at LOD0.
  - LOD1: **0.40 / 0.45 / 0.15**.
  - LOD2: **0.20 / 0.70 / 0.10**.
  - crownOut is measured from C = (0, 0.72, 0); clusterOut from the cluster centre.
  - The cluster share makes each cluster a soft ball of light; the crown share keeps the whole crown's light consistent.
- **Tubes and twigs:** their own smooth normals.
- **Back faces:** NORMAL_BEGIN keeps faceDirection = 1, so normals are never flipped. The underside tint uses `gl_FrontFacing` (§8.2/§5.3) and is the only back-face difference.

## 8. Colour and light

### 8.1 Ramps
- Reuse the `ART.TREE` crown ramps (`inner → base` via rimK, then `tip`) and `ART.ASPEN` unchanged.
- All new values are in `ART.TREE_CARDS` (§13).
- Ramp position is the vertex rimK (§2.2, §4.3), multiplied per fragment by the pattern terms below.

### 8.2 Conifer needle colour
| Term | Value |
| --- | --- |
| Per-needle value jitter | × (1 + 0.28·(h − 0.5)): **±14%** |
| Along the needle | × mix(**0.82**, 1.0, tipT): root shade |
| Tip lift | mix toward the species `tip` ramp colour by **0.18·tipT²** (new growth) |
| Twig | **0x2c2418**, mixed in at **0.65** under the twig mask (`n.z > 0`) |
| Underside (`!gl_FrontFacing`) | × **0.78** |
| Envelope fallback | uses h = 0.5, tipT = 0.5: the averages, so the fallback has no value shift |

### 8.3 Value guardrails (calm, High, L\* measured on 2× crops)
| Surface | Lit side | Shade side | Max |
| --- | --- | --- | --- |
| Pine/fir sprays | 30–38 | 18–24 | tips 44 |
| Aspen leaves | 50–60 | 32–40 | backlit 68–75 |
| Gaps inside a conifer (core) | — | ≤ 14 | |

### 8.4 Aspen backlight (translucency)
- **Why a painted sun direction.** `SUN_DIR` is (0.76, 0.5, 0.42). Its +z points toward the camera, so a strict view–sun backlight never fires. We use the **painted sun** direction instead: the visible disc at the upper right, `Lb = normalize(SUN_DIR.x, SUN_DIR.y, −0.35)`.
- Formula:
  ```glsl
  float sb   = smoothstep(-0.1, 0.5, dot(-V, Lb));                 // looking toward the sun
  float side = clamp(dot(normalize(N.xy), normalize(Lb.xy)) * 0.5 + 0.5, 0.0, 1.0);  // sun-side leaves
  float tr   = uAspTrans * uSunK * sb * mix(0.35, 1.0, side) * mix(1.0, 0.45, ndl)
             * bladeMask * (1.0 - uNear) * (1.0 - below) * (1.0 - scorch) * (1.0 - collapse);
  col += min(tr, 0.30) * ART.ASPEN.backlit;   // 0xd8e070, linear add, cap 0.30
  ```
- **uAspTrans** is **0.45 / 0.32 / 0** on High / Medium / Low.
- It fades out in fire (`uNear`) and in every burn stage.
- It **replaces** the old `uAspBack` emissive edge rim. That rim drew a halo around the old blobs and must not draw around leaves.

### 8.5 Rim light on cards (no halos)
- The sky-anchor rim (RIM_BODY) and the conifer sun rim are **multiplied by a pattern mask**:
  - needles: **(0.35 + 0.65·tipT) × (0.85 + 0.3·h)**
  - leaves: `smoothstep(0, 0.2R, blade)`, so it rims the blade face, not its cut edge
- Card **quad edges never get rim**: the rim is driven by the needles or leaves, not by the card's outline.
- **Check:** no rim line follows a straight card edge or a fallback envelope in any 2× shot.

## 9. Motion
| | Aspen leaves | Conifer tips |
| --- | --- | --- |
| Amplitude (world m at card tip, v = 1) | **0.04 × clamp(0.5 + 0.1·|wind|, 0.5, 1.2)** | **0.008** |
| Weight along card | ∝ vCard.y (root fixed) | ∝ vCard.y² |
| Frequency | **3.2 Hz × (0.75 + 0.5·seed)** | **1.4 Hz × (0.85 + 0.3·seed)** |
| Phase | seed·2π + aT1.z (tree phase) | seed·2π + aT1.z |
| Direction | along the card normal + 0.35 world up | along the card normal |
| Cards | all leaf cards (part 1, kind 2) | U and T cards only |
| Local units | amplitude / Hs (tree scale) | amplitude / Hs |

- Maximum card rotation is about 12° for aspen, so cards never turn edge-on and the pale underside never strobes.
- Flutter adds to the existing sway (`fall = h^1.8 …`) after sway.
- Both run in `patchVertex`, so the depth material moves with them.
- **Gates:**
  - Flutter × `uFlutter`: 1 on High/Medium, **0 on Low** (as today).
  - **Reduced motion** sets `uFlutter = 0` and freezes sway, as today. Leaves stay still and posed (seed phase only).
  - A tier switch changes only the uniforms. LOD geometry swaps on the next build, with no pop beyond the existing tier rebuild.

## 10. Burn stages
Cards keep their whorl or cluster `id`, `anchor` and `part`, so every existing stage still drives them. The order and timing (`vT0`) of the stages are unchanged.

| Stage | Conifer cards | Aspen cards |
| --- | --- | --- |
| **10.1 Scorch wipe** (`hh` rising) | The ramp goes to scorch colour as today, per fragment: needle tips **brown first**, because the scorch wipe uses `hh − 0.08·tipT`. Twig and tube colours go to char. No shape change. | Leaves brown as today's scorch, **plus per-leaf drop** starting (§10.5, burnK = scorch × 0.5). Yellower leaves go first: their threshold is ×0.8. |
| **10.2 Ignition wipe** (`below`) | Needles shrink to their bases, `L × (1 − 0.6·below·burn)` (§3.3), so a burning spray becomes a **ragged comb of short char needles** on a glowing twig. The ember **glow pockets** (vBark noise) are multiplied by **(0.55 + 0.45·(1 − tipT))**: needle bases and twigs glow, tips go black. The glow uses card coverage, so it never fills the empty space of a card. | Leaves drop with burnK = max(scorch × 0.5, below); everything is gone by burnK 0.85. Glow pockets land on twigs and remaining leaf bases only (bladeMask × (1 − 0.6·lf.y/R)). |
| **10.3 Collapse** (`collapse` 0 → 1) | Unchanged slump toward `aAnchor`; cards fold with their whorl. Needles shrink, `L × (1 − 0.7·collapse)`. Coverage under 0.02 is discarded, so collapsed sprays leave **no ghost rectangles**. | Clusters slump to their anchors. Remaining leaves are gone by collapse 0.5. |
| **10.4 Charred / stubs** | Stub geometry and cracks unchanged. Tubes take char and read as **bare burnt twigs** on the stubbed trunk. Needle cards are fully discarded: at collapse 1 the needles are down to 0.3 L, and above collapse 0.95 the card coverage is forced to 0, twig band included. The tubes carry the twig read. | **Bare skeleton**: trunk, forks and twigs in char. No leaves, no blobs. |
| **10.5 Aspen survivors** (`aPart.w ≥ 9.5`) | — | Keep **60%** of leaves (leaves with thr ≥ 0.37 survive), blade R × **0.7** (shrivelled), colour `uAspBurnt × (0.8 + 0.4·hl)` (no green, no backlight). They don't collapse (as today). |

- **Per-leaf drop threshold:** thr = 0.05 + 0.80·hash. Each leaf **browns** over burnK ∈ [thr − 0.25, thr]: mixing toward `uAspBurnt`, with R shrinking by up to 35% (curl). Then it's gone. A crown therefore loses leaves **one at a time, starting at the edges with the low-hash leaves**. There's no wipe line and no erosion noise.
- **Rule:** in any burn stage, no card may show a straight edge or a rectangle of glow. Coverage first, then colour.

## 11. Edges and shadows by tier

| | High | Medium | Low (and post off) |
| --- | --- | --- | --- |
| MSAA | 4× | 2× | 0 |
| Card edge | **alpha-to-coverage**, alpha = coverage | alpha-to-coverage | **hard test at 0.5**, sd dilated by 0.5·fwidth, bold patterns (§6.4) |
| Early discard | coverage < 0.02 | < 0.02 | < 0.5 |
| Leaf teeth | on (4–8 px fade) | on | off |
| Backlight k | 0.45 | 0.32 | 0 |
| Flutter | on | on | off |
| Tree shadows | LOD0 cards cast (shadow map); depth pass alpha-tested at 0.5 | blob shadows (unchanged) | actor shadows only (unchanged) |
| Contact shadows | unchanged | unchanged | unchanged |

- **Depth material:**
  - Uses the same `erNeedleSD` / `erLeafSD`, but with fixed footprint terms (bold 1.0, fb (0.35, 0.75), toothK 0).
  - For aspen, burnK = max(vT0.y, vT0.z). It skips the ignition noise, so a leaf's shadow can disappear one frame before or after the leaf. That's acceptable.
- **Shadow look:** dappled needle shadows on the ground and the next tree, not slabs.
- **Coverage order (all tiers):** compute the pattern sd, then coverage, then discard, and only then the ramp, light and burn colour. That keeps overdraw cost down where cards are mostly empty.

## 12. Performance
- **Overdraw targets:**
  - Conifer sprays ≤ 3 cards deep (§2.2).
  - About 45% of a conifer card's area is empty (envelope and needle gaps) and discards early.
  - Aspen card area is about 40% blade.
- **Guardrail:** p95 ≤ baseline +15% per tier and mood (`screens/before-perf.txt`):

  | Tier | Calm baseline | Calm limit | Fire baseline | Fire limit |
  | --- | --- | --- | --- | --- |
  | High 1× | 24.5 | 28.2 | 27.2 | 31.3 |
  | High 2× | 33.1 | 38.1 | 37.6 | 43.2 |
  | Medium | 25.0 | 28.8 | 22.8 | 26.2 |
  | Low mobile | 11.5 | 13.2 | 12.0 | 13.8 |

  Draw calls stay at High 54, Medium 47, Low 24, since card geometry merges into the existing per-species meshes.
- **Cut order if over budget.** Apply one step, then re-measure:
  1. Conifer LOD0 S± cards only on whorls with t ≤ 0.5 (saves about 140 cards per tree).
  2. Aspen cards per cluster: 4–7 → **3–5**.
  3. Aspen twig-mid clusters: 10 → **5**.
  4. Low needle fallback earlier: fp **0.2 → 0.45**.

  Record any cut in `decisions.md`, with before/after p95.
- **Don't cut:** leaf size, needle angle or count, or the fox-band floor.

## 13. New config: `ART.TREE_CARDS`
Place this after `ART.ASPEN` in `src/config.ts`. Shaders bake the scalars as consts, as `ART.TREE` values are baked today. Tier values become uniforms.

```ts
/** M4.95 tree cards: needle sprays and leaf clusters (design-spec §1–§11). */
TREE_CARDS: {
  needle: {
    aspect: 0.62,             // card width ÷ length (fixed; the shader assumes it)
    rows: 11,                 // needle rows per side per card length
    angle: 48,                // degrees forward from the twig
    w: [0.060, 0.016],        // needle full width base → tip (card lengths)
    lenJit: 0.25,             // ±length jitter: the ragged edge
    drop: [0.08, 0.45],       // fraction of needles cut short, and to what length
    thin: [0.7, 1.0, 0.4],    // tip thinning: v range, max fraction dropped
    env: [0.55, 0.25, 0.55, 0.85], // envelope: root width, full-width from v, taper from v, taper depth
    twigW: [0.045, 0.014],    // twig full width root → tip
    valJit: 0.14,             // ±value per needle
    rootShade: 0.82,          // value at a needle's base (× toward 1 at its tip)
    tipLift: 0.18,            // × tipT² toward the species tip ramp
    twig: 0x2c2418, twigK: 0.65,
    under: 0.78,              // back-face value
    fallback: { a2c: [0.35, 0.75], hard: [0.25, 0.55] }, // rows/px where needles fade to envelope
    fallbackEnv: [0.95, 0.8], fallbackTeeth: { px: [3, 4], n: [4, 22], amp: 0.5 }, // §3.4 wedge (art review 2)
    bold: 1.35,               // needle/twig width × on the hard-test path
    burnShrink: [0.6, 0.7],   // needle length loss: ignition, collapse
    glowBase: 0.55,           // glow × (glowBase + (1 − glowBase)·(1 − tipT))
  },
  leaf: {
    count: [3, 6],
    R: 0.15,                  // blade radius × slot size (card units)
    tip: [0.22, 12],          // pointed tip: amount, sharpness
    base: 0.08,               // flattened base
    teeth: [26, 0.035],       // sin frequency (13 teeth a side), depth × R
    teethPx: [4, 8],          // leaf radius in px where teeth fade in
    petiole: [0.010, 0.11],   // half-width, length
    stem: [0.014, 0.55],      // half-width, top v
    jitA: 12, jitS: 0.10,     // ±degrees, ±size
    valJit: [0.85, 0.30],     // × (a + b·hash)
    yellow: [0.12, 0xb8b44a, 0.45], // fraction, colour, mix
    dark: [0.10, 0.85],       // fraction, value
    petioleCol: 0x5a5a32, petioleK: 0.6,
    under: 0xa8b48a, underK: 0.35,
    hardR: 1.15,              // blade × on the hard-test path
  },
  conifer: {
    floorY: 0.065,            // soft floor for every card vertex (fox band)
    shortT: 0.75,             // crown fraction above which sprays are short
    tubeR: [0.008, 0.005, 0.0025],
    u: { lift: 0.03, roll: [8, 10] },               // LOD0 upper card: lift × L, roll deg base + rng
    s: { root: [0.15, 0.10, -0.02], tip: [0.80, 0.40, -0.10], w: 0.45, roll: 40, maxT: 0.5 }, // cut 1 applied (art review 2)
    t: { from: 0.70, to: 1.15, drop: -0.10, roll: 15 },
    lod1: { scale: 1.2, roll: 45 },                 // art review 2: one tilted spray per branch
    upper: { t: 0.6, m: 5, extra: [0.74, 0.78, 0.82, 0.855, 0.885, 0.915], len: [1.0, 0.5], tierR: 0.6 },
    tuft: [0.91, 1.0], tuftW: 0.55,                // 3 crossed cards; no leader cone
    crown: { r: [0.62, 0.9, 1.12], topW: 0.18, shape: 0.7, drop: [1.7, 0.55], tiers: [9, 10, 8],
      top: [0.92, 0.95, 0.97], rimK: [0.1, 0.6, 0.75], teethPx: [3, 4], teeth: [3, 16], amp: 0.4,
      fringe: [0.1, 5], shade: [0.55, 0.45], inner: 0.72, rim: 0.25, normalUp: 0.3,
      burnShrink: [0.3, 0.6], push: 0.04, id: 7 }, // §6.5
  },
  aspen: {
    twigs: { len: [0.5, 0.2, 0.045, 0.11], yaw: [35, 20], elev: [15, 10], sag: 0.15, r: [0.0022, 0.5] },
    lod0: { clusters: 30, rc: [0.036, 0.8, 0.4], cards: [4, 7], size: [0.040, 0.85, 0.3], push: 0.55 },
    lod1: { clusters: 9, rc: 0.05, cards: 5, size: 0.058 },
    lod2: { clusters: 4, cards: 2, size: 0.13 },
    minY: 0.54,               // cluster centre floor (cards stay ≥ 0.47)
    centre: 0.72,             // crown centre y for crownOut
  },
  normal: {                   // [crown, face] conifer; [cluster, crown, face] aspen; per LOD
    conifer: [[0.70, 0.30], [0.80, 0.20], [0.85, 0.15]],
    aspen: [[0.45, 0.35, 0.20], [0.40, 0.45, 0.15], [0.20, 0.70, 0.10]],
  },
  backlight: { k: [0.45, 0.32, 0], backZ: -0.35, cap: 0.30 }, // colour = ART.ASPEN.backlit; k per tier H/M/L
  flutter: {
    aspen: { amp: 0.04, hz: 3.2, hzJit: 0.25, up: 0.35, wind: [0.5, 0.1, 1.2] },
    conifer: { amp: 0.008, hz: 1.4, hzJit: 0.15 },
  },
  burn: { leafDrop: [0.05, 0.80], brown: 0.25, curl: 0.35, survKeep: 0.6, survShrink: 0.7, scorchK: 0.5 },
  coverage: { discard: 0.02, hard: 0.5, dilate: 0.5, shadow: 0.5 },
  rimMask: [0.35, 0.65],      // card rim × (a + b·tipT)
},
```

## 14. Changes from the architecture
| # | Architecture | This spec | Why |
| --- | --- | --- | --- |
| 1 | One upper card per branch | **Two-panel U card** (one seed, bends at d 0.5) | Follows the droop curve. A flat card over a curved branch floats off the axis at the tip. |
| 2 | Side cards hinged on the axis | **Offset drooping side shoots** (S±, own twig) | The needle pattern draws a twig at u 0.5, so a hinged card would show a second twig on top of the axis. Offset shoots also give spray thickness side-on. |
| 3 | Same spray on every whorl | **Short spray** above t 0.75 (tube + U + T) | Top branches are too short for 4 cards: sub-pixel clutter and wasted overdraw. |
| 4 | LOD1 = U + T | T card is a **vertical pendant** (rolled 90°), ×1.25 card length | LOD1 is Low's gameplay row. Without S cards the spray would be a line side-on, and the baseline Low crown is too sparse. |
| 5 | LOD2 crossed cards per tier | **6 half-cards per tier** (3 planes split at the axis), and **LOD2 gets crown normals** | Half-cards droop from the axis like fronds. A full crossed card would read as an X-shaped flat. Crown normals make the far rows light like the near ones. |
| 6 | — | **Leader tuft** (2 crossed cards) at every LOD | The spire tip is the most visible silhouette point. A smooth cone tip there reads as plastic. |
| 8 | — | **Crown tiers** (card kind 3, camera-facing) at every conifer LOD; no core or leader cone (art review 2) | Fixed cards at distance read as fronds (LOD1) or cypress columns (LOD2). A billboarded serrated tier stack gives the ridge-spire silhouette from every view. |
| 7 | Card aspect free | **Fixed aspect** (needle 0.62, leaf 1) | `aCard` has no aspect slot. A fixed aspect keeps the pattern undistorted at no attribute cost. |
| 8 | `max(0.004, y)` clamp | **Soft floor at 0.065** | PM 38 needs every conifer card vertex above 0.06. A hard clamp would flatten the fir skirt into a shelf. |
| 9 | Backlight by view–sun | **Painted-sun direction** `Lb = (SUN.x, SUN.y, −0.35)` | `SUN_DIR.z > 0` points at the camera, so the strict term never fires. Lb matches the sun disc in the sky. |
| 10 | `erNeedleSD(uv, seed)`, `erLeafSD(uv, seed, out leafId)` | **Extended signatures**: needle `(bold, fb, out vec3 n)`; leaf `(burnK, toothK, out vec3 lf)` | Colour needs tipT, needle hash and twig mask. Leaf burn-out has to happen inside the pattern, per leaf. |
| 11 | Depth pass = colour pass test | Depth pass uses **fixed footprint terms** and a simplified leaf drop (no ignition noise) | Cheaper. A one-frame mismatch between a leaf and its shadow isn't visible. |
| 12 | — | **Branch tube coloured via rimK 0–0.15** (inner ramp), no new attribute | Gives a dark twig for free and keeps the vertex layout. |

## 15. Art-direction gate (review checklist)
Shots:
- **High / Medium / Low** × **1×, 2× and m390 phone** × **calm (35 m) and fire (60 m)**.
- Use the PM seeds **1, 5 and 7**, plus the baseline seeds **3 and 6** for before/after pairs. The baseline set (`screens/before-*`) used seeds 3 and 6 only; capture both so pairs exist.
- Judge geometry on Medium or calm frames. Heat shimmer bends trees on High near fire.

1. **Not cardboard.** In 2× High calm crops, no pine or fir shows a straight card edge, a rectangle corner or a flat slab. Every spray outline is a needle fringe.
2. **Needles at 2×.** Near LOD0 sprays show individual tapered needles angled toward the tip, with a darker twig line at their centre. At 1× they read as a combed fringe. B1/B2 show ragged lumps. No row sparkles or crawls when panning (scrub 2 s of video).
3. **Layered whorls.** Pine reads as a narrow spire and fir as a broad skirt. Each has dark air between whorls near the trunk (≥ 45% gap) and drooping, overlapping fronds at the outside. A tip card droops below each spray's root.
4. **Leader.** The top of every conifer ends in a needled tuft, not a smooth cone point.
5. **Aspen leaves.** The near aspen crown is many small, round, pointed-tip leaves on visible pale twigs, 3–6 per spray. Teeth are visible at 2× High/Medium. There are no balls, blobs or erosion speckle.
6. **Sky through the aspen.** At least 3 clear holes show sky or background inside the crown outline, with forks and twigs visible inside. Leaf coverage looks like about half to two-thirds of the crown.
7. **Leaf colour.** Leaves vary in value, with a scattering of yellower and darker leaves. Undersides read paler when a leaf turns. No leaf is flat lime.
8. **Backlight.** On High and Medium calm, aspen leaves on the sun side (upper right) glow warm yellow-green, stronger on High. There's no halo or outline around the crown. It's off on Low and fades out in fire.
9. **No rim halos.** No rim light follows a straight card edge or envelope on any tier. Conifer rims sit on needle tips.
10. **Values.** Conifer and aspen values are in the §8.3 ranges. Conifers stay darker than aspens; the trees read against the sky at every tier.
11. **Low tier.** The LOD1 gameplay row on Low reads as full, bold sprays and solid leaf clusters with crisp edges. No dashed needles, no floating slabs, no bare poles. The phone shot is still readable.
12. **Row continuity.** LOD0 → LOD1 → LOD2 rows read as the same species and design, with leaf and needle grain about the same size on screen. No far row is cones or octahedra.
13. **Fox band.** No conifer card goes below h 0.06 and no aspen leaf below 0.45. The fox stays fully readable against trunks only. Contact shadows match the baseline.
14. **Burn: scorch and ignition.** Needle tips brown first. Burning sprays become short char combs with glowing bases and twigs. Aspen leaves brown and drop one by one from the edges. No glow rectangles and no wipe line across a card.
15. **Burn: collapse and charred.** Collapsed crowns leave no ghost cards. Burnt conifers are stubs plus char twigs. Burnt aspen is a bare skeleton of trunk, forks and twigs. Survivor clusters are shrivelled, about 60% of their leaves, and not green.
16. **Motion and performance.** Aspen leaves flutter (small, quick, never flipping) and conifer tips sway gently. Everything is frozen with reduced motion and still on Low. p95 is within +15% of baseline for every tier and mood (§12), with any cuts recorded in `decisions.md`. Shadows on High are dappled, not rectangles.
