# Ember Run — M2 Architecture: 2.5D renderer (Three.js)

Source of truth for the vision: [`docs/GAME_DESIGN.md`](../../GAME_DESIGN.md) §4.2 (2.5D design, renderer contract, performance budget, quality tiers) and §4.3 (art direction). This doc turns it into module boundaries.

## Goal
Replace the default renderer with a stylized 2.5D Three.js scene. Same sim, same UI, same loop. Exit test (doc §6): side-by-side with 2D, a new player prefers the 3D version and can tell what happened at the refuge; 60 fps on a mid-range phone (we verify desktop fps + a 4× CPU-throttled Playwright run as a proxy).

## Hard constraints
- `src/sim/**` unchanged (behavior). Read-only accessors allowed if needed.
- `src/ui/**` unchanged except: a quality setting (Auto/High/Medium/Low) in the Settings panel, and copy for "Using the simpler 2D view on this device." notice. Strings go in `src/copy.ts`.
- 2D renderer keeps working and becomes the fallback.
- All 236 existing tests stay green.

## Renderer contract
Extract the interface the GameController uses today into `src/render/types.ts`:
```ts
export type RenderMode = 'title' | 'play' | 'paused' | 'over';
export interface RenderFlags { reducedMotion: boolean; reducedFlash: boolean }
export interface RendererDebugInfo { zoom: number; inset: number; particles: number; drawCalls?: number; tier?: QualityTier }
export type QualityTier = 'high' | 'medium' | 'low';
export interface GameRenderer {
  readonly kind: '3d' | '2d';
  readonly debugInfo: RendererDebugInfo;
  render(world: World, mode: RenderMode, alpha: number, dt: number): void;
  resetRun(world: World): void;
  onEvent(e: GameEvent, world: World): void;
  setFlags(f: RenderFlags): void;
  setTouchLayout(touch: boolean): void;
  setQuality?(q: QualityTier | 'auto'): void;
  destroy(): void;
}
```
(Match exactly whatever methods `src/game/loop.ts` calls today; add nothing the loop doesn't need.) Pixi `Renderer` implements it unchanged in behavior.

Move today's Pixi renderer files into `src/render/pixi/` (git mv), keep `src/render/shared/` (framing.ts already pure) and move pure palette/atmosphere math into shared if it has no Pixi imports.

## Renderer selection — `src/render/createRenderer.ts`
- `?renderer=2d|3d` URL option (extend `parseUrlOptions`).
- Default 3d: check WebGL2 (`canvas.getContext('webgl2')`). If unavailable or Three init throws → 2D, and set store flag so the UI shows the fallback notice once (toast).
- Runtime downgrade: the 3D renderer's tier manager drops High→Medium→Low when the rolling 2-s average frame time > 20 ms; if Low still averages > 24 ms for 5 s, it requests a fallback (callback) → controller swaps to 2D at the next run start (never mid-run).
- Lazy-load: `await import('./three/ThreeRenderer')` so Three.js is only downloaded when used (separate chunk). Same for Pixi (`./pixi/Renderer`).

## `src/render/three/` modules
```
ThreeRenderer.ts   WebGLRenderer + scene + camera + composer; implements GameRenderer; owns all views; resize; destroy (dispose every geometry/material/texture/render target, remove canvas, remove listeners)
camera.ts          Perspective cam (fov ~30°, pitch ~-8°). Uses render/shared/framing.ts → converts "zoom" to dolly distance so that the same metres are visible horizontally at the gameplay plane z=0; springs for smoothing; shake (trauma) disabled under reducedMotion
atmosphere.ts      sky gradient dome/background, hemisphere + directional sun, FogExp2 — all driven by shared atmosphere(nearness) + palette
terrain.ts         Ground ribbon mesh for the visible x-range (+ margin), rebuilt in chunks (e.g., 64 m chunks, cached, recycled): top surface at sim height, depth z∈[-3,+3], front face skirt; vertex colors: grass vs ash (from fire grid burnt state, updated per chunk when it changes); water strips with a simple animated shader (fresnel-ish tint + fire glow reflection uniform)
backdrop.ts        Deep layers: 3–4 rows of instanced distant pines + ridge meshes at z = -15, -40, -90, -200; procedural from a seeded rng; recycled as camera moves; fog does the depth
trees.ts           Gameplay-plane pines (sim trees) as ONE InstancedMesh (low-poly cone stack + trunk). Per-instance attributes: burn (0 alive → 1 burning → 2 charcoal), heat (0..1), cool timer. Custom ShaderMaterial or onBeforeCompile on MeshStandard/Lambert: albedo lerp green→charcoal, emissive inner glow while burning, glowing crack pattern cooling over ~10 s. A few foreground props (trunks/grass) at z=+2..+5 for depth
fire.ts            GPU-instanced flame cards (billboarded quads, additive, noise-scrolling flame shader, core yellow-white → orange → red tips); spawn from fire grid burning cells per layer (canopy flames tall, placed at tree crown height); ember sparks (instanced points); spot-fire arcs. Pool sizes per tier. Light pool: N PointLights (tier: 6/4/2) assigned each frame to the strongest burning clusters (cluster by 4 m bins), intensity flicker (none under reducedFlash)
smoke.ts           Large soft billboards (instanced) with noise shader, lit from below by fire glow uniform, forming the column above the front + drifting haze; density scales with nearness
actors.ts          Fox and rabbits from code-built low-poly meshes (merged geometries, flat-shaded MeshLambert/Standard): fox body, head, ears, legs (4, animated by gait phase), segmented tail (6 segments, spring-follow), ember glow in mouth when carrying; rabbits: body, head, long ears, cotton tail, hop squash/stretch; states mirror the 2D actorsView logic (following, entering water, huddling bob, cheer, scatter run-off). Reuse/port pure helpers from pixi/actorsView.ts into render/shared/ (pose/gait math) rather than duplicating
refuge.ts          Light column (additive cylinder, cool tint), danger ring (torus/flat ring on water, warms with shared refugeDanger), banked bloom + "Safe" marker (sprite/billboard), failed grey-out; edge glow hint for next refuge may stay as a DOM/HUD or a screen-space sprite
inset.ts           Picture-in-picture: second PerspectiveCamera framed on the refuge (shared inset visibility logic), rendered via renderer.setViewport/setScissor in a second pass (no post-processing in the inset); bordered by a DOM overlay or a drawn frame; label uses existing copy keys
post.ts            Postprocessing (use `postprocessing` npm lib or three/examples EffectComposer): bloom (High/Medium), heat-shimmer distortion pass localized near the front (High only), vignette. Off under Low; reducedFlash lowers bloom intensity and removes flicker
quality.ts         Tier manager: pixel ratio cap (1.5 phones / 2 desktop), particle/light budgets per tier, rolling frame-time monitor, auto-downgrade, fallback request
```

## Data flow
`render(world, mode, alpha, dt)`: read interpolated fox pose (same approach as Pixi renderer), compute framing via shared, update camera; update terrain chunks for visible range; sync tree instances from `world.terrain.trees` + fire grid state; spawn/update fire particles from the fire grid's active window; update actors from world followers/refuges; update atmosphere by nearness; render main pass (+composer) then inset pass.

## Performance rules
- No per-frame allocations in hot paths (reuse Vector3/Matrix4/Color scratch objects, typed arrays for instance attributes, `instanceMatrix.needsUpdate` only when changed).
- Budgets (doc §4.2): ≤150 draw calls, ≤6 lights, ≤1,500 particles, DPR cap 1.5 on phones; Three chunk ≤ 350 KB gzip.
- Lights: Three re-compiles shaders when light count changes → keep a fixed-size light pool per tier (set intensity 0 for unused), never add/remove lights at runtime.

## Testing
- Unit tests for new pure logic only: renderer selection (url/webgl2/fallback decisions), quality tier manager (downgrade thresholds), dolly-distance math (zoom → distance so visible width at z=0 matches), light-cluster assignment, any shared gait/pose helpers moved out of Pixi.
- Existing GameController tests updated only for the interface rename.
- Visual verification via Playwright scripts (reuse scripts/m15-shots.mjs + window.__ember autopilot) in both `?renderer=3d` and `?renderer=2d`, plus `page.emulateCPUThrottling`-style CDP throttle 4× to sanity-check tiers.
