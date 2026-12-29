# Ember Run — M9.975 Product Spec: Retire the 2D renderer

Source of truth for *how*: [`architecture.md`](architecture.md) (starting point §1, one renderer and three failure states §2, proof that 3D is unchanged §3, work packages §4, E2E §5, docs §6, out of scope §7). Decisions: [`decisions.md`](decisions.md) (1–8, settled). Architecture guide: [tech.md §5.5](../../design/tech.md). This doc owns **what must be true at the end and how we prove it**.

Roadmap row: [ROADMAP.md, M9.975](../../ROADMAP.md). **There is one renderer, 3D. When it can't start, can't come back or can't keep up, the player is told plainly what happened and what to do, and never gets a blank screen or a lost run that could have been kept.** Everything that existed only for the 2D view is deleted. The 3D game, the sim and the audio don't change.

Its users:
- **players on weak or old devices, or browsers without WebGL 2**, who used to get 2D silently and now get a message that says what the device needs and how to fix it;
- **players mid-run when the GPU context is lost** (a backgrounded tab on a phone, a driver reset), whose run must survive;
- **players who chose View: 2D**, who lose the setting and must be told once, not left with a game that suddenly looks different;
- **keyboard and screen-reader players**, for whom every new or changed screen takes focus and announces itself;
- **the developer**, whose tests and CI move from the 2D harness to 3D Low and must stay green and fast.

Verification tags (each criterion has at least one):

| Tag | Meaning |
| --- | --- |
| **[Unit]** | Vitest, local (`npm run test:run -- --maxWorkers=3`). New or rewritten: `rendererHost`, `viewLoss`, `createRenderer`/`loadRenderer`, `settings`, the UI components in `Overlays.tsx` and `Settings.tsx`, the no-pixi guard. Pinned (architecture §3): `render/three/renderParity.test.ts`, `audio/audioParity.test.ts`, `config/valuePins.test.ts` and `valuePins.moved.test.ts` (3D rows), `sim/world.test.ts` GOLDEN, `game/loop.trace.test.ts` (`9975fc25`), `game/lateGame.parity.test.ts` |
| **[E2E]** | Playwright in GitHub CI only, **never locally**. Type-checked locally (`npm run typecheck:e2e`); a subset is checked with `gh workflow run ci.yml --ref game/m9.975 -f grep="m2-renderer"`, then the full suite on the PR, only when the owner allows a push |
| **[Measure]** | `npm run build` and `gzip -9` of the 3D load path (tech.md's method), `npm ls`, `grep`, `wc -l`, CI job durations, `git diff`/`git log -p` against WP-0 (`de9d72a`, main at kickoff) |
| **[Review]** | Diff or doc check in code review and the QA report. `npm run typecheck`, `npm run typecheck:studio`, `npm run typecheck:e2e` and `npm run knip` pass after every WP |

**Pinned means pinned.** The tests listed under [Unit] as pinned, plus `sim/terrainParity.test.ts`, `biomes/pine.parity.test.ts` and `game/rareBranches.parity.test.ts`, pass with their kickoff values after every WP. Only the 2D rows of `valuePins.moved.test.ts` are deleted; no 3D hash or value is edited. `git diff de9d72a -- src/sim` is empty. A pin failure is an R5 row and stops the work; it is never re-pinned in M9.975.

---

## 1. Goal

Every player gets the 3D game or a clear, actionable message, never a blank screen and never a silently different view, while the 2D renderer and everything that existed only for it are gone.

## 2. User stories

1. As a **player whose browser has no WebGL 2**, I want a full-screen message that tells me what the game needs and the two things I can try (update the browser, turn on hardware acceleration), with a button to try again, so I'm not staring at a blank page wondering whether the game is broken.
2. As a **player on a slow connection or a flaky GPU**, I want a 3D load that fails or times out to show the same message with a retry, so one bad load isn't the end.
3. As a **player whose phone backgrounded the tab mid-run**, I want the run to pause by itself, tell me it's redrawing, and come back with my run exactly where I left it.
4. As a **player whose view can't come back on its own**, I want one button that redraws the view and keeps my run, and a Reload as a last resort, so I lose the run only if I choose to.
5. As a **player whose GPU rejects the first frame**, I want the game to quietly try once more before giving up, and if it does give up, to tell me and offer a reload.
6. As a **player on a device too slow even on Low**, I want the game to keep playing on Low and tell me once that this is the lowest level, so I understand why it's choppy.
7. As a **player who chose View: 2D**, I want the game to start on Low (the lightest view) and tell me once that the 2D view is gone, so the change doesn't feel like a bug.
8. As a **keyboard or screen-reader player**, I want each of these screens and notices to take focus or be announced, and to be operable without a mouse.
9. As the **developer**, I want the E2E specs that used 2D as a cheap harness to run on 3D Low with the suite still green and its CI time reported, and a guard that fails if Pixi ever comes back.
10. As the **research lane**, I want decisions, defects, effort and pin failures recorded in fixed formats (R1, R2, R3, R5) as they happen.

## 3. Acceptance criteria

### 3.A Baseline (WP-0)

1. Before any code change, the README's Evidence records at `de9d72a`: the `gzip -9` total of the 3D load path (`index` + `ThreeRenderer` + its dependent chunks) and of the 2D load path; the unit file and test counts; the duration of each of the 8 E2E shards and the total E2E wall time from main's run [52606264510](https://github.com/dutta14/ember-run/actions/runs/52606264510); the line and file count of `src/render/pixi/` and `src/config/look/pixi/` (46 files, 5,874 lines at kickoff); `wc -l` of `rendererHost.ts`, `createRenderer.ts`, `viewLoss.ts`, `settings.ts`, `Settings.tsx`, `loop.ts` and `ThreeRenderer.ts`. **[Measure]**
2. Every pinned test in the header passes at `de9d72a`, recorded in the README. **[Unit]** + **[Measure]**

### 3.B Start-up: one renderer (WP-1)

3. At boot the game probes WebGL 2 once. With no WebGL 2 it shows the error screen (kind `webgl`) and **never requests the Three chunk** (no `ThreeRenderer` request in the network log). **[Unit]** + **[E2E]**
4. With WebGL 2, the 3D renderer loads under `RENDER3D.LOAD_TIMEOUT_MS`. If the chunk fails to download, `ThreeRenderer.create` throws, or the timeout fires, `loadRenderer` rejects and the host shows the error screen (kind `webgl`). On a timeout the half-built view is aborted and its canvas removed, so the page holds no game canvas behind the error screen. **[Unit]** + **[E2E]** (chunk route aborted)
5. The error screen replaces the blank stage in every failure in criteria 3–4: at no point after boot does the page show only the empty stage with no title, game or error screen (asserted in E2E by the error heading being visible within the load timeout plus 5 s). **[E2E]**
6. **Retry** re-probes WebGL 2 and, if it passes, starts a fresh 3D load with the loading pill as today (`loading.view3d` after `LOADING.LOADING_SHOW_MS`, `loading.view3dSlow` after `LOADING.LOADING_SLOW_MS`). On success the error screen closes and the title screen (or the held run, criterion 15) appears. On failure the error screen stays, focus returns to Retry and the failure is announced (criterion 33). Retry can be pressed any number of times; a stale load from an earlier press is dropped by sequence number, as today. **[Unit]** + **[E2E]**
7. `?renderer=` is not read anywhere. An old `?renderer=2d` or `?renderer=3d` link loads 3D exactly as with no parameter (decision 5). **[Unit]** (`parseRendererParam` deleted; `grep -rn "renderer=" src` finds no parser) + **[E2E]**
8. Pressing Play while the 3D view is still loading still queues the run until the view is up (`playPending`), unchanged. If that load then fails, the queued run is dropped, `playPending` clears and the error screen shows. **[Unit]**

### 3.C Context loss (WP-1)

9. When the WebGL context is lost during a run, the run auto-pauses and the status pill shows `view.lost`; `view.lost.sr` is announced once. Unchanged from today. **[Unit]** + **[E2E]**
10. If the browser restores the context before `VIEW_LOSS.LOST_FINAL_MS`, the pill shows `view.restored` for `VIEW_LOSS.RESTORED_SHOW_MS`, `view.restored.sr` is announced, and the run stays paused with the same score, distance and animals saved. **[Unit]** + **[E2E]**
11. A second loss in the same cycle, or no restore within `VIEW_LOSS.LOST_FINAL_MS`, opens the view-lost dialog. It has exactly two buttons: **Redraw** (`view.lostFinal.redraw`, primary, first) and **Reload** (`view.lostFinal.reload`, secondary). No button mentions 2D. **[Unit]** + **[E2E]**
12. **Redraw** closes the dialog, clears `viewLost`, destroys the lost view and builds a fresh 3D view with the sim held: the world is not reset, no sim step runs while no view is installed, and the frame clock restarts on install so the sim doesn't catch up. After Redraw the run is still paused with the same score, distance, animals saved and run time as before the loss (decision 6). **[Unit]** + **[E2E]**
13. After a successful Redraw the loss count is reset (`acceptRedraw`), so a later loss in the same session starts at criterion 9 again, not straight at the dialog. **[Unit]**
14. If the Redraw build throws or times out, the error screen (kind `webgl`) shows with Retry; the dialog does not reappear. **[Unit]**
15. A successful Retry after a failed Redraw restores the held run, paused, with the same score and distance (the world is never reset by the host). **[Unit]**
16. **Reload** reloads the page. Settings and saved progress (best score, objectives) survive because they are already in storage; the run in progress does not, and the copy says so (§4). **[Unit]** (handler) + **[Review]** (copy)
17. A context loss on the title screen or the run-over screen follows the same states; there is no run to pause, Redraw rebuilds the view behind that screen, and the screen stays as it was. **[Unit]**

### 3.D A 3D frame throws (WP-1)

18. The first time in a session that a 3D frame throws, the host logs one `console.warn`, destroys the view and rebuilds 3D in place through the same path as Redraw. The run is held, not reset and not paused by the host, and continues once the new view is up. No error screen and no notice show; the loading pill shows only if the build takes longer than `LOADING.LOADING_SHOW_MS` (decision 7). **[Unit]** + **[E2E]**
19. A second frame throw in the same session, or a throw or timeout of the rebuild itself, shows the error screen (kind `generic`) with Reload. The host never rebuilds more than once per session for frame throws. **[Unit]** + **[E2E]**
20. A Redraw after context loss (criterion 12) does not use up the once-per-session frame-throw rebuild, and vice versa. **[Unit]**

### 3.E Too slow on Low (WP-1)

21. `onFallbackRequest` is renamed `onTooSlow`. The 3D renderer calls it at most once per renderer instance, only when Graphics is Auto and the Auto tier is already Low. **[Unit]**
22. On `onTooSlow` the host changes nothing about the view or the settings: Graphics stays Auto, the tier stays Low, no renderer is swapped and nothing is saved. It queues `notice.lowest` unless `emberrun.notices` already lists `lowest`. **[Unit]**
23. If the player picks a manual Graphics level (High, Medium or Low) before the queued `notice.lowest` is shown, the notice is cancelled and not marked as shown. **[Unit]**
24. With a manual Graphics level, `onTooSlow` is never called and no notice is queued. **[Unit]**

### 3.F Settings: the View setting goes, `view: '2d'` migrates (WP-1, decision 4)

25. `Settings` has no `view` field; `DEFAULT_SETTINGS` has no `view`; the settings version stays `v: 1` (the engineer confirms in `settings.ts` that unknown fields are already tolerated, and records it in `decisions.md`). **[Unit]** + **[Review]**
26. Loading a stored record with `view: '2d'` sets `quality: 'low'` whatever the stored quality was, and queues `notice.retired2d` unless `emberrun.notices` already lists `retired2d`. **[Unit]**
27. Loading `view: '3d'`, `view: null`, a missing `view` or any other value keeps the stored quality and queues nothing. **[Unit]**
28. The stored record is rewritten without `view` (and with `quality: 'low'` after a migration) at the first of: any settings save, or the moment `notice.retired2d` is shown. Until then the stored record is left as it was, so a player who closes the game before starting a run is migrated and notified on the next launch instead. After the rewrite, `emberrun.settings` contains no `view` key. **[Unit]**
29. Every other stored setting (reduced motion, reduced flash, sound, the four volumes, vibration) survives the migration unchanged. **[Unit]**
30. The Settings screen (title and pause) has no View group: no `View` legend, no 3D/2D radios, no `settings.view.*` text. The Graphics group is never disabled or `aria-disabled`, and its description is always `settings.graphics.desc`. "Now: {tier}" shows whenever Graphics is Auto and a tier is known. **[Unit]** + **[E2E]**
31. The keyboard order of the Settings screen is the old order with the View radios removed; Graphics is followed directly by whatever followed View. **[Unit]** + **[Review]**

### 3.G One-time notices

32. `notice.lowest` and `notice.retired2d` each show **at most once per install**, recorded in `emberrun.notices` (comma-separated, existing format) at the moment they are shown. Each shows as an info toast with its `.sr` text announced through the existing announcer queue (`Feedback.notice`). **[Unit]**
    - Both show **at the start of the next run** (`showPendingNotice` at run start, as today), never mid-run and never on the title screen.
    - At most one notice shows per run start. If both are pending, `retired2d` shows first and `lowest` at the following run start.
    - With storage unavailable, a notice shows at most once per session.
    - The old `fallback2d` and `fallbackSlow` entries in `emberrun.notices` are left in place and ignored.

### 3.H Focus and announcements

33. **Error screen** (`webgl` and `generic`): `role="alertdialog"`, `aria-modal="true"`, labelled by its heading and described by its body. On open, focus moves to the only button (Retry or Reload). The stage, HUD, touch controls, title and pause content behind it are `inert`. Escape does nothing (the screen can't be dismissed except by its button). After a failed Retry, focus returns to Retry and `error.webgl.retryFailed.sr` is announced once per press. **[Unit]** + **[E2E]** (Retry focused)
34. **View-lost dialog:** the same roles and inert background. On open, focus moves to Redraw. Tab and Shift+Tab move between Redraw and Reload and never reach content behind it. Escape does nothing. Enter and Space activate the focused button. **[Unit]** + **[E2E]**
35. After Redraw succeeds during a run, focus moves to the pause menu's first button (Resume), and `view.restored.sr` is announced. On the title or run-over screen, focus moves to that screen's primary button. **[Unit]**
36. While a rebuild is in flight (Redraw, Retry, or the frame-throw rebuild), `loading.view3d.sr` is announced once if the pill shows, and `loading.done.sr` when the view is up, as today. No announcement says "2D". **[Unit]**
37. The two notices' toasts are not focusable and don't move focus; their `.sr` text is the only announcement. **[Unit]**
38. Reduced motion and reduced flash behave as at `de9d72a` on every screen above (no new animation is added). **[Review]**

### 3.I Delete 2D (WP-2, decision 3)

Each item is deleted, not kept behind a flag, and each removal is listed in the README's Evidence and covered by a row in `decisions.md` (decision 3 or a new row). **[Review]** + **[Measure]**

39. `src/render/pixi/` and `src/config/look/pixi/` (with their `.meta.ts` files and the 2D parity test `render/pixi/renderParity.test.ts`) do not exist. **[Measure]** (`ls` fails)
40. `pixi.js` is uninstalled: absent from `package.json` and `package-lock.json`, and `npm ls pixi.js` prints no package. **[Measure]**
41. `createRenderer.ts` keeps only `probeWebGL2` and the 3D load with its timeout and abort; `RendererParam`, `parseRendererParam`, `RendererChoiceInput`, `RendererChoice`, `selectRenderer`, `create2d` and `LoadedRenderer.notice` are gone. **[Review]**
42. `RendererKind`, `GameRenderer.kind` and every `kind === '2d'`/`'3d'` branch are gone from `render/types.ts`, `diagnostics.ts`, `game/debugHook.ts`, `rendererHost.ts` and the UI. The store has no `view`, `rendererKind` or (if nothing else reads it) `webgl2` field. Where a diagnostic needs a renderer name it is the literal `'3d'`, recorded. **[Review]** + **[Unit]** (`debugHook.guard` passes)
43. `RendererHost` has no `sessionFallback`, `viewChosen`, `forced2d`, `slowFallbackPrev`, `setView` or `continueIn2d`; `RendererFactory` has no `choose`. `GameActions` has no `setView` or `continueIn2d`; it has `redraw`. `ViewLoss.accept2d` is gone. **[Review]**
44. The copy keys `settings.view`, `settings.view.*`, `settings.graphics.only3d`, `notice.fallback2d`, `notice.fallback2d.sr`, `notice.fallbackSlow`, `notice.fallbackSlow.sr` and `view.lostFinal.cta` are deleted from `copy.ts`. **[Unit]** (copy key test) + **[Review]**
45. `config/registry.ts` lists no 2D module; the 2D rows of `valuePins.moved.test.ts` are deleted; the pixi paths and rules are gone from `inline.guard`, `ratchet.guard`, the layering guards and `debugHook.guard`; `criticalBoot.test`, `loadRenderer.test` and `createRenderer.test` cover only 3D. The 2D-fallback tests are deleted with the code they covered. **[Review]**
46. `grep -rniE "pixi|renderer=2d|'2d'|fallback2d|continueIn2d|forced2d|sessionFallback" src studio e2e scripts` finds only `getContext('2d')` measurement canvases and other non-renderer uses, each listed in the README with the reason it stays. **[Measure]**
47. `npm run typecheck`, `npm run knip` and the full unit suite pass. **[Unit]** + **[Measure]**

### 3.J No-pixi guard (WP-2)

48. A guard test fails if any file under `src/`, `studio/` or `e2e/` imports `pixi.js`, `pixi` or a `pixi.js/*` subpath (static or dynamic import), or if `package.json` lists `pixi.js` in any dependency group. **[Unit]**
49. The guard is shown failing on a planted import in a fixture, in the same way as the layering guards, and the fixture stays as its test case. It replaces the pixi rules in the three layering guards. **[Unit]**

### 3.K Studio and scripts (WP-3)

50. The studio's `TWO_D` filter in `src/studio-api/registry.ts` and its test cases are gone. The tunables the studio lists equal the kickoff list minus the deleted 2D keys, checked by a test or a recorded diff. `npm run typecheck:studio` and the studio tests pass. **[Unit]** + **[Measure]**
51. `scripts/m2-shots.mjs`, `scripts/m3-qa.mjs` and `scripts/m4-t1-shots.mjs` have no 2D mode or `renderer=2d` URL; they still run their 3D modes (checked once locally by the engineer, no images committed). **[Review]**

### 3.L Pins and bundle

52. Every pinned test (header) passes unchanged after every WP; `git log -p de9d72a.. --` on each pinned file shows no change to a pinned value. **[Unit]** + **[Measure]**
53. The 3D load path's `gzip -9` total at ship is equal to or smaller than WP-0. **[Measure]**
54. No built chunk contains Pixi: `grep -il pixi dist/assets/*.js` is empty, and the build has no 2D chunk. **[Measure]**

### 3.M E2E (WP-4, decision 8)

55. `e2e/helpers.ts`: no `renderer=2d` docs or option, no `view` in `DEFAULT_SETTINGS`; `open` defaults to 3D Low; `open2d` (`m496-ui`) is replaced by `open`. **[Review]** + `npm run typecheck:e2e`
56. The 2D-only assertions are deleted: `m2-renderer` (2D selection and fallback, `?renderer=2d`), `m6-lifecycle` (3D↔2D switching), `m37-visual` ("2D still plays"), `m45-fidelity` (`?renderer=2d` with no overlay). **[Review]**
57. `m2-renderer` gains these cases, each on a fixed seed, waiting on game state, no screenshots:
    - (a) WebGL 2 disabled (init script makes `getContext('webgl2')` return null): the error heading is visible, Retry is focused, the Three chunk is never requested, and the page logs no uncaught error;
    - (b) with (a)'s stub switchable by a page flag, lifting it and pressing Retry reaches the title screen;
    - (c) the Three chunk's request aborted: the error screen shows with Retry;
    - (d) a forced context loss (`WEBGL_lose_context.loseContext()`) mid-run pauses the run and shows "Redrawing…"; `restoreContext()` shows "View restored";
    - (e) a second loss opens the dialog with Redraw focused; Redraw brings the view back with the same score and distance;
    - (f) the first 3D frame forced to throw rebuilds the view with one warning and no error screen, and the run continues;
    - (g) a saved `view: '2d'` loads 3D at Graphics Low, Settings shows no View group, and the `notice.retired2d` toast shows at the first run start and not at the second;
    - (h) `?renderer=2d` loads the Three chunk and plays.
    **[E2E]**
58. `m1-core`, `m3-feel`, `m4-weather`, `m35-visual`, `m36-title`, `m49-embers`, `m49-physics` and `m496-ui` run on 3D Low with their assertions otherwise unchanged. An assertion that only checks a sim rule moves to a Vitest test that replays the seed headless; the README lists each move (spec, test name, new unit test). No assertion is loosened to pass on 3D; a failure is a stale test (cite the decision) or a bug. **[E2E]** + **[Unit]** + **[Review]**
59. `m494-calm-scene` changes only its "Low covers the fallback path" comment. **[Review]**
60. The full E2E suite passes on all 8 shards on the PR's final CI run. **[E2E]**
61. The README records each shard's duration and the total E2E wall time from main's run and the PR's final run, with the deltas. If any shard is more than 25% slower than today's slowest shard, shards are rebalanced (move a heavy spec or split one) and the rebalance is recorded. The suite stays under the 10-minute budget (M4.93) per shard. **[Measure]**

### 3.N Docs (WP-5)

62. The live docs in architecture §6 describe one 3D renderer and the three failure states: `docs/design/tech.md` (§5.5 and the renderer, fallback, failure, test and module-map sections), `AGENTS.md` (the hub rule and "2D as the cheap E2E path" in the game QA rules), `docs/design/presentation.md`, `refuges.md`, `modes.md`, `systems.md`, `kernel.md`, `docs/STUDIO_ROADMAP.md`, the later rows of `docs/ROADMAP.md` (M10, M12 and others that mention a 2D budget or path) and a `docs/design/decisions.md` log entry. **[Review]**
63. `grep -rniE "2D|2d|Pixi|pixi" docs --exclude-dir=milestones --exclude-dir=studio-milestones` hits are each listed in the README with why they stay (history, a "no 2D" statement, an unrelated use). `git diff de9d72a -- docs/milestones` touches only `docs/milestones/m9.975/`. **[Measure]** + **[Review]**
64. The README's Evidence lists every removal (criteria 39–46, 50–51) and every WP-0 and ship number (criteria 1, 53, 61). **[Review]**

### 3.O Research records (R1, R2, R3, R5)

65. **R1:** every row in `decisions.md` uses `# | Decision | Options considered | Why | Raised by | Kind | Supersedes`, with **Raised by** and **Kind** from the R1 vocabularies. Every removal (no-dead-code rule) is covered by a row. **[Review]**
66. **R2:** `qa-report.md` has a defect ledger table with one row per defect found in M9.975: milestone, finder, stage found, severity, area, escaped-to, fix commit. If none, the table says so. **[Review]**
67. **R3:** the README records start and end dates, owner hours (estimate), number of agent sessions, models used, and number of review/fix loops. **[Review]**
68. **R5:** every GOLDEN, trace, parity or value-pin failure during M9.975 is a row in `decisions.md`: which test, the triggering change, real regression or expected re-pin (in M9.975, always regression), and the fix commit. If none occurred, `decisions.md` says so. **[Review]**

## 4. Content spec

The copywriter owns the final wording ([architecture §2](architecture.md#2-after-one-renderer-three-failure-states)). Tone: calm, plain, specific, never blaming the player or their device; no "WebGL" jargon in the body beyond the one word a player may need to search for; no exclamation marks; no mention of a 2D view except in `notice.retired2d`. Every string lives in `copy.ts`. Draft wording below is a starting point, not final.

| Key | Status | Where and purpose | Constraints | Draft |
| --- | --- | --- | --- | --- |
| `error.webgl.heading` | keep (may edit) | Error screen heading when 3D can't start | ≤ 40 chars | "The forest can't be drawn here" |
| `error.webgl.body` | rewrite | What the game needs and the two fixes, in order of likelihood | ≤ 140 chars; names updating the browser and turning on hardware acceleration | "Ember Run needs WebGL 2. Update your browser, or turn on hardware acceleration in its settings, then try again." |
| `error.webgl.retry` | keep | Retry button | ≤ 16 chars, a verb | "Try again" |
| `error.webgl.retryFailed.sr` | **new** | Announced after a Retry that fails again (criterion 33) | ≤ 100 chars, screen-reader only | "Still can't draw the forest. Check your browser settings and try again." |
| `error.generic.*` | keep | Second frame throw (criterion 19) | unchanged | — |
| `view.lost`, `view.lost.sr`, `view.restored`, `view.restored.sr` | keep | Status pill and announcements during and after a loss | unchanged | — |
| `view.lostFinal.heading` | keep (may edit) | Dialog heading | ≤ 40 chars; "3D" may go, since there is only one view | "The view couldn't restart" |
| `view.lostFinal.body` | rewrite | Explains Redraw keeps the run and Reload doesn't | ≤ 140 chars; must say the run is kept by Redraw and saved progress is safe either way | "Redraw to pick up where you left off. Reload starts fresh. Your saved progress is safe either way." |
| `view.lostFinal.redraw` | **new** | Primary button | ≤ 16 chars, a verb | "Redraw" |
| `view.lostFinal.reload` | keep | Secondary button | unchanged | "Reload" |
| `notice.lowest` | **new** | Toast when Auto is on Low and still slow | ≤ 48 chars (toast) | "Running at the lowest graphics level" |
| `notice.lowest.sr` | **new** | Its announcement | ≤ 120 chars; says the game may run slowly on this device | "Graphics are at the lowest level for this device. The game may still run slowly." |
| `notice.retired2d` | **new** | Toast after migrating `view: '2d'` | ≤ 48 chars | "The 2D view is gone. Now on Low graphics" |
| `notice.retired2d.sr` | **new** | Its announcement | ≤ 120 chars; says where to change it | "The 2D view has been retired. You're on Low graphics, which you can change in Settings." |
| `settings.view*`, `settings.graphics.only3d`, `notice.fallback2d*`, `notice.fallbackSlow*`, `view.lostFinal.cta` | **delete** | — | — | — |

`loading.view3d*` and `loading.done.sr` stay; their keys may keep "3d" in the name.

**No analytics.** The game sends no telemetry; the debug hook and diagnostics carry the state tests need (`viewLost`, `error`, the renderer's tier). No new diagnostics field is required beyond what E2E criterion 57 reads; if one is, it goes in the diagnostics contract (tech.md §5.9).

## 5. Edge cases

| Case | Required behaviour |
| --- | --- |
| No WebGL 2 at boot | Error screen `webgl`; Three chunk never requested (criterion 3) |
| 3D chunk fails or times out | Error screen `webgl`; half-built view aborted (criterion 4) |
| Retry pressed repeatedly | Latest load wins; stale loads destroyed; focus stays on Retry (criteria 6, 33) |
| Retry while the probe still fails | Screen stays; failure announced (criteria 6, 33) |
| Play pressed while loading, then load fails | Queued run dropped; error screen (criterion 8) |
| Context lost and restored quickly | Paused, "View restored", run kept (criterion 10) |
| Second loss, or no restore in time | Dialog: Redraw \| Reload (criterion 11) |
| Redraw fails | Error screen `webgl`; Retry keeps the held run (criteria 14, 15) |
| Context lost again after a successful Redraw | Cycle starts again at "Redrawing…" (criterion 13) |
| Context lost on title or run-over | Same states, no run to pause (criterion 17) |
| First frame throws | Silent rebuild, run continues (criterion 18) |
| Second frame throw, or rebuild fails | Error screen `generic` (criterion 19) |
| Auto on Low still too slow | Stays on Low; `notice.lowest` once per install at next run start (criteria 21–22, 32) |
| Player picks a manual level before `notice.lowest` shows | Notice cancelled, not marked shown (criterion 23) |
| Saved `view: '2d'` | Low plus `notice.retired2d` once (criterion 26) |
| Saved `view: '2d'` and quality `high` | Becomes Low (criterion 26) |
| Saved `view: '3d'` or `null` | Dropped silently (criterion 27) |
| Migrated player quits before a run | Migrated and notified next launch (criterion 28) |
| Both notices pending | `retired2d` this run start, `lowest` the next (criterion 32) |
| Storage unavailable | Settings and notices per session (criterion 32) |
| Old `?renderer=2d` link | 3D as normal (criterion 7) |
| Old `fallback2d`/`fallbackSlow` in `emberrun.notices` | Ignored (criterion 32) |
| Reduced motion / reduced flash | Unchanged (criterion 38) |

## 6. Out of scope

| Item | Why |
| --- | --- |
| A graphics tier below Low | M12 may add one; until then Low plus a notice is the floor |
| Any change to the 3D look, the sim or audio | Architecture §7; the pins prove it |
| Rewriting frozen milestone records | They keep their 2D history (README Out) |
| A settings version bump | Old fields are tolerated (criterion 25) |
| Detecting WebGL 2 being turned on without Retry | The player presses Retry; no polling |
| Saving a run in progress across a Reload | Not built; the dialog copy says Reload starts fresh |
| CI tuning beyond shard rebalancing | Architecture §7 |
| Telemetry for failure rates | The game has no telemetry; research requests open none |

## 7. Open questions

None blocking. For the architect to confirm in the design or copy pass:
- **Q1.** Criterion 6 makes Retry re-probe WebGL 2 (architecture §2 says only "retry"). Without a re-probe, a player who turned on hardware acceleration in another tab could never get past the screen without a reload.
- **Q2.** `error.webgl.retryFailed.sr` (criterion 33) is a key not in architecture §2's list. Without it a failed Retry is silent to a screen reader, because the open alertdialog doesn't announce itself again.
