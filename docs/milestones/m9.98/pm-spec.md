# Ember Run — M9.98 Product Spec: A rock refuge that makes sense

Source of truth for *how*: [`architecture.md`](architecture.md) (starting point §1, the sim §2, the screen §3, work packages §4, out of scope §5) and the physics consultant's [`physics-note.md`](physics-note.md) (why animals survive §1, the sheltered exposure rule §2, apron fuel §3, geometry §4, the banking band §5, what stays §6, constants §7). Decisions: [`decisions.md`](decisions.md) (1–12, binding; **decision 9 revises architecture §2**: the span has no simulated bare holes, the patchiness is drawn). Design decisions: [D16 and D17](../../design/decisions.md). Refuge rules: [refuges.md §3.5.1](../../design/refuges.md). This doc owns **what must be true at the end and how we prove it**.

Roadmap row: [ROADMAP.md, M9.98](../../ROADMAP.md). **The picture explains the rule.** A tall granite outcrop rises beside the trail; a dark crack opens at the fox's feet; the followers walk into it and stay visibly inside; the fire around it is a knee-high, broken ground fire while the pines burn far back. Inside the crack the animals are safe. The danger is getting in late, with the low fire already at the mouth. Today's rock (2–3 boulders on 6–9 m, 1.5× radiant heat, room for 4) banks 98.5 % of the time against 54 % for a stream and explains nothing (owner: *"why would they be saved, if it's fire all around and just 3 stones in the middle?"*).

Its users:
- **the first-time player on a phone or desktop**, approaching a rock, who must understand from the picture alone why the animals will be safe there (the owner's exit test) and where to run so they go in;
- **the returning player**, who learns that the rock rewards timing: early is safe, late with the fire alongside is not;
- **keyboard, touch and screen-reader players**, who get the same refuge name, distance, hints, toasts and announcements, worded for the new rock;
- **players with reduced motion or reduced flash**, for whom nothing new moves or flashes beyond what the setting allows;
- **the owner**, who reviews a before-and-after side by side on localhost and signs off before merge (decision 7);
- **the developer**, who needs the per-kind banking measurement, the re-pins with diffs, the per-tier frame numbers and the E2E specs.

Verification tags (each criterion has at least one):

| Tag | Meaning |
| --- | --- |
| **[Unit]** | Vitest, local (`npm run test:run -- --maxWorkers=3`). New or rewritten: `sim/terrain.test.ts` and `sim/refugeTerrain` tests (span, mouth, fuel, trees, placement), `sim/refugeKinds.test.ts` (commit, capacity, sheltered exposure, crawl window, banking, close call), `sim/followers` tests (arrival at the mouth), `agents/ember` policy tests, `game/autopilot.test.ts`, `render/shared/perch` and `refugeKinds/rockFit.test.ts` (shelter pose), `game/hints.test.ts`, `game/feedback` tests, `audio/scene.test.ts`, the measurement module's tests. Pinned: see "Pins" below |
| **[E2E]** | Playwright in GitHub CI only, **never locally**. Type-checked locally (`npm run typecheck:e2e`); a subset is checked with `gh workflow run ci.yml --ref game/m9.98 -f grep="m4-refuges\|m998"`, then the full suite on the PR, only when the owner allows a push |
| **[Measure]** | `scripts/m998-bank-rates.mjs` (the band), the M9.8 overlay (`?debug=1`) on a local production build (`npm run build`, `vite preview`), `gzip -9` per load path (tech.md's method), `git diff`/`git log -p` against WP-0 (`c320d8f`, main at kickoff), `wc -l`, `grep` |
| **[Owner]** | The owner's side by side on localhost (decision 7) and the art director's close-ups at 1× and 2×, calm and fire light, every tier. Images stay outside git |
| **[Review]** | Diff or doc check in code review and the QA report. `npm run typecheck`, `npm run typecheck:e2e` and `npm run knip` pass after every WP |

**Pins.** Kickoff values at `c320d8f`:
- **Must not move:** GOLDEN (`sim/world.test.ts`), `game/loop.trace.test.ts`, `render/three/renderParity.test.ts`, `audio/audioParity.test.ts`, `game/rareBranches.parity.test.ts`, and every non-rock row of `config/valuePins.test.ts`, `config/valuePins.moved.test.ts` and `biomes/pine.parity.test.ts`. If GOLDEN moves, the work **stops** and the owner is asked (decision 6). If any other pin in this list moves, the engineer first checks whether its run reaches a rock (x ≥ 600). If it does, the pin is re-pinned in its own commit with the reason and a diff, the way decision 6 handles terrain parity. If it doesn't, the move is a regression and gets fixed, never re-pinned.
- **Expected to move, each in its own commit with a diff of what moved:** `sim/terrainParity.test.ts` (decision 6), `game/lateGame.parity.test.ts` if its chained run reaches a rock (decision 6), and the rock rows of the three value-pin files (decisions 4 and 10; see Q1).

---

## 1. Goal

A player who reaches a rock refuge can see why the animals live there, a tall outcrop with a crack they crawl into and only a low, broken fire around it, and the rule matches the picture: inside is safe, and arriving late is the risk.

## 2. User stories

1. As a **first-time player**, I want to spot the rock from a distance as a landmark rising over the trail, so I know a refuge is coming before any hint tells me.
2. As a **first-time player**, I want to see a dark crack at trail level with a lip of rock over it, and watch my animals walk into it and stay there with their heads showing, so I understand without being told that the rock shelters them.
3. As a **first-time player**, I want the fire near the rock to look low and patchy (knee-high flames in thin grass, bare stone patches) while the pines burn far behind, so the rock's safety looks earned, not magic.
4. As a **player**, I want to run past the crack at ground level, with no climbing and no stopping, and have the line peel off into it, so a rock is as easy to use as a stream.
5. As a **returning player**, I want arriving early to be safe and arriving with the fire already at the mouth to be dangerous, with a "Close call" when I just make it, so the rock rewards timing instead of being a free bank or a trap.
6. As a **player with a long line**, I want the whole line to fit, so I'm not punished for saving many animals at a refuge that looks big enough for all of them (decision 4).
7. As a **keyboard, touch or screen-reader player**, I want the refuge's name, its distance, the "rock ahead" hint and every rock toast to describe the new shelter accurately and be announced the same way as today.
8. As a **player with reduced motion or reduced flash**, I want the new rock to add no motion or flashing beyond what my setting allows.
9. As the **owner**, I want a before-and-after side by side, same seed and same moment, calm and with fire alongside, on a localhost page, so I can judge the exit test myself before merge.
10. As the **developer**, I want a per-kind banking measurement with a fixed seed list and a pass/fail band, an autopilot that stops at the mouth, re-pins in their own commits with diffs, and per-tier frame numbers from the M9.8 overlay.
11. As the **research lane**, I want decisions, defects, effort and pin failures recorded in fixed formats (R1, R2, R3, R5) as they happen.

## 3. Acceptance criteria

Numbers below come from the physics note's constants table (§7) and decision 10. Each new number lives in `REFUGE_KINDS.rock` (or a render config module for draw-only numbers) with a `.meta.ts` label and range; the ratchet and inline guards pass.

### 3.A Baselines (WP-0)

1. Before any code change, the README's Evidence records, at `c320d8f` with today's autopilot: per-kind reached, banked and failed counts and bank rates over seeds 1–200 from the WP-1 measurement (criterion 52). The physics note's reference figures (seeds 1–400: rock 98.5 %, stream 54.0 %) are quoted beside them. **[Measure]**
2. Before any code change, the README records the M9.8 overlay readings at High, Medium and Low on the developer's machine, in the two scenes of criterion 61 on today's rock: frame p50/p95, draw calls and triangles, with the machine, browser, viewport and DPR. **[Measure]**
3. Before any code change, the "before" captures for the side by side (criterion 69) are taken from `c320d8f` and stored outside git. **[Owner]** + **[Measure]** (`git ls-files | grep -iE '\.(png|jpe?g|webp|gif)$'` adds nothing)
4. Before any code change, every pin in the header passes at `c320d8f`. The README records which pinned runs reach x ≥ 600, so we know which of them can meet a rock: `loop.trace`, `renderParity`, `audioParity`, `lateGame.parity` and `rareBranches.parity`. **[Unit]** + **[Measure]**

### 3.B The outcrop's shape in the sim (WP-2)

5. A rock's def has `x0`, `x1` with `x1 − x0` an integer in [`SPAN_MIN` 20, `SPAN_MAX` 30] m, drawn from the rock kind's RNG stream. **[Unit]** (every rock over seeds 1–50 to 6 km)
6. A rock's def has `shelter: { x0, x1 }` with `shelter.x1 − shelter.x0 = MOUTH_W` (4 m), `shelter.x0 − x0 ≥ MOUTH_INSET` (6 m) and `x1 − shelter.x1 ≥ MOUTH_INSET`, drawn from the kind RNG. **[Unit]**
7. A rock's def has `mass: { height, depth, seed }` with height in [4, 8] m and depth in [6, 12] m. Nothing under `src/sim` reads `mass` beyond creating it (a grep in review, or a guard test). **[Unit]** + **[Review]**
8. `boulders`, `RockBoulder`, `boulderAt` and the keys `W_MIN`, `W_MAX`, `RAISE_MIN`, `RAISE_MAX`, `MAX_STEP`, `THREE_FROM_W` and `EXPOSURE_MULT` are deleted, with their `.meta.ts` entries. Each deletion has a row in `decisions.md`. **[Review]** + `npm run knip`
9. The ground height across `[x0 − APRON_M, x1 + APRON_M)` is the base trail height, with no raised boulders and no shelf in the sim. On every seed with a rock, the fox's `grounded` stays true on every tick it spends running at ground level in that range. **[Unit]**
10. Placement rules are unchanged: rocks appear only from `FROM_X` 600, replace a stream with the biome's `ROCK_CHANCE` (1/3), and never appear twice in a row. The main RNG still draws the stream width for a rock slot, so the main sequence does not depend on the kind. **[Unit]**
11. For each `terrainParity` seed (1, 7, 42, 1234), every per-column value, refuge, tree and spawn before the first rock's `x0 − CLEAR_M` matches the kickoff pin. The re-pin diff (criterion 64) shows changes only from that point on. **[Unit]** + **[Measure]**

### 3.C Fuel and trees: a low, patchy fire, never a crown fire at the rock (WP-2, decision 9)

12. On `[x0, x1)` every column has ground fuel `0.22 + 0.12·h` (0.22–0.34), shrub 0 and canopy 0, where `h` is a per-refuge column hash (`hash01(id·K, col)`) that never draws from the main RNG. **No column in the span or apron has zero ground fuel** (decision 9). **[Unit]**
13. On `[x0 − APRON_M, x0)` and `[x1, x1 + APRON_M)` (`APRON_M` 8 m) every column has ground fuel `0.25 + 0.15·h` (0.25–0.40), shrub 0 and canopy 0. **[Unit]**
14. On `[x0 − CLEAR_M, x1 + CLEAR_M)` (`CLEAR_M` 18 m, measured from the outcrop's edge, apron included), canopy fuel is 0 and there are no trees. Outside the apron and inside that range, ground and shrub keep the biome's values. **[Unit]**
15. Over seeds 1–200 run by the autopilot, no canopy cell in `[x0 − CLEAR_M, x1 + CLEAR_M)` of any rock ever burns. **[Unit]** (a headless batch test, or the measurement script's assertion if the batch is too slow for Vitest; the engineer records which)
16. No fire-grid code changes: `git diff c320d8f -- src/sim/fire*` (and any file the fire grid imports) is empty. If "low and patchy" turns out to need a fire-grid change, the work stops and the architect decides (architecture §2). **[Measure]**

### 3.D Commit point and capacity (WP-2, decisions 3 and 4)

17. The line commits to a rock only when the fox is grounded with `fox.x` in `[shelter.x0, shelter.x1)`. Running grounded across the rest of the span, or passing over the mouth while airborne, does not commit. **[Unit]**
18. The commit needs no stop or hold (`commitHoldS` 0): running past the mouth at full speed while grounded commits the line, as running through a stream does. **[Unit]**
19. `refugeEntered` is emitted once per rock, on the step the line commits, as today. **[Unit]**
20. Capacity is the stream's: `REFUGE_KINDS.rock.CAPACITY` is `Infinity`, every follower in the line commits, and a rock never emits `refugeFull`. **[Unit]**
21. An owlet carried on the fox's back dismounts and commits at the rock, as at a stream (unchanged `dismountCarried`). **[Unit]**
22. A committed follower becomes `sheltered` at a rock only when its x is in `[shelter.x0, shelter.x1)`. Its sim x stays in that range while it is sheltered. **[Unit]**

### 3.E Exposure, crawl-in risk, failure, close call and banking (WP-2, decisions 5 and 10)

23. Rock exposure is sampled at the mouth centre `(shelter.x0 + shelter.x1) / 2` with radius `EXPOSURE_RADIUS` 15 m. With no burning column within 15 m of that point, exposure is 0. **[Unit]**
24. **Crawl window:** while fewer than `CRAWL_S` (2.0 s) have passed since the latest follower became sheltered at this rock (its `stateT`), exposure equals the open exposure `fire.exposureAt(mouthMid, 15, wind)`. From the first tick after that, it equals `SHELTER_MULT` (0.25) × the open exposure. **[Unit]**
25. The crawl window restarts for every later arrival at the same rock: a straggler who shelters 3 s after the first animal reopens the full open exposure for the whole group for another 2.0 s. **[Unit]**
26. Failure uses the shared rule, unchanged: a rock fails when exposure stays above `FAIL_EXPOSURE` 0.22 for `FAIL_TIME` 0.6 s (cumulative `failAccum`). With the line inside and the crawl window over, a rock never fails. A test with a burning column at the mouth and open exposure 0.42 (the measured maximum) shows sheltered exposure ≤ 0.105. **[Unit]**
27. A rock never fails when every arrival came at least `CRAWL_S` before any column within 15 m of the mouth ignited. **[Unit]**
28. A rock fails when the low fire reaches the mouth during a crawl window and the open exposure stays above 0.22 for 0.6 s. A seeded scenario shows it. **[Unit]**
29. Close call is unchanged: a rock that banks with peak exposure above `CLOSE_CALL_PEAK` 0.18 awards `CLOSE_CALL_POINTS` 50 and shows the close-call toast. A rock whose line got in before the fire reached the mouth, with exposure staying ≤ 0.105 after the window, gives no close call. **[Unit]**
30. Banking is unchanged in rule. A rock banks once the wildfire front reaches `x1`, the outcrop's far end (not the mouth's). It also banks through the base clear-and-approach-burnt rule, or through the 90 s `SAFETY_VALVE` when exposure is ≤ 0.22. **[Unit]**
31. The sheltered toast, the banked and failed toasts, the score (base × `SCORE_MULT` 1) and the run-over tallies count rock refuges exactly as before. Only the numbers that feed them change. **[Unit]**

### 3.F Autopilots stop at the mouth (WP-1/WP-2, decision 12)

32. The headless agent's refuge observation (`src/agents/ember/env.ts`) carries the shelter's span for rocks (for example `shelterDx`/`shelterDxEnd`, relative to the fox like `dx`/`dxEnd`). For streams and meadows the observation is unchanged. **[Unit]**
33. The `autopilot()` policy stops the fox at the mouth for rocks, so the line commits there, and holds until its shelter count is met, as it does at a stream today. Its actions for stream observations are unchanged; a test replays recorded stream observations and gets the same actions. **[Unit]**
34. The debug autopilot (`src/game/autopilot.ts`, used by E2E, `loop.trace`, `renderParity` and `lateGame.parity`) targets the mouth for a rock and is unchanged for streams. **[Unit]**
35. The band (criterion 53) is measured only with the autopilot from criteria 32–33. **[Review]**

### 3.G The outcrop on screen (WP-3)

36. The `refuge-rock` content generator builds the outcrop from the def (`x0`, `x1`, `shelter`, `mass`): a faceted granite mass `mass.height` above the trail and `mass.depth` back from it, with jointed blocks, a stepped face and weathering, and lichen and moss on the shaded faces, in D13's painterly realism. **[Owner]** (art director) + **[Unit]** (the generator's bounds match the def: the mass spans `[x0, x1]` and its top is `mass.height` ± 5 % above the trail)
37. **Landmark from a distance:** the outcrop is built with the ground (up to 160 m ahead), so it is on screen before the refuge effects (120 m). The engineer records the distance ahead of the fox at which the outcrop first enters the view at zoom 0.62 and 1.65, on a phone viewport (390 × 844) and on a desktop one (1280 × 720). The art director confirms that it reads as a landmark at that distance. **[Measure]** + **[Owner]**
38. **The crack mouth:** a dark, readable slot at trail level over `[shelter.x0, shelter.x1]`, drawn 1.5–2.5 m tall, with an overhang lip (a drawn lip ≤ 0.3 m proud of the trail is allowed; the sim stays flat). The mouth is the darkest region of the outcrop in calm and in fire light. **[Owner]** + **[Unit]** (the slot's x range matches `shelter`)
39. **The apron:** sparse grass tufts, bare soil and lichen patches on the near side and around the mouth. Bare granite, gravel or lichen is drawn on the columns where the column hash `h < BARE_DRAW_BELOW` (0.3), in runs of 1–3 m, matching the sim's thin spots. No bare patch is drawn where `h ≥ 0.3`. **[Unit]** (the pure function that picks bare columns) + **[Owner]**
40. **Low fire:** when the apron and span burn, the drawn ground flame is ≤ 0.6 m tall, broken (not a continuous wall) and smoky, and no crown flame is drawn within `CLEAR_M` of the outcrop (this follows from criterion 14). **[Owner]** + **[Measure]** (diagnostics or a recorded check that the drawn flame height there is ≤ 0.6 m)
41. **Followers go in:** on commit, each follower walks along the trail to the mouth and into the crack, then settles inside it, partly visible (head, ears and eyes catch the light; the body sits behind the lip). The boulder-top perch (`rockPerch`) is gone. No follower is drawn on top of the outcrop, floating, or outside `[shelter.x0, shelter.x1]` once sheltered. **[Unit]** (the shelter pose places every sheltered follower inside the mouth range, behind the trail plane) + **[Owner]**
42. Every sheltered follower stays drawn, never fully hidden, for as long as the rock is sheltering, whatever the line length (2 to the full line). **[Unit]** (pose) + **[E2E]** (criterion 67)
43. The fox runs past the mouth at ground level and is never posed inside the crack. **[Owner]** + **[Unit]** (the fox's drawn y equals the trail height over the span)
44. **Effects:** the heat shimmer sits over the mouth (not the span's middle) and scales with the sheltered exposure, so it is faint once the line is in and strong during a crawl window with fire at the mouth. The landing dust ring plays at the mouth centre. **[Unit]** (positions) + **[Owner]**
45. The refuge world marker and the "Rocks" label sit over the mouth centre, not the span's middle. When the inset frames a rock, it centres on the mouth. **[Unit]** + **[Owner]**
46. The art director checks close-ups at 1× and 2×, in calm and in fire light, at High, Medium and Low, and records the verdict in the QA report. Images stay outside git. **[Owner]**
47. `rockFit` and the authored-rock path accept the new shape: a static `refuge-rock` fixture (`?debug=1&swap=refuge-rock:<fixture>`) fits the def's span, height and mouth, and `rockFit.test.ts` covers it. `content/refuges/refuge-rock.json`'s `heightM` matches the new mass (Q2). **[Unit]** + **[E2E]** (`m9-registry` still passes)

### 3.H Reduced motion and reduced flash

48. With reduced motion on: the followers still walk into the crack (it shows the game state), but there is no heat shimmer (as today), no idle bob in the crack, and no new camera motion. **[Unit]**
49. With reduced flash on, fire light on the rock face and in the mouth follows the existing flash limits. No new flicker or strobe source is added. **[Review]** + **[Owner]**

### 3.I HUD, hints, toasts and announcements

50. All rock player text in `copy.ts` matches §4. Deleted keys are gone from `copy.ts` and from every reader (`feedback.ts` sets rock's `full` to `null`), and no live string says the rocks hold 4 or that animals shelter "on" the rocks. The changes:
    - `hint.rockAhead` and `hint.rockNoWater` rewritten or replaced;
    - `toast.rockFull*` deleted;
    - `toast.shelteredRock*`, `toast.closeCallRock*`, `toast.bankedRock*` and `toast.failedRock` reworded;
    - `hud.nextRefuge.rock.sr` and `title.howTo.6` reworded.

    **[Unit]** (copy and feedback tests) + **[Review]**
51. The next-refuge pill for a rock counts to the mouth's near edge (`shelter.x0`), not to `x0`. Its visible text and its `.sr` text show the same number. The "rock ahead" hint fires once per install as the rock comes within `REFUGE_HINTS_UI.rock.ahead.within` (45 m, unless the design spec changes it). The sheltering hint fires once, the first time a line shelters in a rock. Every toast and hint keeps its existing announcement path (the `.sr` key or the visible text, through the announcer queue). No new live region is added. **[Unit]** + **[E2E]** (criterion 66)

### 3.J Measurement and the band (WP-1, WP-4, decisions 8, 11 and 12)

52. `src/agents/ember/` gains a pure per-kind refuge outcome tally. For each kind it records `reached` (refuges where at least one follower emitted `sheltered`), `banked`, `failed` and `failedInCrawl` (rocks only: failed while a crawl window was open). It counts only refuges whose `x1` is below the fox's maximum x at episode end. Rates are per refuge, not per animal. `scripts/m998-bank-rates.mjs` runs `EmberEnv` with `autopilot()` in the default biome over a fixed seed list (default 1–200) to episode end. It prints a per-kind table and JSON with the counts and rates `r_k = banked / reached`, plus `r_rock − r_stream` in percentage points. It runs unchanged on `c320d8f` (with today's autopilot, for criterion 1) and on the branch. **[Unit]** (the tally) + **[Measure]**
53. **The band:** on the branch, over seeds 1–200, `r_rock` is in [0.65, 0.90] **and** `r_rock − r_stream` is in [+15, +35] pp. The script exits non-zero outside the band. The README records the run's numbers and the 95 % half-widths (about ±3.9 pp on the rock, ±4.6 pp on the difference). **[Measure]**
54. `r_stream` on the branch is within ±3 pp of its WP-0 value (streams are untouched). A larger shift is investigated and recorded before the band is accepted. **[Measure]**
55. If the band fails, only `CRAWL_S` is tuned, within its meta range 1.5–2.5 s: raise it toward 2.5 when the rate is above 0.90, lower it toward 1.5 when below 0.65 (physics note §5). Each tuning run is recorded in the README with its rates. If no value in that range passes, the work stops and the physics consultant decides. **[Measure]** + **[Review]**

### 3.K Audio (stone scrape at the mouth)

56. The stone scrape plays once per rock, on the same trigger as today (`refugeEntered`), panned and positioned at the mouth centre. `refugeX` returns the mouth centre for rocks. **[Unit]** (`audio/scene.test.ts`, `game/feel` test)
57. The `stoneScrape` recipe is unchanged (its `audioParity` hash stays). No new sound is added, and the heat tick stays out (README Out). **[Unit]**

### 3.L Frame targets and render budgets (WP-3)

58. With a rock on screen, the outcrop adds at most 2 draw calls over the same scene at WP-0, through the shared batches. **[Measure]**
59. The outcrop's triangles per tier are recorded in the README. A scene with a rock, the apron fire and followers in the crack stays within the overlay's count targets: High 84 draws / 285,606 triangles, Medium 71 / 152,379, Low 47 / 53,802 (`targets.ts`, measured × 1.5). **[Measure]**
60. The outcrop mesh is built once per placement, with no per-frame allocation in the shelter pose or the effects (checked in review; a counter in a unit test where practical). **[Review]**
61. **Frame target:** on a local production build on the developer's machine, at High, Medium and Low, the M9.8 overlay's frame row reads ok (p95 ≤ 16.7 ms + 1 ms slack) over a 120-frame window in two scenes:
    - (a) calm, rock in view 40 m ahead;
    - (b) fire alongside, followers in the crack and the apron burning.

    Seed, x and settings are recorded, as in criterion 2. **[Measure]**
62. The owner's phone check, at the side by side session over the local network on Auto quality, shows the overlay's frame row ok in scene (b), or records the reading. **[Owner]** + **[Measure]**
63. The bundle: the 3D load path's `gzip -9` total grows by at most 2 KB over WP-0, and the critical boot path does not grow. Both are recorded. **[Measure]**

### 3.M Pins (decision 6)

64. `sim/terrainParity.test.ts` is re-pinned in its own commit. The commit message gives the reason (decision 6), and the README carries a diff, per seed, listing each rock def old → new (span, shelter, fuel pattern) and confirming criterion 11 (nothing before the first rock changed). **[Measure]** + **[Review]**
65. `game/lateGame.parity.test.ts` is re-pinned in its own commit, with a diff of what moved, only if its run reaches a rock (criterion 4). GOLDEN is unchanged. Every other "must not move" pin in the header passes with its kickoff values: `git log -p c320d8f.. -- <file>` shows no changed pinned value. The rock rows of `valuePins.test.ts`, `valuePins.moved.test.ts` and `pine.parity.test.ts` change in one commit of their own, listing each row old → new or deleted with the decision behind it (Q1). **[Unit]** + **[Measure]**

### 3.N E2E (WP-5)

66. `e2e/m4-refuges.spec.ts`'s rock test is updated. If seed 6 no longer reaches a rock with the debug autopilot, a seed that does is found and recorded in the spec's header comment with why. It asserts:
    - the HUD pill shows the rock's name;
    - animals entered (`cues.refugeEntered > 0`);
    - the rock resolves `banked`;
    - more than 4 animals sheltered when the line was longer than 4 (replacing the "at most 4" check; decision 4);
    - the console is clean.

    **[E2E]**
67. A new spec `e2e/m998-rock-shelter.spec.ts` (fixed seed, `?debug=1`, Low, waiting on game state, no screenshots) asserts two things.
    - (a) **The followers end inside the shelter.** After the line commits at a rock, every sheltered follower's sim x is in `[shelter.x0, shelter.x1)`, and the renderer's diagnostics report every one of them drawn inside the mouth (a new diagnostics fact, for example per-refuge `sheltered` and `drawnInShelter` counts, added to the contract in tech.md §5.9).
    - (b) **It banks when the front passes.** The same rock resolves `banked` on or after the step where the wildfire front reaches `x1`. It never resolves `failed` on that seed.

    It uses `fastForwardUntil` to a few sim seconds before the commit, then real frames for the drawn check. **[E2E]**
68. The full E2E suite passes on all shards on the PR's final CI run. The README records the new spec's duration, and no shard exceeds the 10-minute budget. **[E2E]** + **[Measure]**

### 3.O The side by side (WP-7, decision 7)

69. A local script (for example `scripts/m998-shots.mjs`, committed; its output not) captures, for the same seed and the same moments relative to the first rock, from `c320d8f` ("before") and the branch ("after"):
    - (i) the approach, with the fox 40 m before the rock's near edge;
    - (ii) calm, followers sheltered, fire far behind;
    - (iii) fire alongside, followers sheltered and the front within 10 m of the rock's near edge.

    Each moment is captured at High 1× and 2× and at Low 1×, on desktop (1280 × 720) and phone (390 × 844) viewports. If the rock's x differs between before and after, "the same moment" means the same position relative to that rock, and the script records both xs. **[Measure]**
70. The script writes a static page that shows each before and after pair side by side, labelled only with the scene name, the tier, the viewport and the commit. **The page gives no caption or explanation of why the animals survive** (the exit test is the owner saying why unprompted). It is served on localhost. The page and the images live in a gitignored folder: `git status` shows none of them and `git ls-files` adds no image. **[Measure]** + **[Review]**
71. The owner reviews the page and signs off before merge. Pass: he can say why the animals survive at the rock without being told, followers are visibly in the shelter, and the fire around the outcrop is low and patchy, never a crown fire at its edge. The README records the date and his words. If he can't say why, the art direction is revised and the page is regenerated. **[Owner]**

### 3.P Docs (WP-6)

72. The live docs describe the new rock and none describes the boulder strip as current:
    - `docs/design/refuges.md`: the rock column (where it comes from, capacity, what threatens it, how it banks, visual and readability, new sounds; the "after banking" cell says the animals come out of the crack, for M9.99);
    - D16's status in `docs/design/decisions.md`, plus a log entry for the capacity, heat-rule and drawn-patchiness changes;
    - the rock lines in `docs/fidelity-audit.md` (#4, W2) marked superseded by M9.98;
    - `docs/design/tech.md`: the `RefugeDefOf<'rock'>` shape, the diagnostics fact from criterion 67 and the measurement script, or "reviewed, no update" for any section that didn't change;
    - the A3 row in `docs/ASSET_ROADMAP.md` and the M16 and M9.99 rows in `docs/ROADMAP.md` (the authored rock's shape: span, mouth, mass; the climb-out from the crack).

    **[Review]**
73. A `grep -rniE "boulder|rocks hold 4|on top of the rocks|1\.5× radiant|EXPOSURE_MULT" docs --exclude-dir=milestones` finds only history, the boulder prop (`boulder` content id) or other non-refuge uses. The README lists each hit with why it stays. **[Measure]**
74. The README's Evidence records every WP-0 and ship number (criteria 1–4, 37, 53–55, 58–63), the hub-file line counts before and after (`loop.ts`, `ThreeRenderer.ts`), and every removal. **[Review]**

### 3.Q Research records (R1, R2, R3, R5)

75. **R1:** every row in `decisions.md` uses `# | Decision | Options considered | Why | Raised by | Kind | Supersedes`, with **Raised by** and **Kind** from the R1 vocabularies. Every deletion (no-dead-code rule) and every tuning change to a physics-note constant is covered by a row. **[Review]**
76. **R2:** `qa-report.md` has a defect ledger table with one row per defect found in M9.98: milestone, finder, stage found, severity, area, escaped-to, fix commit. If none, the table says so. **[Review]**
77. **R3:** the README records start and end dates, owner hours (estimate), number of agent sessions, models used, and number of review/fix loops. **[Review]**
78. **R5:** every GOLDEN, trace, parity or value-pin failure during M9.98 is a row in `decisions.md`'s R5 table: which test, the triggering change, whether it was a real regression or an expected re-pin, and the fix or re-pin commit. The expected re-pins (criteria 64–65) are rows too. If none occurred, the table says so. **[Review]**

## 4. Content spec

The copywriter owns the final wording in `copy.md`. Tone: the M1 and M4 voice (calm, hopeful, plain verbs, second person, no exclamation marks).

**What every line must get right:**
- The rock is a **shelter you get into**, not a platform you stand on.
- **Being early is safe; being late is the risk.**
- The line goes in **when you run past the crack**.

**What no line may say any more:**
- that nothing burns at the rocks (the thin grass does);
- that the rocks hold 4;
- that animals are "on" the rocks.

The refuge stays one short name, used everywhere ("Rocks" may stay; the pill limit is 12 characters with a 3-digit distance). "Rock clearing" in screen-reader text becomes a phrase that names the shelter. Every string lives in `copy.ts`. The drafts below are a starting point, not final.

| Key | Status | Where and purpose | Constraints | Draft |
| --- | --- | --- | --- | --- |
| `refuge.rock.name` | keep (may edit) | Marker label, inset, HUD name | ≤ 12 chars; one word or two short | "Rocks" |
| `hud.nextRefuge.rock` | keep (may edit) | Distance pill | ≤ 12 chars rendered with a 3-digit n | "Rocks {n} m" |
| `hud.nextRefuge.rock.sr` | rewrite | Pill announcement | ≤ 40 chars; names the shelter | "Next rock shelter in {n} metres" |
| `hint.rockAhead` | rewrite | First rock within 45 m | ≤ 60 chars; says where to run (past the crack) and that the animals go in | "Rocks ahead. Run past the crack and they'll crawl in." |
| `hint.rockNoWater` | **replace** with `hint.rockShelter` | The first time a line shelters in a rock | ≤ 60 chars; says why it's safe and what the risk is | "Fire can't see into rock. Get in before it reaches you." (physics note §1) |
| `toast.rockFull`, `toast.rockFull.sr` | **delete** | — | Capacity is the whole line (decision 4) | — |
| `toast.shelteredRock`, `_one` | rewrite | Line sheltered | ≤ 32 chars; "in", not "on" | "{n} sheltering in the rock" / "1 sheltering in the rock" |
| `toast.closeCallRock` | rewrite (variants) | Banked with peak > 0.18 | ≤ 32 chars; says they only just got in | ["Close call +50", "In just in time, +50"] |
| `toast.closeCallRock.sr` | rewrite | Its announcement | ≤ 40 chars | "Close call at the rock. 50 points" |
| `toast.bankedRock`, `_one` | keep (may edit) | Banked | ≤ 32 chars | ["{n} safe. The rock held.", "{n} safe. The fire passed."] / "1 safe. The rock held." |
| `toast.failedRock` | rewrite | Failed (almost always a late arrival) | ≤ 32 chars; says "too late", not "too hot on the rocks" | "Too late. They bolted." |
| `toast.failedRock.sr` | **new** | Fuller announcement (read instead of the visible text) | ≤ 60 chars; teaches the timing | "Too late. The fire reached the crack before they were in." |
| `title.howTo.6` | rewrite | Title "How to play" | ≤ 64 chars | "Rock cracks and your own burnt ground shelter them too." |

The design spec and copy pass may add one diagnostics-free visual cue (for example, a cool glow at the mouth when sheltered, as the existing "cool column"), but no new text.

**No analytics.** The game sends no telemetry. The measurement script and the debug diagnostics carry what tests need.

## 5. Edge cases

| Case | Required behaviour |
| --- | --- |
| Fox jumps over the mouth (airborne the whole time) | No commit; the line keeps following (criterion 17) |
| Fox grounded on the span but outside the mouth | No commit (criterion 17) |
| Fox commits, then keeps running | Committed followers follow the crumbs to the mouth and shelter there; the fox runs on (criteria 18, 22) |
| Fox reaches the rock with no followers | No commit, no `refugeEntered`, no scrape (as today) |
| Line longer than 4, or the full line | All commit and shelter; all are drawn in the crack (criteria 20, 42) |
| A carried owlet | Dismounts and counts as an arrival (criteria 21, 25) |
| A straggler arrives seconds after the rest | The crawl window reopens for everyone (criterion 25) |
| A follower scatters on the approach (existing fire rules) | It never shelters; the rest are unaffected |
| Low fire reaches the mouth during a crawl window | Open exposure applies; it fails if > 0.22 for 0.6 s, otherwise a close call if the peak is > 0.18 (criteria 28, 29) |
| Ground fire stalls in a lull before the apron | Banks through the base rule or the 90 s valve (criterion 30) |
| Crowning pines at the edge of the clearing (18 m) | Contribute 0 at the mouth; the rock doesn't fail from them (criteria 14, 23) |
| Wildfire front passes `x1` before any follower arrives | The base rules apply; the band counts only reached refuges (criterion 52) |
| The rock is behind the fox at episode end without being reached | Not counted (criterion 52) |
| Two rocks in a row | Impossible: placement is unchanged (criterion 10) |
| A rock in the first 340 m | Impossible (`FROM_X` 600); GOLDEN can't see a rock (decision 6) |
| A seed in an E2E spec no longer meets a rock | Find a new seed, record why, never loosen the assertion (criterion 66) |
| The before and after rocks sit at different x | Match by position relative to the rock and record both (criterion 69) |
| A tier is already over target at WP-0 on the developer's machine | Record it. The after reading must not be worse than WP-0's p95 by more than 1 ms on that tier, and it is listed under "Still weak" |
| Reduced motion | Followers still walk in; no shimmer, no bob (criterion 48) |
| Reduced flash | Existing limits only (criterion 49) |
| Authored rock swapped in (`?swap=`) | Fits the span and mouth (criterion 47) |
| A pin outside the expected list moves | Check whether its run reaches a rock; re-pin with a reason, or fix as a regression; GOLDEN stops the work (header) |
| The band can't be met within `CRAWL_S` 1.5–2.5 s | Stop; the physics consultant decides (criterion 55) |

## 6. Out of scope

| Item | Why |
| --- | --- |
| The climb-out from the crack after banking | D17, M9.99 (this milestone only updates its row, criterion 72) |
| The authored rock | M16 A3; the def carries `mass` so it reads one source |
| The "rising heat tick" sound | Never built and not needed to explain the refuge (README Out) |
| Studio tuning of the rock's look | S5 |
| Simulated bare holes in the apron | They turn the apron into a firebreak (decision 9) |
| A fox climb over the rock, or a shelf in the sim | Decision 3; it risks airborne frames at the mouth (physics note §4) |
| Any change to streams, meadows or ponds, or to the shared fail rule | Architecture §5; physics note §6 |
| New fire-grid behaviour | Architecture §2's stop rule |
| A "you missed the crack" hint | The marker over the mouth and the reworded "rock ahead" hint name the crack. We add a hint only if the owner's review shows players miss it |
| Burn-down after the fire passes (P1) | M12 |
| Committed screenshots or E2E image checks | AGENTS.md: no images in git |

## 7. Open questions

Two are worth confirming. Each has a default the team proceeds on unless the owner or architect says otherwise.

- **Q1. The value pins.** Decision 6 names only terrain parity and late-game parity, but `REFUGE_KINDS.rock` is also pinned in `config/valuePins.test.ts` (the whole table), `biomes/pine.parity.test.ts` (`CAPACITY`, `SCORE_MULT`, `FROM_X`) and `config/valuePins.moved.test.ts` (`C_DUST`, `ROCK_FIT_3D`, `rockOutcrop` `C_TOP`). Decisions 4 and 10 change or delete these values on purpose.
  - **Default:** update only those rock rows, in one commit of their own, each row old → new or deleted, with an R5 row (criterion 65), the same way M9.975 deleted its 2D rows.
- **Q2. The `refuge-rock` manifest.** Its entry says `heightM: 1.5`, and the contract's `refuge` size class allows 950 triangles. A 4–8 m, 20–30 m outcrop needs a new `heightM` and may exceed 950 triangles. `content/` belongs to the asset agent.
  - **Default:** the game lane updates its own procedural entry's `heightM` as a recorded content change.
  - **Default:** the procedural outcrop's per-tier triangles are reported, not gated against the class. If they exceed 950, a decision row proposes the `refuge` class budget for M16 A3. The contract stays at v1 unless `assets:check` fails.
