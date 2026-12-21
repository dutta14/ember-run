# M4.5 Fidelity gate: art review of the combined build

Reviewer: Art Director (author of `docs/fidelity-audit.md` and `m4/actor-fidelity-spec.md`)

Build: the combined working tree (A1 + A2 + W + T + U), uncommitted, built with `npx vite build --outDir node_modules/.dist-gate` and previewed on port 4337.

Capture script: `scripts/m45-gate-shots.mjs`. Evidence is in `docs/milestones/m4.5/screens/gate-*`, in three sets:
- 1280×720 at 1× (`-1x`);
- 1280×720 at 2× (`-2x`);
- 390 px mobile (`-m390`).

Logs: `gate-log-{1x,2x,m390}.txt`.

Conditions: the host load average was 30–130. One 2× page lost WebGL and fell back to the Pixi 2D renderer, so `gate-rock-calm-2x.png` is **2D and not valid 3D evidence**. The crown and actor runs at 2× were re-run once the load dropped. All other shots are 3D.

## Verdict: **FAIL. One fix round is needed before M4.5 can close.**

**14 PASS / 15 FAIL** across the 29 audit IDs in scope.

The UI track is shippable; it is the only track that lands at "high fidelity". The world still has four tells that read as placeholder:
1. the streams;
2. the orange "lava" ground under fire, with flat triangle flame cards;
3. the god-ray stripes painted across the ground;
4. the sticker halo, which is still on by default.

Any one of these breaks the USP in a screenshot. Every one of them is in frame in every fire shot.

---

## 1. Per-ID results

| ID | Result | Evidence | Finding → fix (concrete) |
|---|---|---|---|
| **A1** Halo | **FAIL** | `gate-actor-halo1-fire-fox-2x.png`, `gate-burnt-2x.png`, `gate-hud-fire-m390.png`, `gate-actor-halo0-fire-fox-2x.png`, `A1-after-probe.txt` | With the default halo on, every fire and smoke frame shows cream 4–6 px sticker rings; on mobile the fox reads as a white cut-out. The probe fails 20/20 cells with the halo off (median 2.0–3.3) and with it on (2.5–3.8). With `?halo=0`, the actors *look* better than with the halo on (lit, not stickered), but they fall below 3.0:1 against brown ground in fire. → See §3. |
| **A4** Deer D5–D6 | **FAIL** | `gate-actor-halo0-calm-deer1-2x.png`, `gate-actor-halo0-smoke-deer2-1x.png` | Deferred (A2-8). At 2× the deer reads as a **cream barrel on four dowels**: the torso is one pale value, the legs are uniform cylinders with no hock or knee break, and there is no throat patch. Fix: torso albedo `#8a5a3a` (back) → `#c9a27a` (flank), belly `#e8dcc8` only below 35% of the body height; legs taper 1.0→0.45 with a joint offset of 0.08 m at the hock; ears ×1.3; neck root radius ×1.4. |
| **A6** Fox | **PASS** | `gate-actor-halo0-fire-fox-2x.png`, `gate-actor-halo0-calm-fox-1x.png` | The silhouette, tail, cream-belly blend and pose read at 2×. Note: the leg value equals the body value in fire, so add a dark sock (`#2a1a14`) on the lower 40% of the legs. |
| **A7** Rabbit | **PASS** | `gate-actor-halo0-fire-rabbit1-2x.png`, `gate-actor-halo1-fire-rabbit2-1x.png` | The half-bound and ear read are correct. Note: the flank is too pale in fire, at the same value as the halo, so lower its albedo L by 10%. |
| **A8** Swim / soaked | **FAIL** | `gate-crown-fire-2x.png`, `gate-stream-calm-zoom-1x.png` | Deferred. The fox stands *on* the water with no waterline; the "wake" is a thin white selection ellipse. Fix: a clip plane at water y + 0.02 m that hides the body below about 55% of its height; a wake V of 2 additive quads at 30° and 0.6 m length, α 0.35, scrolling at 0.4 m/s; the soaked tint (albedo × 0.75, roughness 0.35) only while in the water. |
| **W1** Streams | **FAIL** | `gate-stream-calm-zoom-1x.png`, `gate-stream-fire-2x.png`, `gate-crown-fire-2x.png` | Vertical bank faces are still present; a black wedge/notch sits on the right bank beside the marker; the edges are stair-stepped. Calm water is milky grey (Fresnel sky dominates) with no teal depth. In fire it becomes a uniform **pink-orange slab**, and on a failed refuge it goes flat grey ("asphalt"). Fix: bank slope ease 35%→70% over 0.8 m with no faces steeper than 40°; close the bank seam (the wedge is a missing skirt quad, so add a 0.3 m skirt down to y −0.4); Fresnel clamp max 0.35; depth colour `#1f4a4a` at ≥0.3 m mixing 0.6; fire tint on the water capped at 0.35 (add, not replace); failed-refuge = desaturate 30% + L −10%, never grey; edge alpha feather of 0.25 m with a wet-mud band of 0.4 m `#2a2018`. |
| **W3** Aspen crowns | **FAIL** | `gate-calm-forest-zoom-1x.png` (calm OK), `gate-burnt-zoom-1x.png`, `gate-crown-fire-2x.png` | The calm lobed crowns pass. **Burnt** crowns are dark-brown broccoli lobes; the skeleton barely reads. Fix: burnt = lobes scaled to 0.25 and α 0 above burn 0.7, leaving the 4–6 branch cylinders (r 0.03–0.06 m) with an ember crack mask at 0.4 intensity. |
| **W4** Burnt trunks | **PASS** | `gate-burnt-zoom-1x.png`, `gate-firebreak-stopped-zoom-1x.png` | Charcoal albedo with thin crack embers. Good. |
| **W5** Far forest / ridges | **FAIL** | `gate-calm-forest-1x.png`, `gate-burnt-2x.png` (top right) | The far impostor rows are still pale beige/white triangle cut-outs; in smoke the ridge band goes near-white, so it reads as paper. Fix: aerial lerp per row capped at 0.55 (now ≈0.8); the row value step stays at +8% L, but the base is L −25% in calm; the haze weight on impostors ×0.6; under smoke, clamp impostor L ≤ the sky L at the horizon −0.08. |
| **W6** Grass | **PASS** | `gate-calm-forest-zoom-1x.png`, `gate-crown-fire-2x.png` | Blade clusters read and the heights vary. |
| **W7** Rocks | **PASS** | `gate-rock-calm-zoom-1x.png`, `gate-burnt-2x.png` | The rocks are grounded, mossy on top, with AO at the base. The refuge granite is stepped but acceptable. |
| **W8** Ash ground | **FAIL** | `gate-firebreak-stopped-zoom-1x.png`, `gate-firebreak-fresh-1x.png` | The base is a neutral grey-white with mottling, but it is **striped by god-rays** and **pink-tinted** by the fire grade. Fix: on ash, the ray contribution is ×0; the grade tint on ash is ≤0.25 (a luminance mask on the ash albedo); fleck density +50%. |
| **W9** Scorched mid spruces | **FAIL** | `gate-crown-fire-2x.png` (centre spruces), `gate-fire-approach-1x.png` | The orange/black whorl layer-cake remains. Fix: the scorch wipe uses the world-space height (`y / treeH`) with a smoothstep width of 0.35, not per-whorl `uv.y`; the ember rim at the wipe front is 0.08 high, intensity 0.6. |
| **W10** Calm ground | **FAIL** | `gate-calm-forest-1x.png`, `gate-calm-forest-2x.png` | Bright diagonal ray stripes still band the ground (also on ash and in fire). Fix: the ray groundCap goes 0.05→**0**; mask the rays to screen-space above the horizon line + 5% (they belong in the air, not on the floor); the blotch contrast stays at the current −40%. |
| **W11** Sky | **FAIL** | `gate-calm-forest-1x.png` (calm clouds OK), `gate-crown-fire-2x.png`, `gate-burnt-2x.png` | The calm sky passes. The fire sky is still a flat magenta/purple band with a hard edge where it meets the smoke. Fix: fire sky = 3 stops (zenith `#2a0d18`, mid `#6b1e1a`, horizon `#c0461e`); clouds still visible at fbm α 0.35, lit from below by the fire colour; the purple hue drops to ≤ 345° (no magenta). |
| **W13** Calm haze | **PASS** | `gate-calm-forest-1x.png`, `gate-smoke-1x.png` | Blue-grey in calm. Slightly over-washed; take haze density −10%. |
| **F1** Ground flame cards | **FAIL** | `gate-fire-ground-zoom-1x.png`, `gate-burnt-2x.png`, `gate-crown-fire-2x.png` | Flat salmon triangle shards on the ground; under the front sits a **saturated orange "lava" plane** with a hard diagonal edge (`gate-burnt-2x`, bottom left). Fix: kill flame cards under h 0.2 m; erosion noise threshold 0.35→0.5 with a 0.15 soft edge; the ground glow is capped at sat 0.6, α 0.5, with a 2 m radial falloff per burning cell (no rectangular coverage); add 0.08 Hz flicker on intensity ±15%. |
| **F2** Tree flames | **FAIL** | `gate-crown-fire-2x.png`, `gate-burnt-1x.png` | The merged tongues on the aspens work (`gate-burnt-2x` left). The spruce whorls still show teardrop "candles" stacked up the trunk, and one giant single orange cone appears in `burnt`. Fix: per crown, 3–5 tongues sharing one noise field; no per-whorl cards on non-backburn trees; tongue height 1.2–2× the crown radius, capped at 2×; a lean of 0.25 × wind. |
| **U1** Distance chip | **PASS** | `gate-crown-fire-2x.png`, `gate-hud-fire-m390.png` | "Score 487" is labelled. |
| **U2** Toasts | **PASS** | `gate-crown-fire-2x.png` | One stack, max 2. |
| **U3** HUD glass | **PASS** | `gate-burnt-2x.png`, `gate-hud-calm-1x.png` | Glass reads over the sky and fire; worst contrast 5.05:1. See N4 for the mobile overlap. |
| **U4** Icons | **PASS** | `gate-hud-fire-2x.png`, `gate-hud-fire-m390.png` | One grid and stroke. |
| **U5** Refuge marker | **PASS** | `gate-crown-fire-2x.png` | Droplet glyph + arc ring + badge. The 2D fallback still draws the hourglass (`gate-rock-calm-2x.png`), so port it. |
| **U6** Title | **FAIL** | `gate-title-1x.png`, `gate-title-howto-1x.png`, `gate-title-howto-m390.png` | The flyout no longer covers the wordmark. Remaining problems: the wordmark is still light-weight and wide-tracked; the "RUN" gradient goes orange→grey-lilac (muddy); the ember motes are effectively invisible (3 tiny dots); "M sound" has no keycap while every other key does; "Press Enter to play" is duplicated with the flyout open; the lower third is empty flat green/black. Fix: wordmark weight 700, tracking 0.02em; gradient `#ffb46b`→`#e8552a` (no cool stop); motes count 24, size 2–4 px, α 0.6–0.9, rise at 12 px/s; add an `M` keycap; hide the duplicate CTA while the flyout is open; add a foreground ground strip (a grass silhouette row) at 18% height. |
| **U7** Run-over | **PASS** | `gate-runover-1x.png`, `gate-runover-2x.png`, `gate-runover-m390.png` | Clean hierarchy at all three sizes. Pause/settings were not captured this round, so check them in the fix round. |
| **M1** Gaits | **PASS** (conditional) | Stills + unit tests (foot-slide) | No foot-slide is visible in the crops. Motion still needs a video check. |
| **M2** Camera drift | **PASS** (conditional) | Code-only (decisions.md) | Can't be evidenced in stills. |
| **S2** Animal foley | **FAIL** | decisions.md A2-8 | Deferred. |
| **S3** Listening pass | **FAIL** | decisions.md S-3 | Measured only (AMB_TRIM +4, MUSIC.TRIM −8.5); the audit requires a written listening verdict. Fix: a 10-minute listening pass on headphones + laptop speakers, written up in decisions.md. |

---

## 2. New issues from combining the tracks

| # | Pri | Issue | Evidence | Fix |
|---|---|---|---|---|
| N1 | P0 | **Lava ground plane**: T's fire ground glow plus W's ground grade produce a saturated orange rectangle with a hard diagonal edge under any burning area | `gate-burnt-2x.png`, `gate-hud-fire-m390.png` | Apply the F1 fix. Also multiply the glow by (1 − ash mask) so the ash stays grey. |
| N2 | P0 | **Water picks up the full fire grade** (W water × T fire light) → a pink slab | `gate-crown-fire-2x.png`, `gate-stream-fire-2x.png` | Water receives a fire-light additive ≤0.35 and keeps its depth colour; see W1. |
| N3 | P1 | **God-rays (T) over the new ash (W)**: stripes across the firebreak | `gate-firebreak-stopped-zoom-1x.png` | Same as the W10 fix: ray groundCap 0. |
| N4 | P0 | **Mobile HUD overlap**: the right stats panel (Following/Saved/Gust) overlaps the left meter panel and covers "100%" | `gate-hud-fire-m390.png` | At ≤480 px, stack the stats under the distance chip as a single row (`gap 12px`, fs-14), or wrap the meters panel to full width with the stats row below it; the panels must never intersect. |
| N5 | P1 | **Fire chip sits in the play area on mobile** ("Fire 3 m behind" at 50% height) | `gate-hud-fire-m390.png` | Pin it at top: 128 px on mobile, under the HUD. |
| N6 | P1 | **Sparks-jump arc** renders as a string of glowing pearls | `gate-fire-approach-1x.png` | Use stretched streak sprites (length 3–5× width, velocity-aligned), α falloff of 0.4 s, and no evenly spaced pearls. |
| N7 | P1 | **Carried owlet** = two beige round heads on the fox's back; no read as an owl | `gate-actor-halo0-calm-deer1-2x.png`, `gate-actor-halo0-smoke-owlet1-1x.png` | Add ear tufts (2 cones, 0.04 m), a facial disc 15% lighter, dark eyes with a catchlight, and grey-brown body `#7a6a58` (not cream); one owlet per carry slot, offset 0.06 m. |
| N8 | P2 | Grey ellipse blob at the bottom-right edge of calm frames, plus a pale foreground lip along the bottom edge in fire | `gate-calm-forest-1x.png`, `gate-hud-fire-m390.png` (bottom) | Near-camera terrain/fog card edge: extend the foreground ground skirt by 4 m toward the camera, or cull it. |
| N9 | P2 | The 2D fallback (Pixi) still uses the M3 art (hourglass marker, flat vectors) | `gate-rock-calm-2x.png` | Port the U5 glyph to 2D; the rest is acceptable for a fallback. |
| N10 | P2 | In smoke the far ridge band goes near-white (W haze × T smoke) | `gate-burnt-2x.png` | See the W5 smoke clamp. |

---

## 3. Halo decision

**Decision: the halo goes OFF by default in the fix round and is deleted once the probe passes twice.** The halo-on frames are the single worst fidelity tell in the build (`gate-actor-halo1-fire-fox-2x.png` vs `gate-actor-halo0-fire-fox-2x.png`). With the halo off, the animals look like lit creatures; they only fail on *measured* value separation in fire and smoke, which the look settings can fix without an outline.

Required changes to pass the perimeter probe (≥90% ≥3.0:1, median ≥3.5) with `halo=0`:

1. **Ground value under the run strip (W).** In fire, darken the ground albedo in a 1.5 m band around the actor lane by **15% L** (the contact zone, a feathered 0.5 m edge). This is what Firewatch does: a dark stage under a light actor. It is the biggest single lever; the probe's outer 4–10 px band is mostly ground.
2. **Rim (A1).** Warm rim intensity `[0.4, 0.9, 1.25]` → **`[0.4, 1.2, 1.6]`**; pow `[2.4, 2.2, 2.0]` → **`[2.4, 2.0, 1.8]`** (wider rim in fire). The cool rim is unchanged.
3. **Per-species body lift (A1/A2)**, replacing the global lift `[0.2, 0.25]` and cap 0.25:
   - fox **0.20**;
   - rabbit **0.28**;
   - deer **0.28**;
   - owlet **0.30**;
   - cap **0.30**.
   The rabbit and deer have mid-brown coats that sit at the ground value; the fox's saturation already separates it.
4. **Backdrop (A1).** Turn it on in **all** moods (calm included) when the measured local contrast < 3.5:
   - α cap 0.4 → **0.5** in fire/smoke and **0.3** in calm;
   - size 1.6 → **1.8**;
   - colour = ground L −0.12 (a darkening disc, never a light one).
5. **Fire background L (A1).** Replace the constant `fireBgL [0.06, 0.16, 0.12]` with an async readback of the real ground L behind each actor, sampled every 10 frames from a 1/8-res buffer. The constants are why the backlit term undershoots.
6. **Contour (A2-7).** Fix the skinned normals so the contour (px `[1.0, 1.25]`) follows the deformed silhouette; then raise k from 0.22 to **0.30** in fire only.
7. **Coat values (A2).** Lighten the fox coat by **+8% L** only on the dorsal plane (the top 30% of the body), so the back reads against dark trees.

Acceptance: `HALO=0 TIERS=high` probe ≥18/20 cells pass on two separate runs on an unloaded host. Then delete `halo` from config, shaders and `?halo` parsing.

---

## 4. Prioritised fix list (one round)

### Track A (actors)
1. **P0:** apply the halo-off settings in §3 (rim, per-species lift, backdrop in calm, readback fireBgL, contour normals); default `halo=0`; re-probe.
2. **P0:** A8 waterline clip at y + 0.02 m, wake V (2 quads, 30°, α 0.35), soaked tint ×0.75 only in water.
3. **P1:** deer D5–D6 (coat zones, tapered jointed legs, ears ×1.3, neck root ×1.4).
4. **P1:** owlet read (ear tufts, facial disc, `#7a6a58` body) for both carried and calling owlets.
5. **P2:** fox leg socks `#2a1a14`; rabbit flank L −10%.

### Track W (ground, water)
1. **P0:** W1 streams: close the bank seam (skirt), slope ease 70%, Fresnel ≤0.35, depth colour `#1f4a4a`, fire additive ≤0.35, failed = desaturate 30% (not grey), edge feather 0.25 m + mud band.
2. **P0:** ground contact-zone darkening of 15% L (feeds the A1 probe).
3. **P1:** W5 impostors: aerial lerp ≤0.55, base L −25% in calm, haze ×0.6, smoke clamp.
4. **P1:** W8 ash: ray contribution 0, grade tint ≤0.25, flecks +50%.
5. **P2:** foreground skirt/blob (N8); haze density −10%.

### Track T (trees, sky, fire)
1. **P0:** god-ray groundCap 0 + a screen-space mask above the horizon (W10, W8, N3).
2. **P0:** F1: remove cards under 0.2 m, erosion 0.5/0.15, ground glow sat ≤0.6, α ≤0.5 with a 2 m radial falloff per cell × (1 − ash) (fixes N1).
3. **P1:** W9 scorch wipe in world height, smoothstep 0.35.
4. **P1:** F2: 3–5 merged tongues per crown, no per-whorl candles on non-backburn trees.
5. **P1:** W11 fire sky with 3 stops (`#2a0d18` / `#6b1e1a` / `#c0461e`), clouds α 0.35, hue ≤345°.
6. **P1:** W3 burnt aspen: lobes fade out above burn 0.7, skeleton visible.
7. **P2:** sparks as velocity streaks (N6).

### Track U (UI)
1. **P0:** mobile HUD overlap at ≤480 px (N4).
2. **P1:** fire chip at top: 128 px on mobile (N5).
3. **P1:** title: wordmark 700 / 0.02em, warm-only gradient, visible motes (24 × 2–4 px), `M` keycap, no duplicate CTA, foreground strip.
4. **P2:** port the U5 glyph to the Pixi fallback (N9); capture pause/settings in the next gate.

### Audio (owner: A2/S)
- S2 per-species foley.
- S3 written listening pass.
