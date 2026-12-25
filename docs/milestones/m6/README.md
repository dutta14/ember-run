# M6 Split the hubs: summary

**Status:** ✅ Shipped. The new `m6-lifecycle` E2E spec is type-checked and awaits its first CI run.
- **Tests:** 1199 unit tests, including two pinned parity tests written against the old code before anything moved. QA confirmed both pass against the pre-M6 code and fail when two lines are swapped there.
- **Code review:** 1 Medium finding (a parity test with the default 5 s timeout), fixed. **QA:** no player-facing bugs; budget and record-keeping findings resolved in [decisions 7–11](decisions.md).
- **Scope:** refactor only. `src/sim` is unchanged and GOLDEN wasn't re-pinned. One deliberate behaviour fix: destroying the game mid-load no longer leaves two timers running ([decision 9](decisions.md)).
- **Skipped files:** no design spec or copy, because M6 has no UI or strings.

## Line counts against the goal

The owner set a soft goal of **200 lines per hub** ([decision 1](decisions.md)).

| File | Before | After | Goal |
| --- | --- | --- | --- |
| `game/loop.ts` | 1,270 | **239** | ≤ 200 (≈ 210 accepted, decision 6) |
| `render/three/ThreeRenderer.ts` | 1,162 | **198** | ≤ 200 ✅ |
| Largest carved-out module | — | 346 (`rendererHost.ts`) | ≤ 400 ✅ |
| Production lines in `src/game` + `src/render` | | +4.5% | ≤ 3% (accepted, decision 8) |

`loop.ts` keeps the ordered play, quit and frame sequences, which the parity test pins; cutting further would hide that order.

## What changed

- **`loop.ts` is a composition root.** It builds its owners and fixes their order: `rendererHost` (loading, 3D→2D fallback, disposal), `viewLoss`, `gameAudio`, `router` (event dispatch), `frameClock` (fixed step), `run`, `hud`, `browserBindings`, `urlOptions`, `debugInstall`, and `SettingsSession` in `settings.ts`.
- **`ThreeRenderer.ts` is a composition root.** It builds the scene parts in the old order through `sceneGraph`: `boot`, `display`, `lighting`, `scenery`, `director`, `fx`, `actorStage`, `reactions`, `lightPass`, `InsetPass` and `WorldLabels`.
- **Resource hygiene is tested.** Listener, timer and audio-node counts stay flat over 20 restarts; each renderer is destroyed exactly once over 10 3D↔2D swaps; restarts create no new GPU resources; destroy frees all of them. `e2e/m6-lifecycle.spec.ts` checks the same in a real browser in CI.
- **`RendererOptions` moved to `render/types.ts`**, removing both renderer import cycles ([decision 11](decisions.md)).
- **Docs:** tech.md §5.x and module map, AGENTS.md hub rule.

## Adding a biome or a species after M6

Neither path touches `loop.ts` or `ThreeRenderer.ts`.

| Adding… | Where it goes |
| --- | --- |
| **A biome** (M17) | Gameplay data in `config.ts`, then the M7 biome registry. 3D scenery: `scenery.ts` (the layer set), `flora/` and `forest.ts` (vegetation), `terrain/` (ground), `ridges.ts` and `backdropRows.ts` (far layers). Palette and light: `lighting.ts`. Sound: `gameAudio.ts` and `audio/` ambience. 2D: `render/pixi/` |
| **A species** (M22) | `sim/species.ts` (the `SPECIES` row), `render/three/species/<id>.ts` plus `ACTOR_BUILDERS`, `look/params.ts`, the `render/pixi/` actor and the `audio/scene` step profile. The router and HUD already read species flags |

**Caveat:** a species with a new way of moving (carried, swooping) still means editing `actors.ts` (847 lines), which is deferred to M9 ([decision 2](decisions.md)).

## Budgets

| | Before | After |
| --- | --- | --- |
| Player bundle (gzip) | index 90.34 kB, ThreeRenderer 246.77 kB | index 92.58 kB, ThreeRenderer 248.32 kB (**+3.7 kB**, accepted until M12, [decision 7](decisions.md)) |
| Lazy chunks | Three, diagnostics, renderTiming | Unchanged |
| Frame time (`m495-perf`, 6 alternating rounds) | | No case consistently outside ±5% ([QA](qa-report.md)) |
| Import cycles (madge) | 4 | 3, none in the renderer |

## Still open

- **First CI run** of `e2e/m6-lifecycle.spec.ts` (criteria 19, 21, 22).
- **For M12:** win back the bundle with ES `#private` fields and a lazy debug hook (decision 7).
- **For M9:** split `actors.ts`.
