# S0: decisions

[← S0](README.md) · Every decision made during the milestone (R1). Pinned-test failures, if any, go in the R5 table below.

| # | Decision | Options considered | Why | Raised by | Kind | Supersedes |
| --- | --- | --- | --- | --- | --- | --- |
| 1 | **Full record** (architecture, PM spec, design spec, copy, decisions, an accessibility report in place of `qa-report.md`, README). The studio roadmap's Records bullet now names S0 as the exception to "light record per row" | (a) Light record, as the Records bullet says; (b) full record, as the S0 row says | S0's whole output is a UI for users who don't read code; PM, designer and copywriter are the work, not overhead | architect | process | STUDIO_ROADMAP Records bullet: a light record for every row |
| 2 | **The mockups' viewport is a drawn placeholder:** an inline SVG stage with the animal's silhouette and the current state, light and tier written on it, labelled "Placeholder: the real 3D view arrives in S1" | (a) Live Three.js through game code; (b) a captured screenshot; (c) a drawn placeholder | (a) breaks "no game code" in the row; (b) breaks "no images in git"; the mockups judge layout, states and flows, not the render | architect | design | — |
| 3 | **Plain HTML, CSS and vanilla JS, served by `npm run studio:mockups` (Vite, port 5181)**, no framework and no new dependency | (a) React mockups like S1 will be; (b) plain HTML; (c) a design tool file | The row asks for plain HTML; nothing to build or keep in step with `src/`; 5180 stays S1's | architect | architecture | — |
| 4 | **The tuning panel uses a snapshot of real registry entries** for the four S1 animals, copied once with its source commit noted; totals shown at real scale | (a) Invented sample keys; (b) a real snapshot; (c) live import of the registry | (a) hides real problems (long labels, deep prefixes, scale); (c) would be game code in the mockups | architect | design | — |
| 5 | **The Accessibility Auditor replaces game QA,** beside code review, then the engineer's fix pass | (a) Game QA engineer; (b) Accessibility Auditor; (c) both | No `src/` or `e2e/` change for game QA to test; the row's bar is WCAG 2.1 AA, which the auditor owns | architect | process | — |
| 6 | **One owner review on localhost,** after the audit and review fix pass, with its own fix pass; merge waits for his approval | (a) A mid-point review of the shell and look, then the full set; (b) one review of the full set | Autopilot kickoff: fewer stops; the exit test is his approval in any case, and a fix pass absorbs his feedback | architect | process | — |
| 7 | **The mockups are deleted in S1's closeout;** `design-spec.md` and `copy.md` stay as the spec later rows extend | (a) Keep forever; (b) delete when S1 ships | Once the real studio matches them they are dead code (owner rule, 2026-12-24) | architect | process | — |
| 8 | **Standing push and CI permission for `studio/s0`;** merge after the owner approves the mockups | (a) Ask before each push; (b) standing permission | As for M9.96 and M9.97; the merge rule's sign-off exception covers S0 | architect | process | — |

## R5: pinned-test failures

| # | Test | Why it failed | Fix or re-pin |
| --- | --- | --- | --- |
