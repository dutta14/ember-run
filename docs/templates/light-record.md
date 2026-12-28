# Light milestone record: template

[← How each milestone is documented](../README.md#how-each-milestone-is-documented) · Introduced in M9.6, used from M9.7. A light milestone's folder, `docs/milestones/<id>/`, has two files: **`README.md`** and **`decisions.md`**. Copy the two skeletons below and fill them in. Who uses it, and when, is in [docs/README.md](../README.md#which-record) and [AGENTS.md](../../AGENTS.md#which-record-a-milestone-uses).

- `decisions.md` stays its own file because the research lane's extractor reads only `milestones/*/decisions.md` ([M9.6 decision 1](../milestones/m9.6/decisions.md)).
- A light milestone may add **one** full-record file it needs (most often `architecture.md` for a new interface) and stay light. Say which in the README's Record line.
- If the work grows into anything a player sees, switch to the full record before continuing and log the switch in `decisions.md`.

---

## `README.md`

```markdown
# M<id>: <title>

**Status:** <in progress | ✅ shipped> · **Branch / merge:** `game/m<id>` · <merge commit> · **Record:** light (<one-line reason it qualifies>; adds: <none | architecture.md>)

## Scope

<The roadmap row's scope in two or three sentences, as built. What is in, what is out and why.>

**Exit test:** <the roadmap row's exit test, verbatim> → **<met | not met>** (<one line; the evidence is below>)

## Kickoff checks

| # | Conflict or question (R8) | Resolution |
| --- | --- | --- |
| 1 | <roadmap row or design spec vs the decision log or playtests> | <owner's answer; decision N> |

- **Polish items that fit here:** <none | P<n>, folded in or kept as a baseline>
- **Research requests:** <ID: accepted, deferred or rejected, and why>
- **Research prerequisites:** <none | what this milestone needs from the research lane, and whether it's ready>

## Plan

<Numbered steps. When code changes, end with a short **Code architecture** paragraph: the modules touched, the seam, the dependency direction, hub-file line counts before and after.>

## Evidence

| Check | Result |
| --- | --- |
| <exit test, command, CI run, measurement> | <outcome, numbers, run link or commit> |

<E2E: which browser scenarios are covered and whether CI has verified them, or "exempt: no `src/` change" (M9.6 decision 2).>

## Defect ledger (R2)

| # | Milestone | Finder | Stage found | Severity | Area | Escaped-to | Description | Fix commit |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |

<Description: one plain sentence on what went wrong and what a player or developer would have seen (added in M9.8, decision 7).>

<"None found." when empty.>

## Effort (R3)

| Item | Record |
| --- | --- |
| Dates | <kickoff → shipped> |
| Owner hours | <estimate> |
| Agent sessions | <count and roles> |
| Models | <as recorded, or why not> |
| Review/fix loops | <count> |

## Research closeout

| Item | Record |
| --- | --- |
| Units extracted | <n decisions.md rows, n owner-level units, n R2 rows> |
| Coded | <n by both coders (models); κ per dimension for the batch; n adjudicated> |
| Roadmap research work | <what the ROADMAP row named, done or deferred and why> |
| Paper data status | <papers refreshed> |

## Still weak

- <what isn't good enough yet, and where it's tracked>
```

## `decisions.md`

```markdown
# M<id>: decisions

[← M<id>](README.md) · Every decision made during the milestone (R1). Pinned-test failures, if any, go in the R5 table below.

| # | Decision | Options considered | Why | Raised by | Kind | Supersedes |
| --- | --- | --- | --- | --- | --- | --- |
| 1 | | | | | | |

## R5 pinned-test failures

| WP | Test | Triggering change | Regression or expected | Fix |
| --- | --- | --- | --- | --- |

<"None." when empty.>
```

**Raised by** uses the R1 vocabulary: `owner`, `architect`, `pm`, `designer`, `copywriter`, `engineer`, `qa`, `code-review`, `ci`, `playtest`, `asset-agent`, `researcher` (joint origins joined with `+`). **Kind:** `product`, `design`, `architecture`, `process`, `scope`, `rule`.
