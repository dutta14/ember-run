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
| Autopilot | Exists (`src/game/autopilot.ts`: `runOn` and `stay` modes) |
| Seed-check precedent | M4.9 decision log (200 seeds) |
| Harness | Not built; R4 requested for M9.95 (batch runner with an agent interface; covers Ember Run's headless sim) |
| Playtest protocol | R6 requested for M15.5 (first outside playtest, the owner's friends; moved from M9.9, 2026-12-27); M10 and every owner playtest use it first |

## Results

*Empty until the harness runs.*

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
