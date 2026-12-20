# M2: 2.5D renderer (Three.js)

**Status:** built on 2026-12-19. All automated checks pass. **The exit-test playtest is still pending:** a side-by-side with new players, plus a frame-rate check on a real mid-range phone.
**Pipeline:** Architect, then PM, Designer and Copywriter in parallel, then Engineer, then an orchestrator visual review and a polish pass, then QA and code review in parallel, then the Engineer fix pass.

## Docs

| Doc | What it holds |
| --- | --- |
| [architecture.md](architecture.md) | `GameRenderer` contract, renderer selection, Three.js module layout, performance rules |
| [pm-spec.md](pm-spec.md) | Requirements: renderer selection and fallback, parity with every 2D story beat, quality levels, budgets, lifecycle, exit-test playtest steps |
| [design-spec.md](design-spec.md) | Camera geometry, scene depth, lighting, materials, fire and smoke, characters, refuge visuals, inset, quality levels, 5 key frames |
| [copy.md](copy.md) | Graphics and View settings, fallback, context-loss and loading strings |
| [decisions.md](decisions.md) | Every product, design and architecture decision and deviation (#1–45), plus measurements and what's still weak |
| [qa-report.md](qa-report.md) | Traceability table, bugs found and fixed, remaining gaps |

## Results

| Measure | Result | Budget |
| --- | --- | --- |
| Tests | 370 passing in 35 files (up from 236 at M1.5) | Suite stays green |
| Browser checks (`scripts/m2-qa.mjs`) | 49 / 49 passing | |
| Frame rate (desktop, 3D, High) | 60 fps | 60 fps |
| Draw calls | 54–62, or 102–108 with the inset | ≤ 150 |
| Three.js chunk | 170 KB gzip, loaded only for 3D. The 2D path never requests it | ≤ 350 KB |
| 20 restarts | 32 geometries and 13 textures every time | No growth |
| Under 4× CPU throttle | Steps High → Medium → Low and stays in 3D at about 30 fps, no errors | Steps down without errors |

## Review and QA

**Orchestrator visual review:** the first 3D pass failed "clearly better than 2D".
- Every frame looked like one muddy orange haze.
- The stream stood up from the ground like a strip.
- There was no smoke column.
- Drifting embers glowed into large balls.

The polish pass fixed these: amber now arrives only within about 30 m of the fire, fire light falls in pools, the smoke column is placed far back so it stays in frame, and sparks are clamped. See decisions #32–39.

**QA** found and fixed 8 bugs:
- The 3D canvas was left behind when 3D failed to start.
- Pressing Play while 3D was loading started an invisible run.
- A pending renderer switch wasn't applied when quitting to the title.
- A pending slow-device fallback wasn't cancelled when a fixed quality level was picked.
- A second context loss didn't go straight to the 2D offer.
- The settings radios' accessible names repeated their descriptions.
- The objective toast was truncated.
- A view chosen in Settings didn't outrank the URL setting.

**Code review** found 5 issues.
- QA had already fixed three:
  - the canvas left behind
  - Play during loading
  - the switch not applied on quitting to the title
- The fix pass handled the remaining two, plus QA's two open items:
  - the slow-frame guard that could never trigger
  - anti-aliasing levels that didn't take effect
  - no 2D fallback when 3D crashes mid-render
  - keyboard access to quality options in 2D

The fix pass also stopped the sim from stepping during any renderer swap. See decisions #40–45.

## Fixes after shipping

- **2026-12-19, shrubs blinking** (owner report): the 3D renderer drew a shrub on every other column, counting from the left edge of the visible area. That edge moves one column per metre of scrolling, and also when the inset shows or hides, so the whole set of shrubs swapped between even and odd columns and blinked. Now it counts from an even world column. Covered by a regression test in `src/render/three/terrain.test.ts`.

## Still weak

- **Huddle shots:** mostly orange and busy on the burning side.
- **Stream at close zoom:** runs up the screen as a band.
- **Smoke column:** a soft plume, not billowing.
- **Ground:** the bottom third of the frame is plain.
- **After a 3D crash:** choosing View 3D stays on 2D until the next visit, with no explanation in Settings.
- **The inset:** always uses 2× anti-aliasing, on every quality level.

## Screens

| | |
| --- | --- |
| ![Calm](screens/3d-01-calm.png) | ![Fire close](screens/3d-02-fire-close.png) |
| ![Huddle](screens/3d-03-huddle.png) | ![Inset: fire at the gap](screens/3d-04-inset-fire-at-gap.png) |
| ![Banked](screens/3d-05-banked.png) | ![Phone hop-in](screens/3d-06-phone-hop-in.png) |
| ![Title](screens/3d-00-title.png) | ![2D fallback](screens/2d-03-huddle-fallback.png) |
