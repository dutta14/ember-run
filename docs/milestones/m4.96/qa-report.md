# M4.96 Everything else on screen: QA report

**Scope:** render and UI. `git diff --stat src/sim`, `src/render/pixi`, `src/game/loop.ts` and `src/render/three/actors.ts` are all empty. The GOLDEN test in `world.test.ts` passes without re-pinning. `treeMaterial.ts` changed only to export `farFogCut()` for `ground.ts`, with no behaviour change (see criterion 58).
**Status:** unit tests are green locally, with 1 expected failure (`it.fails`) that encodes QA-1. The E2E spec (`e2e/m496-ui.spec.ts`) and the `e2e/m3-feel.spec.ts` edit are **type-checked only and await CI**, because AGENTS.md says not to run Playwright locally. CI has **not** verified any E2E criterion yet. Nothing is committed.

## Commands

| Command | Result |
|---|---|
| `npx tsc --noEmit` | pass |
| `npm run typecheck:e2e` | pass |
| `npm run test:run -- --maxWorkers=3` | **71 files, 1131 passed, 1 expected fail (1132)** |
| `npm run build` | pass (ThreeRenderer chunk 849.17 kB, **246.00 kB gzip**) |
| Baseline build (`HEAD` in a throwaway worktree, deleted afterwards) | ThreeRenderer 243.79 kB gzip, index JS 88.77 kB, index CSS 9.16 kB (see QA-2) |
| `git diff --stat src/sim src/render/pixi src/game/loop.ts` | empty |
| Hub files | `ThreeRenderer.ts` 1160 → 1161, `loop.ts` 1288 → 1288, `actors.ts` 847 → 847 |

## Tests added by QA

| File | Added | Covers |
|---|---|---|
| `src/ui/ScrollCue.test.tsx` | 4 | Component level: marks its scroll box on mount and on every scroll (hides within 8 px of the bottom and shows again when scrolled up); re-checks on a content change with no scroll; `aria-hidden` with nothing focusable; unmount removes `data-more` so a reused box shows no stale fade. |
| `src/ui/TitleScreen.test.tsx` | 4 | Back and scrim click each undim the title column (`data-settings` gone, `inert` off) and return focus to Settings; the title Settings panel ends in an `aria-hidden` scroll cue and is marked; a `kbd` first load shows key caps and no "Tap to play". |
| `src/ui/PauseMenu.test.tsx` | 3 | Pause → Settings → Back, and → Esc, both return focus to the Settings button; one decorative cue stays at the end of the panel in both views. |
| `src/ui/RunOver.test.tsx` | 2 | "Backburns held" is a `dt` whose next sibling `dd` holds the count; every stat group is exactly `dt, dd`, in the unchanged reading order, including Still sheltering. |
| `src/game/feedback.test.ts` | 2 (1 + 1 `it.fails`) | `it.fails` is QA-1. A control test: follower merges and the two-row cap still work around a refreshed Soaked row. |
| `src/render/three/post.test.ts` | 4 | `SHIMMER_AMP` ≤ 0.0006 and `SHIMMER_FREQ` ≈ 3; the band is ≤ 4 m ahead, behind and above; zero weight just past every feathered band edge for a bright pixel; zero weight at the dark luminance threshold. |
| `src/render/three/props.test.ts` | 1 | `PROP_FIRE.lightK` ≤ 0.5, and an extreme fire-lit colour is capped below `BLOOM_THRESHOLD`. |
| `src/render/three/species/species.test.ts` | 2 | Halo behind the head (`haloZ` < 0), `haloK` 0.8, every halo alpha ≤ 0.45; owlet render scale 1.3/1.5 with the parent owl's absolute scale unchanged. |
| `src/render/three/terrain/terrain.test.ts` | 3 | Ash patch L\* < 55 and fleck ≤ patch; `fleckK` cut by ≥ 65% from 0.55; `ROWS_Z` reaches ≥ 40 m and stays sorted. |

**Total: 25 tests (24 + 1 `it.fails`).**

**Stale by design (updated by the engineer, checked by QA):**
- `copy.test.ts` and `e2e/m3-feel.spec.ts` now use the run-over label "Backburns held" (criterion 44).
- The species flap test now samples t 0.7–1.0, per decision 13.

No other existing test was changed.

## Criteria → verification

Key: **U** = unit test (green locally). **E** = E2E (type-checked, awaiting CI). **V** = visual review by the art director or owner, using `docs/milestones/m4.96/screens` (a-\* audit shots, e-\* render after-shots, b-ui-\* UI after-shots, from `scripts/m496-shots.mjs`). **P** = perf probe (not run by QA). **R** = code or diff review by QA. **D** = docs.

| # | Criterion (short) | Coverage | Status |
|---|---|---|---|
| 1 | Ash reads as burnt earth | V + U (L\* of body colours) | AD |
| 2 | `ART.ASH` L\* limits; fleck ≤ patch | U | pass |
| 3 | ~70% fewer flecks (≥ 65% config drop) | U (`fleckK` 0.55 → 0.15, −73%; threshold also raised) | pass |
| 4 | No ash self-light under fire | R (`sl × (1 − f.n)`) + V | pass (R) / AD |
| 5 | Ember warmth at live edges; steady under reduced flash | U (`ashWarmth`) + R (no time term; the bed flicker is held at 0.7 under reduced flash) + V | pass / AD |
| 6 | Stubble low and dark | V | AD |
| 7 | Meadow mechanic still reads | V | AD |
| 8 | Far ground band never lighter than impostors | V + U (criterion 9) | AD |
| 9 | Floor aerial darker than impostor aerial (calm, fire) | U (engineer) | pass |
| 10 | No pale band at frame bottom | V + R (`setClearColor(c.groundBody)` each frame) | AD |
| 11 | Apron ≥ 40 m; clear colour from ground body | U (`ROWS_Z`) + R (clear colour) | pass |
| 12 | Shimmer only near flames (High) | V | AD |
| 13 | Shimmer amp ≤ 0.0006, freq ×3, zero outside band | U | pass (see observation on peak offset) |
| 14 | Dark pixels don't move | U (engineer + QA threshold test) + V | pass / AD |
| 15 | Shimmer off on Medium/Low, reduced motion and title | R (gate unchanged: `caps.shimmer && !rm && frontX !== null`) | **E2E not written** (gap); pass by R |
| 16 | No paper-sheet flame bases | V | AD |
| 17 | Stable base jitter ±0.15 m y, ±0.3 m z | U (engineer: y bound and stability) + R (z uses the same hash with amp 0.3, no time or random) | pass |
| 18 | Glowing ground strip in the fire batch; steady under reduced flash | R (in the glows batch, +0 draw calls; alpha from sim intensity, no time term) + V | pass (R) / AD |
| 19 | Glow strip doesn't blow out | V | AD |
| 20 | *(Optional, M96-18)* spot-fire tufts | — | **not attempted** (decision 14) |
| 21 | *(Optional, M96-21)* fire-stopped beat | — | **not attempted** (decision 14) |
| 22 | *(Optional, M96-21)* collapse helper | — | **not attempted** (decision 14) |
| 23 | Hot rocks dark with warm rim | V | AD |
| 24 | Prop fire-light gain cap; below bloom threshold | U (engineer + QA) | pass |
| 25 | Logs: charcoal plus crack emissive | V | AD |
| 26 | Stream foam tinted, alpha ≤ 0.25 | V + R | AD |
| 27 | Foam fades near the camera and at grazing angles | V | AD |
| 28 | Calm water unchanged | V | AD |
| 29 | No hair-thin trunk line | V | AD |
| 30 | `fgTrunkAlpha` culls below 0.35 | U (engineer) | pass |
| 31 | Fox face visible with ember | V | AD |
| 32 | Halo ~0.8 r, below head width, α ≤ 0.45, behind head | U (engineer + QA) | pass |
| 33 | Fading vs fresh distinct; no flicker under reduced flash | U (halo size) + V | pass / AD |
| 34 | Owlets read as owls | V | AD |
| 35 | ×1.3 is render only; rider doesn't hide the fox's head | U (scale; GOLDEN) + V (rider) | pass / AD (see observation on the riding size) |
| 36 | Owl swoop reads as a bird | U (wings spread at pick, engineer) + V | AD |
| 37 | Title Settings clean (column ≤ 0.15 opacity, inert) | U (engineer + QA) + E + V | pass (U) / CI |
| 38 | Restored on Back, Esc or scrim; focus to Settings; instant under reduced motion | U (all three closes and focus) + E (Esc; reduced motion) | pass (U) / CI |
| 39 | Sheets: no read-through; backdrop closes | V + existing U (backdrop close) | AD |
| 40 | Scroll cue on Settings (title, pause) and overflowing sheets | U (presence in title and pause) + E (phone) + V | pass (U) / CI |
| 41 | Cue behaviour: 8 px, scroll up, fits, resize, content change | U (helper and component) + R (ResizeObserver path; not in jsdom) | pass |
| 42 | Cue decorative; Back clickable at the bottom; tab scrolls clear | U (`aria-hidden`, nothing focusable) + E (Back click) + R (`pointer-events: none`, `scroll-padding-bottom: 56px`) | pass (U) / CI |
| 43 | Run-over grid: one-line labels, shared value baselines | E (1280×720, 390×844) + V | CI |
| 44 | "Backburns held"; `dt`/`dd` pairing and order unchanged | U (QA + `copy.test.ts`) + E (`m3-feel`) | pass / CI |
| 45 | Title actors on their own lane | V + R (`TITLE_GROUND_LINE`) | AD |
| 46 | Prompt and separator contrast ≥ 4.5:1 | V | AD |
| 47 | Heading focus ring only from keyboard | U (engineer, `data-quiet`) + E | pass (U) / CI |
| 48 | Touch controls and "Tap to play" from first load on coarse pointer | U (`initialInputMode`, touch and kbd render) + E | pass (U) / CI |
| 49 | One Soaked toast (refresh in place) | U (engineer) | pass |
| 50 | Never two Soaked rows | U (engineer, including id reuse during the exit fade and after a push-out) + E (strict sampler) | pass (U) / CI; **see QA-1** (the opposite failure: zero visible rows under a hint) |
| 51 | *(Optional, M96-17)* Low smoke | — | **not attempted** (decision 14) |
| 52 | Draw calls ≤ +1 | R (glow strip shares the glows batch: +0 by construction) | **P not measured** |
| 53 | p95 ≤ baseline × 1.10 | P | **not measured / not documented** (gap) |
| 54 | Bundle ≤ 2 KB gzip | build before and after | **fail: QA-2** |
| 55 | `ThreeRenderer.ts` ≤ +10 lines; `loop.ts` unchanged | R (+1; `loop.ts` 0) | pass |
| 56 | Numbers in config with M96 IDs; strings in `copy.ts`; UI has no graphics import | R | pass |
| 57 | Sim unchanged; GOLDEN; no new `Math.random` | U (full suite) + empty diff + R (no `Math.random` in changed render files) | pass |
| 58 | 2D renderer and M4.95 tree files untouched | R | **deviation:** `treeMaterial.ts` was refactored (`farFogCut()` extracted, output identical). Architect or PM to accept. 2D E2E: CI |
| 59 | Every tier holds | V | AD |
| 60 | Reduced motion: shimmer off, no new animation, UI instant | R + E (title restore `0s`) + V | pass (R) / CI; shimmer E2E missing |
| 61 | Reduced flash: strip, warmth and ember steady | R + V | pass (R) / AD |
| 62 | Keyboard and screen reader order unchanged; dimmed content inert | U (focus returns, inert, `dt`/`dd` order) | pass |
| 63 | Contrast AA, including the cue | V | AD |
| 64 | Touch targets ≥ 44 px; fade never covers a control | E (Back clickable at the bottom) + R | CI |
| 65 | typecheck, typecheck:e2e, test:run, build | see Commands | pass |
| 66 | QA report maps every criterion; optional marked; CI state | this document | done |
| 67 | Owner exit test | V | owner |
| 68 | Art-director pass | V | AD |
| 69 | README, decisions, tech review, fidelity audit | D | **open:** `docs/milestones/m4.96/README.md` doesn't exist (no exit-test, perf/bundle table or still-weak list yet); `fidelity-audit.md` is updated; decisions E1/E9 record the Soaked rule |

## Bugs

### QA-1 (Minor): a re-soak under a tutorial hint shows no Soaked toast at all
- **Where:** `src/game/feedback.ts`, the `soaked` case → `refreshToast`. It extends any live Soaked row in `toastList`, even one the HUD isn't showing.
- **Effect:** while a hint is up, `stackItems` leaves room for **one** toast. After `soaked`, then `noEmber` 100 ms later, the stack shows only `noEmber`. A re-soak then extends the hidden Soaked row and publishes nothing, so the player gets no Soaked feedback. Before M4.96, the re-soak pushed a new, visible row. The tutorial hint is up early in a run, which is exactly when a player first wades into water.
- **Suggested fix:** refresh in place only when the Soaked row is the **newest** row (or when it's within the visible slice for the current hint state). Otherwise take the `soakToast` path, which already moves it to the end and reuses the id.
- **Test:** `it.fails('shows a Soaked row after a re-soak while a tutorial hint hides the older Soaked toast')` in `feedback.test.ts`. Flip it to `it` once fixed.

### QA-2 (Minor, budget): bundle growth over the 2 KB gzip ceiling (criterion 54)
- **Measured:** `npm run build` on `HEAD` against the working tree:
  - ThreeRenderer: 243.79 → 246.00 kB gzip (**+2.21 kB**).
  - index JS: 88.77 → 90.08 kB (**+1.31 kB**).
  - index CSS: 9.16 → 9.47 kB (**+0.31 kB**).
  - About **+3.8 kB gzip** in total; other chunks move by ±0.1 kB of noise.
- **Effect:** this is over budget. It isn't user-visible on its own.
- **Suggested fix:** either trim (for example, the long M96 comment blocks inside GLSL template strings ship in the bundle) or record an accepted deviation with the PM in `decisions.md` and the README.

### Observations (not bugs)
- **Shimmer peak offset:** the shader adds `sin + sin` on x, so the peak per-axis offset is 2 × `SHIMMER_AMP` = 0.0012 UV. The spec says "amplitude ≤ 0.0006". The config value meets the wording, and the baseline had the same form at 0.0016 per term. PM to confirm which one the spec meant.
- **Riding owlet size:** the comment in `owlet.ts` says the new seat (0.80 × 1.3) is "1.04× the old riding size". The old size was 0.92, so the rider is actually **~13% larger** than before. Criterion 35 (fox head and ears not hidden) rests on the `e-*` actor shots. The art director should check the riding pose specifically.
- **Title storage note:** `.title-storage` sits outside `.title-col`, so it isn't dimmed behind Settings. It's small and fixed at the bottom, so this is minor.
- **ScrollCue ResizeObserver:** children removed later aren't unobserved until unmount. This is harmless but grows slightly with view switches in the pause dialog.
- **`focusVisible: false`:** the option needs a recent engine. Playwright's Chromium 161 supports it, so the E2E is sound. Older Safari may still show a ring on first launch, which would be cosmetic.
- **Shimmer band:** the band is projected from the front ±4 m only, not per burning column. A wide crown fire behind the front gets no haze, which is consistent with criterion 12's intent.
- **Hybrid touch laptops:** `(pointer: coarse)` reads the primary pointer, so they start on keys and switch to touch on the first touch `pointerdown` (loop). A phone with a Bluetooth keyboard starts on touch and switches on the first game key. Both are correct.
- **Tier switches:** the glow strip and ash warmth have no tier-specific state (strip in the shared glows batch, warmth in vertex colours). The clear colour is written every frame, so a tier switch or context restore can't leave a stale clear colour.

## E2E review (type-check only)
- `e2e/m3-feel.spec.ts`: a label swap only. Low risk.
- `e2e/m496-ui.spec.ts`: deterministic waits. Risks to watch in CI:
  1. The run-over test holds ArrowLeft until `w.over` (capped by sim time). It's slow on SwiftShader, so it may need `test.setTimeout`.
  2. The Soaked test uses a "stay" autopilot that may not re-soak. It's strict against two rows, but weak on refresh coverage. The unit tests carry criterion 50.
  3. The reduced-motion test checks a `0s` transition, so it doesn't depend on timing.

## Other changes made by QA
- No production code changes. The baseline build ran in a temporary `git worktree` inside the repo, which has been removed and pruned.

## Coverage gaps
- **Perf not measured:** draw calls (52) and p95 (53) weren't measured by QA, and the engineer hasn't documented them; there's no README yet (69).
- **No shimmer E2E** for criteria 15 and 60 (High plus reduced motion → strength 0). The gate is unchanged code, verified by review only.
- **E2E isn't CI-verified.** Medium and Low aren't covered by E2E for any render fix. Those are visual only (`e-*` shots).
- **Most render criteria are visual** (1, 6–8, 10, 12, 16, 19, 23, 25–29, 31, 33–36, 45, 46, 59, 63, 67, 68). They need the art director and owner.
- **ResizeObserver and orientation paths of ScrollCue** aren't exercised in jsdom; they're covered by review and the phone E2E only.

## CI verification (PR #1, 2026-12-24)

The first CI run of the M4.94–M4.96 E2E specs failed 5 tests in 3 shards. All are fixed in the same PR:

| Test | Kind | Fix |
| --- | --- | --- |
| `m494-calm-scene` High and Medium: "the canvas is opaque" (mean α ≈ 248) | **Real bug** (M4.95) | Alpha-to-coverage tree cards and ridge coverage left α < 1 in the post target, and the grade pass (the last pass) copied it to the canvas. `grade.ts` now writes α = 1 |
| `m36-title` "reduced motion stops the prompt pulse": opacity 0.85 | Stale test | M4.96 design spec (M96-13) makes the reduced-motion prompt a static 1 for ≥ 4.5:1 contrast. Updated the expectation |
| `m496-ui` "Press Enter to play" (fine pointer) and "Tap to play" (touch) | Test bug | On first launch How to play is open and the title prompt is hidden (M4.5 U-10). The sheet's Play button carries extra screen-reader text, so the exact-name lookup found nothing. The tests now check the sheet's Play button |
