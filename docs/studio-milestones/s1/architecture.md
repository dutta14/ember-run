# S1: architecture

[← S1](README.md) · How the studio and its API are built. The user-facing spec is S0's ([design spec](../s0/design-spec.md), [copy](../s0/copy.md), [PM spec](../s0/pm-spec.md)); the boundary rules are the [studio roadmap's](../../STUDIO_ROADMAP.md#the-api-boundary-owner-2026-12-28).

## 1. Layout

```
src/studio-api/                 game-owned, the only door
  index.ts                      browser API (below); the studio imports this and nothing else in src/
  registry.ts                   re-exports config/registry; adds the animal, section, part map (§4)
  stage.ts                      the single-actor stage (§3)
  states.ts                     row state names → per-animal game inputs
  lights.ts                     light presets, tiers
  save.node.ts                  Node only: dry run, conflict check, write (§5)
  *.test.ts                     checks 3 and 4, map coverage, label check, state × light × tier matrix
studio/                         never ships
  index.html, vite.config.ts    own root, port 5180, POST /save and /save/preview → save.node.ts
  tsconfig.json                 typecheck:studio (check 1)
  src/main.tsx                  Solid
  src/styles/tokens.css, studio.css   moved from S0's mockups
  src/copy.ts                   moved from S0's copy.js, typed
  src/panels/, src/stage/, src/state/   shell, picker, states, timeline, tuning, presets, compare, save, undo
  studio.guard.test.ts          check 2
e2e/studio.spec.ts              smoke, CI only
```

## 2. The API (`src/studio-api/index.ts`)

A small typed surface; names may be refined by the engineer, the shape may not grow past what S1 needs:

- `animals()`: the four S1 animals with display names.
- `states(animal)`: the row's state names with `available` per animal.
- `createStage(canvas, opts)`: a stage owning a Three.js renderer for one canvas; `setAnimal`, `setState`, `setTime(t)`, `setSpeed`, `applyLight(preset)`, `applyTier(tier)`, `applyCamera(orbit)`, `render()`, `dispose()`. A second stage drives the compare view.
- `tunables(animal)`: entries `{ key, label, unit, range, step, kind, provisional, tunable, note, value, savedValue, section, part, animals }` for the look values that animal reads; `setValue(key, v)` writes the live config value (the same in-memory write `s1Contract.test.ts` uses) and rebuilds what reads it at construction.
- Save is not in the browser API: the studio posts to its own server, which calls `save.node.ts`.

## 3. The stage

- Built from the game's actor code: `species/{fox,rabbit,deer,owlet}.ts` builders, `FoxActor` for the fox, `FollowerStates`/`FollowerMotion` placement and pose for followers, the game's materials and palettes. A minimal frame is assembled in `stage.ts`: time, dt, tier caps, fire nearness, weather, a flat terrain (`heightAt: () => 0`), and a hand-made follower record per state.
- Lights: a sun, hemisphere and fog set by the game's lighting functions from the preset's inputs where they stand alone (`sunDir`, palettes, the calm and fire grades); rain sets the weather fields; night per decision 6.
- Camera: a studio orbit camera (yaw, pitch, distance) around the actor; not the game's `CameraRig`.
- Values read at construction are rebuilt on `setValue` (rebuild the actor); values read per frame show at once.

## 4. The grouping map

Behind the API: rules by prefix and path pattern assign `animals`, `section` (Pose, Movement, Colour, Effects, Other) and `part` to every look entry any S1 animal reads. Values shared by every animal (for example `actorArt.LOOK.*`) appear under each animal they affect (S0 decision 18). A test fails if a look key an S1 animal's code reads is unplaced, or if a rule matches nothing. 2D-only keys (`*2d*`, `frame2d`, `pixi`) are excluded until M9.975.

## 5. Save

- `POST /save/preview` with `{ key, loaded, value }[]` returns per key an opaque before/after text (file and line) for display only (S0 decision 11 (3)).
- `POST /save` checks every key's `loaded` value against the literal on disk; if any differ, it writes nothing and returns the conflicts (S0 decision 11 (4)). Otherwise it rewrites each number literal in place, located by `locate(key)`; nothing else in the file changes. The studio's Vite server does not hot-reload on `src/config/` changes.
- Check 4 sets a value through the API, saves to a temp copy of the config module, re-imports it, and checks the game reads the new value; a fixture proves it fails if save writes elsewhere.

## 6. The four checks and CI

1. CI's build job runs `npm run typecheck:studio` and `npm run studio:build`.
2. `studio/studio.guard.test.ts`: `studio/` imports nothing in `src/` but `src/studio-api/index.ts`; nothing in `src/` imports `studio/`; fixtures prove both fail.
3. `src/studio-api/registry.test.ts`: the studio has no hard-coded keys; every published key resolves to a number the game reads; every look value an S1 animal's code reads is published.
4. `src/studio-api/save.test.ts`: the round trip in §5.

The layering guard keeps game code from importing `src/studio-api/`. Bundles: the game's `dist/` file list and sizes are compared with `main`'s; nothing from `studio/` or `src/studio-api/` appears.

## Research requests

| Request | Status | Why |
| --- | --- | --- |
| — | none open | — |
