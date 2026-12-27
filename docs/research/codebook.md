# Codebook v1

[← Research lane](README.md) · **Author:** Principal Researcher. **Status:** v1.1 (v1 committed 2026-12-26 **before any item was coded**; v1.1 is still before any coding). Changes after the pilot create v1.1, recorded in the [change log](#change-log); each coding pass names the version it used.

Used for papers 1 (what the human did), 2 (where defects get caught) and 7 (specs as shared memory). Two coders apply it: the Principal Researcher first, then the research coder persona blind ([AGENTS.md](../../AGENTS.md#research-coder)).

## Part A: decisions

**Unit:** one decision as recorded in a milestone `decisions.md`: a table row, or a numbered list item. The extraction script ([research/](../../research/README.md)) produces the units; coders never split or merge them. If a unit holds several decisions, code the first (primary) one and set `multi = yes`.

**Context a coder may use:** the unit's text, its section heading, its milestone, and the milestone's `README.md`, `pm-spec.md` and `architecture.md`. Nothing else. A **light-record** milestone (introduced in M9.6, used from M9.7; [docs/README.md](../README.md#which-record)) has only `README.md`, plus `architecture.md` if it added one; its scope, plan and kickoff checks are in that README, so the README stands in for the missing files. Code a light-record unit the same way; analyses tell the two shapes apart by the milestone folder (a light record has no `pm-spec.md`).

### A1. Origin: who first raised it

| Code | Use when | Example |
| --- | --- | --- |
| `owner` | The text attributes it to the owner, quotes the owner, or says "owner request", "owner (Q3)", "owner-found" | "Owner (Q4)"; "owner: picking up the ember should be automatic" |
| `architect` | Raised in the architecture doc or by the Architect | "architecture K1"; "Architect (K11)" |
| `pm` | Raised in the PM spec or by the PM | "PM review" |
| `designer` | Raised by the Designer or art director, including art reviews | "art review"; "art director" |
| `copywriter` | Raised by the Copywriter | |
| `engineer` | Made by an engineer while building, including choices the spec left open | Engineer-section items with no other attribution |
| `qa` | Raised by QA | "QA found" |
| `code-review` | Raised by code review | "Review:", "code review fix" |
| `ci` | Raised by a CI failure or automated check | "flaky on CI" |
| `asset-agent` | Raised by the asset agent | |
| `unknown` | No attribution and the context doesn't settle it | |

**Rules.** Attribution in the text wins over context. "X, owner (Qn)" means an agent proposed and the owner chose: code `owner` for origin only if the owner asked the question; otherwise code the agent as origin and use A4 for the owner's choice. A decision in an engineer's section with no attribution is `engineer`.

### A2. Trigger: what prompted it

| Code | Use when |
| --- | --- |
| `spec` | Planned in the milestone's specs or kickoff |
| `build` | Arose while implementing, not foreseen by the spec |
| `review` | Arose from code review or art/fidelity review |
| `qa` | Arose from QA testing |
| `playtest` | Arose from someone playing the game, usually the owner |
| `measurement` | Arose from a measured number: performance, size, test time, line counts |
| `incident` | Arose from a failure: a bug, outage, flaky test or broken build |
| `owner-request` | The owner asked for it unprompted by the above |
| `unknown` | The text doesn't say |

### A3. Kind: what it's about

| Code | Use when |
| --- | --- |
| `product` | What the game is or does for the player: rules, modes, goals, story |
| `design` | How it looks, sounds, moves or reads: visual, audio, motion, UI, copy |
| `architecture` | Code structure, contracts, data shapes, dependencies, module boundaries |
| `tuning` | A number or threshold changes, with no new behaviour |
| `testing` | How something is tested or verified |
| `process` | How the team works: rules, pipeline, tooling, CI policy, docs |
| `scope` | Something is added, cut, deferred or moved between milestones |

**Rule:** if two fit, choose the one the decision's "why" is about.

### A4. Authority: who settled it

| Code | Use when |
| --- | --- |
| `owner` | The owner decided, including choosing between agent options |
| `agent` | An agent decided and the record shows no owner involvement |
| `joint` | The record shows the owner and an agent shaping it together (owner amended an agent proposal, or vice versa) |
| `unknown` | The record doesn't say |

### A5. Flags

| Flag | Values | Use when |
| --- | --- | --- |
| `multi` | yes / no | The unit holds more than one decision |
| `supersedes` | yes / no | The text says it replaces, amends or reverses an earlier decision |
| `confidence` | low / medium / high | The coder's confidence in A1–A4 overall |

## Part B: defects

**Unit:** one defect: something that was wrong in the built game, tests, tooling or docs, and was found. Extracted from QA reports, review fix sections, decision logs and commit messages. Spec changes are not defects unless the record calls the earlier behaviour a bug.

| Dimension | Codes |
| --- | --- |
| **B1. Found by** | `engineer-self`, `unit-test`, `e2e`, `ci`, `qa`, `code-review`, `art-review`, `owner`, `playtest`, `unknown` |
| **B2. Area** | `sim`, `render`, `ui`, `audio`, `input`, `tests`, `build-ci`, `docs`, `assets`, `perf` |
| **B3. Severity** | `blocker` (game unplayable or CI red), `major` (wrong behaviour a player would hit), `minor` (wrong but rarely seen), `cosmetic` (visual or text only) |
| **B4. Escaped** | The latest stage it passed through before being found: `none`, `engineer`, `unit`, `qa`, `code-review`, `ci`, `merged` |
| **B5. Fixed** | `same-milestone`, `later-milestone`, `not-fixed`, `unknown` |

## Procedure

1. **Pilot.** The extraction script draws 30 decision units at random (fixed seed 20261226). Both coders code them; disagreements are discussed and rules clarified. Any change creates v1.1, logged below, before the full pass.
2. **Full pass.** The Principal Researcher codes every unit; the research coder codes every unit blind, on a different model where possible (RD6).
3. **Agreement.** Cohen's κ per dimension, reported **before** adjudication. Target κ ≥ 0.6 on A1–A4; a dimension below it is reported as unreliable, not dropped silently.
4. **Adjudication.** The Principal Researcher resolves disagreements and logs each with its reason. Because the adjudicator is also the primary coder, papers report both pre- and post-adjudication results.

## Pre-registered expectations

Written before coding; papers report whether each held, without changing it.

| # | Expectation | Paper |
| --- | --- | --- |
| E1 | Decisions with `owner` origin concentrate in `product`, `design` and `scope`; agent-origin decisions concentrate in `architecture`, `tuning` and `testing` | 1 |
| E2 | The share of `owner`-origin decisions falls across milestones as owner rules accumulate in AGENTS.md and docs/README.md (rules substituting for interventions) | 1 |
| E3 | `playtest`- and `review`-triggered decisions are mostly `design` (fidelity and readability) | 1 |
| E4 | Automated stages (`unit-test`, `e2e`, `ci`) and `code-review` find mostly `sim`, `tests` and `build-ci` defects; the owner finds mostly `render`, `ui` and feel defects that every earlier stage passed | 2 |
| E5 | Most defects are fixed in the same milestone | 2 |

## Change log

| Version | Date | Change |
| --- | --- | --- |
| v1 | 2026-12-26 | First version, before any coding |
| v1.1 | 2026-12-27 | Context rule: light-record milestones (M9.6) have only `README.md` (and an optional `architecture.md`), which stands in for the PM spec and architecture. Still before any coding; no coded unit is affected |
