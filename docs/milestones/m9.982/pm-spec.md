# Ember Run — M9.982 Product Spec: The rock, authored

[← M9.982](README.md) · Source of truth for *how*: [`architecture.md`](architecture.md) (starting point §1, the stretch problem §2, the kit §3, contract 2 §4, the asset build §5, asset requests §5b, work packages §6). Decisions: [`decisions.md`](decisions.md) (1–8, binding). What M9.98 built and keeps: [M9.98 pm-spec](../m9.98/pm-spec.md) §3.G (the outcrop on screen), its decisions 57–76 and its [design spec](../m9.98/design-spec.md). Design decisions: [D13, D20, D21](../../design/decisions.md). Contract: [asset-contract.md](../../design/asset-contract.md). This doc owns **what must be true at the end and how we prove it**.

Roadmap row: [ROADMAP.md, M9.982](../../ROADMAP.md). **The picture is the product.** The rock looks like the owner's mockups: `A-boulder-pile.png` (a huge moss-capped granite boulder resting on two big ones over a dark triangular gap, smaller boulders trailing off both ends) and `D-cave-hillside.png` (a tall dark cave mouth framed by leaning jointed rock under a rock head, a turfed knoll over it with shrubs, half-buried boulder groups at both ends). Both are in `scripts/out/m998-side-by-side/formations/` (gitignored, never committed). Everything M9.98 built around the rock (the sim, the mouth, the slots, the crawl, the apron and its fire, the veils, the worn patch, the plants) behaves exactly as before. **Render only:** GOLDEN and every sim pin hold.

Its users:
- **the player on desktop** (primary, D21), who sees the mockup's rock at High in calm and in fire, with the followers fading into its dark mouth;
- **the player on a phone at Low**, who gets the same design, lighter, still readable as a shelter;
- **keyboard, touch and screen-reader players**, for whom nothing changes: no new text, announcement or control;
- **players with reduced motion or reduced flash**, for whom the rock adds nothing that moves or flashes;
- **the owner**, who judges the look side by side with the mockups in a localhost preview **before** the procedural rock is deleted (decision 7);
- **the asset agent and the game engineer**, who need a kit contract the validator enforces and an assembler whose output is testable.

### Verification tags

| Tag | Meaning |
| --- | --- |
| **[unit]** | Vitest, local (`npm run test:run -- --maxWorkers=3`), plus `npm run typecheck` and `npm run knip` |
| **[E2E, runs at first push]** | Playwright in GitHub CI only, **never locally**. Written and type-checked now (`npm run typecheck:e2e`); nothing is pushed in this milestone (decision 2), so these run for the first time when M9.98 + M9.982 are pushed together. The README lists each as "pending first push" until then |
| **[asset-check]** | `npm run assets:check` (contract 2 validator), plus the checks `assets/src/refuge-rock/build.py` prints at the end of every build (named below); both run by the asset agent and recorded in `asset-report.md` |
| **[manual shots]** | Local scripts on a local build (`scripts/m998-shots.mjs`, `scripts/asset-shots.mjs`, `?debug=1&asset=<id>`) and the M9.8 overlay on a local production build (`npm run build`, `vite preview`). Numbers go in the README; images stay outside git |
| **[owner preview]** | The owner's localhost side by side against the mockups (decision 7), and the art director's (designer's) close-ups before it |
| **[review]** | A diff or doc check in code review (records and `git` facts only) |

**Baseline commit:** `39ada3e` (M9.982 kickoff; its code equals M9.98's close, `8fe5295`). "M9.98's procedural rock" means the rock at `39ada3e`.

**Seeds:** seed 6's first rock is a knoll, seed 7's and seed 11's are piles (M9.98 decision 62). **Actor scales:** ×1, ×1.25, ×1.9 (1280 × 720 desktop) and ×2.2 (844 × 390 phone) (M9.98 decision 66). **The 27 plannable shapes:** span {20, 25, 30} m × mass height {4, 6, 8} m × mouth inset {6, middle, span − 10} m, depth 6 + 0.75 × height (today's `rockOutcrop.test.ts` grid, moved to the kit test).

---

## 1. Goal

Every rock refuge looks like the owner's mockup of its formation (rounded, textured granite with a dark mouth the followers fade into) at every rock size, actor scale and tier, with the opening exactly on the sim's mouth and no gameplay change.

## 2. User stories

1. As a **desktop player**, I want the rock to look like real, weathered granite (grain, lichen, moss on top, a dark mouth) so the refuge reads as a place where animals would actually hide.
2. As a **player**, I want my followers to walk into the dark under the rock and fade into it, in the pile as much as in the knoll, so I can see they're inside.
3. As a **player**, I want every rock to look whole (no gaps, seams, stretched boulders or floating pieces) whatever its size or my window size.
4. As a **phone player at Low**, I want the same rock, lighter, that still reads as a shelter and keeps the game playable.
5. As a **player on a slow or failing connection**, I want a rock to be there whenever the sim has one, so I never shelter in an empty clearing.
6. As a **screen-reader, keyboard or touch player**, I want nothing about the refuge's name, hints, toasts or announcements to change.
7. As the **owner**, I want to judge the authored rock next to the mockups on localhost before the procedural rock is deleted.
8. As the **asset agent**, I want a contract that tells me exactly which parts, sockets, textures and budgets a kit needs, and a validator that names what I got wrong.
9. As the **game engineer**, I want an assembler that is a pure, deterministic function I can test at every shape, scale and tier.
10. As the **research lane**, I want decisions, defects, pin failures and effort recorded in the fixed formats (R1, R2, R3, R5).

## 3. Acceptance criteria

### 3.A Kit contract (contract 2, WP-0)

1. `asset-contract.md` and `src/content/contract.ts` are at **contract 2**, with a changelog row (date, M9.982, each change below). A build accepts only `"contract": 2`; every manifest and fixture declares 2 in the same change, and fixtures regenerate byte for byte with `npm run assets:fixtures`. `contract.test.ts` passes (every new key, part name, socket and budget number appears on the page). **[unit]**
2. **Parts.** A `refuge` entry may declare `parts`: a non-empty list of distinct node names. Allowed names: `core` (required when `parts` is present), optionally `core_tall` (see Q1), and wing names matching `trail_<l|m|s>`, `shoulder_<l|r>` or `cap_<l|r>`. Every declared part must exist as a node in **every** tier's file, and the file may hold no other top-level mesh node. Errors name the entry, tier and node: `refuge-rock-pile low: missing part "trail_s"`, `node "rock_07" is not a declared part`. **[unit]** (schema and validator tests) + **[asset-check]**
3. **Sockets.** A kit declares `sockets: ["socket_mouth_l", "socket_mouth_r"]`; both exist as empty child nodes of `core` (and of `core_tall` if present) in every tier, at y = 0 ± 0.05 m, z within ± 0.1 m of each other, and 4.0 ± 0.1 m apart in x, `_l` at lower x. Each failure is its own message (`socket_mouth_r is 4.32 m from socket_mouth_l; contract 2 needs 4.0 ± 0.1`). **[unit]** + **[asset-check]**
4. **Space for kits.** Each part's own origin sits at its bottom centre (its bounding-box bottom at y = 0 ± 0.02 m, centred in x and z within 10 %); +Y up; front faces +Z. The file-level centring rule (§3) does not apply to kits. `heightM` is the assembled maximum (9); the validator fails any part taller than `heightM`. **[unit]** + **[asset-check]**
5. **Materials and textures.** Per kit file: exactly one material, exactly two images (base colour and a tangent-space normal map, glTF +Y convention), both power-of-two, square, and **equal to** the tier's cap (1024 / 512 / 256 px). Embedded only, no glTF extensions. **Refuge kits may bake ambient occlusion and cavity into the base colour** (contract 2 amends §11 for the `refuge` class only); baked sun, shadow or directional light stays forbidden. **[unit]** + **[asset-check]**
6. **Budgets.** The `refuge` class budget is re-set from the asset agent's measurement, never above the proposed **4,000 / 2,400 / 1,200 triangles (High / Medium / Low)** and never above M9.98 decision 69's procedural budget for either formation. `assets:check` fails a tier file whose parts, each counted once, exceed it; the assembled worst case is criterion 15. File bytes follow the contract's rule (measured × 1.5, plus one byte per texel **per image**), with hard ceilings per formation file of 6 MB High, 2 MB Medium, 0.75 MB Low. **[unit]** + **[asset-check]**
7. Tier files are the same design, lighter: same parts, same sockets (positions within ± 0.02 m across tiers), triangles High ≥ Medium > Low. **[asset-check]**
8. A fixture kit `test-rock-kit` (`content/fixtures/refuges/`, from `make-fixtures.ts`) with a `core`, two sockets and two wing parts, plus one negative fixture per new rule (missing part, missing socket, sockets 4.4 m apart, a third image) exercises criteria 2–7. **[unit]**

### 3.B Assembly (WP-0, WP-3)

The assembler (`src/render/three/refugeKinds/rockKit.ts`) is a pure function of the def, the tier, the actor scale and the kit's part bounds. Its limits live in a config block with a `.meta.ts` (ratchet and inline guards pass). Criteria 9–20 run on the fixture kit in WP-0 and on both real kits from WP-3, over the 27 shapes × 4 actor scales × 3 tiers × 2 formations.

9. **The mouth lands on the sim's mouth.** World x of `socket_mouth_l` and `socket_mouth_r` equals `shelter.x0` and `shelter.x1` within ± 0.05 m, at trail level (y = base height ± 0.05 m). **[unit]**
10. **The followers fit the authored opening.** For every follower slot `rockCrawl` fits (lines of 1, 4 and 12), M9.98's slot-ray test passes against the assembled rock: no rock triangle blocks the segment from the slot's head point to the camera. The pile's gap apex is ≥ `PILE_GAP_FOX` (1.55) drawn fox heights at every actor scale. **[unit]**
11. **Wings reach the span ends.** The assembled footprint at ground level covers `[x0, x1]` with no uncovered interval, and extends at most 3 m past either end (M9.98's limit). The pile thins toward its ends (each outermost wing piece is no taller than its inner neighbour); the knoll ends in a `cap` on both sides. **[unit]**
12. **No gaps between pieces.** Every pair of neighbouring pieces overlaps in x by at least the config's overlap (default 0.3 m) at ground level, and no piece floats: every piece's bottom is within 0.05 m of the base height under it (half-buried pieces may sink up to 30 % of their height). **[unit]**
13. **Scaling limits.** Wing pieces: x scale in [0.85, 1.15], y/x and z/x in [0.8, 1.2], mirroring in x allowed. Core: x scale set by the sockets (in [0.975, 1.025], from criterion 3's tolerance), y/x and z/x in [0.8, 1.2]. No piece is sheared or rotated except about Y by ≤ 10°. **[unit]**
14. **Height and depth.** The assembled top **including plants** is ≤ `heightM` (9.0 m) above the base height at every shape and scale. The rock's own top is within [0.85, 1.15] × the lifted target (`min(mass.height × lift, 9)`, M9.98 decision 66). The front stays behind the trail (no rock vertex at z > `FACE_Z` + 0.3 m, the M9.98 lip allowance), and the back is no deeper than the lifted depth + 10 %. **[unit]**
15. **Assembled budget.** Triangles of the placed pieces (each copy counted) ≤ the class budget (criterion 6) per tier; plants are counted apart and stay within M9.98 decision 69's plant caps. The maxima per formation, tier and scale are recorded in the README. **[unit]** (table in the README)
16. **Determinism.** Same def, tier and actor scale give an identical placement plan (parts, order, transforms, deep-equal) and identical merged vertex buffers (hash), independent of placement order and of other rocks; the assembler uses the def's seed, never `Math.random` or the clock. Over seeds 1–50 to 6 km, both formations are used and their share stays within 40–60 % (`rockFormation(def)` unchanged). **[unit]**
17. **Plants at piece feet.** The instanced tufts and shrubs (existing forest geometry, M9.98 decision 65) sit within 1.5 m of a piece's foot or on the knoll's turf, never inside the mouth's `[shelter.x0, shelter.x1]` at trail level, never floating (base within 0.05 m of the surface under it). Joins between pieces get at least one plant where the overlap is at ground level. **[unit]** + **[manual shots]**
18. **Dressing fitted.** The veils lie inside the core's opening (no veil vertex outside the opening's outline as seen from the game camera) and in front of the interior back wall; the worn patch spans the mouth; the apron and its fire are unchanged from M9.98. **[unit]** + **[manual shots]**
19. **Lifecycle.** A rock's merged geometry is built once per placement (no per-frame allocation) and disposed when the rock is dropped: placing and dropping 20 rocks returns `renderer.info.memory.geometries` to its baseline. Kit textures are shared by every rock of that formation and disposed with the renderer. **[unit]**
20. A tier change or an actor-scale change re-assembles placed rocks; the old rocks stay drawn until the new tier's kit is loaded (never an empty frame). **[unit]**

### 3.C Loading and failure (WP-0, WP-4)

Decision (recorded as a new row in decisions.md): **after the swap, a rock whose kit is loading or failed draws a code-built stand-in**, so a rock is never missing and always reads as a shelter.

21. Both kit entries are `critical: false`; the boot path no longer waits for any rock (`criticalBoot.test.ts` updated). A formation's current-tier kit is requested once, the first time a rock of that formation is within `REFUGE_GROUND_3D.AHEAD` + `PREFETCH_M` (config, default 240 m) ahead of the fox, and held for the run. **[unit]**
22. **Before the swap** (WP-0 to WP-3): while a kit is missing, loading or failed, that formation draws M9.98's procedural rock. **[unit]**
23. **After the swap:** while a kit is loading, or after it failed (the loader's one retry included), that formation draws the **stand-in**: the same assembler fed a built-in proxy kit of a few rounded low blocks (two jambs and a lintel over an opening at `[shelter.x0, shelter.x1]`, low trailing blocks out to `x0` and `x1`), untextured, in the plain rock Lambert material with today's pinned colours, ≤ the Low budget (1,200 triangles) on every tier, with the full dressing (veils, worn patch, plants, apron). Criteria 9–14 and 16 hold for it. **[unit]**
24. A rock keeps the look it was placed with until it is dropped, so a kit finishing its load never swaps a rock on screen (no pop); rocks placed after the load use the kit. **[unit]**
25. A failed tier falls back to the formation's last loaded tier if there is one, otherwise to the stand-in. Each failure adds exactly one line to the loader's `errors` (existing format) and nothing else; play, sheltering, the crawl and banking are unaffected. **[unit]** (loader mocked to reject)
26. Diagnostics (`content` block) report per placed rock: `formation` (`pile` | `knoll`), `look` (`kit` | `stand-in` | `procedural`) and the socket world xs. The new facts are added to tech.md §5.9. **[unit]**
27. On seeds 6 and 7, when the first rock is placed, diagnostics report `look: 'kit'` with the expected formation, both socket xs within ± 0.05 m of the def's mouth, and a clean console. **[E2E, runs at first push]**
28. With the kit's `.glb` requests aborted (`page.route`), the first rock reports `look: 'stand-in'`, the line still shelters with every sheltered follower `drawnInShelter`, the rock resolves as the sim decides, and the only console error is the loader's one line. **[E2E, runs at first push]**

### 3.D The visual gate (WP-1 to WP-3)

All checks at 1× and 2×, in calm, in fire alongside and with the apron burning, at High, Medium and Low, on desktop (1280 × 720, ×1.9) and phone (844 × 390, ×2.2, Low is the gate there; High and Medium are looked at but not gated, D21), and in the refuge inset. Seeds 6 (knoll), 7 and 11 (pile). Shots by `scripts/m998-shots.mjs` (`ROCKS`, `TIERS`, `DPRS`, `MOMENTS`).

29. **Silhouette and proportions** match the mockup of the formation, measured on the desktop ×1.9 calm shot against the mockup, each within ± 20 %: rock top ÷ drawn fox height (pile ≈ 4.5, knoll ≈ 4.2); opening apex ÷ rock top (pile ≈ 0.31, knoll ≈ 0.6); the opening sits under the formation's highest mass (pile: under the huge boulder; knoll: under the rock head). The engineer records the measured ratios. **[manual shots]** + **[owner preview]**
30. **Composition.** Pile: one huge rounded boulder resting on two big ones, a dark triangular gap between them, boulders trailing off both ends large to small. Knoll: a tall pointed cave mouth framed by leaning jointed rock under a rock head, a smooth turf dome highest over the cave sloping down both sides, half-buried boulder groups at both ends. No boulder reads as an egg, slab or bead row; no doorway on a plinth (the owner's M9.98 rejections). **[owner preview]**
31. **Surface.** Rounded granite with readable grain, chips and lichen speckle from the normal map and the base colour at 1× on High; **moss only on upward-facing surfaces**: the build's moss mask covers ≤ 2 % of texels on faces with normal y < 0.3 (printed by `build.py`). The normal map is not flat: ≥ 25 % of its texels tilt > 5° from +Z (printed). No baked sun: the build's lighting is AO and cavity only. **[asset-check]** + **[owner preview]**
32. **Knoll turf.** In the calm desktop shot, the turf's mean colour is within ΔE 10 (CIE76) of the live meadow ground at the knoll's foot, so the knoll sits in its meadow (M9.98 decision 71's intent). **[manual shots]**
33. **Dark interior.** The opening stays the darkest region of the rock: the mean relative luminance of a box inset 15 % inside the opening (followers masked) is ≤ ⅓ of a same-size box of face beside the mouth (M9.98 design-spec §2 readability check), in calm and fire, every tier, both formations. From the game camera no sky or background shows through the opening. **[manual shots]**
34. **Followers fade into the dark (R2 row 1, M9.98 R2 row 23).** In the sheltered shots, each sheltered follower's head is still visible (M9.98 criterion 42), and the ratio (mean luminance of followers' bodies inside the opening ÷ the adjacent face box) in the pile is ≤ 1.1 × the knoll's, at High and Low, calm and fire. The README records both ratios and the R2 row's fix commit. **[manual shots]** + **[owner preview]**
35. **No seams.** At 2× on High, calm and fire, no line, colour step, texel-density jump or crack is visible where pieces meet; texel density across all placed pieces of a rock is within ± 25 % of the core's. **[unit]** (texel density) + **[manual shots]**
36. **Light.** The kit material goes through `adaptMaterial` (base colour, normal map, Lambert look, fog, rim, fire glow, mood): in fire, the face toward the fire warms like the M9.98 rock did; rock casts and receives shadows on the tiers that draw them. Reduced flash: no new flicker source; reduced motion: nothing on the rock moves. **[unit]** (material shape) + **[manual shots]**
37. **Inset.** In the refuge inset (rock off screen, sheltered, fire alongside; High and Low, phone), the kit rock draws, centred on the mouth, and the followers' heads read at the inset's minimum width (168 px). **[manual shots]** + **[owner preview]**
38. **Landmark.** The rock enters view at the same distance ahead as M9.98's (placement window unchanged) and reads as a landmark there at zoom 0.62 and 1.65. **[manual shots]**
39. **The art director accepts the method** after WP-1 (one pile `core` in game at 1× and 2× on every tier next to the mockup) and **both kits** after WP-3, with a verdict per criterion 29–38 in the QA report. **[owner preview]**
40. **The owner signs off** on a localhost side-by-side page (mockup | authored rock | M9.98's procedural rock, same seed and moment) **before WP-4 starts**. The page has labels only (formation, moment, tier, viewport, commit), lives in a gitignored folder, and adds no file to `git ls-files`. The README records the date and his words. If he doesn't sign off, WP-4 does not start; the kits are revised and the page regenerated. **[owner preview]**

### 3.E Performance (WP-3)

Measured on a local production build, same machine and session, A/B against `39ada3e`; seeds 6 and 7; scenes (a) calm, rock 40 m ahead and (b) fire alongside, followers sheltered, apron burning; 1280 × 720 at DPR 2; 120-frame windows. Machine, browser, viewport and DPR recorded.

41. **Triangles per tier as assembled** are within criterion 15's budget, and the scene's triangles stay within the overlay targets (High 285,606, Medium 152,379, Low 53,802). **[unit]** + **[manual shots]**
42. **Texture memory per tier** (computed from the uploaded textures: 2 maps × side² × 4 B × 4/3 for mips) is ≤ 11.2 MB High, 2.8 MB Medium, 0.7 MB Low per formation, and ≤ twice that with both formations loaded. Recorded in the README with each file's download bytes. **[unit]** (computed from the loaded kit) + **[manual shots]**
43. **Draw calls per rock.** The assembled rock geometry draws as one mesh (one draw per pass it takes part in); the dressing draws no more than M9.98's. Scene draws in (a) and (b) are ≤ M9.98's for the same seed and tier, and within the overlay targets (84 / 71 / 47). **[manual shots]**
44. **Frame delta on desktop High** against M9.98's procedural rock: `timeRender` p50 rises by ≤ 0.5 ms (the measured noise) in both scenes for both formations, frame p50 reads 16.7 ms, and p95 is no worse than M9.98's + 1 ms (High's p95 was already over before M9.98; that exception carries). Medium and Low are recorded under the same rule. A tier that breaks this **stops the work** and the owner is asked (D21 point 3). **[manual shots]**
45. **Phone at Low:** the owner's phone over the local network, Low, scene (b): the overlay's frame row reads ok, or the reading is recorded and judged playable by the owner. **[owner preview]** + **[manual shots]**
46. **Bundle:** the `ThreeRenderer` chunk's gzip size after WP-4 is ≤ its size at `39ada3e` (289,017 B); `index` (the critical boot path) does not grow. The `.glb` files are not in any JS chunk. **[manual shots]**
47. The existing `e2e/m98-frame-budget.spec.ts` passes. **[E2E, runs at first push]**

### 3.F Licence and manifest (WP-2)

48. `content/refuges/refuge-rock-pile.json` and `refuge-rock-knoll.json` validate against contract 2 with the content in §4, written by the asset agent. **[asset-check]**
49. `licence.origin` is `authored`, `spdx` `MIT`, `author` names the build script, `tool` names Blender with its exact version (5.3.1), `plan` gives the build command with formation and seed, and `inputs` lists the mockup the kit was judged against (path, licence, author). No external image, photo texture or third-party model is used; `build.py` reads no image file. **[asset-check]** + **[review]**
50. **Repeatable.** Running `build.py` twice with the same seed gives byte-identical `.glb` files, or a recorded diff limited to non-geometry, non-image metadata; the sha256 of every tier file is in `asset-report.md`. **[asset-check]**
51. `asset-report.md` exists with, per kit: the route and its cost (Blender, no paid plan), parts, per-tier triangles (file and assembled max), texture sizes and memory, file bytes, the Blender version, the seed, the determinism result and the judging rounds. **[review]**

### 3.G Swap and delete (WP-4, only after criterion 40)

52. **Goes:** `refugeKinds/rockOutcrop.ts`, `rockBoulder.ts`, `rockShade.ts`, `rockMaterial.ts`'s shader detail path, `rockFit.ts` (the whole-model stretch), the `refuge-rock` generator (`content/generators/rock.ts` and its registration), the `refuge-rock` manifest entry, and their tests (`rockOutcrop.test.ts`, `rockFit.test.ts`); `refuge-rock` leaves the contract's generator list (§15) and `contract.ts`. Every `ROCK_OUTCROP_3D` / `ROCK_OUTCROP_COLORS_3D` key that no remaining file reads goes with its `.meta.ts` entry. Each removal is a decisions.md row. `npm run knip` passes. **[unit]** + **[review]**
53. **Stays:** `render/shared/rockShelter.ts` (mouth, opening profile, slots), `actors/rockCrawl.ts`, the apron and its fire (`fire.ts`, `ROCK_APRON_3D`), the veils, the worn patch, the plants (`terrain/understorey.ts`), `rockFormation(def)`, the lift (decision 66), and the plain rock material used by the stand-in. Their tests pass unchanged except for imports. **[unit]**
54. **Pins that must not move:** GOLDEN (`sim/world.test.ts`), `sim/terrainParity.test.ts`, `game/lateGame.parity.test.ts`, `game/loop.trace.test.ts`, `audio/audioParity.test.ts`, `game/rareBranches.parity.test.ts`, `biomes/pine.parity.test.ts`, and every non-rock row of the value pins. `git diff 39ada3e -- src/sim src/agents` is empty. If GOLDEN or a sim pin moves, the work stops (it means the render reached the sim). **[unit]** + **[review]**
55. **Pins that may move, each in its own commit with the argument and a diff:**
    - `render/three/renderParity.test.ts`: only the rock's draw commands (its geometry, material and texture bindings) may change; any other command moving is a regression and is fixed, not re-pinned;
    - the value-pin rows of deleted rock constants (`valuePins.moved.test.ts`'s `rockOutcrop.ts:C_TOP`, `C_SHOULDER`, `C_SIDE` and any deleted `ROCK_OUTCROP_3D` row): deleted, each listed old → deleted with its decision.

    Each is an R5 row. **[unit]** + **[review]**
56. `e2e/m9-registry.spec.ts` expects `refuge-rock-pile` and `refuge-rock-knoll` (form `model`) instead of `refuge-rock`, and its static-rock swap uses `test-rock-kit`; `e2e/m4-refuges.spec.ts`'s rock test and `e2e/m998-rock-shelter.spec.ts` pass with assertions unchanged. **[E2E, runs at first push]**
57. The swap lands in its own commit after the owner's sign-off, so reverting it restores the procedural rock. **[review]**

### 3.H Records (WP-5)

58. **decisions.md (R1):** rows for contract 2, the measured budget, the stand-in, the prefetch, `core_tall` (Q1), each deletion, and the R2 row 1 fix; columns `# | Decision | Options considered | Why | Raised by | Kind | Supersedes`. M9.98 decision 69 is marked superseded by the measured budget. **[review]**
59. **R5:** every GOLDEN, trace, parity or value-pin failure is a row (test, trigger, real regression or expected re-pin, commit); the expected moves of criterion 55 are rows; "none" if none. **[review]**
60. **R2:** the README's defect ledger has every defect found in M9.982; row 1 (M9.98 row 23) carries its fix commit. **[review]**
61. **R3:** the README records start and end dates, owner hours, agent sessions, models used and review/fix loops. **[review]**
62. **Live docs:** `asset-contract.md` (contract 2 changelog, §§3, 8, 10, 11, 15), tech.md (§5.9 diagnostics facts, §5.10 kit handle and stand-in, or "reviewed, no update"), `refuges.md` (the rock's visual), D20's status line in `docs/design/decisions.md` plus a log entry, the A3 row in `ASSET_ROADMAP.md` (rock done early; meadow, stream and props still M16), and the M16 row in `ROADMAP.md`. M9.98's docs are not edited. **[review]**
63. **README Evidence:** every number from criteria 15, 29, 32–34, 41–46, hub-file line counts (`loop.ts`, `ThreeRenderer.ts`) before and after, and each E2E criterion marked "pending first push". **[review]**
64. No image is added to git (`git ls-files | grep -iE '\.(png|jpe?g|webp|gif)$'` unchanged), including history. **[review]**

## 4. Content spec

**Player text: none new, none changed.** "Rocks", the pill, the hints, the toasts and every `.sr` string stay as M9.98 left them. The loading state and the stand-in have no text, spinner or toast: the player sees a rock either way. No telemetry.

**Manifest (pile shown; the knoll is the same with its own id, parts, seed and mockup):**

```json
{
  "contract": 2,
  "id": "refuge-rock-pile",
  "type": "refuges",
  "sizeClass": "refuge",
  "heightM": 9,
  "motion": "static",
  "parts": ["core", "trail_l", "trail_m", "trail_s"],
  "sockets": ["socket_mouth_l", "socket_mouth_r"],
  "critical": false,
  "source": {
    "kind": "authored",
    "tiers": { "high": "refuge-rock-pile/high.glb", "medium": "refuge-rock-pile/medium.glb", "low": "refuge-rock-pile/low.glb" }
  },
  "licence": {
    "origin": "authored",
    "spdx": "MIT",
    "author": "Ember Run (assets/src/refuge-rock/build.py)",
    "tool": "Blender 5.3.1 (headless)",
    "plan": "Blender -b --python assets/src/refuge-rock/build.py -- --formation pile --seed <n>",
    "inputs": [{ "url": "scripts/out/m998-side-by-side/formations/A-boulder-pile.png (local, gitignored; style target only)", "licence": "MIT", "author": "Ember Run (owner-approved mockup, M9.98)" }]
  }
}
```

The knoll: `"parts": ["core", "shoulder_l", "shoulder_r", "cap_l", "cap_r"]`, input `D-cave-hillside.png`. Add `core_tall` to either list if Q1's default applies.

**Node names in each `.glb`:** the parts above (one mesh node each), `socket_mouth_l` and `socket_mouth_r` as empties under `core` (and `core_tall`). One material, named `rock`. Two images: base colour, normal map.

**Look words** (the asset brief and the art director's checklist): rounded grey granite, fine grain, chips and hairline cracks, pale lichen speckle, moss in soft patches on tops only, darker in crevices and toward the ground, a near-black interior; the knoll's turf a smooth meadow green draped over the rock with a ragged fringe.

## 5. Edge cases

| Case | Required behaviour |
| --- | --- |
| Shortest span (20 m), mouth at an end (inset 6 m) | Core plus at least one wing on the short side reaching the end (crit 11); no wing squeezed below 0.85 (crit 13): a shorter wing piece is picked instead |
| Longest span (30 m) | Wings repeat in seeded order out to the end; no visible repetition of the same piece side by side unmirrored (crit 30) |
| Mass 4 m at ×1 vs mass 8 m at ×2.2 (target 9 m) | Top within ± 15 % of the target, never over 9 m with plants (crit 14); Q1 if one core can't span the range |
| Knoll crown plants near 9 m | Plants dropped or lowered so the total stays ≤ 9 m (crit 14) |
| Actor scale changes mid-run (window resize) | Rocks re-assemble; old rocks stay until the new ones exist (crit 20) |
| Quality tier changes (Auto) | New tier requested; old tier drawn until ready; a failed tier keeps the last loaded one (crits 20, 25) |
| Kit still loading when a rock enters view | Stand-in (after swap) or procedural (before), kept until that rock is dropped (crits 22–24) |
| Kit fails (404, corrupt, network) | One retry, then fallback; one error line; gameplay unaffected (crit 25, 28) |
| Both formations in one run | Each loaded on first need; memory ≤ twice one formation (crit 42) |
| Renderer destroyed while a kit loads | The load is discarded; nothing is added after destroy (existing loader rule) |
| `?debug=1&asset=refuge-rock-pile` | Places the kit through the same assembler on a synthetic def (span 25, middle mouth) |
| `?debug=1&swap=refuge-rock-pile:test-rock-kit` | The fixture kit is assembled in place; diagnostics report it (crit 56) |
| A line of 12 followers | Every slot inside the opening and passes the slot-ray test (crit 10) |
| Reduced motion / reduced flash | No rock motion; fire light follows existing flash limits (crit 36) |
| Phone at Medium or High | Allowed, not gated (D21); Low is the phone gate |
| Blender output differs between two runs | Recorded diff limited to metadata, or the build is fixed (crit 50) |
| Owner doesn't sign off | WP-4 doesn't start; kits revised (crit 40) |

## 6. Out of scope

| Item | Why |
| --- | --- |
| KTX2/Basis compression and the painterly texture style guide | M16 A0 (D20); PNG/JPEG embedded at the caps is accepted here |
| The burnt meadow, stream and other A3 props | M16 A3 |
| Any change to the sim, the mouth, the slots, the crawl rule, banking or the apron's fuel | Render only; M9.98 owns them |
| A burnt or scorched variant of the rock after the fire passes | Burn-down is P1 (M12); the rock is relit by fire glow only |
| More formations or per-biome rock variants | Two formations are what the owner picked (M9.98 decision 57) |
| Studio tuning of the rock | S5 |
| New player text, hints or sounds | Nothing about play changes |
| Final texture memory and download budgets, CI gates | M24.4 (D21); here they're recorded and capped by criteria 6 and 42 |
| Pushing, PRs, running E2E | Decision 2: one PR with M9.98 later |

## 7. Open questions

- **Q1. One core can't reach every height within the scaling limits.** The lifted target runs 4–9 m (×1 with a 4 m mass to ×2.2 with an 8 m mass); a core with x fixed by the sockets and y/x in [0.8, 1.2] covers at most about 1.5× in height, and ±15 % tolerance stretches that to about 2×, short of 2.25×. **Default:** a kit may carry an optional `core_tall` (same sockets, same opening), and the assembler picks the core whose scaled top best fits the target. This keeps the boulders round instead of loosening the scaling limits. Recorded as a decision; the architect can overrule before WP-1 ends.
- **Q2. The stand-in is the only rock geometry left in code after the swap.** **Default:** keep it (criterion 23); it's small, has no textures, and keeps a rock on screen when a kit can't load. The owner sees it in the preview page (one stand-in panel) and can ask for it to be removed.
