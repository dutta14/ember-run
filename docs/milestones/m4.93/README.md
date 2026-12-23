# M4.93 Fast E2E: summary

**Status:** ✅ Shipped. The full CI run on GitHub-hosted runners went from **31 minutes to about 9**, and total test time from 141 to 25 minutes. Two consecutive full runs were green on every shard with no retries and no flaky tests: [51253657682](https://github.com/dutta14/ember-run/actions/runs/51253657682) and [51255662748](https://github.com/dutta14/ember-run/actions/runs/51255662748). Unit tests: 937 (+9).

**Owner ask:** "Yes this is more like 4.93, let's fix this first. Solves a big pain point for dev journey."

## Where the time went (measured on CI, 1280×720)

A probe spec timed each renderer on the real runner before anything changed:

| View | Page ready | One frame | One `click()` | Start a run | 40 s of sim, fast-forwarded |
| --- | --- | --- | --- | --- | --- |
| 3D High | 5.3 s | 2.8 s | 24 s | 26 s | 6.1 s |
| 3D Low | 3.1 s | 1.0 s | 7 s | 8 s | 1.3 s |
| 2D | 0.8 s | 0.3 s | 2.6 s | 4.8 s | 1.0 s |

Every Playwright action waits on frames, and almost every test ran at High while waiting for sim moments in real time.

## What changed

- **Debug fast-forward:** `__ember.advance(seconds, { until, pause })` runs the frame body without drawing, in catch-up-sized chunks. That covers steps, `onStep` taps, autopilot, feel, HUD, toasts, announcements and run over. The frame clock moves on by the sim time run, so feedback timers see the time pass. Debug only; unit tests show it reaches the same world as playing frame by frame. E2E helpers: `fastForward` and `fastForwardUntil`. The predicate runs in the page on every step.
- **Cheapest view that proves the point:**
  - `open` defaults to Low.
  - The Playwright project draws at half resolution (`deviceScaleFactor: 0.5`); CSS layout and viewports are unchanged.
  - UI, layout, keyboard, a11y and audio checks use the 2D view.
  - High only where a High-only feature or the tier itself is under test.
- **Tests that only checked sim rules moved to Vitest:** cruise speed, wading speed, backburn heat and air pickup now replay seed 1 headless in `src/sim/world.test.ts`, with the same thresholds.
- **Shared journeys:** the seed-1 stay run in m45 is one serial run for the stream, toast stack, sheltering and banked markers.
- **Fixed sleeps removed:** `waitForTimeout` calls were replaced with conditions or drawn frames.

## Spec time (minutes of test time, before → after, run 51255662748)

| Spec | Before | After |
| --- | --- | --- |
| m35-visual | 27.9 | 8.3 |
| m36-title | 22.3 | 2.0 |
| m37-visual | 16.2 | 5.4 |
| m45-fidelity | 14.6 | 1.6 |
| m2-renderer | 12.5 | 2.1 |
| m1-core | 8.8 | 0.6 |
| m49-embers | 8.6 | 0.7 |
| m3-feel | 7.1 | 1.0 |
| m49-physics | 5.0 | 0.1 |
| m4-refuges, m4-weather, m4-followers, hotfix-fire, m15-camera, journey | 18.2 | 2.9 |
| **Total** | **141** | **24.6** |

## Found along the way

- A code review caught a race in the 20-restart resource test: a frame between `restart()` and a separate fast-forward could step the new run, so the restart and the advance now happen in one page call. CI then failed exactly as predicted on the pre-fix commit and passed after.

## Open items

- The longest shard (about 9 minutes) holds the three key-scene runs; the ultrawide one is about 2 minutes on its own. Playwright shards by test count, not duration, so a slow test can't be moved elsewhere without renaming files. Revisit if the suite grows.
- Renderer internals are still read directly in a few specs; M4.96a replaces them with typed diagnostics.
