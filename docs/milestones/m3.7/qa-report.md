# M3.7 QA report: E2E spec

**Status:** authored and TypeScript-checked; browser run pending cloud setup. Per owner request, no E2E tests were run locally. Assertions below are not runtime-verified.

**Spec:** [`e2e/m37-visual.spec.ts`](../../../e2e/m37-visual.spec.ts) (11 tests).

| Browser criterion | Coverage |
| --- | --- |
| High, Medium and Low quality tiers render their intended grade, shadows, rays and vignette behavior | Tier-specific rendering tests |
| Pixel ratio is capped at high DPR | High-DPR canvas sizing test |
| Fire nearness updates the grade and vignette; reduced-flash and reduced-motion settings affect the grade/rays as intended | Fire-nearness and accessibility-setting tests |
| World props cast shadows and stay out of the gameplay run band | Props scene test |
| Calm, approaching-fire and firebreak scenes render without console or WebGL errors | State-driven scene test; screenshots are report attachments only |
| The 2D fallback remains playable without invoking 3D-only systems | 2D renderer test |

**Not covered by browser assertions:** exact rendered colors, fine asset fidelity, audio mix, frame-time measurements, and shader details without a stable user-visible state. These remain art review, unit-test, or performance-probe responsibilities.
