# Ember Run: Studio roadmap

[← Roadmap](ROADMAP.md) · [Asset roadmap](ASSET_ROADMAP.md) · The **Character Studio**'s roadmap (owner, 2026-12-28; [D18](design/decisions.md)). The studio is a tool for tuning how the game's characters, cameras and world look and move, directly, instead of by asking an agent to edit numbers and rebuild. It grows here, row by row, in parallel with the game roadmap.

## What the studio is (fixed by D18)

- **A separate app in this repo, never shipped to players.** It lives in `studio/` with its own entry page and Vite config, and `npm run studio` serves it on its own port (5180). It is not a `?debug=1` page and never part of the game's build.
- **It uses the game's real code, through one API.** What you tune is exactly what plays, because the studio runs the game's own actor, animation, lighting and camera code. It never forks or copies that code.
- **Saving edits the game's config, nothing else.** Save writes the tuned numbers into `src/config/` in the working tree, seen as a normal git diff. Nothing commits on its own.
- **3D only (owner, 2026-12-28).** The studio designs, previews and tunes only the 3D renderer. There is no 2D viewport, no 2D/3D toggle and no 2D design work in any row: M9.975 retires the 2D renderer. Until it does, the tuning panel hides 2D-only keys (those from `config/look/pixi/`), so nothing tuned in the studio is lost when 2D goes.
- **Kept out of the game by a check.** CI fails if any studio code appears in the game's `dist/`, and both player bundles must be unchanged by a studio row.

- **One app, many workspaces (owner, 2026-12-28).** The studio grows by adding workspaces (characters, cameras, a seed and route map, replays, fire and ground, sound), all through `src/studio-api/`, not by adding new apps. A new never-shipped app needs a recorded decision saying why it can't be a studio workspace. Charts of research data belong in `research/tools/`, and command-line helpers in `scripts/`.

## The API boundary (owner, 2026-12-28)

*"The API layer and abstraction is important so that the studio and game do not interact with each other's implementation details."*

- **One door into the game:** `src/studio-api/`. The studio's browser code imports its `index.ts` and nothing else in `src/`. It exposes what the studio needs as a small, typed surface: build an actor, set its state and time, apply a light preset and a camera preset, and list the tunable numbers. It hides file layout, class names and how the game wires things.
- **Tunable numbers come from a registry, not file paths.** `src/studio-api/` publishes each tunable number with a stable key (for example `rabbit.hop.height`), its type, its range and a label. The studio builds its sliders from that list, so it never hard-codes a config name. Save goes through the API too: the game's side of the API knows which config module holds each key and how to write it, and the studio never touches `src/config/` directly. Writing files needs Node, so the save half (`save.node.ts`) is imported only by the studio's `vite.config.ts`, never by browser code.
- **No door the other way.** Nothing in `src/` imports `studio/`. The game doesn't know the studio exists.
- **Changing the API is a deliberate act.** A refactor in `src/` may move anything behind `src/studio-api/`, as long as the API keeps its promises. Changing the API itself is recorded as a decision in the milestone that changes it, and the studio is updated in the same pull request.

## Layout (owner, 2026-12-28)

`studio/` sits at the top level beside `src/`: `src/` is the game, `studio/` is the studio. Only the API lives in `src/`, because the game owns it.

```
src/studio-api/          game-owned, the only door
  index.ts               browser API: animals(), tunables(animal), states(animal),
                         lights(), TIERS, createStage(canvas), setValue(key, v),
                         pendingChanges(), saved(values), save types
  registry.ts            re-exports M9.97's src/config/registry.ts, plus the
                         animal → section → part map (2D-only keys excluded)
  states.ts              row state names → each animal's game inputs
  lights.ts              calm, fire-lit, rain, night (approximate); tiers
  stage.ts, settings.ts  the single-actor stage and its own numbers
  saveTypes.ts           the save protocol (plain data)
  save.node.ts           Node only: rewrites each key's literal in its config file
  registry.test.ts       check 3
  save.test.ts           check 4
  labels.test.ts         plain labels for every Characters value

studio/                  never ships
  index.html             its own entry page
  vite.config.ts         own root, localhost:5180, own dep cache, local endpoints
  saveServer.ts          POST /save/preview and POST /save → src/studio-api/save.node.ts
                         (same-origin, JSON, 1 MB cap; S1 decision 25)
  tsconfig.json          its own typecheck (check 1)
  src/
    main.tsx, App.tsx    Solid, like the game's UI (S1 decision 2)
    store.ts, history.ts the studio's state: values, undo and redo, save flow
    copy.ts, styles/     S0's copy, tokens and styles, moved in from the mockups
    components/          picker, states, timeline, viewport, tuning panel,
                         presets, dialogs (with *.test.tsx beside them)
  studio.guard.test.ts   check 2
  dist/                  `npm run studio:build` output (gitignored)
```

- **Builds stay apart:** the game builds from the repo-root `index.html`, which imports nothing in `studio/`; the studio builds from `studio/index.html` with its own Vite config, to `studio/dist/`.
- **One `package.json`:** the studio reuses the game's dependencies (Three.js, Solid). Scripts: `studio`, `studio:build`, `typecheck:studio`. S0's mockups and its `studio:mockups` script were deleted in S1.
- **Saving:** the studio's page posts a key and a value to its local server, which calls the API's save; only the API knows which file and entry to change.

## The four checks (owner, 2026-12-28)

Built in S1 and kept by every later row (S0 designs the UI; the checks start with S1's code):

1. **CI typechecks and builds the studio on every pull request,** so a game change that breaks it fails in the pull request that causes it.
2. **Import guards, both directions:** a guard test fails if `studio/` imports anything in `src/` other than `src/studio-api/`, or if anything in `src/` imports `studio/`.
3. **Sliders come from the registry:** the studio has no hard-coded tunable keys. A test fails if a registry key doesn't resolve to a number the game actually reads, or if the game reads a tunable that the registry doesn't list.
4. **Save round-trips:** a test sets a value through the API, saves it, reloads the game's config, and checks the game reads the new value. This is the check that catches a save going somewhere the game no longer reads.

## How it connects to the game roadmap

- **It runs in parallel** with the game milestones, like the asset lane. Between game milestones, studio rows may be built ahead.
- **Every row names the game milestone that needs it.** A late row does **not** block that milestone (the game tunes the old way), **except where the row says it blocks**. Today only S1 blocks: M9.99 waits for it (owner, 2026-12-28).
- **Design first:** S0 designs the shell, the workspace pattern and S1's workspace before any studio code. Later rows extend the S0 spec in their own record; a row that needs a new layout, not a new workspace in the pattern, records why.
- **Records:** each row is built through the game pipeline with the game engineer and game QA engineer ([AGENTS.md](../AGENTS.md#which-agents-a-milestone-needs)), with a light record in its own folder, **`docs/studio-milestones/<row id>/`** (for example `docs/studio-milestones/s1/`; owner, 2026-12-28: studio rows don't share the game's `docs/milestones/`). S0 is the exception to the light record: a design row, full record ([S0 decision 1](studio-milestones/s0/decisions.md)); each later row picks its record at kickoff. The research extractors read both folders, so its decisions and defects enter the research data like any milestone's, with a research closeout on the same branch.

## Rows

| # | Row | Needed by | Scope | Done when |
| --- | --- | --- | --- | --- |
| **S0** ✅ | Studio design | **S1 (blocks)** | Owner, 2026-12-28: *"There is no milestones on what the Studio UI should actually look like, before S1 starts."* Design only, no app code: the studio's design spec, which every later row follows. **3D only:** no 2D viewport, toggle or 2D-specific panel is designed (owner, 2026-12-28). **For** the owner and future artists and collaborators, who don't read code; **desktop only** (laptop and large screen; phone checks, such as S2's camera rigs, use the game itself); a **quiet dark tool look** (like Figma, Blender or Unity) so the game's colours read true in the viewport. **(1) The shell:** workspace switcher, top bar with save state and a summary of unsaved changes, the viewport in the middle, panels at the sides. **(2) The workspace pattern** every row reuses: a picker, the viewport, a timeline, a tuning panel and presets, so S2–S5 add content, not layouts. **(3) S1's character workspace in detail:** the animal picker; the state list and timeline scrubber with slow motion and loop; the tuning panel built from the registry (grouped by key prefix, search, plain-language labels, provisional ranges marked, out-of-range values flagged, reset one value to its saved value); light and tier presets; before/after side by side. **(4) Save and undo:** what is live and what is saved, how unsaved changes show, a preview of the config change before writing, undo and redo. **(5) Visual language:** type, spacing, colour, focus states, keyboard shortcuts, accessibility (WCAG 2.1 AA for the tool's own UI). **(6) Copy:** labels, help text, empty states and errors, written for an artist, not an engineer. Full record (PM, designer, copywriter) in `docs/studio-milestones/s0/` | The owner clicks through static mockups served on localhost (plain HTML in `studio/mockups/`, no game code, never shipped) covering the shell, S1's workspace in every panel state, and save, undo and error flows, and approves them. The spec names the workspace pattern S2–S5 follow. S1's record cites the spec, and S1's exit test includes "matches the approved S0 mockups" |
| **S1** ✅ | Character tuning | **M9.99 (blocks)**; after S0 (design); builds on M9.97's config layout and registry ([M9.97 architecture §4, §7](milestones/m9.97/architecture.md#4-declaring-a-tunable)). Starts after M9.97 merges; the owner sees it running on localhost before it merges (owner, 2026-12-28) | The studio app itself, 3D only (2D-only registry keys hidden until M9.975 deletes them) (D18's rules, the API boundary with `src/studio-api/` and its registry, the four checks), plus: pick an animal (fox, rabbit, deer, owlet); play any state (run, jump, wade, huddle, fear, climb out, cheer, and M9.99's shake dry once it exists), scrubbed or in slow motion; sliders for the pose and animation numbers in `src/config/look/`, live; light presets (calm, fire-lit, rain, night) at every quality tier; Save. **From S0** ([S0 decisions 7, 11, 18](studio-milestones/s0/decisions.md)): move S0's `tokens.css`, `studio.css` and `copy.js` into the app and build to the approved pages' structure and ARIA; the animal, section and part map behind the API, with values shared by every animal shown under each; plain labels for the Characters values; dialog focus (trapped, F6 stays inside, focus returns to the opener on close; focus lands on the selected item when entering a panel); then delete the mockups | The owner tunes a rabbit's ear angle and hop, saves, and sees the same change in the game with no code edit. Every actor plays every state under every light preset. No studio code in the game's `dist/`; both player bundles unchanged. The four checks run in CI, and each fails on a deliberate violation (an import past the API, a stale registry key, a save the game doesn't read) |
| **S1.1** 🚧 | The parent owl in the studio | M9.99 and M16 A2 | The parent owl becomes a fifth studio animal with a Swoop state, and the Owlet gains Picked up: both the game's `fetched` swoop drawn by its own rider code. The parent owl's values move from Owlet's "Parent owl" part to the new animal. A shown-means-drawn check proves every listed value changes what one of its animal's states draws. Record in [`studio-milestones/s1.1/`](studio-milestones/s1.1/README.md) | The owner picks Parent owl, plays Swoop, moves a parent-owl slider and sees it change; Owlet plays Picked up. The new check passes, and fails when a value is listed under an animal none of whose states draw it (shown with a deliberate mis-placement). Game bundles unchanged; all unit tests and CI E2E pass |
| **S2** | Camera rigs | M15.7 | Camera presets: side-on, M15.7's three test rigs (35°/8°, 50°/20°, 60°/30°), D15's aerial backburn view and the refuge inset, each with the animals in a stretch of real terrain | The owner compares the three M15.7 rigs on his phone from the studio, and the pick is saved as config |
| **S3** | Review captures | M16 | A standard capture set for art-direction reviews: every actor and state, calm and fire-lit, every tier, 1× and 2×, from the S2 cameras. Replaces the per-milestone screenshot scripts in `scripts/` as each one's milestone is next touched | The capture set reproduces the shots the M16 art review needs, in one command |
| **S4** | Authored asset review | M16 (A1, the fox) | Load an authored model next to the procedural one it replaces, under the same lights, cameras and tiers, for the asset gate and D13 | The art director runs A1's gate from the studio |
| **S5** | Fire and ground look | M16.1 | Tune the fire, smoke, burnt ground and terrain look under the S1 light presets and S2 cameras, saving to `src/config/look/` | M16.1's D13 pass for fire, smoke, burnt ground and terrain is tuned and captured in the studio |
