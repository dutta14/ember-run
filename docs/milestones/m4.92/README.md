# M4.92 Public source + cloud CI: summary

**Status:** ✅ Shipped. The repository is public at [dutta14/ember-run](https://github.com/dutta14/ember-run) and GitHub Actions is green. [CI run 51240380175](https://github.com/dutta14/ember-run/actions/runs/51240380175) on `f4b472c` covers the following: typecheck, 928 unit tests, production build, and 126 E2E tests across 8 shards. Every test passed on its first attempt, with no retries, in about 31 minutes. Nothing is deployed: no GitHub Pages, no release and no build artifacts.

**Owner asks:**
- "this time I want you to look at all failures across all shards, fix them, and get it to green in the next run"
- "there should be no flaky tests in the suite"

## What CI runs

- **`build` job:** `npm ci`, `typecheck` (app and scripts), Vitest, `vite build`.
- **`e2e` job:** 8 Playwright shards, 1 worker each, 60-minute timeout, Chromium on GitHub-hosted Ubuntu runners (software WebGL). A `grep` input on `workflow_dispatch` runs a subset on any branch.
- **Rules:**
  - E2E never runs locally. `playwright.config.ts` refuses to start outside a GitHub-hosted runner.
  - One retry, used only to sort failures: a test that needs it is **flaky**, and `failOnFlakyTests` fails the run.
  - No screenshots are committed. Failure screenshots and traces stay in the runner.

## Test infrastructure added

GitHub's runners render High at 1280×720 at about 0.3–1 fps, so the whole suite was rebuilt to read the sim per step instead of per frame:

- **`?debug=1&catchup=1`:** up to 240 sim steps per frame, covering up to 4 s of frame time, so the sim keeps real time. Presentation (camera, fades, animation) advances by the same real frame time. The player-facing 0.1 s animation cap (`RENDER.MAX_ANIM_DT`) moved from both renderers into the loop.
- **`__ember.onStep(fn)`:** a debug hook that runs after every sim step. Tests set up scenarios and record outcomes on the exact step. A pause raised inside it stops the frame's remaining steps. Taps that depend on where the run starts are installed on the title, before Play, so every run takes the same sim path.
- **`__ember.announceQueue()`:** the announcer queue, for failure diagnostics.
- **Recorders:** toasts by stack row key, announcements, and the meadow and firebreak labels, recorded as they change, not polled.

## Real bugs found by cloud E2E

| Bug | Fix |
| --- | --- |
| The How to play bottom sheet scrolled by 22 px on a 430×860 phone | Sheet cap `min(70dvh, 560px)` → `min(75dvh, 600px)` ([decision](../../design/decisions.md)) |
| The screen-reader announcer dropped a message when the next arrived within 50 ms (slow or stalled frames): "Sparks jumped the gap" and "The fire stopped at your firebreak" were never read | `Announcer` queues pending messages in order instead of cancelling them; regression test |
| The 2D renderer threw in `updateShimmer` when it was created mid-run with the fire on screen (3D→2D context-loss fallback) | Guard `playfield.filters` being `undefined` |
| Title flyouts kept a position computed with the fallback font; once Manrope loaded, How to play could extend past 1280×720 | `Flyout` re-places itself after `document.fonts` loads |
| The "fire stopped" callout was decided once per rendered frame, so a stall shorter than one long frame was missed | `FireWatch.step` runs after every sim step; the loop flushes its cues once per frame; regression test |

## Test bugs fixed (classes, not one-offs)

- **Node-side reads of moments that pass quickly:** one CI frame can carry 4 s of sim. Followers, the owlet badge and Drop taps are now captured or paused on the exact step.
- **Taps installed after Play:** a stalled runner can run 20 s of sim first. The stream, stop-in-the-open, dash, heat and backburn-heat taps now run from step 0.
- **Absolute vs relative sim waits:** for example, `waitSim(3)` meant "until t > 3 s".
- **Test-held state never released:** the re-pick lock was held at 1.5 s while the test laid a drift.
- **A detector that measured the wrong thing:** toast re-mounts were matched by toast type instead of row key.

Every fix was proven headless (Vitest replays of the same seeded path) or with a targeted CI run on a branch before it reached `main`.

## Open items

- **Suite speed:** 144 minutes of test time; about 31 minutes on 8 shards. Fixed next in [M4.93 Fast E2E](../../ROADMAP.md), before the M5–M12 architecture work.
