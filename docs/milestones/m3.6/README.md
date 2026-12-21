# M3.6: Minimal title screen

**Status:** ✅ built 2026-12-20; typecheck and Vitest green. **E2E and screenshot baselines are pending** until the next owner-requested run (owner rule: run E2E only on a push to main or on request). Owner review pending.
**Scope:** a minimal, centred title. It has a small ember logo, the "Ember Run" wordmark with an ember → ash gradient, a tagline, a quiet "Press Enter to play" / "Tap to play" prompt, and one row of links: How to play · Settings · Goals n/3. The keys moved into the How to play flyout. Added mid-build:
- the owner's typography reference (gradient wordmark and rule);
- collision-aware flyouts (orchestrator review);
- a subtler prompt (owner feedback);
- an owner-reported render bug: the animal outline and halo in calm scenes.

## Docs

| Doc | What it holds |
| --- | --- |
| [architecture.md](architecture.md) | Components (TitleScreen, EmberLogo, Flyout), Enter/Space handling, input mode, first-launch flow |
| [pm-spec.md](pm-spec.md) | Acceptance criteria with [E2E] tags |
| [design-spec.md](design-spec.md) | Layout, type, logo, flyouts and bottom sheet, motion, accessibility |
| [copy.md](copy.md) | Prompt, links, flyout and screen-reader strings |
| [decisions.md](decisions.md) | Decisions #1–14: owner typography (#8), deviations (#9), collision-aware flyouts (#10), outline bug (#11), subtle prompt (#12) |
| `screens/` (local only, not in git) | Before/after title at 1280×720, 430×860 and 844×390, with each flyout open; outline close-ups before/after; M3.5 contrast probe (`probe/`, log in `probe/m36-probe-log.txt`) |

## Results

| Measure | Result | Budget |
| --- | --- | --- |
| Unit tests (Vitest) | 598 passing in 49 files (up from 559) | Green |
| E2E (Playwright, `npm run e2e`) | **Pending.** Last full run before the final fixes: 75 passed, 4 failed. Two were fixed afterwards but not re-run: the reduced-motion opacity expectation (now 0.85) and, earlier, the helper closing a centred flyout. Two looked load-related (an M2 2D-fallback context-teardown timeout and the M3.5 ultrawide trunk/baseline tests). New `e2e/m36-title.spec.ts` covers: Enter starts, Enter on a focused link, flyouts, bottom sheet, touch prompt, flyouts inside the viewport at 4 sizes, no console errors | Green at the next owner-requested run |
| Screenshot baselines (`m35-visual`) | **Not regenerated** (unchanged in git). Expected to differ: the title and the calm/fire outline | Regenerate once at the next run |
| Wordmark contrast (large text) over the 0.78 scrim, worst case white | Hot 3.67, mid 3.61, ash 3.39 (sky backdrop: 4.23 / 4.16 / 3.91) | ≥ 3:1 |
| Prompt contrast at the dim end of the pulse (0.55) | 5.35 at 1280×720, 5.21 at 430×860, 5.32 at 844×390 (brightest backdrop pixel) | ≥ 4.5:1 |
| Flyouts fully in view, no inner scroll | 1280×720, 1366×768, 430×860, 844×390 (How to play and Goals) | All |
| Calm halo (owner bug) | 0, exactly, beyond 30 m of fire; ramps to full at 15 m | Off in calm |
| M3.5 contrast probe, fox/rabbits ≥ 3:1 | 54/55. Every fire scene passes. The one miss is the calm "escape" fox (fire stopped 36 m behind; 2.93, up from 2.74 in M3.5) | ≥ 56/58 level |

## Owner-reported bug: a glow around the animals in calm

- **Causes** (see decision #11):
  - the halo had a 0.2 opacity floor and was full by about 28 m;
  - eyes and nose each got their own thick hull, which merged into the rabbit's dark blob;
  - flat-shaded normals tore the hull at hard edges;
  - the fox legs had no hull.
- **Fix:**
  - `haloAlpha(n)` is 0 beyond 30 m and 1 at 15 m;
  - `outlineK(n)` keeps the dark line thin and soft brown in calm, then full width and ink colour in fire;
  - hulls cover silhouette parts only and extrude along smoothed `outlineNormal`s;
  - the legs are outlined;
  - the rabbit line, halo and lift follow the rabbits' own fire gap.
- **Tests:** `src/render/shared/view3d.test.ts` (halo ramp, line factor) and `src/render/three/geometry.test.ts` (no-tear normals).
- **Screens:** `before-outline-*.png` / `after-outline-*.png`.

## Still weak

- **E2E not yet green.** Run `npm run e2e`, then regenerate the `m35-visual` baselines once with `--update-snapshots` (title and outline changes), then confirm green. Check the M3.5 ultrawide tests and the M2 2D-fallback test for load flakiness.
- **First-launch How to play still covers the title at 1280×720.** It is centred over the wordmark and the main prompt, but it now has its own "Press Enter to play" footer button (decision 14), so a first-time player can start from the panel. The E2E helper still presses Esc before clicking the main prompt. The panel footer has a unit test but no E2E yet; E2E is pending.

- **Calm-scene contrast.** In calm scenes with no halo, a dark fox over a dark forest relies on body contrast alone. The "escape" probe sits at 2.93:1, just under 3:1. It was a known miss in M3.5 too; M3.7's colour grade should fix it.
- **Sheltering rabbits.** Rabbits sheltering in the same refuge can overlap into one clump, with ears poking through each other. This predates M3.6.
- **How to play at 1280×720.** The flyout centres over the title, because it doesn't fit above or below the link row. That is correct, but it hides the wordmark while open.
- **No exit animation.** The title unmounts immediately when play starts.
