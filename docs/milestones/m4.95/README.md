# M4.95 Trees up close: summary

**Status:** ✅ Shipped; the owner's before/after review is closed by the owner 2026-12-25.
- **Tests:** 1075 unit tests (+30). The `m495-trees` E2E (4 tests) is written and type-checked, and awaits CI.
- **Code review:** 1 bug, fixed.
- **QA:** 2 Minor bugs, both fixed.
- **Scope:** render only. `src/sim` is unchanged and GOLDEN wasn't re-pinned.

**Owner ask:** close conifers read as stacked cardboard and aspens as green balls on a stick ([fidelity-audit.md](../../fidelity-audit.md#findings-after-m493-owner-2026-12-23) W17, W3 reopened).

## What changed

- **Card geometry.** Trees gained a per-vertex `aCard` attribute: card-local u and v, a kind, and a seed. The kinds are solid, needle spray, leaf cluster and crown tier.
  - The geometry code moved into `flora/{builder,conifer,aspen}.ts`.
  - `treeKit.ts` is now a 66-line public face with the same API.
- **Conifers (pine and fir).**
  - **LOD0:** each branch is a drooping spray of needle cards. An upper card follows the droop, side shoots sit under it on the lower crown, and a tip card hangs below the root. The branch axis is a thin tube.
  - **Upper crown:** shorter sprays and camera-facing "crown tiers" (serrated, drooping trapezoids) form a dark layered cone. The needled crown runs to a tuft at the tip; there's no smooth leader spike.
  - **LOD1:** one rolled spray per branch, plus the tiers.
  - **LOD2:** a trunk plus 8 tiers and a tuft: a tapered, pointed spire.
- **Aspens.**
  - **Crown:** the white trunk and forks gain second-order twigs, with loose clusters of leaf cards (3–6 leaves per card). Sky shows through the crown, the sun-side leaves are backlit, and each leaf flutters on its own.
  - **Burning:** leaves brown, then drop one by one. The burnt tree is a bare skeleton; two survivor clusters shrivel instead of dropping.
- **Shading.**
  - `treeCards.ts` holds the cheap analytic needle, leaf and crown patterns, shared by the colour and shadow passes.
  - Card coverage is computed first, and empty card area is discarded before any lighting work.
  - **Edges by tier:** alpha-to-coverage when the render target is multisampled (High 4×, Medium 2×), otherwise a hard test with a dilated outline (Low, or when post-processing is off).
  - **Backdrop rows:** past about 22–34 m they take the hard test, because alpha-to-coverage seams showed through the fog there.
- **Config:** every value is in `ART.TREE_CARDS`.

## Pipeline

| Role | Output |
| --- | --- |
| Architect | Baseline root causes, the module split, card attribute, tier edges and budgets ([architecture](architecture.md)); `scripts/m495-shots.mjs` (close crops of the nearest pine, fir and aspen) and `scripts/m495-perf.mjs` (held-frame render cost) |
| PM | 59 acceptance criteria ([PM spec](pm-spec.md)) |
| Designer / art director | Spray, needle, leaf and LOD designs, colours, motion, burn stages and a 16-point checklist ([design spec](design-spec.md)) |
| Copywriter | Skipped: no on-screen strings |
| Game engineer | Implementation, then an art-review round: middle rows read as fern or palm fronds, the far row as cypress topiary, pine tops as a bare pole with a smooth spike, Low as fronds. Fixed with crown tiers, a wedge-shaped far outline and a needled tuft ([decisions](decisions.md) 21–26) |
| Game QA | 21 tests (17 unit, 4 E2E), the criteria map, and 2 Minor bugs (aspen shadow leaves out of step with colour; fir bottom whorl pressed flat), both fixed ([QA report](qa-report.md)) |
| Code review | Burning crown tiers glowed a flat 40% (they fell into the leaf glow path). Fixed (decision 27) |

## Budgets

- **Triangles** (LOD0 / LOD1 / LOD2; ceilings 1800 or 2000 / 600 / 160):
  - pine 412 / 145 / 42 → **1462 / 170 / 28**
  - fir 400 / 149 / 42 → **1418 / 174 / 28**
  - aspen 802 / 132 / 38 → **700 / 142 / 22**
- **Triangles per frame:** about 84k → about 170k on High 1× (calm).
- **Draw calls:** unchanged (54 High / 47 Medium / 24 Low).
- **Frame time** (`m495-perf.mjs`, median p95 of 3 alternating before/after rounds on one loaded machine, so treat as relative only):

  | Case | Calm | Fire |
  | --- | --- | --- |
  | High 1× | +6% | +5% |
  | High 2× | +10% | −6% |
  | Medium 1× | +2% | +4% |
  | Low phone | −3% | −9% |

  All are inside the +15% guardrail. This needed the design spec's cut 1: side shoots on the lower crown only, and 9 crown tiers instead of 14.
- **Geometry build:** all 9 trees in about 17–20 ms warm, about 24–38 ms cold, in Node.
- **Bundle:** the ThreeRenderer chunk is 243.79 kB gzip (+10.7 kB over the M4.94-era 233.0), and index 88.77 kB. That's well over the architecture's 2–4 kB estimate: the config block and GLSL are larger than planned. Accepted under M4.94 decision #12 (no hard budgets until M12); M12 owns trimming it.
- **Hub files:** `ThreeRenderer.ts` +2 lines (1160).

## Known gaps

- At 2× close-up, gameplay-row sprays can still read a little fern-like. Gap pines show a slight notch, not open sky (criterion 6; decision 25).
- Burning conifers show mostly trunk and orange sprays as their crown tiers shrink.
- E2E covers High, Low, a tier switch and reduced motion. It doesn't cover Medium, the burn stages or High shadows; those are checked by eye.
- The M16 authored pine (A4) and the M17 authored aspen (A5) must beat this.
