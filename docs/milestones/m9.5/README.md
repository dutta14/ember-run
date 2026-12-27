# M9.5 Genre kernel: summary

**Status:** In progress. WP-0 (baselines, L1 pin, sim perf harness) on `game/m9.5` (not pushed).

## Baselines (WP-0)

Measured at `610cbe6` (`git diff 610cbe6 -- src` empty at measurement) on the WP-0 machine (macOS, Node 22.21.0, `vite build` 8.4.4), with the same methods as [M9](../m9/README.md#baselines-wp-0).

### Lines

Production = `src/**/*.{ts,tsx}` excluding `*.test.*` and `*.fixture.*`.

| File or group | WP-0 | Goal |
| --- | --- | --- |
| Production `src/**` | 38,599 | ≤ +3% (≤ 39,756), split kernel / forager / rest (criterion 58) |
| Test lines (no goal) | 18,748 | — |
| `sim/world.ts` | 333 | < 333 (criterion 57) |
| `sim/fox.ts` | 300 | — |
| `sim/types.ts` | 129 | — |
| `src/kernel/**` (non-test) | 0 | ≤ ~800, no module over 250 (criterion 56) |

### Bundle per load path

`gzip -9` of every JS file each backend's load path downloads: `npm run build`, then `gzip -9 -c <chunk> | wc -c` summed. Chunks are compared with their hashed names masked.

| Load path | Chunks | WP-0 | Goal |
| --- | --- | --- | --- |
| 3D | `index` (89,852) + `ThreeRenderer` (267,599) + `weather` (4,121) | 361,572 B | measured; any growth goes to the owner (criterion 59) |
| 2D | `index` (89,852) + `Renderer` (Pixi, 112,411) + `weather` (4,121) | 206,384 B | measured; any growth goes to the owner |
| Chunk names | 16 JS chunks, the same as M9 final | — | — |

### Import cycles and knip

`npx madge --circular --extensions ts,tsx src`: **3**, unchanged since M7: `sim/terrain.ts > sim/refugeTerrain.ts`, `game/debugHook.ts > render/diagnostics.ts > render/types.ts`, `render/diagnostics.ts > render/types.ts`. `npm run knip`: clean.

### Events

`GameEvent` in `sim/types.ts` has 31 `type` strings: `closeCall`, `emberDropped`, `emberFading`, `emberOut`, `emberPicked`, `followerCarried`, `followerJoined`, `followerScattered`, `heatWarning`, `idleFled`, `lineFull`, `lowStamina`, `meadowQualified`, `noEmber`, `nothingToBurn`, `objectiveComplete`, `owletCalling`, `owletRescuedByParent`, `rabbitsEscaping`, `refugeBanked`, `refugeCloseCall`, `refugeEntered`, `refugeFailed`, `refugeFull`, `runOver`, `sheltered`, `soaked`, `spotFire`, `windSettled`, `windShift`, `windWarning`.

### Pins

The five M9 pins (GOLDEN in `sim/world.test.ts`, `game/loop.trace.test.ts` `9975fc25`, render parity, terrain parity, pine parity) pass at `610cbe6`. **L1** `game/lateGame.parity.test.ts` landed alone in `2544bd1` on untouched code: seeds 11 and 42, 6,000 live steps each, a hash every 250 steps ([decision 12](decisions.md)). A one-constant change to `FOX.JUMP_HOLD_GRAVITY` fails both seeds.

### Sim cost (criterion 44)

`node scripts/m95-sim-perf.mjs --base 610cbe6` ([decision 13](decisions.md)): median ms per 1,000 live `World.step` ticks, 4 alternating rounds, each the median of 15 replays. At WP-0 both variants are the same source, so the A/A spread shows the noise floor.

| Seed | Live steps | `610cbe6` | Working tree (A/A) |
| --- | --- | --- | --- |
| 11 | 6,000 | 10.3 | 10.3 |
| 42 | 6,000 | 10.2 | 10.1 |
| 3 | 6,000 | 10.0 | 10.0 |
| Median | | 10.2 | 10.1 (−0.1%) |

## Progress

### WP-0 (baselines, L1, harness)

- L1 pinned in its own commit; the driver lives in the test file so it can't drift.
- `scripts/m95-sim-perf.mjs` times live steps only, replaying a recorded driver run.
