# M4.94 Calm-scene fidelity: QA report

**Scope:** render only. `git diff --stat src/sim` is empty, and the GOLDEN test in `world.test.ts` passes without re-pinning. Nothing under `src/render/pixi` or `src/render/*.ts` changed.
**Status:** unit tests are green locally. The E2E spec is **type-checked only and awaits CI**, because AGENTS.md says not to run Playwright locally. Nothing is committed or pushed, and no CI run was dispatched.

## Commands

| Command | Result |
|---|---|
| `npx tsc --noEmit` | pass |
| `npm run typecheck` (app + `tsconfig.scripts.json`) | pass |
| `npm run typecheck:e2e` | pass |
| `npm run test:run` | **1045 passed** (after the engineer's fix pass; the 3 QA-1 `it.fails` are now `it`). |
| `git diff --stat src/sim` | empty |

## Test counts (M4.94 files)

| File | Tests | Notes |
|---|---|---|
| `src/render/three/skyAnchor.test.ts` | 47 | Horizon band clamp, sun placement sweep over 9 frames (390×844 … 3840×1080), portrait HUD clearance, the camera tilting or rising moves the band, a run sweep |
| `src/render/three/backdropRows.test.ts` | 50 | Determinism, clearings every km, clearing share, tall-tree rate and bounds, jitter, no twins, max gap vs the desktop frame, conifer-only (`rowSpecies`), cap pop (QA-1, now passing), block budget, pan overlap at density 1/0.85/0.6 |
| `src/render/three/ridges.test.ts` (new) | 11 | `farCrest` anchor ridge per tier (High/Medium R1 at z −420, Low R2 at z −320), crest and saw determinism, no comb, emergent spires 2–25% |
| `e2e/m494-calm-scene.spec.ts` | 7 | High, Medium, reduced motion, Low and then phone portrait (one shared page, `describe.serial`), refuge inset, fire near. Low is the default; High is used only for the High test. |

## Criteria → test mapping

Key: **U** = unit test (green locally). **E** = E2E, awaiting CI. **V** = visual review (art-director or owner screenshots; the E2E attaches shots with `info.attach`). **P** = perf probe. **D** = docs.

| # | Criterion (short) | Coverage |
|---|---|---|
| 1 | No stair-stepped crest, tip or impostor edges at H/M/L, 1× and 2× | V (the E2E attaches High, Low and portrait shots) |
| 2 | Soft, irregular spruce tips | V |
| 3 | Criteria 1–2 hold on Low (no MSAA) | V (Low shot attached) |
| 4 | Ridges sit behind nearer objects and in front of the sky | V |
| 5 | `discard` audit | V and code review (decisions.md) |
| 6 | Visible horizon gradient above the crest | V; E checks the band is anchored inside [bandMin, bandMax] at H/M/L |
| 7 | Horizon helper returns 0…1 and follows the crest | U (`horizonFrac` clamp for ndcY −4…4; the `SkyAnchor` band moves when the camera tilts or rises; the run sweep stays in 0…1); U `farCrest` per tier; E checks the band at H/M/L |
| 8 | No band, seam or step below the horizon | V |
| 9 | Aerial fade toward the sky behind | V |
| 10 | Calm fog on the middle rows matches | V |
| 11 | Fire haze path unchanged | **E** fire near (ridge `uN == n` with n ≥ 0.5, sun ≤ its fire alpha, opaque frame, clean console) + V |
| 12 | Soft rounded clouds | V |
| 13 | Reduced motion stops drift | **E** (unpaused run: the residual drift stays constant over 6 frames; control with the flag off shows drift > 1e-4) |
| 14 | Two cloud layers on H/M, one on L | E checks the octave path per tier (5/4/3) + V |
| 15 | Sun visible upper right, above the crest, at 1280×720 and 390×844, clear of the HUD | U (sun sweep, portrait top clearance, x band) + **E** (High and Low desktop and 390×844 portrait: alpha > 0.3, inside the frame, above the crest, the disc's distance from every `.hud-*` plate > its radius) |
| 16 | High god rays follow the disc | V |
| 17 | Lit right side, shaded left side, smooth ridge shading | V |
| 18 | Subtle rim on H/M, none on L | V |
| 19 | Exposure within baseline | V |
| 20 | High shadow map still covers the play area | V |
| 21 | Clumps, clearings and varied heights | V + U (clearing share B3 0.147, B2 0.119, B1 0.079, all within the design §6 ranges) |
| 22 | Deterministic rows | U |
| 23 | ≥ 1 clearing per km, height bounds, about 1 in 12 tall trees, conifer-only | U (multi-seed). See deviation (a). |
| 24 | Never exceeds the cap; thins a clump rather than dropping off one end | U: cap, per-block budget, no pops on High, identical slots and heights in every pan overlap at 1/0.85/0.6 (QA-1 fixed) |
| 25 | Max clearing narrower than a screen width at desktop | U (max gap < half the visible row frame at desktop calm framing) |
| 26 | Refuge inset correct | **E** (Low, seed 16: every inset anchoring has `sun.w === 0` and the band inside [bandMin, bandMax]; opaque frame, clean console, shot attached) + V |
| 27 | Fire scenes not regressed | E fire-near sanity + existing fidelity specs in CI + V |
| 28 | Reduced flash: no new flicker | V |
| 29 | Low: no WebGL or console errors | **E** |
| 30 | High: same, wide shot attached | **E** |
| 31 | 2D renderer untouched | diff check (empty) + existing 2D E2E in CI |
| 32 | Sim unchanged, GOLDEN passes | U (full suite) + empty diff |
| 33 | High p95 ≤ 20 ms | P (owner or engineer probe; not run by QA) |
| 34 | Draw calls unchanged | P |
| 35 | Bundle ≤ 1 KB gzip | P. About 3 kB was accepted in decision 12. |
| 36 | Owner exit test | V (`scripts/m494-shots.mjs`) |
| 37 | Art-director pass | V |
| 38 | Docs | D |

## Bugs

### BUG M4.94-QA-1 (fixed): trees pop in and out at the visible edges of the middle rows when the instance cap binds
- **Where:** `src/render/three/backdropRows.ts`, `genRow`.
- **Cause:** two things. (a) The gap-cap and no-twins rules read the previous kept tree (`prevX`/`prevH`), rebuilt from a warm-up start that moved with the window. (b) Over the cap, trees were trimmed from both window ends, including on-screen ones.
- **Fix (decision 18):** keep decisions are stateless per slot (own hashes, lattice neighbours, clearing cells; gap cap by a stateless lookback). The twin push uses the neighbour's final height from a scan that starts at a provable chain start. The cap is a world-fixed block budget (≤ 4 of every 6 slots), so edge trimming is gone.
- **Tests:** the three `it.fails` are now `it`. Added a block-budget test, and pan-overlap tests for every row at density 1, 0.85 and 0.6 (3 seeds, 0.37 m steps over 600 m) asserting identical slots and heights in each overlap.

### Code-review items (fixed by the engineer)
- **Coplanar far-spruce impostors speckled** where blended soft edges overlapped with depth writes on. The spires now draw in their own `depthWrite: false` pass after the ridge (decision 19). Covered by a `ridges.test.ts` unit test; 2× crest crop checked.
- **`fwidth` inside a per-pixel branch** in the crest tip band. Derivatives are now computed before the branch (decision 20).

### BUG M4.94-QA-2 (fixed): twin tall trees on either side of a clearing
- **Steps:** seed 1, row B1. Two tall trees at x 939.39 and 947.98, both exactly 16.25 m tall, either side of a clearing. This breaks design §6 ("no twins").
- **Cause:** the clearing branch reset `prevH = -1`, so the twin check forgot the previous tree.
- **Fix:** keep `prevH` across clearings and track the last kept tree's x in `treeX` for the twin-distance test. `prevX = clr[1]` still drives the MAX_GAP thinning. Covered by the "no twins" unit test across several seeds.

## Other changes made by QA
- **`rowSpecies(id, shares, H, hMax)`** moved from backdrop.ts into backdropRows.ts so the conifer-only rule can be unit tested. Behaviour is unchanged.
- **ridges.ts:** comment fix only. "Low drops R1" now reads "Low drops R4", which matches the code and `farCrest`.
- Deleted the `scratch-qa/` probe directory.

## Stale or weak tests strengthened (the original E2E spec)
- **The reduced-motion test was vacuous.** `calmScene` pauses the game, and a paused frame has `animDt = 0`, so the renderer clock and cloud drift were frozen whether or not reduced motion was on. It now runs unpaused, checks that the run advanced, and checks that the residual drift (`uCloudX − camX·0.0005`) is constant. A control with `setFlags({ reducedMotion: false })` must show drift, so the test can now fail.
- **The portrait test was conditional.** HUD clearance was checked only `if (alpha > 0)`, which can pass silently. It now asserts alpha > 0.3 unconditionally, uses the spec's **390×844** (`VIEWPORTS.portrait` is 430×860), checks the disc against every `.hud-*` plate, and watches the console.
- **Added:** the HUD-clearance check on the High desktop test, a Medium test (4-octave path, `ridges == ART.TIER.medium.ridges`), the refuge inset with no sun, and the fire-near sanity check. The Low ridge count is now exact (`ART.TIER.low.ridges`) instead of just > 0.
- Private renderer reads are listed in the spec's header comment.

## Spec deviations and coverage gaps
- **(a) Height bounds:** the clearing-edge shrink and the twin push can take heights down to `hMin·0.85·0.94`, which is below the PM's `hMin`. The unit test pins the actual floor. The PM or architect should accept this or tighten it.
- **Cap behaviour:** fixed (QA-1). Dense stands now top out at about one tree per spacing, so the rows are about 10% sparser than the first pass (decision 18).
- **Portrait sun x** is 0.62, not the design's 0.68 → 0.60 (decision 17). The tests use the config value.
- **Bundle:** about 3 kB growth was accepted against a 1 kB spec (decision 12).
- **Not covered:**
  - HUD clearance on landscape phones (for example 844×390).
  - Safe-area insets on notched phones (decision 17).
  - Perf criteria 33–35, which QA did not measure.
- **E2E risk to watch in CI:**
  - The fire-near fixture uses a per-step controller to hold the fire 8–12 m behind the fox. If the fox's heat ends the run first, the fixture assertion (`over === false`) fails. In that case adjust the fixture, not the haze assertions.
  - The inset test depends on M1.5's seed-16 `DROP_AND_GO` plan still showing the inset.
