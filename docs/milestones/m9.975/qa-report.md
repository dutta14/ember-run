# M9.975 QA report

**QA:** Game QA, on `game/m9.975` from `aa046d2` (the engineer's last commit). The branch diff `de9d72a...HEAD` was reviewed against the PM spec, the architecture and decisions 1–32. Decision 16 voids the 2D settings migration, so PM criteria 26–29, the `retired2d` half of 32 and 57(g)'s toast are void. 57(g) is tested as decision 16 reads: an old `view` loads and is dropped.

## Result

There are no product-code defects. Every failure path the player can hit behaves as specified: no WebGL 2, a 3D load that throws or times out, context loss and Redraw, frame throws, and Auto that is still too slow on Low. The defects found are gaps in the test suite. Five rows are in the ledger below; QA filled each gap and all of them are now green on CI.

| Check | Result |
| --- | --- |
| Unit suite | **159 files, 3,455 tests pass**: 3,453 at `aa046d2`, plus 2 added by QA |
| `npm run typecheck`, `typecheck:e2e`, `knip` | Pass |
| No-pixi guard on a planted import | A real file `src/render/plantedPixi/x.ts` importing `pixi.js` fails `noPixi.guard.test.ts` (1 failed, 2 passed). Removed, the guard passes 3/3. The planted file was not committed; the guard's own fixture case covers it in the suite |
| `npm ls pixi.js` | Empty. `grep -il pixi` over a fresh `vite build` output finds 0 files |
| `?renderer` handling, 2D copy | No `renderer=` parser in `src`. No 2D key in `src/copy.ts` (`copy.test` asserts the deleted keys are gone) |
| Criterion 46 grep | Every hit is a guard, an "is gone" test, or an old-data test. The new QA hits (`settings.test` old `view`, `m2-renderer` old link and setting) are added to the README's code-hits row |
| Pins (architecture §3) | `git diff de9d72a...HEAD` on every pinned file deletes only the 2D rows (decision 26). It edits and adds no hash. `PALETTE.FIXED` is still `fa11fdff`. `git diff -- src/sim` touches one comment (`species.ts`) |
| `loop.trace` re-pin (decision 15) | **Expected, not a regression.** On the first title frame after the quit, `dt` goes from 0 to 0.016667. At `de9d72a` the deferred 2D swap reinstalled a view at the quit to the title, and `installed()` resynced the clock (`lastT = -1`, so that frame's `dt` was 0). With no 2D there is no reinstall at the quit, so the frame takes the same 1/60 s step as any quit to the title. Sim state is unchanged (the title doesn't step the world) |
| P10 scroll cue (local, `scripts/m9975-p10-shots.mjs`, `vite preview` on port 5207, images not kept) | 20 panel × layout × reduced-motion cases: How to play, Goals, title Settings, pause and pause Settings, in 390 px portrait and 844×390 landscape, with reduced motion off and on. The cue shows at the top wherever the panel overflows (`data-more=true`) and hides at the end. The last row clears the cue in all 20 cases (0 px overlap). Where `data-more=false` at the top, the panel's overflow is within `SCROLL_CUE_END_PX`, so it fits (`hasMoreBelow` reads the live scroll box) |
| P9 CSS move | The move commit `4c08044` is a pure move: lines 343–471 of `index.css` at its parent diff to `ui/overlays.css` with only the 2-line header comment added. It is imported right after `index.css`, so the cascade order is unchanged. Local shots of the error screen (desktop, phone portrait, landscape, before and after a failed retry), the "Redrawing…" pill, the view-lost dialog and the rotate overlay render as specified. The later additions (`.error-actions`, `.error-status`, `overflow-y: auto`) are design-spec changes, not part of the move |

## CI

| Run | What | Result |
| --- | --- | --- |
| [52624844420](https://github.com/dutta14/ember-run/actions/runs/52624844420), [52622580042](https://github.com/dutta14/ember-run/actions/runs/52622580042) | Full suite at `aa046d2` (the engineer's) | Green |
| [52626902919](https://github.com/dutta14/ember-run/actions/runs/52626902919) | m35 flake check: `grep="M3.5 music bed"`, `repeat=12` | **36/36 pass, 0 retries** (3 tests × 12). Durations 7.9–18.6 s. Not flaky; see below |
| [52627927982](https://github.com/dutta14/ember-run/actions/runs/52627927982) | First QA dispatch | Cancelled: a QA test used the wrong role for Reduced flashing |
| [52628238775](https://github.com/dutta14/ember-run/actions/runs/52628238775) | `grep="M2 renderer\|M2 context loss"`, `repeat=3` | 9 of 10 tests 3/3. The new load-timeout test failed 6/6 on a test bug (`page.unroute` had already released the held request, so `route.continue` threw). Fixed in `d37b457` |
| [52629006952](https://github.com/dutta14/ember-run/actions/runs/52629006952) | `grep="never finishes times out"`, `repeat=6` | 6/6 pass (20–25 s each) |
| [52629884478](https://github.com/dutta14/ember-run/actions/runs/52629884478) | Full suite at `3abe8f6` (all QA commits) | **Green**: 8 shards, 183 tests passed, 0 flaky, 0 failed; studio 1 passed. Slowest shard 6.7 min of tests (job 7.5 min), under the 569 s rebalance trigger |

### The m35 music-bed flake risk

The engineer flagged it: the pause and resume fades run on the audio clock, and the polls have 5 s, 8 s and 20 s windows. Run 52626902919 ran all three music-bed tests 12 times each across the 8 shards (`--repeat-each=12`, `retries: 1`). All 36 passed on the first try, with no `flaky` mark. The pause test took 7.9–15.6 s, well inside its polls. The audio clock keeps pace on 3D Low, so the risk does not show on CI. No change was made: lengthening the polls would only hide a real slowdown, and the assertions are on the fade's end state, not on time.

## PM criteria → tests

`lr` = `src/game/loop.renderer.test.ts`, `ld` = `src/render/loadRenderer.test.ts`, `app` = `src/ui/App.test.tsx`, `m2` = `e2e/m2-renderer.spec.ts`. ★ marks a test QA added.

| # | Covered by |
| --- | --- |
| 1, 2, 53, 61, 64 | README Evidence (Measure). Pins re-checked by QA (above) |
| 3 | `lr` "shows the error screen without loading the 3D view when there is no WebGL 2". `m2` "without WebGL2 … never a blank page" (no Three request, 0 canvases) |
| 4 | `ld` (throws, download fails, timeout aborts the half-built view, late finish destroyed), `boot.test` (abort teardown). `lr` "…3D load throws or times out…". `m2` "when the 3D chunk fails to load…" and ★"a 3D load that never finishes times out…" (one canvas after Retry) |
| 5 | `m2` no-WebGL2, chunk 404 and ★timeout tests (each heading visible within the load timeout + 5 s, never a blank stage) |
| 6 | `lr` "checks for WebGL 2 again on Retry…", "marks a Retry that fails again and announces it…", "clears the failed mark…", "ignores Retry while…". `app` busy label and failed line. ★`m2` "Try again re-checks WebGL2: a failed retry says so and keeps focus, and once WebGL2 is back it reaches the title" |
| 7 | No parser (grep). ★`m2` "an old ?renderer=2d link and a saved view: 2d load 3D…" (Three chunk requested, `kind` '3d') |
| 8 | `lr` loading: "drops a run queued while loading…" and the `playPending` tests |
| 9, 10 | `lr` "auto-pauses…", "freezes the simulation…", "stays paused and says so when the view is restored…". `m2` context-loss test |
| 11 | `lr` "offers Redraw when the view is not restored in time", "goes straight to the Redraw offer on a second interruption in the same cycle". `app` Redraw first and focused. `m2` context-loss test |
| 12 | `lr` "Redraw rebuilds the view and keeps the same paused run, with the sim held until it is up". `m2` context-loss test, ★extended: score, distance, **following, saved** and steps equal before and after Redraw; one canvas |
| 13 | `lr` "starts the loss cycle again after a successful Redraw". ★`m2` context-loss test: a loss after the Redraw shows "Redrawing…" again (not the dialog), and a restore resumes play |
| 14, 15 | `lr` "shows the error screen when the Redraw build fails, and a later Retry brings back the same paused run". ★`m2` "a Redraw that cannot build shows the can't-start screen, and Try again brings back the same paused run" (sim held, dialog doesn't return, Resume focused) |
| 16 | Reload handler: `app` "offers Redraw first…, then Reload". The copy was reviewed. Not driven in E2E (a real reload) |
| 17 | `lr` "does not pause or leave the title screen when the view is lost there" |
| 18 | `lr` "rebuilds the view once, quietly, and the run carries on…" and ★"rebuilds the view quietly when a frame throws on the title, and Play still starts a run". `m2` "when the first 3D frame throws…" |
| 19 | `lr` "…second frame throw…", "…rebuild itself fails", M6 "stops the frame loop…". `app` "offers Reload with no status line for the generic error". ★`m2` "when 3D frames keep throwing after the one rebuild the game shows the generic error screen with Reload" (one rebuild warning, Reload focused, no Try again) |
| 20 | `lr` "does not use up the once-per-session frame rebuild" and "does not use up the Redraw after a context loss" |
| 21–24 | `lr` "Auto on Low is still too slow" (6 tests: no change, once at the next run, not again, retired notices ignored, cancelled by a manual level, once per session without storage) and the 3D renderer's `onTooSlow` tests |
| 25 | `settings.test` "…with no view field". ★"loads a pre-M9.975 record that still carries view, keeps every other field and drops view on the next save" (decision 16) |
| 26–29 | **Void** (decision 16). Replaced by the ★`settings.test` case above and the ★`m2` old-setting test (stored record loses `view` after a save) |
| 30, 31 | `Settings.test` "has no View group…" and the order test. ★`m2`: no View group and no 2D/3D radio in title Settings or pause Settings |
| 32 | `lowest` half: `lr` notice tests. `retired2d` half: void (decision 16) |
| 33 | `app` "shows the WebGL message as an alert dialog with Retry focused", "makes the title screen inert behind the error screen…", "does not resume the paused run behind the error screen on Escape/p" |
| 34 | `app` Redraw first and focused, Tab trap, inert pause menu, "does not resume the paused run behind the view-lost dialog on Escape/p". ★`m2`: Escape and P under the dialog leave the run, steps and focus unchanged |
| 35 | `app` "…focuses Resume once it closes". ★`m2`: Resume is focused after Redraw and after a Retry that follows a failed Redraw |
| 36, 37 | `lr` loading announcements and toast tests |
| 38 | Review: no new animation (the P10 cue's fade follows reduced motion and was checked locally) |
| 39–46, 50, 51 | Review and Measure (README Evidence). Re-checked by QA: `npm ls`, grep, build output |
| 47 | Typecheck, knip and unit all pass (above) |
| 48, 49 | `noPixi.guard.test.ts` (fixture case). QA's real planted file fails it (above) |
| 52 | Pins diff (above) |
| 54 | 0 built files mention pixi (above) |
| 55–59 | Review. `typecheck:e2e` passes. 57 (a)–(h) map to the `m2` rows above: (a) 3, (b) 6★, (c) 4, (d) 9–10, (e) 11–12, (f) 18, (g) 25★/30★, (h) 7★ |
| 60 | Run 52629884478, green on all 8 shards |
| 62, 63, 65, 67, 68 | Review (README, decisions). R5: the one `loop.trace` re-pin is judged expected (above, decision 15) |
| 66 | R2 ledger below |

## Defect ledger (R2)

| # | Milestone | Finder | Stage found | Severity | Area | Escaped-to | Description | Fix commit |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 1 | M9.975 | Game QA | QA | Minor | E2E coverage | — | PM 57(b) had no E2E. Nothing pressed Try again with WebGL 2 still off (failed line, announcement, focus kept), and nothing lifted the stub to reach the title | `e16ca71` |
| 2 | M9.975 | Game QA | QA | Minor | E2E coverage | — | PM 57(h) and 7 had no E2E: an old `?renderer=2d` link and a saved `view: '2d'` were not loaded anywhere, and no E2E checked that Settings has no View group on the pause screen | `e16ca71` |
| 3 | M9.975 | Game QA | QA | Minor | E2E coverage | — | PM 4/5 (load timeout) and 19 (generic error after the one rebuild) are marked [E2E] but had only unit tests. Added a held-chunk timeout test (also checks one canvas after a late chunk) and a keeps-throwing test | `e16ca71`, `d37b457` |
| 4 | M9.975 | Game QA | QA | Minor | E2E coverage | — | The context-loss E2E did not check followers or animals saved after Redraw (PM 12), Escape/P under the dialog (decision 12), focus on Resume (35), the cycle restarting after a Redraw (13), or a Redraw that fails (14–15). Extended it and added a failed-Redraw test | `e16ca71` |
| 5 | M9.975 | Game QA | QA | Minor | Unit coverage | — | Decision 16 (an old `view` field loads and is dropped) had no unit test; the existing test only saved a fresh record. Also added an explicit title-screen frame-throw rebuild test (PM 18 "during a run and on the title") | `e16ca71` |

QA's own test mistakes on the way, fixed before any result was used: the Reduced flashing control is a checkbox, not a switch (`2049a45`), and the `unroute` call in the timeout test (`d37b457`). Neither is a ledger defect.

## Stale tests updated

None. QA changed no existing assertion. The context-loss E2E's local `kept` read now also includes `following`, `saved` and `steps`. The score and distance checks it already made are unchanged.

## Notes and open questions

- **A restore, then another loss, goes straight to the dialog.** `ViewLoss.losses` resets only on `acceptRedraw`. After the browser restores the context by itself, the next loss in the session opens the dialog instead of "Redrawing…". This matches PM 11 ("a second loss in the same cycle") and the behaviour at `de9d72a`, and the E2E relies on it. It is not a defect, but "cycle" only ends on a Redraw, which the copy doesn't spell out.
- `bootThree`'s debug-only `await import('./diagnostics')` is not raced with the abort. A late finish is still destroyed by `loadRenderer` (unit-tested), so a timed-out load can't leave a second view.

## Not verified

- Real devices: a browser with hardware acceleration really off, a mobile GPU dropping the context under memory pressure, and screen readers (VoiceOver and NVDA) reading the alert dialogs. Covered only by jsdom roles and announcements and by CI's SwiftShader.
- Auto that is still too slow on Low (`notice.lowest`) is unit-only. CI can't make 3D Low too slow on purpose without stubbing the frame-time monitor.
- The `VIEW_LOSS.LOST_FINAL_MS` timer path to the dialog (no restore in time) is unit-only. The E2E reaches the dialog by a second loss.
- A timed-out load whose view is already half-built (canvas attached) is unit-tested (`ld`, `boot.test`). The E2E holds the chunk before any canvas exists.
- Reload actually reloading the page and keeping saved progress (PM 16) was reviewed, not driven.
