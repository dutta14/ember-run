# M9.98 copy

[← M9.98](README.md) · Copywriter pass on the [PM spec's content spec](pm-spec.md#4-content-spec) (§4) for the rebuilt rock refuge: a tall outcrop beside the trail with a shelter crack at trail level ([decisions](decisions.md) 3, 4, 5 and 10; [physics note §1](physics-note.md#1-why-animals-survive-at-an-outcrop)). Every string lives in `src/copy.ts`. The voice follows [M1 copy, §1](../m1/copy.md#1-voice--tone): calm, plain verbs, second person, no exclamation marks, and the animals always get away. Spelling follows `copy.ts` (British: "metres", "burnt").

What every rock line must now get right (PM §4):
- The rock is a **shelter they get into**: animals are *in* the rock or *in the crack*, never *on* it.
- **Early is safe; late is the risk.** The danger is the fire reaching the crack before the line is in.
- The line goes in **when you run past the crack**. No stop, no climb.

What no line may say any more: that nothing burns at the rock (the thin grass does), that the rock holds 4, or that animals are "on" the rocks.

Char counts are JavaScript `length`, with `{n}` filled by the widest realistic value (3 digits for distances, 2 for animal counts). Limits are M1's: HUD labels ≤ 12, toasts ≤ 32, announcements ≤ 40, hints ≤ 60, failure `.sr` ≤ 60 (PM §4, as `toast.failedMeadow.sr`), How to play lines ≤ 64.

## 1. The refuge's name

| Slot | Current | New | Chars | Rationale |
| --- | --- | --- | --- | --- |
| `refuge.rock.name` (world marker, inset, HUD) | Rocks | **Rocks** (unchanged) | 5 | Keep. One word reads at a glance over the mouth and fits the pill. Place names for refuges are [P11](../../POLISH_ROADMAP.md), folded into M15.8; renaming here would make players learn a second name a few milestones before the third. "Rocks" as a place-type label still fits one big outcrop (as "the Rocks" names a headland); sentences below use the singular "the rock" for the mass and "the crack" for the shelter |

Terminology for every string and live doc: **the rock** (the outcrop), **the crack** (the shelter mouth). Retire **"rock clearing"** in player text; it described a gap in the trees, not a shelter. Don't use "cave" (implies depth the fox can enter) or "boulders".

## 2. Changed strings

| Slot | Current | New | Chars | Rationale |
| --- | --- | --- | --- | --- |
| `hud.nextRefuge.rock` (distance pill) | Rocks {n} m | **Rocks {n} m** (unchanged) | 11 | Fits the 12-char pill with a 3-digit distance. The number now counts to the crack's near edge (`shelter.x0`, criterion 51), which is what the player runs to; no copy change needed |
| `hud.nextRefuge.rock.sr` (pill announcement) | Next rock clearing in {n} metres | **Next rock shelter in {n} metres** | 31 | Names the thing that protects them. "Shelter" is the game's verb for refuges ("3 sheltering"), so it ties the pill to the toast that follows. Same number as the visible pill |
| `hint.rockAhead` (first rock within 45 m, once) | Rocks ahead. Nothing burns there, but nothing cools you. | **Rocks ahead. Run past the crack and they'll slip inside.** | 56 | Front-loads the landmark, then the one action and its result. "Run past" says no stopping and no climbing (decision 3); "slip inside" fits rabbits, deer and owlets alike, where the PM draft's "crawl in" reads oddly for a deer. Drops "Nothing burns there", which is now false |
| `hint.rockNoWater` → **`hint.rockShelter`** (first time a line shelters in a rock, once) | No water here, so no soaking. Arrive just ahead of the fire. | **The crack blocks the heat. Get them in ahead of the fire.** | 57 | The "why" in five words, from physics note §1 (the rock blocks the radiant view), then the timing rule. Shown at the moment of sheltering, so the player sees the cause and the rule together. Avoids the PM draft's "Get in before it reaches you": the fox never goes in, the animals do. "Blocks the heat" stops short of "can't touch them" (M4.96 warned against over-promising) |
| `toast.shelteredRock` | {n} sheltering on the rocks | **{n} sheltering in the rock** | 25 | "In", not "on" (PM §4). Mirrors the stream's "{n} sheltering in the stream" |
| `toast.shelteredRock_one` | 1 sheltering on the rocks | **1 sheltering in the rock** | 24 | Same |
| `toast.closeCallRock` (variants) | ['Close call +50', 'The rocks held, just +50'] | **['Close call +50', 'Got in just in time +50']** | 14 / 23 | The close call at a rock means they reached the crack with the fire already at it. The second variant names that, so the reward also teaches. Matches the stream's "Just made it +50" pattern (no comma) |
| `toast.closeCallRock.sr` | Close call on the rocks. 50 points | **Close call at the rock. 50 points** | 33 | "At", not "on". Same shape as `toast.closeCall.sr` |
| `toast.bankedRock` (variants) | ['{n} safe. The rocks held.', '{n} safe. The fire passed.'] | **['{n} safe. The rock held.', '{n} safe. The fire passed.']** | 23 / 25 | Singular: one outcrop. "Held" keeps the family with "The stream held." and "Your backburn held." Index 0 stays the announced form |
| `toast.bankedRock_one` | 1 safe. The rocks held. | **1 safe. The rock held.** | 22 | Same |
| `toast.failedRock` | Too hot. They ran off the rocks. | **Too late. They ran off.** | 23 | Names the real cause, timing, not heat on a platform (PM §4). "Ran off" is the M1 convention (they always get away); the PM draft's "bolted" is fine but new vocabulary for the same event. Parallel to "Too hot. They fled downstream." |
| `title.howTo.6` (How to play) | Rocks and your own burnt ground shelter them too. | **A crack in the rocks and your own burnt ground shelter them too.** | 64 | Tells a first-time reader the shelter is the crack, before they meet one. Keeps burnt ground (the meadow) in the same line. At the 64 limit; the PM draft "Rock cracks and…" (55) can be misread as a verb ("the rock cracks") |

## 3. New strings

| Slot | Current | New | Chars | Rationale |
| --- | --- | --- | --- | --- |
| `toast.failedRock.sr` (read instead of the visible toast) | — | **Too late. Fire reached the crack first. They ran off.** | 53 | The visible toast is short; the announcement teaches the rule a sighted player gets from the picture (fire at the mouth). Ends on the reassurance. Wire it as the meadow does: `failed: () => ({ text: t('toast.failedRock'), sr: t('toast.failedRock.sr') })` |
| `hint.rockShelter` | — | see §2 | 57 | Replaces `hint.rockNoWater` |

## 4. Deleted strings

| Key | Current text | Why it goes |
| --- | --- | --- |
| `toast.rockFull` | Room for 4. The rest follow you | Capacity is the whole line (decision 4); a rock never emits `refugeFull`. `feedback.ts` sets rock's `full` to `null` |
| `toast.rockFull.sr` | The rocks hold 4. The rest follow you | Same |
| `hint.rockNoWater` | No water here, so no soaking. Arrive just ahead of the fire. | Replaced by `hint.rockShelter` |

Section comment in `copy.ts`: `// M4 refuges (T2, copy.md §4–5)` becomes `// M4 refuges (T2, copy.md §4–5); rock rewritten in M9.98 (copy.md)`.

## 5. Hints: ids and announcements

- **Rename the hint ids** in `REFUGE_HINTS.rock` (`src/game/hints.ts`): `ahead.id` `'rocks'` → **`'rockCrack'`**, `sheltering` `{ id: 'rockNoWater' }` → **`{ id: 'rockShelter', key: 'hint.rockShelter' }`**. Hints fire once per install by id. A returning player has already seen the old ids, which taught the old (now wrong) rule; new ids show them the new rule once. The cost is one extra hint each for returning players, which is the point.
- **No `.sr` for hints.** Hints are announced as their visible text today (`ToastStack` is decorative; the Announcer speaks hints and toasts), and both rock hints read well aloud. No new live region (criterion 51).
- **No late-arrival warning.** The PM spec asks for none (§6 puts "you missed the crack" out until the owner's review shows a need), and the sim has no "fire near the crack while you approach" trigger to hang one on. The timing rule is taught three ways instead: `hint.rockShelter` at the first shelter, the close-call variant "Got in just in time", and `toast.failedRock.sr`. **Parked**, not added to `copy.ts` (no dead code), if the owner's review asks for one:
  - `hint.rockLate`: "Fire's near the crack. Get them in now." (39, hint ≤ 60)

## 6. Strings checked and left alone

| Key | Text | Why it stays |
| --- | --- | --- |
| `inset.banked`, `inset.failed`, `world.refuge.*` | "{name} {n} · {count} safe", "{name} {n} · they ran off", … | Kind-neutral; they read "Rocks 2 · 5 safe" correctly (numbering is P11's to change) |
| `toast.failed`, `toast.closeCall*` (stream) | — | Streams are untouched |
| `title.howTo.1–5`, `title.goals.*`, `obj.*`, `runOver.*`, `meta.*` | — | None mentions rocks |

## 7. Docs that carry rock wording (for WP-6)

Player-facing words in the live docs should match §1 and §2. The engineer owns these edits (criterion 72); the wording to use:

| Doc | Current | Use |
| --- | --- | --- |
| `docs/design/refuges.md` line 6 and the rock column | "rock clearing"; boulders, "holds 4", 1.5× heat | "rock outcrop" (the refuge) and "shelter crack" (where they go); capacity "the whole line"; "the danger is arriving late"; after banking, "the animals come out of the crack" (M9.99) |
| `docs/design/world.md` line 34 (chaparral beat) | "A rock clearing sits beyond a steep rise" | "A rock outcrop sits beyond a steep rise" |
| `docs/design/decisions.md` lines 54, 56, 64 | "rock clearing(s)" | History: leave as written; the new D16 log entry uses "rock outcrop" |
| `docs/milestones/m1/concept-v0.1.md` | "rock clearings" | Frozen milestone doc: leave |

## 8. Checks

- Every new or changed string is within its limit (counted with `node -e`, values filled at their widest).
- No new string says "on the rocks", "hold 4", "nothing burns", or uses M1's banned words (die, dead, lost, fail in player text).
- `grep -n "rockFull\|rockNoWater\|on the rocks\|rock clearing" src` finds nothing after the change.
