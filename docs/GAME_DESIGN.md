# Ember Run: Game Design

This is the source of truth for the whole game. We build it one milestone at a time. Each milestone has a clear exit test, and we don't start the next one until it passes.

---

## 1. The idea

A fox runs ahead of a wildfire through a forest. Along the way it gathers animals and leads them to places the fire can't reach. It can also use the fire itself: it carries embers in its mouth and burns a gap in the forest so the main fire has nothing left to burn when it arrives.

- **Feel:** it moves and looks like Alto's Adventure, with the strategy of a fire-management game layered on top.
- **Closest comparable (owner, 2026-12-27):** *Endling: Extinction is Forever* (2022) also puts a fox in a burning forest, so anyone who sees our screenshots will think of it. Ember Run differs in three ways, and screenshots and store copy should lead with them rather than a fox fleeing flames: the fire is a **tool** (the backburn), the tone is **hopeful** (no animal is shown dying), and the forest **recovers** (Zen mode).
- **Tone:** hopeful and calm, never grim. No animal is ever shown dying. Lost animals run off; the fox's run ends when the heat turns it back.
- **Why the fox helps (owner, 2026-12-23):** this forest is the fox's home, and these animals are its neighbours. The fox isn't a hero; it's fleeing the fire like everyone else, and it slows down for the ones who can't. This is shown, never told: no narration, cutscene or text explains it. It's set up in the first seconds of the first run (M15), deepened by the fleeing wildlife around that moment (M22–M23), and paid off when the season ends with the fox home among the neighbours it saved (M27).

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
  - **Reference first:** a new asset is judged against the [D13](design/decisions.md) references (painterly realism, not photographic) and against pieces already in the game that have passed D13. A feature that can't reach the bar in its milestone is cut or held back; it doesn't ship rough.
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

**Loop (30–90 s):** spot animals → gather them → find the next stream → run through an ember to pick it up → drop it (E) just before the stream to backburn → land in the stream so the animals shelter → keep running → the fire reaches the stream and dies against the burnt gap → the refuge is **banked**.

**Run (5–15 min):** the forest gets drier, the wind gets stronger and the fire gets faster the further you go. The run ends when the heat turns you back. Your score is the animals saved, multiplied by how far you got.

**Long term (days):** levels of three goals each, unlockable characters with different playstyles, new biomes, and Zen mode. Finishing level 10 ends the fire season with a finale run that leads into Zen mode ([design/modes.md](design/modes.md)).

---

## Where everything else lives

This page stays short: the idea, the north star, the pillars and the core loop. Everything else is in topic files. Section numbers are kept, so older references like "GAME_DESIGN §4.1b" still resolve through this index.

| § | Topic | File |
| --- | --- | --- |
| 3.1–3.3 | Movement, fire, embers | [design/systems.md](design/systems.md) |
| 3.4 | Animals (followers) | [design/animals.md](design/animals.md) |
| 3.5, 3.5.1 | Refuges and refuge specs | [design/refuges.md](design/refuges.md) |
| 3.6–3.7 | Heat, stamina, smoke; scoring and progression | [design/systems.md](design/systems.md) |
| 3.8 | World: biomes, weather, wildlife by biome | [design/world.md](design/world.md) |
| 3.9–3.11 | Audio, accessibility, difficulty curve | [design/systems.md](design/systems.md) |
| 3.12 | Modes: normal, Zen, and the end of the season | [design/modes.md](design/modes.md) |
| 4, 4.1–4.3 | Presentation, playtests, visual and art direction | [design/presentation.md](design/presentation.md) |
| 5 | Technical architecture | [design/tech.md](design/tech.md) |
| 6 | Roadmap | [ROADMAP.md](ROADMAP.md) |
| — | Asset roadmap (parallel, asset agent) | [ASSET_ROADMAP.md](ASSET_ROADMAP.md) |
| — | Marketing and portfolio launch | [MARKETING.md](MARKETING.md) |
| 7–8 | Decisions (D1–D11) and decision log | [design/decisions.md](design/decisions.md) |

**Rule:** new detail goes into the topic file, not here. Add a row above if a new topic file is needed.
