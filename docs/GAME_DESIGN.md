# Ember Run: Game Design

This is the source of truth for the whole game. We build it one milestone at a time. Each milestone has a clear exit test, and we don't start the next one until it passes.

---

## 1. The idea

A fox runs ahead of a wildfire through a forest. Along the way it gathers animals and leads them to places the fire can't reach. It can also use the fire itself: it carries embers in its mouth and burns a gap in the forest so the main fire has nothing left to burn when it arrives.

- **Feel:** it moves and looks like Alto's Adventure, with the strategy of a fire-management game layered on top.
- **Tone:** hopeful and calm, never grim. No animal is ever shown dying. Lost animals run off; the fox's run ends when the heat turns it back.

### Pillars

Every feature has to serve at least one of these.

1. **Flow.** Running, jumping and landing feel smooth and fast, and a good line rewards you with speed.
2. **Reading the fire.** The fire follows rules you can learn: wind, slope, how dry the fuel is, and the treetops. Getting better means reading it sooner.
3. **Using the fire.** Your most powerful tool is the thing chasing you. Backburning is the signature move.
4. **Somebody to protect.** The animals following you are why you're there. Saving them is the score, and losing them hurts a little.
5. **Atmosphere.** Light, smoke, color and sound tell you how close danger is before any number does.

---

## 2. The core loop

**Moment to moment (seconds):** run, jump, dodge spot fires, keep your heat down.

**Loop (30–90 s):** spot animals → gather them → find the next stream → grab an ember → backburn just before the stream → land in the stream so the animals shelter → keep running → the fire reaches the stream and dies against the burnt gap → the refuge is **banked**.

**Run (5–15 min):** the forest gets drier, the wind gets stronger and the fire gets faster the further you go. The run ends when the heat turns you back. Your score is the animals saved, multiplied by how far you got.

**Long term (days):** levels of three goals each, unlockable characters with different playstyles, new biomes, and Zen mode.

---

## 3. Systems

### 3.1 Movement (the fox)
- The fox runs on its own with momentum. → pushes harder; ← brakes, then walks back slowly. Walking back is risky but sometimes worth it to grab an ember.
- **Jump:** a tap is a short hop; holding gives a long leap. A short grace window makes late presses still count.
- **Dash:** a burst of speed that costs stamina.
- **Slope:** going uphill slows you down and speeds the fire up; downhill does the reverse.
- **Water:** landing in a stream soaks you, which gives a few seconds of immunity to flames. It also puts out any ember you're carrying.

### 3.2 Fire
- **Fuel layers:** every 1 m slice of ground has three layers of fuel that can burn: grass and ground litter, shrubs, and treetops. Fire climbs from grass into shrubs and from shrubs into the treetops.
- **Spread:** fire spreads to neighboring slices. It moves faster downwind, uphill and through dry fuel, and slower into the wind, downhill and through wet fuel. A gap of about 3 m with nothing to burn stops it, and so does water.
- **Crown fire:** once the treetops burn, the fire throws spot fires ahead downwind. That means danger can appear in front of you, not just behind.
- **Pressure (the director):** the game keeps the fire close enough to matter. If you get too far ahead, new fires start behind you, carried on the wind. If a gap stops the fire, it jumps the gap a few seconds later.
- **Getting harder over distance:** wind strength, dryness and how often crown fires happen all increase the further you go.
- **Backburns are their own kind of fire:** lower and slower, easier to control, and they never throw spot fires. This makes your own fire predictable.

### 3.3 Embers
- **Where they come from:** grab one at the edge of a fire, or pick up a glowing ember that the wind carried ahead.
- **Carrying:** an ember lasts about 14 seconds. Water puts it out.
- **Dropping:** it lights the ground under you if there's fuel there. If there's no fuel, the ember stays in your mouth.

### 3.4 Followers (animals)
- **Following:** an animal joins when you run past it, then follows your exact path a moment behind you. Up to 6 can follow at once.
- **Scattering:** if an animal stays in flames or heavy heat for too long, it runs off and is lost.

| Animal | Behavior | When |
| --- | --- | --- |
| Rabbit | Fast but fragile | M1 (built) |
| Owlet | You carry it, so you move slower. Two at most. | Later |
| Deer | Can't make big jumps, but tramples brush into a small firebreak | Later |
| Hedgehog | Slow but tough; rolls through small flames | Idea |

### 3.5 Refuges
- **Types:** streams now; rock clearings, ponds and burnt meadows later.
- **States:** idle → sheltering → banked (saved) or failed (the animals scatter).
- **When a refuge fails:** if it gets too hot, because trees right at the bank burn hard, the animals scatter.
- **When a refuge banks:** once all the ground to its left has burnt and the fire has passed.
- **Why backburning matters:** a backburn 8–25 m before the stream removes the fuel near the bank. That's how a dangerous refuge becomes safe. The main strategy depends on this.

### 3.6 Heat, stamina, smoke
- **Heat:** rises near flames and falls when you're clear of them. When it maxes out, the run ends.
- **Close calls:** getting back to safety when your heat is almost maxed earns a bonus.
- **Stamina:** spent on dashes. Smoke slows how fast it recovers.
- **Smoke:** cuts how far you can see. This comes in a later milestone.

### 3.7 Scoring and progression
- **Saved animals:** each saved animal scores 100 × (1 + distance in km), using where its refuge was.
- **Bonuses:** +250 for a refuge protected by a backburn, +50 per close call, and +1 per meter.
- **Levels:** three goals each, saved between sessions, just like Alto. Level 1:
  - Save 3 rabbits in one run.
  - Protect a refuge with a backburn.
  - Run 800 m.
- **Unlockable characters:**

| Character | Playstyle |
| --- | --- |
| Fox | Balanced |
| Badger | Slow, but digs firebreaks instead of burning them |
| Crow | Glides and drops embers from the air; can't lead deer |
| Hare | The fastest, but only one animal can follow it |

### 3.8 World
- **Biomes**, changing every ~1.5 km:

| Biome | Character |
| --- | --- |
| Pine forest | Dense treetops |
| Aspen grove | Wetter, slower fire |
| Chaparral hills | Fast grass fire, steep slopes |
| Ridgeline | Strong wind, sparse fuel, big jumps |

- **Day and night:** at night, the fire is the main source of light.
- **Weather:** a wind change is signaled by leaves and smoke turning direction. Dry lightning starts spot fires. Rain arrives at each biome change as a moment of relief.
- **Zen mode:** the burned forest months later. You walk through the regrowth with no fire and no score, and the animals you saved appear there.

### 3.9 Audio
- **Music:** built from layers that are added as the fire gets closer: calm, then tense, then urgent.
- **Sounds:** crackle, roar, wind, water, footsteps, an animal call when one joins, a gentle chime when a refuge banks, and a soft scatter sound when animals run off.

### 3.10 Accessibility
- **Visual settings:** a reduced-flash mode, and the reduced-motion setting is respected.
- **Telling things apart:** safe and dangerous ground are told apart by shape and brightness, never by red vs green alone.
- **Controls:** a one-button mode, full keyboard use, and touch controls with large targets.
- **Screen readers:** important events are announced politely.

---

## 4. Presentation and the open visual question

### 4.1 What M1 looks like today (feedback, 2026-12-19)
Playtest feedback: *"the 2D is not doing justice… I don't see the rabbits going downstream or the fire really."* The screenshots confirm it:

- **The fox and rabbits are tiny.** At 24 px per meter the fox is about 10 px tall and a rabbit is a white speck.
- **The fire is mostly off screen.** The camera shows about 53 m and keeps the fox 35% from the left, so a fire 30–60 m behind is just a glowing strip at the left edge. You never see the forest burn.
- **The best moment in the game happens off screen.** The refuge scrolls away as you run on, so you never see the rabbits shelter or the fire hit the burnt gap.
- **Nothing in the scene shows where the animals are.** Sheltering and banking only appear in the HUD text.

Whatever the art style, these principles fix it:

1. **Show the important moments.** When rabbits shelter, or the fire reaches a sheltering refuge, the camera pulls back or a picture-in-picture view shows it. A banked refuge gets a payoff moment you can see.
2. **The fire has to be big.** Spot fires get their own pull-back. The fire wall gets tall flames, heat shimmer and a churning smoke column that you can see from far away. Burning trees have to look like they're burning.
3. **Characters are big enough to read.** The fox is at least 40 px tall on a laptop screen. Rabbits are visibly animals, with ears and a hop, and you can see them enter the water and huddle there.
4. **The camera adjusts to the action:** it zooms out when the fire is close or something is happening at a refuge, and zooms in for calm running.

### 4.2 Visual direction: decision needed (D1)

| Option | What it is | Pros | Cons |
| --- | --- | --- | --- |
| **A. Better 2D** (PixiJS, keep what we have) | Bigger actors, dynamic camera, light/shader effects, more detailed silhouettes | Least rework; the logic and rendering we have stay | Still flat; it's hard to make fire look spectacular in flat 2D |
| **B. 2.5D with Three.js** (recommended) | The same side-on gameplay with the existing simulation, rendered as a stylized 3D scene. Low-poly forest with depth, real lighting from the fire, volumetric-looking smoke, a camera that can tilt and dolly | Fire lights up the scene, there's real depth and parallax, a much more "modern" look, and the existing simulation is reused unchanged | New renderer (about one milestone), more performance work on phones, models to create |
| **C. Full 3D** | Free camera in a 3D world, with the fire spreading in two dimensions | The most spectacular option | Rewrites the simulation and the core design; a different game |

**Recommendation: B.** The simulation doesn't know how anything is drawn, so the rules, tests and UI carry over. Only `src/render/` gets replaced. This is the payoff of the architecture.

### 4.3 Art direction (applies to every option)
- **Look:** stylized and low-detail, with a smoky sky that gives a sense of distance. Inspired by Alto's palette and by Firewatch's color blocking.
- **Color journey:** cool dawn teal → amber → deep red → smoky violet at night.
- **Fire:** a bright yellow-white core, orange flames and red at the tips. Light from the fire falls on the trees and characters. Embers rise, and burnt trees turn to charcoal with glowing cracks that cool over time.
- **Characters:** simple, readable shapes. The fox's tail flows as it runs, rabbits have ears and a hop, and every character has idle and huddle animations.

---

## 5. Technical architecture

- **Stack:** TypeScript + Vite. PixiJS 8 draws the game today; Three.js would replace it under D1 = B. Solid 1.9 drives the HUD and menus. Tests use Vitest.
- **Fixed-step game logic:** the rules update 60 times a second at a steady rate. Drawing is smoothed between updates. Runs come from a seed, so `?seed=` replays a run exactly. `?debug=1` shows a stats overlay.

| Folder | Responsibility | Rule |
| --- | --- | --- |
| `src/sim/` | Pure game rules: terrain, fire, fox, followers, embers, refuges, director, scoring, world | No DOM, no graphics, no `Math.random`; fully unit-tested |
| `src/render/` | Draws the world | Reads game state only, never changes it |
| `src/ui/` | Solid HUD and screens | Never imports the graphics library |
| `src/game/` | Glue: loop, input, settings, progress | The only layer that connects the others |
| `src/config.ts` | Every number you can tune | Single source of truth |
| `src/copy.ts` | Every on-screen string | No hard-coded text in components |

---

## 6. Roadmap

Every milestone ends playable. Each has an exit test that has to pass before the next one starts.

| # | Milestone | Scope | Exit test |
| --- | --- | --- | --- |
| **M1** ✅ | First playable | One biome, fox, rabbits, streams, fire layers, embers and backburning, heat, score, Level 1 goals, keyboard and touch, 215 tests | Built. **The fun test failed on visuals** (see 4.1) |
| **M1.5** | See the story | Decide D1. Characters big enough to read. A camera that adjusts to the action and pulls back for refuge moments. Visible sheltering, banking and scattering. A big, readable fire | A new player can describe what happened at the refuge without reading the HUD |
| **M2** | Feel | Jump and landing polish, speed lines, screen feedback, first audio pass (fire, wind, footsteps, chimes) | Players want "one more run" |
| **M3** | Depth | Owlet and deer, rock-clearing refuges, wind changes with warnings, smoke that limits visibility | At least 2 different strategies show up in playtests |
| **M4** | World | Four biomes, day/night, weather and rain relief | A 10-minute run feels varied |
| **M5** | Progression | Levels 1–10 of goals, unlocking the Badger and Crow, an end-of-run summary | Players come back for goals |
| **M6** | Atmosphere | Adaptive music, Zen mode, final art pass | It feels like a finished game |
| **M7** | Ship | Installable web app, offline play, GitHub Pages, phone performance at 60 fps, a share card for your score | Public link |

---

## 7. Open decisions

| ID | Question | Recommendation |
| --- | --- | --- |
| D1 | Visual direction: better 2D, 2.5D with Three.js, or full 3D | **2.5D with Three.js** |
| D2 | Should the camera ever leave the fox to show a refuge? | Yes. A short pull-back or a picture-in-picture view, never a full cut |
| D3 | Do saved animals appear later in the run (e.g. cheering at the next refuge)? | Yes in M5. It's an emotional payoff |
| D4 | Is a run endless or a fixed length per biome? | Endless (decided) |
| D5 | Monetization | None. It's a portfolio piece |

## 8. Decision log

- **2026-12-18:** concept chosen (Ember Run), Solid for the UI, side-on camera, endless runs with goals.
- **2026-12-19:**
  - M1 built.
  - A refuge banks only once the ground to its left has burnt (from the PM review).
  - Backburns are their own low-intensity kind of fire.
  - Playtest: the visuals don't sell the story, so M1.5 was added.
