# M7 QA report: Biome-ready config

QA run on `game/m7` (commits `3f2cbff..3fef4ae`, plus the QA tests listed below, committed as `f175f9d`). Statuses updated after the fix pass and WP-H (decisions 23–26). Specs: [pm-spec.md](pm-spec.md), [architecture.md](architecture.md), [decisions.md](decisions.md).

## Summary

| Check | Result |
| --- | --- |
| `npm run typecheck` | ✅ pass |
| `npm run typecheck:e2e` | ✅ pass |
| `npm run knip` | ✅ pass |
| `npx madge --circular --extensions ts,tsx src` | ✅ exactly the 3 baseline cycles (same list as WP-0); none in `src/config` or `src/biomes` |
| `npm run test:run -- --maxWorkers=3` | ✅ 88 files, **2,202 tests**, all pass. Before QA: 88 files, 2,184 tests. After the fix pass: 2,204 |
| Parity provenance (P1–P4) | ✅ every pin is identical to its first pinned version (see Parity provenance) |
| P3/P4 against untouched code | ✅ `terrainParity`, `pine.parity` and `world.test` pass in a worktree at WP-0 `0262a38` (964 tests) |
| Build chunk list (criterion 40) | ✅ the same 15 chunk names as WP-0 |
| Bundle (criterion 47) | ✅ Accepted by the owner ([decision 23](decisions.md)): measured per load path, the 3D path is +1.14 kB from M7's own code (+2.87 kB with the `GROUND_ART` move) and the 2D path −2.18 kB. The named-chunk number (index + ThreeRenderer +2.39 kB) is no longer the method |
| E2E | ⏳ CI. `game/m7` hasn't been pushed, so no CI run exists |
| Perf (`m495-perf`, criterion 45) | ✅ Met (orchestrator, after QA): 3 alternating `main`/M7 pairs at load < 15; no case consistently outside ±5%; draw calls identical. Numbers in the M7 README |
| Docs (WP-H) | ✅ Done (criteria 48–51) |

## Bugs and findings

| # | Severity | Finding | Where / repro | Status |
| --- | --- | --- | --- | --- |
| 1 | **Major** (criterion 47) | `gzip -9`: index 91,124 → 88,160 B (−2,964) and ThreeRenderer 244,355 → 249,707 B (+5,352), so **+2,388 B** in total. Budget is ≤ 1.5 kB. The Pixi `Renderer` chunk goes 112,172 → 112,478 B (+306 B, within its 0.5 kB budget). `weather` +476 B | `npx vite build --outDir …` on the WP-0 worktree and on `game/m7`, then `gzip -9c` each `assets/*.js` | ✅ Resolved: accepted, budgets measured per load path (decision 23) |
| 2 | Minor (criterion 42) | `render/three/actors.ts` grows 847 → 850 lines. The single `../../config` import became 4 per-module imports. `loop.ts` (239) and `ThreeRenderer.ts` (198) are unchanged | `wc -l`, `git diff main...game/m7 -- src/render/three/actors.ts` | ✅ Accepted (decision 24) |
| 3 | Minor (criterion 13, spec vs script) | `grep -rn "FIRE_BEHAVIOUR" src e2e` isn't empty: 16 hits, all of them P4 label strings in `src/biomes/pine.parity.test.ts`. Criterion 2 requires those `old path → new path` labels. No export or code reference remains, so the intent is met | grep | ✅ Resolved (decision 25) |
| 4 | Minor (criterion 4) | The WP-0 baselines (line counts, gzip sizes, chunk list, madge, perf) aren't recorded in the WP-0 commit message, and there's no m7 README draft. QA rebuilt them from the WP-0 worktree (this report) | `git log -1 0262a38` | ✅ Resolved: baselines reconstructed in this report (Commands and results), summarised in the [m7 README](README.md) |
| 5 | Test gap (fixed) | Criterion 33 requires two runs past x = 1,300 with equal snapshots **and** `rng.state()`. The existing test stopped after 1,800 steps (well short of 1,300 m) and compared only snapshots | `src/sim/biome.test.ts` | ✅ Fixed by QA (new test, seeds 1/7/42) |
| 6 | Test gap (fixed) | Criterion 7 names a test that a default `World` exposes `world.biomes === PINE_ONLY`. No such test existed | `src/sim/biome.test.ts` | ✅ Fixed by QA |
| 8 | Minor (code review / QA: mixer blind spot) | `mixNode` mixed every numeric leaf whose key wasn't in `SCALARS` as a colour, and the test classified colours by value, so a future scalar left out of `SCALARS` would be mixed as a colour unnoticed | `src/biomes/presentation.ts` | ✅ Resolved (decision 26): explicit `COLOURS` set and a test that every mixed leaf's nearest key is in exactly one set, is mixed as that kind, and colours are in [0, 0xffffff]. Proven to fail with `'shrub'` removed from `COLOURS` or `'k'` from `SCALARS` |
| 7 | Observation | `BiomeSampler.at(NaN)` throws a RangeError (NaN cycle index). `fox.x` is never NaN, and a NaN there would already break the sim, so nothing changes | `src/biomes/schedule.ts` `blendAt` | No action |

**No product bugs found.** Every edge-case probe passed against the shipped code.

## Parity provenance (task item 2)

| Pin | Check | Result |
| --- | --- | --- |
| P1 `src/sim/world.test.ts` GOLDEN | `git diff main...game/m7` | Only import-path lines change. Seeds, steps, rng and front are identical |
| P2 `src/game/loop.trace.test.ts`, `src/render/three/renderParity.test.ts` | `git diff main...game/m7` | Only import-path lines change. No hash changes |
| P3 `src/sim/terrainParity.test.ts` | `git diff 0262a38` | The only edit adds `PINE_GAMEPLAY.wind.MULT` as `updatePressure`'s third argument (= 1). All hashes are identical |
| P4 `src/biomes/pine.parity.test.ts` | `git diff 0262a38`, table extracted and compared | All **918 label → hash pairs are identical**, and the multiset of all 926 hash tokens is identical. The `atmosphere(n)` lines only add the `PINE_PRESENTATION.ATMOS` argument, with the same hashes. The SCENES hashes are unchanged |
| P3/P4 on untouched code | Worktree at `0262a38` | Pass |

## Code review (task item 3: the engineer's focus areas)

| Area | Finding |
| --- | --- |
| 2D sky repaint (decision 18) | `Renderer.ts` repaints when `\|n − lastN\| > 0.002`, the look object changes, or `\|t − lastT\| > 0.002`. `lastN` and `lastT` update only on a repaint, so slow drift accumulates and still triggers. Terrain reads `look.GROUND.litter` every frame. No bug. A runtime test isn't feasible: the Pixi `Renderer` needs a real `Application`, a private constructor and `createTextures`, so jsdom can't construct it. 37e tests the same `atmosphere(n, sampler.at(x).ATMOS)` path |
| Tall aspen in backdrop rows (decision 19) | `rowSpecies` turns an aspen with H > 1.1·hMax into pine or fir. 37d asserts every share pick in the pure stretch is aspen, every gameplay-row tree is drawn aspen, and > 60% of backdrop trees are drawn aspen. That's sound |
| Values seeded as pine (decision 17) | The init-only pine sites (`shared.ts` colours, `ground.ts` `C_BANK_DRY`/`C_HZ_CALM`/`uGdLitter`/`uGdSoil`, `lighting.ts` `insetAtm`, `skyAnchor`, `GameAudio.sceneIn`, `createScene`, `BED_FIRE`) are all overwritten before the first draw. **New test:** every colour uniform in the scene equals the settled look on the very first frame of a test run that follows a pine run, and the same holds in reverse |
| Audio wiring (decision 20) | **New test:** drives the real `GameAudio.update` (with `AudioEngine.prototype.update` spied) and checks the wind-bed centre at the fox: 480 Hz at 1300, 400 at 920 and 320 at 500 on `TEST_SCHEDULE`, then 320 on `PINE_ONLY` and 480 on a test-only run (a sampler rebuild per schedule). Mutation check: disabling the rebuild in `gameAudio.ts` fails it (`expected 320 to be 480`) |
| 3D sampler rebuild (criterion 34) | **New test:** `frame.biomes` is kept for a new run on the same schedule object, rebuilt for a new object, then kept again |
| Layering guard | Its self-test feeds forbidden imports to `layeringViolations` and expects each to be flagged. That shows it can fail (criterion 39) |
| `biomeLook.test.ts` timing | 37d has a 20 s timeout. In the full suite (3 workers, machine load ~7–13) it passed with no retries. In the baseline run (load ~18) 3 files hit the 5 s default timeouts; `backdropRows.test.ts` passed alone. Not reproduced in the final run |
| Mixer blind spot | `registry.test.ts` classifies a colour as "an integer > 255, except `windHz`". A future integer scalar > 255 left out of `SCALARS` would be mixed as a colour and the test would still pass. Coverage gap, not a bug. **Resolved** (finding 8, decision 26) |

## Criteria → evidence

| # | Status | Evidence |
| --- | --- | --- |
| 1 | ✅ | `terrainParity.test.ts` added in WP-0 `0262a38`; passes on untouched code (worktree) |
| 2 | ✅ | `pine.parity.test.ts` added in WP-0; 918 pairs unchanged; passes on untouched code |
| 3 | ✅ | `git diff main...game/m7` on P1/P2: import lines only |
| 4 | ✅ | Baselines reconstructed in this report (finding 4) and summarised in the [m7 README](README.md) |
| 5 | ✅ | Review of 47 modified test files: only import paths, `ART.X` → `GROUP_ART.X`/`PINE_*` renames and the forced new arguments (`FireGrid(t, PINE_FIRE)`, `updatePressure(…, 1)`) |
| 6 | ✅ | P1–P4 all pass (full suite) |
| 7 | ✅ | New test "defaults a world to the PINE_ONLY schedule object…"; review: `PINE_ONLY` is the only schedule built outside tests (`world.ts`, `frame.ts`, Pixi `Renderer.ts`, `gameAudio.ts`) |
| 8 | ✅ | `registry.test.ts` "samples the pine registry object itself everywhere…" (gameplay and presentation; x −60, 0, 1500, 1620, 3000, 1e7) |
| 9 | ⏳ CI | Not pushed |
| 10 | ✅ | `test ! -e` × 3 ok. The re-export grep hits only pre-M7 `render/three/*/index.ts` barrels, none added by M7 |
| 11 | ✅ | Review: `src/config/{engine,world,fire,fox,animals,view,ui,audio}.ts` + `config/art/{sky,ground,trees,fire,actors}.ts`; typecheck |
| 12 | ✅ | `grep "export const SPECIES"` → `src/sim/species.ts:45` only; no `SPECIES as TUNE` |
| 13 | ✅ | No export or code use. The grep excludes `pine.parity.test.ts`'s P4 labels (decision 25) |
| 14 | ✅ | Review of the WP-A/WP-B diffs (test-file sample above; production diffs are import + group renames) |
| 15 | ✅ | `npm run typecheck:e2e` passes |
| 16 | ✅ | Files present; typecheck |
| 17 | ✅ | `registry.test.ts` "have the same key set, pine only in production" |
| 18 | ✅ | `registry.test.ts` "gives pine exactly the per-biome gameplay groups"; P4 paths |
| 19 | ✅ | `registry.test.ts` "gives pine exactly the per-biome presentation groups"; P4 paths |
| 20 | ✅ | `schedule.test.ts` `blendAt` block (13 tests, 3 added by QA: 1e6 m exact halfway, sub-ulp boundaries out to 2e8 m, one-biome schedule) |
| 21 | ✅ | `schedule.test.ts` validate block, plus QA's "rejects a biome shorter than its transition" (exact message) and "accepts a one-biome cycle". Review: no `?? fallback` in `sampler.ts`/`schedule.ts` |
| 22 | ✅ | `schedule.test.ts` `pickSide` block (incl. 10,000-key shares) |
| 23 | ✅ | `registry.test.ts` mixGameplay / mixPresentation blocks |
| 24 | ✅ | `schedule.test.ts` "mixes into one reused scratch…"; `registry.test.ts` scratch tests |
| 25 | ✅ | Review of `FireTable` type; P4 |
| 26 | ✅ | `registry.test.ts` "uses PINE_FIRE as pine's fire table"; P4 paths |
| 27 | ✅ | `grep ROS_CAP src/biomes` → only a P4 label in the parity test; ROS_CAP assertion passes |
| 28 | ✅ | `sim/fire.ts` and `fireBehaviour.ts` import only `type FireTable`; `World` reads `biome.def(0).fire` |
| 29 | ✅ | `sim/biome.test.ts` 36 tests (fire is `PINE_FIRE`) + P3 pins |
| 30 | ✅ | QA test (`world.biomes` is the object passed in); `readonly` typecheck |
| 31 | ✅ | Review: `at(c)` before the first draw (re-read after `planStream`, decision 13); P3 |
| 32 | ✅ | The grep is empty; `git diff main...game/m7 -- src/sim/rng.ts` is empty |
| 33 | ✅ | New QA test "ends two runs of seed %s on the test schedule, past x = 1300, with equal snapshots and rng state" (seeds 1/7/42). Scripted run-and-hop input stands in for the game-layer autopilot, which `src/sim` can't import |
| 34 | ✅ | `biomeLook.test.ts` 37a–c + QA's sampler-rebuild and first-frame tests; review of `frame.ts:143` |
| 35 | ✅ | `testBiome.fixture.ts` exports; `TEST_SCHEDULE = {['pine','test'], 800, 240}` |
| 36 | ✅ | `sim/biome.test.ts` (a)–(f) |
| 37 | ✅ | `biomeLook.test.ts` (a)–(f), plus QA's GameAudio wiring test |
| 38 | ✅ | `git diff 0549ee2 3fef4ae --stat -- src/sim src/render src/audio src/game` → only `biomeLook.test.ts`, `biome.test.ts` |
| 39 | ✅ | `layering.guard.test.ts` + its self-test |
| 40 | ✅ | Build: the same 15 chunk names as WP-0 |
| 41 | ✅ | Measured: the largest config/biome module is `config/view.ts` (158 lines, ≤ 250). Production lines go 35,031 → 35,623 (+1.69%, ≤ 2%). Final: 35,031 → 35,633 (+1.72%) after the fix pass, recorded in the m7 README and the docs/README log |
| 42 | ✅ Accepted | `actors.ts` 847 → 850, import split only (finding 2, decision 24); `loop.ts` 239 = 239; `ThreeRenderer.ts` 198 = 198 |
| 43 | ✅ | madge: 3 cycles, identical to WP-0 |
| 44 | ✅ | knip passes; the fixture is imported only by `*.test.ts`; removals are logged in decisions 2, 3 and 14 |
| 45 | ⏳ Not run | Playwright-based; CI only |
| 46 | ✅ | Review: samplers are built once per schedule, mixing writes into a single scratch, and `fillFrame`/`generateColumn`/`fillScene` allocate nothing per frame |
| 47 | ✅ Accepted | Owner accepted M7 and moved budgets to per load path: 3D path +1.14 kB from M7's code, 2D path −2.18 kB (finding 1, decision 23) |
| 48 | ✅ | WP-H: tech.md §5.1, §5.3, §5.9, §5.10, §5.11 and §5.11.1 updated; `grep -n "config\.ts" docs/design/tech.md` finds only "the pre-M7 `config.ts`" |
| 49 | ✅ | WP-H: the bullet names `src/config/*`, `src/config/art/*` and `src/biomes/`; `grep -n "config\.ts" AGENTS.md` finds only `playwright.config.ts` |
| 50 | ✅ | WP-H: ROADMAP M7 ✅ with 1,392 lines; docs/README log row; [m7 README](README.md) |
| 51 | ✅ | Removals logged; yardstick misses accepted (decisions 23, 24); M12 row updated for per-load-path budgets; M17 row and world.md §3.8 reviewed, still accurate; design decision log has the 2026-12-25 M7 entries |

**Tally (after the fix pass and WP-H):** 49 ✅ (42 and 47 accepted by the owner), 2 ⏳ (9, 45). At QA time: 40 ✅, 3 ⚠️, 6 ❌.

## Tests added by QA (18 tests, 16 cases; no production code changed)

| File | Test | Covers |
| --- | --- | --- |
| `src/biomes/schedule.test.ts` | is exactly halfway in a zone a million metres out (no float drift in the cycle index) | edge: very large x |
| | stays the pure previous biome just below every boundary out to 2e8 m (incl. a 333.3 m length) | edge: x just below/at a boundary |
| | never blends on a one-biome schedule, boundaries included | edge: one biome |
| | rejects a biome shorter than its transition, naming both lengths (exact message) | edge: invalid schedule |
| | accepts a one-biome cycle | edge: one biome |
| | returns the registry objects at x = 0, at the second boundary and after the cycle wraps | edge: x = 0/−0, t = 0 at boundaries |
| | is continuous at both ends of a zone | edge: t → 0 and t → 1 |
| `src/biomes/registry.test.ts` | gives the same presentation at every x whatever was sampled before, forwards or backwards | 3D→2D fallback mid-transition (an independent sampler agrees) |
| | gives the same gameplay at every x whatever was sampled before, forwards or backwards | same, gameplay |
| | never writes into a registry row while mixing | scratch safety |
| `src/render/three/biomeLook.test.ts` | keeps the 3D sampler for a new run on the same schedule object and rebuilds it once for a new one | restart, same vs new schedule (criterion 34) |
| | shows the test look on the very first frame of a test run that follows a pine run (values seeded as pine) | decision 17 |
| | shows the pine look on the first frame of a pine run that follows a test run | decision 17 |
| | feeds GameAudio the wind bed of the biome at the fox and rebuilds its sampler for a new schedule | decision 20 (runtime audio wiring) |
| `src/sim/biome.test.ts` | defaults a world to the PINE_ONLY schedule object and keeps the schedule it is given | criteria 7, 30 |
| | ends two runs of seed {1, 7, 42} on the test schedule, past x = 1300, with equal snapshots and rng state | criterion 33 |

## Commands and results

| Command | Result |
| --- | --- |
| `npm run typecheck` | pass |
| `npm run typecheck:e2e` | pass |
| `npm run knip` | pass |
| `npx madge --circular --extensions ts,tsx src` | 3 cycles: `sim/terrain.ts > sim/refugeTerrain.ts`; `game/debugHook.ts > render/diagnostics.ts > render/types.ts`; `render/diagnostics.ts > render/types.ts` (same as WP-0) |
| `npm run test:run -- --maxWorkers=3` | 88 files, 2,202 tests, all pass |
| `npx vite build` (WP-0 worktree vs `game/m7`) + `gzip -9c` | index 91,124 → 88,160; ThreeRenderer 244,355 → 249,707; Pixi Renderer 112,172 → 112,478; weather 3,637 → 4,113; chunk names identical |
| `wc -l` production `src/**` (no `*.test.*`/`*.fixture.*`) | 35,031 → 35,623 (+1.69%) |

## Coverage gaps

- **Pixi `Renderer`** can't be constructed in jsdom (it needs a real Pixi `Application`). Its sky-repaint rule (decision 18) is covered by review only, and the `atmosphere(n, sampler.at(x).ATMOS)` path by 37e. The E2E visual specs cover it in CI.
- ~~**`SCALARS` set in `mixPresentation`:** a new integer scalar above 255 would be mixed as a colour without any test failing.~~ Closed by finding 8 (decision 26).
- **E2E** (criterion 9): ⏳ CI. **Perf** (criterion 45): ✅ met, see the M7 README.
- Criterion 33 uses scripted input instead of the game-layer `Autopilot` (`src/sim` doesn't import `game/`).

## Bundle note (decision 22)

index + ThreeRenderer is **+2.39 kB gzip** against the +1.5 kB budget (QA measured +2,388 B against the WP-0 worktree). The 3D load path (adding the shared `weather` chunk) is +2.86 kB, and the 2D path is lighter. Cause per decision 22: `GROUND_ART` moved from `weather` into ThreeRenderer once Pixi stopped importing it. Resolved: the owner accepted M7 and moved budgets to per load path (decision 23).
