# M9.98 design spec: a rock refuge that makes sense

[← M9.98](README.md) · Art director's spec (designer role). It sets **what the player must see and in what order**, and the shape, materials, poses, effects, tiers and review shots that make the picture explain the rule ([D16](../../design/decisions.md)). It builds on [architecture.md](architecture.md) §3, [physics-note.md](physics-note.md) (§1 why animals survive; §3–4 apron and geometry, the **[Pres]** lines), [pm-spec.md](pm-spec.md) §3.G–3.L and 3.O, and [decisions.md](decisions.md) 3, 4, 9, 10 and 14. Look bar: [D13](../../design/decisions.md) painterly realism, [presentation.md §4.3](../../design/presentation.md). The copywriter owns the strings in `copy.md`, so this spec names keys only.

**Measured before writing.** I read the current code (`rock.ts`, `rockOutcrop.ts`, `perch.ts`, `followerStates.ts` `shelter()`, `fire.ts` ground cards and `backWall`, `refuge.ts` rings) and captured today's rock at seed 6, refuge 2 (x0 730, x1 737), on desktop 1280 × 720 and phone 390 × 844 (local only, not committed). Today's rock reads as a dark low slab at the edge of frame, with four animals clumped on top. It is the "podium" that audit #4/W2 and M96-19 describe. Nothing in the frame says shelter.

---

## 1. Visual target: what the player reads, in order

The picture has to answer "why do they live here?" before any text does. The player reads five things in this order. Each needs its own visual carrier, and none of them may rely on colour alone (§9).

| # | Moment | The read | What carries it |
| --- | --- | --- | --- |
| 1 | **First sighting** (the outcrop enters frame) | *A big bare rock in a clearing.* | (a) A gap in the tree line: no trees within `CLEAR_M` 18 m of the outcrop. (b) A pale granite formation, 4–8 m tall, rising over the trail and well above any grass: a boulder pile or a rocky knoll (§2.2, decision 57). Its silhouette is rounded and irregular, never a box. |
| 2 | **Approach** (about 25 m to the mouth) | *There's a way in at my feet.* | A dark opening at trail level, where two boulders lean together (pile) or between rock jambs under a brow boulder (knoll). The opening is the darkest value on the rock. (The master joint is gone: decisions 54, 57.) |
| 3 | **Commit and crawl-in** (0–2 s per animal) | *They're going in.* | Each follower turns off the trail, lowers its body and crawls through the mouth. The last one's hindquarters are still in the opening for about `CRAWL_S`. That is the window the rule treats as open exposure, so the picture shows the risk too. |
| 4 | **Sheltered** | *They're inside, and the rock is between them and the fire.* | Heads, ears and eyes catch light just inside the mouth. Bodies are hidden by the jambs and the sill, and back rows sit higher on stepped ledges. The fire around the rock is a **knee-high, broken line in thin grass**. The pines burn **far back** at the clearing's edge. |
| 5 | **Banked / failed** | *The fire went past them* / *it caught them at the door.* | Banked: the sweep and glints play at the mouth, and heads lift with ears up. Failed: grey ring at the mouth, and the animals bolt out of the crack (the existing scatter). |

**Hierarchy on screen.** Fox and followers come first (they are always the brightest, most saturated detail). The fire front is second. The mouth is third: dark, framed and central to the rock. The outcrop mass is fourth, a mid-value landmark that must never outshine the actors. The apron is last: quiet texture that only becomes interesting when it burns.

**One sentence the owner should be able to say unprompted** (the exit test, PM crit 71): *"They hide in the crack, the rock blocks the fire, and there's only a bit of grass burning around it."* Every choice below serves that sentence.

---

## 2. Shape and composition

### 2.1 Coordinates and scale

- 1 unit = 1 m. Gameplay lane at z = 0 and fox lane at z 0.15 (`PERCH`). The camera sits at +z. The props run band is z −1.5…+3.0 (`GROUND_ART.PROPS.runBand`).
- Drawn actor sizes at `RENDER3D.ACTOR_SCALE` 1.9 (followers use `Sr = actorScale × FOLLOWERS_VIEW_3D.update.sr` 1.5). These are approximate; verify them with `__ember.probeActors()`:
  - fox ≈ 1.5 m nose to tail, ≈ 1.0 m to the ear tips;
  - rabbit ≈ 1.1 m long, ≈ 0.85 m to the ear tips;
  - deer ≈ 1.7 m long, ≈ 1.9 m standing and ≈ 1.2 m lying with its head up (`foldDrop` 0.36);
  - owlet ≈ 0.6 m.
- Actor scale grows up to ×1.25 in wide framing (`rig.actorScale = base × (1 + 0.25·wide)`) and to `ACTOR_SCALE_SMALL` 2.2 on short viewports. **Every crack dimension and slot below is sized for the largest case** (×2.75 / 1.9 ≈ 1.45 of the sizes above), and it is laid out in metres from the def, never from the mesh. That way the authored M16 A3 rock fits the same slots.
- Against the fox: a 4–8 m mass is 4–8 fox heights, a 20–30 m span is 13–20 fox lengths, and the 4 m mouth is about 2.7 fox lengths.

### 2.2 The form: a boulder pile or a cave in a rocky knoll (decision 57)

> **Superseded (owner, 2026-12-30, decision 57).** The weathered granite tor this section first specified (stacked woolsack blocks, sheeting and vertical joints, a stepped profile with the summit over the mouth, satellites) read as a stone hut or a ruin wall. Each rock is now drawn as one of two natural formations, matching the owner's mockups `A-boulder-pile.png` and `D-cave-hillside.png` (local, in `scripts/out/m998-side-by-side/formations/`).

**Common to both.**
- **Render only.** The sim def, the opening (`shelter.x0…x1`), the apron, capacity and the `RockCrawl` path are the same for either formation. `rockFormation(def)` picks per rock: `rockColumnHash(mass.seed, PICK_SALT 57) < PILE_SHARE 0.5` → pile, else knoll (about 50/50, stable per seed).
- **Style (decision 67, supersedes decision 59's flat facets):** rounded, smooth-shaded stone at the D13 painterly bar, without image textures. Every boulder is an egg or ellipsoid (subdivided icosphere, `HERO_SUB_*` 3/2/2, `REST_SUB_*` 2/2/1; small and half-buried pieces one step lower) with low-frequency radial noise (`ROUGH` 0.12 at `ROUGH_FREQ` 1.4), squashed, stretched, flattened where it beds into the ground and turned by its seed, so no two read alike. Normals are smooth, with a slight facet hint in the shader (`FACET_K` 0.18 of the face normal, High and Medium). No arches, bricks, stacked cubes or straight lintels.
- **Colour (decision 67):** never per triangle. Vertex colour is a smooth function of position and normal: grey rock (`C_SIDE` → `C_SHOULDER` by low-frequency noise, lifted toward `C_TOP` on upward normals by `TOP_LIFT` 0.3), moss blended in by `smoothstep(MOSS_NY0 0.45, MOSS_NY1 0.8, n.y)` × a low-frequency patch noise, and baked occlusion (darker at boulder contacts, against the ground over `AO_GROUND` 1.1 m, on undersides, under the knoll's turf lip and toward the mouth; floor `AO_MIN` 0.35). The per-face random paint and the lichen and moss face shares are gone.
- **Shader detail (decision 67):** `rockMaterial` patches the Lambert material (`onBeforeCompile`, depth fog kept) with object-space value noise: fine grain (`GRAIN_K`), speckles (`SPECK_K`), lichen (`LICHEN_K`, the pinned lichen colour) outside the moss mask, moss mottling inside it, and a small normal perturbation (`BUMP_K`). Low uses the plain vertex colour only. No texture files, no new dependencies.
- **Scale (decision 66):** height and depth (never the span along the trail or `sx0…sx1`) are lifted so the pile's top stands ≥ `PILE_FOX` 3.6 and the knoll's peak ≥ `KNOLL_FOX` 4.1 of the widest drawn fox at the current actor scale, by at most `LIFT_MAX` 2.2 (depth `DEPTH_LIFT_MAX` 1.5). It can exceed the manifest's `heightM` 6 (reported, not changed).
- **Footprint:** `x0 − 3 … x1 + 3` along the trail, nothing forward of `FACE_Z + LIP_OUT` (−1.05), and nothing forward of `FACE_Z + 0.3` below the run band's top (`waterY + 1.5`). Every foot is buried `BURY` into the drawn ground.
- **The opening (decision 68, supersedes decision 60's half-planes):** a tall, irregular, roughly pointed outline: each side's width share is `1 − t^pw` (its share at half height `GAP_MID` 0.6 ± `GAP_JITTER`) plus a low wobble, its apex off centre. It covers `shelter.x0…x1` + `GAP_PAD` at the floor. The pile's gap is ≥ `PILE_GAP_FOX` 1.55 drawn foxes tall (a low gap animals squeeze into); the knoll's is `KNOLL_GAP_K` 0.52 of its height. Pieces are carved to it, and a tunnel of `RING_N` 7-point rings at depths 0.35–3.2 m darkens to black (§2.3). No plinth or slab: a worn dirt patch (`WORN_D`, `WORN_PAD`) lies flush on the ground at the mouth.

**A, the boulder pile (tor)** (decision 68, owner: *"again actual vs expected"*).
- Two big lower boulders either side of the mouth lean together; one huge egg-shaped boulder **rests on top of and between them**, overlapping them in depth. The shelter is the dark, roughly triangular gap underneath where the three meet.
- The two lower heroes differ clearly in size, value and shape so they don't merge.
- Up to `TRAIL_MAX` 4 smaller boulders trail off at each end, shrinking outward, staggered and some half buried.
- Moss only on upward tops; tufts tucked around the base of every boulder; a few shrubs at the base.

**D, the cave in a rocky knoll** (decision 68, owner: *"actual vs expected"*).
- A smooth-normal turf dome: a mesh on the drawn ground (never terrain, the fox never climbs it, decision 61), `KNOLL_CELL` 1.1 m columns and `KNOLL_ROWS_*` 8/6/5 rows, highest above the cave and sloping down at the sides. Its front row drapes over the rock as a turf fringe (lip). Turf colour varies in large patches (grass, dry grass, mossy hollows), never per triangle, pulled `TURF_MEADOW_K` 0.5 toward the biome's meadow ground colour so it doesn't read as a putting green (decision 71).
- Large angular-but-rounded rock masses form the cave's jambs and a heavy head (two masses, one set back and high, one lower and forward) and break through the turf at the front.
- Boulders cluster at both sides of the base in mixed sizes, smaller outward, some half buried or tucked against the hill; `SLOPE_ROCKS` 6 half-buried rocks up the slope, alternating sides.
- Plants (decision 65's reuse, §7): the forest's grass tufts at the base, around the mouth and up the slope, and a few leafy shrub clumps (`SHRUBS_*` 3/2/2). No saplings (decision 71) and no conifers.

### 2.3 The crack mouth, overhang lip and interior

The mouth is the most important 4 m in the milestone.

| Part | Spec |
| --- | --- |
| **Opening** | It spans `shelter.x0…shelter.x1` (4 m) at the floor and tapers to 1.4–1.8 m at the top, like an inverted, rounded V (a joint-controlled cleft, not a round cave). Drawn height `H_m = clamp(0.3 × mass.height, 1.9, 2.5)` m, inside physics §4's 1.5–2.5 m and tall enough for a lying deer at the largest actor scale. |
| **Master joint** | **Removed** (decisions 54, 57). The leading line is the opening itself: the gap between the leaning boulders (pile) or the jambs and brow (knoll). |
| **Overhang lip** | *Decision 57:* the pile's leaning heroes or the knoll's brow boulder stand in for the block; nothing projects past `LIP_OUT` 0.65 m. *Original:* The block above the opening projects **0.5–0.8 m** toward the camera beyond the face. Its underside sits at `H_m` and its front edge is rounded. Under it, a shadow band 0.3–0.5 m tall in vertex colour (it shows on Low too). Occlusion check: at the steepest M15.7 tilt (30°), a ray grazing the lip's front edge drops to about 0.55 m at the back row, so heads stay visible. Do **not** project the lip more than 0.8 m. |
| **Jambs** | *Decision 57:* the hero boulders (pile) or rock jambs (knoll), carved straight by the opening's half-planes. *Original:* The blocks either side of the opening come forward 0.15–0.25 m from the face, with rounded edges. They frame the door and hide the sheltered animals' flanks. |
| **Sill** | *Decision 68: removed.* The trail runs flush into the mouth over the worn patch. *Original:* A low granite sill across the opening, 0.15–0.25 m high, set at z `FACE_Z` to `FACE_Z + 0.3`. It hides paws and lower bodies. This is physics §4's "drawn lip ≤ 0.3 m". The sim trail stays flat, and the sill sits outside the run band, so the fox never touches it. |
| **Interior chamber** | *Decisions 65, 68:* a tunnel of receding rings that darkens to `C_MOUTH`, with dark veils (`VEIL_AT` 0.3/0.7/1.25/1.85 m, `VEIL_OPACITY` 0.8; the pile skips the first, `PILE_VEIL_SKIP`, and its gap is `PILE_GAP_WIDEN` 0.25 m wider each side, so a sheltered rabbit shows as a dim silhouette, decision 71) so sheltered animals fade into the dark (at most a dim partial silhouette, no lit stage); ledges B and C at 1.3 m and 2.0 m. *Original:* It runs **2.4 m** deep (`CRACK_DEPTH`, new render key) from `FACE_Z`, and its floor steps up twice: ledge B +0.25 m at depth 0.9 m and ledge C +0.5 m at depth 1.6 m (render-only heights). The walls converge slightly toward the back. Each jamb has a side ledge at +0.6–0.9 m for owlets. |
| **Value** | The interior's vertex colour ramps from shaded granite (`C_FOOT`) at the opening to **`C_MOUTH`** (new, §3) by 1.0 m in, and the interior has **zero self-light** (`aEm` 0). The front 0.5 m is the "light band", where front-row faces catch scene light. |

**Readability check (PM crit 38):** in a 1× screenshot, the mean relative luminance of a box inset 15 % inside the opening must be **≤ ⅓** of the mean of a same-size box of face beside the mouth (a ≥ 3:1 non-text contrast, after WCAG 1.4.11). It must hold in calm and fire light, on every tier. Animals are masked out of the opening box. They are meant to be lighter than it.

### 2.4 Apron and drawn bare patches (decision 9)

- **Extent:** `[x0 − APRON_M, x1 + APRON_M)` along the trail. It shows on the near side (the run band and the camera side) and in the strip between the face and the trail.
- **Vegetated columns** (`h ≥ BARE_DRAW_BELOW` 0.3):
  - thin, dry grass: tufts at `QUALITY.<tier>.tufts` per column, tinted toward `tuft.straw`, shorter than the main bed (0.2–0.4 m);
  - soil showing between the tufts;
  - lichen and moss crust specks.
  - It must read **visibly thinner than the forest floor** beyond the apron, the same way physics §3 has 0.22–0.40 load against 0.4–0.7.
- **Bare columns** (`h < 0.3`, about 30 % of columns):
  - granite grus (decomposed-granite gravel) in `C_GRUS`, speckled with `PROPS.colors.side`;
  - small flush slabs of bedrock in places;
  - no tufts.
  - Runs are capped at 3 m: a 4th consecutive low column is drawn sparse (one tuft), not bare.
- **`h` is the sim's own column hash.** The renderer calls the same exported pure function the sim uses for the fuel (`hash01(id·K, col)`). It must not re-derive it. This is PM crit 39's unit test.
- **Mouth threshold:** no special case. If the threshold columns are vegetated, grass runs right up to the sill. That is the "danger at the door" read, and it is correct.
- **Where to draw it:** prefer the existing terrain ground layer's per-column colouring plus the understorey or tuft instancing (zero new draw calls). If that seam doesn't exist, the apron goes into the outcrop's own geometry (§7: at most 1 draw call per rock).

### 2.5 Composition checks from the game camera

1. **Silhouette:** at desktop calm framing the summit sits in the upper half of the frame and never touches the HUD's top row. If `mass.height` 8 m would cross under the HUD at a given zoom, that's acceptable. Record it.
2. **Against the backdrop:** the lit top planes are lighter than the fogged forest rows behind, and the shaded faces are darker. The silhouette edge holds **≥ 1.5:1** luminance contrast against what is behind it along at least 70 % of its length, in calm, at 1×.
3. **The fox passes in front of the mouth** at z 0.15. It occludes the opening for a moment, and that is fine. It is never posed inside (PM crit 43).
4. **First sighting** (PM crit 37, engineer measures):
   - target on desktop at calm zoom: the summit is in frame when the fox is **≥ 25 m** from `shelter.x0`;
   - on phone 390 × 844 at calm zoom: **≥ 12 m**.
   - The phone's narrow calm frame (about 8–12 m ahead) can't do better without camera changes, which are out of scope. On phones the HUD pill and `hint.rockAhead` carry the early warning. If desktop misses 25 m, first move the summit toward `x0` (to no less than `shelter.x0 − 3`). Change nothing else.

---

## 3. Materials and colour

**Principle:** granite is **mid-to-light, warm grey** with life on it: lichen in the sun, moss in the shade. Today's `C_TOP` 0x4a4844 is too dark and is why the rock reads as a podium. The outcrop uses the **same stone as the ground props** (`GROUND_ART.PROPS.colors`), so the tor and the boulders around the run are one geology.

| Surface | Key (existing unless marked) | Value | Where |
| --- | --- | --- | --- |
| Lit tops, upper faces | `ROCK_OUTCROP_3D.C_TOP` → re-valued to `GROUND_ART.PROPS.colors.top` | 0x9a968c | Normals with ny > 0.5 and sun-facing upper faces; ±6 % lightness jitter per block |
| Faces | `C_SIDE` → `PROPS.colors.side` | 0x6a6862 | Vertical faces |
| Shoulders, upper edges | `C_SHOULDER` | 0x6a6760 (keep) | Rounded block edges; a touch warmer than the faces |
| Base band | `C_FOOT` → `PROPS.colors.base` | 0x3a3834 | Lowest 0.4 m of every block (ambient occlusion into the ground) |
| Joints, seams | `C_CRACK` | 0x26241f (keep) | Kept as a pinned colour; no joints are drawn since decisions 54 and 57 |
| **Mouth interior** | **`ROCK_OUTCROP_3D.C_MOUTH` (new)** | **0x15130f** | Interior beyond 1.0 m depth. *Why new:* the opening must be the darkest value on the rock with ≥ 3:1 contrast (§2.3). `C_CRACK` is tuned as a seam blended at 0.55 and can't reach that. `PALETTE.FIXED.charcoal` would borrow a burnt-ground meaning. |
| Lichen | `ROCK_OUTCROP_COLORS_3D.lichen.yellow` / `.ochre` | 0xa4a868 / 0xb89a52 | Sun-facing tops and the upper 60 % of the mass; blotches 0.3–1.2 m; 15–25 % coverage (ochre ≤ ⅓ of it) |
| Moss | `ROCK_OUTCROP_3D.C_MOSS` | 0x4f5a2a | Shaded and downward faces, inside joints, the base band and the skirt; 10–20 % coverage. Never on sunlit tops |
| Soil | `C_SOIL` | 0x2e2a22 | The skirt, ledge pockets, between apron tufts |
| Apron grass | `ROCK_OUTCROP_COLORS_3D.tuft.olive` / `.straw` | 0x7a8a3a / 0xa09050 | Straw-leaning (≥ 50 % straw) so the apron reads drier and thinner than the forest floor |
| **Bare grus** | **`ROCK_APRON_3D.C_GRUS` (new)** | **0x7e7668** | Bare columns. *Why new:* decomposed granite has to differ from three things: green grass, by value and by form (no tufts); burnt ash (`PALETTE.FIXED.ashTop` 0xb6afa5, much lighter), so bare and burnt stay distinguishable after the fire; and the faces (warmer, speckled). |
| Dust ring | `ROCK_REFUGE_3D.C_DUST` | 0x9a968c (keep) | Landing dust at the mouth |
| Fire-near soot | `GROUND_ART.ROCK_FIRE.soot` | 0x24211f | Base band next to burnt apron columns, ≤ 0.4 m high (High and Medium) |

**Delete or retire:**
- `C_LIP` and `LIP_DROP`: the "flat top is the sim surface" lip band no longer exists.
- `SHOULDER_*`, `BASE_OUT`, `FOOT_OUT`, `SKIRT_OUT`: these block-ring constants are replaced by the tor generator's own (with `.meta.ts` entries), and since decision 57 by the formation keys (`JAMB_SLOPE`, `LEAN_SLOPE`, `ROUGH`, `HERO_SUB_*`, `REST_SUB_*`, `PILE_SHARE`, `PICK_SALT`, `TRAIL_MAX`, `KNOLL_*`, `SHRUBS_*`, `TREES_*`, the knoll colours).
- `ROCK_FIT_3D.Z_MID`/`Z_HALF`: replaced by `FACE_Z`, `CRACK_DEPTH` and the def's `mass.depth`.

Each deletion needs a decision row (PM crit 8, 75). The rock rows of `valuePins.moved.test.ts` (`C_DUST`, `ROCK_FIT_3D`, `rockOutcrop C_TOP`) move in the value-pin commit (decision 13).

**Self-light** (`GLOW_*`):
- keep a small `aEm` on tops (≈ 0.25) and faces (≈ 0.15), so the granite holds its value under the fire-near grade;
- the base band gets 0.05;
- the interior gets **0**.
- Lower than today's 0.35/0.22, because the new albedo is lighter.

**Calm light vs fire light:**
- **Calm:** the sky and sun do the work. Tops are lighter and lichen-warm, faces are mid-grey, and the mouth is the darkest note.
- **Fire light:**
  - The apron's flames light the **lower 2 m** of the face warm through the existing fire point-light pool.
  - The outcrop takes the same fire-light clamp as props (M96-5): a gain multiplier of about 0.5 and luminance **below `QUALITY.*.bloomThreshold`**. Granite gets a warm rim, never salmon blobs.
  - The upper mass stays smoke-graded and cool, so the rock reads as **above** the fire.
  - The mouth gets no fire light past its light band. Front-row faces take a warm rim (`PALETTE.FIXED.rim`) from the side facing the fire: the "eyes catching light" moment.
  - After the apron burns, burnt columns go to the existing ash and stubble, and the adjacent base band soots (table above).

---

## 4. Followers going in

### 4.1 Timing (per animal, from its own sim `stateT` when it becomes `sheltered`)

The visual crawl-in **lasts exactly `REFUGE_KINDS.rock.CRAWL_S`** (2.0 s), read from the rule constant and never copied. If `CRAWL_S` is tuned within 1.5–2.5 s (PM crit 55), the picture stays honest. While any animal is visibly still in the opening, the rule is taking open exposure.

| Phase | Fraction of `CRAWL_S` | At 2.0 s | Motion |
| --- | --- | --- | --- |
| **Turn in** | 0–0.2 | 0–0.4 s | From its lane (x, z) to the threshold (`slot.x`, `FACE_Z + 0.4`). The gait continues and the yaw turns toward −z. |
| **Crawl** | 0.2–0.75 | 0.4–1.5 s | Through the opening to its slot depth: body lowered and heads down, at about 0.5× gait speed. Steps up onto ledges as small rises (never a hop arc). Over the sill: one small step. |
| **Turn and settle** | 0.75–1.0 | 1.5–2.0 s | Turns to face out (the final yaw is today's `FOLLOWER_POSES_3D.shelter.yaw`, −2.61 rad, three-quarters to camera), then settles into its species pose. |
| **Settled** | after `CRAWL_S` | > 2.0 s | Idle in the crack (§4.3). |

- **No render-side stagger at rocks.** Today's `(k % 6) × shelter.ht` delay is dropped for this kind. The stagger comes from the sim's arrivals (`DELAY_PER_SLOT` 0.32 s), so the visual and the rule agree. A six-animal line is fully settled about 3.6 s after the first arrival.
- **A straggler** arriving later (PM crit 25) does its own 2.0 s crawl in front of the settled group. That is the visual reason the window reopens.
- `FRAMING.SHELTER_HOLD_S` 2.2 already holds a pull-back long enough to see one crawl. No camera change.

### 4.2 Slots: where each animal ends up

Slots are computed from the def (`shelter`, `FACE_Z`, `CRACK_DEPTH`) in metres, so `rockFit`/authored rocks share them. All x stay within `[shelter.x0 + 0.3, shelter.x1 − 0.3]` (PM crit 41).

| Row | Depth from `FACE_Z` | Drawn floor | Capacity at ×1.0 scale | Who |
| --- | --- | --- | --- | --- |
| A (front) | 0.5 m | +0 | 5 | Rabbits first |
| B | 1.1 m | +0.25 | 4 | Deer first, then rabbits |
| C | 1.8 m | +0.5 | 3 | Deer overflow, rabbits |
| Side ledges (×2) | 0.6 m, at the jambs | +0.6–0.9 | 1 each | Owlets first |

- **Placement:** rows fill front to back, with species preference as listed. Within a row, x alternates from the centre outward, and row B and C slots sit offset half a slot from the row in front, so heads show **between** the heads in front ("theatre seating").
- **Overflow** (more than 12, or a larger actor scale): row spacing compresses toward 0.6 × body width. Animals may overlap at the body, but every head stays visible (PM crit 42). Nobody is placed outside the mouth or behind row C.
- **When the fox stands in the mouth** (it can stop there): no special case. Slots are behind the face, out of the fox's lane, so `PERCH.FOX_CLEAR` no longer applies at rocks.

### 4.3 Settled poses and what shows

| Species | Settled pose | Visible from the game camera | How it's lit |
| --- | --- | --- | --- |
| **Rabbit** | A loaf: crouched, forepaws tucked, facing out; ears up with today's twitch (`shelter.ear2/ear3`) | Head, both ears, eyes and upper chest. Flanks are hidden by the jambs and the paws by the sill | Row A sits in the light band with an eye catchlight and the warm fire rim. Rows B and C sit in shade, with ears silhouetted against the darker back wall |
| **Deer** | Lying (`fold` 1, `foldDrop`), neck up and head turned slightly toward the camera | Head, neck and ears over the row in front. Body hidden | Head in the light band's edge; the ear rims catch light |
| **Owlet** | Perched on a jamb ledge, feathers fluffed (a small scale bump of +5 %), facing out | Its whole face disc, both eyes and the head tufts; the body is half hidden by the jamb | The highest and nearest to the opening, so its large eyes are the brightest point in the crack |

- **Idle:** keep today's sheltered idles (ear twitch, the slow `shelter.hop` breathing bob) with their amplitude ×0.5, because they are under a lip. The danger shiver (`shelter.x2`, ears back with `refugeDanger`) is kept. It is the one in-crack sign that heat reached the mouth.
- **Shadows:** suppress the ground shadow and stage disc for animals sheltered in a rock (as `o.sink` does for water). The crack floor is already dark, and a disc on the terrain under a raised ledge would float.
- **Depth shade:** if a follower species' draw already supports a per-instance tint, darken row B to 0.8 and row C to 0.65. If it doesn't, **don't add a material path for this**: the interior value contrast is enough.
- **Carried owlet:** it dismounts at commit (sim, unchanged) with a short flutter-hop from the fox's back to the threshold, then follows the timing above.

### 4.4 After banking (until M9.99)

M9.99 builds the climb-out (D17). For this milestone:
- **Banked:** front-row heads lift and ears go up. Keep today's cheer, but cap its hop at 0.04 m × `Sr` (they're under rock), and add no turn-to-camera spin.
- **`escaping`** (it starts `ESCAPE_DELAY` 0.8 s after banking and lasts `ESCAPE_S` 3.5 s): at a rock, animals **must not use the stream's swim-downstream path**. Today `followerStates.shelter()` runs it for every kind, so the animals would "swim" across dry ground toward the camera. At rocks they hold their pose and ease 0.6 m deeper into the crack, and `shrink` goes to 0 over the last 0.6 s while they are in the dark. M9.99 replaces this.

### 4.5 Reduced motion

The crawl still plays (it shows game state, PM crit 48), as a smooth eased translate with no gait bounce. No breathing bob, no shiver, no cheer hop (ears still lift).

---

## 5. Effects

| Effect | Spec |
| --- | --- |
| **Heat shimmer at the mouth** (`rock.ts` glows) | Emitted only over `[shelter.x0 + 0.3, shelter.x1 − 0.3]`, at z `FACE_Z + 0.15`, rising from 0.2 m to `H_m` (not the span middle). Alpha `0.08 + 0.4 × smoothstep(0.02, 0.22, r.exposure)`. Tint: `PALETTE.FIXED.coolRing` → `hotRing` by the same smoothstep. `r.exposure` is the **rule value**: full open exposure during a crawl window, 0.25× after. So the shimmer is strong and hot exactly when an animal is still getting in with fire at the door, and faint once everyone is in (≤ 0.105). Particles: 6 on High, 4 on Medium and Low. A period ≥ 2 s per particle, so no flicker. Off under reduced motion (as today). |
| **Landing dust** | The ring plays at `(mouthMid, ground + 0.03, FACE_Z + 0.5)`, on the trail just in front of the sill, sized to the mouth: final radius `MOUTH_W/2 + 0.4`. Same 0.6 s ease and `C_DUST`. Fires on `refugeEntered` together with the stone scrape (PM crit 56). |
| **Refuge rings** (`refuge.ts`: bank sweep, bank pulse, failed ring, glints) | Re-centred on the mouth, at `FACE_Z + 0.5`, with `rx` from the **mouth** half-width + 1 m, not the span. On a 30 m rock today's span-sized ellipse would be a 30 m ring across the apron. Glints rise from the threshold up the face to `H_m + 1`. |
| **Apron fire: low and patchy** | Render-only, in `fire.ts`, for ground-layer columns in `[x0 − APRON_M, x1 + APRON_M)` of a rock. (1) Card height scales with the column's initial ground fuel and is clamped: `ch ≤ ROCK_APRON_3D.FLAME_H_MAX` (0.6 m) × `fuel0 / 0.40`. The existing "< 0.2 m is culled" rule then leaves the thinnest (bare-drawn) columns with **no flame card, only the ember glow strip and smoke**. That is "fire creeping through lichen crust", and it is what makes the line broken. (2) Sheet cards there use z ∈ [`FACE_Z` + 0.3, +0.8], so no card stands inside the opening. **Measured:** today's ground sheets reach about 2 m at I ≈ 0.25 (`h 1.4–2.2 × wildH × grow × (0.6 + 0.6·I)`). Without this clamp the apron fire would draw waist-to-head high and fail the exit test. |
| **No crown wall at the rock** (`fire.ts` `backWall`) | `backWall` draws 6–14 m cards at z −6 wherever the ground *or* canopy cell burns. At a rock that puts a wall of tall flame inside and above the outcrop: precisely the "crown fire at the rock's edge" the exit test forbids. Skip `backWall` columns in `[x0 − CLEAR_M, x1 + CLEAR_M)` of a rock. Scope it to rock zones only, so `renderParity` doesn't move (PM pins). The burning pines at the clearing's edge, 18 m out, stay. They are the contrast that sells the rock. |
| **Smoke** | Apron columns are low intensity, so they already emit thin smoke. It should read **pale and low** (toward `PALETTE.FIXED.smolderSmoke`), drifting downwind and up the face, never the dark plume of the crowns. If a smoke card's footprint overlaps the opening box while animals are sheltered, halve its alpha, so the faces stay visible. That's a "should": skip it if it needs a new smoke path. |
| **No cool glow in the mouth** | Considered (PM §4 allows one cue) and **rejected**. A glow would lighten the one area that must be darkest, and a magic-looking light is the opposite of D16's "the picture explains it". The animals' lit faces are the cue. |

---

## 6. States

| State | What the frame shows | Notes |
| --- | --- | --- |
| **Approach, far** (rock built at 160 m, first in frame at ≥ 25 m desktop / ≥ 12 m phone) | The clearing's gap in the trees, the pile's crowns or the knoll's crest | Refuge effects (120 m) are not live yet; nothing animates on the rock |
| **Approach, near** (≤ 25 m) | The mouth readable as a dark slot under its lip; the apron's thin grass and grus; the world marker over the mouth (§8) | `hint.rockAhead` may show (≤ 45 m) |
| **Committing / crawl-in** | The fox runs past at ground level, and followers turn off one by one and crawl in (§4.1). Dust ring and scrape at the mouth | `toast.shelteredRock*` on the first arrival (existing timing) |
| **Sheltered, calm** (front far) | Faces in the opening, ears twitching, the shimmer faint or absent, the apron unburnt | The marker's state is cool. Nothing on the rock is warm |
| **Sheltered, fire alongside** | A knee-high broken line crossing the apron, glow-only gaps on grus, pale smoke, a warm rim on the lower face and on the front-row faces; the pines burning tall at the clearing's edge; the summit grey above it all | The core exit-test frame. The fire line must be lower than the front-row heads |
| **Close call** (exposure > 0.18 during a crawl, survived) | The hot, strong shimmer at the mouth while the last animal is still in the opening; ears back and the shiver (not under reduced motion) | Then banked with `toast.closeCallRock*` |
| **Banked** | Sweep and glints at the mouth; front heads lift, ears up; then `escaping` eases them deeper and out of sight (§4.4) | `toast.bankedRock*`; existing SFX |
| **Failed** | The grey failed ring at the mouth (`PALETTE.FIXED.failedRing`); animals bolt out of the opening onto the trail (existing scatter) | `toast.failedRock` / `.sr` |

---

## 7. Tiers

> **Decisions 67, 69 and 71 supersede the facet, colour and triangle rows below where they differ:** hero/rest subdivisions 2/2 (High and Medium), 2/1 (Low) (decision 71: High's hero 3 → 2); colour is smooth vertex paint on every tier, with the shader detail on High and Medium only; the approved per-rock budget is pile 4,200 / 4,200 / 2,000 and knoll 6,000 / 6,000 / 3,400, plants (instanced forest tufts and shrubs) counted apart; up to 5 draw calls per visible rock (rock, worn patch, veil, instanced tufts and shrubs), plus the rock's own shadow draw on tiers that cast (plants cast none, decision 71). The authored look of the mockups is M9.982 (decision 72).

**One design per formation on every tier** (D13: Low may simplify, never redesign). The silhouette, boulder count and heights, the mouth, the lip, the slots and the apron pattern are identical on every tier. Only the detail changes.

| | High | Medium | Low |
| --- | --- | --- | --- |
| Boulder facets (decision 59) | Hero 2 subdivisions (320 faces), others 1 (80) | Hero 1, others 1 | Hero 1, others 0 (20) |
| Knoll rows, shrubs, conifers | 5, 7, 2 | 4, 5, 2 | 3, 3, 1 |
| Lichen and moss | Per-vertex blotches | Per-vertex, coarser | Per-face tint only |
| Apron tufts | `QUALITY.high.tufts` (4) per vegetated column | 3 | 2 |
| Soot band | Yes | Yes | No |
| Shimmer particles | 6 | 4 | 4 |
| Outcrop casts shadow | Yes, if props cast on that tier | Same rule as props | No |
| **Triangles per rock (decision 28's budget, each formation)** | ≤ 2,500 | ≤ 1,600 | ≤ 950 |
| **Draw calls added per visible rock** | 1 (≤ 2) | 1 (≤ 2) | 1 (≤ 2) |

- **Against the 950 manifest budget (decision 14):** Low meets it. High and Medium will likely exceed it. That is expected for a 20–30 m set piece and is reported, not gated. The engineer records the measured counts and, if they're above 950, writes the decision row proposing a `refuge` class budget for M16 A3. **My recommendation for that row:** 2,500 High / 1,600 Medium / 950 Low.
- **Manifest:** `refuge-rock.json` `heightM` 1.5 → **6** (the midpoint of `mass.height` 4–8, so a fitted authored rock lands at the typical size). The per-placement height still comes from the def. *Decision 73:* 6 → **9**, covering the measured lifted tops (≤ 8.95 m).
- **Fire cap:** the scene with fire alongside must stay inside each tier's overlay targets (PM crit 59, 61). The apron cards come out of the existing `flames` cap, and the clamp makes them smaller, not more numerous.
- **Build cost:** one mesh build per placement, no per-frame allocation in slots, shimmer or rings (PM crit 60).

---

## 8. HUD and UI

- **Distance pill:** `hud.nextRefuge.rock` / `.sr` count to **`shelter.x0`**, the crack's near edge (PM crit 51), not `x0`. The pill's existing rock glyph and style are unchanged. The 12-character limit with a 3-digit distance holds. No new HUD element.
- **World marker and "Rocks" label** (`refuge.rock.name`): centred on the mouth, at `H_m + 0.8` m, on the face just under the summit. It points at the door, not at the middle of a 30 m rock. It must not overlap the opening, so it never covers the animals' faces.
- **Inset:** it centres on the mouth (PM crit 45) and frames the opening plus about 4 m either side, so the heads read at the inset's minimum width (168 px). Check this in the review set (§10).
- **Hints:** `hint.rockAhead` (≤ 45 m, unchanged distance) and `hint.rockShelter` (the first shelter). No hint visuals beyond the existing hint chrome. No arrow or highlight on the crack: the dark opening and the marker do that work.
- **Toasts:** `toast.shelteredRock*`, `toast.closeCallRock*`, `toast.bankedRock*`, `toast.failedRock` / `.sr` keep the existing toast styling and announcer path. `toast.rockFull*` goes (decision 4).
- **Note for the copywriter:** the drawn feature is a **crack, or cleft, under an overhanging lip**, 2–2.5 m tall, which the animals crawl *into*. It is not a cave or a tunnel, and nothing stands "on" the rock. "Crack" matches the picture.

---

## 9. Accessibility

- **The shelter read is colour-independent.**
  - The opening is a **value** contrast (≥ 3:1, §2.3) with a distinct **shape** (the gap between leaning boulders, or the jambs and brow).
  - Occupancy is shown by **form**: heads and ears in the opening.
  - Bare patches differ from grass by **form** (no tufts) as well as value.
  - Danger at the mouth is shown by shimmer **amplitude** and animal **posture** (ears back) as well as the cool → hot tint.
  - All refuge state is also in the pill, toasts and announcements (existing paths, no new live region).
- **Reduced motion:** no shimmer, no bob, no shiver, no cheer hop, no new camera motion. The crawl stays as an eased translate (§4.5).
- **Reduced flash:** no new flashing source.
  - Fire light on the face and in the mouth follows the existing fire-light flicker limits.
  - The shimmer's per-particle period is ≥ 2 s.
  - The bank sweep and glints are the existing ones, re-centred.
  - Nothing on the rock changes luminance more than 3 times a second.
- **Contrast of actors in the crack:** front-row faces against `C_MOUTH` exceed 3:1 by construction. The existing actor rim and backdrop edge (no sticker halo, audit #1) stay as they are.
- **Touch and keyboard:** no new controls. The commit is "run past the crack", as at a stream.

---

## 10. Review set for the owner (decision 7) and the art director

Captured by the PM's shots script (crit 69–70), served on localhost from a gitignored folder. No images in git.

**Seeds and rocks:**
- **R1:** seed 6, first rock. It may move from x 730 because the span changes. The script finds it and records x before and after.
- **R2:** the shortest span with the lowest mass found among the `terrainParity` seeds 1, 7, 42 and 1234.
- **R3:** the longest span with the tallest mass among the same seeds.

The engineer records the seed and refuge id of R2 and R3 in the README.

**Owner page (before and after pairs, labels only: scene · tier · viewport · commit; no captions):**

| Scene | Moment (relative to the rock) | Rocks | High 1× | High 2× | Low 1× | Desktop 1280 × 720 | Phone 390 × 844 |
| --- | --- | --- | --- | --- | --- | --- | --- |
| (i) Approach | Fox 40 m before the near edge (`x0`) | R1 | ✓ | ✓ | ✓ | ✓ | ✓ |
| (ii) Calm, sheltered | Whole line settled (last `stateT` + `CRAWL_S` + 0.5 s), front ≥ 30 m away | R1, R3 | ✓ | ✓ | ✓ | ✓ | ✓ |
| (iii) Fire alongside | Line sheltered, front within 10 m of `x0`, apron burning at the mouth | R1, R3 | ✓ | ✓ | ✓ | ✓ | ✓ |

Camera: the game camera as it plays (`snapCamera` after a fast-forward, so the framing has settled). No debug free camera. "Before" uses the same relative moments on `c320d8f`'s boulder strip.

**Art-director close-ups (verdicts recorded in the QA report, PM crit 46; not on the owner page):**

| Shot | Moment | Rocks | Tiers | Scale | Viewports |
| --- | --- | --- | --- | --- | --- |
| C1 Crawl-in | Last arrival's `stateT` + 1.0 s (mid-crawl) | R1 | High, Medium, Low | 1×, 2× | Desktop |
| C2 Opening readability | (ii) and (iii), with the luminance boxes of §2.3 measured | R1, R2, R3 | High, Medium, Low | 1× | Desktop, phone |
| C3 Close call | A seed where the measurement script logged `failedInCrawl = 0` with a close call; the frame at peak exposure | Any | High | 2× | Desktop |
| C4 Failed | A seed from the script's failed list, 0.5 s after failure | Any | High | 1× | Desktop |
| C5 Inset | Rock offscreen with the inset live, sheltered, fire alongside | R1 | High, Low | 1× | Phone |
| C6 First sighting | The first frame the summit is in view (records the distance, PM crit 37) | R1, R2 | High | 1× | Desktop, phone |
| C7 Reduced motion and flash | (iii) with both on | R1 | High | 1× | Desktop |

**Pass for the art director:**
- the five reads of §1 hold in every shot;
- the opening contrast is ≥ 3:1 in C2 on every tier;
- the drawn apron flame is ≤ 0.6 m and broken in (iii);
- no tall flame sits on or over the rock;
- every sheltered animal shows at least its head in (ii) and (iii), including at phone scale;
- Low is visibly the same design as High.

If any read fails, fix it and regenerate before the owner sees the page.
