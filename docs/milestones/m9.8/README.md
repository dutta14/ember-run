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
| Bundle per load path (`gzip -9`, sum of the JS each path downloads) | `cb6d847` → M9.8: 3D 362,732 → 362,781 B, 2D 207,292 → 207,343 B. With chunk hashes masked (they change the gzip size by a few bytes) both paths grow by **47 B**, all in `index`: 31 B for the clock probe (113 B minified) and 16 B for the changed lazy import and its call (21 B minified) |
| Other chunks | `ThreeRenderer`, `Renderer`, `weather` and the player stylesheet are identical apart from chunk hashes. The overlay is only in `budgetProbe` (1,835 B, was `renderTiming` 573 B), loaded with `?debug=1` |
| **Exit test: phone over the local network** | **Met (owner, 2026-12-27):** production build (`npm run build`, `vite preview --host`, `game/m9.8` at `4672afa`) on the owner's phone over Wi-Fi, `?seed=3&debug=1&renderer=3d`, calm and full-fire scenes. Owner: *"things look good."* The overlay showed the frame breakdown and stayed clear of the HUD. No screenshots or numbers were kept, so this records the owner's visual check, not a measurement |

### Target sources

The base of each count target in `src/game/frameBudget/targets.ts`: the highest value per tier over every local `*-perf.txt` log, leaving out samples with extra animals placed. The logs sit in gitignored `docs/milestones/*/screens/` folders, so their lines are quoted here in full ([decision 16](decisions.md)). M8's committed table gives means of three runs (High fire 55.7 draws, Low fire 30.7), which is why it reads lower.

| Tier | Base | Log line | Run | Viewport | Text |
| --- | --- | --- | --- | --- | --- |
| High | draws 56 | `m8/screens/c48-perf.txt:12` | M8 skinned stress, fire, no animals placed; line 19 also reads 56 | 1280×720, DPR 1 | `c48 high 1 fire none r1 load 11.2: mean 31.07 ms, p50 31.00 ms, p95 36.50 ms, n 304, draws 56, tris 166844` |
| High | triangles 190,404 | `m8/screens/c48-perf.txt:17` | M8 skinned stress, calm, no animals placed | 1280×720, DPR 1 | `c48 high 1 calm none r2 load 8.4: mean 33.63 ms, p50 33.10 ms, p95 41.00 ms, n 281, draws 54, tris 190404` |
| Medium | draws 47, triangles 101,586 | `m4.96/screens/m496-after2-perf.txt:6` | M4.96 final, fire; every Medium line reads 47 draws | 1280×720, DPR 1 | `m496-after2 medium 1 fire: mean 22.13 ms, p95 26.60 ms, n 432, draws 47, tris 101586` |
| Low | draws 31 | `m8/screens/c48-perf.txt:16` | M8 skinned stress, fire, no animals placed; line 23 also reads 31 | 1280×720, DPR 1 | `c48 low 1 fire none r1 load 8.5: mean 15.66 ms, p50 15.50 ms, p95 18.50 ms, n 614, draws 31, tris 34222` |
| Low | triangles 35,868 | `m8/screens/c48-perf.txt:5` | M8 skinned stress, calm, no animals placed | 1280×720, DPR 1 | `c48 low 1 calm none r0 load 14.0: mean 20.20 ms, p50 20.10 ms, p95 23.80 ms, n 472, draws 29, tris 35868` |
| Low, phone (not a base) | draws 24, triangles 13,756 | `m4.96/screens/m496-after2-perf.txt:7` | M4.96 final, calm | 390×844, DPR 2 | `m496-after2 low mobile calm: mean 10.47 ms, p95 11.90 ms, n 925, draws 24, tris 13756` |

## Defect ledger (R2)

| # | Milestone | Finder | Stage found | Severity | Area | Escaped-to | Description | Fix commit |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 1 | M9.8 | qa | QA | Minor | tools | QA | A GPU-fenced `timeRender` window stalled each frame, so the overlay's frame ms (and the frame after the window) read OVER while it was open; decision 10 kept only render ms clean | `a4e2c0f` |
| 2 | M9.8 | qa | QA | Minor | tools | QA | The first frame after a hidden tab comes back carries the whole hidden time as one frame-ms sample (the clock resyncs only on resume); it can't move p95 once the 120-frame window is full | `fbabbd6` |
| 3 | M9.8 | qa | QA | Minor | docs | QA | Every triangle base (190,404, 101,586, 35,868, 13,756) and the High 56 / Low 31 draw maxima exist only in gitignored `screens/*-perf.txt`; the committed M8 table has means 55.7 and 30.7 (Low × 1.5 = 46, not the 47 in `targets.ts` and the E2E) | `ccfe6ad` |

## Effort (R3)

| Item | Record |
| --- | --- |
| Dates | 2026-12-27 → |

## Research closeout

| Item | Record |
| --- | --- |

## Still weak

- To be filled at closeout.
