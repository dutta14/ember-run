# M9.96: 2D renderer split

**Status:** in progress · **Branch / merge:** `game/m9.96` · not merged · **Record:** light (a pure refactor: nothing a player sees or hears changes, proven by a pinned parity test, [decision 1](decisions.md); adds: [architecture.md](architecture.md))

## Scope

The 2D (Pixi) renderer, the low-end fallback, was frozen as "byte-identical" at M8–M9 and never got the 3D renderer's split. This milestone gives it the same structure. `pixi/actorsView.ts` (1,060 lines) becomes `pixi/actors/`; `pixi/fireView.ts` (697 lines) becomes `pixi/fire/`; `pixi/Renderer.ts` (486 lines) becomes a composition root of about 200 lines. **Out:** moving tuning values to config (M9.97 does all of them, [decision 3](decisions.md)); any change to what is drawn.

**Exit test:** A pinned draw-command parity test, written against the untouched code first, passes unchanged after the split at fixed seeds and times (calm, fire front, spot fires, a banked stream, a rock refuge, every quality tier). GOLDEN unchanged. All unit and E2E tests pass. `actors/view.ts`, `fire/view.ts` and `Renderer.ts` each about 200 lines or less, holding no behaviour. Player bundles change only by module overhead (reported) → **not met yet**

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

**Code architecture:** see [architecture.md](architecture.md): the module maps, the seams, the dependency direction (hubs construct and order; parts draw; nothing imports a hub) and the hub line counts before and after.

## Evidence

| Check | Result |
| --- | --- |
| — | To be filled |

## Defect ledger (R2)

| # | Milestone | Finder | Stage found | Severity | Area | Escaped-to | Description | Fix commit |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |

## Effort (R3)

| Item | Record |
| --- | --- |
| Dates | 2026-12-28 → |

## Research closeout

| Item | Record |
| --- | --- |

## Still weak

- To be filled at closeout.
