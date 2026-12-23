# Systems: movement, fire, embers, heat, scoring, audio, accessibility

[← Game design](../GAME_DESIGN.md) · Section numbers match the original single-file design doc, so references like "GAME_DESIGN §3.4" still point here.

Animals are in [animals.md](animals.md), refuges in [refuges.md](refuges.md), and biomes and weather in [world.md](world.md).

## 3.1 Movement (the fox)
- The fox runs on its own with momentum. → pushes harder; ← brakes, then walks back slowly. Walking back is risky but sometimes worth it to grab an ember.
- **Jump:** a tap is a short hop; holding gives a long leap. A short grace window makes late presses still count.
- **Dash:** a burst of speed that costs stamina.
- **Slope:** going uphill slows you down and speeds the fire up; downhill does the reverse.
- **Water:** landing in a stream soaks you, which gives a few seconds of immunity to flames. It also puts out any ember you're carrying.

## 3.2 Fire
- **Fuel layers:** every 1 m slice of ground has three layers of fuel that can burn: grass and ground litter, shrubs, and treetops. Fire climbs from grass into shrubs and from shrubs into the treetops.
- **Spread:** fire spreads to neighboring slices. It moves faster downwind, uphill and through dry fuel, and slower into the wind, downhill and through wet fuel. A gap of about 3 m with nothing to burn stops it, and so does water.
- **Crown fire:** once the treetops burn, the fire throws spot fires ahead downwind. That means danger can appear in front of you, not just behind.
- **Pressure (the director):** the game keeps the fire close enough to matter. If you get too far ahead, new fires start behind you, carried on the wind. If a gap stops the fire, it jumps the gap a few seconds later.
- **Getting harder over distance:** wind strength, dryness and how often crown fires happen all increase the further you go.
- **Backburns are their own kind of fire:** lower and slower, easier to control, and they never throw spot fires. This makes your own fire predictable.

## 3.3 Embers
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
- **The end of the season (M6):** finishing all ten levels arms a finale run; the season-breaking rain ends it and leads into Zen mode. Runs themselves stay endless. See [modes.md §3.12.2](modes.md#3122-the-end-of-normal-mode-m6).
- **Unlockable characters:**

| Character | Playstyle |
| --- | --- |
| Fox | Balanced |
| Badger | Slow, but digs firebreaks instead of burning them (M6.2) |
| Crow | Glides and drops embers from the air; can't lead deer (M6) |
| Hare | The fastest, but only one animal can follow it (M6) |


## 3.9 Audio
- **Music:** built from layers that are added as the fire gets closer: calm, then tense, then urgent.
- **Sounds:** crackle, roar, wind, water, footsteps, an animal call when one joins, a gentle chime when a refuge banks, and a soft scatter sound when animals run off.

## 3.10 Accessibility
- **Visual settings:** a reduced-flash mode, and the reduced-motion setting is respected.
- **Telling things apart:** safe and dangerous ground are told apart by shape and brightness, never by red vs green alone.
- **Controls:** a one-button mode, full keyboard use, and touch controls with large targets.
- **Screen readers:** important events are announced politely.

## 3.11 Difficulty curve

*To be specified in M4.96i.* The intended feel of a run over time, written as targets the seed sweep can measure: fire head speed, the fox's heat, time between meaningful decisions (the next stream, ember or animal), and refuge spacing, for each stage of a run (first minute, minutes 2–5, 5–10, 10+). Biomes (M5–M5.2) and weather (M5.3) are tuned to this curve, not separately.
