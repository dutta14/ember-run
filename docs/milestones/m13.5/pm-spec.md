# M13.5: PM spec

[← M13.5](README.md) · What "the first minute and minutes 2–5 are tuned to the curve" means as testable behaviour: the §3.11 stage-1 and stage-2 rows plus `warnS`, `spots` and `idle60` read "within" on the M13 sweep, or each miss is named and accepted by the owner; only registry values differ from `main`; the owner plays the result and confirms heat deaths are seen coming. Read with [architecture.md](architecture.md) and [decisions.md](decisions.md): decisions 1–19 are binding, and this spec adds 20–26.

**Baseline:** `main` 95f43c2 (the branch point; `game/m13.5` kickoff `cf2c2ea` changes docs only). "Before" means that commit, whose numbers are M13's [frozen report](../m13/report/report.md) at `3b66583` (decision 7). "The candidate" is the commit whose 200-seed sweep is logged last in the README's iteration log. "The approved commit" is the candidate the owner approves at the preview.

**Tags:**

| Tag | Meaning |
| --- | --- |
| `[sweep]` | Checked by the default sweep, `node scripts/m13-sweep.mjs --out scripts/out/m13.5` (seeds 1–200 × six policies), at the commit named; the verdict is the report's |
| `[unit]` | A Vitest test in `src/` |
| `[E2E]` | A Playwright spec, type-checked locally, run and verified only in CI |
| `[review]` | Checked by code review or QA by reading the diff, the docs or command output |
| `[preview]` | The owner's play and report review at WP-3 (decision 9) |

**Symbols used below:**

- **Reference policy:** `autopilot` for every row, except `idle60`, which is judged on `baseline` (the hands-off policy) (decision 3; M13 decision 22).
- **Within:** the verdict word the M13 report prints for the row: bounds inclusive, compared at display precision, no verdict with fewer than 20 entrants (M13 decisions 25, 31). `warnS` is the median over every autopilot run that ends in heat, in any stage, and needs at least 20 heat deaths.
- **Stage 1** is 0–60 s, **stage 2** 60–300 s, **stage 3** 300–600 s (M13 decision 9).
- **Move** rows were outside at M13; **hold** rows were within and must stay within; **miss** rows are expected named misses.
- **Named miss:** a targeted row not within at the candidate, written up in the README by the rule in criterion 35 and accepted or rejected by the owner.
- **Held value:** a registry value this milestone may not change: listed in criterion 38.

---

## 1. Goal

Make the first five minutes play the way §3.11 says they should (a learnable first minute with the fire behind you, then a rhythm where the fire matters and a heat warning gives you time to act) by changing registry values only, so that M14, M15 and the M15.5 playtest build on a fair opening instead of today's 7 spot fires and 0.3 s of warning.

## 2. User stories

1. As a **new player at the M15.5 playtest**, I want the first minute to leave me room to learn (the fire is smoke and glow behind me, a surprise fire ahead at most once), so that my first minute feels fair and I learn the loop instead of dying while I read the screen.
2. As that **new player**, I want the heat warning to show for several seconds before the fire kills me, so that when I die of heat I saw it coming and know what I should have done.
3. As that **new player** who hesitates, I want the fox to survive the first minute even if I barely touch the controls, so that I'm not dead before I've started.
4. As the **owner**, I want every value that changed, old → new, with the row it was meant to move, and one iteration log that shows which value moved which number, so that I can approve exactly the values I played and revert any one of them.
5. As the **owner**, I want to play fresh seeds on :5199 with a short list of what to look for, and read the new report beside M13's, so that my approval rests on play and numbers together.
6. As the **owner**, I want every row that still misses its target named, with the reason values can't reach it and the rule change that would, so that I accept or reject each miss knowingly instead of finding it later.
7. As an **M14 and M15 builder** (trail obstacles, jump feel, first-minute onboarding), I want stage 1 within its targets and its heat quiet, so that the obstacles and the seeded teaching minute I add are measured against a calm baseline, not a fire that already outruns the fox.
8. As an **M17–M20 tuner** (biomes, weather), I want stage 1–2 values settled, stage 3 reported, the rule changes values couldn't reach listed, and variety no worse than M13, so that I tune later stages and world generation from a known starting point.
9. As the **research lane** (Paper 4), I want the M9.95 run-row hashes before and after, each tied to a build, so that every Paper 4 row traces to the build that produced it.

## 3. Acceptance criteria

### 3.A Targeted rows (WP-2, judged at the candidate)

Every row below is judged `[sweep]` on the reference policy at seeds 1–200. A row reads "within" at the candidate, or it is a named miss the owner accepts (criterion 35). "M13" is the frozen report at `3b66583`.

| # | Stage | Row | Target | M13 | Status |
| --- | --- | --- | --- | --- | --- |
| 1 | 1 | `spread` (m/s) | 2.5–5.5 | 7.6 ▲ | move |
| 2 | 1 | `chase` | 0.40–0.80 | 0.94 ▲ | miss (decision 17): reported with its value; must not rise above 0.94 |
| 3 | 1 | `gap` median · p10 (m) | 30–80 · ≥ 15 | 54 · 29 ✓ | hold |
| 4 | 1 | `spots` (per run, median) | ≤ 1 | 7.0 ▲ | move |
| 5 | 1 | `heatMean` | ≤ 0.05 | 0.00 ✓ | hold |
| 6 | 1 | `heatP90` | ≤ 0.15 | 0.00 ✓ | hold |
| 7 | 1 | `heatWarn` | ≤ 0.5 % | 0.0 % ✓ | hold |
| 8 | 1 | `firstAnimal` (s) | ≤ 10 | 1.9 ✓ | hold |
| 9 | 1 | `firstEmber` (s) | ≤ 25 | 8.0 ✓ | hold |
| 10 | 1 | `firstRefuge` (s) | 12–30 | 12.3 ✓ | hold |
| 11 | 1 | `allThree` | ≥ 90 % | 100.0 % ✓ | hold |
| 12 | 1 | `gapMedian` (s) | 5–12 | 5.3 ✓ | hold |
| 13 | 1 | `gapP90` (s) | ≤ 18 | 10.2 ✓ | hold |
| 14 | 1 | `gapMax` (s) | ≤ 25 | 17.3 ✓ | hold |
| 15 | 1 | `perMin` | 4–8 | 10.0 ▲ | move |
| 16 | 1 | `firstRefugeAt` (m) | 120–200 | 160 ✓ | hold |
| 17 | 1 | `spacing` median (m) | 150–260 | 300 ▲ | move |
| 18 | 1 | `alive60` | ≥ 99 % | 100.0 % ✓ | hold |
| 19 | 1 | `idle60` (baseline) | ≥ 90 % | 78.0 % ▼ | move |
| 20 | 2 | `spread` (m/s) | 4.0–7.5 | 9.5 ▲ | move |
| 21 | 2 | `chase` | 0.85–1.00 | 1.02 ▲ | move |
| 22 | 2 | `gap` median · p10 (m) | 20–50 · ≥ 8 | 23 · 12 ✓ | hold |
| 23 | 2 | `heatMean` | 0.08–0.20 | 0.00 ▼ | move |
| 24 | 2 | `heatP90` | 0.30–0.55 | 0.00 ▼ | move |
| 25 | 2 | `heatWarn` | 0.5–3 % | 0.1 % ▼ | move |
| 26 | 2 | `gapMedian` (s) | 5–10 | 4.6 ▼ | move |
| 27 | 2 | `gapP90` (s) | ≤ 15 | 12.5 ✓ | hold |
| 28 | 2 | `gapMax` (s) | ≤ 25 | 19.4 ✓ | hold |
| 29 | 2 | `perMin` | 6–10 | 10.7 ▲ | move |
| 30 | 2 | `spacing` median · p10 · p90 (m) | 220–320 · ≥ 180 · ≤ 380 | 298 · 237 · 366 ✓ | hold |
| 31 | 2 | `alive300` | 75–95 % | 46.0 % ▼ | move |
| 32 | all | `warnS`, median heat death (s) | ≥ 3 | 0.3 ▼ | move |

### 3.B How rows are judged and missed

33. **One yardstick.** Every verdict in the iteration log, the README and the preview comes from the default sweep's report at the named commit, with the report's rules unchanged: `scripts/m13-sweep.mjs`, `src/agents/ember/difficulty/` and its `definitions.ts` have no diff against 95f43c2 unless the owner edits a target at the preview (decision 13), and then only `definitions.ts` and §3.11 change, together, with the parity test passing. Probes on seeds 1–20 may guide work but never appear as evidence (decision 6). `[review]`
34. **WP-1 baseline agrees.** The default sweep at 95f43c2 into `scripts/out/m13.5-baseline` prints the same value and verdict for every row in the frozen M13 `report.md` (only the build line differs), and its `SUMMARY.json` sha1 is recorded. If any number differs, work stops and the difference is a numbered decision before WP-2 starts. `[sweep]` `[review]`
35. **Named-miss write-up.** Each targeted row not within at the candidate gets one README "Named misses" row: stage and row ID, measured vs target, the iterations that tried to move it (log #s), the best value reached and at which #, why values alone can't reach it (which bound or rule stops it, citing the lever), and the rule change that would (from architecture's [out-of-scope list](architecture.md#out-of-scope-rule-changes), or a new one) with the milestone it's handed to. A **hold** row that ends outside is a named miss marked **regressed**. `[review]`
36. **Stage-1 `chase`** is pre-accepted as a named miss (decision 17) and still gets the criterion-35 write-up; its value at the candidate is ≤ 0.94 (no worse than M13). If it reads within, no write-up is needed. `[sweep]` `[review]`
37. **Trade-offs follow the priority rule** (decision 21). When a candidate moves one row into within and pushes another out, the iteration log's "Kept" cell says "kept (trades X)" or "reverted (broke X)", and a kept trade-off is listed for the owner at the preview. `[review]`

### 3.C Guard rails

38. **Only registry values change.** `git diff 95f43c2 -- src/ studio/ content/ assets/ e2e/` at the approved commit shows, outside test files (`*.test.ts`) and E2E specs, changes only in `src/config/rules/*.ts` and their `.meta.ts`, and in `src/biomes/pine/fire.ts` and `src/biomes/pine/gameplay.ts`. Each changed line is a literal value, a `.meta.ts` range, or a `.meta.ts` `tunable` flag; no expression, import, type, function or condition changes. No diff under `src/sim/` (non-test), `src/kernel/`, `src/render/`, `src/ui/`, `src/audio/`, `src/game/`, `src/config/look/`, `src/config/sound/`, `src/config/ui/`, `src/copy.ts`, `studio/`, `content/` or `assets/`. **Held values** don't change: `FOX.HEAT_WARN` (decision 18), `FEEL.HEAT_ON` · `HEAT_OFF`, `FOX.IN_FIRE_HEAT`, `FOX.IN_FIRE_BASE.WILD` · `BACKBURN` (decision 11), `PINE_FIRE.WIND.HEAD`, `PINE_FIRE.EMIT`, `FIRE.ROS_CAP`, `DIRECTOR.WIND_MAX`, `TERRAIN.FIRST_STREAM_X`, `TERRAIN.FIRST_RABBIT_X`. `[review]`
39. **Each changed key is listed.** The README's "Values changed" table (§4.2) has one row per key whose value differs from 95f43c2: key, file, old → new, `.meta.ts` range old → new if widened, the row(s) it was meant to move, and the log # that introduced it. The set of keys in that table equals the set whose `valuePins.test.ts` hash (or `pine.parity.test.ts` value) fails before the re-pin; a pin failing for an unlisted key is a defect. `[review]` `[unit]`
40. **Registry guards pass.** `src/config/ratchet.guard.test.ts`, `src/config/inline.guard.test.ts` and the registry meta guard pass at every logged commit; a value outside its `.meta.ts` range widens the range in the same commit. If `DIRECTOR.WIND_PER_M` changes, its meta becomes `tunable: true` with a range, in the same commit, and that is a numbered decision. `[unit]`
41. **Contact stays lethal.** `src/sim/fox.test.ts` (including the in-flames base heat test at line 74) and `src/sim/fireBehaviour.test.ts` pass unchanged at every logged commit. `[unit]`
42. **Studio shown-means-drawn still holds.** `src/studio-api/shownDrawn.test.ts`, `src/studio-api/registry.test.ts` and `npm run typecheck:studio` pass unchanged; no studio-listed value changes (the studio shows look and actor modules, never `src/config/rules/`). `[unit]` `[review]`
43. **First-minute heat stays quiet while warnings appear later.** Rows 5–7 and 18 are within at the candidate; a candidate that lifts `warnS` by letting radiant heat reach the warning in stage 1 is reverted, not traded (decision 21). `[sweep]`
44. **Variety no worse than M13 beyond tolerance** (decision 20). Autopilot, seeds 1–200: modal share ≤ 60.0 % (M13 55.0 %), distinct share ≥ 5.0 % (7.5 %), entropy ≥ 0.24 (0.29), mean edit distance ≥ 0.71 (0.86). Outside tolerance is a guard-rail failure: the candidate is reverted or the owner accepts it at the preview as a numbered decision. `[sweep]`
45. **Rubber-band relights stay rare** (decision 22). Autopilot median rubber-band ignitions per run ≤ 4 in stage 1 (M13 2.0) and ≤ 10 in stage 2 (M13 5.0). Above either ceiling, the candidate can be final only if the owner, having looked for fire "jumps" at the preview, accepts it as a numbered decision. `[sweep]`
46. **Scenario tests follow the scenario rule** (decision 24). The gameplay rules in `src/sim/refuges.test.ts` hold at their current thresholds at the approved commit: an undefended stream fails when the wildfire reaches it; a backburn lit 8, 15 or 25 m left of it banks with the protected bonus; across seeds 1–12, ≥ 70 % fail without a backburn and ≥ 80 % bank with one. `[unit]`
47. **Persona survival order reported.** The README lists alive at 300 s and 600 s for autopilot, random, cautious, greedy and fast, in order, beside M13's (autopilot 46.0 % > random 44.5 % > cautious 40.5 % > greedy 15.5 % > fast 13.0 % at 300 s). If `fast` or `greedy` overtakes `autopilot` or `cautious` at 300 s, or `random` beats `autopilot` by more than 5 pp, it is flagged for the owner as "the curve now rewards ignoring the rules", not a failure. `[sweep]` `[review]`
48. **Stage 3 reported, not targeted** (decision 4). The README shows every 300–600 s row and `alive600` before and after, with verdicts, and no row there blocks the milestone. It flags for the owner: `alive600` above 60 %, or stage-3 `spread` below stage-2 `spread` (the curve would then ease off after minute 5). `[sweep]` `[review]`
49. **Paper 4 hashes recorded** (decision 15). `node scripts/agents/run.mjs --game ember --policy <autopilot|random> --seeds 1-10` sha1s are recorded at 95f43c2 (expected `0d948298` and `21b26a69`; a mismatch stops WP-1 like criterion 34) and at the approved commit, each with its build SHA, in the README's Evidence and the research closeout. `[review]`
50. **Iteration log complete.** Every logged 200-seed run has one row in both log tables (§4.1), in order, including reverted candidates; the last row is the candidate the owner previews. At most 12 logged iterations after the baseline (decision 26). `[review]`
51. **Deterministic.** At the approved commit, a default sweep with 7 workers, a sweep with `--workers 1` and a `--summary` re-merge give byte-identical `SUMMARY.json`, `report.md` and `report.html`; two `run.mjs` runs give the same hashes. `src/sim` stays pure; GOLDEN is re-pinned only in the re-pin commit (criterion 57). `[sweep]` `[review]`
52. **Bundle.** `npm run build` at the approved commit adds no chunk and no import; the player bundle delta against 95f43c2, in gzip bytes per chunk, is in the README (only literal changes, expected under 100 B). `[review]`

### 3.D Tests this milestone adds

53. **Warning lead in the sim.** A Vitest test (in `src/sim/fox.test.ts`, or a new `src/sim/heatWarning.test.ts`) replays a fixed seed that ends in a heat death under the autopilot (or the hands-off fox) and asserts the last unbroken stretch at or above `FOX.HEAT_WARN` before the run ends lasts at least 3.0 s. The seed and the reason it was chosen are recorded in the test. It fails at 95f43c2 (0.3 s) and passes at the approved commit. `[unit]`
54. **[E2E] The player sees the warning before a heat death.** `e2e/m135-heat-warning.spec.ts`, on a fixed seed and the `window.__ember` autopilot: fast-forward to about 8 sim seconds before that seed's heat death, then watch real frames; the heat meter's warning state (icon `flameAlert`, aria value text "Too hot") is shown, and the game-over screen appears at least 2.5 sim seconds after the warning state is first seen (3 s less a sampling allowance for CI's frame rate). Verified green in CI. `[E2E]`
55. **Existing E2E stays green** in CI at the approved commit. A seeded scenario that stops happening because of the tuning gets a new seed or autopilot plan that produces it again, with the reason in R5; no assertion is loosened. `[E2E]` `[review]`

### 3.E Owner preview (WP-3)

56. **What the owner gets and does** (decision 9). The README's "Preview" section (§4.3) gives: `npm run dev -- --port 5199` running on this checkout at the candidate; `http://localhost:5199/?seed=1` through `?seed=5` as fresh runs, played in that order; the candidate report at `python3 -m http.server 8013 --directory scripts/out/m13.5` → `http://localhost:8013/report.html`, beside M13's frozen [report.html](../m13/report/report.html); the values-changed table; the named misses; the flagged trade-offs and guard-rail flags (criteria 37, 44, 45, 47, 48); and a per-seed sheet for seeds 1–5 (autopilot and baseline: end time, stage-1 spot fires, stage-1 rubber bands, `warnS`) so the owner knows what the bot saw on the seeds he plays. What to look for, in order:
    1. **Seeing the heat warning before death.** When a run ends in heat, the heat meter turned to the flame-alert state, the heartbeat and tunnel started, and there was time to act (dash, reach water, turn off the fire's line) before the end. A death with no warning, or one that felt like a flash, is a fail.
    2. **First-minute spot fires.** In the first minute, at most one fire starts ahead of the fox; the main fire reads as smoke and glow behind, not flames at the heels.
    3. **Fire pace.** Minute 1: the fox pulls ahead without trying. Minutes 2–5: the fire is close enough to see and hear, a stop to bank costs ground that can be won back, and the fire doesn't seem to jump forward out of nowhere (rubber-band relights).
    4. **Hands-off minute** (one seed of his choice): leave the controls for 60 s; the fox should still be alive.
  `[preview]`
57. **What the owner decides.** Each of these is a numbered decision in `decisions.md`, raised by the owner, with his words quoted: approve the values at a named commit, or ask for another iteration; accept or reject each named miss (decision 17 stands unless he rejects it); accept or reject each flagged trade-off and guard-rail flag; any target edit (criterion 33); and the exit-test confirmation that the first minutes feel fair and heat deaths are seen coming. A rejected miss sends WP-2 back for up to 3 more logged iterations on that row; if it still misses, the owner accepts it, edits the target, or asks for a ROADMAP row for the rule change. `[preview]` `[review]`
58. **No value changes after approval** without a new logged 200-seed row and a new owner OK. `[review]`

### 3.F Re-pin (WP-4)

59. **One re-pin commit, after approval** (decision 8). It changes test files only (no registry value), and re-pins GOLDEN (`src/sim/world.test.ts`), `valuePins.test.ts`, `pine.parity.test.ts`, `renderParity.test.ts`, `terrainParity.test.ts` and scenario seeds as needed. Its message names the approved commit and the reason. The set of pins it changes equals the "Pins failing" cell of the approved log row. `[review]`
60. **R5 table.** Every re-pinned test has a row in decisions.md's R5 table: test and assertion, old → new value (hash, seed or number), the key(s) that moved it, and "stale (tuning, decision N)" or "scenario moved seed" as the kind. `[review]`
61. **What may not be re-pinned.** A failing test for a held value (criterion 41), a studio test (criterion 42), a gameplay-rule assertion or threshold in a scenario test (criterion 46, decision 24), or `scripts/m49-seed-check` (frozen, M13 decision 21; its moved hands-off numbers are reported in the README instead). Any of these failing is a defect to fix in values, not in the test. `[review]`
62. **Post-re-pin check.** `npm run test:run`, `npm run typecheck`, `npm run typecheck:e2e`, `npm run typecheck:studio`, `npm run knip`, lint and `npm run build` pass; a default sweep at the re-pin commit matches the approved candidate's `SUMMARY.json` in every number (only the build line differs); CI is green. `[review]` `[sweep]`

### 3.G Records and close

63. **Frozen report** (decision 25). After approval, `report.md` and `report.html` from the default sweep at the re-pin commit are copied to `docs/milestones/m13.5/report/` and committed; `SUMMARY.json` and shards stay local under the git-ignored `scripts/out/`. M13's `docs/milestones/m13/report/` is not touched. `[review]`
64. **§3.11 status note.** The only §3.11 edit is the one-line status note naming M13.5 and linking its frozen report; the **Measured** column stays M13's (it names its commit), unless the owner edits a target (criterion 33) (decisions 13, 25). `[review]`
65. **README Evidence** follows §4.4, and the exit test line reads each targeted row's verdict or accepted miss, the owner's confirmation, and the "only registry values" check (criterion 38). `[review]`
66. `docs/design/tech.md` is reviewed; the milestone summary says "reviewed, no update needed" unless a contract or boundary changed (none should). `[review]`

## 4. Content spec

No player-facing text changes: `src/copy.ts` is untouched. The strings below are the milestone record's. Tone: plain, short, sentence case, numbers with units, verdict symbols as in M13 (✓ within, ▲ above, ▼ below).

### 4.1 Iteration log (README)

Two tables with the same `#` rows. Row `M13` is the frozen report; row `0` is the WP-1 baseline at 95f43c2; rows `1`… are candidates. Stage cells read `0–60 s / 60–300 s`. Each cell shows the value and its verdict symbol.

**Targets:**

| Column | Content |
| --- | --- |
| `#` | M13, 0, 1, 2, … |
| Commit | Short SHA, or `wt <sha>` for an uncommitted working tree on top of that SHA (the diff is then pasted into the "Values changed" cell in full) |
| Family | fire speed, spots, heat warning, or perMin · spacing (architecture's order) |
| Values changed | `KEY old → new` for every key changed since the previous kept row, `; `-separated |
| `spread` · `chase` · `gap` | Stage-1 / stage-2 medians |
| `spots` | Stage 1 |
| `heatMean` · `heatP90` | Stage 2 |
| `heatWarn` | Stage 1 / stage 2 |
| `gapMedian` | Stage 1 / stage 2 |
| `perMin` · `spacing` | Stage 1 / stage 2 |
| `idle60` · `alive300` · `warnS` | One value each |
| Within | Targeted rows within, of 32 |
| Pins failing | Test file names, or — |
| Kept | kept · reverted (broke X) · kept (trades X) |

**Guard rails:** `#`; `alive60`; `gap` p10 stage 1 / 2; stage-1 `heatMean` · `heatP90` · `heatWarn`; hold rows within (of 17); rubber bands stage 1 / 2 (median per run); variety modal · distinct · entropy · edit; persona order at 300 s (for example `A > R > C > G > F`); `alive600`; stage-3 `spread`; sweep time (s, workers).

### 4.2 Values changed (README)

| Key | File | Old | New | Meta range | Moves | Log # |
| --- | --- | --- | --- | --- | --- | --- |
| e.g. `DIRECTOR.WIND_START` | `src/config/rules/fire.ts` | 2.5 | … | unchanged, or `a–b → c–d` | stage-1/2 `spread`, `chase`, `spots` | 1 |

Sorted by file, then key. A key changed and later reverted to its old value is not listed; its log rows still are.

### 4.3 Preview (README)

Headed "Owner preview", in this order: the three commands (dev server, report server, M13 report link); the seed links 1–5; the four things to look for (criterion 56, same words); the per-seed sheet (table: seed, policy, end time, stage-1 spots, stage-1 rubber bands, `warnS`); the named misses (one line each, linking the Named misses table); the flags (one line each). Under one screen of reading before the links.

### 4.4 README Evidence layout

In this order, each a table with a "Check" and a "Result" column unless noted:

1. **Machine and outputs:** one line: OS, Node, workers, load; output folders `scripts/out/m13.5-baseline`, `scripts/out/m13.5-i<N>`, `scripts/out/m13.5` (final), all git-ignored.
2. **Frozen report:** links to `report/report.md` and `report/report.html` (this milestone) and to [M13's](../m13/report/report.md), one line on the commit each came from.
3. **Baseline agrees** (criterion 34): command, time, sha1s, "every row matches".
4. **Where the candidate sits:** the 32 targeted rows as M13 / candidate / verdict, then the Named misses table (criterion 35).
5. **Iteration log** (§4.1) and **Values changed** (§4.2).
6. **Guard rails:** only-registry diff (the `git diff --stat` summary), held values, contact lethality, studio, variety (M13 vs candidate vs tolerance), rubber bands, scenario tests, persona order, stage 3 before and after, determinism, bundle.
7. **Paper 4 hashes:** before and after with builds.
8. **Tests:** unit suite counts, the new unit and E2E tests, CI run link.

### 4.5 Report placement

`docs/milestones/m13.5/report/report.md` and `report.html`, the sweep tool's own output unedited, committed in one docs commit after the re-pin; the README's Evidence links both beside M13's frozen report. The files are the M13 sweep's format, so they read side by side with `docs/milestones/m13/report/`.

## 5. E2E plan

| Spec | Criteria | What it asserts | Where it runs |
| --- | --- | --- | --- |
| `e2e/m135-heat-warning.spec.ts` (new) | 54 | On a fixed seed that ends in heat under the autopilot: the heat meter's warning state shows, and the game-over screen follows at least 2.5 sim seconds later. Fast-forward to about 8 s before death, then real frames; waits on game state, never on wall time | CI only; `npm run typecheck:e2e` locally |
| Existing `e2e/*.spec.ts` | 55 | Unchanged assertions; seeded scenarios re-seeded only per the QA seeds-are-fixtures rule | CI only |

QA picks the seed from the approved sweep (a seed whose autopilot heat death has `warnS` near the median) and records why in the spec.

## 6. Edge cases

| Case | Expected |
| --- | --- |
| **A change fixes one row but breaks another** (for example slower wind fixes `spread` but `gap` passes 80 m, or more `HEAT_GAIN` fixes stage-2 heat but pushes stage-1 `heatP90` over 0.15) | Decision 21's priority order decides. A higher-priority row may not be broken to fix a lower one; a lower-priority row may be broken only as a logged trade-off the owner sees. The broken row becomes a candidate named miss, marked regressed if it was a hold row |
| **Hands-off survival vs pre-contact heat:** more radiant heat lifts `warnS` but kills the hands-off fox from exposure before contact, pushing `idle60` down | `idle60` ≥ 90 % outranks `warnS` (decision 21). Try the heat-warning levers only after fire speed and spots have raised `idle60`; if `warnS` passes only with `idle60` below target, keep the value that holds `idle60` and name `warnS` a miss, handing on "a radiant pre-heat term" (architecture) |
| **A fox standing in front of the fire survives** after a heat change | A defect: contact lethality is held (decision 11). The candidate is reverted; `fox.test.ts` must pass unchanged (criterion 41) |
| **Rubber-band relights read as jumps:** a slower fire falls past `RUBBER_BAND_GAP` and relights 60 m behind the fox more often | Reported every row (guard table); above the ceiling (criterion 45) it needs the owner's explicit OK after he watches for it. A distance-dependent band is out of scope (decision 12) |
| **`refuges.test` scenario flips:** the slower fire no longer reaches seed 1's stream within the helper's 200 s, so "fails without a backburn" now banks through the 90 s safety valve | A finding, not a re-pin: an undefended stream that banks is a gameplay change. Decision 24: the candidate is reverted or the owner accepts the change at the preview; the assertion may change only after that decision. If the stream still fails on seed 1 once the fire arrives (only timing moved), the scenario may move to `maxTime` or a seed that reaches it, recorded in R5 |
| **The 12-seed rates** (`≥ 70 %` fail without, `≥ 80 %` bank with) drop below threshold | Must hold (decision 24); the threshold is never lowered without an owner decision |
| **`warnS` has fewer than 20 heat deaths** (the tuning keeps most autopilot runs alive to the 900 s cap) | No verdict; `warnS` is then a named miss "too few heat deaths", with the baseline's and random's `warnS` shown beside it for the owner |
| **`idle60` passes but `alive60` falls** (the autopilot now dies in minute 1) | Not possible without a defect; it fails criterion 43 and the candidate is reverted |
| **Slower fire lowers stage-2 heat further** (heat rows were already below) | Expected with fire speed first; the heat-warning family then has to raise stage-2 heat. If it can't without breaking stage 1, stage-2 heat rows are named misses |
| **`spacing` and `perMin` change the variety tokens** | Measured against the variety tolerance (criterion 44); a change that passes stage-1/2 rows but breaks tolerance is reverted or owner-accepted |
| **A world-layout value moves something visible** (`TERRAIN.START_STAND_TO` thins trees behind the start, `WORLD.START_FIRE_FROM` moves where the fire starts on screen) | In bounds as a value, but flagged in the preview's list for the owner's explicit OK (numbered decision); `renderParity` and `terrainParity` re-pin only after that |
| **A candidate needs a held value** (for example `PINE_FIRE.EMIT` or `HEAT_WARN`) | Not changed. The row it would fix is a named miss whose write-up names the held value; the owner may lift the hold at the preview (decisions 10, 18) |
| **The baseline sweep at 95f43c2 disagrees with M13's frozen report** | Work stops before WP-2; the difference is a numbered decision (criterion 34) |
| **A verdict sits exactly on a bound** at 200 seeds | Within (inclusive, display precision). If the owner asks, the 1,000-seed run confirms the final candidate (decision 6) |
| **The owner approves the values but edits a target** | `definitions.ts` and §3.11 change together in a docs-and-definitions commit with the parity test; the report is regenerated so the frozen copy shows the edited target |
| **All 12 iterations used with rows still out** | Those rows are named misses for the preview; more iterations only if the owner asks (decision 26) |

## 7. Out of scope

- **Any rule change:** a stage-dependent rubber band, a radiant pre-heat term or different falloff, spot-landing changes or a first-minute spot ban in code, per-stage wind curves (decision 2; architecture's list). Each is handed on in "Still weak" when a miss needs it.
- **Stage 3 and stage 4 tuning** (decision 4), **decision variety** (decision 5), and **the §3.11 targets themselves**, except the owner's edits at the preview (decision 13).
- **Any visual, HUD, audio, copy, control or camera change**, including lowering `HEAT_WARN` to pass `warnS` (decision 18) and raising `EMIT`.
- **A design spec or copy doc** (decision 19).
- **M15's seeded first-ever run** and its teaching order; the sweep doesn't include it.
- **Human playtest:** M15.5 (R6). The owner's preview is the only human check here.
- **Changes to the sweep tool, the samplers or `m49-seed-check`.**
- **Research coding:** the research lane's closeout.

## 8. Open questions

Each has a default the team builds to unless the owner overrules it at the preview.

- **Q1: Should the preview include an A/B against `main`** (a second dev server on a `main` worktree at :5198, same seeds)? **Default:** no. M13's frozen report stands for "before", and the owner has played `main`; a worktree is set up only if he asks.
- **Q2: What if every row reads within but the owner says the first minute now feels too easy** (the hands-off fox never meets the fire)? **Default:** his feel wins. The targets were a designer's intent checked against a bot (M13 decision 14); he edits the relevant target at the preview (criterion 33), and one more iteration tunes to it.
