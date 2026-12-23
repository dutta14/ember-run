# World: biomes, weather and wildlife

[← Game design](../GAME_DESIGN.md) · Section numbers match the original single-file design doc, so references like "GAME_DESIGN §3.4" still point here.

## 3.8 World
- **Biomes**, changing every ~1.5 km:

| Biome | Character | Milestone |
| --- | --- | --- |
| Pine forest | Dense treetops | Built (M1–M4.9) |
| Aspen grove | Wetter, slower fire | M5 |
| Chaparral hills | Fast grass fire, steep slopes | M5.1 |
| Ridgeline | Strong wind, sparse fuel, big jumps; a sheltered valley with the pond refuge | M5.2 |

- **Day and night:** at night, the fire is the main source of light.
- **Weather:** a wind change is signaled by leaves and smoke turning direction. Dry lightning starts spot fires. Rain arrives at each biome change as a moment of relief.
  - **Proposed additions for M5.3 (owner approved them as proposals, 2026-12-20):** each changes how you play, and each is announced a few seconds early (sky, sound, HUD) so it's never unfair.
    - **Heat wave:** everything ignites faster, and backburns spread further than you intend. The heat bar fills faster and dashing costs more stamina.
    - **Morning mist:** the ground is a little damper, so fire spreads a bit slower, but you can see less far ahead, so streams and rabbits are harder to spot.
    - **Smoke inversion:** smoke settles low and thick and hides the fire front. You rely on sound and the HUD. Spread is unchanged.
    - **Weather by biome:** e.g. more dry lightning in alpine, more heat waves in dry scrub. No snow or hail; they'd mostly just stop the fire.
- **Zen mode:** the burned forest months later. You walk through the regrowth with no fire and no score, and the animals you saved appear there. Specified in [modes.md §3.12.1](modes.md#3121-zen-mode-m54) (M5.4).

### 3.8.1 Biomes and habitat

Each biome milestone (M5–M5.2) names its signature wildlife up front, so the art director designs the habitat along with the trees: snags and dead trunks for woodpeckers, rock ledges for bighorn, open meadows for grazing. The wildlife milestones (M5.5–M5.7) then populate habitat that already exists.

### 3.8.2 Wildlife by biome

Based on real western North American ecology. Ambient wildlife is **world only** (§3.8.3): it never scores, blocks or hurts, and the fox can't gather it. The followers (rabbit, deer, owlet) are separate; see [animals.md](animals.md).

| Biome | Birds (M5.5) | Ground animals (M5.6) | Small life (M5.7) |
| --- | --- | --- | --- |
| **Pine forest** | Woodpeckers, nuthatches, Steller's jays | Elk, squirrels on trunks | Bark beetles |
| **Aspen grove** | Songbirds, warblers | Moose, mule deer | Butterflies, bees |
| **Chaparral hills** | Quail coveys | Coyote in the distance | Lizards, grasshoppers |
| **Ridgeline** | Ravens, a golden eagle | Bighorn sheep, marmots | Few insects (wind) |
| **Streams and ponds** (any biome) | Dippers, kingfishers | Animals drinking at the water's edge | Fish, dragonflies; fireflies at dusk |
| **Every biome, near the fire** | A hawk circling the smoke column, hunting fleeing prey (true to life) | — | — |
| **After the fire** (M5.7) | A bird on a charred snag | — | Beetles on ash; seeds Zen mode |

**Rules:**
- An animal appears only in its biome, plus the transition zone where two biomes blend.
- Each milestone ships its animals for **every biome built so far**. Biomes built later add their own animals to these tables as part of the biome milestone.

### 3.8.3 Living wildlife: shared spec (M5.5–M5.7)

Ambient nature that makes the forest feel alive *before* the fire threatens it (north star, Pillar 6). It's **purely world, with no new rules**: ambient animals never score, block or hurt, and the fox can't gather them. **Per biome:** songbirds and woodpeckers in the canopy, birds lifting off in flocks as the front nears; distant deer, elk or moose grazing, then bounding away from smoke; squirrels on trunks; butterflies, bees and fireflies (at dusk) in calm meadows; fish and dragonflies at streams and ponds; a hawk circling the smoke column hunting for fleeing prey (true to life). **Reacting to the fire:** calm behaviour far from fire → alert (heads up, freeze) as heat or smoke rises → flee *away* from the front, telling you where danger is before the HUD does (Pillar 5). Sound bed: birdsong and insects thin out as the fire approaches and return after it passes. **After the fire:** the first returners (a bird on a charred snag, beetles on ash), seeding Zen mode. **Budget:** instanced and pooled, ≤ 6 extra draw calls, no fps cost on any tier. Low tier keeps only birds and sound (your saved residents in Zen mode are exempt and are never removed, [modes.md §3.12.1](modes.md#3121-zen-mode-m54)). Reduced motion: fewer, slower movers. Deterministic placement per chunk, seeded and renderer-side, so the sim is untouched.
