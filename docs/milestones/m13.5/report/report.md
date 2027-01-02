# Ember Run difficulty curve: sweep report

Build 1c9696e · seeds 1–200 (200) · cap 15 min · policies autopilot, baseline, random, cautious, greedy, fast · definitions 10bcb61d

Targets are provisional until the owner approves them (M13 decision 14).

## Where the build sits

Verdicts on 60 target rows, judged on autopilot except idle60 (baseline): within 29 · above 12 · below 8 · too few runs 10 · no data 1.

- The first minute, spread (Fire head spread speed, jumps excluded (m/s)): 6.0 vs 2.5–5.5
- The first minute, chase (Chase ratio: fire head's net advance ÷ the fox's own (per run)): 0.94 vs 0.40–0.80
- The first minute, perMin (Decisions per minute): 10.6 vs 4–8
- Minutes 2–5, spread (Fire head spread speed, jumps excluded (m/s)): 8.4 vs 4.0–7.5
- Minutes 2–5, chase (Chase ratio): 1.02 vs 0.85–1.00

## How long runs last

*Runs alive at each stage's end, of 200 seeds per policy*

| Policy | Alive at 60 s | Alive at 300 s | Alive at 600 s | Alive at 900 s | Median end (s) | End causes |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Target (autopilot) | ≥ 99 % | 75–95 % | 30–60 % | 5–25 % | — | — |
| autopilot | 100.0 % (200 of 200) | 88.5 % (177 of 200) | 1.0 % (2 of 200) | 0.0 % (0 of 200) | 370.2 | heat 200 · cap 0 · other 0 |
| baseline | 100.0 % (200 of 200) | 0.0 % (0 of 200) | 0.0 % (0 of 200) | 0.0 % (0 of 200) | 167.0 | heat 200 · cap 0 · other 0 |
| random | 100.0 % (200 of 200) | 60.0 % (120 of 200) | 1.5 % (3 of 200) | 0.0 % (0 of 200) | 317.5 | heat 200 · cap 0 · other 0 |
| cautious | 100.0 % (200 of 200) | 87.0 % (174 of 200) | 0.0 % (0 of 200) | 0.0 % (0 of 200) | 353.2 | heat 200 · cap 0 · other 0 |
| greedy | 100.0 % (200 of 200) | 71.5 % (143 of 200) | 0.0 % (0 of 200) | 0.0 % (0 of 200) | 326.6 | heat 200 · cap 0 · other 0 |
| fast | 100.0 % (200 of 200) | 51.0 % (102 of 200) | 0.0 % (0 of 200) | 0.0 % (0 of 200) | 301.2 | heat 200 · cap 0 · other 0 |

Autopilot: 89 % alive at 300 s, 1 % at 600 s; targets 75–95 % and 30–60 %.

*Share of runs alive (%), every 60 s*

| Time (s) | autopilot | baseline | random | cautious | greedy | fast |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| 0 | 100.0 % | 100.0 % | 100.0 % | 100.0 % | 100.0 % | 100.0 % |
| 60 | 100.0 % | 100.0 % | 100.0 % | 100.0 % | 100.0 % | 100.0 % |
| 120 | 100.0 % | 96.0 % | 100.0 % | 99.0 % | 100.0 % | 100.0 % |
| 180 | 100.0 % | 31.5 % | 98.0 % | 99.0 % | 100.0 % | 99.5 % |
| 240 | 99.0 % | 0.5 % | 83.5 % | 98.0 % | 96.0 % | 90.5 % |
| 300 | 88.5 % | 0.0 % | 60.0 % | 87.0 % | 71.5 % | 51.0 % |
| 360 | 60.5 % | 0.0 % | 31.5 % | 48.0 % | 22.0 % | 11.0 % |
| 420 | 24.0 % | 0.0 % | 13.0 % | 16.0 % | 4.0 % | 1.5 % |
| 480 | 6.5 % | 0.0 % | 6.5 % | 2.5 % | 0.0 % | 1.0 % |
| 540 | 2.5 % | 0.0 % | 2.0 % | 0.0 % | 0.0 % | 0.0 % |
| 600 | 1.0 % | 0.0 % | 1.5 % | 0.0 % | 0.0 % | 0.0 % |
| 660 | 0.0 % | 0.0 % | 0.5 % | 0.0 % | 0.0 % | 0.0 % |
| 720 | 0.0 % | 0.0 % | 0.0 % | 0.0 % | 0.0 % | 0.0 % |
| 780 | 0.0 % | 0.0 % | 0.0 % | 0.0 % | 0.0 % | 0.0 % |
| 840 | 0.0 % | 0.0 % | 0.0 % | 0.0 % | 0.0 % | 0.0 % |
| 900 | 0.0 % | 0.0 % | 0.0 % | 0.0 % | 0.0 % | 0.0 % |

*Distance at each stage's entry (m): median (p10–p90), over the runs that entered it*

| Policy | The first minute | Minutes 2–5 | Minutes 5–10 | Minute 10 on |
| --- | ---: | ---: | ---: | ---: |
| autopilot | 20 (20–20) | 635 (619–651) | 3241 (3195–3300) | 6805 (6792–6817) |
| baseline | 20 (20–20) | 513 (509–516) | — | — |
| random | 20 (20–20) | 706 (682–728) | 3504 (3447–3548) | 6990 (6947–7041) |
| cautious | 20 (20–20) | 596 (567–630) | 3097 (2994–3200) | — |
| greedy | 20 (20–20) | 620 (604–628) | 3139 (3099–3198) | — |
| fast | 20 (20–20) | 797 (792–801) | 3899 (3884–3911) | — |

## The first minute (0–60 s)

*The first minute (0–60 s): 200 of 200 autopilot runs entered; distance at entry 20 (20–20) m*

| ID | Metric | Target | autopilot | Verdict | n | baseline | random | cautious | greedy | fast |
| --- | --- | --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| spread | Fire head spread speed, jumps excluded (m/s) | 2.5–5.5 | 6.0 | ▲ above | 200 | 6.1 | 5.9 | 5.8 | 5.9 | 6.5 |
| chase | Chase ratio: fire head's net advance ÷ the fox's own (per run) | 0.40–0.80 | 0.94 | ▲ above | 195 | 0.93 | 0.93 | 0.94 | 0.95 | 0.94 |
| gap | Fire gap, fox to wild head (m): median · p10 | 30–80 · ≥ 15 | 67 · 42 | ✓ within | 200 | 59 · 38 | 67 · 42 | 65 · 41 | 60 · 40 | 65 · 44 |
| spots | Spot fires per run in the stage | ≤ 1 | 1.0 | ✓ within | 200 | 1.0 | 0.0 | 1.0 | 1.0 | 1.0 |
| heatMean | Heat, mean | ≤ 0.05 | 0.00 | ✓ within | 719800 | 0.00 | 0.00 | 0.00 | 0.00 | 0.00 |
| heatP90 | Heat, p90 | ≤ 0.15 | 0.00 | ✓ within | 719800 | 0.00 | 0.00 | 0.00 | 0.00 | 0.00 |
| heatWarn | Share of time at or above HEAT_WARN | ≤ 0.5 % | 0.0 % | ✓ within | 719800 | 0.0 % | 0.0 % | 0.0 % | 0.0 % | 0.0 % |
| firstAnimal | First joinable animal arrives (s) | ≤ 10 | 1.9 | ✓ within | 200 | 2.2 | 1.9 | 1.9 | 1.9 | 1.3 |
| firstEmber | First ember that matters arrives (s) | ≤ 25 | 8.0 | ✓ within | 200 | 8.0 | 8.0 | 8.0 | 8.0 | 7.9 |
| firstRefuge | First terrain refuge arrives (s) | 12–30 | 12.3 | ✓ within | 200 | 15.0 | 11.2 | 12.3 | 13.0 | 9.6 |
| allThree | Seeds where an animal, an ember and a refuge all arrive in the stage | ≥ 90 % | 100.0 % | ✓ within | 200 | 100.0 % | 100.0 % | 100.0 % | 100.0 % | 100.0 % |
| gapMedian | Time between decisions, median (s) | 5–12 | 5.3 | ✓ within | 1921 | 6.3 | 4.2 | 5.3 | 5.4 | 3.7 |
| gapP90 | Time between decisions, p90 (s) | ≤ 18 | 9.9 | ✓ within | 1921 | 11.1 | 8.7 | 10.9 | 9.9 | 8.1 |
| gapMax | Longest time between decisions (s) | ≤ 25 | 18.8 | ✓ within | 1921 | 17.5 | 16.1 | 20.5 | 17.8 | 14.2 |
| perMin | Decisions per minute | 4–8 | 10.6 | ▲ above | 200 | 9.0 | 12.9 | 10.2 | 10.4 | 13.7 |
| firstRefugeAt | First terrain refuge's near edge, measured from the fox's start (m) | 120–200 | 160 | ✓ within | 200 | 160 | 160 | 160 | 160 | 160 |
| spacing | Refuge spacing, edge to edge (m): median | 150–260 | 253 | ✓ within | 431 | 253 | 253 | 253 | 253 | 253 |
| alive60 | Autopilot runs alive at 60 s | ≥ 99 % | 100.0 % | ✓ within | 200 | 100.0 % | 100.0 % | 100.0 % | 100.0 % | 100.0 % |
| idle60 | Hands-off runs alive at 60 s | ≥ 90 % | 100.0 % (baseline) | ✓ within | 200 | 100.0 % | 100.0 % | 100.0 % | 100.0 % | 100.0 % |
| **Reported, no target** | | | | | | | | | | |
| chaseSpeed | Chase speed, fire head net advance (m/s, median per run) | — | 9.6 |  | 195 | 7.6 | 10.7 | 9.1 | 9.4 | 12.2 |
| rubberBands | Rubber-band ignitions per run (median) | — | 4.0 |  | 200 | 1.0 | 4.0 | 3.0 | 4.0 | 6.0 |
| noFire | No-fire seconds (all runs) | — | 383.0 |  | 200 | 119.0 | 1774.0 | 379.0 | 197.0 | 16.0 |
| quietTail | Quiet tail, last decision to the run's end (s): median · longest | — | — · — |  | 0 | — · — | — · — | — · — | — · — | — · — |

## Minutes 2–5 (60–300 s)

*Minutes 2–5 (60–300 s): 200 of 200 autopilot runs entered; distance at entry 635 (619–651) m*

| ID | Metric | Target | autopilot | Verdict | n | baseline | random | cautious | greedy | fast |
| --- | --- | --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| spread | Fire head spread speed, jumps excluded (m/s) | 4.0–7.5 | 8.4 | ▲ above | 200 | 7.2 | 7.3 | 8.0 | 8.4 | 9.5 |
| chase | Chase ratio | 0.85–1.00 | 1.02 | ▲ above | 184 | 1.07 | 1.03 | 1.02 | 1.02 | 1.02 |
| gap | Fire gap (m): median · p10 | 20–50 · ≥ 8 | 35 · 12 | ✓ within | 200 | 42 · 14 | 48 · 14 | 35 · 14 | 35 · 12 | 46 · 14 |
| heatMean | Heat, mean | 0.08–0.20 | 0.08 | ✓ within | 2841402 | 0.06 | 0.05 | 0.03 | 0.10 | 0.06 |
| heatP90 | Heat, p90 | 0.30–0.55 | 0.36 | ✓ within | 2841402 | 0.13 | 0.03 | 0.00 | 0.44 | 0.17 |
| heatWarn | Share of time at or above HEAT_WARN | 0.5–3 % | 2.4 % | ✓ within | 2841402 | 5.1 % | 3.1 % | 1.4 % | 3.8 % | 4.1 % |
| gapMedian | Time between decisions, median (s) | 5–10 | 4.3 | ▼ below | 8867 | 6.6 | 3.7 | 4.4 | 4.6 | 4.2 |
| gapP90 | Time between decisions, p90 (s) | ≤ 15 | 11.8 | ✓ within | 8867 | 15.8 | 10.1 | 12.4 | 12.3 | 11.6 |
| gapMax | Longest time between decisions (s) | ≤ 25 | 19.7 | ✓ within | 8867 | 23.9 | 18.1 | 22.8 | 21.1 | 25.5 |
| perMin | Decisions per minute | 6–10 | 11.3 | ▲ above | 200 | 8.0 | 13.1 | 10.8 | 10.8 | 11.3 |
| spacing | Refuge spacing (m): median · p10 · p90 | 220–320 · ≥ 180 · ≤ 380 | 250 · 194 · 306 | ✓ within | 1995 | 250 · 194 · 306 | 250 · 194 · 306 | 250 · 194 · 306 | 250 · 194 · 306 | 250 · 194 · 306 |
| alive300 | Autopilot runs alive at 300 s | 75–95 % | 88.5 % | ✓ within | 200 | 0.0 % | 60.0 % | 87.0 % | 71.5 % | 51.0 % |
| **Reported, no target** | | | | | | | | | | |
| chaseSpeed | Chase speed, fire head net advance (m/s, median per run) | — | 11.1 |  | 184 | 8.9 | 11.9 | 10.6 | 10.7 | 13.2 |
| spots | Spot fires per run (median) | — | 41.0 |  | 200 | 6.0 | 27.0 | 44.0 | 35.0 | 50.0 |
| rubberBands | Rubber-band ignitions per run (median) | — | 6.0 |  | 200 | 2.0 | 8.0 | 5.0 | 5.0 | 8.0 |
| noFire | No-fire seconds (all runs) | — | 3063.0 |  | 200 | 1185.0 | 15170.0 | 3881.0 | 2735.0 | 636.0 |
| quietTail | Quiet tail, last decision to the run's end (s): median · longest | — | 3.8 · 10.5 |  | 23 | 4.2 · 22.8 | 3.6 · 14.0 | 3.9 · 20.3 | 3.4 · 12.4 | 3.3 · 14.1 |

## Minutes 5–10 (300–600 s)

*Minutes 5–10 (300–600 s): 177 of 200 autopilot runs entered; distance at entry 3241 (3195–3300) m*

| ID | Metric | Target | autopilot | Verdict | n | baseline | random | cautious | greedy | fast |
| --- | --- | --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| spread | Fire head spread speed, jumps excluded (m/s) | 6.0–9.0 | 10.5 | ▲ above | 167 | — | 8.4 | 9.8 | 10.7 | 11.3 |
| chase | Chase ratio | 0.90–1.00 | 1.02 | ▲ above | 158 | — | 1.02 | 1.02 | 1.02 | 1.04 |
| gap | Fire gap (m): median · p10 | 15–35 · ≥ 5 | 13 · 10 | ▼ below | 177 | — · — | 19 · 6 | 14 · 7 | 12 · 8 | 13 · 7 |
| heatMean | Heat, mean | 0.15–0.30 | 0.38 | ▲ above | 965684 | — | 0.13 | 0.21 | 0.40 | 0.30 |
| heatP90 | Heat, p90 | 0.45–0.70 | 0.80 | ▲ above | 965684 | — | 0.73 | 0.80 | 0.80 | 0.80 |
| heatWarn | Share of time at or above HEAT_WARN | 2–6 % | 22.0 % | ▲ above | 965684 | — | 9.6 % | 14.0 % | 26.2 % | 25.1 % |
| gapMedian | Time between decisions, median (s) | 4–8 | 4.2 | ✓ within | 3153 | — | 3.8 | 4.5 | 4.3 | 4.1 |
| gapP90 | Time between decisions, p90 (s) | ≤ 12 | 11.1 | ✓ within | 3153 | — | 10.4 | 11.8 | 11.8 | 10.5 |
| gapMax | Longest time between decisions (s) | ≤ 20 | 19.0 | ✓ within | 3153 | — | 17.3 | 21.0 | 19.2 | 22.9 |
| perMin | Decisions per minute | 8–12 | 11.8 | ✓ within | 177 | — | 12.9 | 11.1 | 11.4 | 11.7 |
| spacing | Refuge spacing (m): median · p90 | 260–360 · ≤ 450 | 247 · 305 | ▼ below | 592 | 247 · 305 | 247 · 305 | 247 · 305 | 247 · 305 | 247 · 305 |
| alive600 | Autopilot runs alive at 600 s | 30–60 % | 1.0 % | ▼ below | 200 | 0.0 % | 1.5 % | 0.0 % | 0.0 % | 0.0 % |
| **Reported, no target** | | | | | | | | | | |
| chaseSpeed | Chase speed, fire head net advance (m/s, median per run) | — | 12.0 |  | 158 | — | 11.9 | 11.5 | 11.8 | 13.2 |
| spots | Spot fires per run (median) | — | 21.0 |  | 177 | — | 12.5 | 20.5 | 9.0 | 10.0 |
| rubberBands | Rubber-band ignitions per run (median) | — | 1.0 |  | 177 | — | 2.0 | 0.0 | 0.0 | 0.0 |
| noFire | No-fire seconds (all runs) | — | 1211.0 |  | 177 | 0.0 | 4795.0 | 1228.0 | 499.0 | 90.0 |
| quietTail | Quiet tail, last decision to the run's end (s): median · longest | — | 2.7 · 16.4 |  | 175 | — · — | 2.8 · 14.9 | 3.0 · 15.1 | 2.6 · 12.0 | 3.3 · 23.8 |

## Minute 10 on (600 s to the cap)

*Minute 10 on (600 s to the cap): 2 of 200 autopilot runs entered; distance at entry 6805 (6792–6817) m*

| ID | Metric | Target | autopilot | Verdict | n | baseline | random | cautious | greedy | fast |
| --- | --- | --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| spread | Fire head spread speed, jumps excluded (m/s) | 7.5–10.0 | 12.2 | n < 20 | 1 | — | 10.3 | — | — | — |
| chase | Chase ratio | 0.95–1.00 | 1.27 | n < 20 | 1 | — | 1.06 | — | — | — |
| gap | Fire gap (m): median · p10 | 10–30 · ≥ 3 | 11 · 4 | n < 20 | 2 | — · — | 12 · 4 | — · — | — · — | — · — |
| heatMean | Heat, mean | 0.25–0.40 | 0.46 | n < 20 | 1495 | — | 0.21 | — | — | — |
| heatP90 | Heat, p90 | 0.60–0.85 | 0.80 | n < 20 | 1495 | — | 0.80 | — | — | — |
| heatWarn | Share of time at or above HEAT_WARN | 5–12 % | 31.8 % | n < 20 | 1495 | — | 18.9 % | — | — | — |
| gapMedian | Time between decisions, median (s) | 3–7 | 4.1 | n < 20 | 7 | — | 4.5 | — | — | — |
| gapP90 | Time between decisions, p90 (s) | ≤ 10 | 9.4 | n < 20 | 7 | — | 9.9 | — | — | — |
| gapMax | Longest time between decisions (s) | ≤ 15 | 12.6 | n < 20 | 7 | — | 11.8 | — | — | — |
| perMin | Decisions per minute | 9–14 | 16.9 | n < 20 | 2 | — | 13.1 | — | — | — |
| spacing | Refuge spacing (m): median · p90 | 300–420 · ≤ 500 | — · — | — no data | 0 | — · — | — · — | — · — | — · — | — · — |
| aliveCap | Autopilot runs alive at the 900 s cap | 5–25 % | 0.0 % | ▼ below | 200 | 0.0 % | 0.0 % | 0.0 % | 0.0 % | 0.0 % |
| **Reported, no target** | | | | | | | | | | |
| chaseSpeed | Chase speed, fire head net advance (m/s, median per run) | — | 14.9 |  | 1 | — | 11.7 | — | — | — |
| spots | Spot fires per run (median) | — | 5.0 |  | 2 | — | 8.0 | — | — | — |
| rubberBands | Rubber-band ignitions per run (median) | — | 0.0 |  | 2 | — | 1.0 | — | — | — |
| noFire | No-fire seconds (all runs) | — | 0.0 |  | 2 | 0.0 | 71.0 | 0.0 | 0.0 | 0.0 |
| quietTail | Quiet tail, last decision to the run's end (s): median · longest | — | 2.4 · 3.5 |  | 2 | — · — | 4.1 · 5.8 | — · — | — · — | — · — |

## Refuge spacing by distance

*Terrain refuge spacing, edge to edge (m), per 500 m band of the earlier refuge; the same for every policy*

| Band (m) | Pairs | Median | p10 | p90 |
| --- | ---: | ---: | ---: | ---: |
| 0–500 | 383 | 253 | 195 | 311 |
| 500–1000 | 356 | 252 | 194 | 310 |
| 1000–1500 | 372 | 256 | 192 | 306 |
| 1500–2000 | 384 | 249 | 191 | 303 |
| 2000–2500 | 387 | 245 | 195 | 305 |
| 2500–3000 | 380 | 251 | 195 | 307 |
| 3000–3500 | 373 | 247 | 197 | 304 |
| 3500–4000 | 297 | 246 | 194 | 302 |
| 4000–4500 | 199 | 244 | 188 | 305 |
| 4500–5000 | 94 | 246 | 194 | 308 |
| 5000–5500 | 45 | 257 | 202 | 299 |
| 5500–6000 | 24 | 256 | 191 | 297 |
| 6000–6500 | 13 | 256 | 201 | 291 |
| 6500–7000 | 6 | 234 | 198 | 304 |
| 7000–7500 | 2 | 274 | 242 | 305 |

## Heat at the end of a run

*Runs that end in heat: the fox's heat over their last 10 s, by the stage they ended in*

| Policy | Ended in | Heat deaths | Mean heat | p90 heat | At or above warning | Warning time (s), median | p10–p90 |
| --- | --- | ---: | ---: | ---: | ---: | ---: | ---: |
| autopilot | Minutes 2–5 | 23 | 0.64 | 0.80 | 58.8 % | 5.6 | 3.0–9.1 |
| autopilot | Minutes 5–10 | 175 | 0.68 | 0.80 | 65.0 % | 6.0 | 3.0–10.6 |
| autopilot | Minute 10 on | 2 | 0.64 | 0.80 | 43.6 % | 4.0 | 2.9–5.0 |
| autopilot | All stages | 200 | 0.68 | 0.80 | 64.1 % | 5.8 | 3.0–10.5 |
| baseline | Minutes 2–5 | 200 | 0.33 | 0.80 | 32.0 % | 2.3 | 1.0–6.8 |
| baseline | All stages | 200 | 0.33 | 0.80 | 32.0 % | 2.3 | 1.0–6.8 |
| random | Minutes 2–5 | 80 | 0.43 | 0.80 | 39.3 % | 2.9 | 1.7–6.1 |
| random | Minutes 5–10 | 117 | 0.41 | 0.80 | 37.7 % | 2.9 | 1.6–6.5 |
| random | Minute 10 on | 3 | 0.61 | 0.81 | 58.3 % | 3.0 | 2.5–8.0 |
| random | All stages | 200 | 0.42 | 0.80 | 38.7 % | 2.9 | 1.6–6.5 |
| cautious | Minutes 2–5 | 26 | 0.45 | 0.80 | 43.7 % | 3.7 | 2.1–6.8 |
| cautious | Minutes 5–10 | 174 | 0.52 | 0.80 | 52.0 % | 4.7 | 2.9–8.2 |
| cautious | All stages | 200 | 0.51 | 0.80 | 50.9 % | 4.6 | 2.8–8.2 |
| greedy | Minutes 2–5 | 57 | 0.62 | 0.80 | 59.3 % | 5.0 | 3.0–10.0 |
| greedy | Minutes 5–10 | 143 | 0.64 | 0.80 | 59.5 % | 5.0 | 2.6–9.3 |
| greedy | All stages | 200 | 0.63 | 0.80 | 59.4 % | 5.0 | 2.6–9.5 |
| fast | Minutes 2–5 | 98 | 0.60 | 0.80 | 62.7 % | 5.2 | 3.2–10.3 |
| fast | Minutes 5–10 | 102 | 0.61 | 0.80 | 62.8 % | 5.3 | 3.3–10.3 |
| fast | All stages | 200 | 0.61 | 0.80 | 62.7 % | 5.2 | 3.3–10.3 |
| **Judged** | | | | | | | |
| Target (autopilot) | All stages |  |  |  |  | warnS ≥ 3 |  |
| Verdict (autopilot) | All stages |  |  |  |  | ✓ within |  |

## Decision variety (first 300 s)

*Decision variety over each policy's first-6 openings (first 300 s)*

| Policy | N | Modal share | Distinct share | Entropy | Edit distance | Fewer than 6 |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Target (autopilot) | — | ≤ 10 % | ≥ 60 % | ≥ 0.80 | ≥ 3.0 | — |
| autopilot | 200 | 53.0 % | 5.0 % | 0.29 | 1.05 | 0 |
| random | 200 | 41.0 % | 7.0 % | 0.31 | 1.06 | 0 |
| baseline | 200 | 58.0 % | 6.0 % | 0.29 | 1.07 | 0 |
| Verdict (autopilot) |  | ▲ above | ▼ below | ▼ below | ▼ below |  |

*Most common openings: autopilot*

| Rank | Opening | Seeds | Share |
| --- | --- | ---: | ---: |
| 1 | animal → ember → stream → animal → owlet → animal | 106 | 53.0 % |
| 2 | animal → ember → stream+worth → animal → owlet → animal | 28 | 14.0 % |
| 3 | animal → ember → stream+worth → animal → owlet → ember | 18 | 9.0 % |
| 4 | animal → ember → stream → animal → owlet → ember | 16 | 8.0 % |
| 5 | animal → ember → stream → animal → owlet → stream+worth | 15 | 7.5 % |

*Most common openings: random*

| Rank | Opening | Seeds | Share |
| --- | --- | ---: | ---: |
| 1 | animal → ember → stream → animal → owlet → ember | 82 | 41.0 % |
| 2 | animal → ember → stream → animal → owlet → animal | 70 | 35.0 % |
| 3 | animal → ember → stream+worth → animal → owlet → ember | 9 | 4.5 % |
| 4 | animal → ember → stream+worth → animal → owlet → animal | 8 | 4.0 % |
| 5 | animal → ember → stream → animal → ember → owlet | 7 | 3.5 % |

*Most common openings: baseline*

| Rank | Opening | Seeds | Share |
| --- | --- | ---: | ---: |
| 1 | animal → ember → stream+worth → animal → owlet → animal | 116 | 58.0 % |
| 2 | animal → ember → stream+worth → animal → owlet → ember | 20 | 10.0 % |
| 3 | animal → ember → stream → animal → owlet → animal | 18 | 9.0 % |
| 4 | animal → ember → stream+worth → animal → owlet → stream+worth | 11 | 5.5 % |
| 5 | animal → ember → stream → ember → animal → owlet | 10 | 5.0 % |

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
| autopilot | 88.5 % | 1.0 % | 370.2 | 4069 | 20.0 | 6.0 | 6.0 | 8.4 | 10.5 | 12.2 | 0.00 | 0.08 | 0.38 | 0.46 | 5.3 | 4.3 | 4.2 | 4.1 |
| cautious | 87.0 % | 0.0 % | 353.2 | 3718 | 19.0 | 5.0 | 5.8 | 8.0 | 9.8 | — | 0.00 | 0.03 | 0.21 | — | 5.3 | 4.4 | 4.5 | — |
| greedy | 71.5 % | 0.0 % | 326.6 | 3441 | 19.0 | 4.0 | 5.9 | 8.4 | 10.7 | — | 0.00 | 0.10 | 0.40 | — | 5.4 | 4.6 | 4.3 | — |
| fast | 51.0 % | 0.0 % | 301.2 | 3888 | 12.0 | 0.0 | 6.5 | 9.5 | 11.3 | — | 0.00 | 0.06 | 0.30 | — | 3.7 | 4.2 | 4.1 | — |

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
