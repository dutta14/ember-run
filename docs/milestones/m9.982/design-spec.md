# M9.982 design spec: the rock, authored

[← M9.982](README.md) · Art director's spec (designer role, AGENTS.md: the asset lane is "reviewed by the art director"). It is the brief the asset agent builds the two rock kits against (`refuge-rock-pile`, `refuge-rock-knoll`, [architecture](architecture.md) §3–5b), and the yardstick the art director and the owner judge the previews by. It sets **form, proportion, surface, value and light**. It does not change the sim, the mouth, the slots, the crawl, the apron or the dressing (M9.98 [design-spec](../m9.98/design-spec.md) §2.3–§9 still hold), and it names no gameplay value.

**Measured before writing.** I read AGENTS.md (asset agent, scripted Blender), this milestone's README, architecture and decisions, M9.98's design spec, asset contract §3, §10–12, D13, D20 and D21, and the look tables (`src/config/look/three/refuges.ts`, `terrain.ts`, `look/ground.ts`, `biomes/pine/presentation.ts`). I viewed the owner's targets `A-boulder-pile.png` and `D-cave-hillside.png` (1672 × 941) and the M9.98 comparisons in `scripts/out/m998/close/form/` (`compare-pile-calm-high-1x`, `compare-knoll-calm-high-1x`, `compare-pile-fire-high-1x`, `compare-knoll-fire-high-1x`, `compare-knoll-calm-low-1x-phone`). Every ratio below was measured in pixels on the mockups; every on-screen colour was sampled from them (region percentiles, 10th / 50th / 90th by luminance). Local only, nothing committed.

**Reference rocks** (from `scripts/m998-shots.mjs`): **P1** = seed 7, rock 0 (pile); **R1** = seed 6, rock 0 (knoll: x 730–755, mouth 738–742, so 8 m of rock left of the mouth and 13 m right, mass height 6.16 m before the lift, depth 10.3 m). **R2** and **R3** are picked by the engineer at WP-3 (below, §6.1) and recorded in the README.

---

## 0. The owner's verdict on M9.98, and what it means

| Owner said | What the frame showed | What this spec requires instead |
| --- | --- | --- |
| *"this triangle style looks awful"* | Flat-shaded facets, then (after decision 67) smooth putty eggs with no surface | A **textured** surface (base colour + normal map) on smooth-normal meshes: broad planes and soft edges in the geometry, chips, cracks and grain in the maps. No triangle is ever visible as a flat-shaded facet (§3.7, §7) |
| *"actual vs expected"* (pile) | A **low row of similar boulders** with a snowman-centred top egg; followers **lit as on a stage** in a round black hole | A stepped, asymmetric pile: a big top boulder **wider than tall**, offset from the gap and leaning on a taller right-hand boulder; trails that **cluster and shrink**, not a bead row; a gap whose back is closed and dark so followers fade (§1.1, §3.5) |
| *"actual vs expected"* (knoll) | A **boxy doorway with a plinth**, **checkerboard moss**, **bead-row boulders** up the slope, **blob shrubs** | A cave whose mouth is framed by a **ring of big jointed blocks** under a heavy rock head, **turf that drapes** over them with a ragged fringe, rocks clustered at the **base** (one or two break the crown), moss and turf as **soft patches**, an **irregular, asymmetric** opening flush with the trail (§1.2, §3.3–3.4). Shrubs are code dressing (decision 65's plants); the kit models none |
| Scale (M9.98 decision 66) | Actors drawn at ×1.9–2.2 (up to ×2.75 in wide framing on the phone) dwarf a 4–6 m rock | The rock stays **≥ 3.6 drawn fox heights (pile) and ≥ 4.1 (knoll)** at the widest framing, capped at 9 m (§1.0) |

**Keep from M9.98** (signed off, not up for redesign): the dark interior that the opening is the darkest value on the rock; the mouth **at trail level**, flush, no sill, no plinth, no slab (the worn patch is code); the scale lift with the actor scale; the irregular, roughly pointed opening (decision 68); the stone being the **same geology** as the ground props (`C_TOP` 0x9a968c family); moss on tops only; the apron, veils, shimmer, rings and slots untouched.

---

## 1. Targets per formation

### 1.0 Scale and the authoring frame (both formations)

- 1 unit = 1 m, +Y up, the model faces +Z (contract §3). The **face line** is the plane through the two mouth sockets; the game puts it at `FACE_Z` (−1.7).
- Drawn fox height = `FOX_M` 0.79 × actor scale: **1.50 m** at ×1.9 (desktop), **1.74 m** at ×2.2 (short viewports); × `WIDE_MAX` 1.25 in wide framing → **1.88 m / 2.17 m**.
- Required tops (decision 66): pile ≥ 3.6 × 1.88 = **6.75 m** (desktop wide) and ≥ 7.8 m (phone wide); knoll ≥ 4.1 × 1.88 = **7.7 m** and ≥ 8.9 m; never above **`TOP_M` 9 m**, plants included.
- **Author at these sizes** (scale 1.0), so the assembler's y-scale stays inside its ±20 % band: **pile core top 8.0 m** (covers 6.8–9.0 m at y 0.85–1.12); **knoll crown 8.4 m** (7.7–9.0 at 0.92–1.07). Every proportion below is given as a share of that authored height **H**.
- The **mouth is fixed** at 4 m (sockets 4.0 ± 0.1 m apart, y 0 ± 0.05). Because H is capped at 9 m, the gap reads a little wider against the rock than in the mockups (mockup pile: floor gap 0.44 H; ours ≈ 0.55 H). Accept that; compensate by making the gap **narrow fast** above knee height (§1.1) so it never reads as a doorway.
- **The authored opening encloses the code's opening** (`rockShelter.ts`: floor width 4 m + `GAP_PAD` 0.15 each side, + `PILE_GAP_WIDEN` 0.25 each side on the pile; `GAP_MID` ≈ 0.6 of that width at half height) with **≥ 0.10 m** margin all round, and exceeds it by **≤ 0.40 m** per side at the floor. Larger, and the sheltered animals look lost in a hall; smaller, and rock hides heads the slots promise to show (M9.98 decision 74).
- **Forward limits** (M9.98 §2.2): below 1.5 m height nothing stands more than **0.3 m** in front of the face line; above it, nothing more than **`LIP_OUT` 0.65 m**. Applies to every piece, wings included.
- **The views to come:** D14 / M15.7 will swing the camera up to 35° today and 55–60° later. Every piece must be **finished all round** (no open backs, no missing undersides at ground contact); backs may carry lower texel density (§4).

### 1.1 A — the boulder pile (`A-boulder-pile.png`)

**Read in one glance:** *three huge granite boulders fell together; the biggest sits on the other two, and the dark wedge under it is the shelter.* Then the pile trails off in smaller stones, longer on one side.

**Silhouette (H = 8.0 m; span shares from the mockup's 1365 px span, left → right):**

| Span share | 0 | 0.09 | 0.25 | 0.41 (summit) | 0.55 | 0.63 | 0.75 | 0.86 | 0.97 | 1.0 |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Height / H | 0.05 | 0.22 | 0.47 | **1.00** | 0.82 | 0.63 | 0.48 | 0.36 | 0.14 | 0.05 |

- **The summit sits left of the span's centre (0.38–0.45)**, the right shoulder steps down in two clear stages (right lower boulder, then the trail), and the left side drops faster. Never a symmetric dome, never a flat ridge: the top edge has **3–4 distinct bumps**, each a separate boulder.
- The silhouette edge is made of **convex arcs** (one per boulder) meeting in **notches** where boulders touch; notch depth 0.04–0.10 H. A run of equal arcs is a bead row and fails.

**Massing (the core's three heroes):**

| Boulder | Width | Visible height | Top at | Notes |
| --- | --- | --- | --- | --- |
| **T**, the top | **1.00–1.10 H** (8–8.8 m) | 0.70–0.78 H | 1.00 H | **Wider than tall, 1.3–1.45 : 1**. Its centre sits **0.25–0.40 gap-widths toward the smaller lower boulder** (in the mockup, left of the gap). It rests on L and **leans into R's upper shoulder**, overlapping R by 0.10–0.15 H in x and sitting 0.5–1.5 m behind R's front in z, so R reads in front. Its underside forms the gap's sloping roof |
| **R**, the taller lower | 0.90–1.00 H | **0.62–0.68 H** | 0.63–0.68 H | The second summit. Steep flank toward the gap: **the gap's near-vertical side** |
| **L**, the smaller lower | 0.75–0.85 H | **0.40–0.47 H** | 0.43–0.47 H | Lower and rounder; its shoulder sits under T |
| Ratios | T : R : L widths ≈ **1.15 : 1 : 0.85**; heights T-top : R-top : L-top ≈ **1 : 0.65 : 0.45** | | | The three must differ in **size, shape and value** (§3.1) so they never merge |

- **Hero shapes:** sub-rounded granite ("woolsack"), **3–6 broad flattened planes per boulder** (0.15–0.35 H across) meeting at softened edges (radius 0.3–0.8 m), as in the mockup. Plus 1–3 long cracks (0.5–2 m) and chips (5–20 cm) in the maps. Aspect ratios between 1.1 : 1 and 1.6 : 1 so the assembler's ±20 % y/z scaling never makes eggs or slabs.
- **Contacts:** every boulder **beds into the ground** 0.10–0.20 H (flattened underside, not a sphere touching a plane), and every boulder-on-boulder contact is a **visible interpenetration with a dark contact crease** (§3.5), never a floating touch.

**The gap (the shelter):**
- **Shape:** a **roughly triangular, asymmetric wedge**: the floor at trail level spanning the code's opening; **one side near vertical** (R's flank, leaning in ≤ 15°), **the other a slope** (T's underside running down onto L at 35–55° from horizontal). The apex sits **off centre**, 0.15–0.35 of the half-width toward R. No arch, no round hole, no rectangle.
- **Height:** apex at **2.5–2.7 m** at scale 1 (`PILE_GAP_FOX` 1.55 × the calm fox: 2.3 m at ×1.9, 2.7 m at ×2.2); the mockup's gap is 0.32 H.
- **Width at half the apex height:** 0.55–0.65 of the floor width (matches `GAP_MID` 0.6 + `PILE_GAP_MID_ADD`).
- **Depth:** the cavity runs **3.2–3.6 m** behind the face line (`CRACK_DEPTH` 3.2) and **is closed at the back**: T, R and L meet or a buried back boulder fills it. **From the game camera and from ±35° yaw no sky, tree or ground behind the pile may show through the gap.** This is what makes the pile's followers as dark as the knoll's (R2 row 23).
- **Floor:** flat at y 0 to 1.2 m depth, then the render-only steps the slots use: **+0.25 m by 1.3 m** (`LEDGE_B`), **+0.5 m by 2.0 m** (`LEDGE_C`), soft ramps (0.12 m), not stairs. A **side ledge** on each side at **+0.6 m**, 0.45 m wide, ~1.0 m deep, 0.5 m in from the mouth's end (owlets). Floor material is grus and soil, never a stone slab.

**Trails (wings):** 2–4 boulder clusters per side, **shrinking outward**, staggered in depth (front stones 0.3–1.0 m forward of back stones, within the forward limits), and **overlapping in the camera's view**: from the camera at least one stone in each cluster partly hides another. In the mockup the right trail is **longer and taller** (3 stones to 0.36 H) than the left (2 stones to 0.22 H); the assembler's seeded order produces that asymmetry from the pieces in §2.

**Keep from M9.98:** the dark gap at trail level; the shrinking trails; the scale. **What M9.98 missed (fix):** the surface (no texture, no cracks or planes); T **centred** over the gap like a snowman and **taller than wide**; R and L too similar; trails a **single row** of equal eggs in one depth plane; a round hole open at the back; moss as **uniform olive caps**; followers lit in a stage-like box.

### 1.2 D — the cave in a grassy knoll (`D-cave-hillside.png`)

**Read in one glance:** *a grassy hill with a cave in its rocky face.* The rock is the hill's exposed skeleton at the front and its base; the turf is its skin on top. Never "a doorway set into a mound".

**Silhouette (H = 8.4 m; from the mockup's 1465 px span):**

| Span share | 0 | 0.08 | 0.17 | 0.28 | 0.40 | 0.52 (crown high) | 0.65 | 0.75 | 0.84 | 0.94 | 1.0 |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Height / H | 0.06 | 0.25 | 0.40 | 0.55 | 0.88 | **1.00** | 0.90 | 0.65 | 0.40 | 0.20 | 0.05 |

- **A broad crown**, almost a plateau **1.3–1.5 H wide** (10.9–12.6 m), its high point **0–0.4 H to the right of the mouth's centre** (the side that has the longer shoulder). The crown's top line undulates by 0.03–0.06 H, broken by **1–2 rocks** poking through it (0.08–0.15 H tall), not a row of them.
- **The two sides differ:** the short side drops **steeply** to a **terrace at 0.38–0.42 H**, then boulders to the ground; the long side runs a **gentle slope (20–30°)** with one shelf of boulders at 0.3–0.4 H. Never a symmetric dome; never a smooth "putting-green" mound with a uniform curve (M9.98's knoll).

**Massing:**

| Part | Size | Notes |
| --- | --- | --- |
| **Rock frame** around the mouth | **1.35–1.55 H wide** (11.3–13 m), **0.80–0.90 H tall** | A ring of **5–8 big angular-but-rounded blocks** (each 0.25–0.6 H): two to three on each side as jambs, stacked and leaning inward, and the **rock head** above. Blocks are jointed rock: broad planes 1–3 m across, joints between them dark and 2–6 cm wide |
| **Rock head** over the mouth | **0.22–0.30 H thick** (1.9–2.5 m) between the opening's apex and the turf | Two masses (M9.98's "one set back and high, one lower and forward"), the forward one projecting ≤ 0.65 m past the face line. Heavy: it must read as tons over the animals' heads |
| **Turf cap** | **0.10–0.15 H thick** over the head; drapes **0.3–0.8 m** down the rock's upper faces with a ragged fringe | §3.4 |
| **Base boulders** | Clusters at both feet, **0.10–0.40 H** tall, smaller outward, some half buried | On the caps and shoulders (§2.2). Up the slope: at most 1–2 half-buried rocks per shoulder, **never a row** |

**The opening:**
- **Height: 0.50–0.58 H** (4.2–4.9 m; code `KNOLL_GAP_K` 0.52 of the peak; mockup 0.55 H). **Floor width : height ≈ 1.0–1.2 : 1** at scale 1.
- **Shape:** irregular and **asymmetric**. The floor spans the code's opening (no step, no threshold slab). **One jamb is a big block leaning in from ~20 % of the height** (its face 10–25° off vertical); **the other is near vertical for its lower 40 %**, then steps in at a block joint. The roof is the **underside of the rock head: 2–3 straight-ish planes** meeting at blunt angles, so the top reads **flattened-pointed**, apex **0.10–0.30 of the half-width off centre**. It is **not** a semicircle, not a pointed Gothic arch, not a rectangle, and the two sides are **never mirror images**: overlay the outline flipped on itself and at least 25 % of the outline's length must differ by more than 0.3 m.
- **Width at half height:** 0.70–0.85 of the floor width (wider than the pile's wedge; the mockup's knoll opening is fuller).
- **Interior:** visible **receding rock faces** for the first 0.6–1.2 m (the mockup shows the walls catching dim light just inside), then black. Depth 3.2–4.0 m, **closed back**, floor and ledges as the pile's (§1.1). The walls taper ≤ `TUNNEL_TAPER` 0.3 toward the back.
- **The face around the mouth** stands back from the jamb fronts by 0.15–0.4 m (the jambs come forward, M9.98 §2.3), so the opening has a reveal and casts no "frame".

**Keep from M9.98:** the dark interior, the mouth flush at trail level, the scale, the turf pulled toward the meadow (decision 71), no saplings, no conifers modelled. **What M9.98 missed (fix):** the **boxy doorway** (straight jambs, clean rectangular top, a worn patch reading as a plinth because the opening had no reveal); **checkerboard turf** (per-triangle colour); rock as **grey blobs pasted on** a dome instead of the hill's own skeleton; **bead-row boulders** up the slope; no drape (the turf ended in a hard line on the rock); a symmetric dome.

---

## 2. Kit pieces

Every piece of a formation shares **one material, one base-colour atlas and one normal atlas** (architecture §3). **Authoring convention:** wing pieces are authored **for the right-hand side** (their *inner* end, which meets the core or the previous wing, at −x; their *outer* end, toward the span's end, at +x); the assembler mirrors them for the left side. Cores are authored once, as in the mockups (pile: smaller lower boulder L at −x; knoll: short steep side at −x, long side at +x).

### 2.1 Pile kit (`refuge-rock-pile`)

| Piece | Size at scale 1 (x × y × z) | Content | Reads alone as | Joins |
| --- | --- | --- | --- | --- |
| `core` | **15–17 m** × 8.0 m × 7–9 m; **5.5–6.0 m** of rock from the left socket to the left end, **6.0–6.5 m** from the right socket to the right end | T, R, L, the closed gap, the interior floor and ledges, 1–2 small stones tucked at each foot | The whole pile's heart: a complete, finished rock if no wing were placed | Its **outer ends taper to ≤ 0.30 H** and finish on a whole boulder side (rounded, bedded, contact crease painted), so it looks right with **or without** a wing (a 6 m side may get none) |
| `trail_l` | **5–6 m** × 2.6–3.0 m (0.32–0.38 H) × 4–5 m | 1 large + 1–2 medium + 1 small boulder, staggered in depth | A small boulder group | **Inner end** is its tallest stone; **outer end ≤ 0.20 H** |
| `trail_m` | **4–5 m** × 1.7–2.0 m (0.21–0.25 H) × 3–4 m | 2–3 medium boulders, one half buried | A low group of stones | Inner ≤ 0.25 H, outer ≤ 0.12 H |
| `trail_s` | **3–4 m** × 0.9–1.2 m (0.11–0.15 H) × 2–3 m | 2–4 small stones and 2–3 flush, half-buried slabs | Scattered stones in grass | Inner ≤ 0.15 H, outer ≤ 0.05 H (0.4 m): the pile ends in the grass, never with a cut-off |

- **Coverage:** `trail_l + trail_m + trail_s` cover ≥ 15 m at scale 1, so the long side of the longest rock (30 m span, mouth 6 m from one end, footprint +3 m: up to ~17 m past the core's end) is reached at ≤ 1.15. If the assembler must repeat a piece, only `trail_s` repeats, and never next to an unflipped copy of itself.
- **The staircase rule:** each wing's **inner height ≤ its inner neighbour's outer height + 10 %**, so the profile always descends outward. A wing never rises above the piece it joins.

### 2.2 Knoll kit (`refuge-rock-knoll`)

| Piece | Size at scale 1 (x × y × z) | Content | Reads alone as | Joins |
| --- | --- | --- | --- | --- |
| `core` | **13–14 m** × 8.4 m × 9–11 m; the mouth centred in the rock frame (±0.5 m) | The rock frame, the rock head, the opening and interior, the crown with its turf cap and 1–2 crown rocks | A cave in a short, steep knoll | Its turf **ends at each side at 0.80–0.90 H** with a soft rounded shoulder, so a shoulder can continue the slope |
| `shoulder_r` (long) | **6–7 m** × from 0.80 H (inner) to 0.30–0.35 H (outer) × 8–10 m | A gentle turf slope (20–30°), one rock shelf breaking through at 0.30–0.40 H, 1–2 half-buried rocks | A grassy slope with a rocky ledge | Turf meets the core's side |
| `shoulder_l` (short) | **4–5 m** × from 0.80 H to the terrace at **0.38–0.42 H** × 7–9 m | A steep turf drop (35–50°) to a flat terrace, a rock step exposed under the drop | A steep grassy bank | As above |
| `cap_r`, `cap_l` | **5–6 m** × inner ≤ 0.40 H, outer ≤ 0.10 H × 5–7 m | 3–6 boulders of mixed size, smaller outward, some half buried; turf creeping over the inner boulders' tops (≤ 30 % of their top area) | A boulder group at the foot of a hill | The knoll always ends in a cap; the cap's outer stones sink into the meadow |

- Either shoulder may be mirrored to the other side if the assembler needs (the long side follows the long span side); both must therefore look right flipped (§2.4).
- **Crown seam heights:** the core's side edge height, the shoulder's inner height and the cap's inner height match **within ±5 % of H** after the assembler's per-piece scaling; author each inner end **0.05–0.10 m below** the piece it tucks under (§2.3).

### 2.3 Seams and overlaps (both kits)

- **Overlap, not butt:** every joint overlaps **0.5–1.0 m** in x. The piece further **from** the core tucks **under and behind** its inner neighbour: its surfaces at the overlap sit **0.05–0.10 m inside** the neighbour's surface (no coplanar faces, no z-fighting at any distance).
- **Where boulders meet across a seam** (pile), the outer piece's inner boulder sinks into the inner piece's outer boulder by 0.2–0.5 m so they read as resting against each other. Each piece paints its **own** contact crease (§3.5) on its end boulder's inner side, so whichever neighbour arrives, a dark crease is there.
- **Turf across a seam** (knoll): the **outer 0.6 m** of every turf edge that can meet another piece uses the **seam-neutral turf colour** (the turf mean, §3.4, ±3 % value, no patch boundaries, no rock), so any two pieces join without a colour step. Patch variation lives inside the pieces.
- **Texel density across a seam** matches within **±10 %** (§4), so detail size doesn't jump at the join.
- **No seam may land in the mouth's frame:** wings start ≥ 1.0 m outside the core's rock frame.
- Code places tufts and shrubs at piece feet and joins (architecture §3); the kit must look acceptable **without** them (the plant count is lower on Low).

### 2.4 Flipping and the 0.85–1.15 scale

- **Flip (mirror in x):** pieces must have **no handed feature**: no dominant diagonal crack or lichen streak that makes two flipped copies read as a reflection. Directional detail runs **vertically** (rain streaks, moss drips 0.2–0.6 m long, top-down) or follows the surface's own planes. **The normal map must still read raised, not engraved, when the piece is mirrored**: checked in game in calm light with the sun from the right (the mirrored copy's cracks must cast the same side shading as the original's within the ±10 % luminance tolerance). If the game's mirroring flips the relief, that's a game-lane bug to report, not something to paint around.
- **No memorable marks on wings:** on `trail_*`, `shoulder_*` and `cap_*`, no single feature larger than **0.5 m** that stands out by value or shape (a white lichen rosette, a big chip). The core may have them; wings repeat.
- **Scale 0.85–1.15** (y and z within ±20 % of x): author boulder aspects between 1.1 : 1 and 1.6 : 1 so the extremes stay plausible; grain, speckle and lichen **feature sizes** in §3 are chosen so ±15 % stays inside their ranges. Check every wing at 0.85 and 1.15 next to its neighbour: two scaled copies of the same piece must not read as "the same stone, bigger".

---

## 3. Surface

All colours are **albedo** (base colour, sRGB), painted procedurally in shader nodes and baked (AGENTS.md scripted-Blender rules). The game relights them with its own Lambert, hemisphere, fog and fire light. **Section 3.8 gives the on-screen values** the albedo must produce in the game, measured from the mockups.

### 3.1 Granite

| Layer | Albedo | Scale | Coverage and rule |
| --- | --- | --- | --- |
| **Body, lit-facing tops** | **#8e8a80 – #a29e94** (centre `C_TOP` 0x9a968c) | Value drifts over **1–3 m** (low-frequency) | Normals with n.y > 0.5; a sun-bleached lift of ≤ +8 % value is a material property and allowed |
| **Body, faces** | **#66645d – #7e7b73** (centre `C_SIDE` 0x6a6862 → `C_SHOULDER` 0x6a6760) | As above | Vertical faces |
| **Per boulder / block value offset** | ±6–10 % of value per boulder | Whole boulder | So T, R, L (and the knoll's blocks) separate: **R ≥ 6 % lighter or darker than T** in the mockup's spirit (R is warmer and lighter there) |
| **Hue** | Warm grey, hue 40–60°, **HSL saturation ≤ 10 %** | — | Low chroma is what keeps fire light reading as *warm light on grey stone* and not salmon (§5.2) |
| **Grain (mottle)** | ±4–6 % value | **3–8 cm** blotches | High and Medium; averages out on Low |
| **Speckle, dark (biotite)** | #3e3b36 – #4a4740 | **1.5–3 cm** dots (≥ 2 texels on High) | 4–8 % of the area; ≤ 15 % luminance contrast so it never sparkles when the camera moves |
| **Speckle, light (feldspar)** | #aaa69b – #b6b2a6 | 1.5–3 cm | 3–6 % |
| **Cracks and joints** | **#26241f** (`C_CRACK`) at the core of the line, fading to the body over 1–3 cm | Width 2–6 cm; pile: 1–3 per hero boulder, 0.5–2 m long; knoll: joints between blocks every 1–2.5 m | Painted **and** in the normal map (§3.6) |
| **Chips and edge wear** | +5–10 % value on fresh chip faces | 5–20 cm | On convex edges only |
| **Lichen, crustose** | `lichen.yellow` 0xa4a868, `lichen.ochre` 0xb89a52, a pale crust **#b0ae9f** | Rosettes **5–25 cm**, gathered in clusters **0.3–1.2 m** | **8–15 %** of the upper 60 % of the mass (the mockups show little; M9.98's 15–25 % was too much); ochre ≤ ⅓ of it; pale crust ≤ 5 %; outside the moss mask, on lit faces, never in crevices |

**Mean check:** each piece's mean albedo over its visible front (excluding interior and turf) is **#7a776f ± 6 %** value (pile) and **#76736b ± 6 %** (knoll rock), so wings and cores match and the lowest mip (§5.3) keeps that tone.

### 3.2 Moss (both formations)

- **Where:** upward-facing surfaces only: mask from **n.y 0.45 → full by n.y 0.80** (`MOSS_NY0` / `MOSS_NY1`), multiplied by a patch noise at **0.5–1.5 m**, so **20–35 %** of upward area is mossy on the pile (the mockup's tops are well mossed), **10–20 %** of the knoll's exposed rock tops. Plus short **drips** down from a mossy top (0.2–0.6 m, top-down, thinning), and moss in the **upper side** of contact creases. **Never** on undersides, the gap's roof, or the interior beyond 0.3 m.
- **Edge:** soft. Feather **0.15–0.30 m** from full moss to rock, broken at the border by **2–5 cm stipple** (moss specks over rock, rock through thin moss). No hard mask line; **no per-face or per-triangle colour change anywhere** (the knoll's "checkerboard").
- **Colour:** base **#4a5528 – #5a6530** (`C_MOSS` 0x4f5a2a) in the patch cores; lit tips **#6b7a34 – #7d8a3c**; a dry, browner variant **#6a6638** in ≤ 20 % of patches. Moss value never below **#4a5528**, so it doesn't go black under smoke.
- **Volume:** moss patches get a gentle cushion in the normal map (bump ≤ 10°) and a darker 1–2 cm rim where they lift off the stone.

### 3.3 Turf on the knoll

- **Colour:** the turf mean is **#5e6533** (`C_GRASS` 0x4e6a36 pulled `TURF_MEADOW_K` 0.5 toward pine's meadow 0x6e6030, decision 71). Patches **2–5 m** across: greener **#4e5f30 – #56683a**, dry **#6e6a38 – #7a7240** (`C_GRASS_DRY` family, ≤ 30 % of the turf), mossy hollows **#44502a**. Fine mottle **5–15 cm** at ±5 % value (blade clumps), no individual blades painted.
- **Against the meadow:** where the knoll meets the ground (lowest 0.5 m of turf), the turf matches the terrain grass under the fog and light **within ±8 % luminance** in the calm game shot, so the knoll grows out of the meadow rather than sitting on it. Never brighter or more saturated than the surrounding meadow ("putting green").
- **Turf seen from the camera** reads as **grass on soil**: soil **#3a3326** shows through in 5–10 % of the area as small gaps (5–20 cm), denser on steep turf.

### 3.4 How the turf drapes over rock

- The turf is a **solid, modelled cap** with thickness: **0.15–0.35 m** over the rock head, thinning to 0.05 m at its edge.
- **Overhang:** where turf meets a rock face falling away, it **overhangs 0.15–0.40 m** with a **ragged, scalloped fringe** (scallops 0.2–0.6 m, irregular), and the underside of the overhang is soil **#2e2a22** (`C_SOIL`) to **#3a3326**. The fringe drops 0.3–0.8 m down the rock's upper faces in tongues, following the rock's hollows, never a level line.
- **Transition band:** between full turf and bare rock, **0.3–0.6 m** of moss and soil (§3.2 colours) breaking into lichen-free rock. **No hard line** where turf meets rock anywhere.
- **Hanging grass** strands are the code's instanced tufts (decision 65). **The kit has no alpha cards and no grass blades.**
- The rock directly under a turf lip gets the cavity darkening of §3.5 (the overhang's own crease), 0.1–0.3 m tall.

### 3.5 Crevices, contacts and the interior

**Contract note (for the game lane, contract 2):** AGENTS.md's scripted-Blender rules and architecture §3, §5 bake **ambient occlusion and cavity into the base colour**; contract §11 (v1) says *no baked ambient occlusion*. This spec needs the **non-directional** kind (cavity, contact and interior occlusion: geometry facts that are true under any light) and forbids the **directional** kind (sun, shadows, a top-lit gradient). Contract 2 must say so; until it does, the asset agent **stops and requests the contract change** (AGENTS.md: "the contract is law") rather than guessing.

| Region | Albedo | Extent |
| --- | --- | --- |
| Crack cores and block joints | **#26241f** (`C_CRACK`) | 2–6 cm lines |
| Boulder-on-boulder contacts, turf overhang creases | Ramp from the body to **#2e2b25** at the contact | **0.15–0.40 m** band |
| Ground contact | Ramp to **#3a3834** (`C_FOOT`) | Lowest **0.4–0.6 m** of every boulder and block, plus 0.1 m of damp soil **#2e2a22** at the very foot |
| **Opening rim** (face line → 0.4 m in) | Body → **#3a3834** | The "light band" (M9.98 §2.3): front-row faces still catch scene light here |
| **Interior, 0.4–0.8 m** | #3a3834 → **#15130f** (`C_MOUTH`) | By `MOUTH_DARK_AT` 0.8 m the interior is at `C_MOUTH` |
| **Interior beyond 0.8 m** (walls, roof, floor, back wall) | **#0d0c0a – #15130f** | Uniform; no moss, no lichen, no speckle brighter than #1c1a16 |
| Interior floor (grus and soil) | #2e2a22 at the threshold → #15130f by 0.8 m | Continues the code's worn patch tone at the face line (no value step at y 0) |

**The interior's on-screen value:** in the game at 1×, the mean luminance of a box inset 15 % inside the opening (animals masked out) is **≤ ⅕ of a same-size box of rock face beside the mouth (≥ 5 : 1)** in calm, target 8 : 1 (the mockups measure ~15–19 : 1: interior #0a0c0c against face #48493c); **≥ 4 : 1 in fire** (M9.98's 3 : 1 is the floor, not the target).

**Followers fade into it** (owner: *"lit as on a stage"*; R2 row 23). With the code's veils tightened to the authored interior (WP-3), at 1× in calm:
- a **row A** head (0.9 m in) shows as a **dim silhouette with eye catchlights**: its mean luminance ≤ **45 %** of the same species' head in open daylight in the same frame (the fox or a following animal outside);
- **rows B and C** (1.6 m, 2.3 m) ≤ **30 %**;
- an **owlet** on a side ledge may be the brightest point in the gap, still ≤ **60 %**;
- **pile and knoll within ±10 %** of each other on these numbers.
The asset's share is the closed back, the dark albedo and walls that hide flanks; the veils are code. If the numbers fail with a correct interior, it's a WP-3 tuning issue, not an asset fail.

### 3.6 Normal map

- **Tangent space, glTF convention (+Y up)**, one per formation, baked from the high sculpt onto each tier's low mesh. 8-bit.
- **What the geometry carries vs the map:** the low mesh carries everything **larger than ~0.4 m** (boulder shape, broad planes, the opening, turf lip). The map carries **0.02–0.4 m**: facet bevels, cracks, joints, chips, grain bumps, moss cushions, turf clumps.
- **Strength (angles from the surface normal):** crack and joint walls and plane-edge bevels **30–50°**; chips **20–35°**; grain and turf clumps **4–10°**; moss cushions ≤ 10°. **No net tilt:** the mean of any 32 × 32 texel block equals the flat normal (0.5, 0.5, 1.0) within **0.03** per channel, so the map adds relief without re-lighting a whole face.
- **Survives the game's Lambert at gameplay distance:** in the calm game shot at **1× desktop High**, a 2 m × 2 m crop of a lit hero face must show a luminance **coefficient of variation ≥ 0.10** (mockup faces measure 0.12–0.18) with cracks readable; with the map's contribution removed (Blender Lambert preview, §6.2), the same crop drops below 0.06. Relief that only shows at 2× is too weak; relief that turns faces noisy at 1× (CV > 0.25) is too strong.
- **Fire light rakes it:** the orange point lights from low on the left must pick out crack and chip edges on the left-facing flanks (that's where the map pays off most).

### 3.7 Shading of the low mesh

- **Smooth vertex normals** across each boulder and turf surface. Hard edges (split normals) only on real **block joints** of the knoll's angular rock, where the normal map then rounds them. **No flat shading, no auto-smooth threshold that leaves visible triangles.**
- The silhouette is where triangles show: outline segments **≤ 0.5 m** on High, **≤ 0.8 m** on Medium, **≤ 1.2 m** on Low, densest around the opening and the summit. Spend triangles on **silhouette and the opening's rim first**, flat interior faces last.

### 3.8 On-screen targets (calm, measured from the mockups)

The albedo above must land, in the game at 1× desktop High calm (pine biome, `LIGHT` calm ramp, fog calm 0x9fabb4), within these windows (sRGB, region percentiles by luminance, 10th / 50th / 90th):

| Region | Mockup (10 / 50 / 90) | Pass window for the median |
| --- | --- | --- |
| Pile hero boulders | #2b2c20 / **#494a3d** / #676559 | Median luminance within ±15 % of the mockup's; 90th / 10th ≥ 2.0 (value range like the mockup's, not flat) |
| Knoll rock frame | #252520 / **#434637** / #605c4b | As above |
| Knoll turf crown | #2e3627 / **#4a5239** / #606540 | As above; hue toward olive, not emerald |
| Interior | #03060a / **#0a0c0c** / #20211f | Median ≤ #14140f |
| Foreground meadow (for reference) | #364116 / #39481b / #404e1b | — |

---

## 4. Texel density per tier

One base colour and one normal map per formation, **1024 / 512 / 256 px** (contract §10), shared by all the kit's pieces, islands packed with ≥ 4 px margin on High (2 px Medium, 1 px Low after downscale) for mipmaps. No overlapping or mirrored UV islands on visible fronts (they make repeated detail); backs and undersides may share islands.

| Surface | High | Medium | Low |
| --- | --- | --- | --- |
| **Pile visible fronts and tops** (≈ 130 m² over the kit) | **64–80 texels/m** (1.25–1.6 cm/texel) | 32–40 | 16–20 |
| **Knoll rock frame, opening rim, interior first 1 m** | **≥ 56 texels/m** | ≥ 28 | ≥ 14 |
| **Knoll turf** | **≥ 32 texels/m** (the tufts carry the fine read) | ≥ 16 | ≥ 8 |
| Backs (facing −z), buried undersides, interior beyond 1.5 m | **¼ of the front's** density | ¼ | ¼ |

- **Why these numbers:** at 1× desktop the rock spans ~40 screen px/m (mockup: ~53 px/m at 1672 px wide), ~80 px/m at 2×; High's 64–80 texels/m holds sharp at 1× and acceptable at 2×. On the phone 844 × 390 at Low, ~35–45 px/m: Low is magnified about 2× there, so it must be **designed to blur well** (below).
- **Consistency:** density varies ≤ **±20 %** across a formation's fronts and ≤ **±10 %** across any seam (§2.3); the assembler's 0.85–1.15 scaling adds its ±15 % on top.
- **Each tier's textures are downscaled from the same bake** (not re-painted): High, Medium and Low are the same design (D13, contract v1.1).

**What must survive on Low** (256 px, ~16–20 texels/m): the **per-boulder value offsets**, the **moss patches ≥ 0.6 m** with their soft edge, the **turf / rock boundary and drape**, the **contact and ground darkening**, the **2–3 major cracks** per hero (as soft dark lines), the **plane bevels** in the normal map, and the **interior black**. **May go:** grain, speckle, lichen rosettes (they average into the body tone), chips, turf mottle. **The Low silhouette** keeps the same boulder count, summit, steps and opening outline as High (within 0.15 m), so a phone player sees the same rock.

---

## 5. Light

The kit carries **no light**. These are the reads the base colour and normal map must produce under the game's light.

### 5.1 Calm daylight

- Sun high from the right (as in the mockups), `sun` 0xffe2b8 at intensity 2.0, sky hemi 0xcfe0e4 over ground hemi 0x34442f.
- **Tops lightest** (lit granite, mossy patches warm green), **faces mid-grey**, **contacts and feet dark**, **the mouth the darkest note** on screen apart from the HUD. The rock is a **mid-value landmark**: never brighter than the fox's lit flank, never as dark as the mouth (M9.98 §1 hierarchy).
- The silhouette holds **≥ 1.5 : 1** luminance against the fogged forest behind along ≥ 70 % of its length (M9.98 §2.5); the lit tops against the trees, the shaded flanks against the pale meadow haze.
- Surface reads at 1× as **granite** (grain, cracks, lichen speckle at 2×), not as plaster, putty or concrete.

### 5.2 Fire light (orange from the left, smoke)

- The fire front comes from the **left**: the scene warms through `sun` 0xffb070 / 0xff7848 and sky hemi 0xd6b0a0 / 0x9a6a70, the apron's point lights light the **lower 2 m** from the left and front, and smoke browns the fog (0x7a5448, `smoke` 0x5a3a34).
- **Reads:** left-facing flanks and the lower band glow **warm grey-orange with the cracks raked out** by the low light; the **upper mass stays smoke-cool** and reads *above* the fire; the mouth stays dark past its 0.4 m light band.
- **No salmon:** no rock pixel outside actual flame may exceed **R/G 1.6 with HSL saturation > 0.5**; granite under fire is warm stone, not pink blobs (M96-5). This is why rock saturation is capped at 10 %.
- **Moss under orange** stays olive-brown, never neon and never black (value floor #4a5528, §3.2). **Turf** goes dusky olive, not brown mud.
- The opening keeps **≥ 4 : 1** against the face in fire (§3.5); front-row faces may take the warm rim (`PALETTE.FIXED.rim`), the "eyes catching light" moment.

### 5.3 Fog and distance

- The rock is built at 160 m ahead and first seen at ≥ 25 m (desktop) / ≥ 12 m (phone). Calm fog: `k` 0.009, capped at 0.58: ~20 % fog at 25 m, ~42 % at 60 m, 58 % from ~95 m.
- **At 60–160 m** only the **silhouette, the big value blocks** (lit tops vs flanks, turf vs rock on the knoll) and **the dark mouth** read. The mouth must still be the darkest spot on the rock at 60 m.
- **Mip-safe:** the 16 × 16 px mip of each texture equals the piece's authored mean within **±3 %** (no bright speckle that averages the far rock lighter or greener); the normal map's low mips go flat (no net tilt, §3.6), so distant rock doesn't re-light.
- No shimmer or sparkle on the rock when the camera moves at any distance (speckle and crack contrast caps, §3.1).

---

## 6. Review method

**Who judges:** the asset agent self-checks every round (AGENTS.md: "judge it like the player sees it"); the **art director** gives the verdict for rounds 0–2 against §6.4; the **owner** judges round 3 (decision 7). **No images in git** (local `scripts/out/`, gitignored).

### 6.1 Rocks and viewports

- **Rocks:** **P1** (seed 7, rock 0, pile) and **R1** (seed 6, rock 0, knoll), as in M9.98. Plus, from WP-3 on, **R2** = the shortest span with the mouth 6 m from an end and **R3** = the longest span (30 m) with the tallest lifted mass, among the `terrainParity` seeds 1, 7, 42, 1234 (or any seed that produces them, recorded); each formation must be seen at both. The engineer records their seed, refuge id and formation in the README.
- **Viewports:** desktop **1280 × 720** at **High, Medium and Low**, DPR **1× and 2×**; phone **844 × 390** landscape (×2.2 actor scale) at **Low, 1×**. Desktop High is the primary target (D21).
- **Moments** (as M9.98's close mode): **calm** (all followers sheltered and settled, front ≥ 30 m away), **fire** (front within 10 m of `x0`, followers inside), **apron** (the apron burning at the mouth). Followers **inside** in every shot.
- **Camera:** the game camera as it plays (`snapCamera` after a fast-forward). No debug free camera for verdicts.

### 6.2 Rounds

| Round | When | What is shot | Command (local) |
| --- | --- | --- | --- |
| **0: Blender proof** | WP-1, before export | The pile `core` alone, rendered **from the game camera's angle and framing** (match by overlaying the mockup: the gap floor and summit line up) with a **Lambert-equivalent preview**: diffuse only, the calm sun (0xffe2b8 from the upper right) and hemisphere (0xcfe0e4 / 0x34442f), no shadows, no AO in the lighting; plus the same with the normal map off (§3.6 CV test); plus base colour only (unlit). Side by side with the mockup crop | `Blender -b --python assets/src/refuge-rock/build.py -- --preview …` (asset agent's script) |
| **1: in game, one piece** | WP-1 done | The pile core via `?debug=1&asset=refuge-rock-pile`, then assembled at P1: calm, fire, apron × High / Medium / Low × 1× / 2× desktop; phone Low 1× | `ROCKS=P1:7:0 TIERS=high,medium,low DPRS=1,2 MOMENTS=calm,fire,apron node scripts/m998-shots.mjs close <url> m9982-r1`, then `VIEW=phone TIERS=low DPRS=1 …` (or the M9.982 version of the script if the game lane adds one) |
| **2: both kits** | WP-2 done | **(a)** P1, R1 (and R2, R3 once WP-0's assembler places them), every tier, 1× and 2×, calm, fire, apron; phone Low. **(b)** A **piece sheet** per formation in the Blender Lambert preview from the game camera: every piece alone; every wing at 0.85, 1.0 and 1.15, unflipped and flipped; every seam pair joined. **(c)** `npm run assets:check` passing | As round 1 with `ROCKS=P1:7:0,R1:6:0[,R2…,R3…]` and label `m9982-r2` |
| **3: owner preview** | WP-3 | M9.98's owner page: moments (i) approach, (ii) calm sheltered, (iii) fire alongside; before (M9.98 procedural) and after (authored); High 1×, High 2×, Low 1×, desktop and phone; **each next to its mockup** (`compare-*`) | `node scripts/m998-shots.mjs side <url> after` then `… page` |

**Side by side with the mockup:** every in-game calm shot at desktop High 1× is shown next to its mockup (`compare-<formation>-<moment>-<tier>-<dpr>[-phone].png`, as today). For the verdict the art director also measures, on the in-game frame: H in drawn fox heights, the summit's span share, T's width : height, T : R : L heights (pile), opening height / H and floor width : height (knoll), crown width / H, the interior-to-face ratio and the follower luminance shares of §3.5, the CV of §3.6 and the region medians of §3.8. **Ratios pass within ±10 % of this spec's targets** (±15 % for span shares, which depend on where the mouth falls).

### 6.3 What each round must show before it moves on

- Round 0 → 1: silhouette and massing of the pile core match §1.1; the surface reads as granite in the Lambert preview at the 1× framing; base colour has no directional light.
- Round 1 → 2: the method holds in game (relief survives at 1×, Low reads as the same design, the gap is dark and closed); the art director accepts the method (WP-1's exit).
- Round 2 → 3: the full checklist below passes on every tier and moment for P1, R1, R2 and R3.

### 6.4 Pass / fail checklist (art director)

Each line is pass or fail; one fail sends the round back.

1. **Silhouette:** matches §1.1 / §1.2's profile within tolerance; summit off centre; stepped, never a dome, row or ridge; no two adjacent bumps the same size (±10 %).
2. **Massing:** pile T wider than tall (1.3–1.45 : 1), offset from the gap, leaning on R; T : R : L tops ≈ 1 : 0.65 : 0.45. Knoll: rock frame 1.35–1.55 H wide of 5–8 blocks under a heavy head; turf cap on top; rocks clustered at the base.
3. **Opening:** at trail level with no step or slab; pile a triangular wedge with one steep and one sloping side, knoll a flattened-pointed irregular opening; **asymmetric** (flip test, §1.2); encloses the code's opening with 0.1–0.4 m margin; **no sky or background shows through** at 0 and ±35° yaw.
4. **Scale:** top ≥ 3.6 (pile) / 4.1 (knoll) drawn fox heights at the widest framing; ≤ 9 m.
5. **Surface:** reads as painted granite at 1×, not putty, plaster, concrete or a photo; CV 0.10–0.25 on a lit face; **no visible triangle, facet or UV seam**; no visible tiling or repeated feature between pieces.
6. **Moss and turf:** moss on upward faces only, soft-edged, patchy (no checkerboard, no flat caps); turf drapes with a ragged fringe and a moss transition, matches the meadow at its foot within ±8 %.
7. **Seams:** no gap, crack of light, z-fight, colour step or density jump at any join, at 1× and 2×, on every tier; every wing descends outward.
8. **Flip and scale:** flipped pieces still read raised; wings at 0.85 and 1.15 look like different stones, not clones.
9. **Interior:** ≥ 5 : 1 against the face in calm, ≥ 4 : 1 in fire, every tier; followers fade per §3.5 in both formations, the pile within ±10 % of the knoll.
10. **Calm:** hierarchy holds (actors brightest, mouth darkest); silhouette ≥ 1.5 : 1 against the backdrop on ≥ 70 % of its length; region medians inside §3.8's windows.
11. **Fire:** warm raking light on the left flanks, cool upper mass, no salmon (§5.2), moss and turf not neon or black.
12. **Distance:** at 60 m the silhouette and dark mouth read; no shimmer or sparkle when the camera moves.
13. **Low and phone:** the same design (same boulder count, summit, steps and opening within 0.15 m); the §4 "must survive" list survives; heads in the opening readable at phone Low 1×.
14. **Next to the mockup:** a stranger shown the pair would say *same rock, same place*.
15. **Contract:** `assets:check` passes; parts and sockets present in every tier; budgets reported.

---

## 7. What the asset agent must not do

- **No photo textures, scans or external images** (D13, D20, AGENTS.md); the mockups may be used as generator or style input only under the reference-board rule (architecture §1), never sampled into a texture.
- **No baked directional light:** no sun, cast shadows, rim light, top-lit gradients or specular highlights in the base colour. Only the non-directional cavity, contact and interior occlusion of §3.5, once contract 2 allows it.
- **No visible triangles:** no flat shading, no faceted low-poly look, no per-face colour (the owner's *"triangle style"*).
- **No stretched or smeared UVs** (texel density outside §4's ranges, or anisotropy > 2 : 1 on any visible island), **no mirrored or overlapping UVs on visible fronts**, **no visible tiling or repeated features** between pieces.
- **No symmetric, arched, round or rectangular opening;** no doorway with straight parallel jambs; **no sill, threshold slab, step or plinth** at the mouth; no opening that shows background through the back.
- **No snowman pile** (T centred and taller than wide), **no row of equal boulders**, no boulders floating on the ground or touching without a contact crease.
- **No symmetric dome, no smooth uniform turf, no hard turf-to-rock line,** no rocks in a row up the slope.
- **No modelled plants**, grass cards, alpha cutouts, shrubs, saplings or conifers (code places them); **no apron, worn patch, veils or fire** in the kit (code owns them).
- **No saturated colour:** rock saturation ≤ 10 %; no blue-grey or pink granite; no emerald turf.
- **No gameplay in the asset:** no collision shapes, no new sockets beyond `socket_mouth_l` / `socket_mouth_r`, nothing that changes a seeded run (contract §13).
- **No working around the contract** (e.g. extra materials, glTF extensions, textures over the tier cap, extra UV sets): request a contract change instead (AGENTS.md).
- **No previews or screenshots in git;** no edits outside `assets/` and `content/`; no push (decision 2).
