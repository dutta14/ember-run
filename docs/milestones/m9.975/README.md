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
| 8 | Pushes and merging | Merge on green CI under AGENTS.md's merging rule. The row has no owner sign-off before merge, and nothing is re-pinned; [decision 2](decisions.md) |
| 9 | P9 fits "the next milestone that edits `Overlays.tsx`" | Folded in; [decision 11](decisions.md) |

- **Polish items that fit here:** P10, the pause menu's scroll cue hiding a row on a phone. Its row says it fits "the next milestone that touches the UI", and this one changes the pause menu's Settings. It was missed at kickoff and folded in afterwards (owner's status-mark request). P9: move the overlay CSS out of `src/index.css` into `src/ui/overlays.css`, with no visual change. It is folded in because this milestone edits `Overlays.tsx` and its CSS ([decision 11](decisions.md); the designer found it).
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

## Evidence

### WP-0 baselines (code at `de9d72a`; `16e1a78` changes only docs)

| Check | Baseline |
| --- | --- |
| 3D load path (`gzip -9`, tech.md's method) | `index` 96,754 + `ThreeRenderer` 274,103 + `perch` 4,452 = **375,309 B**. `gltf` (authored assets only), `diagnostics`, `perimeter` and `budgetProbe` (debug only) are not on the player's path |
| 2D load path | `index` 96,754 + `Renderer` (Pixi) 115,388 + `perch` 4,452 = **216,594 B**, plus Pixi's own lazy chunks at init (`browserAll`, `init`, `WebGLRenderer`, `getTexelRangeBoxes`, `RenderTargetSystem`) 54,350 B. Chunks naming Pixi: `Renderer`, `WebGLRenderer`, `WebGPURenderer`, `RenderTargetSystem`, `getTexelRangeBoxes` |
| JS chunks | 16: `browserAll`, `budgetProbe`, `CanvasRenderer`, `diagnostics`, `getTexelRangeBoxes`, `gltf`, `index`, `init`, `perch`, `perimeter`, `Renderer`, `RenderTargetSystem`, `ThreeRenderer`, `WebGLRenderer`, `WebGPURenderer`, `webworkerAll` |
| 2D source | `src/render/pixi/` + `src/config/look/pixi/`: 46 files, 5,874 lines |
| Line counts | `rendererHost.ts` 349, `createRenderer.ts` 106, `viewLoss.ts` 52, `settings.ts` 164, `Settings.tsx` 368; hubs `loop.ts` 239, `ThreeRenderer.ts` 198, `pixi/Renderer.ts` 144 |
| Unit suite | 162 files, 3,539 tests, all passing (`vitest run --maxWorkers=3`, 91 s) |
| Pins (architecture §3, PM header) | All pass: `render/three/renderParity`, `audio/audioParity`, `config/valuePins`, `config/valuePins.moved`, `sim/world` (GOLDEN), `game/loop.trace`, `game/lateGame.parity`, `sim/terrainParity`, `biomes/pine.parity`, `game/rareBranches.parity` (10 files, 1,680 tests) |
| E2E, main's run [52606264510](https://github.com/dutta14/ember-run/actions/runs/52606264510) at `de9d72a` | Job time (E2E step) per shard: 1: 402 s (358) · 2: 396 s (359) · 3: 90 s (38) · 4: 334 s (299) · 5: 132 s (97) · **6: 455 s (420), the slowest** · 7: 215 s (184) · 8: 288 s (235); e2e-studio 44 s. E2E wall time (first shard start to last shard end) 457 s. Rebalance trigger (architecture §5): a shard job over 569 s (455 × 1.25) |

### WP-1: failure handling (tests first)

| Check | Result |
| --- | --- |
| Tests written first | Before any implementation, the rewritten tests failed: **99 tests in 7 files** (`game/loop.renderer`, `render/loadRenderer`, `game/settings`, `ui/App`, `ui/Settings`, `ui/TitleScreen`, `copy`). `render/createRenderer.test.ts` deleted (its 2D choice rules are gone) |
| After implementation | All of them pass. Full suite: 161 files, 3,541 of 3,542 tests pass; the one failure is `game/loop.trace` (the re-pin, decision 15, in the next commit). Every other §3 pin passes untouched; `git diff de9d72a -- src/sim` is empty |
| What changed | `loadRenderer(host, opts)` is 3D only and rejects on failure or timeout; the host probes and builds for four causes (boot, Retry, Redraw, frame-throw rebuild); `onFallbackRequest` → `onTooSlow` (a once-per-install notice, no swap); the View group is gone from Settings; the error screen gets a busy Retry, a failed-Retry status line and announcement; the lost-view dialog offers Redraw; the screens behind both are inert and Escape/P don't resume under them. Decisions 17–25 |
| Scope cut (decision 16, owner) | No 2D settings migration: a stored `view` is ignored like any unknown field. Void, and not implemented: decision 4's behaviour, the PM spec's, design spec's and copy.md's migration criteria and the `notice.retired2d` / `.sr` strings, and the E2E case for a saved `view: '2d'`. The migration code and its unit tests (written in WP-1 before the cut, and counted in the 99 failing tests above) were removed in the follow-up commit |

### Trace re-pin ([decision 15](decisions.md), `51c9e33`)

| Check | Result |
| --- | --- |
| Pin | `game/loop.trace` `9975fc25` → `a02c2884`. Entries 19,508 → 19,495: store 5,759 → 5,750, renderer 8,619 → 8,617, storage 23 → 22; audio 5,044 and haptics 60 unchanged. The trace's 2D swap step is now an `onTooSlow` step |
| Diff method | Both traces dumped one entry per line (session space, not committed) and diffed entry by entry after normalising the two mechanical changes: the `kind` tag dropped from 8,621 `r.*` / `load` entries, and `view` dropped from 6 settings writes |
| Remaining differences (9 hunks) | Initial store snapshot loses `view` and `webgl2` (1). Boot `store rendererKind '3d'` gone (1). The swap's settings write and `store view '2d'` gone (2). The swap's `r.destroy`, `rendererKind null` and `load` become one `r.resetRun 1 0` at the quit to title (3 → 1). The reinstall's 8 store and renderer writes gone. First title frame after the quit: `dt` 0 → 0.016667 in `audio.update` and `r.render` (2), since no reinstall resets the frame clock. Notice: `emberrun.notices` `fallbackSlow` → `lowest`, announcement → `notice.lowest.sr` (2) |
| Verdict | Every difference is the dropped `view` field, the removed 2D swap and its renderer calls, the new `onTooSlow` step and its notice, or the dropped `kind` tag. The `webgl2` snapshot field and the `dt` of one frame are filed under the removed 2D choice and swap. No regression |

### P10: scroll cue (folded in after kickoff, [decision 14](decisions.md))

| Check | Result |
| --- | --- |
| Change | `.scroll-cue` (`src/ui/dialogs.css`): a 32 px fade (`--scroll-cue-h`, new in `index.css`) ending at `--c-hatch` (55%) instead of a 48 px band reaching 97% dark; the chevron sits on a pill (`.scroll-cue-pill`: `--c-plate-fallback`, `--c-line` border, `--r-pill`). Scroll panels (`.pause-panel`, phone `.title-flyout` sheets) pad their bottom by at least the cue's height (`--scroll-pad-b`), and the cue sticks to the panel's bottom edge, so at the end of the scroll it sits in that padding instead of over the last row. `scroll-padding-bottom` follows (48 px) |
| Panels checked | Pause menu, pause Settings, title Settings, How to play and Goals sheets; 390×844 portrait and 844×390 touch landscape; reduced motion off and on (20 cases) with `scripts/m9975-p10-shots.mjs` (screens local only, gitignored) |
| Before (kickoff CSS) | In all 20 cases, at the end of the scroll the cue's box overlaps the last row (it fades out only in the last 8 px of scroll); mid-scroll the 48 px band hides "Quit to title" in phone-landscape pause |
| After | In all 20 cases the last row ends at or above the cue's top (gap 0 px) when scrolled to the end; mid-scroll the last visible row ("Quit to title" in landscape pause) stays readable under the fade, with the chevron pill below it. `src/ui` unit tests: 12 files, 157 tests pass |

### WP-2: delete 2D

| Check | Result |
| --- | --- |
| Removed | `src/render/pixi/` and `src/config/look/pixi/`: 46 files, 5,874 lines (the WP-0 count), including the 2D parity and diagnostics tests. `pixi.js` uninstalled (`npm ls pixi.js` empty; 102 lock-file lines). The registry's 3 `look/pixi/*` modules; 30 `valuePins.moved` 2D rows; 25 `inline.guard` pins (total 3,503 → 2,345, with the flame LUT's 2) and 9 `ratchet.guard` allowlist entries; `RendererKind`; the `{ kind: '2d' }` diagnostics branch and the debug hook's 2D notes; `debugHook.guard`'s Pixi type assertion; the pixi rules and fixtures in the kernel, content and biomes layering guards |
| Shared code only 2D read ([decision 26](decisions.md)) | 24 config keys, `PALETTE.FLAME_KEYS` and its LUT, `nearnessFromGap`. Pin rows dropped, no hash edited: `valuePins` 450 → 434 rows, `pine.parity` 918 → 902, `valuePins.moved` minus `FLAME_KEYS`; `PALETTE.FIXED` keeps `fa11fdff` with the deleted colours inline |
| No-pixi guard ([decision 28](decisions.md)) | `src/noPixi.guard.test.ts`. Shown failing twice before the uninstall: on `package.json` (`dependencies: pixi.js`), and on a planted `src/render/plantedPixi/planted.ts` importing `pixi.js` (reported `src/render/plantedPixi/planted.ts → pixi.js`; file removed). Its fixture case covers 8 import forms and 2 dependency blocks |
| Pins | `renderParity`, `audioParity`, `valuePins` (rows only), `valuePins.moved` (rows only), world GOLDEN, `lateGame.parity`, `loop.trace` (`a02c2884`) all pass untouched |
| Suite | 159 files, 3,453 tests pass; `knip` clean; `typecheck` clean. `src/sim` diff since kickoff: one comment (`species.ts`, "Pixi marker") |
| P9 CSS move ([decision 11](decisions.md)) | Lines 343–471 of `src/index.css` (error overlay, rotate overlay with `@keyframes rotate-phone`, `.view-status`) moved to `src/ui/overlays.css`, imported right after `index.css`. `index.css` 471 → 341 lines. The built CSS is byte-identical before and after the move (same md5 of `index-*.css` and `ThreeRenderer-*.css`), so no visual change |

### WP-3: studio and scripts

| Check | Result |
| --- | --- |
| Studio `TWO_D` filter | Removed from `src/studio-api/registry.ts` with its `EXCLUDED` entries. It also hid 4 `PALETTE.FIXED` colours only 2D read (`foxDark`, `foxTailTip`, `rabbitEar`, `deerCoat`); they're deleted with their meta and listed inline in the FIXED pin, which keeps `fa11fdff` ([decision 26](decisions.md), now 12 colours) |
| Studio registry | `listTunables` 3,504 → 3,214 keys; every removed key is a 2D/pixi key. The Characters workspace shows 576 keys before and after (dumped from a temporary worktree at `17295db`, not committed) |
| Scripts | 2D modes removed from `m2-shots.mjs` (`[3d\|2d]` arg), `m3-qa.mjs` (`juice2d`, `errors2d` runs), `m4-t1-shots.mjs` (2D pass), plus `m2-qa.mjs` (2D selection and fallback checks become can't-start and Redraw checks), `m4-weather-shots.mjs` (2D veil shot) and `zz-t2-rock-shots.mjs`. The ignored `&renderer=3d` query and `view: '3d'` setting are dropped from every script. All scripts pass `node --check` |
| Checks | `typecheck:studio` clean; studio, studio-api and config tests 22 files, 830 tests pass |
