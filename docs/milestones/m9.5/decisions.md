# M9.5 decisions

[Architecture](architecture.md) · Rows use the [research lane's provenance schema](../../research/instrumentation.md#r1-decision-provenance-schema) (R1). Pinned-test failures are logged in the R5 table below.

| # | Decision | Options considered | Why | Raised by | Kind | Supersedes |
| --- | --- | --- | --- | --- | --- | --- |
| 1 | **Provisional kickoff:** the owner asked for autonomous progress through M9.5, so K1–K6 take kernel.md's defaults and are confirmed by the owner before merge | Stop and ask; proceed on defaults | The brief already recommends each default; nothing here is hard to reverse before merge | owner+architect | process | |
| 2 | Proof game: **forager racing nightfall**, `src/games/forager/` (K1) | Forager; obstacle runner; platformer | kernel.md default; exercises gather, carry load, deliver and a spreading hazard | architect | product | |
| 3 | **Headless only** (K2) | Headless; dev-only 2D view | Proof is tests; a view adds unshipped code | architect | scope | |
| 4 | Owlets fit `Carry.back`; meadow fits `DropZone` with a game rule (K3) | Fit; keep as Ember Run rules | Both have the seam's shape; their extra behaviour stays game rules on top | architect | architecture | |
| 5 | Core vs game events as listed in architecture K4; event objects keep shape and `type` strings | Move more to core; fewer | The call trace hashes events; core is what any run-gather-deliver game emits | architect | architecture | |
| 6 | `FireGrid implements Hazard`; readers needing fire internals keep `FireGrid`, with a reason (K5) | Rename `FireGrid` methods; adapter object | No churn in 11 modules and renderers; the seam is the interface | architect | architecture | |
| 7 | System list in today's exact `World.step` order, pinned by a test (K6) | Reorder for clarity | GOLDEN and RNG order depend on it | architect | rule | |
| 8 | Research: R5 accepted; R1, R2, R3 continue from M9 | — | M9.5 is a refactor milestone | researcher | process | |
| 9 | **Hazard narrowed (provisional, owner to confirm):** generic hazard reads go through `Hazard`; fire-specific rules (burn kind, layer history, refuge approach/held, meadow provenance, smoke scan, ignition, trample, director) keep `FireGrid`. `settledAt` dropped | Force every reader through `Hazard`; narrow | Forcing them would push fire semantics into the kernel or change behaviour; the seam stays honest | code-review+architect | scope | 6 |
| 10 | Architecture §7 revisions R-1 to R-8 (mover contract, hazard, shape-preserving carry and zones, system semantics, RNG split, late-game parity, perf, forager/knip) | — | Design review found the original §3 would change gameplay or determinism | code-review | architecture | |

## R5 pinned-test failures

| WP | Test | Trigger | Regression or expected | Fix |
| --- | --- | --- | --- | --- |
