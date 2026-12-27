# M9.5 QA report: Genre kernel and the forager proof

QA ran on `game/m9.5` (commits `610cbe6..7742f0c`), plus the QA tests and the guard fix listed below, committed as `m9.5(QA): …`. Specs: [pm-spec.md](pm-spec.md), [architecture.md](architecture.md) (§7 binding), [decisions.md](decisions.md), [README.md](README.md).

## Summary

| Check | Result |
| --- | --- |
| `npm run typecheck` | ✅ pass |
| `npm run typecheck:e2e` | ✅ pass. E2E specs are type-checked only and never run locally. `git diff 610cbe6 -- e2e` is empty |
| `npm run knip` | ✅ pass. `git diff 610cbe6 -- knip.json` is empty |
| `npm run build` | ✅ pass |
| `npx vitest run --maxWorkers=3` | ✅ 125 files, **2,527 tests**, all pass, none skipped. Before QA: 122 files, 2,516 tests |
| `npx madge --circular --extensions ts,tsx src` | ✅ the same 3 baseline cycles (`sim/terrain ↔ sim/refugeTerrain`, two in `render/diagnostics ↔ render/types`). None touches `src/kernel` or `src/games` |
| Five pins + L1 | ✅ all pass. `git log 610cbe6.. --` on `world.test.ts` (GOLDEN), `loop.trace.test.ts`, `renderParity.test.ts`, `terrainParity.test.ts` and `pine.parity.test.ts` is empty: no edit at all, not even an import path. `git log --format=%h -- src/game/lateGame.parity.test.ts` is exactly `2544bd1` |
| **Differential replay vs `610cbe6`** (QA) | ✅ **0 divergences in 1,320 runs, ~7.46 M lockstep steps** (method below) |
| Rare-branch parity (QA) | ✅ `src/game/rareBranches.parity.test.ts`: hashes computed on the `610cbe6` source tree, identical on HEAD |
| Forager in a player build | ✅ `dist/` built from HEAD and from HEAD with `src/games/` removed are **byte-identical** (`diff -r`, file names and content hashes included). `grep -rlE "Nightfall\|ForagerWorld\|campLost" dist` is empty |
| Sim perf, `node scripts/m95-sim-perf.mjs --base 610cbe6 --rounds 4` (QA re-run) | ✅ median 10.1 → 10.3 ms per 1,000 live steps (**+1.6%**). Seed 11 10.3 → 10.4, 42 10.1 → 10.3, 3 10.1 → 10.2. Inside ±5% overall and per seed. The engineer's run: +1.0% |
| Determinism greps | ✅ `grep -rnE "Math\.random\|Date\.\|performance\.\|document\.\|window\." src/kernel src/games` (non-test) is empty; `grep -rn settledAt src` is empty; no `jump`/`land`/`dash` event type added (`git diff 610cbe6 -- src`) |
| E2E (the existing suite, as regression) | ⏳ CI. `game/m9.5` hasn't been pushed. M9.5 adds no spec (no player-visible change) |

## Bugs and findings

| # | Severity | Finding | Where / repro | Status |
| --- | --- | --- | --- | --- |
| 1 | Minor (latent; criteria 9–11) | **Both M9.5 layering guards miss double-quoted, backtick and `import.meta.glob` imports.** The `IMPORT` regex only matched `'…'` specifiers, and nothing (no Prettier, no ESLint rule) enforces single quotes. `import { W } from "../sim/world";` in `src/kernel/rng.ts`, or `import.meta.glob('../sim/*.ts')` anywhere in the forager, passed both guards. The kernel guard also scanned only `*.ts`, so a `.tsx` kernel file was never read. No such import exists on the branch today | `src/kernel/layering.guard.test.ts`, `src/games/forager/layering.guard.test.ts` | ✅ Fixed (`92c6113`): any quote style, multi-line type imports, `import.meta.glob` (string and array form); the kernel guard scans `*.{ts,tsx}`. New fixtures for each; the old regex fails them (shown below) |
| 2 | Minor (pre-existing, not M9.5) | The same single-quote regex is in the older guards `src/biomes/layering.guard.test.ts`, `src/content/layering.guard.test.ts` and `src/render/three/content/generators.guard.test.ts` | as #1 | Open, for the engineer (out of M9.5 scope; the same 3-line fix) |
| 3 | Observation | `leave(ids, id)` for an id that isn't in the list does nothing. The old `line.splice(line.indexOf(id), 1)` would have removed the **last** element (`splice(-1, 1)`). It can't be reached: `stepFollowers` only calls `leave` for a rabbit in state `following`, which is always in `line`. The new behaviour is the safer one, and the differential replay shows no divergence | `src/kernel/carry.ts` `leave`; `src/sim/followers.ts:235` | No action |

No production behaviour bug was found. Every new rare-branch, refuge-zone and Hazard-wrapper test passed on the first correct run. The only test failures were my own mistakes (a wrong `flatTerrain` argument order, calling `Rng` as a function, a wrong `REFUGE_KINDS` path, and a fixture expecting `src/sim/types` where `posix.join` correctly keeps `../src/sim/types`). I fixed the tests, not the code.

### Differential replay (method)

A scratch harness outside the repo built the sim twice with the Vite `build()` API: once from `git archive 610cbe6 src` and once from the working tree. Each build exports `World`, `Autopilot`, `NO_INPUT`, `LAYERS` and `addAnimal`. Two `World`s with the same seed stepped in lockstep with identical inputs. The drained events were compared every step and a full-state hash every 25 steps. The Autopilot's `grantEmber` calls were mirrored into the second world.

| Policy | Runs | Steps | Divergences |
| --- | --- | --- | --- |
| chain (L1's driver), random (LCG input + ember grants), wade (pauses in water), still: 150 seeds × feel on/off × objectives all-done/none | 1,200 | 6,842,912 | **0** |
| scripted: chain, plus 3 owlets put in the fox's path every 900 steps, committed stragglers sent to nearby non-idle refuges every 400 steps, and sheltering refuges' `shelterT` forced to 500 every 1,000 steps (the safety valve) | 120 | 616,037 | **0** |

Branches reached: two riders at once (~420 k steps; a third was never accepted), 105 stragglers banked at a banked refuge, 80 stragglers scattered at a failed one, 149 bankings by timeout, 4,738 `soaked`, `meadowQualified`, `refugeFailed`, `refugeCloseCall` (2) and `objectiveComplete`. The committed `rareBranches.parity.test.ts` pins two of these scenarios so the check survives the harness.

## Shown failing (none committed)

| Guard | Temporary change | Result |
| --- | --- | --- |
| Kernel guard (criterion 9) | `import type { Input } from "../sim/types";` appended to `src/kernel/rng.ts` (double quotes and type-only, on purpose) | ❌ `kernel/rng.ts → sim/types`. Reverted |
| Forager guard, forager imports only the kernel and itself (criterion 10) | `import type { Input } from '../../sim/types';` appended to `src/games/forager/world.ts` | ❌ `games/forager/world.ts → sim/types: the forager imports only the kernel and itself`. Reverted |
| Forager guard, nothing imports `src/games/` (criterion 11) | `import type { ForagerWorld } from '../games/forager/world';` appended to `src/game/loop.ts` | ❌ `game/loop.ts → games/forager/world: games never reach a player build`. Reverted |
| Old regex vs the new fixtures (finding 1) | The pre-fix `IMPORT` regex swapped back into both guards | ❌ both fixture tests fail (double-quoted, backtick, multi-line type, `import.meta.glob` and `.tsx` cases). Restored |

All three rules failed together in one run (2 failed, 4 passed). After `git checkout` of the three files, both guards are green. The engineer also showed the forager guard failing (decision 35).

## Criteria → evidence

✅ verified here · ⏳ verified by CI E2E only · ⚠️ partial (see the note) · ❌ not met (to the owner) · 👤 owner

| # | Status | Evidence |
| --- | --- | --- |
| 1 | ✅ Measure | `git diff --stat 610cbe6 fdff6c8 -- src` is one added file, `lateGame.parity.test.ts` (`2544bd1`); the WP-0 perf script lives in `scripts/` |
| 2 | ✅ Unit, Measure | `lateGame.parity.test.ts`: seeds 11 and 42, the debug Autopilot chained (decision 12), "runs at least 5,000 live steps per seed". Own commit `2544bd1` before any move |
| 3 | ✅ Unit | `lateGame.parity.test.ts` "reaches the late game: banking, failure, a dropped ember, a meadow, a carried owlet, spot fires and a wind shift" |
| 4 | ✅ Unit, Measure | The five pin files have **no commit** in `610cbe6..HEAD`; all pass |
| 5 | ✅ Unit, Measure | L1 passes; `git log --format=%h -- src/game/lateGame.parity.test.ts` = `2544bd1` only |
| 6 | ✅ Measure | README "Baseline (WP-0)" tables: lines, load paths, chunks, perf |
| 7 | ✅ Review | Test diff since `610cbe6`: import paths and symbol renames only; movement tests moved to `kernel/body.test.ts` (34 there + 7 left in `fox.test.ts` = 41, the same as before). Full suite green |
| 8 | ✅ Review | `src/kernel/`: `ground`, `hazard`, `body`, `carry`, `zone`, `system`, `events`, `rng` + tests. No `index.ts` (nothing would import it) |
| 9 | ✅ Unit | `kernel/layering.guard.test.ts` "finds no import leaving the kernel", "flags each forbidden kind of import…" (now with double-quoted, type-only, backtick, `import.meta.glob`, relative-escape and `.tsx` cases, finding 1). Shown failing |
| 10 | ✅ Unit | `games/forager/layering.guard.test.ts` "finds no forbidden import", "flags each forbidden kind…" (tests included, `../../kernel/../sim` escape caught). Shown failing |
| 11 | ✅ Unit, Measure | Same guard, rule 2. `knip.json` unchanged; no route, flag or `main` import. Build byte-identity (criterion 55) |
| 12 | ✅ Review | "Shown failing" above |
| 13 | ✅ Review, Type | `kernel/ground.ts` declares `heightAt`, `slopeAt`, `isWater`, `ensure`, the water depth and tolerance; `Terrain implements Ground` (decision 19). `tsc` passes |
| 14 | ✅ Review, Unit | `kernel/body.ts` `moveBody` read as a diff of the old `moveFox` (same statement order); GOLDEN, trace, pine parity, L1, `rareBranches` "drift" (feel off, wading, soaked) and the differential replay all identical |
| 15 | ✅ Unit, Review | `MOVE`/`MOVE_M2` still in `src/config`; pine parity unchanged; `World.body` picks `MOVE_M2` when `feel === false`, exercised by `rareBranches` "drift" and 600 differential runs |
| 16 | ✅ Unit, Measure | `body.test.ts` "reports low stamina instead of dashing when exhausted"; trace and L1 unchanged; no `jump`/`land`/`dash` event in `git diff 610cbe6 -- src` |
| 17 | ✅ Review | `moveFox` stays the fox's entry point (decision 17) and has callers |
| 18 | ✅ Review | `body.test.ts` builds its own `TUNE`/`TUNE_M2` and a stub ground (decision 21; no `src/config` import); exposure tests stay in `fox.test.ts` |
| 19 | ✅ Review, Measure | `kernel/hazard.ts`: five members; `grep -rn settledAt src` empty; `FireGrid implements Hazard` |
| 20 | ✅ Unit | `fire.test.ts` "FireGrid as a Hazard": "has no front on a fresh grid", "reports the cached front after ignition and a step", "has no front again once the fire burns out"; QA: "answers every point and range query exactly as the pre-refactor calls did while a fire spreads" (`front()` vs `burningCount > 0 ? frontX : null` at 1,800 samples) |
| 21 | ✅ Unit | "floors point queries to the column", "reads nothing one column outside either edge of the grid"; QA property test (`activeAt(x) === isBurning(Math.floor(x))`, negative fractions and both edges) |
| 22 | ✅ Unit | "includes both ends of an active range", "is false just outside either end of a range, and for a reversed range"; QA property test (`activeInRange === burningInRange` over random and reversed ranges) |
| 23 | ✅ Review, Measure | `grep -n FireGrid src/sim/followers.ts` is empty; other readers per decision 23 |
| 24 | ✅ Unit | `carry.test.ts` "takes an item into an empty hand", "refuses to take into a full hand and keeps the held item", "yields the item and empties the hand on an accepted drop", "fails a refused drop without consuming the item", "fails a drop from an empty hand"; `rareBranches` "drift" covers refused ember drops (`nothingToBurn`) end to end |
| 25 | ✅ Unit | `carry.test.ts` "keeps riders in pickup order, refuses one past capacity…"; `rareBranches` "riders" asserts two riders at once and a refused third; 120 scripted differential runs |
| 26 | ✅ Unit | `carry.test.ts` "joins at the back and leaves from the middle in place, keeping join order" (`toBe` the same array), "changes nothing when the line is at its cap…" |
| 27 | ✅ Review, Unit | `kernel/zone.ts` holds only the span, `ZoneOutcome` and `ZoneRule`; `zone.test.ts` "spans [x0, x1)…" |
| 28 | ✅ Unit | `zone.test.ts` "resolves each zone once in array order and settles only the outcomes that are not pending", "is a no-op for an empty zone list" |
| 29 | ✅ Unit | QA `refugeZone.test.ts`: "banks a protected rock refuge, then announces its close call…" (event order and fields, score), "banks an unprotected refuge that never got hot without a close call…", "scatters every sheltered animal of a failed refuge into ran-off…", `arrive` at idle and unknown refuges. Existing `world.test.ts` straggler tests; `rareBranches` "riders" (banked and failed stragglers, banking by timeout); differential replay |
| 30 | ✅ Unit, Review | `refugeKinds.test.ts` "adds a smoulder floor that fades … and never fails the meadow alone"; L1 and `rareBranches` "riders" see `meadowQualified`; no settled/cooled condition in the code |
| 31 | ✅ Review | `games/forager/camp.ts` implements `ZoneRule` over `DropZone` |
| 32 | ✅ Unit | `types.test.ts` "is CoreEvent \| FireEvent and structurally the same union as before the split", "puts every event type in exactly one of CoreEvent and FireEvent" |
| 33 | ✅ Review | `sim/types.ts` `CoreEvent` members match decision 11/28's set |
| 34 | ✅ Unit, Review | Loop and trace tests unchanged and green; `drainEvents` swap untouched |
| 35 | ✅ Unit, Review | `kernel/rng.test.ts`; `sim/rng.test.ts` "keeps the exact streams of M1–M4"; `sim/rng.ts` keeps `RNG_STREAMS`/`deriveRng` |
| 36 | ✅ Review, Measure | One commit `df1e229`; no `createRng`/`hash01`/`Rng` import from `sim/rng` remains; knip clean |
| 37 | ✅ Review | `World.step`: over guard → `time`/`steps` → `ctx.input = input` → `runSystems` → heat check (decision 29) |
| 38 | ✅ Unit | `worldSystems.test.ts` "runs the step as this exact system list (M9.5 §3.3)" |
| 39 | ✅ Review, Unit | Sampling-point checklist (read in `worldSystems.ts`): ☑ wind read after `weather` (`c.wind` set in `weather`); ☑ smoke stored by `smoke` after `fire`; ☑ wild front computed once (`c.wildFront = wildFrontX(w.fire)` at the top of `meadows`, after `embers`), then read by `meadows`/`trample`/`owlets`/`refuges`; ☑ two shelter lookups as before. Backed by GOLDEN, L1, `rareBranches` and 0 divergences in the replay |
| 40 | ✅ Unit | GOLDEN `w.rng.state()`, L1, `rareBranches` (hash includes the RNG state); `arrive` runs synchronously inside `followers` via `ctx.onArrive` |
| 41 | ✅ Unit | `worldSystems.test.ts` "keeps one system list and one ctx for the whole run, with the latest input assigned" |
| 42 | ✅ Unit | `system.test.ts` "steps every system once, in list order, with the ctx and dt", "does nothing for an empty list" |
| 43 | ✅ Review | Allocation checklist (each read): ☑ `runSystems`, `stepZones` indexed loops; ☑ Hazard wrappers return scalars; ☑ `take`/`drop`/`join`/`leave` allocate nothing (`leave` shifts in place); ☑ `createWorldCtx` binds `refugeSpan`/`onArrive`/`onEscape` once; ☑ each system's `step` creates no literal or closure of its own. Pre-existing allocations kept as they were (decisions 31–32: the `stepDirector`/`stepOwlets` argument objects, `foxLoad`'s result). ⚠️ Not measured by heap sampling; perf +1.6% is the backstop |
| 44 | ✅ Measure | `scripts/m95-sim-perf.mjs` (decision 13): seeds 11, 42, 3; live ticks only |
| 45 | ✅ Measure | Engineer: +1.0% (README). QA re-run: **+1.6%**, per seed +1.0% / +2.0% / +1.0% |
| 46 | ✅ Review, Unit | `src/games/forager/{ground,night,berries,camp,autopilot,world,tuning}.ts`; forager guard |
| 47 | ✅ Unit | `forager.test.ts` "gathers: the seeded autopilot fills the basket from a bush within 600 steps" |
| 48 | ✅ Unit | "carrying slows: a full basket covers less ground and jumps no higher, from the same state and input" |
| 49 | ✅ Unit | "delivers for points: a basket inside a pending camp empties into it" |
| 50 | ✅ Unit | "keeps the basket when it is carried outside every camp", "fails a camp the night reaches first, keeps the basket there…" |
| 51 | ✅ Unit | "nightfall advances left to right, faster as it goes, and reads as a Hazard", "loses to nightfall: with no input the run ends in the dark within 4,000 steps", "the seeded autopilot gathers, delivers and still loses to the night at a pinned step" |
| 52 | ✅ Unit | "fails a camp the night reaches first … and never delivers it afterwards" |
| 53 | ✅ Unit | "is deterministic: the same seed and inputs give the pinned trace hash; another seed differs" |
| 54 | ⚠️ Measure, 👤 | 376 lines vs ~300 soft goal (decision 36; accepted by the Architect, decision 37). To the owner |
| 55 | ✅ Measure | QA: `dist/` with and without `src/games/` is byte-identical, so both load paths are too; grep empty |
| 56 | ✅ Measure | 431 lines in 8 modules; largest `body.ts` 250 (at the limit) |
| 57 | ✅ Measure | `sim/world.ts` 333 → 218 |
| 58 | ✅ Measure | +889 lines (+2.30%): kernel 431, forager 376, rest 82 (README) |
| 59 | ✅ Measure, 👤 | 3D +819 B, 2D +824 B, both from the kernel refactor (the forager adds 0 B, criterion 55). Growth is the owner's call |
| 60 | ✅ Measure, Review | knip clean; removed exports are rows (decisions 14, 18) |
| 61 | ✅ Measure | madge: the WP-0 3 cycles, none in `src/kernel` or `src/games` |
| 62 | ⏳ CI, 👤 | No new E2E spec; `typecheck:e2e` passes; the existing suite runs on the first push |
| 63 | ✅ Measure | Determinism grep empty; GOLDEN unchanged |
| 64 | ✅ Review | `docs/design/kernel.md` shipped (M9.5): `Hazard` five members, `Ground` with `slopeAt` and water queries, `Carry.back` bounded ordered list (`7069d41`) |
| 65 | ✅ Review | `docs/design/tech.md` §5.1, §5.3, §5.11 (`7069d41`) |
| 66 | ✅ Review | ROADMAP M9.5 row carries decision 9's wording; ✅ at close is the owner's |
| 67 | ✅ Review | README yardstick table (WP-0 vs final vs goal) and the "Adding …" notes |
| 68 | ✅ Review | `decisions.md` rows 1–37 use the R1 columns and vocabularies |
| 69 | ✅ | The R2 ledger below |
| 70 | ✅ Review | README "Research records (R3)": dates, hours, sessions, models, loops |
| 71 | ✅ Review | `decisions.md` R5 table: no pin or L1 failure during development (README: every pin passed after every commit; QA confirms no pin file changed) |

**Coverage (71 criteria):** 68 ✅, 2 ⚠️ (43: review checklist, not heap-measured; 54: soft-goal overrun), 1 ⏳ (62, CI). Owner sign-off also on 54, 59 and 62. Every criterion has evidence; none is ❌.

## R2 defect ledger

One row per defect found in M9.5. `Stage found` is where it was caught. `Escaped-to` is the furthest stage it reached undetected. The R5 table is empty and no commit in `610cbe6..7742f0c` is a fix, so the only defects are QA's.

| # | Milestone | Finder | Stage found | Severity | Area | Escaped-to | Fix commit |
| --- | --- | --- | --- | --- | --- | --- | --- |
| 1 | M9.5 | qa | QA | Minor (latent: no bad import exists) | tests (kernel and forager layering guards) | review (WP-1 and WP-5 guards merged with the gap) | `92c6113` |
| 2 | M9.5 | ci | CI (PR #14 E2E, flaky) | Minor | tests | ci: pre-existing (M3.6). The title busy-prompt test checked `isVisible()` and then asserted on the busy button in separate awaits; when the view finished loading in between, the button was gone and the assertion timed out. The pending state is now read in one page snapshot | `FIXCOMMIT` |
| 2 | M7/M9 (found in M9.5) | qa | QA | Minor (latent) | tests (biomes, content and generator guards) | review | open, for the engineer |

## Tests added by QA (11 unit tests)

| File | Tests | What it pins |
| --- | --- | --- |
| `src/game/rareBranches.parity.test.ts` (new) | 5 | **drift** (seed 2, 4,000 steps): `feel: false`, every objective already completed, seeded random input with pauses in water and an ember every 600 steps. **riders** (seed 11, 6,000 steps): chained autopilot plus 3 owlets every 900 steps, committed stragglers sent to nearby refuges every 400 steps, and each sheltering refuge pushed past its safety valve every 1,000 steps. Hashes every 250 steps, **computed by running this same file against the `610cbe6` source tree**, then matched on HEAD. Coverage tests assert each scenario reached its branches (soaked, wading, picked, refused and accepted drops, ember out, no objective announcement; two riders and a refused third, `refugeFailed`, a straggler banked and one scattered, banking by timeout, `meadowQualified`) |
| `src/sim/refugeZone.test.ts` (new) | 5 | `REFUGE_ZONE.settle` (banked then close call, in order, with score; no close call or protected count when cool; failure scatters only that refuge's animals into ran-off) and `arrive` (idle refuge shelters; unknown id is a no-op) |
| `src/sim/fire.test.ts` | 1 | "answers every point and range query exactly as the pre-refactor calls did while a fire spreads" |

Guard fixtures added in `92c6113` (no new test cases): double-quoted, backtick, multi-line type-only, `import.meta.glob` (string and array), `import(` with spaces, `../kernel/../sim` escapes and a `.tsx` kernel file.

## Stale or weak tests updated

- Both layering guards (finding 1). No other test changed. No assertion in any existing test changed.

## Commands and results

| Command | Result |
| --- | --- |
| `npm run typecheck` | ✅ |
| `npm run typecheck:e2e` | ✅ |
| `npm run knip` | ✅ |
| `npm run build` | ✅ |
| `npx vitest run --maxWorkers=3` | ✅ 125 files, 2,527 tests |
| `npx madge --circular --extensions ts,tsx src` | ✅ 3 baseline cycles |
| `node scripts/m95-sim-perf.mjs --base 610cbe6 --rounds 4` | ✅ +1.6% |
| `git log 610cbe6.. -- <five pin files>` | ✅ empty |
| `git log --format=%h -- src/game/lateGame.parity.test.ts` | ✅ `2544bd1` |
| `git diff 610cbe6 -- knip.json e2e` | ✅ empty |
| Build of HEAD vs HEAD without `src/games/`, `diff -r dist` | ✅ identical |

## Coverage gaps (only CI or the owner can close)

- **CI E2E:** criterion 62. The existing suite is the regression check for "no player change"; it first runs on the push.
- **Unit gaps** (review, replay or perf cover them today):
  - Criterion 43: no heap-sampling test for per-tick allocation; covered by the review checklist and the perf harness.
  - `refugeCloseCall` was reached only twice in 7.46 M replay steps; `refugeZone.test.ts` now pins it directly.
- **Owner:** decision 1 (confirm K1–K6), decision 9 (Hazard narrowing), criterion 54's overrun (decision 36), criterion 59's load-path growth (+819 B / +824 B) and criterion 62's CI run.
