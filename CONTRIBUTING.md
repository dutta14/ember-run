# Contributing to Ember Run

Thanks for helping. This guide covers setting up, running, testing and opening a pull request. For what the game is and how it's built, start with [docs/GAME_DESIGN.md](docs/GAME_DESIGN.md) and [docs/design/tech.md](docs/design/tech.md). If you're an AI agent running a milestone, follow [AGENTS.md](AGENTS.md). It builds on the rules here.

## Setup

```bash
npm ci                 # Node.js 22.12+ (see .nvmrc)
npm run hooks:install  # enable the tracked git hooks in .githooks/
```

The hooks:

- **pre-commit** checks staged whitespace.
- **pre-push** runs `typecheck`, `typecheck:e2e` and the unit tests affected since `origin/main` (`vitest run --changed origin/main`). CI runs the full suite. Set `EMBER_FULL_TESTS=1` to run everything locally. It doesn't start a browser.

## Commands

| Command | What it does |
| --- | --- |
| `npm run dev` | Dev server on http://localhost:5173 |
| `npm run typecheck` | Type-checks the app and `scripts/` |
| `npm run typecheck:e2e` | Type-checks the Playwright specs |
| `npm run knip` | Fails on unused files, exports, types and dependencies (`knip.json`). CI runs it in the `build` job |
| `npm run test:run` | Vitest unit tests: sim, game glue and Solid components. On a busy machine, add `-- --maxWorkers=3` |
| `npm run build` | Typecheck plus production build to `dist/` |
| `npm run preview` | Serves `dist/` on http://localhost:4173 |

## Running agents

`scripts/agents/run.mjs` plays seeded runs of either game without a browser and writes one JSON row per run (M9.95). The same arguments give the same bytes.

```sh
node scripts/agents/run.mjs --game forager --policy greedy --seeds 1-1000 --out rows.jsonl
node scripts/agents/run.mjs --game forager --external "python3 scripts/agents/sample_agent.py" --seeds 1-20
```

- **Built-in policies:** the forager has `autopilot`, `random` and `greedy`; Ember Run (`--game ember`) has `autopilot` and `random`. Every option and default is in the script's header. Leave out `--out` to print the rows; `scripts/out/` is ignored by git.
- **Your own agent, in any language:** pass its command as `--external`. It answers one JSON message per line on its standard input and output; write logs to standard error. The messages are in [the protocol](docs/milestones/m9.95/architecture.md#4-external-protocol-v1), and `scripts/agents/sample_agent.py` is a complete example. The exact observation fields are the `ForagerObs` and `EmberObs` types in `src/agents/*/env.ts`.
- **Changing a policy or the contract:** `sample_agent.py` and the TypeScript `greedy` are the same policy, and CI compares their rows, so change both. A change to an observation, an action or the reward needs a new `CONTRACT_VERSION`.

## URL parameters

- **`?seed=12345`** fixes the world seed, so every run is the same level.
- **`?renderer=3d`** (the default) or **`?renderer=2d`** forces a renderer. A view chosen in Settings → View outranks the URL.
- **`?debug=1`** shows an overlay with fps, fox, front, wind, refuge state, camera zoom, the inset refuge and the fire particle count. A second block on the right is the frame budget (M9.8): frame, sim and render CPU ms (p50 and p95 over the last 120 frames), draw calls, triangles, particles and lights, each with its target and `ok` or `OVER`. The count targets (`src/game/frameBudget/targets.ts`) are provisional until M12 and never enforced; `-` means no target yet, `n/a` that this view doesn't report it. `?debug=1` also installs `window.__ember`, a debug-only hook. The hook never exists without `?debug=1`. It provides:
  - `world`: the live world.
  - `autopilot({ refuge, backburnOffset, mode: 'runOn' | 'stay', holdS })`: a deterministic scripted run. `autopilot(null)` hands control back.
  - `phase`: the autopilot's current phase.
  - `info()`: renderer counters such as `{ fps, zoom, tier, drawCalls, triangles, … }`.
  - `diagnostics({ detail? })`: a typed, plain-JSON snapshot of the last drawn frame, either `{ kind: '2d' }` or the 3D facts (effects, layers, actors, sky, inset, labels). This is the only way specs and scripts read renderer state.
  - `advance(seconds, { until, pause, settle })`: steps the sim without waiting for frames. `settle` snaps the camera afterwards.
  - `snapCamera()`, `projectToScreen(points)`, `probeActors()` and `timeRender({ seconds })`: for review scripts. They cover camera snap, world-to-screen projection, the actor contrast probe and render timing.
  - `restart()`, `onStep(fn)`, `cues`, `audio()`, `announceQueue()`: run control and feel/audio counters for tests.

  The types are in `src/game/debugHook.ts`.

## Tests

- **Unit tests (Vitest)** cover sim rules, pure helpers and UI components. Anything only the sim decides belongs here, replayed headless from a seed.
- **E2E tests (Playwright)** run only in GitHub-hosted CI. `playwright.config.ts` refuses to start anywhere else. Locally, write specs and run `npm run typecheck:e2e`. To run a subset in CI:

  ```bash
  gh workflow run ci.yml --ref <branch> -f grep="<title pattern>"
  # Hunting a flake: run each matching test 5 times
  gh workflow run ci.yml --ref <branch> -f grep="<title pattern>" -f repeat=5
  ```

  Spec patterns live in `e2e/helpers.ts`. The full testing approach is in [tech.md §5.9](docs/design/tech.md#59-testing-architecture).
- **Read changing state once, or poll until it settles.** The game runs in real time in the page: sim steps, spreading fire, audio voices, UI transitions and the 3D view loading all move on between two `await`s. So read every value an assertion depends on in **one page snapshot** (one `page.evaluate`, one `until`), or **poll on a settled state** (a retrying `expect(locator)` assertion, `expect.poll`, `until`, or `fastForwardUntil(..., { pause: true })` so the run stops on the step). Never read state in one `await` and assert on it, or act on it, in another while it can still change. A single read is fine only when the state is frozen (paused game, finished run) or can't change (static copy, a monotonic count), and the spec says why. Fixed examples (M9.7):

  ```ts
  // Before: the 3D view can finish loading between the two awaits, and the busy prompt is gone.
  if (await busy.isVisible()) await expect(busy).toHaveAttribute('aria-busy', 'true');
  // After (m36): the pending state in one page snapshot.
  const pending = await page.evaluate(() => {
    const p = document.querySelector('.title-prompt:not(.title-flyout-play)');
    return p?.getAttribute('aria-busy') === 'true' ? { label: p.textContent?.trim() } : null;
  });

  // Before: sampled audio nodes right after a fast-forward's burst of one-shots (how many still sound is machine speed).
  const rows = [await audio()];
  // After (m6): paused, poll until the one-shot voices drain, then sample.
  await expect.poll(async () => (await audio()).voices).toBe(0);
  const rows = [await audio()];

  // Before: the backburn could land in the CI frame between the fast-forward and the read.
  await fastForwardUntil(page, beforeBackburn);
  expect(await page.evaluate(() => window.__ember!.cues.firebreak ?? 0)).toBe(0);
  // After (m3): stop on the step, read, then resume.
  await fastForwardUntil(page, beforeBackburn, { pause: true });

  // Before: a one-shot read asserted directly.
  expect(await panel.innerText()).not.toMatch(/grab|pick up/i);
  // After (m49): a retrying assertion, anchored on copy that must be there first.
  await expect(panel.locator('p.sr-only')).toContainText('E to drop an ember');
  await expect(panel).not.toContainText(/grab|pick up/i, { useInnerText: true });

  // Before: a box read mid-entrance (flyout-in scales from 0.98) and before the web font swaps in.
  const box = (await panel.boundingBox())!;
  // After (m36): fonts first, then poll one evaluate that waits for the entrance to finish and measures.
  await page.evaluate(() => document.fonts.ready);
  await expect.poll(async () => (await settledBox(panel)).right <= 1280 - 15).toBe(true);
  ```

  A negative retrying matcher (`not.toBeVisible()`, `not.toContainText()`) passes on the first sample without the thing, which can be before it renders. Anchor it: first assert something that must be there (the copy, the panel), then the absence.

  `src/e2e.guard.test.ts` fails `npm run test:run` on the mechanical forms, wrapped over lines or not:
  - `expect(await <locator>.isVisible()/count()/innerText()/getAttribute(…)/boundingBox()…)` (also `expect.soft`, and with `?? ''` or arithmetic after the read). A read inside an `evaluate` callback or an `expect.poll` callback is fine.
  - `const x = await <locator>.<one-shot read>(…)`, a read stored to assert or act on later.
  - `waitForTimeout(`, and `setTimeout(` / `setInterval(`.

  The stored read and the timers can be justified only by a `// settled: <reason>` comment on the line or the line above, and the reason must be listed in the guard's `EXEMPT`. A new exemption is a guard edit, so it gets reviewed.

## Visual checks

Screenshot scripts in `scripts/` drive a production build in a local Chromium. They're review tools, not tests.

```bash
npm run build && npx vite preview --port 4173 &
npx playwright install chromium        # first time only
npm run smoke -- smoke-screens         # screenshots + console errors
```

- Each milestone keeps its own capture script, for example `scripts/m496-shots.mjs`. Its milestone docs explain how to run it.
- On macOS the scripts use hardware GL (`--use-angle=metal`). Set `SMOKE_GL_ARGS` to override this. SwiftShader works, but at single-digit fps.
- **Never commit screenshots.** `docs/milestones/*/screens/` and `smoke-screens/` are gitignored.

## Tuning

Every gameplay number lives in `src/config.ts`, grouped by system (`FOX`, `FIRE`, `EMBER`, `REFUGE`, `DIRECTOR`, `RENDER`, `UI` and so on).

`src/sim/refuges.test.ts` locks in the key balance rule:

- without a backburn, a refuge usually fails
- with a backburn lit 8–25 m left of the stream, it usually banks

Re-run `npm run test:run` after tuning `FIRE` or `REFUGE`.

## Code rules

The full set is in [tech.md §5.11](docs/design/tech.md#511-change-rules-and-extension-points). The ones that most often bite:

- **`src/sim` is pure and deterministic.** It has no DOM, no graphics, no wall-clock time and no `Math.random`, and all randomness comes from seeded streams. The `GOLDEN` hash in `world.test.ts` is re-pinned only in its own commit, with the reason.
- **Renderers read state and never write it.** The UI never imports a graphics library.
- **No dead code.** Delete code nothing uses rather than keeping it with a warning, and don't export what only its own file uses. `npm run knip` enforces this for files, exports and dependencies; unused `config.ts` keys and CSS classes aren't covered, so remove those by hand. Record removals in [the decision log](docs/design/decisions.md).
- **Numbers go in `src/config.ts`.** On-screen strings go in `src/copy.ts`.
- **Accessibility is part of done.** That means keyboard and touch play, reduced motion and reduced flash, and screen reader announcements.

## Pull requests

`main` is protected. Every change lands through a pull request, and these must pass first:

- **`build`:** typecheck, knip, unit tests and production build
- **all eight `e2e` shards**

The branch must also be up to date with `main`, and every review conversation must be resolved.

1. Branch from `main`. Use `game/<milestone>` or `asset/<row>-<content-id>` for milestone work, or a short descriptive name otherwise.
2. Keep commits focused, and stage specific paths. Commits written with Copilot carry the `Co-authored-by: Copilot <223556219+Copilot@users.noreply.github.com>` trailer.
3. Fill in the pull request template. For milestone work, update the milestone's docs as described in [docs/README.md](docs/README.md).

## Licence of contributions

By contributing, you agree that your contributions are licensed under the [MIT License](LICENSE). Assets must have a licence that allows public redistribution, recorded in their manifest entry. See [docs/ASSET_ROADMAP.md](docs/ASSET_ROADMAP.md).
