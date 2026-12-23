# M4.5 QA report: E2E spec

**Status:** runtime-verified on GitHub-hosted CI in M4.92 ([CI run 51240380175](https://github.com/dutta14/ember-run/actions/runs/51240380175)): every spec passed on its first attempt, with no retries. Several specs were reworked for CI's software WebGL; see [M4.92](../m4.92/README.md). Per owner rule, E2E never runs locally.

**Spec:** [`e2e/m45-fidelity.spec.ts`](../../../e2e/m45-fidelity.spec.ts) (18 tests).

| Browser criterion | Coverage |
| --- | --- |
| Actor contour is present and the halo is absent by default; the `?halo=1` option enables it | Calm, fire-lit and halo-enabled actor tests |
| Ground, water, shrubs and tufts appear; stream water renders; burnt ground shows ash/embers | Terrain-layer, stream-water and burnt-ground tests |
| Fox, deer and owlet models appear in the scene | Species rendering test |
| Refuge marker shows shelter state, count, countdown and banked safety | Sheltering and banked-state tests |
| Toast limit, score accessibility, title motes/reduced motion, How-to-play layout/focus, controls, pause state and 2D fallback remain correct | UI, accessibility, pause and fallback tests |
| Browser scenes render without console or WebGL errors | Calm, fire and stream/refuge checks |

**Not covered by browser assertions:** fine coat zones/facial details, exact lighting and color, audio, draw-call budgets and performance. These remain art review, unit-test, or performance-probe responsibilities. Screenshots are report attachments only.
