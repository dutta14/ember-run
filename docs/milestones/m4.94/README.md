# M4.94 Calm-scene fidelity: summary

**Status:** ✅ Shipped; owner before/after review closed by the owner 2026-12-25. 1045 unit tests (+108). The `m494-calm-scene` E2E (7 tests) is written and type-checked, green on cloud CI in PR #1. Code review: 3 bugs, all fixed. QA: 2 bugs, both fixed. Render only: `src/sim` is unchanged and GOLDEN wasn't re-pinned.

**Owner ask:** "Improve the UI of current stuff before extracting them into glb's or adding more UI." The wide calm view on High failed the fidelity bar ([fidelity-audit.md, findings after M4.93](../../fidelity-audit.md#findings-after-m493-owner-2026-12-23)).

## What changed

- **Soft edges, no stair-steps:** a shared `erCoverage` helper (`fwidth`-based coverage, in `materials.ts`) replaces the `discard` cut-outs on the ridge crests and far-spruce impostors. Ridges now blend (`transparent`, still writing depth). The spires draw in their own pass without depth writes, so overlapping soft edges don't speckle. The crest tip band uses smooth, seeded swells, with gaps and occasional spires, instead of hard `fract` terraces.
- **Sky anchored to the horizon:** `skyAnchor.ts` projects the farthest ridge that's drawn (the far ridge on High and Medium, the next ridge on Low) and pins the gradient to it. That gives a warm horizon glow in the crest dips, cooler blue going up, and a soft 2:1 cloud field.
- **A visible sun:** a disc in the visible sky band, upper right on desktop and clear of every HUD plate on phone portrait. The light now comes from the side and above (`SUN_DIR` ≈ normalize(0.76, 0.50, 0.42)). Ridges get smooth normals, and near trees get a rim light on High and Medium.
- **Haze from the sky:** ridges and impostors fade toward a cool aerial colour taken from the calm sky. Calm fog shifts toward the horizon colour. Fire fog is held back until the fire is actually close, so fire looks stay as they were.
- **Middle tree rows broken up:** `backdropRows.ts` places rows in clumps with clearings and rare tall conifers, seeded per run. Every tree is decided per slot from fixed inputs, so nothing pops or changes height while the camera pans, and rows stay within their instance caps.
- **Config:** all numbers live in `ART.SKY_ANCHOR`, `ART.BACKDROP`, `ART.RIDGES` and the tier tables. `ART.RIDGE_AERIAL` is removed.

## Pipeline

| Role | Output |
| --- | --- |
| Architect | Baseline shots and root causes ([architecture](architecture.md)); `scripts/m494-shots.mjs` for before/after shots |
| PM | 38 acceptance criteria ([PM spec](pm-spec.md)) |
| Designer / art director | Colours, sun, clouds, haze, rim light and row parameters, plus a 12-point review checklist ([design spec](design-spec.md)) |
| Copywriter | Skipped: no new on-screen strings |
| Game engineer | Implementation, plus two art-review rounds (muddy haze, comb crest, tall aspen in the sky, sun under the phone HUD, flat Low ridge) |
| Game QA | 108 new unit tests, a 7-test E2E spec and the criteria map ([QA report](qa-report.md)) |
| Code review | Backdrop popping while panning, overlapping spire edges speckling, `fwidth` inside a per-pixel branch: all fixed |

## Budgets

- **Bundle:** +3.4 kB gzip in total (ThreeRenderer chunk 232.66 → 236.10, index 87.52 → 87.86). That's over the PM's ≤1 KB estimate; accepted, because there are no hard budgets until M12 (decision #12).
- **Draw calls:** +1 on every tier (the separate spire pass). No other new meshes.
- **Backdrop rows:** about 25 µs per row per frame (measured in Node).
- **Frame time:** not measured on a quiet machine. To check in M4.96 or M12.
- **Hub files:**

  | File | Before | After |
  |---|---|---|
  | `ThreeRenderer.ts` | 1142 | 1156 |
  | `loop.ts` | 1288 | 1288 |
  | `actors.ts` | 847 | 847 |

- **`tech.md`:** reviewed, and no update was needed. Its folder-level module map already covers the new files.

## Still weak

- **Low:** the nearest visible ridge is darker than on High and Medium, because Low has no colour grade, mist or bloom.
- **Crest regularity:** at 1× the crest tips are small, so some regularity still shows.
- **Sparser rows:** the backdrop rows are about 10% sparser than the first pass, a side effect of the stable instance cap.
- **Phones:** the sun position ignores notch safe areas, and the HUD on a landscape phone wasn't checked.
- **Found, not fixed (M4.96):** at 369 m on seed 1 (mid-fire), the fox shows as a glowing orb in a paused frame, and the calm ground can look grey and ash-like.
- **Owner exit test:** compare `screens/before-*` with `screens/after3-*` (gitignored; regenerate with `scripts/m494-shots.mjs`).
