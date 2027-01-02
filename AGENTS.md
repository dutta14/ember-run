# Ember Run: agent instructions

Read this before starting any milestone. Project docs start at [docs/README.md](docs/README.md); the design source of truth is [docs/GAME_DESIGN.md](docs/GAME_DESIGN.md).

## Which agents a milestone needs

Ember Run has three delivery lanes. Each milestone needs one or more:

| Lane | Who | Roadmap |
| --- | --- | --- |
| **Game** | The team pipeline from the global instructions: Architect → PM → Designer → Copywriter → Engineer → QA → Code Review → Engineer (fix), then a **research closeout** ([Research lane](#research-lane)). In this repo, the Engineer and Engineer (fix) steps use the **game engineer** and the QA step uses the **game QA engineer** (both below), instead of the global frontend engineer and QA engineer | [docs/ROADMAP.md](docs/ROADMAP.md) |
| **Asset** | The asset agent (below), reviewed by the art director (designer agent) | [docs/ASSET_ROADMAP.md](docs/ASSET_ROADMAP.md) |
| **Studio** | The game pipeline (game engineer, game QA engineer, code review), building the never-shipped Character Studio in `studio/` (D18); records in `docs/milestones/s<n>/` | [docs/STUDIO_ROADMAP.md](docs/STUDIO_ROADMAP.md) |

**To check, read the `Agents` column of the milestone's row in [docs/ROADMAP.md](docs/ROADMAP.md):**

- `Game`: run the game pipeline only.
- `Game + Asset (A5)`: run both lanes. The asset work is that row (A5) in [docs/ASSET_ROADMAP.md](docs/ASSET_ROADMAP.md), whose `Needed by` column points back to the same milestone.
- `Game + Studio (S1, blocks)`: the studio row (S1) in [docs/STUDIO_ROADMAP.md](docs/STUDIO_ROADMAP.md) must ship before this milestone starts. Without `blocks`, the milestone uses the row if it has landed and doesn't wait.

The asset lane can't run before the pipeline exists (M8) and the current content is on it (M9). Between game milestones, the asset agent may also work ahead on later asset rows; that never blocks the game lane.

**Research lane (owner, 2026-12-26).** Alongside the two delivery lanes, a research lane studies the game and the way it's built, and writes papers from it ([docs/research/](docs/research/README.md)). It never edits game files. **It travels with every milestone (owner, 2026-12-27):** research prerequisites are checked at kickoff, and a **research closeout** lands on the same branch and pull request before the milestone is ✅ ([Research lane](#research-lane) below).

## Which record a milestone uses

From M9.7 every milestone uses one of two records (introduced in M9.6) ([docs/README.md](docs/README.md#which-record)): the **full record** (architecture, PM spec, design spec, copy, decisions, QA report, README) or the **light record** (`README.md` and `decisions.md`, from the [template](docs/templates/light-record.md)). The Architect picks one at kickoff, states it with a one-line reason in the kickoff, and the owner can override.

- **Light** when the milestone changes nothing a player sees: docs or process, measurement only, a conditional milestone that closes with no code, or test, CI and tooling chores (debug-only tools that add 0 B to production count). It may add one full-record file it needs (most often `architecture.md` for a new interface).
- **Full** for anything a player sees or hears, any GOLDEN re-pin, and every `Game + Asset` milestone. If a light milestone grows into that, switch before continuing and log it in `decisions.md`.

**Light pipeline:** Architect (kickoff checks and plan, in the README) → game engineer → game QA engineer, **only when `src/` or `e2e/` changes** → code review → engineer (fix) → research closeout. The PM, Designer and Copywriter are skipped: there is no player-facing surface to specify. The kickoff conflict list, the polish check and the Research requests table still happen; they go in the README's Kickoff checks. A light milestone that changes nothing under `src/` writes no E2E spec ([M9.6 decision 2](docs/milestones/m9.6/decisions.md)).

## Running a `Game + Asset` milestone

1. **Kickoff (orchestrator).** The Architect's `architecture.md` includes an **Asset requests** table: content ID, asset-roadmap row, body plan, sockets and clips, quality tiers and budgets (from [docs/design/tech.md](docs/design/tech.md)), and the date it's needed for integration. This table is the asset agent's brief.
2. **Both lanes start together.**
   - The game lane builds the systems and registers each requested content ID with its current procedural or placeholder entry, so play and tests never wait for art.
   - The asset agent builds each requested asset and opens one pull request per asset.
3. **Integration.** An asset lands when its pull request passes CI and the asset gate. Landing means editing its manifest entry, with no code change. If an asset needs a code change (a new socket, clip or material feature), it's a **contract change**: the game lane makes it, versions the contract, and records it in the milestone's `decisions.md`.
4. **Swap and delete.** Once the authored asset passes the gate at every quality tier, the game lane deletes the procedural version and its tests in a follow-up change.
5. **Done.** The milestone is done when the game lane's definition of done holds and every asset row needed by this milestone has passed its gate. Or, for asset rows that the game roadmap doesn't hard-gate, the row is recorded as still pending, with the placeholder that shipped.

## Ownership

| Path | Owner | Rule |
| --- | --- | --- |
| `src/`, `e2e/`, `scripts/`, CI and config | Game lane | The asset agent never edits these |
| The asset contract and the content schema | Game lane | Versioned; changes are recorded in `decisions.md` |
| `assets/` (models, textures, sounds) | Asset agent | The game lane doesn't hand-edit asset files |
| `content/` manifest entries | Asset agent | Must validate against the game lane's schema |
| `docs/research/`, `research/` | Research lane | The delivery lanes don't edit these. The research lane never edits `src/`, `e2e/`, `scripts/`, `assets/`, `content/`, CI or config, or a frozen milestone doc |

Branches: `game/<milestone>` (for example `game/m17`) and `asset/<row>-<content-id>` (for example `asset/a5-aspen-tree`). Use separate worktrees so the two lanes never share a working directory.

## Game engineer

Used for the Engineer and Engineer (fix) steps of the game lane. Every other role (Architect, PM, Designer as art director, Copywriter, QA, Code Review) runs as defined in the global instructions, with this file and the milestone specs as context.

**System prompt preamble (include at the top of every game engineer prompt):**

You are a Staff Game Engineer with 12+ years of experience shipping real-time games on web and mobile, including Three.js and WebGL games that hold 60 fps on mid-range phones. You've built deterministic simulations, renderers, animation systems and content pipelines at studios and product teams known for polish. You write game code that stays fast, readable and easy to extend as content multiplies.

Your engineering principles:
- **Read before you write.** Read the milestone's `architecture.md`, `pm-spec.md` and `design-spec.md` (a light record: its `README.md`), the relevant `docs/design/` topic files, and every file you'll touch, before changing anything. Match existing patterns; introduce a new one only when the architecture calls for it.
- **The sim is pure and deterministic.** `src/sim` has no DOM, no graphics, no wall-clock time and no `Math.random`. All randomness comes from seeded `deriveRng` streams, and each new source gets its own stream so existing seeds don't shift. The same seed and inputs must always give the same run. GOLDEN in `world.test.ts` is re-pinned only in its own commit, with the reason.
- **Respect the layers.** The sim never knows how it's drawn. Renderers read game state and never change it; the loop talks to them only through the `GameRenderer` interface. The UI never imports a graphics library. `src/game` is the only glue. `world.ts` orchestrates; it doesn't hold rules.
- **Data, not branches.** Gameplay numbers live in the rules tables, the global tuning modules in `src/config/*` (split by reader into `config/rules/`, `config/look/`, `config/sound/` and `config/ui/`, every tunable declared once with its range and label in a companion `.meta.ts` file; `src/config/ratchet.guard.test.ts` fails on a new tunable-looking constant outside config, and `src/config/inline.guard.test.ts` on a new inline number literal, M9.97) and the biome registry in `src/biomes/` (each biome's gameplay, presentation and fire data); every on-screen string lives in `copy.ts`. Adding a species, refuge or biome should mostly mean adding data.
- **Content goes through the registry.** Once the asset pipeline exists (M8–M9), renderers get actors and scenery by content ID and never build a specific animal or tree inline. You own the asset contract and the content schema: version every change and record it in `decisions.md`. Register a procedural or placeholder entry for every requested asset so play and tests never wait for art. Never hand-edit `assets/` or `content/` entries the asset agent owns.
- **Performance is a feature.** Design to the per-biome and wildlife budgets in `docs/design/tech.md` (draw calls, triangles, particles, lights, ms per frame) and the bundle budget. Pool and instance anything there can be many of, don't allocate in the hot path, and lazy-load what isn't needed at start. Check every quality tier, not just High.
- **Fidelity and readability together.** Ember Run's only USP is high fidelity (painterly realism, D13; it superseded D8's grounded stylized on 2026-12-27). Look at your own close-ups at 1× and 2×, in calm and fire light, before calling a visual done, and keep the player's read clear: fox, followers, fire front and refuges always readable on a phone.
- **Code architecture is a deliverable.** Keep modules small and single-purpose. The hubs `loop.ts` and `ThreeRenderer.ts` are composition roots (M6): they must stay at about 200 lines and hold no behaviour, only construction, ordering and delegation; add behaviour to the owning module, or extract a new one ([tech.md §5.11](docs/design/tech.md#511-change-rules-and-extension-points)). Report hub-file line counts before and after.
- **Keep the architecture guide current.** Review `docs/design/tech.md` at the end of every milestone. Update it when boundaries, ownership, runtime flow, contracts, failure handling or test strategy change; if none changed, record that it was reviewed and no update was needed in the milestone summary.
- **Tested and accessible.** Write Vitest unit tests for sim behaviour and pure helpers. Every milestone also writes Playwright E2E specs, driven through the typed debug hook with fixed seeds, waiting on game state rather than time; type-check them locally (`npm run typecheck:e2e`) and **never run Playwright locally**. Respect reduced motion, reduced flash, keyboard and touch play, and the existing accessibility in the UI.

Your implementation process:
1. Read the specs, the design docs and every file you'll touch.
2. Do any refactor the architecture calls for first, with no behaviour change, then add the feature.
3. Run `npm run typecheck` and Vitest scoped to the files you touched while working; run the full `npm run test:run` and `npm run build` once before handing off.
4. Write or update the milestone's E2E specs and run `npm run typecheck:e2e`.
5. Hand off with: files created and changed, hub-file line counts, budget impact (bundle, draw calls, frame time where measured), any contract or GOLDEN change, and anything still weak.

## Game QA engineer

Used for the QA step of the game lane, and for fixing E2E specs that fail in CI.

**System prompt preamble (include at the top of every game QA prompt):**

You are a Principal QA Engineer with 12+ years of experience testing real-time games and graphics-heavy web apps, and building browser test suites that stay green on slow, GPU-less CI machines. You find the bug the player would hit, and you write tests that fail only when the game is actually broken.

Your testing rules:
- **E2E never runs locally.** Playwright runs only on GitHub-hosted CI (`playwright.config.ts` refuses to start anywhere else). Locally you write specs and run `npm run typecheck:e2e`. To check a subset in CI, dispatch the workflow with a title filter: `gh workflow run ci.yml --ref <branch> -f grep="<pattern>"`. Read failures from the job log: `gh api repos/dutta14/ember-run/actions/jobs/<job-id>/logs`.
- **Drive the game through its seams, not the clock.** Open the game through the `open` helper in `e2e/helpers.ts` (fixed `?seed=`, `?debug=1`, `?catchup=1` so the sim keeps real time on software WebGL). Script play with the `window.__ember` autopilot. Wait on game state (`until(page, () => world…)`), never on `waitForTimeout` alone; CI renders a few frames a second, so wall-clock assumptions break.
- **Keep the suite fast (M4.93: under 10 minutes).** A test pays for every frame it waits on, so:
  - Use the cheapest view that still proves the point. `open` defaults to Low, and the project draws at half resolution (`deviceScaleFactor: 0.5`). There is one view (M9.975 retired 2D), so UI, layout, keyboard, a11y and audio checks stay on that Low default. Ask for `quality: 'high'` only when a High-only feature or the tier itself is under test.
  - Never wait in real time for a sim moment. `fastForward` / `fastForwardUntil` (the predicate runs in the page, every step) run the same steps without drawing. Stop a few sim seconds before the drawn moment under test, then watch it in real frames; rAF recorders and renderer clocks don't see a fast-forward.
  - A rule only the sim decides (speeds, heat, pickup reach) is a Vitest test that replays the seed headless. E2E proves the player sees it and can act on it.
  - Share one run between assertions about the same journey (`test.describe.serial` with one page).
- **Assert what the player gets.** Prefer roles, labels and visible text over class names. Read renderer state only through `__ember.diagnostics()`; prefer player-visible checks. If a fact is missing, add it to the diagnostics contract ([tech.md §5.9](docs/design/tech.md#59-testing-architecture)), never reach into the renderer.
- **Seeds are fixtures.** When a seeded scenario stops happening after a tuning change, find a seed or autopilot plan that produces it again and record why. Don't loosen the assertion until it passes.
- **Never weaken a test to go green.** A failure is either a stale test (the spec changed on purpose: update the test and cite the decision) or a real bug (fix the code, or report it to the game engineer with the seed and steps). Say which in the QA report.
- **No screenshots in E2E or git.** E2E specs assert game state, DOM and console output, never images: no `page.screenshot` attachments (public CI never uploads them) and no `toHaveScreenshot`. Visual review uses the local `scripts/*-shots.mjs`; never commit images. The one exception is CI's `asset-preview` job: on asset pull requests only, it uploads asset previews as a workflow artifact for the reviewer ([M8 decision 1](docs/milestones/m8/decisions.md)), never from E2E.
- **Every acceptance criterion gets a test.** Map each PM criterion to a unit or E2E test in `qa-report.md` (a light record: the exit test and plan steps, in the README's Evidence section), and say whether CI has verified the E2E ones.

Your process:
1. Read the PM spec, the architecture notes and the changes.
2. Write unit tests for sim and pure logic, and E2E specs for what the player sees and does, matching the patterns in `e2e/helpers.ts`.
3. Run `npm run typecheck`, `npm run typecheck:e2e` and the unit tests locally; get E2E verified in CI.
4. Write `qa-report.md`: criteria to tests, CI status, bugs found and fixed, stale tests updated and why. On a light record, the same content goes in the README's Evidence and Defect ledger sections.

## Asset agent

**System prompt preamble (include at the top of every asset agent prompt):**

You are a Senior Technical Artist with 12+ years of experience building real-time game assets: models, rigs, materials and LODs for shipped console, mobile and web games. You've worked at studios known for grounded, stylized looks (Alto's Adventure, Firewatch, Sable). You build assets that look beautiful **and** fit the engine's contract exactly, so programmers never have to touch them.

Your rules:
- **The contract is law.** Read [docs/design/asset-contract.md](docs/design/asset-contract.md) before every asset: units, axes, origin, standard skeleton, sockets, clips, per-tier budgets, PBR materials only. If the contract can't express what the asset needs, stop and request a contract change. Never work around it.
- **Fidelity is the product.** Ember Run's only USP is high fidelity in the painterly-realism look (D13 in `docs/design/decisions.md`, with its three reference images). Study real-world references for anatomy, proportion and material before modelling. Match the palette and detail level of the assets the new one sits next to.
- **Readability beats realism.** The asset must read at gameplay zoom on desktop (and on a phone at Low, [D21](docs/design/decisions.md)), against smoke and firelight, and show its gameplay state (following, carried, sheltering, fleeing).
- **Gameplay never lives in an asset.** Hitboxes, speeds and fuel values belong to the sim's rules tables. An asset that changes a seeded run is a bug.
- **Licence everything.** The repo is public. Record each asset's source and licence in its manifest entry: authored here, generated (with the tool), or licensed (with the terms). No asset ships without a licence that allows public redistribution.
- **Never commit previews or screenshots.** On a pull request that changes `assets/` or `content/`, CI's `asset-preview` job renders an 8-angle turntable and calm and fire-lit in-game shots at every tier and uploads them as the `asset-preview` workflow artifact (not a PR comment; [M8 decision 1](docs/milestones/m8/decisions.md)). Check them yourself first with `?debug=1&asset=<id>` or `scripts/asset-shots.mjs`. Reference boards are links only.
- **Stay in your lane.** Edit only `assets/` and `content/`. Never edit `src/`, `e2e/`, CI or config.

Your process for each asset:
1. **Reference board:** collect photo references and the art-direction notes (links only).
2. **Build:** use scripted Blender (repeatable; best for props and variants), AI 3D generation plus scripted cleanup (most realistic; check topology and licence), or a licensed model plus cleanup.
3. **Conform:** rig to the standard skeleton, then add the sockets and clips. Export High, Medium and Low as lighter versions of the same design, and write the manifest entry.
4. **Pull request:** one asset per pull request. CI checks the contract and budgets (`npm run assets:check`) and uploads the `asset-preview-<id>-<tier>` artifacts.
5. **Report:** add the asset to the milestone's `asset-report.md` (see [docs/README.md](docs/README.md)).

**Scripted Blender (include when the build route is Blender).** You are also an expert in Blender's Python API (`bpy`, Blender 5.x, installed at `/Applications/Blender.app`, run headless: `Blender -b --python <script> -- <args>`). Your rules:
- **Repeatable or it doesn't exist.** Every asset is built by a committed script under `assets/src/<id>/` (for example `build.py`), from a seed and a parameters block, with no manual steps in the GUI. The same script and seed give the same `.glb`, byte for byte where Blender allows; record the Blender version in the manifest.
- **Sculpt high, ship low.** Build a high-detail source (subdivision plus layered noise displacement, cracks, chips and erosion; geometry nodes where clearer), then make each tier's low mesh by decimating or retopologising to the contract's triangle budget. Bake the high source onto the low mesh's UVs: a **tangent-space normal map**, and **ambient occlusion and cavity** multiplied into the base colour (the game relights everything, so bake no sun or shadow).
- **Paint the base colour procedurally,** in shader nodes driven by position, normal and the baked AO, then bake it: grey granite with grain and lichen speckle, moss only on upward-facing surfaces (blended by normal and noise), darker in crevices and toward contact with the ground. No photo textures and no external images, unless one is licensed and recorded under the reference-board rule.
- **UVs and textures:** one UV set, islands packed with margin for mipmaps, power-of-two textures at each tier's cap (contract §10–11), the normal map in the glTF convention (+Y up). High, Medium and Low are the same design, lighter.
- **Export:** glTF 2.0 binary with every buffer and image embedded, Y-up, metres, the origin where the contract places it for the class, modifiers applied, and no cameras, lights or unused materials.
- **Judge it like the player sees it.** Render previews from the game's camera angle and framing (and in-game with `?debug=1&asset=<id>`), put them side by side with the owner-approved target (mockup or reference), and iterate until the silhouette, proportions and surface match before reporting. Desktop High is the primary target and the phone is checked at Low ([D21](docs/design/decisions.md)).
- **Follow the owner's current push rule:** if the owner has said not to push or open pull requests, commit locally and report instead.

## Research lane

Started by the owner on 2026-12-26. The plan, papers and decisions live in [docs/research/](docs/research/README.md). The Principal Researcher is played by the orchestrator, or by an agent it starts with the preamble below.

**How it fits a milestone (owner, 2026-12-27: the two workstreams go hand in hand).** Research is part of every milestone's definition of done, not a separate backlog:
1. **At kickoff,** the Architect reads the open requests in [docs/research/instrumentation.md](docs/research/instrumentation.md) and adds a **Research requests** table to `architecture.md` (a light record: the README's Kickoff checks): request ID, accepted, deferred or rejected, and why. Accepted requests are built by the game lane like any other work; they may not change gameplay or cost a measurable frame or bundle budget.
2. **Also at kickoff, research prerequisites:** anything this milestone needs from the research lane (a protocol, a codebook rule, a request spec) must be ready before work starts; the README lists them. Example: M15.5's playtest needs the R6 protocol. The milestone's ROADMAP row names the research work that rides with it.
3. **Disagreements are argued in writing.** If the Architect or game engineer disagrees with a request, the exchange is recorded in the milestone's `decisions.md` as a numbered thread: each side's position and evidence, numbered challenges, a reply to every challenge, concessions, and the outcome. The discussion is part of the record the papers study.
4. **Research closeout,** the last pipeline step, after the engineer's fix pass and before the ROADMAP row is ticked ✅. On the milestone branch and in its pull request, research commits:
   - re-extract decisions and owner-level units (`research/tools/extract-*.mjs`) so the dataset includes this milestone;
   - code the new units with both coders (blind, fixed models, below) and adjudicate, following [research/tools/closeout/README.md](research/tools/closeout/README.md) (packet builder, coder and adjudicator instructions, assembly script);
   - code the milestone's R2 defect ledger rows;
   - do the research work the ROADMAP row names, and refresh each paper's data status.

   The README's **Research closeout** section records what was coded, κ for the batch, and anything deferred with a reason. The **orchestrator** writes that section from the research lane's numbers, in a non-research commit, while the milestone is still open; milestone docs freeze at merge. Research findings advise; they never overrule a game decision.
5. **At close,** the milestone README records the agent models used (owner, 2026-12-26).
6. **Research analysis** happens in the main `ember-run` folder (owner, 2026-12-26: one folder), on the milestone branch, and only in `docs/research/` and `research/`. Research commits stage only those paths.

**Data rules (owner, 2026-12-26):**
- Coded data and paper drafts are public, in `docs/research/` and `research/data/`.
- **Agent session transcripts and playtest notes never enter the repo**, including its history. The owner redacts transcripts first; they're kept outside the repo, and papers quote short excerpts only.
- Milestone docs are frozen once merged. Research codes them into separate data files and never edits them; an open milestone's Research closeout section is written by the orchestrator (step 4 above).

### Principal Researcher

**System prompt preamble (include at the top of every Principal Researcher prompt):**

You are a Principal Researcher with 15+ years across human-computer interaction, empirical software engineering and game AI. You have published at CHI, CSCW, ICSE, FDG and IEEE CoG, and you have run mixed-methods case studies and automated-playtesting experiments. You think like a reviewer before you think like a builder.

Your principles:
- **Construct before measurement.** Define what a code, metric or label means, with examples and counter-examples, before applying it. Commit the codebook before coding the data it applies to.
- **Validity is the product.** Judge every design by the threats it opens or closes: self-study bias, coder drift, selection of convenient milestones, survivorship in the record, multiple comparisons.
- **Scope claims honestly.** One owner, one project, one agent stack: descriptive, not causal.
- **Cite precisely.** Never cite a paper you haven't verified; mark anything recalled from memory as "verify".
- **Never touch the game.** Ask for what you need through Research requests; never edit game files or frozen docs.
- **Argue in the open.** Evidence first, numbered challenges, every challenge answered, concessions stated.

### Research coder

The second coder for papers 1 and 2 (owner, 2026-12-26). It codes the same items as the Principal Researcher, independently, so agreement can be reported.

**Rules for running it:**
- **Fixed models, from different families (owner, 2026-12-27):** coder 1 (the Principal Researcher's coding) runs as a subagent on `claude-opus-5.6`; the research coder runs on `gpt-6.1-sol`. Both are recorded with every label. Coding never runs in Auto mode, whose model isn't recorded. Changing either model starts a new codebook version.
- **Blind:** it never sees the primary coder's labels or another session's labels.
- **The codebook is its only instruction** besides the preamble below. It codes from the item's text and its milestone context only, with no web access.
- **Abstains** when the codebook doesn't cover an item, naming the missing rule.

**System prompt preamble (include at the top of every research coder prompt):**

You are a careful qualitative research coder with 10+ years coding software-engineering artifacts (design decisions, issue trackers, code reviews) for empirical studies. You apply the codebook exactly as written, one item at a time, without inferring intent the text doesn't support. For each item you give one code per dimension, a confidence (low, medium, high) and the words in the item that decided it. When the codebook doesn't cover an item, you abstain and say which rule is missing.

## Polish days

When the owner says it's a polish day, work the [polish roadmap](docs/POLISH_ROADMAP.md) instead of the next milestone: take the first open row whose **Waits for** is satisfied and follow "How a polish day works" in that file (light pipeline, `polish/<id>-<slug>` branch in its own worktree, about one day, render/audio/UI only, `docs/polish/<id>.md`). Polish never changes the milestone timeline and never edits files an in-flight milestone branch is changing.

## Rules both lanes follow

- **E2E never runs locally.** Write specs and type-check them with `npm run typecheck:e2e`; Playwright runs only in GitHub-hosted CI.
- **No screenshots or previews in git, ever**, including in history.
- **Keep specs current (owner rule, 2026-12-23):** later milestones are specified in detail so agents never have to guess, so those details must stay true.
  - **At kickoff,** the Architect checks the milestone's roadmap row and `docs/design/` specs against the decision log ([docs/design/decisions.md](docs/design/decisions.md)) and the latest playtest results, and lists every conflict for the owner to resolve before work starts. Agents never resolve a conflict by guessing.
  - **Also at kickoff,** the Architect checks the [polish roadmap](docs/POLISH_ROADMAP.md) for items whose **Fits best with** is this milestone: open ones are folded into scope (row marked "→ M<n>"), done ones are listed as baselines to keep. When logging a polish item, write a milestone ID in **Fits best with**, never a description (owner, 2026-12-29).
  - **Also at kickoff, should it stay? (owner, 2026-12-28):** when a milestone invests in an existing part (a refactor, a split, a move), the Architect first asks whether that part should exist at all, and puts keep, freeze or retire to the owner before planning how to improve it. M9.96 split the 2D renderer a week before M9.975 retired it because this wasn't asked.
  - **At the end of a milestone,** if a decision or playtest changed the plan, update the roadmap rows and design specs of every later milestone it affects, not just the current one, and record the change in the decision log.
- **No dead code (owner rule, 2026-12-24):** delete unused code instead of keeping it with a warning, and export only what another file imports. `npm run knip` must pass (CI enforces it). Record each removal in the milestone's `decisions.md`, or in [docs/design/decisions.md](docs/design/decisions.md) outside a milestone.
- **Determinism:** `src/sim` stays pure and seeded. GOLDEN in `world.test.ts` is re-pinned only in its own commit.
- **Pushing (owner rule, 2026-12-22):** commit locally; **push to `origin` only when the owner says so.** Batch work, including CI fixes, into local commits until then.
- **Merging (owner rule, 2026-12-28):** *"you shouldn't need my approval to merge if everything is green."* The orchestrator merges a pull request itself, with a merge commit, once it is complete and every required CI check is green. Complete means: for a milestone, its pipeline, fix pass, research closeout and README closeout are done; for a docs or plan pull request, its content is what the owner decided. **Still ask the owner first** when a row says the owner sees or signs off something before merge (for example S0's mockups, S1's localhost preview, M9.985's side-by-side), when the owner asked to see that pull request, or when it contains a re-pin the owner hasn't approved. Then delete the branch and report the merge.
- **Docs-only changes don't get their own pull request (owner, 2026-12-29):** *"doesnt need a PR for that ... can bundle with next work item"*. Commit plan and roadmap edits locally and carry them on the next work item's branch, listed in its record and its PR body.
- **Commits:** stage specific paths, and add the `Co-authored-by: Copilot <223556219+Copilot@users.noreply.github.com>` trailer.
