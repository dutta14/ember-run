# Codebook pilot (v1.1)

[← Research lane](README.md) · [Codebook](codebook.md) · Principal Researcher, 2026-12-27. Procedure step 1: both coders code the same 30 units, agreement is reported **before** adjudication, disagreements are settled and turned into rules, and the rules become the next codebook version (v1.2) before the full pass.

## Setup

| Item | Value |
| --- | --- |
| Units | 30, drawn once with seed 20261226 from the 565 M1–M8 units and frozen ([RD12](decisions.md)): M4 5; M3.5, M3.6, M4.5 3 each; M2, M3.7, M4.9, M4.94, M4.95, M8 2 each; M1, M1.5, M3, M5 1 each |
| Codebook | v1.1, Part A (decisions) |
| Coder 1 | Principal Researcher (GitHub Copilot CLI, Auto mode; the per-turn model isn't recorded) |
| Coder 2 | Research coder persona ([AGENTS.md](../../AGENTS.md#research-coder)), fixed model `gpt-6.1-sol`, blind: given only the codebook's Part A, the units and the allowed milestone context; no access to coder 1's labels |
| Data | [`research/data/`](../../research/data/README.md): both coders' labels, the adjudicated labels, and the adjudication log |
| Agreement | `node research/tools/agreement.mjs <a> <b>`: Cohen's κ and PABAK per dimension |

## Agreement before adjudication

| Dimension | Agreement | Cohen's κ | PABAK | Target κ ≥ 0.6 |
| --- | --- | --- | --- | --- |
| A1 origin | 0.83 | 0.77 (0.89 excluding coder 2's 3 abstentions) | 0.82 | met |
| A2 trigger | 0.77 | 0.70 | 0.74 | met |
| A3 kind | 0.90 | 0.86 | 0.88 | met |
| A4 authority | 0.93 | **0.48** | 0.91 | **not met** |
| multi (flag) | 0.73 | 0.45 | 0.47 | (flag, no target) |
| supersedes (flag) | 1.00 | 1.00 | 1.00 | (flag, no target) |

**A4 is reported as unreliable on the pilot**, as the procedure requires, not dropped. The cause is prevalence, not disagreement: 28 of 30 units are `agent` for both coders, so two disagreements pull κ down while raw agreement stays 0.93 (PABAK 0.91). The full pass reports κ and PABAK for A4, and the 565-unit pass includes many more owner decisions, so the base rate there will differ.

## What the disagreements were

18 units disagreed on at least one dimension (25 dimension-level disagreements). They came from gaps in v1.1, now ten rules (R-a to R-j) in [codebook v1.2](codebook.md#pilot-rules-v12):

- **"Orchestrator" had no code** (3 abstentions by coder 2). → R-a: code `architect`.
- **Build vs spec** (4 units). Coder 2 read section headings that cite spec items ("(A10–A11)") as `spec`. → R-b.
- **multi** (8 units), the noisiest dimension. The coders split on whether details, measurements and test updates of one decision count. → R-c: only separately reversible decisions.
- **Which part of a unit is primary** for kind (3 units). → R-d: the lead phrase names it; copy choices are `design`.
- **Deviation rows** cite the spec section they deviate from in the attribution column (1 unit). → R-e.
- **Owner visual notes:** playtest or review (1 unit). → R-f: the owner looking at the build is `playtest`.
- **Authority when the owner reports a problem** and agents pick the fix (2 units). → R-g: `agent`.
- **Numbers as reasons vs measurement** (1 unit), **audit items carried into a plan** (1), and **"X (Y review)"** (1). → R-h, R-i, R-j.

## Adjudication and its bias

The Principal Researcher adjudicated every disagreement ([log](../../research/data/adjudication-log.v1.1-pilot.jsonl)). **The adjudicator kept their own code in 22 of the 25 dimension-level disagreements and took coder 2's in 3.** Nothing in the procedure prevents this, because the adjudicator is also coder 1, which the codebook already names as a threat. Mitigations for the full pass:

- The rules are written before the full pass, so the second pass doesn't depend on adjudication.
- Papers report pre- and post-adjudication results.
- A sample of adjudications is re-checked by a third, blind coder pass on a different model if available.

**Model diversity (RD6) is unconfirmed:** Auto mode doesn't record coder 1's model, so the pilot can't show the two coders ran on different models. From the full pass, coder 1 should also run on one fixed, recorded model.

## Next

0. **Owner undercount (found after the pilot, RD13):** the pilot's units are all milestone `decisions.md` rows, where only 9% name the owner. Codebook v1.3 adds 152 owner-level units and A6 level; pilot those (30 units drawn from both pools) before the full pass. The A4 result above describes the `decisions.md` rows, not who decided things in the project.
These now ride with milestones (RD14), in each one's research closeout:
1. **With M9.7:** the A6 and owner-unit pilot above; the Part B (defects) pilot on M9–M9.6's R2 ledger rows. Coder 1 on `claude-opus-5.6`, the research coder on `gpt-6.1-sol`, both recorded.
2. **With M9.8:** the full pass on v1.3, both pools, every milestone so far; κ and PABAK per dimension before adjudication, then adjudication with the log.
3. **Every milestone after:** its closeout codes only its new units, κ per batch.
4. Part B for M1–M8 waits for paper 2's defect extraction of those milestones.
