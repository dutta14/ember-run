# Ember Run

Ember Run is a calm, side-scrolling browser runner. You're a fox racing ahead of a wildfire, gathering rabbits along the way and leading them to the safety of a stream. Carry embers to burn firebreaks behind each refuge so they're still there when the fire passes.

The game design lives in [docs/GAME_DESIGN.md](docs/GAME_DESIGN.md) (a short overview that links to the topic files in [docs/design/](docs/design/)), and the phase-grouped milestone roadmap in [docs/ROADMAP.md](docs/ROADMAP.md). Every milestone's architecture, PM, design, copy and QA specs are kept in [docs/milestones/](docs/milestones/), with a running architecture log in [docs/README.md](docs/README.md).

**Public development, not a game release.** You can run the game locally. The hosted version is planned for M30 — Ship the playable game.

## Controls

| Action | Keyboard | Touch |
| --- | --- | --- |
| Push ahead | → or D | — (the fox runs on its own) |
| Brake / walk back | ← or A | Hold **Brake** |
| Jump (hold to leap) | Space, ↑ or W | Tap anywhere (hold to leap) |
| Dash (uses stamina) | Shift | **Dash** |
| Drop a carried ember (pickup is automatic) | E | **Drop** |
| Pause | Esc or P | ‖ (top right) |

The game pauses automatically when the tab is hidden. Reduced motion and reduced flashing are in **Settings** (title screen or pause menu). They're saved per browser, and reduced motion follows your OS setting until you change it.

## Running

```bash
npm ci             # Node.js 22.12+
npm run hooks:install # enable the tracked pre-commit and pre-push checks
npm run dev        # http://localhost:5173
npm run typecheck
npm run test:run   # Vitest (sim, game glue, Solid components)
npm run build      # typecheck + production build to dist/
npm run preview    # serve dist/ on http://localhost:4173
```

`pre-commit` checks staged whitespace. `pre-push` type-checks the app, scripts and E2E specs and runs unit tests without starting a browser. GitHub-hosted Actions runs the unit suite, build and Playwright E2E; to rerun CI on demand, use `gh workflow run ci.yml`.

URL parameters:

- `?seed=12345` fixes the world seed, so every run is the same level.
- `?debug=1` shows an overlay with fps, fox, front, wind, refuge state, camera zoom, the inset refuge and the fire particle count. It also installs `window.__ember`, a debug-only hook:
  - `world`: the live world.
  - `autopilot({ refuge, backburnOffset, mode: 'runOn' | 'stay', holdS })`: a deterministic scripted run, or `autopilot(null)` to hand back control.
  - `phase`: the autopilot's current phase.
  - `info()`: `{ zoom, inset, particles, fps }`.

  The hook never exists without `?debug=1`.

### Renderer

`?renderer=3d` (the default) or `?renderer=2d` forces a renderer for testing. A view chosen in Settings → View outranks the URL. `node scripts/m2-shots.mjs` captures the 3D and 2D story beats, and `node scripts/m2-qa.mjs` runs the M2 browser checks: fallback, one canvas at a time, no Three download on the 2D path, restarts and quality tiers.

### Visual smoke test

```bash
npm run build && npx vite preview --port 4173 &
npx playwright install chromium   # first time only
npm run smoke -- smoke-screens    # screenshots + console errors
```

`node scripts/m15-shots.mjs <outDir> http://localhost:4317/` uses the autopilot (seed 1) to capture each story beat at 1280×720 and 844×390: calm running, the fire close behind, rabbits hopping in and huddling, the refuge inset while the fire arrives, and the banked and failed payoffs. It also prints console errors and fps.

On macOS the smoke script uses hardware GL (`--use-angle=metal`). Set `SMOKE_GL_ARGS` to override it. SwiftShader works but runs at single-digit fps.

## Architecture

| Folder | Responsibility |
| --- | --- |
| `src/sim/` | Pure, deterministic simulation: seeded RNG, terrain generation, the three-layer fire grid, fox physics and heat, embers and backburns, followers, refuges, the director (rubber-band pressure) and scoring. No DOM, no Pixi and no `Math.random`. `World.step()` runs at a fixed 60 Hz. |
| `src/render/` | Draws the world and never writes sim state. Both renderers implement `GameRenderer` (`render/types.ts`), and `createRenderer.ts` picks one, loading it only when it's used.<br>• `render/three/` is the default 2.5D Three.js renderer: low-poly forest at real depth, fire that lights the scene, a smoke column, a dolly camera and the refuge picture-in-picture. Quality tiers (Auto/High/Medium/Low) adjust to measured frame time.<br>• `render/pixi/` is the PixiJS 2D fallback, used when WebGL2 isn't available, when 3D fails to start or crashes, when it's too slow, or when chosen in Settings → View.<br>• `render/shared/` holds pure camera framing, inset, palette, dolly-distance, light-cluster and tier logic used by both. |
| `src/game/` | Glue between the sim and everything else. `loop.ts` owns the frame loop (fixed-step sim, interpolated render), input merging, feedback (toasts and the announcer queue), contextual hints, settings, progress and safe `localStorage`. |
| `src/ui/` | Solid DOM UI: HUD, title, pause, settings, run-over, touch controls, live region and overlays. Components read the store in `ui/store.ts` and call `GameActions`. They never touch the sim or Pixi. |
| `src/config.ts` | Every tunable number. |
| `src/copy.ts` | Every user-facing string, typed. |

## Tuning

All gameplay numbers live in `src/config.ts`, grouped by system:

- `FOX`: speeds, jump, dash and stamina, heat gain and loss.
- `FIRE`: burn rates, heat emission, wind and slope bias, ladder heat into canopies (`UP_ONE` / `UP_TWO`), crown spotting.
- `EMBER`, `FOLLOWER`, `REFUGE`: refuge banking and fail thresholds, backburn bonus range.
- `DIRECTOR`: rubber-band ignition and the dryness ramp.
- `TERRAIN`, `WORLD`, `SCORE`.
- `RENDER`, `UI`: camera scale, actor scale, toast and announcer timing.
- `FRAMING`, `INSET`, `FIRE_FX`: camera zoom and easing, the refuge inset's size and timing, and fire particle budgets.

`src/sim/refuges.test.ts` locks in the key balance rule: without a backburn, a refuge usually fails, and with a backburn lit 8–25 m left of the stream, it usually banks. Re-run `npm run test:run` after tuning `FIRE` or `REFUGE`.
