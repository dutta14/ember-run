# M3.7 Visual fidelity II: summary

**Status:** ✅ Shipped. 623 unit tests pass and typecheck is clean. E2E spec authored in `e2e/m37-visual.spec.ts`; TypeScript checked, verified green on GitHub-hosted CI in M4.92 ([CI run 51240380175](https://github.com/dutta14/ember-run/actions/runs/51240380175)).

## Process
The pipeline was compressed for speed. The orchestrator wrote the architecture and acceptance criteria and reused the M3.5 design spec. Two engineers worked in parallel on separate files (A: light and grade; B: world detail). The orchestrator checked the screenshots, then a code review and a 15-minute fix pass followed. Details: [architecture](architecture.md) · [decisions](decisions.md).

## What shipped
**Light and grade (A)**
- `grade.ts`: a procedural 32³ LUT with calm and fire variants blended by fire nearness, applied after the existing tone mapping.
- A subtle off-centre vignette.
- God rays on High at half resolution, scaled down so they don't wash the frame orange.
- `shadows.ts`:
  - **High:** a 1024² PCF shadow map with a camera-following, texel-snapped frustum.
  - **Medium:** up to 48 instanced blob shadows under near trees.
- High caps DPR at 1.25 on screens with DPR ≥ 2 (decision m3.5#27).
- The graphics-quality copy now describes what each tier ships.

**World detail (B)**
- `props.ts`: rocks, clusters, fallen logs and stumps, placed deterministically per 64 m chunk.
  - Props never enter the run band, water or refuges.
  - Logs char and glow when burnt.
- Ground: litter drifts, soil pockets, needle flecks (High), varied grass, and ash mottling.
- Smoke: two-tone lit puffs with rolling lobes that grow, rise and shear with wind.
- Mid-distance spruces have broken, jittered whorls.
- Spot fires flare, dip, then ramp up over 1.4 s. Under reduced flash they only ramp.
- The backburn and burning-ground glow fades with depth and breaks into flickering patches.

## Review and fixes
- **Code review bug (fixed):** the ground surface kind was interpolated, so ash and burn detail leaked onto stream banks. It now uses a one-hot `aSurf` attribute.
- **Owner bug (fixed):** god rays turned every small bright point into a row of blinking ghost dots ("point flashes"). The first tap is now dithered and only pixels near the light can emit rays (decision #11).
- **Orchestrator visual check (fixed):** near burning ground read as lava. Patch contrast was lowered, there is char between patches, and the glow fades near the camera.

## Measurements (loaded dev machine)
- High at 1×: p95 18.7 ms (M3.6: 18.6 ms).
- High at 2×: 50.2 ms with the cap, about the same as M3.6, but above the 25 ms target. The GPU is the limit; render CPU time is 4–7 ms.
- Draw calls (max): High 89, Medium 82, Low 64. High is over the 80 target because of the shadow pass and props.
- Three.js chunk: +7.4 KB gzip.
- Memory: flat over 20 restarts on every tier.
- Contrast probes on the combined build: all pass.

## Still weak
- Cast shadows are subtle: the sun is weak and shines toward the camera, so shadows fall behind the trees.
- Rocks read as dark lumps under fog.
- Far-edge spruces are still slightly layered.
- The spot-fire ramp hasn't been checked on screen.
- High at 2× DPR is GPU-bound. The High draw-call budget is exceeded.
- E2E runtime behavior remains unverified until the cloud run. Screenshots are report attachments only; there are no pass/fail baselines.

Screens: `screens/M-combined-*` (both engineers' work) and `screens/M-fix-*` (after the fix), compared with `A-before-*` and `B-before-*`.
