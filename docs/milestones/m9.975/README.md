# M9.975: Retire the 2D renderer

**Status:** ✅ shipped · **Branch / merge:** `game/m9.975` · PR pending · **Record:** full (players see a new "can't start" screen, a new recovery after a lost view, and the View setting disappears; [decision 1](decisions.md))

## Scope

The 2D (Pixi) renderer and everything that exists only for it are deleted: `src/render/pixi/`, `src/config/look/pixi/`, the View setting, `?renderer=2d`, the forced-2D and session-fallback state, and the 2D copy, tests, pins, scripts and docs. Three things change for players. When 3D can't start, a full-screen message says why and offers a retry. When the view is lost, the run pauses and the game redraws the 3D view, keeping the run. When the device is too slow even on Low, the game stays on Low and says so once. The E2E specs that used 2D as a cheap harness move to 3D Low.

**Out:**
- a lower-than-Low tier (M12 may add one);
- any change to the 3D look, the sim or audio;
- frozen milestone records under `docs/milestones/*`, which keep their 2D history.

**Exit test:** No `pixi` dependency, import or file remains (`npm ls pixi.js` empty; a guard fails on a new one). On a browser with WebGL 2 disabled the game shows the message and never a blank screen; a forced context loss pauses the run and recovers or offers the reload. The 3D parity test, audio parity, value pins (3D) and GOLDEN unchanged. All unit and E2E tests pass on 3D; CI time reported. The 3D player bundle unchanged or smaller; the 2D load path no longer exists. → **met** (no pixi anywhere and the guard proven; E2E covers the no-WebGL-2 screen and both lost-view paths, in CI run [52632562459](https://github.com/dutta14/ember-run/actions/runs/52632562459); every §3 pin is untouched except the one re-pin the owner approved, decision 15; the 3D bundle shrank 0.5%; CI wall time 457 s → 442 s on the fix-pass run)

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

### WP-4: E2E (`375c1e2`)

| Check | Result |
| --- | --- |
| `m2-renderer` | "Selection and fallback" becomes "start and failure": a fresh session loads 3D; no WebGL 2 shows the alertdialog "The forest can't be drawn here" with Try again focused, no Three request and no canvas; a 404 on the Three chunk shows the same screen; a first-frame throw rebuilds once and play goes on. Context loss: a second loss opens "The view didn't come back" with Redraw focused; Redraw keeps seed, steps, score and distance (`world.snapshot()`), stays paused, then resumes |
| Deleted 2D-only cases | `m6-lifecycle` 3D↔2D swap (its audio case kept, now on Low), `m37-visual` "2D still plays", `m45-fidelity` "2D fallback" |
| Moved to the default `open` (3D Low), [decision 30](decisions.md) | `m1-core`, `m3-feel`, `m4-weather`, `m35-visual`, `m36-title`, `m49-embers`, `m49-physics`, `m496-ui` (`open2d` → `open`). `helpers.ts` loses `view` and the `renderer=2d` docs. No pure-sim assertion needed moving to Vitest |
| CI [52622580042](https://github.com/dutta14/ember-run/actions/runs/52622580042) at `375c1e2` | All 8 shards and `e2e-studio` green, first run. Job (E2E step) per shard, before → after: 1: 402 (358) → 349 (299) · 2: 396 (359) → 236 (210) · 3: 90 (38) → 130 (87) · 4: 334 (299) → 507 (364) · 5: 132 (97) → 222 (187) · 6: 455 (420) → 426 (391) · 7: 215 (184) → 295 (265) · 8: 288 (235) → 380 (344) s. E2E steps sum 1,990 → 2,147 s (+8%, the 2D specs now draw Low frames); wall 457 → 508 s; `e2e-studio` 44 → 42 s |
| Rebalance (architecture §5) | Not triggered: the slowest job is 507 s, under 569 s (the baseline's slowest, 455 s, + 25%). Shard 4's job includes 128 s of Playwright install (runner noise); its E2E step is 364 s |

### WP-5: docs

| Check | Result |
| --- | --- |
| Rewritten | `AGENTS.md` (hub rule: `loop.ts` and `ThreeRenderer.ts`; game QA: one view, Low default; owner-rule history kept), `CONTRIBUTING.md` (`?renderer=` gone; diagnostics `kind: '3d'`), `tech.md` (§5.5 "Renderer boundary and failure policy", §5.8 recovery, §5.9 tests, bundle budget, §5.11, registry rule, module map), `presentation.md` (renderer contract and failure), `modes.md`, `refuges.md`, `systems.md`, `STUDIO_ROADMAP.md` ("3D only": M9.975 done), `fidelity-audit.md` A9 (closed: retired), `design/decisions.md` (D1 note and an M9.975 log entry). `ROADMAP.md` M10 and M12 already read 3D Low (architect). Stale test titles renamed ([decision 32](decisions.md)) |
| Hits left (`2D\|2d\|Pixi\|pixi` over `docs/` minus milestone records, `AGENTS.md`, `CONTRIBUTING.md`), [decision 31](decisions.md) | `AGENTS.md` 2 (the QA line saying 2D was retired; the owner-rule history). `tech.md` 5 (each says 2D was retired: §5.5, registry rule, bundle budget). `presentation.md` 5 (§4.1's M1.5 feedback and stopgap story, option table, the M1.5 camera the 3D framing came from). `kernel.md` 2 (M9.5's "2D view or headless" kickoff answer: a view for the forager, not Pixi). `design/decisions.md` 12 (D1 and dated log entries). `ROADMAP.md` 10 (done rows M1.5, M2, M6, M9, M9.96, M9.975 and the M10/M12 "after retiring 2D" notes). `STUDIO_ROADMAP.md` 3 (the "3D only" note, done rows S0 and S1). `fidelity-audit.md` 1 (A9, closed). `docs/README.md` 10 (milestone log) |
| Code hits left | Tests asserting 2D is gone (`Settings`, `App`, `TitleScreen`, `copy`, `noPixi.guard`), pin-count comments, `types.ts` (`kind` stays `'3d'`), `view3d`/`observation` (numbers come from the retired 2D camera), `loop.trace` re-pin note, script headers, canvas `getContext('2d')` in scripts and specs (unrelated), studio mock copy `studio.mock.index.T-12` (a search mock, unchanged). Old-data tests that feed the retired values in on purpose: `loop.renderer` (old `fallback2d,fallbackSlow` notices are ignored), `settings` (an old `view` is dropped, added by QA), `m2-renderer` (an old `?renderer=2d` link and a saved `view: '2d'`, added by QA) |
| Void by [decision 16](decisions.md) | The PM spec's, design spec's and copy.md's 2D-settings migration parts (`notice.retired2d`, its criteria and E2E case). Those files are left as written |

### Totals

| Check | Before (kickoff) | After |
| --- | --- | --- |
| Removed | — | `src/render/pixi/` and `src/config/look/pixi/` (46 files, 5,874 lines), `createRenderer.test.ts` (folded into `loop.renderer`/`loadRenderer`), `pixi.js` and its lock entries, the View setting and 14 copy keys, `?renderer=`, the studio `TWO_D` filter, 24 config keys and `PALETTE.FLAME_KEYS`, 4 FIXED colours, 2D script modes and 3 E2E cases. Since `de9d72a`: 185 files, 9 added, 47 deleted, 129 changed; +2,671 / −7,958 lines |
| 3D load path (`gzip -9`) | `index` 96,754 + `ThreeRenderer` 274,103 + `perch` 4,452 = 375,309 B | `index` 95,906 + `ThreeRenderer` 277,484 = **373,390 B (−1,919 B, −0.5%)**; Rollup folded `perch` into `ThreeRenderer` once 2D no longer shared it |
| 2D load path | 216,594 B + 54,350 B lazy | gone |
| JS chunks | 16 | 6 (`budgetProbe`, `diagnostics`, `gltf`, `index`, `perimeter`, `ThreeRenderer`); none mentions pixi |
| Line counts | `rendererHost` 349, `createRenderer` 106, `viewLoss` 52, `settings` 164, `Settings.tsx` 368; hubs `loop.ts` 239, `ThreeRenderer.ts` 198 | 313, 58, 54, 162, 303; hubs 239, 197 |
| Unit suite | 162 files, 3,539 tests | 159 files, 3,453 tests, all passing |
| Checks at hand-off | — | `typecheck`, `typecheck:e2e`, `typecheck:studio`, `knip`, `test:run`, `build`, `studio:build` clean |

## R2 defect ledger

Rows 1–5 are test-coverage gaps that Game QA found and filled (details and CI runs in [qa-report.md](qa-report.md)). Row 6 is the one product-code defect, a focus bug code review found; the fix pass added 2 unit tests (3,457 in all). After QA the unit suite is 159 files and 3,455 tests (+2), E2E is 183 tests (5 new, 1 extended), and the full CI run [52629884478](https://github.com/dutta14/ember-run/actions/runs/52629884478) is green.

| # | Milestone | Finder | Stage found | Severity | Area | Escaped-to | Description | Fix commit |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 1 | M9.975 | Game QA | QA | Minor | E2E coverage | — | PM 57(b) had no E2E: no test pressed Try again with WebGL 2 still off (failed line, announcement, focus kept) or lifted the stub to reach the title | `e16ca71` |
| 2 | M9.975 | Game QA | QA | Minor | E2E coverage | — | PM 57(h) and 7 had no E2E: an old `?renderer=2d` link and a saved `view: '2d'` were never loaded, and no E2E checked for the View group in title or pause Settings | `e16ca71` |
| 3 | M9.975 | Game QA | QA | Minor | E2E coverage | — | PM 4/5 (load timeout) and 19 (generic error after the one rebuild) are marked [E2E] but had only unit tests | `e16ca71`, `d37b457` |
| 4 | M9.975 | Game QA | QA | Minor | E2E coverage | — | The context-loss E2E did not check followers or animals saved after Redraw (12), Escape/P under the dialog (decision 12), focus on Resume (35), the cycle restarting after a Redraw (13), or a Redraw that fails (14–15) | `e16ca71` |
| 5 | M9.975 | Game QA | QA | Minor | Unit coverage | — | Decision 16 (an old `view` field loads and is dropped) had no unit test, and there was no explicit title-screen frame-throw rebuild test (PM 18) | `e16ca71` |
| 6 | M9.975 | Code review | review | Low | UI focus | — | Closing the error screen or the view-lost dialog while title Settings was open dropped focus to `<body>`: the title's `useFocusAfterUnblock` target was empty while Settings was open (PM 35). Now targets the panel's first control ([decision 33](decisions.md)); 2 unit tests | `6610518` |

## Effort (R3)

| Item | Record |
| --- | --- |
| Dates | Kickoff 2026-12-29 12:40; PM, design and copy 12:45–13:00; build 13:00–14:10 (stopped once for the `loop.trace` conflict); QA and code review 14:15; fix pass 14:55; ship 2026-12-29 |
| Owner hours | A few minutes. "9.975? Let's go"; approved the `loop.trace` re-pin when asked (decision 15); cut the 2D settings migration (decision 16); asked for status marks on the polish list, which led to P10 being folded in. Also ruled that docs-only changes ride with the next work item and that "Fits best with" names a milestone ID |
| Agent sessions | Orchestrator (Architect, research lane); one explore session (the 2D touchpoint map); PM; designer; copywriter; game engineer (build, then fix pass); game QA engineer; one code review; 2 coder sessions; 1 adjudicator session |
| Models | Coders pinned (`claude-opus-5.6`, `gpt-6.1-sol`); adjudicator `gemini-4-neon` (RD18). The orchestrator ran in Auto mode and the other agents on the harness default; their models weren't recorded |
| Review/fix loops | One: QA (5 coverage gaps, all filled by QA) and code review (1 Low) in parallel, then one fix pass |

## Still weak

- **No real devices or screen readers.** Every failure path was checked in Chromium on software WebGL, in CI and with local scripts. The P10 cue was checked at phone sizes, not on a notched phone.
- **Some paths are unit-tested only:**
  - the "Graphics are on Low" notice;
  - the timer path from "Redrawing…" to the dialog when the browser never restores;
  - a load timeout after the canvas exists.
- **Reload was reviewed, not run.** No test confirms that Reload actually reloads the page.
- **E2E is slower per test:** the specs that used 2D now draw Low frames, and shard times vary by up to 140 s between runs. Wall time is within the rebalance limit.
- **Leftovers kept on purpose:** the internal `'fallback'` event name and the `autoFallback` option, the studio mock's "a 2D-only name" text, and `view3d`/`observation` numbers that originally came from the 2D camera (decision 31).
- **The lost-view count resets only on Redraw** (decision 34). After the browser restores the view by itself, the next loss goes straight to the dialog. This is deliberate, and the copy doesn't mention it.

## Research closeout

| Item | Record |
| --- | --- |
| Units extracted | 34 `decisions.md` units (M9.975's) and 4 new or changed owner-level units (D1's retirement note, the two owner rules on docs-only changes and "Fits best with" IDs, M9.985 gaining P16–P19). 15 R2 rows: 11 M9.975 rows, with QA's 5 listed in both the ledger and `qa-report.md`, plus S1.1 rows 15–18, changed by their P16–P19 links |
| Coded | Batches A25 (38 units) and B09 (15 rows), both pinned coders, blind. Decisions κ origin 0.96, trigger 0.80, kind 0.74, authority 0.90, level 0.77, multi 1.00, supersedes 1.00. Defects κ found_by 1.00, area 1.00, severity 0.64, escaped 1.00, fixed 0.84. 21 disputed codes on 16 units were adjudicated blind (RD18, seed 20261242): 17 matched coder 1 and 4 coder 2. No `abstain` left. Most disputes were `kind` on recovery-flow decisions: `product` or `design` (v1.5 gap 26) |
| Roadmap research work | None for this row |
| Paper data status | Papers 1 and 2 have M9.975 closeout rows; `full-pass.md` gaps 26–27 |
