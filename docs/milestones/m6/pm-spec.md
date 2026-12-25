# Ember Run — M6 Product Spec: Split the hubs

Source of truth for *how*: [`architecture.md`](architecture.md) (module names, owners, orders, work packages). Decisions: [`decisions.md`](decisions.md) (1–6). Architecture guide: [tech.md §5](../../design/tech.md#5-technical-architecture). This doc owns **what must be true at the end and how we prove it**.

Roadmap row: [ROADMAP.md, Phase 5](../../ROADMAP.md). **Refactor only.** `src/sim`, seeds, GOLDEN, rules tables, copy, UI, the debug hook surface, lazy chunk names and every pixel the player sees are unchanged. No design spec or copy pass: M6 adds no UI or strings.

Verification tags (each criterion has at least one):

| Tag | Meaning |
| --- | --- |
| **[Unit]** | Vitest, local (`npm run test:run`): `loop.trace.test.ts` (WP-0), `loop.lifecycle.test.ts` (WP-I), `loop.renderer.test.ts`, `loop.test.ts`, `urlOptions.test.ts`, `debugHook.guard.test.ts`, and every existing test unchanged |
| **[E2E]** | Playwright in GitHub CI only, never locally: the existing suite plus `e2e/m6-lifecycle.spec.ts`. Authored and type-checked locally; CI-verified via `gh workflow run ci.yml --ref game/m6` when the owner allows a push |
| **[Type]** | `npm run typecheck` and `npm run typecheck:e2e` pass |
| **[Knip]** | `npm run knip` passes |
| **[Build]** | `npm run build` gzip sizes and chunk list vs the WP-0 baseline |
| **[Script]** | `scripts/m495-perf.mjs` run locally before (WP-0) and after (WP-H) against the same preview server; or a one-off `wc -l` / `npx madge --circular --extensions ts,tsx src` |
| **[Review]** | Diff or doc check in code review / QA report |

---

## 1. Goal

`game/loop.ts` and `render/three/ThreeRenderer.ts` become composition roots (they construct owners, fix the orders and delegate), so an engineer adding a biome (M17) or a species (M22) never edits either file, and players notice nothing.

## 2. User stories

1. As a **game engineer adding a biome in M17**, I want scenery, palette, lighting and ambience to live in `scenery.ts`, `lighting.ts` and `gameAudio.ts`, so I add data and parts without opening a 1,000-line hub.
2. As a **game engineer adding a species in M22**, I want event reactions, the HUD and actor staging to read species from data (`SPECIES`, `ACTOR_BUILDERS`), so a new species needs no hub edit.
3. As a **game engineer changing renderer loading or fallback**, I want that logic in one owner (`rendererHost.ts`) with its own tests, so I can change it without reading the clock, audio or HUD.
4. As a **code reviewer**, I want a pinned call-trace test and leak tests, so "no behaviour change" and "no leaks" are proven by a red/green test, not by reading a 2,400-line diff.
5. As a **QA agent**, I want `window.__ember` to be the same synchronous, typed hook after M6, so no spec changes for a refactor.
6. As a **player**, I want no change at all: same look, same feel, same frame rate, same download size within 1 kB, and a game that doesn't slow down or eat memory after many restarts or view switches.

## 3. Acceptance criteria

### 3.A Parity proof first (decision 5)

1. `src/game/loop.trace.test.ts` lands in WP-0 **before any code moves** and passes on untouched code: fake renderer, fake audio and fake store record every call over a seeded 30 s autopilot run with pause, resume, restart and quit; the hash of the recorded trace is pinned. **[Unit]**
2. The pinned hash is never edited during M6. Every WP commit passes it unchanged. **[Unit]** + **[Review]** (`git log -p` on the file shows one add)
3. The full E2E suite is green in CI on `game/m6` before the first refactor commit (K4); the run ID is recorded in qa-report.md. **[E2E]**
4. Every existing unit test passes with no edit to its assertions. The only allowed test-file edits: moving the `parseUrlOptions` tests from `loop.test.ts` to `urlOptions.test.ts` verbatim, and import-path changes (e.g. `RendererFactory` from `rendererHost.ts`). **[Unit]** + **[Review]**

### 3.B Behaviour parity

5. **Step and event order:** within a step, `sample → step → stepTap → fireWatch → run facts → router.dispatch`; each event is delivered renderer → feedback → progress → HUD → run facts. **[Unit]** (trace hash)
6. **Frame order:** `router.updateFeel → run-over check → screen delay → hud.update → feedback.update → host.draw → debug overlay`. **[Unit]** (trace hash)
7. **Pause / resume:** Esc, P, the pause button and auto-pause stop sim steps, stop haptics, pause audio, and resume exactly where they stopped. **[Unit]** (trace) + **[E2E]** (existing m1-core, m496-ui)
8. **Hidden tab:** `visibilitychange` to hidden auto-pauses a running run and mutes audio (`setHidden(true)`); visible again unmutes without resuming. **[Unit]** (trace) + **[E2E]** (existing)
9. **Restart / run again:** a new seeded world, renderer `resetRun`, audio `startRun` reusing the same context, HUD and progress projections reset in today's order. **[Unit]** (trace) + **[E2E]** (journey, m1-core)
10. **Quit to title:** audio quit, haptics stopped, title cast shown, progress saved, in today's order. **[Unit]** (trace) + **[E2E]**
11. **Renderer loading:** sequence numbers discard stale loads; Play pressed while loading is queued and runs once the renderer installs; loading notes appear at today's timings. **[Unit]** (all `loop.renderer.test.ts` cases unchanged) + **[E2E]** (m2-renderer)
12. **3D → 2D fallback:** slow device, forced 2D (`?renderer=2d`), load timeout, load error and render failure each end in exactly one 2D renderer with today's notice, shown once per install. **[Unit]** + **[E2E]** (m2-renderer)
13. **Context loss / restore:** loss shows today's "lost" state and announcement; restore within the window resumes 3D; no restore offers `continueIn2d`, which clears both timers and swaps. **[Unit]** + **[E2E]** (existing context-loss spec)
14. **Audio lifecycle:** one `AudioContext` created on the first gesture, never before; toggling sound, volumes, stingers, footsteps and follower steps unchanged. **[Unit]** (trace, audio counters) + **[E2E]** (m3-feel)
15. **Debug hook surface:** `window.__ember` is installed synchronously in the `GameController` constructor when `?debug=1`, absent otherwise; `EmberDebugHook` type is byte-identical to the WP-0 baseline; `advance`, `diagnostics`, `timeRender`, `info`, `audio` behave as before. **[Unit]** (`debugHook.guard.test.ts`) + **[Type]** + **[Review]** (`git diff` on `debugHook.ts` is empty)
16. **Draw order:** `buildScene` constructs drawables and calls `scene.add` in the order listed in architecture §4.3; shadow caster pick is unchanged. **[Unit]** (a `sceneGraph` order test asserting the constructed name sequence) + **[E2E]** (m37-visual, m45-fidelity, m494-calm-scene, m495-trees) + **[Review]** (art director by eye: calm and fire × Low/Medium/High)

### 3.C Resource hygiene (repeated restarts and 3D↔2D swaps)

17. **Listeners:** after `start`, 20 × `restart`, then `quitToTitle`, the active window, document and media-query listener count equals the count after `start`; after `destroy`, 0. **[Unit]** (`loop.lifecycle.test.ts`)
18. **Timers:** after exercising context loss, load and swap paths, then `destroy`, `vi.getTimerCount() === 0`. **[Unit]**
19. **Audio nodes:** 20 × `restart` → `audio().contexts === 1`, node count equal to after run 1, voices ≤ pool size; `destroy` closes the context. **[Unit]**; and with `renderer=2d`, `contexts ≤ 1` and `nodes` stable across 5 restarts in a real browser. **[E2E]** (m6-lifecycle)
20. **Renderer disposal:** 10 × 3D↔2D swaps, including one while a load is in flight → every renderer created except the current one is destroyed exactly once. **[Unit]** (`loop.renderer.test.ts` extension)
21. **GPU resources on restart:** Low tier, fixed seed, `fastForward` 20 s, read `info().geometries/textures`; 5 × (`restart` + same fast-forward) → counts **equal**. **[E2E]** (m6-lifecycle)
22. **GPU resources on swap:** on the title, 3D → 2D → 3D × 3 → exactly one `canvas` in `#stage`, and `info().geometries` after the last return to 3D equals the first load. **[E2E]** (m6-lifecycle)
23. Every module that creates a resource in architecture §4.1 exposes `dispose()`/`destroy()`, and each hub's `destroy` calls them in the order of §4.1. **[Review]**

### 3.D Structure

24. **Module names and owners** match architecture §3.1 and §3.2 exactly (`urlOptions`, `run`, `frameClock`, `rendererHost`, `viewLoss`, `gameAudio`, `router`, `hud`, `browserBindings`, `debugInstall`; `sceneGraph`, `boot`, `display`, `director`, `scenery`, `lighting`, `lightPass`, `fx`, `actorStage`, `reactions`, plus the named additions to `hints`, `settings`, `frame`, `inset`, `overlay`, `forest`). **[Review]**
25. **Hub line goals (soft, decision 1 and 6):** `loop.ts` ≤ 200 goal, ≈ 210 accepted; `ThreeRenderer.ts` ≤ 200. Measured with `wc -l` and recorded before/after in the handoff and docs/README log; a miss is reported with its reason, not hidden. **[Script]** + **[Review]**
26. **Each carved-out or extended module ≤ 400 lines.** `actors.ts` stays ≤ 847 (decision 2). **[Script]**
27. **Growth:** production lines in `src/game` + `src/render` grow ≤ 3% vs 17,965 at kickoff counted the same way; total including tests ≤ 4% (decision 6). **[Script]**
28. **No cycles:** `npx madge --circular --extensions ts,tsx src` reports none (run after WP-D and WP-H, no new dependency). **[Script]**
29. **Layer rules:** no module imports `loop.ts` or `ThreeRenderer.ts`; part-to-part imports are type-only and follow the arrows in §3.2; nothing under `src/game` imports a `render/three/*` value; `src/ui` imports no graphics library. **[Review]** + **[Build]** (criterion 33)
30. **No dead code:** `npm run knip` passes; each module exports only what another file imports; removals are listed in decisions.md. **[Knip]**
31. **"Add a biome / a species touches neither hub"** is shown by a written walkthrough in docs/README's M6 log entry (or linked from it): for a biome and for a species, the step-by-step file list from architecture §5, each step naming a real file and symbol that exists after M6, ending with "`loop.ts`: no edit; `ThreeRenderer.ts`: no edit", and stating the `actors.ts` new-motion-mode caveat. **[Review]** (reviewer checks every named file and symbol exists)

### 3.E Performance

32. **Frame time:** `m495-perf` on the M4.95 scenes at High/1×, before (WP-0) and after (WP-H), p50 and p95 within ±5%. Both outputs in qa-report.md; a larger gap is a bug, re-run once to rule out noise before filing. **[Script]**
33. **Bundle:** gzip of `index` + `ThreeRenderer` chunks grows ≤ 1 kB vs WP-0; the chunk list keeps the same names (`ThreeRenderer`, `diagnostics`, `renderTiming`, Pixi), none added or removed; every new `render/three` module lands in the lazy Three chunk. **[Build]**
34. **Hot path:** no new per-frame allocation (closures, object or array literals) in `render`, `tick` or any part `update`. **[Review]**

### 3.F Determinism

35. `git diff --stat <kickoff> -- src/sim` is empty; GOLDEN in `world.test.ts` unchanged; full `npm run test:run` green. **[Unit]** + **[Review]**

### 3.G Docs

36. tech.md: §5.1 layer table, §5.2 run lifecycle owners, §5.5 renderer boundary (`rendererHost`), §5.8 ownership table from architecture §4.1, §5.9 leak and trace tests, §5.11 extension guide from §5, §5.11.1 module map list the new modules. **[Review]**
37. AGENTS.md game-engineer hub rule names the hubs as composition roots (~200 lines), keeps `actors.ts` as a hub until M9. **[Review]**
38. ROADMAP M6 row gets ✅ and the K1 rewording ("owned by the controller"); docs/README architecture log gets an M6 row with before/after hub line counts, growth %, bundle delta and the walkthrough (criterion 31). **[Review]**

## 4. Content spec

N/A. No strings, copy keys, UI or visuals change. Docs text is specified by criteria 31 and 36–38.

## 5. Edge cases

| Case | Required behaviour |
| --- | --- |
| Restart while the renderer is still loading | Play queue and sequence numbers behave as today; no second renderer installs; no leaked loading timer |
| Swap to 2D while a 3D load is in flight | The in-flight load is aborted or discarded and its renderer destroyed exactly once (criterion 20) |
| Render failure mid-run | One 2D renderer, the run continues, notice once; the failed 3D renderer's GPU resources and canvas listeners are released |
| Context lost, then `destroy` before restore | Both `ViewLoss` timers cleared; no callback fires after `destroy` |
| Restart while paused or tab hidden | Same as today; audio stays muted while hidden; context count stays 1 |
| `destroy` called twice | No throw; second call is a no-op (as today) |
| Audio never unlocked (no gesture) | No `AudioContext` created across restarts; `destroy` doesn't create one to close it |
| `?debug=1` absent | No hook, no render timer, no overlay code runs per frame beyond today's null check |
| `?feel=0` | Only `STORY_CUES` fan out, as today, now from `router.ts` |
| Reduced motion / reduced flash toggled mid-run | `SettingsSession` applies flags to the current renderer in today's order |
| Frame error inside a part | rAF stops via `FrameClock.stop` exactly as the old trap did; no unhandled rejection |

## 6. Out of scope

| Item | Why |
| --- | --- |
| Splitting `actors.ts` | Deferred to M9 content-ID rewrite (decision 2) |
| Lazy-loading the debug hook | Behaviour change for specs; revisit in M12 (decision 4) |
| Composed `game.actions` object | Churns `main.tsx` and every controller test for ~25 lines (§3.3) |
| `config.ts` split and biome registry | M7 |
| Any gameplay, visual, copy, tier or perf improvement | Refactor only; improvements would break the parity proof |
| Pixi renderer restructuring | Not a hub in the roadmap row |

## 7. Open questions

None. Q1–Q5 resolved in decision 6. Clarifications this spec adds (override in decisions.md if wrong):

- The biome/species walkthrough lives in the docs/README M6 log entry (or a section it links), and tech.md §5.11 carries the same table.
- Perf parity is ±5% p50/p95 (architecture WP-H), with one re-run allowed before filing a regression.
