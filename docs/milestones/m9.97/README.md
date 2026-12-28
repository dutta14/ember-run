# M9.97: One home for tuning values

**Status:** in progress · **Branch / merge:** `game/m9.97` · not merged · **Record:** light (a pure refactor: nothing a player sees or hears changes, proven by pinned tests, [decision 1](decisions.md); adds: [architecture.md](architecture.md))

## Scope

Every tunable value (anything adjusted by eye, ear or feel) moves into `src/config/`, grouped by what it affects (`rules/`, `look/`, `sound/`, `ui/`), with a label and a range declared in a companion meta file beside it. A registry built from those declarations lists every tunable under a stable key, ready for the studio's S1. A ratchet guard keeps new tunables from landing in code. **Out:** any change to a value, merging duplicate values, the studio and its save path (S1, after this merges).

**Exit test:** Config-value parity pins prove every moved value equals the old one (the M7 method). The pinned 3D and 2D draw-command parity tests pass unchanged, and a new audio parity test, written first, shows every cue's sound graph unchanged; GOLDEN unchanged ([decision 2](decisions.md), in place of screenshots). Every declared tunable has a type, range and label, and the registry lists every one. The ratchet guard passes and fails on a deliberately added table. All unit and E2E tests pass; player bundles change only by module overhead (reported) → **not met yet**

## Kickoff checks

| # | Conflict or question (R8) | Resolution |
| --- | --- | --- |
| 1 | The row's exit test asks for pixel-identical 3D and 2D screenshots, but E2E never runs locally and screenshots never go in git; it also cites "the audio parity test", which doesn't exist | Owner: the pinned 3D and 2D parity tests, a new audio parity test written first, value pins and GOLDEN; no screenshots. [Decision 2](decisions.md) |
| 2 | "Range and label declared beside its value": in the same file, labels ship to every player | Owner: a companion `.meta.ts` file beside each config module, never imported by game code. [Decision 3](decisions.md) |
| 3 | Who sets hundreds of ranges | Owner: the engineer, by a written rule, marked provisional; the owner refines them in S1. [Decision 4](decisions.md) |
| 4 | The row names three groups; `config/ui.ts` and `config/view.ts` fit none | Owner: a fourth group, `config/ui/`; `view.ts` goes to `look/`. [Decision 5](decisions.md) |
| 5 | Pushes | Owner: standing push and CI permission for `game/m9.97`; merging still needs the owner. [Decision 6](decisions.md) |
| 6 | The studio roadmap puts the registry in `src/studio-api/`, which is S1's | The registry lives in `config/registry.ts`; S1 re-exports it. [Decision 7](decisions.md) |
| 7 | S1's needs, read from the studio roadmap: stable keys like `rabbit.hop.height` that survive refactors, a save that rewrites one value in place, live sliders | Declared key prefixes, editable leaves as number literals, no frozen config. [Decision 8](decisions.md) |

- **Polish items that fit here:** none.
- **Research requests:** none open for this milestone.
- **Research prerequisites:** none.
- **Order (owner, 2026-12-28):** M9.97 ships first; S1 starts after it merges, and the owner sees S1 running on localhost before it merges.

## Plan

1. **Proof first:** the audio parity test and the value pins, committed against the untouched code ([architecture §5](architecture.md#5-what-moves-in-order), step 0). QA shows each fails when one value changes.
2. The meta format and the registry, on today's config.
3. Regroup `config/` into `rules/`, `look/`, `sound/`, `ui/`, with meta for every leaf.
4. Move the 3D renderer's tunables, then the 2D renderer's, then audio's (inline values included), then any found elsewhere.
5. The ratchet guard, with its pinned count near zero.
6. After each step: parity tests, value pins, GOLDEN, the full unit suite, typecheck and knip pass, in their own commits. Bundles measured before and after.

**Code architecture:** see [architecture.md](architecture.md): the layout (§2), tunable vs implementation constant (§3), the declaration format and registry (§4), the order (§5), the checks (§6) and what S1 adds on top (§7).

## Evidence

| Check | Result |
| --- | --- |

## Defect ledger (R2)

| # | Milestone | Finder | Stage found | Severity | Area | Escaped-to | Description | Fix commit |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |

None found yet.

## Effort (R3)

| Item | Record |
| --- | --- |
| Dates | 2026-12-28 → |

## Research closeout

| Item | Record |
| --- | --- |

## Still weak
