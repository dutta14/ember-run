# Genre kernel

[<- Game design](../GAME_DESIGN.md) | [Roadmap](../ROADMAP.md) | [Technical architecture](tech.md) | [Decisions](decisions.md)

**Status:** **built in M9.5 — Genre kernel** (2026-12-26, branch `game/m9.5`; QA, review and the owner's confirmation of the provisional kickoff answers pending). This note was the brief for that milestone's Architect; [the milestone's architecture](../milestones/m9.5/architecture.md) refined it (its §7 revisions are binding) and [its decisions](../milestones/m9.5/decisions.md) record what changed. The tables below describe the kernel as built.

## Why

Ember Run's core loop is a genre loop: **move and jump along a run, gather things, carry them (which slows you), drop or deliver them, while a hazard spreads.** The same loop describes a Mario-style platformer (coins, flagpole, enemies), a hunter-gatherer game (berries and game, carry weight, deliver to camp, nightfall or predators), and an obstacle runner (move, jump, hazards). The code is already most of the way there; M9.5 makes the reusable part explicit and proves it, so the M17–M24 growth (biomes, species, wildlife that flees the hazard) builds on clean seams.

**What M9.5 is not:** an engine extraction. The kernel stays a folder inside this repo. A separate package waits until a third real use exists (extract on the third use, not the first): see the decision log, 2026-12-25.

## What the code looked like before M9.5

| Layer | Size | Reusable now? |
| --- | --- | --- |
| Shell: `frameClock`, `rendererHost`, `viewLoss`, `browserBindings`, `input`, `settings`, `storage`, `haptics`, `router`, `debugHook`, the audio engine, `tierManager`, `framing` | ~6,000 lines | Yes; nothing in it knows about fire |
| Movement: `moveFox` (run, jump, dash, stamina, landing, wading on a heightfield) | ~250 lines | Yes ("pure physics, no fire"); carry weight is already generic (`FoxLoad`) |
| Gather, carry, deliver: `followers`, `embers`, `refuges`, `refugeCommit`, `owlets`, `meadow` | ~900 lines | Same shape, but they call `FireGrid` directly (`exposureAt`, `intensityAt`, `isBurning`, `burningInRange`, `burntAt`, …) |
| Hazard: `fire`, `fireBehaviour`, `smoke`, `weather`, `director` | ~1,000 lines | Game-specific by design; plays the generic role of "a hazard that spreads along the run" |
| Orchestration: `World.step` | ~330 lines | A fixed list of ~15 steps written as code |
| Events: `GameEvent` | ~45 kinds | About 10 are generic (`picked`, `dropped`, `joined`, `delivered`, `closeCall`, `runOver`); the rest are wildfire-specific |
| Content registries: `BiomeSampler<T>`, schedule (M7), the content registry (M8–M9) | — | Yes; already generic over their data |

## The kernel (as built)

`src/kernel/` (431 lines, eight modules, no barrel) imports only other kernel files: nothing from `src/sim`, `src/render`, `src/config`, any game's content or any package. `src/kernel/layering.guard.test.ts` enforces it (like M7's sim/presentation guard).

| Seam | Contract | Ember Run's implementation | Changed from the brief |
| --- | --- | --- | --- |
| **Ground** (`ground.ts`) | `heightAt(x)`, `slopeAt(x)`, `isWater(col)`, `ensure(xMax)`, `waterDepth`; `wadingAt(ground, x, y, tolerance)` | `Terrain implements Ground` | Adds `slopeAt` and the water-surface query the mover reads (R-1) |
| **Mover** (`body.ts`) | `moveBody(state, input, ground, tuning, load, dt, events)`: run, jump, dash, stamina, landing, wading. `BodyInput` keeps Ember Run's `Input` field names; `BodyTuning` is every constant the mover reads, passed in | `moveFox` is one `moveBody` call with `foxBody(MOVE)`; `FoxState extends BodyState` | Events stay `lowStamina` only: no new `jump`/`land`/`dash` events |
| **Load** (`body.ts`) | `Load { speed, jump }` | `foxLoad` | — |
| **Hazard** (`hazard.ts`) | `front(): number \| null`, `exposureAt(x, r, wind)`, `intensityAt(x)`, `activeAt(x)`, `activeInRange(a, b)` (inclusive) | `FireGrid implements Hazard`; followers read only `Hazard`, refuge base exposure and the near-burning check go through it | **Narrowed:** no `settledAt` (no "passed and cooled" state exists); fire rules (burn kind, owlet layer history, refuge approach, meadow provenance, smoke scan, ignition, trample, director) keep `FireGrid` with a reason (decisions 9, 23; owner to confirm) |
| **Carry** (`carry.ts`) | `HandSlot<T> { carried }` with `take`/`drop` (a refused drop consumes nothing); `BackSlot` and `Line` as in-place ordered id lists with `join(ids, id, capacity)`/`leave` | `EmberState extends HandSlot`; owlets ride in a `BackSlot`; the follower line is a `Line` | **Back is a bounded list**, not one rider: two owlets can ride (R-3, decision 25) |
| **DropZone** (`zone.ts`) | Span `{ x0, x1 }` read as `[x0, x1)` (`inZone`), `ZoneOutcome` (`delivered`, `failed`, `pending`), the game's `ZoneRule { resolve; settle }`, `stepZones` | `RefugeDef extends DropZone`; `REFUGE_ZONE` keeps reservations, capacity, arrival and banking | The kernel holds span and outcome only; every acceptance rule is the game's (R-3) |
| **Systems** (`system.ts`) | `System<C> { id; step(ctx, dt) }`, `runSystems(list, ctx, dt)` (indexed loop) | `WORLD_SYSTEMS`: 20 systems in the pre-M9.5 order, pinned by a test; one `WorldCtx` per world | — |
| **Events** (`events.ts`) | `BaseEvent { type }` and `EventSink<E>` only; each game declares its own union | `GameEvent = CoreEvent \| FireEvent` in `sim/types.ts` | **Type-level only:** the union is split, no event, tag or payload changes (decisions 11, 28) |
| **RNG** (`rng.ts`) | `createRng`, `hash01` | `sim/rng.ts` keeps the named streams (`deriveRng`) | Salts stay with the game (R-5) |

Ember Run is "the kernel + fire, species, refuges and their rules". Nothing about how it plays changed: GOLDEN, the call trace, render, terrain and pine parity and a late-game parity test pinned before any move all pass unchanged, and headless sim cost is within 1% ([M9.5 summary](../milestones/m9.5/README.md)).

## Proof: a second tiny game

A seams-only refactor can't prove the seams are right. M9.5 adds a deliberately small second game, built **only** on the kernel, in `src/games/forager/` (forager racing nightfall, headless; decisions 2, 3). **As built** ([decision 33](../milestones/m9.5/decisions.md)): `ForagerGround implements Ground` (seeded hills, ponds, ditches), `Nightfall implements Hazard` (an edge sweeping left to right, speeding up), one basket in a `HandSlot` whose berry count sets the body's `Load`, camps as `DropZone`s under the forager's own rule (delivered on arrival with berries, failed once `activeInRange(x0, x1)`), `moveBody` with its own `BodyTuning`, six systems through `runSystems`, its own event union and a seeded autopilot. It needed **nothing from `src/sim` and no kernel change** (decision 34). 376 lines of game code, over the ~300 goal (decision 36). The brief:

- **Loop:** a forager runs, jumps, gathers berries (carry load slows it), delivers them to camp for points, while **nightfall** spreads along the run as its hazard (implementing `Hazard`, with no fire code).
- **Size:** about 300 lines of game code, plus tests.
- **Proof is tests, not a shipped mode:** deterministic headless runs (seeded, an autopilot) that gather, deliver, and lose to nightfall; a layering test that `src/games/forager` imports only `src/kernel` (and its own files). Whether it also gets a minimal 2D view behind a dev-only route is a kickoff question; it never ships in the player build.
- **Rule:** if the forager needs anything from `src/sim`, the seam is wrong; fix the kernel, don't import around it.

## Proof that Ember Run didn't change

Same method as M6 and M7: the pinned tests are written or confirmed **before** any move and never edited:

- GOLDEN (`src/sim/world.test.ts`), the call trace (`src/game/loop.trace.test.ts`), render parity, terrain parity and the config value snapshot (M7) all stay pinned.
- The system list reproduces `World.step`'s exact order, including RNG draws and float operation order.
- Perf parity ±5% (the `Hazard` and `System` indirections must not cost anything measurable); no per-step allocation.

## Goals (soft, measured at the end)

- `src/kernel/` ≤ ~800 lines, no module over 250.
- `World.step` reads as a system list; `world.ts` shrinks.
- The forager ≤ ~300 lines of game code.
- Production growth ≤ 3% (the forager is the main growth).
- No new import cycles; knip clean.

## Out of scope

- A separate engine package or monorepo (decision log, 2026-12-25).
- A renderer kernel: the 3D renderer stays Ember Run's. The shell's renderer host and interface are already generic; a shared scene kernel waits for a third game.
- Multiplayer, level editors, modding formats.

## Open questions for the M9.5 kickoff (answered)

Answered provisionally at kickoff; the owner confirms before merge ([M9.5 decisions](../milestones/m9.5/decisions.md), row 1).

1. Name and theme of the proof game: **forager racing nightfall** (decision 2).
2. 2D view or headless: **headless** (decision 3).
3. `meadow` and `owlets`: **owlets ride the back slot** (a bounded list); **meadow is a refuge drop zone** under Ember Run's rule, qualifying while smouldering (decision 4, as amended by R-3).
4. The `CoreEvent` line: `closeCall` is core, `soaked` is fire; the split is type-level only (decisions 5, 11, 28).
