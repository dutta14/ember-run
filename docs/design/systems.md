# Systems: movement, fire, embers, heat, scoring, audio, accessibility

[← Game design](../GAME_DESIGN.md) · Section numbers match the original single-file design doc, so references like "GAME_DESIGN §3.4" still point here.

Animals are in [animals.md](animals.md), refuges in [refuges.md](refuges.md), and biomes and weather in [world.md](world.md).

## 3.0 Controls

The current bindings. The title screen shows the same list (`title.controls.kbd` in `src/copy.ts`).

| Action | Keyboard | Touch |
| --- | --- | --- |
| Push ahead | → or D | — (the fox runs on its own) |
| Brake / walk back | ← or A | Hold **Brake** |
| Jump (hold to leap) | Space, ↑ or W | Tap anywhere (hold to leap) |
| Dash (uses stamina) | Shift | **Dash** |
| Drop a carried ember (pickup is automatic) | E | **Drop** |
| Sound on or off | M | Settings |
| Pause | Esc or P | ‖ (top right) |

The game pauses automatically when the tab is hidden.

## 3.1 Movement (the fox)
- The fox runs on its own with momentum. → pushes harder; ← brakes, then walks back slowly. Walking back is risky but sometimes worth it to grab an ember.
- **Jump:** a tap is a short hop; holding gives a long leap. A short grace window makes late presses still count.
- **Dash:** a burst of speed that costs stamina.
- **Slope:** going uphill slows you down and speeds the fire up; downhill does the reverse.
- **Water:** landing in a stream soaks you, which gives a few seconds of immunity to flames. It also puts out any ember you're carrying.

<a id="311-trail-obstacles-and-jump-feel-m14"></a>
### 3.1.1 M14 — Trail obstacles and jump feel

**Goal:** make the first jump satisfying on its own, before the player needs to understand fire or rescues. Give the player a reason to jump, not another button to learn.

- **First encounter:** put a low fallen branch across a flat stretch of pine trail, in clear view within the first five seconds of the test route. A tap at cruise speed clears it. If you do nothing or clip it, the fox scrambles over with a small, brief loss of speed and resumes running. No hard stop, damage, dropped ember or scattered followers from the obstacle itself. A collision never costs more than one slowdown per crossing.
- **Second encounter:** put the same kind of branch near a gentle crest. A tap clears it and lands safely; a well-timed hold carries you farther onto the downhill and preserves more speed. Start with carry and landing recovery, not an artificial speed boost or a combo system. Tune input response and the tap/hold distinction before adding landing sound and animation.
- **Read the trail:** draw jumpable branches across the running line, with a clear silhouette and visible ground contact in the 3D view, on every tier. Keep decorative logs off that line. Use the existing jump action on keyboard, touch and one-button controls. The obstacle must still read without color or camera effects.
- **Keep rescues fair:** leave clear approach and landing space. Keep branches out of water, refuge approaches and required ember-pickup paths. Followers traverse them without extra follower input or losses; trail obstacles do not affect fuel, fire spread or refuge rules. No chains of mandatory jumps in this milestone.
- **One source of truth:** place the obstacles in seeded simulation data using an independent RNG stream. The simulation owns their spans, clearance and slowdown; both renderers draw those same placements via the asset registry. In M16 — Authored core content, the procedural branch model can be swapped without changing its gameplay dimensions. Obstacle-free scenarios retain their existing movement and seed results.
- **Verify before onboarding:** compare a short plain stretch with the obstacle stretch, without fire pressure or prompts. Watch whether first-time players spot and clear the branch, choose to jump again, and recognize that the longer jump lands differently. Use headless tests for clear, clip and no-input traversal; verify readability and controls in both renderers. M15 — First-minute onboarding brings the proven sequence into the live first run; M28 — Game feel still owns the broader game-feel pass.

## 3.2 Fire
- **Fuel layers:** every 1 m slice of ground has three layers of fuel that can burn: grass and ground litter, shrubs, and treetops. Fire climbs from grass into shrubs and from shrubs into the treetops.
- **Spread:** fire spreads to neighboring slices. It moves faster downwind, uphill and through dry fuel, and slower into the wind, downhill and through wet fuel. A gap of about 3 m with nothing to burn stops it, and so does water.
- **Crown fire:** once the treetops burn, the fire throws spot fires ahead downwind. That means danger can appear in front of you, not just behind.
- **Pressure (the director):** the game keeps the fire close enough to matter. If you get too far ahead, new fires start behind you, carried on the wind. If a gap stops the fire, it jumps the gap a few seconds later.
- **Getting harder over distance:** wind strength, dryness and how often crown fires happen all increase the further you go.
- **Backburns are their own kind of fire:** lower and slower, easier to control, and they never throw spot fires. This makes your own fire predictable.

### 3.2.1 Heading and world wind (M15.7)

*Owner, 2026-12-27: "I don't want it always moving left to right, the camera could be in different angles making it feel that the path is north east or north or others, not just east." Chosen scope: look **and** rules.*

- **The rules stay on a line.** The fox, animals, fire and terrain still live on one track measured in metres. What's new is a seeded **heading** for every point on it: the compass direction the trail runs there.
- **The route:** heading comes from its own seeded stream, so existing streams don't shift. Bends are gentle (at most about 45° per 100 m). The trail runs straight through refuges and through M15's seeded first minute. Over a run the heading wanders across at least three compass directions, but it never points straight into the wind for long.
- **The wind is fixed to the world:** it has a compass direction and a strength. The existing gusts, lulls, wind changes and growth over distance keep working on the strength, and a wind change (world.md §3.8) now turns the direction.
  - **Along the trail:** strength × cos(wind direction − heading) is the wind every existing rule reads: spread, backing fires, spot fires, the director and heat exposure. A tailwind (wind blowing the way you're running) drives the fire at your back faster; turn across it and the chase eases. The kernel's `wind` stays one number per position, so no system changes shape.
  - **Across the trail:** the rest of the wind moves smoke and sways vegetation sideways. In M15.7 it's visual only; whether it fans the fire's flank is a physics-consultant call for M17's fuel tables.
- **The heading must be felt, not read (owner, 2026-12-27):** *"not just a compass reading NE, NW, but actually the camera feeling like that"*. Nothing on the HUD names a compass direction; the direction comes from the scene: the camera, a visible trail running into the distance, and world-fixed landmarks (a far peak, the sun and shadows) that swing across the screen as the trail turns.
- **Reading it:** the HUD's wind cue shows the wind relative to the trail (behind, across or ahead), not as a compass arrow. The camera shows a bend early enough to plan around it, and a bend that will put the wind behind you is signalled the way wind changes are: leaves and smoke turn.
- **Camera (3D):** reference: the owner's screenshot from *Endling: Extinction is Forever* (2026-12-27; a fox running along a dock at night, described here, not committed): the dock runs from bottom-left up into the screen, the camera is high and looks down about 25–30° so the path's direction shows on the ground, and posts, a sign and grass pass in the foreground. A camera and composition reference only; Endling's faceted look is what D13 replaced. It follows the trail and swings up to about 55–60° from side-on, and rises as it swings, tilting down about 25–30° (from today's 8°), eased with critical damping. The trail then runs visibly into the distance: heading north-east, the fox runs diagonally up and into the screen, not across it. The higher view keeps the fire behind the fox in sight. It still never looks straight up or down the trail in play, because the fire would hide behind the fox and jumps couldn't be timed.
- **Camera choice first:** M15.7 opens with a phone test of three rigs (35°/8° as first specified, 50°/20°, 60°/30°); the owner picks one before the rest is built. The numbers above are the expected pick, not a fixed limit.
- **The trail is visible:** a worn path on the ground that curves on ahead into the distance, so a bend shows early. Foreground posts, trunks and grass (the M16.1 layer) pass between the camera and the fox for depth. Head-on or overhead views are kept for D2's refuge moments. Reduced motion holds the angle within about 10°. The sun is world-fixed too, so shadows and light shift as you turn.
- **Determinism:** the route and the wind projection are pure and seeded. GOLDEN is re-pinned in its own commit, and the seed sweep re-runs against M13's curve, including decision variety, because heading is a new source of it.

- **Where they come from:** grab one at the edge of a fire, or pick up a glowing ember that the wind carried ahead.
- **Carrying:** an ember lasts about 14 seconds. Water puts it out.
- **Dropping:** it lights the ground under you if there's fuel there. If there's no fuel, the ember stays in your mouth.


## 3.6 Heat, stamina, smoke
- **Heat:** rises near flames and falls when you're clear of them. When it maxes out, the run ends.
- **Radiant pre-heat (M13.5):** heat also builds as the wildfire head closes in from behind, so a heat death is seen coming. Within `FOX.PRE_HEAT_RANGE` (14 m) of the head the fox gains heat at up to `FOX.PRE_HEAT_GAIN` (1.7 per second), a linear ramp from nothing at 14 m to the full rate once the head is level with it. Pre-heat alone never lifts heat past `FOX.PRE_HEAT_CEIL` (0.8, just over the 0.75 warning), so only contact with the flames kills, and pre-heat alone doesn't arm a close call (`CLOSE_CALL_HIGH` 0.85). None while soaked, or while the fox stands in the shelter zone of a refuge that hasn't failed (a rock's crack mouth, a stream's or meadow's span; §3.5). Backburns never count ([M13.5 decisions 36, 37, 41](../milestones/m13.5/decisions.md)).
- **Close calls:** getting back to safety when your heat is almost maxed earns a bonus.
- **Stamina:** spent on dashes. Smoke slows how fast it recovers.
- **Smoke:** cuts how far you can see. This comes in a later milestone.

## 3.7 Scoring and progression
- **Saved animals:** each saved animal scores 100 × (1 + distance in km), using where its refuge was.
- **Bonuses:** +250 for a refuge protected by a backburn, +50 per close call, and +1 per meter.
- **Levels:** three goals each, saved between sessions, just like Alto. Level 1:
  - Save 3 rabbits in one run.
  - Protect a refuge with a backburn.
  - Run 800 m.
- **M27 — The end of the season:** finishing all ten levels arms a finale run; the season-breaking rain ends it and leads into Zen mode. Runs themselves stay endless. See [modes.md §3.12.2](modes.md#3122-the-end-of-normal-mode-m27).
- **Unlockable characters:**

| Character | Playstyle | Unlocks |
| --- | --- | --- |
| Fox | Balanced | From the start |
| Hare | The fastest, but only one animal can follow it | Complete level 3 (M25 — Levels and unlocks) |
| Crow | Glides and drops embers from the air; can't lead deer | Complete level 5 (M25) |
| Badger | Slow, but digs firebreaks instead of burning them | Complete level 7 (M26 — Badger) |

The hedgehog is a follower, not a character: it starts appearing in runs after level 2. Details in §3.7.1.

<a id="371-levels-goals-and-unlocks-m25m26"></a>
### 3.7.1 Levels, goals and unlocks (M25–M26)

**Goal:** give players a reason to come back that also teaches them the game, and pay it off with something that changes how they play, not a cosmetic. Like Alto: goals drive progress, and characters are the reward. No currency, purchases or grind (D5).

**How levels work**
- Ten levels of three goals each (30 goals). Only the current level's three goals are active, and they stay done across runs, as level 1 does today. Finishing all three completes the level.
- Goals can complete mid-run (announced as today). The level-complete moment and any unlock are shown on the run-over screen, never mid-run.
- Every goal can be completed **as the fox**. No goal requires a particular character, so a player who never switches can still finish the season (M27). Goals are written about outcomes ("Protect 2 refuges in one run"), so they count for every character: a refuge protected by a badger's dug line counts as protected.
- Goals mix three kinds: single-run feats, lifetime totals, and one-off firsts. Any goal should be reachable in about three runs by a player who has completed the levels before it. Distances and counts follow the M13 difficulty curve, which tunes the drafts below.
- After an unlock, the next level includes one goal the new arrival makes natural (but the fox can still do).

**When things unlock: early, then every second level**

| Level | Theme | Goals (draft; the M25 PM finalises them against the M13 curve) | Completing it unlocks |
| --- | --- | --- | --- |
| 1 | First rescues (built) | Save 3 rabbits in one run · Protect a refuge with a backburn · Run 800 m | — |
| 2 | Read the land | Bank a rock-outcrop refuge · Save a deer · Run 1,200 m | **Hedgehog** (follower) |
| 3 | Every kind of help | Save a hedgehog · Bank a burnt-meadow refuge you burned yourself · Carry 2 owlets to safety in one run | **Hare** |
| 4 | Timing | Bank a refuge less than 5 s before the fire reaches it · Cross into a new biome · Save 25 animals in total | — |
| 5 | New ground | Bank a refuge outside the pine forest · Save 8 animals in one run · Make 3 close calls in one run | **Crow** |
| 6 | Fire from above | Protect 2 refuges in one run · Protect a refuge during a wind change · Bank a refuge at night | — |
| 7 | The long run | Cross two biome boundaries in one run · Save 3 species in one run · Run 2,500 m | **Badger** (M26) |
| 8 | Hold the line | Protect 2 refuges in one run without your own fire scattering an animal · Save 12 animals in one run · Bank a refuge during a weather event | — |
| 9 | Mastery | Protect 3 refuges in one run · Bank a pond refuge · Save 75 animals in total | — |
| 10 | The last of the season | Run 4,000 m · Save 5 species in one run · Score 15,000 in one run | Arms the finale (M27) |

Why this order: rewards come quickly at first (levels 2 and 3) to hook returning players, then every second level. The hedgehog comes first because it's forgiving and arrives as runs get longer. The hare follows once players have banked every refuge type, since its single follower only pays off if you can time a bank; level 4's timing goal is where it shines. The crow comes after players have seen a second biome, because aerial embers are the most different way to play, and level 6 asks for the protected refuges it makes easier. The badger arrives at level 7, so players get three full levels with it (8–10) plus the finale; level 8's goal of protecting refuges without your own fire scattering an animal is natural for a dug line, which has no flames.

**What the unlock feels like**
- **Run-over reveal:** "Level 3 complete", then a small card: the hare's portrait, its name and its one-line playstyle, with two actions: *Run as the hare* (starts the next run as it) and *Keep the fox*. Shown once per unlock. For the hedgehog, the card says it will now appear in the forest.
- **Title:** once a second character is unlocked, a quiet character picker appears under the prompt (a labelled radio group; arrow keys and touch). Before that it isn't shown, so the minimal title (M3.6) stays minimal. The last choice is remembered.
- **Goals flyout:** shows the current level's goals and one line about the next unlock ("Next: the hare, after level 3"). Locked characters are never shown as a grid of silhouettes.
- **Accessibility:** the reveal is announced politely, focus moves to the card's primary action, and the reveal respects reduced motion.

**The characters' rules** (a `CHARACTERS` rules table; the M25/M26 PM and physics consultant tune numbers)
- **Hare:** about 15% faster cruise, longer jumps. **One follower** at a time, of any ground species (rabbit, deer or hedgehog) or one carried owlet. Same heat and ember rules as the fox. The play: travel light, time each refuge, and bank more often.
- **Crow:** walks slowly on the ground; holding jump flaps up, and releasing glides down slowly. Flapping costs stamina. It picks up embers like the fox; **E drops the ember from the air**, which falls and lights where it lands, so backburns can be lit from beyond the flames. Heat rises over flames and in thick smoke, so flying doesn't make it safe. Rabbits and hedgehogs follow its ground track; **deer won't follow a crow**; it carries at most one owlet. Landing in water doesn't soak it.
- **Badger (M26):** about 20% slower, up to 6 followers. **Can't carry embers** (automatic pickup is off). **Holding E digs** a strip of turned soil as it walks slowly, removing ground and shrub fuel. A dug strip of about 3 m stops ground and shrub fire like a gap, with no flames, so it can never escape; crown fire can still throw sparks across it. Digging is slower than lighting a backburn, which is the trade-off. Dug soil reads as dark, turned earth in both renderers.

**Determinism and data**
- A run's setup becomes explicit: `{ seed, character, unlockedFollowers }`. The same setup always gives the same run. Fox runs with no unlocked followers keep the current GOLDEN; each new character gets its own pinned seed test. Hedgehog placement uses its own RNG stream.
- Characters and goals are data: `CHARACTERS` (speed, jump, followers allowed, species it can lead, ember mode: carry, air-drop or dig, unlock level) and a `LEVELS` table replacing `LEVEL_1_OBJECTIVES`. Adding a character is a table entry plus its asset row.
- **Unlocks are derived, not stored:** a character or follower is unlocked when the player's level is past its `unlockLevel`. The save adds `level`, `selectedCharacter` and `unlocksSeen` (to show each reveal once). M25 defines level 7 with the badger as its reward but ships without the badger entry; when M26 adds it, anyone already past level 7 has it on their next load and sees the reveal on the title. Players migrating with all level-1 goals done start at level 2.
- `?character=` with `?debug=1` starts a run as any character, for tests.

**Out of scope:** currency or purchases, skins or cosmetics, character-specific goals, switching character mid-run, and per-character leaderboards. Zen mode uses the selected character's walk (modes.md §3.12.1).


## 3.9 Audio
- **Music:** built from layers that are added as the fire gets closer: calm, then tense, then urgent.
- **Sounds:** crackle, roar, wind, water, footsteps, an animal call when one joins, a gentle chime when a refuge banks, and a soft scatter sound when animals run off.

## 3.10 Accessibility
- **Visual settings:** a reduced-flash mode, and the reduced-motion setting is respected.
- **Telling things apart:** safe and dangerous ground are told apart by shape and brightness, never by red vs green alone.
- **Controls:** a one-button mode, full keyboard use, and touch controls with large targets.
- **Screen readers:** important events are announced politely.

## 3.11 Difficulty curve

**Status: provisional until the owner approves at the M13 report preview ([M13 decision 14](../milestones/m13/decisions.md)).** Every number below is a target for the intended game, drafted in [M13's PM spec](../milestones/m13/pm-spec.md). The M13 seed sweep records where the build sits against each one; it doesn't tune the game. M14 — Trail obstacles and jump feel and M15 — First-minute onboarding use the first-minute targets; biomes (M17–M19) and weather (M20) are tuned to the whole curve, and M15.7 and M20.2 re-run the sweep against it. M13.5 — Tune the first minutes to the curve tuned the first minute and minutes 2–5 to these targets ahead of M17–M20, through registry values plus one sim rule, the radiant pre-heat with refuge cover (§3.6; [M13.5 decisions 36, 41](../milestones/m13.5/decisions.md)); its frozen [report](../milestones/m13.5/report/report.md) shows where the build sits after it (25 of 32 targeted rows within; the Measured column below stays M13's).

**The intended feel.** The first minute is learnable: the fire is smoke and glow behind you, one thing arrives at a time, in teaching order (animal, ember, refuge), and nobody who follows the rules dies there. Minutes 2–5 find the rhythm of the core loop (GAME_DESIGN §2, 30–90 s per refuge): the fire is close enough to matter, and a heat warning is rare enough to teach something. Minutes 5–10 are under pressure: the fire runs at about the fox's cruise, choices come faster and refuges sit further apart. Minute 10 on is a mastery stage: the fire matches a cruising fox, so only pushing, dashing, water and backburns keep you ahead, and about half of rule-following runs should get there. A run lasts 5–15 minutes (GAME_DESIGN §2). Every stage stays winnable by play: no fire outruns a pushing fox (10.5 m/s), and no stretch goes without a choice.

**How to read the tables.**

- **Reference player:** M9.95's fair `autopilot` (it holds → all the time, so its pace is about 10.3 m/s; M9.95's 200 seeds averaged 3,082 m in at most 300 s). Stages are by time, so at that pace they start at about 0, 600, 3,100 and 6,200 m. The report prints the distance at each stage's entry beside it ([M13 decision 10](../milestones/m13/decisions.md)), so a slower or faster player can read the curve by distance.
- **Which number a target is compared with** ([M13 decision 25](../milestones/m13/decisions.md)): survival is a share of runs. Heat, decision gaps and refuge spacing are **pooled** over every step, gap or refuge pair in the stage. Fire speeds, the fire gap, spot counts and first-arrival times are computed **per run**, and the target applies to the median across runs. Decisions per minute is all arrivals in the stage ÷ all minutes alive in it. Variety and the `allThree` row are shares of seeds. A stage with fewer than 20 runs alive gets no verdict.
- **Fox speeds the targets are set against** (`src/config/rules/fox.ts`): cruise 8.5 m/s, pushed 10.5, dash peak 13.5; `FIRE.ROS_CAP` 14 m/s; heat radius 6 m; `FOX.HEAT_WARN` 0.75.
- **Pressure today stops rising inside pine** (`DIRECTOR`): dryness reaches its floor at 2,400 m and wind its maximum at 3,500 m; only spotting keeps climbing. So at the reference pace the pressure the 5–10 and 10+ stages ask for has to come from biomes (every ~1.5 km, M17–M19) and weather (M20), not from the current ramps.
- Metric definitions are in [M13 architecture §3](../milestones/m13/architecture.md) and the PM spec §3.C. The **Measured** column is M13's sweep at `a6aee48` (every value as at `f8d6ab3`; `a6aee48` adds the heat-death row), seeds 1–200 (`node scripts/m13-sweep.mjs`): the reference player's value and its verdict (within, above, below, or no data when no run entered the stage); `idle60` is the hands-off baseline's. Pairs read median · p10 (or p90) as in the Metric column.

### Stage 1: the first minute (0–60 s)

| ID | Metric | Target | Why | Measured |
| --- | --- | --- | --- | --- |
| `spread` | Fire head spread speed, jumps excluded (m/s) | 2.5–5.5 | Well under cruise (8.5), so a new player who stops for a rabbit or fluffs a jump still has room to learn | 7.6 (above) |
| `chase` | Chase ratio: fire head's net advance ÷ the fox's own (per run) | 0.40–0.80 | The gap opens in the first minute: the fire is a presence behind you, not yet a threat | 0.94 (above) |
| `gap` | Fire gap, fox to wild head (m): median · p10 | 30–80 · ≥ 15 | Smoke and glow at your back, never flames at your heels; p10 stays well outside the 6 m heat radius | 54 · 29 (within) |
| `spots` | Spot fires per run in the stage | ≤ 1 | Surprises come after the rules are learnt; spotting already fades in over 250 m | 7.0 (above) |
| `heatMean` | Heat, mean | ≤ 0.05 | A player who follows the rules barely sees the heat move | 0.00 (within) |
| `heatP90` | Heat, p90 | ≤ 0.15 | Even a mistake stays far from the warning | 0.00 (within) |
| `heatWarn` | Share of time at or above `HEAT_WARN` | ≤ 0.5 % | Nobody sees the heat warning in the first minute unless they run into flames | 0.0 % (within) |
| `firstAnimal` | First joinable animal arrives (s) | ≤ 10 | Teaching order starts with someone to protect (M15: the frozen rabbit) | 1.9 (within) |
| `firstEmber` | First ember that matters arrives (s) | ≤ 25 | The tool comes second, once you have a reason to use it | 8.0 (within) |
| `firstRefuge` | First terrain refuge arrives (s) | 12–30 | Close enough to bank within the minute (M15's exit test), far enough for the lesson before it | 12.3 (within) |
| `allThree` | Seeds where an animal, an ember and a refuge all arrive in the stage | ≥ 90 % | The whole loop is on offer in every first minute | 100.0 % (within) |
| `gapMedian` | Time between decisions, median (s) | 5–12 | One thing at a time: time to notice each choice before the next | 5.3 (within) |
| `gapP90` | Time between decisions, p90 (s) | ≤ 18 | No long empty stretch while the player is still learning what matters | 10.2 (within) |
| `gapMax` | Longest time between decisions (s) | ≤ 25 | A new player is never left running with nothing to do | 17.3 (within) |
| `perMin` | Decisions per minute | 4–8 | Enough to learn the loop, few enough to read each one | 10.0 (above) |
| `firstRefugeAt` | First terrain refuge's near edge, measured from the fox's start (m) | 120–200 | About 15–25 s of running: the first bank fits inside the minute | 160 (within) |
| `spacing` | Refuge spacing, edge to edge (m): median | 150–260 | Close enough that a failed first bank can be retried at once | 300 (above) |
| `alive60` | Autopilot runs alive at 60 s | ≥ 99 % | The first minute is learnable: following the rules never ends a run there | 100.0 % (within) |
| `idle60` | Hands-off runs alive at 60 s | ≥ 90 % | The fox runs on its own; a hesitant first-time player shouldn't die before they've started (M15) | 78.0 % (below) |

### Stage 2: minutes 2–5 (60–300 s)

| ID | Metric | Target | Why | Measured |
| --- | --- | --- | --- | --- |
| `spread` | Fire head spread speed, jumps excluded (m/s) | 4.0–7.5 | Still under cruise: running keeps you ahead, and every stop to bank costs ground you can win back | 9.5 (above) |
| `chase` | Chase ratio | 0.85–1.00 | The director holds the fire with you: it matters, but it doesn't gain on a player who keeps moving | 1.02 (above) |
| `gap` | Fire gap (m): median · p10 | 20–50 · ≥ 8 | Close enough to see and hear, outside the heat radius except after a mistake | 23 · 12 (within) |
| `heatMean` | Heat, mean | 0.08–0.20 | Pressure is felt: heat moves on most refuge approaches, then cools | 0.00 (below) |
| `heatP90` | Heat, p90 | 0.30–0.55 | Brushes with the fire happen, each one readable | 0.00 (below) |
| `heatWarn` | Share of time at or above `HEAT_WARN` | 0.5–3 % | A warning is rare enough to teach something; close calls (0.85 → 0.5) become possible | 0.1 % (below) |
| `gapMedian` | Time between decisions, median (s) | 5–10 | The core loop (30–90 s) holds three to six choices | 4.6 (below) |
| `gapP90` | Time between decisions, p90 (s) | ≤ 15 | The rhythm has no lulls long enough to autopilot through | 12.5 (within) |
| `gapMax` | Longest time between decisions (s) | ≤ 25 | Flow: never more than a breath without a choice | 19.4 (within) |
| `perMin` | Decisions per minute | 6–10 | Rising from the first minute, still one at a time | 10.7 (above) |
| `spacing` | Refuge spacing (m): median · p10 · p90 | 220–320 · ≥ 180 · ≤ 380 | One loop per refuge: gather, pick up, backburn and bank in about 20–40 s at the reference pace | 298 · 237 · 366 (within) |
| `alive300` | Autopilot runs alive at 300 s | 75–95 % | A rule-following player reaches the middle of a 5–15 minute run; a few don't | 46.0 % (below) |

### Stage 3: minutes 5–10 (300–600 s)

| ID | Metric | Target | Why | Measured |
| --- | --- | --- | --- | --- |
| `spread` | Fire head spread speed, jumps excluded (m/s) | 6.0–9.0 | Around cruise: you have to push to gain ground, and reading wind and slope starts to pay | 11.7 (above) |
| `chase` | Chase ratio | 0.90–1.00 | The fire keeps pace; losing ground is now possible, gaining it takes play | 1.04 (above) |
| `gap` | Fire gap (m): median · p10 | 15–35 · ≥ 5 | The fire is in view most of the time; p10 sits at the edge of the heat radius | 12 · 5 (below) |
| `heatMean` | Heat, mean | 0.15–0.30 | Heat is a constant companion, not a crisis | 0.02 (below) |
| `heatP90` | Heat, p90 | 0.45–0.70 | Most runs brush the warning now and then | 0.00 (below) |
| `heatWarn` | Share of time at or above `HEAT_WARN` | 2–6 % | Close calls are part of the game; the warning still means "act now" | 0.7 % (below) |
| `gapMedian` | Time between decisions, median (s) | 4–8 | Pressure rises by asking more often, not only by burning faster | 4.7 (within) |
| `gapP90` | Time between decisions, p90 (s) | ≤ 12 | No stretch long enough to stop thinking | 11.6 (within) |
| `gapMax` | Longest time between decisions (s) | ≤ 20 | Under pressure, an empty stretch feels like a bug | 17.3 (within) |
| `perMin` | Decisions per minute | 8–12 | Dense enough to force trade-offs: not every choice can be taken | 11.0 (within) |
| `spacing` | Refuge spacing (m): median · p90 | 260–360 · ≤ 450 | Refuges spread out, so the ember and a self-made meadow matter; never more than about 45 s at the reference pace | 290 · 358 (within) |
| `alive600` | Autopilot runs alive at 600 s | 30–60 % | About half of rule-following runs reach the mastery stage; the median run is about 10 minutes | 0.0 % (below) |

### Stage 4: minute 10 on (600 s to the 15-minute cap)

| ID | Metric | Target | Why | Measured |
| --- | --- | --- | --- | --- |
| `spread` | Fire head spread speed, jumps excluded (m/s) | 7.5–10.0 | At or above cruise but below a pushing fox (10.5): only play keeps you ahead, and play always can | — (no data) |
| `chase` | Chase ratio | 0.95–1.00 | The fire matches you; every stop is paid for | — (no data) |
| `gap` | Fire gap (m): median · p10 | 10–30 · ≥ 3 | Flames at the edge of the frame; a misjudged jump puts you in the heat | — · — (no data) |
| `heatMean` | Heat, mean | 0.25–0.40 | Mastery means managing heat all the time | — (no data) |
| `heatP90` | Heat, p90 | 0.60–0.85 | Regular brushes with the warning | — (no data) |
| `heatWarn` | Share of time at or above `HEAT_WARN` | 5–12 % | Up to about one second in eight on the edge: a mastery stage, not a death sentence | — (no data) |
| `gapMedian` | Time between decisions, median (s) | 3–7 | The densest stage; a 3 s floor keeps each choice readable ("simple to play") | — (no data) |
| `gapP90` | Time between decisions, p90 (s) | ≤ 10 | Constant engagement | — (no data) |
| `gapMax` | Longest time between decisions (s) | ≤ 15 | No rest except the ones the player makes (a banked refuge) | — (no data) |
| `perMin` | Decisions per minute | 9–14 | More offers than a player can take; choosing what to skip is the skill | — (no data) |
| `spacing` | Refuge spacing (m): median · p90 | 300–420 · ≤ 500 | Shelter is scarce, so backburned meadows and the carried ember earn their place; never more than about 50 s at the reference pace | — · — (no data) |
| `aliveCap` | Autopilot runs alive at the 900 s cap | 5–25 % | The cap is reachable but rare: runs end, and the ones that don't are mastery | 0.0 % (below) |

### End of a run: heat deaths (provisional)

Every run ends in heat, so the last seconds of a run are the moment the curve is felt most ([M13 decision 46](../milestones/m13/decisions.md)). Over every run of the reference player that ends in heat, in any stage: the report also shows heat over the last 10 s (mean, p90, share at or above `HEAT_WARN`) by the stage the run ended in, without targets. Warning time runs from the first step of the last unbroken stretch at or above `HEAT_WARN` to the run's last step. Provisional per decision 46(a): proposed by the architect, not yet approved by the owner.

| ID | Metric | Target | Why | Measured |
| --- | --- | --- | --- | --- |
| `warnS` | Warning time before a heat death, median run (s) | ≥ 3 | The player must see it coming: a heat death after at least 3 s of warning is a choice the player made, not a surprise | 0.3 (below) |

### Decision variety (first 300 s)

Two runs on different seeds should ask for different decisions, not just show different scenery (owner, 2026-12-27, from the outside review). Measured on the reference player's ordered decision sequence in its first 300 s, over its first six decisions, with the 11-token alphabet of [M13 decision 27](../milestones/m13/decisions.md) (stream and rock, each tagged *worth* and *pressed* or not; animal; owlet; ember). Seeds 1–200; the one-off 1,000-seed run confirms. M15 seeds only the first-ever run, which the sweep doesn't include.

| ID | Metric | Target | Why | Measured |
| --- | --- | --- | --- | --- |
| `modal` | Share of seeds on the most common first-6 sequence | ≤ 10 % | At most one seed in ten opens the same way, so a player can't learn one opening | 55.0 % (above) |
| `distinct` | Distinct first-6 sequences ÷ seeds | ≥ 60 % | Most seeds open differently | 7.5 % (below) |
| `entropy` | Shannon entropy of first-6 sequences ÷ log2(min(N, 11^6)) | ≥ 0.80 | Variety is spread across many openings, not a few common ones plus noise | 0.29 (below) |
| `edit` | Mean pairwise edit distance between first-6 sequences (of 6) | ≥ 3.0 | Two seeds differ in at least half of their first six decisions: different choices, not reordered scenery | 0.86 (below) |
