# M9.96: 2D renderer split

**Status:** ✅ shipped · **Branch / merge:** `game/m9.96` · PR pending · **Record:** light (a pure refactor: nothing a player sees or hears changes, proven by a pinned parity test, [decision 1](decisions.md); adds: [architecture.md](architecture.md))

## Scope

The 2D (Pixi) renderer, the low-end fallback, was frozen as "byte-identical" at M8–M9 and never got the 3D renderer's split. This milestone gives it the same structure. `pixi/actorsView.ts` (1,060 lines) becomes `pixi/actors/`; `pixi/fireView.ts` (697 lines) becomes `pixi/fire/`; `pixi/Renderer.ts` (486 lines) becomes a composition root of about 200 lines. **Out:** moving tuning values to config (M9.97 does all of them, [decision 3](decisions.md)); any change to what is drawn.

**Exit test:** A pinned draw-command parity test, written against the untouched code first, passes unchanged after the split at fixed seeds and times (calm, fire front, spot fires, a banked stream, a rock refuge, every quality tier). GOLDEN unchanged. All unit and E2E tests pass. `actors/view.ts`, `fire/view.ts` and `Renderer.ts` each about 200 lines or less, holding no behaviour. Player bundles change only by module overhead (reported) → **met** (2D has no quality tiers; the screen size, pixel ratio, touch and reduced-motion flags are pinned instead, [decision 7](decisions.md))

## Kickoff checks

| # | Conflict or question (R8) | Resolution |
| --- | --- | --- |
| 1 | The roadmap row's exit test asks for pixel-identical 2D screenshots, but E2E never runs locally and screenshots never go into git | Owner: a **pinned draw-command parity test** (M6's method for the 3D split), no screenshots; [decision 2](decisions.md) |
| 2 | The M9.96 row moves inline tuning numbers "found along the way"; the M9.97 row moves "whatever 2D values M9.96 left": overlapping scope | Owner: **M9.96 moves none**, M9.97 moves every tuning value; [decision 3](decisions.md) |
| 3 | M8 (architecture K8) and M9 (architecture K1) keep the 2D renderer "byte-identical" | Superseded by this row: module overhead in the 2D bundle is allowed and reported; what is drawn must not change. [Decision 4](decisions.md) |
| 4 | Pushes | Owner: standing push and CI permission for `game/m9.96`; merging still needs the owner. [Decision 5](decisions.md) |

- **Polish items that fit here:** none.
- **Research requests:** none open for this milestone (R4 shipped in M9.95; R6 is M15.5, R7 is M16).
- **Research prerequisites:** none.

## Plan

1. **Parity first:** `src/render/pixi/renderParity.test.ts`, written and committed against the untouched code, pinning the draw commands and display-list state at fixed scenes ([architecture §2](architecture.md#2-the-parity-test)). QA shows it fails when one drawn value changes.
2. Split `fireView.ts` into `pixi/fire/` (nothing else depends on its internals).
3. Split `actorsView.ts` into `pixi/actors/`.
4. Thin `Renderer.ts` into a composition root, with the scene construction, frame order, event reactions, framing and shimmer moved to their own modules; `inset.ts` builds its views through the same construction path.
5. After each step: the parity test, GOLDEN, the full unit suite, typecheck and knip pass, in their own commits.
6. Bundles measured before and after; hub line counts reported.

**Code architecture:** see [architecture.md](architecture.md): the module maps, the seams and the dependency direction (hubs construct and order; parts draw; no part imports a hub). Hub lines before → after: `Renderer.ts` 486 → 144; `actorsView.ts` 1,060 → `actors/view.ts` 101; `fireView.ts` 697 → `fire/view.ts` 93. The largest parts are `actors/refugeMarkers.ts` (274), `actors/followers.ts` (243) and `fire/emitters.ts` (217).

## Evidence

| Check | Result |
| --- | --- |
| Parity test | `src/render/pixi/renderParity.test.ts`, committed first against the untouched code (`4ec9bd3`): 18 pinned hashes, from building the stage through 16 scenes to destroying it. Unchanged after each of the three splits; only its two import paths moved |
| The parity test can fail | 41 single-value changes to the untouched code (colours, alphas, sizes, positions, camera shakes and holds), one at a time in a copy outside the repo. The first draft missed 5; scenes were added before pinning, and all 41 now fail it |
| QA fail-proof (against the split code) | 42 single-value changes across the new modules (plume tint, vignette alpha, fox vertex, framing spring, refuge icon size, `frame.ts` order swaps, missing `reactions.ts` calls, `sceneGraph` layer swaps, `resetRun` lines), one at a time in a scratch worktree. 37 failed it. Of the 5 that passed, 2 are equivalent order swaps (`smokeVeil`/shimmer; glows/plume), 1 is the near-miss threshold 0.7 → 0.69 (finer than the frame step), and 2 were real gaps (R2 #1). Two scenes were added, pinned from `4ec9bd3`; both gaps now fail it |
| QA-added scenes | `caughtTwice` and `nearMissRestart`, run on a second renderer after `destroy`, so no existing pin moved. `runReset.test.ts` adds 5 focused checks of what `resetRun` clears (leave arc, framing holds, heat shake, spring snap, near-miss pulse) |
| GOLDEN (`world.test.ts`) | Unchanged |
| Unit suite | 134 files, 2,633 tests → 136 files, 2,644 tests, all passing (3 runs); typecheck, `typecheck:e2e`, knip and build clean |
| Hub lines | `Renderer.ts` 486 → 144; actors 1,060 → 101 (`actors/view.ts`); fire 697 → 93 (`fire/view.ts`); `inset.ts` 178 → 175 |
| Player bundles (`gzip -9`, sum of the JS each load path downloads) | `c1385af` → M9.96: 3D 362,781 → 362,774 B; 2D 207,343 → 208,738 B (+1,395 B, 0.7%, module overhead) |
| E2E | All 8 shards pass in CI run [52395131396](https://github.com/dutta14/ember-run/actions/runs/52395131396) at `28a9200`, and again with QA's tests in run [52400888854](https://github.com/dutta14/ember-run/actions/runs/52400888854) at `eb264e9`; the parity hashes, written on ARM, pass there on x64 too |
| Code review | No issues: frame order, `resetRun`, main view vs. refuge inset, per-frame allocations, teardown and the dependency direction checked against the old code function by function |

## Defect ledger (R2)

| # | Milestone | Finder | Stage found | Severity | Area | Escaped-to | Description | Fix commit |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 1 | M9.96 | Game QA | QA | Minor | 2D parity test | None | The parity test couldn't see `resetRun` dropping `leave.reset()` (a second game over would leap from the first catch's origin) or `screen.reset()` (a near-miss pulse would carry across a restart within 0.7 s). The code was correct; the proof had a hole | `c2f4c3d` |

## Effort (R3)

| Item | Record |
| --- | --- |
| Dates | Kickoff and ship 2026-12-28 |
| Owner hours | About 10 minutes: the four kickoff answers. The plan decisions that created this row (the Duck Hunts comparison, the split, M9.97's tuning values, the studio roadmap and its API boundary) were taken before kickoff and are in the [design log](../../design/decisions.md) |
| Agent sessions | Orchestrator (Architect, research lane); game engineer (one pass, no fix pass needed); game QA engineer; one code review; 2 coder sessions; 1 adjudicator session |
| Models | Engineer `claude-opus-5.6`; coders pinned (`claude-opus-5.6`, `gpt-6.1-sol`); adjudicator `gemini-4-neon` (RD18). The orchestrator ran in Auto mode and QA and code review on the harness default; their models weren't recorded |
| Review/fix loops | None: QA found 1 Minor gap in the proof and closed it itself; code review found nothing |

## Research closeout

| Item | Record |
| --- | --- |
| Units extracted | 731 `decisions.md` units through M9.96 (+11); 187 live owner-level units (15 new or changed: D16 to D18, six design-log entries, the Phase 5.7 intro, the M9.96 to M9.99 and M16 rows); 50 R2 rows (+1) |
| Coded | Batches A20 (26 units) and B04 (1 row), both pinned coders, blind. κ origin 0.86, trigger 0.80, kind 0.90, authority 1.00, level 0.68, multi 0.52, supersedes 0.70; 23 disputed codes on 13 units adjudicated blind (RD18, seed 20261237), 17 matched coder 1 and 6 coder 2. The defect row in full agreement. No `abstain` left |
| Roadmap research work | None for this milestone |
| Paper data status | Papers 1 and 2: M9.96 closeout rows |
| Research request for M9.97's kickoff | None new. Codebook v1.5 stays with M10; M9.96 adds two gaps (A6 for a milestone-scoped record choice; A3 `architecture` vs `scope` for an owner-created refactor milestone) and repeats five ([full-pass report](../../research/full-pass.md#gaps-for-codebook-v15)) |

## Still weak

- **The parity test pins what Pixi is told to draw, not pixels.** A GPU or driver difference wouldn't show; the 2D E2E specs in CI are the only check that runs a real renderer.
- **`Followers.draw` is still one long method** with a branch per animal state. Splitting it by state, as `three/actors/followerStates.ts` does, means rewriting shared locals rather than moving code, so it was left whole.
- **2D tuning numbers are still inline** in the new modules; M9.97 moves them (decision 3).
- **Three parts are over 200 lines:** `actors/refugeMarkers.ts` (274), `actors/followers.ts` (243) and `fire/emitters.ts` (217). Left as moved: splitting them further is new design, not a move.
- **Older gaps the split kept, not fixed:** the shimmer `DisplacementFilter` is never destroyed, and the title drift and the clock are not reset between runs. Both predate M9.96 (QA and code review); fixing them would change behaviour, which this refactor rules out.
- **The near-miss threshold is finer than the parity test's frame step:** 0.7 → 0.69 passes it.
