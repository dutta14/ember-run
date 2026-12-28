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
- **Read the trail:** draw jumpable branches across the running line, with a clear silhouette and visible ground contact in both Three.js and Pixi. Keep decorative logs off that line. Use the existing jump action on keyboard, touch and one-button controls. The obstacle must still read without color or camera effects.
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
- **2D fallback:** the rules are the same. The view stays side-on and shows the relative wind cue.
- **Determinism:** the route and the wind projection are pure and seeded. GOLDEN is re-pinned in its own commit, and the seed sweep re-runs against M13's curve, including decision variety, because heading is a new source of it.

- **Where they come from:** grab one at the edge of a fire, or pick up a glowing ember that the wind carried ahead.
- **Carrying:** an ember lasts about 14 seconds. Water puts it out.
- **Dropping:** it lights the ground under you if there's fuel there. If there's no fuel, the ember stays in your mouth.


## 3.6 Heat, stamina, smoke
- **Heat:** rises near flames and falls when you're clear of them. When it maxes out, the run ends.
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

*To be specified in M13 — Difficulty curve.* The intended feel of a run over time, written as targets the seed sweep can measure: fire head speed, the fox's heat, time between meaningful decisions (the next stream, ember or animal), and refuge spacing, for each stage of a run (first minute, minutes 2–5, 5–10, 10+). M14 — Trail obstacles and jump feel and M15 — First-minute onboarding use the first-minute targets; biomes (M17–M19) and weather (M20) are tuned to the same curve.
