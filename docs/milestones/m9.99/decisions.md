# M9.99: decisions

[← M9.99](README.md) · Every decision made during the milestone (R1). Pinned-test failures, if any, go in the R5 table below.

| # | Decision | Options considered | Why | Raised by | Kind | Supersedes |
| --- | --- | --- | --- | --- | --- | --- |
| 1 | **Full record** | (a) Light; (b) full | Every refuge's ending changes on screen | architect | process | — |
| 2 | **Build it through, then show the owner on localhost; merge only with the owner's OK** (owner, 2026-12-31: *"move on to build 9.99"*, after asking to see the previous milestone on localhost). The branch may be pushed for CI | — | The owner's working pattern for M9.985 | owner | process | — |
| 3 | **The exit is render-only; the sim is untouched.** The renderer keeps pooled "leavers" after the sim removes an escaping animal, with its own clock | (a) Render-side leavers; (b) lengthen `ESCAPE_S` and add a sim path | Keeps GOLDEN and every sim pin; the sim already ends the animal's part in play at the bank | architect | technical | — |
| 4 | **Leavers walk to the nearest burnt ground beside the refuge, then away from the trail (−z) over burnt ground, then fade;** never on or in water | (a) Away from the trail; (b) back along the trail behind the fox | Keeps the trail clear for the fox and the line; reads as "out through the burnt ground" | architect | design | D6's swim |
| 5 | **The fox's shake is an overlay applied after its gait pose,** proven visual-only by a frame-by-frame comparison of sim state and input timing with and without it | — | The ROADMAP exit test | architect | technical | — |
| 6 | **P21 (rider spring) is folded in** | — | Its "Fits best with" names M9.99 | architect | scope | — |
| 7 | **Re-pins come after the owner's preview,** in one commit | — | As at M9.985 | architect | process | — |
| 8 | **Kickoff checks:** P21 is the only open polish item that names M9.99; research requests name none; the milestone stays (D17, owner 2026-12-27) | — | Kickoff | architect | process | — |
