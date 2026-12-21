# Technical architecture

[← Game design](../GAME_DESIGN.md) · Section numbers match the original single-file design doc, so references like "GAME_DESIGN §3.4" still point here.

## 5. Technical architecture

- **Stack:** TypeScript + Vite. Three.js draws the game (2.5D, §4.2); PixiJS 8 is the 2D fallback renderer. Solid 1.9 drives the HUD and menus. Tests use Vitest.
- **Fixed-step game logic:** the rules update 60 times a second at a steady rate. Drawing is smoothed between updates. Runs come from a seed, so `?seed=` replays a run exactly. `?debug=1` shows a stats overlay.

| Folder | Responsibility | Rule |
| --- | --- | --- |
| `src/sim/` | Pure game rules: terrain, fire, fox, followers, embers, refuges, director, scoring, world | No DOM, no graphics, no `Math.random`; fully unit-tested |
| `src/render/` | Draws the world. `render/three/` is the 2.5D renderer, `render/pixi/` the 2D fallback, and `render/shared/` holds camera framing, inset visibility and palette math | Reads game state only, never changes it |
| `src/ui/` | Solid HUD and screens | Never imports the graphics library |
| `src/game/` | Glue: loop, input, settings, progress | The only layer that connects the others |
| `src/config.ts` | Every number you can tune | Single source of truth |
| `src/copy.ts` | Every on-screen string | No hard-coded text in components |
