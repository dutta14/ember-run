# M5 decisions

| # | Decision | Options considered | Why | Raised by |
| --- | --- | --- | --- | --- |
| 1 | **Q1 → B.** Migrate the 3 gate scripts in use (`m496-shots`, `m495-shots`, `m45-actor-shots`) and `m495-perf` (with a typed render-timing probe). The other 5 scripts (`m45-gate-shots`, `m49-gate-shots`, `m35-pacing`, `w-shots`, `w-fix2-shots`) are marked pre-M5 one-offs in a header comment | A: 3 gate scripts only; C: all 9 | Perf comparisons are needed through M10–M12; the others are milestone-specific captures nobody reruns | Architect; decided by the orchestrator under the owner's delegation (owner away, 2026-12-24) |
| 2 | **Q2 → yes.** The M96-16 camera snap lands in M5 as opt-in `advance({ settle: true })`, off by default | Leave for later | M4.96 deferred it here; it's the same debug-hook seam and small | Architect; orchestrator under delegation |
| 3 | **Q3 → no throwaway push.** The "turning off an effect still fails a test" half of the exit test is proven by producer unit tests (each effect off changes its fact). A one-off CI mutation run is listed as an optional owner step in the README | Push a throwaway branch | Owner rule (2026-12-22): push only when the owner says so | Architect; orchestrator under delegation |
| 4 | No design spec or copy for M5 | — | Test seam only: no UI, no strings, no visual change | Orchestrator |
| 5 | Accept `ThreeRenderer.ts` +1 line and `loop.ts` −17 (target ≈ −40) | Extract more now | The +1 is the lazy `debug` option that keeps debug code out of the player bundle; moving the hook install out of `loop.ts` is M6's job (split the hubs) | QA (B6); orchestrator |
| 6 | 3D `diagnostics` is a lazy chunk loaded only with `?debug=1` (new `RendererOptions.debug`) | Static import | The static version cost players +2.44 kB gzip, over the 2 kB budget; lazy loading brings it to +1.07 kB | Engineer |
