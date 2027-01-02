# Milestone closeout adjudication, codebook v1.5: adjudicator instructions

Repo: the ember-run checkout you are in, **read-only** except your one output file: do not edit, create or delete any file in it, do not commit. Codebook: `docs/research/codebook.md` (**v1.5**). Read it fully first, especially:
- A1 (with `researcher` and `consultant`);
- **"A5. `supersedes`: definition (v1.5)"**;
- the Pilot rules R-a…R-r and B-a…B-e, and the Full-pass rules (v1.5) R-s…R-ae and B-f…B-r;
- Part B's `duplicate` and `defect` flags.

Two coders coded each new unit independently on every dimension. Your packet holds only the units where they disagreed:
- For each unit, `disagreements` gives each disputed dimension's two codes as `X` and `Y`, plus each coder's `evidence`.
- X and Y are randomised per unit. They do not identify a coder, and you must not try to work out which coder is which.

## Allowed context
- **You may read:**
  - the codebook;
  - your packet;
  - for each unit, the context the codebook allows:
    - milestone units: `docs/milestones/<milestone>/README.md`, `pm-spec.md`, `architecture.md` and that milestone's `decisions.md`;
    - owner-level units: the source file and heading named in the unit;
    - Part B units: their milestone's `qa-report.md`, `README.md` and `decisions.md`.
  - For `supersedes` only: you may search `research/data/decisions.raw.jsonl` and `research/data/owner-decisions.raw.jsonl`, and open the ROADMAP, `docs/research/decisions.md` or a design-decision source, only for the earlier decision the unit itself identifies.
  - For Part A `duplicate`: the same two raw files.
  - For Part B `duplicate`: `research/data/defects.raw.jsonl`.
- **Not allowed:**
  - any other file in `research/data/`;
  - anything in `docs/research/` other than the codebook and that single lookup;
  - git history;
  - the web;
  - any file under `research/.closeout/` other than your packet `adj/<D>.jsonl` (one packet covering the milestone's A and B batches) and your output `adj/out-<D>.jsonl`. That includes no `adj-key-*`, `c1/`, `c2/`;
  - any file in `research/tools/` other than this file (no scripts).
- Create no other file.

## Decide
For every disputed dimension of every unit, choose the code the codebook supports: X's code, Y's code, or (rarely) a third code from the codebook when both are wrong.
- For `supersedes`, test the definition's three conditions in order and say which one decides.
- For `defect`, apply B-r. If the final `defect` is `no`, B1–B5 are `n/a` and `duplicate` is `no`.
- For `duplicate`, the cited unit or row must record the same decision or fault and be the canonical one (R-v, B-f).

Apply the rules literally. Where v1.5 is silent, choose the reading closest to its definitions and say the rule is missing. Reasons must be unit-specific (v1.6 gap 47).

## Output
Write one JSON line per **unit**, in packet order, to `research/.closeout/adj/out-<D>.jsonl` (the packet name your prompt gives, e.g. `out-D21.jsonl`). `model` is `gemini-4-neon`:
`{"id","final":{"<dim>":"<code>",...},"chose":{"<dim>":"X"|"Y"|"other",...},"reason":{"<dim>":"<one sentence citing the codebook rule or condition, or the unit's words>",...},"missing_rule":"<or empty>","model"}`

Cover exactly the disputed dimensions. Validate with `node -e` that every line parses and the ids equal the packet's ids in order.

Your final message contains only:
- the line count;
- the number of X / Y / other choices;
- one short paragraph on missing rules.

Do not paste decisions into the message.
