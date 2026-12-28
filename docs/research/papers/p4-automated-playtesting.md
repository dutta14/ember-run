# Paper 4: Automated playtesting of a hazard director

**Working title:** *Automated playtesting of a hazard director in a calm runner*
**Target venues:** FDG; IEEE CoG; AIIDE. **Gate:** M13 (difficulty curve); re-run at M20 (biomes and weather). **Status:** precedent found; harness requested (R4).

## Question

Does Ember Run's fire director keep pressure in its intended band across seeds, biomes and play styles? And do difficulty curves measured with simulated players match the difficulty the owner (and later, players) feel?

## Contribution (intended)

1. A method for evaluating a pressure director with seeded, headless autopilot personas at scale, at no human cost.
2. Evidence of where the director holds or breaks its intended curve.
3. A comparison of simulated and felt difficulty, using a fixed playtest protocol.

## Method

- **Precedent:** M4.9 already compared builds with a 200-seed autopilot check (two modes, hands-off and hold-right; time, distance and deaths around gusts; baseline vs. new build). Paper 4 turns that one-off into a harness.
- **Harness (R4, requested for M9.95, the forager research test bed; was M13):** the autopilot runs headless over N seeds × biomes × personas (cautious, greedy, fast), recording one row per run: distance, animals saved, heat over time, close calls, cause of end, director interventions. It reuses `fastForward` and the deterministic sim, with no rendering.
- **Human side (R6):** owner playtests with a fixed form, including felt difficulty (1–7). Player data waits for a collaborator (RD7).
- **Analysis:** heat-pressure distributions over distance per persona; director intervention rates; agreement between simulated and felt difficulty.

## Data status

| Source | Status |
| --- | --- |
| Autopilot | The debug autopilot (`src/game/autopilot.ts`) uses `grantEmber`, so it isn't research-fair. M9.95 added a fair one (`src/agents/ember/policies.ts`) that never calls a debug hook |
| Seed-check precedent | M4.9 decision log (200 seeds) |
| Harness | **Built (M9.95):** `scripts/agents/run.mjs`, one row per run, byte-identical for the same seeds and build, in-process or over the external protocol. Personas (cautious, greedy, fast) wait for M13. First batches at `c36bda7` in `research/data/agents/`: the forager's `autopilot`, `random` and `greedy` on seeds 1–1000; Ember Run's fair `autopilot` and `random` on seeds 1–200 (18,000-step cap, 5 min) |
| Playtest protocol | R6 requested for M15.5 (first outside playtest, the owner's friends; moved from M9.9, 2026-12-27); M10 and every owner playtest use it first |

## Results

*First batches only (M9.95, build `c36bda7`); descriptive, no hypotheses tested.*

| Game | Policy | Runs | Ended by | Saved (mean) | Refuges protected (mean) | Distance m (mean) |
| --- | --- | --- | --- | --- | --- | --- |
| Ember Run | fair `autopilot` | 200 | heat 100, step cap 100 | 16.7 | 4.2 | 3,082 |
| Ember Run | `random` | 200 | heat 119, step cap 81 | 15.8 | 1.0 | 3,064 |
| Forager | `autopilot` | 1,000 | chill 1,000 | 3.4 deliveries | — | 332 |
| Forager | `greedy` | 1,000 | chill 1,000 | 3.4 deliveries | — | 336 |
| Forager | `random` | 1,000 | chill 1,000 | 0 deliveries | — | 497 |

- **A lead for M13, not a finding:** random play saves almost as many animals as the fair autopilot (15.8 against 16.7), though it protects a quarter as many refuges. If that holds for the M13 personas, most rescues come from running on, not from decisions, which is the outside review's risk that the loop doesn't reward choices. M13's decision-variety target should test it.
- Half the fair autopilot's runs end by heat, so it's not a ceiling on skill; it's a floor that plays by the rules.

## Planned figures

1. Heat over distance by persona, with the director's target band.
2. Director interventions per kilometre by biome.
3. Simulated vs. felt difficulty.

## Threats to validity

- **Personas aren't people:** scripted policies bound, but don't represent, human play.
- **Owner as the only human rater (RD7):** felt difficulty from one expert player; stated as a limitation until players are added.

## Related work (verify)

Hunicke 2005 (dynamic difficulty adjustment); Booth 2009 (Left 4 Dead AI Director); Chen 2007 (Flow in games); Holmgård et al. 2018–19 (procedural personas).

## Next steps

1. Specify R4 in detail for the M9.95 kickoff (done in instrumentation.md, 2026-12-27); analyse at M13.
2. Reproduce M4.9's seed check from the repo as a baseline run.
