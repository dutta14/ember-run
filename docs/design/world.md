# World: biomes, weather and wildlife

[← Game design](../GAME_DESIGN.md) · Section numbers match the original single-file design doc, so references like "GAME_DESIGN §3.4" still point here.

## 3.8 World
- **Biomes**, changing every ~1.5 km:

| Biome | Character | Milestone |
| --- | --- | --- |
| Pine forest | Dense treetops | Built (M1–M4.9) |
| Aspen grove | Wetter, slower fire | M17 |
| Chaparral hills | Fast grass fire, steep slopes | M18 |
| Ridgeline | Strong wind, sparse fuel, big jumps; a sheltered valley with the pond refuge | M19 |

- **Day and night:** at night, the fire is the main source of light.
- **Weather:** a wind change is signaled by leaves and smoke turning direction. Dry lightning starts spot fires. Rain arrives at each biome change as a moment of relief.
  - **Proposed additions for M20 (owner approved them as proposals, 2026-12-20):** each changes how you play, and each is announced a few seconds early (sky, sound, HUD) so it's never unfair.
    - **Heat wave:** everything ignites faster, and backburns spread further than you intend. The heat bar fills faster and dashing costs more stamina.
    - **Morning mist:** the ground is a little damper, so fire spreads a bit slower, but you can see less far ahead, so streams and rabbits are harder to spot.
    - **Smoke inversion:** smoke settles low and thick and hides the fire front. You rely on sound and the HUD. Spread is unchanged.
    - **Weather by biome:** e.g. more dry lightning in alpine, more heat waves in dry scrub. No snow or hail; they'd mostly just stop the fire.
- **Zen mode:** the burned forest months later. You walk through the regrowth with no fire and no score, and the animals you saved appear there. Specified in [modes.md §3.12.1](modes.md#3121-zen-mode-m21) (M21).

### 3.8.1 Biomes and habitat

Each biome milestone (M17–M19) names its signature wildlife up front, so the art director designs the habitat along with the trees: snags and dead trunks for woodpeckers, rock ledges for bighorn, open meadows for grazing. The wildlife milestones (M22–M24) then populate habitat that already exists.

The biomes also need distinct tactical identities. The fire and scenery should change what the player considers, not just how quickly the same rescue loop plays. Each biome gets an authored family of encounters that teach the same tactical identity through varied layouts. The first visit in a run uses a clear proof encounter; later visits use other variants before repeating one. Derive a deterministic shuffled variant order from the run seed and biome ID, on an independent RNG stream: the same seed reproduces the same sequence, while different runs can present a different order. Encounters use existing followers, embers, slopes, refuges and movement. They do not require branching paths, new controls, or a biome-exclusive ability. A player may miss the opportunity and continue the run.

| Biome | Decision it rewards | Seeded proof encounter | Trade-off |
| --- | --- | --- | --- |
| **Pine forest — protect** | Spend an ember to protect a refuge, or carry it onward | In the M15 first run, the stream refuge and its burning bank are visible while the fox carries an ember | Backburn now to secure this rescue, or keep the ember and risk the refuge |
| **Aspen grove — gather** | Use the slower fire's window to extend a rescue | A deer is just beyond a refuge; the player can bank the current group or gather the deer and return | A larger rescue costs time and risks the refuge, but wetter fuel slows the fire |
| **Chaparral hills — commit** | Read the slope and choose when to spend momentum | A rock clearing sits beyond a steep rise. The player can build speed on the descent before committing uphill, or dash into the climb and spend stamina | The downhill approach preserves momentum; the direct climb is shorter but slows the fox as the fire runs uphill |
| **Ridgeline — keep the group** | Take a wind-assisted jump or stay with followers | At a long gap, the fox can jump ahead while a deer waits; the sheltered pond is beyond the gap, with slow shallows on approach | Jumping saves time but separates the fox from the deer; staying together costs speed through the pond approach |

These are hypotheses to validate in playtests, not scripted solutions. After each encounter, ask players what they noticed, what they chose, and what they gave up. If the same move—especially dropping an ember at the next refuge—remains best in every biome, revise the encounter before adding mechanics.

### 3.8.2 Wildlife by biome

Based on real western North American ecology. Ambient wildlife is **world only** (§3.8.3): it never scores, blocks or hurts, and the fox can't gather it. The followers (rabbit, deer, owlet) are separate; see [animals.md](animals.md).

| Biome | Birds (M22) | Ground animals (M23) | Small life (M24) |
| --- | --- | --- | --- |
| **Pine forest** | Woodpeckers, nuthatches, Steller's jays | Elk, squirrels on trunks | Bark beetles |
| **Aspen grove** | Songbirds, warblers | Moose, mule deer | Butterflies, bees |
| **Chaparral hills** | Quail coveys | Coyote in the distance | Lizards, grasshoppers |
| **Ridgeline** | Ravens, a golden eagle | Bighorn sheep, marmots | Few insects (wind) |
| **Streams and ponds** (any biome) | Dippers, kingfishers | Animals drinking at the water's edge | Fish, dragonflies; fireflies at dusk |
| **Every biome, near the fire** | A hawk circling the smoke column, hunting fleeing prey (true to life) | — | — |
| **After the fire** (M24) | A bird on a charred snag | — | Beetles on ash; seeds Zen mode |

**Rules:**
- An animal appears only in its biome, plus the transition zone where two biomes blend.
- Each milestone ships its animals for **every biome built so far**. Biomes built later add their own animals to these tables as part of the biome milestone.

### 3.8.3 Living wildlife: shared spec (M22–M24)

Ambient nature that makes the forest feel alive *before* the fire threatens it (north star, Pillar 6). It's **purely world, with no new rules**: ambient animals never score, block or hurt, and the fox can't gather them. **Per biome:** songbirds and woodpeckers in the canopy, birds lifting off in flocks as the front nears; distant deer, elk or moose grazing, then bounding away from smoke; squirrels on trunks; butterflies, bees and fireflies (at dusk) in calm meadows; fish and dragonflies at streams and ponds; a hawk circling the smoke column hunting for fleeing prey (true to life). **Reacting to the fire:** calm behaviour far from fire → alert (heads up, freeze) as heat or smoke rises → flee *away* from the front, telling you where danger is before the HUD does (Pillar 5). Sound bed: birdsong and insects thin out as the fire approaches and return after it passes. **After the fire:** the first returners (a bird on a charred snag, beetles on ash), seeding Zen mode. **Budget:** instanced and pooled, ≤ 6 extra draw calls, no fps cost on any tier. Low tier keeps only birds and sound (your saved residents in Zen mode are exempt and are never removed, [modes.md §3.12.1](modes.md#3121-zen-mode-m21)). Reduced motion: fewer, slower movers. Deterministic placement per chunk, seeded and renderer-side, so the sim is untouched.

<a id="384-forest-realism-m161m241"></a>
### 3.8.4 Forest realism (M16.1–M24.1)

What makes the forest feel real, beyond biomes, weather and wildlife (owner, 2026-12-23). All of it is presentation, except the patchy burn (M20.2), which changes the sim.

| Area | What's added | Milestone |
| --- | --- | --- |
| **Forest floor and foreground** | Undergrowth (ferns, saplings, moss, mushrooms, berry bushes, needle litter); a foreground layer between the camera and the fox that thins before it hides anything the player needs; old giants, young thickets, dead standing trees and beetle-killed patches | M16.1 (pine), then each biome milestone |
| **The fox leaves a mark** | Footprints in mud and ash, splashes, undergrowth swaying, soot on the coat washed off by water; birds lifting off as the fox passes (with M22) | M16.2 |
| **Season and place** | Late summer into autumn, with gold aspens; waterfalls and rapids with mist; burrows, nests and dens (decorative). Zen mode is the following spring | M19.1 |
| **Traces of people** | A distant lookout tower, trail markers, an old sign, an overgrown road, a fence line. Never people, vehicles or aircraft (D12) | M19.2 |
| **Wildfire look and sound** | Falling ash, a red sun and orange light, a towering smoke cloud, falling burnt trees; cracking, hissing, popping cones and a roar pulling wind toward the fire | M20.1 |
| **Patchy burn** | Unburned islands and smouldering logs and stumps; Zen mode regrows the real pattern | M20.2 |
| **Forest soundscapes** | A distinct sound per biome, blended across transitions, and the hush before the fire | M24.1 |
