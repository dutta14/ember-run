# M9.98: A rock refuge that makes sense

**Status:** ✅ closed (local commits) · **Branch / merge:** `game/m9.98` · no PR yet: one PR with M9.982 once the authored rocks land, nothing pushed until then ([decision 70](decisions.md)) · **Record:** full (players see a new outcrop and shelter, and the refuge's rules change; [decision 1](decisions.md)) · adds [physics-note.md](physics-note.md) from the physics consultant

## Scope

The rock refuge becomes a believable outcrop, still procedural. A 20–30 m granite mass rises beside and behind the trail into the scenery, where it reads as a landmark from a distance. A shelter crack opens at trail level; the followers crawl into it when they commit, and it protects them. Around the rock, a sparse apron of thin soil, grass and lichen burns low and patchily, never in the crowns. The rules follow the picture: the shelter cuts most of the radiant heat, so the danger is arriving late with the fire alongside. The physics consultant retunes the heat numbers and sets the banking band.

**Out:**
- after-banking climb-down (D17, M9.99);
- the authored rock (M16 A3);
- the "rising heat tick" sound from the design doc (never built; not needed to explain the refuge);
- studio tuning of the rock's look (S5).

**Exit test:** In a side-by-side screenshot, the owner can say why the animals survive at the rock without being told. Followers visibly go into the shelter. The fire around the outcrop is low and patchy, never a crown fire at the rock's edge. Seeded runs: rock refuges bank at a rate within the physics consultant's band of streams. Each tier holds the frame target from the M9.8 overlay.

## Kickoff checks

| # | Conflict or question (R8) | Resolution |
| --- | --- | --- |
| 1 | Should it stay? (AGENTS.md) | Owner: keep it and rebuild it (D16). [Decision 2](decisions.md) |
| 2 | Layout: the fox climbing a 20–30 m rock vs running past it | Owner: the trail runs along the outcrop's foot and the shelter crack opens at trail level. The fox runs past at ground level; followers peel off into the crack. [Decision 3](decisions.md) |
| 3 | Capacity 4 ("the rocks are small") vs a big outcrop | Owner: the same as a stream (the whole line). [Decision 4](decisions.md) |
| 4 | The heat rule | Owner: the shelter mostly protects; the danger is the approach and arriving late; the physics consultant sets the numbers and the band; it still banks once the fire front passes. [Decision 5](decisions.md) |
| 5 | The row says "GOLDEN re-pinned", but GOLDEN covers runs only up to 340 m and rocks start at 600 m | Owner: re-pin the terrain parity pin (and late-game parity, if rocks appear in it), each in its own commit with a diff. If GOLDEN moves, stop and ask. [Decision 6](decisions.md) |
| 6 | Merge gate | Owner: he signs off on a before-and-after side by side on localhost before merge. [Decision 7](decisions.md) |
| 7 | Nothing measures banking by refuge kind (`scripts/agents/run.mjs` reports whole-run totals) | A per-kind banking measurement is added for the band and the exit test. [Decision 8](decisions.md) |

- **Polish items that fit here:** none. (P1, burn-down after the fire passes, names M12; the apron's low fire is in this scope.)
- **Research requests:** none open for this milestone.
- **Research prerequisites:** none.

## Plan

1. Architect: [architecture.md](architecture.md). Physics consultant: [physics-note.md](physics-note.md) (heat rule, apron fire, band).
2. PM spec, then the design spec (with art direction) and copy.
3. Game engineer: the work packages in architecture §4.
4. Game QA engineer and code review in parallel, then the engineer's fix pass.
5. The owner's side by side on localhost, then the research closeout and this README's closeout.

## Evidence

Machine for frame readings: macOS, headless Chromium (ANGLE Metal), 1280×720 at DPR 2, seed 6, rock id 2, the M9.8 overlay. Scene (a) calm at the rock, (b) the fire alongside. Outputs are local under `scripts/out/m998/` (gitignored).

### WP-1 and WP-0: measurement and baselines (main at `c320d8f`)

| Check | Baseline |
| --- | --- |
| Per-kind bank rates (`node scripts/m998-bank-rates.mjs`, seeds 1–200, autopilot; `4f8ff12`) | Rock **98.4 %** (419/426) · stream **54.0 %** (842/1,560) |
| Frame budget overlay p50 / p95 ms, `timeRender` p50, draws / triangles | High (a) 16.7 / 33.3, 26.1, 56 / 121,606 · (b) 16.7 / 33.4, 26.8, 69 / 120,032. Medium (a) 16.7 / 16.7, 18.4, 48 / 72,518 · (b) 16.7 / 16.8, 19.6, 61 / 72,068. Low (a) 16.7 / 16.8, 13.2, 30 / 28,296 · (b) 16.7 / 16.7, 15.3, 42 / 29,608. High's p95 was already over before this milestone |
| 3D load path (`gzip -9`) | `index` + `ThreeRenderer` = **373,408 B** |
| Hubs | `loop.ts` 239, `ThreeRenderer.ts` 197 |
| Unit suite | 160 files, 3,460 tests |
| "Before" shots (`scripts/m998-shots.mjs side`, `0f7a6b2`) | 18 shots: desktop and phone (844×390), 1× and 2×, calm and fire, `scripts/out/m998-side-by-side/before/` |

### WP-2: the sim (tests first)

| Check | Result |
| --- | --- |
| Sim (`0e06ec1`) | Rock plan with `shelter` and render-only `mass`; heat at the mouth × `SHELTER_MULT` 0.25 after the `CRAWL_S` 2 window; the whole line; banks at `x1`. Autopilots stop in the mouth (decision 12); stream replay unchanged against `c320d8f` |
| GOLDEN, render parity, audio parity | **Unchanged** |
| Pins moved | See the [R5 table](decisions.md#r5-pinned-test-failures): terrainParity (`c3b6a26`, rock defs only, every column before each seed's first rock identical), value pins (`d27a8e0`, 7 deleted, 16 added, 2 changed), loop.trace (`b309b9a`, 7 `waterPan` flips), lateGame.parity (`eb09cfe`), rareBranches.parity (`5c51abc`); each rock-caused by a rock-blind hash |
| Criterion 15 | `9156596`: 0 of 27,573 canopy cells within `CLEAR_M` of a rock ever ignited, seeds 1–200 |

### WP-3: render

| Check | Result |
| --- | --- |
| Commits | `81d4786` outcrop, `e2534e6` mouth anchors, `b3193a2` crawl and the diagnostics shelter fact, `958dd6e` apron, `ac58578` copy and pill, `95a8943` guards, `5a9fd57` value pins, `07b979b` and `720436f` re-pins (not geometry: decision 45; approved by the owner, decision 58) |
| Outcrop triangles per rock (all 27 plannable shapes, min / median / max) | High 1,180 / 1,610 / 2,150 · Medium 848 / 1,080 / 1,496 · Low 406 / 574 / 856. vs the manifest's 950: Low fits; High and Medium are over, so decision 28 proposes 2,500 / 1,600 / 950 for M16 A3. The manifest's `heightM` is 1.5 → 6 (decision 14) |
| Frame budget overlay after | High (a) 16.7 / 33.3, 25.9, 56 / 105,784 · (b) 16.7 / 33.3, 26.8, 69 / 96,306. Medium (a) 16.7 / 16.7, 18.9, 48 / 63,210 · (b) 16.7 / 16.8, 19.4, 60 / 58,818. Low (a) 16.7 / 16.8, 14.0, 30 / 25,828 · (b) 16.7 / 16.8, 15.9, 42 / 26,262. Draws flat (−1 on Medium fire), triangles down on every tier (the flat slab's boulders and the trees in the clearing are gone), render +0.3–0.5 ms; draws within the overlay's 84 / 71 / 47 |
| Close-ups (`scripts/m998-shots.mjs close`, every tier, 1× and 2×, calm, fire and, since the fix pass, the apron alight) | `diag3({shelter: true})` agrees in every shot: calm 3 of 3 sheltered and drawn inside, fire 6 of 6, apron 6 of 6. Fix pass (`74ad2e1`): no keyhole joint over the mouth; low tongues on the burning apron. Local in `scripts/out/m998/close/after/` (pre-fix set in `after-pre-fix/`) |
| 3D load path after | `index` 96,115 + `ThreeRenderer` 282,459 = **378,574 B** (+5,166 B) |
| Hubs after | `loop.ts` 239, `ThreeRenderer.ts` 197 (unchanged) |

### WP-4: tuning

| Check | Result |
| --- | --- |
| Band (decision 11), seeds 1–200 | Rock **71.3 %** (288/404, ±4.4) · stream **54.1 %** (829/1,532, ±2.5) · difference **+17.2 pp (±5.1): IN**. All 110 rock failures fall in the crawl window. Before: rock 98.4 %, stream 54.0 % |
| Band, seeds 201–400 at 2.0 (QA, robustness) | Rock 68.5 % (276/403), +14.1 pp: **OUT** |
| Tuning (fix pass, `0cd640e`, decision 53) | `CRAWL_S` 2.0 → **1.75 s**. Seeds 1–200: rock **78.7 %** (318/404, ±4.0) · stream **54.1 %** (829/1,532) · **+24.6 pp (±4.7): IN**; 78 of 80 rock failures in the crawl window. Seeds 201–400: rock **76.7 %** (309/403, ±4.1) · stream **54.4 %** (851/1,564) · **+22.3 pp (±4.8): IN**; 93 of 93 in the window. 0 canopy cells burnt near rocks (0 / 27,573 and 0 / 27,231). Pins moved: only the value pins `valuePins` `animals:REFUGE_KINDS.rock` `4201bd12` → `eced39e5` and `pine.parity` `REFUGE_KINDS.rock.CRAWL_S` `370cabd5` → `a005b7d2` (approved by the owner, decision 58); loop.trace, lateGame.parity, rareBranches, GOLDEN, render and audio parity unchanged |

### WP-5: E2E (CI only)

| Check | Result |
| --- | --- |
| `e2e/m998-rock-shelter.spec.ts` (new) | Seed 6, rock id 2: every sheltered follower's x is in `[shelter.x0, shelter.x1)`, `sheltered === drawnInShelter === count`; banks on or after the step the front reaches `x1` and never fails. 19.1 s in CI |
| `e2e/m4-refuges.spec.ts` | Same seed; the line and count must be over 4 (the whole line); the longest line on the way in is read by an onStep hook (decision 49) |
| CI subset runs | [52684583392](https://github.com/dutta14/ember-run/actions/runs/52684583392) (m4 failed: line 3 at the first pill) → [52685211086](https://github.com/dutta14/ember-run/actions/runs/52685211086) green |

### WP-6 and WP-7

| Check | Result |
| --- | --- |
| Live docs (`64dce2b`) | tech.md §5.9 and the module map, refuges.md, design D16, fidelity-audit #4 and W2, ASSET_ROADMAP A3, ROADMAP. Criterion 73's grep for the old slab finds only history and the unrelated `boulder` prop |
| Side by side | `scripts/out/m998-side-by-side/index.html`: 18 pairs (`c320d8f` vs the branch; the after set regenerated at `74ad2e1` in the fix pass), the same seeds and moments, desktop and phone, 1× and 2×, calm and fire. Serve with `python3 -m http.server 4983 -d scripts/out/m998-side-by-side` |

### Formation pass (decision 57, uncommitted per decision 63)

| Check | Result |
| --- | --- |
| Pick rule | `rockFormation(def)`: `rockColumnHash(mass.seed, PICK_SALT 57) < PILE_SHARE 0.5` → pile (A), else knoll (D). Unit test: deterministic, 40–60 % piles over 400 seeds. Seed 6's first rock (id 2, 730 m) is a knoll; seed 7's (id 2, 948 m) is a pile |
| Outcrop triangles per rock (27 plannable shapes, min / median / max) | **Pile:** High 1,238 / 1,638 / 1,718 · Medium 758 / 1,158 / 1,238 · Low 338 / 438 / 458. **Knoll:** High 2,046 / 2,164 / 2,360 · Medium 1,258 / 1,370 / 1,560 · Low 635 / 681 / 745. All inside decision 28's 2,500 / 1,600 / 950; Low fits the manifest's 950 for both. *Superseded by the mockup pass* (decision 69) |
| Manifest | `heightM` unchanged at 6: both formations top out at `mass.height`. *Superseded by the mockup pass:* the actor-scale lift (decision 66) takes the tops above 6 m; reported, not changed |
| Pins | None moved: GOLDEN, terrainParity, lateGame.parity, rareBranches, loop.trace, render parity, audio parity and the value pins (the pinned `C_*` colours, `GLOW_TOP`, `GLOW_SIDE` and `BURY` are kept) all pass unchanged |
| Close-ups | `ROCKS=R1:6:0,P1:7:0 node scripts/m998-shots.mjs close <url> form`: both formations, every tier, 1× and 2×, calm, fire and apron. `diagnostics({shelter: true})` agrees in all 36 shots: calm 3 of 3 sheltered and drawn inside, fire 6 of 6, apron 6 of 6. Local in `scripts/out/m998/close/form/` |
| Unit suite | 164 files, 3,508 tests, all passing |

### Mockup pass: smooth formations toward mockups A and D (decisions 64–69, uncommitted)

| Check | Result |
| --- | --- |
| Actor scale (`scale` mode, seeds 6 and 7) | 1440×900 desktop: ×1.9, fox drawn 1.49 m, rabbit 1.21 m, deer 2.35–2.38 m. Short viewport (844×390): ×2.2, fox 1.74–1.75 m, rabbit 1.40–1.42 m, deer 2.72–2.75 m. Lifted tops (decision 66): pile ≈ 6.8 m desktop / 7.8 m phone, knoll ≈ 7.7 / 8.8 m (≥ 3.6 and 4.1 widest drawn foxes; unit test ≥ 3.4 / 3.9 over all shapes at ×1, 1.25, 1.9, 2.2). **Conflicts with `heightM` 6 (reported, unchanged)** |
| Rock triangles per rock (max over 27 shapes at ×1.9 and ×2.2) | **Pile:** High 6,858 · Medium 3,978 · Low 1,818. **Knoll:** High 8,674 · Medium 5,678 · Low 3,220. Over decision 28 (2,500 / 1,600 / 950); proposed budget in decision 69 (pile 7,000 / 4,200 / 2,000, knoll 9,000 / 6,000 / 3,400), unit-pinned |
| Plants (instanced forest tufts 18 tris, shrubs 320 tris; counted apart) | Pile: 26 / 26 / 18 instances, ≈ 2,350 / 2,350 / 2,210 tris. Knoll: 45 / 33 / 22 instances, ≈ 9,300 / 7,200 / 6,070 tris (shrub clumps of 3 and sapling crowns dominate) |
| Build time per rock (worst shape, Vitest in Node) | Pile 30 / 6 / 5 ms, knoll 34 / 17 / 8 ms (High / Medium / Low; High includes warm-up). Once per placement |
| Frame time, `timeRender` p50 / p95 ms, draws, scene tris (DPR 2, 1280×720; `fa3ab0d` → this pass, same machine and session) | **Knoll (seed 6):** High (a) 26.3/27.8 → 25.6/30.7, draws 56 → 64 · (b) 26.3/29.5 → 26.8/31.0, 69 → 80. Medium (a) 19.0/21.7 → 18.9/21.3 · (b) 19.2/22.3 → 19.8/22.2. Low (a) 13.6/14.3 → 13.9/15.0 · (b) 15.2/17.5 → 15.6/17.4. **Pile (seed 7):** High (a) 26.1/27.0 → 27.8/35.6, draws 53 → 59 · (b) 25.9/28.0 → 30.0/36.6, 68 → 75. Medium (a) 19.1/20.5 → 20.2/23.4 · (b) 19.7/22.4 → 20.0/22.7. Low (a) 14.2/15.0 → 13.9/17.1 · (b) 15.7/17.5 → 15.7/17.2. Shader cost shows on High's pile (large screen area of rock): up to +4.1 ms p50 |
| Bundle (`ThreeRenderer` chunk, gzip) | 283,255 → 289,057 B (**+5,802 B**; raw +14,254 B). `index` unchanged |
| Pins | None moved: GOLDEN, terrainParity, lateGame.parity, rareBranches, loop.trace, render parity, audio parity, value pins and the pinned colours. Render parity failed once mid-pass (a second rock material at construction) and was fixed in code by making the Low material lazily (decision 67) |
| Tests | `rockOutcrop.test.ts`: per-formation budget (decision 69), front-row view out of the mouth (deeper rows fade by design, decision 65), outward faces by ray hits on indexed geometry, the fox-ratio lift at four actor scales, moss only on upward normals. `rockShelter.test.ts`: ledge steps read from config. Unit suite 164 files, 3,510 tests |
| Close-ups | `ROCKS=R1:6:0,P1:7:0 TIERS=high,medium,low DPRS=1,2 node scripts/m998-shots.mjs close <url> form` and `VIEW=phone … DPRS=1`: 54 shots, `diagnostics({shelter: true})` agrees in all (calm 3/3, fire 6/6, apron 6/6) |
| Compare to mockups | `scripts/out/m998/close/form/compare-{knoll,pile}-{calm,fire,apron}-{high,medium,low}-{1x,2x,1x-phone}.png` (54), copied to and linked from the side-by-side page (`compare/`) |
| Side by side | `scripts/out/m998-side-by-side/after/` regenerated (36 pairs, seed 6 knoll and seed 7 pile) |

### Cost-cut pass and close on the procedural rock (decisions 69–73)

| Check | Result |
| --- | --- |
| Cuts (decision 71) | High's hero subdivision 3 → 2; plants cast no shadows; the shader's bump reads its noise once (screen-space derivative, was four reads); knoll saplings removed and shrubs 7/5/4 → 3/2/2; the knoll's turf pulled halfway toward the biome's meadow ground colour; the pile's gap 0.25 m wider each side and its front veil dropped. The rock was already one merged mesh; the shader patch adds no pass (shadow and depth passes use three's default depth material) |
| Frame time, `timeRender` p50 ms, paired Δ vs `fa3ab0d` (DPR 2, 1280×720, same machine and session, previews of both builds alternated; pile 3 rounds, knoll 4 quiet rounds, median Δ) | **Pile (seed 7):** High (a) −0.1 · (b) +0.4 (was up to +4.1); Medium (a) +0.3 · (b) +0.4; Low (a) 0.0 · (b) −0.4. **Knoll (seed 6):** High (a) −0.2 · (b) +0.3; Medium (a) −0.1 · (b) +0.4; Low (a) −0.1 · (b) −0.2. Typical absolute: High ≈ 26.2–26.4, Medium ≈ 19.0–19.8, Low ≈ 13.8–16.1. Draws: pile 53 → 58 (a), 68 → 73 (b); knoll 56 → 58, 69 → 74. The shared machine was loaded during some rounds; those rounds (fa3 itself at 38–57 ms) are excluded |
| Rock triangles (max over 27 shapes at ×1.9 and ×2.2) | **Pile:** High 3,978 · Medium 3,978 · Low 1,818 (was 6,858 / 3,978 / 1,818). **Knoll:** High 5,794 · Medium 5,678 · Low 3,220 (was 8,674 / 5,678 / 3,220). Budget (decision 69, approved): pile 4,200 / 4,200 / 2,000, knoll 6,000 / 6,000 / 3,400, unit-pinned |
| Plants (instanced forest tufts 18 tris, shrub clumps 3 × 320; counted apart) | **Pile:** ≤ 2,352 / 2,352 / 2,208 (unchanged). **Knoll:** ≤ 3,528 / 2,388 / 2,208 (was ≈ 9,300 / 7,200 / 6,070: −62 % / −67 % / −64 %) |
| Bundle (`ThreeRenderer` chunk, gzip) | `fa3ab0d` 283,255 → 289,017 B (**+5,762 B**; the mockup pass was +5,802). `index` unchanged (96,245 B) |
| `heightM` (decision 73) | 6 → **9** in `content/refuges/refuge-rock.json`. Measured tops: pile ≤ 8.23 m at every actor scale, knoll ≤ 8.02 m at ×1–1.9 and 8.95 m at ×2.2. No pin moved |
| Pins | None moved: GOLDEN, terrainParity, lateGame.parity, rareBranches, loop.trace, render parity, audio parity, value pins and the pinned colours |
| Close-ups and compare | 54 close-ups and 54 compare images regenerated (`scripts/out/m998/close/form/`); a sheltered rabbit reads as a dim silhouette in the pile's gap at 1× desktop; `diagnostics({shelter: true})` agrees in all (calm 3/3, fire 6/6, apron 6/6). Side by side regenerated in place (36 pairs, compare section) |
| Local commits (not pushed, decision 70) | `c5075af` formations A/D and the smooth-shaded restyle (one commit: the restyle rewrote the builder) · `43457c7` scale with actors · `62a0e92` cost cut · `1b403fe` `heightM` 6 → 9 · then these records and the architect's docs commit |
| E2E | Pending the first push (owner: no push until M9.982; decision 70) |

### QA fix pass (R2 rows 18–23, decisions 74–76)

| Check | Result |
| --- | --- |
| Row 18 | The opening's profile is shared (`rockShelter.rockOpening`); its foot stands at the full floor width up to `FOOT_T`, and knoll sheets crossing it are dropped. "draws the knoll's opening…" passes at ×1, ×1.25, ×1.9 and ×2.2 on all 27 shapes |
| Row 19 | Plants scale under `TOP_M` 9 m (unit-tied to `heightM`); the plants-on-top test passes at every scale. `heightM` unchanged |
| Row 20 | The pile plants ≤ 24 tufts on High and Medium: plants pile ≤ 2,352 / 2,352 / 2,208 (decision 69 unchanged) |
| Row 21 | Slots fit the opening per row (heads and veils): both tests pass on both formations at ×1.9 and ×2.2; the followers plan at the outcrop's actor base |
| Rows 22, 23 | Row 22 accepted (decision 75); row 23 deferred to M9.982 (decision 76) |
| Tests | QA's five `it.fails` are plain `it` again; one line ties `TOP_M` to the manifest's `heightM` |
| Rock triangles (max, 27 shapes, ×1.9 and ×2.2) | Pile 3,978 / 3,978 / 1,818 (unchanged); knoll 5,779 / 5,664 / 3,206 (was 5,794 / 5,678 / 3,220; crossing sheets dropped) |
| Pins | None moved |
| Close-ups | Seeds 6 (knoll) and 7 (pile), High, 1× and 2×, calm and fire (`scripts/out/m998/close/fix74/`): the opening is unchanged at a glance; its foot stands a little straighter. `diagnostics({shelter: true})` agrees (calm 3/3, fire 6/6) |
| Commits (local, not pushed) | `dd0b095` the fixes · then these records |

### Final checks

| Check | Result |
| --- | --- |
| Local | `typecheck`, `typecheck:e2e`, `typecheck:studio`, `knip`, `build`, `studio:build` pass; unit suite 163 files, 3,495 tests, all passing. Fix pass: 164 files, 3,506 tests, all passing. Cost-cut pass (local commits, decision 70): all seven pass; unit suite 164 files, 3,510 tests, all passing. QA fix pass (decisions 74–76): all seven pass; unit suite 164 files, 3,534 tests, all passing |
| E2E | Pending the first push (owner: no push until M9.982; decision 70) |
| Full CI | [52686489105](https://github.com/dutta14/ember-run/actions/runs/52686489105) at `d5f52f5`: build, 8 e2e shards and e2e-studio green. Fix pass: [52695183323](https://github.com/dutta14/ember-run/actions/runs/52695183323) at `3f35ea9`: build, 8 e2e shards and e2e-studio green. The commit after it changes only this line |

### Engineer's still-weak list (for the architect's closeout)

- Fix pass: at 1.75 s the band sits mid-range (+24.6 / +22.3 pp); the rock rate (≈ 77–79 %) is now closer to the 90 % ceiling than to the 65 % floor.
- Low-tier lichen is only a tint per block; no soot band (decision 37).
- The visibility test uses an assumed camera ray; the `drawnInShelter` z test is simple.
- The owlets' eyes sit near the jamb; a deer's head stands up near the top of the mouth; the fox standing at the threshold partly hides the animals.
- The apron's bare grus barely reads at gameplay camera distance. Fix pass: the keyhole joint is gone; the apron tongues read on High and Medium, but Low draws only a few (one card per ground cell).
- `gameAudio` still pans water toward the span centre, not the mouth.
- Formation pass: the knoll's turf doesn't scorch or darken in fire; only the apron burns.
- The rock's surface is stylised (smooth procedural shading, vertex colour and shader noise); the authored look of the mockups (sculpted detail, painted texture, normal map) is M9.982 (decision 72).
- Cost-cut pass: High's pile now shares Medium's mesh; High differs only in shader detail and shadows.
- Cost-cut pass: the knoll's turf, halfway to the meadow colour, still reads a little olive-green against the mockup; shrubs are the forest's shrub kit and still read slightly blobby.
- Cost-cut pass: the frame deltas are within ≈ ±0.5 ms but were measured on a shared, sometimes loaded machine; re-measure on the M10/M15.5 phone probe.
- Low draws the rock without shader detail (vertex colour only).
- Mockup pass: the danger ring on the ground at the mouth (existing refuge effect) reads as a light ellipse in front of the gap.
- High's frame p95 (33.3 ms) was already over before this milestone.
- **For M9.982's brief (R2 row 23, decision 76):** the pile's sheltered followers read brighter than the knoll's (no front veil); the authored gap and interior should darken them to match.
- QA fix pass: the opening's foot is vertical up to 0.14 of the apex (decision 74), so its lowest part reads slightly straighter-sided than the mockups.
- QA fix pass: fitted slots crowd toward the middle of narrow openings at ×2.2; heads and veils are tested along an assumed camera ray (rising 0.3 per metre).

## R2 defect ledger

Rows 2–8 are test and record gaps that Game QA found and fixed (details and CI runs in [qa-report.md](qa-report.md)). Row 1 is the Major one: the band passes on the gate's seeds 1–200 (+17.2 pp) but fails on seeds 201–400 (+14.1 pp) at `CRAWL_S` 2.0. It is handed to the engineer and the physics consultant (criterion 55); 1.75 gives +24.6 / +22.3 pp. Rows 9–10 are render observations for the owner. After QA the unit suite is 163 files and 3,504 tests (+9), and the m4-refuges E2E checks the pill's number and `.sr` text. The full CI run is [52690581697](https://github.com/dutta14/ember-run/actions/runs/52690581697).

| # | Milestone | Finder | Stage found | Severity | Area | Escaped-to | Description | Fix commit |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 1 | M9.98 | Game QA | QA | Major | Balance (band) | — | At `CRAWL_S` 2.0 the band passes on the gate's seeds 1–200 (+17.2 pp) but fails on seeds 201–400 (+14.1 pp); together it is ≈ +15.6 pp, at the floor. The rock rate (69–71 %) is below the physics note's 78–81 %. `CRAWL_S` 1.75 gives +24.6 / +22.3 pp. Criterion 55 makes tuning the engineer's call, with the physics consultant | `0cd640e` |
| 2 | M9.98 | Game QA | QA | Minor | Unit coverage | — | `hints.test` asserted `.not.toBe('rocks')` after the id became `rockCrack`, so the rock-ahead test could not fail. There was no test that the renamed hints show once to a returning player | `abc3429` |
| 3 | M9.98 | Game QA | QA | Minor | Records (R5) | — | The rareBranches re-pin (`07b979b`) named "checkpoints 17–23". The moved hashes are checkpoints 15–21 (steps 4000–5500) | `abc3429` |
| 4 | M9.98 | Game QA | QA | Minor | Unit coverage | — | Criteria 14–15 were checked only by the band script. There was no Vitest across seeds that canopy near a rock never burns and the apron fire stays low | `abc3429` |
| 5 | M9.98 | Game QA | QA | Minor | Unit coverage | — | Criterion 28's "seeded scenario" was synthetic only. There was no world-level run in which a late line fails and an early one banks | `abc3429` |
| 6 | M9.98 | Game QA | QA | Minor | Unit coverage | — | The crawl-window reopening was tested only for rabbits. No test covered a late deer or owlet, or ignored an arrival at another refuge | `abc3429` |
| 7 | M9.98 | Game QA | QA | Minor | Unit coverage | — | No test covered `toast.failedRock.sr` being announced, the absence of a rock full toast, or the rock close-call toast; nor that the deleted copy keys (50) and boulder rule keys (8) are gone | `abc3429`, `fe20c26` |
| 8 | M9.98 | Game QA | QA | Minor | E2E coverage | — | Criterion 51 [E2E] checked only the pill's name. The number (to `shelter.x0`) and the `.sr` text were not checked | `abc3429` |
| 9 | M9.98 | Game QA | QA | Observation | Render | — | A dark vertical joint above the mouth reads as a keyhole, cut off from the crack (the engineer listed it too) | `74ad2e1` |
| 10 | M9.98 | Game QA | QA | Observation | Render | — | The burning apron reads as a red-orange glow with almost no flame cards at gameplay distance. It is low, but "knee-high patchy flames" (criterion 40) barely reads | `74ad2e1` |
| 11 | M9.98 | Code review | review | High | Render (terrain) | — | `RefugeGround.footAt` and the outcrop and crawl read `terrain.heightAt`, which clamps past `generatedTo`; an outcrop built ahead of the edge stood at the wrong height and was never rebuilt (decision 51) | `29171f3` |
| 12 | M9.98 | Code review | review | Low | Performance | — | Per-frame allocations in `rockAnchor` / `rockView.anchor` and `tierOfCaps` (decision 52) | `06e5282` |
| 13 | M9.98 | Owner | preview | Major | Render (art) | — | *"This is not the right rock formation"*: the tor's stacked blocks and neat arched doorway read as a stone hut or ruin wall, not a natural outcrop. Rebuilt as two render-only formations, a boulder pile or a cave in a rocky knoll, picked per rock (decision 57) | local commit (decision 70) |
| 14 | M9.98 | Owner | preview | Major | Render (art) | — | *"Actual vs expected"* (mockup D): the cave reads as a boxy doorway with a plinth; per-triangle checkerboard moss; bead-row boulders; blob shrubs (decisions 64, 65) | local commit (decision 70) |
| 15 | M9.98 | Owner | preview | Major | Render (art) | — | *"Again actual vs expected"* (mockup A): the pile is a low row of similar boulders and a black box on a slab, with followers lit in a row as on a stage (decisions 65, 68) | local commit (decision 70) |
| 16 | M9.98 | Owner | preview | Major | Render (scale) | — | *"Check the scale in code"*: the rock is drawn at world metres while actors are drawn at ×1.9–2.2, so a deer stands as tall as the pile (decision 66) | local commit (decision 70) |
| 17 | M9.98 | Owner | preview | Major | Render (art) | — | *"This triangle style looks awful though"*: the faceted triangle style looks awful versus the mockup (coarse flat-lit icospheres, per-triangle random colour) (decision 67) | local commit (decision 70) |
| 18 | M9.98 | Game QA | QA | Minor | Render (rock) | — | The knoll's jamb rocks reach up to 0.3 m into the ends of `[sx0, sx1]` at trail level in most shapes and scales (criterion 38). Slots keep EDGE 0.3, so no animal is in rock | `dd0b095` (decision 74) |
| 19 | M9.98 | Game QA | QA | Minor | Render (rock) | — | The knoll's top shrubs reach about 9.83 m at ×2.2, over the manifest's heightM 9 (decision 73 measured only the rock mesh) | `dd0b095` (decision 74) |
| 20 | M9.98 | Game QA | QA | Minor | Performance | — | At a plannable mass corner, the pile's plants reach 2,388 triangles on High and Medium, over decision 69's 2,352 | `dd0b095` (decision 74) |
| 21 | M9.98 | Game QA | QA | Minor | Render (rock) | — | Slots stay at shelter ± EDGE while the tunnel, gap and veils narrow: some row B deer heads and side-ledge owlets are hidden by rock (pile ×1.9: 18/243 heads in row B, 8/108 owlets), and at ×2.2 the right slot of row C misses the veils in 13/27 shapes (criteria 41, 42) | `dd0b095` (decision 74) |
| 22 | M9.98 | Game QA | QA | Observation | Render (HUD) | — | On the phone (×2.2, 844×390), both formations' tops cross under the HUD's top row; allowed on phones if recorded (design-spec §2.2). Desktop is clear | — (accepted, decision 75) |
| 23 | M9.98 | Game QA | QA | Observation | Render (art) | — | The pile's sheltered followers read brighter than the knoll's (no front veil, decision 71); a deer's head reaches the top of the gap (see row 15) | — (deferred to M9.982, decision 76) |

## Exit test

| Part | Result |
| --- | --- |
| The owner can say why the animals survive at the rock, from a side-by-side | **Met.** The owner rejected the first outcrop at preview (*"this is not the right rock formation"*, R2 row 13), chose the two formations from mockups (decision 57) and, after the mockup, scale, restyle and cost-cut passes, signed off: *"things look good to me"* (2026-12-30). The surface stays stylised; the mockups' authored look is M9.982 (decision 72) |
| Followers visibly go into the shelter | **Met.** They crawl into the dark mouth and read as dim silhouettes inside (decisions 65, 74); unit tests cover the slots and veils at actor scales 1–2.2 |
| The fire around the outcrop is low and patchy, never a crown fire at the rock's edge | **Met.** The apron burns in low, fuel-scaled tongues under the 0.6 m clamp; no canopy cell near a rock burned on seeds 1–400 |
| Rock refuges bank within the physics consultant's band of streams | **Met.** At `CRAWL_S` 1.75 s: seeds 1–200 rock 78.7 %, streams 54.1 % (+24.6 pp); seeds 201–400 rock 76.7 %, streams 54.4 % (+22.3 pp); band 65–90 % and +15 to +35 pp |
| Each tier holds the M9.8 overlay's frame target | **Met with an exception carried over:** p50 16.7 ms on every tier before and after; the cost-cut pass keeps the rock within ±0.5 ms. High's p95 (33.3 ms) was already over before M9.98. Measured on a shared machine; the final measurement is M24.4 ([D21](../../design/decisions.md)) |
| E2E | **Pending the first push** (owner: nothing pushed until M9.982). The last full CI, [52695183323](https://github.com/dutta14/ember-run/actions/runs/52695183323) at `3f35ea9`, was green before the formation rework; the rework changes render code only, and no pin moved |

## Effort (R3)

| Item | Record |
| --- | --- |
| Dates | Kickoff 2026-12-29 19:04; physics note, PM, design and copy 19:00–20:30; build (WP-0 to WP-7) to 2026-12-30 early; QA and code review, fix pass; owner preview from 00:38: formation rejected, mockups, A/D rebuild, mockup, scale and restyle passes, cost cut; second code review and QA, fix pass; closed 2026-12-30 ~12:00 |
| Owner hours | About an hour across previews: took the kickoff defaults ("defaults"), approved four re-pins, rejected the tor and chose formations A and D from four mockups, sent three actual-vs-expected screenshots, ruled on textures (D20), moved the performance phase (D21), chose to close on the procedural rock and author it in M9.982, and asked for no push until then |
| Agent sessions | Orchestrator (Architect, research lane); explore; physics consultant; PM; designer; copywriter; game engineer (one long session: build, fix pass, formation, mockup, restyle, cost-cut and QA fix passes); game QA engineer ×2; code review ×2; 2 coder sessions; 1 adjudicator session; image generation for the four formation mockups |
| Models | Coders pinned (`claude-opus-5.6`, `gpt-6.1-sol`); adjudicator `gemini-4-neon` (RD18). The orchestrator ran in Auto mode and the other agents on the harness default; their models weren't recorded |
| Review/fix loops | Three: review High plus QA Major (band on seeds 201–400), fixed; five owner preview rounds on the look (R2 rows 13–17); second review (clean) and QA (4 Minor), fixed |

## Still weak

- **The surface is stylised.** Smooth procedural shading and shader noise, not the mockups' sculpted, painted stone. The authored rock is [M9.982](../../ROADMAP.md), which also owns R2 row 23 (the pile's sheltered followers read brighter than the knoll's).
- **The rock's budget is raised for now:** decision 69 (pile 4,200 / 4,200 / 2,000, knoll 6,000 / 6,000 / 3,400, plants counted separately) and `heightM` 9 (decision 73). M9.982's authored mesh is expected to bring the triangles back down, with texture memory as the new cost.
- **No E2E on the final head.** Nothing is pushed; the first push (with M9.982) runs the full suite.
- **Performance was measured on a shared machine** (±0.5 ms); High's p95 was over before M9.98.
- **Look gaps left for M9.982 or later:** the knoll's turf doesn't scorch in fire and still reads a little olive; the shrubs read slightly blobby; Low draws the rock without shader detail and few apron flames; the danger ring reads as a light ellipse in front of the gap; slots crowd toward the middle of narrow openings at ×2.2.
- **Unchanged from before:** game audio pans water toward the span centre, not the mouth; the rock rate (77–79 %) sits nearer the band's ceiling than its floor.
- **On phones** the formations' tops pass under the HUD's top row (decision 75, accepted under D21).

## Research closeout

| Item | Record |
| --- | --- |
| Units extracted | 76 `decisions.md` units (M9.98's) and 15 new or changed owner-level units (D13 and D16 amended, D20, D21, the M9.982 row, and the roadmap rows D21 re-pointed). 35 R2 rows, with QA's listed in both the ledger and `qa-report.md` |
| Coded | Batches A26 (91 units) and B10 (35 rows), both pinned coders, blind. Decisions κ origin 0.87, trigger 0.77, kind 0.80, authority 0.98, level 0.86, multi 0.55, supersedes 0.75. Defects κ found_by 1.00, area 1.00, severity 0.85, escaped 1.00, fixed 1.00. 77 disputed codes on 52 units were adjudicated blind (RD18, seed 20261243): 45 matched coder 1 and 32 coder 2. 4 `origin` codes stay `abstain` (the physics consultant's decisions 9–12; v1.5 gap 28) |
| Roadmap research work | None for this row |
| Paper data status | Papers 1 and 2 have M9.98 closeout rows; `full-pass.md` gaps 28–31 |
