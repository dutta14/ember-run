# M9.982: The rock, authored

**Status:** ✅ closed 2026-12-30 · **Branch / merge:** `game/m9.982` (stacked on `game/m9.98`), asset lane `asset/a3-refuge-rock` merged in · one PR with M9.98 ([decision 2](decisions.md)) · **Record:** full plus an asset report ([decision 1](decisions.md))

## Scope

The rock refuge's procedural mesh is replaced by authored, textured rock built by a headless Blender script: a **boulder pile** and a **cave in a grassy knoll**, matching the owner's mockups, each an authored kit assembled per rock so the opening always lands on the sim's mouth ([architecture](architecture.md)). Everything M9.98 built around the rock stays: the sim, the mouth, the follower slots and crawl, the apron and its fire, the veils, the worn patch and the plants. Pulled forward from M16 A3 (owner, 2026-12-30; [D20](../../design/decisions.md)).

**Out:** KTX2 texture compression and the painterly style guide (M16 A0); the burnt meadow, stream and props (M16 A3); studio tuning of the rock (S5).

**Exit test** (ROADMAP): both formations pass the asset gate (contract, fidelity at every tier in calm and fire light, readability in play and in the refuge inset, licence recorded), judged side by side against the mockups by the owner. Followers read as inside the dark. Each tier holds the approved per-rock budget and the provisional M9.8 targets on desktop High (D21); the phone is checked at Low. GOLDEN, terrain and late-game parity unchanged; render parity re-pinned only for the rock's draw commands. The procedural rock code is gone.

## Kickoff checks

| Check | Result |
| --- | --- |
| Polish roadmap | No open item is about the rock ([decision 8](decisions.md)) |
| Research requests | None name M9.982 |
| Should it stay? | Yes: the owner chose this milestone on 2026-12-30 over more procedural passes |
| Owner questions | Taken as defaults under the owner's "complete the entire milestone" ([decision 2](decisions.md)); each is in decisions.md for review |
| Tools | Blender 5.3.1 installed (owner permission, 2026-12-30), headless works |

## Plan

See [architecture.md](architecture.md) §6: WP-0 contract 2 and the kit assembler (game), WP-1 pipeline proof and WP-2 both kits (asset), WP-3 integration and the owner preview, WP-4 swap and delete, WP-5 records.

## Evidence

_Filled by the engineer and the asset agent._

### WP-0: contract 2 and the kit assembler (game, 2026-12-30)

Commits `055b59b` (contract 2), `726cfe8` (assembler and dressing extraction), `ef41ea4` (wiring), plus the records commit. Decisions [12–31](decisions.md).

| Check | Result |
| --- | --- |
| `typecheck`, `typecheck:e2e`, `typecheck:studio`, `knip` | Pass |
| `test:run` | 166 files, 3,575 tests, all pass (new: `rockKit.test.ts` 16, `rockKits.test.ts` 13, plus contract, schema and validator cases) |
| `build`, `studio:build` | Pass |
| `assets:check` | `62 entries, 18 files, contract v2, OK`; the kit fixtures `test-rock-kit` and `test-rock-kit-knoll` pass, `validate.test.ts` rejects, by name, a missing part, an undeclared mesh node, a missing socket, sockets 4.4 m apart or off trail level, a third image, a second material, a texture under the tier cap, an origin off the foot, and triangles over budget |
| GOLDEN, sim pins, `renderParity`, `valuePins` | Unchanged; `git diff 39ada3e -- src/sim src/agents` is empty |
| E2E | None run locally (owner rule); none added at WP-0 |
| Bundle (`ThreeRenderer` gzip) | 294.36 kB → 297.72 kB with the kit path beside the procedural rock; `index` unchanged (303.28 kB); measured against pm-spec 46 after WP-4 |
| Hubs | `game/loop.ts` 239 lines, `ThreeRenderer.ts` 197 |

Until the asset lane delivers, the kit path runs on the fixtures only (`?debug=1&swap=refuge-rock-pile:test-rock-kit`); the game draws M9.98's procedural rock, so no player sees a change.

### WP-3: integration and the owner preview (game, 2026-12-30)

Merges `27cfbe6` (asset round 1) and `b1ca49a` (round 2). Commits `f2fa9b0`, `0417457`, `493e8d9`, `c63020a`, `16561a7`, `6ead86b`, `2315fc7`, `5d29640`, `71ba2f5`, `ed0546c`, plus the records commit. Decisions [32–49](decisions.md).

| Check | Result |
| --- | --- |
| `typecheck`, `typecheck:e2e`, `typecheck:studio`, `knip` | Pass |
| `test:run` | 167 files, 3,611 tests, all pass (`rockKitShipped.test.ts` 18 on the real `.glb` files: sockets through each core, mirrored tangents, pm 10 slot rays, pm 18 veils, the staircase, the shoulder sink, the ±35° see-through, the assembled budget, the scenery look) |
| `build`, `studio:build` | Pass |
| `assets:check` | `64 entries, 24 files, contract v2, OK`; ignores `assets/src/**` |
| GOLDEN, sim pins, `renderParity`, `valuePins` | Unchanged; `git diff 39ada3e -- src/sim src/agents` is empty |
| E2E | None run locally (owner rule) |
| Assembled triangles, max over plannable rocks (High / Medium / Low) | Pile 3,597 / 2,236 / 1,076; knoll 2,969 / 1,777 / 888: inside 4,000 / 2,400 / 1,200 with no repeat cap (decision 33) |
| Frame time, `timeRender` p50 against M9.98's procedural rock (same machine, scenes a / b) | High +0.2 / −0.3 ms, Medium +0.1 / +0.3, Low −0.2 / +0.2: noise; `scripts/out/m998/perf/authored.json` against `after.json` |
| Draws per rock | Pile 3 piece kinds, knoll 4, plus worn patch, veil and plants: +4–5 draws per scene |
| Texture memory per formation (base colour + normal, mips) | ≈ 11.2 MB High, 2.8 MB Medium, 0.7 MB Low |
| Bundle (`ThreeRenderer` gzip) | 297.72 kB (WP-0) → 301.18 kB; `index` unchanged (303.28 kB); pm-spec 46 is judged after WP-4 |
| Meadow match (pm 32, calm desktop, knoll's foot) | ΔE76 5.9 High, 7.8 Medium, 8.9 Low (≤ 10) |

Evidence images (all regenerated after the round-2 merge and the look fix, decision 49):
- close-ups, calm / fire / apron × High / Medium / Low × 1× / 2×, desktop 1280×720: `scripts/out/m998/close/authored/`; phone 844×390 at Low: `scripts/out/m998/close/authored-phone/`; the knoll on `core_low` at actor scale 1 (request g): `scripts/out/m998/close/authored-x1/calm-R1-high-2x.png`;
- in game beside the mockup: `scripts/out/m998-side-by-side/compare/`; the side-by-side page (`index.html`, served on :4983) has an "authored" column beside M9.98's "after";
- this checkout's dev server (:5199) draws the kits: `?seed=7` (pile, first rock) and `?seed=6` (knoll, first rock).

Asset requests (g)–(j): (g) the shoulders sink 19–23 % on `core_low` (decision 43, tested, close-up above); (h) the lead veil and floor veil hide the knoll's lit strip (decisions 44, 48); (i) texel density accepted (decision 47); (j) flip and scale: mirrored wings light as their unmirrored twins (decision 34, tested); silhouette against the backdrop and distance: the calm High 1× shots; ±35° see-through: tested at every tier (decision 48); meadow colour: above.

### WP-4: swap and delete (game, 2026-12-30)

The owner approved the preview (decision 52). Commits `4fb78f0` (swap, stand-in, deletions, tests and guards), `6bdfd2c` (render parity re-pin, alone), plus the records commit. Decisions [53–57](decisions.md).

| Check | Result |
| --- | --- |
| `typecheck`, `typecheck:e2e`, `typecheck:studio`, `knip` | Pass |
| `test:run` | 166 files, 3,579 tests, all pass (new: `rockStandIn.test.ts` 3; deleted: `rockOutcrop.test.ts`, `rockFit.test.ts`) |
| `build`, `studio:build` | Pass |
| `assets:check` | `62 entries, 21 files, contract v2, OK` (`refuge-rock` and `test-rock` gone) |
| GOLDEN, sim pins, `valuePins` | Unchanged; `git diff 39ada3e -- src/sim src/agents` is empty; value pins re-pointed with unchanged hashes (decision 55) |
| `renderParity` | Re-pinned in `6bdfd2c` only: `build`, `over`, `play`, `reduced`, `restart`, `tiers`, `title` moved; `destroy`, the scene-graph snapshot and the leak report unchanged (decision 56) |
| E2E | None run locally (owner rule); `e2e/m9982-rock-kit.spec.ts` added and `m9-registry.spec.ts` updated: runs at first push |
| Bundle (pm-spec 46, `gzip -9`) | `ThreeRenderer` 289,519 B at `39ada3e` → 290,030 B (**+511 B**, owner exception, decision 57); Vite gzip 301.18 kB (WP-3) → 294.71 kB. `index` 96,115 → 96,116 B. No `.glb` in any JS chunk |

## QA (Game QA, 2026-12-30, at `c9c593d`)

Scope: `git diff 8fe5295..HEAD` against the pm-spec's 64 criteria. QA added 29 unit tests (2 of them `it.fails`, pinning R2 rows 8 and 9) and one E2E test (type-checked only; it runs at first push). Product code is unchanged. After QA, `test:run` has 166 files and 3,608 tests: 3,606 pass and 2 are expected failures (before QA: 3,579). `typecheck`, `typecheck:e2e`, `knip` and `build` pass. `git diff 39ada3e -- src/sim src/agents` is empty, and `git ls-files` holds no image now or at `39ada3e`.

**What the code does with a rock placed before its kit loaded (decision 40).** `RefugeGround.update` (`refugeGround.ts:115`) drops a stand-in rock and re-places it from the kit once that formation's kit is ready, but only while `x0 − OVERHANG_M > right`, i.e. its wings can't be in view yet. A rock already on screen, or within the 3 m overhang of the right edge, keeps the stand-in (same node, every frame) until it leaves, then takes the kit. The README's "Still weak" line, decision 53 and the E2E comment said every such rock "stays grey boxes until it leaves", which was wrong for rocks still ahead (R2 row 10, corrected). The ★ tests in `rkl` pin both behaviours.

**PM criteria → tests.** `rk` = `refugeKinds/rockKit.test.ts`, `rks` = `refugeKinds/rockKitShipped.test.ts`, `si` = `refugeKinds/rockStandIn.test.ts`, `rkl` = `render/three/rockKits.test.ts`, `rg` = `refugeGround.test.ts`, `rs` = `render/shared/rockShelter.test.ts`, `va` = `scripts/assets/validate.test.ts`, `sc` = `content/schema.test.ts`, `ct` = `content/contract.test.ts`, `ld` = `content/loader.test.ts`, `e82` = `e2e/m9982-rock-kit.spec.ts`, `e9` = `e2e/m9-registry.spec.ts`. Close-ups: `scripts/out/m998/close/authored/` (desktop ×1.9, 1× and 2×, every tier, calm/fire/apron, `compare-*` side by side), `authored-phone/` (844 × 390, Low), `authored-x1/` (×1). ★ marks a test QA added.

| # | Covered by |
| --- | --- |
| 1 | `ct` "says which contract version it is", "names every bone, socket, … kit part …". `sc` "rejects an unsupported contract version, and still accepts contract 1 beside contract 2". Fixtures: `npm run assets:fixtures` (WP-0) |
| 2 | `sc` "names a part outside the kit names, a missing core and mixed wing families". `va` "names a missing part", "names an undeclared mesh node". ★`va` "names a part missing from the medium / low tier file only" |
| 3 | `sc` "requires exactly the two mouth sockets…". `va` "names a missing socket under a core", "rejects sockets 4.4 m apart, and a socket off trail level". `rks` "finds both cores’ own sockets in every tier…" |
| 4 | `va` "rejects a part whose origin is not at its foot". ★`va` "names every part taller than the entry’s heightM" |
| 5 | `va` "rejects a third image, a second-name material and a texture under the tier cap". ★`va` "rejects a kit whose parts use two materials, even both named "rock"" |
| 6 | `va` "rejects triangles over the refuge budget (4,000 at High)". `ct` "lists every budget number…". File-byte ceilings: `assets:check` (README WP-4) |
| 7 | ★`rks` "keeps the pile’s / knoll’s parts and mouth sockets within ±0.02 m across tiers, triangles High ≥ Medium > Low" (shipped kits). Not in `checkKit` (R2 row 14) |
| 8 | `va` "passes the pile fixture at every tier, and the knoll fixture" plus the negative cases above. `rkl` WP-0 block |
| 9 | `rk` "lands the mouth sockets on shelter.x0 and shelter.x1…". `rkl` "lands the %s kit’s mouth sockets on the shelter…" |
| 10 | `rks` "lets the camera see every sheltered head in the pile / knoll…", "opens the pile’s gap at least PILE_GAP_FOX…" |
| 11 | `rk` "covers [x0, x1] at ground level…", "thins the pile toward its ends and ends the knoll on a cap…" |
| 12 | `rk` "overlaps every pair of neighbouring pieces…", "seats the sockets on the crack floor and every wing on or into the drawn ground on a slope" |
| 13 | `rk` "keeps the scale limits…", "mirrors the left wings…", "repeats only trail_s on the pile…". `rks` mirrored-wing frames (3 tests). ★`rkl` "never mutates the kit’s own part geometry when it builds mirrored rocks" |
| 14 | `rk` "stands at most heightM (9 m) over the base with plants included…", "keeps the front out of the run band…" |
| 15 | `rk` "counts each placed copy within the refuge budget". `rks` "assembles every plannable rock of both kits…" (vacuous on a null assembly, R2 row 11). ★`rks` "builds every integer span × mouth inset × mass of the pile / knoll, and every rock seeds 1–30 plan, within 4,000 / 2,400 / 1,200 at every scale" (1,650+ shapes each, none null). README table: review |
| 16 | `rk` "is deterministic…", "varies the wings by seed…". `rkl` "is deterministic: the same rock places the same pieces at the same matrices". ★`rkl` "places a rock at the same instance matrices whichever order the rocks enter the view". ★`rs` "uses both formations over seeds 1–50 to 6 km, each within 40–60 %" |
| 17 | `rk` "puts plants at the pieces’ feet, never in the mouth…". Close-ups `authored/calm-*` |
| 18 | `rks` dressing block (arch veil, veils inside the opening, a veil in front of every deeper row, the worn patch over the mouth). Close-ups |
| 19 | `rg` "frees each rock’s geometry, veils and instanced plants when it scrolls away…". `rkl` "shares the kit’s geometry and material across rocks…", "frees every kit and rock resource on dispose". ★`rkl` "returns live resources to the same level after 20 kit rocks are placed and dropped". ★`rkl` `it.fails` "keeps the same stand-in node across frames for an unseen rock whose ready kit can’t build it" (R2 row 8) |
| 20 | `rg` "rebuilds once on a tier change…", "rebuilds a placed rock once when the actor scale changes…". `rkl` "moves kit rocks to a new tier only once it has loaded, then frees the old tier’s kit" |
| 21 | `criticalBoot.test` (no rock in the critical preload). `rkl` "requests each formation’s kit once from the rocks ahead…". `PREFETCH_M` superseded by decision 26 |
| 22 | Superseded at WP-4: the procedural rock is deleted (decisions 53, 54). Was covered at WP-0–3 |
| 23 | `si` "builds every plannable pile / knoll on every tier…", "draws one untextured, unmirrored box set…". `rkl` "draws the stand-in and requests nothing while the manifest has no kit", "falls back to the stand-in for good when a kit fails…". ★`si` "assembles every integer span × mouth inset × mass of the pile / knoll within the Low budget (1,200 triangles)…", ★`si` "places the same stand-in rock at the same matrices every time…". ★`rkl` "draws the loaded formation’s kit beside the other formation’s stand-in while that kit has failed / is still loading", ★"draws the stand-in for every rock when the kit parses but its cores have no mouth sockets" |
| 24 | `rkl` "requests each formation’s kit once… keeps a rock placed while loading on the stand-in…", "gives a rock placed while its kit loaded the kit once it arrives, if the rock is still out of sight (decision 40)". ★`rkl` "keeps a stand-in rock that is off screen but within the wings’ overhang…", ★"keeps the same node for an on-screen stand-in rock across frames after its kit arrives", ★"frees the stand-in copy’s own instanced meshes when an unseen rock upgrades to the kit" |
| 25 | `ld` "retries a failing non-critical entry once…", "keeps the last good handle when a later tier fails". `rkl` "falls back to the stand-in for good when a kit fails, with one loader error per tier". ★`rkl` "rejects a tier file missing a part after one retry with one error line, and keeps drawing the loaded tier’s kit". ★`rkl` `it.fails` "records one loader error when a ready kit can’t build its rocks" (R2 row 9) |
| 26 | `rkl` "reports every placed rock’s formation, look and sockets with diagnostics({ content: true }) only". ★`rkl` "drops a rock’s content.rocks fact when it leaves, and counts its piece draws as its rock-* meshes". tech.md §5.9: review |
| 27 | `e82` first test (pending first push). Seed 6 only, and it accepts `stand-in` (R2 row 13) |
| 28 | ★`e82` "with the kit files aborted, the first rock draws the stand-in on the shelter and the loader records one line per kit" (type-checked, pending first push; sheltering and `drawnInShelter` are not asserted) |
| 29–34 | Evidence-only: close-ups `authored/calm-*`, `fire-*`, `apron-*`, `compare-{pile,knoll}-*` (all tiers, 1× and 2×) and `authored-phone/`. Ratios and ΔE: README WP-3. Owner preview: decision 52 |
| 35 | ★`rks` "keeps every placed piece of the pile / knoll within ±25 % of its core’s texel density (High, ×1.9)" (measured 0.90–1.07×). Seams at 2×: close-ups `authored/*-high-2x.png` |
| 36 | `rks` "takes the scenery’s full depth fog…", "pulls only the knoll’s turf toward the meadow…". ★`rkl` "casts and receives shadows on every kit piece and stand-in box". Fire warming: close-ups `authored/fire-*` |
| 37, 38 | Evidence-only: close-ups (`authored-phone/`, `authored/compare-*`). Inset and landmark distance not re-shot by QA |
| 39, 40 | Owner preview: decision 52 (2026-12-30) |
| 41 | `rk` and ★`rks` budget tests (above). Scene triangles: README WP-3 (manual) |
| 42 | ★`rks` "keeps each formation’s two maps within 11.2 / 2.8 / 0.7 MB…". Download bytes: README WP-3 |
| 43–46 | Evidence-only: README WP-3/WP-4 measurements (draws, frame deltas, phone, bundle +511 B, decision 57). Not re-measured by QA |
| 47 | `e2e/m98-frame-budget.spec.ts` (pending first push) |
| 48–51 | `assets:check` (`62 entries, 21 files, contract v2, OK`) and `asset-report.md`: asset-check and review |
| 52 | `generators.guard.test` "has a generator for every production manifest…". `knip` passes. Review of the deletions (decision 54) |
| 53 | Full suite green; the kept modules' tests pass |
| 54 | GOLDEN and the sim pins pass; `git diff 39ada3e -- src/sim src/agents` empty (QA re-ran it) |
| 55 | `renderParity` (`6bdfd2c`, decision 56), `valuePins.moved` (decision 55): review |
| 56 | `e9` updated (the rock left the registry, decision 54; pending first push). `m4-refuges` and `m998-rock-shelter` unchanged |
| 57–63 | Review: decisions.md, R5, this ledger, R3, the live docs, README Evidence |
| 64 | `git ls-files` images: 0 at `39ada3e` and at HEAD; no image added in `39ada3e..HEAD` (QA checked) |

**Counts.** Of 64 criteria:
- **Tested by a unit test (33):** 1–21, 23–26, 35, 36, 41, 42 and 52–55. Some also carry shots.
- **E2E, pending first push (4):** 27, 28, 47 and 56.
- **Evidence-only, close-ups or owner preview (14):** 29–34, 37–40 and 43–46.
- **Asset-check or review only (12):** 48–51 and 57–64.
- **Superseded (1):** 22.

No [unit] criterion is untested. Before QA, 7, 35 and 42 had no test, and 15 and 23 were only partly covered.

### QA fix pass (game, 2026-12-30)

R2 rows 8–10, 13 and 14. Commits `6715bc8`, `513546c`, `7ca6126`, plus the records commit. Decision 58.

| Check | Result |
| --- | --- |
| `typecheck`, `typecheck:e2e`, `typecheck:studio`, `knip` | Pass |
| `test:run` | 166 files, 3,613 tests, all pass; QA's two `it.fails` (rows 8, 9) are now `it` |
| `build`, `studio:build` | Pass |
| `assets:check` | `62 entries, 21 files, contract v2, OK`, now with the cross-tier kit check (pm 7) |
| GOLDEN, sim pins, `renderParity`, `valuePins` | Unchanged |
| E2E | None run locally; `m9982-rock-kit.spec.ts` (pm 27 on seeds 6 and 7, pm 28 with sheltering) runs at first push |
| Bundle (`gzip -9`) | `ThreeRenderer` 290,030 → 290,178 B (+148 B; +659 B over `39ada3e`, decision 58); `index` 96,114 B |

### CI fix pass (game, 2026-12-31)

CI run 52901656827 on PR #29 failed in build, e2e (8) and asset-preview. R2 rows 15–17; decisions 59–61.

| Check | Result |
| --- | --- |
| `typecheck`, `typecheck:e2e`, `typecheck:studio`, `knip` | Pass |
| `test:run` | 167 files, 3,617 tests, all pass (+4 `dist-check`; `content.rockKits` asserted in two `rockKits.test.ts` tests) |
| `build`, `studio:build`, `assets:check`, `dist:check` | Pass; `dist:check`: `16 files, 6 shipped .glb, no fixtures, OK` |
| Bundle (`gzip -9`) | `ThreeRenderer` 290,178 → 290,217 B (+39 B for `content.rockKits`; +698 B over `39ada3e`, under decision 58's provisional exception) |
| GOLDEN, sim pins, `renderParity`, `valuePins` | Unchanged |
| E2E | None run locally. The pm 27 and pm 28 flows were reproduced with a plain Playwright script against the dev server (SwiftShader): seed 6 `kit` (knoll, Low), seed 7 `kit` (pile, Low), aborted `stand-in` with one loader line |

### Asset round 3: game side (game, 2026-12-31)

Decision 63's follow-up on `game/m9.985`; decisions 64–66. The asset lane's round 3 (`asset/a3-refuge-rock-r3`) isn't merged yet.

- **`core_low` in play (decision 64):** seeds 1–50 to 6 km, High, ×1.9 desktop: **114 / 239 = 48 %** (pile 52 %, knoll 44 %); ×2.2 phone 0 % (the lift's floor is out of `core_low`'s reach). Each rock takes the same core on every tier. Tested in `rockKitShipped.test.ts` (*decision 64* block: share 30–60 % and ≥ 20 % per formation, the same core across tiers, only low rocks); the shelter tests (pm 10 rays, veils, ±35°) cover `core_low` at ×1.9.
- **Close-ups at game scale (×1.9), calm, High / Medium / Low × 1× / 2×:** `scripts/out/m998/close/r3-corelow/`. Knoll on `core_low` with the shoulder sink: `calm-knoll-low-*` (seed 4) and `calm-knoll-low-b-*` (seed 3, rock 2); pile on `core_low`: `calm-pile-low-*` (seed 5); knoll on `core_tall` for reference: `calm-knoll-tall-*` (seed 6). The rows in `meta.json` give each rock's core, shelter count and turf ΔE.
- **Round-3 support (decision 65):** `STAIR_OVER` goes to 0 on the merge; turf ΔE is measured on every tier by `m998-shots.mjs close` (≤ 8; round 2 measures 6.2–13.5); the knoll's Low hollow shell is pinned in `SHELL_OPEN` and empties on the merge.

| Check | Result |
| --- | --- |
| `typecheck`, `typecheck:e2e`, `typecheck:studio`, `knip` | Pass |
| `test:run` | 167 files, 3,621 tests, all pass (+4: the decision 64 block) |
| `build`, `studio:build`, `assets:check`, `dist:check` | Pass |
| Bundle (`gzip -9`) | `ThreeRenderer` 290,217 → 290,428 B (+211 B, decision 66: owner to confirm) |
| GOLDEN, sim pins, `renderParity`, `valuePins` | Unchanged |
| E2E | None run locally |

### Asset round 3: merged (game, 2026-12-31)

The asset lane's round 3 (`asset/a3-refuge-rock-r3`, `83adb05` and `7cf8942`; its report: [`asset-report.md` § Round 3](asset-report.md#round-3-decision-63-the-remaining-asset-gaps-fixed)), merged in `3a49f95`; decisions 67–70.

- **Staircase (decision 67):** `STAIR_OVER` removed; the test is strict and passes, with 0 joints over 10 % on every tier for both kits.
- **Knoll Low shell (decisions 67, 68):** `SHELL_OPEN` removed, and the ±35° test is strict on the Low `core_low` except one pinned wall gap (`WALL_GAP`, decision 68). It's a real hole in the left inner wall: core-local y 1.50–1.89, z 0.96–1.80, about 0.4 × 0.85 m at Low and 0.2 × 0.2 m at Medium. It is a round 3.1 ask to the asset lane.
- **Shelter tests:** pm 10 (slot rays), pm 18 (veils), ±35° and the decision 64 block pass on every tier with the round-3 parts. The `core_low` share is unchanged: 48 % at ×1.9, 0 % at ×2.2.
- **Turf ΔE (decision 69)** at ×1.9, 1×; 2× is within 0.2. The measurement's turf mask was fixed (round 2's numbers in decision 65 were biased), and the in-game turf lift is off (`TURF_LIFT`, `TURF_FILL` 1). Target ≤ 8.

| Rock (ours: `m998-shots.mjs close`) | High | Medium | Low |
| --- | ---: | ---: | ---: |
| Seed 4, knoll `core_low` | 4.8 | 5.4 | 6.0 |
| Seed 3 rock 2, knoll `core_low` | 4.9 | 5.1 | 5.5 |
| Seed 6, knoll `core_tall` | **9.5** | **8.9** | 7.3 |
| Asset lane's crown box (its R1 render) | 4.1 | 4.2 | 2.8 |
| Asset lane's crest box | 6.4 | 6.3 | 4.3 |

  `core_tall` misses at High and Medium on hue, not lightness: its turf is yellow-olive against a bluer meadow. That's a round 3.1 ask.
- **Close-ups (decision 70; the tool now waits for the rock's kit):**
  - `scripts/out/m998/close/r3-final/`: knoll `core_low` (`knoll-low`, seed 4; `knoll-low-b`, seed 3 rock 2), knoll `core_tall` (`knoll-tall`, seed 6), pile `core_low` (`pile-low`, seed 5) and pile `core_tall` (`pile-tall`, seed 7); calm, fire and apron; every tier; 1× and 2× (90 shots, `meta.json` with core, shelters and turf ΔE).
  - Phone 844 × 390: `scripts/out/m998/close/r3-final-phone/` (knoll and pile `core_tall`, every tier).
  - Every calm row has every follower inside. Fire and apron on `core_low` knolls catch the last arrivals mid-crawl.
- **Comparison page:** `scripts/out/m998-side-by-side/` (:4983), where `compare/` is round 3 in game beside the mockups.

| Check | Result |
| --- | --- |
| `typecheck`, `typecheck:e2e`, `typecheck:studio`, `knip` | Pass |
| `test:run` | 168 files, 3,635 tests pass, 2 skipped (with the M9.985 lane's uncommitted work in the tree) |
| `build`, `studio:build`, `assets:check` (62 entries, contract v2), `dist:check` (6 shipped `.glb`, no fixtures) | Pass |
| Bundle (`gzip -9`, `ThreeRenderer`) | This round's commits change it by −3 B (292,824 → 292,821 B, built clean at each commit). The rest since 290,428 B is the M9.985 lane's: +40 B in the merge base, +2,356 B in `392a48b` and +2,901 B uncommitted, so 295,722 B in the working tree |
| GOLDEN, sim pins, `renderParity`, `valuePins` | Unchanged |
| E2E | None run locally. CI run 52936245015 (`f863451`): build, `e2e-studio` and the rock E2E (`m9982-rock-kit` seeds 6 and 7 `kit`, the stand-in on aborted files, `m998-rock-shelter`) pass. e2e (5) and (8) fail on the M9.985 lane's WP-2 (`392a48b`: the rabbit and deer are now models, so `m45-fidelity` legacy rabbit halo and `m9-registry` `form: 'batch'` / `?asset=rabbit`), not on this work |

### Asset round 3.1: merged (game, 2026-12-31)

Round 3.1 (`d4ad48d`, `9d7a29a`; report: [`asset-report.md` § Round 3.1](asset-report.md#round-31-decisions-6770)), merged in `19e5d4f`; decisions 71 and 72.

- **Wall gap closed (decision 71):** `WALL_GAP` is removed and the ±35° see-through test is fully strict. pm 10, pm 18, the staircase and the decision 64 block pass on every tier.
- **Turf ΔE (decision 72)**, ×1.9, 1×, ours against the asset lane's (High / Medium / Low; target ≤ 8). Rock indices here are 0-based, as in `ROCKS` (`3:1`, `3:2`); the round-3 rows above call `3:1` "rock 2":

| Rock | Ours | Asset lane |
| --- | --- | --- |
| Seed 6, knoll `core_tall` | 5.9 / 5.6 / 4.0 | 5.8 / 5.6 / 4.0 |
| Seed 4, knoll `core_low` | 1.3 / 3.0 / 3.1 | 1.4 / 3.0 / 3.3 |
| Seed 3 rock 1, knoll `core_low` | 1.4 / 2.9 / 3.2 | 1.4 / 2.9 / 3.4 |
| Seed 3 rock 2, knoll `core_low` | 6.9 / **9.2 / 8.4** (accepted: a bright meadow patch; the hue matches) | 6.8 / 9.2 / 8.4 |
| Seed 6, phone ×2.2 | 1.4 / 2.3 / 5.4 | — |

- **Close-ups:**
  - `scripts/out/m998/close/r3.1/`: seeds 4, 3 rock 1 and 6 (knoll) and seeds 5 and 7 (pile); calm, fire and apron; every tier; 1× and 2×.
  - `r3.1-seed3-rock2/`: calm only.
  - `r3.1-phone/`: knoll and pile `core_tall`, phone.
  - Every calm row has every follower inside.
- **Comparison page:** `scripts/out/m998-side-by-side/` (:4983), where `compare/` is round 3.1.

| Check | Result |
| --- | --- |
| `typecheck`, `typecheck:e2e`, `typecheck:studio`, `knip` | Pass |
| `test:run` | 169 files, 3,650 tests pass, 4 skipped. In the full run, `src/agents/env.test.ts` timed out once while the close-ups were rendering; it passes alone (25 of 25) |
| `build`, `studio:build`, `assets:check`, `dist:check` | Pass |
| Bundle | This round adds 0 B to `ThreeRenderer` (a test change only); the tree's 297,016 B is the M9.985 lane's work |
| GOLDEN, sim pins, `renderParity` | Unchanged |

## R2 defect ledger

| # | Milestone | Finder | Stage found | Severity | Area | Escaped-to | Description | Fix commit |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 1 | M9.98 (carried) | Game QA | QA | Observation | Render (art) | — | M9.98 R2 row 23: the pile's sheltered followers read brighter than the knoll's (no front veil); the authored gap and interior should darken them to match | `0417457`, `6ead86b` (fitted veils; followers inside the dark in both formations at every tier, `drawnInShelter` = `sheltered` in every capture) |
| 2 | M9.982 | Asset agent | Integration | Major | Render (art) | — | Mirrored wings lit inside out: the normal map's handedness flips under negative scale | `0417457` |
| 3 | M9.982 | Game engineer | Integration | Major | Render | — | Both cores' sockets share names and three.js renames the second (`_1`): looked up by global name, the second core's sockets were lost | `0417457` |
| 4 | M9.982 | Asset agent | Integration | Minor | Render (art) | — | Knoll on `core_low`: vertical turf end walls showed at the core's seams | `16561a7` |
| 5 | M9.982 | Asset agent | Integration | Minor | Render (art) | — | A lit strip of tunnel wall inside the right edge of the knoll's mouth | `6ead86b` |
| 6 | M9.982 | Game engineer | Integration | Major | Render | — | At Low, rays at −35° (pile) and 0° (knoll's hollow) passed under the rock to lit ground | `6ead86b` |
| 7 | M9.982 | Architect | Owner preview prep | Major | Render (look) | — | The kit read smooth, pale grey and untextured; white shards at seams; turf off the meadow: the kit wore the actor look (rim, lift, 35 % fog), not the scenery's | `2315fc7` |
| 8 | M9.982 | Game QA | QA | Minor | Render (performance) | — | **The stand-in is rebuilt every frame.** A kit can load and parse but still fail to build a rock: `rockKit.place` returns null, e.g. when its cores lack mouth sockets. `place()` (`refugeGround.ts:180–189`) then draws the stand-in with `kit: null`, so decision 40's upgrade test (`refugeGround.ts:115`) passes again on every update. A rock still ahead is dropped and rebuilt every frame, each time allocating the worn patch, veils, plants and instanced meshes (against pm 19). Shipped kits build every plannable rock (★grid), so this needs a bad kit. Repro: ★`rkl` `it.fails` "keeps the same stand-in node across frames for an unseen rock whose ready kit can’t build it" | `6715bc8` (the refusing kit is remembered per rock; the stand-in node stays) |
| 9 | M9.982 | Game QA | QA | Minor | Diagnostics | — | **The fallback is silent.** When a ready kit can't build a rock, the rock falls back to the stand-in with no loader line (pm 25: one line per failure). `content.rocks` shows `stand-in` with no reason. Repro: ★`rkl` `it.fails` "records one loader error when a ready kit can’t build its rocks" | `6715bc8` (one loader line per kit and tier) |
| 10 | M9.982 | Game QA | QA | Minor | Records | — | **Six places misdescribe the code.** Each conflicts with decision 40's code (a rock placed before its kit loaded takes the kit unseen while `x0 − OVERHANG_M > right`; only rocks in or near view keep the stand-in until they leave) or with the swap (the stand-in replaced the procedural rock):<br>• README "Still weak" bullet 7: "stays grey boxes until it leaves"<br>• decisions.md row 53: "keeps it until it leaves"<br>• `e2e/m9982-rock-kit.spec.ts:32` comment<br>• `rockKits.ts:18`: "the procedural rock draws"<br>• the `rockKit.test.ts:302` title: "the caller draws the procedural rock"<br>• decisions.md row 28: "(or the procedural rock)" | the fix-pass records commit (all six corrected; `rockKits.ts` in `6715bc8`, the E2E comment in `513546c`) |
| 11 | M9.982 | Game QA | QA | Minor | Unit coverage | — | **A budget test could not fail on a missing rock.** `rockKitShipped.test.ts` "assembles every plannable rock of both kits within 4,000 / 2,400 / 1,200…" guards with `if (a)`, so a rock that fails to assemble (null) passes silently. It also sampled only 27 shapes. ★`rks` grid: every integer span × inset, 4 heights × 3 depths, plus seeds 1–30's real rocks, all tiers and scales; none null, none over | `0575ea3` |
| 12 | M9.982 | Game QA | QA | Minor | Unit coverage | — | **Untested [unit] criteria.** Before QA, these had no unit test:<br>• the stand-in's ≤ 1,200-triangle budget and its determinism (pm 23)<br>• cross-tier sockets and triangle order (7)<br>• texel density (35), texture memory (42) and shadows (36)<br>• validator rules for two materials, a part missing from Medium or Low only, and heightM (2, 4, 5)<br>• half-loaded kits (one formation failed or loading)<br>• a tier file missing a part going through the retry with one line, keeping the loaded tier (25)<br>• the overhang boundary of the upgrade, and the stand-in copy freed on upgrade (24)<br>• 20 kit rocks through `RefugeGround` returning to baseline (19)<br>• the `content.rocks` fact going with its rock (26)<br>• the pm 16 formation share over seeds 1–50 to 6 km | `0575ea3` |
| 13 | M9.982 | Game QA | QA | Minor | E2E coverage | — | **E2E gaps.** pm 28 (kit `.glb` aborted → stand-in, one loader line) had no E2E; ★`e82` adds it (type-checked; the sheltering half is not asserted). pm 27 is weaker than the spec: `e82` drives seed 6 only and accepts `look: 'stand-in'`, where pm 27 asks for `look: 'kit'` on seeds 6 and 7. Left to the engineer (decision 40 makes `kit` reachable when the kit loads before the rock comes within `OVERHANG_M`) | `0575ea3` (28), `513546c` (27 on seeds 6 and 7 requires `kit`; 28 checks the line shelters) |
| 14 | M9.982 | Game QA | QA | Observation | Asset pipeline | — | **Gaps in the asset checks.** `assets:check`'s `checkKit` checks each tier alone: pm 7's cross-tier sockets (±0.02 m) and triangle order High ≥ Medium > Low are not checked (QA's ★`rks` test covers the shipped kits only). `parseRockKit` (`gltf.ts:198`) silently takes the first part's material when parts differ; the validator rejects such a file, so only an unvalidated swap fixture reaches it | `7ca6126` |
| 15 | M9.982 | CI | First push | Major | CI | — | **"No fixtures in dist" failed on the shipped kit `.glb` files** (run 52901656827): the M8 step failed on any `.glb` in `dist/` | the CI fix commit (decision 59: `dist:check` matches `.glb` content against shipped manifests) |
| 16 | M9.982 | CI | First push | Major | E2E | — | **e2e (8): pm 27 read `stand-in` on seeds 6 and 7; pm 28 timed out in `open`.** The specs' `.glb` regex matched the dev server's `?import&url` module request: the wait resolved at boot and the abort broke the module graph. The fast-forward then carried the rock into view before its kit was first asked for | the CI fix commit (decision 60: `content.rockKits`; specs wait on it) |
| 17 | M9.982 | CI | First push | Minor | CI (asset preview) | — | **asset-preview: 5 of 12 jobs timed out in `page.screenshot`.** Software GL frames of eight kit rocks at 1280×720 outran 30 s; not a hang | the CI fix commit (decision 61: 640×360 for kits, 120 s) |

## Exit test

| Part | Result |
| --- | --- |
| Both formations pass the asset gate: contract, fidelity at every tier in calm and fire light, readability in play and in the refuge inset, licence recorded | **Met.** Contract 2 and `assets:check` (62 entries, v2, cross-tier sockets and triangle order since `7ca6126`); close-ups at every tier in calm, fire and apron light, desktop and phone (`scripts/out/m998/close/authored*`); two asset rounds against the art review; licence: original work, generated by the repo's Blender script (asset report) |
| Judged side by side against the mockups by the owner | **Met.** The owner looked at both kits in Blender (*"looks fine, let's see in real app"*) and in the game on :5199 (seeds 7 and 6), then: *"let's prepare for PRs and merges"* (2026-12-30; decision 52) |
| Followers read as inside the dark | **Met.** Fitted veils from the sockets' line and the knoll's lead veil; `drawnInShelter` = `sheltered` in every capture; the ±35° see-through test passes at every tier (decision 48). M9.98 R2 row 23 closed (row 1) |
| Each tier holds the approved per-rock budget and the provisional M9.8 targets on desktop High; phone checked at Low | **Met.** Worst plannable rock: pile 3,597 / 2,236 / 1,076, knoll 2,969 / 1,777 / 888 triangles, inside 4,000 / 2,400 / 1,200 (decision 33; every plannable rock tested since `0575ea3`). p50 frame time within ±0.3 ms of M9.98's procedural rock on every tier (shared machine). Textures about 11.2 / 2.8 / 0.7 MB per formation |
| GOLDEN, terrain and late-game parity unchanged; render parity re-pinned only for the rock | **Met.** `git diff 39ada3e -- src/sim src/agents` empty; GOLDEN, sim and value pins unchanged; seven render-parity phases re-pinned alone in `6bdfd2c` |
| The procedural rock code is gone | **Met.** `4fb78f0` deletes `rockOutcrop`, `rockBoulder`, `rockShade`, `rockMaterial`, `rockFit`, the `refuge-rock` generator and entry and the `test-rock` fixture. A code-built stand-in (decision 10) draws while a kit is missing, loading or failed |
| Bundle (pm 46) | **Met with an exception:** `ThreeRenderer` +698 B (+659 B at the fix pass, +39 B for decision 60's diagnostic) `gzip -9` over `39ada3e`, accepted provisionally by the architect while the owner was away (decision 58); the owner confirms in the PR |
| E2E | **Met.** First push: run 52901656827 failed on the dist guard, the seed-6 kit spec and five preview timeouts (R2 rows 15–17), fixed in decisions 59–61. [52906746578](https://github.com/dutta14/ember-run/actions/runs/52906746578) at `3f56be5` is green: all 24 jobs, including `e2e/m9982-rock-kit.spec.ts` with the strict `kit` check |

## Effort (R3)

| Item | Record |
| --- | --- |
| Dates | Kickoff 2026-12-30 12:09; specs 12:19; WP-0 12:30–13:06; asset round 1 13:45; round 2 and WP-3 integration 14:50–15:42; owner preview (Blender, then :5199) 15:00–18:43; knoll fixes and WP-4 19:02–19:26; QA and code review, fix pass 20:09–20:16; closed 2026-12-30 evening |
| Owner hours | About 20 minutes: chose the authored rock over more procedural passes, allowed the Blender install, looked at the kits in Blender and in game, and said to prepare the PR |
| Agent sessions | Orchestrator (Architect, art direction, research lane); PM; designer; game engineer (one session: WP-0, WP-3, WP-4, fix pass); asset agent (one session, two rounds, headless Blender); game QA; code review; 2 coder sessions; 1 adjudicator session |
| Models | Coders pinned (`claude-opus-5.6`, `gpt-6.1-sol`); adjudicator `gemini-4-neon` (RD18). The orchestrator ran in Auto mode and the other agents on the harness default; their models weren't recorded |
| Review/fix loops | Two asset rounds (the knoll reworked after the art review); one look fix found while preparing the owner preview (row 7); code review clean; QA 5 Minor and 1 Observation, fixed; the first CI run failed 7 of 24 jobs (3 causes), fixed |

## Still weak

- Turf ΔE is ≤ 8 everywhere but seed 3 rock 2 (9.2 Medium, 8.4 Low), which sits before a bright meadow patch; its hue matches, and it's accepted (decision 72).
- `core_low` is used by 48 % of rocks at desktop scale (decision 64) but by none at phone scale (×2.2): the lift's floor there is out of its reach.
- Texel density is below the spec's close-up target (decision 47); judged acceptable at the gameplay camera.
- The rock's missing-frame sensing (M9 criterion 39f) went with the `refuge-rock` claim; `content.rocks` reports each rock's look instead (decision 54).
- The stand-in is plain grey boxes: correct shelter and dark interior. A rock placed before its kit loaded takes the kit unseen while it is still beyond the 3 m overhang (decision 40); one already in view keeps the grey boxes until it leaves (decision 10).
- `ThreeRenderer` is 698 B over pm-spec 46's bound (511 B at WP-4, decision 57, plus 148 B from the QA fix pass and 39 B for the CI fix's `content.rockKits`, decision 60), confirmed by the owner (decision 62); decision 64's rule adds 211 B more (decision 66), **for the owner to confirm**.

## Research closeout

| Item | Record |
| --- | --- |
| Units extracted | 58 `decisions.md` units (M9.982's); no new or changed owner-level units (the M9.982 row was extracted at M9.98's closeout). 14 R2 rows. Decisions 59–61 and R2 rows 15–17 (the first CI run's fixes) came after the coding pass and are coded at M9.985's closeout |
| Coded | Batches A27 (58 units) and B11 (14 rows), both pinned coders, blind. Decisions κ origin 1.00, trigger 0.73, kind 0.79, authority 1.00, level 0.62, multi 0.68, supersedes 0.87. Defects κ found_by 0.65, area 1.00, severity 1.00, escaped 0.57, fixed 0.00 (13 of 14 agree; PABAK 0.90). 39 disputed codes on 32 units were adjudicated blind (RD18, seed 20261244): 19 matched coder 1 and 20 coder 2. None left `abstain` |
| Roadmap research work | None for this row |
| Paper data status | Papers 1 and 2 have M9.982 closeout rows; `full-pass.md` gaps 32–34 |
