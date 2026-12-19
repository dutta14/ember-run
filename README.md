# Ember Run

Ember Run is a calm, side-scrolling browser runner. You're a fox racing ahead of a wildfire, gathering rabbits along the way and leading them to the safety of a stream. Carry embers to burn firebreaks behind each refuge so they're still there when the fire passes.

The full game design and roadmap live in [docs/GAME_DESIGN.md](docs/GAME_DESIGN.md).

## Controls

| Action | Keyboard | Touch |
| --- | --- | --- |
| Push ahead | → or D | — (the fox runs on its own) |
| Brake / walk back | ← or A | Hold **Brake** |
| Jump (hold to leap) | Space, ↑ or W | Tap anywhere (hold to leap) |
| Dash (uses stamina) | Shift | **Dash** |
| Grab / drop an ember | E | **Ember** |
| Pause | Esc or P | ‖ (top right) |

The game pauses automatically when the tab is hidden. Reduced motion and reduced flashing are in **Settings** (title screen or pause menu). They're saved per browser, and reduced motion follows your OS setting until you change it.

## Running

```bash
npm install
npm run dev        # http://localhost:5173
npm run typecheck
npm run test:run   # Vitest (sim, game glue, Solid components)
npm run build      # typecheck + production build to dist/
npm run preview    # serve dist/ on http://localhost:4173
```

URL parameters:

- `?seed=12345` fixes the world seed, so every run is the same level.
- `?debug=1` shows an overlay with fps, fox, front, wind and refuge state.

### Visual smoke test

```bash
npm run build && npx vite preview --port 4173 &
npx playwright install chromium   # first time only
npm run smoke -- smoke-screens    # screenshots + console errors
```

On macOS the smoke script uses hardware GL (`--use-angle=metal`). Set `SMOKE_GL_ARGS` to override it. SwiftShader works but runs at single-digit fps.

## Architecture

| Folder | Responsibility |
| --- | --- |
| `src/sim/` | Pure, deterministic simulation: seeded RNG, terrain generation, the three-layer fire grid, fox physics and heat, embers and backburns, followers, refuges, the director (rubber-band pressure) and scoring. No DOM, no Pixi and no `Math.random`. `World.step()` runs at a fixed 60 Hz. |
| `src/render/` | PixiJS 8 renderer. It reads sim state and never writes it: camera, sky/atmosphere gradient, layered parallax, terrain with trees, shrubs, ash and water, additive fire particles with smoke and sparks, and the fox and rabbits. |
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

`src/sim/refuges.test.ts` locks in the key balance rule: without a backburn, a refuge usually fails, and with a backburn lit 8–25 m left of the stream, it usually banks. Re-run `npm run test:run` after tuning `FIRE` or `REFUGE`.
