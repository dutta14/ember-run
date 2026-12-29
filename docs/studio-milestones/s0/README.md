# S0: Studio design

**Status:** 🚧 in progress · **Branch / merge:** `studio/s0` · PR pending · **Record:** full (the studio's whole user-facing surface is designed here, for users who don't read code; [decision 1](decisions.md)) · [Studio roadmap](../../STUDIO_ROADMAP.md)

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
| Pages and states built | 6 pages in `studio/mockups/`: `index.html` (contents), `characters.html` (22 states: `default`, `first-visit`, `app-loading`, `app-failed`, `animal-loading`, `panel-failed`, `search-none`, `fox`, `compare-match`, `compare`, `collapsed`, `summary`, `discard-confirm`, `discarded`, `save-preview`, `save-success`, `conflict`, `unreachable`, `undone`, `nothing-saved`, `leave-note`, `shortcuts`), `cameras.html` (default and `empty-slot`), `rows.html` (every row kind side by side), `tokens.html`, `sizes.html`. That makes 24 states plus 3 reference pages. Each state is reachable by clicking and directly by `?s=<state>` (decision 14). No images, no dependencies, no network, no storage; `scripts/mockup.js` is 162 lines |
| PM §8 coverage | All 57 checklist items are on the contents page with links. Six notes mark items the mockups do not draw, because they need behaviour that S1 builds (decisions 14, 17): T-3, T-11, U-7, U-11, U-12, U-14, the T-12 "ear" results, C-4 scrub and frame step, the U-5 100-step limit, and the Deer panel |
| Data | `data/registry-sample.js`: a look-group snapshot for fox, rabbit, deer and owlet, taken from `listTunables()` at `f4a746a`, with 2D keys excluded. Each entry is grouped by animal, section and part (decision 10), and about 20 per animal have plain labels. The real totals (3,504 entries, 3,455 editable) are shown where the spec shows scale |
| Viewport checks (Playwright) | Every page and state at 1440 × 900 (full check) and at 1280 × 720 (horizontal overflow only): 60 page loads, no overflow of the shell |
| Console errors | None: no console errors and no page errors across all 60 loads |
| Accessible names | Every visible `button`, `a`, `input`, `select` and ARIA widget role (slider, radio, switch, tab, menuitem, dialog and so on) has an accessible name: 3,452 checked, 0 missing. No duplicate IDs |
| Keyboard | Checked by script: ⌘S opens the save preview; ⌘Z goes to `undone`; C goes to `compare`; Esc closes the preview (to `default`), the discard confirmation (to `summary`) and the summary (to `default`); `?` opens the shortcut sheet and Esc closes it; F6 cycles the top bar, left panel, viewport, timeline and right panel; Tab stays inside open dialogs |
| Contrast | Computed from the `tokens.css` `:root` values: every text and UI pair the design spec lists (71 pairs) meets its required ratio (4.5:1 for text, 3:1 for large text and UI). Pairs the spec marks "—" are not used. The table is on `tokens.html`. axe was not run, because it would need a new dependency |
| Game build unchanged | `npm run build` on this branch and on `main` (temporary worktree) give the same 20 files with identical byte sizes, 2,013,699 B in total. Content is identical once the 8-character chunk hashes are normalised; gzip -9 sizes differ by at most 7 B per file, only because the hash strings differ. `dist/` contains nothing from `studio/` |
| Typecheck, knip | `npm run typecheck` passes. `npx knip` is clean (`studio/` is outside knip's project) |

## R2 defect ledger

_Filled at closeout._

## R3 effort

_Filled at closeout._

## Research closeout

_Filled at closeout._
