# Paper 3: Pinned tests as guardrails

**Working title:** *Pinned tests as guardrails for agent-driven refactoring*
**Target venues:** ICSE SEIP; ICSME. **Gate:** M9.5 (genre kernel). **Status (2026-12-27):** gate reached. Four refactor milestones on record (M6, M7, M9, M9.5); the R5 log covers M9 and M9.5; reconstruction of M6 and M7 next.

## Question

Can AI agents restructure a large codebase without changing its behaviour when they're guarded by pinned tests (golden runs, call traces, parity and snapshot tests)? What do pinned tests catch that ordinary tests miss, and what do they cost?

## Contribution (intended)

1. A case study of three or four behaviour-preserving refactors by AI agents on a ~37k-line deterministic game: split the hubs (M6), biome-ready config (M7), move content onto the pipeline (M9), and the genre kernel (M9.5).
2. A catalogue of pinned-test types and what each caught.
3. Practice guidance: how to pin behaviour before letting agents restructure.

## Method

- **Data:** M6 and M7 architecture docs, decision logs and QA reports; the pinned tests (`src/sim/world.test.ts` GOLDEN, `src/game/loop.trace.test.ts`, `src/biomes/pine.parity.test.ts`, the layering guard tests); git history, including GOLDEN re-pins (one so far, in its own commit, `16d6753`, M4.9); line and module metrics before and after.
- **From M9:** R5, a log of every pinned-test failure during development, with its cause (a real regression or an expected re-pin), if accepted at kickoff. Without it, failures during development are invisible in the record.
- **Analysis:** per refactor: what was pinned, what failed and why, what escaped (bugs after the refactor traced to it), size and structure change, cost.

## Data status

| Source | Status |
| --- | --- |
| M6, M7 records | Present |
| Pinned test files | Present in `src/` |
| Failures during M6 and M7 | Only those written in decision logs or QA reports; the R5 log fills this gap from M9 |
| M9 | R5 log: 2 pinned-test failures during development, both `renderParity.test.ts` and both harness-only (the trace hook lost a moved method), never a pixel change; nothing re-pinned |
| M9.5 | R5 log empty: all six pins (GOLDEN, `loop.trace`, render, terrain, pine and the new late-game parity) passed after every commit; QA's differential replay ran 1,320 runs (~7.46M steps) with 0 differences; nothing re-pinned |

## Results

*Empty until M9.5 completes.*

## Planned figures

1. Hub-file line counts before and after each refactor.
2. Pinned-test failures by cause, per refactor.
3. Timeline of refactors, re-pins and post-refactor bugs.

## Threats to validity

- **Missing failure history for M6 and M7:** reconstructable only partly.
- **Deterministic sim:** results may not transfer to non-deterministic systems; the paper states this as a precondition.

## Related work (verify)

Feathers 2004 (characterization tests); refactoring and regression-testing literature (to be found and verified).

## Next steps

1. Reconstruct M6 and M7: pinned tests added, failures recorded, metrics.
2. ~~Offer R5 at the M9 kickoff~~ (accepted; logs for M9 and M9.5). Analyse M9 and M9.5 against the reconstructed M6 and M7.
