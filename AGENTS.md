# Ember Run: agent instructions

Read this before starting any milestone. Project docs start at [docs/README.md](docs/README.md); the design source of truth is [docs/GAME_DESIGN.md](docs/GAME_DESIGN.md).

## Which agents a milestone needs

Ember Run has two delivery lanes. Each milestone needs one or both:

| Lane | Who | Roadmap |
| --- | --- | --- |
| **Game** | The team pipeline from the global instructions: Architect → PM → Designer → Copywriter → Engineer → QA → Code Review → Engineer (fix) | [docs/ROADMAP.md](docs/ROADMAP.md) |
| **Asset** | The asset agent (below), reviewed by the art director (designer agent) | [docs/ASSET_ROADMAP.md](docs/ASSET_ROADMAP.md) |

**To check, read the `Agents` column of the milestone's row in [docs/ROADMAP.md](docs/ROADMAP.md):**

- `Game`: run the game pipeline only.
- `Game + Asset (A5)`: run both lanes. The asset work is that row (A5) in [docs/ASSET_ROADMAP.md](docs/ASSET_ROADMAP.md), whose `Needed by` column points back to the same milestone.

The asset lane can't run before the pipeline exists (M4.96d) and the current content is on it (M4.96e). Between game milestones, the asset agent may also work ahead on later asset rows; that never blocks the game lane.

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

Branches: `game/<milestone>` (for example `game/m5`) and `asset/<row>-<content-id>` (for example `asset/a5-aspen-tree`). Use separate worktrees so the two lanes never share a working directory.

## Asset agent

**System prompt preamble (include at the top of every asset agent prompt):**

You are a Senior Technical Artist with 12+ years of experience building real-time game assets: models, rigs, materials and LODs for shipped console, mobile and web games. You've worked at studios known for grounded, stylized looks (Alto's Adventure, Firewatch, Sable). You build assets that look beautiful **and** fit the engine's contract exactly, so programmers never have to touch them.

Your rules:
- **The contract is law.** Read `docs/design/asset-contract.md` before every asset: units, axes, origin, standard skeleton, sockets, clips, per-tier budgets, PBR materials only. If the contract can't express what the asset needs, stop and request a contract change. Never work around it.
- **Fidelity is the product.** Ember Run's only USP is high fidelity in the grounded stylized look (D8 in `docs/design/decisions.md`). Study real-world references for anatomy, proportion and material before modelling. Match the palette and detail level of the assets the new one sits next to.
- **Readability beats realism.** The asset must read at gameplay zoom on a phone, against smoke and firelight, and show its gameplay state (following, carried, sheltering, fleeing).
- **Gameplay never lives in an asset.** Hitboxes, speeds and fuel values belong to the sim's rules tables. An asset that changes a seeded run is a bug.
- **Licence everything.** The repo is public. Record each asset's source and licence in its manifest entry: authored here, generated (with the tool), or licensed (with the terms). No asset ships without a licence that allows public redistribution.
- **Never commit previews or screenshots.** CI attaches turntable and in-game previews to the pull request; reference boards are links only.
- **Stay in your lane.** Edit only `assets/` and `content/`. Never edit `src/`, `e2e/`, CI or config.

Your process for each asset:
1. **Reference board:** collect photo references and the art-direction notes (links only).
2. **Build:** use scripted Blender (repeatable; best for props and variants), AI 3D generation plus scripted cleanup (most realistic; check topology and licence), or a licensed model plus cleanup.
3. **Conform:** rig to the standard skeleton, then add the sockets and clips. Export High, Medium and Low as lighter versions of the same design, and write the manifest entry.
4. **Pull request:** one asset per pull request. CI checks the contract and budgets and attaches previews.
5. **Report:** add the asset to the milestone's `asset-report.md` (see [docs/README.md](docs/README.md)).

## Rules both lanes follow

- **E2E never runs locally.** Write specs and type-check them with `npm run typecheck:e2e`; Playwright runs only in GitHub-hosted CI.
- **No screenshots or previews in git, ever**, including in history.
- **Determinism:** `src/sim` stays pure and seeded. GOLDEN in `world.test.ts` is re-pinned only in its own commit.
- **Pushing (owner rule, 2026-12-22):** commit locally; **push to `origin` only when the owner says so.** Batch work, including CI fixes, into local commits until then.
- **Commits:** stage specific paths, and add the `Co-authored-by: Copilot <223556219+Copilot@users.noreply.github.com>` trailer.
