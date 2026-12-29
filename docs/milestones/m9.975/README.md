# M9.975: Retire the 2D renderer

**Status:** 🚧 in progress · **Branch / merge:** `game/m9.975` · PR pending · **Record:** full (players see a new "can't start" screen, a new recovery after a lost view, and the View setting disappears; [decision 1](decisions.md))

## Scope

The 2D (Pixi) renderer and everything that exists only for it are deleted: `src/render/pixi/`, `src/config/look/pixi/`, the View setting, `?renderer=2d`, the forced-2D and session-fallback state, and the 2D copy, tests, pins, scripts and docs. Three things change for players. When 3D can't start, a full-screen message says why and offers a retry. When the view is lost, the run pauses and the game redraws the 3D view, keeping the run. When the device is too slow even on Low, the game stays on Low and says so once. The E2E specs that used 2D as a cheap harness move to 3D Low.

**Out:**
- a lower-than-Low tier (M12 may add one);
- any change to the 3D look, the sim or audio;
- frozen milestone records under `docs/milestones/*`, which keep their 2D history.

**Exit test:** No `pixi` dependency, import or file remains (`npm ls pixi.js` empty; a guard fails on a new one). On a browser with WebGL 2 disabled the game shows the message and never a blank screen; a forced context loss pauses the run and recovers or offers the reload. The 3D parity test, audio parity, value pins (3D) and GOLDEN unchanged. All unit and E2E tests pass on 3D; CI time reported. The 3D player bundle unchanged or smaller; the 2D load path no longer exists.

## Kickoff checks

| # | Conflict or question (R8) | Resolution |
| --- | --- | --- |
| 1 | The row is light-looking (a deletion), but players see new failure screens and lose a setting | Full record; [decision 1](decisions.md) |
| 2 | The row says 14 specs use `?renderer=2d`; this checkout has 13, plus the shared helper | Work from the 13 found (`grep`); [architecture §5](architecture.md#5-e2e) |
| 3 | Players who chose View: 2D have `view: '2d'` saved, and the setting goes away | Migrated once to Graphics: Low, with a one-time notice; [decision 4](decisions.md) |
| 4 | The row's context-loss line says "offers a reload". Today the final state offers 2D, which keeps the run; a reload loses the run in progress | The final state's main button rebuilds the 3D view in place and keeps the run, as "Continue in 2D" did; Reload stays as the second choice. If the rebuild fails, the error screen shows; [decision 6](decisions.md) |
| 5 | A 3D draw-time exception switched to 2D for the session. With no 2D, what happens? | The same in-place rebuild, once per session. A second failure shows the error screen; [decision 7](decisions.md) |
| 6 | Moving 2D E2E specs to 3D Low costs CI time (a Low frame is about 1 s on CI's software WebGL, 2D about 0.3 s) | Measured before and after per shard; shards rebalanced if one grows past the slowest today; [decision 8](decisions.md) |
| 7 | Should it stay? (AGENTS.md) | This row is the answer: the owner chose to retire the 2D renderer (2026-12-28) |
| 9 | P9 fits "the next milestone that edits `Overlays.tsx`" | Folded in; [decision 11](decisions.md) |
| 8 | Pushes and merging | Merge on green CI under AGENTS.md's merging rule. The row has no owner sign-off before merge, and nothing is re-pinned; [decision 2](decisions.md) |

- **Polish items that fit here:** P9: move the overlay CSS out of `src/index.css` into `src/ui/overlays.css`, with no visual change. It is folded in because this milestone edits `Overlays.tsx` and its CSS ([decision 11](decisions.md); the designer found it).
- **Research requests:** none open for this milestone ([instrumentation.md](../../research/instrumentation.md)).
- **Research prerequisites:** none.
- **Riding along (owner rule: docs-only changes ride with the next work item):**
  - P16–P19, the game defects S1.1 found, logged for M9.985;
  - the AGENTS.md rule itself.

## Plan

1. Architect: [architecture.md](architecture.md) (this kickoff).
2. PM spec, then the design spec and copy, for the three failure states and the removal of the View setting.
3. Game engineer: the work packages in architecture §4, the E2E move in §5, then the docs in §6.
4. Game QA engineer and code review in parallel, then the engineer's fix pass.
5. Research closeout, then this README's closeout.
