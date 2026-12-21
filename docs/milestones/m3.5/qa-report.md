# M3.5 QA report: E2E suite (M1 → M3.5)

This report covers the end-to-end suite that implements the README's "Definition of done (tests)" policy (commit 98f52fb). The suite is a real, asserting Playwright Test suite in `e2e/`. It replaces the ad-hoc checks in `scripts/m2-qa.mjs` and `scripts/m3-qa.mjs` that were worth keeping. Those scripts stay as exploratory tools.

## Suite overview

| File | Tests | Covers |
|---|---|---|
| `e2e/journey.spec.ts` | 1 | Full player flow: Title → Play → Pause → Settings (Music slider) → Resume → run over → Run again → reload (the slider value persists). No console errors throughout. |
| `e2e/m1-core.spec.ts` | 8 | Jump and hold-jump, dash and stamina, Following count, ember pickup and drop creating backburn cells, heat death and run over, objectives, touch tap-to-jump at a phone viewport. |
| `e2e/m15-camera.spec.ts` | 2 | Camera pull-back within 45 m; refuge inset shown while sheltering off screen and hidden about 2.5 s after it resolves. |
| `e2e/m2-renderer.spec.ts` | 9 | 3D by default, three WebGL failure fallbacks, `?renderer=2d`, tier switch, 20-restart leak check, shrub stability, context loss. |
| `e2e/m3-feel.spec.ts` | 10 | Firebreak label, the "fire stopped" announcement, rabbit escape, "Sparks jumped the gap!", HUD "Fire stopped N m behind", "Saved by your backburn", toast re-mount regression (BUG-1, fixed), AudioContext lifecycle, pause fades. |
| `e2e/m35-visual.spec.ts` | 12 | Foreground trunks outside the central 64% over 60 s at 3 viewports; music bus, pause and slider; shader compile on high/medium/low; `toHaveScreenshot` baselines (calm, fire approaching, firebreak) × 3 viewports. |
| **Total** | **42** | All must pass. |

Shared fixtures are in `e2e/helpers.ts`:
- `open`, `startRun` (sets the autopilot before Play, so runs are deterministic from step 0);
- the in-page recorders for toasts, the aria-live announcer and the per-frame timeline;
- `walkIntoFire`, `pauseAtStep`, `ConsoleWatch`.

Assertions read real outcomes:
- `window.__ember` state (sim world, cues, `info()`, `audio()`);
- DOM text;
- the polite live region;
- projected NDC positions;
- console errors.

Screenshots are failure attachments only. The exceptions are the 9 deliberate baselines in `e2e/__screenshots__/` (`maxDiffPixelRatio` 0.03).

### App changes made for testability (disclosed)

1. **`src/game/loop.ts`:** added a `renderer` getter to the `?debug=1` `__ember` hook (untyped, E2E only). The shrub-stability and leak tests use it to read scene internals. The only other QA change in `src/` is the approved BUG-1 fix (`setToasts` in `src/ui/store.ts`, wired in `loop.ts`, plus a Hud unit test).
2. **`vite.config.ts`:** vitest now excludes `e2e/**` (`exclude: [...configDefaults.exclude, 'e2e/**']`). Without it, `npx vitest run` tried to execute the Playwright specs.
3. **`e2e/vite.e2e.config.ts`:** the test server runs with HMR and file watching off. Concurrent edits to `src/` were full-reloading pages mid-test and wiping `window.__ember`.

## Coverage matrix

Every milestone spec now ends with an "E2E coverage" section that maps each criterion to its test:
- `m1/pm-spec.md`
- `m1.5/README.md`
- `m2/pm-spec.md`
- `m3/pm-spec.md`
- `m3.5/pm-spec.md`

Summary:

| Milestone | Criterion | Test |
|---|---|---|
| M1 §3.1.1, §3.2.5 | Space jumps; holding leaps higher (> 1.3× the tap rise) | m1-core › pressing Space makes the fox jump once; holding Space leaps clearly higher than a tap |
| M1 §3.2.6–7 | Dash costs 0.25–0.35 stamina, `dashes` +1, peak vx > start + 3 | m1-core › a dash drains about 0.3 stamina and bursts the fox forward |
| M1 §3.5.3 | Following count rises in the sim and the HUD | m1-core › running past rabbits raises the Following count in the sim and the HUD |
| M1 §3.4 | E picks up a drift; E drops it; backburn cells (state 1, kind 1) | m1-core › E picks up a glowing ember drift and E again drops it, lighting backburn cells |
| M1 §3.7 | Heat rises near the fire → `runOver{reason:'heat'}` → run-over dialog | m1-core › heat rises near the fire, ends the run and shows the run-over screen |
| M1 §3.6.6–7, §3.8 | Banking behind a backburn completes objectives | m1-core › banking rabbits behind a backburn completes and saves the matching objectives |
| M1 §3.1.5 | Touch layout and tap-to-jump (phone landscape) | m1-core › a tap on the play area makes the fox jump and shows the touch layout |
| M1 §3.9, §3.10, §3.11.1 | Title / pause / settings / run over / run again / persistence | journey |
| M1.5 | Camera pulls back within 45 m | m15-camera › the camera pulls back when the fire is within 45 m… |
| M1.5 | Inset while sheltering off screen; hidden 1.8–3.4 s after resolving | m15-camera › the refuge inset appears while a sheltering refuge is off screen… |
| M2 §3.1 | 3D default; no WebGL2, chunk failure and first-frame throw all fall back to 2D with one notice; `?renderer=2d` | m2-renderer › renderer selection and fallback (5 tests) |
| M2 §3.6 | Tier switch from Pause applies and is saved | m2-renderer › switching the graphics tier from Pause applies immediately and is saved |
| M2 §3.10.2 / M3.5 AC 38 | 20 restarts: geometries, textures, canvases and audio contexts flat | m2-renderer › 20 restarts keep geometry, texture, canvas and audio counts flat |
| M2 §3.10.4 | Context loss auto-pauses and restores; a second loss offers 2D | m2-renderer › a lost WebGL context auto-pauses and restores… |
| M2 §3.3 (blinking regression) | Shrub instances keep their positions across frames | m2-renderer › shrubs keep their places from frame to frame… |
| M3 D17 / M3.5 AC 27 | Firebreak pill once (cue 1, 1 rising edge, full opacity, ≤ 8.6 s) | m3-feel › the backburn shows the Firebreak label over the gap exactly once |
| M3 D16/D19 | "The fire stopped at your firebreak." via aria-live, once | m3-feel › the fire stopping at the firebreak is announced… |
| M3 D6 | Escaping phase visible (3 ids), removed after 2.5–4.5 s | m3-feel › banked rabbits escape downstream… |
| M3 D7b | "Sparks jumped the gap!" toast and announcement once | m3-feel › "Sparks jumped the gap!" is shown and announced once… |
| M3 D31 | HUD "Fire stopped N m behind" | m3-feel › the HUD reads "Fire stopped N m behind"… |
| M3 run over | "Saved by your backburn" = 1 | m3-feel › the run-over screen credits the backburn… |
| M3 §3.8.1–2, §3.8.9 | No AudioContext before a gesture; exactly one, running, after Play and restarts | m3-feel › no AudioContext exists before a gesture… |
| M3 §3.8.3, §3.8.5 | Pause fades sfx/amb < 0.05; resume restores > 0.9 | m3-feel › pause fades the game buses… |
| M3.5 decisions #9 | No foreground trunk inside the central 64%, no floating ends, none in portrait (60 s autopilot) | m35-visual › no foreground trunk enters the central 64%… × 3 viewports |
| M3.5 AC 42, 44, 46, 55 | Music only after a gesture; bus > 0.9; notes > 0; ≤ 8 voices | m35-visual › no music exists before a gesture… |
| M3.5 AC 48 | Pause → busMusic 0.4–0.6 (−6 dB); music keeps playing | m35-visual › pause lowers the music by about 6 dB… |
| M3.5 AC 51, edge case 6 | Slider 0 stops the music (sound stays on, voices → 0); 40 brings it back | m35-visual › the Music slider at 0 stops the music on its own… |
| M3.5 AC 52 | `volMusic` persists across reload | journey |
| M3.5 AC 18, 23, 34–36 | 3D on each tier, draw calls > 0, no WebGL/shader console errors | m35-visual › the {tier} tier renders a run with no WebGL or shader errors × 3 |
| M3.5 look | Calm / fire-approaching / firebreak baselines × 3 viewports | m35-visual › … frames match their baselines × 3 |

### Not covered by E2E (and why)

- **Perceptual and pixel-statistics ACs** (M2 §3.3 [V]; M3.5 AC 8, 10–17, 21–26, 28–30). These are luminance ratios, contrast and "reads as" checks. They live in `scripts/m35-shots.mjs` and the playtest protocol. The baselines catch regressions but don't judge them.
- **Performance budgets** (M1 §3.12, M2 §3.9, M3 §3.11, M3.5 AC 34–37, 39–40). fps, draw-call medians and bundle size are machine-dependent and flaky on a shared host. Use `scripts/m35-pacing.mjs` and the build report.
- **Audio levels and ducking** (M3.5 AC 41, 43, 45). Offline renders are covered by unit tests with the fake context.
- **Haptics** (M3 §3.4). Not observable in headless Chromium; covered by unit tests.
- **Hidden tab / auto-pause on blur** (M1 §3.9.4, M3 §3.8.4, M3.5 AC 49). Headless `visibilitychange` is unreliable; covered by unit tests.
- **Reduced motion / reduced flash in 3D** (M2 §3.8, M3.5 AC 31–33). The visual effect isn't observable as state; unit and manual coverage.
- **Pure sim rules** (movement tuning, fire spread, determinism, `src/sim` unchanged). Vitest.

## Counts

| Check | Result |
|---|---|
| `npm run e2e` | 42 tests, all passing. After the BUG-1 fix and the final baseline refresh (render code finished), two consecutive runs gave 42/42 (8.6 min and 8.8 min, 2 workers). |
| `npx vitest run` | 47 files, 545 tests passed with the default timeout. That includes the new BUG-1 Hud test. |
| `npx tsc --noEmit` | clean |
| `npx tsc -p e2e/tsconfig.json --noEmit` | clean |

## Bugs found

### BUG-2: Major (blocking while it lasted): the tree fragment shader failed to compile on every tier. Fixed by the visual engineer during this pass.

- **Repro:** `npm run e2e` (run 1), or `?debug=1` with any tier. The console shows `THREE.WebGLProgram: Shader Error … 'assign' : cannot convert from 'in highp 4-component vector of float' to 'highp 3-component vector of float'` at the in-progress `src/render/three/treeMaterial.ts:230`, `alb *= vColor;`.
- **Cause:** in three r18x `vColor` is a `vec4`, so the `vec3 *= vec4` assignment fails and the tree program doesn't link.
- **Fix:** the visual engineer has already changed it to `alb *= vColor.rgb`. QA did not edit `src/render/**`.
- **Impact:** in run 1 this one bug failed 12 tests, all through console-error checks:
  - the 3 tier tests;
  - the journey;
  - 8 others with a `ConsoleWatch`.
  
  Run 2 on the fixed tree had only the expected baseline diffs (6–7% of pixels, from the newly rendered trees). The baselines were then regenerated.

### BUG-1: Minor: every toast change re-mounts all visible toasts and replays their entry animation. FIXED

- **Repro:** any run with overlapping toasts, for example seed 1 with the STAY plan. The `__toastRemounts` recorder logs "Soaked…" and "N sheltering…" being re-inserted while already on screen.
- **Cause:**
  - `Feedback.publish()` (`src/game/feedback.ts:~99`) maps the toast list to fresh objects on every add, merge or expiry.
  - `<For each={props.state.toasts}>` in `src/ui/Hud.tsx:~196` is keyed by reference, so every node is torn down and recreated.
  - The result is that `hud-toast-in` (`hud.css:~395`) replays. Screen-reader output is unaffected because announcements go through the separate announcer.
- **Fix (approved by the orchestrator):**
  - New `setToasts()` in `src/ui/store.ts` writes the list with `reconcile(list, { key: 'id' })`. `src/game/loop.ts`'s feedback sink uses it.
  - Each toast keeps its store object, and so its DOM node, by id. A merge updates the text in place; only an expired toast is removed.
  - `Feedback` itself is unchanged.
- **Tests:**
  - Unit: `src/ui/Hud.test.tsx` › "keeps a visible toast on screen (no re-mount) when another toast arrives, it merges, or one expires". It fails without the fix.
  - E2E: m3-feel › "a toast already on screen is not re-mounted…" is now a normal passing test (the `test.fail` was removed).

### Observations (by design, not bugs)

- **Firebreak pill is culled early.** The pill is world-anchored. When the fox leaves the stream after banking, the gap scrolls off screen and the pill is culled about 4.5 s into its 8 s life. The test allows 3–8.6 s.
- **Sheltering inset rarely shows.** The fire framing (gap < 45 m) usually keeps a sheltering refuge on screen. In seed 1 the "sheltering and off screen" window is under 1 s; the test uses seed 4, which gives about 6.6 s.
- **Starting fire is lethal.** Picking up an ember at the starting fire is effectively fatal, because the opening front keeps pace with a 9.5 m/s fox. The ember test uses a drift (spawned 25–45 m ahead).
- **Callout distance.** "Sparks jumped the gap!" requires the jump to land within 40 m of the fox (`FRAMING.SPOT_DIST`). The seed-1 backburn run never produces a visible jump, so that test uses seed 3 with the fox standing still (callout at about 26 s).

## Flake notes

- **HMR reloads:** concurrent `src/` edits reloaded test pages mid-run. Fixed with `e2e/vite.e2e.config.ts` (no HMR, no watch). The server serves the code as it was at start, and Playwright starts a fresh server each run.
- **Autopilot timing:** setting the autopilot after Play let a few frames of manual play through, which shifted seed timelines between runs. `startRun` now sets it before Play, so every run is identical from step 0.
- **Round-trip latency:** Playwright round-trips are too slow for frame-precise input (hold-jump, dash, ember pickup). Those tests dispatch `KeyboardEvent`s on `window` from `requestAnimationFrame` inside the page.
- **2D warm-up stall:** the first Pixi frame in dev can block the main thread for seconds, so the fallback notice toast could expire before a locator saw it. The fallback tests use a MutationObserver recorder installed via `addInitScript`.
- **Host load:** this machine was shared with other agents running Chromium (load average about 46).
  - Vitest's default 5 s per-test timeout tripped on heavy sim tests (`feel.test.ts`, `fire.test.ts`, `world.test.ts`). They pass alone, and the full suite passes with the default timeout once host load drops, so this is not a code fault.
  - E2E uses 2 workers. More workers distort frame pacing on GPU-heavy runs.
- **Baseline determinism.** Two baseline flakes were found and fixed:
  - **Firebreak shot.** It paused at "firebreak cue step + 60", with the cue step read by a Playwright poll. The poll latency moved the frame (Saved 3 vs 0). It now pauses at a fixed `FIREBREAK_STEP` (3420) and asserts that the cue fired.
  - **Ultrawide shots.** These differed 4–5% between identical runs, on tree and rock edges only. Wind sway and flame scrolling run on the render clock, not the sim, so a paused frame depended on wall time. Baselines now use `reducedMotion: true` (AC 31 turns those off). Three consecutive baseline runs then passed.
- **Run history:**
  - Run 1: 12 failed, all BUG-2.
  - Run 2: only the baselines failed, after the shader fix.
  - Run 3: baseline flakes, fixed as above.
  - Final run: 42/42.

  The 30 non-visual tests passed in every run except for BUG-2's console errors.

## How to run

```sh
npm run e2e                                   # whole suite (starts vite on :4324)
npx playwright test e2e/m3-feel.spec.ts        # one file
npx playwright test -g "Firebreak label"       # one test by name
npm run e2e -- --update-snapshots              # regenerate the 9 baselines after an intended visual change
npx playwright show-report                     # HTML report; traces kept on failure
```

- Chromium runs with `--use-angle=metal` on macOS.
- Port 4324 must be free; the suite never touches 5173, 5180 or 5199.
- **Baselines:** regenerated with `--update-snapshots` after the visual engineer finished `src/render/**`, then confirmed by two full green runs. They are rendered at quality High with reduced motion. Expect to regenerate them again whenever the M3.5 look changes intentionally. Review the diff images in `test-results/` before accepting.
