# M9.97: architecture

[← M9.97](README.md) · The config layout, how a tunable is declared, the registry built from the declarations, the proof that nothing moves in value, and the ratchet that keeps new tunables out of code. M7's config split (value pins, `pine.parity.test.ts`) and M9.96's parity-first method are the models.

## 1. Where it starts

Measured at kickoff on `main` (`067bde5`):

| Place | What it holds |
| --- | --- |
| `src/config/*.ts` (8 files) | Rules (`fox`, `fire`, `animals`, `world`, `engine`), shared view numbers (`view`), UI timings (`ui`) and audio mix (`audio`): 34 exported tables, already named |
| `src/config/art/*.ts` (5 files) | The 3D look: `ACTOR_ART`, `FIRE_ART`, `GROUND_ART`, `SKY_ART`, `TREE_ART` |
| `src/biomes/<biome>/` | Each biome's gameplay, presentation and fire data, overriding config |
| Code outside `src/config/` and `src/biomes/` | 389 module-level `const` declarations whose initializer holds a number literal (tests excluded): `render/three` 248, `render/pixi` 29, `audio` 16, `sim` 16, `game` 21, `render/shared` 12, `games/forager` 10, `content` 9, `agents` 15, `ui` 2, other 11. Some are tunables, some implementation constants; §5 sorts them. On top of these, `src/audio/` writes about 500 numbers inline into the audio graph (frequencies, gains, envelope times), with no table at all |

The 389 is a rough count (a regex over top-level declarations); the ratchet guard (§6) replaces it with an exact one.

## 2. Config layout at ship

```
src/config/
  rules/      fox.ts fire.ts animals.ts world.ts engine.ts       game results; a change re-pins GOLDEN
  look/       actors/<species>.ts actors/shared.ts fire.ts ground.ts sky.ts trees.ts
              camera.ts framing.ts motion.ts  pixi/*.ts (2D-only looks, if any don't fit above)
  sound/      mix.ts fire.ts wildlife.ts music.ts               (from audio.ts and src/audio/)
  ui/         hud.ts haptics.ts feel.ts                          (from ui.ts; decision 5)
  registry.ts                                                    built from the declarations (§4)
  <each module>.meta.ts beside it                                ranges and labels (decision 3)
```

- Today's `config/art/` becomes `config/look/`; `config/view.ts` splits into `look/camera.ts`, `look/framing.ts` and the fire-effect values into `look/fire.ts`; `config/audio.ts` becomes `sound/`.
- File names are the engineer's to refine within a group (record any change in decisions); the four groups and their meaning are fixed. The names at ship are in decisions [10](decisions.md) and [18](decisions.md) (`sound/{recipes,synth,ambience}`, `look/actors/{rabbit,motion}` added by the completion pass).
- **Layering:** `rules/` imports only `rules/` (and type-only `sim/model`, as today). `look/`, `sound/` and `ui/` may import `rules/` but nothing in `sim/` imports them: a look, sound or UI value can never change a game result. `layering.guard.test.ts` gains these edges.
- **Biomes keep overriding:** `src/biomes/<biome>/` overrides values from all groups exactly as today; the biome tests and `pine.parity.test.ts` keep passing with only their read paths re-pointed.

## 3. Tunable or implementation constant

A **tunable** is anything someone adjusts by eye, ear or feel: sizes, speeds, timings, amplitudes, colours, fades, mix levels, gains, envelope times, spring stiffness. It lives in config, named and typed, with meta.

An **implementation constant** is fixed by maths or machinery: π, buffer sizes, slot and pool counts, bit masks, array indices, version numbers, a hash seed, an epsilon. It stays local, beside the code that uses it.

Borderline cases (for example, a particle pool size that also sets how dense the fire looks) are listed in `decisions.md` with the call made.

## 4. Declaring a tunable

Each config module exports its tables exactly as today (plain objects, `as const` where they already are), so no game code changes how it reads a value. Beside it, `<module>.meta.ts` declares meta for **every numeric leaf** of every exported table, keyed by its path:

```ts
// look/actors/rabbit.meta.ts
import type { RABBIT_LOOK } from './rabbit';
import { defineMeta } from '../../meta';
export const RABBIT_LOOK_META = defineMeta<typeof RABBIT_LOOK>('rabbit', {
  'hop.height': { label: 'Hop height', unit: 'm', range: [0.05, 0.4] },
  'coat.base':  { label: 'Coat colour', kind: 'color' },
  'ear.flick.0': { label: 'Ear flick, calm', range: [0, 1] },
  // ...
});
```

- **Keys are declared, not derived from files (S1's API boundary).** `defineMeta` takes a key prefix, and an entry's key is the prefix plus the leaf path: `rabbit.hop.height`, the studio roadmap's own example. Moving a file or renaming a table doesn't change a key, so a refactor behind `src/studio-api/` keeps the studio's keys. Prefixes are unique across the registry, contain no `.`, and carry no renderer name for 3D (decision 33); `buildRegistry` throws on a duplicate key (decision 30).
- `defineMeta<T>` takes a record keyed by `LeafPaths<T>` (a template-literal type over nested objects and tuple indices), so a missing or misspelt key is a **type error**, and a meta entry for a path that isn't a number is too.
- Meta fields: `label` (plain words, sentence case), `kind` (`'number'` default, `'int'`, `'color'`), `unit` (optional), `range` (`[min, max]`; none for colours), `step` (optional), `provisional` (default `true` at M9.97, decision 4), `tunable` (default `true`; `false` for a value kept in config only because several modules share it, such as the sim step, so the studio shows it read-only).
- **Every editable leaf is a number literal in its config file** (S1's save, check 4, rewrites one literal in place). A value computed from others (`2 * FOX.r`, a spread from another table) is declared `tunable: false` with a note on what it's derived from, so the studio shows it read-only; it is never turned into a literal by hand, which would change behaviour if the source later moved.
- **Config tables stay plain, mutable objects:** no `Object.freeze`, and a moved table is read where the old local table was read, never copied into a new module-level derived constant. S1's sliders change values live and rebuild what they show; M9.97 adds nothing that would hide a change.
- **No module-level value derived from a registered editable leaf** (decision 28). Read the leaf where it's used, or derive it when an actor, material or scene is built: a getter on an object other code iterates, a colour factory called by each builder, `liveColor()` for a per-frame colour (one cached `Color`, re-set only when the hex changes), a GLSL string built by a function at material construction, a class field set in the constructor. A leaf that must stay baked in at load is `tunable: false` with its reason. `config/live.guard.test.ts` enforces it; `render/three/actors/s1Contract.test.ts` proves it at runtime for S1's sample keys.
- **One value, one leaf** (decision 29): twins that must stay equal (both sides of a comparison, the continuity points of a piecewise curve) are one leaf, and dependents derive from it.
- **The range rule (decision 4):** physical limits where they exist (alpha and mix 0–1; counts and ints ≥ 0; angles within one turn; probabilities 0–1); otherwise half to double today's value (mirrored for negatives); for a zero, a range of the same scale as its siblings; colours have none. Today's value must lie inside the range.
- **Game code never imports a `.meta.ts` file** (guard in §6), so player bundles don't carry labels.

**The registry** (`config/registry.ts`, decision 7) imports every config module and its meta and walks them at load, producing one entry per numeric leaf:

```ts
type TunableEntry = {
  key: string;        // stable, declared: 'rabbit.hop.height'
  group: 'rules' | 'look' | 'sound' | 'ui';
  value: number;      // the value at load
} & Meta;
type TunableLocation = {
  module: string;     // 'look/actors/rabbit'   (game side only: for S1's save)
  table: string;      // 'RABBIT_LOOK'
  path: string;       // 'hop.height'
};
export function listTunables(): readonly TunableEntry[];
export function locate(key: string): TunableLocation;   // S1's save.node.ts uses this; the studio never sees it
```

Keys are stable: a key changes only when its prefix or leaf name is deliberately renamed, which the milestone doing it records as an API change for the studio (STUDIO_ROADMAP, "Changing the API is a deliberate act"). `TunableEntry` carries no file path, so nothing the studio sees depends on layout. S1's `src/studio-api/registry.ts` re-exports this list and adds the write side; M9.97 builds no save path.

## 5. What moves, in order

Each step is its own commit (or a few), and after each one the parity tests, value pins, GOLDEN, the full unit suite, typecheck and knip pass.

| Step | Work |
| --- | --- |
| 0. Proof first | (a) `src/audio/audioParity.test.ts`: drives the real audio engine on the fake audio graph (`fakeAudio.ts`) through every cue and a seeded run's scene updates, and pins a hash per cue of every node created, connection, and parameter write and schedule (value and time). (b) `src/config/valuePins.test.ts`: every table that will move (config exports two levels deep, as M7 did, plus each module-level table outside config the engineer will move, exported for the test in a commit that changes nothing else), pinned as stable-JSON hashes keyed by kickoff path. Both are committed against the untouched code and never edited except to re-point column 2. QA shows each fails when one value changes |
| 1. Meta and registry | `config/meta.ts` (`defineMeta`, `LeafPaths`, the meta type), `config/registry.ts`, and their tests (§6), on today's config files |
| 2. Regroup config | `config/*` and `config/art/*` into `rules/`, `look/`, `sound/`, `ui/`, with meta for every leaf. Pure moves and renames; `pine.parity.test.ts` and the value pins re-point their read expressions only |
| 3. 3D renderer | Every tunable table and inline tunable in `src/render/three/` (and `render/shared/`) into `look/`. The 3D parity test passes unchanged |
| 4. 2D renderer | The same for `src/render/pixi/` (M9.96 moved none). The 2D parity test passes unchanged |
| 5. Audio | Every tunable in `src/audio/`, inline ones included, into `sound/`. The audio parity test passes unchanged |
| 6. Ratchet | The guard (§6) with its pinned count, near zero |
| 7. Completion pass (owner, decision 18) | (a) Every audio parity section traces float32, re-pinned once (decision 17, R5 2). (b) The 20 tables the ratchet counted are pinned at their kickoff paths in an export-only commit, then moved with their code names kept, so value pins' column 2 is unchanged; the ratchet's count is 0. (c) Audio's inline values set by ear move into `sound/` (decision 24). (d) The actors' inline pose, animation and look numbers (3D species poses, follower states, fox animation and trail, owlet idle, riders; 2D followers, fox, fox tail, riders, rabbit ears) are lifted into `look/actors/` and `look/pixi/actors.ts`, each lifted file proven by a byte-for-byte round-trip plus the parity tests (decision 19); the S1 keys get human labels (decision 20). Procedural model geometry stays in code (M16). (e) The inline ratchet (§6) pins what remains |
| 8. Fix pass (QA and code review) | Live reads (decision 28) with the live guard and S1's contract test; linked twins collapsed (decision 29); the registry throws on duplicates (decision 30); dead keys deleted and a key-read check (decisions 31, 32); 3D prefixes lose `3d` (decision 33). Value pins re-point column 2 only; every parity hash and GOLDEN unchanged |

`src/sim/`, `src/game/`, `src/ui/`, `src/games/forager/`, `src/agents/` and `src/content/` are swept the same way: a tunable found there moves to its group; GOLDEN must not move for any of them.

## 6. Checks

| Check | Where | Fails when |
| --- | --- | --- |
| Value pins | `config/valuePins.test.ts` | Any moved value differs from its kickoff value |
| Audio parity | `audio/audioParity.test.ts` | Any sound changes in a node, connection, value or time |
| 3D and 2D parity | the M6 and M9.96 tests, unchanged | Anything drawn changes |
| Meta complete | `config/registry.test.ts` | A numeric leaf has no meta, a meta key names no numeric leaf (also a type error), a value lies outside its range, a label is empty, two entries share a key (the registry throws), a prefix contains `.`, two tables share a prefix, or the registry's size differs from the summed meta leaves |
| Editable leaves are literals | `config/registry.test.ts` | A leaf marked tunable is not a number literal in its source file (read with the TypeScript parser), so S1's save couldn't rewrite it |
| Registry covers config | `config/registry.test.ts` | A config module (`config/{rules,look,sound,ui}/**`) is missing from the registry |
| Layering | `biomes/layering.guard.test.ts` | `sim/` imports `look/`, `sound/` or `ui/`; `rules/` imports another group; game code imports a `.meta.ts` file or `registry.ts` |
| Ratchet | `config/ratchet.guard.test.ts` | The number of tunable-looking module-level constants outside `src/config/` and `src/biomes/` (a top-level `const` whose initializer has a number literal that isn't an element-access index or a reciprocal's `1`, not in the guard's allowlist of implementation constants, each listed with a one-line reason) rises above the pinned count. The count is 0 at ship and may only go down. QA shows it fails on a deliberately added table |
| Inline ratchet | `config/inline.guard.test.ts` | A file outside `src/config/` and `src/biomes/` (tests and `.d.ts` excluded) holds more inline number literals than its pin, or a pin is above its file's count (lower it), or an unpinned file holds more than 3. Maths and structure don't count: 0, 1, 2, 0.5; types, imports, enums, indices, computed names, `case` labels, `for` headers; operands of equality, `%`, shift and bitwise operators (decision 21). Procedural geometry and the forager's tuning are exempt with reasons (decision 23). Counts only go down as each area is next touched |
| Live tuning | `config/live.guard.test.ts` | Code that runs at module load outside `src/config/` (following imports, aliases and calls across files) reads a registered editable leaf: a copy, spread, `.map`, a value baked into a string, or a `liveColor` read at load (decision 28) |
| S1 contract | `render/three/actors/s1Contract.test.ts` | Setting a sample of S1 keys (rabbit ears, rabbit hop, a rabbit colour, a fire colour, the sun direction) through `locate()` and rebuilding doesn't change the pose, the drawn colour or the shared object |
| Keys are read | `config/registry.test.ts` | An editable key's table name or leaf name appears in no non-test game file outside its declaring file (name-level, decision 32) |
| GOLDEN | `sim/world.test.ts` | Any game result changes |
| Bundles | measured | Reported per load path before and after; only module overhead allowed (labels stay out, decision 3) |

## 7. What S1 adds on top

The studio's first row ([STUDIO_ROADMAP.md](../../STUDIO_ROADMAP.md), S1) starts after M9.97 merges (owner, 2026-12-28) and builds `src/studio-api/` on this registry: `tunables()` re-exports `listTunables()`; `save.node.ts` uses `locate()` and the literal rule to rewrite one value; its check 3 adds the half M9.97 can't prove cheaply (every registry key is a value the game actually reads), and check 4 the save round-trip. M9.97 builds no save path, no `studio-api/` and no studio.

## 8. Rules the move keeps

- **No value changes.** If a pin or parity hash moves, stop and report (R5); never re-pin.
- **Reads stay plain.** Game code reads `RABBIT_LOOK.hop.height`, not a registry lookup, so there's no per-frame cost. Where a derived value is needed it is derived at use or at construction, never at module load (§4, decision 28); per-frame derived colours go through `liveColor()`, which doesn't allocate.
- **No new behaviour.** Duplicated values (the same number in 3D and 2D) are not merged unless they are already the same named value; merging is a design change for a later milestone.
- **Hubs stay thin.** No hub (AGENTS.md's hub rule) grows; moved tables leave the parts they were in.
