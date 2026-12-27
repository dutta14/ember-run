# M9.6: Lighter record for small milestones

**Status:** ✅ shipped · **Branch:** `game/m9.6` · **Record:** `README.md` + `decisions.md` under the rule this milestone replaces ("Small milestones can skip files"): docs and process only, so there is no PM, design or copy surface to specify, no code to architect and nothing for QA to test ([decision 3](decisions.md)).

## Scope

A second, lighter record for milestones that change nothing a player sees, so measurement, chore and conditional milestones stop producing five documents each. The **light record** is `README.md` + `decisions.md` from [docs/templates/light-record.md](../../templates/light-record.md). The Architect picks full or light at kickoff, the owner can override, and a light milestone that grows player-visible switches to full. It comes with a **light pipeline**: no PM, Designer or Copywriter, and QA only when `src/` or `e2e/` changes. Rules are in [AGENTS.md](../../../AGENTS.md#which-record-a-milestone-uses) and [docs/README.md](../../README.md#which-record). The research lane's codebook learns the new shape (v1.1).

Out of scope: changing the full record, and retrofitting earlier milestones (their records are frozen).

**Exit test:** "AGENTS.md and docs/README.md describe both templates and when each applies. M9.7 is the first milestone recorded with the light template" → **first half met**: both files describe both records, when each applies, who picks, the light pipeline and the E2E exemption. **Second half:** M9.7's record will be the first light one (decision 3); that is checked at M9.7's close.

## Kickoff checks

| # | Conflict (R8) | Resolution |
| --- | --- | --- |
| 1 | The roadmap row puts decisions in the README, but the research extractor reads only `milestones/*/decisions.md` and the delivery lanes can't edit `research/` | Owner: keep `decisions.md` separate ([decision 1](decisions.md)) |
| 2 | "Every milestone writes E2E specs, without exception" vs docs, measurement and playtest milestones with nothing to test in a browser | Owner: light milestones with no `src/` change are exempt ([decision 2](decisions.md)) |
| 3 | The exit test names M9.7 as the first light milestone; which record does M9.6 use? | Owner: README + `decisions.md` under the old skip rule ([decision 3](decisions.md)) |
| 4 | The existing "Small milestones can skip files" rule would sit beside the light record | Owner: replace it ([decision 4](decisions.md)) |

- **Polish items that fit here:** none (P1–P8 are all render, audio or UI).
- **Research requests:** R1, R2, R3, R5 and R8 apply unchanged; the light template carries each of them (decisions table, Defect ledger, Effort, R5 table, Kickoff checks). The codebook's context rule is updated by the research lane (decision 9).

## Plan (as built)

1. `docs/templates/light-record.md`: the README and `decisions.md` skeletons, with R1, R2, R3, R5 and R8 in the same columns as M9 and M9.5.
2. docs/README.md: "Which record" (full vs light, who picks, switching, `decisions.md` always separate), the light clauses in the definition of done, the tests section and the code-architecture rule, the E2E exemption, and `templates/` in the index. The ad-hoc skip rule is removed.
3. AGENTS.md: "Which record a milestone uses", with the light pipeline; light equivalents where the engineer, QA and research-lane rules name full-record files.
4. Research lane (`docs/research/` only, separate commits): codebook v1.1, and where R2, R3, R8 and the Research requests table live in a light record.
5. Code review, then fixes. Then this README, the ROADMAP tick and the log rows.
6. Research closeout (decisions 11–12, added after the owner asked for the two workstreams to go hand in hand): the research catch-up commits joined this pull request, and the closeout became part of every milestone's definition of done.

## Evidence

| Check | Result |
| --- | --- |
| Both records described in AGENTS.md and docs/README.md, with when each applies | ✅ AGENTS.md "Which record a milestone uses"; docs/README.md "Which record" |
| No rule still requires a file a light record lacks | ✅ After review: tests section (PM spec E2E plan, `qa-report.md`), code-architecture rule, engineer and QA role steps, research Requests table, R2 and R8 locations all have a light clause |
| Research extractor reads M9.6's `decisions.md` | ✅ Code review dry-ran `parseDecisions`/`extractAll` in memory: 10 table units, no cell mismatches, Raised by/Kind/Supersedes kept, m9.6 sorts after m9.5. The template's decisions skeleton parses too, and its R5 table is skipped (no Decision column) |
| Links and anchors in changed files | ✅ `#which-record`, `#which-record-a-milestone-uses`, `#r1-decision-provenance-schema`, `#how-each-milestone-is-documented` resolve |
| Unit tests, typecheck, knip, build | Not affected: no file under `src/`, `e2e/`, `scripts/` or config changed. CI runs them on the PR |

**E2E:** exempt, no `src/` change ([decision 2](decisions.md)).

## Defect ledger (R2)

| # | Milestone | Finder | Stage found | Severity | Area | Escaped-to | Fix commit |
| --- | --- | --- | --- | --- | --- | --- | --- |
| 1 | M9.6 | code-review | code review | Medium | docs | review | `24a06dc` (tests section still required a PM-spec E2E plan and `qa-report.md`) |
| 2 | M9.6 | code-review | code review | Medium | docs | review | `24a06dc` (code-architecture rule required `architecture.md`) |
| 3 | M9.6 | code-review | code review | Medium | docs | review | `6583005` (research docs placed R2 and the Research requests table in full-record files only) |
| 4 | M9.6 | code-review | code review | Medium | docs | review | this commit (`decisions.md` linked a README that didn't exist yet) |
| 5 | M9.6 | code-review | code review | Medium | docs | review | `24a06dc` (template R5 header matched neither M9 nor M9.5) |
| 6 | M9.6 | code-review | code review | Medium | docs | review | `24a06dc` ("from M9.6" contradicted decision 3) |

## Effort (R3)

| Item | Record |
| --- | --- |
| Dates | Kickoff and ship 2026-12-27 |
| Owner hours | About 10 minutes (kickoff answers) |
| Agent sessions | One orchestrated session (Architect and research lane) plus one code-review agent |
| Models | GitHub Copilot CLI in Auto mode; the model per turn isn't recorded |
| Review/fix loops | One |

## Research closeout

| Item | Record |
| --- | --- |
| Units extracted | 675 `decisions.md` units through M9.6 (pilot sample frozen, RD12); 154 owner-level units (RD13); M9.6's 6 R2 rows (all code review) |
| Coded | The 30-unit pilot (v1.1), both coders: κ before adjudication 0.45–1.0 by dimension, reported with PABAK in [pilot.md](../../research/pilot.md); rules R-a–R-j became codebook v1.2. M9.6's own units are **not coded yet**: they go into the full pass, which needs the A6 pilot first (both ride with M9.7–M9.8, RD14). The 6 R2 rows are **deferred** to the Part B pilot with M9.7, because the Part B codebook hasn't been piloted yet |
| Roadmap research work | Codebook v1.1 (light records), v1.2 (pilot rules), v1.3 (owner-level pool, A6 level); R6 re-pointed to M9.9 and R4 to M9.95; RD12–RD14 |
| Paper data status | Papers 1–4 refreshed |

## Still weak

- The light record is untested on real work until M9.7 uses it; expect a v1.1 of the template after M9.7–M9.9.
- The research extractor tells the two records apart only by folder contents (no `pm-spec.md`), not by a recorded field.
