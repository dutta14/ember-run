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
    View["Three.js 2.5D or PixiJS 2D"]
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
| `src/ui/` | Accessible DOM screens and controls, backed by `AppState` and `GameActions` | Direct access to `World`, Three.js, PixiJS or storage |
| `src/audio/` | Web Audio graph, voices, ambience/music scheduling and scene response | Game progression or authoritative simulation state |
| `src/config.ts`, rule tables and `src/copy.ts` | Shared tuning, rule data and player-facing copy | Hidden per-component copies of game rules or strings |

`GameController` is the composition root at runtime. `main.tsx` creates the Solid store, renderer factory and controller, mounts `App`, then starts the controller. The `World` instance held by the controller is authoritative for a run; `AppState` and renderer output are projections of it.

### 5.2 Run lifecycle and ownership

The store's `screen` is the UI-level state machine: `title -> playing -> paused -> playing -> runOver`, with restart and quit returning to a new run or title. A `World` is created for a run, not for each rendered frame. Its seed and initial completed objectives are supplied by the controller. A fixed `?seed=` produces repeatable runs; without one, the browser creates a seed for the run.

The controller owns lifecycle transitions and their cross-cutting consequences:

- **Play:** clear input edges and run-scoped feedback, reset the renderer to the current world, start audio, initialize HUD state, and enter `playing`. If the view is still loading, Play is queued; simulation does not proceed without a view.
- **Pause / resume:** clear held input and edges, publish a final HUD snapshot, pause game buses and stop haptics. Resume resets the frame clock so paused wall time is not simulated.
- **Restart / run again:** construct a fresh world and reset run-owned systems while retaining settings and persisted progression.
- **Run over:** persist best score/distance and completed objectives, publish run statistics, announce the result, then show the run-over screen after the configured UI delay.
- **Quit to title:** create a fresh world and apply a pending renderer swap at the run boundary.

The UI calls `GameActions`; it never invokes lifecycle internals or changes simulation fields. Browser blur and hidden-tab transitions auto-pause and release transient input. `destroy()` cancels the animation frame, removes listeners, destroys the current renderer, disposes audio and clears outstanding timers.

### 5.3 Simulation and frame scheduling

`World.step(input)` is the sole authoritative gameplay transition. It advances by `SIM.DT` (1/60 second), updates the simulation systems in a defined order, mutates world state, and queues typed `GameEvent`s. `World.drainEvents()` transfers those events to the controller after each step. `World.snapshot()` derives the compact facts needed by the HUD and other consumers; presentation code should not reimplement those rules.

The controller uses `requestAnimationFrame` as a scheduler, not as the simulation clock:

1. Convert elapsed frame time into accumulated simulation time.
2. Run zero or more fixed-size `World.step()` calls, bounded per frame to avoid a spiral of death after a long stall.
3. After each step, run controller-side per-step observers, derive fire-story beats and dispatch the step's events.
4. Update frame-level feel/audio and refresh fast HUD fields; publish the broader snapshot at the configured UI rate.
5. Render once, using the accumulator remainder as interpolation alpha.

This separation keeps gameplay independent of refresh rate and makes sim-only behavior testable without graphics. In normal mode, catch-up is deliberately bounded. The debug-only `?debug=1&catchup=1` mode raises the frame catch-up budget for GitHub's slow software-WebGL E2E runner; it is test infrastructure, not a different rules engine. `__ember.advance()` is also debug-only: it invokes the same controller frame body and simulation steps without rendering, advancing the debug frame clock with simulated time. It is for test setup and is not part of player-facing controls.

Determinism is defined by a seed and an ordered input sequence. Random choices use the simulation RNG derived from the run seed, not ambient randomness in render or UI code. The seeded regression suite protects representative world outcomes when rule ordering or tuning changes.

### 5.4 Commands, events and projections

The architecture uses three different flows; keep them distinct:

- **UI commands:** menu intent enters through `GameActions`; the controller validates and applies lifecycle/settings actions.
- **Player input:** `InputController` converts keyboard, pointer and touch state into an `Input` sample for the next fixed simulation step. It is not a second command bus.
- **Simulation events:** `World` emits typed facts such as a follower joining, a refuge banking or an objective completing. The controller fans each event out to the renderer, feedback, persistence and UI as appropriate. Consumers react to the same event; they do not independently infer that it happened.
- **Projections:** `World.snapshot()` and controller-owned `HudState` feed Solid components. They are read models, not additional sources of gameplay truth.

The controller may own presentation policy derived from simulation facts: `Feel` and `FireWatch` turn world state/events into story cues; `Feedback` queues toasts and polite announcements; `Hints` applies first-time/help policy. Renderer cues, audio stingers and haptics are optional consumers of those cues. With `?feel=0`, feel/audio/haptics are disabled while the core story cues remain available to communicate key game events.

### 5.5 Renderer boundary and fallback policy

`GameRenderer` is the controller's only rendering contract. It receives the `World`, render mode, interpolation alpha, animation delta and frame duration; it accepts typed game events and optional feel cues; it exposes renderer kind, debug counters and callbacks for context loss, restore, tier change or fallback. Both implementations read the same simulation:

- **Three.js (`render/three/`):** the primary 2.5D, depth-rich diorama: terrain, forests, actors, fire, smoke, lighting, post-processing and a refuge inset. Quality tiers control visual cost.
- **PixiJS (`render/pixi/`):** the lighter 2D fallback. It shares gameplay, camera/framing and story timing, but its flat visual treatment is intentionally not a fidelity-equivalent version of the 3D view. It exists for unsupported, failed or slow 3D devices and as an explicit view choice.
- **Shared presentation (`render/shared/`):** view-independent visual math such as framing, palette, weather and inset selection. Share algorithms where they need to agree; keep renderer-specific scene construction in each backend.

`createRenderer.ts` selects the backend from capability, explicit URL override, saved preference and session fallback state. Renderer implementations are dynamically imported. Three.js load failure or timeout aborts and tears down the partial renderer before creating Pixi, so the stage owns one live canvas. A render-time Three.js failure also attempts a 2D recovery; a second context loss pauses and offers the player the explicit continue-in-2D path. Automatic slow-device fallback is applied at a run boundary to avoid swapping the view underneath an active run.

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

Renderer loading is asynchronous and sequence-numbered: a stale load result is destroyed rather than installed after a newer choice. The controller holds the sim while no renderer is ready, queues Play during initial loading and reports errors through explicit loading/error UI. Recovery is deliberately finite: a 3D failure can fall back to 2D; repeated context loss does not retry forever. A 2D renderer failure is surfaced as an error instead of a success-shaped fallback.

For every new long-lived resource (RAF loop, DOM listener, timeout, audio node, renderer context, observer), name its owner and teardown point. Runs may be restarted repeatedly without multiplying global listeners, canvases, audio contexts or GPU resources. Tests around renderer recovery and restart counts are part of this contract.

### 5.9 Testing architecture

Tests are layered by the boundary they need to prove:

| Test layer | Proves | Typical location / execution |
| --- | --- | --- |
| Simulation unit tests | Deterministic rules, boundary conditions and seed/input outcomes without browser or renderer | `src/sim/*.test.ts`, Vitest |
| Controller and pure-system tests | Fixed-step scheduling, input edges, event projection, settings/progress, feedback/audio policy | `src/game/*.test.ts`, `src/audio/*.test.ts`, Vitest |
| UI tests | Accessible names, interaction, focus and component behavior | `src/ui/*.test.tsx`, jsdom + Testing Library |
| Renderer tests | Pure rendering math, tier selection, geometry/effect rules and resource contract | `src/render/**/*.test.ts`, Vitest |
| End-to-end tests | A small number of player-visible journeys: browser layout, real keyboard/touch, renderer integration, visual output and cross-layer wiring | `e2e/*.spec.ts`, Playwright on GitHub-hosted CI only |

E2E uses fixed seeds and the debug hook to make scenarios repeatable. Use the fastest renderer and quality tier that still prove the assertion. Fast-forward only across intervals where no drawn-frame behavior is under test; retain real frames for camera easing, animation, rendered labels and renderer output. Move assertions that are purely deterministic sim facts to Vitest, but keep browser coverage for what the player sees and does. E2E must never run locally; use `npm run typecheck:e2e` locally and GitHub Actions for browser execution. The CI gate treats a retry-requiring test as flaky and fails the run.

The debug hook is a test seam, not a public game API. It is installed only with `?debug=1`. Its types live in `src/game/debugHook.ts`; keep it deterministic, narrow and read-only where possible. Prefer player-visible evidence (roles, labels, visible text, pixels) first.

Since M5, the hook has no renderer handle. Specs and dev scripts read renderer state only through `__ember.diagnostics(opts?)`:
- It returns a typed, plain-JSON snapshot of the last drawn frame: `{ kind: '2d' }`, or the 3D facts (tier, mode, effects, layers, actor look layers and drawn counts, sky, inset, labels).
- The contract is `src/render/diagnostics.ts`, which has no three.js import. The 3D producer, `src/render/three/diagnostics.ts`, is its own chunk: `ThreeRenderer.create` loads it only with `?debug=1` (`RendererOptions.debug`), so players never fetch it. The render timer (`src/game/renderTiming.ts`) is likewise loaded with the hook.
- `{ detail: true }` adds per-instance arrays (shrub x, prop z, ground surface counts). They cost O(instances), so ask for them only when a check needs them.

The other renderer-facing calls are:
- `probeActors()`: the actor edge-contrast probe.
- `snapCamera()` or `advance(s, { settle: true })`: an opt-in camera snap for review shots.
- `projectToScreen(points)`: world points to CSS px.
- `timeRender({ seconds })`: times the loop's own draws behind a GPU fence (`src/game/renderTiming.ts`).

`src/game/debugHook.guard.test.ts` fails on any `.renderer` read, `three` import or cast of a hook member in `e2e/` and in the migrated scripts. It also asserts that no hook member is typed `unknown`. To add a fact, add it to the contract and the producer with a unit test showing that turning the effect off changes it; don't widen the hook.

### 5.10 Current state and planned architecture work

The boundaries above describe the shipped system. The roadmap contains intentional future changes; do not code against them as if they already exist:

- The simulation currently runs on the main thread, and both renderers receive the live `World`. M10 measures phone performance; M11 moves simulation to a worker only if those measurements justify the change. A worker boundary would replace live-world renderer reads with snapshots.
- The asset registry/contract is planned for M8–M9. Today, renderer modules still construct their current procedural actors and scenery directly.
- Final per-biome frame and content budgets are not yet established. M12 owns those budgets and blocking CI gates; until then, measure changes and record concrete performance impact rather than inventing hard limits.
- There is one run mode today. Zen mode (M21, [modes.md](modes.md)) adds a `RUN_MODES` rules table that says which simulation systems step, a progress schema v2 with a lifetime record of saved animals, and an "after" scene preset in both renderers. Until then, don't add mode flags speculatively.

These are staged migration points, not reasons to add speculative abstractions early. The roadmap's exit criteria define when each boundary changes.

### 5.11 Change rules and extension points

- Add or tune gameplay rules in `src/sim/` and the owning rule/config tables. Do not copy the same rule into the controller or renderer.
- Add input meanings in `InputController`, pass the resulting `Input` into `World.step`, and test edge semantics there.
- Add presentation to both backends only when the feature belongs in both. If a capability is intentionally 3D-only, expose the difference in settings/copy and keep the fallback behavior coherent.
- Add UI actions to `GameActions`; project results into the Solid store. Do not let components reach into `GameController` internals.
- Add a game event when multiple consumers need to react to a simulation fact. Keep the event typed in `src/sim/types.ts`; do not make a renderer callback the only record of an event.
- Tune shared numbers in their canonical source. Keep player-facing copy centralized. Record architectural decisions in `decisions.md` and milestone-level outcomes under `docs/milestones/<id>/`.
- Keep dependency direction one-way: simulation does not import presentation; UI does not import simulation internals; renderers do not author gameplay state; the controller coordinates these boundaries.

#### 5.11.1 Current module map

| Path | Architectural role |
| --- | --- |
| `src/main.tsx` | Composition root: store, renderer factory, controller, Solid mount and hot-dispose |
| `src/game/loop.ts` | Runtime coordinator: lifecycle, RAF/fixed-step clock, input, event dispatch, UI projection and effects |
| `src/game/input.ts` | Keyboard/pointer/touch normalization and edge consumption |
| `src/game/debugHook.ts`, `src/game/renderTiming.ts` | `?debug=1` hook types (`window.__ember`) and the render-timing window behind `timeRender` |
| `src/sim/world.ts` | Authoritative run state and deterministic step orchestration |
| `src/sim/` | Rule systems: fire, terrain, fox, followers, refuges, weather, embers, scoring and RNG |
| `src/render/createRenderer.ts` | Renderer choice, dynamic loading, timeout and fallback |
| `src/render/types.ts` | Renderer contract, render modes and callbacks |
| `src/render/diagnostics.ts` | Typed, plain-JSON renderer diagnostics contract for tests and scripts (3D producer: `src/render/three/diagnostics.ts`, debug-only chunk; `debugInfo`: `src/render/three/debugInfo.ts`) |
| `src/render/shared/` | Shared presentation math and decisions |
| `src/render/three/` | Primary Three.js 2.5D renderer and owned scene resources |
| `src/render/pixi/` | PixiJS 2D fallback renderer |
| `src/ui/App.tsx`, `src/ui/store.ts` | UI composition and state/action boundary |
| `src/audio/` | Web Audio engine, synthesis, ambience, music and scene mapping |
| `src/config.ts`, `src/copy.ts` | Tunable values and player-facing copy |
