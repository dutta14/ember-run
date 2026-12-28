# M9.7: Flake sweep

**Status:** in progress · **Branch / merge:** `game/m9.7` · **Record:** light (tests, CI and docs only; adds: none)

## Scope

Find every E2E assertion that reads timing-dependent state in two steps, before a hazard can change it (`isVisible()` then assert; sampling a count mid-burst; reading after a wall-clock wait), and rewrite each as one page snapshot or a poll on a settled state, as in M9's R2 rows 15–16 and M9.5's row 2. Add the rule and the fixed examples to CONTRIBUTING.md, with a guard test that enforces it.

**Exit test:** "Every match is fixed or justified. The full E2E suite runs 5 times in CI with 0 flaky. CONTRIBUTING.md has the rule" → pending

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

All 22 `e2e/*.spec.ts` files and `e2e/helpers.ts` were read test by test. Lines are on the fixed suite. **47 matches: 20 fixed, 27 justified.** The guard (`src/e2e.guard.test.ts`, `0a0315f`) catches the mechanical forms. On the pre-fix suite (`b673e3b`) it flags 4 lines: rows 7 and 15 and two `setTimeout` lines in row 23, which now carry `// settled:` comments.

| # | Spec:line | Test | Read pattern | Verdict | Why |
| --- | --- | --- | --- | --- | --- |
| 1 | helpers.ts:391 | `timeline` / `frameTimeline` (m3, m15) | Sim and frame histories read in two evaluates while the run plays on | fixed `75e9fbb` | Replaced by `recordings(page)`, which returns both histories in one snapshot |
| 2 | m3-feel:193 | Story `beforeAll`, "the backburn is still ahead" | `cues.firebreak` read after a fast-forward that plays on: one CI frame (~3 s of sim) can land the backburn | fixed `3820220` | `fastForwardUntil(..., { pause: true })`, read, then Escape to resume |
| 3 | m3-feel:214 | Story `beforeAll` record snapshot (feeds the Firebreak label tests) | 8 separate reads (sim/frame/label histories, announcements, toasts, remounts, cues, saved) while the fox runs on and can bank a second refuge | fixed `3820220` | One `page.evaluate` returns all 8 |
| 4 | m3-feel:406 | Pause fades the game buses | Polled `busSfx`, then read `busAmb` separately, on both fade-out and fade-in | fixed `3820220` | Both buses polled in one snapshot (max for fade-out, min for fade-in) |
| 5 | m15-camera:146 | Camera pulls back when the fire is near | Sim history, frame history and `__fireOut` read in 3 evaluates while the run plays on | fixed `c2e70de` | One evaluate. Frames read later had no sim rows, so `held` passed on an empty window |
| 6 | m15-camera:196 | Refuge inset appears and hides | Sim and frame histories read in two evaluates | fixed `c2e70de` | `recordings(page)` |
| 7 | m36-title:165 | Space starts a run but is never advertised | `expect(await innerText())` one-shot (guard form) | fixed `9922311` | `await expect(...).not.toContainText(/space/i, { useInnerText: true })` |
| 8 | m36-title:402 | Flyouts inside the viewport (×4 viewports ×2 flyouts) | Box polled; then the fit read once after `fonts.ready`. A Manrope swap between them re-lays the panel | fixed `9922311` | One polled evaluate awaits fonts, then returns placement and fit together. Overflow still fails (poll times out) |
| 9 | hotfix-fire:119,128 | Backburn-starved fire relights | Watch record read, then the live `fireGap` read separately while playing on | fixed `12ed016` | `pause: true` on the final fast-forward; `readWatch` returns the watch and the gap in one snapshot |
| 10 | hotfix-fire:149 | Close-call refuge banks by the safety valve | Live `burning` read while playing on | fixed `12ed016` | `pause: true` on the final fast-forward |
| 11 | m1-core:304 | A tap makes the fox jump (touch) | `grounded` polled, then `jumps` read; waited `jumps > 0`, then read `jumps` again | fixed `c50ae99` | `j0` comes from the grounded snapshot. The wait returns the count that passed `> j0` and asserts `j0 + 1` |
| 12 | m4-refuges:25 | Rock clearing shows its pill | HUD pill checked after a fast-forward that plays on; the fox can pass the rock | fixed `f6fd079` | `pause: true`, assert, Escape to resume |
| 13 | m4-weather:98 | Wind row visible at 430 px | `until(shift !== null)` then a live `toBeVisible`; the whole shift can pass in a few CI frames | fixed `f6fd079` | `fastForwardUntil(shift !== null, { pause: true })`, then assert while frozen |
| 14 | m45-fidelity:357 | Banked stream marker reads "Safe N" | Outcome polled, then `count` read separately | fixed `1c3d46f` | One `untilArg` snapshot returns `{ state, count }`. The count is frozen once banked; this is belt and braces |
| 15 | m49-embers:346 | How to play lists "E drop ember" | `expect(await panel.innerText())` one-shot (guard form; the copy is static) | fixed `60427f2` | Retrying `not.toContainText(..., { useInnerText: true })` |
| 16 | m8-assets:96 | (a, b, c, e) places two visible instances at High | Placed facts and `diag3().tier` read in two diagnostics calls | fixed `f18283a` | `placedWithTier`: one diagnostics snapshot |
| 17 | m8-assets:137 | (f) probed colour changes near the fire | Wait ended on "over or moved", then `world.over` read separately; the run can end after the colour moved | fixed `f18283a` | The wait returns `'over'`/`'moved'` from its own snapshot; asserts `'moved'` |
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
| 28 | m2-renderer:34,77,104 | One canvas per renderer | `canvases()` count read once | justified | Read after the renderer kind has settled (polled); the count can't change without a swap |
| 29 | m2-renderer:16 | `expectPlays` | Fox x read twice | justified | Compares monotonic progress: any later read is further on |
| 30 | m2-renderer:246 | Lost WebGL context auto-pauses and restores | Several reads around context loss | justified | Read while paused (auto-pause, or the 2D offer dialog pauses the game) |
| 31 | m35-visual:111 | Music voices | `musicVoices ≤ 8` read once | justified | A cap that must hold at every instant, so any read is valid |
| 32 | m35-visual:109–122, 262 | Music bus fades; key scenes | Bus reads; scene reads | justified | Buses are polled. Key-scene reads happen inside the `pauseWhen` pause. The 10.5 s time read is monotonic |
| 33 | m37-visual:122, 410 | Probe rows; props | Probe reads | justified | Each probe is one snapshot and rows are a history; the props test is paused |
| 34 | m4-followers | Watch on the step | Watch fields read in separate awaits | justified | Paused on the step; `outcome` is set once |
| 35 | m4-refuges:137 | Burnt ground label | Label record then refuge state | justified | Recorded history; `r` is read after its outcome is set (frozen) |
| 36 | m4-weather:58, 67 | Warning leads the shift; smoke veils | Logs, then reads | justified | Recorded logs; the smoke test polls, then takes one snapshot |
| 37 | m45-fidelity:148, 263, 411 | Fire drawn; row max; wordmark overlap | One-shot reads | justified | `fireLeadX` stays non-null once lit; `__rows.max` is monotonic; overlap is polled |
| 38 | m49-embers:402–415 | Pickup, drop and touch loop | Separate reads of carried and jumps | justified | In-page per-step records. `noPickup` freezes `carried`. `jumps` changes only with input. The touch loop handles a stale read (`'lost'`) |
| 39 | m49-physics | Run outcomes | Reads after the run | justified | The run is over: state is frozen |
| 40 | m494-calm-scene:126 | Clouds hold still under reduced motion | Two drift reads | justified | Drift is constant under reduced motion. The wrap was already fixed (`11d3c5f`, circular compare). The other reads are paused or single snapshots |
| 41 | m495-trees:36, 74 | Tree forest state | `forest()` makes two reads | justified | Both read the same paused frame |
| 42 | m496-ui:76, 101 | Back button hit; reduced-motion opacity | `textContent`, computed-style reads | justified | Static copy and static styles. The opacity read right after Back deliberately proves instantaneity; a poll would weaken it |
| 43 | m6-lifecycle:72 | Audio nodes over restarts | Sample after burst | justified | Already fixed in `665bfa5`: paused, voices polled to 0, then sampled |
| 44 | m8-assets:166, 203 | (d) skeleton animates; `?asset=nope` | Before and after reads | justified | (d) samples before and after on purpose; `asset=nope` time is monotonic |
| 45 | m9-registry:222, 354 | Outcome; Quality → Low | Outcome; `before` tiers | justified | Outcome read paused. `before` asserts only kind and tier, which are fixed until the swap. Quality is polled |
| 46 | journey | Full journey | Reads | justified | Paused reads |
| 47 | m1-core (others) | Run, objectives, HUD | Reads | justified | Monotonic counts or frozen (paused or finished run) |

Not the pattern, but possible flakes for the orchestrator:

- m3-feel:244, `risingEdges(frames, fb) === 1`: the camera eases near the screen edge, so the Firebreak label could be culled and shown again.
- m36-title:402: the measurement runs during the `flyout-in` transform. The poll now covers it.
- m4-refuges, Burnt ground label timeout (seen Dec 22): the label may be off screen or never drawn. This is a fixture or timing issue.

Hub-file line counts: not applicable. No `src/` change besides the new guard test.

### Guard and CI

- `src/e2e.guard.test.ts` (`0a0315f`) fails on:
  - `expect(await <locator>.isVisible()/count()/innerText()/getAttribute(…)…)`;
  - `waitForTimeout(`;
  - `setTimeout(` with no `// settled:` comment on that line or the line before.
- Rule and examples: CONTRIBUTING "Tests", with a pointer in tech.md §5.9 (`a3ed541`).
- `ci.yml` (`c01c740`): `workflow_dispatch` takes `repeat` (default `1`), passed as `--repeat-each`. 5 repeats of the slowest shard (~7.6 min each, ~38 min) fit the 60 min job timeout.

## Defect ledger (R2)

| # | Milestone | Finder | Stage found | Severity | Area | Escaped-to | Fix commit |
| --- | --- | --- | --- | --- | --- | --- | --- |

## Effort (R3)

| Item | Record |
| --- | --- |
| Dates | Kickoff 2026-12-27 |
| Owner hours | |
| Agent sessions | |
| Models | |
| Review/fix loops | |

## Research closeout

Pending.

## Still weak

- Pending.
