# M4.9 QA report: E2E specs

**Status:** authored and TypeScript-checked; browser run pending cloud setup. Per owner request, no E2E tests were run locally. Assertions below are not runtime-verified.

**Specs:**
- [`e2e/m49-embers.spec.ts`](../../../e2e/m49-embers.spec.ts) (7 tests).
- [`e2e/m49-physics.spec.ts`](../../../e2e/m49-physics.spec.ts) (4 tests).
- [`e2e/m1-core.spec.ts`](../../../e2e/m1-core.spec.ts) retains the M4.9 regression for the ember interaction.

| Browser criterion | Coverage |
| --- | --- |
| Running or jumping through a drift, or reaching wildfire flames, automatically picks up an ember | Drift, airborne-drift and flame-pickup tests |
| E drops the carried ember to start a backburn; re-pick lock prevents immediate pickup; no-ember copy is clear | Drop/backburn, re-pick-lock and empty-hand tests |
| Keyboard and touch controls say Drop and expose no grab action | Controls-copy and touch-control tests |
| Fox cruises at the retuned speed and slows while wading | Flat-ground speed and stream-wading tests |
| Standing in wildfire is lethal, while the fox tolerates its own backburn | Wildfire stop-and-wait and own-backburn tests |
| Ember interactions complete without browser console errors | Pickup/drop/backburn sequence test |

The touch-button pointer interaction and some seed-dependent physics thresholds still need runtime confirmation. Screenshots are report attachments only; no image baselines are used.
