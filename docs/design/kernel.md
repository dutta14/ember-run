# Genre kernel

[<- Game design](../GAME_DESIGN.md) | [Roadmap](../ROADMAP.md) | [Technical architecture](tech.md) | [Decisions](decisions.md)

**Status:** planned for **M9.5 — Genre kernel** (owner, 2026-12-25). This note is the brief for that milestone's Architect; the milestone's `architecture.md` refines it.

## Why

Ember Run's core loop is a genre loop: **move and jump along a run, gather things, carry them (which slows you), drop or deliver them, while a hazard spreads.** The same loop describes a Mario-style platformer (coins, flagpole, enemies), a hunter-gatherer game (berries and game, carry weight, deliver to camp, nightfall or predators), and an obstacle runner (move, jump, hazards). The code is already most of the way there; M9.5 makes the reusable part explicit and proves it, so the M17–M24 growth (biomes, species, wildlife that flees the hazard) builds on clean seams.

**What M9.5 is not:** an engine extraction. The kernel stays a folder inside this repo. A separate package waits until a third real use exists (extract on the third use, not the first): see the decision log, 2026-12-25.

## What the code looks like today

| Layer | Size | Reusable now? |
| --- | --- | --- |
| Shell: `frameClock`, `rendererHost`, `viewLoss`, `browserBindings`, `input`, `settings`, `storage`, `haptics`, `router`, `debugHook`, the audio engine, `tierManager`, `framing` | ~6,000 lines | Yes; nothing in it knows about fire |
| Movement: `moveFox` (run, jump, dash, stamina, landing, wading on a heightfield) | ~250 lines | Yes ("pure physics, no fire"); carry weight is already generic (`FoxLoad`) |
| Gather, carry, deliver: `followers`, `embers`, `refuges`, `refugeCommit`, `owlets`, `meadow` | ~900 lines | Same shape, but they call `FireGrid` directly (`exposureAt`, `intensityAt`, `isBurning`, `burningInRange`, `burntAt`, …) |
| Hazard: `fire`, `fireBehaviour`, `smoke`, `weather`, `director` | ~1,000 lines | Game-specific by design; plays the generic role of "a hazard that spreads along the run" |
| Orchestration: `World.step` | ~330 lines | A fixed list of ~15 steps written as code |
| Events: `GameEvent` | ~45 kinds | About 10 are generic (`picked`, `dropped`, `joined`, `delivered`, `closeCall`, `runOver`); the rest are wildfire-specific |
| Content registries: `BiomeSampler<T>`, schedule (M7), the content registry (M8–M9) | — | Yes; already generic over their data |

## The kernel (target shape)

`src/kernel/`: imports nothing from `src/sim`, `src/render`, `src/config` or any game's content. A layering guard test enforces it (like M7's sim/presentation guard).

| Seam | Contract (sketch) | Ember Run's implementation |
| --- | --- | --- |
| **Ground** | `heightAt(x)`, `isWater(x)`, `ensure(x)` | `Terrain` |
| **Mover** | `moveBody(state, input, ground, tuning, load, dt, events)`: run, jump, dash, stamina, landing, wading | `moveFox` (moved, renamed; `FoxState` keeps its fields) |
| **Load** | `Load { speed, jump }`, summed from what's carried | `FoxLoad` / `foxLoad` |
| **Hazard** | `front(): number \| null`, `exposureAt(x, r, wind)`, `intensityAt(x)`, `activeAt(x)`, `activeInRange(a, b)`, `settledAt(x)` (passed and cooled) | `FireGrid` implements it; followers, owlets, refuges, meadows and fox exposure read `Hazard`, not `FireGrid` |
| **Carry** | Carry slots: **hand** (one item, used on drop: the ember), **back** (one rider: the owlet), **line** (a capped group that follows: followers) | `embers`, `owlets`, `followers` |
| **DropZone** | A span `[x0, x1)` that accepts carried things and resolves to `delivered`, `failed` or pending, from a game-supplied rule | `refuges` (+ `refugeCommit`, `meadow`); "banked when the fire passes" is Ember Run's rule |
| **Systems** | `System<C> { id; step(ctx: C, dt): void }`; the world runs an ordered `readonly System[]` | `World.step`'s ~15 steps become a pinned list, in today's exact order |
| **Events** | `CoreEvent` (move, gather, carry, deliver, hazard exposure, run over) ∪ the game's own events | `GameEvent = CoreEvent \| FireEvent` |

Ember Run becomes "the kernel + fire, species, refuges and their rules". Nothing about how it plays changes.

## Proof: a second tiny game

A seams-only refactor can't prove the seams are right. M9.5 adds a deliberately small second game, built **only** on the kernel, in `src/games/forager/` (name and theme decided at kickoff):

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

## Open questions for the M9.5 kickoff

1. Name and theme of the proof game (forager racing nightfall is the default).
2. Does the proof game get a minimal 2D view behind a dev-only route, or stay headless?
3. Do `meadow` (a drop zone that appears when the hazard has passed) and `owlets` (a rider that calls) fit the generic seams, or stay Ember Run rules on top?
4. Where the `CoreEvent` / game-event line falls for borderline events (`closeCall`, `soaked`).
