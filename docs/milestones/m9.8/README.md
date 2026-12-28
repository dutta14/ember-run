# M9.8: Frame budget overlay

**Status:** in progress · **Branch / merge:** `game/m9.8` · not merged · **Record:** light (a debug-only tool players never download, [decision 1](decisions.md); adds: none)

## Scope

A `?debug=1` overlay that shows this frame against its budget: frame ms (p50/p95 over a rolling window), sim ms, render CPU ms, draw calls, triangles, particles and lights, against per-tier targets ([decision 3](decisions.md)). It works in any build as a lazy debug chunk ([decision 2](decisions.md)), reads the existing render timer and renderer debug info, and adds only a minimal sim-timing hook to the loop ([decision 4](decisions.md)). M10 uses it on the phone; M12 turns its targets into the written budgets.

**Exit test:** On the phone over the local network, the overlay shows the frame breakdown in calm and full-fire scenes. Production bundles unchanged (asset-plan and bundle checks) → **pending**

## Kickoff checks

| # | Conflict or question (R8) | Resolution |
| --- | --- | --- |
| 1 | The row says "dev and test builds only", but every debug tool runs in production behind `?debug=1` as a lazy chunk, and M10/M12 must measure the build players run | Any build, lazy chunk; [decision 2](decisions.md) |
| 2 | The row says "against per-tier targets", but tech.md leaves budgets to M12 and forbids inventing hard limits | 16.7 ms frame target plus provisional measured × 1.5 count targets; [decision 3](decisions.md) |
| 3 | The row says "no new measurement code in the shipped game", but sim ms isn't measured anywhere and can't be from outside the loop | A minimal loop hook, the timer in the debug chunk; [decision 4](decisions.md) |
| 4 | The research full pass is 838 units × 2 coders | All of it in this milestone; [decision 5](decisions.md) |
| 5 | The row names codebook v1.3; v1.4 is current | v1.4; [decision 6](decisions.md) |

- **Polish items that fit here:** none.
- **Research requests:** a Description column on the light template's defect ledger: accepted ([decision 7](decisions.md)).
- **Research prerequisites:** codebook v1.4 (ready, RD16); the extracted units through M9.7 (ready).

## Plan

1. A debug-only `FrameBudget` model (pure, tested): rolling frame, sim and render samples → p50/p95, plus the latest counts, each paired with its target and an over/under state.
2. The sim-timing hook in the loop, active only once the debug hook is installed.
3. The overlay view in the debug chunk, extending `DebugOverlay`; the 2D view shows what its renderer reports.
4. Provisional targets per tier, from measured values × 1.5, in one table the overlay and M12 share.
5. Bundle and asset-plan checks show the player paths unchanged except decision 4's hook.
6. The owner's phone check over the local network (calm and full-fire scenes).

**Code architecture:** `src/game/frameBudget/` is one lazy chunk with the render timer. `budgetProbe.ts` (the entry) installs `FrameClock.probe` and the timer's sink; `frameBudget.ts` is the pure model; `targets.ts` holds the provisional targets; `budgetView.ts` writes the text into its own element ([decisions 8–13](decisions.md)).

## Evidence

| Check | Result |
| --- | --- |
| Bundle per load path (`gzip -9`, sum of the JS each path downloads) | `cb6d847` → M9.8: 3D 362,732 → 362,780 B, 2D 207,292 → 207,348 B. With chunk hashes masked (they change the gzip size by a few bytes) both paths grow by **47 B**, all in `index`: 31 B for the clock probe (113 B minified) and 16 B for the changed lazy import and its call (21 B minified) |
| Other chunks | `ThreeRenderer`, `Renderer`, `weather` and the player stylesheet are identical apart from chunk hashes. The overlay is only in `budgetProbe` (1,776 B, was `renderTiming` 573 B), loaded with `?debug=1` |

## Defect ledger (R2)

| # | Milestone | Finder | Stage found | Severity | Area | Escaped-to | Description | Fix commit |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 1 | M9.8 | qa | QA | Minor | tools | QA | A GPU-fenced `timeRender` window stalled each frame, so the overlay's frame ms (and the frame after the window) read OVER while it was open; decision 10 kept only render ms clean | `a4e2c0f` |
| 2 | M9.8 | qa | QA | Minor | tools | QA | The first frame after a hidden tab comes back carries the whole hidden time as one frame-ms sample (the clock resyncs only on resume); it can't move p95 once the 120-frame window is full | open |
| 3 | M9.8 | qa | QA | Minor | docs | QA | Every triangle base (190,404, 101,586, 35,868, 13,756) and the High 56 / Low 31 draw maxima exist only in gitignored `screens/*-perf.txt`; the committed M8 table has means 55.7 and 30.7 (Low × 1.5 = 46, not the 47 in `targets.ts` and the E2E) | open |

## Effort (R3)

| Item | Record |
| --- | --- |
| Dates | 2026-12-27 → |

## Research closeout

| Item | Record |
| --- | --- |

## Still weak

- To be filled at closeout.
