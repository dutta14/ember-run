# Ember Run — M4 Product Spec: Depth

Source of truth: [`architecture.md`](architecture.md) (decisions A1–A12 are final and win over GAME_DESIGN §3.4/§3.5.1). Visuals: `design-spec.md`. Strings: `copy.md`. This doc owns **behaviour**.

Tags:
- **[E2E]**: an E2E spec is written (not run, per the process rule) in `e2e/m4-*.spec.ts`, with a fixed `?seed=` and the `window.__ember` hook. Pass/fail reads game state, never screenshots.
- **⚑ RULE**: adds something the player must *understand* to play well. North-star check: each one is taught by feel, one hint and the world, never by a manual. There are 5; please keep it that way.
- Untagged criteria are unit tests on the pure sim modules (`species`, `owlets`, `trample`, `refugeKinds`, `meadow`, `weather`, `smoke`), or component tests for the HUD.

---

## 1. Goal

Each run asks the player for a different decision — go back for an owlet, lead a deer, time a rock, build a meadow, ride a gust — while the controls stay the same and the forest feels more alive.

## 2. User stories

1. As a **returning player**, I want animals that behave differently, so my route choices change from run to run.
2. As a **player who hears an owlet calling behind me**, I want to decide whether going back toward the fire is worth being slower, so the trade is mine.
3. As a **player leading a deer**, I want to see the brush flatten behind it, so I learn the deer makes a firebreak for me without being told a rule.
4. As a **skilled backburner**, I want my own burnt ground to become a refuge, so the advanced move pays off.
5. As a **player running into a gust**, I want a warning a few seconds ahead, so a wind change never feels unfair.
6. As a **player deep in smoke**, I want the fog to close in while the fox, my animals, the HUD and the refuge markers stay readable, so it's tense, not blind.
7. As a **screen-reader user**, I want owlet calls, wind warnings, full refuges and new refuges announced politely, so I get the same decisions as a sighted player.
8. As a **reduced-motion / reduced-flash user**, I want every warning to reach me through a channel that isn't motion or flash.

## 3. Acceptance criteria

### 3.1 Species model (shared)
1. Every follower has `kind: 'rabbit' | 'deer' | 'owlet'`. Score per saved animal = `SPECIES[kind].scoreWeight × rabbitPoints(x0)`: rabbit 1, deer 2, owlet 2.5 (A4).
2. "Saved" on the HUD, Run Over and the `savedInRun` objective counts animals, not points (1 owlet = 1 saved).
3. With no deer or owlets in a run, scoring, scatter, recruit and refuge behaviour are identical to M3.7 (existing tests pass unchanged).

### 3.2 Owlet
4. No owlet spawns before 250 m. From 250 m, the scheduler places one every 45–75 s at the foot of an unburnt tree 8–30 m ahead of the fire front and ≥ 6 m behind the fox (A2). If no tree qualifies, it retries next tick and never places one ahead of the fox.
5. A placed owlet is **calling**: a looping chirp (positional), plus a world marker above it. The marker obeys the A11 readability guarantee (it's never hidden by smoke).
6. The fox picks up a calling owlet by coming within `FOLLOWER.RECRUIT_RADIUS` (3 m), grounded or airborne. No button. **[E2E]** (owlet pickup: walk back, carried count goes 0 → 1)
7. ⚑ RULE — **Carrying slows you.** Each carried owlet makes run speed ~12% lower and jump strength ~6% lower (2 owlets ≈ 24% / 12%). The owlet sits visibly on the fox's back. **[E2E]** (same input, top speed with 1 owlet < without)
8. ⚑ RULE — **Two at most.** With 2 carried, a third calling owlet isn't picked up (see edge cases).
9. Carried owlets don't take a line slot, can't scatter, aren't put out or soaked by water, and don't block picking up or dropping an ember.
10. When the line commits to any refuge, all carried owlets dismount into it and need no capacity (A3). They then share that refuge's fate: banked → saved; failed → they flutter off with the others and count as scattered.
11. A refuge commit happens if the line has ≥ 1 animal **or** the fox carries ≥ 1 owlet.
12. If the fire reaches an uncollected owlet's column first, a parent owl swoops and carries it off. This is neutral: no score, no scatter count, no "lost" toast; a soft wing sound and a polite announcement. **[E2E]** (seeded: hold back, `owletRescuedByParent` fires, scattered stays 0)

### 3.3 Deer
13. Deer spawn from 400 m, about 1 per 350 m, from terrain `deerSpawns` (deterministic per seed). They join exactly like rabbits (run past within 3 m).
14. Max 2 deer in the line, and the line max stays 6 total.
15. Deer are sturdier: scare time ×2.5 (1.5 s) and scare intensity 0.8 (vs 0.55). In a seeded heat scenario that scatters a rabbit, a deer in the same slot stays.
16. **No gap rule** (A1): deer follow the crumb trail exactly as rabbits do.
17. **Trampling:** each column a following or committed deer crosses gets shrub fuel ×0.35, once per column (idempotent). Already-burnt or burning columns are skipped. Trampled brush is drawn flattened.
18. Fire spreads measurably slower through a trampled strip than through the same untrampled strip (unit test on `FireGrid`, same seed and wind).

### 3.4 Rock clearing
19. From 600 m, a rock clearing replaces about 1 in 3 streams, never twice in a row; width 6–9 m; same seed → same placements (A5).
20. It has no fuel, no water and no trees within 6 m of either edge. The fox lands on it grounded, as on water; it doesn't soak and doesn't put out an ember.
21. ⚑ RULE — **Rocks hold 4.** The front 4 animals in the line commit; the rest keep following and a `refugeFull` event fires. Owlets dismount on top of the 4. **[E2E]** (line of 6 → refuge count 4, following 2)
22. It can't fail from bank-tree flames. Exposure uses radius 15 m and ×1.5; it fails by the base rule (> 0.22 for 0.6 s). Waiting early with fire within 15 m fails it.
23. It banks by the base rules, or immediately once the wildfire front passes its right edge `x1`. **[E2E]** (rock refuge: shelter → front passes → banked)
24. "Close call" (+50) is awarded if peak exposure was > 0.18 and it still banked.
25. The HUD refuge pill names the kind ("Rocks …" vs "Stream …").

### 3.5 Burnt meadow
26. ⚑ RULE — **Your backburn can become a refuge.** A meadow qualifies when a ≥ 14 m span of non-water, non-rock columns is fully ground-burnt, not burning, ≥ 60% burnt by backburn, right of the wildfire front, and within 40 m of the fox (A6). Detection runs every 0.25 s.
27. At most one active (unbanked, unfailed) meadow exists. Its id comes from the 100000+ counter (A9); no code indexes refuges by array position.
28. On qualifying: a soft dashed outline appears and a one-time in-world label plays (once per run, first meadow only), plus an announcement. **[E2E]** (meadow creation: scripted backburn → meadow refuge exists with `kind: 'meadow'`)
29. ⚑ RULE — **Stop on it.** The line commits when the fox is grounded on the span with |vx| < 0.5 for 0.3 s (A7). Running across it does nothing. **[E2E]** (stop → sheltering)
30. Smoulder adds an exposure floor `0.05 × (1 − age/20 s)`; it never fails the meadow alone (A8).
31. It fails if the wildfire ignites any column inside the span (an unburnt pocket).
32. It banks by the base rules or after a 45 s valve. Score ×1.2, and it counts as protected ("Saved by your backburn", +250, and the `backburnRefuge` objective).
33. An idle meadow (nothing committed) is retired silently, with no event, when the wildfire front passes its `x1` or the fox is > 60 m right of it. This frees the single slot.

### 3.6 Wind changes
34. No wind change before 350 m. From 350 m, `sim/weather.ts` schedules one every 50–90 s from the world RNG. Same seed and same inputs → same schedule (A10).
35. Each change is announced **4 s before** through all four channels: the HUD wind row enters a warning state that differs by shape/icon (not colour alone) for gust vs lull; grass, leaves and smoke lean toward the new wind; a wind swell sound; and a polite announcement. **[E2E]** (wind warning: `windTrend.phase === 'warning'` and the HUD row has the warning state; ≈ 4 s later `phase === 'active'`)
36. **Gust:** wind ×1.7, ramped over 1.5 s, held 8–12 s. **Lull:** wind ×0.3 for 8–12 s; smoke rises straight up. Then `windSettled`. A seeded unit test shows the front moving faster in a gust and slower in a lull than with base wind.
37. A new warning never starts while a change is in warning or active. Pausing freezes the weather timer.
38. The effective wind feeds everything that reads wind today (spread, spotting, exposure, HUD "Wind {n}"). `director.ts` gains no rules.

### 3.7 Smoke visibility
39. `snapshot.smoke` (0–1) samples burning intensity upwind within 40 m, wind-weighted, smoothed with τ 1.5 s. `fox.smoky` becomes `smoke > 0.35` (stamina regen ×0.3 now follows it).
40. Fog distance is unchanged at smoke 0 and pulls in to ~35 m ahead at smoke 1, on High, Medium, Low and Pixi alike (same visible distance on every tier: fairness).
41. Readability guarantee (A11): the HUD, refuge distance pill, refuge markers, owlet markers, the fox and its followers are never fogged. Checked by a renderer unit test that these objects opt out of fog. **[E2E]** (seeded heavy smoke: `snapshot.smoke > 0.8` and the HUD pill is visible)
42. Smoke changes no sim rule beyond the existing `smoky` effect.

### 3.8 HUD (A12: no new meters)
43. The "Following" row shows species glyphs with counts (e.g. 🐇×3 🦌×1); its accessible name reads species in words ("3 rabbits and 1 deer following").
44. Carried owlets show as a small badge with a count (1 or 2) next to Following, named for screen readers; hidden at 0.
45. The refuge pill is kind-aware (stream / rocks). A qualified meadow ahead of the fox and nearer than the next terrain refuge takes the pill.
46. All new HUD states are distinguishable without colour and meet 4.5:1 contrast in light and dark backdrops.

### 3.9 Cross-cutting
47. Determinism: two runs with the same seed and the same autopilot plan produce identical rock placements, deer spawns, owlet placements and wind schedule.
48. Perf: High at 1× p95 ≤ 20 ms; draw calls +≤ 4 vs M3.7. The Pixi fallback renders every new kind.
49. Reduced motion: wind lean, the parent swoop and the owlet marker bob become static or fades; warnings still arrive by HUD, sound and announcer. Reduced flash: fog changes never faster than τ 1.5 s; no flash on gust onset.

## 4. Content spec (intent and limits; the copywriter writes the words)

| Where | What must be communicated | Limits |
|---|---|---|
| **HUD Following** | Species mix at a glance; sr name in words, plural-aware per species | Glyphs + numbers only visually; sr ≤ 60 chars |
| **HUD owlet badge** | "You're carrying N owlets" | Icon + digit; sr ≤ 40 chars |
| **HUD refuge pill** | Kind + distance; `refuge.<kind>.name` keys | ≤ 14 chars visible ("Rocks 140 m") |
| **HUD wind row** | Gust or lull coming; then active; sr says which and that it's soon | Icon change + ≤ 12 chars; no countdown digits |
| **In-world label: meadow** | "Your burnt ground is safe for now — stop here" (intent) | Once per run; ≤ 32 chars; 2.5 s |
| **Toasts** | Owlet picked up; deer joined; rocks full ("4 sheltered, the rest keep running"); meadow failed reuses refuge-failed tone | ≤ 40 chars each; merged by the existing queue |
| **Announcer (polite)** | Owlet calling behind you (once per owlet, when it starts calling within 40 m); owlet picked up; parent carried it to safety; deer joined; rocks full; meadow ready; wind warning (gust/lull); wind settled — **not** announced (noise) | Existing ≥ 1.5 s spacing and same-type merge; neutral, never grim |
| **Smoke** | Not announced. Smoke is visual only and changes nothing a screen-reader user needs | — |
| **How to play** | Make step 2/3 species- and refuge-neutral ("animals", "a safe place"). **No new step**: new things are taught in play | Still 4 steps (keeps M3.6 tests valid); each ≤ 90 chars |
| **Objective `save3InRun`** | Wording says "animals" not "rabbits" (see §8) | Same length budget |
| **Existing hints** | `hint.recruit`, `hint.shelter`, `hint.refugeAhead` say "animals"/"refuge" where they currently say "rabbits"/"stream" only if still accurate | Ids unchanged, so returning players don't see them again |

### 4.1 First-encounter teaching (hints)

One hint per new thing, via `src/game/hints.ts`, each once per profile (`progress.hintsSeen`), 4 s or until done. `HintContext` gains: `owletCallingDist`, `carriedOwlets`, `idleDeerAhead`, `deerFollowing`, `refugeAheadKind`, `shelteringKind`, `meadowReady`, `windPhase`, `smoke`.

| id | Teaches (intent) | `when` | `done` | Priority |
|---|---|---|---|---|
| `owlet` | Something small is calling behind you; going back is your call | owlet calling, ≤ 25 m away, `carriedOwlets < 2` | `carriedOwlets > 0` | after `followersDanger` |
| `owletLoad` | Owlets ride on your back and slow you a little | first pickup | 4 s timeout | after `owlet` |
| `deer` | Deer can follow too, and are tough | `idleDeerAhead ≤ 15` and line has room | `deerFollowing > 0` | after `recruit` |
| `rocks` | Rocks hold only a few; arrive just ahead of the fire | `refugeAheadKind === 'rock'`, ≤ 45 m | `shelteringKind === 'rock'` | before `refugeAhead` |
| `meadow` | Stop on your burnt ground to shelter there | `meadowReady` and not sheltering | `shelteringKind === 'meadow'` | before `shelter` |
| `windShift` | Wind is turning; the fire will speed up (gust) or ease (lull) | `windPhase === 'warning'` | phase leaves warning | 2nd (time-critical) |
| `smoke` | Smoke hides the way; your animals and the next refuge stay marked | `smoke > 0.6` | 4 s timeout | last |

A hint missed because another was showing is not marked seen and may show next time its `when` holds. Touch/kbd variants only if the text names a control (none should).

## 5. Edge cases

| Case | Expected behaviour |
|---|---|
| **Carrying 2, a third owlet calls** | It keeps calling and its marker shows; touching it does nothing except one soft "full" chirp (no toast). The `owlet` hint doesn't fire (`carriedOwlets < 2`). If the fire reaches it, the parent swoop takes it (neutral). |
| **Line full (6) meeting a deer** | The deer doesn't join; existing `lineFull` feedback. Same when 2 deer already follow and the line has room: `lineFull` with no new rule text. |
| **Rock holds 4, line has 6** | Front 4 commit, 2 keep following, `refugeFull` toast + announcement. Carried owlets also dismount there. The 2 still follow and can shelter at the next refuge. |
| **Rock reached with only owlets** | Commit happens (AC 11); owlets need no capacity. |
| **Meadow forms under the fox** | Label and outline appear. Commit needs a fresh 0.3 s of standing still *after* qualifying, so an already-stopped fox commits 0.3 s later, never instantly. |
| **Meadow forms behind the fox** | Valid (within 40 m). Walking back onto it and stopping commits. Pill doesn't show it (behind). |
| **Second backburn while a meadow is active** | No second meadow until the first banks, fails or retires (AC 27, 33). |
| **Meadow vs stream/rock overlap** | Water and rock columns never count toward the span; a meadow never contains a terrain refuge. |
| **Wind shift while sheltering** | Nothing pauses. Exposure uses the effective wind; a gust can fail a badly protected refuge. Warning still shows. |
| **Wind shift during a pause** | The timer freezes; the warning resumes with the time left. |
| **Smoke-out on Low tier / Pixi** | Same ~35 m visibility at smoke 1 (cheaper fog is fine). Guaranteed-readable items stay drawn above the fog. |
| **Reduced motion** | Wind lean, swoop and marker bob → static/fade. Warning via HUD icon, sound and announcer. |
| **Reduced flash** | No brightening on gust; fog eases at τ ≥ 1.5 s; heat haze on rocks stays but doesn't strobe. |
| **Run ends mid-carry** | Carried owlets are neither saved nor scattered; on the end transition they flutter up with a parent (no count, no toast). Line followers behave as in M3.7. |
| **Run ends with an idle meadow** | Nothing to score; it simply disappears with the run. |
| **Meadow and rock refuge in the same run** | Allowed (GAME_DESIGN default: yes). Both score and both can bank; meadow counts toward protected, rock doesn't (unless a backburn protects it by the base rule). |
| **Owlet placed where a deer later tramples** | Unrelated; trampling never affects owlets or their tree. |
| **Deer tramples an already-backburnt column** | Skipped (AC 17). |
| **Ember in mouth while carrying owlets** | Both allowed. Landing on rocks keeps the ember; landing in water puts it out, owlets unaffected. |
| **Screen reader, keyboard-only** | Every decision (owlet behind, rocks full, meadow ready, wind coming) is announced; no new key. Stopping on a meadow uses the existing brake (← / touch brake). |
| **First-time vs returning** | First-timers get each hint once at first encounter; returning players with all `hintsSeen` see none. Nothing is gated by profile; all content can appear on run 1 after the distance thresholds. |

## 6. Analytics / telemetry

None. D9 (polished before public): no analytics in M4. Sim events (`refugeFull`, `windWarning`, `owletRescuedByParent`, …) exist for feedback only.

## 7. Out of scope

- **Deer waiting at gaps** (A1): adds a rule; the world has no real gaps.
- **Hedgehog, hare, badger, pond, M20 weather events** (heat wave, mist, inversion): later milestones. The tables must make them additions.
- **New HUD meters**, a minimap, or a wind countdown number (A12, calm HUD).
- **Smoke as a sim rule** beyond the existing `smoky` (A11).
- **New how-to-play steps or a bestiary screen**: teach in play.
- **New objectives or levels** using owlets/deer/meadows: Level 1 is unchanged except wording.
- **Run Over species breakdown**: totals only this milestone.
- **Running E2E specs**: written only (process rule).

## 8. Open questions (defaults applied; owner may overrule)

1. **`save3InRun` counts any animal** and its copy says "animals". Default: yes, because a deer saved feeling "not counted" breaks trust.
2. **Idle meadow retirement** (AC 33: front passes `x1` or fox > 60 m right) isn't in A6–A8; it's needed so the one-meadow slot frees up. Default as written.
3. **Owlet markers join the A11 readability guarantee.** Default: yes; otherwise smoke hides the decision AC 5 creates.
