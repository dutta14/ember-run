# Ember Run difficulty curve: sweep report

Build 3b66583 · seeds 1–200 (200) · cap 15 min · policies autopilot, baseline, random, cautious, greedy, fast · definitions 10bcb61d

Targets are provisional until the owner approves them (M13 decision 14).

## Where the build sits

Verdicts on 60 target rows, judged on autopilot except idle60 (baseline): within 22 · above 11 · below 16 · too few runs 0 · no data 11.

- The first minute, spread (Fire head spread speed, jumps excluded (m/s)): 7.6 vs 2.5–5.5
- The first minute, chase (Chase ratio: fire head's net advance ÷ the fox's own (per run)): 0.94 vs 0.40–0.80
- The first minute, spots (Spot fires per run in the stage): 7.0 vs ≤ 1
- The first minute, perMin (Decisions per minute): 10.0 vs 4–8
- The first minute, spacing (Refuge spacing, edge to edge (m): median): 300 vs 150–260

## How long runs last

*Runs alive at each stage's end, of 200 seeds per policy*

| Policy | Alive at 60 s | Alive at 300 s | Alive at 600 s | Alive at 900 s | Median end (s) | End causes |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Target (autopilot) | ≥ 99 % | 75–95 % | 30–60 % | 5–25 % | — | — |
| autopilot | 100.0 % (200 of 200) | 46.0 % (92 of 200) | 0.0 % (0 of 200) | 0.0 % (0 of 200) | 294.8 | heat 200 · cap 0 · other 0 |
| baseline | 78.0 % (156 of 200) | 0.0 % (0 of 200) | 0.0 % (0 of 200) | 0.0 % (0 of 200) | 91.7 | heat 200 · cap 0 · other 0 |
| random | 100.0 % (200 of 200) | 44.5 % (89 of 200) | 1.5 % (3 of 200) | 0.0 % (0 of 200) | 287.8 | heat 200 · cap 0 · other 0 |
| cautious | 100.0 % (200 of 200) | 40.5 % (81 of 200) | 0.0 % (0 of 200) | 0.0 % (0 of 200) | 290.0 | heat 200 · cap 0 · other 0 |
| greedy | 100.0 % (200 of 200) | 15.5 % (31 of 200) | 0.0 % (0 of 200) | 0.0 % (0 of 200) | 251.9 | heat 200 · cap 0 · other 0 |
| fast | 100.0 % (200 of 200) | 13.0 % (26 of 200) | 0.0 % (0 of 200) | 0.0 % (0 of 200) | 258.4 | heat 200 · cap 0 · other 0 |

Autopilot: 46 % alive at 300 s, 0 % at 600 s; targets 75–95 % and 30–60 %.

*Share of runs alive (%), every 60 s*

| Time (s) | autopilot | baseline | random | cautious | greedy | fast |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| 0 | 100.0 % | 100.0 % | 100.0 % | 100.0 % | 100.0 % | 100.0 % |
| 60 | 100.0 % | 78.0 % | 100.0 % | 100.0 % | 100.0 % | 100.0 % |
| 120 | 100.0 % | 24.0 % | 100.0 % | 99.5 % | 100.0 % | 100.0 % |
| 180 | 99.5 % | 1.5 % | 93.0 % | 97.5 % | 96.0 % | 97.5 % |
| 240 | 88.5 % | 0.0 % | 71.0 % | 88.5 % | 68.5 % | 66.0 % |
| 300 | 46.0 % | 0.0 % | 44.5 % | 40.5 % | 15.5 % | 13.0 % |
| 360 | 16.5 % | 0.0 % | 23.5 % | 9.0 % | 1.0 % | 2.5 % |
| 420 | 3.5 % | 0.0 % | 13.0 % | 1.0 % | 0.0 % | 0.5 % |
| 480 | 0.0 % | 0.0 % | 7.0 % | 0.0 % | 0.0 % | 0.0 % |
| 540 | 0.0 % | 0.0 % | 3.0 % | 0.0 % | 0.0 % | 0.0 % |
| 600 | 0.0 % | 0.0 % | 1.5 % | 0.0 % | 0.0 % | 0.0 % |
| 660 | 0.0 % | 0.0 % | 0.0 % | 0.0 % | 0.0 % | 0.0 % |
| 720 | 0.0 % | 0.0 % | 0.0 % | 0.0 % | 0.0 % | 0.0 % |
| 780 | 0.0 % | 0.0 % | 0.0 % | 0.0 % | 0.0 % | 0.0 % |
| 840 | 0.0 % | 0.0 % | 0.0 % | 0.0 % | 0.0 % | 0.0 % |
| 900 | 0.0 % | 0.0 % | 0.0 % | 0.0 % | 0.0 % | 0.0 % |

*Distance at each stage's entry (m): median (p10–p90), over the runs that entered it*

| Policy | The first minute | Minutes 2–5 | Minutes 5–10 | Minute 10 on |
| --- | ---: | ---: | ---: | ---: |
| autopilot | 20 (20–20) | 636 (622–652) | 3306 (3262–3358) | — |
| baseline | 20 (20–20) | 515 (511–522) | — | — |
| random | 20 (20–20) | 708 (686–729) | 3504 (3452–3557) | 7021 (6953–7047) |
| cautious | 20 (20–20) | 610 (566–647) | 3187 (3093–3300) | — |
| greedy | 20 (20–20) | 620 (605–628) | 3217 (3168–3253) | — |
| fast | 20 (20–20) | 797 (793–801) | 3896 (3879–3909) | — |

## The first minute (0–60 s)

*The first minute (0–60 s): 200 of 200 autopilot runs entered; distance at entry 20 (20–20) m*

| ID | Metric | Target | autopilot | Verdict | n | baseline | random | cautious | greedy | fast |
| --- | --- | --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| spread | Fire head spread speed, jumps excluded (m/s) | 2.5–5.5 | 7.6 | ▲ above | 200 | 7.6 | 7.3 | 7.4 | 7.6 | 8.4 |
| chase | Chase ratio: fire head's net advance ÷ the fox's own (per run) | 0.40–0.80 | 0.94 | ▲ above | 189 | 1.02 | 0.94 | 0.94 | 0.94 | 0.94 |
| gap | Fire gap, fox to wild head (m): median · p10 | 30–80 · ≥ 15 | 54 · 29 | ✓ within | 200 | 24 · 12 | 63 · 33 | 47 · 25 | 49 · 25 | 68 · 47 |
| spots | Spot fires per run in the stage | ≤ 1 | 7.0 | ▲ above | 200 | 5.0 | 6.0 | 7.0 | 7.0 | 7.0 |
| heatMean | Heat, mean | ≤ 0.05 | 0.00 | ✓ within | 719800 | 0.00 | 0.00 | 0.00 | 0.00 | 0.00 |
| heatP90 | Heat, p90 | ≤ 0.15 | 0.00 | ✓ within | 719800 | 0.00 | 0.00 | 0.00 | 0.00 | 0.00 |
| heatWarn | Share of time at or above HEAT_WARN | ≤ 0.5 % | 0.0 % | ✓ within | 719800 | 0.1 % | 0.0 % | 0.0 % | 0.0 % | 0.0 % |
| firstAnimal | First joinable animal arrives (s) | ≤ 10 | 1.9 | ✓ within | 200 | 2.2 | 1.9 | 1.9 | 1.9 | 1.3 |
| firstEmber | First ember that matters arrives (s) | ≤ 25 | 8.0 | ✓ within | 200 | 8.1 | 7.9 | 7.9 | 7.9 | 7.9 |
| firstRefuge | First terrain refuge arrives (s) | 12–30 | 12.3 | ✓ within | 200 | 15.0 | 11.2 | 12.3 | 13.0 | 9.6 |
| allThree | Seeds where an animal, an ember and a refuge all arrive in the stage | ≥ 90 % | 100.0 % | ✓ within | 200 | 99.5 % | 100.0 % | 100.0 % | 100.0 % | 100.0 % |
| gapMedian | Time between decisions, median (s) | 5–12 | 5.3 | ✓ within | 1807 | 6.5 | 4.5 | 5.3 | 5.4 | 4.0 |
| gapP90 | Time between decisions, p90 (s) | ≤ 18 | 10.2 | ✓ within | 1807 | 11.7 | 9.4 | 10.6 | 9.8 | 8.7 |
| gapMax | Longest time between decisions (s) | ≤ 25 | 17.3 | ✓ within | 1807 | 19.3 | 18.1 | 19.3 | 17.9 | 17.9 |
| perMin | Decisions per minute | 4–8 | 10.0 | ▲ above | 200 | 8.9 | 11.8 | 10.0 | 9.9 | 12.9 |
| firstRefugeAt | First terrain refuge's near edge, measured from the fox's start (m) | 120–200 | 160 | ✓ within | 200 | 160 | 160 | 160 | 160 | 160 |
| spacing | Refuge spacing, edge to edge (m): median | 150–260 | 300 | ▲ above | 401 | 300 | 300 | 300 | 300 | 300 |
| alive60 | Autopilot runs alive at 60 s | ≥ 99 % | 100.0 % | ✓ within | 200 | 78.0 % | 100.0 % | 100.0 % | 100.0 % | 100.0 % |
| idle60 | Hands-off runs alive at 60 s | ≥ 90 % | 78.0 % (baseline) | ▼ below | 200 | 78.0 % | 100.0 % | 100.0 % | 100.0 % | 100.0 % |
| **Reported, no target** | | | | | | | | | | |
| chaseSpeed | Chase speed, fire head net advance (m/s, median per run) | — | 9.7 |  | 189 | 8.5 | 10.8 | 9.4 | 9.4 | 12.2 |
| rubberBands | Rubber-band ignitions per run (median) | — | 2.0 |  | 200 | 0.0 | 3.0 | 2.0 | 2.0 | 8.0 |
| noFire | No-fire seconds (all runs) | — | 299.0 |  | 200 | 460.0 | 1511.0 | 441.0 | 282.0 | 5.0 |
| quietTail | Quiet tail, last decision to the run's end (s): median · longest | — | — · — |  | 0 | 5.2 · 14.6 | — · — | — · — | — · — | — · — |

## Minutes 2–5 (60–300 s)

*Minutes 2–5 (60–300 s): 200 of 200 autopilot runs entered; distance at entry 636 (622–652) m*

| ID | Metric | Target | autopilot | Verdict | n | baseline | random | cautious | greedy | fast |
| --- | --- | --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| spread | Fire head spread speed, jumps excluded (m/s) | 4.0–7.5 | 9.5 | ▲ above | 200 | 7.7 | 8.1 | 9.0 | 9.3 | 10.4 |
| chase | Chase ratio | 0.85–1.00 | 1.02 | ▲ above | 182 | 1.07 | 1.03 | 1.02 | 1.03 | 1.03 |
| gap | Fire gap (m): median · p10 | 20–50 · ≥ 8 | 23 · 12 | ✓ within | 200 | 25 · 6 | 54 · 13 | 23 · 12 | 22 · 11 | 51 · 12 |
| heatMean | Heat, mean | 0.08–0.20 | 0.00 | ▼ below | 2631574 | 0.02 | 0.00 | 0.00 | 0.00 | 0.00 |
| heatP90 | Heat, p90 | 0.30–0.55 | 0.00 | ▼ below | 2631574 | 0.00 | 0.00 | 0.00 | 0.00 | 0.00 |
| heatWarn | Share of time at or above HEAT_WARN | 0.5–3 % | 0.1 % | ▼ below | 2631574 | 0.7 % | 0.2 % | 0.1 % | 0.1 % | 0.2 % |
| gapMedian | Time between decisions, median (s) | 5–10 | 4.6 | ▼ below | 7802 | 7.1 | 4.0 | 4.6 | 4.8 | 4.6 |
| gapP90 | Time between decisions, p90 (s) | ≤ 15 | 12.5 | ✓ within | 7802 | 17.5 | 11.0 | 12.7 | 13.1 | 12.9 |
| gapMax | Longest time between decisions (s) | ≤ 25 | 19.4 | ✓ within | 7802 | 24.2 | 19.3 | 24.5 | 21.4 | 29.2 |
| perMin | Decisions per minute | 6–10 | 10.7 | ▲ above | 200 | 6.9 | 12.2 | 10.5 | 10.2 | 10.1 |
| spacing | Refuge spacing (m): median · p10 · p90 | 220–320 · ≥ 180 · ≤ 380 | 298 · 237 · 366 | ✓ within | 1510 | 298 · 237 · 366 | 298 · 237 · 366 | 298 · 237 · 366 | 298 · 237 · 366 | 298 · 237 · 366 |
| alive300 | Autopilot runs alive at 300 s | 75–95 % | 46.0 % | ▼ below | 200 | 0.0 % | 44.5 % | 40.5 % | 15.5 % | 13.0 % |
| **Reported, no target** | | | | | | | | | | |
| chaseSpeed | Chase speed, fire head net advance (m/s, median per run) | — | 11.4 |  | 182 | 8.9 | 12.0 | 11.0 | 11.0 | 13.2 |
| spots | Spot fires per run (median) | — | 46.0 |  | 200 | 5.0 | 33.0 | 50.0 | 35.0 | 47.0 |
| rubberBands | Rubber-band ignitions per run (median) | — | 5.0 |  | 200 | 1.0 | 8.5 | 4.0 | 4.0 | 9.0 |
| noFire | No-fire seconds (all runs) | — | 2179.0 |  | 200 | 405.0 | 13443.0 | 2976.0 | 2017.0 | 329.0 |
| quietTail | Quiet tail, last decision to the run's end (s): median · longest | — | 3.6 · 15.4 |  | 108 | 6.0 · 21.9 | 4.6 · 16.5 | 3.9 · 18.1 | 3.3 · 16.2 | 3.9 · 22.2 |

## Minutes 5–10 (300–600 s)

*Minutes 5–10 (300–600 s): 92 of 200 autopilot runs entered; distance at entry 3306 (3262–3358) m*

| ID | Metric | Target | autopilot | Verdict | n | baseline | random | cautious | greedy | fast |
| --- | --- | --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| spread | Fire head spread speed, jumps excluded (m/s) | 6.0–9.0 | 11.7 | ▲ above | 76 | — | 8.9 | 11.0 | 11.9 | 11.8 |
| chase | Chase ratio | 0.90–1.00 | 1.04 | ▲ above | 71 | — | 1.03 | 1.04 | 1.08 | 1.07 |
| gap | Fire gap (m): median · p10 | 15–35 · ≥ 5 | 12 · 5 | ▼ below | 92 | — · — | 22 · 5 | 13 · 4 | 12 · 3 | 12 · 4 |
| heatMean | Heat, mean | 0.15–0.30 | 0.02 | ▼ below | 273919 | — | 0.01 | 0.02 | 0.04 | 0.02 |
| heatP90 | Heat, p90 | 0.45–0.70 | 0.00 | ▼ below | 273919 | — | 0.00 | 0.00 | 0.01 | 0.00 |
| heatWarn | Share of time at or above HEAT_WARN | 2–6 % | 0.7 % | ▼ below | 273919 | — | 0.5 % | 1.0 % | 1.3 % | 1.0 % |
| gapMedian | Time between decisions, median (s) | 4–8 | 4.7 | ✓ within | 836 | — | 4.2 | 4.7 | 5.5 | 4.1 |
| gapP90 | Time between decisions, p90 (s) | ≤ 12 | 11.6 | ✓ within | 836 | — | 11.2 | 11.8 | 11.7 | 12.7 |
| gapMax | Longest time between decisions (s) | ≤ 20 | 17.3 | ✓ within | 836 | — | 18.0 | 21.8 | 18.1 | 21.2 |
| perMin | Decisions per minute | 8–12 | 11.0 | ✓ within | 92 | — | 11.8 | 10.5 | 10.1 | 10.4 |
| spacing | Refuge spacing (m): median · p90 | 260–360 · ≤ 450 | 290 · 358 | ✓ within | 116 | 290 · 358 | 290 · 358 | 290 · 358 | 290 · 358 | 290 · 358 |
| alive600 | Autopilot runs alive at 600 s | 30–60 % | 0.0 % | ▼ below | 200 | 0.0 % | 1.5 % | 0.0 % | 0.0 % | 0.0 % |
| **Reported, no target** | | | | | | | | | | |
| chaseSpeed | Chase speed, fire head net advance (m/s, median per run) | — | 12.4 |  | 71 | — | 12.1 | 11.8 | 12.4 | 13.5 |
| spots | Spot fires per run (median) | — | 9.5 |  | 92 | — | 14.0 | 9.0 | 4.0 | 7.0 |
| rubberBands | Rubber-band ignitions per run (median) | — | 0.0 |  | 92 | — | 2.0 | 0.0 | 0.0 | 0.0 |
| noFire | No-fire seconds (all runs) | — | 305.0 |  | 92 | 0.0 | 3834.0 | 272.0 | 21.0 | 10.0 |
| quietTail | Quiet tail, last decision to the run's end (s): median · longest | — | 3.5 · 14.1 |  | 92 | — · — | 3.3 · 13.3 | 3.3 · 13.5 | 3.4 · 11.5 | 4.5 · 14.0 |

## Minute 10 on (600 s to the cap)

*Minute 10 on (600 s to the cap): no run reached 600 s (0 of 200 autopilot runs)*

| ID | Metric | Target | autopilot | Verdict | n | baseline | random | cautious | greedy | fast |
| --- | --- | --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| spread | Fire head spread speed, jumps excluded (m/s) | 7.5–10.0 | — | — no data | 0 | — | 11.1 | — | — | — |
| chase | Chase ratio | 0.95–1.00 | — | — no data | 0 | — | — | — | — | — |
| gap | Fire gap (m): median · p10 | 10–30 · ≥ 3 | — · — | — no data | 0 | — · — | 6 · −2 | — · — | — · — | — · — |
| heatMean | Heat, mean | 0.25–0.40 | — | — no data | 0 | — | 0.05 | — | — | — |
| heatP90 | Heat, p90 | 0.60–0.85 | — | — no data | 0 | — | 0.02 | — | — | — |
| heatWarn | Share of time at or above HEAT_WARN | 5–12 % | — | — no data | 0 | — | 2.5 % | — | — | — |
| gapMedian | Time between decisions, median (s) | 3–7 | — | — no data | 0 | — | 3.6 | — | — | — |
| gapP90 | Time between decisions, p90 (s) | ≤ 10 | — | — no data | 0 | — | 11.3 | — | — | — |
| gapMax | Longest time between decisions (s) | ≤ 15 | — | — no data | 0 | — | 14.4 | — | — | — |
| perMin | Decisions per minute | 9–14 | — | — no data | 0 | — | 10.6 | — | — | — |
| spacing | Refuge spacing (m): median · p90 | 300–420 · ≤ 500 | — · — | — no data | 0 | — · — | — · — | — · — | — · — | — · — |
| aliveCap | Autopilot runs alive at the 900 s cap | 5–25 % | 0.0 % | ▼ below | 200 | 0.0 % | 0.0 % | 0.0 % | 0.0 % | 0.0 % |
| **Reported, no target** | | | | | | | | | | |
| chaseSpeed | Chase speed, fire head net advance (m/s, median per run) | — | — |  | 0 | — | — | — | — | — |
| spots | Spot fires per run (median) | — | — |  | 0 | — | 2.0 | — | — | — |
| rubberBands | Rubber-band ignitions per run (median) | — | — |  | 0 | — | 0.0 | — | — | — |
| noFire | No-fire seconds (all runs) | — | 0.0 |  | 0 | 0.0 | 19.0 | 0.0 | 0.0 | 0.0 |
| quietTail | Quiet tail, last decision to the run's end (s): median · longest | — | — · — |  | 0 | — · — | 7.8 · 9.3 | — · — | — · — | — · — |

## Refuge spacing by distance

*Terrain refuge spacing, edge to edge (m), per 500 m band of the earlier refuge; the same for every policy*

| Band (m) | Pairs | Median | p10 | p90 |
| --- | ---: | ---: | ---: | ---: |
| 0–500 | 305 | 300 | 233 | 366 |
| 500–1000 | 314 | 297 | 236 | 366 |
| 1000–1500 | 336 | 298 | 234 | 366 |
| 1500–2000 | 315 | 298 | 239 | 364 |
| 2000–2500 | 320 | 305 | 236 | 368 |
| 2500–3000 | 289 | 296 | 237 | 366 |
| 3000–3500 | 218 | 295 | 235 | 363 |
| 3500–4000 | 127 | 287 | 235 | 362 |
| 4000–4500 | 67 | 293 | 237 | 368 |
| 4500–5000 | 44 | 291 | 245 | 358 |
| 5000–5500 | 27 | 272 | 238 | 335 |
| 5500–6000 | 13 | 283 | 244 | 328 |
| 6000–6500 | 4 | 340 | 301 | 357 |
| 6500–7000 | 4 | 300 | 256 | 357 |
| 7000–7500 | 1 | 237 | 237 | 237 |

## Heat at the end of a run

*Runs that end in heat: the fox's heat over their last 10 s, by the stage they ended in*

| Policy | Ended in | Heat deaths | Mean heat | p90 heat | At or above warning | Warning time (s), median | p10–p90 |
| --- | --- | ---: | ---: | ---: | ---: | ---: | ---: |
| autopilot | Minutes 2–5 | 108 | 0.07 | 0.29 | 3.5 % | 0.3 | 0.2–0.3 |
| autopilot | Minutes 5–10 | 92 | 0.08 | 0.35 | 3.7 % | 0.3 | 0.2–0.3 |
| autopilot | All stages | 200 | 0.08 | 0.32 | 3.6 % | 0.3 | 0.2–0.3 |
| baseline | The first minute | 44 | 0.07 | 0.30 | 3.5 % | 0.3 | 0.2–0.3 |
| baseline | Minutes 2–5 | 156 | 0.07 | 0.28 | 3.4 % | 0.3 | 0.2–0.3 |
| baseline | All stages | 200 | 0.07 | 0.29 | 3.4 % | 0.3 | 0.2–0.3 |
| random | Minutes 2–5 | 111 | 0.10 | 0.47 | 4.6 % | 0.3 | 0.2–0.6 |
| random | Minutes 5–10 | 86 | 0.09 | 0.42 | 4.1 % | 0.3 | 0.3–0.5 |
| random | Minute 10 on | 3 | 0.09 | 0.42 | 4.8 % | 0.3 | 0.3–0.7 |
| random | All stages | 200 | 0.09 | 0.45 | 4.4 % | 0.3 | 0.3–0.6 |
| cautious | Minutes 2–5 | 119 | 0.07 | 0.24 | 3.1 % | 0.3 | 0.2–0.3 |
| cautious | Minutes 5–10 | 81 | 0.08 | 0.34 | 3.3 % | 0.3 | 0.2–0.3 |
| cautious | All stages | 200 | 0.07 | 0.29 | 3.2 % | 0.3 | 0.2–0.3 |
| greedy | Minutes 2–5 | 169 | 0.07 | 0.29 | 3.2 % | 0.3 | 0.2–0.3 |
| greedy | Minutes 5–10 | 31 | 0.09 | 0.42 | 3.2 % | 0.3 | 0.2–0.3 |
| greedy | All stages | 200 | 0.08 | 0.32 | 3.2 % | 0.3 | 0.2–0.3 |
| fast | Minutes 2–5 | 174 | 0.08 | 0.37 | 3.4 % | 0.3 | 0.2–0.3 |
| fast | Minutes 5–10 | 26 | 0.08 | 0.38 | 3.5 % | 0.3 | 0.3–0.4 |
| fast | All stages | 200 | 0.08 | 0.37 | 3.4 % | 0.3 | 0.2–0.3 |
| **Judged** | | | | | | | |
| Target (autopilot) | All stages |  |  |  |  | warnS ≥ 3 |  |
| Verdict (autopilot) | All stages |  |  |  |  | ▼ below |  |

## Decision variety (first 300 s)

*Decision variety over each policy's first-6 openings (first 300 s)*

| Policy | N | Modal share | Distinct share | Entropy | Edit distance | Fewer than 6 |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Target (autopilot) | — | ≤ 10 % | ≥ 60 % | ≥ 0.80 | ≥ 3.0 | — |
| autopilot | 200 | 55.0 % | 7.5 % | 0.29 | 0.86 | 0 |
| random | 200 | 55.0 % | 7.0 % | 0.28 | 0.93 | 0 |
| baseline | 200 | 50.0 % | 10.5 % | 0.36 | 1.30 | 14 |
| Verdict (autopilot) |  | ▲ above | ▼ below | ▼ below | ▼ below |  |

*Most common openings: autopilot*

| Rank | Opening | Seeds | Share |
| --- | --- | ---: | ---: |
| 1 | animal → ember → stream → animal → owlet → animal | 110 | 55.0 % |
| 2 | animal → ember → stream+worth → animal → owlet → animal | 37 | 18.5 % |
| 3 | animal → ember → stream+pressed → animal → owlet → animal | 22 | 11.0 % |
| 4 | animal → ember → stream → animal → owlet → ember | 7 | 3.5 % |
| 5 | animal → ember → stream+worth → animal → owlet → ember | 6 | 3.0 % |

*Most common openings: random*

| Rank | Opening | Seeds | Share |
| --- | --- | ---: | ---: |
| 1 | animal → ember → stream → animal → owlet → animal | 110 | 55.0 % |
| 2 | animal → ember → stream → animal → owlet → ember | 40 | 20.0 % |
| 3 | animal → ember → stream+worth → animal → owlet → animal | 20 | 10.0 % |
| 4 | animal → ember → stream+worth → animal → owlet → ember | 7 | 3.5 % |
| 5 | animal → ember → stream+pressed → animal → owlet → animal | 6 | 3.0 % |

*Most common openings: baseline*

| Rank | Opening | Seeds | Share |
| --- | --- | ---: | ---: |
| 1 | animal → ember → stream+worth+pressed → animal → owlet → animal | 100 | 50.0 % |
| 2 | animal → ember → stream+worth → animal → owlet → animal | 19 | 9.5 % |
| 3 | animal → ember → stream+worth+pressed → animal → owlet → ember | 19 | 9.5 % |
| 4 | animal → ember → stream+pressed → animal → owlet → animal | 18 | 9.0 % |
| 5 | animal → ember → ember → stream+pressed → animal → owlet | 8 | 4.0 % |

- **stream, rock:** A terrain refuge comes into view (35 m ahead). Meadows are made by the player and never count.
- **+worth:** Followers in line plus a carried ember reach 2: the refuge is worth a backburn.
- **+pressed:** The fire gap is smaller than the distance to the refuge: the fire is closer behind than the refuge is ahead.
- **animal:** A rabbit or deer not yet following comes into view and could join the line.
- **owlet:** An owlet calls from behind. It slows the fox when carried, so the type carries the cost.
- **ember:** A drift comes into view with the mouth empty and an idle terrain refuge within 119 m ahead of it (ember life × cruise).
- **Alphabet:** stream, stream+worth, stream+pressed, stream+worth+pressed, rock, rock+worth, rock+pressed, rock+worth+pressed, animal, owlet, ember

## How play style moves the curve

*R4 personas against the reference player (medians per run unless noted)*

| Policy | Alive at 300 s | Alive at 600 s | Median end (s) | Distance (m) | Animals saved | Refuges protected | Spread, The first minute (m/s) | Spread, Minutes 2–5 (m/s) | Spread, Minutes 5–10 (m/s) | Spread, Minute 10 on (m/s) | Heat mean, The first minute | Heat mean, Minutes 2–5 | Heat mean, Minutes 5–10 | Heat mean, Minute 10 on | Gap median, The first minute (s) | Gap median, Minutes 2–5 (s) | Gap median, Minutes 5–10 (s) | Gap median, Minute 10 on (s) |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| autopilot | 46.0 % | 0.0 % | 294.8 | 3243 | 16.0 | 4.0 | 7.6 | 9.5 | 11.7 | — | 0.00 | 0.00 | 0.02 | — | 5.3 | 4.6 | 4.7 | — |
| cautious | 40.5 % | 0.0 % | 290.0 | 3074 | 14.0 | 3.0 | 7.4 | 9.0 | 11.0 | — | 0.00 | 0.00 | 0.02 | — | 5.3 | 4.6 | 4.7 | — |
| greedy | 15.5 % | 0.0 % | 251.9 | 2660 | 14.0 | 3.0 | 7.6 | 9.3 | 11.9 | — | 0.00 | 0.00 | 0.04 | — | 5.4 | 4.8 | 5.5 | — |
| fast | 13.0 % | 0.0 % | 258.4 | 3332 | 11.0 | 0.0 | 8.4 | 10.4 | 11.8 | — | 0.00 | 0.00 | 0.02 | — | 4.0 | 4.6 | 4.1 | — |

## How each number is measured

- **Run and stages:** One seed under one policy, capped at 54,000 steps (15 min). Stages are [0, 60), [60, 300), [300, 600) and [600, 900] s; a step at a boundary belongs to the later stage. Stage values are over the runs alive at the stage's start.
- **Survival:** Alive at b if the run's last step came after b, or it reached the cap. A run ending exactly at b is not alive at b.
- **Fire head:** wildFrontX: the rightmost column burning as wildfire. Backburns never count.
- **Spread speed:** Per whole second, the head's advance. Seconds with an advance above FIRE.ROS_CAP, a spot fire or a rubber-band ignition are jumps, excluded; seconds with no wild fire are excluded and counted. Mean per run, with at least 10 seconds counted; the target is on the median run.
- **Chase ratio and speed:** The head's net advance over the stage ÷ the fox's own (ratio), or ÷ the time lived in it (m/s). No value when the run lived under 10 s in the stage, the fox didn't advance, or there was no wild fire at either end.
- **Fire gap:** fox.x − wildFrontX per step: median and p10 per run, over steps with wild fire; the target is on the median run.
- **Heat:** fox.heat every step, pooled over every lived step in the stage: mean, p90 (readings rounded to 0.001), and the share of steps at or above FOX.HEAT_WARN.
- **End-of-run heat:** Runs that end in heat only, by the stage they ended in: fox.heat over the last 10 s of lived steps (fewer if the run was shorter), pooled like stage heat. Warning time: from the first step of the last unbroken stretch at or above FOX.HEAT_WARN to the last step, per run; 0 if the last step was below it. The target is on the median run over all stages; fewer than 20 heat deaths gets no verdict.
- **Decisions:** An option arriving: an entity's first step within 35 m ahead of the fox, once per id. Arrivals on one step are one moment; a gap is between consecutive moments, in the later moment's stage, pooled. Per minute: arrivals ÷ minutes lived, pooled. The quiet tail is from the last moment to the run's end.
- **First arrivals:** Time of the first animal, ember and terrain refuge arrival in the first minute, per run. allThree: the share of seeds with all three.
- **Refuge spacing:** next.x0 − prev.x1 over consecutive stream and rock refuges generated up to the furthest any policy reached on the seed, pooled. A pair is in the stage in which the autopilot fox first reached the earlier refuge.
- **Variety:** Each seed's arrival tokens before 300 s; the first six are its opening. Modal and distinct shares, Shannon entropy ÷ log2(min(N, 11^6)), and mean pairwise edit distance.
- **Verdicts:** Bounds are inclusive and compared at display precision. Fewer than 20 entrants, or values, gets no verdict, except survival.
- **Definitions object:** {"RECORD_VERSION":3,"CAP_STEPS":54000,"STAGE_STARTS":[0,60,300,600],"SURVIVAL_AT":[60,300,600,900],"MIN_ENTRANTS":20,"MIN_SPREAD_SECONDS":10,"MIN_CHASE_S":10,"WORTH_K":2,"VARIETY_WINDOW_S":300,"VARIETY_PREFIX":6,"HEAT_BIN":0.001,"END_HEAT_S":10,"HALF_Q":0.5,"LOW_Q":0.1,"HIGH_Q":0.9,"BAND_M":500,"CURVE_STEP_S":10,"CURVE_TABLE_STEP_S":60,"TOP_OPENINGS":5,"HEADLINE_GAPS":5,"DIGITS":{"pct":1,"speed":1,"ratio":2,"heat":2,"s":1,"m":0,"count":1,"perMin":1,"entropy":2,"edit":2},"PCT":100,"MINUTE_S":60}

- docs/design/systems.md §3.11 (the targets)
- docs/milestones/m13/pm-spec.md (criteria and layout)
- docs/milestones/m13/architecture.md §3 (definitions)
