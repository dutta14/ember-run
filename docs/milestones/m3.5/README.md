# M3.5: Visual fidelity

**Status:** ✅ shipped 2026-12-19. Owner playtest pending.
**Scope:** more realistic trees, hills and fire in a grounded-stylized look (D8: renderer and camera unchanged), plus a permanent meditative music bed. Added mid-build from owner feedback:
- foreground-trunk "black bar" fix;
- two reference photos (spruce forms, mist depth);
- the "bare pole" tree fix;
- the creeping fire front ("flames progress discretely");
- the E2E test suite for M1→M3.5.

## Docs

| Doc | What it holds |
| --- | --- |
| [architecture.md](architecture.md) | Tree kit, ridges, flame shader, lighting, music bed; budgets; parallel engineers |
| [pm-spec.md](pm-spec.md) | 55 acceptance criteria and E2E coverage tags |
| [design-spec.md](design-spec.md) | Art direction: moods, species, fire ramps, contrast guardrails, music mood |
| [copy.md](copy.md) | Music slider, quality and reduced-motion descriptions |
| [decisions.md](decisions.md) | Decisions #1–30 (includes owner references, bugs and deferrals) |
| [qa-report.md](qa-report.md) | E2E suite, coverage matrix, bugs |
| `screens/` (local only, not in git) | Before/after pairs; portrait and ultra-wide; tree close-up; probe logs |

## Results

| Measure | Result | Budget |
| --- | --- | --- |
| Unit tests (Vitest) | 545 passing in 47 files (up from 488) | Green |
| E2E (Playwright, `npm run e2e`) | 42/42, twice in a row; 9 screenshot baselines | Green |
| Frame pacing, High @1×, large fire | p50 16.7 / p95 18.6 / p99 18.7 ms | 60 fps |
| Frame pacing, High forced @2× DPR | p50 18.6 / p95 34.8 ms (Auto steps down) | known issue → M3.7 |
| Draw calls, High | about 65–73 | ≤ 80 |
| First-fire shader hitch | 1268 ms → 17.7 ms (prewarm) | no hitch |
| 20 restarts | flat memory on all tiers | no growth |
| Bundle (gzip) | Three about 190.6 KB (+16.5); main +3.6 KB (music) | +25 / +6 |
| Contrast, fox/rabbits ≥ 3:1 | 56/58 probes (misses: 2.97, 2.74) | all |
| Foreground trunks in the central 64% / floating | 0 bad frames across 7 camera/aspect runs | 0 |

## Fixes after shipping

- **Wildfire stopped for good, rabbit waited forever, inset showed sky** (owner playtest at 663 m). There were three causes:
  - **Fire.** While rabbits shelter, the director caps re-ignition at x0 − 40 (the refuge approach). It then looked for fuel only 30 m further left. If a backburn or a gap had already burnt that band, nothing lit, and the check repeated every 6 s. With the fox far ahead, the simulated window also started exactly at x0 − 40, so any ignition further left was never stepped. Now `nearestFuel` searches the whole simulated window and is still capped behind the fox (`SPOT_BEHIND_FOX`) and outside the approach. A sheltering refuge also banks once the fire can no longer reach it: nothing is burning left of it and there is no unburnt ground left of the approach (`fireHeld`, D7 "the fire held"). The uncapped rubber band then brings the fire back behind the fox.
  - **Safety valve.** The 90 s valve was gated on *peak* exposure. One brief close call earlier in the shelter disabled it forever. It now checks *current* exposure: a sheltering refuge always resolves by 90 s unless it is too hot right now.
  - **Inset.** The 3D renderer builds 440 terrain columns. With the fox far ahead, that window was trimmed past the refuge, and the inset camera framed unbuilt ground (sky). The pure `contentWindow` in `render/shared/framing.ts` now gives the main view priority and shows the inset only when the refuge's water, rabbits and approach fit. Otherwise it hides the inset.
  - **HUD.** While the fire is out, the indicator keeps the last known distance and hides past 90 m. Extinction is now at most about 6 s, so it doesn't get stuck.
  - **Tests.**
    - `src/sim/wildfire.test.ts` covers the owner repro (seed 22, 3 m backburn) and an invariant over 40 seeds × 180 s: the fire is never out for more than 6 s, never trails by more than 95 m for more than 3 s, and no refuge shelters forever. It also covers the valve-in-world case and director units.
    - `refuges.test.ts` checks the valve after a close call.
    - `framing.test.ts` has five content-window tests, including the no-fire case.
    - `e2e/hotfix-fire.spec.ts` covers the burnt-gap case and the close-call valve case.
    - The sim tests fail on the pre-fix code.
  - **After the fix:** Vitest 559 passing, E2E 44/44, and the screenshot baselines are unchanged. See decision #30.

## Still weak → M3.7
- No colour grade or vignette, no god rays, no shadow maps or blob shadows, and no props (rocks, logs). The near ground is fairly flat, smoke reads as haze, and mid-distance spruces still look slightly tiered.
- Two marginal contrast probes, and the halo is a little heavy on rabbits.
- Spot fires still appear suddenly ahead of the front, and the backburn glow line is a harsh strip.
- High at 2× DPR with a large fire runs at about 30 fps p95 when forced. Auto quality handles it.
- Music loudness at the default of 40 may be too quiet (it sits 6 dB under ambience); the owner should check it by ear.
