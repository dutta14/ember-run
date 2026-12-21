# M3: Feel

**Status:** built on 2026-12-19, **not committed** and awaiting orchestrator review, QA, code review and the `?feel=0` A/B playtest. Started while M2's playtest was still pending, at the owner's request.
**Scope:** movement feel, visual juice, haptics and the first procedural audio pass. Added mid-build: [GAME_DESIGN](../../GAME_DESIGN.md) §4.1b backburn readability (top visual priority), D6 (rabbits escape downstream) and D7 (explain fire continuing after a save).

## Docs

| Doc | What it holds |
| --- | --- |
| [architecture.md](architecture.md) | Cue pipeline, audio engine, haptics, renderer `cue()` |
| [pm-spec.md](pm-spec.md) | Requirements, sound list, budgets, A/B playtest |
| [design-spec.md](design-spec.md) | Movement tuning, juice, camera, audio palette |
| [copy.md](copy.md) | Sound settings, M key, callouts |
| [decisions.md](decisions.md) | Every decision and deviation (#1–33), with measurements |
| [qa-report.md](qa-report.md) | QA pass: bugs found and fixed, test totals, coverage gaps |
| `screens/` (local only, not in git) | 8 key frames: backburn flames, ash strip + Firebreak marker, fire stopped, banked, escape downstream, sparks jumped, landing dust, 2D fire stopped |

## Results

| Measure | Result | Budget |
| --- | --- | --- |
| Tests | 467 passing in 40 files (up from 371) | Suite stays green |
| Browser checks (`scripts/m3-qa.mjs`) | All passing: 0 console errors in 3D and 2D, no AudioContext before the first gesture, M toggles sound, pause fades the buses with UI clicks still sounding, hidden tab suspends | |
| Frame rate (desktop, 3D, High, audio on) | 60 fps average and p5 | 60 fps |
| Draw calls | median 58, max 64 (juice adds exactly 3) | ≤ 3 extra |
| 20 restarts | 1 AudioContext; 69–97 live audio nodes; 32 geometries and 13 textures | No growth |
| Audio peaks (offline render) | −13.6 dBFS loudest (banked); none silent | < 0 dBFS |
| Bundle (gzip) | Entry 46.7 → 62.4 KB (+15.7, audio engine); Three 170.5 → 174.1; Pixi 109.7 → 110.5 | |

## Still weak

- Loudness balance is unheard: levels are measured, not listened to. Jump, dash and UI click sit around −41 to −43 dBFS peak and may be too quiet next to the beds.
- At the moment the backburn is lit, its burning-ground glow is strong under the fire-near grade. The amber, low flames read, but less clearly than the ash strip that follows.
- The near-miss vignette and follower pop are deliberately subtle; the playtest should confirm they're noticed.
- In 2D, the Firebreak marker is toast-only, and escaping rabbits slide over plain water blocks.
- Haptics are untested on a real phone.
