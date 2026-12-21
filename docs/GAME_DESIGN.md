# Ember Run: Game Design

This is the source of truth for the whole game. We build it one milestone at a time. Each milestone has a clear exit test, and we don't start the next one until it passes.

---

## 1. The idea

A fox runs ahead of a wildfire through a forest. Along the way it gathers animals and leads them to places the fire can't reach. It can also use the fire itself: it carries embers in its mouth and burns a gap in the forest so the main fire has nothing left to burn when it arrives.

- **Feel:** it moves and looks like Alto's Adventure, with the strategy of a fire-management game layered on top.
- **Tone:** hopeful and calm, never grim. No animal is ever shown dying. Lost animals run off; the fox's run ends when the heat turns it back.

### North star (owner, 2026-12-20)

> *"One of the main themes of this game is the world building and the nature around it. The game itself is simple, but the depth of the world and the quality of the experience is what should bring people back."*

What this means in practice; it overrides everything else in this doc:
- **Simple to play, deep to be in.** Controls and rules stay few and readable. New mechanics have to earn their place; when in doubt, add depth to the **world** (living nature, places, light, weather, seasons, sound) rather than complexity to the **rules**.
- **The world is the reward.** People come back to see more of it: new biomes, times of day, weather, wildlife going about its life, the forest regrowing (Zen mode). Progression should unlock *places and moments*, not just numbers.
- **Nature is a character.** Ambient life everywhere (birds lifting from the canopy as the fire approaches, deer bounding in the distance, insects in calm meadows, fish in streams), all reacting believably to the fire. The forest has to feel alive *before* it's threatened, so the threat matters.
- **Quality over quantity.** A milestone ships fewer things done beautifully rather than many things done roughly (see D9: polished before public). Every feature needs its look, sound, motion and readability finished, not just its logic.
- **High fidelity is the product (owner, 2026-12-20):**

  > *"The whole design of this app needs to be high fidelity. That is the sole USP of this app, since the game itself is simple."*

  - **Scope:** every visible thing is held to the same bar: animals, world, fire, UI, motion and sound.
  - **No placeholders:** nothing ships looking like a placeholder, a sticker or a children's drawing.
  - **Reference first:** a new asset is judged against the reference photos and the best piece already in the game. A feature that can't reach the bar in its milestone is cut or held back; it doesn't ship rough.
- **The test for every spec:** *does this make the world deeper or the experience better, without making the game harder to understand?* If a feature only adds rules, simplify it or cut it.

### Pillars

Every feature has to serve at least one of these.

1. **Flow.** Running, jumping and landing feel smooth and fast, and a good line rewards you with speed.
2. **Reading the fire.** The fire follows rules you can learn: wind, slope, how dry the fuel is, and the treetops. Getting better means reading it sooner.
3. **Using the fire.** Your most powerful tool is the thing chasing you. Backburning is the signature move.
4. **Somebody to protect.** The animals following you are why you're there. Saving them is the score, and losing them hurts a little.
5. **Atmosphere.** Light, smoke, color and sound tell you how close danger is before any number does.
6. **A living world.** Nature is rich, specific and alive: biomes, wildlife, weather, light and seasons that are worth exploring for their own sake (north star).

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
| Hedgehog | Slow but tough; rolls through small flames | M6 (unlock) |

**Proposed details (owner reviewed, 2026-12-20; the M4 PM and designer finalise them).** M4's goal is that each animal changes *how* you play.
- **Owlet: precious cargo.**
  - **Where:** found on the ground under burning or scorched trees, so you go *toward* danger to grab it.
  - **How it's carried:** on the fox's back, not in the line, so it can't trail behind. Each owlet makes you about 10–15% slower and your jumps shorter. Max 2.
  - **Score:** about 2.5× a rabbit.
  - **Strategy:** grab owlets and accept being slower, or skip them to keep your speed.
- **Deer: a living firebreak.**
  - **Following:** follows like a rabbit but can't clear big jumps. It waits at a gap it can't make, and you find a lower route or come back for it.
  - **Trampling:** flattens brush along the route (clears the shrub layer in a narrow strip), so fire crawls slower there. Weaker than an ember backburn, but free.
  - **Score:** sturdier than rabbits (tolerates more heat), about 2×.
  - **Strategy:** lead deer along a route that makes your firebreak for you.
- **Hedgehog: can't keep up, but can't burn.** *Scheduled for M6 as an unlock (owner, 2026-12-20).*
  - **Speed:** slower than the fox, so the follower line stretches.
  - **Toughness:** curls and rolls through ground and shrub flames unharmed for a few seconds; crown fire or long exposure still scatters it.
  - **Score:** about 1.5×, but it's rarely lost.
  - **Strategy:** slow down to keep the line together, or let it fall behind and trust it.

### 3.5 Refuges
- **Types:** stream (M1, built); rock clearing and burnt meadow (M4); pond (M5.2). Specs below, added 2026-12-20 at the owner's request: *"add details for each of these in the right milestones so that they can be built."*
- **States:** idle → sheltering → banked (saved) or failed (the animals scatter).
- **When a refuge fails:** if it gets too hot, because trees right at the bank burn hard, the animals scatter.
- **When a refuge banks:** once all the ground to its left has burnt and the fire has passed.
- **Why backburning matters:** a backburn 8–25 m before the stream removes the fuel near the bank. That's how a dangerous refuge becomes safe. The main strategy depends on this.

#### 3.5.1 Refuge types: build specs

**What every type shares** (today's stream rules in `src/sim/refuges.ts`, which become the base for all types):
- **Joining:** a refuge holds the follower line when the fox lands on it (grounded, not mid-leap).
- **States:** idle → sheltering → banked or failed.
- **Banking:** banks when the approach (`REFUGE.APPROACH` = 40 m to its left) has fully burnt and nothing has burned within `SAFE_RADIUS` for `CLEAR_TIME`. It also banks via the `fireHeld` rule, or via the `SAFETY_VALVE` (90 s) on current exposure.
- **Failing:** fails when exposure > `FAIL_EXPOSURE` (0.22) for `FAIL_TIME` (0.6 s).
- **Scoring:** 100 × (1 + km) per animal, plus the backburn bonus within `PROTECT_RANGE`.
- **After banking (D6):** animals leave safely away from the fire.

**How to build it:**
- **Code:** add `kind: 'stream' | 'rock' | 'meadow' | 'pond'` to `RefugeDef`. Per-type tuning goes in a new `REFUGE_KINDS` config block. Per-type logic stays in pure functions in `refuges.ts`.
- **Renderer:** 3D draws each kind (`render/three/refuge.ts`); 2D uses a simple flat version.
- **HUD and copy:** keys like `refuge.<kind>.name` in `copy.ts` ("Stream", "Rocks", "Pond", "Burnt ground").
- **Tests:** each kind gets unit tests (banking, failing, capacity, generation determinism) and at least one [E2E] test.

| | **Stream** (built) | **Rock clearing** (M4) | **Burnt meadow** (M4) | **Pond** (M5.2) |
|---|---|---|---|---|
| **Core idea** | Soak in water; the fuel at the bank is the danger | No fuel to burn, but no water to cool you | A refuge *you create* by backburning | The big-haul refuge, hard to reach |
| **Where it comes from** | Terrain generation, every 220–380 m | Terrain generation: replaces about 1 in 3 streams from 600 m onward, never twice in a row | Created by the player: a burnt, no-longer-burning strip ≥ 14 m wide with no water | Terrain generation in wetland and valley biomes (M5), about 1 per biome segment, 14–22 m wide |
| **Capacity** | Follower line (max 6) | Max 4: the rocks are small | Max 6 | Follower line (max 6), same as a stream |
| **What threatens it** | Burning trees at the bank (exposure) | **Radiant heat only.** Banks have no trees within 6 m, so no flame contact, but exposure builds from any fire within 15 m at 1.5× the stream rate. Animals shelter on top, not soaked | **Smoulder heat:** low constant exposure of 0.05/s while the ground is < 20 s since burning. Fails if the wildfire reaches any unburnt pocket inside the strip | Dense brush ring: banks get 1.5× shrub fuel, so a hot approach. Boggy shallows slow the fox to 60% for the last 8 m |
| **How it banks** | Base rules | Base rules (including the 90 s safety valve), plus banking immediately once the fire front passes the rock's right edge | Base rules; the approach counts as burnt by construction. Banks when the wildfire front passes, or after 45 s (shorter valve) | Base rules, with a longer valve of 120 s because it's big |
| **Scoring** | Base | Base × 1.0, plus "Close call" if exposure peaked > 0.18 | Base × 1.2: you built it. Counts toward "Saved by your backburn" | Base |
| **What it adds to play** | — | **Timing:** arrive just ahead of the fire, not early. Pairs with the hare in M6 | **Creation:** backburning becomes refuge-building, not just protection. The advanced move | **A place, not a rule:** the most beautiful refuge, reached through a boggy approach |
| **Visual and readability** | Water, ripples, huddle | Grey granite slabs with lichen and a few hardy grass tufts. Animals crouch on top. A shimmering heat haze grows with exposure | Pale ash ground with black stubble (as M3) and a soft dashed outline once it qualifies, with a one-time "Burnt ground. Safe for now" label. Wisps of smoulder fade as it cools | Wide still water with reeds and lily pads, plus a mud ring around it. Animals swim in the middle |
| **After banking** | Escape downstream (D6) | Animals hop down the far side of the rocks and away right | Animals walk off right across the ash | Animals swim to the far bank and slip into reeds |
| **New sounds** | — | Stone scrape on landing; rising tick of heat | Soft hiss of smoulder | Splash, frogs, reeds |
| **Key tests** | Existing | It can't fail from bank-tree flames; it fails if you wait with fire within 15 m for long enough; it banks when the front passes; it never spawns twice in a row | It qualifies only at ≥ 14 m wide, fully burnt and not burning; an unburnt pocket hit by fire fails it; smoulder decays; the score multiplier; [E2E] backburn → label → shelter → bank | The fox slows in the shallows; the longer valve; spawns only in wetland and valley biomes |

**Open questions for the M4 and M5 PMs** (defaults in brackets):
- Can animals shelter on rocks *and* a burnt meadow in the same run? [yes]
- Does the burnt-meadow refuge need you to *stop* on it, like water? [yes, grounded and standing still for 0.3 s]
- Do pond lily pads count as jumpable platforms? [no, decorative only]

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
| Badger | Slow, but digs firebreaks instead of burning them (M6.2) |
| Crow | Glides and drops embers from the air; can't lead deer (M6) |
| Hare | The fastest, but only one animal can follow it (M6) |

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
  - **Proposed additions for M5.3 (owner approved them as proposals, 2026-12-20):** each changes how you play, and each is announced a few seconds early (sky, sound, HUD) so it's never unfair.
    - **Heat wave:** everything ignites faster, and backburns spread further than you intend. The heat bar fills faster and dashing costs more stamina.
    - **Morning mist:** the ground is a little damper, so fire spreads a bit slower, but you can see less far ahead, so streams and rabbits are harder to spot.
    - **Smoke inversion:** smoke settles low and thick and hides the fire front. You rely on sound and the HUD. Spread is unchanged.
    - **Weather by biome:** e.g. more dry lightning in alpine, more heat waves in dry scrub. No snow or hail; they'd mostly just stop the fire.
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

## 4. Presentation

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

**Fixed in the 2D renderer (M1.5).** This is a stopgap that becomes the 2D fallback once the Three.js renderer lands.

- **Readable characters.** In calm running the camera is zoomed in (1.65× at desktop size, 1.25× on small screens), so the fox is about 46 px tall at 1280×720. Rabbits are bigger, outlined animals with ears, a tail and squash-and-stretch hops.
- **Sheltering is shown in the scene.** Rabbits leave the line, hop down the bank and splash into the water. They huddle there, bobbing, twitching their ears and shivering when it gets hot.
  - Every refuge has a cool light column you can see from a distance, plus a glow at the screen edge for the next stream.
  - A ring on the water warms as the danger rises.
  - Banking shows a bloom, sparkles, cheer hops and a "Safe N" badge.
  - Failing turns the refuge grey and the rabbits scatter and run off.
- **A big fire.**
  - A layered, additive back flame wall, with flames climbing above the tree crowns.
  - Burning crowns glow as they char. Burnt trunks are charcoal with cooling, glowing cracks.
  - A wind-bent smoke plume you can see from far away.
  - Heat shimmer near the front (off under reduced motion), more and longer-lived embers, and spot-fire arcs with a landing flash.
  - Particles are pooled and capped by `FIRE_FX`.
- **Dynamic camera.**
  - Eased zoom and anchor (critically damped, so no popping). The camera pulls back to keep the fire front in frame within 45 m, and for nearby spot fires and the moment rabbits shelter.
  - Under reduced motion the easing is slower, with no shake.
- **Refuge picture-in-picture.** When a refuge holding your rabbits is off screen, a labelled inset (bottom left) renders it live: the huddle, the fire arriving at the burnt gap, then the banked or failed payoff. It hides about 2.5 s after the refuge resolves, and moves clear of the touch controls on phones.
- **Reusable logic.** The framing and inset logic is pure and renderer-agnostic, in `src/render/shared/framing.ts`, so the Three.js renderer can reuse it.

### 4.1b Playtest of the 3D build (owner, 2026-12-19)

> *"The part where the ember is burning something and turning into ash is not understandable, because there is no ash, and we don't see the fire stopping."*
> *"What am I saving in this, vs who goes downstream?"*

**Diagnosis.** The core strategy, backburning, is invisible from start to finish:
1. **Drop.** Dropping an ember starts a few small flames. Nothing tells you that you started a controlled burn, or which way it will spread.
2. **Gap.** Burnt ground barely changes colour. There's no ash, stubble or smoke, so a fuel-free gap doesn't look different from forest.
3. **Stop.** The main fire runs out of fuel at the gap, usually off screen and with no moment marking it. The payoff ("your gap stopped the fire") is never shown.
4. **Goal.** What you're saving (rabbits) and where they are (waiting in the water) isn't clear. "Sheltering until the fire passes" looks like nothing is happening.

**Principle: every step of a backburn has to be readable without the HUD.**
- **Backburn flames look different.** They're low and creeping, with a cooler orange tint, and a short arrow-like flicker shows which way they spread. They're never confused with the wildfire.
- **Burnt ground looks safe.**
  - Grey-white ash, with black stubble where the grass was and smouldering wisps for a few seconds after.
  - Shrubs are reduced to charred stumps.
  - The burnt strip's edges are marked clearly, so you can see the width of the gap.
- **A firebreak is labelled the first time.** A small world-space marker ("Firebreak") appears over the burnt gap once it's wide enough to stop the fire.
- **The fire visibly stops.**
  - When the front reaches burnt ground, its flames gutter and drop, sparks fizzle, and the smoke turns from dark to pale.
  - A one-time callout says "The fire stopped at your firebreak".
  - The camera or inset makes sure this moment is on screen.
- **Rabbits' fate: open question D6** (§7). Either they stay huddled in the water (today), or after sheltering they escape **downstream**, toward the camera along the stream, away from the fire. In that version the backburn keeps their escape route open.

Tracked in M3 (Feel); see `docs/milestones/m3/`.

### 4.2 Visual direction: 2.5D with Three.js (D1, decided 2026-12-19)

We compared three options:

| Option | What it is | Verdict |
| --- | --- | --- |
| A. Better 2D (PixiJS) | Bigger actors, dynamic camera, shader effects | Kept as the **fallback** renderer, not the main look |
| **B. 2.5D with Three.js** | Same side-on gameplay, rendered as a stylized 3D scene | **Chosen** |
| C. Full 3D | Free camera, fire spreading in two dimensions | Rejected: a different game and a rewrite of the rules |

**Why B:** the game rules don't know how anything is drawn, so the simulation, its tests and the whole UI carry over unchanged. Only the renderer is new. In return we get real depth, fire that lights the forest, smoke with volume, and a camera that can move like a film camera.

#### What 2.5D means here

- **Gameplay stays on a line.** The fox, animals, fire and terrain all live on the plane z = 0, exactly where the rules put them (1 unit = 1 m). Nothing in the rules changes.
- **The world gets depth around that line.**
  - Behind it: forest rows and ridges at real distances (5–300 m back). Parallax comes from the camera's perspective instead of being faked.
  - In front of it: a few close trunks and grass clumps that briefly pass between the camera and the fox, for a sense of depth.
- **Camera:**
  - A perspective camera with a narrow field of view (about 30°), looking side-on and tilted down about 8°.
  - Zooming is a dolly: the camera moves closer or further away. It reuses the same framing rules as the 2D camera (§4.1): pull back when the fire is close or a refuge has a moment.
  - Refuge picture-in-picture is a second camera drawing into a corner of the screen.
- **Terrain:** a low-poly ground strip about 6 m deep, built from the rules' heightfield, with flat shading and vertex colors.
  - The ground darkens to ash as it burns.
  - Streams are a real water surface that reflects the fire glow.
- **Trees:** low-poly pines, drawn in bulk with instancing (one draw call for all of them). Each tree has a burn state: alive → burning (glowing from inside, flames up the crown) → charcoal with glowing cracks that cool over about 10 s.
- **Fire:**
  - GPU-driven flame cards and particles, blended additively so they glow, with a bright core and red tips.
  - A small pool of real point lights (4–6) moves to the hottest clusters, so the fire lights the trees, the ground and the fox.
  - Heat shimmer near the front, and bloom on the flames.
- **Smoke:** large soft billboards with a noise shader, lit from below by the fire.
  - Distance fog takes on the smoke color as the fire nears.
  - Together they form a towering smoke column you can see from far away.
- **Light and atmosphere:**
  - A sky light plus a sun whose color follows the color journey in §4.3.
  - The same "fire nearness" value as today drives fog, tint and vignette.
- **Characters:**
  - The fox and rabbit are built in code from simple low-poly shapes at first, with no model files. Animation comes from moving body parts (legs, a segmented flowing tail, rabbit ears and hop squash).
  - Models made in modeling software (glTF files) can replace them later without touching anything else.

#### Renderer contract and fallback

- Both renderers implement one interface: `GameRenderer { init, render(world, alpha), resize, setSettings, destroy }`.
  - `render(world, alpha)` takes `alpha`, the 0–1 fraction between logic updates used to smooth motion (§5).
  - The game loop doesn't know which renderer it's talking to.
- **Choosing a renderer:** Three.js by default. It falls back automatically to the current PixiJS 2D renderer if WebGL2 isn't available or the device is too slow. `?renderer=2d` forces the fallback.
- **Shared code lives outside both renderers:** camera framing, refuge-inset visibility, palette and atmosphere math. Each renderer only draws.

#### Performance budget

| Target | Budget |
| --- | --- |
| Frame rate | 60 fps on a mid-range phone; never below 45 fps |
| Draw calls | ≤ 150 per frame |
| Dynamic lights | ≤ 6 |
| Particles | ≤ 1,500 (GPU) |
| Pixel density | Capped at 1.5× on phones |
| Download | ≤ 350 KB gzip for the Three.js renderer code, loaded only when it's used |

**Quality tiers** are picked automatically by measuring frame time:
- **High:** bloom, heat shimmer, 6 lights.
- **Medium:** no shimmer, 4 lights.
- **Low:** no post-processing, 2 lights, half the particles.

Reduced-motion and reduced-flash settings apply in every tier.

### 4.3 Art direction (applies to every option)
- **Look:** stylized and low-detail, with a smoky sky that gives a sense of distance. Inspired by Alto's palette and by Firewatch's color blocking.
- **Color journey:** cool dawn teal → amber → deep red → smoky violet at night.
- **Fire:** a bright yellow-white core, orange flames and red at the tips. Light from the fire falls on the trees and characters. Embers rise, and burnt trees turn to charcoal with glowing cracks that cool over time.
- **Characters:** simple, readable shapes. The fox's tail flows as it runs, rabbits have ears and a hop, and every character has idle and huddle animations.

---

## 5. Technical architecture

- **Stack:** TypeScript + Vite. Three.js draws the game (2.5D, §4.2); PixiJS 8 is the 2D fallback renderer. Solid 1.9 drives the HUD and menus. Tests use Vitest.
- **Fixed-step game logic:** the rules update 60 times a second at a steady rate. Drawing is smoothed between updates. Runs come from a seed, so `?seed=` replays a run exactly. `?debug=1` shows a stats overlay.

| Folder | Responsibility | Rule |
| --- | --- | --- |
| `src/sim/` | Pure game rules: terrain, fire, fox, followers, embers, refuges, director, scoring, world | No DOM, no graphics, no `Math.random`; fully unit-tested |
| `src/render/` | Draws the world. `render/three/` is the 2.5D renderer, `render/pixi/` the 2D fallback, and `render/shared/` holds camera framing, inset visibility and palette math | Reads game state only, never changes it |
| `src/ui/` | Solid HUD and screens | Never imports the graphics library |
| `src/game/` | Glue: loop, input, settings, progress | The only layer that connects the others |
| `src/config.ts` | Every number you can tune | Single source of truth |
| `src/copy.ts` | Every on-screen string | No hard-coded text in components |

---

## 6. Roadmap

Every milestone ends playable and documented. Its requirements, product and design decisions and architecture notes go in `docs/milestones/<id>/` (see [docs/README.md](README.md)), and count as part of the deliverable. Each has an exit test that has to pass before the next one starts.

| # | Milestone | Scope | Exit test |
| --- | --- | --- | --- |
| **M1** ✅ | First playable | One biome, fox, rabbits, streams, fire layers, embers and backburning, heat, score, Level 1 goals, keyboard and touch, 215 tests | Built. **The fun test failed on visuals** (see 4.1) |
| **M1.5** ✅ | See the story (2D stopgap) | Characters big enough to read. A camera that adjusts to the action and pulls back for refuge moments. Visible sheltering, banking and scattering. A big, readable fire. **Done in the 2D renderer** (see 4.1), including the refuge picture-in-picture. It stays on as the 2D fallback | A new player can describe what happened at the refuge without reading the HUD. Scripted visual check: `?debug=1` autopilot plus `scripts/m15-shots.mjs` |
| **M2** ✅ | 2.5D renderer | Three.js renderer behind the renderer contract: terrain strip, instanced pines with burn states, fire cards and lights, smoke column, fog, fox and rabbit models, dolly camera, refuge picture-in-picture, quality tiers, automatic 2D fallback | Side-by-side with 2D, a new player picks the 3D version and can tell what happened at the refuge; 60 fps on a mid-range phone. **Built.** Automated checks pass. The human side-by-side playtest and a real-phone fps check are still pending (see [M2 README](milestones/m2/README.md)) |
| **M3** ✅ | Feel | Jump and landing polish, speed lines, screen feedback, first audio pass (fire, wind, footsteps, chimes). Also readable backburns (§4.1b), rabbits escaping downstream (D6) and explanations of spark jumps (D7). Human listening and playtest pending | Players want "one more run" |
| **M3.5** ✅ | Visual fidelity | Trees, hills and fire feel real: a "grounded stylized" look (D8), not flat shapes. **Trees:** several species, swaying in the wind, burning in stages (green, then scorched, then charred). **Hills:** layered ridges fading into haze. **Fire:** animated, noise-driven flames with glow; billowing smoke; firelight flickering on the ground and trees; drifting embers. **Lighting:** sun, firelight and colour grading. **Music:** a soft, meditative bed that plays throughout (slow pads, sparse notes, no beat) under the existing sound mix, with its own volume slider; it's generated in the browser like the rest of the audio and loops seamlessly. Must still run at 60 fps on desktop, with a lighter mode for phones | A screenshot side by side with M2 looks like a different, better game, with no fps drop on desktop |
| **M3.6** ✅ | Title screen | A minimal title screen, asked for by the owner before M3.7. Centred "Ember Run" wordmark with a small ember logo. A single prompt, "Press Enter to play" ("Tap to play" on touch). Key controls move into the How to play flyout. Settings, goals and the best score shrink to quiet, secondary elements. The live 3D forest stays as the backdrop | Someone opening the game sees the name and how to start within 2 seconds, with nothing else competing |
| **M3.7** ✅ | Visual fidelity II | The M3.5 items deferred to keep it shippable: a colour grade blending from calm to fire, vignette, god rays, High-tier shadow maps and Medium/Low blob shadows, ground props (rocks, logs, stumps), a detailed near ground, volumetric-looking smoke in fire moods, and less tiering in mid-distance spruces | Closes the gap to the owner's reference photos |
| **M4** ✅ | Depth | Owlet and deer, **rock-clearing** and **burnt-meadow** refuges (§3.5.1), wind changes with warnings, smoke that limits visibility | At least 2 different strategies show up in playtests |
| **M4.5** ✅ | Fidelity pass | Owner: *"the whole design of this app needs to be high fidelity; that is the sole USP"*. Ships before M5. (1) One high-fidelity actor standard for the fox, rabbit, deer, owlet and parent owl (`docs/milestones/m4/actor-fidelity-spec.md`): better form, faces, markings and gaits, and readability through contour and rim light instead of the sticker halo. (2) The top-ranked items from `docs/fidelity-audit.md` across the world, fire, UI and motion | Close-ups of every actor and every screen pass the art-direction gate at 1× and 2×, calm and fire-lit; the owner would not call anything placeholder |
| **M4.9** ✅ | Ember feel and real-world physics | Owner-requested before M5 World and M5.5 Living wildlife. (1) **Automatic ember pickup:** running or jumping through a drifting ember, or passing close to flames, picks it up; **E only drops it**. A short lockout after a drop stops the fox picking an ember back up from the backburn it just lit. (2) **Physics realism pass:** audit the fox's movement, fire spread (fuel, wind, crown, spotting, backburn), radiant heat, embers, animal gaits, smoke and wind, and water against real-world references (`docs/milestones/m4.9/physics-audit.md`), then apply the high-impact changes that keep play readable | Pickup needs no key press, and the control copy and hints say only E drops. Audit findings are triaged: what ships in M4.9 versus M5 is recorded. The game reads as more physically real without becoming harder to read or play |
| **M5** | Biome system + Aspen grove | The world changes as you run (§3.8): a biome every ~1.5 km, with **gradual transitions** (trees, ground, terrain shape and grade blend; no hard cuts). **Per-biome fuel and fire tables** (the Rothermel-lite rate of spread per fuel model, residence time and under-canopy wind, all deferred from the M4.9 physics audit). **Rain relief** at each biome boundary. **One new biome: Aspen grove** (wetter, slower fire) at full M4.5 fidelity, next to the pine forest. Full pipeline including the art director, motion and the physics consultant | Pine → aspen → pine reads as one continuous world with no seams. Aspen fire is visibly slower for a reason the player can see (green, wet understorey). Both biomes pass the fidelity gate |
| **M5.1** | Chaparral hills | The second new biome: fast grass and shrub fire, **steep slopes** (the M4.9 slope physics becomes a real tactic: fire runs uphill and crawls downhill), dry palette and scrub fuels | Hills change your route: players choose downhill lines away from an uphill run |
| **M5.2** | Ridgeline + pond | The third new biome: strong wind, sparse fuel, big jumps between outcrops. A sheltered **valley** segment brings the **pond** refuge (§3.5.1) | Wind is the main threat on the ridge. The pond reads as a distinct refuge from streams |
| **M5.3** | Day/night + weather | **Day and night** (at night, the fire is the main light source) and the weather events: **heat wave, morning mist, smoke inversion** (§3.8), and dry lightning, weighted by biome, each announced early (sky, sound, HUD) | A 10-minute run feels varied. Every weather change is readable before it bites |
| **M5.5** | Living wildlife I: system + birds | The shared wildlife system for M5.5–M5.7 (spec: Ambient nature that makes the forest feel alive *before* the fire threatens it (north star, Pillar 6). It's **purely world, with no new rules**: ambient animals never score, block or hurt, and the fox can't gather them. **Per biome:** songbirds and woodpeckers in the canopy, birds lifting off in flocks as the front nears; distant deer, elk or moose grazing, then bounding away from smoke; squirrels on trunks; butterflies, bees and fireflies (at dusk) in calm meadows; fish and dragonflies at streams and ponds; a hawk circling the smoke column hunting for fleeing prey (true to life). **Reacting to the fire:** calm behaviour far from fire → alert (heads up, freeze) as heat or smoke rises → flee *away* from the front, telling you where danger is before the HUD does (Pillar 5). Sound bed: birdsong and insects thin out as the fire approaches and return after it passes. **After the fire:** the first returners (a bird on a charred snag, beetles on ash), seeding Zen mode. **Budget:** instanced and pooled, ≤ 6 extra draw calls, no fps cost on any tier. Low tier keeps only birds and sound. Reduced motion: fewer, slower movers. Deterministic placement per chunk, seeded and renderer-side, so the sim is untouched). **This milestone:** the calm → alert → flee behaviour model, seeded per-chunk placement, pooling, budgets and tiers, the sound bed thinning near the fire, plus **birds**: songbirds and woodpeckers in the canopy, flocks lifting off as the front nears, and a hawk circling the smoke column | In a silent clip (no HUD) a viewer can tell where the fire is from the birds alone |
| **M5.6** | Living wildlife II: ground animals | Distant deer, elk or moose grazing and then bounding away from smoke; squirrels on trunks. Uses the M5.5 system, per biome | The forest floor feels inhabited. Ground animals flee *away* from the front, reinforcing the read of danger |
| **M5.7** | Living wildlife III: small life + aftermath | Butterflies, bees and fireflies (at dusk) in calm meadows; fish and dragonflies at streams and ponds; **after the fire**, the first returners (a bird on a charred snag, beetles on ash), seeding Zen mode | Playtesters describe the forest as "alive", and in a silent clip (no HUD) a viewer can tell where the fire is from the animals alone |
| **M6** | Progression | Levels 1–10 of goals; unlockable characters **Crow** (glides, drops embers from the air; can't lead deer) and **Hare** (fastest, only one follower); the **hedgehog** as an unlockable follower; an end-of-run summary | Players come back for goals |
| **M6.2** | Badger | The **Badger** as an unlockable character: slow, but **digs** firebreaks instead of burning them. A new dig mechanic (dug soil strips that stop ground and shrub fire with no flames or embers needed), with its own animation, sound, readability cues and balance against ember backburns. Split out of M6 because it adds a new core mechanic | The badger's digging gives a viable alternative strategy to backburning in playtests |
| **M7** | Atmosphere | Adaptive music (layers that react to the fire, built on the M3.5 music bed), Zen mode, final art pass | It feels like a finished game |
| **M8** | Ship | Installable web app, offline play, GitHub Pages, phone performance at 60 fps, a share card for your score | Public link |
| **M9** | Portfolio launch | Take Ember Run public as a portfolio case study in directing an AI engineering team (D9). **Team builds:** a first-minute onboarding pass, fixing whatever cold playtesters get stuck on; a README for visitors (play link, 20 s GIF, "how this was built", one well-chosen decision log; dev setup below); an evidence table tagging every decision in M1–M8 as owner, agent, review or QA, and counting bugs by who found them; draft portfolio case-study content for dutta14.github.io in a "Lab" slot, not "What I've Shipped". **Owner does:** the pending playtests (M2–M8); recruit 3 cold playtesters and watch their first minute; approve the case-study framing; write essay #1, "What I actually did while the agents wrote the code" (with the anindya-writer workflow), then the LinkedIn teaser; decide on essays #2–3 and a talk | A public link where a first-time player banks a refuge within 60 s; the case study is live on the portfolio; essay #1 is published |

---

## 7. Decisions

| ID | Question | Recommendation |
| --- | --- | --- |
| D1 | Visual direction: better 2D, 2.5D with Three.js, or full 3D | **Decided: 2.5D with Three.js**, with 2D as the fallback |
| D2 | Should the camera ever leave the fox to show a refuge? | Yes. A short pull-back or a picture-in-picture view, never a full cut |
| D3 | Do saved animals appear later in the run (e.g. cheering at the next refuge)? | Yes in M6. It's an emotional payoff |
| D4 | Is a run endless or a fixed length per biome? | Endless (decided) |
| D5 | Monetization | None. It's a portfolio piece |
| D6 | After sheltering, do rabbits stay huddled in the stream, or escape downstream toward the camera? | **Decided 2026-12-19: escape downstream.** Once a refuge banks, the rabbits swim away along the channel toward the camera, a visible payoff showing the backburn kept their way out open. Built in M3 |
| D7 | Why does fire continue after a successful backburn? | **Decided 2026-12-19:** the rules stay the same (the wildfire is endless, a gap protects one place, and crown sparks can jump it), but this must be readable: (a) the fire visibly dies at the gap with a "Rabbits saved" message; (b) a spark jumping the gap is drawn as a clear arc, with a one-time "Sparks jumped the gap!" message; (c) the opening text says the fire won't stop and refuges are checkpoints. Built in M3 |
| D8 | Art direction for the realism pass | **Decided 2026-12-19 (owner asked for "more realistic" trees, hills and fire):** a *grounded stylized* look, like Alto's Odyssey or Firewatch: real-world forms, lighting and fire behaviour, rendered painterly rather than photorealistic. Photorealism would blow the web and phone budget and clash with the Alto feel. New M3.5 milestone; M7 keeps only the polish. Owner confirmed: "the rendering is fine, just need the graphics to be more realistic". The 2.5D Three.js setup and camera stay; only models, materials, effects and lighting change |
| D9 | How is Ember Run positioned publicly? | **Decided 2026-12-20 (owner, after the brand manager's review):** as a portfolio case study in *directing an AI engineering team*. The game is the proof; the story is the owner's judgement (decisions, taste, playtests, the definition of done). Put it in a "Lab" slot, not beside shipped products like M365 Copilot. Metrics: days per milestone, the human-to-agent decision ratio, bugs by who found them, tests and budgets; not lines of code. Added as the final milestone, M9, after M8 Ship (owner: "towards the end"). Owner: "I would rather put out a polished app rather than a scrappy first version." Nothing is promoted (portfolio, LinkedIn, essays) until M9. The M8 deploy stays unlisted until then |

## 8. Decision log

- **2026-12-18:** concept chosen (Ember Run), Solid for the UI, side-on camera, endless runs with goals.
- **2026-12-19:**
  - M1 built.
  - A refuge banks only once the ground to its left has burnt (from the PM review).
  - Backburns are their own low-intensity kind of fire.
  - Playtest: the visuals don't sell the story, so M1.5 was added.
  - **D1 decided: 2.5D with Three.js.** Same rules, new renderer; the PixiJS renderer stays as the fallback. The 2.5D renderer becomes M2, and later milestones move down one.
  - **M2 built:** the 2.5D Three.js renderer is the default and PixiJS 2D is the fallback. Calm running reads cool teal and green, and amber takes over only within about 30 m of the fire (a steeper curve than in 2D). The human playtest is still pending.
  - **Playtest of the 3D build:** backburning is unreadable (no visible ash, the fire never visibly stops) and it's unclear what you're saving. The readability fixes were added to M3 (§4.1b), and D6 was opened.
  - **Owner:** "if I've thrown an ember and the rabbit got saved, why is there more fire after that?" D7: the rules are unchanged and the explanations are added to M3. D6 decided: rabbits escape downstream.
  - **Owner** asked for more realistic trees, hills and fire. Added M3.5 Visual fidelity (D8: grounded stylized).
  - **M3 shipped:** feel, audio, backburn readability, D6 and D7. 488 tests.
  - **Owner** likes the M3 sound mix and asked for permanent, soft, meditative background music. Added to M3.5; M7's adaptive music builds on it.
  - M3.5's visual pass was time-boxed; grade, shadows, god rays, props, ground detail and smoke were moved to the new **M3.7**.
  - **M3.5 shipped:** realistic trees, hills and fire, music bed, E2E suite. Leftovers moved to M3.7.
  - **Hotfix after M3.5** (owner playtest): after a backburn, the fire could go out for good while rabbits sheltered, and the refuge never banked. The director now relights anywhere behind the fox outside the shelter approach. A refuge banks once the fire can't reach it or after 90 s unless it's too hot right now. The inset never shows sky. A 40-seed invariant test enforces D7.
  - **Owner** asked for a minimal title screen before the next milestone. Added it as M3.6; Visual fidelity II was renumbered to M3.7.
  - **Owner** asked for the brand manager's view on Ember Run as a portfolio app. It led to D9 and milestone **M9 Portfolio launch** at the end of the roadmap, after M8 Ship, with the owner's to-dos included.
  - **Owner** approved three proposed weathers for M5: heat wave, morning mist and smoke inversion (§3).
  - **Owner** reviewed the follower designs. Proposed details for the owlet, deer and hedgehog went into §3.4; the hedgehog stays unscheduled.
  - **Owner:** the hedgehog goes in M6 as an unlockable follower.
  - **Owner:** the Hare goes in M6, and the Badger and its digging mechanic split out into **M6.2**.
  - **Owner** asked for build-ready refuge specs (§3.5.1): rock clearing and burnt meadow in M4, pond in M5.
  - **Owner set the north star:** world-building and nature come first; the game stays simple, and depth and quality bring people back. Added as a north star and Pillar 6. Proposed mechanics (§3.4, §3.5.1) are to be re-checked against it in M4/M5 specs.
  - **Owner** cut three extra rules per the north star: no owlet ember restriction; no pond follower-cap increase; rock clearings keep the 90 s safety valve.
  - **Owner** asked for a dedicated ambient-wildlife milestone: **M5.5 Living wildlife** (world only, no new rules).
  - **M3.6 shipped:** minimal centred title, gradient wordmark, ember logo, subtle prompt, flyouts, and the animal-outline fix. E2E is pending until the owner asks.
  - **M3.7 shipped:**
    - colour grade blending from calm to fire, vignette, god rays (High), shadow maps (High) and blob shadows (Medium);
    - rocks, logs and stumps; ground detail; lit rolling smoke; less tiered spruces; spot fires that grow in; a softer backburn line;
    - High is capped at 1.25× DPR on 2× screens.
  - **Owner:** "the whole design of this app needs to be high fidelity; that is the sole USP of this app". This was added to the north star with a fidelity gate in docs/README.md. **M4.5 Fidelity pass** was inserted before M5. M4 finishes its own assets without placeholders (deer, owlet, rocks); the app-wide pass is M4.5.
  - **M4 shipped:** deer, owlets, rock clearing, burnt meadow, wind gusts/lulls with warnings, smoke visibility; table-driven rules. The deer, owlet and rocks were rebuilt after owner fidelity feedback. E2E is pending until the owner asks.
  - **M4.5 shipped:** the actor look system replaces the halo (contour, rim, lift, ground sensor); the fox, rabbit, deer and owlets were rebuilt to the actor standard; swim/soak and species foley added; stripe-free ground with a soft burnt edge and an ember bed; teal water under fire; merged crown flames, a 3-colour fire sky, spark streaks and darker far forest; the UI polish pass. 3 art gates (ship with noted P1s) plus a code and architecture review. Owner review pending.
  - **Owner** asked for **M4.9** before M5 World and M5.5 Living wildlife. Scope: automatic ember pickup (E only drops) plus a physics realism audit and pass.
  - **Owner:** M5 World and M5.5 Living wildlife were too large for one milestone each at the fidelity bar, so they were split into **7 milestones**: M5 biome system + Aspen grove, M5.1 Chaparral hills, M5.2 Ridgeline + pond, M5.3 day/night + weather, M5.5 wildlife system + birds, M5.6 ground animals, M5.7 small life + aftermath. Each gets full specs (architecture, PM, design, art, motion and physics where relevant) when it starts.
  - **M4.9 shipped:** automatic ember pickup (E only drops). A faster fox (cruise 8.5 m/s, owner). Fire physics: a wind curve with a hard 14 m/s ceiling, backing fire against the wind, slower backburns, slope, and crown ladder fuel. Standing in flames is lethal. Water slows wading. Motion: airborne poses (the deer air-walking bug is fixed), stride matching speed, a wind-bent plume. Owner playtest pending.
