# M9.98: A rock refuge that makes sense

**Status:** 🚧 in progress · **Branch / merge:** `game/m9.98` · PR pending · **Record:** full (players see a new outcrop and shelter, and the refuge's rules change; [decision 1](decisions.md)) · adds [physics-note.md](physics-note.md) from the physics consultant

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
| Commits | `81d4786` outcrop, `e2534e6` mouth anchors, `b3193a2` crawl and the diagnostics shelter fact, `958dd6e` apron, `ac58578` copy and pill, `95a8943` guards, `5a9fd57` value pins, `07b979b` and `720436f` re-pins (not geometry: decision 45) |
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
| Tuning (fix pass, `0cd640e`, decision 53) | `CRAWL_S` 2.0 → **1.75 s**. Seeds 1–200: rock **78.7 %** (318/404, ±4.0) · stream **54.1 %** (829/1,532) · **+24.6 pp (±4.7): IN**; 78 of 80 rock failures in the crawl window. Seeds 201–400: rock **76.7 %** (309/403, ±4.1) · stream **54.4 %** (851/1,564) · **+22.3 pp (±4.8): IN**; 93 of 93 in the window. 0 canopy cells burnt near rocks (0 / 27,573 and 0 / 27,231). Pins moved: only the value pins `valuePins` `animals:REFUGE_KINDS.rock` `4201bd12` → `eced39e5` and `pine.parity` `REFUGE_KINDS.rock.CRAWL_S` `370cabd5` → `a005b7d2`; loop.trace, lateGame.parity, rareBranches, GOLDEN, render and audio parity unchanged |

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

### Final checks

| Check | Result |
| --- | --- |
| Local | `typecheck`, `typecheck:e2e`, `typecheck:studio`, `knip`, `build`, `studio:build` pass; unit suite 163 files, 3,495 tests, all passing. Fix pass: 164 files, 3,506 tests, all passing |
| Full CI | [52686489105](https://github.com/dutta14/ember-run/actions/runs/52686489105) at `d5f52f5`: build, 8 e2e shards and e2e-studio green. Fix pass: [52695183323](https://github.com/dutta14/ember-run/actions/runs/52695183323) at `3f35ea9`: build, 8 e2e shards and e2e-studio green. The commit after it changes only this line |

### Engineer's still-weak list (for the architect's closeout)

- Fix pass: at 1.75 s the band sits mid-range (+24.6 / +22.3 pp); the rock rate (≈ 77–79 %) is now closer to the 90 % ceiling than to the 65 % floor.
- Low-tier lichen is only a tint per block; no soot band (decision 37).
- The visibility test uses an assumed camera ray; the `drawnInShelter` z test is simple.
- The owlets' eyes sit near the jamb; a deer's head stands up near the top of the mouth; the fox standing at the threshold partly hides the animals.
- The apron's bare grus barely reads at gameplay camera distance. Fix pass: the keyhole joint is gone; the apron tongues read on High and Medium, but Low draws only a few (one card per ground cell).
- `gameAudio` still pans water toward the span centre, not the mouth.
- High's frame p95 (33.3 ms) was already over before this milestone.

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
