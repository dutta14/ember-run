# M5 QA report: Typed test diagnostics

Branch `game/m5`, uncommitted working tree. QA by the Game QA engineer, following AGENTS.md. E2E was **not run locally** (it was type-checked with `npm run typecheck:e2e`). **E2E CI status: pending first CI run.**

## Summary

- `npm run typecheck`: pass. `npm run typecheck:e2e`: pass.
- Full suite `npm run test:run -- --maxWorkers=3`: **76 files, 1,179 tests, all green**. The tests added after that run (guard import-type check, look smoke weight, rig snap idempotency, no-debug hook) passed in targeted reruns of their files.
- No product bugs of Major or Critical severity were found. There is 1 Minor assertion weakening in a migrated spec (m4-weather), now mitigated by a new unit test. There are 3 Minor product or process findings, which are reported here and not fixed. One trivial test-seam fix was made in the producer (`lutSize`).
- m495-perf before and after: the two builds **agree within noise**.
- Bundle delta: **+1.06 kB gzip**, within the 2 kB budget.

## Bugs and findings

| # | Severity | Where | Finding | Status |
| --- | --- | --- | --- | --- |
| B1 | Minor (test seam) | `src/render/three/diagnostics.ts` `lutSize()` | `lutSize` reported the image width for any matching LUT pair, so m37's `lutSize === 32` was weaker than the old check that the image was `32 × 32` wide and tall (a 32³ cube). | **Fixed**: the check now also requires `width === height`. Unit test added. |
| B2 | Minor (test bug) | `src/render/three/diagnostics.test.ts` fake `lut(n)` | The fake LUT had height `n*n`, which is not the shape Three's `Data3DTexture` image has. | **Fixed**: height is now `n`. |
| B3 | Minor (weakening) | `e2e/m4-weather.spec.ts` | The old test asserted the applied `uWarmPow` uniform (≈ 2.6). The new one asserts `actors.foxLook.smoke` (the `smokeK` weight). A regression in how `smokeK` feeds `warmPow` would no longer fail E2E. | **Mitigated** with a new unit test in `look/look.test.ts`: thick smoke gives `smokeK` 1 and `warmPow = max(1, ART.LOOK.smoke.warmPow)`, and clear air gives 0 and the clear-air pow. |
| B4 | — (withdrawn) | `e2e/m37-visual.spec.ts` | Initially suspected that `vignette.source === 'grade'` was tautological with `postOn`. In fact the spec also asserts `vignette.overlayAlpha < 0.02` on High (line 232), so a doubled vignette still fails. | Not a bug. |
| B5 | Minor (perf, criterion 12) | `src/render/three/skyAnchor.ts` (`if (inset) this.insetSky = {...}`) | A new object is allocated on every inset frame, even without `?debug=1`. That is small GC churn and goes beyond "one null check plus the three records". | **Fixed** (review iteration): a preallocated `{ horizonY, sunAlpha, drawn }` record is mutated in place; `resetRun` clears `drawn`. |
| B6 | Minor (process, criterion 46) | Hub files | `ThreeRenderer.ts` is 1,161 → **1,162** lines (+1; the criterion says no net growth). `loop.ts` is 1,288 → **1,271** lines (−17; the target was ≈ −40). | **Accepted** (decision 5): +1 line is the lazy `debug` option wiring; `loop.ts` hook install moves out in M6. |
| B7 | Open (criterion 51) | Docs | The ROADMAP M5 row was edited but has no ✅. docs/README.md has no M5 architecture-log row. | **Fixed** at handoff. |
| N1 | Note (spec accuracy) | pm-spec criterion 24 / architecture edge case "timeRender while paused gives frames 0" | The loop keeps drawing while paused, and the M4.95 perf script relied on paused draws (n ≈ 300). The implementation samples paused draws, which matches the old script. This is a spec inaccuracy, not a bug. | Noted. |
| N2 | Note (test hygiene) | `src/game/loop.renderer.test.ts` ~line 540 (catch-up test, pre-M5) | This test installs `window.__ember` and never deletes it, so the hook leaks into later tests in the file. The new no-debug test clears it first. | Noted. Not changed, because it is an existing test. |

## Migrated E2E specs: review against HEAD

Each spec was diffed against `HEAD`. All waits are on game state (`until`, `expect.poll`, `nextFrames`), and no `waitForTimeout` was added.

| Spec | Verdict | Notes |
| --- | --- | --- |
| m2-renderer | Equivalent | `detail.shrubX` is read every rAF. Detail was already O(n) before. |
| m3-feel | Equivalent | `labels.firebreakAgeS` replaces `clock − fbT0`. `fbT0` is constant within a trigger. Opacity is still read from the player-visible label. |
| m37-visual | Equivalent | LUT size is fixed by B1. `pixelRatio === 1.25` was dropped (permitted: the backing-store check remains). The `ErGrade` name check was removed (permitted). The vignette is checked by both source and `overlayAlpha`. `propsInScene` no longer checks the mesh name `props` (cosmetic). |
| m4-weather | Weaker uniform read; see B3 | The behaviour (rim look rises in smoke, not in clear air) is still proven. Unit-mitigated. |
| m45-fidelity | Equivalent or stronger | Halo meshes are inside `species[sp].meshes`, so `legacyHalo` and `drawn` are real. The default-off check no longer asserts `actors.halo === null` (minor). The `three` import was removed. |
| m494-calm-scene | Equivalent | `nearness` comes from `frame.n`, which is the same as the old read. The inset recorder reads `inset.sky` every rAF and replaces `__m494Inset`. The reduced-motion control now goes through Escape → Settings → "Reduced motion" → Back → Resume, and also asserts the run resumed (stronger). |
| m495-trees | Equivalent or stronger | `expectTreeGeometry` asserts all 9 names, so a dropped mesh cannot hide. The tier is switched through the Settings "Low"/"High" radios. It also asserts `back.tier === 'high'` (new). `buildTree` is kept as the oracle. |
| helpers.ts | OK | `diag3` names the actual `kind` on failure. |

**CI cost:** the only additions are a few Settings UI clicks in m494 and m495 (each about 1 s of UI work on software WebGL). `detail` is requested only by m2, m37 and m45. The expected delta is well within +30 s, but this is unverified until the first CI run (criterion 48).

## Tests added or changed by QA

| File | Tests |
| --- | --- |
| `src/game/loop.renderer.test.ts` | 6 hook tests: no hook without `?debug=1` (proven by mutation); 2D `snapCamera` is false and doesn't step the sim, `projectToScreen` is null, and `settle` steps normally; `settle: true` gives exactly the same `AdvanceResult` and world as plain `advance` and snaps once, and `settle: false` never snaps; `timeRender` on 2D reports no GPU sync, `tier` null and zero draw counts; `timeRender` closes early with its samples (no NaN) when 3D fails and 2D takes over; `timeRender` closes early on a view swap. The early-close tests were proven by mutation (removing `timer.finish()` makes both fail). |
| `src/render/pixi/Renderer.diagnostics.test.ts` (new) | `diagnostics()` returns exactly `{ kind: '2d' }`, with and without `detail`, and Pixi has no `syncGpu`, `snapCamera` or `projectToScreen`. Pixi imports in jsdom, so the test uses `Object.create(Renderer.prototype)` and no stub is needed. |
| `src/render/three/diagnostics.test.ts` | The fake LUT shape is fixed (B2). New: a matching pair of non-cube LUTs reports `lutSize` −1. |
| `src/game/debugHook.guard.test.ts` | Every import in `render/diagnostics.ts` and `game/debugHook.ts` is `import type`, which rules out transitive runtime imports (criterion 2). |
| `src/render/three/look/look.test.ts` | The smoke weight drives the rim pow: clear air gives `smokeK` 0, thick smoke gives `smokeK` 1 and the smoke `warmPow` (mitigates B3). |
| `src/render/three/rig.test.ts` | `snap()` is idempotent: snapping an already-settled camera leaves the target, zoom, anchor and camera matrix unchanged. |

**Stale tests updated:** none. No existing test was weakened or deleted. The only edit to an existing assertion helper was the B2 fake-shape fix.

## Proofs (one-off, reverted)

- **Criterion 35, guard plant:** I appended `window.__ember!.renderer` to `e2e/m4-weather.spec.ts`. The guard failed with `e2e/m4-weather.spec.ts:131: reads the renderer directly; use __ember.diagnostics()`. After reverting, the guard passes.
- **Criterion 36, rename:** I renamed `ThreeRenderer.n` to `nearS`. `npm run typecheck` reported exactly 1 error, at `ThreeRenderer.ts(1094,35)` in `diagSource`. That is the producer's `ThreeDiagSource` boundary, inside the renderer itself. `typecheck:e2e` had 0 errors and no spec was touched. Reverted.

## Perf: m495-perf before and after (criterion 40)

Method:
- Base: the HEAD worktree, built and previewed on :4501, timed with the **old** script.
- New: the M5 build, previewed on :4502, timed with the **new** script.
- Settings: `CASES=high:1`, default scenes (calm 3:35, fire 3:60), `SECS=10`.
- 3 alternating rounds. The machine was loaded (load average ≈ 11.7 on 8 CPUs).

Results (frame times in ms; n is the number of frames sampled):

| Run | Calm mean | Calm p95 | Calm n | Fire mean | Fire p95 | Fire n |
| --- | --- | --- | --- | --- | --- | --- |
| base 1 | 24.98 | 27.40 | 372 | 26.57 | 29.10 | 356 |
| new 1 | 26.95 | 30.30 | 353 | 30.81 | 34.40 | 308 |
| base 2 | 31.08 | 34.50 | 304 | 30.63 | 33.10 | 310 |
| new 2 | 31.50 | 34.90 | 301 | 31.24 | 34.50 | 304 |
| base 3 | 31.00 | 34.20 | 305 | 31.15 | 34.10 | 304 |
| new 3 | 31.04 | 34.90 | 305 | 28.58 | 31.30 | 334 |

- Draw calls were 54 in every run. Triangle counts drift slightly in both builds.
- The log line format is unchanged.
- Round 1 was a warm-up outlier (the base build was faster there).
- In rounds 2–3, the p95 differences are 0.4–0.7 ms on calm and −2.8 to +1.4 ms on fire. Run-to-run spread within the same build is larger: the base fire p95 alone moved 4.4 ms over the three rounds.
- **Verdict: within noise, no regression.**

The worktree, builds and previews were cleaned up.

## Bundle (criterion 43, gzip -9)

| Chunk | HEAD | M5 | Δ |
| --- | --- | --- | --- |
| ThreeRenderer | 242,098 | 242,803 | +705 B |
| main index | 88,666 | 89,018 | +352 B |
| Pixi Renderer | — | — | +10 B |
| **Total** | | | **≈ +1.06 kB** (budget 2 kB) |

The `diagnostics` and `renderTiming` modules ship as separate lazy chunks that load only with the debug hook.

## Criteria → tests

Tags: U = unit, T = type, G = guard, E = E2E (authored and type-checked; **pending first CI run**), S = script, R = review, B = build.

| # | Covered by | Status |
| --- | --- | --- |
| 1 | `render/diagnostics.ts` types; `typecheck` | ✅ T |
| 2 | guard "diagnostics contract and hook types stay free of three.js" + the QA import-type check | ✅ G |
| 3 | `render/types.ts`; both renderers compile | ✅ T |
| 4 | `game/debugHook.ts`; loop.ts imports it | ✅ T/R |
| 5 | diagnostics.test "is plain JSON data, with and without detail…" | ✅ U |
| 6 | diagnostics.test "every string leaf is a member of its union" | ✅ U |
| 7 | diagnostics.test "…stable across two calls" | ✅ U |
| 8 | diagnostics.test "turning one effect off…" (god rays, shadows, LUT, blobs, smoke freeze, flutter, A2C, legacy halo, fox smoke) | ✅ U |
| 9 | diagnostics.test "leaves detail out by default…" | ✅ U |
| 10 | diagnostics.test "all nine tree meshes…", `parseTreeMesh`, `triangleCount` | ✅ U |
| 11 | diagnostics.test LUT tests (+ non-cube) and "labels.firebreakAgeS is null until…" | ✅ U |
| 12 | Review of skyAnchor, applyMood and SkyQuads; inset-sky test | ⚠️ R: see B5 |
| 13 | Existing `info()` callers and E2E; `debugInfo.ts` moved | ⚠️ No direct unit test of `readThreeDebugInfo`; relies on callers |
| 14 | `pixi/Renderer.diagnostics.test.ts` | ✅ U/T |
| 15 | `diag3` in helpers.ts; `typecheck:e2e` | ✅ T/R |
| 16 | `renderer` absent from `EmberDebugHook`; guard | ✅ T |
| 17 | `phase: AutopilotPhase \| null` | ✅ T |
| 18 | guard `HookFullyTyped` (`NoUnknown<EmberDebugHook>`) | ✅ G |
| 19 | loop.renderer.test "…null … while no renderer is up", "diagnostics passes through…" | ✅ U |
| 20 | loop.renderer.test "advance with settle snaps…", "…steps exactly as advance without it…"; rig "snap is idempotent" | ✅ U |
| 21 | loop.renderer.test no-renderer and 2D `snapCamera` tests | ✅ U |
| 22 | rig.test `projectToScreen`; loop.renderer.test null cases | ✅ U. [Script] part: engineer-run shots in `screens/`; owner by-eye check |
| 23 | Typed in `EmberDebugHook`; null with no renderer (loop.renderer.test) | ✅ T. [Script]: engineer-run |
| 24 | renderTiming.test (4 reduce + 4 timer tests); loop.renderer.test timeRender (window, bad seconds, restart, swap, 2D fallback, 2D tier) | ✅ U. Paused-draw note N1 |
| 25 | No setters on the hook; Settings UI drives m494/m495 | ✅ R |
| 26 | m4-weather | E. Behaviour kept; see B3 (unit-mitigated) |
| 27 | m3-feel | E |
| 28 | m2-renderer | E |
| 29 | m45-fidelity | E |
| 30 | m495-trees | E |
| 31 | m494-calm-scene | E |
| 32 | m37-visual | E |
| 33 | Spec headers name the diagnostics fields | ✅ R |
| 34 | guard "scans every E2E spec and the 4 migrated dev scripts", "no spec … reads renderer internals…" (incl. `buildTree` import passes) | ✅ G |
| 35 | Plant proof (above) | ✅ G/R |
| 36 | Rename proof (above) | ✅ T/R |
| 37 | m496-shots ported (reviewed); shots in `screens/` from the engineer's run | ⚠️ S: owner by-eye check |
| 38 | m495-shots uses `projectToScreen` (reviewed) | ⚠️ S: engineer-run |
| 39 | m45-actor-shots ported (reviewed) | ⚠️ S: engineer-run |
| 40 | Perf parity (above) | ✅ S |
| 41 | Superseded by decision 7: the 5 one-offs are deleted; `grep -rl '__ember.renderer' scripts/` lists nothing | ✅ R |
| 42 | loop.renderer.test "without ?debug=1 no hook is installed…" (proven by mutation); timer null by construction | ✅ U/R. Per-frame allocation fixed (B5) |
| 43 | Bundle table | ✅ B |
| 44 | `git diff --stat src/sim` empty; full suite green | ✅ U |
| 45 | No shader, material, copy or layout changes beyond the record writes (reviewed) | ⚠️ R ✅. [Script] by-eye calm/fire High/Low shot match: owner |
| 46 | Line counts | ⚠️ Accepted, see B6 and decision 5 |
| 47 | Producer is on-demand only; only m2, m37 and m45 request `detail` | ✅ R |
| 48 | CI E2E wall time | ⏳ Pending first CI run |
| 49 | tech.md §5.9, §5.10, §5.11.1 | ✅ R |
| 50 | AGENTS.md line 85 | ✅ R |
| 51 | ROADMAP ✅ and README M5 row | ✅ R |

## Coverage gaps

- **13:** no direct unit test of `readThreeDebugInfo`. Low risk, because the code was moved verbatim and is exercised by every `info()` E2E caller.
- **22, 23, 37–39, 45 (script parts):** need the owner's by-eye comparison of the engineer's shots in `docs/milestones/m5/screens/` (gitignored) against M4.96.
- **48:** needs the first CI run.
- **E2E 26–32:** authored and type-checked only. They need the first CI run to go green.
- **Optional (decision 3):** a CI mutation run with god rays forced off on High, expecting `m37-visual` to fail. This is an owner step.

## Code review

Two Medium findings, both fixed by the engineer:

| Finding | Fix |
| --- | --- |
| m37's High vignette check (`vignette.source === 'grade'`) was tautological: the producer derives it from `post.enabled`. The old spec proved "no double vignette" via the overlay alpha | The snapshot reports `vignette.overlayAlpha`; m37 restores `overlayAlpha < 0.02` on High and the title, and `≥ vignetteAlpha(n) − 0.01` on Low. A producer unit test covers post on with a non-zero overlay |
| `skyAnchor.ts` allocated a record every inset frame for all players | Same as B5 |

Final combined run (orchestrator): `typecheck`, `typecheck:e2e`, 76 files / 1183 unit tests, build; `src/sim` unchanged; no `.renderer` read in `e2e/`.
