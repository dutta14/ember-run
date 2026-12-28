# M9.7: Flake sweep

**Status:** ✅ shipped · **Branch / merge:** `game/m9.7` · PR pending · **Record:** light (tests, CI and docs only; adds: none)

## Scope

Find every E2E assertion that reads timing-dependent state in two steps, before a hazard can change it (`isVisible()` then assert; sampling a count mid-burst; reading after a wall-clock wait), and rewrite each as one page snapshot or a poll on a settled state, as in M9's R2 rows 15–16 and M9.5's row 2. Add the rule and the fixed examples to CONTRIBUTING.md, with a guard test that enforces it.

**Exit test:** "Every match is fixed or justified. The full E2E suite runs 5 times in CI with 0 flaky. CONTRIBUTING.md has the rule" → **met** (58 matches: 29 fixed, 29 justified; CI run 52196165174 ran the full suite 5 times, 905 tests, 0 flaky, 0 failed; the rule and its guard are in CONTRIBUTING "Tests")

## Kickoff checks

| # | Conflict or question (R8) | Resolution |
| --- | --- | --- |
| 1 | The exit test needs CI runs during the milestone, but the owner's rule is to push only when told | Owner: pushes to `game/m9.7` and its CI are allowed for this milestone; merging still asks ([decision 2](decisions.md)) |
| 2 | "Runs 5 times in CI": `ci.yml`'s concurrency group cancels overlapping runs on one ref | Owner: a `repeat` input on the manual trigger, one run with `repeat=5` ([decision 3](decisions.md)) |
| 3 | A flake that isn't the two-step pattern (a timeout on software WebGL) during the 5 runs | Owner: fix every flake seen; log any that needs a bigger change ([decision 4](decisions.md)) |
| 4 | The rule lives only in prose; nothing stops new specs repeating the pattern | Owner: add a guard test ([decision 5](decisions.md)) |
| 5 | Polish item P9's roadmap row was committed on its own branch | Owner: it rides on this pull request ([decision 6](decisions.md)) |

- **Polish items that fit here:** none. P9 fits the next milestone that edits `src/ui/Overlays.tsx`; this one doesn't.
- **Research requests:** R1, R2, R3, R5 and R8 apply unchanged, through the light template. R4, R6 and R7 aren't due.
- **Research prerequisites:** ready. Codebook v1.3 (A6 level), the Part B defect dimensions, and both coders on fixed models (RD14).

## Plan

1. Audit every spec and `e2e/helpers.ts` for two-step reads of changing state: a read, then an assertion or action that assumes nothing changed in between (`isVisible()`/`count()`/`getAttribute()` then act; two `page.evaluate` reads combined; a sample taken mid-burst; a wall-clock wait before a read). Each match is fixed (one page snapshot, or `expect.poll`/`until` on a settled state) or justified in the audit table below.
2. The guard test for the pattern's mechanical forms.
3. CONTRIBUTING.md: the rule with the fixed examples; tech.md §5.9 points to it.
4. `ci.yml`: the `repeat` input.
5. QA, code review, fix; then CI with `repeat=5`, fixing every flake seen.
6. Research closeout.

## Evidence

### Audit: two-step reads of timing-dependent state

All 22 `e2e/*.spec.ts` files and `e2e/helpers.ts` were read test by test. Lines are on the fixed suite. **58 matches: 29 fixed, 29 justified.** Rows 37b, 47b and 48–56 and the corrections to rows 8, 17, 28, 37 and 47 came from the QA and code review of the first pass. The guard (`src/e2e.guard.test.ts`, first `0a0315f`, reworked `dbf0b27`) catches the mechanical forms. The first version flagged rows 7 and 15 and the two `setTimeout` lines in row 23 on the pre-fix suite (`b673e3b`). The reworked guard's first run on the fixed suite also flagged the stored `boundingBox`/`getAttribute` reads in m36 (rows 48–50, 52), which the first version missed.

| # | Spec:line | Test | Read pattern | Verdict | Why |
| --- | --- | --- | --- | --- | --- |
| 1 | helpers.ts:391 | `timeline` / `frameTimeline` (m3, m15) | Sim and frame histories read in two evaluates while the run plays on | fixed `75e9fbb` | Replaced by `recordings(page)`, which returns both histories in one snapshot |
| 2 | m3-feel:193 | Story `beforeAll`, "the backburn is still ahead" | `cues.firebreak` read after a fast-forward that plays on: one CI frame (~3 s of sim) can land the backburn | fixed `3820220` | `fastForwardUntil(..., { pause: true })`, read, then Escape to resume |
| 3 | m3-feel:214 | Story `beforeAll` record snapshot (feeds the Firebreak label tests) | 8 separate reads (sim/frame/label histories, announcements, toasts, remounts, cues, saved) while the fox runs on and can bank a second refuge | fixed `3820220` | One `page.evaluate` returns all 8 |
| 4 | m3-feel:406 | Pause fades the game buses | Polled `busSfx`, then read `busAmb` separately, on both fade-out and fade-in | fixed `3820220` | Both buses polled in one snapshot (max for fade-out, min for fade-in) |
| 5 | m15-camera:146 | Camera pulls back when the fire is near | Sim history, frame history and `__fireOut` read in 3 evaluates while the run plays on | fixed `c2e70de` | One evaluate. Frames read later had no sim rows, so `held` passed on an empty window |
| 6 | m15-camera:196 | Refuge inset appears and hides | Sim and frame histories read in two evaluates | fixed `c2e70de` | `recordings(page)` |
| 7 | m36-title:165 | Space starts a run but is never advertised | `expect(await innerText())` one-shot (guard form) | fixed `9922311` | `await expect(...).not.toContainText(/space/i, { useInnerText: true })` |
| 8 | m36-title:423 | Flyouts inside the viewport (×4 viewports ×2 flyouts) | Box polled; then the fit read once after `fonts.ready`. A Manrope swap between them re-lays the panel. The first fix could still pass on a sample taken mid-`flyout-in` (scale 0.98) | fixed `9922311`, `9ccc661` | `fonts.ready` awaited before the poll (a slow font load no longer eats it). Each sample waits for every finite document animation to finish, then returns placement and fit in one evaluate. Overflow still fails (poll times out) |
| 9 | hotfix-fire:119,128 | Backburn-starved fire relights | Watch record read, then the live `fireGap` read separately while playing on | fixed `12ed016` | `pause: true` on the final fast-forward; `readWatch` returns the watch and the gap in one snapshot |
| 10 | hotfix-fire:149 | Close-call refuge banks by the safety valve | Live `burning` read while playing on | fixed `12ed016` | `pause: true` on the final fast-forward |
| 11 | m1-core:304 | A tap makes the fox jump (touch) | `grounded` polled, then `jumps` read; waited `jumps > 0`, then read `jumps` again | fixed `c50ae99` | `j0` comes from the grounded snapshot. The wait returns the count that passed `> j0` and asserts `j0 + 1` |
| 12 | m4-refuges:25 | Rock clearing shows its pill | HUD pill checked after a fast-forward that plays on; the fox can pass the rock | fixed `f6fd079` | `pause: true`, assert, Escape to resume |
| 13 | m4-weather:98 | Wind row visible at 430 px | `until(shift !== null)` then a live `toBeVisible`; the whole shift can pass in a few CI frames | fixed `f6fd079` | `fastForwardUntil(shift !== null, { pause: true })`, then assert while frozen |
| 14 | m45-fidelity:357 | Banked stream marker reads "Safe N" | Outcome polled, then `count` read separately | fixed `1c3d46f` | One `untilArg` snapshot returns `{ state, count }`. The count is frozen once banked; this is belt and braces |
| 15 | m49-embers:346 | How to play lists "E drop ember" | `expect(await panel.innerText())` one-shot (guard form; the copy is static) | fixed `60427f2` | Retrying `not.toContainText(..., { useInnerText: true })` |
| 16 | m8-assets:96 | (a, b, c, e) places two visible instances at High | Placed facts and `diag3().tier` read in two diagnostics calls | fixed `f18283a` | `placedWithTier`: one diagnostics snapshot |
| 17 | m8-assets:143, 150 | (f) probed colour changes near the fire | Wait ended on "over or moved", then `world.over` read separately; the run can end after the colour moved | fixed `f18283a`, `5eb5073` | The wait returns `'over'`/`'moved'` from its own snapshot; asserts `'moved'`. `f18283a` dropped the "survived the hold" proof, so `5eb5073` records `__overDuringHold` on every held step and, after the release, checks it and `world.over` in one evaluate |
| 18 | m8-assets:158 | (g) Quality → Low swaps every instance | Placed facts and tier read in two calls | fixed `f18283a` | `placedWithTier` |
| 19 | m9-registry:98 | (a, b) every visual draws a procedural handle | `untilDrawn('rabbit')` then a second `drawn` read; rabbits run in and out of view | fixed `01f4428` | `untilDrawn` returns the `drawn` record from the snapshot that saw the rabbits drawn |
| 20 | m9-registry:133 | (33, c) fox and rabbits draw the authored fixture | Same as row 19; `rabbit.instances > 0` asserted on the second read | fixed `01f4428` | Same as row 19 |
| 21 | helpers.ts:130 | `closeTitleSheet` | `isVisible()` then act | justified | The flyout's open state is set on mount, before `open` returns, and only input changes it. Comment added in `75e9fbb` |
| 22 | m45-fidelity:67 | Local `startRun` | `howto.isVisible()` then act | justified | Same as row 21 (comment added in `1c3d46f`) |
| 23 | m3-feel:140 | `announcerSettled` | `setTimeout` in an evaluate | justified | A quiet-period detector, not a sleep: each live-region mutation restarts it. `// settled:` comments added in `3820220` |
| 24 | m3-feel:37 | `recordLabel` | Label state read per frame | justified | One rAF read per frame into an in-page history |
| 25 | m3-feel:365 | Sparks callout shown and announced once | Toasts, announcements and cue read in separate awaits after the run | justified | Append-only histories and a monotonic cue. A later read can only add a repeat, which is what the test hunts. Read after `announcerSettled` |
| 26 | m3-feel:388, 395 | Audio lifecycle, one AudioContext | `contexts` read after polling `state` | justified | `contexts` changes only on a gesture or restart, never on its own |
| 27 | m36-title:353 | Tab order through the title / flyouts | `focusedName` read after each key press | justified | Focus moves synchronously in the key's default action; nothing timed moves it |
| 28 | m2-renderer:32, 75, 104 | One canvas per renderer | `canvases()` count read once | justified | `open` waits for the renderer to be ready before returning, so the kind and its canvas are settled; the count can't change without a swap |
| 29 | m2-renderer:16 | `expectPlays` | Fox x read twice | justified | Compares monotonic progress: any later read is further on |
| 30 | m2-renderer:246 | Lost WebGL context auto-pauses and restores | Several reads around context loss | justified | Read while paused (auto-pause, or the 2D offer dialog pauses the game) |
| 31 | m35-visual:111 | Music voices | `musicVoices ≤ 8` read once | justified | A cap that must hold at every instant, so any read is valid |
| 32 | m35-visual:109–122, 262 | Music bus fades; key scenes | Bus reads; scene reads | justified | Buses are polled. Key-scene reads happen inside the `pauseWhen` pause. The 10.5 s time read is monotonic |
| 33 | m37-visual:122, 410 | Probe rows; props | Probe reads | justified | Each probe is one snapshot and rows are a history; the props test is paused |
| 34 | m4-followers:61 | Watch on the step | Watch fields read in separate awaits | justified | Paused on the step; `outcome` is set once |
| 35 | m4-refuges:137 | Burnt ground label | Label record then refuge state | justified | Recorded history; `r` is read after its outcome is set (frozen) |
| 36 | m4-weather:58, 67 | Warning leads the shift; smoke veils | Logs, then reads | justified | Recorded logs; the smoke test polls, then takes one snapshot |
| 37 | m45-fidelity:149 | Fire-lit scene draws no legacy halo | `fireLeadX` read once after `nextFrames(2)` | fixed `fd99fcc` | First-pass justification was wrong: `fireLeadX` is recomputed every frame and is null when nothing burns (`flameFront.ts:210`). Now `until(… fireLeadX != null …)` |
| 37b | m45-fidelity:263, 411 | Row max; wordmark overlap | One-shot reads | justified | `__rows.max` is monotonic; overlap is polled |
| 38 | m49-embers:402–415 | Pickup, drop and touch loop | Separate reads of carried and jumps | justified | In-page per-step records. `noPickup` freezes `carried`. `jumps` changes only with input. The touch loop handles a stale read (`'lost'`) |
| 39 | m49-physics:67 | Run outcomes | Reads after the run | justified | `__death` resolves on the step the run ends; the run is over and state is frozen |
| 40 | m494-calm-scene:126 | Clouds hold still under reduced motion | Two drift reads | justified | Drift is constant under reduced motion. The wrap was already fixed (`11d3c5f`, circular compare). The other reads are paused or single snapshots |
| 41 | m495-trees:36, 74 | Tree forest state | `forest()` makes two reads | justified | Both read the same paused frame |
| 42 | m496-ui:76, 101 | Back button hit; reduced-motion opacity | `textContent`, computed-style reads | justified | Static copy and static styles. The opacity read right after Back deliberately proves instantaneity; a poll would weaken it |
| 43 | m6-lifecycle:72 | Audio nodes over restarts | Sample after burst | justified | Already fixed in `665bfa5`: paused, voices polled to 0, then sampled |
| 44 | m8-assets:166, 203 | (d) skeleton animates; `?asset=nope` | Before and after reads | justified | (d) samples before and after on purpose; `asset=nope` time is monotonic |
| 45 | m9-registry:222, 346–352 | Outcome; Quality → Low | Outcome; `before` tiers | justified | Outcome read paused. `before` asserts only kind and tier, which are fixed until the swap. Quality is polled |
| 46 | journey:113, 117, 121, 138 | Full journey | Fresh-run and Enter-mid-run reads | justified | `__fresh` is recorded in-page on the new run's first step. Line 117 reads `over` a few frames into a fresh run, far from the fire. `before`/`after` are one snapshot each and compare monotonic `steps` |
| 47 | m1-core:166 | Rabbits raise the Following count | `following` read after a `fastForwardUntil` that plays on; the rabbit can drop out before the sim and HUD reads | fixed `46c26bc` | `pause: true`; the sim and HUD are read on the frozen step |
| 47b | m1-core:268, 272, 282, 284 | Heat, objectives | Reads after a fast-forward | justified | `__built` is recorded in-page; heat is read on the finished run (frozen); objectives and the save only ever gain entries |
| 48 | m36-title:112 | Logo fills its box | `boundingBox()` read right after `toBeVisible()`, mid-entrance | fixed `9ccc661` | `settledBox`: waits for the finite document animations, then measures in one evaluate |
| 49 | m36-title:121 | Favicon link | Stored `getAttribute` | justified | Static markup in `index.html`; nothing at runtime changes it. Listed in the guard's `EXEMPT` |
| 50 | m36-title:154 | Wordmark centred | `boundingBox()` after a separate entrance wait | fixed `9ccc661` | `settledBox` |
| 51 | m36-title:348 | Goals flyout clamps inside the viewport | `boundingBox()` read once, mid-`flyout-in` (scale 0.98 could hide a clamp bug) and before the font swap | fixed `9ccc661` | `fonts.ready` first, then `expect.poll(settledBox)` on `{ x, right }` |
| 52 | m36-title:476 | Sheet sits at the top | `boundingBox()` mid-slide | fixed `9ccc661` | `settledBox` |
| 53 | m36-title:182 | Space is never advertised | Negative retrying matcher can pass before the copy renders | fixed `9ccc661` | Positive anchor first: `toContainText('Press Enter to play', { useInnerText: true })` |
| 54 | m49-embers:346 | How to play: nothing about grabbing | Negative retrying matcher | justified | Already anchored by the two positive checks above it; comment added in `1cded7f` |
| 55 | m9-registry:199 | Static swap: pine, log, refuge rock | Three `untilDrawn`, then one separate `drawn` read; scenery scrolls out of view | fixed `faa3584` | Each id is asserted on the snapshot that saw it drawn |
| 56 | m9-registry:372 | Quality → Low swaps authored entries | Tier polled; then `fox.instances === 1` and `pine.instances > 0` read once on a playing run | fixed `faa3584` | Tiers, kinds and drawn copies checked in the same polled snapshot |

Not the pattern, but possible flakes for the orchestrator:

- m3-feel:244, `risingEdges(frames, fb) === 1`: the camera eases near the screen edge, so the Firebreak label could be culled and shown again.
- m36-title:423: the first fix polled during the `flyout-in` transform and could pass on a transient box. Fixed in `9ccc661` (row 8).
- m4-refuges, Burnt ground label timeout (seen Dec 22): the label may be off screen or never drawn. This is a fixture or timing issue.

Hub-file line counts: not applicable. No `src/` change besides the new guard test.

### CI runs

| Run | Code | Result |
| --- | --- | --- |
| [52192675585](https://github.com/dutta14/ember-run/actions/runs/52192675585), `repeat=5` | First pass (`dc96570`), before the review fixes | Success: all 8 shards, 0 flaky. A baseline: the pre-review code was already stable over 5 runs |
| [52196165174](https://github.com/dutta14/ember-run/actions/runs/52196165174), `repeat=5` | After the fix pass (`c65a466`) | **Exit test:** 905 tests (181 × 5), 0 flaky, 0 failed (`failOnFlakyTests` on). Slowest shard 29.9 min, inside the 60 min job limit |

E2E: every changed spec ran in both runs. No E2E spec was added (the milestone rewrites existing ones); the guard is a unit test.

**Architecture guide:** tech.md §5.9 reviewed; it now points to the CONTRIBUTING rule (`a3ed541`). No boundary, ownership or contract changed.

### Guard and CI

- `src/e2e.guard.test.ts` (`0a0315f`, reworked `dbf0b27`) scans whole files (comments and strings blanked, matches mapped back to lines) and fails on:
  - `expect(await <locator>.<one-shot>(…)…)` and `expect.soft(…)`, wrapped over lines, with `?? ''`, `||` or arithmetic after the read. One-shot reads: `isVisible`, `isHidden`, `isEnabled`, `isDisabled`, `isChecked`, `isEditable`, `count`, `textContent`, `innerText`, `innerHTML`, `inputValue`, `getAttribute`, `allTextContents`, `allInnerTexts`, `boundingBox`. A read inside an `evaluate(…)` or `expect.poll(…)` callback is not flagged;
  - `const|let x = await <locator>.<one-shot>(…)` (a read stored for later);
  - `waitForTimeout(`;
  - `setTimeout(` / `setInterval(` (not `test.setTimeout` or `testInfo.setTimeout`).
- Stored reads and timers pass only with `// settled: <reason>` (16+ characters) on that line or the line before, and the reason must start with an entry in the guard's `EXEMPT` list. There are 3 today (m3 ×2, m36 favicon); a stale entry fails the guard.
- Rule and examples: CONTRIBUTING "Tests", with a pointer in tech.md §5.9 (`a3ed541`).
- `ci.yml` (`c01c740`): `workflow_dispatch` takes `repeat` (default `1`), a number validated as 1–99 before use, passed as `--repeat-each`. 5 repeats of the slowest shard (~7.6 min each, ~38 min) fit the 60 min job timeout.

## Defect ledger (R2)

| # | Milestone | Finder | Stage found | Severity | Area | Escaped-to | Fix commit |
| --- | --- | --- | --- | --- | --- | --- | --- |
| 1 | M3 (found in M9.7) | ci | CI (earlier PRs, flaky) | Minor | tests | merged | `3820220` |
| 2 | M3.6 (found in M9.7) | ci | CI (earlier PRs, flaky) | Minor | tests | merged | `9922311`, `9ccc661` |
| 3 | M9.7 | code-review | code review | Minor | tests | engineer | `dbf0b27` |
| 4 | M9.7 | qa | QA | Minor | tests | engineer | `9ccc661` |
| 5 | M3.6 (found in M9.7) | qa | QA | Minor | tests | merged | `9ccc661` |
| 6 | M9 (found in M9.7) | qa | QA | Minor | tests | merged | `faa3584` |
| 7 | M9.7 | qa | QA | Minor | tests | engineer | `dbf0b27` |
| 8 | M9.7 | qa | QA | Minor | tests | engineer | `dbf0b27` |
| 9 | M9.7 | qa | QA | Minor | tests | engineer | `dbf0b27`, `1cded7f` |
| 10 | M4.5 (found in M9.7) | qa | QA | Minor | tests | merged | `fd99fcc` |
| 11 | M1 (found in M9.7) | qa | QA | Minor | tests | merged | `46c26bc` |
| 12 | M9.7 | qa | QA | Minor | docs | engineer | `c65a466` |
| 13 | M9.7 | qa | QA | Minor | tests | engineer | `5eb5073` |
| 14 | M9.7 | qa | QA | Minor | tests | engineer | `9ccc661` |
| 15 | M9.7 | qa | QA | Minor | build-ci | engineer | `2355aa8` |

What each row is (the R2 table has no description column, so earlier ledgers put descriptions in `Escaped-to`; the [research pilot](../../research/pilot.md#a6-owner-unit-and-part-b-pilot-v13) found that, so here `Escaped-to` holds only the last stage passed and the notes are below):

1. `m3-feel` Firebreak label flaked on earlier PRs: the backburn check and the label records were read across awaits on a live run. Fixed by pausing first and reading the records in one snapshot.
2. `m36-title` How to play flyout flaked on earlier PRs: placement and fit read separately while the panel animated in. Fixed by polling both in one snapshot, then (row 4) after the entrance finishes.
3. The guard's one-shot rule flagged correct one-snapshot `evaluate` reads (which it couldn't exempt) and missed `expect(await x.textContent() ?? '')`.
4. M9.7's own flyout poll could pass mid-animation (`scale(0.98)` shrinks the box) and put `document.fonts.ready` inside a 15 s poll.
5. `m36:325` read the Goals panel's box once, mid-animation, before the font swap; missed by the first audit.
6. `m9-registry` read drawn copies once after a tier poll on a live run (two spots); missed by the first audit.
7. The guard missed wrapped `expect(\n await …)`, `expect.soft`, stored reads, `boundingBox` and `setInterval`.
8. The guard flagged `test.info().setTimeout(…)` as a wall-clock wait.
9. A bare `// settled:` silenced the guard with no reason; exemptions are now pinned in the guard.
10. `m45:148` was justified as "`fireLeadX` stays non-null once lit"; it's recomputed each frame and can go null.
11. `m1:165` read the follower count after a fast-forward that plays on; justified wrongly.
12. Audit row 28's justification said "polled"; the read is safe because `open` waits for ready.
13. M9.7's `m8` rewrite proved only that the fox was alive when the colour moved, not that it survived the hold.
14. A negative retrying matcher (`not.toContainText`) could pass before the copy rendered.
15. The new `repeat` CI input reached Playwright unvalidated.

Rows 1–2 failed in CI before this milestone. The other 27 fixed audit rows are latent races the audit found before they failed; they're in the audit table, not counted here. Review stages ran in parallel (QA and code review on the same commit), so neither escaped the other.

## Effort (R3)

| Item | Record |
| --- | --- |
| Dates | Kickoff and ship 2026-12-27 |
| Owner hours | About 20 minutes: the five kickoff answers, and two ROADMAP decisions taken during the milestone (decision 7, the rigor-first direction) |
| Agent sessions | Orchestrator (Architect, research lane); game engineer (two passes); game QA engineer; two code reviews (first pass, fix pass); two research coders |
| Models | Research coders pinned: `claude-opus-5.6` (coder 1) and `gpt-6.1-sol` (research coder). The orchestrator ran in Auto mode and the engineer, QA and review agents on the harness default; their models weren't recorded |
| Review/fix loops | One (QA 10 findings and code review 1, fixed in one pass; the fix pass's own review found nothing) |

## Research closeout

| Item | Record |
| --- | --- |
| Units extracted | 682 `decisions.md` units through M9.7 (+7); 156 owner-level units (2 retired by this milestone's ROADMAP edits, kept so no label loses its unit); 40 R2 rows (M9.7 adds 15) |
| Coded | The A6, owner-unit and Part B pilot: 30 decision units and 25 defects, both coders on pinned models, blind. κ before adjudication: origin 0.96, trigger 0.86, kind 0.83, authority 0.77, **A6 level 0.53**, **multi 0.55**; found by and fixed 1.0, area 0.74, **severity 0.37**, **escaped 0.05**. Each low dimension traced to a gap both coders named; codebook v1.4 adds 13 rules ([pilot report](../../research/pilot.md#a6-owner-unit-and-part-b-pilot-v13), RD16). M9.7's own units are **not coded yet**: the full pass with M9.8 codes every milestone so far on v1.4 |
| Roadmap research work | Done: the A6 and owner-unit pilot (sample stratified by source, first draw disclosed, RD15; E6 pre-registered before coding) and the Part B pilot. New tools: `extract-defects.mjs`, `draw-a6-pilot.mjs`; `agreement.mjs` now scores A6 and Part B. R6 re-pointed to M15.5 with the playtest |
| Paper data status | Papers 1 and 2 refreshed |
| Research request for M9.8's kickoff | R2's light-template table gets a description column, so `Escaped-to` holds only a stage |

## Still weak

- **The guard is a pattern match, not a parser.** It blanks strings and comments (checked against the TypeScript parser on every spec) but can't see a two-step read through a helper function; review still has to.
- **29 reads are justified by judgment** (paused game, finished run, static markup). Each has its reason in the audit table; a later change to those states could make one live again.
- **Three possible flakes with other causes** (engineer's first hand-off): `m3-feel:244` could see the Firebreak label re-shown as the camera eases near the edge; `m4-refuges`' Burnt ground label timed out once (2026-12-22); `m8 (a)` assumes the High tier stays put. None appeared in either 5× run.
- **`75e9fbb` doesn't build on its own** (the next two commits finish its change). Not squashed, because the audit table cites these hashes and merge commits keep them.
- **The light record's first use:** it held up; its R2 table lacks a description column (research request above).
