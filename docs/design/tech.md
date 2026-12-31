# Technical architecture

[<- Game design](../GAME_DESIGN.md) | [Roadmap](../ROADMAP.md) | [Decisions](decisions.md)

Section numbers match the original single-file design doc, so references such as `GAME_DESIGN.md §5.3` still resolve here.

## 5. Technical architecture

This document describes the runtime architecture and its invariants, not just where files live. It is the shared map for game, rendering, UI, audio and test work.

> **Milestone maintenance:** Review this document at the end of every milestone. Update the relevant section whenever architecture, ownership, runtime flow, a contract, or the test strategy changes. If the milestone deliberately changes none of these, record that this document was reviewed and no update was needed in the milestone summary.

### 5.1 System shape

Ember Run is a single-page browser game with one authoritative simulation and several presentation systems. The simulation owns game rules; the controller owns time and side effects; the UI and renderer present state but do not decide gameplay.

```mermaid
flowchart LR
  subgraph Platform["Browser and persistence — external I/O"]
    Browser["Browser events and animation frames"]
    Storage["SafeStorage / localStorage"]
  end

  subgraph Runtime["Game runtime — schedules steps and routes side effects"]
    Input["InputController"]
    Controller["GameController"]
    Feedback["Feedback and hints"]
  end

  subgraph Simulation["Simulation — owns gameplay state and rules"]
    World["World: terrain, fire, fox, followers, refuges"]
  end

  subgraph Presentation["Presentation — displays and reacts to game state"]
    UI["Solid HUD, menus and touch controls"]
    View["Three.js 2.5D"]
    Audio["Web Audio and haptics"]
  end

  Browser -->|keyboard and pointer events| Input
  Browser -->|frame clock and lifecycle events| Controller
  UI -->|GameActions| Controller
  Input -->|sampled controls| Controller
  Controller -->|fixed-step Input| World
  World -->|game events and HUD snapshots| Controller
  Controller -->|GameRenderer: live World and events| View
  Controller -->|AppState / HUD| UI
  Controller -->|events and cues| Feedback
  Feedback -->|toasts, hints and announcements via AppState| UI
  Controller -->|cues and audio scene state| Audio
  Controller <-->|settings and progress| Storage
```

The boxes define ownership; the arrows show runtime data and control flow, not imports. The simulation has no dependency on the controller, presentation, or browser APIs. The renderer reads the live `World` through its contract with the controller; Solid receives UI state instead.

| Area | Owns | Must not own |
| --- | --- | --- |
| `src/sim/` | Mutable world state, deterministic rules, seeded randomness, derived snapshots and game events | DOM, renderer objects, audio, browser storage or wall-clock timers |
| `src/game/` | Fixed-step scheduling, input sampling, run lifecycle, event routing, UI projection, persistence coordination, feedback/audio/haptics coordination, renderer lifecycle | Rendering details or duplicated game rules |
| `src/render/` | Turning the current `World` into a frame; camera, composition, visual effects and tier-specific work | Mutating the world or deciding whether a gameplay event occurred |
| `src/ui/` | Accessible DOM screens and controls, backed by `AppState` and `GameActions` | Direct access to `World`, Three.js or storage |
| `src/audio/` | Web Audio graph, voices, ambience/music scheduling and scene response | Game progression or authoritative simulation state |
| `src/config/*` (global tuning in four groups, `rules/`, `look/`, `sound/` and `ui/`, each module with a `.meta.ts`; M9.97), rule tables (`sim/species.ts`, `REFUGE_RULES`, …) and `src/copy.ts` | Shared tuning, rule data and player-facing copy | Hidden per-component copies of game rules or strings; per-biome values |
| `src/kernel/` (M9.5) | The genre kernel's seams, game-free: `Ground`, the mover (`moveBody`, `BodyState`, `BodyInput`, `BodyTuning`, `Load`), `Hazard`, carry slots, drop zones, the system list, `BaseEvent`/`EventSink` and the RNG primitives ([kernel.md](kernel.md)) | Any import outside `src/kernel/`: no game layer, config, content or package (`src/kernel/layering.guard.test.ts`) |
| `src/games/` (M9.5) | Proof games built only on the kernel; today the headless forager (`games/forager/`), exercised by its tests and by agents | Any import but `src/kernel/` and its own files; any importer outside its folder except `src/agents/`, so it never reaches a player build (`games/forager/layering.guard.test.ts`) |
| `src/agents/` (M9.95) | The versioned agent interface to both games: what an agent observes, does and is rewarded for, seeded batches, the external protocol and the built-in policies ([architecture](../milestones/m9.95/architecture.md)) | Any import but `src/kernel/`, `src/games/forager/`, `src/sim/`, `src/config/` and its own files; debug hooks; any importer in `src/`, so it never reaches a player build (`agents/layering.guard.test.ts`) |
| `src/biomes/*` | The biome registry: the schedule (which biome covers which x), the sampler and blend rules, and each biome's gameplay half (read by the sim), presentation half (read by renderers and audio) and fire table | Imports from `sim/`, `render/`, `audio/`, `game/`, `ui/` or `three`; the gameplay half never reads the presentation half |

`GameController` (`src/game/loop.ts`) is the composition root at runtime. `main.tsx` creates the Solid store, renderer factory and controller, mounts `App`, then starts the controller. The `World` instance held by the controller's `RunState` is authoritative for a run; `AppState` and renderer output are projections of it.

**Biomes (M7).** `World` holds an immutable `BiomeSchedule` (`world.biomes`, default `PINE_ONLY`) and builds a `BiomeSampler` over `BIOME_GAMEPLAY`; the 3D `fillFrame` and `GameAudio` each hold their own sampler over `BIOME_PRESENTATION`, rebuilt only when `world.biomes` changes (a new run). At a pure position the sampler returns the registry object itself, so a pine-only run reads exactly the values the pre-M7 `config.ts` held; inside a transition it mixes into one reused scratch (no allocation, no `Rng`). The sim never imports the presentation half, `src/biomes/` imports none of the layers that read it, and `src/config/` imports only `src/config/`; `src/biomes/layering.guard.test.ts` scans the source and fails on any such import. Blend rules: [M7 architecture §5](../milestones/m7/architecture.md#5-blending).

Since M6, both hub files are **composition roots**: `GameController` and `ThreeRenderer` build their owners, fix the order in which they're called, and delegate; they hold no behaviour. The "Controller" box above is the controller layer: `GameController` plus the owners it wires (`RendererHost`, `FrameClock`, `EventRouter`, `GameAudio`, `HudProjector`, `BrowserBindings`, `RunState`; §5.11.1). Owners import neither hub, and part-to-part imports are type-only and one-way.

### 5.2 Run lifecycle and ownership

The store's `screen` is the UI-level state machine: `title -> playing -> paused -> playing -> runOver`, with restart and quit returning to a new run or title. A `World` is created for a run, not for each rendered frame. Its seed and initial completed objectives are supplied by the controller. A fixed `?seed=` produces repeatable runs; without one, the browser creates a seed for the run.

The controller owns lifecycle transitions and their cross-cutting consequences. `GameController` keeps only the order of each transition; every step is one call into the owner of that consequence:

- **Play:** apply a pending renderer swap and hold Play if the view is still loading (`RendererHost.holdPlay`; the run starts once the view is up, so the sim never proceeds without a view), then reset run facts, input edges, feedback, hints, router state, audio (`GameAudio.startRun`), the renderer and the HUD, and enter `playing`.
- **Pause / resume:** clear held input and edges, freeze the HUD, pause game buses and stop haptics. Resume resyncs the `FrameClock` so paused wall time is not simulated.
- **Restart / run again:** finish any render-timer window, construct a fresh world (`RunState.fresh`) and play; settings and persisted progression are retained.
- **Run over:** persist best score/distance and completed objectives, announce the result, project run statistics (`HudProjector.runOver`), then show the run-over screen after the configured UI delay (`RunState.overDue`).
- **Quit to title:** create a fresh world and hand it to `RendererHost.toTitle`, which applies a pending renderer swap at the run boundary.

| Concern | Owner (`src/game/`) | Created / started by | Torn down by |
| --- | --- | --- | --- |
| Run world, seed, autopilot, per-run facts | `RunState` (`run.ts`) | constructor; `fresh()` per run | — |
| Fixed-step clock, rAF handle | `FrameClock` (`frameClock.ts`) | `start()` | `stop()` in `destroy()` |
| Renderer probe, loading, rebuild, failure handling, draw, disposal | `RendererHost` (`rendererHost.ts`) with `ViewLoss` (`viewLoss.ts`) | `attachStage()` | `RendererHost.destroy()` |
| Event and cue dispatch, feel, fire watch, haptics | `EventRouter` (`router.ts`) | constructor | `stopHaptics()` |
| Audio engine and settings, footsteps, scene input, stingers | `GameAudio` (`gameAudio.ts`) | `unlock()` on the first gesture | `dispose()` |
| HUD and progress projection, hint polling | `HudProjector`, `progressProjection` (`hud.ts`) | constructor | — |
| Window, document and media-query listeners; key, touch and rotate routing | `BrowserBindings` (`browserBindings.ts`) | `bind()` in `start()` | `unbind()` in `destroy()` |
| Settings load, save, flags and projection | `SettingsSession` (`settings.ts`) | constructor | — |
| Debug hook (`window.__ember`), FPS and overlay text | `installDebugHook`, `DebugOverlay` (`debugInstall.ts`) | constructor, synchronously, only with `?debug=1` | — |

The UI calls `GameActions`; it never invokes lifecycle internals or changes simulation fields. Browser blur and hidden-tab transitions auto-pause and release transient input. `destroy()` finishes the render timer, stops the clock, unbinds listeners, destroys the renderer host (renderer, loading-note and view-loss timers), disposes audio and stops haptics, in that order.

### 5.3 Simulation and frame scheduling

`World.step(input)` is the sole authoritative gameplay transition. It advances by `SIM.DT` (1/60 second), updates the simulation systems in a defined order, mutates world state, and queues typed `GameEvent`s. Since M9.5 the order is a **pinned system list**: `World.step` is the `over` guard, `time`/`steps` bookkeeping, `runSystems(WORLD_SYSTEMS, ctx, dt)` over the 20 stateless systems in `sim/worldSystems.ts` (`terrain` → `fireSync` → `refugeSync` → `move` → `pressure` → `weather` → `fire` → `smoke` → `exposure` → `embers` → `meadows` → `commit` → `followers` → `trample` → `owlets` → `refuges` → `escapes` → `director` → `tally` → `objectives`; `worldSystems.test.ts` pins the ids), then the heat run-over check. Per-step values a later system reads (wind, smoke, the wildfire front) go through the world's one `WorldCtx` (`sim/worldCtx.ts`), built in the constructor; nothing is allocated per step for the list. `World.drainEvents()` transfers those events to the controller after each step. `World.snapshot()` derives the compact facts needed by the HUD and other consumers; presentation code should not reimplement those rules.

`FrameClock` uses `requestAnimationFrame` as a scheduler, not as the simulation clock. It owns the rAF handle and its error trap, the accumulator, catch-up caps and the step loop; `GameController` constructs it with the per-step and per-frame hooks, so the order stays in the composition root:

1. Convert elapsed frame time into accumulated simulation time (only while `playing`, not rotated, and a view is ready).
2. Run zero or more fixed-size `World.step()` calls, bounded per frame to avoid a spiral of death after a long stall.
3. After each step (and the debug step tap), `onStep` runs `EventRouter.stepped` (fire watch), `RunState.afterStep` (run facts), then `EventRouter.dispatch`, which delivers each drained event to the renderer, feedback, progress, HUD and run facts, in that order.
4. Once per frame (`GameController.onFrame`): `EventRouter.updateFeel` (feel, cues, audio), the run-over check and screen delay, `HudProjector.update` (fast fields, the 20 Hz snapshot), `Feedback.update`, then `RendererHost.draw` with the accumulator remainder as interpolation alpha, then the debug overlay.

This separation keeps gameplay independent of refresh rate and makes sim-only behavior testable without graphics. In normal mode, catch-up is deliberately bounded. The debug-only `?debug=1&catchup=1` mode raises the frame catch-up budget for GitHub's slow software-WebGL E2E runner; it is test infrastructure, not a different rules engine. `__ember.advance()` is also debug-only: `FrameClock.advance` invokes the same frame body and simulation steps without rendering, advancing the debug frame clock (its skew) with simulated time. It is for test setup and is not part of player-facing controls.

**Fire tables are read once per world (M7).** Fuel physics (`FireTable`: the fuel-physics part of `FIRE` and all of the former `FIRE_BEHAVIOUR`) lives in the biome registry (`PINE_FIRE`, `src/biomes/pine/fire.ts`). `World` resolves `def(0).fire` at construction and passes it to `FireGrid` and the pure `fireBehaviour.ts` functions; nothing in `fire.ts` looks up a biome per cell or per step, and `mixGameplay` never mixes fire tables. Fairness guarantees (`ROS_CAP`, spotting limits) stay global in `config/fire.ts`. M17 replaces "once per world" with a per-column table index ([M7 architecture §5.5](../milestones/m7/architecture.md#55-fire-tables-one-per-biome-shaped-now-filled-in-m17-owner-q1)).

Determinism is defined by a seed and an ordered input sequence. Random choices use the simulation RNG derived from the run seed, not ambient randomness in render or UI code. The seeded regression suite protects representative world outcomes when rule ordering or tuning changes.

### 5.4 Commands, events and projections

The architecture uses three different flows; keep them distinct:

- **UI commands:** menu intent enters through `GameActions`; the controller validates and applies lifecycle/settings actions.
- **Player input:** `InputController` converts keyboard, pointer and touch state into an `Input` sample for the next fixed simulation step. It is not a second command bus.
- **Simulation events:** `World` emits typed facts such as a follower joining, a refuge banking or an objective completing. The controller fans each event out to the renderer, feedback, persistence and UI as appropriate. Consumers react to the same event; they do not independently infer that it happened.
- **Projections:** `World.snapshot()` and controller-owned `HudState` feed Solid components. They are read models, not additional sources of gameplay truth.

The controller may own presentation policy derived from simulation facts: `Feel` and `FireWatch` turn world state/events into story cues; `Feedback` queues toasts and polite announcements; `Hints` applies first-time/help policy. Renderer cues, audio stingers and haptics are optional consumers of those cues. With `?feel=0`, feel/audio/haptics are disabled while the core story cues remain available to communicate key game events.

### 5.5 Renderer boundary and failure policy

`GameRenderer` is the controller's only rendering contract. It receives the `World`, render mode, interpolation alpha, animation delta and frame duration; it accepts typed game events and optional feel cues; it exposes debug counters and callbacks for context loss, restore, tier change and "too slow on Low". There is one implementation (M9.975 retired the PixiJS 2D view, [decisions.md](decisions.md)):

- **Three.js (`render/three/`):** the primary 2.5D, depth-rich diorama: terrain, forests, actors, fire, smoke, lighting, post-processing and a refuge inset. Quality tiers control visual cost.
- **Shared presentation (`render/shared/`):** view-independent visual math such as framing, palette, weather and inset selection, kept apart from scene construction so it stays testable without a GPU.

`createRenderer.ts` probes for WebGL 2 (`probeWebGL2`) and loads the 3D view (`loadRenderer`) from a dynamic import with a timeout; on failure or timeout it aborts and tears down the partial renderer, then throws, so the stage never holds a half-built canvas. There are three failure states, each finite: the view can't start (no WebGL 2, a failed chunk or create, a timeout) → the blocking "can't start" screen with Try again; a context loss → auto-pause and "Redrawing…", then "View restored", or on a second loss or the restore timer a dialog with Redraw (keeps the run) and Reload; a 3D frame that throws → one quiet rebuild per session with the run held, then the generic error screen. When Auto is already on Low and still too slow, nothing changes but a one-time notice.

On the controller side, `RendererHost` (`src/game/rendererHost.ts`) is the only owner of the live renderer. It probes and calls the factory, drops stale loads by sequence number, queues Play while loading, rebuilds the view in place with the sim held (`redraw()` after a lost view, a Retry, the once-per-session rebuild after a frame throws), owns the once-per-install "too slow" notice (`onTooSlow`), the quality setting and the per-frame `draw()` (render mode, alpha, render-timer window). It hands the renderer's context-loss callbacks to `ViewLoss` (`src/game/viewLoss.ts`), which owns the lost → restored / Redraw state, its two timers and announcements.

Inside the Three.js backend, `ThreeRenderer` is a composition root over parts:
- `boot.ts` (`bootThree`): WebGL setup, canvas attach, the abortable up-front compile and the debug-only diagnostics chunk; on abort or failure it tears down the partial renderer and rejects.
- `display.ts` (`Display`): owns the `WebGLRenderer` and canvas: size and DPR, the quality tier manager and its fan-out, context-loss listeners, screen projection and draw stats. It is released last.
- `sceneGraph.ts` (`buildScene`, `disposeScene`): constructs every drawable and adds it to the scene in a fixed order, and releases them in a fixed order. **Construction and `scene.add` order are draw order** (`Object3D.id` breaks ties when transparent objects sort at equal depth), so any change to this file's order is a visual change.
- The per-frame order lives in `ThreeRenderer.render`: `display.sample → director.update → fillFrame → lighting.writeColors → inset.pick → lighting.apply → forest.updateUniforms → fx.syncFlags → scenery.update → fx.update → stage.update → lightPass.run → post.render → inset.draw → stage.sense → labels.update → display.readStats → stage.measureFox`.

A renderer must be disposable and reconstructible from the current `World` and settings. Resource ownership belongs to the renderer; `destroy()` must release its canvas, GPU resources and listeners. Rendering may interpolate or smooth presentation, but it must not change simulation outcomes.

### 5.6 UI and accessibility architecture

`src/ui/store.ts` defines the UI state contract (`AppState`, `HudState`, `GameActions`). `App` composes Solid screens and overlays around the stage. Components receive state and actions as props; they do not import the simulation or rendering libraries. The game stage is an accessible application region, while menus, HUD, title, pause and run-over screens are DOM, allowing browser focus, semantic controls and screen-reader output independently of the canvas.

Use DOM for information and interaction wherever practical: labels, settings, toast content, focus management, touch controls and the `aria-live` announcer. The renderer is responsible for visual world content and its visual overlays. `App` inerts the stage and HUD for blocking pause, run-over, rotation, error, title-settings and final renderer-recovery states; focus returns to the stage when play starts or resumes. Keyboard and touch use the same controller boundary, and reduced-motion/reduced-flash settings are passed to presentation layers.

Keep text centralized in `src/copy.ts`. Add user-facing strings there, including accessible names and announcements; do not make a visual-only string the sole carrier of an important game event.

### 5.7 Input, audio, feedback and persistence

`InputController` merges keyboard, pointer and touch input into a reusable simulation `Input`. Held controls are sampled each step; presses such as jump, dash and ember are latched edges consumed by exactly one step. Focus/blur and pause transitions clear held state so keys cannot leak into a later run. Input mode is also projected to the UI for the correct prompt and control instructions.

`AudioEngine` owns one lazily created `AudioContext`, the mixer graph, a bounded voice pool, ambience and the continuous music bed. The controller unlocks audio only in response to a user gesture, supplies scene values derived from the world, and controls pause, hidden-tab and volume behavior. `Feel`/`scene.ts` translate gameplay motion and events into sound parameters; synthesis and scheduling remain in `src/audio/`. Haptics are a separate optional output and must stop on pause/hidden state.

`SafeStorage` isolates browser storage access. Settings and progression have separate structured records with field validation: invalid fields fall back individually rather than discarding otherwise usable data. Settings persist user choices; progress persists best run values, completed objectives and seen hints. Completed objectives seed future worlds, while best-run values update only when a run ends; quitting does not manufacture a result.

### 5.8 Failure handling and resource lifecycle

Renderer loading is asynchronous and sequence-numbered: a stale load result is destroyed rather than installed after a newer choice. The controller holds the sim while no renderer is ready, queues Play during initial loading and reports errors through explicit loading/error UI. Recovery is deliberately finite: a frame throw rebuilds once per session, repeated context loss stops at a Redraw/Reload dialog, and a view that can't start shows an error screen with Try again, never a blank page (§5.5).

For every new long-lived resource (RAF loop, DOM listener, timeout, audio node, renderer context, observer), name its owner and teardown point. Runs may be restarted repeatedly without multiplying global listeners, canvases, audio contexts or GPU resources. Current owners:

| Resource | Owner | Released by | On restart | On rebuild (Redraw, Retry, render failure, load timeout) |
| --- | --- | --- | --- | --- |
| rAF handle | `FrameClock` | `stop()` (destroy, frame error) | kept | kept |
| Window, document and media-query listeners | `BrowserBindings` | `unbind()` in `destroy()` | kept, never re-added | kept |
| Loading-note timers (show, slow) | `RendererHost` | the load's `finally`; `RendererHost.destroy()` if destroyed mid-load (M6 decision 9) | — | cleared |
| Context lost / restored timers | `ViewLoss` | `acceptRedraw()`, `dispose()` | kept | cleared on Redraw |
| Render-timer window (debug) | `RendererHost.timer` | `finishTimer()` on restart, swap, failure, destroy | finished | finished |
| `AudioContext` (exactly one) and mixer graph | `GameAudio` (created on first unlock) | `GameAudio.dispose()` closes it | kept; `startRun` reuses bed and voices | kept |
| Haptics pattern | `EventRouter` | `stopHaptics()` on pause, hidden, quit, destroy | stopped | — |
| Renderer instance | `RendererHost` | `destroy()` on rebuild, stale load, render failure and controller destroy | kept | destroyed before the new one starts |
| `WebGLRenderer`, canvas, context-loss listeners | `Display` (created by `bootThree`) | `Display.dispose()`: listeners off, `gl.dispose`, `forceContextLoss`, canvas removed | kept | released (one canvas, ever) |
| Geometries, materials, textures, render targets, sensor PBOs, overlay DOM | the parts built by `buildScene` | `disposeScene()`, one ordered teardown (M6 decision 10), then `Display.dispose()` | `reset()` reuses pools; counts stable | all disposed |
| Boot abort listener | `bootThree` | its `finally` | — | removed |

Tests around renderer recovery, restart counts and these teardown points are part of this contract (§5.9).

### 5.9 Testing architecture

Tests are layered by the boundary they need to prove:

| Test layer | Proves | Typical location / execution |
| --- | --- | --- |
| Simulation unit tests | Deterministic rules, boundary conditions and seed/input outcomes without browser or renderer | `src/sim/*.test.ts`, Vitest |
| Kernel and proof-game tests (M9.5) | The kernel's seams against stubs (mover, carry, zones, system list, RNG) and the forager's seeded headless runs (gather, carry load, deliver, lose to nightfall, a pinned trace hash); two layering guards | `src/kernel/*.test.ts`, `src/games/forager/*.test.ts`, Vitest |
| Agent tests (M9.95) | The observation window against the world it's read from, repeatable batches, row key order, the protocol and each of its errors, a layering and fair-play guard. CI also compares whole batches byte for byte, in-process, over the protocol and in Python | `src/agents/*.test.ts`, `scripts/agents/*.test.ts`, Vitest; `build` job |
| Controller and pure-system tests | Fixed-step scheduling, input edges, event projection, settings/progress, feedback/audio policy | `src/game/*.test.ts`, `src/audio/*.test.ts`, Vitest |
| UI tests | Accessible names, interaction, focus and component behavior | `src/ui/*.test.tsx`, jsdom + Testing Library |
| Renderer tests | Pure rendering math, tier selection, geometry/effect rules and resource contract | `src/render/**/*.test.ts`, Vitest |
| End-to-end tests | A small number of player-visible journeys: browser layout, real keyboard/touch, renderer integration, visual output and cross-layer wiring | `e2e/*.spec.ts`, Playwright on GitHub-hosted CI only |

E2E uses fixed seeds and the debug hook to make scenarios repeatable. Use the cheapest quality tier that still proves the assertion (the helpers default to Low). Fast-forward only across intervals where no drawn-frame behavior is under test; retain real frames for camera easing, animation, rendered labels and renderer output. Move assertions that are purely deterministic sim facts to Vitest, but keep browser coverage for what the player sees and does. E2E must never run locally; use `npm run typecheck:e2e` locally and GitHub Actions for browser execution. The CI gate treats a retry-requiring test as flaky and fails the run. Read timing-dependent state in one page snapshot or poll it until it settles, never in two awaits (rule, examples and guard: [CONTRIBUTING, Tests](../../CONTRIBUTING.md#tests)).

The debug hook is a test seam, not a public game API. It is installed only with `?debug=1`. Its types live in `src/game/debugHook.ts` and its install (synchronous, from the controller constructor) in `src/game/debugInstall.ts`; keep it deterministic, narrow and read-only where possible. Prefer player-visible evidence (roles, labels, visible text, pixels) first.

**Order is behaviour in both hubs, so two parity tests pin it (M6).** Both were written before any M6 move, and their pinned hashes are never re-pinned to make a refactor pass: a changed hash means a reordered fan-out, construction or draw, which is a behaviour change to justify on its own.

| Test | Pins |
| --- | --- |
| `src/game/loop.trace.test.ts` | Every call the controller makes on a fake renderer, audio, haptics, store and storage, in order, over a seeded run with pause, hidden tab, context loss, restart, the too-slow notice and quit (re-pinned once at M9.975, decision 15) |
| `src/render/three/renderParity.test.ts` | The real `ThreeRenderer` against a recording fake `WebGLRenderer`: calls into the parts, GL calls and property writes, and a scene-graph digest (construction and `scene.add` order, transforms, uniforms, overlay DOM, `debugInfo`, `diagnostics()`) per phase, plus what `destroy` releases |

**M7 pins config and biome parity the same way:** `src/sim/terrainParity.test.ts` (per-column terrain arrays, refuges, spawns, heights and director wind for four seeds) and `src/biomes/pine.parity.test.ts` (a hash of every moved config value, labelled `old path → new path`) were written against the pre-M7 `config.ts` before it was split and are never re-pinned. `src/biomes/registry.test.ts` proves the mixers are complete and exact at t = 0, and that every presentation number is classified as a colour or a scalar; a tests-only biome (`testBiome.fixture.ts`) proves blending in the sim (`sim/biome.test.ts`) and the 3D and audio paths (`render/three/biomeLook.test.ts`).

**Leak tests prove §5.8:**
- `src/game/loop.lifecycle.test.ts`: listener count flat over 20 restarts and a quit and zero after `destroy`; one `AudioContext` and stable node count over restarts (also while hidden, and none if sound was never unlocked), closed on `destroy`; a second `destroy` is a no-op.
- `src/render/three/renderLeak.test.ts`: no new Object3D, material, geometry or texture ids across warm restarts (three's global id counters), and `destroy` releases every reachable GPU resource, the DOM and its listeners.
- `src/game/loop.renderer.test.ts`: rebuilds (Redraw, Retry, the frame-throw rebuild), stale loads and failures destroy every renderer except the current one exactly once.
- `e2e/m6-lifecycle.spec.ts` (CI): equal geometry and texture counts after 5 restarts on Low with a fixed seed; at most one audio context and a stable node count over 5 restarts.

Since M5, the hook has no renderer handle. Specs and dev scripts read renderer state only through `__ember.diagnostics(opts?)`:
- It returns a typed, plain-JSON snapshot of the last drawn frame (`kind: '3d'`, kept as a literal since M9.975): the 3D facts (tier, mode, effects, layers, actor look layers and drawn counts, sky, inset, labels).
- The contract is `src/render/diagnostics.ts`, which has no three.js import. The 3D producer, `src/render/three/diagnostics.ts`, is its own chunk: `ThreeRenderer.create` loads it only with `?debug=1` (`RendererOptions.debug`), so players never fetch it. The render timer (`src/game/renderTiming.ts`) and the frame budget overlay (`src/game/frameBudget/`, M9.8) are likewise one lazy chunk loaded with the hook. The overlay is fed by `FrameClock.probe`, which is null for players, and by the render timer's sink; only a `timeRender` window fences the GPU.
- `{ detail: true }` adds per-instance arrays (shrub x, prop z, ground surface counts). They cost O(instances), so ask for them only when a check needs them.
- **`shelter: true` (M9.98)** adds `shelters`: per rock refuge that has sheltered animals, `{ id, sheltered, drawnInShelter }`, the sim's sheltered count and how many of them the renderer drew inside the crack's mouth (drawn x in `[shelter.x0, shelter.x1)` and z at or behind the face) on the last frame. `drawnInShelter` trails `sheltered` by the crawl-in (`CRAWL_S`, sim time). Opt-in, so the default snapshot and `renderParity` keep their shape; `e2e/m998-rock-shelter.spec.ts` asserts through it.
- **`leavers: true` (M9.99)** adds `leavers`: per drawn leaver (a saved animal walking off after its refuge banks, D17) `{ id, species, refuge, phase, phaseAge, x, y, z, ground, inWater, onBurnt, fallback, soak, alpha }` on the last frame. Leavers are renderer-owned (`actors/leavers.ts`, `leaverMotion.ts`): the sim removes an escaping animal after `ESCAPE_S` as before, and the renderer keeps drawing it on its own sim-time clock until it fades, capped per tier (`EXIT_3D.CAP`) and cleared on `reset`. Opt-in, so the default snapshot keeps its shape.
- **`content` (M8)** appears only with `?asset=<id>`, so a plain snapshot is unchanged. It holds the loader's facts (`preloaded` ids, `gltfLoaded`, `errors` lines) and `placed`: the entry drawn by the debug placement (`id`, `kind` authored or procedural, `tier`, `triangles`, `bones`, each listed socket in the scene, the probed mean `rgb` of the first instance, `missingFrames`: play frames after the first install whose drawn scene reached no placed mesh, counted on the finished frame, and per instance `x`, `visible` and `sampleBoneZ`). `e2e/m8-assets.spec.ts` asserts through it.

The other renderer-facing calls are:
- `probeActors()`: the actor edge-contrast probe.
- `snapCamera()` or `advance(s, { settle: true })`: an opt-in camera snap for review shots.
- `projectToScreen(points)`: world points to CSS px.
- `timeRender({ seconds })`: times the loop's own draws behind a GPU fence (`src/game/renderTiming.ts`).

`src/game/debugHook.guard.test.ts` fails on any `.renderer` read, `three` import or cast of a hook member in `e2e/` and in the migrated scripts. It also asserts that no hook member is typed `unknown`. To add a fact, add it to the contract and the producer with a unit test showing that turning the effect off changes it; don't widen the hook.

### 5.10 Current state and planned architecture work

The boundaries above describe the shipped system. The roadmap contains intentional future changes; do not code against them as if they already exist:

- The simulation currently runs on the main thread, and both renderers receive the live `World`. M24.2 (was M10) measures performance on the finished world, desktop High first and the phone at Low ([D21](decisions.md)); M24.3 (was M11) moves simulation to a worker only if those measurements justify the change. A worker boundary would replace live-world renderer reads with snapshots.
- **Everything the game draws in 3D, and every sound, is a content entry (M8 pipeline, M9 registry).** Each entry is a JSON manifest under `content/<type>/` that names an authored `.glb` per tier or a procedural generator, validated against [the asset contract](asset-contract.md) v1.1 (`src/content/`; `npm run assets:check` in CI). The registry rule covers **the 3D renderer and audio**, which since M9.975 is everything that draws (Pixi, the retired 2D view, kept its own painters and was byte-identical through M9, [M9 decision 1](../milestones/m9/decisions.md)). What shipped in M9:
  - **Entries.** Species `fox`, `rabbit`, `deer`, `owlet`, `parent-owl`; trees `pine`, `fir`, `aspen`; props `boulder`, `log`, `stump`; scenery `shrub`, `tuft`, `trunk`; 41 sounds `sfx-<SoundId>`. All procedural, all visual ones critical. The rock refuge draws from the authored kits `refuge-rock-pile` and `refuge-rock-knoll` (M9.982, not critical; a code-built stand-in draws until one loads). The biome registry says which ids a biome draws (`biomes/pine/content.ts`); the content registry says what each id is.
  - **Handle forms.** `ContentLoader` (`render/three/content/loader.ts`) turns an entry and a tier into a `ContentModel` in one of three forms: `model` (one root, optional skeleton; the fox, the rock refuge, any authored `skinned` or `static` entry), `batch` (geometry a view instances: procedural followers) or `kit` (geometry pieces a view draws with its own materials, burn, wind and depth material: trees with their three distance LODs, props, understorey, backdrop trunks). Views take handles through `acquire`/`release` (reference counted, freed at zero) and name bones and sockets by lookup on a `ContentInstance`.
  - **Generators.** `render/three/content/generators/` maps each contract generator name to its builder, typed against `GENERATORS` in `contract.ts`. Only that folder imports a builder module, and only `audio/sounds.ts` imports the sound bank (`SOUNDS`); `generators.guard.test.ts` enforces both with no allow-list.
  - **Sounds.** `audio/sounds.ts` resolves every `audio` entry to its recipe once (`sfx-<SoundId>`, generator `sfx`); `AudioEngine` plays and renders offline only through it. Audio manifests load through `content/audioManifest.ts` and visual ones through `content/visualManifest.ts`, so neither load path carries the other's JSON ([M9 decision 44](../milestones/m9/decisions.md)). Ambience beds and music are systems, not entries.
  - **Tiers.** `ContentSlot` swaps one consumer atomically (acquire the new tier, rebuild, release the old); `ContentTiers` follows the quality tier for actors and scenery: an authored entry swaps, a procedural one records the tier.
  - **Boot order.** `prelude` (uniforms and the loader), then `stage.ready` (critical entries at the start tier), then the views attach in the pre-M9 order, then `compileAsync`, under one abort race.
  - **Debug, dev and test builds only.** `?debug=1&swap=<id>:<fixture>` draws a `content/fixtures/` entry in a gameplay view (the fox, a follower, a tree, a prop, the rock); `dist/` holds no fixture. `?debug=1&asset=<id>` places one entry. `diagnostics({ content: true })` adds per-id facts and `content.drawn` (per id: copies the renderer reached on the last frame, its tier, and `missingFrames`, play frames that drew none after drawing once while the view wanted copies; skinned followers also list each copy's drawn body x against its batch twin); it is opt-in, so the default snapshot keeps its shape ([M9 decisions 21, 51, 52](../milestones/m9/decisions.md)). Since M9.982 it also adds `content.rocks`: per placed rock refuge `{ id, formation, look, sockets }`, its formation (`pile` | `knoll`), whether it drew from the authored kit (`kit`) or the fallback (`procedural` until the swap, `stand-in` after), and the mouth sockets' world xs when it has them ([M9.982 pm-spec 26](../milestones/m9.982/pm-spec.md)).
  - **Swapping a model** is a manifest edit for `static` and `skinned` entries (the [M9 README](../milestones/m9/README.md) walks through each consumer). Not entries: the stream and meadow refuges and the generated scenery (terrain, water, ridges, sky, fire, smoke), which are systems.
  - **Still owed.** **M16 (A1–A4):** authored replacements, the bird skeleton's runtime binding with the owls (A2; owlet and parent owl stay on the procedural `batch` path until then), and deleting each procedural generator and, once A2 has replaced rabbit, deer and owlet, the `batch` path with their tests. **M16.1:** an authored path for the understorey and backdrop trunks (kits only today) with the forest-floor system. **M22–M24:** the `parts` runtime adapter, with its first crowd consumer ([M8 decision 10](../milestones/m8/decisions.md)).
- M6 split the two hubs (`game/loop.ts` 1,270 → 239 lines, `render/three/ThreeRenderer.ts` 1,162 → 198) into composition roots over single-purpose owners (§5.2, §5.5, §5.11.1). M9 deleted the last hub, `render/three/actors.ts` (850 lines), and rebuilt that layer around content ids in `render/three/actors/`, every module at most 250 lines. M9.5 made the genre loop's seams explicit in `src/kernel/` and turned `World.step` into a system list (`sim/world.ts` 333 → 218 lines); a headless forager in `src/games/` proves the seams. The kernel stays a folder: an engine package waits for a third real use ([kernel.md](kernel.md)).
- Final per-biome frame and content budgets are not yet established. M24.4 (was M12, [D21](decisions.md)) owns those budgets and blocking CI gates; until then, content milestones are held to the provisional M9.8 overlay targets on desktop High, measure changes and record concrete performance impact rather than inventing hard limits.
- **Bundle budgets are measured per load path ([M7 decision 23](../milestones/m7/decisions.md)).** Compare the gzip total of everything the load path downloads (`index` + `ThreeRenderer` + every chunk it loads; there was a 2D path until M9.975), not named chunks: Rollup re-homes shared code between chunks without the player downloading more. M24.4's gates use this method.
- There is one biome today (`PINE_ONLY`). M17 adds the second as data (§5.11) and switches the production schedule.
- There is one run mode today. Zen mode (M21, [modes.md](modes.md)) adds a `RUN_MODES` rules table that says which simulation systems step, a progress schema v2 with a lifetime record of saved animals, and an "after" scene preset in the renderer. Until then, don't add mode flags speculatively.

These are staged migration points, not reasons to add speculative abstractions early. The roadmap's exit criteria define when each boundary changes.

### 5.11 Change rules and extension points

- Add or tune gameplay rules in `src/sim/` and the owning rule/config tables. Do not copy the same rule into the controller or renderer.
- Add input meanings in `InputController`, pass the resulting `Input` into `World.step`, and test edge semantics there.
- There is one renderer (M9.975). A capability that only some tiers draw says so in settings/copy, and Low still tells the story without it.
- Add UI actions to `GameActions`; project results into the Solid store. Do not let components reach into `GameController` internals.
- Add a game event when multiple consumers need to react to a simulation fact. Keep the event typed in `src/sim/types.ts`, in `CoreEvent` if any run-gather-deliver game would emit it or `FireEvent` otherwise (M9.5; type-level only); do not make a renderer callback the only record of an event.
- Tune shared numbers in their canonical source. Keep player-facing copy centralized. Record architectural decisions in `decisions.md` and milestone-level outcomes under `docs/milestones/<id>/`.
- Keep dependency direction one-way: simulation does not import presentation; UI does not import simulation internals; renderers do not author gameplay state; the controller coordinates these boundaries.
- **Hubs are composition roots (M6).** `game/loop.ts` and `render/three/ThreeRenderer.ts` construct owners, fix the per-step, per-event, per-frame, construction and teardown orders, and delegate; they stay at about 200 lines and hold no behaviour. Add behaviour to the owner whose reason to change it is (§5.11.1), or to a new flat sibling module, never to the hub. Owners never import a hub; imports between owners are type-only and one-way. A loop-side module must not import a `render/three/*` value (it would merge the lazy Three chunk).

Where new content goes, so neither hub is the file you edit:

| Adding… | Files | Touches `loop.ts` / `ThreeRenderer.ts`? |
| --- | --- | --- |
| **A biome** | Data only, if it uses existing systems: `src/biomes/<id>/gameplay.ts` (`BiomeGameplay`: fuel loads, moisture, terrain shape, refuge mix, wildlife spacing, wind multiplier), `<id>/presentation.ts` (`BiomePresentation`: sky, light, fog, haze, ground colours, atmosphere ramps (`ATMOS`), vegetation shares, ambience) and `<id>/fire.ts` (`FireTable`), one row in `BIOME_GAMEPLAY` (`biomes/gameplay.ts`) and one in `BIOME_PRESENTATION` (`biomes/presentation.ts`), and the biome in the production schedule (`biomes/schedule.ts`). No sim or renderer edits: values mix by `t` (colours in linear light), terrain height blends two shapes, placed items pick a side ([M7 architecture §5](../milestones/m7/architecture.md#5-blending)). A new presentation field is added to the type and to `COLOURS` or `SCALARS` in `presentation.ts`. A new **system** (habitat, new scenery layers, a new drawable) is built once in its own milestone: 3D scenery in `scenery.ts`, `flora/` + `forest.ts`, `terrain/`, `ridges.ts` / `backdropRows.ts`, new drawables in `sceneGraph.ts` (a draw-order change); sound in `audio/` | No |
| **An asset** (a model for a new or existing content id) | `content/<type>/<id>.json` plus `assets/<type>/<id>/{high,medium,low}.glb`, made to [the asset contract](asset-contract.md). Run `npm run assets:check` (the same check CI's `build` runs) and look at it with `?debug=1&asset=<id>` or `scripts/asset-shots.mjs`; the PR's `asset-preview` artifact shows reviewers the same shots. A swap of an existing id is a manifest edit for `static` and `skinned` entries (try it first with `?debug=1&swap=<id>:<fixture>`); a new id also needs its consumer to draw it (a biome's `content.ts` list, or a new view). A need the contract can't express is a contract change (new version, `contract.ts`, the doc and a decision) | No |
| **A system** (a new per-step rule) | One entry in `WORLD_SYSTEMS` (`sim/worldSystems.ts`) at its named position, its rule in its own `sim/` module, its id added to the pinned list in `worldSystems.test.ts`; anything a later system reads goes on `WorldCtx`, never a per-step object | No |
| **A hazard reader** | Take `Hazard` (`kernel/hazard.ts`) for generic reads (`front`, `exposureAt`, `intensityAt`, `activeAt`, `activeInRange`); keep `FireGrid` only for a fire rule, named in a one-line comment ([M9.5 decision 9](../milestones/m9.5/decisions.md)) | No |
| **A species** | `sim/species.ts` (`SPECIES` row), `content/species/<id>.json`, its generator in `render/three/content/generators/` (and in `GENERATORS` in `contract.ts`), its motion in `render/three/species/motion.ts`, `look/params.ts`, `audio/scene` step profile. The router and HUD already read species flags | No. A species with a new motion mode (carried, swooping) adds a state to `actors/followerStates.ts` or `actors/riders.ts` |

#### 5.11.1 Current module map

| Path | Architectural role |
| --- | --- |
| `src/main.tsx` | Composition root: store, renderer factory, controller, Solid mount and hot-dispose |
| `src/game/loop.ts` | Composition root (`GameController`): builds the owners below, implements `GameActions` as delegates, orders the run lifecycle and the per-step and per-frame hooks, `start` and `destroy` |
| `src/game/run.ts` | `RunState`: the current `World`, seed, debug autopilot and per-run facts (run-over timing, hint facts) |
| `src/game/frameClock.ts` | `FrameClock`: rAF and its error trap, accumulator, catch-up caps, step loop, debug `advance` and its clock skew |
| `src/game/router.ts` | `EventRouter`: per-step `GameEvent` dispatch, feel and fire watch, cue fan-out (`STORY_CUES` survive `?feel=0`), haptics, cue counts |
| `src/game/rendererHost.ts` | `RendererHost`, `RendererFactory`: WebGL 2 probe, sequence-numbered loading, queued Play, in-place rebuilds (Redraw, Retry, frame-throw), the error screens, the too-slow notice, the quality setting, `draw()`, disposal |
| `src/game/viewLoss.ts` | `ViewLoss`: context lost → restored / Redraw state, its two timers and announcements |
| `src/game/gameAudio.ts` | `GameAudio`: `AudioEngine` lifecycle (null with `?feel=0`), sound and volume settings, footsteps, audio scene input, stingers |
| `src/game/hud.ts` | `HudProjector`, `progressProjection`: fast HUD fields, 20 Hz snapshot, hint polling, run-over and progress store projection |
| `src/game/browserBindings.ts` | `BrowserBindings`: window, document and media-query listeners and their teardown; key routing, touch detection, rotate prompt |
| `src/game/settings.ts` | Settings records, load/save, and `SettingsSession` (save with note, renderer flags, store projection) |
| `src/game/hints.ts` | Hint policy and the pure `hintContextOf()` |
| `src/game/urlOptions.ts` | `parseUrlOptions`: `?seed=`, `?debug=1`, `?feel=0`, `?catchup=1`, and with debug `?asset=`, `?count=`, `?turn=` (M8 debug placement) |
| `src/game/input.ts` | Keyboard/pointer/touch normalization and edge consumption |
| `src/game/frameBudget/` | `?debug=1` frame budget overlay (lazy): the rolling model, the provisional per-tier targets, the text view, and the entry that installs the clock probe and the render timer |
| `src/game/debugHook.ts`, `src/game/debugInstall.ts`, `src/game/renderTiming.ts` | `?debug=1` hook types (`window.__ember`), its synchronous install with the FPS/overlay text (`DebugOverlay`), and the render-timing window behind `timeRender` |
| `src/sim/world.ts` | Authoritative run state; `step` runs the system list (§5.3) |
| `src/sim/worldSystems.ts`, `src/sim/worldCtx.ts` | `WORLD_SYSTEMS`, the 20 systems in pinned order, and `createWorldCtx`; `WorldCtx`, the world's one per-step context, and `WorldState`, the interface systems read the world through |
| `src/sim/refugeZone.ts` | `REFUGE_ZONE`, Ember Run's `ZoneRule` for refuges as drop zones (banking, failure, arrival) |
| `src/sim/terrain.ts` (refuge defs) | `RefugeDef` is a union keyed by kind, `RefugeDefOf<K>` (M9.98): every kind has `id`, `x0`, `x1`; a rock adds `shelter: { x0, x1 }` (the crack's mouth, `MOUTH_W` wide, at least `MOUTH_INSET` in from each end; animals commit, shelter and take heat there) and `mass: { height, depth, seed }` (the drawn outcrop; the sim never reads it). `rulesOf(def).shelterZone(def)` gives any kind's shelter span (`[x0, x1)` for streams and meadows) |
| `src/sim/` | Rule systems: fire, terrain, fox, followers, refuges, weather, embers, scoring, and the named RNG streams (`sim/rng.ts`) over the kernel's primitives |
| `src/kernel/` | `ground.ts` (`Ground`, `wadingAt`), `body.ts` (`moveBody`), `hazard.ts` (`Hazard`), `carry.ts` (`HandSlot`, `BackSlot`, `Line`), `zone.ts` (`DropZone`, `ZoneRule`, `stepZones`), `system.ts` (`System`, `runSystems`), `events.ts` (`BaseEvent`, `EventSink`), `rng.ts` (`createRng`, `hash01`). No barrel |
| `src/games/forager/` | The headless proof game: `world.ts` (`ForagerWorld`, its systems and events), `ground.ts`, `night.ts` (`Nightfall`), `berries.ts`, `camp.ts` (`CAMP_RULE`), `autopilot.ts`, `tuning.ts`. Read by its tests and `src/agents/` only; never in a player build |
| `src/agents/` | `contract.ts` (`AgentEnv`, `Policy`, `RunRow`, `CONTRACT_VERSION`), `observation.ts` (the window), `runner.ts` (`runBatch`), `protocol.ts` (messages), `session.ts` (both ends of the protocol), and `forager/` and `ember/` with each game's `env.ts` and `policies.ts`; `ember/refugeTally.ts` counts refuge outcomes per kind (M9.98). `scripts/agents/run.mjs` bundles `index.ts` for Node; `scripts/m998-bank-rates.mjs` bundles it for the bank-rate band (seeds 1–200, autopilot; exits 1 outside decision 11's band or if a canopy cell within `CLEAR_M` of a rock burns) |
| `src/config/` | Every global tunable, declared once (M9.97, [architecture](../milestones/m9.97/architecture.md)). Imports only `src/config/`; `rules/` imports only `rules/` (and `meta.ts`). Plain mutable objects (no `Object.freeze`), read as plain property reads. `meta.ts` (`defineMeta`, `LeafPaths`) and `registry.ts` (`CONFIG_MODULES`, `listTunables`, `locate`), which only tests and the future studio import (guard). Checks: `registry.test.ts` (meta complete, ranges hold values, unique keys, editable leaves are number literals), `valuePins*.test.ts` (M9.97 value pins at the kickoff paths) `ratchet.guard.test.ts` (no new tunable-looking constant outside config and biomes) and `inline.guard.test.ts` (per-file pins on inline number literals outside config, which may only go down; procedural geometry exempt until M16) |
| `src/config/rules/` | What the sim reads, GOLDEN-guarded: `engine.ts` (`SIM`, `LAYER`, `LAYERS`), `world.ts`, `fire.ts` (incl. `WEATHER`, `SHIFT_RULES`), `fox.ts`, `animals.ts` |
| `src/config/look/` | What the renderers read: `palette.ts`, `camera.ts`, `framing.ts`, `quality.ts`, `motion.ts`, `sky.ts` (`SKY_ART`), `ground.ts` (`GROUND_ART`), `trees.ts` (`TREE_ART`), `fire.ts` (`FIRE_ART`, `FIRE_FX`); `actors/` (per species, plus `rig`, `stage`, `shared`); `three/` (the 3D renderer's tables, `<FILE>_3D`) |
| `src/config/sound/` | What the audio engine reads: `mix.ts` (`AUDIO`, `REVERB`), `music.ts` (`MUSIC`, `HARMONY`), `scene.ts` (`SOUND_SCENE`, follower foley) |
| `src/config/ui/` | What the DOM UI and feel layer read: `hud.ts` (`UI`, hint timing, loading, HUD markers, run-over), `feel.ts` (`FEEL`), `haptics.ts` (`HAPTICS`) |
| `src/biomes/` | Biome registry: `schedule.ts` (`BiomeSchedule`, `PINE_ONLY`, `blendAt`, `pickSide`, `validateSchedule`), `sampler.ts` (`BiomeSampler`), `gameplay.ts` (`BiomeGameplay`, `FireTable`, `BIOME_GAMEPLAY`, `mixGameplay`), `presentation.ts` (`BiomePresentation`, `BIOME_PRESENTATION`, `mixPresentation`, `COLOURS`/`SCALARS`); `pine/{gameplay,presentation,fire}.ts`; the tests-only `testBiome.fixture.ts` |
| `src/content/` | The content pipeline's data side, imported by the runtime and the Node validator alike (no render, sim, game or three import; guard test): `contract.ts` (contract v1.1 facts: skeletons, sockets, budgets, licences, generators, tree materials), `schema.ts` (closed manifest schema and its problem lines), `manifest.ts` (`parseManifest`), `visualManifest.ts` (globs every visual entry and GLB; fixtures in dev and test builds only), `audioManifest.ts` (globs `content/audio/` only, trusted: `assets:check` validates it), `registry.ts` (`ContentRegistry`) |
| `src/render/createRenderer.ts` | WebGL 2 probe, dynamic loading, timeout and abort |
| `src/render/types.ts` | Renderer contract (`GameRenderer`, `RendererOptions`), render modes and callbacks |
| `src/render/diagnostics.ts` | Typed, plain-JSON renderer diagnostics contract for tests and scripts (3D producer: `src/render/three/diagnostics.ts`, debug-only chunk; `debugInfo`: `src/render/three/debugInfo.ts`) |
| `src/render/shared/` | Shared presentation math and decisions |
| `src/render/three/ThreeRenderer.ts` | Composition root: owns the parts, the `GameRenderer` surface, the per-frame order, `resetRun`/`destroy` order and `diagSource` |
| `src/render/three/boot.ts` | `bootThree`: WebGL setup, canvas attach, abortable compile, debug chunk, teardown on failure |
| `src/render/three/display.ts` | `Display`: the `WebGLRenderer` and canvas, size/DPR, quality tiers and fan-out, context-loss listeners, projection, draw stats; released last |
| `src/render/three/sceneGraph.ts` | `buildScene`, `disposeScene`: every drawable, built and added in draw order, and the ordered teardown |
| `src/render/three/frame.ts` | The per-frame `Frame` contract: `createFrame`, `fillFrame` (nearness smoothing) |
| `src/render/three/scenery.ts` | `Scenery`: biome scenery (sky and anchor, ridges, forest and backdrop rows, terrain, water, props), reset and update |
| `src/render/three/lighting.ts` | `SceneLighting`: biome palette and light (hemisphere, sun, fire point lights, fog, sky colours, exposure, water and ridge light) |
| `src/render/three/director.ts` | `CameraDirector`: fox pose, follow framing, spot and focus holds, trauma, speed-line latch |
| `src/render/three/fx.ts` | `FireFx`: fire, smoke and juice passes, flags, speed lines |
| `src/render/three/actorStage.ts` | `ActorStage`: fox, rabbits, refuges and title cast around `ActorsView` (`actors/view.ts`); contrast sensor, probe, screen boxes |
| `src/render/three/actors/` | Actors by content id: `view.ts` (`ActorsView`), `fox.ts` (the fox's pose on its handle), `foxSwap.ts` (an authored fox), `foxTrail.ts`, `followers.ts` (`FollowerMotion`), `followerStates.ts`, `rockCrawl.ts` (M9.98: the crawl into a rock's crack, slots and the `shelters` diagnostics fact), `leavers.ts` and `leaverMotion.ts` (M9.99: saved animals climbing out, shaking dry and walking off over burnt ground on their own clock), `foxShake.ts` (M9.99: the fox's shake overlay, after its gait pose, visual only), `riderSpring.ts` (M9.99, P21: the riders' sprung seat), `followerDraw.ts` (a species' `batch` or skinned draw), `riders.ts` (owlets on the fox, swoops, calls), `parts.ts`, `backdrops.ts` |
| `src/render/three/reactions.ts` | `Reactions`: sim events and feel cues → rings, bursts, arcs, camera kicks, labels, near-miss |
| `src/render/three/lightPass.ts` | `LightPass`: shadow fit or tree blobs, grade and vignette, god rays, screen overlay, heat shimmer |
| `src/render/three/content/` | Content entries into the scene: `loader.ts` (`ContentLoader`: ref-counted handles per id and tier through `acquire`/`release`, cache, preload, forms a consumer accepts, error lines), `generators/` (procedural generators `(ctx, tier, params)` keyed by contract name: `fox`, `followers`, `trees`, `props`, `rock`, `scenery`; the only importers of builder modules, `generators.guard.test.ts`), `prelude.ts` (the boot's uniforms and loader), `kit.ts` (form narrowing, views' geometry over kit pieces), `slot.ts` (`ContentSlot`: atomic per-consumer tier swap), `tiers.ts` (`ContentTiers`), `types.ts` (`ContentModel`, `ContentInstance`), `gltf.ts` and `treeConform.ts` (lazy chunk: `GLTFLoader`, game axes, authored tree → kit), `adaptMaterial.ts` (PBR → the Lambert look), `bindQuadruped.ts` and `poseQuadruped.ts` (contract skeleton ← the fox's gait; a skinned follower's pose), `debugPlace.ts` (`?asset=` placement; debug chunk only) |
| `src/render/three/inset.ts` | `InsetView` and `InsetPass`: refuge picture-in-picture pick, fade, content window and draw |
| `src/render/three/overlay.ts` | `Overlay` (DOM overlay) and `WorldLabels`: inset frame, refuge markers, Firebreak and meadow labels |
| `src/render/three/` (other) | Owned scene resources: forest, flora, terrain, species, look, post, rig |
| `src/ui/App.tsx`, `src/ui/store.ts` | UI composition and state/action boundary |
| `src/audio/` | Web Audio engine, synthesis, ambience, music and scene mapping; `sounds.ts` is the one resolver from audio entries to the sound bank's recipes |
| `src/copy.ts` | Player-facing copy |
