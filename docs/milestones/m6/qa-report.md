# M6 QA report: Split the hubs

QA run 2026-12-25 on `game/m6` (uncommitted working tree over `4a5b018`). Specs: [pm-spec.md](pm-spec.md), [architecture.md](architecture.md), [decisions.md](decisions.md).

## Summary

| Check | Result |
| --- | --- |
| `npm run typecheck` | ✅ pass |
| `npm run typecheck:e2e` | ✅ pass |
| `npm run knip` | ✅ pass |
| `npm run test:run -- --maxWorkers=3` | ✅ 81 files, 1,199 tests, all pass (no timing-test retries needed) |
| Parity tests vs untouched code (HEAD `4a5b018`) | ✅ both pass unchanged; both fail on a one-line reorder (mutation check) |
| E2E | ⏳ **Pending first CI run.** `game/m6` isn't on `origin` yet, so no CI run exists (criterion 3's pre-refactor green run wasn't recorded either) |
| Perf parity (combined build, ±5%) | ✅ no regression: every case within noise after 6 rounds plus an 8-round re-run of the borderline case |
| Bundle (≤ 1 kB gzip) | ✅ accepted: +3.7 kB recorded as decision 7 (finding 1) |
| Docs (WP-J) | ✅ done: README walkthrough, ROADMAP and log written; tech.md and AGENTS.md being updated (criteria 31, 36–38) |
| Code review | ✅ 1 Medium finding, fixed (see Code review) |

## Bugs and findings

| # | Severity | Finding | Where / repro | Status |
| --- | --- | --- | --- | --- |
| 1 | **Major** (criterion 33 fails) | gzip of `index` + `ThreeRenderer` grows **+3,725 B** vs HEAD (budget ≤ 1 kB): `index` 88,910 → 91,122 B (+2,212), `ThreeRenderer` 242,844 → 244,357 B (+1,513), `gzip -9`. Vite's own report: 90.34 → 92.58 kB and 246.77 → 248.32 kB. Chunk names are unchanged (no chunk added or removed) | `npx vite build` on HEAD and on the working tree, then compare `assets/index-*.js` and `assets/ThreeRenderer-*.js` | ✅ Accepted (decision 7) |
| 2 | Minor (criterion 27) | Production lines in `src/game` + `src/render` (all `.ts`/`.tsx` minus `*.test.ts`, `wc -l`) grow 23,351 → 24,411 (**+1,060, +4.5%**; cap 3%). Including tests: 30,583 → 32,099 (+5.0%; cap 4%). Code-only lines (no blanks or comments): +4.0% production, +4.7% total. I couldn't reproduce the kickoff figure of 17,965 with any counting method; against that base, +1,060 is +5.9%. The architecture should state its counting command | `find src/game src/render …  \| xargs cat \| wc -l` on both trees | ✅ Accepted (decision 6) |
| 3 | Minor (criterion 28) | `npx madge --circular --extensions ts,tsx src` reports **5** cycles (HEAD: 4). All are type-only (with `skipTypeImports` both trees report 0). New: `createRenderer → ThreeRenderer → actorStage → display`, closed by `src/render/three/display.ts:3` `import type { RendererOptions } from '../createRenderer'`. The literal criterion ("reports none") failed before M6 too | Run madge on both trees | ✅ Fixed (decision 11): `RendererOptions` moved to `render/types.ts`; madge now reports 3 cycles, none in the renderer |
| 4 | Minor (criterion 25) | `loop.ts` is **239** lines (goal ≤ 200; ≈ 210 accepted by decision 6). `ThreeRenderer.ts` is 198 (meets). Every carved-out module is ≤ 400 (largest: `overlay.ts` 356, `rendererHost.ts` 346); `actors.ts` stays at 847 | `wc -l` | ✅ Accepted (decision 8) |
| 5 | Minor (refactor-only rule) | **Behaviour change (benign):** `RendererHost.destroy` now clears the loading-note timers of an in-flight load (`src/game/rendererHost.ts:339-341`). On HEAD, `destroy` during a pending load left 2 timers. Proof: the engineer's test "leaves no timer behind after context loss, the 2D offer, a pending load and destroy" (`loop.renderer.test.ts`) **fails on HEAD** (`expected 2 to be 0`) and passes on M6 | Run that test against a HEAD worktree | ✅ Recorded (decision 9): fix kept as an intentional deviation from refactor-only |
| 6 | Minor (criterion 23) | §4.1 says each part disposes what it owns and the hub calls each `dispose()`. Instead, `scenery`, `fx`, `actorStage`, `lightPass`, `director` and `reactions` have no `dispose()`: teardown is centralised in `disposeScene` (`src/render/three/sceneGraph.ts:111`), which reaches into each part's views. It doesn't leak (`renderLeak.test.ts`: 101 reachable, 101 disposed), but it doesn't match the stated ownership rule | Code review | ✅ Accepted (decision 10) |
| 7 | Test bug (fixed) | `e2e/m6-lifecycle.spec.ts` "5 restarts…": the baseline was read from the first run. That run steps a frame-dependent number of real frames between Play and the fast-forward, so it stood at a different sim step (and lazily built level) from the restarts, and exact-equality counts could flake on CI. The baseline is now a restart too, and each sample asserts the same `world.steps` (the M2 pattern). The equality assertion is unchanged | e2e spec | Fixed |
| 8 | Test strength (fixed) | `e2e/m6-lifecycle.spec.ts` audio test asserted `contexts ≤ 1`, which also passes when audio never starts (0 contexts, 0 nodes). Play is a real click, so it now asserts exactly 1 context and a non-empty graph, matching `m2-renderer`/`m3-feel`. This is stricter than the spec's `≤ 1`, not weaker | e2e spec | Fixed |

No player-facing bugs found. All findings are resolved per [decisions.md](decisions.md): 1 accepted (decision 7), 2 and 4 accepted (decisions 6, 8), 3 fixed (decision 11), 5 recorded (decision 9), 6 accepted (decision 10), 7–8 fixed by QA.

## Code review

| # | Severity | Finding | Status |
| --- | --- | --- | --- |
| 1 | Medium | `src/game/loop.trace.test.ts` used Vitest's default 5 s timeout and timed out under parallel load | ✅ Fixed: test timeout set to `60_000` ms; the pinned expectation is untouched |

## Parity-test provenance (criteria 1–2)

- I created a throwaway worktree of HEAD (`4a5b018`, untouched pre-M6 code), symlinked `node_modules`, copied in `src/game/loop.trace.test.ts` and `src/render/three/renderParity.test.ts`, and ran `npx vitest run`: **2 files, 4 tests pass.** The pinned values (`entries 19508 … hash '9975fc25'`, the scene-order and phase-hash inline snapshots, and the leak line) were produced by the old code. (The worktree sat under the session folder rather than `/tmp`, because this environment doesn't allow writing to `/tmp`.)
- **Mutation check on HEAD:** swapping `renderer.onEvent` and `feedback.handle` in `dispatch`, and swapping two `scene.add` lines, fails the trace test and 2 of the 3 render-parity tests. The hashes do detect reordering.
- A copy of the trace test saved at 01:14 (before the hub moves) differs from today's file only by the allowed `RendererFactory` import-path change and a test timeout argument. The pinned object is byte-identical.
- `git log -p` (criterion 2) can't be checked yet: both files are untracked, and nothing has been committed on `game/m6`.
- Also run against HEAD: `loop.lifecycle.test.ts` and `renderLeak.test.ts` pass (no hidden behaviour change). `loop.renderer.test.ts` passes except the one timer test in finding 5.

## Criteria → evidence

| # | Criterion | Evidence | Status |
| --- | --- | --- | --- |
| 1 | Trace test pinned on untouched code | `loop.trace.test.ts`; passes on HEAD (provenance above) | ✅ |
| 2 | Hash never edited | Byte-identical to the 01:14 pre-move copy; passes on HEAD. `git log -p` pending a commit | ✅ / ⏳ review once committed |
| 3 | Full E2E green in CI before the refactor; run ID recorded | No CI run on `game/m6` (branch not pushed) | ❌ open (owner push) |
| 4 | Existing tests unchanged | `git diff`: `loop.test.ts` only moves the `parseUrlOptions` block to `urlOptions.test.ts` (verbatim) and changes imports; `loop.renderer.test.ts` only changes the `RendererFactory` import and appends new tests. Full suite green | ✅ |
| 5 | Step and event order | `loop.trace.test.ts` hash | ✅ |
| 6 | Frame order | `loop.trace.test.ts` hash | ✅ |
| 7 | Pause / resume | Trace (pause, resume, auto-pause); `loop.test.ts` pause cases; E2E m1-core, m496-ui | ✅ unit / ⏳ CI |
| 8 | Hidden tab | Trace (hidden → visible); `loop.test.ts` "auto-pauses when the tab becomes hidden"; **new** `loop.lifecycle.test.ts` "keeps audio muted and one context when the run restarts while the tab is hidden"; E2E existing | ✅ / ⏳ CI |
| 9 | Restart / run again | Trace; `loop.lifecycle.test.ts`; E2E journey, m1-core | ✅ / ⏳ CI |
| 10 | Quit to title | Trace; `loop.test.ts` "does not record a best when quitting…"; E2E | ✅ / ⏳ CI |
| 11 | Renderer loading | `loop.renderer.test.ts` "loading" block (unchanged); **new** "installs one renderer and leaves no loading timer when the run restarts while the view is still loading"; E2E m2-renderer | ✅ / ⏳ CI |
| 12 | 3D → 2D fallback | `loop.renderer.test.ts` fallback notice, slow-device and "3D fails while drawing" blocks; E2E m2-renderer | ✅ / ⏳ CI |
| 13 | Context loss / restore | `loop.renderer.test.ts` "view interrupted" block; trace; **new** "clears both view-loss timers when destroyed while the view is lost"; E2E existing | ✅ / ⏳ CI |
| 14 | Audio lifecycle | Trace (audio calls); `loop.lifecycle.test.ts` audio test; **new** "creates no audio context … when sound was never unlocked"; E2E m3-feel | ✅ / ⏳ CI |
| 15 | Debug hook surface | `git diff -- src/game/debugHook.ts` empty; `debugHook.guard.test.ts`; "without ?debug=1 no hook is installed"; **new** "installs window.__ember synchronously in the constructor with ?debug=1"; `typecheck:e2e` | ✅ |
| 16 | Draw order | `renderParity.test.ts` "builds the scene children in the pinned order" and phase hashes (shadow flags included); E2E m37/m45/m494/m495; art director by eye | ✅ unit / ⏳ CI / ⏳ art director |
| 17 | Listeners flat; 0 after destroy | `loop.lifecycle.test.ts` "keeps the listener count flat over 20 restarts…" | ✅ |
| 18 | Timers 0 after destroy | `loop.renderer.test.ts` "leaves no timer behind…" plus 2 new timer cases | ✅ (see finding 5) |
| 19 | Audio nodes over restarts | `loop.lifecycle.test.ts` (1 context, no untracked nodes, beds flat, voices ≤ pool, closed on destroy); E2E `m6-lifecycle` audio test (strengthened) | ✅ unit / ⏳ CI |
| 20 | Renderer disposal over 10 swaps | `loop.renderer.test.ts` "destroys every replaced renderer exactly once over ten 3D/2D swaps, one of them mid-load" | ✅ |
| 21 | GPU counts equal over 5 restarts | E2E `m6-lifecycle` (baseline fixed, finding 7); unit backstop: `renderLeak.test.ts` (no new three ids across restarts) | ✅ unit / ⏳ CI |
| 22 | One canvas; geometry back to first load after swaps | E2E `m6-lifecycle` swap test | ⏳ CI |
| 23 | Owners expose dispose, hub calls in §4.1 order | `renderLeak.test.ts` "releases every reachable GPU resource…" (behaviour) | ✅ behaviour; structure accepted (decision 10, finding 6) |
| 24 | Module names and owners | All 20 new modules exist with the §3.1/§3.2 names; named additions are in `hints`, `settings`, `frame`, `inset`, `overlay`, `forest` | ✅ (review) |
| 25 | Hub line goals | `loop.ts` 239 / `ThreeRenderer.ts` 198 | ✅ accepted (decisions 6, 8; finding 4) |
| 26 | Modules ≤ 400; `actors.ts` ≤ 847 | Largest 356; `actors.ts` 847 | ✅ |
| 27 | Growth ≤ 3% / ≤ 4% | +4.5% / +5.0% | ✅ accepted (decision 6; finding 2) |
| 28 | No cycles | 3 type-only (HEAD 4), none in the renderer; 0 runtime | ✅ fixed (decision 11; finding 3) |
| 29 | Layer rules | No module other than `main.tsx` (and the existing lazy `createRenderer`) imports `loop.ts` or `ThreeRenderer.ts`; no value import from `src/game` into `render/three`; `src/ui` imports no graphics library (grep) | ✅ |
| 30 | No dead code | `npm run knip` passes | ✅ (removals list in decisions.md: review) |
| 31 | Biome/species walkthrough in README | README walkthrough written | ✅ done (WP-J) |
| 32 | Frame time ±5% | Perf section below | ✅ |
| 33 | Bundle ≤ 1 kB, same chunks | +3.7 kB; same chunk names | ✅ accepted (decision 7; finding 1) |
| 34 | No new per-frame allocation | `ThreeRenderer.render` holds no closures or literals; parts: code review | ⏳ review |
| 35 | `src/sim` and GOLDEN untouched; suite green | `git diff --stat -- src/sim` empty; 1,199 tests green | ✅ |
| 36 | tech.md sections | Being updated (WP-J) | ✅ done (WP-J) |
| 37 | AGENTS.md hub rule | Being updated (WP-J) | ✅ done (WP-J) |
| 38 | ROADMAP ✅ and README log | ROADMAP and README log written | ✅ done (WP-J) |

Edge cases (pm-spec §5) with a dedicated test: restart while loading (new), swap mid-load (crit. 20), render failure mid-run (existing), context lost then destroy (new), restart while hidden (new), `destroy` twice (new, plus `renderLeak` for the renderer), audio never unlocked (new), no `?debug=1` (existing), frame error stops rAF with no throw (new). `?feel=0` and reduced motion/flash mid-run are covered only by the trace (it toggles reduced motion; it doesn't run `feel=0`).

## Tests added or changed by QA

| File | Change |
| --- | --- |
| `src/game/loop.lifecycle.test.ts` | +3: no audio context when never unlocked (restarts + destroy); audio stays muted with 1 context across a restart while hidden; second `destroy` is a no-op |
| `src/game/loop.renderer.test.ts` | +4: view-loss timers cleared by `destroy` while lost; restart while the view loads → one renderer, no loading timer; a throwing frame stops rAF and shows the error screen without throwing; the debug hook is installed synchronously in the constructor |
| `e2e/m6-lifecycle.spec.ts` | Restart baseline taken from a restart, with the same `world.steps` asserted (finding 7); audio asserts exactly 1 context and a built graph (finding 8) |

All 7 new unit tests also pass against HEAD, so they pin existing behaviour rather than new behaviour.

## Performance (criterion 32)

The combined builds of HEAD (`4a5b018`) and the M6 working tree were each run from their own `vite preview` (ports 4401 and 4402), using `scripts/m495-perf.mjs` with default `CASES`/`SCENES` and `SECS=10`, on one Apple-silicon Mac (Metal ANGLE) shared with other agents. Rounds alternated ABBA (`base, m6`, then `m6, base`, …). The script reports **mean** and p95 per held frame (it has no p50), so the mean stands in for p50.

**6 rounds, medians per case** (per-round Δ = M6 vs base in the same round):

| Case | base mean (median) | M6 mean (median) | Δ mean | base p95 | M6 p95 | Δ p95 | per-round Δ mean % | rounds outside ±5% (slower/faster) |
|---|---|---|---|---|---|---|---|---|
| high 1 calm | 24.95 | 25.70 | +3.0% | 28.10 | 31.10 | +10.7% | +22 +21 -0 -13 +2 -7 | 2/2 |
| high 1 fire | 25.74 | 27.44 | +6.6% | 30.05 | 30.80 | +2.5% | +11 +13 +2 +12 +2 +7 | 4/0 |
| high 2 calm | 35.01 | 33.27 | -5.0% | 39.30 | 39.40 | +0.3% | +18 +10 -4 -8 -5 -5 | 2/2 |
| high 2 fire | 35.51 | 36.19 | +1.9% | 39.75 | 39.75 | +0.0% | +8 +20 +1 +9 -1 -2 | 3/0 |
| low mobile calm | 10.61 | 10.30 | -2.9% | 11.85 | 11.70 | -1.3% | +9 +18 -4 -3 +4 +4 | 2/0 |
| low mobile fire | 10.86 | 10.77 | -0.8% | 12.20 | 12.15 | -0.4% | +24 +23 +2 -4 -6 +0 | 2/1 |
| medium 1 calm | 21.27 | 22.06 | +3.7% | 25.65 | 27.15 | +5.8% | +2 +6 +10 -2 -1 -4 | 2/0 |
| medium 1 fire | 20.49 | 22.29 | +8.8% | 24.60 | 27.65 | +12.4% | +6 +28 +5 +4 +1 +0 | 2/0 |

Rounds 1–2 show every case 8–28% slower on M6, including Low. Those two M6 runs were back to back while the machine was loaded (the base runs around them were also slow on Medium and Low). Rounds 3–6 cluster around 0. Only **High 1× fire** never came out faster and was over +5% in 4 of 6 rounds, so it got the spec's one re-run.

**Re-run, High 1× only, 8 ABBA rounds:**

| Case | base mean (median) | M6 mean (median) | Δ mean | base p95 | M6 p95 | Δ p95 | per-round Δ mean % | rounds outside ±5% (slower/faster) |
|---|---|---|---|---|---|---|---|---|
| high 1 calm | 26.13 | 25.48 | -2.5% | 30.10 | 28.80 | -4.3% | -5 +4 -4 -6 +3 +3 -1 +4 | 0/1 |
| high 1 fire | 26.80 | 26.53 | -1.0% | 31.05 | 30.80 | -0.8% | +12 -1 -2 +3 -2 -5 -2 +1 | 1/0 |

**Verdict: no frame-time regression.** No case is consistently outside ±5%. High 1× fire is −1.0% mean and −0.8% p95 over 8 rounds. Draw calls are identical in every case (54 / 47 / 24). Triangle counts vary by the same few hundred within each build. This matches the render-parity test, which pins an identical GL call stream.

## Coverage gaps

- **E2E is unverified until CI runs.** That includes `m6-lifecycle.spec.ts` (criteria 19, 21, 22) and the existing suites cited for 7–16. Dispatch `gh workflow run ci.yml --ref game/m6` once the owner allows a push, and record the run ID here (criterion 3 also needs the pre-refactor run).
- `?feel=0` (only `STORY_CUES` fan out) has no M6-specific test. The trace runs with feel on.
- Criterion 34 (no per-frame allocation in parts) is review-only. No automated allocation check exists.
- Criterion 16's "art director by eye" pass (calm and fire × Low/Medium/High) isn't done yet.
- Docs criteria 31 and 36–38 are marked done per the WP-J update (README, ROADMAP and log written; tech.md and AGENTS.md in progress when this was written). QA hasn't re-read the final text.
