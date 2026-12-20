# M1.5 decisions

| # | Type | Decision | Options considered | Why | Source |
| --- | --- | --- | --- | --- | --- |
| 1 | Product | Fix what's visible in 2D now as a stopgap, before deciding the renderer | Wait for the 3D decision (D1) | Gives the owner something playable right away; the camera and inset logic carry over to 3D | Orchestrator, after owner playtest |
| 2 | Design | The camera pulls back when the fire is within 45 m, for a nearby spot fire, or when rabbits shelter, and eases with springs | A fixed zoom | The fire and the refuge moment were off screen (owner feedback) | GAME_DESIGN §4.1 |
| 3 | Design | A live picture-in-picture view for an off-screen refuge, hidden about 2.5 s after it resolves | A full camera cut to the refuge; a text-only notice | Keeps control with the player while still showing the payoff | Decision D2 |
| 4 | Architecture | Camera framing and inset visibility are pure functions in `render/shared/` | Keep them inside the PixiJS code | Lets the Three.js renderer reuse them | Owner chose D1 mid-milestone |
| 5 | Architecture | A debug-only autopilot (`?debug=1`, `window.__ember`) for visual checks | Scripting key presses in tests | Key-press scripts were fragile; the autopilot replays the same run every time | Engineer |
| 6 | Product | **D1: 2.5D with Three.js as the main renderer, PixiJS 2D as the fallback** | Better 2D, 2.5D, full 3D | Real depth and fire lighting with the game rules unchanged; full 3D would be a different game | Owner, 2026-12-19 |
