# M9.96: architecture

[← M9.96](README.md) · The module maps for the 2D renderer split, the parity test that proves nothing drawn changes, and the rules the split keeps. The 3D renderer's split (M6 for `ThreeRenderer.ts`, M9 for `actors/`) is the model throughout.

## 1. Where it starts

| File | Lines | What it holds today |
| --- | --- | --- |
| `pixi/actorsView.ts` | 1,060 | One `ActorsView` class: the fox (tail spring, trail, body, flip), followers (`drawRabbits` alone is about 185 lines, plus slots, pose and call arcs), ember drifts, refuge markers and their five icons, effects (dust, rings, flashes) |
| `pixi/fireView.ts` | 697 | One `FireView` class: the particle pool and kinds, emitters (flame, spark, wall, smoke, smoulder), spot-fire arcs and landing flashes, particle stepping, 64 glow slots, the smoke plume, the fire-front line |
| `pixi/Renderer.ts` | 486 | Construction and stage order, event reactions (`onEvent`, `cue`), the fox's title and leaving poses, framing springs and holds, nearness and atmosphere, the playfield draw order, screen haze and the near-miss vignette, heat shimmer, debug |
| `pixi/inset.ts` | — | Builds its own `FireView` and `ActorsView` for the refuge inset |

Callers outside these files: `Renderer.ts` and `inset.ts` only. Nothing in `src/sim/`, `src/game/` or `src/render/three/` imports the 2D views.

## 2. The parity test

Written and committed **first**, against the untouched code (decision 2). File: `src/render/pixi/renderParity.test.ts`.

- **Scenes:** fixed seeds and frame times covering the title screen, calm running, the fire front close behind, spot fires in flight, a stream refuge sheltering then banked, a rock refuge, the refuge inset showing, reduced motion and reduced flash on, at every quality tier the 2D renderer distinguishes. The engineer picks seeds that reach each scene and records them in the test.
- **What it pins:** after each `render()`, a walk of the whole Pixi display tree (`app.stage`, the inset's tree), hashing per node: type, order, visibility and renderability, transform, alpha, tint, blend mode, texture identity and frame, filters and their uniforms; for every `Graphics`, its recorded drawing instructions (shapes, fills, strokes, with their numbers). Plus the order and arguments of the calls `Renderer` makes into its parts, as the 3D parity test does.
- **No GPU:** the test runs in the unit suite (jsdom). `app.render()` is the only thing that needs WebGL, and the test supplies an `Application` stand-in whose `render()` does nothing and whose `stage` and `screen` are real. **Feasibility is the first step:** if textures (`createTextures`, canvas-built) or filters can't be built under jsdom, the engineer stubs only what produces pixels and pins the inputs to it, and records the choice as a decision before anything moves.
- **It must be able to fail:** QA changes one drawn value (a tint, an alpha, a vertex) in the untouched code and shows the test fails; the change is reverted.
- **Pinned once:** after the parity commit, the hashes never change in this milestone. A change is a defect (R5 table), not a re-pin.

## 3. Module maps

Each split mirrors its 3D counterpart. These are the maps as shipped; decisions 8, 9 and 11 say where they differ from the plan.

### `pixi/fire/` (from `fireView.ts`)

```
fire/
  view.ts       FireView: the hub. Owns the layers (glow, flame, wall, plume, smoke, front glow),
                the clock and the parts; update() orders them; reset(); particleCount
  particles.ts  particle kinds, Particle, Pool (spawn, kill, clear), stepping (motion, fade, colour)
  emitters.ts   flame, spark, wall, smoke and smoulder spawners; emit-rate accumulation (SpawnRates)
  crownFlares.ts  trees whose crown just caught, read by the emitters and the glows
  intensity.ts  how strongly a cell shows, shared by the emitters and the glows
  arcs.ts       spot-fire arcs (spotArc, stepping) and landing flashes
  glows.ts      the 64 glow slots under burning cells
  plume.ts      the smoke plume and its colours
  front.ts      the fire-front line
```

### `pixi/actors/` (from `actorsView.ts`; mirrors `three/actors/`)

```
actors/
  view.ts           ActorsView: the hub. Owns the layer order and the clock; beginFrame, reset;
                    forwards draw calls to the parts
  fox.ts            the fox: gait, dash afterimages, droplets, the ember at its snout
  foxShape.ts       its silhouette, and turning to face the way it runs
  foxTail.ts        the tail's spring and drawing
  foxTrail.ts       the dash trail
  followers.ts      drawRabbits: slots, hops, per-state drawing (sheltered, banked, escaping)
  riders.ts         owlets carried and fetched, call arcs
  refugeMarkers.ts  drawRefuges: beacon, sparkles, danger ring, badge, edge glow
  refugeIcons.ts    the badge's five icons
  drifts.ts         ember drifts
  fx.ts             dust, rings, ember flash, refuge banked and failed effects
```

`speciesDraw.ts` (the species painters) is already its own module and stays as it is.

### `pixi/Renderer.ts` (a composition root, like `ThreeRenderer.ts`)

```
pixi/
  Renderer.ts     create(), construction through sceneGraph, setFlags, setTouchLayout,
                  resetRun, render() → frame, debug and diagnostics, destroy
  sceneGraph.ts   builds the views and layers and adds them to the stage in the pinned order
  playViews.ts    the terrain, fire and actors views, built the same way for the main scene and the inset
  frame.ts        the ordered frame: pose → camera → atmosphere → playfield → actors → screen → inset;
                  ViewState, what the frame and the reactions share
  reactions.ts    onEvent and cue: game events and feel cues into views, framing holds and the vignette pulse
  foxPose.ts      FoxPose; the sim's fox interpolated, the title pose, the leaving arc at game over
  framing.ts      zoom, anchor and wide springs, spot and focus holds, shake triggers (heat, dash)
  atmosphereStage.ts  nearness smoothing, the biome sampler, sky repaint, parallax, back haze
  screenFx.ts     front haze, the vignette and near-miss pulse, heat shimmer
```

## 4. Rules the split keeps

- **Hubs construct, order and delegate; they hold no behaviour** ([AGENTS.md](../../../AGENTS.md#game-engineer), now naming `pixi/Renderer.ts`). Targets: `Renderer.ts`, `actors/view.ts` and `fire/view.ts` each about 200 lines or less.
- **Dependency direction:** a hub imports its parts; parts import config, `../shared/`, `sim` types and each other only through types passed in. No part imports a hub. Nothing outside `src/render/pixi/` imports the new modules except through `Renderer`.
- **Same arithmetic, same order.** Code moves; it isn't rewritten. Per-frame scratch objects stay preallocated (no new allocation in `render()`).
- **No tuning values move** (decision 3), and no constants are renamed beyond what a move needs. M9.97 owns that.
- **Each step its own commit,** with the parity test, GOLDEN, the full unit suite, typecheck and knip green: parity, then `fire/`, then `actors/`, then `Renderer.ts`.
- **No dead code:** whatever a move leaves unused is deleted (knip enforces it).

## 5. Checks

| Check | How |
| --- | --- |
| Nothing drawn changes | The parity test (§2), unchanged from its first commit |
| Game results unchanged | GOLDEN in `world.test.ts` |
| The game still runs in 2D | All unit tests; E2E in CI (the 2D specs run there) |
| Hub sizes | Line counts before and after, in the README |
| Bundles | `gzip -9` per load path before and after; the 2D growth is module overhead only (decision 4) |
