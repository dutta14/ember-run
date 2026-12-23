# Decisions and decision log

[← Game design](../GAME_DESIGN.md) · Section numbers match the original single-file design doc, so references like "GAME_DESIGN §3.4" still point here.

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
  - **Owner:** GAME_DESIGN.md had grown to about 440 lines, so it was split. GAME_DESIGN.md keeps the idea, north star, pillars and core loop, plus an index. The detail moved to `docs/design/` (systems, animals, refuges, world, presentation, tech, decisions) and `docs/ROADMAP.md`. Section numbers are kept, so older references still resolve.
  - **Owner:** biomes and wildlife now correlate. A wildlife-by-biome table (design/world.md §3.8.2, based on real western North American ecology) ties M5.5–M5.7 to the biomes of M5–M5.2. Each biome milestone names its signature wildlife and builds that habitat.
  - **Owner** spotted that §4.3 still said "stylized and low-detail", which predates D8 and the high-fidelity north star. Rewrote §4.3 Look and Characters to say *grounded stylized*, held to the fidelity bar: faceted geometry, real detail. Refreshed the stale low-poly wording in §4.2.
  - **Owner:** added M4.95 Perf baseline (phone), tested over the local network, before the world milestones, so M5–M5.7 design to real phone budgets. GitHub Pages deployment stays in M8: the repo stays private until then.
  - **Owner:** three game-design gaps found in the duck-hunts comparison were added to the roadmap. A difficulty curve spec in M4.95 (now "Baselines: phone perf + difficulty curve") so the biomes tune to one curve. First-minute onboarding moved from M9 to M6. A new M6.5 Game feel pass that polishes the confirmation of every player action.
  - **Owner:** the cold playtests and their fixes moved from M9 into M8, before the repo goes public (D9: polished before public). M9 Portfolio launch left the roadmap for a new MARKETING.md, so the roadmap is game development only and ends at M8.
  - **Owner:** superseded the private-source plan. M4.92 publishes the source and establishes GitHub-hosted CI; local hooks never run E2E. M8 still owns the first playable deployment and release, and portfolio promotion remains separate.
  - **Owner:** the architecture must scale before M5 multiplies biomes, content and wildlife. M4.95 gained phone frame breakdown (sim vs render vs GPU) and blocking CI bundle gates. New M4.96a–f, in dependency order: typed test diagnostics (so E2E survives the refactors), splitting the `loop.ts` and `ThreeRenderer.ts` hubs, a biome registry with gameplay and presentation separated, an asset pipeline with a written asset contract so a separate **asset agent** can add models (e.g. a more realistic fox) with no code change, moving all existing content onto that pipeline, and moving the sim into a Web Worker only if M4.95 measurements justify it. Authored assets replace procedural ones outright once they pass the fidelity gate: no long-term duplicate procedural versions. Fire, smoke, terrain, water and sky stay procedural.
  - **Owner:** assets get their own parallel roadmap ([ASSET_ROADMAP.md](../ASSET_ROADMAP.md)) owned by a separate asset agent. M4.97 proves the pipeline on the fox; after that, assets land whenever they pass the gate, without blocking game milestones. Everything is not replaced in one milestone: the asset work is long and is content, not architecture. New biome content from M5 on is authored first. Trees are trialled before being replaced, because they burn in stages and are drawn in batches. Every asset records its licence, because the repo is public.
  - **Owner:** A1–A4 (fox, core animals, refuges and props, pine trees) all move into M4.97 "Authored core content", so M5 builds new biomes on fully authored core content. Accepted trade-off: M5 starts later. The fox still goes first to prove the contract, and the pine tree trial can still conclude that trees stay procedural.
  - **Owner:** split the former M4.95 and reordered the architecture milestones. M4.96a–e land first; M4.96f profiles that build on a phone and determines whether the worker (formerly M4.96f, now M4.96g) is warranted. M4.96h sets the final performance budgets and CI gates after the worker ships or is skipped. The difficulty curve is game design, not performance work, so it is its own milestone, M4.96i, before M4.97 and M5.
  - **Owner:** added M4.93 Fast E2E before the M4.96 architecture work. The suite took about 31 minutes on CI, which is a pain point for every change. Rules the sim decides are tested headless in Vitest; E2E proves what the player sees and does.
  - **M4.93 Fast E2E:** E2E draws at half resolution (`deviceScaleFactor: 0.5`) and defaults to Low; 2D for UI checks; High only when a High-only feature or the tier is under test. Sim moments are reached with the debug fast-forward, never by waiting. Rules only the sim decides are tested in Vitest. Measured on CI: a High frame is ~2.8 s, Low ~1 s, 2D ~0.3 s.
  - **M4.92 CI E2E (found by cloud E2E):** the phone bottom sheet's height cap rose from `min(70dvh, 560px)` to `min(75dvh, 600px)` (supersedes the M3.6 design spec's value): How to play needed about 582 px on a 430×860 phone and scrolled by 22 px. The renderer's 0.1 s animation-step cap moved from both renderers into the loop (`RENDER.MAX_ANIM_DT`), identical for players and lifted with `?debug=1&catchup=1`, so camera easing and fades keep pace with the sim on CI's software WebGL.
