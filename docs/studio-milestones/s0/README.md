# S0: Studio design

**Status:** ✅ shipped · **Branch / merge:** `studio/s0` · PR pending · **Record:** full (the studio's whole user-facing surface is designed here, for users who don't read code; [decision 1](decisions.md)) · [Studio roadmap](../../STUDIO_ROADMAP.md)

## Scope

Design the Character Studio before any studio code: (1) the shell, (2) the workspace pattern S2–S5 reuse, (3) S1's character workspace in detail, (4) save and undo, (5) visual language, (6) copy. Delivered as a design spec plus clickable static mockups in `studio/mockups/`, served on localhost. **3D only:** no 2D viewport, toggle or 2D panel. **Desktop only**, a **quiet dark tool look**, for the owner and future artists and collaborators. **Out:** any studio app code, `src/studio-api/`, the four checks (all S1), and any change under `src/`.

**Exit test:** The owner clicks through the mockups on localhost (`npm run studio:mockups`) covering the shell, S1's workspace in every panel state, and the save, undo and error flows, and approves them. The design spec names the workspace pattern S2–S5 follow. The mockups import nothing from `src/` and the player bundles are unchanged. S1's row cites the spec, and S1's exit test includes "matches the approved S0 mockups".

## Kickoff checks

| # | Conflict or question (R8) | Resolution |
| --- | --- | --- |
| 1 | The S0 row asks for the full record (PM, designer, copywriter); the studio roadmap's **Records** bullet gives every row a light record built with the game engineer and game QA | Full record for S0: it is a design milestone whose whole output is UI for people who don't read code. The Records bullet now names S0 as the exception; S1's kickoff picks its own record. [Decision 1](decisions.md) |
| 2 | The mockups need a viewport, but they may hold no game code, and screenshots never go in git | The viewport is a drawn placeholder (inline SVG stage, animal silhouette, the state and light named on it), labelled as a placeholder. [Decision 2](decisions.md) |
| 3 | How the mockups are built and served; `npm run studio` (port 5180) is S1's | Plain HTML, CSS and a little vanilla JS, no framework and no new dependency; `npm run studio:mockups` serves `studio/mockups/` with Vite on port 5181. [Decision 3](decisions.md) |
| 4 | The tuning panel needs believable content: invented keys would hide real problems (long labels, deep prefixes, thousands of entries) | A snapshot of real registry entries (key, label, range, value, provisional flag) for the four S1 animals, copied once into the mockups' data file with the commit it came from; counts shown at real scale (3,455 editable). [Decision 4](decisions.md) |
| 5 | Game QA runs only when `src/` or `e2e/` changes; S0 changes neither, but the row requires WCAG 2.1 AA | The Accessibility Auditor replaces game QA, beside code review; then the engineer's fix pass. [Decision 5](decisions.md) |
| 6 | Stale paths: S1's row says "`config/art/` until M9.97", and D18 says saves edit `src/config/art/`; M9.97 moved these to `src/config/look/` | Both updated in the kickoff commit (D18 gets an "amended" note; its original text stays) |
| 7 | When the owner reviews | Once, on localhost, after the a11y and review fix pass; his feedback gets its own fix pass before the research closeout. Merge waits for his approval (the merge rule's sign-off exception). [Decision 6](decisions.md) |
| 8 | What happens to the mockups after S1 | They stay as S1's reference until S1 ships, which deletes them in its closeout (no dead code); `design-spec.md` and `copy.md` stay as the spec later rows extend. [Decision 7](decisions.md) |

- **Should it stay?** Not applicable: S0 invests in nothing that exists.
- **Polish items that fit here:** none.
- **Research requests:** none open for this milestone.
- **Research prerequisites:** none. Codebook gap 14 (defects in a future internal tool) already covers S0's defects for the closeout.
- **Pushes:** standing push and CI permission for `studio/s0`.

## Plan

1. **PM** (`pm-spec.md`): goal, users (owner, artist, collaborator), stories, numbered acceptance criteria for the shell, pattern, S1 workspace, save and undo, edge cases, out of scope.
2. **Designer** (`design-spec.md`): layout grid, the shell, the workspace pattern, every S1 panel state, save and undo flows, visual language (type, spacing, dark palette, focus, shortcuts), accessibility.
3. **Copywriter** (`copy.md`): every string, keyed, written for an artist.
4. **Engineer:** the mockups in `studio/mockups/` and the `studio:mockups` script, every screen and state clickable ([architecture.md](architecture.md)).
5. One combined **accessibility and code review** pass, then the engineer's fix pass (owner: lighter; decision 5).
6. **Owner review** on localhost, then a fix pass on his feedback.
7. Research closeout, README closeout, PR; merge after the owner approves.

## Evidence

**How to review:** run `npm run studio:mockups`, then open http://localhost:5181/. The contents page lists every page and state, grouped as PM §8's checklist.

| Check | Result |
| --- | --- |
| Pages and states built | 6 pages in `studio/mockups/`: `index.html` (contents), `characters.html` (22 states: `default`, `first-visit`, `app-loading`, `app-failed`, `animal-loading`, `panel-failed`, `search-none`, `fox`, `compare-match`, `compare`, `collapsed`, `summary`, `discard-confirm`, `discarded`, `save-preview`, `save-success`, `conflict`, `unreachable`, `undone`, `nothing-saved`, `leave-note`, `shortcuts`), `cameras.html` (default and `empty-slot`), `rows.html` (every row kind side by side), `tokens.html`, `sizes.html`. That makes 24 states plus 3 reference pages. Two narrow-only states, `tuning-open` and `drawers-closed` (both pages), reuse the default blocks and show which drawer is open below 1024 px wide (review #2). Each state is reachable by clicking and directly by `?s=<state>` (decision 14). No images, no dependencies, no network, no storage; `scripts/mockup.js` is 174 lines |
| PM §8 coverage | All 57 checklist items are on the contents page with links. Six notes mark items the mockups do not draw, because they need behaviour that S1 builds (decisions 14, 17): T-3, T-11, U-7, U-11, U-12, U-14, the T-12 "ear" results, C-4 scrub and frame step, the U-5 100-step limit, and the Deer panel |
| Data | `data/registry-sample.js`: a look-group snapshot for fox, rabbit, deer and owlet, taken from `listTunables()` at `f4a746a`, with 2D keys excluded. Each entry is grouped by animal, section and part (decision 10), and about 20 per animal have plain labels. The real totals (3,504 entries, 3,455 editable) are shown where the spec shows scale |
| Viewport checks (Playwright) | Every page and state (32) at 1440 × 900 (full check), 1280 × 720 (horizontal overflow) and 720 × 450 (200% zoom): no overflow of the shell. At 720 × 450 the shell scrolls, only one drawer is open, its strip button is reachable, and with the drawers closed the viewport and every timeline control is reachable and not covered. `sizes.html` scrolls sideways at 720 × 450 because it frames screens at fixed sizes. After the review fix pass, screenshots at 1440 × 900 match the approved commit pixel for pixel except the animal-loading info chip (review #7) |
| Console errors | None: no console errors and no page errors across all 96 loads |
| Accessible names | Every visible `button`, `a`, `input`, `select` and ARIA widget role (slider, radio, switch, tab, menuitem, dialog and so on) has an accessible name: 3,510 checked at 1440 × 900, 0 missing. No duplicate IDs; every visible `aria-controls`, `aria-labelledby` and `aria-describedby` target exists; the `h1` is the first heading outside dialogs |
| Keyboard | Checked by script: ⌘S opens the save preview; ⌘Z goes to `undone`; C goes to `compare`; Esc closes the preview (to `default`), the discard confirmation (to `summary`) and the summary (to `default`); `?` opens the shortcut sheet and Esc closes it; F6 cycles the top bar, left panel, viewport, timeline and right panel; Tab stays inside open dialogs |
| Contrast | Computed from the `tokens.css` `:root` values: every text and UI pair the design spec lists (71 pairs) meets its required ratio (4.5:1 for text, 3:1 for large text and UI). Pairs the spec marks "—" are not used. The animal-loading info chip is now drawn at full opacity in the standard chip colours (review #7). The table is on `tokens.html`. axe was not run, because it would need a new dependency |
| Game build unchanged | `npm run build` on this branch and on `main` (temporary worktree) give the same 20 files with identical byte sizes, 2,013,699 B in total. Content is identical once the 8-character chunk hashes are normalised; gzip -9 sizes differ by at most 7 B per file, only because the hash strings differ. `dist/` contains nothing from `studio/` |
| Typecheck, knip | `npm run typecheck` passes. `npx knip` is clean (`studio/` is outside knip's project) |

## R2 defect ledger

| # | Milestone | Finder | Stage found | Severity | Area | Escaped-to | Description | Fix commit |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 1 | S0 | Accessibility + code review | Review | Major | Shell reflow | None | Below 600 px tall (720 × 450 = 200% zoom) the shell was clipped and did not scroll, so the 3D view, timeline and transport controls could not be reached | S0 review fix pass (the commit that adds this table) |
| 2 | S0 | Accessibility + code review | Review | Major | Narrow drawers | None | Below 1024 px wide both side panels were open as drawers at once and covered the viewport | S0 review fix pass (the commit that adds this table) |
| 3 | S0 | Accessibility + code review | Review | Major | Focus (mockup.js) | None | F6 moved focus out of open modals and the shortcut sheet | Not fixed: S1 (focus handling is S1's code) |
| 4 | S0 | Accessibility + code review | Review | Major | Focus (mockup.js) | None | Closing a dialog (Esc, Keep editing, Close) did not return focus to the control that opened it | Not fixed: S1 (focus handling is S1's code) |
| 5 | S0 | Accessibility + code review | Review | Minor | Focus (mockup.js) | None | F6 and the Tab trap could land on `tabindex="-1"` radios instead of the checked one | Not fixed: S1 (focus handling is S1's code) |
| 6 | S0 | Accessibility + code review | Review | Minor | Focus (mockup.js) | None | Dismissing the narrow note or a message dropped focus to the page body | Not fixed: S1 (focus handling is S1's code) |
| 7 | S0 | Accessibility + code review | Review | Minor | Contrast | None | The animal-loading pane faded its info chip to 40% opacity, below 4.5:1 | S0 review fix pass (the commit that adds this table) |
| 8 | S0 | Accessibility + code review | Review | Minor | Headings | None | The visually hidden `h1` came after the panels' `h2`s | S0 review fix pass (the commit that adds this table) |
| 9 | S0 | Accessibility + code review | Review | Minor | Tab order | None | In value rows the reset and info buttons came before the slider and number field in tab order | S0 review fix pass (the commit that adds this table) |
| 10 | S0 | Accessibility + code review | Review | Minor | Labels | None | The Cameras left panel was labelled "Animals and states" | S0 review fix pass (the commit that adds this table) |
| 11 | S0 | Accessibility + code review | Review | Minor | Overlap | None | The room hint chip overlapped the compare panes at 1280 × 720 | S0 review fix pass (the commit that adds this table) |
| 12 | S0 | Accessibility + code review | Review | Minor | Reflow | None | The timeline kind label overflowed at 1280 × 720 | S0 review fix pass (the commit that adds this table) |
| 13 | S0 | Accessibility + code review | Review | Minor | Code (mockup.js) | None | The `?f=` focus target was put into a selector unescaped | Not fixed: mockup-only |
| 14 | S0 | Accessibility + code review | Review | Minor | ARIA | None | Save-state buttons had `aria-controls` pointing at summary IDs not in the page | S0 review fix pass (the commit that adds this table) |
| 15 | S0 | Accessibility + code review | Review | Minor | Code (mock strip) | None | Mock-strip selects showed the first option when the current state was not in their list | Not fixed: mockup-only |
| 16 | S0 | Accessibility + code review | Review | Minor | Sample data | None | 35 `actorArt.LOOK.*` values shared by every animal were tagged Fox only | Not fixed: S1 requirement (shared values under each animal) |

The fix pass covers only what S1 reuses (`studio.css`, `tokens.css`, `copy.js` and the HTML structure and ARIA); `mockup.js` navigation and the sample data are deleted in S1 (owner).

## Effort (R3)

| Item | Record |
| --- | --- |
| Dates | Kickoff and ship 2026-12-28 (kickoff 22:37; fix pass 23:59) |
| Owner hours | About 20 minutes: the folder move (decision 9), two scope cuts ("that's almost like building the real thing?", "this should be lighter"; decisions 14, 5), the approval ("lgtm") and the review-fix cut ("fixing A11y bugs on a throwaway page?", decision 18). He reviewed the mockups on a live preview while they were being built |
| Agent sessions | Orchestrator (Architect, research lane); PM; designer; copywriter; engineer (build, then fix pass); one combined accessibility and code review; 2 coder sessions; 1 adjudicator session |
| Models | Coders pinned (`claude-opus-5.6`, `gpt-6.1-sol`); adjudicator `gemini-4-neon` (RD18). The orchestrator ran in Auto mode and the other agents on the harness default; their models weren't recorded |
| Review/fix loops | One: the combined review (4 Major, 12 Minor), then a fix pass narrowed by the owner to the 9 findings that land in what S1 reuses |

## Still weak

- **Over-scoped at first, by the Architect.** The engineer's first brief asked for simulated behaviour (undo stacks, search, save flows), which S1 builds for real; the owner cut it twice (decisions 14, 5) and again at the fix pass (decision 18). The kickoff's "should it stay?" check asks whether an existing part should exist; it didn't ask how much of a throwaway artefact to build. S1's kickoff should size its work against what it keeps.
- **Behaviour isn't designed by clicking.** Dialog focus, F6, undo granularity and save conflicts are written in the spec but only S1 can show them (decision 17's not-drawn items; review #3–#6). S1's exit test checks them against the spec, not the mockups.
- **The labels are a rule, not done.** About 465 Characters values still carry machine-made labels; copy.md §3 has the rule and 35 worked examples, and S1 writes the rest (decision 11). If that overloads S1, which blocks M9.99, a labelling row goes first.
- **The grouping map doesn't exist yet.** The mockups' animal, section and part tags came from a throwaway script's pattern rules, and 35 shared values were tagged Fox only (review #16). S1 builds the real map behind `src/studio-api/` with a test.

## Research closeout

| Item | Record |
| --- | --- |
| Units extracted | 783 `decisions.md` units (+18, S0's, now read from `docs/studio-milestones/`); 20 new or changed owner-level units (from the M9.97 follow-up docs PR, which had no closeout: D18, D19, 5 log entries, 3 owner rules, 10 roadmap rows); 75 R2 rows (+16) |
| Coded | Batches A22 (38 units) and B06 (16 rows), both pinned coders, blind. Decisions κ origin 0.91, trigger 0.78, kind 0.86, authority 0.76, level 0.71, multi 0.68, supersedes 0.53; defects κ 1.00 except severity 0.13 (coder 2 abstained on 12: no severity scale for an internal tool). 59 disputed codes on 41 units adjudicated blind (RD18, seed 20261239): 32 matched coder 1, 27 coder 2; no `abstain` left |
| Roadmap research work | None for this row |
| Paper data status | Papers 1 and 2: S0 closeout rows |
| Research request for S1's kickoff | None new. Codebook v1.5 stays with M10; S0 adds five gaps (16–20 in the [full-pass report](../../research/full-pass.md)) and repeats 14 for internal-tool severity |
