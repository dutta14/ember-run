# Paper 2: Where defects get caught

**Working title:** *Where defects get caught in a human-directed AI agent pipeline*
**Target venues:** MSR; FSE industry track. **Gate:** M12 (enough milestones under the R2 ledger). **Status:** defect sources located; extraction next.

## Question

In a pipeline of engineer, unit tests, QA, code review, CI and owner playtests, which stage catches which kinds of defects, and what gets past every automated and agent stage to reach the owner?

## Contribution (intended)

1. A defect ledger for a real agent-built game: every recorded defect with who found it, where, how severe, and what it escaped.
2. A stage-by-stage picture of detection, including what only the human caught.
3. Practical guidance: which stages earn their cost in an agent pipeline.

## Method

- **Data:** QA reports (14; 11 have a bugs section, in prose), the fix sections of decision logs (code-review and art-review rounds), owner-found items ("owner bug", "owner-found"), milestone READMEs' "still weak" notes, and commit messages.
- **Extraction:** manual, because the sources are prose. The Principal Researcher extracts defect units with a source pointer for each; the research coder checks a sample for missed defects.
- **Coding:** [codebook v1](../codebook.md#part-b-defects) Part B (found by, area, severity, escaped, fixed).
- **Analysis:** found-by × area; escape paths (what passed which stage); owner-found defects by area and severity.
- **Pre-registered expectations:** E4–E5.

## Data status

| Source | Status |
| --- | --- |
| QA reports | 14 located; bug sections in M1, M2, M3, M3.5, M4.94, M4.95, M4.96, M5, M6, M7, M8 |
| Review fix rounds | Located in M4, M4.5, M4.9 decision logs |
| Owner-found defects | Present ("owner bug", "owner-found") in several decision logs and the fidelity audit |
| From M9 | Will use the R2 ledger if accepted at kickoff |

## Results

*Empty until extraction and coding run.*

## Planned figures

1. Found-by × area matrix.
2. Escape flow (engineer → unit → QA → review → CI → owner).
3. Owner-found defects by milestone.

## Threats to validity

- **Recording bias:** defects fixed silently by an engineer never reach the record, so self-caught defects are undercounted. Commits give a partial check.
- **Definition drift:** spec changes vs. defects; the codebook's rule is followed strictly.
- **Same agent stack throughout:** results may not transfer to other models or tools.

## Related work (verify)

Politowski, Petrillo & Guéhéneuc 2021 (video game testing survey); defect-detection and code-review effectiveness studies (to be found and verified).

## Next steps

1. Extract defect units for M1–M8 into `research/data/defects.raw.jsonl`, with source pointers.
2. Code them with Part B; the research coder second-codes.
3. Offer R2 (defect ledger) at the M9 kickoff.
