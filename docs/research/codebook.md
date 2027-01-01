# Codebook v1

[← Research lane](README.md) · **Author:** Principal Researcher. **Status:** v1.5 (v1 committed 2026-12-26 **before any item was coded**; v1.1 was the pilot's version; v1.2 adds the pilot's rules, [R-a to R-j](#pilot-rules-v12); v1.3 adds owner-level units, [A6 level](#a6-level-how-far-it-reaches) and the `duplicate` flag, [RD13](decisions.md); v1.4 adds the second pilot's rules, [R-k to R-r and B-a to B-e](#pilot-rules-v14), [RD16](decisions.md); **v1.5** (M13, 2026-12-31) answers the full pass's 39 gaps: a [`supersedes` definition](#a5-supersedes-definition-v15), the `researcher` and `consultant` origins, `architect` and `asset-agent` finders, the `tools` area, a `defect` flag, and [rules R-s to R-ae and B-f to B-r](#full-pass-rules-v15), [RD19](decisions.md); written before any unit is recoded, [recode plan](v1.5-recode-plan.md)). Changes after the pilot create v1.1, recorded in the [change log](#change-log); each coding pass names the version it used.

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
| `asset-agent` | Raised by the asset agent | "asset lane"; "asset request i" |
| `researcher` | From v1.5. Raised by the research lane: the Principal Researcher, the research coder, a research request (R1–R8) or the codebook | "researcher"; "Research requests R1, R2 … accepted"; "codebook v1.1" |
| `consultant` | From v1.5. Raised by a specialist agent brought in outside the pipeline's roles for one question | "physics consultant" |
| `unknown` | No attribution and the context doesn't settle it | |

**Rules.** Attribution in the text wins over context. "X, owner (Qn)" means an agent proposed and the owner chose: code `owner` for origin only if the owner asked the question; otherwise code the agent as origin and use A4 for the owner's choice. A decision in an engineer's section with no attribution is `engineer`. Joint attributions ("engineer+architect", "Art director, owner"): [R-s](#full-pass-rules-v15); a CI run named in the text: [R-t](#full-pass-rules-v15).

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

**Rule:** if two fit, choose the one the decision's "why" is about. From v1.5, homes for cases the table leaves open (measurement-only rows, bots and harnesses, budgets and overages, performance work, guard tests, deleted code, recovery flows, security and accessibility) are in [R-w to R-aa](#full-pass-rules-v15); there is no separate kind for performance, security or accessibility.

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
| `supersedes` | yes / no | The text says it replaces, amends or reverses an earlier decision. **From v1.5:** only an earlier *recorded* decision that was in force, identified by the unit; see the [definition](#a5-supersedes-definition-v15) |
| `confidence` | low / medium / high | The coder's confidence in A1–A4 overall (A1–A4 and A6 from v1.3) |
| `duplicate` | the id of the unit it restates, or `no` | Owner-level units only: the unit records the same decision as another unit (a kickoff answer also written as a `decisions.md` row, a log entry repeating a D-decision). Code both; analyses count the pair once, as the earlier-dated unit. **From v1.5,** which unit is canonical when three or more units, or a same-day pair, record one decision: [R-v](#full-pass-rules-v15) |

### A6. Level: how far it reaches

From v1.3. How much later work the decision binds, whoever made it.

| Code | Use when | Example |
| --- | --- | --- |
| `direction` | What the game is, who it's for, or how it's positioned; binds the whole product | D8 grounded stylized; "fidelity is the sole USP"; D12 traces of people, never people |
| `rule` | A standing rule for how the team works, binding every later milestone | Push only when the owner says so; E2E runs only in CI; no dead code |
| `plan` | What a milestone or the roadmap contains, or in what order | Add M3.6 title screen; Phase 5.5; defer `actors.ts` to M9 |
| `local` | How one feature, file, asset or value is built, tuned or fixed | Fire light pool of 6; `strideMax` 2 → 2.4; one delegated click listener |

**Rule:** code the widest reach the text claims, not the reach you'd expect. A local fix that the text turns into a standing rule ("from now on…") is `rule`.

### A5. `supersedes`: definition (v1.5)

Replaces v1.4's one-line gloss, which the full pass found unreliable (κ 0.52; every adjudication session named it). The construct is **revision of the recorded decision set**: paper 7 asks whether specs work as shared memory, so `supersedes` counts only changes to something that memory held.

**`yes`** when all three hold:

1. **Something earlier was decided and recorded:** a milestone `decisions.md` row, a design decision (D1…), a design-log entry, a kickoff question's answer or K item, a dated owner rule, a ROADMAP row or phase intro, a research decision (RD…), a codebook version, or a spec item (a PM-spec criterion, an `architecture.md` section or K item, a light record's scope line).
2. **It was in force** when this unit was made: not already superseded, and not a proposal still under discussion (R-r).
3. **This unit changes it for the future:** replaces, reverses, cancels, or permanently narrows or widens it, **and the unit identifies it**: by id ("decision 30", "K4", "RD1"), by name and what it said ("M8's eager `sockets`", "not v1.3 as the roadmap row says"), or by describing the earlier decided state ("was frozen as byte-identical", "revises architecture §2's seeded bare holes").

**The `Supersedes` column is evidence** (rows from M9 on): a filled column that names a recorded decision means `yes` unless the unit itself says the earlier decision stands; an empty or `—` column means the text decides, by the three conditions. It is never enough alone that a coder knows of an earlier decision the unit doesn't identify.

**Also `yes`:** a Deviation row from a named spec item (the spec item is condition 1; R-e still sets the origin); moving work between milestones when the earlier placement was a ROADMAP row or decision; an in-milestone row that amends an earlier row of the same milestone ("amends 35"); a new codebook or procedure version that replaces a named rule.

**`no`:**

| Case | Why not |
| --- | --- |
| Changing a number whose old value has no identified recorded source ("shank starts 0.006, not 0.012") | Condition 1: the old value was code, not a decision |
| Fixing a first-pass or implementation bug; rebuilding or refactoring built behaviour; a planned procedural → authored swap | Condition 1 or 3: built code isn't a recorded decision, and a planned swap carries out, not revises, the plan |
| Replacing unrecorded code or reversing an unwritten practice | Condition 1 |
| Reshuffling work packages inside one milestone; renumbering milestones with their scope and order unchanged | Condition 3: nothing decided changes |
| An exception, waiver, branch-scoped permission, pinned overage or ALLOW/EXEMPT entry that leaves the rule standing | Condition 3: the rule still binds everything else |
| An enforcement update that brings old gates or tests in line with an earlier superseding decision | The supersession belongs to that earlier unit; code it there once |
| Amending a proposal before it was decided (R-r) | Condition 2 |
| Correcting a factual error in the record (a wrong count, a broken link) | Condition 3: the decision is unchanged |
| A decision that merely adds to earlier ones, or a later milestone doing what an earlier one deferred to it | Condition 3: nothing in force is changed |

**Examples (v1.4 units, for calibration):** `yes`: `m9#20` (column: "M8's eager `sockets` on `ContentInstance`"); `m9.6#9` (codebook v1.1 replaces v1's context rule); `m9.7#7` (the outside playtest moves from M9.9 to M15.5, a ROADMAP placement); `m9.8#6` ("v1.4, not v1.3 as the roadmap row says"); `m9.96#2` (replaces the ROADMAP row's "pixel-identical screenshots"); RD14 ("Supersedes RD1's 'never blocking them'"). **`no`:** `m9.985#35` (a number with no recorded source); `m9.982#38` (a pinned overage; the budget stands); `m9.98#20` (an accepted re-pin exception); `m9.97#31` (deleting dead keys under an existing owner rule); `m9.975#13` (a stopped work package, handed back).

Each unit of a `duplicate` set is coded on its own text. `supersedes` is a flag on the unit's **primary** decision (the same rule as A1–A4); a secondary decision that supersedes something makes `multi = yes`, not `supersedes = yes`.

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

### Full-pass rules (v1.5)

Added after the full pass and its closeouts through M9.99 (1,315 decision units, 209 defect rows; [full-pass report](full-pass.md#gaps-for-codebook-v15)). Each answers a numbered gap; the [per-gap table](#v15-gap-dispositions) says which. Where the adjudicated v1.4 data already settled a case one way, the rule follows that majority, so that the rule changes as few existing codes as possible; the exceptions are listed under [what v1.5 changes for coded units](#what-v15-changes-for-already-coded-units).

**Part A**

| Rule | Dimension | Rule |
| --- | --- | --- |
| R-s | A1, A4 | **Joint attributions** ("engineer+architect", "Art director, owner", "asset lane, engineer", "QA (R2 D2), architect"). **Origin** is the first-named role, unless the text says which one raised it, R-t applies, or the pair is a kickoff answer ("owner (Q4, K4)": A1's "X, owner (Qn)" rule). **Authority:** an agent then the owner ("architect + owner", "engineer; owner approved") is `owner`; the owner then an agent ("owner + architect", "owner + QA") is `joint`, except R-g's case (the owner reported it and the agent chose the fix: "owner, engineer" playtest fixes are `agent`); two agents are `agent` |
| R-t | A1, A2 | **A row naming the CI run or failure that prompted it** (run id, failing job, "red on CI") is origin `ci` and trigger `incident`, whatever its Raised by column says (the engineer who wrote the fix is R-j's X). "engineer+ci" is `ci` |
| R-u | A1, A2, A4 | **An owner attribution that covers only a later amendment** of the row (the primary decision is an agent's; a trailing "owner: …" or "amended by Q1" changes a detail): origin and trigger are the primary decision's; authority `joint` |
| R-v | A5 | **`duplicate` tie-break.** When two or more units record one decision, the **canonical** unit is the earliest-dated; on the same date, by source: design decision (D…) > kickoff question or K item > milestone `decisions.md` row > design-log entry > owner rule > ROADMAP row, then by line. The canonical unit carries `no`; every other owner-level unit in the set carries the canonical unit's id (not a chain). A retired unit is never canonical and never cited |
| R-w | A3 | **Homes:** a row that only reports a measurement (no choice made) is `testing`; bots, the autopilot, personas and measurement harnesses are `testing` (what they are for is verification); debug overlays and dev-only tooling are `process`; developer-facing error or log messages are `architecture` |
| R-x | A3 | **Budgets and performance:** setting or changing a budget number is `tuning`; accepting an overage of, or an exception to, a process budget (bundle size, line count, file size) is `process`; performance work is coded by what it changes: structure `architecture`, numbers `tuning`, visible detail removed for frame time `design` |
| R-y | A3 | **Deleting vs cutting:** deleting unused or dead code is `architecture`; cutting, deferring or moving player-facing work is `scope`. A ROADMAP row or owner decision that adds a milestone is `scope`, whatever the milestone will do |
| R-z | A3 | **Guard tests** follow the why (A3's rule): a guard on code structure or layering is `architecture`; a test that checks values or behaviour is `testing`; a guard that enforces a team rule on documents or process is `process` |
| R-aa | A3 | **Player-facing recovery flows** (error screens, settings migration, a reset) are `product`; accessibility is `design`; security is `architecture`. No new kind (gap 21) |
| R-ab | A6 | **Asset-contract terms** that bind every later asset are `rule`; terms for one asset or kit are `local`. **A `multi` unit's level** is its widest decision's (A6's rule), even when A1–A4 follow the primary. A record-shape or process choice for one milestone (light vs full record) is `plan` |
| R-ac | A6 | **R-l's reach:** a check that guards future values across the codebase is `rule`; a test pinning one value, and a single-file or single-entry exemption from an existing guard (ALLOW, EXEMPT), are `local` |
| R-ad | A2 | **Classifying concrete items under a general spec rule** while building is `build` (the spec named the rule, not the items). A process rule prompted by reflecting on wasted work, with no failure, is `owner-request` if the owner raised it; otherwise the trigger of the moment that raised it (`review`, `qa`, `build`) |
| R-ae | A4 | **Owner-reserved permissions and bulk approvals.** A permission only the owner may grant, recorded under an agent's name with no owner involvement in the record, is `agent` (code what the record shows). R-n's "confirmed" needs the owner's approval to name the answers or their set ("the kickoff answers", "the defaults"); approving a whole deliverable at a preview does not confirm provisional answers inside it |

**Part B**

| Rule | Dimension | Rule |
| --- | --- | --- |
| B-f | Part B | **`duplicate` is in the output schema** (B-e). Rows recording one defect, including the same R2 row extracted from both a README ledger and `qa-report.md`, and a review row restating a QA find: the canonical row is the earliest-found, then the README ledger's, then the lower number; it carries `no` and the others its id |
| B-g | B1 | **Automated vs inspection:** a defect an automated check reported (a unit test, a studio check, a parity or replay test, including one the engineer wrote and ran during the build) is `unit-test`; one the engineer saw by inspection or in the browser is `engineer-self`; a local E2E run is `e2e` |
| B-h | B1 | **New finders:** `asset-agent` for defects the asset agent reports (including while integrating its assets); `architect` for defects the Architect finds outside an image review (a spec that can't be met, a finish-pass check). The Architect's or art director's image review before an owner preview stays `art-review`. A defect found while integrating two lanes' work goes to whoever reported it |
| B-i | B1, B4 | **Parallel stages and masking.** On a light record where QA and code review ran in parallel, a review find is escaped `engineer` (as with no QA) and a QA find `unit`. A defect hidden behind an earlier CI failure is coded as if that failure were absent: found by whoever first reported it, escaped the last stage it passed |
| B-j | B4 | **Fix pass:** a defect an engineer finds in the fix pass after QA and review is escaped `code-review` (the last stage it passed) |
| B-k | B1, B4 | **Integration, pre-preview and preview stages** aren't B4 codes: a defect found at integration, in the Architect's pre-preview check, or by the owner at a preview of uncommitted work is escaped the last B4 stage it completed before that (`unit` if tests ran, else `engineer`; `ci` only if CI had run on it). Found by: B-h, or `owner` at a preview |
| B-l | B4 | **A defect caught by a test written in the same engineer stage** is escaped `none`, even after an earlier preview or earlier unit tests, unless an existing test should have caught it (then `unit`) |
| B-m | B3 | **Visual-only defects in the game** (motion and pose glitches, leg flips, clipping, lighting, art): `cosmetic`, even when the owner blocks on them, unless they hide or misstate gameplay state or stop play (then `major`) |
| B-n | B3 | **Tools, security and accessibility.** For an internal tool (the studio, research and agent tools) the tool's user stands in for the player: wrong behaviour in normal use or a defect that defeats the tool's purpose is `major`, an edge case `minor`, text alone `cosmetic`. A security defect reachable only through a local dev or authoring server is `minor`. An accessibility defect that blocks an action for a keyboard or screen-reader user is `major`, otherwise `minor`; wrong spoken text alone is `cosmetic` |
| B-o | B3 | **CI failures:** deterministic (red on every run until fixed, from logic rather than timing) is `blocker`; a failure that depends on timing or frame rate, passed on rerun, or has no recorded rerun and a timing cause is `minor` (B-b) |
| B-p | B2 | **`tools`:** defects in the code of the agent, research and authoring tools outside the game and its tests: CLIs, protocols, local servers, save writers and middleware. A tool's UI and drawing stay `ui` and `render`; build, CI, dev-server and asset-pipeline tooling stay `build-ci`. Config and registry defects are the area of the code that read the wrong value (B-c) |
| B-q | B5 | **Workarounds:** a defect whose effect is removed this milestone while its cause is deferred is `same-milestone`; a deferral alone is `later-milestone` (if a later milestone fixed it) or `not-fixed` |
| B-r | Part B | **`defect` flag:** `no` when the milestone's record resolves the row as not a defect (a fixture artefact, a spec note, behaviour as designed); B1–B5 are then `n/a` and `duplicate` `no`. Otherwise `yes`. A row labelled "Observation" that describes something wrong is `yes` |

## Part B: defects

**Unit:** one defect: something that was wrong in the built game, tests, tooling or docs, and was found. Extracted from QA reports, review fix sections, decision logs and commit messages. Spec changes are not defects unless the record calls the earlier behaviour a bug.

| Dimension | Codes |
| --- | --- |
| **B1. Found by** | `engineer-self`, `unit-test`, `e2e`, `ci`, `qa`, `code-review`, `art-review`, `owner`, `playtest`, `architect` (v1.5), `asset-agent` (v1.5), `unknown` |
| **B2. Area** | `sim`, `render`, `ui`, `audio`, `input`, `tests`, `build-ci`, `docs`, `assets`, `perf`, `tools` (v1.5, B-p) |
| **B3. Severity** | `blocker` (game unplayable or CI red), `major` (wrong behaviour a player would hit), `minor` (wrong but rarely seen), `cosmetic` (visual or text only) |
| **B4. Escaped** | The latest stage it passed through before being found: `none`, `engineer`, `unit`, `qa`, `code-review`, `ci`, `merged` |
| **B5. Fixed** | `same-milestone`, `later-milestone`, `not-fixed`, `unknown` |
| **Flags** | `duplicate`: a row id or `no` (B-e, B-f); `defect`: `yes` / `no` (v1.5, B-r; `no` sets B1–B5 to `n/a`) |

## Procedure

1. **Pilot.** The extraction script draws 30 decision units at random (fixed seed 20261226). Both coders code them; disagreements are discussed and rules clarified. Any change creates a new version, logged below, before the full pass (the pilot ran on v1.1 and produced v1.2).
2. **Full pass.** The Principal Researcher codes every unit; the research coder codes every unit blind, on a different model (RD6). From v1.3 both are fixed (RD14): coder 1 on `claude-opus-5.6`, the research coder on `gpt-6.1-sol`, recorded with every label. After the full pass, each milestone's research closeout codes its new units the same way, and κ is reported per batch.
3. **Agreement.** Cohen's κ per dimension, reported **before** adjudication. Target κ ≥ 0.6 on A1–A4; a dimension below it is reported as unreliable, not dropped silently.
4. **Adjudication.** The Principal Researcher resolves disagreements and logs each with its reason. Because the adjudicator is also the primary coder, papers report both pre- and post-adjudication results. From the full pass (RD18), disagreements go to a third model family, `gemini-4-neon`, blind to coder identity (X/Y randomised per unit, one seed per session).
5. **Recode on a new version (v1.5, [RD19](decisions.md)).** A version that changes a dimension's meaning for already-coded units recodes that dimension, for every unit it touches, with the same two pinned coders, blind, κ before adjudication and the same adjudication; the earlier files are never edited and analyses name the version per dimension. v1.5's scope, batches and seeds ([RD20](decisions.md)): [recode plan](v1.5-recode-plan.md).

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
| v1.5 | 2026-12-31 | Answers the full pass's gaps 1–39 ([full-pass report](full-pass.md#gaps-for-codebook-v15), M13 decision 17, RD19): the [`supersedes` definition](#a5-supersedes-definition-v15); A1 `researcher` and `consultant`; B1 `architect` and `asset-agent`; B2 `tools`; the Part B `defect` flag and `duplicate` in the schema; [rules R-s to R-ae and B-f to B-r](#full-pass-rules-v15). Written before any unit is recoded; the recode is in [v1.5-recode-plan.md](v1.5-recode-plan.md) |

### v1.5 gap dispositions

One line per gap in [full-pass.md](full-pass.md#gaps-for-codebook-v15). "Declined" means no new code; the reason is given.

| Gap | Dimension | v1.5 answer |
| --- | --- | --- |
| 1 | A5 supersedes | [Definition](#a5-supersedes-definition-v15): a recorded, in-force, identified earlier decision; spec departures (Deviation rows) count, unsourced numbers, first-pass bug fixes, rebuilds and work-package moves don't |
| 2 | A1 | New origin `researcher` (the R1 vocabulary's) |
| 3 | A1, A4 | R-s: first-named role is origin; authority by order (agent + owner `owner`, owner + agent `joint`, R-g kept, two agents `agent`) |
| 4 | A5 duplicate | R-v: one canonical unit (earliest date, then source order, then line); the others cite it, no chains |
| 5 | A3 | R-w: measurement-only rows and bots/harnesses `testing`; debug tooling `process`; developer-facing messages `architecture`. R-x for accepted budget misses |
| 6 | A6; Part B | R-ab: asset-contract terms `rule` if they bind later assets, else `local`; a `multi` unit's level is its widest. The Part B duplicate field: B-f |
| 7 | Part B | B-f (`duplicate` in the schema), B-i (parallel QA and review on light records; defects masked by a CI failure) |
| 8 | A1, A2, A4 | R-u: an owner attribution covering only a later amendment keeps the primary's origin and trigger; authority `joint` |
| 9 | A5 supersedes | Definition, `no` table: branch-scoped waivers, named guard exceptions and enforcement updates following an earlier supersession are `no` |
| 10 | A6 | R-ab: a record-shape or process choice for one milestone is `plan` |
| 11 | A3 | R-y: a ROADMAP row or owner decision adding a milestone is `scope` |
| 12 | A3 | R-z: guard tests follow the why (structure `architecture`, values `testing`, team rule `process`) |
| 13 | A3 | R-x: accepting a measured cost or budget overage is `process` |
| 14 | B3, B4 | B-n: the tool's user stands in for the player; B-f: a review row restating a QA find is its `duplicate` |
| 15 | A2 | R-ad: classifying concrete items under a general spec rule is `build` |
| 16 | A5 duplicate | R-v's same-date order decides which unit of a same-day pair carries the id |
| 17 | A2 | R-ad: a retrospective rule with no failure is `owner-request` if the owner raised it, else the raising moment's trigger. Declined: no `reflection` trigger (it would be rare and overlap `owner-request`) |
| 18 | A5 supersedes | Definition, `no` table: reversing an unwritten practice is `no` |
| 19 | A4 | R-ae: code what the record shows; no owner involvement recorded is `agent` |
| 20 | A4 | R-ae: R-n's confirmation must name the answers or their set; approving a whole deliverable doesn't confirm answers inside it |
| 21 | A3; B3 | Declined as new kinds: accessibility is `design`, security `architecture` (R-aa), because both are qualities of work the existing kinds already classify. Part B severity for both: B-n |
| 22 | B4 | B-j: found in the fix pass after QA and review is escaped `code-review` |
| 23 | A6 | R-ac: a check guarding future values across the code is `rule`; a pinned single-value test is `local` |
| 24 | B1 | B-g: an automated check reported it, `unit-test`; inspection, `engineer-self` |
| 25 | B5 | B-q: effect removed this milestone, cause deferred, is `same-milestone` |
| 26 | A3 | R-aa: player-facing recovery flows are `product` |
| 27 | Part B | B-f: the canonical row of a README/`qa-report.md` pair is the earliest-found, then the README ledger's. Extraction is not changed (the extractor stays mechanical; duplicates are coded, as for owner units) |
| 28 | A1 | New origin `consultant` |
| 29 | A3 | Declined as a new kind: performance work is coded by what it changes (R-x); B2 keeps `perf` for defects |
| 30 | A6 | R-ac: a single-file or single-entry exemption from a guard is `local` |
| 31 | B1, B3, B4 | B-k (owner preview of uncommitted work: found by `owner`, escaped the last completed stage); B-m (a visual failure the owner blocks on is still `cosmetic`); B-h (the Architect's image review before a preview is `art-review`) |
| 32 | B1 | New finder `asset-agent`; integration finds go to whoever reported them (B-h) |
| 33 | B4 | B-k: integration and pre-preview stages map to the last B4 stage completed |
| 34 | A3 | R-y (deleting code `architecture`, cutting work `scope`); R-x (budget or performance overage `process`) |
| 35 | B3 | B-m: visible motion and pose glitches are `cosmetic` unless they hide or misstate gameplay state or stop play |
| 36 | Part B | B-r: `defect` flag; `no` sets B1–B5 to `n/a` |
| 37 | B4; B3; A4 | B-l (a new same-stage test: `none`), B-o (deterministic CI failure `blocker`, timing-dependent `minor`), R-ae (bulk preview approvals) |
| 38 | B1 | New finder `architect` (outside an image review) |
| 39 | A1, A2 | R-t: a row naming its CI run is origin `ci`, trigger `incident`, whatever Raised by says |

### What v1.5 changes for already-coded units

A rule that only settles a case the v1.4 data already coded one way changes no code. These change meaning, or make an existing code wrong, for units already coded on v1.4:

| Dimension | Units affected | Why | In the recode? |
| --- | --- | --- | --- |
| A5 `supersedes` | every decision unit (1,315) | New definition: conditions 1–3 and the `no` table change which units are `yes` | **Yes** (M13 decision 18 (i)) |
| A1 origin | the 9 `abstain` units | `researcher` (5) and `consultant` (4) now exist | **Yes** (18 (ii)) |
| A3 kind, B1, B2 | the 10 other `abstain` codes | R-w, B-h, B-p give them a home | **Yes** (18 (iii)) |
| A1 origin, elsewhere | none found | No non-abstained unit is attributed to the research lane or a consultant (checked on `attributionRaw`); R-s and R-t follow the adjudicated majority | No |
| A5 `duplicate` pointer (owner units) | all 209 owner-level units (93 change) | R-v may change which id a unit cites; a re-pointing, not a new judgement of sameness | **Yes, mechanically** (RD20): `research/tools/repoint-duplicates.mjs`, logged, no coder |
| Part B `duplicate` | all 209 rows | The Part B task schema omitted it, so coder 1 never coded it and the closeout assembly wrote `no` for every adjudicated row, even the 18 where coder 2 named a duplicate anyway (M9.97 1, M9.975 5, M9.98 12). At least 14 same-text pairs (M9.98's 12, M9.975's 2) are wrong | **Yes** (RD20: RD1–RD3) |
| Part B `defect` flag | 2 rows (`m9.985:r2#3`, `m9.99:r2#15`) | Resolved as not a defect; their B1–B5 codes become `n/a` | **Yes**, all 209 rows (RD20: RD1–RD3; `n/a` derived at assembly) |
| B1 found_by | 3 asset-agent rows (`m9.982:r2#2`, `#4`, `#5`, coded `engineer-self`); up to 4 engineer self-check rows found by a new test (`m9.99:r2#6`, `m9.99:r2#7`, `m9.985:r2#5`, `#6`) | New `asset-agent` code; B-g | **Yes** (RD20: RB1) |
| B4 escaped | `m9.98:r2#25` (owner preview coded `ci`) | B-k | **Yes** (RD20: RB1) |
| A2–A4, A6 | units matching R-s to R-ae that the adjudicator coded the other way | The rules follow the adjudicated majority, so most codes stand; minority codes become inconsistent, not invalid (each was a defensible reading of v1.4) | **No** (RD20): reported as v1.4-coded; a full recode would cost 1,315 × 2 codings for small shifts |
