# M4.96 Everything else on screen: summary

**Status:** ✅ Shipped; the owner's before/after review is closed by the owner 2026-12-25.
- **Tests:** 1132 unit tests (+57 over M4.95). The `m496-ui` E2E (11 tests) is written and type-checked, and awaits CI.
- **Code review:** 3 bugs (1 UI, 2 render), all fixed.
- **QA:** 2 Minor findings: one bug, fixed; one budget overrun, accepted.
- **Scope:** render and UI only. `src/sim` is unchanged and GOLDEN wasn't re-pinned.

**Owner ask:** finish the fidelity phase with a fresh audit of everything already in the game except trees, then close every P0 and P1. The owner asked for M4.95 and M4.96 to finish the same night and delegated approval of the audit priorities to the architect; the priorities in the audit were approved as written.

## Audit

[fidelity-audit.md, M4.96 audit](../../fidelity-audit.md#m496-audit-2026-12-23): 21 findings (1 P0, 10 P1, 10 P2), shot at High, Medium and Low, desktop 2× and phone, calm and fire, plus every UI screen. The commands are in [audit-shots.md](audit-shots.md).

| ID | Finding | Status |
| --- | --- | --- |
| M96-1 (P0) | Ash ground read as a snowfield | ✅ Charcoal base, sparse mid-grey patches, fewer flecks, warmth near live edges, no self-light in fire; darker stubble |
| M96-2 | Heat shimmer bent whole trees | ✅ Narrow band just above the flame tops, ±4 m, smaller and finer, moves only bright pixels. Checked in stills, not in motion |
| M96-3 | Flame sheet bases were straight paper edges | ✅ Noise-eroded bases on ground sheets and the shrub layer (the real straight wall), per-card jitter, a ground-glow strip in the existing batch |
| M96-4 | Carried ember was an orb over the fox's face | ✅ Halo about 40% of the old size, α 0.42, behind the head |
| M96-5 | Hot rocks and burning shrubs were salmon blobs | ✅ Sooty rocks, half fire light on fire-facing faces with a luminance cap; shrub emissive capped; logs glow only in cracks |
| M96-6 | Far ground band paler than its trees | ✅ Darker aerial tint and the trees' fog cut, gated to the back floor |
| M96-7 | Stream foam as white paper; back-slope stream as a snow ribbon | ✅ Foam tinted by light and grade and faded by screen size and angle; water behind the strip gets a darker body, fog and reflection |
| M96-8 | Pale band at the frame bottom | ✅ Apron to +40 m; clear colour = ground body |
| M96-9 | Hair-thin foreground trunk line | ✅ Fades out from scale 0.65 to 0.35, then culled |
| M96-10 | Owlets read as mushrooms; owl swoop a smear | ✅ Owlet ×1.3 (render only) with facial disc, eyes and ear tufts; the swoop shows a dark leading edge, primaries and spread wings at the pick |
| M96-11 | Settings showed the title through it and clipped with no cue | ✅ The title column dims to 0.12 and goes inert; pause and phone sheets use a 0.97 panel; a scroll cue (fade plus chevron, `aria-hidden`) |
| M96-12 | Run-over grid uneven | ✅ "Backburns held"; values align per row |
| M96-13 | Title actors behind the menu, low-contrast hint, phone focus box, keyboard keys on touch | ✅ Actor lane below the menu; hint ≥ 10:1; focus ring only from the keyboard; touch controls from first load on touch devices |
| M96-14 | Two Soaked toasts stacked | ✅ One "Soaked. Heat-proof for now." row: a re-soak refreshes it or brings it to the front, reusing its id while it fades |
| M96-17, -18, -21 | Low smoke balls, spot-fire tufts, no burn-down after "Fire stopped" | Not done (optional); carried as P2s |
| M96-15, -16, -19, -20 | Refuge "failed" glyph after Fire stopped; debug-hook camera snap; refuge crowding; flat near foreground | Moved to M13, M5, M22 and M16.1 |

## Pipeline

| Role | Output |
| --- | --- |
| Architect | Audit commission, scope and work packages A–E ([architecture](architecture.md)); final art check on High 2× scenes; fixed the review and QA findings |
| Art director (audit) | 21 findings with screenshots and root causes; `scripts/m496-shots.mjs` |
| PM | 69 acceptance criteria, 4 optional ([PM spec](pm-spec.md)) |
| Designer | Exact values for every finding and a 27-item checklist ([design spec](design-spec.md)) |
| Copywriter | Two strings: "Backburns held" and a single Soaked line; the scroll cue is visual-only ([copy](copy.md)) |
| Game engineer (render, WP A–D) | All P0 and P1 findings, plus two art check-ins: the banked ring read as a white hoop on the dark ash (toned down), and the back-slope stream was still pale (darkened) |
| Frontend engineer (UI, WP E) | M96-11 to -14; new `ScrollCue` |
| Game QA | 25 tests, the criteria map, 1 bug and 1 budget overrun ([QA report](qa-report.md)) |
| Code review | **UI:** a second Soaked row during the 160 ms exit fade. **Render:** the far-floor tint also hit the actor lane at normal zoom; a fading foreground trunk cut holes in the actor glows. All fixed ([decisions](decisions.md) E9, 15, 16) |

## Budgets

- **Frame time** (p95, median of alternating before/after rounds on a loaded machine):

  | Case | Before (ms) | After (ms) | Change |
  | --- | --- | --- | --- |
  | High 1× calm | 25.7 | 25.2 | −2% |
  | High 1× fire | 27.5 | 28.5 | +3.5% |
  | High 2× calm | 34.8 | 36.9 | +6% |
  | High 2× fire | 35.2 | 36.3 | +3% |
  | Medium calm | 23.4 | 24.7 | +5% |
  | Medium fire | 21.3 | 22.9 | +7% |
  | Low phone calm | 11.6 | 11.7 | ~0 |
  | Low phone fire | 11.4 | 11.8 | +3.5% |

  All are inside the +10% guardrail. High 1× fire's mean rose about 12%, probably from the shimmer and glow strip; it hasn't been profiled.
- **Draw calls:** unchanged (54 / 47 / 24).
- **Bundle:** +3.8 kB gzip in total over M4.95 (ThreeRenderer 243.79 → 246.00, index 88.77 → 90.08), over the 2 kB target. Accepted under M4.94 decision #12; M12 owns trimming it.
- **Hub files:** `ThreeRenderer.ts` +1 net line; `loop.ts` unchanged.

## Owner review items

**Closed by the owner 2026-12-25.** The E2E specs for M4.94–M4.96 went green on cloud CI in PR #1.


- The meadow's banked ring is quieter but still a large ellipse on the dark ash.
- The riding owlet is about 13% larger than before; check that it doesn't hide the fox's head.
- The heat shimmer has only been judged in still frames.
