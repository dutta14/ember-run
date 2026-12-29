# S1.1: decisions

[← S1.1](README.md) · Every decision made during the milestone (R1). Pinned-test failures, if any, go in the R5 table below.

| # | Decision | Options considered | Why | Raised by | Kind | Supersedes |
| --- | --- | --- | --- | --- | --- | --- |
| 1 | **Light record;** the game engineer and game QA, because `src/studio-api/` changes | (a) Light; (b) full | Inside S0's design: a picker entry and two states, no new layout | architect | process | — |
| 2 | **The parent owl is a fifth animal with a Swoop state, and Owlet gets a Picked up state,** both the game's `fetched` swoop drawn by its own rider code; the parent's values move from Owlet's "Parent owl" part to the new animal | (a) A Picked up state under Owlet only; (b) a fifth animal; (c) hide its values until M16 | Owner chose (b) and (a) together, after finding S1 listed the parent's values with nothing that drew it | owner | design | S0 decision 13 (3): the parent owl is a part inside Owlet |
| 3 | **Shown-means-drawn check:** every value the studio lists under an animal changes what at least one of that animal's states draws; a deliberate mis-placement makes it fail | (a) Rely on S1's registry check; (b) add the check | S1's check proved values are read by the game, not shown by the studio; that gap let the parent owl ship invisible | architect | testing | — |

## R5: pinned-test failures

| # | Test | Why it failed | Fix or re-pin |
| --- | --- | --- | --- |
