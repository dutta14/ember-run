# Presentation: visual and art direction

[← Game design](../GAME_DESIGN.md) · Section numbers match the original single-file design doc, so references like "GAME_DESIGN §3.4" still point here.

## 4.1 What M1 looks like today (feedback, 2026-12-19)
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

**Fixed in the 2D renderer (M1.5).** This was a stopgap that became the 2D fallback once the Three.js renderer landed; M9.975 retired it. Its framing rules carried over to the 3D camera.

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

## 4.1b Playtest of the 3D build (owner, 2026-12-19)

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

## 4.2 Visual direction: 2.5D with Three.js (D1, decided 2026-12-19)

We compared three options:

| Option | What it is | Verdict |
| --- | --- | --- |
| A. Better 2D (PixiJS) | Bigger actors, dynamic camera, shader effects | Kept as the **fallback** renderer, not the main look, until M9.975 retired it |
| **B. 2.5D with Three.js** | Same side-on gameplay, rendered as a stylized 3D scene | **Chosen** |
| C. Full 3D | Free camera, fire spreading in two dimensions | Rejected: a different game and a rewrite of the rules |

**Why B:** the game rules don't know how anything is drawn, so the simulation, its tests and the whole UI carry over unchanged. Only the renderer is new. In return we get real depth, fire that lights the forest, smoke with volume, and a camera that can move like a film camera.

#### What 2.5D means here

- **Gameplay stays on a line.** The fox, animals, fire and terrain all live on the plane z = 0, exactly where the rules put them (1 unit = 1 m). Nothing in the rules changes.
- **The world gets depth around that line.**
  - Behind it: forest rows and ridges at real distances (5–300 m back). Parallax comes from the camera's perspective instead of being faked.
  - In front of it: a few close trunks and grass clumps that briefly pass between the camera and the fox, for a sense of depth.
- **Camera:**
  - A perspective camera with a narrow field of view (about 30°), looking side-on and tilted down about 8°. **From M15.7** it follows a winding trail, swinging up to about 55–60° from side-on and tilting down about 25–30°, so the path runs visibly into the distance (camera reference: the owner's Endling dock screenshot, D14). Eased, never looking straight along the trail in play ([systems.md §3.2.1](systems.md#321-heading-and-world-wind-m157), D14).
  - Zooming is a dolly: the camera moves closer or further away. It reuses the framing rules of the M1.5 2D camera (§4.1): pull back when the fire is close or a refuge has a moment.
  - Refuge picture-in-picture is a second camera drawing into a corner of the screen.
  - **Aerial backburn view (from M15.7, D15):** when an ember is dropped and a backburn starts, the main camera rises to look straight down on the trail, holds, then returns to the side view (about 2.5 s in all). The fox is always in frame, with the burning strip and, when close, the refuge and the fire front. Play slows to about 35% while it's up. From above, the ground, trees, burn and smoke must hold up across the whole frame, not just the strip near the line; M15.7 builds the ground and trees out far enough for this, and M16.1 brings them to D13.
- **Terrain:** a faceted ground strip about 6 m deep, built from the rules' heightfield, with flat shading and vertex colors. (Since M4.5 it is split into ground, water and understorey layers; see `src/render/three/terrain/`.)
  - The ground darkens to ash as it burns.
  - Streams are a real water surface that reflects the fire glow.
- **Trees:** faceted pines (merged meshes with irregular, jittered layers since M3.5), drawn in bulk with instancing (one draw call for all of them). Each tree has a burn state: alive → burning (glowing from inside, flames up the crown) → charcoal with glowing cracks that cool over about 10 s.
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
  - The fox and rabbit are built in code from faceted meshes, with no model files (since M4.5 they meet the actor standard in §4.3). Animation comes from moving body parts (legs, a segmented flowing tail, rabbit ears and hop squash).
  - Models made in modeling software (glTF files) can replace them later without touching anything else.

#### Renderer contract and failure

- The renderer implements one interface: `GameRenderer { init, render(world, alpha), resize, setSettings, destroy }`.
  - `render(world, alpha)` takes `alpha`, the 0–1 fraction between logic updates used to smooth motion (§5).
  - The game loop doesn't know which renderer it's talking to.
- **One renderer (M9.975):** Three.js. With no WebGL 2, or if the 3D view fails to load, the game shows a full-screen message saying what the device needs, with Try again; a slow device stays on Low with a one-time notice ([tech.md §5.5](tech.md#55-renderer-boundary-and-failure-policy)). The PixiJS 2D fallback was retired.
- **Shared code lives outside the renderer:** camera framing, refuge-inset visibility, palette and atmosphere math. The renderer only draws.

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

## 4.3 Art direction (applies to every option)
- **Look:** *painterly realism* ([D13](decisions.md), 2026-12-27, superseding D8's *grounded stylized*). Smooth-shaded and richly detailed, painted rather than photographic, held to the north star's high-fidelity bar. The smoky sky still gives a sense of distance, and the palette still follows Alto's Odyssey.
  - **Animals:** fur detail you can read, coats whose colour changes across the body, wet catchlights in the eyes, real anatomy (the rabbit reference in D13).
  - **Environment:** dense layered foliage, moss and roots with volume, deep atmospheric fog and light shafts, water that reflects and glows (the stream reference).
  - **Fire as seen from above or at a distance:** thin glowing fire lines, smoke in wide downwind plumes, burnt strips dark with a sharp edge against green forest (the aerial backburn reference). A backburn must read this way.
  - **Not photographic:** no photo-scanned textures with baked light; the game relights everything.
  - **The bar:** each asset is judged against the D13 references, the reference photos and the best piece already in the game ([GAME_DESIGN north star](../GAME_DESIGN.md#north-star-owner-2026-12-20); [fidelity audit](../fidelity-audit.md)). What is in the game today was built faceted under D8 (§4.2) and is rebuilt to this bar from M16.
- **Color journey:** cool dawn teal → amber → deep red → smoky violet at night.
- **Fire:** a bright yellow-white core, orange flames and red at the tips. Light from the fire falls on the trees and characters. Embers rise, and burnt trees turn to charcoal with glowing cracks that cool over time.
- **Characters:** readable silhouettes with real anatomy, built to the actor standard ([M4 actor fidelity spec](../milestones/m4/actor-fidelity-spec.md)): species-correct proportions, coat markings, eyes with catchlights, and lit bodies with no sticker halo. The fox's tail flows as it runs, rabbits have ears and a hop, and every character has idle and huddle animations.
