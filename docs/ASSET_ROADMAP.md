# Ember Run: Asset roadmap

[← Game design](GAME_DESIGN.md) · [Game roadmap](ROADMAP.md) · The **asset agent's** roadmap. It runs in parallel with the game roadmap: the game agent owns code, the loader and the asset contract; the asset agent owns `assets/` and `content/` and delivers models, textures and sounds through pull requests that CI validates. New content reaches the game with no code change. How to run the asset agent, and how it hands off to the game lane, is in [AGENTS.md](../AGENTS.md).

## How the two roadmaps connect

- **Starts after M9.** The pipeline (M8) and the move of existing content onto it (M9) come first. Until then there is nowhere to deliver an asset to.
- **A1–A4 are M16 — Authored core content.** The core content is delivered jointly with that game milestone, and M17 — Biome system + Aspen grove starts only after it. The fox comes first and proves the pipeline end to end; anything the contract got wrong is fixed there, once, before the other assets are built.
- **After M16, the two roadmaps run independently.** Every asset row names the game milestone that **needs it by**. A row that is late does not block its game milestone: the game ships with the procedural version or placeholder content, and the asset lands when it passes its gate.
- **New content is authored first.** From M17 on, new biome trees, props and wildlife are built as authored assets from the start, so no new procedural actor is written only to be replaced.

## The gate for every asset

An asset is done when all of these are true. Only then does it replace the procedural version, which is then **deleted**:

1. **Contract:** it passes the CI contract check in [design/asset-contract.md](design/asset-contract.md) (contract v1, M8): scale, axes, origin, standard skeleton, sockets, animation clips, per-tier budgets, PBR materials (exported as-is; the game draws their base colour and normal map in its own look, [M8 decision 9](milestones/m8/decisions.md)).
2. **Fidelity:** it passes the M4.5 art-direction gate at 1× and 2×, calm and fire-lit, at High, Medium and Low. Low is a lighter version of the same asset, not a second design.
3. **Consistency:** it reads as the same world as the assets around it: painterly realism ([D13](design/decisions.md)), the shared palette, and matching detail levels.
4. **Readability:** the player can still read it in play: silhouette against smoke and fire, size at gameplay zoom, and the state it shows (following, carried, sheltering, fleeing).
5. **No gameplay change:** hitboxes, speeds and fuel values live in rules tables, never in the asset. The seeded golden tests and E2E pass unchanged.
6. **Licence recorded:** the repo is public, so every asset's source and licence go in its manifest entry (authored here, generated and by which tool, or licensed and under what terms). No asset without a licence that allows public redistribution.

Review happens on the pull request. CI's `asset-preview` job renders a turntable and calm and fire-lit in-game shots of each changed entry at every tier (one parallel job per entry and tier) and uploads them as workflow artifacts (no PR comment, read-only token; [M8 decision 1](milestones/m8/decisions.md)). The reviewer opens the artifacts for gates 2–4; previews are never committed.

## How the asset agent works

Every asset follows the same pipeline:

1. **Reference board:** real-world photo references and the art-direction notes for that asset. Links only; no images committed.
   - **Looking at a photo** to judge shape, markings or colour is fine from any source.
   - **Anything fed into a generator** (image-to-3D input, texture source, style reference) must be one of the following, because the output may be a derivative of its input:
     - an image the agent generated itself
     - a CC0 or public-domain image
     - a CC-BY image, with the attribution carried into the manifest

     Never use stock photos or images without a clear licence.
   - **Record each generator input** in the manifest entry: source URL, licence and author.
2. **Build:** scripted Blender (repeatable; best for props and variants), AI 3D generation plus scripted cleanup (most realistic; topology and licence must be checked), or a licensed model plus cleanup. Hero animals are expected to use the second or third route.
   - **Generator terms:** record the generator and the plan used. Some free tiers don't grant redistribution or commercial rights, and those fail gate 6.
   - **Required cleanup for AI output** (the game relights everything: sun, fire light, scorch, moods):
     - remove baked lighting and shadows from the base colour
     - decimate to the per-tier triangle budgets and rebuild the UVs
     - conform the palette to the shared one
   - **Style anchor:** review every generated asset side by side with the D13 references and, once M16 ships it, the D13 fox (never the faceted fox from before D13), so detail level and saturation don't drift between generations.
   - **Trees and foliage are not expected to come from image-to-3D:** it produces solid, blob-like crowns and can't express burn stages. Use a branch-and-leaf-card generator, scripted Blender or a licensed set.
3. **Conform:** rig to the standard skeleton, add sockets and clips, export High, Medium and Low, and write the manifest entry.
4. **Pull request:** CI checks the contract and budgets and uploads the previews as `asset-preview-<id>-<tier>` artifacts. The art director role reviews against the gate.
5. **Swap and delete:** merge, confirm in play, then delete the procedural version and its tests in a follow-up the game agent reviews.

## Milestones

**Textures ([D20](design/decisions.md), 2026-12-30):** every asset is textured to the painterly style guide written in M16's first step (A0): painted albedo, no baked light, no photo scans, compressed (KTX2/Basis) with mipmaps, within the tier's texture size limits and A0's provisional texture budget (final in M24.4, [D21](design/decisions.md)). Every gate below checks it, in calm and fire light, along with shape and readability.

| # | Assets | Needed by | Scope | Gate notes |
| --- | --- | --- | --- | --- |
| **A1** | Fox | M16 (first) | The hero, in two separately gated steps. **(a) Mesh:** form, markings and textures at three quality tiers, judged first as a static model. **(b) Rig and motion:** rig on the quadruped skeleton, gait-ready legs, `socket_mouth` for the ember, `socket_back` for a carried owlet, run, jump, land, idle and carry poses. Choose the rigging route (auto-rig plus manual fix, or manual) before generating the mesh: auto-riggers handle four-legged animals poorly, and most of A1's effort is expected in (b). **Fallback:** if (a) passes and (b) doesn't, the authored mesh ships driven by today's code gait, and that is recorded | The fox must stay readable at the smallest phone zoom and inside the refuge inset. The ember in its mouth reads at a glance |
| **A2** | Core animals: rabbit, deer, owlet, parent owl | M16 | The current followers, replaced one at a time, each **skinned** on the standard skeletons (quadruped; bird for the owls), driven by the game's gaits ([M8 decision 10](milestones/m8/decisions.md)). **The rabbit and deer gaits already exist** (built in [M9.985](ROADMAP.md), tuned in the studio's S1): their models bind to them, and gaits are only retouched for the authored proportions. **So does the owlet's** (owner, 2026-12-29): M9.985 builds the bird skeleton's runtime binding and the owlet's poses on it; the authored owlet binds to them, and the parent owl reuses that binding here; `parts` is for crowds and background wildlife (A8–A10). Follower states (joining, following, sheltering, fleeing, carried) must each read from the model. The rabbit also needs a **frozen crouch** (low body, ears flat, still) for the M15 opening. **Follow-up (M9):** once A2 has replaced rabbit, deer and owlet, delete the procedural `batch` path (`SpeciesInstances` in `actors/followerDraw.ts`, the follower generators) and its tests in a reviewed change; the parent owl moves onto the bird skeleton's binding (built in M9.985) here | Each animal stays distinct in silhouette from the fox and from each other in smoke |
| **A3** | Refuges and props | M16 (**the rock first, in M9.982**, owner 2026-12-30) | Rock outcrop (in M9.98's shape: a 20–30 m span, a trail-level crack mouth the followers crawl into, a mass 4–8 m high and 6–12 m deep, fitted per placement by `rockFit`), burnt meadow and stream set pieces; rocks, logs, stumps and other ground props from M3.7 | Refuge shapes must still say "safe here" before the marker appears |
| **A4** | Pine forest trees (trial) | M16 | **Trial first:** one pine species with green, scorched and charred burn stages driven through materials, wind sway and batched drawing. Only if the trial passes does the rest of the pine set follow. The trial is judged against the improved procedural conifer from M4.95 | Trees are drawn in large batches and burn in stages. If an authored tree can't match the procedural one's cost or burn read, trees stay procedural and that decision is recorded here |
| **A4.1** | Forest floor and foreground (pine) | M16.1 | Ferns, saplings, moss, mushrooms, berry bushes, needle litter; foreground branch and fern cards; old-giant, young, dead-standing and beetle-killed pine variants. Later biomes add their own sets in A5–A7 | Undergrowth is drawn in large batches, so cost per instance matters most. Foreground pieces must thin cleanly without popping |
| **A5** | Aspen grove biome set | M17 | Aspen trees, understorey, ground cover and props; the aspen's signature wildlife ([design/world.md §3.8.2](design/world.md#382-wildlife-by-biome)) | Built authored first. Must blend with pine at the biome boundary. The authored aspen is judged against the improved procedural aspen from M4.95 |
| **A6** | Chaparral hills biome set | M18 | Scrub, grasses, dry ground cover, rocks; signature wildlife | Built authored first |
| **A7** | Ridgeline and pond biome set | M19 | Outcrops, sparse trees, the pond refuge set piece; signature wildlife | Built authored first |
| **A7.1** | Season, water and animal homes | M19.1 | Gold aspen and late-summer palette variants; waterfall, rapids and wet-rock pieces; burrows, nests and dens per biome | Water pieces must match the procedural water's look. Animal homes must never read as refuges |
| **A7.2** | Traces of people | M19.2 | Fire lookout tower (distant), trail markers, an old wooden sign, an overgrown road, a fence line; each with charred and regrown states | No people, vehicles or aircraft (D12). Weathered and quiet, never the focus of the frame |
| **A7.5** | Regrowth set (Zen mode) | M21 | Per biome built so far: post-fire ground (ash with green breaking through), grass shoots, fireweed, aspen suckers, and greener refuge-island dressing; young owls for grown owlets ([design/modes.md §3.12.1](design/modes.md#3121-zen-mode-m21)) | Reuses the trees' charred stage rather than new snag models. Must read as hopeful, not bleak, and stay within a calm scene's budget |
| **A8** | Birds | M22 | Songbirds, woodpeckers, flocks, the hawk; the bird skeleton, flight and lift-off clips | Budgets come from M24.4 (was M12, [D21](design/decisions.md)); until then the provisional M9.8 targets. Flocks must stay within the wildlife budget at every tier |
| **A9** | Ground animals | M23 | Distant deer, elk or moose, and squirrels, per biome | Distant LODs carry most of the load |
| **A10** | Small life and aftermath | M24 | Butterflies, bees, fireflies, fish, dragonflies, beetles, a charred snag | Mostly small, cheap, instanced assets |
| **A11** | Unlockable characters and the hedgehog | M25 | Crow (glide and air ember-drop poses), Hare, the hedgehog follower | Each playable character reads as clearly as the fox |
| **A12** | Badger | M26 | Badger with digging clips; dug-soil strip props | The dig must read as a firebreak |
| **A13** | Final art pass support | M29 | Fixes and polish the M29 art pass asks for | No new species |

Sound stays procedural unless a milestone above decides otherwise; if it does, recorded sounds follow the same contract and gate (budgets, licence, review).
