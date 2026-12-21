# Ember Run — M4 Copy: Depth

New and changed strings for owlets, deer, rock clearings, burnt meadows and wind. The voice, tone and banned-word rules in [`../m1/copy.md`](../m1/copy.md) still apply: calm, hopeful, plain verbs, second person. Keys follow `src/copy.ts` style and go in one append-only `// M4` block. Behaviour wins from [`architecture.md`](architecture.md) (A1–A12).

**Conventions (same as M1–M3.6, plus):**
- **Limits:** toasts ≤ 32, announcements ≤ 40, hints ≤ 60, HUD labels ≤ 12 (the wind warning state ≤ 14), world labels ≤ 14, How to play lines ≤ 72 (as M1). Every string is within its limit (checked by script). Each line below ends `// ≤max · where`.
- **Names:** **owlet** (never "owl chick", "baby owl" or "bird"); its rescuer is **a parent owl** / **its parent**. **deer** (singular and plural, never "fawn" or "stag": it's the sturdy one). **rabbit**. Mixed counts say **animals**. Refuges: **stream**, **rocks** (the place is a "rock clearing" only in screen-reader text), **burnt ground** (never "meadow" in player text; that's the code name).
- **Hints** render through `KbdText`, so `←` gets a keycap. Each hint fires once per install, like M1.
- **Variants:** the announcer always speaks index 0 (or the `.sr` key).
- **Banned words** stay banned. An owlet the fire reaches first is *fetched*, not lost; it's never "missed".
- **`{list}`** is built in code from the `species.*` keys: visible lists join with ` · `, `.sr` lists join with `, ` and a final ` and `.

---

## 1. Species names and counts

```ts
"species.rabbit": "{n} rabbits",      // ≤ 12 · lists (HUD sr, run over)
"species.rabbit_one": "1 rabbit",     // ≤ 12
"species.deer": "{n} deer",           // ≤ 12
"species.deer_one": "1 deer",         // ≤ 12
"species.owlet": "{n} owlets",        // ≤ 12
"species.owlet_one": "1 owlet",       // ≤ 12
```

## 2. Owlet

```ts
"hint.owlet.kbd": "An owlet is calling behind you. Press ← to go back.", // ≤ 60 · first owlet on screen
"hint.owlet.touch": "An owlet is calling behind you. Brake to go back.",  // ≤ 60
"toast.owletCarried": ["Owlet on your back", "An owlet rides with you", "Got the owlet"], // ≤ 32 · pickup
"toast.owletCarried.sr": "Owlet on your back. You run a bit slower", // ≤ 40
"hint.owletLoad": "Owlets weigh you down. You'll run and jump a little less.", // ≤ 60 · first pickup, after the toast
"toast.carryFull": "You can carry 2 owlets",              // ≤ 32 · touching a 3rd owlet
"toast.carryFull.sr": "Your back is full. 2 owlets is the most", // ≤ 40
"toast.owletSwoop": ["Its parent swooped in", "A parent owl took it home", "Safe with its parent now"], // ≤ 32 · fire reaches an uncarried owlet
"toast.owletSwoop.sr": "A parent owl flew the owlet to safety", // ≤ 40
"hint.owletSwoop": "A parent owl fetches any owlet you can't reach. It's safe.", // ≤ 60 · after the first swoop
"hud.carried.sr": "Carrying {list}",                  // ≤ 40 · aria-label on the carried badge; {list} = species list ("1 owlet") (T1 fix pass)
"hud.caller.behind": "{name} {n} m back",            // ≤ 20 · left-edge marker (design spec §2 `hud.owlet.behind`); {name} = name.{species} (T1 fix pass)
"hud.caller.behind.sr": "{name} calling {n} metres behind you", // ≤ 45 · its aria-label
"name.owlet": "Owlet", "name.deer": "Deer", "name.rabbit": "Rabbit", // capitalised singular species names
```

- The badge itself is the 🦉 glyph plus `{n}`, `aria-hidden`; the label above names it.
- Owlets dismount at a refuge with the line, so `toast.sheltered` / `toast.banked*` already cover them (they count animals).

## 3. Deer

```ts
"hint.deer": "A deer. It's sturdy and tramples brush as it runs.", // ≤ 60 · first deer on screen
"toast.deerJoined": ["A deer joined you", "A deer falls in behind"], // ≤ 32
"toast.deerJoined.sr": "A deer joined you",             // ≤ 40
"hint.trample": "Deer flatten brush. Fire crawls slower where they've run.", // ≤ 60 · once, ~3 s after the first deer joins
"toast.deerScattered": ["A deer ran off", "A deer bounded away"], // ≤ 32
"toast.deerFull": "Two deer is the most",              // ≤ 32 · a 3rd deer is passed
```

## 4. Rock clearing

```ts
"refuge.stream.name": "Stream",                        // ≤ 12 · {name} in pills and insets
"refuge.rock.name": "Rocks",                           // ≤ 12
"refuge.meadow.name": "Burnt ground",                  // ≤ 12
"hud.nextRefuge.rock": "Rocks {n} m",                  // ≤ 12 · distance pill
"hud.nextRefuge.rock.sr": "Next rock clearing in {n} metres", // ≤ 40
"hint.rockAhead": "Rocks ahead. Nothing burns there, but nothing cools you.", // ≤ 60 · first rocks on screen
"hint.rockNoWater": "No water here, so no soaking. Arrive just ahead of the fire.", // ≤ 60 · first landing on rocks
"toast.rockFull": "Room for 4. The rest follow you",   // ≤ 32 · refugeFull
"toast.rockFull.sr": "The rocks hold 4. The rest follow you", // ≤ 40
"toast.shelteredRock": "{n} sheltering on the rocks",  // ≤ 32
"toast.shelteredRock_one": "1 sheltering on the rocks", // ≤ 32
"toast.closeCallRock": ["Close call +50", "The rocks held, just +50"], // ≤ 32 · banks with peak exposure > 0.18
"toast.closeCallRock.sr": "Close call on the rocks. 50 points", // ≤ 40
"toast.bankedRock": ["{n} safe. The rocks held.", "{n} safe. The fire passed."], // ≤ 32
"toast.bankedRock_one": "1 safe. The rocks held.",     // ≤ 32
"toast.failedRock": "Too hot. They ran off the rocks.", // ≤ 32
```

## 5. Burnt meadow (player text: "burnt ground")

```ts
"world.meadow": "Burnt ground",                        // ≤ 14 · one-time world label on the dashed outline
"announce.meadow": "Safe burnt ground. Brake to shelter.", // ≤ 40 · when it qualifies (the fox auto-runs: "still" is braking)
"hint.meadowShelter.kbd": "Your backburn made safe ground. Hold ← on it to shelter.", // ≤ 60 · first qualify
"hint.meadowShelter.touch": "Your backburn made safe ground. Hold Brake on it to shelter.", // ≤ 60
"toast.shelteredMeadow": "{n} sheltering on burnt ground", // ≤ 32
"toast.shelteredMeadow_one": "1 sheltering on burnt ground", // ≤ 32
"toast.bankedMeadow": "{n} safe. Saved by your backburn", // ≤ 32
"toast.bankedMeadow_one": "1 safe. Saved by your backburn", // ≤ 32
"toast.failedMeadow": "A patch caught. They ran off.", // ≤ 32 · wildfire ignites a column in the span
"toast.failedMeadow.sr": "An unburnt patch caught. They ran off.", // ≤ 40
```

- **Why not "Burnt ground. Safe for now":** "for now" plants doubt at the moment we want the player to commit, and the label has to be read in motion. The world label names the place (like `world.firebreak`); the hint and announcer carry the action.

## 6. Wind

```ts
"hud.windWarn.gust": "Gust coming",                     // ≤ 12 · wind row, warning phase (4 s)
"hud.windWarn.lull": "Wind dropping",                   // ≤ 14 · 13 chars; the warning state replaces "Wind {n}", which is up to 12
"hud.wind.gust": "Gust {n}",                           // ≤ 12 · wind row, active
"hud.wind.lull": "Calm {n}",                           // ≤ 12
"hud.wind.gust.sr": "Wind {n} metres per second, gusting", // ≤ 40
"hud.wind.lull.sr": "Wind {n} metres per second, calm", // ≤ 40
"announce.windWarn.gust": "Gust coming. The fire will run faster.", // ≤ 40
"announce.windWarn.lull": "Wind dropping. The fire will slow.", // ≤ 40
"announce.windShift.gust": "Gusting. The fire is running fast.", // ≤ 40
"announce.windShift.lull": "The wind dropped. The fire has slowed.", // ≤ 40
"announce.windSettled": "The wind is back to normal.",  // ≤ 40
"hint.wind": "Watch the leaves. A gust makes the fire run faster.", // ≤ 60 · first warning
```

- **Settled** is announcer-only: the row simply returns to `hud.wind` ("Wind {n}"). No wind toasts; the HUD, world and sound carry it (A12: keep the HUD calm).

## 7. Smoke

**No new strings.** The fog carries it (A11), and `hud.stamina.valuetextSmoke` already tells screen-reader users that smoke is slowing them.

## 8. HUD changes

```ts
"hud.following.sr": "{list} following",                // ≤ 40 · was "{n} rabbits following"; output unchanged for rabbit-only lines
"hud.saved.sr": "{n} animals saved",                   // ≤ 40 · was "{n} rabbits saved"
"hud.saved.sr_one": "1 animal saved",                  // ≤ 40
"hud.nextRefuge.sr": "Next stream in {n} metres",      // unchanged
"inset.sheltering": "{name} {n} · {count} sheltering", // was "Stream {n} · …"; {name} from refuge.<kind>.name
"inset.danger": "{name} {n} · fire closing in",        // same change
"inset.banked": "{name} {n} · {count} safe",           // same change
"inset.failed": "{name} {n} · they ran off",           // same change; "fled" → "ran off", matching toasts
```

- **Following row:** visible stays `hud.following` ("Following {n}", total in line) followed by `aria-hidden` glyphs (🐇×3 🦌×1). The `sr-only` span reads `hud.following.sr`, e.g. "3 rabbits and 1 deer following". An empty line passes `{list}` = `species.rabbit` with n = 0, so it still reads "0 rabbits following" and existing tests hold. Drop `hud.following.sr_one`; `species.rabbit_one` replaces it.
- The meadow gets no distance pill: it's player-made, within 40 m and labelled in the world.

## 9. Generalised strings (saved now counts animals, A4)

```ts
"toast.scatteredMany": "{n} animals ran off",          // ≤ 32 · was "{n} rabbits ran off"
"toast.fireStoppedSaved": "Animals saved. The fire stopped at your firebreak", // was "Rabbits saved…"
"toast.fireStoppedSaved.sr": "Animals saved. The fire stopped at your firebreak.",
"runOver.saved": "Animals saved",                      // ≤ 16 · was "Rabbits saved"
"runOver.savedBreakdown": "{list}",                    // ≤ 40 · under the Saved value, only when 2+ species
"runOver.heading.savedMany": "{n} safe. Well run",     // ≤ 32 · was "{n} rabbits safe. Well run"
"runOver.sub.savedNone": "The fox slipped away to rest. Next run, lead one to safety.", // ≤ 120
"runOver.sub.sheltering": "Some were still sheltering. They count once the fire has passed them.", // ≤ 120
"title.howTo.2": "Run past animals to gather them. Stop at a refuge to shelter them.", // ≤ 72 · was rabbits/stream (M1 original is 67)
"title.howTo.5": "Owlets ride on your back. Deer flatten brush as they run.", // ≤ 64 · new
"title.howTo.6": "Rocks and your own burnt ground shelter them too.", // ≤ 64 · new
"obj.save3InRun": "Save 3 animals in one run",          // ≤ 32 · was "rabbits"; same goal id, progress kept
"obj.save3InRun.desc": "Get 3 animals to safety in a single run. They count once the fire passes them.",
```

- **Run over stays short:** one Saved row with a one-line breakdown (`4 rabbits · 1 deer · 1 owlet`), shown only when there's more than one species. No "fetched by parents" stat: it's neutral, and a row of zeros would read like a score you missed.
- `runOver.lost` ("Ran off") and `runOver.protected` ("Saved by your backburn", which now includes meadow banks) are unchanged.
- **Kept as-is** (rabbits are the first and most common animal, and these fire before deer or owlets can appear): `hint.recruit`, `hint.refugeAhead`, `hint.shelter`, `hint.followersDanger`, `toast.followerJoined`, `toast.scattered`, `toast.failed` (streams only).

## 10. Rationale

- **Names are one word each, used everywhere.** "Owlet" is short, warm and exact; "deer" needs no plural. "Rocks" fits the 12-char pill next to "Stream". "Burnt ground" is what the player sees, not the code's "meadow".
- **Hints teach the decision, not the rule.** The owlet hint names the cue (calling), where it is (behind) and the key (←). The load hint arrives *after* pickup so the slowdown is explained the moment it's felt. The trample hint shows the payoff ("fire crawls slower"), so leading deer becomes a strategy.
- **The parent swoop is reassurance first.** Every variant ends with the owlet safe ("took it home", "safe with its parent"). A follow-up hint says so outright, once. No "missed" or "too late", so it never reads as failure.
- **Rocks say the trade-off in one breath.** "Nothing burns there, but nothing cools you" sets up timing. The landing hint answers the stream veteran's question ("why didn't I soak?") at the moment it comes up.
- **Wind warnings are 2 words**, readable in under a second, and say what changes (`Gust coming`, `Wind dropping`). "Lull" was cut: fewer players know it. The announcer adds the consequence for the fire, which sighted players read from the leaves.
- **Count language is "animals"** only where the count is mixed; "they" carries warmth elsewhere. Rabbit-only output is unchanged through `{list}`, so existing tests and muscle memory hold.
- **Every string is within its limit.** The only stretch is `title.howTo.2` (66), shorter than its M1 original (67).