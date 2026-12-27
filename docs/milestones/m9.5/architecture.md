# M9.5 Genre kernel: architecture

[Roadmap row](../../ROADMAP.md) | [Kernel brief](../../design/kernel.md) | [M9 architecture](../m9/architecture.md) | [tech.md](../../design/tech.md)

**Status: kickoff answered provisionally (2026-12-26).** The owner asked for autonomous progress through M9.5, so the Architect took the kernel brief's defaults for its open questions (K1–K6) and logged them in [decisions.md](decisions.md) as **provisional, owner to confirm before merge**. Branch `game/m9.5`, cut from `game/m9` (M9 isn't merged yet; this branch rebases onto `main` once it is).

**Goal.** Make the reusable core of Ember Run's loop explicit and prove it: **move and jump, gather, carry, drop or deliver, while a hazard spreads.** A `src/kernel/` folder (not a package) holds the seams; Ember Run becomes "the kernel plus fire, species, refuges and their rules"; a tiny second game, built only on the kernel, proves the seams are right. Nothing about how Ember Run plays changes.

**Yardstick (soft, from kernel.md; measured at the end):**
- `src/kernel/` ≤ ~800 lines, no module over 250.
- `World.step` reads as a system list; `world.ts` (333 lines) shrinks.
- The forager ≤ ~300 lines of game code (tests separate).
- Production growth ≤ 3% over this branch's base (`610cbe6`), the forager being most of it. The forager never enters a player build, so **both load paths (3D, 2D) are unchanged** (tree-shaken; verified with the M9 masked comparison).
- No new import cycles (3 today); knip clean.
- **Perf parity:** headless `World.step` time within ±5% (§5), no per-step allocation added.

**Pins (never re-pinned in M9.5):** GOLDEN (`src/sim/world.test.ts`), the call trace (`loop.trace` `9975fc25`), render parity, terrain parity, and the M7 value snapshot (`src/biomes/pine.parity.test.ts`). Every failure during development is an R5 row.

## 1. Kickoff check

Inputs: the M9.5 row, kernel.md, the decision log (2026-12-25 genre kernel), M7 (layering guard, value snapshot), M9 decisions, AGENTS.md, the polish roadmap (no item names M9.5) and the research instrumentation (R5 fits M9.5).

| # | Question or conflict | Provisional answer |
| --- | --- | --- |
| K1 | Name and theme of the proof game | **Forager racing nightfall** (kernel.md default): `src/games/forager/` |
| K2 | Headless, or a minimal 2D view behind a dev-only route? | **Headless only.** Proof is tests; a view adds code with no player value and a dev route to maintain. A view can come with a third game |
| K3 | Do `meadow` and `owlets` fit the generic seams? | **Owlets fit `Carry.back`** (one rider); the call and the parent's swoop stay Ember Run rules on top. **Meadow fits `DropZone`** with a game rule: a zone whose acceptance opens when the hazard has `settledAt` its span. Its fuel and smoulder rules stay Ember Run's |
| K4 | Where the core/game event line falls | **Core:** `picked`, `dropped`, `joined`, `delivered` (Ember Run's `refugeBanked` maps to it with payload), `failed` (zone), `closeCall`, `runOver`, `jump`, `land`, `dash`. **Game:** `soaked`, `spotFire`, everything fire- or species-specific. `GameEvent = CoreEvent \| FireEvent`; existing event objects keep their exact shape and `type` strings (the trace hashes them) |
| K5 | The brief's `Hazard` method names vs today's `FireGrid` | `FireGrid` keeps its names (the call trace and GOLDEN don't care, but 11 sim modules and the renderers do). `Hazard` is an **interface `FireGrid` implements**; readers that only need hazard facts take `Hazard`. Readers that need fire specifics (`KIND_BACKBURN`, cell states, trample) keep `FireGrid` and are listed as Ember Run rules, not seams |
| K6 | Order of the system list | **Exactly today's `World.step` order** (§3.3), including the RNG draws and float order. A test asserts the list's ids in order |

Notes: no Asset requests (no content). **Research requests:** R5 (pinned-test failure log) **accepted**; R1 schema for decisions, R2 ledger in `qa-report.md`, R3 record in the README continue from M9.

## 2. What exists today (at `610cbe6`)

- `World.step` (`sim/world.ts:146–252`) is about 15 hand-ordered steps: terrain ensure, fire sync, refuge sync, `moveFox`, distance and pressure, weather, fire window and step, smoke, fox exposure, embers, meadows, commit, followers, trample, owlets, refuges, escapes, director, score tally, objectives, run over.
- Eleven sim modules import `FireGrid` (`burnKind`, `director`, `embers`, `followers`, `fox`, `meadow`, `owlets`, `refugeKinds`, `refuges`, `smoke`, `trample`).
- `moveFox` (`sim/fox.ts`) is pure physics plus fire exposure (`exposeFox`) in the same file; `FoxLoad`/`foxLoad` live in `sim/species.ts`.
- `GameEvent` (`sim/types.ts`) has ~45 kinds.

## 3. Design

### 3.1 `src/kernel/` layout

| Module | Contents |
| --- | --- |
| `kernel/ground.ts` | `interface Ground { heightAt(x): number; isWater(x): boolean; ensure(x): void }` |
| `kernel/hazard.ts` | `interface Hazard { front(): number \| null; exposureAt(x, r, wind): number; intensityAt(x): number; activeAt(x): boolean; activeInRange(a, b): boolean; settledAt(x): boolean }` |
| `kernel/body.ts` | `BodyState` (today's `FoxState` movement fields), `Load { speed; jump }`, `BodyTuning` (today's `MoveTuning` shape), `moveBody(state, input, ground, tuning, load, dt, events)`: run, jump, dash, stamina, landing, wading. Moved from `sim/fox.ts`, renamed, logic byte-for-byte |
| `kernel/carry.ts` | Carry slots: `HandSlot<T>` (one item), `BackSlot<T>` (one rider), `Line<T>` (capped group, join order kept); pure helpers only (`take`, `drop`, `join`, `leave`) |
| `kernel/zone.ts` | `DropZone { x0; x1; state }` and `stepZones(zones, rule, ...)` where the game supplies `ZoneRule { accepts; resolve(zone, hazard): 'delivered' \| 'failed' \| 'pending' }` |
| `kernel/system.ts` | `System<C> { id: string; step(ctx: C, dt: number): void }`, `runSystems(list, ctx, dt)` (a plain indexed loop, no allocation) |
| `kernel/events.ts` | `CoreEvent` union (K4) and an `EventSink` (`push`) |
| `kernel/rng.ts` | Re-home `sim/rng.ts`'s generic seeded RNG (`deriveRng`); `sim/rng.ts` re-exports nothing (callers import from the kernel) |
| `kernel/index.ts` | Barrel |

The kernel **imports nothing** from `src/sim`, `src/render`, `src/config`, `src/biomes`, `src/content`, `src/games` or the UI. A layering guard (`src/kernel/layering.guard.test.ts`, M7 pattern) enforces it, and a second guard enforces that `src/games/forager/**` imports only `src/kernel` and its own files.

### 3.2 Ember Run on the kernel

- `FoxState extends BodyState` (fields unchanged); `sim/fox.ts` keeps `createFox`, `exposeFox` and the fox-specific bits; `moveFox` becomes a one-line call to `moveBody` with the fox tuning, or callers call `moveBody` directly.
- `Terrain implements Ground`; `FireGrid implements Hazard` (new methods are thin wrappers over existing ones; `settledAt` = burnt and cooled).
- `followers`, `meadow`, `refuges`, `refugeKinds`, `smoke`, `owlets` and the fox exposure take `Hazard` where they only read hazard facts; where they need fire internals they keep `FireGrid` and say why in a one-line comment. Target: at least followers, owlets (non-cell reads), refuges, meadows and fox exposure read `Hazard` (the row's list); anything that can't is a logged decision, not a workaround.
- `embers` → `HandSlot`, `owlets` riding → `BackSlot`, the follower line → `Line` where the shape fits without changing iteration order.
- `refuges` (+ `refugeCommit`, `meadow`) → `DropZone`s with Ember Run's `ZoneRule` ("banked when the fire passes").

### 3.3 The system list

`World.step` becomes: bookkeeping (`time`, `steps`), then `runSystems(this.systems, this.ctx, dt)`, then the run-over check. `this.systems` is a `readonly System<WorldCtx>[]` built once in the constructor, in today's order:

`terrain` → `fireSync` → `refugeSync` → `move` → `pressure` (distance, director pressure) → `weather` → `fire` (window, spot ceiling, step, spot events) → `smoke` (stores this step's smoke in ctx) → `exposure` → `embers` → `meadows` (computes `wildFront` once into ctx) → `commit` → `followers` → `trample` → `owlets` → `refuges` → `escapes` → `director` → `tally` → `objectives`.

`WorldCtx` is one object allocated in the constructor holding the world, the input of this step (assigned, not reallocated), and the per-step scalars (`wind`, `smoke`, `wildFront`). Values computed once per step today stay computed once, at the same point. A test pins the id list.

### 3.4 The proof game: forager

`src/games/forager/` (~300 lines): `world.ts` (a `ForagerWorld` with `step`), `ground.ts` (a seeded heightfield with ponds), `night.ts` (`Nightfall implements Hazard`: a front advancing left-to-right with speed rising over time; `exposureAt` is darkness), `berries.ts` (bushes along the run; `HandSlot` for one basket, `Line` unused), `camp.ts` (camps as `DropZone`s; rule: delivered on arrival, failed if night settles first), `autopilot.ts` (a seeded bot: run, pick, deliver, jump gaps), `index.ts`.

Tests (`src/games/forager/*.test.ts`), all headless and seeded: gathers and delivers for points; carrying slows the body (load); loses to nightfall; same seed and inputs give the same trace (a hash); the layering guard. **Never in a player build** (nothing imports it outside tests; knip is told so by its test entry).

## 4. Work packages

| WP | Scope | Exit |
| --- | --- | --- |
| WP-0 | Baseline at `610cbe6`: line counts, both load paths, headless perf harness (`scripts/m95-sim-perf.mjs`: N seeded runs × fixed steps, median ms per 1,000 steps), confirm the five pins | Numbers in README |
| WP-1 | Kernel modules: ground, hazard, body (move `moveFox`), load, rng; `Terrain`/`FireGrid` implement; layering guard | Pins unchanged |
| WP-2 | Hazard readers: switch followers, owlets, refuges, meadows, fox exposure (and any other that fits) to `Hazard` | Pins unchanged |
| WP-3 | Carry and zones: `HandSlot`/`BackSlot`/`Line`, `DropZone` + Ember Run's `ZoneRule`; events split `CoreEvent \| FireEvent` | Pins unchanged |
| WP-4 | System list (§3.3); `world.ts` shrinks | Pins unchanged; perf within ±5% |
| WP-5 | Forager + its tests + forager guard | Forager tests pass |
| WP-6 | Docs: kernel.md status, tech.md (layers, file table), ROADMAP note, README (yardstick, R3) | Docs agree with code |

After each WP: typecheck, affected Vitest plus all five pinned files, knip. The full suite and build before QA.

## 5. Tests

- **Pins:** the five, unchanged, after every commit.
- **Kernel unit tests:** `moveBody` with a stub ground (the existing fox movement tests are moved, not copied); slot and line helpers; `stepZones` with a stub rule; `runSystems` order; `CoreEvent` type coverage.
- **Guards:** kernel imports nothing game-specific; forager imports only the kernel.
- **System list:** ids in today's order; a world's per-step allocation count is unchanged (measured with a counting stub where feasible).
- **Perf parity:** `scripts/m95-sim-perf.mjs` before/after on one machine, median of alternating rounds; ±5%.
- **E2E:** none new (no player-visible change); the existing suite on CI is the regression check. `typecheck:e2e` locally.

## 6. Out of scope

An engine package or monorepo; a renderer kernel; a forager view or mode; multiplayer, editors, modding; any gameplay or tuning change.

## 7. Revisions after design review (binding; they override §§3–5 where they differ)

**R-1 Mover.** `Ground` adds `slopeAt(x)` and the water-surface queries `moveFox` uses (depth and tolerance, `terrain.ts:284–301`). `BodyTuning` is the **complete** set of constants `moveFox` reads (today's `MoveTuning` plus the movement constants it imports), injected once; both feel presets (`MOVE`, `MOVE_M2`) stay in `src/config` at their pine-parity read paths and are passed in. Movement input is a game-neutral `BodyInput` (run, jump, dash); events stay exactly today's (`lowStamina`, counters), no new jump/land/dash events. `moveFox` stays as the fox's entry point while callers migrate; kernel movement tests are separated from fox exposure tests (moved, not copied).

**R-2 Hazard (narrowed).** `Hazard` is: `front(): number | null` (the cached active-window front; `World.frontX`'s director fallback stays game-side), `exposureAt`, `intensityAt` (floored point queries), `activeAt(x)`, `activeInRange(a, b)` (inclusive bounds, today's semantics), all wrapping existing `FireGrid` methods. **`settledAt` is dropped** (no cooling predicate exists; `isSpent` and `burntAt` mean other things). Readers that only read these facts take `Hazard` (followers fully). Fire-specific rules keep `FireGrid` with a one-line reason: fox burn kind, owlet layer history, refuge approach and held checks, meadow provenance and timing, smoke's bounded scan, ember ignition, trample, the director. **This narrows the roadmap row's "followers, owlets, refuges, meadows and fox exposure read the hazard"** to "their generic hazard reads go through `Hazard`; their fire rules stay Ember Run's" (decision 9, provisional).

**R-3 Carry and zones (shape-preserving).** `BackSlot` is a **bounded ordered list of rider ids** (two owlets can ride; pickup order kept). `Line` helpers work **in place** on today's arrays, preserving id order (breadcrumb delay) and the fact that actors iterate `rabbits`, not the line. `HandSlot<T>` holds a nullable payload; a drop can fail without consuming it. `DropZone` shares only **span and outcome** (`delivered | failed | pending`); Ember Run's rule keeps commit reservations, riders bypassing capacity, arrival sheltering or resolving stragglers, failure before banking, and banking by timeout. Meadow qualifies **while smouldering**, as today. The forager's camp uses the same span/outcome contract with its own trivial rule.

**R-4 System semantics.** The `over` guard stays before bookkeeping. Per-step scalars are sampled where they are today: wind after weather; smoke after fire; the wildfire front after embers and before meadows/trample; **two** shelter lookups (pre-fire for the window, after refuges/escapes for the director). Fire then director keep the shared RNG order; owlets keep their own stream; arrival events stay synchronous; tally before objectives and run-over; the event buffer and drain swap are unchanged. **Events (K4) are type-level only:** `CoreEvent` is a union of existing event types; no new runtime events, tags or payloads (`runOver.reason: 'heat'` stays).

**R-5 RNG.** The kernel gets the RNG primitives only; Ember Run's named salts stay in `sim/rng.ts`, which imports the primitives. Audio, render and test imports migrate in the same commit.

**R-6 Proof of no change.** Beyond the five pins (unchanged), WP-0 adds a **late-game parity test** (a seeded autopilot run of several thousand steps hashing snapshots every N steps, pinned at `610cbe6` before any move). It is pinned once in WP-0 in its own commit and never re-pinned.

**R-7 Perf.** No per-tick adapters, closures or result arrays (systems are built once; ctx is reused). The perf harness times **live** ticks on representative late-game seeds, excluding post-run no-ops.

**R-8 Forager and knip.** The forager is a small route with explicit drop, delivery and darkness-loss rules, imported from its own tests (knip already roots tests; no new entry, no unused barrel; `kernel/index.ts` exists only if something imports it). Source growth and both bundle deltas are measured separately: the kernel refactor is **not** assumed byte-neutral on the player paths; the forager must add zero bytes to them.
