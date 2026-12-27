# Codebook v1

[← Research lane](README.md) · **Author:** Principal Researcher. **Status:** v1.4 (v1 committed 2026-12-26 **before any item was coded**; v1.1 was the pilot's version; v1.2 adds the pilot's rules, [R-a to R-j](#pilot-rules-v12); v1.3 adds owner-level units, [A6 level](#a6-level-how-far-it-reaches) and the `duplicate` flag, [RD13](decisions.md); v1.4 adds the second pilot's rules, [R-k to R-r and B-a to B-e](#pilot-rules-v14), [RD16](decisions.md)). Changes after the pilot create v1.1, recorded in the [change log](#change-log); each coding pass names the version it used.

Used for papers 1 (what the human did), 2 (where defects get caught) and 7 (specs as shared memory). Two coders apply it: the Principal Researcher first, then the research coder persona blind ([AGENTS.md](../../AGENTS.md#research-coder)).

## Part A: decisions

**Unit:** one decision as recorded in a milestone `decisions.md` (a table row, or a numbered list item), **or, from v1.3, one owner-level record outside those files** ([RD13](decisions.md)): a design decision (D1…), an owner entry in the design decision log, a kickoff question or conflict the owner resolved, a dated owner rule in AGENTS.md or docs/README.md, or an owner-requested ROADMAP row or phase intro. Milestone units come from `extract-decisions.mjs` (`decisions.raw.jsonl`), owner-level units from `extract-owner-decisions.mjs` (`owner-decisions.raw.jsonl`); coders never split or merge them. If a unit holds several decisions, code the first (primary) one and set `multi = yes`.

**Why both:** milestone `decisions.md` rows are mostly the many local choices agents make while building; the owner's decisions are fewer, reach further, and are mostly recorded in the other sources. Counting only the rows undercounts the owner exactly where paper 1 looks. Analyses report the two pools separately and together, and by A6 level.

**Context a coder may use:** the unit's text, its section heading, its milestone, and the milestone's `README.md`, `pm-spec.md` and `architecture.md`. Nothing else. For an owner-level unit: its text, its source file and the heading it sits under, the resolution note recorded with a kickoff question, and, if it names a milestone, that milestone's files as above. A **light-record** milestone (introduced in M9.6, used from M9.7; [docs/README.md](../README.md#which-record)) has only `README.md`, plus `architecture.md` if it added one; its scope, plan and kickoff checks are in that README, so the README stands in for the missing files. Code a light-record unit the same way; analyses tell the two shapes apart by the milestone folder (a light record has no `pm-spec.md`).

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
| `confidence` | low / medium / high | The coder's confidence in A1–A4 overall (A1–A4 and A6 from v1.3) |
| `duplicate` | the id of the unit it restates, or `no` | Owner-level units only: the unit records the same decision as another unit (a kickoff answer also written as a `decisions.md` row, a log entry repeating a D-decision). Code both; analyses count the pair once, as the earlier-dated unit |

### A6. Level: how far it reaches

From v1.3. How much later work the decision binds, whoever made it.

| Code | Use when | Example |
| --- | --- | --- |
| `direction` | What the game is, who it's for, or how it's positioned; binds the whole product | D8 grounded stylized; "fidelity is the sole USP"; D12 traces of people, never people |
| `rule` | A standing rule for how the team works, binding every later milestone | Push only when the owner says so; E2E runs only in CI; no dead code |
| `plan` | What a milestone or the roadmap contains, or in what order | Add M3.6 title screen; Phase 5.5; defer `actors.ts` to M9 |
| `local` | How one feature, file, asset or value is built, tuned or fixed | Fire light pool of 6; `strideMax` 2 → 2.4; one delegated click listener |

**Rule:** code the widest reach the text claims, not the reach you'd expect. A local fix that the text turns into a standing rule ("from now on…") is `rule`.

### Pilot rules (v1.2)

Added after the v1.1 pilot (30 units, 2026-12-27, [pilot report](pilot.md)). Each settles a disagreement the pilot found; the full pass uses v1.2.

| Rule | Dimension | Rule |
| --- | --- | --- |
| R-a | A1 | **"Orchestrator" is the Architect.** The orchestrator plays the Architect role, so code `architect` |
| R-b | A2 | **A section heading that cites spec items** (for example "T3 Wind and smoke (A10–A11)") doesn't make a unit `spec`. `spec` means the decision's content was in the spec or kickoff; how an engineer built a planned feature, where the spec was silent, is `build` |
| R-c | A5 | **`multi = yes` only for separately reversible decisions.** Supporting details, measurements, file placement, test updates and results that belong to one decision don't make it multi |
| R-d | A3 | **The unit's lead names the primary decision** (its bold lead or first phrase, such as "Parent fetch" or "Hints:"); code its kind. Which string or copy key a UI uses is `design` |
| R-e | A1 | **In a Deviation row,** a cited spec section is what was deviated from, not the origin; the deviation's origin is whoever deviated (the engineer unless the text says otherwise) |
| R-f | A2 | **The owner looking at the build** and giving notes (visual, audio, feel) is `playtest`; `review` is an agent's code, art, motion or fidelity review |
| R-g | A4 | **The owner reported a problem and agents chose the fix,** with no recorded owner sign-off on the fix: `agent`. `unknown` is only for a record that names no one |
| R-h | A2 | **Numbers given as the reason** for a planned choice don't make the trigger `measurement`; `measurement` means a number measured after building prompted the decision |
| R-i | A2 | **Items carried from an earlier audit** into this milestone's plan are `spec` here; `review` means a review inside this milestone raised it |
| R-j | A1, A2 | **"X (Y review)":** Y's review raised it and X made the change, so origin is Y and trigger `review` |

### Pilot rules (v1.4)

Added after the A6, owner-unit and Part B pilot (30 decision units and 25 defects, 2026-12-27, [pilot report](pilot.md#a6-owner-unit-and-part-b-pilot-v13)). The full pass uses v1.4.

| Rule | Dimension | Rule |
| --- | --- | --- |
| R-k | A6 | **`plan` means the decision adds, cuts, defers or moves milestone work,** or sets a milestone's gate or baseline. A local decision that only notes a later milestone will revisit it ("tuned when A2 arrives", "M12 replaces them") stays `local` |
| R-l | A6 | **A standing code constraint enforced by a check** (a layering guard, an import rule) binds every later milestone: `rule` |
| R-m | A5 | **A list that spells out one decision** (a milestone's scope items, a rule's clauses, an ordering) is not `multi` |
| R-n | A4 | **Kickoff answers the owner confirmed** (accepted "as recommended", or approved provisional answers before merge) are `owner`. Answers given under the owner's delegation with no later confirmation are `agent` |
| R-o | A2 | **The owner reviewing a spec or design document** (not the build, which is R-f's `playtest`) is `owner-request` |
| R-p | A1, A2 | **Units under a heading that quotes the owner's request:** origin `owner`; trigger `spec` when the request is the milestone's planned scope |
| R-q | A5 | **`duplicate`** applies when another unit records this unit's primary decision, even among other decisions |
| R-r | A5 | **Amending a proposal before it was decided** (an owner amending a kickoff recommendation) is not `supersedes` |
| B-a | B4 | **Escaped is the last stage the defect passed undetected, never the stage that found it** (found by CI: `code-review`; found by QA: `unit`; on a light record with no QA, found by code review: `engineer`). A defect older than the milestone that found it is `merged`. The R2 ledger's `Escaped-to` column is evidence, not the code |
| B-b | B3 | **Severity for defects no player meets:** `blocker` only when CI is red on every run or the build breaks; a flaky failure that passes on rerun, a test that can't fail, and a docs or rule defect are `minor`; a broken link or wrong text alone is `cosmetic`. The ledger's own words ("Medium", "Major") are evidence, not the code |
| B-c | B2 | **Area is where the wrong thing was:** when a row names two areas, code the one whose code was wrong; a wrong test or assertion alone is `tests`; CI tooling is `build-ci` |
| B-d | B5 | **Fixed counts from the milestone that found the defect,** not the one that introduced it |
| B-e | Part B | **`duplicate`:** the id of a ledger row that records the same defect, or `no` (M9's rows 2 and 7). Analyses count the pair once |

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

1. **Pilot.** The extraction script draws 30 decision units at random (fixed seed 20261226). Both coders code them; disagreements are discussed and rules clarified. Any change creates a new version, logged below, before the full pass (the pilot ran on v1.1 and produced v1.2).
2. **Full pass.** The Principal Researcher codes every unit; the research coder codes every unit blind, on a different model (RD6). From v1.3 both are fixed (RD14): coder 1 on `claude-opus-5.6`, the research coder on `gpt-6.1-sol`, recorded with every label. After the full pass, each milestone's research closeout codes its new units the same way, and κ is reported per batch.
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
| E6 | (Added 2026-12-27 with v1.3, committed before any unit was coded on A6.) Owner-level units, and units with `owner` authority, concentrate in `direction` and `rule`; units with `agent` authority are mostly `local` | 1 |

## Change log

| Version | Date | Change |
| --- | --- | --- |
| v1 | 2026-12-26 | First version, before any coding |
| v1.1 | 2026-12-27 | Context rule: light-record milestones (M9.6) have only `README.md` (and an optional `architecture.md`), which stands in for the PM spec and architecture. Still before any coding; no coded unit is affected |
| v1.2 | 2026-12-27 | Pilot rules R-a to R-j from the 30-unit pilot ([pilot report](pilot.md)); the full pass uses v1.2 |
| v1.3 | 2026-12-27 | Owner-level units from five sources outside `decisions.md` (RD13), A6 level, the `duplicate` flag, context for owner-level units. A6 needs its own pilot before the full pass. Procedure (RD14, no code change): both coders on fixed models (coder 1 `claude-opus-5.6`, research coder `gpt-6.1-sol`); each milestone's research closeout codes its new units |
| v1.4 | 2026-12-27 | Rules R-k to R-r (Part A: A6 plan vs local, guard-enforced rules, multi lists, confirmed kickoff answers, owner design reviews, owner-quoted headings, partial duplicates, amended proposals) and B-a to B-e (Part B: escaped stage, severity for defects no player meets, primary area, fixed, a `duplicate` flag) from the A6, owner-unit and Part B pilot ([report](pilot.md#a6-owner-unit-and-part-b-pilot-v13), RD16). The full pass uses v1.4 |
