# M9.5 Genre kernel: summary

**Status:** Built; QA, code review and the fix pass done ([qa-report.md](qa-report.md): 68 of 71 criteria covered, a differential replay of 1,320 runs and ~7.46M steps against `610cbe6` with 0 differences; 2,527 tests). Shipped: the owner approved the push (2026-12-26), confirming the provisional kickoff answers (decisions 1–7), the narrowed `Hazard` (decision 9) and the forager size (decision 37); E2E runs on CI in the merge PR. WP-0 to WP-6 on `game/m9.5` (not pushed). The provisional kickoff answers (decision 1) and the narrowed `Hazard` (decision 9) wait for the owner's confirmation; the forager's size miss (decision 36) is with the owner.

## Baselines (WP-0)

Measured at `610cbe6` (`git diff 610cbe6 -- src` empty at measurement) on the WP-0 machine (macOS, Node 22.21.0, `vite build` 8.4.4), with the same methods as [M9](../m9/README.md#baselines-wp-0).

### Lines

Production = `src/**/*.{ts,tsx}` excluding `*.test.*` and `*.fixture.*`.

| File or group | WP-0 | Goal |
| --- | --- | --- |
| Production `src/**` | 38,599 | ≤ +3% (≤ 39,756), split kernel / forager / rest (criterion 58) |
| Test lines (no goal) | 18,748 | — |
| `sim/world.ts` | 333 | < 333 (criterion 57) |
| `sim/fox.ts` | 300 | — |
| `sim/types.ts` | 129 | — |
| `src/kernel/**` (non-test) | 0 | ≤ ~800, no module over 250 (criterion 56) |

### Bundle per load path

`gzip -9` of every JS file each backend's load path downloads: `npm run build`, then `gzip -9 -c <chunk> | wc -c` summed. Chunks are compared with their hashed names masked.

| Load path | Chunks | WP-0 | Goal |
| --- | --- | --- | --- |
| 3D | `index` (89,852) + `ThreeRenderer` (267,599) + `weather` (4,121) | 361,572 B | measured; any growth goes to the owner (criterion 59) |
| 2D | `index` (89,852) + `Renderer` (Pixi, 112,411) + `weather` (4,121) | 206,384 B | measured; any growth goes to the owner |
| Chunk names | 16 JS chunks, the same as M9 final | — | — |

### Import cycles and knip

`npx madge --circular --extensions ts,tsx src`: **3**, unchanged since M7: `sim/terrain.ts > sim/refugeTerrain.ts`, `game/debugHook.ts > render/diagnostics.ts > render/types.ts`, `render/diagnostics.ts > render/types.ts`. `npm run knip`: clean.

### Events

`GameEvent` in `sim/types.ts` has 31 `type` strings: `closeCall`, `emberDropped`, `emberFading`, `emberOut`, `emberPicked`, `followerCarried`, `followerJoined`, `followerScattered`, `heatWarning`, `idleFled`, `lineFull`, `lowStamina`, `meadowQualified`, `noEmber`, `nothingToBurn`, `objectiveComplete`, `owletCalling`, `owletRescuedByParent`, `rabbitsEscaping`, `refugeBanked`, `refugeCloseCall`, `refugeEntered`, `refugeFailed`, `refugeFull`, `runOver`, `sheltered`, `soaked`, `spotFire`, `windSettled`, `windShift`, `windWarning`.

### Pins

The five M9 pins (GOLDEN in `sim/world.test.ts`, `game/loop.trace.test.ts` `9975fc25`, render parity, terrain parity, pine parity) pass at `610cbe6`. **L1** `game/lateGame.parity.test.ts` landed alone in `2544bd1` on untouched code: seeds 11 and 42, 6,000 live steps each, a hash every 250 steps ([decision 12](decisions.md)). A one-constant change to `FOX.JUMP_HOLD_GRAVITY` fails both seeds.

### Sim cost (criterion 44)

`node scripts/m95-sim-perf.mjs --base 610cbe6` ([decision 13](decisions.md)): median ms per 1,000 live `World.step` ticks, 4 alternating rounds, each the median of 15 replays. At WP-0 both variants are the same source, so the A/A spread shows the noise floor.

| Seed | Live steps | `610cbe6` | Working tree (A/A) |
| --- | --- | --- | --- |
| 11 | 6,000 | 10.3 | 10.3 |
| 42 | 6,000 | 10.2 | 10.1 |
| 3 | 6,000 | 10.0 | 10.0 |
| Median | | 10.2 | 10.1 (−0.1%) |

## Progress

### WP-0 (baselines, L1, harness)

- L1 pinned in its own commit; the driver lives in the test file so it can't drift.
- `scripts/m95-sim-perf.mjs` times live steps only, replaying a recorded driver run.

### WP-1 (kernel: ground, hazard, body, RNG, events)

- `src/kernel/` holds `rng.ts` (RNG primitives; the salts stay in `sim/rng.ts`, decision 14), `events.ts` (`EventSink`), `ground.ts` (`Ground`, `wadingAt`), `hazard.ts` (the five-member `Hazard`) and `body.ts` (`moveBody`, `moveFox`'s physics with renames only, decision 16).
- `Terrain implements Ground` (`waterDepth` is a prototype getter so the `Object.keys` pins don't move, decision 19); `FireGrid implements Hazard` through three thin wrappers (`front`, `activeAt`, `activeInRange`).
- `moveFox` stays the fox's entry point as one `moveBody` call (decision 17). 34 movement tests moved to `kernel/body.test.ts`, run against a stub `Ground` and test tuning; `fox.test.ts` keeps the 7 exposure tests.
- `kernel/layering.guard.test.ts`: non-test kernel files import only kernel files (decision 22).

### WP-2 (hazard readers)

- Followers read the fire only through `Hazard`; refuge base exposure and the near-burning check go through `Hazard`. Every other `FireGrid` import in `src/sim` names its fire rule in a comment (decisions 9, 23).

### WP-3 (carry, zones, events split)

- `kernel/carry.ts`: `HandSlot<T>` (`EmberState` extends it; a refused drop consumes nothing), `BackSlot` and `Line` (`number[]` over the same follower arrays, in-place `join`/`leave`). `kernel/zone.ts`: `DropZone` (`[x0, x1)`), `ZoneOutcome`, `ZoneRule`, `stepZones`; Ember Run's rule is `sim/refugeZone.ts` (decisions 24–26).
- `GameEvent = CoreEvent | FireEvent`, type-level only; `sim/types.test.ts` asserts it equals the `610cbe6` union (decision 28). `WorldCtx` lands here (decision 27).

### WP-4 (system list)

- `kernel/system.ts`: `System<C>`, `runSystems` (indexed loop). `World.step` is over guard → bookkeeping → `runSystems` → run-over check over 20 stateless systems in `sim/worldSystems.ts`, today's order and sampling points; one ctx per world (decisions 29, 30). Perf +0.8% vs WP-3 (decision 31).

### After WP-4

| Measure | WP-0 | After WP-4 |
| --- | --- | --- |
| Production `src/**` | 38,599 | 39,112 (+513, +1.3%) |
| `src/kernel/**` (non-test) | 0 | 431 (largest `body.ts`, 250) |
| `sim/world.ts` | 333 | 218 (`sim/worldSystems.ts` 220, `sim/worldCtx.ts` 61) |
| `sim/fox.ts` | 300 | 145 |
| 3D load path | 361,572 B | 362,391 B (+819 B) |
| 2D load path | 206,384 B | 207,208 B (+824 B) |
| Import cycles | 3 | 3 (the same) |
| Sim cost, median ms / 1,000 steps (`--base 610cbe6`) | 10.8 | 11.0 (+1.6%) |

All six pins (the five M9 pins and L1) pass unchanged after every commit; the R5 table is empty. Full suite: 121 files, 2,503 tests.

### WP-5 (forager)

- `src/games/forager/`: `ForagerGround implements Ground` (seeded hills, ponds, ditches), `Nightfall implements Hazard` (an edge from x = −40, 2.5 m/s rising 0.15 m/s²), berry bushes into one basket in a `HandSlot` (berries set the body's `Load`), camps as `DropZone`s under `CAMP_RULE`, `moveBody` with `FORAGER_BODY`, six systems through `runSystems`, a `ForagerEvent` union over `BaseEvent`, and a seeded `Autopilot` (decision 33).
- It needed nothing from `src/sim` and **no kernel change** (decision 34). The body constructor lives in the forager because `kernel/body.ts` is at the 250-line cap.
- Tests (headless, seeded): gathers, carrying slows, delivers for points, keeps the basket outside camps, a camp fails to the night and stays failed, loses to nightfall, and a trace hash pinned at `cf70afcf` (seed 2 differs). `games/forager/layering.guard.test.ts`: forager files import only `src/kernel` and themselves; nothing outside the folder imports `src/games` (decision 35).
- **Never in a player build:** built with and without `src/games/`, all 16 chunks are byte-identical, and `dist/` holds no `Nightfall`, `ForagerWorld` or `campLost`.

### WP-6 (docs)

- [kernel.md](../../design/kernel.md) is marked built, its seam table is the code (narrowed `Hazard`, no `settledAt`, `BackSlot` a bounded list, `DropZone` span and outcome, type-level events, the RNG split, the headless forager), and its open questions are answered.
- [tech.md](../../design/tech.md) reviewed at milestone end: §5.1 adds `src/kernel/` and `src/games/`, §5.3 describes the system list, §5.9 the kernel and forager tests, §5.10 the current state, §5.11 "a system" and "a hazard reader", §5.11.1 the kernel modules, the forager, `worldSystems`, `worldCtx` and `refugeZone`. The ROADMAP row notes the narrowing; `docs/README.md` has an M9.5 row. AGENTS.md needed no change.

## Final numbers

Same methods and machine as WP-0, measured at the WP-5 commit (`00e8875`; WP-6 changes docs only). Unit tests 2,516 in 123 files (2,503 in 121 after WP-4).

| Measure | WP-0 | Final | Goal |
| --- | --- | --- | --- |
| Production `src/**` lines | 38,599 | 39,488 (+889, **+2.30%**): kernel +431, forager +376, rest +82 | ≤ +3% (≤ 39,756) |
| Test lines (no goal) | 18,748 | 19,689 | — |
| `src/kernel/**` (non-test) | 0 | 431 in 8 modules (largest `body.ts`, 250) | ≤ ~800, each ≤ 250 |
| `src/games/forager/**` (non-test) | — | 376 in 7 modules (largest `world.ts`, 86) | ≤ ~300 (**over by 76**, decision 36) |
| `sim/world.ts` | 333 | 218 (`worldSystems.ts` 220, `worldCtx.ts` 61) | < 333 |
| `sim/fox.ts` | 300 | 145 | — |
| `sim/types.ts` | 129 | 139 (the `CoreEvent`/`FireEvent` split) | — |
| 3D load path | 361,572 B | 362,391 B (`index` 90,674 + `ThreeRenderer` 267,597 + `weather` 4,120; +819) | measured; growth to the owner |
| 2D load path | 206,384 B | 207,208 B (`index` 90,674 + `Renderer` 112,414 + `weather` 4,120; +824) | measured; growth to the owner |
| Forager on either load path | — | 0 B (all chunks byte-identical without `src/games/`) | 0 B |
| JS chunks | 16 | 16 | — |
| Import cycles | 3 | 3 (the WP-0 list; none in `src/kernel` or `src/games`) | ≤ 3 |
| knip | clean | clean | clean |
| Sim cost, median ms / 1,000 live steps (`--base 610cbe6`, 4 rounds) | 10.1 | 10.2 (**+1.0%**; seed 11 10.2 → 10.3, 42 10.1 → 10.2, 3 10.0 → 10.1) | within ±5%, overall and per seed |

The load-path growth is the kernel refactor, not the forager (criterion 55): almost all of it is `index` (+822 B), which holds the sim; `ThreeRenderer`, `Renderer` and `weather` moved by 1–3 B. Each perf run measures its own base, so the base median differs between runs (10.8 at WP-4, 10.1 here); compare within a row. All six pins pass unchanged after every commit; the R5 table is empty.

## Adding things after M9.5

- **A system.** Write the rule in its own `src/sim/` module, add one `WorldSystem` (`{ id, step(ctx, dt) }`) to `WORLD_SYSTEMS` in `sim/worldSystems.ts` at the position whose inputs it needs, and add its id to the pinned list in `worldSystems.test.ts`. A value a later system reads goes on `WorldCtx` (`sim/worldCtx.ts`), set by the system that samples it; never allocate per step. Expect GOLDEN and `loop.trace` to move only if the rule changes play, and re-pin in its own commit.
- **A hazard reader.** Take `Hazard` from `kernel/hazard.ts` and use `front`, `exposureAt`, `intensityAt`, `activeAt` or `activeInRange`, as `followers.ts` and `refugeKinds.baseExposure` do. Take `FireGrid` only for a fire rule (burn kind, layer history, ignition…) and name it in a one-line comment (decisions 9, 23).
- **A carried thing.** One item used on drop: extend `HandSlot<T>` and use `take`/`drop` (`EmberState`, the forager's basket); a refused drop keeps the item. A rider: join the `BackSlot` with `join(ids, id, capacity)` and `leave` (owlets). A following group: the `Line` (followers). Its weight is a `Load` returned to `moveBody` (`foxLoad`, the forager's `basketLoad`). Where it is delivered is a `DropZone` with the game's `ZoneRule` (`REFUGE_ZONE`, `CAMP_RULE`).

## Models used (R3)

| Item | Record |
| --- | --- |
| Dates | Kickoff 2026-12-26 (`610cbe6`); WP-0 to WP-6 built the same day |
| Owner hours | None in the build: the owner asked for autonomous progress, so the kickoff answers are provisional (decision 1); confirmation at review is not estimated here |
| Agent sessions | One orchestrated session: the Architect (GitHub Copilot CLI in Auto mode, model chosen per turn) wrote the architecture and its R-1 to R-8 revision and ran the pipeline; the PM spec and the work packages were done by Copilot general-purpose sub-agents. WP-5 and WP-6 were one engineer session |
| Models | Auto mode does not record which model served each turn, so no per-role model is claimed here |
| Review/fix loops | Architecture: one design-review revision (§7, R-1 to R-8) before the PM spec. Code: QA and code review pending |
