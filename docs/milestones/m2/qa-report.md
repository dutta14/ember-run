# Ember Run — M2 QA Report

**Scope:** M2 (Three.js 2.5D renderer behind `GameRenderer`, Pixi 2D fallback, renderer selection, quality tiers, Settings UI).
**Checklist:** `pm-spec.md` §3 ACs and §5 edge cases, read with `decisions.md` and `copy.md`, which take precedence where they deviate.

## Summary

| | Before QA | After QA |
|---|---|---|
| Vitest tests | 283 | **357** (+74) |
| Test files | 31 | **34** |
| Playwright checks (`scripts/m2-qa.mjs`) | — | **42/42 pass** |
| `npm run typecheck` / `npm run build` | green | green |

Build: the `ThreeRenderer` chunk is 649 KB (170 KB gzip) and the entry is 46 KB gzip. The entry has only a dynamic import of the Three chunk. The 2D path never requests that chunk, as verified both in the unit module graph and over the network.

**How to rerun:** `npm run build && npx vite preview --port 4319 --strictPort`, then `node scripts/m2-qa.mjs http://localhost:4319/`.

## Bugs found and fixed

| # | Bug | Fix (file:line) | Test |
|---|---|---|---|
| 1 | If the `ThreeRenderer` constructor or `compileAsync` threw, the partial 3D state stayed behind, including an orphan canvas in the DOM (AC 3.1.3). | `src/render/three/ThreeRenderer.ts:235-241`: `create()` now destroys the renderer, or calls `gl.dispose()` and `canvas.remove()`, before rethrowing. | Playwright "Three chunk 404 leaves exactly one canvas"; `loadRenderer.test.ts` "init throw → 2D" |
| 2 | Pressing Play before the renderer was ready started the sim with nothing visible (edge cases 5 and 6). | `src/game/loop.ts:96,330-339,446-450`: play queue. `src/ui/store.ts`: `playPending`. `src/ui/TitleScreen.tsx:44`: Play shows `aria-busy` and the `loading.view3d` label. | `loop.renderer.test.ts` › loading (5 tests); `Settings.test.tsx` "marks Play busy…"; Playwright "Play pressed during loading…" (3 checks) |
| 3 | A pending renderer swap was not applied when quitting to the title (edge case 7). | `src/game/loop.ts:517` | "swaps to 2D on reaching the title…" |
| 4 | Picking a manual quality level did not cancel a pending slow-device fallback (edge case 8, AC 3.1.7). | `src/game/loop.ts:242,556-561` | "cancels a pending fallback when the player picks a fixed level" |
| 5 | A second context loss restarted the 5 s retry instead of going straight to the 2D offer (edge case 29). | `src/game/loop.ts:99,256` | unit "second loss → final"; Playwright "A second context loss goes straight to the 2D offer" |
| 6 | The Settings radios' accessible names included their descriptions, so screen readers read them twice. `copy.md` says name = label. | `src/ui/Settings.tsx:56,93,112`: `aria-labelledby` | `Settings.test.tsx` role/name queries |
| 7 | **Known issue:** the objective toast "Objective complete: Protect a refuge with a backburn" was truncated with an ellipsis at 1280×720. | `src/ui/hud.css:366-398`: max-width 420 → 560 px; no `nowrap` or ellipsis; up to 2 balanced lines with `overflow-wrap:anywhere`; icon `flex:none`; radius 24 px, so a one-line toast still reads as a pill. | Playwright: full text at 1280×720 (one line, 39 px), 844×390 and 568×320. Short toasts are unchanged (34 px). |
| 8 | **Found by Playwright:** with `?renderer=3d`, "Continue in 2D" after context loss rebuilt the **3D** view, because the URL override outranked the player's choice. The same happened when picking View 2D in Settings. | `src/game/loop.ts:49,91,289,576,589` and `src/main.tsx:20-21`: `choose(…, viewChosen)`. Once the player picks a view this session, the URL param no longer overrides it. | "switches to 2D after the offer is accepted even when ?renderer=3d…"; "lets a View choice in Settings outrank the ?renderer= URL override"; Playwright "Continue in 2D keeps the same paused run" |

## Traceability: acceptance criteria

Unit test files: `LR` = `src/game/loop.renderer.test.ts`, `LD` = `src/render/loadRenderer.test.ts`, `CR` = `src/render/createRenderer.test.ts`, `TM` = `src/render/shared/tierManager.test.ts`, `V3` = `src/render/shared/view3d.test.ts`, `ST` = `src/ui/Settings.test.tsx`, `AP` = `src/ui/App.test.tsx`, `SE` = `src/game/settings.test.ts`, `FR` = `src/render/shared/framing.test.ts`. `PW` = Playwright `scripts/m2-qa.mjs`.

| AC | Covered by |
|---|---|
| 3.1.1 Selection | CR: 13 tests (case-insensitive param, unknown/empty values, no WebGL2, explicit 3D/2D, session fallback, stored view) |
| 3.1.2 WebGL2 probe | LD › probeWebGL2: ok + loseContext + not attached; null; throws; `isContextLost`; missing extension |
| 3.1.3 Init failure | LD "init throw → 2D + notice + 1 warn"; PW: Three chunk 404 → 2D, one warning, one canvas, notice, no error screen. **GAP:** a throw on the *first frame* goes to the generic error screen, not to a 2D fallback (not fixed; see Deviations). |
| 3.1.4 Load timeout | LD: timeout fallback at `LOAD_TIMEOUT_MS`; no fallback inside the timeout; late load destroyed |
| 3.1.5 Downgrade only at run boundary | LR › slow-device fallback: no mid-run swap, swap at restart + toast, swap at title |
| 3.1.6 Fallback persistence | Deviation (decision 6): slow fallback persists View=2D. LR "saved view 2d". |
| 3.1.7 Manual quality pins | LR "manual quality cancels"; TM "never asks for 2D when automatic fallback is not allowed" and "never changes a fixed quality" |
| 3.1.8 Lazy loading | LD "2D never imports three", "3D never imports pixi"; PW 2D/3D/no-WebGL2 chunk-request checks; build manifest inspection |
| 3.1.9 Loading state | LR: announced at 300 ms, slow at 4 s, none for 2D; ST Play busy/idle; AP notes `aria-hidden`; PW Play busy during a delayed chunk |
| 3.1.10 No sim impact | Partial: sim determinism is covered by `world.test.ts`, and renderers get `world` read-only by type. **GAP:** no 3,600-step comparison with real renderers attached (WebGL is unavailable in jsdom). |
| 3.2 Story beats | **[V] GAP (human review):** `scripts/m2-shots.mjs` screenshots exist, but beat-by-beat human review is outside automated QA |
| 3.3 Visual acceptance | **[V] GAP (human review)**, same as 3.2 |
| 3.4.1–3 Camera dolly, framing, lens | V3 "moves the camera further away…", "keeps the 2D calm zoom…", "phone calm width…"; FR (shared framing) |
| 3.4.4–7 Smoothness, fire edge, shake, sky | **[M] GAP:** manual |
| 3.5.1 Inset logic | FR shared `pickInsetRefuge` / `insetRect` tests (pre-existing) |
| 3.5.2–5 Inset rendering | **[V/M] GAP:** manual |
| 3.6.1 Control | ST: order and roles, descriptions, focus order; PW arrow keys move and save, visible focus outline (3 px) |
| 3.6.2 Auto shows live tier | ST: shown under 3D Auto; hidden for fixed levels and under 2D |
| 3.6.3 Persistence | LR: persisted for the next visit, storage unavailable → in memory, corrupt → auto; SE round-trip and unknown → Auto |
| 3.6.4 Applies immediately | LR "applies a quality change to the running 3D view immediately and saves it"; TM "applies a fixed tier chosen mid-run" |
| 3.6.5 Under 2D | ST "disables every level and explains why…"; PW no-WebGL2 disables levels. Resolved in the iteration pass: focusable `aria-disabled` radios (decisions #45). |
| 3.7.1–8 Tiers | TM (14 tests: start tier, settle, step-down window, threshold, fallback hold, paused/hidden, hitch, fixed, never upgrades); V3 light clustering / no allocation |
| 3.8.1–3 Reduced motion / flash | **[M] GAP** for visuals; settings toggling is covered by existing settings tests |
| 3.9 Performance | **[M]:** PW draws 54–58 at 1280×720 on High (≤150). Bundle numbers are above. fps/GC per `decisions.md` measurements, not re-run. |
| 3.10.1–2 Destroy / no growth | PW 20 restarts: geometries 32→32, textures 13→13, one canvas; LR stale/late loads destroyed |
| 3.10.3 Long run | **[M] GAP:** 10-minute GPU memory run not done |
| 3.10.4 Context loss | LR (8 tests); PW lose → pause + note → restore → resume; second loss → offer → Continue in 2D (same seed, same steps, one canvas) → resumes |
| 3.10.5 Tab hidden | PW: auto-pause, no tier change, no extra canvas; TM hidden frames ignored |
| 3.11.1 Resize mid-run | PW 844×390, 1920×1080, 1280×720: steps keep advancing, canvas matches the host |
| 3.11.2–4 Orientation, DPR, layouts | **[M] GAP** (the toast layout was checked at 3 sizes) |
| 3.12.1 Canvas `aria-hidden` | PW: both renderers have exactly one canvas with `aria-hidden="true"` |
| 3.12.2 Announcements | LR: fallback and context-loss announcements, each once |
| 3.12.3 Focus order | ST focus-order test; AP alert dialog focus |
| 3.12.4–6 Contrast, markers, 200% zoom | **[M] GAP** |
| 3.13 Playtest | **[P] GAP:** needs human recruits |

## Traceability: edge cases

| # | Covered by |
|---|---|
| 1 | CR; PW no-WebGL2 stub → 2D, notice, 0 errors, no error screen |
| 2 | CR param parsing tests |
| 3 | TM covers the drop to Low and the 2D request; no SwiftShader detection by design |
| 4 | LD timeout; PW chunk 404 (logs a `console.warn` once, not an error; see decision) |
| 5 | LR queued play; PW "Esc ignored, one run" |
| 6 | LR "second press is a no-op" |
| 7 | LR "swap at title" (bug 3 fixed) |
| 8 | LR "manual quality cancels" (bug 4 fixed) |
| 9 | TM "never changes a fixed quality setting" |
| 10–11 | TM hitch and paused/hidden; PW tab hidden, no tier change |
| 12 | LR context lost on the title is not paused; restore → resume |
| 13 | **GAP:** not separately tested during the run-over lockout |
| 14 | LR "restore after the 2D offer is ignored" |
| 15–22 | **[V/M] GAP**, except 21 (shared inset rule, FR) and 22 (dolly, V3) |
| 23 | **[M] GAP** |
| 24 | Pre-existing reduced-motion matchMedia tests |
| 25 | LR "storage unavailable → in memory" |
| 26–27 | SE; LR "corrupt → auto" |
| 28 | PW 20 restarts; LR "exactly one renderer when swapped during an in-flight load" |
| 29 | LR + PW second loss → 2D offer (bug 5 fixed) |
| 30 | LR "?renderer=2d leaves stored quality"; ST disabled under 2D |

## Accepted deviations (not changed; documented in decisions.md / copy.md)

- The fallback notice shows once per install (`emberrun.notices`), not once per session.
- The slow-device fallback persists View=2D (decision 6), whereas the PM's OQ1 default is session-only.
- Context loss shows a 5 s "Continue in 2D" dialog rather than an automatic 2D swap at 3 s (decision 8).
- Notice copy keys follow `copy.md`, not the PM's placeholder keys.

## Remaining gaps and risks

- ~~First-frame throw in 3D shows the generic error screen~~. Fixed in the iteration pass (decisions #44).
- ~~Quality radios under 2D use native `disabled`~~. Now focusable and `aria-disabled` (decisions #45).
- ~~During a 3D timeout fallback, two canvases coexist~~. The 3D start is now aborted and torn down before 2D starts (decisions #43).
- A play queued from Run again or Restart (while a swap loads) shows no busy state on those buttons.
- All [V], [M] and [P] criteria not listed above need human review or device testing.
