# Fidelity audit: Ember Run, the whole app

**Owner:** Design (art direction). **Date:** 2026-12-20. **Build audited:** the working tree at M4 (in progress).
**Method:**
- Screenshots: `docs/milestones/m3.7/screens/M-fix-*` (the shipped M3.7 look) and `docs/milestones/m4/screens/*` (M4 work in progress, 1× and 2× zooms).
- Code: `src/render/three/*`, `src/ui/*`.
- Docs: the M3.5 art bible, M3.6/M3.7 decisions, the M4 design spec.
- No fresh captures were taken. The existing set covers calm, fire approaching, crown fire, firebreak, stream, smoke, rock outcrop and burnt meadow.
- **Audio was reviewed from code only**, with no listening pass. Its items are flagged as needing ears.

**The bar** (GAME_DESIGN north star, docs/README.md fidelity gate): *nothing may look like a placeholder, a sticker or a children's drawing. Every asset is judged against the reference photos and the best piece already in the game.* The best pieces today are the **spruce/fir LOD0 trees, the big flame walls, the column smoke and the HUD panel typography**. Everything below is judged against those.

**Severity:**
- **P0:** the owner would call it placeholder. It blocks the USP.
- **P1:** clearly below the bar; a player notices it next to the best assets.
- **P2:** polish.

**Effort:** **S** ≤ 1 day; **M** 2–4 days; **L** a week or more (one engineer).

**Milestone, per the owner's rule:**
- **M4** only covers M4's own new assets: the deer, the owlet (carried and calling), the rock outcrop and the parent owl.
- **M4.5 Fidelity pass** covers the shared actor standard plus the top-ranked world, fire, UI and motion items.
- **Later** is only for genuinely low-impact items.

---

## Top 10, by impact on how the owner and a first-time player perceive quality

| # | Sev | Element | What's wrong | Fix (short) | Effort | Milestone |
|---|---|---|---|---|---|---|
| 1 | P0 | **Sticker halo on every animal** | A ≈ 5 px (1×) / 10 px (2×) cream ring around the fox, rabbits, deer and owlets in fire and smoke moods. It reads as stickers (`t1-deer-v2-3d.png`, `t2-rock-v2-fire-3d-zoom.png`, `t2-meadow-sheltering-3d.png`) | Replace it with a coat-tinted 1–1.25 px contour, warm and cool Fresnel rims, a contact shadow, and an adaptive backlit edge and backdrop. Re-gate with a perimeter probe. See actor-fidelity-spec §2 | L | **M4.5** |
| 2 | P0 | **Carried owlet** | A beige bump about 4 px tall buried in the fox's back. The M4 spec told it to be a "bump, not a rider" | Upright on the shoulders, facing forward, top 0.23 u above the back line, a ringed facial disc, eyes with catchlights, head stabilisation (actor spec §5.4 O1–O6) | M | **M4** |
| 3 | P0 | **Stream / water** | A flat blue ribbon with **vertical cut walls**, plus a black wedge where the terrain meets it (`M-fix-crown-fire`, `M-fix-firebreak`). The blue noise looks like a tiled texture; there's no bank, no wet edge, and no reflection of the fire. It reads as a hole in the level | §W1 below: sloped banks, a wet mud band, depth-tinted water, Fresnel sky and fire reflection, flow normals, foam at stones | M | **M4.5** |
| 4 | P0 | **Rock outcrop refuge** *(superseded by M9.98: the rock is now a granite tor with a sheltering crack, D16)* | A dark slab with a **white UI chevron stroke** round its top edges, and a duplicate small slab in front. It reads as a podium or game-board tile, not granite (`t2-rock-v2-*`) | Delete the white stroke. Stepped granite (3 tiers) with joint cracks, lichen (M4 spec), grass and moss skirt into the ground. The refuge reads from its occupants plus the cool light column (§W2) | M | **M4** |
| 5 | P0 | **Aspen / broadleaf crowns** | Clusters of **flat hexagon plates**. They're bright cut-outs in calm and **black hexagon blobs** when burnt (`t2-meadow-sheltering-3d`, `M-fix-*`). They're the most "clip-art" shape in the scene | Leaf-mass lobes (ico(1), 5–9 per crown, jittered, ±25% size), translucent backlight as on the spruces. Burnt state: bare branch skeleton plus a few charred leaf clumps, never solid black polygons (§W3) | M | **M4.5** |
| 6 | P0 | **Ash / burnt ground** | Smooth **salmon-pink smears**, with huge diagonal light streaks across them. Stubble is sparse dots. It reads as a gradient fill, not ash (`t2-meadow-sheltering-3d`, `M-fix-firebreak`) | Neutral ash (HSV sat ≤ 0.12, L 0.40–0.55 lit), fine mottling at 0.15 m and 0.6 m scales, charcoal stubble at 3× density with height variation, white-ash flecks. God rays are masked off the ground (#8) | M | **M4.5** |
| 7 | P0 | **Burnt trunks ("orange matchsticks")** | Charred standing trunks glow **solid orange** over their whole length (burnt meadow). It looks like neon poles, not embers | Charcoal `#1b1716` albedo. Emissive only in a **crack mask** (≤ 15% of the area, a vertical-crack noise), cooling over 10 s to ≤ 5% (as the M3.5 spec intended). Rim-lit by the fire (§W4) | S | **M4.5** |
| 8 | P1 | **God-ray streaks across the ground** | In calm and burnt-meadow shots, bright diagonal bands stripe the whole floor and foreground. It reads as a post-effect artefact, not light shafts in air (`M-fix-calm-forest`, `t2-meadow-sheltering-3d`) | Mask the rays by screen height and luminance source: no rays below the horizon line − 5% of viewH. Cap the ray weight at 0.12 HDR over the ground. Only smoke and air pixels catch shafts | S | **M4.5** |
| 9 | P0 | **Far forest rows and ridges** | Far trees are **pale beige triangle cut-outs** in uniform rows, and the ridges are flat single-value slabs (salmon in fire, flat grey in calm). It reads as cardboard theatre flats (`t3-smoke-3d`, `M-fix-crown-fire`) | Impostors with the real spruce silhouette (whorl edges) and aerial perspective toward blue-grey `#8a9aac` (calm) / plum-brown (fire). Three value steps by distance. Ridges get a forest-texture top band and a fbm value variation of ±8% (§W5) | M | **M4.5** |
| 10 | P1 | **Rabbits (and the beige cast in general)** | A beige ball with cone ears. In water it's an unreadable blob. The rabbit, deer and owlet are all one beige family | The agouti coat, ear rims, a white scut, a big eye with a catchlight, a half-bound gait (actor spec §5.2) | M | **M4.5** |

**Next tier** (all in M4.5): the flame ground cards (F1), the HUD's unlabelled score (U1), the toast and tooltip stacking (U2), the grass tufts (W6), the props (W7) and the fox (actor spec §5.1). The fox is P1 rather than P0 because, once the halo goes, it's the best actor.

---

## Full register

### Actors (detail in `docs/milestones/m4/actor-fidelity-spec.md`)

| ID | Sev | Element | What's wrong | Target reference | Fix | Effort | Milestone |
|---|---|---|---|---|---|---|---|
| A1 | P0 | Halo (all actors) | See Top 10 #1 | Firewatch characters: shape from value and rim light, no outline ring | Spec §2 (R1–R5), perimeter probe, halo deleted under §2.6 | L | M4.5 |
| A2 | P0 | Owlet, carried | See #2 | A real owl chick perched upright; owls' head stabilisation | Spec §5.4 O1–O6 | M | **M4** |
| A3 | P0 | Owlet, calling | It's a round ball with a squash; the face doesn't read | Owlet begging call: lean, beak open, tufts back | Spec §5.4 O6 (beak part, blink, puff) | S | **M4** |
| A4 | P1 | Deer v2 | Better, but the legs are sticks with no joints, a thin neck root, small ears, no throat patch, a flat coat. It reads as a cut-out | A white-tailed doe at trot | Spec §5.3 D1–D4 (M4), D5–D6 (M4.5) | M | **M4** / M4.5 |
| A5 | P1 | Parent owl | The wings are ellipsoid paddles; there are no primaries; it has no firelight rim | A great horned owl in a glide: fingered primaries | Spec §5.5 P1–P3 | M | **M4** |
| A6 | P1 | Fox | Primitive masses, hard threshold colour bands (the cream chest is a pasted patch), a 6-segment tail, a face with no catchlight, no head stabilisation | A red fox at gallop (Alto-level stylisation) | Spec §5.1 | M | M4.5 |
| A7 | P1 | Rabbit | See #10 | European rabbit, half-bound | Spec §5.2 | M | M4.5 |
| A8 | P1 | Swimming / soaked poses | The fox in the stream is a flat orange smear with a halo; a rabbit in water is a beige lump | Head and back line above the water, wake V, wet-darkened fur | Waterline cut via the clip plane (`y > waterY − 0.02`), a wake from the ring batch, soak darkening (exists) | S | M4.5 |
| A9 | P2 | Pixi 2D fallback actors | Ellipse-and-line drawings | — | Match the new colours, the owlet seat and the disc; no halo (spec §7) | S | **Closed: retired.** M9.975 deleted the 2D renderer, so there is nothing left to fix ([M9.975](milestones/m9.975/README.md)) |

### World

| ID | Sev | Element | What's wrong | Target / fix | Effort | Milestone |
|---|---|---|---|---|---|---|
| W1 | P0 | **Streams** | See #3 | **Bank:** slope 25–35° over 0.8 m, with no vertical faces (`terrain.ts` bank profile); a wet mud band 0.4 m `#2a2018`, darker by 30% at the waterline. **Water:** colour by distance from the bank (shallow `#5a7f72` → deep `#1d3a44`); Fresnel sky reflection (calm `#a8c0d0`, fire `#ff8a4a` × n); two scrolling normal maps from procedural noise (0.6 and 0.25 m/s along the flow); foam flecks at stones and at the bank edge; soft alpha at the bank via a vertex distance attribute. Remove the black terrain wedge (fill the bank-face gap) | M | **M4.5** |
| W2 | P0 | **Rock outcrop refuge** *(superseded by M9.98, see #4)* | See #4 | **Granite:** 3 stepped slabs, the top ±0.06 m undulating, vertical joint cracks (dark vertex lines) every 0.6–1.0 m, `ART.PROPS` granite plus lichen blotches (M4 spec). **Skirt:** grass tufts and a moss band where it meets the ground. **Remove** the white edge stroke and the floating front slab. Refuge state is shown by the cool column and the huddle, plus the existing refuge pill | M | **M4** |
| W3 | P0 | **Aspen crowns** | See #5 | Lobed leaf masses: per crown, 5–9 ico(1) lobes 0.6–1.1 m, value jitter, under-crown darkening, backlit translucency (re-use the `treeMaterial` term). **Burnt:** 4–6 branch cylinders plus 2 shrivelled clumps `#2a1c14`. Trunk bark: white with black lenticel bands (exists) | M | M4.5 |
| W4 | P0 | **Burnt trunks / charred trees** | See #7 | Emissive restricted to a crack mask; cooling glow (M3.5 §B.7 values); albedo `#1b1716` with a grey ash patina on the top faces | S | M4.5 |
| W5 | P0 | **Far forest and ridges** | See #9 | Silhouette impostors: 4 variants (spire, fir, broken, snag) with whorl-edged outlines; per-row values stepping +8% L toward the aerial colour; per-row hue jitter ±3°. Ridge fbm value, plus a top band of tree-tip noise (0.3–0.6 m) to kill the flat edge | M | M4.5 |
| W6 | P1 | **Grass and understorey** | Grass tufts are dark spikes like teeth or stubble, uniform in height; the shrubs are low-poly lumps | Blade clusters of 5–9 tapered blades (2 tris each), height 0.15–0.45 m, base dark `#2a3a22` → tip `#8aa04a` (calm). Wind sway phase per tuft (reduced motion: × 0.3). Shrubs: ico(1) lobes with leaf jitter, like W3 | M | M4.5 |
| W7 | P1 | **Rocks and props** | Grey octahedra with uniform facets, floating contact, the same value as the ground in fire | Rocks with a flat base sunk 0.05 m, moss on top faces (`ny > 0.6`), AO darkening at the base by 35%, 3 shape variants. Logs: bark ring caps, a broken end | S | M4.5 |
| W8 | P1 | **Ash ground** | See #6 | M3.5 §G.2 targets kept; add mottling and flecks; limit god-ray contribution (#8) | M | M4.5 |
| W9 | P1 | **Mid spruces, scorched** | Scorched whorls render as alternating **orange/black stripes** ("layer cake", `t2-rock-v2-calm-3d-zoom`) | Scorch is a smooth bottom-up wipe across the needle colour, with the whorl rims browning first (`rimK`), no banding. Cap scorch saturation at 0.55 | S | M4.5 |
| W10 | P1 | **Calm ground** | Bright repeated stripes from the rays (#8); the large-scale dark blotches look like stains | Fix #8; lower the blotch contrast by 40% and add a third frequency (litter at 0.2 m) | S | M4.5 |
| W11 | P1 | **Sky** | In fire, a flat purple-red band with no gradient structure; in calm a good gradient but no clouds | A 3-stop vertical gradient plus a slow fbm cloud layer (2 octaves, 0.004 rad/s drift), tinted by mood; under smoke, clouds lerp into the smoke colour | M | M4.5 |
| W12 | P1 | **Burnt-meadow refuge marker** | A saturated orange ellipse plus a white dashed ellipse: a UI shape lying on the ground | One soft ash-pale (`#e6e0d6`) dashed ring at α 0.6 (as the ash edge); drop the orange glow ring | S | M4 (it's an M4 asset, per owner rule) |
| W13 | P2 | **Calm haze** | The mid forest washes to beige under haze (`t3-smoke-3d`) | Haze toward blue-grey in calm; keep beige only when s > 0.2 | S | M4.5 |
| W14 | P2 | **Foreground trunks** | Fine; soft edge works | — | — | — |

### Fire and smoke

| ID | Sev | Element | What's wrong | Fix | Effort | Milestone |
|---|---|---|---|---|---|---|
| F1 | P1 | **Ground flame cards** | Low fire is **flat orange triangles / shards** lying on the ground (crown-fire and rock-fire shots), with no flicker structure | Flame cards with noise erosion (the alpha edge dissolves on two fbm octaves scrolling up at 1.2 m/s); a core-to-tip ramp (`#ffe7a8` → `#ff7a2a` → `#b0301a`); height variation 0.2–0.9 m; a 2–3 card cross per cell | M | M4.5 |
| F2 | P1 | **Tree flames** | Teardrop cards stacked on the whorls read like candles | Crown fire as 3–5 merged tongues per crown; flame height 1.2–2× the crown radius; lean with the wind; crown lit from inside (exists) | M | M4.5 |
| F3 | P2 | **Flame walls** | Good: the best fire asset | Keep; reference for F1 and F2 | — | — |
| F4 | P2 | **Smoke column** | Good volume; the edges are slightly soft-blob | Add a fine edge-erosion octave | S | Later |
| F5 | P2 | **Sparks / embers** | Fine since the M3.7 point-flash fix | — | — | — |

### UI

| ID | Sev | Element | What's wrong | Target / fix | Effort | Milestone |
|---|---|---|---|---|---|---|
| U1 | P1 | **Distance chip** | "421 m" with an **unlabelled "421"** beneath, which is the score. It reads as a bug | A label ("Score 421") in `fs-12` `--c-ink-2`, letter-spacing 0.04em, or move the score to the objectives panel. Tabular numerals (`font-variant-numeric: tabular-nums`) on every number in the HUD | S | M4.5 |
| U2 | P1 | **Tooltips and toasts** | Up to 3 dark pills at once (a centre tooltip plus 2 stacked toasts) in the same style: noisy, and they cover the play area (`t1-deer-close-3d`) | One toast stack only (max 2); the tooltip becomes the top item of the stack; toast width hugs the text (max 420 px); entry 200 ms `--ease-out` with a 6 px rise, exit 160 ms fade | S | M4.5 |
| U3 | P1 | **HUD panels** | Heavy opaque slabs (`rgba(15,20,24,0.85)`-ish) that block the world, which is the product | Glass panels: α 0.55 with `backdrop-filter: blur(10px) saturate(1.2)`, a 1 px inner highlight `rgba(255,255,255,0.06)`; keep a contrast ≥ 4.5:1 for text (verify against the worst bg, the fire) and a fallback to α 0.8 without `backdrop-filter` | S | M4.5 |
| U4 | P1 | **Icons** | Mixed visual weights: the deer glyph is a crude pictogram; the stroke width varies (1.5 vs 2 px); the owlet glyph's ring looks like a coin | One icon grid (20 px, 1.75 px stroke, round caps). Redraw the deer, rabbit, owlet, wind, stream and hourglass on it | M | M4.5 |
| U5 | P1 | **Refuge world marker** | A generic hourglass badge floating in the world | A refuge-type glyph (water drop, rock, ash) on the same grid; a countdown ring as a thin arc around it instead of a separate count bubble | S | M4.5 |
| U6 | P1 | **Title screen** | The wordmark is light-weight and wide-tracked; the How-to-play flyout covers it entirely; no depth or motion in the wordmark | Keep the M3.6 layout; offset the flyout to the right third at ≥ 992 px so the wordmark stays visible; a subtle ember drift (6 particles, reduced motion: none) around the logo | S | M4.5 |
| U7 | P1 | **Run-over, pause and settings screens** | Not in the screenshot set; they need the same close-up review | Run the fidelity gate on them in M4.5 (1×, 2×, mobile 390 px) | S | M4.5 |
| U8 | P2 | **"Fire N m behind" chip** | Fine; the double chevrons are a bit heavy | 1 chevron, animated by distance | S | Later |
| U9 | P2 | **Typography** | The system is consistent (`--fs-*` scale). The HUD caps labels are slightly over-tracked | Letter-spacing 0.12em → 0.08em on caps labels | S | Later |

### Motion

| ID | Sev | Element | What's wrong | Fix | Effort | Milestone |
|---|---|---|---|---|---|---|
| M1 | P1 | Actor gaits | Leg swing only; no spine flex, no head stabilisation, foot slide | Actor spec §3.4 and per-animal | (in A6–A7) | M4.5 |
| M2 | P1 | Camera | Dolly zoom fine; no subtle handheld drift in calm, so calm feels static | A 0.04° Perlin drift at 0.15 Hz in calm only (off under reduced motion) | S | M4.5 |
| M3 | P2 | Tree sway | Good | — | — | — |
| M4 | P2 | UI motion | Fine (M3.6 durations) | Align with U2 timings | S | Later |

### Audio (code review only; needs a listening pass)

| ID | Sev | Element | Note | Fix | Effort | Milestone |
|---|---|---|---|---|---|---|
| S1 | P1 | Owlet call (`owletChirp`) | Two falling peeps; it must sync to the new beak-open call pose | Trigger at call start (spec O6); add pitch jitter ±40 cents | S | **M4** |
| S2 | P1 | Animal foley | No deer footfalls or rabbit thumps; one footstep voice per surface | Per-species footstep voices (deer: hoof click + brush; rabbit: soft thump); trample rustle | M | M4.5 |
| S3 | P2 | Fire bed and music | Measured in M3.5 (levels ok) | A listening pass in M4.5 with a written verdict | S | M4.5 |

---

## Milestone summary

- **M4 (now, its own assets only):** A2, A3, A4 (D1–D4), A5, W2, W12, S1.
- **M4.5 Fidelity pass:** A1 (the halo replacement for all five actors), A6–A8, W1, W3–W11, W13, F1, F2, U1–U7, M1, M2, S2, S3.
- **Later:** A9, F4, U8, U9, M4 (UI motion).

**Suggested M4.5 order (dependencies first):**
1. A1 behind `?halo=0`, plus the perimeter probe. Every other item is judged with the halo off.
2. W1, W5 and W3: the biggest areas of placeholder pixels.
3. The #8 ray mask, W8 and W4: they're cheap, and fix the burnt-ground scenes all at once.
4. A6 and A7.
5. F1 and F2.
6. U1–U6.
7. W6, W7 and W9–W11.
8. Motion and audio.
9. Delete the halo (spec §2.6) and run the full art-direction gate.

---

## Status after M4.5 (2026-12-21)

The M4.5 items were worked through three art-direction gates. The final verdict is **SHIP WITH NOTED P1s**. The per-ID pass/fail is in `milestones/m4.5/art-review-2.md` (gates 2 and 3), and the carried-forward P1 list is in `milestones/m4.5/README.md`. The IDs not listed there as P1 are closed.

## Findings after M4.93 (owner, 2026-12-23)

The owner reviewed a wide calm view on **High** 3D (desktop, Retina, 389 m into a run) and found it below the bar. Close-ups passed in M4.5, but the wide calm scene was never gated. The scene fixes are **M4.94**, the trees **M4.95**, and a fresh audit of everything else is **M4.96**.

| ID | Sev | Element | What's wrong | Target / fix |
|---|---|---|---|---|
| W5 (reopened) | P0 | **Far forest and ridge crests** | The silhouette impostors and the tree-tip band are cut out in the shader with `discard`, so their edges stair-step at every tier: MSAA doesn't smooth them, and High's 1.5× desktop pixel ratio (decision #27) magnifies the steps | Soft, resolution-aware edges (`fwidth` coverage on every tier, alpha-to-coverage with MSAA); audit every other `discard` cut-out |
| W11 (reopened) | P1 | **Calm sky** | A flat dark navy with smeared streaks for clouds | A horizon-to-zenith gradient and soft cloud shapes |
| W13 (reopened) | P1 | **Calm haze** | Far layers fade to a cold grey unrelated to the sky, so there's no aerial perspective | Haze takes the sky's horizon colour |
| W15 | P1 | **Light direction** | No visible sun: no lit or shaded sides, no rim light; everything is the same brightness | A clear sun direction on ridges and trees, rim light on near trees |
| W16 | P1 | **Mid tree rows** | The same stacked-cone silhouette repeated across the screen | Vary height, density and gaps per row |
| W17 | P0 | **Near conifers** | Each branch is a flat six-triangle slab (about 620 triangles per tree at the nearest LOD), so a close spruce or fir reads as stacked cardboard: no needles, no depth, flat-lit facets | **M4.95:** layered drooping branch sprays of needle-cluster cards with soft needle-textured edges, rounded normals, gaps and depth between whorls; mid and far LODs as lighter versions of the same design. The M16 authored-pine trial (A4) must beat this |
| W3 (reopened) | P0 | **Aspen crowns** | The M4.5 fix made the crown 5–8 solid, lumpy icosphere lobes; up close it reads as green balls on a stick, with no leaves, gaps or light through it | **M4.95:** loose leaf clusters of small soft-edged leaf cards on visible fine branches, sky through the gaps, backlit translucency, leaf flutter in wind; burnt stage drops the leaves to a charred skeleton. Mid and far LODs as lighter versions. The authored aspen (M17, A5) must beat this |

**Status after M4.94 (2026-12-23):** W5, W11, W13, W15 and W16 are fixed in [M4.94](milestones/m4.94/README.md), pending the owner's before/after review. Still weak:
- The nearest ridge on Low is dark.
- Some crest-tip regularity shows at 1×.

Moved on:
- The aspen leaf-edge `discard` goes to M4.95, with the W3 rebuild.
- To M4.96: a fox drawn as a glowing orb in one paused mid-fire frame.
- To M4.96: ground that looks grey and ash-like in some calm frames.

---

## M4.96 audit (2026-12-23)

**Method.**
- **Build:** commit `9c470af`, which is M4.94 plus the haze fix. It was built from a clean worktree into `node_modules/.dist-m496` and served with `vite preview` at `127.0.0.1:4397`. Trees are out of scope because M4.95 is rebuilding them.
- **Script:** `scripts/m496-shots.mjs`, an adaptation of the M4.5 gate, M4.5 UI, actor and M4.94 shot scripts, driven through `?debug=1` and `window.__ember`.
- **Tiers and sizes:** High, Medium and Low, at 1280×720 @2× (desktop Retina) and 390×844 @2× (phone; High and Low).
- **Seeds:**
  - 1 (calm 60 m, mid-fire 389 m)
  - 2 (calm 120 m, mid-fire 200 m)
  - 3 (mid-fire 150 m; meadow backburn at 414 m)
  - 4 (actors calm and fire, about 1,100–1,260 m)
  - 6 (stream and rock scenes)
- **Scenes:**
  - Wide calm and wide fire.
  - Close fire, crown fire, fire stopped, firebreak and burnt ground.
  - The rock refuge, calm and in fire.
  - The stream, calm and in fire.
  - The meadow refuge.
  - Actor close-ups: fox, rabbit, deer, owlet and owl swoop.
  - Motion: three frames 0.25 s apart, calm and in fire.
  - Every UI screen: title, first run, How to play, Goals, Settings, HUD calm and in fire, pause, pause → Settings, run over.
- **Shots:** in `milestones/m4.96/screens/` (gitignored). The commands are in [`milestones/m4.96/audit-shots.md`](milestones/m4.96/audit-shots.md).
- **Camera settle:** each frame is captured by snapping the camera rig, running about 1.2 s of real frames, then pausing and hiding the pause, toast and debug overlays. A `STALE=1` pass reproduced the owner's "fox as an orb" frames without the settle (see M96-16).
- **Caveats:**
  - The crown-fire and fire-stopped captures in the backburn sequence missed their intended moment. The fire-stopped state was judged from the stream-in-fire, HUD-in-fire and motion-in-fire frames.
  - The host was heavily loaded (load average 11–26), so this audit makes no frame-time claims.

| ID | Sev | Element | What's wrong (screenshot) | Root cause | Target / fix | Effort |
|---|---|---|---|---|---|---|
| M96-1 | **P0** | **Burnt and backburn ash ground** | The meadow refuge and all post-fire ground read as a pale grey snowfield or concrete. Black stubble tufts look like spikes on snow, and fire light turns it pinkish-grey. The meadow (`a-meadow-high-2x`) is the worst: most of the frame is pale grey. The owner's "grey ash in calm frames" was the same cause, in `a-stale-*` | `terrain/ground.ts` colours burnt cells `C_ASH_TOP`/`C_ASH_FLOOR`, built from `ART.ASH.base` `0x9c9893` (`config.ts` about line 765), plus a faint self-light (`sl` 0.32/0.12, about line 341) and pale flecks of `0xe8e6e0`. Stubble at 3× density (`understorey.ts` `updateTufts`, `C_STUBBLE`) then sits at maximum contrast | Mostly charcoal ground (about `0x3a3734`–`0x4a4744`) with sparse mid-grey ash patches (no light grey) and about 70% fewer flecks, warmed toward ember near live edges. No self-light while the fire grade is up. With the darker base the stubble stops reading as spikes. Gate: the meadow shot must read as burnt earth, not snow, at all three tiers | M |
| M96-2 | P1 | **Heat shimmer (High)** | Whole background trees and ridges bend into S-curves far from any flame: the tree at x≈300 in `a-rock-fire-high-2x`, and `a-fire-stopped-high-2x`, `a-wide-high-s2-mid200-2x`, `a-crown-fire-high-2x` | `post.ts` `ShimmerShader` (about lines 143–170). The band runs from 16 m behind the fire front to 8 m ahead of it (`FIRE_FX.SHIMMER_BEHIND`/`SHIMMER_AHEAD`), and vertically from `uTop`−0.25 to +0.35 of the screen. The offset is 0.0016 × strength × a sum of two sines, about ±8 device px, at a low frequency (sin(y·90)). Set from `ThreeRenderer.ts` lines 749–758 | Only just above the flame tops, within about ±4 m in x, in a thin vertical band. Amplitude ≤0.0006, frequency 3× higher, weighted by flame-pass luminance so dark backdrop pixels don't move. Gate: no visible bending more than 2 m from a flame | S |
| M96-3 | P1 | **Flame ground sheets** | Flame bases end in a dead-straight horizontal line, so a fire line reads as cut-out paper sheets stood on the ground, most clearly in wide shots: `a-rock-fire-high-2x` (base at y≈910), `a-fire-close-high-2x`, `a-stream-fire-*`, `a-wide-high-s1-calm60-2x`. Visible at every tier | `fire.ts` ground cards (about lines 246–253) are planes at `gy − 0.1` with a constant z of −1.2/0.6. The sheet branch of the flame shader (`batch.ts` about line 131) cuts the base with `smoothstep(0, 0.06, uv.y + 0.02)`, a 6% hard step with no noise | Noise-erode and feather the bottom 15–20% of sheet cards (fbm-modulated `smoothstep(0, 0.2, uv.y + n)`). Jitter base height ±0.15 m and z ±0.3 m per card. Add a low, additive glow strip along the ground under the line, so fuel contact reads as glowing ground rather than an edge | M |
| M96-4 | P1 | **Carried ember** | The glow is an opaque orange disc bigger than the fox's head that hides the face, and at gameplay scale it reads as a free-floating orb. This is the live version of the owner's "fox as an orb": `a-fire-stopped-high-zoom-2x`, `a-wide-high-s2-calm120-fox-2x`, `a-actor-low-fire-2x`, `a-meadow-high-2x`. In `a-rock-fire-high-2x` the fox's head is hidden behind rabbits and only the orb shows | `actorsFx.ts` `carriedEmber()`: `glows.pushC(..., r*2, r*2, ...)` with r = 0.35·S at α 0.85 | Halo about r·0.8, α ≤0.45, offset to the mouth and drawn behind the head (z −0.05). Keep the bright core small. The face-light uniform does the rest | S |
| M96-5 | P1 | **Hot rocks and logs** | Boulders near the fire turn salmon-pink and blow out into low-poly blobs: `a-crop-hotprops-high-2x`, `a-fire-close-high-2x`, `a-stream-fire-*`, `a-actor-low-fire-2x`. Burning logs read as flat saturated orange-red slabs (`a-meadow-high-2x`). Carried M4.5 P1-4, still failing | `props.ts` (about lines 385–391) lerps toward `C_ROCK_FIRE`, capped by `ART.ROCK_FIRE`, but the fire point lights and bloom on flat-shaded Lambert push it past the cap. Logs use the `crack` emissive (`materials.ts` about line 164) at full-surface strength | Rocks go darker and sooty near fire and gain only a rim of warm light: clamp fire-light gain on props (a per-material multiplier of about 0.5) and keep their luminance below the bloom threshold. Logs: emissive only in the crack mask, with the base charcoal | S–M |
| M96-6 | P1 | **Far ground band** | The back terrain slope between the strip and the forest washes to pale grey-white in calm light and salmon in fire light, brighter than the trees on it: `a-burnt-high-2x` (y 550–650), `a-actor-medium-calm-2x`, `a-wide-high-s2-calm120-2x`, `a-actor-high-owl-2x` | `ground.ts` back floor (z −70…−3) lerps 25–65% to `colors.groundBody` (about line 381). Fog then adds the pale calm aerial colour at a grazing angle across a large flat area (probable; confirm with fog off) | Cap the floor's fog at the tree impostors' value and tint its aerial colour toward the darker horizon colour × 0.6, so the floor is never lighter than the trees standing on it | S–M |
| M96-7 | P1 | **Stream surface** | In fire light the foam is opaque white "paper/ice" chunks that grow huge near the camera (`a-stream-fire-high-2x`, `a-firebreak-high-2x`, `a-motion-fire-high-3-2x`, phone `a-stream-fire-high-m390`). Seen on a back slope, the whole stream reads as a white snow ribbon (`a-meadow-high-2x`, `a-rock-fire-low-2x`) | `terrain/water.ts` (lines 146–150): flecks come from world-space fbm in the constant `uFoam` `0xdfe8e4`, unlit and untinted by the fire grade, with no fade by distance or screen size | Tint foam by the scene's light and grade, cap its alpha at about 0.25, fade flecks with screen-space size near the camera, and thin them out at grazing angles. Calm water at gameplay distance passes | S |
| M96-8 | P1 | **Frame bottom** | A pale clear-colour band shows below the front apron (`a-crop-bottomedge-high-2x`, from `a-actor-high-calm-2x`, seed 4 at about 1,105 m, y 1410–1440). A regression of M4.5 W fix3 P1-3 | The front apron (`ground.ts`, header line 12) reaches +24 m. That isn't far enough when the terrain dips under a high camera | Extend the apron to +40 m, and set the renderer clear colour to the ground body colour so any gap is invisible | S |
| M96-9 | P1 | **Foreground trunk** | A hair-thin dark line runs the full height of the frame at x≈300/2560 (`a-crop-line-high-2x`, `a-ui-howto-2x`, `a-actor-high-calm-2x`; also the far left edge of `a-rock-fire-low-2x`) | `fgTrunk.ts` `fgTrunkScreenScale` narrows the trunk toward zero width at the edge of `FG_BAND` (0.66 + 0.12 ramp) instead of culling it | Cull when the scale is below 0.35, or fade opacity together with width | S |
| M96-10 | P1 | **Owlet and owl swoop** | At gameplay scale (about 12–14 css px) owlets read as brown mushrooms (`a-actor-high-calm-2x` x 1320/1415, `a-actor-medium-calm-2x`). The parent owl's swoop reads as a brown and white smear (`a-crop-owl-swoop-high-2x`, `a-actor-medium-calm-2x`) | `species/owlet.ts` (`scale: 1/1.5`, a rounded body with no facial features at distance). `actors.ts` `drawSwoop` (about lines 515 and 762) draws wings at low contrast with no readable shape | Owlet scale ×1.3, with ear tufts, a pale facial disc and two dark eye dots that survive at 12 px. Owl: a dark leading edge and visible primaries on the wings, and spread wings during the swoop | S–M |
| M96-11 | P1 | **Settings (title flyout)** | The "EMBER RUN" title and the menu text show through the panel, and the bottom is clipped with no sign it scrolls. Desktop `a-ui-settings-2x`, phone `a-ui-settings-m390`; pause → Settings is also clipped, with no affordance (`a-ui-pause-settings-2x`) | `ui/title.css` `.title-flyout` uses `--c-panel` (`rgba(13,22,28,0.90)`, `index.css` line 24) over high-contrast title type, plus `--blur-plate`. On phone the sheet backdrop is only `rgba(8,12,15,0.4)`. Both panels scroll (`overflow-y: auto`) but show no scroll cue | When a flyout or sheet is open: hide or dim the title block (`opacity 0.15`), or use panel α 0.97. Add a bottom fade mask with a scroll cue on scrollable panels | S |
| M96-12 | P2 | **Run-over card** | The stat grid is uneven: "SAVED BY YOUR BACKBURN" wraps to two lines, so the "RAN OFF" value sits lower than its neighbour (`a-ui-runover-2x`, `a-ui-runover-m390`) | `RunOver.tsx` and the `dialogs.css` stat grid: labels have no fixed line count | Shorter label ("BACKBURN SAVES"), or align values to the grid baseline. M4.96 if time | S |
| M96-13 | P2 | **Title screen** | The fox and rabbit walk behind the menu row, and the "Press Enter to play" hint and "·" separators are low contrast on the dark forest (`a-ui-title-2x`). On phone, How to play shows a hard white focus box around the heading and lists keyboard keys (`a-ui-howto-m390`) | `TitleScreen.tsx`, `title.css` (`.title-flyout` heading focus) | Keep actors on a lane below the menu, raise the hint to ≥4.5:1 contrast, use `:focus-visible` only for the heading, and show touch controls on coarse pointers. M4.96 if time | S |
| M96-14 | P2 | **Duplicate toasts** | "Soaked. Flames can't touch you." and "Soaked. Heat-proof for now." stack at the same time (`a-ui-hud-fire-2x`, `a-ui-hud-fire-m390`) | `game/feedback.ts` (about line 321): `soaked` is toasted with no `merged` callback, so a second soak event adds a new row with a different variant | Merge or drop a same-type toast within `UI.MERGE_WINDOW_MS` for `soaked`. UI-only. M4.96 if time | S |
| M96-15 | P2 | **Refuge glyph after "Fire stopped"** | A "failed" arrow glyph floats over the stream the fox is sheltering in while the HUD says "Fire stopped 8 m behind" (`a-ui-hud-fire-2x`, phone `a-stream-fire-high-m390`). The messages conflict | `render/three/overlay.ts` `STATE_GLYPH.failed` reflects the sim's refuge state (`stream:failed`) | Needs a design call on what "failed" means once the fire has stopped. Hiding the glyph while the fox is in that refuge is UI-only (M4.96 if time). Changing the sim state's meaning is out of scope → M13 (difficulty curve) | S |
| M96-16 | P2 | **Shot tooling: paused frames** | Frames captured after `__ember.advance()` show the camera still at spawn, so an ember glow sprite appears where the fox should be. This produced the owner's "fox as an orb" frames (`a-stale-*`) | `__ember.advance` steps the sim without rendering, and paused frames use animDt 0, so the camera rig never catches up | `advance` snaps the rig to the fox after stepping. Tooling only, not a player-facing bug. → M5 (test diagnostics) | S |
| M96-17 | P2 | **Low-tier smoke at the fire base** | On Low, two big soft white balls sit at the flame base by the stream, reading as fog blobs (`a-stream-fire-low-2x`) | Not isolated. Candidates: `smoke.ts` trunk puffs (the `lit` colour isn't dimmed for Low's single flame octave) or a steam puff at the water edge | Isolate, then grade the puffs into the smoke ramp. M4.96 if time | S–M |
| M96-18 | P2 | **Small spot-fire tufts** | Read as flat orange triangles or cones (`a-crop-hotprops-high-2x`, `a-rock-fire-high-2x`) | `fire.ts` small cards use `wildRamp` with a short, wide profile; at under 30 px the noise erosion isn't visible | Narrower cards, 2–3 per spot, staggered in height. Fixed alongside M96-3 if it's cheap | S |
| M96-19 | P2 | **Rock refuge crowding** | The refuge itself reads well, but every animal stacks into one overlapping clump on top (`a-rock-fire-high-2x`, phone `a-rock-fire-high-m390`) | Shelter slots come from the sim's refuge layout. The render-side spread is limited | → M22 (living wildlife): shelter poses and placement are wildlife behaviour | M |
| M96-20 | P2 | **Near foreground** | The bottom 30% of many wide frames is a flat olive, ochre or ash field with no detail (`a-burnt-high-2x`, `a-fire-stopped-high-2x`, `a-wide-high-s1-calm60-2x`) | No litter, debris or detail layer in the front apron rows | → M16.1 (forest floor and foreground), which owns undergrowth and foreground detail | L |
| M96-21 | P2 | **Fire stopped: the flames keep burning** | After "Fire stopped", the flame wall stands at full height on the bank until the cells burn out, so the moment has no visual beat (`a-stream-fire-high-2x`, `a-motion-fire-high-3-2x`) | Render follows the sim's cell intensity. There is no burn-down tail for a stopped front | A render-only collapse (cards shrink over about 2 s on stopped columns) and a steam puff at the bank. M4.96 if time | S–M |

**Priority order for M4.96:**
1. M96-1: the ash ground is the largest area of wrong pixels and the core of the meadow mechanic.
2. M96-2 and M96-3: the two things that make the fire look fake in wide shots.
3. M96-4: the "orb".
4. M96-5.
5. M96-6.
6. M96-7.
7. M96-8 and M96-9: cheap regressions.
8. M96-10.
9. M96-11.
10. Then the P2s marked "M4.96 if time": M96-14, -12, -13, -21, -17 and -18.

Re-run `scripts/m496-shots.mjs` (all tiers, desktop and phone) as the gate.

**Count:** 1 P0, 10 P1, 10 P2. Every P0 and P1 is render or UI only; none needs a sim change.

**What passes:**
- **Fox:** model, gait and run cycle, calm and in fire, at every tier. Rabbit and deer silhouettes read, including the deer's pale tan in fire light.
- **Rock refuge:** the mesh. **Meadow refuge:** its dashed boundary reads clearly (the ground inside fails, M96-1).
- **Calm water:** stream colour and banks at gameplay distance.
- **Calm scene:** sky, sun, clouds, haze and ridges from M4.94, at all three tiers.
- **Charred trunks:** the glowing cracks.
- **Smoke:** the plume over the main fire on High and Medium.
- **Embers:** drift embers in the air.
- **UI:** the HUD layout on desktop and phone (no overlaps at 390 px); title and How to play typography; Goals; the pause menu; the run-over hierarchy and buttons.
- **Motion:** calm and fire frame triplets show steady gait and camera, with no popping.
- **Tier differences:** Medium and Low drop shimmer, flame octaves and prop density as designed, with no tier-only breakage beyond M96-17.

**Status after M4.96 (2026-12-23):** M96-1 to -14 are fixed in [M4.96](milestones/m4.96/README.md), pending the owner's before/after review. Open P2s: M96-17, -18 and -21 (optional, not done). Moved: M96-15 → M13, -16 → M5, -19 → M22, -20 → M16.1.
