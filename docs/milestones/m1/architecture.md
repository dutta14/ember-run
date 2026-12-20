# Ember Run — Architecture for M1 (first playable / "fun gate")

Repo: `~/GitHub/ember-run` (already scaffolded: package.json, tsconfig.json, vite.config.ts, .gitignore, src/test-setup.ts; deps installed).
Stack: TypeScript 5 (strict, noUncheckedIndexedAccess) + Vite 8 + PixiJS 8 (rendering) + Solid 1.9 (HUD/menus DOM overlay) + Vitest 5 (jsdom) + @solidjs/testing-library.

## M1 scope
Endless side-scrolling run (left → right). The fire front chases from the left.
- Procedural terrain (seeded), one biome: pine forest.
- Fox: auto-run with momentum, jump (hold = longer leap), dash (stamina), brake/walk back.
- Fire simulation along the run: three fuel layers (ground, shrub, canopy), wind, slope, crown fire, spot fires.
- Embers: pick up, carry (timed), drop to backburn. Water puts it out.
- Refuges: streams. Followers left there are only **banked** once the main front has passed the refuge without the refuge getting too hot.
- One follower type: rabbit.
- Heat meter, stamina, soak-in-water immunity.
- Score, 3 objectives for level 1 (persisted), title / pause / run-over screens.
- Keyboard, touch and pointer controls. Reduced-motion and reduced-flash settings.
OUT of M1: other biomes, other animals, day/night, weather, audio, characters, zen mode, PWA.

## Units and loop
- World units are **meters**. x grows to the right. y grows **up** (sim). Renderer converts: screenY = groundBaseline - (y - cameraY) * PX_PER_M. `PX_PER_M = 24` at a 720px-tall viewport; scale with viewport height.
- Fixed-step simulation at 60 Hz (`DT = 1/60`), accumulator loop, max 5 steps per frame. Render interpolates fox and camera x/y between previous and current state.
- All randomness through a seeded RNG passed explicitly. No `Math.random` in `src/sim`. Same seed + same input sequence → identical state (test this).

## Folder layout (module boundaries)
```
src/
  main.tsx                 # boots Solid <App/> into #app
  index.css                # global styles + CSS variables
  config.ts                # all tunable constants (single source of truth), typed `as const`
  sim/                     # PURE logic. No DOM, no Pixi. 100% unit-testable.
    rng.ts                 # mulberry32 + helpers (range, chance, pick)
    noise.ts               # seeded 1D value noise / fbm
    terrain.ts             # Terrain class: lazily generated heightfield + features
    fire.ts                # FireGrid: typed-array cellular fire sim
    fox.ts                 # fox movement/physics, heat, stamina, soak
    followers.ts           # rabbit spawn/recruit/follow/scatter
    refuges.ts             # refuge sheltering → banked / failed
    embers.ts              # carried ember + ember drift pickups
    director.ts            # fire pressure: rubber-band spot fires, escalation with distance
    scoring.ts             # score + objectives evaluation
    world.ts               # World: owns all of the above, step(input), snapshot(), events
    types.ts               # shared types (Input, GameEvent, Snapshot, etc.)
  render/                  # PixiJS only. Reads World state, never mutates it.
    Renderer.ts            # creates Application, layers, camera, resize, destroy
    palette.ts             # colors + atmosphere lerp (fire intensity → warmer/darker)
    parallax.ts            # sky gradient + 4 generated mountain/forest silhouette layers
    terrainView.ts         # ground polygon, water, trees (alive/burning/burnt silhouettes)
    fireView.ts            # pooled flame/smoke/ember particles, glow sprites, left-edge front glow
    actorsView.ts          # fox + rabbits drawn from Graphics, tail trail, ember in mouth
    textures.ts            # generated textures (radial glow, soft smoke puff) built once
  game/
    loop.ts                # fixed-step loop, pause, wires Input → World → Renderer → UI store
    input.ts               # keyboard + pointer + touch → Input state (edge-triggered presses)
    settings.ts            # reduced motion/flash, persisted in localStorage `emberrun.settings`
    progress.ts            # objectives progress + best score, persisted `emberrun.progress`
  ui/                      # Solid components (DOM overlay on top of the canvas)
    App.tsx                # screen state machine: title | playing | paused | runOver
    store.ts               # Solid store fed from world snapshots (throttled to ~20 Hz for text, meters every frame ok)
    Hud.tsx, Meter.tsx, TitleScreen.tsx, PauseMenu.tsx, RunOver.tsx, TouchControls.tsx, Objectives.tsx, Announcer.tsx (aria-live)
    *.css (component-scoped class prefixes, e.g. `.hud-`, `.title-`)
```
Rules: `sim/` imports only from `sim/` and `config.ts`. `render/` imports `sim/types` + reads World read-only. `ui/` never imports Pixi. `game/` is the only glue.

## Sim design details

### rng.ts
`createRng(seed: number): Rng` with `next(): number` in [0,1), `range(a,b)`, `int(a,b)`, `chance(p)`. mulberry32. Separate RNG streams for terrain (seed) and runtime (seed ^ 0x9e3779b9) so terrain doesn't change when fire randomness does.

### terrain.ts
- Heightfield sampled per 1 m column, generated lazily in 256-column chunks ahead of the fox, using fbm noise: gentle rolling hills (amplitude ~6 m over ~80 m wavelength + small bumps 0.6 m). Start area x∈[0,40] is flat.
- Features per column: `water: boolean`, `groundFuel`, `shrubFuel`, `canopyFuel` (0..1), `moisture` (0..1).
- Streams (refuges): first at x≈180, then every 220–380 m. Width 5–8 m, terrain dips 1.2 m, water columns have zero fuel and moisture 1. Each stream registers a `RefugeDef {id, x0, x1}`.
- Trees: Poisson-ish spacing 3–9 m; tree columns get canopyFuel 0.6–1.0 and a `Tree {x, height, trunkW}` for rendering. Trees are dense near stream banks (within 12 m of a stream, spacing 2–4 m) — this is what makes refuges dangerous without a backburn.
- Shrubs scattered (shrubFuel 0.2–0.8), grass everywhere (groundFuel 0.4–0.7).
- API: `heightAt(x)` (linear interp), `slopeAt(x)`, `column(i)`, `ensure(xMax)`, `refuges`, `trees`, `rabbitSpawns` (x positions every 120–200 m, never in water).

### fire.ts — FireGrid
- Cells indexed by (column, layer), layer 0 ground, 1 shrub, 2 canopy. Storage: growable `Float32Array` for fuel, heat, moisture; `Uint8Array` state: 0 unburned, 1 burning, 2 burnt. Grow by doubling when terrain extends.
- Step only an active window `[activeMin, activeMax]` columns (set by World: from frontX-30 to foxX+90).
- Per step, burning cell with fuel f:
  - consumes fuel `burnRate[layer] * dt`; intensity = fuel-weighted (canopy hottest). When fuel ≤ 0 → burnt.
  - emits heat to neighbors: same layer left/right with wind bias (`wind` in m/s, positive = rightwards; downwind multiplier `1 + windBias*wind`, upwind multiplier `max(0.15, 1 - windBias*wind)`), up to 3 columns away with falloff; to layer above (strong); to layer below (weak).
  - slope: uphill spread (rightward on rising terrain) ×(1 + slopeFactor*slope).
- Unburned cell with fuel > 0 ignites when accumulated heat ≥ `ignitionHeat * (1 + 2*moisture)`. Heat decays each step (so a gap of ≥ 3 empty columns stops ground spread).
- Crown fire: burning canopy cells throw spot fires: per second chance `spotRate * intensity * windFactor` to ignite the ground at x + range(15, 45) m downwind (uses runtime RNG). Spots never land in water.
- `ignite(col, layer)`, `isBurning(col)`, `intensityAt(x)` (sum of layer intensities), `exposureAt(x, radius)` (sum of intensity / (1 + d²) over columns within radius), `frontX` (rightmost burning col of the *main* front — track the rightmost burning column overall), `burningCount`.
- Water columns: fuel 0, never ignite, absorb heat.
- Ignition at run start: columns x ∈ [-20, -5] all layers burning (the front starts off-screen left).

### fox.ts
State: `x, y, vx, vy, grounded, stamina (0..1), heat (0..1), soakT, dashT, jumpHoldT, facing`.
- Auto-run: target speed `RUN = 7.5 m/s`, slope modifies (uphill −35% at max slope, downhill +30%). Holding Right = `+2 m/s` push. Holding Left: brake toward 0 then walk back to −3 m/s. Momentum: accelerate toward target with `ACCEL = 10 m/s²`.
- Jump: on press while grounded vy = 9 m/s. While held (≤0.25 s), gravity reduced to 40%. Gravity 30 m/s². Lands on `terrain.heightAt(x)`. Fox can jump over a 1-column fire and narrow streams (≤ 6 m at full speed).
- Dash: press while stamina ≥ 0.3: vx += 6 for 0.35 s, stamina −0.3. Stamina regen 0.15/s; smoke drains (regen ×0.3 when exposure high).
- Heat: `heat += exposureAt(fox.x, 6) * HEAT_GAIN * dt`, cools at `HEAT_COOL` when exposure low. Standing in a burning column adds heat fast. `soakT > 0` → no heat gain. Entering water sets soakT = 3 s (refreshed while in water). heat ≥ 1 → run over (reason `'heat'`).

### embers.ts
- Carried ember: `{lifeT}`, starts 14 s. Expires → gone (event). Entering water → extinguished (event).
- Pickup: press Ember (E) while not carrying and within 2.5 m of a burning column (any layer) **or** touching an ember drift pickup.
- Ember drifts: director spawns glowing pickups that fall slowly ahead of the front (they smolder 9 s on the ground, then go out). Never in water.
- Drop: press Ember while carrying → ignites ground layer at fox column (if fuel > 0; else "nothing to burn here" event and keep carrying). Records `backburns: {x, t}`.

### followers.ts
- Rabbits idle at `rabbitSpawns`. Fox within 3 m → recruited (event), appended to the line. Max line 6.
- Fox writes breadcrumbs (x, y, t) each step to a ring buffer (6 s). Follower i targets the breadcrumb from `(i+1) * 0.32 s` ago. Followers move with small hop animation (render-only).
- Danger: a follower in a column with intensity > threshold, or exposure > threshold, accumulates `scareT`; > 0.6 s → scatters (event `followerScattered`), runs off-screen right/up and is lost (not dead — tone is hopeful).
- If fox goes into a refuge (x within [x0,x1]) and presses nothing — all current followers **shelter** there automatically (event). Line becomes empty.

### refuges.ts
- Refuge state: `idle | sheltering | banked | failed`, `count`, `peakExposure`.
- While sheltering: each step `exposure = fire.exposureAt(center, SAFE_RADIUS=10)`. If exposure > `REFUGE_FAIL` for 1.0 s cumulative → `failed` (animals scatter, event). When `fire.frontX > x1 + SAFE_RADIUS` and nothing is burning within SAFE_RADIUS of the refuge → `banked` (event, score). `protectedByBackburn` = any backburn recorded within [x0-30, x0] — bonus.
- Tune so that: a refuge with dense trees at the bank and no backburn fails most of the time; a backburn 8–25 m left of the stream, lit ~before the front arrives, makes it succeed. Write a sim test that demonstrates both outcomes with a fixed seed.

### director.ts (fire pressure)
- `wind` starts 2.5 m/s, grows with distance (+0.5 per 500 m, cap 6). Fuel dryness (moisture multiplier) decreases with distance.
- Rubber band: if `fox.x - fire.frontX > 85` (or nothing burning near the fox for 6 s), ignite a spot fire at `fox.x - 60` on the ground and canopy (embers on the wind). Never spawn ahead of the fox in M1 except via crown spotting.
- If the main fire burns out entirely (gap), re-ignite at `lastFrontX + 20` after 3 s.
- Ember drifts: every 6–10 s spawn one pickup at `fox.x + range(10, 40)`.

### world.ts
`class World { constructor(seed: number); step(input: Input): void; snapshot(): Snapshot; events: GameEvent[] (drained by game loop); over: null | {reason, ...stats} }`.
- `Input`: `{ right, left, jumpHeld, jumpPressed, dashPressed, emberPressed }` (pressed = edge, one step).
- `GameEvent` discriminated union: `followerJoined | followerScattered | sheltered | refugeBanked | refugeFailed | emberPicked | emberDropped | emberOut | soaked | closeCall | runOver`.
- `Snapshot`: distance, score, heat, stamina, followers, saved, carryingEmber + emberLife, soaked, wind, fireGap (fox.x - frontX), nearestRefugeAhead distance, objectives progress.

### scoring.ts
- Banked rabbit: 100 × (1 + distance/1000). Backburn-protected refuge bonus: 250. Close call (heat > 0.85 then recovered < 0.5): 50. Distance: 1 point/m.
- Level 1 objectives (data in config): `save3InRun` ("Save 3 rabbits in one run"), `backburnRefuge` ("Protect a refuge with a backburn"), `reach800` ("Run 800 m"). Completed objectives persist across runs (game/progress.ts).

## Rendering design notes (Pixi 8)
- `new Application(); await app.init({ resizeTo: window, antialias: true, backgroundAlpha: 0, resolution: devicePixelRatio, autoDensity: true })`. Canvas behind the Solid overlay.
- Layers (back → front): sky gradient → 4 parallax silhouette layers (far ridges → near forest), factor 0.05/0.15/0.3/0.5 → terrain view (trees, ground, water) → followers/fox → fire particles (additive) → smoke (normal blend, soft) → foreground haze tint.
- Atmosphere: palette lerps with `fireNearness = clamp(1 - fireGap/90)` from cool dawn teal (#1d3b4a → #f2c28b horizon) to amber/red. Smoke haze increases with nearness.
- Fire looks: per burning column, pooled additive flame sprites from a generated soft radial texture, tinted yellow→orange→red, flicker, height ∝ layer (canopy flames tall). A big glow sprite at the front. Ember sparks rising. Burnt trees become charcoal silhouettes; ground darkens to ash.
- Performance budget: ≤ 600 particles alive, pooled; draw terrain Graphics only for visible columns, rebuilt each frame (cheap at this size) or cached per chunk.
- Reduced motion: no camera shake, half particles. Reduced flash: no flicker/flash, smoother glow.

## Testing
- Vitest unit tests for every sim module (determinism, fire spread rules, gap stops fire, water stops fire, wind bias, crown spotting, ember pickup/drop/expire/extinguish, follower recruit/scatter/shelter, refuge banked vs failed incl. backburn scenario, fox jump/dash/soak/heat, director rubber band, scoring/objectives).
- Solid component tests for HUD + screens (render text from store, buttons call handlers, aria attributes).
- No tests for Pixi rendering (smoke check via build + a manual/browser run).

## Deploy
`base: './'` so it works on GitHub Pages under any path. README documents controls, how to run, architecture map.
