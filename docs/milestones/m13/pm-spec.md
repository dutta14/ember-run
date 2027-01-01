# M13: PM spec

[← M13](README.md) · What "the difficulty curve is written down and the sweep reports where the build sits" means as testable behaviour: provisional per-stage targets in [design/systems.md §3.11](../../design/systems.md#311-difficulty-curve), read-only samplers that measure them, a deterministic 200-seed sweep, and a static report the owner previews on localhost before the targets are approved. Nothing a player sees or hears changes, and nothing is tuned. Read with [architecture.md](architecture.md) and [decisions.md](decisions.md) (decisions 1–24 are binding; this spec adds 25–34).

**Baseline:** `9b7a945` on `game/m13`. "Before" means that commit. Its sim, worldgen and tuning are those of `main` `d150aac`, where the kickoff probe ran.

**Tags:**

| Tag | Meaning |
| --- | --- |
| `[unit]` | A Vitest test in `src/` that fails without the change |
| `[sweep]` | Checked by running `scripts/m13-sweep.mjs`; the command and result go in the README's Evidence table |
| `[evidence]` | The owner's preview of `report.html` on localhost (decision 14) |
| `[review]` | Checked by code review or QA by reading code or docs |

No criterion is `[e2e]`: nothing player-facing changes, so no E2E spec is written or changed (decision 19). CI still runs the suite.

**Symbols used below:**

- A **run** is one seed played by one policy through `createEnv(54000)` (15 min at `SIM.DT` = 1/60 s). **t** is sim time, steps × `SIM.DT`. A run's **end time** `T` is the time of its last step; its **end cause** is `heat`, `cap` or `other`.
- **Stages** `s1`–`s4` are `[0, 60)`, `[60, 300)`, `[300, 600)` and `[600, 900]` s (decision 9). A step belongs to the stage containing its `t`.
- **Alive at b:** a run is alive at `b` if `T > b`, or if it ended by the cap (the cap boundary counts as alive). A stage's **entrants** are the runs alive at its start; every run enters `s1`.
- **Reference player:** `autopilot` (decision 22). **Baseline:** the hands-off policy returning `{}` (decision 8).
- **Wild head:** `wildFrontX(w.fire)`; **fire gap:** `w.fox.x − wildFrontX`. Both are undefined while `wildFrontX` is `−Infinity` (decision 11).
- **Terrain refuge:** a refuge whose `def.kind` is `stream` or `rock`. Meadows are player-made and never count (decision 12).
- **Arrival** (a decision): decision 12, with the refinements in §3.D. **Token:** one arrival encoded for the variety sequence (decision 27).
- **Per run / pooled:** the aggregation rule in decision 25, restated in §3.11's "How to read the tables".

---

## 1. Goal

Give the owner, and every milestone that tunes the game after M13, one written curve of how hard a run should feel from the first second to the fifteenth minute, with numbers a seeded sweep can check, and an honest first reading of how far today's build is from it.

## 2. User stories

1. As the **owner**, I want the intended feel of a run written as numbers per stage, each with a reason I can argue with, so that I can approve, change or reject a target in one sitting at the report preview (decision 14).
2. As the **owner**, I want one page that shows where today's build sits against every target, led by how long runs last, so that I see the real gap (nobody reaches minute 10 today) before anyone tunes anything.
3. As the **owner**, I want to know whether two seeds ask for different decisions or just show different scenery, so that I can tell whether the outside review's risk (a player settles into one fixed sequence) is real.
4. As the **M14 and M15 tuners**, I want first-minute targets for arrivals, heat and fire speed, so that the branch, the frozen rabbit, the first ember and the first stream land inside a learnable minute.
5. As the **M17–M20 tuners** (biomes, rain relief, weather), I want each target beside a measured value and the distance at which each stage starts, so that I can tune a biome or weather event to the same curve, by time or by distance, and rerun the same sweep to check.
6. As the **M15.7 and M20.2 engineers**, I want the sweep to rerun unchanged against the curve and give byte-identical output for the same build, so that any change in the report is caused by their change.
7. As a **player** (whose run this encodes), I want the first minute to teach me one thing at a time, the middle of the run to find a rhythm, and the late run to test what I've learnt without ever becoming unwinnable, so that every run feels fair and different.
8. As the **research lane** (Paper 4), I want per-seed records with a stable schema for autopilot, random, the baseline and the R4 personas, so that the analysis gate can read the sweep directly.

## 3. Acceptance criteria

### 3.A The curve in §3.11 (this spec)

1. `docs/design/systems.md` §3.11 replaces the "to be specified" placeholder with the intended feel, a "how to read" note, one table per stage (`s1`–`s4`) and a decision-variety table. The heading `## 3.11 Difficulty curve` and its anchor don't change. `[review]`
2. Every row has a stable ID (backticked, unique within its table), a metric with its unit, a numeric target (a closed range `a–b` or a one-sided bound `≤ b` / `≥ a`; a two-part row such as `gap` has one target per part), a one-line reason grounded in the intended feel, and a **Measured** cell. `[review]`
3. Each stage table covers every measured quantity named in the ROADMAP row: fire head speed (spread and chase), the fox's heat (mean, p90, share at or above `HEAT_WARN`), time between decisions (median, p90, longest, per minute), refuge spacing, and survival at the stage's end boundary. The variety table covers modal share, distinct share, normalised entropy and mean edit distance. `[review]`
4. §3.11 says, above the tables, that every target is provisional until the owner approves it at the M13 report preview (decision 14). The word "provisional" is removed only in the commit that records the owner's approval, which names the date and any changed targets (criterion 45). `[review]`
5. No target is changed to match a measured value without the owner's say at the preview; the targets describe the intended game and the sweep records the gap (decision 14, 22). `[review]`

### 3.B Measurement is read-only (WP-1)

6. `EmberEnv` accepts an optional `onStep(world, events)` observer, called once after each step with the events that step drained (decision 4). With and without an observer attached, for seeds 1–20 under `autopilot` and the baseline, the run row and the world digest at the last step are identical. `[unit]`
7. A sampler that calls any mutating `World` method, or writes to any object reachable from `world`, fails a test: the samplers run on a world wrapped so writes throw, over seed 1 for 3,600 steps. `[unit]`
8. `src/sim/`, `src/config/rules/`, `src/biomes/` and `src/kernel/` have no diff against `9b7a945`; GOLDEN, the world digest, terrain, parity and value pins pass unchanged; `CONTRACT_VERSION` stays 1; `scripts/agents/run.mjs` output for seeds 1–10 under `autopilot` and `random` is byte-identical to `9b7a945`'s. `[unit]` `[review]`
9. The measurement constants (stage bounds, `OBS_WINDOW.AHEAD` by import, the variety prefix length 6 and window 300 s, the worth threshold `k`, the minimum stage entrants 20, the minimum time in stage for a chase ratio, the display precision) and the §3.11 targets live in `src/agents/ember/difficulty/definitions.ts` (decisions 5, 26). Game values (`FOX.HEAT_WARN`, `FOX.RUN_SPEED`, `FIRE.ROS_CAP`, `EMBER.LIFE`, `OBS_WINDOW`) are imported, never copied. `[unit]` `[review]`
10. `ratchet.guard` has an ALLOW entry and `inline.guard` an EXEMPT entry for `definitions.ts`, reason "measurement definition, not game tuning"; persona constants get ALLOW entries with "bot policy (agents, not players)". `PINNED` stays 0; both guards pass. `[unit]`
11. `src/agents/layering.guard.test.ts` passes: `difficulty/` imports only `agents/`, `sim/`, `config/` and `kernel/`, and nothing outside `src/agents` imports it. The player bundle delta against `9b7a945` is 0 B per chunk, reported in the README (decision 15). `[unit]` `[review]`

### 3.C Stage, survival, fire and heat samplers (WP-2)

12. **Stages:** a step at `t = 60.0`, `300.0` or `600.0` s belongs to the later stage; a run that ends inside a stage contributes only the steps it lived. Tested on a synthetic step series crossing each boundary. `[unit]`
13. **Survival:** per policy, the share alive at 60, 300, 600 and 900 s, the entrants per stage, and counts by end cause. A run ending at exactly `b` is not alive at `b`; a run ending by the cap is alive at 900. `[unit]`
14. **Survival curve:** per policy, the share alive at every 10 s from 0 to 900 s (91 points), from the same rule. `[unit]`
15. **Distance at stage entry:** per stage, median, p10 and p90 of `w.fox.x` at the first step of the stage, over its entrants (decision 10). `[unit]`
16. **Spread speed** (per run, per stage): for each whole second `[k, k+1)` fully inside the stage, Δ = `wildFrontX` at its end minus at its start. A second is a **jump second**, excluded, if Δ > `FIRE.ROS_CAP` × 1 s, or a `spotFire` event or a `director.rubberBands` increment falls in it. A second is a **no-fire second**, excluded and counted, if `wildFrontX` is `−Infinity` at either end. The run's value is the mean of the remaining Δ; a run with fewer than 10 counted seconds in the stage has no value. A hand-built series with a spot jump, a rubber band and a dead second gives the expected mean. `[unit]`
17. **Chase speed and chase ratio** (per run, per stage): chase speed = (`wildFrontX` at the stage's last lived step − at its first) ÷ time lived in the stage; chase ratio = that advance ÷ the fox's advance over the same steps (decision 29). A run that lived under 10 s in the stage, whose fox advanced ≤ 0 m, or with no wild fire at either end, has no value and is counted as excluded. `[unit]`
18. **Jumps:** per run and stage, the count of `spotFire` events and of `director.rubberBands` increments, reported separately. `[unit]`
19. **Fire gap** (per run, per stage): median and p10 of the per-step gap over steps where it's defined; steps with no wild fire are counted, not treated as zero. `[unit]`
20. **Heat** (pooled, per stage): `w.fox.heat` per step, mean, p90, and the share of steps with heat ≥ `FOX.HEAT_WARN`, over every lived step of every entrant. `[unit]`
21. **Refuge spacing** (pooled): for each seed, consecutive terrain refuges in `x0` order, `next.def.x0 − prev.def.x1`, over every terrain refuge generated up to the furthest `w.fox.x` any policy reached on that seed. A pair belongs to the stage in which the reference fox's `x` first reached `prev.def.x0`; pairs the reference fox never reached go only in the distance bands. Reported per stage (median, p10, p90, n) and per 500 m band. `firstRefugeAt` is the first terrain refuge's `x0 − WORLD.FOX_START_X`, per seed. Because worldgen doesn't depend on play, a test asserts the refuge list for seed 1 is identical under `autopilot` and the baseline up to the shorter run's reach. `[unit]`

### 3.D Decisions and variety (WP-2)

22. **Arrival rule** (decision 12): an entity arrives on the first step its position is within `(w.fox.x, w.fox.x + OBS_WINDOW.AHEAD]`, once per entity id for the run. Terrain refuges use `def.x0`; animals and drifts their `x`. An entity already inside the window on the first step arrives then, stamped like every arrival at `step × SIM.DT` (amended by decision 53; was `t = 0`). An id never arrives twice, even if the fox walks back and returns. `[unit]`
23. **Types:** `stream` and `rock` (terrain refuges only); `animal`, a ground follower candidate (rabbit or deer) not yet following, for which `canJoin(w.followers, kind) === 'ok'` on its arrival step (if not `ok`, it doesn't arrive and isn't retried); `owlet`, on each `owletCalling` event (owlets spawn behind the fox, so the window doesn't apply); `ember`, a drift that arrives while `w.embers.carried` is empty and an idle terrain refuge satisfies `0 ≤ ref.def.x0 − drift.x ≤ EMBER.LIFE × FOX.RUN_SPEED` (119 m at today's values; decision 28). A drift that fails the filter on its arrival step isn't retried. `[unit]`
24. **Attributes on refuge arrivals** (decision 13, 27): `worth` if followers in line (`state === 'following'`) plus 1 for a carried ember is ≥ `k` = 2 on the arrival step; `pressed` if the fire gap is smaller than `ref.def.x0 − w.fox.x` on that step (no wild fire: not pressed). `owlet` needs no cost tag: an owlet is the only thing that slows the fox (`SPECIES.owlet.load.speed`), so its type carries the cost. `[unit]`
25. **Time between decisions** (pooled per stage; decision 33): arrivals on the same step are one **decision moment**. A gap is the time between consecutive moments and belongs to the stage of the later moment. Per stage: median, p90, longest gap, n, and decisions per minute (arrivals in the stage ÷ minutes lived in it, over all entrants). The interval from a run's last moment to its end is a **quiet tail**, reported separately (median, longest), never mixed into the gaps. `[unit]`
26. **First arrivals** (`s1`, per run; decision 30): time of the first `animal`, first `ember` and first terrain refuge arrival; a run with none in `s1` has no value for that row and counts against `allThree`, which is the share of seeds with all three in `s1`. `[unit]`
27. **Variety sequence** (per seed, reference player): the arrivals with `t < 300` s, in time order; arrivals on the same step ordered `stream`, `rock`, `animal`, `owlet`, `ember`, then by entity id. Each arrival is one token from the 11-token alphabet of decision 27. The first-6 prefix is the first six tokens, or all of them if fewer. `[unit]`
28. **Variety metrics** over the N first-6 prefixes of a policy (decision 13): modal share (count of the most common prefix ÷ N); distinct share (distinct prefixes ÷ N); normalised entropy, Shannon entropy in bits over the prefix distribution ÷ `log2(min(N, 11^6))`, defined as 0 when N = 1; mean pairwise edit distance, token-level Levenshtein with unit costs over all N(N−1)/2 unordered pairs. Each is tested on a hand-built set of prefixes with known answers, including unequal lengths and a tie for the mode. `[unit]`
29. The report also lists, per policy, the five most common first-6 prefixes with their counts (ties broken by the token string, ascending), the number of seeds whose prefix is shorter than 6, and the token counts overall. `[unit]`

### 3.E Policies and personas (WP-3)

30. The sweep runs `autopilot`, `baseline` (`() => ({})`), `random`, and the R4 personas `cautious`, `greedy` and `fast` (decisions 16, 23), each a named policy that `scripts/agents/run.mjs` can also run. `autopilot`'s behaviour doesn't change: its rows for seeds 1–10 are byte-identical before and after (criterion 8). `[unit]`
31. The personas are `autopilot` with parameters changed, and no logic beyond branching on those parameters (decision 32): **cautious** shelters at every usable refuge with at least one follower, waits 1.5 s, and dashes away from flames within 16 m; **greedy** passes refuges until the line holds 3 or more (an owlet counts), then shelters, and doesn't push while an animal it could join is in view ahead; **fast** never shelters (leaps every refuge), pushes always, and dashes whenever stamina leaves enough to leap the next refuge. Each persona's parameters are named constants with a one-line reason. A test shows each persona differs from `autopilot` on at least one of seeds 1–10 in distance, refuges protected or animals saved. `[unit]`

### 3.F The sweep tool (WP-3)

32. `node scripts/m13-sweep.mjs` with no flags runs seeds 1–200 for every policy in criterion 30 at the 54,000-step cap, sharded across `worker_threads`, writing one JSON shard per worker to `scripts/out/m13/` (decision 6). Flags: `--seeds a-b`, `--policies name,name`, `--workers n`, `--out dir`, and `--summary`, which merges the shards into `SUMMARY.json`, `report.md` and `report.html` in the same folder. `--help` lists them. `[sweep]`
33. Each per-seed record carries a `recordVersion` (1; 2 from decision 47, 3 from decisions 49–53), seed, policy, build commit (`git rev-parse --short HEAD`, once per sweep), the definitions hash, end time and cause, and every per-run and per-stage value in §3.C–3.D, plus the arrival list and the variety prefix. No clock, host name, duration or worker id appears in any shard or output. `[unit]` `[review]`
34. **Deterministic:** two full runs of the default sweep, and a run with `--workers 1` against one with the default worker count, give byte-identical `SUMMARY.json`, `report.md` and `report.html`. Numbers are rounded once, at output, to the precisions in §4. `[sweep]`
35. `--summary` refuses, with a one-line error and exit code 1, when the folder has no shards, when shards disagree on build commit, definitions hash, `recordVersion` or the seeds and policies requested, when a seed and policy pair appears twice or wasn't requested, or when a requested pair is missing (decision 49). A seed that throws is written to its shard as an error record (seed, policy, message); the summary counts errors, the report shows a banner naming them, and the tool exits 1 after writing. `[unit]` `[sweep]`
36. The default sweep finishes in under 5 minutes on the owner's M1 laptop with the default worker count (kickoff: 200 autopilot runs took 54 s in one process); the README records the time. The one-off variety run, `--seeds 1-1000 --policies autopilot,random,baseline --out scripts/out/m13-1000`, is run once and its variety table copied into the README (decision 7). `[sweep]`
37. `scripts/out/` stays git-ignored; no sweep output is committed. `scripts/m49-seed-check` is unchanged (decision 21). `[review]`

### 3.G The report (WP-3)

38. `report.html` and `report.md` are generated from `SUMMARY.json` alone and show the same numbers: a test renders both from one fixture summary and checks every target row's measured value and verdict appear identically in each. `[unit]`
39. Every target row shows the §3.11 target, the reference player's measured value, the n behind it, and a verdict: **within**, **above**, **below**, **too few runs** (fewer than 20 entrants) or **no data** (no value at all) (decision 31). Bounds are inclusive and the comparison uses the value at display precision, so a shown 0.75 against "≤ 0.75" is within. `[unit]`
40. The report's targets come from `definitions.ts`, and a test parses §3.11's tables in `docs/design/systems.md` and fails if any row's ID or target differs from the code's (decision 26). `[unit]`
41. The report follows §4's layout: survival and the survival curve first, then one table per stage, then spacing by distance, variety, personas, and definitions. `[review]` `[evidence]`
42. `report.html` is one self-contained file: inline CSS and SVG, no script, no external request, no web font. It is readable with a screen reader and at 390 px width, as §4 specifies, and meets WCAG 2.1 AA contrast in light and dark colour schemes. `[review]` `[evidence]`
43. §3.11's **Measured** column is filled from the default sweep at the commit the report names: each cell shows the value and the verdict word, and the section names the commit and the seed range. `[review]`

### 3.H Owner preview and records (WP-4, close)

44. The owner previews `report.html` served on localhost (decision 34) and approves, edits or rejects each target. Every edit or rejection is a numbered decision in `decisions.md` with the old and new value and the owner's reason. `[evidence]`
45. After approval, one docs commit updates §3.11 (status line, any changed targets, the Measured column if a rerun was needed) and, if a target changed, reruns `--summary` so the report agrees. Until then §3.11 stays provisional. `[review]`
46. No file under `src/sim/`, `src/config/rules/` or `src/biomes/` changes in M13 at any point, including after the preview: a missed target is a gap for M17–M20, recorded in the README's "Still weak" with the stage, the metric and the size of the gap. `[review]`
47. The README's Evidence table records: the sweep commands and times, the determinism check (criterion 34), the bundle delta, the 1,000-seed variety table, and the headline gaps. `npm run test:run`, `npm run typecheck`, `npm run typecheck:e2e`, `npm run knip`, lint and `npm run build` pass locally, and CI is green at the first push. `[review]`

## 4. Content spec: the report

No player-facing text changes: `src/copy.ts` is untouched. The only strings are the developer report's. Tone: plain, short, sentence case, numbers with units. This is a layout note, not a design spec (decision 19).

**Files:** `scripts/out/m13/report.html` (what the owner previews) and `report.md` (the same tables as Markdown, for the PR and for research; the curve becomes a table at 60 s steps).

**Serving:** the HTML is self-contained, so opening the file works; for the preview it's served with Python's built-in static server, already on macOS, as `python3 -m http.server 8013 --directory scripts/out/m13`, then `http://localhost:8013/report.html`. No new dependency or tool (decision 34).

**Layout, top to bottom** (one column, max width 72 rem, tables scroll sideways inside their own container so the page never does):

| # | Section | Heading (h2 unless noted) | Contents |
| --- | --- | --- | --- |
| 1 | Header (h1) | "Ember Run difficulty curve: sweep report" | One line: build commit, seeds, cap ("15 min"), policies, definitions hash. Then: "Targets are provisional until the owner approves them (M13 decision 14)." No date or time |
| 2 | Where the build sits | "Where the build sits" | Counts of verdicts for the reference player across all targets (within, above, below, too few runs, no data), then up to five one-line gaps, picked in §3.11 order as the first `below` or `above` verdicts, each as "Stage, metric: measured vs target" |
| 3 | Survival | "How long runs last" | Table: rows are policies (autopilot first, then baseline, random, cautious, greedy, fast); columns: alive at 60 s, 300 s, 600 s, 900 s (each "%" and "n of N"), median end time, end causes. Target row above autopilot's. Then the survival curve (below). Then the distance at each stage's entry (median, p10, p90) per policy |
| 4 | Stage tables | h2 "The first minute (0–60 s)", "Minutes 2–5 (60–300 s)", "Minutes 5–10 (300–600 s)", "Minute 10 on (600 s to the cap)" | One table per stage. Caption: stage, entrants "n of N", distance at entry. Rows in §3.11 order; columns: ID, metric, target, autopilot (value), verdict, n, then baseline, random, cautious, greedy, fast (values only; targets apply to autopilot). Reported-only rows (chase speed in m/s, rubber bands, no-fire seconds, quiet tail) follow the target rows under a "Reported, no target" row header |
| 5 | Spacing by distance | "Refuge spacing by distance" | Per 500 m band to the furthest band any run reached: pairs, median, p10, p90 (m). Same for every policy, so one table |
| 6 | Variety | "Decision variety (first 300 s)" | Table: rows policies (autopilot, random, baseline); columns: N, modal share, distinct share, entropy, edit distance, seeds with fewer than 6 tokens; target row above. Then "Most common openings" per policy: the top five first-6 prefixes, count and share. Then the token legend |
| 7 | Personas | "How play style moves the curve" | Per persona against autopilot: alive at 300 and 600 s, median end time, distance, animals saved, refuges protected, and each stage's spread speed, heat mean and decision gap median |
| 8 | Definitions | "How each number is measured" | A definition list of every metric (one or two lines each, from architecture §3 and §3.C–3.D here), the definitions object's values, and links to §3.11 and this spec by repository path |

**The survival curve:** an inline SVG line chart, share alive (0–100 %) against time (0–900 s), one line per policy, autopilot the thickest and drawn last. Dashed vertical rules at 60, 300 and 600 s, labelled with the stage names. The survival targets are drawn as short vertical bars at 60, 300, 600 and 900 s spanning their ranges. Lines are told apart by dash pattern and a direct label at each line's end, not by colour alone. The SVG has `role="img"`, a `<title>` ("Share of runs alive over time, by policy"), and an `aria-describedby` pointing at a generated one-sentence summary (for example "Autopilot: 46 % alive at 300 s, 0 % at 600 s; targets 75–95 % and 30–60 %"). A "Show the data" `<details>` holds the same points as a table (60 s steps, 16 rows).

**Tables:** every table has a `<caption>`, `<th scope="col">` headers and a `<th scope="row">` first cell. Numbers are right-aligned with tabular figures.

**Verdicts:** a word and a symbol, never colour alone: "✓ within", "▲ above", "▼ below", "n < 20" (too few runs), "— no data". Colour may add to it (within in the text colour; above and below in one accent that passes 4.5:1 on its background).

**Empty 10+ stage** (today's case): the stage table still prints, with its caption reading "No run reached 600 s (0 of 200 autopilot runs)". Every autopilot cell reads "— no data" except the survival row, which is judged (0 % against 30–60 %: ▼ below).

**Number formats:** percentages to 1 decimal (0 decimals in the summary counts); speeds in m/s to 1 decimal; ratios and heat to 2 decimals; seconds to 1 decimal; metres as integers; decisions per minute to 1 decimal; entropy and edit distance to 2 decimals. A true minus sign (−). "—" for no value.

**Colours:** CSS custom properties for text, background, rule, muted and accent, with a `prefers-color-scheme: dark` set; all text pairs at least 4.5:1, rules and chart lines at least 3:1. System font stack.

## 5. Edge cases

| Case | Expected |
| --- | --- |
| A stage with 1–19 entrants (today: probably `s3` for some personas) | Its table prints with "n of N" in the caption; every row shows n and "n < 20", no percentiles and no verdict, except survival, which is always judged (criterion 39) |
| The 10+ stage is empty for autopilot (today: 0 of 200) | §4's empty-stage rule: the table prints, the caption says no run reached 600 s, cells read "— no data", survival is judged ▼ below. The stage is never hidden (decision 22) |
| A run dies on the exact step of a boundary (`T = 300.0`) | Not alive at 300 and not an entrant of `s3` (criterion 13) |
| A run ends by the cap | Alive at 900; end cause `cap`; its `s4` steps count |
| Fewer than two terrain refuges in a stage's pairs on a seed | That seed adds no pair to the stage; the stage's pooled n is shown; below 20 pairs, "n < 20" |
| No terrain refuge within 119 m of a drift (no refuge in reach) | The drift isn't an `ember` arrival (criterion 23); not retried when a refuge is generated later |
| A seed where no refuge arrives in the first minute | `firstRefuge` has no value for that run; it counts against `allThree`; the median is over the runs that have one, and n is shown |
| No wild fire for a second (everything near has burnt out, or before the start fire spreads) | Counted as no-fire seconds (criterion 16) and gap-undefined steps (criterion 19), never as zero |
| The wild head lands ahead of the fox (gap ≤ 0) | Kept as a negative gap; `pressed` is then true for any refuge ahead. Spot fires land at least 12 m behind the fox (`FIRE.SPOT_BEHIND_FOX`), so this should come only from spread past a stopped fox |
| The fox walks back past an entity that has arrived | No second arrival for the same id (criterion 22) |
| Several arrivals on one step | One decision moment for gaps; separate tokens in the sequence, in the fixed type order then id (criteria 25, 27) |
| A run with fewer than 6 arrivals before 300 s | Its prefix is shorter; it's still in N; counted in "fewer than 6" (criterion 29) |
| Two prefixes tie for the most common | Modal share is the shared count ÷ N; the list shows both, ordered by token string (criterion 29) |
| Every seed has a different prefix | Modal share 1/N, distinct share 100 %, entropy 1.00 |
| N = 1 (`--seeds 5-5`) | Entropy is 0 by definition, edit distance has no pairs ("—"); every stage is "n < 20". The tool still runs (useful for debugging) |
| Rerunning the same sweep, or with a different worker count | Byte-identical outputs (criterion 34) |
| Shards from two builds or two definitions in one folder | `--summary` refuses (criterion 35) |
| A chase ratio's denominator is 0 or negative (the fox stood still, or walked back, for the whole stage) | No value; counted as excluded (criterion 17) |
| A run too short in a stage for a speed (under 10 s) | No spread or chase value for that run in that stage; the stage's n shows it |
| A measured value equals a bound after rounding | Within (criterion 39) |
| The hands-off baseline in later stages | Measured and shown; no target applies to it except `idle60` |
| A game value (for example `FOX.HEAT_WARN`) changes in a later milestone | The sweep reads it by import; the definitions hash doesn't change, the build commit does. M15.7 and M20.2 compare reports by commit |

## 6. Out of scope

- **Tuning anything** (fire, director, worldgen, heat, spawns) to meet a target: M17–M20 (decision 14). M13 records the gap.
- **A stronger reference bot or a longer cap** to fill the 10+ stage (decision 22).
- **Any change a player sees or hears:** sim, render, audio, UI, copy, E2E scenarios, GOLDEN (decisions 1, 2).
- **New game-facing metrics in the sim** or counters inside `src/sim` (decision 2).
- **Performance work, visuals or deployment** of the report beyond localhost (decision 15). The report is never hosted.
- **Human playtest validation of the targets:** M15.5 (R6) plays the first minute with new players; M13's targets are a designer's intent checked against a bot.
- **Biome, weather or heading variants of the sweep:** there is one biome today; M15.7, M17–M20 rerun it when they exist.
- **Targets for the baseline, random or personas,** other than `idle60`. They're shown to explain the curve, not judged.
- **Research coding** (codebook v1.5, recoding): the research lane (decisions 17, 18, 20), not this spec.

## 7. Open questions

Each has a default the team builds to unless the owner overrules it at the preview.

- **Q1: Should survival targets apply to the reference bot at all,** given a human plays differently? **Default:** yes, as the only fixed, repeatable player (decision 22), with the distance column for reading other paces; M15.5's playtest can move them.
- **Q2: Should the first-minute order be a target** (animal before ember before refuge in most seeds)? **Default:** no: the first-arrival times and `allThree` bound the minute, and M15 seeds the teaching order for the first-ever run only. A strict order in every seed would fight the variety targets.
