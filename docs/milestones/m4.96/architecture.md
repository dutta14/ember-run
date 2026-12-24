# M4.96 Everything else on screen: architecture

Roadmap row: [ROADMAP.md, Phase 4](../../ROADMAP.md). The audit came first, as the row requires: [fidelity-audit.md, M4.96 audit](../../fidelity-audit.md#m496-audit-2026-12-23) has 21 findings (1 P0, 10 P1, 10 P2), each with a screenshot, a root cause and a target. This document turns them into a change plan. It doesn't repeat the audit; read the audit first.

Presentation and UI only:
- `src/sim` isn't touched, and GOLDEN, seeds and every rules table stay the same.
- The 2D (Pixi) renderer is out of scope.
- Trees are out of scope (M4.95).

## Scope (owner priorities)

The owner asked for M4.95 and M4.96 to finish the same night and delegated approval of the audit priorities to the architect. This is recorded in the README.

| In M4.96 | Findings |
| --- | --- |
| Must close (P0, P1) | M96-1 ash ground; -2 heat shimmer; -3 flame sheet bases; -4 carried ember; -5 hot rocks and logs; -6 far ground band; -7 stream foam; -8 frame bottom; -9 foreground trunk line; -10 owlet and owl swoop; -11 Settings panel |
| Cheap UI P2s, in scope | M96-12 run-over grid; -13 title hint, contrast and phone How to play; -14 duplicate Soaked toast |
| If time (P2, render only) | M96-21 burn-down after "Fire stopped"; -18 spot-fire tufts (with -3); -17 Low smoke balls |
| Moved | M96-15 → M13 (what a refuge "failed" state means once the fire has stopped; needs a design call). M96-16 → M5 (debug-hook camera snap; tooling). M96-19 → M22. M96-20 → M16.1 |

## Change plan by area

Each work package is independent and touches a disjoint set of files where possible, so they can land in any order.

| WP | Findings | Files | Approach |
| --- | --- | --- | --- |
| **A. Ground** | M96-1, M96-6, M96-8 | `render/three/terrain/ground.ts`, `understorey.ts` (stubble), `config.ts` `ART.ASH` / ground colours, `ThreeRenderer.ts` clear colour (≤ 3 lines) | **Ash:** charcoal base with sparse mid-grey patches, about 70% fewer flecks, no self-light under the fire grade, and an ember warmth near live edges. The stubble then stops reading as spikes against it.<br>**Far ground band:** cap the back floor's fog at the impostor value; aerial tint = horizon × 0.6.<br>**Frame bottom:** front apron to +40 m, and the clear colour = the ground body colour |
| **B. Fire** | M96-2, M96-3, (M96-18, M96-21) | `post.ts` `ShimmerShader`, the shimmer band in `ThreeRenderer.ts` (existing lines; no growth), `fire.ts` ground cards, `batch.ts` sheet branch | **Shimmer:** a narrow band just above the flame tops, ±4 m; amplitude ≤ 0.0006; frequency ×3; weighted by flame luminance so dark pixels don't move.<br>**Sheet bases:** noise-eroded, feathered bottom 15–20%; base height jittered ±0.15 m and z ±0.3 m per card; an additive ground-glow strip along the line.<br>**If time:** narrower stacked spot tufts, and a render-only burn-down on stopped columns |
| **C. Props, water, foreground** | M96-5, M96-7, M96-9 | `props.ts`, `materials.ts` (log crack emissive), `terrain/water.ts`, `fgTrunk.ts` | **Rocks:** a per-material cap on fire-light gain (about 0.5), keeping luminance below the bloom threshold, sooty and darker, with a warm rim only.<br>**Logs:** emissive only in the crack mask.<br>**Foam:** tinted by light and grade, α ≤ 0.25, faded by screen size near the camera and at grazing angles.<br>**Foreground trunk:** culled when scale < 0.35, or opacity fades with width |
| **D. Actors** | M96-4, M96-10 | `actorsFx.ts` `carriedEmber`, `species/owlet.ts`, `actors.ts` `drawSwoop` (+ owl species file) | **Ember halo:** about r·0.8, α ≤ 0.45, at the mouth and behind the head.<br>**Owlet:** ×1.3, with ear tufts, a pale facial disc and two eye dots readable at 12 px.<br>**Owl:** a dark leading edge, visible primaries, and spread wings in the swoop.<br>Actor hit areas and speeds live in the sim and don't change. The owlet's ×1.3 is visual scale only |
| **E. UI** | M96-11, -12, -13, -14 | `ui/title.css`, `ui/index.css`, `ui/*Settings*`, `RunOver.tsx` + `dialogs.css`, `TitleScreen.tsx`, `game/feedback.ts` | **Settings:** while a flyout or sheet is open, dim the title block or use panel α 0.97, plus a bottom fade and scroll cue on scrollable panels.<br>**Run-over:** a shorter label, or values aligned to the grid baseline.<br>**Title:** actors on a lane below the menu; the hint ≥ 4.5:1 contrast; `:focus-visible` only; touch controls listed on coarse pointers.<br>**Toast:** merge `soaked` within `UI.MERGE_WINDOW_MS` |

**Copy:** WP E changes on-screen strings (the run-over label, possibly a scroll cue, the touch-controls text in How to play). The Copywriter owns the exact text, and strings stay in the existing UI copy location (match how `RunOver.tsx` and How to play hold their strings today).

## Constraints

- **Hub files:** `ThreeRenderer.ts` at most +10 lines in total; `loop.ts` unchanged. If a change needs more, it goes into the owning module.
- **Config:** every new number goes in `src/config.ts` with a comment citing the M96 ID.
- **Accessibility:**
  - Reduced motion still freezes the shimmer (it does today) and the ember flicker.
  - Reduced flash keeps the fire glow strip steady.
  - UI changes keep focus order, focus-visible rings on interactive controls, and AA contrast.
- **Tiers:** every change holds at High, Medium and Low. Shimmer exists only on High.
- **Budgets:**
  - Draw calls: +1 at most (the ground-glow strip may be part of the existing fire batch; prefer that).
  - Bundle: about 2 kB gzip.
  - Frame time: p95 must not rise more than 10% (`scripts/m495-perf.mjs` against this milestone's baseline build).

## Test strategy

- **Unit:**
  - the pure helpers that change: the shimmer band and weight helper, the foreground-trunk cull threshold, toast merging for `soaked` (feedback tests exist), and the run-over grid label
  - colour checks on the config values: the ash base is darker than L* 35; the ember halo radius is below the fox head width
- **E2E (CI only; typecheck locally):**
  - Update any spec that asserts on the changed UI strings or Settings structure.
  - Add one spec: open Settings from the title and from pause, assert the title block isn't visible behind the panel (opacity or `aria-hidden`) and that a scroll cue shows when the content overflows.
  - Add one spec for a single merged Soaked toast.
- **Visual gate:** re-run `scripts/m496-shots.mjs` (all tiers, desktop and phone) after the fixes. The art director checks every in-scope finding against its audit screenshot.
