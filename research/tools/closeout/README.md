# Milestone research closeout (codebook v1.5)

The procedure for AGENTS.md's research lane step 4: code a milestone's new decision units and R2 rows with both pinned coders, blind, and adjudicate blind (RD18). First used for M13; M13.5 followed it.

| File | What it is |
| --- | --- |
| `build-packets.py` | Writes the Part A and Part B packets: every raw unit not yet in any `*.adjudicated.*` file (retired, never-coded owner units left out, RD17) |
| `CODER-TASK.md` | Coder instructions: every dimension on v1.5, blindness and allowed context, unit-specific evidence (v1.6 gap 47) |
| `ADJ-TASK.md` | Adjudicator instructions for the blind X/Y packet |
| `assemble.py` | `packet` phase: validates both coders' files, prints κ per dimension, writes the randomised adjudication packet and its key. `write` phase: writes `research/data/*.v1.5-<milestone>.jsonl` and the adjudication log; never a v1.4 file |

Working files go to `research/.closeout/` (gitignored): `packets/`, `c1/`, `c2/`, `adj/` and `adj-key-*`. Set `$CLOSEOUT_HOME` to use another folder, and `$CLOSEOUT_DATA` to point the `write` phase at a scratch copy of `research/data` for a dry run. Clear `research/.closeout/` before each milestone so no earlier batch is mistaken for this one's.

## Steps

From the repo root, on the milestone branch, after the README's R2 ledger is final:

1. Re-extract: `node research/tools/extract-decisions.mjs`, `node research/tools/extract-owner-decisions.mjs`, `node research/tools/extract-defects.mjs`.
2. Packets: `python3 research/tools/closeout/build-packets.py A<nn> B<nn>`. Each batch must be 1–100 units. Line-number shifts in already-coded units are not new units.
3. Coders, in parallel, one fresh subagent each, with the Principal Researcher preamble from AGENTS.md and this prompt: *"You are a blind coder, coder 1 (c1) [or coder 2 (c2)]. Read and follow exactly `research/tools/closeout/CODER-TASK.md`. Batches: A<nn> and B<nn> (`research/.closeout/packets/`). Write `research/.closeout/c1/A<nn>.jsonl` and `c1/B<nn>.jsonl` [c2 for coder 2]. Your model: "<model>". Code one batch at a time, writing A before opening B. Validate with node -e. Final message per the task file only."*
   - Coder 1 (principal): model `claude-opus-5.6`. Coder 2: `gpt-6.1-sol`. Pin them with the subagent's model override.
4. Adjudication packet: `python3 research/tools/closeout/assemble.py <milestone> A<nn> B<nn> D<nn> <seed> packet`. Record the κ it prints.
5. Adjudicator, one fresh subagent on model `gemini-4-neon`: *"You are a blind adjudicator. Read and follow exactly `research/tools/closeout/ADJ-TASK.md`. Packet: `research/.closeout/adj/D<nn>.jsonl`; write `research/.closeout/adj/out-D<nn>.jsonl`. Your model: "gemini-4-neon". Never leave abstain."* Skip this step if the packet has 0 units.
6. Write: `python3 research/tools/closeout/assemble.py <milestone> A<nn> B<nn> D<nn> <seed> write`. It prints matched counts and any `abstain` left.
7. Docs, in one research commit that stages only `research/` and `docs/research/`:
   - a row in `research/data/README.md`;
   - a row in each of papers 1 and 2's "Milestone closeouts" cell;
   - a dated row in `docs/research/decisions.md`;
   - coders' and adjudicator's gaps as new numbered v1.6 gaps, and their deviations, in `docs/research/v1.5-recode-plan.md`.

   Check `node --test 'research/tools/*.check.mjs'` still passes.
8. The orchestrator writes the milestone README's **Research closeout** table in a separate, non-research commit.

## Numbering

Batches, adjudication packets and seeds run in sequence across milestones. Read the latest values from the most recent rows of `docs/research/decisions.md` and `research/data/README.md`. After M13.5 (2027-01-01): next batches **A32 / B16**, next packet **D21**, next seed **20261267**, next v1.6 gap **59**. Update this line when you use them.
