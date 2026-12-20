# M1.5: See the story (2D stopgap)

**Status:** done on 2026-12-19, in commit `3da7955`.
**Why:** M1 playtest feedback: *"the 2D is not doing justice… I don't see the rabbits going downstream or the fire really."* See [GAME_DESIGN §4.1](../../GAME_DESIGN.md).

Decisions: [decisions.md](decisions.md). No separate PM, design or copy specs were written for this milestone. Its spec was the four principles in GAME_DESIGN §4.1, given straight to the engineer.

## Goals and results

| Goal | Result |
| --- | --- |
| Characters are readable | The fox is about 46 px tall at 1280×720, and rabbits have ears, a tail and a squash-and-stretch hop |
| Rabbits are seen going into the stream | They leave the line, hop down the bank, splash in, then huddle, bob and twitch their ears. Refuges show a light column, a danger ring, a "Safe" bloom when banked and a grey-out when failed |
| The fire is big | Tall flame wall, crowns burn and turn to charcoal with cooling cracks, smoke column, heat shimmer, spot-fire arcs |
| The camera follows the action | The zoom eases out when the fire is within 45 m, for a nearby spot fire, or when rabbits shelter. It eases more gently under reduced motion |
| Off-screen refuge moments | A live picture-in-picture inset with a label, hidden about 2.5 s after the refuge resolves |

## Architecture notes

- **Camera framing and inset visibility** are pure functions in `src/render/shared/framing.ts`, with tests, so the M2 Three.js renderer can reuse them.
- **Scripted visual checks:** with `?debug=1`, `window.__ember.autopilot(...)` plays a refuge scenario automatically (`src/game/autopilot.ts`). `scripts/m15-shots.mjs` uses it to take screenshots.
- **Game rules:** no simulation behavior changed. 236 tests pass.

## Still weak (carried into M2)

- On phones, actors are about 25 px tall and HUD messages crowd the huddle.
- Rabbits in the inset are about 14 px.
- The fire is small at the very start of a run, because only grass is burning.
- The glow outline on burning trees looks stylized.

## Screens

| | |
| --- | --- |
| ![Rabbits huddling](screens/03b-rabbits-huddle.png) | ![Inset: fire at the gap](screens/04b-inset-fire-at-gap.png) |
| ![Refuge banked](screens/05c-onscreen-banked.png) | |

## E2E coverage

Added by QA for M3.5 (see [m3.5/qa-report.md](../m3.5/qa-report.md)). Run with `npm run e2e`. [E2E] marks criteria with an asserting Playwright test; the others stay covered by unit tests (`npx vitest run`), the scripts in `scripts/` or the manual/playtest protocol.

| Criterion | Tag | Test (file › name) |
|---|---|---|
| Camera eases out when the fire is within 45 m | [E2E] | `e2e/m15-camera.spec.ts` › the camera pulls back when the fire is within 45 m and returns to calm framing when it is far |
| Off-screen refuge inset, hidden about 2.5 s after the refuge resolves | [E2E] | `e2e/m15-camera.spec.ts` › the refuge inset appears while a sheltering refuge is off screen and hides about 2.5 s after it resolves |
