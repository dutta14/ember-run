# Ember Run — Design v0.1

## Pitch
A fox races a wildfire through procedurally generated forest. It's Alto-style flow and atmosphere, plus a strategy layer: you shape the fire to save the animals that follow you.

## Decisions
- Camera: side-on, like Alto. The world scrolls left to right and the fire comes from behind (the left).
- Structure: endless procedurally generated runs with Alto-style objectives. Progression comes from levels of three goals each, not authored stages.

## Core loop
Run ahead of the fire front → read the wind → grab an ember → backburn near a refuge → lead your followers in → bank them → keep going.

## Mechanics
- Movement: auto-run with momentum.
  - Tap to jump; hold for a long leap.
  - Swipe or Shift to dash, which costs stamina.
  - Slopes matter: uphill slows the fox and speeds the fire up; downhill does the opposite.
- Fire simulation: a cellular grid with ground, shrub and canopy layers.
  - Each cell tracks fuel type, fuel load, moisture, heat and state (unburned, igniting, burning, smoldering, ash).
  - Spread depends on wind, slope and moisture.
  - Crown fire happens when canopy ignites. It throws spot fires ahead of you, which are the threat in front.
- Embers: pick one up at the fire's edge and carry it in your mouth. Drop it on fuel to backburn and create a burned-out safe gap. Water puts it out.
- Refuges: streams and rock clearings. Getting there with followers banks them.
  - A refuge is only safe if the main front can't reach it, so you protect it by backburning around it.
- Followers: animals trail the fox like a conga line, following its recent path.
  - Rabbit: fast but fragile.
  - Owlet: carried, so the fox moves slower.
  - Deer: can't make big jumps, but tramples brush to create a minor firebreak.
- Survival: a heat meter rises near flames, and smoke cuts visibility and drains stamina.
  - Soaking in a stream gives a brief immunity to flames.
- Scoring: animals saved × distance multiplier, plus close-call bonuses and ember plays. Each run has three Alto-style objectives.

## World
- Biomes: pine forest → aspen grove → chaparral hills → ridgeline.
- Zen mode: the burn scar months later. You walk through regrowth with no fire and no score.
- Day/night: at night the fire becomes the main light source.
- Weather: wind shifts are telegraphed by leaves and smoke direction. Dry lightning starts spot fires. Rain arrives as the relief at the end of a biome.

## Art direction
- Alto-like flat, layered silhouettes across 6–7 parallax layers.
- Smoke tint gives distance and depth.
- The palette moves from cool dawn teal to amber, then deep red.
- Dynamic glow from the fire, heat-shimmer distortion near flames, ember and ash particles.
- The fox is drawn with simple shapes and a tail trail.
- Tone: hopeful, not grim. Lost animals scatter off-screen; deaths are never shown.

## Audio
Adaptive music layers that build as the fire gets closer, plus crackle, wind and an animal call-and-response when followers join.

## Accessibility
- A reduced-flash mode.
- Shape and icon cues so fire and safe zones never rely on red versus green alone.
- A one-button mode.
- Respects the system's reduced-motion setting.

## Tech
- Stack: TypeScript + Vite + PixiJS for rendering, Solid for HUD and menus, Vitest for tests.
- Fixed 60Hz simulation with interpolated rendering.
- Seeded RNG makes runs deterministic, so they can be replayed and tested.
- The fire grid uses typed arrays and only simulates a window around the player.

Planned layout:

| Folder | Contents |
| --- | --- |
| `src/sim/` | Pure, tested logic: rng, terrain, fire, physics, followers, world |
| `src/render/` | PixiJS layers, lighting, particles, filters |
| `src/ui/` | Solid HUD and menus |
| `src/audio/` | Audio |

## Side-on implications
- Fire grid: a strip of columns along x, with ground, shrub and canopy layers. The strategy comes from timing and placement along the line, plus canopy versus ground.
- Banking is delayed. Followers reach a refuge and you run on, but they're only saved once the main front has passed the refuge. A backburn just behind the refuge is what keeps it safe. The tension comes from that payoff arriving later.
- The fire front is always on screen as a glow at the left edge. Its speed comes from wind and slope, with rubber-banding so it never falls hopelessly behind. A run ends when the heat meter maxes out.
- Spot fires ahead of you (from crown fire and lightning) mean danger also comes from in front.

## Endless-run escalation
Fuel dryness, wind strength and how often crown fire happens all rise with distance. Biomes rotate every ~1.5 km, and rain gives brief relief at each biome change.

## Progression (Alto-style)
- Levels with three goals each, for example:
  - Save 5 rabbits in one run.
  - Protect 3 refuges.
  - Outrun a crown fire.
  - Cross a flame wall while soaked.
  - Carry an ember 300 m.
- Unlockable characters, each with a different playstyle:
  - Fox (balanced).
  - Badger: digs firebreaks, slow.
  - Crow: glides, drops embers from the air, can't lead deer.
  - Hare: fastest, but only carries one follower.

## Revised M1 (fun gate)
Side-scrolling terrain, fox movement, a basic fire front, ember backburn, one refuge and one follower type (rabbit). If it isn't fun to lead a rabbit to a refuge and backburn behind it, we iterate here.
