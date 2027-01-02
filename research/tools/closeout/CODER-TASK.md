# Milestone closeout, codebook v1.5: coder instructions (all dimensions)

The prompt that starts you names your coder number, your model and your two batches (see `README.md` in this folder for the procedure).

Repo: the ember-run checkout you are in, **read-only for you**: do not edit, create or delete any file in it, do not commit. Codebook: `docs/research/codebook.md` (**v1.5**). Read it fully first. It is your instruction set, in particular:
- A1–A6 with the new A1 origins `researcher` and `consultant`;
- **"A5. `supersedes`: definition (v1.5)"**: its three conditions, the `Supersedes`-column rule, the `no` table and the calibration examples;
- the Pilot rules R-a…R-r and B-a…B-e, and the **Full-pass rules (v1.5)** R-s…R-ae and B-f…B-r;
- Part B with B1 `architect` and `asset-agent`, B2 `tools`, and the `duplicate` and `defect` flags.

This is a **full coding** of new units: every dimension, as in a normal closeout.

## Blindness and allowed context (strict)
- **You may read:**
  - the codebook;
  - your packet;
  - for each unit, the context the codebook allows:
    - milestone units: that milestone's `docs/milestones/<milestone>/README.md`, `pm-spec.md` and `architecture.md`;
    - owner-level units: the source file and heading named in the unit, and a named milestone's files;
    - Part B units: their own milestone's `qa-report.md`, `README.md` and `decisions.md` (the `decisions.md` is where a row's acceptance or resolution is recorded, for the `defect` flag; v1.6 gap 46).
  - For `supersedes` only, to check that an earlier decision the unit identifies was recorded and in force:
    - you may search `research/data/decisions.raw.jsonl` and `research/data/owner-decisions.raw.jsonl`;
    - you may open the ROADMAP, `docs/research/decisions.md` or a design-decision source, **only for the decision the unit itself identifies**.
  - For Part A `duplicate` only, you may search the same two raw files.
  - For Part B `duplicate` only, you may search `research/data/defects.raw.jsonl`.
- **You must NOT read:**
  - any other file in `research/data/`: no `*coded*`, no `*adjudicat*`, no `*repoint*`, no sample files;
  - anything in `docs/research/` other than the codebook and the single `decisions.md` lookup above;
  - git history or diffs;
  - the web;
  - any file under `research/.closeout/` other than your own packets and your own output files, and any file in `research/tools/` other than this file, your own packets and your own output files. That includes no other coder's `c1/` or `c2/` files, no `adj/`, `adj-key-*`, `stats/`, `final/`, and no scripts.

  Never look for another coder's labels.
- **Write only your own output files.** Create no other file anywhere, including helper scripts; run checks with `node -e` inline.

## Sessions, packets and output paths
All paths are under `research/.closeout/` in the repo (gitignored scratch; writing your own output files there is the one exception to "read-only").
- You are **coder 1** (principal, `claude-opus-5.6`) or **coder 2** (`gpt-6.1-sol`), as your prompt says.
- The packet for batch `<batch>` is `packets/<batch>.jsonl`. Each line is the raw unit itself.
- Coder 1 writes `c1/<batch>.jsonl`; coder 2 writes `c2/<batch>.jsonl`. Create the folder if it is missing, and overwrite the file.
- You may code both batches in one session. Finish, validate and write one batch's file before opening the next packet.

## Part A packet (`packets/A<nn>.jsonl`, decision units)
For each unit write one JSON line, in packet order, with exactly these keys:
`{"id","origin","trigger","kind","authority","level","multi","supersedes","duplicate","confidence","evidence","missing_rule","model"}`
- Use codes exactly from the codebook's tables. `level` is A6.
- `supersedes`: `yes` or `no` by the v1.5 definition, on the unit's **primary** decision. The unit's `extra.Supersedes` column is evidence as the definition says.
- `duplicate`:
  - for owner-level units (ids starting `owner:`): the id of the canonical unit it restates (R-q, R-v), or `no`;
  - for milestone units: `n/a`.
- `confidence`: low, medium or high.
- Use `abstain` only when v1.5 doesn't cover a case, and name the missing rule in `missing_rule`; otherwise `missing_rule` is `""`.

## Part B packet (`packets/B<nn>.jsonl`, defect rows)
For each unit write one JSON line, in packet order, with exactly these keys:
`{"id","found_by","area","severity","escaped","fixed","duplicate","defect","confidence","evidence","missing_rule","model"}`
- The R2 row's own words are evidence, not answers: map them with the codebook's definitions and rules B-a…B-r.
- `fixed`: `same-milestone`, `later-milestone`, `not-fixed` or `unknown`.
- `defect`: `yes` or `no` by B-r. When it is `no`, write `n/a` for found_by, area, severity, escaped and fixed, and `no` for `duplicate`.
- `duplicate`: `no`, or the id of the canonical row recording the same defect (B-e, B-f), in any milestone. The cited id must exist in `defects.raw.jsonl` and must not be the row's own id.

## Evidence (v1.6 gap 47)
`evidence` must be **unit-specific**:
- briefly quote the unit's own deciding words for the codes that are not obvious, and for a `supersedes` `no` say which condition or `no`-table case applies to this unit;
- **never template, script or batch-fill `evidence`** (no repeated string across units), even for routine units;
- every line is written after reading that unit.

## Output and final message
- Each file is valid JSONL with exactly one line per unit, ids in packet order and no extra keys. `model` is the model you run on, as given in your prompt.
- Validate with `node -e` before finishing:
  - every line parses;
  - the ids equal the packet's ids in order;
  - the key set is exact;
  - no two lines share an `evidence` string.
- Your final message, per batch, contains only:
  - the batch and its line count;
  - the number of `abstain` codes per dimension;
  - `supersedes` yes/no counts;
  - for the B batch, the number of `defect: no` and of non-`no` `duplicate` codes;
  - one short paragraph on codebook gaps;
  - any deviation from these instructions, stated plainly.

  **Do not paste labels into the message.**
