# Ember Run — M9.5 Product Spec: Genre kernel

Source of truth for *how*: [`architecture.md`](architecture.md) (kickoff §1, today's shape §2, kernel layout §3.1, Ember Run on the kernel §3.2, system list §3.3, forager §3.4, work packages §4, tests §5, and the **binding revisions §7, R-1 to R-8, which override §§3–5 wherever they differ**). Decisions: [`decisions.md`](decisions.md) (1–10, settled; 1–7 and 9 provisional until the owner confirms them, §7 below). Brief: [kernel.md](../../design/kernel.md). Architecture guide: [tech.md §5.1, §5.11](../../design/tech.md#511-change-rules-and-extension-points). This doc owns **what must be true at the end and how we prove it**.

Roadmap row: [ROADMAP.md, M9.5](../../ROADMAP.md). **Refactor plus a headless proof game.** A `src/kernel/` folder holds the seams of the run-gather-carry-deliver-hazard loop; Ember Run is rebuilt on it with every seed, number, event, pixel and sound unchanged; a ~300-line forager, built only on the kernel, proves the seams in seeded tests and never ships. No design spec or copy pass: M9.5 adds no UI and no player-facing strings. Its users are the **player** (who must notice nothing), **future milestone engineers** (M17–M24 add biomes, species and fleeing wildlife on clean seams) and the **owner** (who confirms the provisional kickoff answers and reviews the yardstick).

Verification tags (each criterion has at least one):

| Tag | Meaning |
| --- | --- |
| **[Unit]** | Vitest, local (`npm run test:run -- --maxWorkers=3`). Pinned guards: `src/sim/world.test.ts` GOLDEN, `src/game/loop.trace.test.ts` (`9975fc25`), `src/render/three/renderParity.test.ts`, `src/sim/terrainParity.test.ts`, `src/biomes/pine.parity.test.ts`, and new in WP-0 `src/game/lateGame.parity.test.ts` (L1). New: `src/kernel/layering.guard.test.ts`, `src/kernel/*.test.ts` (body, carry, zone, system, rng), `src/games/forager/*.test.ts`, a system-list test beside `world.test.ts` |
| **[Measure]** | `npm run build` and `gzip -9` per load path with hashed chunk names masked (M7 method, M9 masked comparison), `scripts/m95-sim-perf.mjs`, `wc -l` (M7 counting method: `src/**/*.{ts,tsx}` excluding `*.test.*` and `*.fixture.*`), `npx madge --circular --extensions ts,tsx src`, `grep`, `git diff`/`git log -p` against the base `610cbe6` |
| **[Review]** | Diff or doc check in code review / QA report. `npm run typecheck`, `npm run typecheck:e2e` and `npm run knip` pass after every WP; the full `npm run test:run` and `npm run build` pass before QA |
| **[Owner]** | The owner's review: play, the provisional-decision confirmations, accepting or rejecting any yardstick miss, and allowing the push that lets CI run the existing E2E suite |

**Pinned means pinned.** The five existing pins and L1 are never edited in M9.5. L1 is added once, in its own WP-0 commit, against code identical to `610cbe6`, before any source move. `git log -p 610cbe6.. -- <file>` shows no M9.5 change to the five, and exactly one add (no later edit) for L1. A pin failure is a bug to fix, never a re-pin.

---

## 1. Goal

The loop "move and jump, gather, carry, drop or deliver, while a hazard spreads" lives behind explicit, tested seams in `src/kernel/`, Ember Run runs on them unchanged, and a second tiny game built only on those seams proves they're the right ones.

## 2. User stories

1. As a **player**, I want no change at all: the same run for the same seed, the same fox feel, followers, fire, refuges, sounds and frame rate, on both renderers, and the same download.
2. As a **game engineer adding wildlife that flees the fire in M22–M24**, I want to read hazard facts through a small `Hazard` interface and add my behaviour as one `System` at a named position in the list, so I don't edit `World.step` or learn `FireGrid`'s cell layout.
3. As a **game engineer adding a biome or species in M17**, I want movement, carry slots and drop zones as kernel primitives with written contracts, so a new carried thing or refuge kind is a game rule on top of a seam, not a copy of `moveFox` or `stepRefuge`.
4. As a **future maker of a second game**, I want a working ~300-line example (the forager) that imports only `src/kernel`, so I can see exactly what a game must supply.
5. As a **code reviewer**, I want parity pins written against untouched code (including a late-game run), a layering guard and a pinned system order, so "nothing changed" and "the seams are clean" are red/green facts, not a read of the diff.
6. As the **owner**, I want the provisional kickoff answers listed for confirmation and a README showing every yardstick number against its limit, so I can accept the milestone without re-reading the code.

## 3. Acceptance criteria

### 3.A Baseline and pins (WP-0)

1. **Base.** Every comparison in this spec is against `610cbe6` (the branch base; `src/` at the WP-0 commit is byte-identical to it: `git diff 610cbe6 -- src` empty before WP-0's own additions). **[Measure]**
2. **L1 late-game parity** `src/game/lateGame.parity.test.ts` lands in WP-0, in **its own commit**, before any source file moves, and passes on untouched code. It drives at least two fixed seeds with the existing autopilot (`src/game/autopilot.ts`) for at least 5,000 live steps each (or until run over, whichever is first) and pins one FNV-1a hash per seed per checkpoint, a checkpoint every 250 steps. Each checkpoint hashes: fox state, followers (ids, species, states, positions), refuges (state, count, protected), meadows, owlets (incl. riders), embers (carried, backburns), every `FireGrid` per-cell typed array in the active window, director, weather, score, `rng.state()`, and the drained event stream since the last checkpoint (type and every field). **[Unit]** + **[Review]**
3. **L1 reaches the late game.** For the chosen seeds, the run L1 replays contains at least one each of: `refugeBanked`, `refugeFailed` or `followerScattered`, `emberDropped`, `meadowQualified`, an owlet carried (`followerCarried` with `species: 'owlet'`), `spotFire`, and a `windShift`. If the autopilot can't reach one with two seeds, seeds are added until it does; the seeds and the reason are a row in `decisions.md`. The test asserts this coverage so a seed change can't silently drop it. **[Unit]**
4. **Five pins unchanged.** GOLDEN, `loop.trace` (`9975fc25`), render parity, terrain parity and pine parity pass with their `610cbe6` pins after every WP commit; `git log -p 610cbe6.. -- <each file>` shows no change to a pinned value. Import-path edits forced by moves (for example `sim/rng` → `kernel/rng`) are allowed; hash, seed and expected-value lines are not. **[Unit]** + **[Measure]**
5. **L1 unchanged.** After the WP-0 commit, L1's pins pass after every WP commit and the file is never edited again (`git log --format=%h -- src/game/lateGame.parity.test.ts` lists exactly one commit). **[Unit]** + **[Measure]**
6. **Baselines recorded.** The WP-0 commit message or `docs/milestones/m9.5/README.md` draft records, at `610cbe6`: production and test line counts; `src/sim/world.ts` (333), `src/sim/fox.ts` and `src/sim/types.ts` line counts; both load-path `gzip -9` totals with the chunk list (masked); the `madge` cycle list (3); `knip` result; and `m95-sim-perf` output (criterion 44). **[Review]**
7. **Existing tests keep their assertions.** Every existing unit test passes with no edit to an assertion. Allowed edits: import paths and symbol renames forced by moves, and movement tests **moved** (not copied) from `src/sim/fox.test.ts` to `src/kernel/body.test.ts` (criterion 18). **[Unit]** + **[Review]**

### 3.B Kernel layout and layering (WP-1)

8. `src/kernel/` contains the seams of architecture §3.1 as amended by §7: ground, hazard, body (mover and `Load`), carry, zone, system, events and rng modules, plus their tests. `kernel/index.ts` exists **only** if some file imports it (R-8); no module re-exports another module's values unless a file imports them through it. **[Review]** + **[Measure]** (`knip`)
9. **Kernel layering guard** `src/kernel/layering.guard.test.ts` scans source text (M7 pattern) and fails if any non-test file under `src/kernel/` imports from `src/sim`, `src/render`, `src/audio`, `src/game`, `src/ui`, `src/config`, `src/biomes`, `src/content`, `src/games`, `src/copy`, or any third-party package (`three`, `pixi.js`, …). Kernel files may import only other kernel files. **[Unit]**
10. **Forager guard** (same file or `src/games/forager/layering.guard.test.ts`) fails if any file under `src/games/forager/`, tests included, imports anything other than `src/kernel/**` and files under `src/games/forager/`. **[Unit]**
11. **Nothing outside tests imports the forager:** no file outside `src/games/forager/` imports from `src/games/`, and inside it only `*.test.ts` files are entry points (no `main`, route, URL flag, debug-hook option or knip entry added for it; `knip.json` unchanged). **[Unit]** (guard rule) + **[Measure]** (`git diff 610cbe6 -- knip.json` empty)
12. Each guard is shown to fail once per rule by a temporary forbidden import, noted in `qa-report.md` and never committed. **[Review]**

### 3.C Ground and mover (R-1, WP-1)

13. **`Ground`** declares exactly the terrain queries the mover reads: `heightAt(x)`, `slopeAt(x)`, `isWater(…)`, `ensure(x)` and the water-surface queries `moveFox` uses today (depth and tolerance, `terrain.ts:284–301`), with today's parameter and return types. `Terrain implements Ground` with no behaviour change; no `Terrain` method is renamed. **[Review]** + **[Unit]** (type check; pins)
14. **`moveBody(state, input, ground, tuning, load, dt, events)`** in `kernel/body.ts` holds `moveFox`'s run, jump, dash, stamina, landing and wading logic with the same statement and floating-point operation order (the move is reviewed as a diff of `moveFox` against `moveBody` with only renames). `BodyInput` is game-neutral (`run`, `jump`, `dash`; no ember or follower field). `BodyTuning` is the **complete** set of constants `moveFox` reads (today's `MoveTuning` plus every movement constant it imports), passed in once; `kernel/body.ts` imports no constant. `Load` is `{ speed; jump }` and `FoxLoad`/`foxLoad` produce it unchanged. **[Review]** + **[Unit]** (five pins, L1)
15. **Feel presets stay in config.** `MOVE` and `MOVE_M2` remain in `src/config` at their pine-parity read paths (pine parity unchanged) and are passed into `moveBody`. **[Unit]** (pine parity) + **[Review]**
16. **Mover events unchanged.** `moveBody` pushes exactly the events `moveFox` pushes today (`lowStamina`) and updates the same counters, at the same points. No `jump`, `land` or `dash` event, tag or field is added. **[Unit]** (trace, L1) + **[Measure]** (`grep -n "type: 'jump'\|type: 'land'\|type: 'dash'" src` empty)
17. **`moveFox` remains the fox's entry point** (a call to `moveBody` with the fox tuning and load) until every caller is migrated; at the end either `moveFox` exists with callers or it's deleted with its removal logged in `decisions.md`, never both unused and present (knip). `FoxState extends BodyState` with its fields unchanged; `createFox` and `exposeFox` stay in `sim/fox.ts`. **[Review]** + **[Measure]** (`knip`)
18. **Mover tests are moved, not copied.** Movement-only tests leave `src/sim/fox.test.ts` for `src/kernel/body.test.ts` and run against a stub `Ground` and a test `BodyTuning` built in the test (no `src/config` import); exposure tests stay in `fox.test.ts`. The total count of movement test cases before and after is equal, and no test name appears in both files. **[Unit]** + **[Review]**

### 3.D Hazard (R-2, WP-1/WP-2)

19. **`Hazard` is exactly five members:** `front(): number | null`, `exposureAt(x, radius, wind)`, `intensityAt(x)`, `activeAt(x)`, `activeInRange(a, b)`. There is **no `settledAt`** (or any cooling predicate) on the interface or on `FireGrid`. `FireGrid implements Hazard`; every member is a thin wrapper over an existing `FireGrid` method or field. **[Review]** + **[Measure]** (`grep -rn "settledAt" src` empty)
20. **`front()` semantics:** returns `null` when the grid has no burning cell (`burningCount === 0`), otherwise the cached active-window front (`fire.frontX`) from the last `step`. It never computes the director fallback: `World.frontX` (`burningCount > 0 ? fire.frontX : director.lastFrontX`) stays game-side, unchanged. Tested on a fresh grid (`null`), after ignition and a step (equals `frontX`), and after burn-out (`null`). **[Unit]**
21. **Point queries:** `intensityAt(x)` and `activeAt(x)` floor `x` to a column; `activeAt(x) === isBurning(Math.floor(x))` and `intensityAt` returns today's value; both return `0`/`false` outside the grid. `exposureAt` returns today's value for the same arguments (wrapper or same method). Tested at integer x, x + 0.999, and one column outside each grid edge. **[Unit]**
22. **Range query is inclusive:** `activeInRange(a, b)` is true iff any column in `[floor(a), floor(b)]` is burning, **both ends included** (today's `burningInRange`). Tested with a single burning column at `floor(a)`, at `floor(b)`, just outside each end (false), with `a === b`, and with `a > b` (false, no throw). **[Unit]**
23. **Who reads `Hazard`.** Followers read hazard facts **only** through `Hazard` (no `FireGrid` import in `sim/followers.ts`). Every other reader's generic hazard reads (front, exposure, intensity, active, active-in-range) go through `Hazard`; fire-specific rules keep `FireGrid`, each with a one-line comment naming why: fox burn kind, owlet layer history, refuge approach and held checks, meadow provenance and timing, smoke's bounded scan, ember ignition, trample and the director (decision 9). Any further module that can't switch is a numbered row in `decisions.md`, not a workaround. **[Review]** + **[Measure]** (`grep -n "FireGrid" src/sim/followers.ts` empty; every remaining `FireGrid` import in `src/sim` has its reason comment)

### 3.E Carry (R-3, WP-3)

24. **`HandSlot<T>`** holds one nullable payload. `take(slot, item)` into an empty slot stores it and succeeds; into a full slot fails and leaves the held item untouched. `drop(slot, accept)` asks the game's acceptance; when accepted it clears the slot to `null` and yields the payload; when refused it **fails without consuming** (payload unchanged, slot still full). Dropping from an empty slot fails. Ember Run's carried ember (`embers.carried`) uses it with behaviour unchanged (`noEmber`, `emberDropped`, ignition rules as today). **[Unit]** (kernel tests; embers tests; pins)
25. **`BackSlot`** is a **bounded, ordered list of rider ids**: joining appends in pickup order and fails (no change) when at capacity; leaving removes that id and keeps the others' order; capacity is supplied by the game. Two owlets can ride at once, as today, in pickup order. Operations mutate in place and allocate nothing. **[Unit]** (kernel tests with capacity 2: join A, join B, join C fails, leave A → `[B]`; owlets tests; pins)
26. **`Line` helpers work in place** on today's follower arrays: join appends (join order kept, so the breadcrumb delay is unchanged), leave removes and keeps the remaining order, the cap is the game's; no new array is created per call. Actors keep iterating `followers.rabbits` (and the other species arrays), not the line. **[Unit]** (kernel tests asserting array identity `toBe` before/after and order) + **[Review]** + **[Unit]** (pins)

### 3.F Drop zones (R-3, WP-3)

27. **`DropZone` shares only span and outcome:** `{ x0, x1 }` plus an outcome of `'delivered' | 'failed' | 'pending'`. The game supplies a `ZoneRule` that decides acceptance and resolution; the kernel holds no capacity, reservation, timer, rider or hazard-specific logic. **[Review]**
28. **`stepZones(zones, rule, …)`** visits zones in array order, once per call, passes each to the rule, and records the rule's outcome; it allocates nothing per call. Kernel test with a stub rule: order of visits, one call per zone per step, outcomes reported as returned, and a zone list of length 0 is a no-op. **[Unit]**
29. **Ember Run's rule keeps every refuge behaviour:** commit reservations, riders bypassing capacity, arrival sheltering or resolving stragglers, failure before banking, and banking by timeout, with `refugeBanked`/`refugeFailed`/`refugeCloseCall` events, points and score updates in today's order. Each zone's span test uses exactly today's per-consumer comparison (no change of `<` vs `<=`). **[Unit]** (refuges, meadow tests; pins) + **[Review]**
30. **Meadow qualifies while smouldering,** as today (no "settled" or "cooled" condition is introduced). **[Unit]** (meadow tests; L1) + **[Review]**
31. The forager's camp uses the same `DropZone`/`ZoneRule` contract with its own rule (criterion 52). **[Review]**

### 3.G Events (R-4, K4, WP-3)

32. **Type-level only.** `GameEvent` is declared as `CoreEvent | FireEvent`; the set of `type` strings and every event's fields are unchanged from `610cbe6` (31 `type` strings in the `GameEvent` union of `sim/types.ts`; WP-0 records the exact list). No runtime event, tag, discriminator or payload field is added, removed or renamed; `runOver.reason: 'heat'` stays. A type-level test asserts every `GameEvent['type']` belongs to exactly one of `CoreEvent['type']` and `FireEvent['type']`. **[Unit]** (type test, trace, L1) + **[Review]** (`git diff 610cbe6` shows no `events.push({ … })` literal change)
33. **The core set** is the existing types playing the K4 roles: picked (`emberPicked`), dropped (`emberDropped`), joined (`followerJoined`), delivered (`refugeBanked`), failed (`refugeFailed`), `closeCall`, `runOver` and the mover's `lowStamina`. Everything else, including `soaked` and `spotFire`, is `FireEvent`. A change to this split is a `decisions.md` row. **[Review]**
34. The event buffer and the `drainEvents` swap are unchanged (same arrays, same reuse). **[Unit]** (existing loop tests; trace) + **[Review]**

### 3.H RNG (R-5, WP-1)

35. `kernel/rng.ts` holds the RNG primitives only (the `Rng` interface, the seeded generator and the integer hash); `sim/rng.ts` keeps `RNG_STREAMS` (Ember Run's named salts), `RngStream` and `deriveRng`, importing the primitives from the kernel. No stream, salt or algorithm changes. **[Review]** + **[Unit]** (`rng.test.ts`, pins)
36. Every importer of a moved primitive (sim, audio `AudioEngine`/`music`/`synth`, Pixi views, `feel.test.ts`, `flameFront.test.ts`, …) is migrated **in the same commit** as the move; no re-export shim is left in `sim/rng.ts`. **[Review]** (one commit) + **[Measure]** (`knip`)

### 3.I The system list (R-4, WP-4)

37. **`World.step` is a system list.** Its body is, in order: the `over` guard (before any bookkeeping), `time` and `steps` bookkeeping, `runSystems(this.systems, this.ctx, dt)`, then the heat run-over check. No rule lives in `step`. **[Review]**
38. **Order pinned.** A unit test asserts `world.systems.map((s) => s.id)` equals exactly: `terrain`, `fireSync`, `refugeSync`, `move`, `pressure`, `weather`, `fire`, `smoke`, `exposure`, `embers`, `meadows`, `commit`, `followers`, `trample`, `owlets`, `refuges`, `escapes`, `director`, `tally`, `objectives` (20 ids, no duplicates). **[Unit]**
39. **Sampling points unchanged:** wind is read after `weather`; smoke is stored in ctx by `smoke` and read after `fire`; the wildfire front is computed once, after `embers` and before `meadows`/`trample`/`owlets`/`refuges`; there are **two** shelter lookups, one before `fire` (for the window) and one after `refuges`/`escapes` (for the director). `tally` runs before `objectives` and the run-over check. **[Review]** (checklist in `qa-report.md`) + **[Unit]** (GOLDEN, trace, L1)
40. **RNG order unchanged:** `fire` then `director` draw from the shared world RNG in today's order; owlets keep their own stream; no system draws where it didn't. Arrival events (`sheltered`, via `onArrive`) stay synchronous inside `followers`. **[Unit]** (L1 hashes `rng.state()`; GOLDEN) + **[Review]**
41. **Built once.** `this.systems` is a `readonly System<WorldCtx>[]` and `this.ctx` one object, both created in the constructor; across 1,000 steps both are the same objects (`toBe`), and the per-step input is assigned into ctx, not wrapped. **[Unit]**
42. **`runSystems`** is a plain indexed loop calling `step(ctx, dt)` on each system in order; kernel test with three stub systems records call order and arguments; an empty list is a no-op. **[Unit]**
43. **No per-tick allocation added.** No system's `step`, `runSystems`, any `Hazard` wrapper, carry helper or `stepZones` creates an object or array literal, closure, bound function, adapter or result array per call. Allocations that exist in `World.step` today (for example the `stepDirector` and `stepOwlets` argument objects) may stay or be hoisted into ctx, but none is added. **[Review]** (checklist per system in `qa-report.md`)

### 3.J Performance (R-7)

44. **Harness.** `scripts/m95-sim-perf.mjs` runs headless `World.step` on at least three representative late-game seeds driven by the autopilot, times **live** ticks only (excludes steps after `over` is set), and reports median ms per 1,000 live steps per seed and overall. It runs at WP-0 (`610cbe6`) and at the end on the same machine in alternating rounds (ABAB, at least 4 rounds each). **[Measure]**
45. **Within ±5%.** The end median is within ±5% of the WP-0 median overall and per seed. A larger gap is re-run once to rule out noise; a confirmed gap is a bug, filed with the system that causes it. Both outputs go in `qa-report.md`. **[Measure]**

### 3.K The forager (WP-5)

46. `src/games/forager/` holds the forager: ground (a seeded heightfield with ponds), `Nightfall implements Hazard`, berries, camps, a seeded autopilot and a `ForagerWorld` with `step`, imports only `src/kernel` and its own files (criterion 10), and uses `moveBody`, `Load`, `HandSlot`, `DropZone`/`stepZones`, `System`/`runSystems` and the kernel RNG. Its `BodyTuning` is defined inside the forager. No `Math.random`, `Date`, `performance` or DOM use. **[Unit]** (guard) + **[Review]**
47. **Gathers.** A seeded autopilot run picks at least one berry into the basket (`HandSlot` full) within a fixed step budget stated in the test. **[Unit]**
48. **Carrying slows.** From the same body state, ground and input for the same number of steps, a body with a full basket covers strictly less distance than an empty one, and its jump apex is no higher; the difference comes only from `Load`. **[Unit]**
49. **Delivers for points.** Dropping the basket inside a pending camp's span delivers it: the slot empties, the score rises by the forager's per-berry points × berries, and the zone reports `'delivered'`. **[Unit]**
50. **Failed drop keeps the basket.** Dropping outside any camp span, or at a camp whose outcome is `'failed'`, fails: the basket is unchanged and no points are scored. **[Unit]**
51. **Loses to nightfall.** `Nightfall`'s front advances left to right with speed rising over time; with no input the run ends (darkness exposure past the forager's limit) within a step bound stated in the test; the seeded autopilot run also ends this way eventually, at a pinned step count. **[Unit]**
52. **Camp rule.** A camp fails if the night reaches its span (`activeInRange(x0, x1)`) before a delivery; a failed camp never becomes `'delivered'`. Uses only the `Hazard` members of criterion 19. **[Unit]**
53. **Deterministic.** Two runs with the same seed and inputs give the same trace hash (state and events every N steps, pinned in the test); a different seed gives a different hash. **[Unit]**
54. **Size.** Forager game code (non-test files in `src/games/forager/`) is ≤ ~300 lines (soft; a miss is reported with its reason). **[Measure]**
55. **Never in a player build.** With the forager present vs `src/games/` removed, both load paths (3D and 2D) are byte-identical (`gzip -9`, hashed names masked), and `grep` of `dist/` for forager identifiers (`Nightfall`, `ForagerWorld`) finds nothing: the forager adds **0 bytes** to each path. **[Measure]**

### 3.L Size, structure and hygiene

56. **Kernel size (soft):** non-test `src/kernel/**` ≤ ~800 lines total and no kernel module over 250 lines. **[Measure]**
57. **`world.ts` shrinks** below its 333 lines at `610cbe6`. Before/after recorded in the README. **[Measure]**
58. **Production growth (soft):** production `src/**` grows ≤ 3% over `610cbe6`, reported as total and split into kernel, forager and the rest. **[Measure]**
59. **Player load paths measured, not assumed.** The 3D and 2D load-path `gzip -9` totals (masked) at the end are reported against WP-0 with the delta attributed to the kernel refactor (criterion 55 having shown the forager adds none). Any growth is reported with its cause and taken to the owner; none is assumed accepted. **[Measure]** + **[Owner]**
60. **knip clean** after every WP: no unused export, file or dependency; every removed export or symbol (moved movement constants, any deleted `moveFox` or re-export) is a row in `decisions.md`. **[Measure]** + **[Review]**
61. **No new cycles:** `madge` reports ≤ 3 cycles at the end, the same list as WP-0 or a subset, none involving `src/kernel` or `src/games`. **[Measure]**
62. **No player change and no regressions in E2E.** No new E2E spec (no player-visible change); `npm run typecheck:e2e` passes; the full existing suite passes in CI on `game/m9.5` when the owner allows a push (until then, "⏳ CI" in `qa-report.md`). The owner plays a seeded run on 3D and 2D and notices nothing. **[Review]** + **[Owner]**
63. **Determinism rules hold:** no `Math.random`, wall-clock or DOM in `src/kernel` or `src/games/forager`; GOLDEN not re-pinned. **[Measure]** (`grep -rn "Math.random\|Date\.\|performance\.\|document\.\|window\." src/kernel src/games` empty, tests excluded) + **[Unit]**

### 3.M Docs (WP-6)

64. **`docs/design/kernel.md`** status becomes shipped (M9.5) and its tables match the code: `Hazard` without `settledAt` and with the narrowed reader list (decision 9); `Ground` with `slopeAt` and the water queries; `Carry.back` as a bounded ordered list; `DropZone` as span + outcome; events type-level only; the RNG split; the forager as built (headless). Its open questions are marked answered with links to decisions 2–5. **[Review]**
65. **`docs/design/tech.md`:** §5.1 layer table adds `src/kernel/` (imports nothing game-specific) and `src/games/` (test-only, never in a player build); §5.3 describes `World.step` as the pinned system list; §5.11 extension points add "a system" (one entry at a named position, order pinned) and "a hazard reader" (take `Hazard`); §5.11.1 module map lists the kernel modules and the forager. Any other statement the change makes false is updated. **[Review]**
66. **ROADMAP:** the M9.5 row notes the narrowing (decision 9: "their generic hazard reads go through `Hazard`; their fire rules stay Ember Run's") and gets ✅ at close. Any later row or design spec made inaccurate (M17, M22–M24 wording about the hazard, carry or systems) is updated and logged (AGENTS.md "Keep specs current"). **[Review]**
67. **`docs/milestones/m9.5/README.md`** (M9 format) records the WP-0 and final number for every yardstick line (criteria 45, 54–61) against its limit, `world.ts`/`fox.ts`/`types.ts` before and after, and a short "Adding a system / a hazard reader / a carried thing after M9.5" walkthrough naming real files and symbols. `docs/README.md` architecture log gets an M9.5 row. AGENTS.md is updated only where a statement became false. **[Review]**

### 3.N Research records (R1, R2, R3, R5)

68. **R1:** every row in `decisions.md` uses `# | Decision | Options considered | Why | Raised by | Kind | Supersedes`, with **Raised by** and **Kind** from the R1 vocabularies; every removal is a row. **[Review]**
69. **R2:** `qa-report.md` has a defect ledger with one row per defect found in M9.5 (milestone, finder, stage found, severity, area, escaped-to, fix commit), or says there were none. **[Review]**
70. **R3:** the README records start and end dates, owner hours (estimate), number of agent sessions, models used and number of review/fix loops. **[Review]**
71. **R5:** every failure of the five pins or L1 during development is a row in the R5 table of `decisions.md` (WP, test, trigger, regression or expected, fix commit); in M9.5 every row is a regression, since nothing is re-pinned. If none occurred, the table says so. **[Review]**

## 4. Content spec

**None player-facing.** `src/copy.ts` is untouched (`git diff 610cbe6 -- src/copy.ts` empty). No URL parameter, setting, debug-hook field or diagnostics field is added.

**Developer-facing names** (fixed so tests and docs agree): the system ids of criterion 38; the interfaces `Ground`, `Hazard`, `BodyState`, `BodyInput`, `BodyTuning`, `Load`, `HandSlot`, `BackSlot`, `Line`, `DropZone`, `ZoneRule`, `System`, `CoreEvent`; the functions `moveBody`, `stepZones`, `runSystems`. Forager-internal names are the engineer's.

Docs text is specified by criteria 64–67.

## 5. Edge cases

| Case | Required behaviour |
| --- | --- |
| No burning cell (run start, after burn-out) | `front()` is `null`; `World.frontX` still falls back to the director (criterion 20) |
| `activeInRange` with `a === b`, `a > b`, or bounds at grid edges | Inclusive `[floor(a), floor(b)]`; `a > b` is `false`; outside the grid is `false` (criterion 22) |
| Point query at a fractional or out-of-grid x | Floored; out of grid gives `0`/`false` (criterion 21) |
| Second owlet picked while one rides | Both ride, pickup order kept; a third at capacity fails with no change (criterion 25) |
| Ember drop the rules refuse (no fuel, water) | Drop fails; ember still carried; today's events (criterion 24) |
| Taking into a full hand | Fails; held item unchanged |
| Follower leaves mid-line | Remaining order kept; breadcrumb delay unchanged (criterion 26) |
| Zone list empty / system list empty | No-op, no allocation |
| `World.step` after run over | Returns before bookkeeping; no system runs (criterion 37) |
| Restart / new `World` | New systems and ctx built once in the constructor; never per step |
| Forager basket dropped outside a camp or at a failed camp | Fails; basket kept; no points (criterion 50) |
| Night reaches a camp before delivery | Camp `'failed'` for good (criterion 52) |
| Forager imported by non-test code | Guard fails (criteria 10–11) |
| 3D → 2D fallback, reduced motion, reduced flash, audio locked | Unchanged; no code in these paths changes behaviour |

## 6. Out of scope

| Item | Why |
| --- | --- |
| An engine package, monorepo or published kernel | Decision log 2026-12-25: extract on the third use |
| A renderer, scene or audio kernel | kernel.md; waits for a third game |
| A forager view, dev route or playable mode | Decision 3 (headless only) |
| New runtime events (`jump`, `land`, `dash`), event tags or payloads | R-1, R-4: events are type-level only |
| `settledAt` or any "passed and cooled" predicate | R-2 / decision 9: no such state exists today |
| Forcing fire-specific rules (burn kind, layer history, refuge approach/held, meadow provenance, smoke scan, ignition, trample, director) through `Hazard` | Decision 9 |
| Renaming `FireGrid` or `Terrain` methods | Decision 6 |
| Reordering systems, changing RNG streams, re-pinning any test | Decision 7; parity proof |
| Removing existing per-step allocations beyond what the refactor naturally hoists | Not needed; criterion 43 forbids only additions |
| Any gameplay, tuning, visual, audio or copy change; new E2E specs | Refactor milestone |
| Multiplayer, editors, modding | kernel.md |

## 7. Open questions

Only the provisional kickoff answers remain; each needs the owner's confirmation before merge (decision 1). Work proceeds on the recommended answer.

1. **Decision 1, process:** proceed autonomously on kernel.md's defaults, owner confirms K1–K6 before merge. **Recommended: confirm.**
2. **Decision 2, K1:** the proof game is a forager racing nightfall in `src/games/forager/`. **Recommended: confirm.**
3. **Decision 3, K2:** headless only, no 2D view or dev route. **Recommended: confirm.**
4. **Decision 4, K3:** owlets fit the back slot (as amended by R-3: a bounded ordered list, two can ride) and meadow fits `DropZone` with an Ember Run rule (qualifying while smouldering, R-3). **Recommended: confirm as amended.**
5. **Decision 5, K4:** the core/game event line, read through R-4 as a type-level split of existing types (criterion 33). **Recommended: confirm as amended.**
6. **Decision 6, K5:** `FireGrid implements Hazard`; fire internals stay on `FireGrid` with a reason. **Recommended: confirm** (narrowed by decision 9).
7. **Decision 7, K6:** the system list keeps today's exact order, pinned by a test. **Recommended: confirm.**
8. **Decision 9:** `Hazard` narrowed and `settledAt` dropped, which narrows the roadmap row's "followers, owlets, refuges, meadows and fox exposure read the hazard" to "their generic hazard reads go through `Hazard`". **Recommended: confirm;** forcing them would move fire semantics into the kernel or change behaviour.
