# S0 copy: the Character Studio

[← S0](README.md) · Every on-screen string in S0's mockups and S1's Characters workspace, keyed. Slots and limits come from [pm-spec.md §5](pm-spec.md#5-content-spec) and [design-spec.md §11](design-spec.md#11-text-slots-and-maximum-lengths); behaviour from [decisions.md](decisions.md) (1–12). This doc owns the words. The mockups use them word for word (AC 106); S1 keeps them in `studio/`, **not** in `src/copy.ts` (the studio never ships), under the same `studio.*` keys.

**Conventions for engineering** (as [M1 copy](../../milestones/m1/copy.md)):
- `{placeholders}` are filled in: `{n}` an integer; `{animal}` Fox, Rabbit, Deer or Owlet; `{state}` a state name; `{label}` a value's label (≤ 54); `{value}` a formatted value with its unit ("12.0°"); `{saved}`, `{now}` the same for saved and live values; `{range}` a formatted range (§1.3); `{names}` animal names joined by ", "; `{query}` the search text, cut to 20 characters plus "…"; `{keys}` a shortcut in the user's platform notation (§1.4); `{time}`, `{length}` seconds to two decimals.
- `_one` keys are the singular form, used when `n === 1`. With no `_one` key the string has no count, or the count can't be 1.
- `.sr` keys are screen-reader text (`aria-label`, `aria-valuetext`, visually hidden text or a live-region message) where it differs from what's on screen. Without one, the visible text is what's read.
- **Max** is in characters, after filling placeholders with their longest realistic value. "—" means no limit beyond good sense. Every fixed string below is within its limit.
- Keys use the game's dotted style. Group prefixes: `studio.app`, `.switcher`, `.panel`, `.picker`, `.states`, `.toolbar`, `.light`, `.tier`, `.compare`, `.viewport`, `.timeline`, `.tuning`, `.section`, `.part`, `.row`, `.input`, `.color`, `.summary`, `.save`, `.conflict`, `.unreachable`, `.unknown`, `.partial`, `.discard`, `.undo`, `.redo`, `.toast`, `.keys`, `.live`, `.load`, `.example`, `.mock`.

---

## 1. Voice and rules

### 1.1 Voice

**Calm, exact, short.** The studio talks like a careful colleague at the next desk: it says what's true, in the fewest plain words, and never raises its voice. An artist should trust it with their work within a minute of opening it.

1. **Say what is live, what is saved, and that nothing is lost.** Every save, undo and error message answers those three before anything else. "Saved" always means "in the game's files on this computer", never "shared" or "committed".
2. **Artist words up front, engineer words on request.** Primary text never says key, config, registry, prefix, module, literal, provisional, tunable, commit, git, HMR, working tree, server process or file path. Those appear only in secondary detail the spec marks as such: the key under a label in Details, "Arrange by: Config name", "Show the code change", and "For the owner" hints.
   - Do: "Ranges marked ≈ are first guesses, not yet checked by eye."
   - Don't: "Provisional ranges (M9.97 decision 4)."
3. **No blame, no drama.** Errors say what happened, what wasn't lost, and what to do, in that order, in at most two short sentences, with one main action (AC 108). "Couldn't", not "failed to"; never "you broke", "invalid", "illegal", "error:".
   - Do: "Nothing was saved, and all 3 changes are still here."
   - Don't: "Error: save failed (ECONNREFUSED)."
4. **Sentence case everywhere**, including buttons, headings and tabs. No all caps, no title case. No exclamation marks. No "please", no "oops", no "successfully".
5. **Buttons say what happens.** "Save 3 changes", "Keep editing", "Use the file's", "Show all values". Never "OK", "Submit", "Yes", "Continue". A destructive button names its count: "Discard 3 changes".
6. **Second person where it helps,** present tense. "Your value", "Keep mine". The studio never says "I" or "we".
7. **British spelling, like the game:** colour, grey, metres. The code says `color`; the screen says colour.
8. **Apostrophes and quotes.** Straight apostrophes (`'`), as `src/copy.ts` does. Text the user typed is quoted with curly double quotes: “ear”. The ellipsis is one character (…), used only for "in progress" (Saving…, Loading…) and for a button that opens a dialog before acting (Save…).

### 1.2 Numbers

- Numbers are digits, always: "3 changes", "1 value", never "three".
- Counts over 999 use a comma: "3,455 values".
- Decimal places follow the value's step (design-spec §5.4.1): a 0.001 step shows "0.140", a 0.1 step "12.0". Times on the timeline always show two decimals: "0.42 s".
- **Minus sign** on screen is the true minus "−" (U+2212), so it lines up in tabular figures. Fields accept the hyphen "-" when typing and show "−" after commit.
- **Decimal point** is a dot. A typed comma is caught by its own error (`studio.input.error.comma`).
- **Hex colours** show as uppercase `#RRGGBB`: "#A0522D".
- **Ranges** use an en dash with the unit once at the end: "0–30°", "0.15–0.60 s". If either end is negative, use "to" so two dashes never touch: "−0.28 to −0.07", "−84° to −21°" (degrees repeat their sign each side; other units stay at the end: "−1.5 to −0.4 m").
- **Saved → now** uses a right arrow with spaces: "8.0° → 12.0°".
- **≈** means one thing only: "this value's range is a first guess". It is never used for "about" anywhere else in the studio.

### 1.3 Units

Shown units are an artist's units (AC 41). A label never contains a unit (AC 107).

| Stored as | Shown as | Space? | Example | Spoken (`aria-valuetext`) |
| --- | --- | --- | --- | --- |
| degrees (`°`) | ° | no | 12.0° | 12.0 degrees |
| radians (`rad`) | ° (converted, to 0.1°) | no | 17.2° | 17.2 degrees |
| seconds (`s`) | s | yes | 0.35 s | 0.35 seconds |
| metres (`m`) | m | yes | 1.2 m | 1.2 metres |
| hertz (`Hz`) | Hz | yes | 2.4 Hz | 2.4 times a second |
| multiplier (`×`) | × | no | 1.5× | 1.5 times |
| fraction of a cycle (0–1) | % of the cycle | no | 45% | 45 percent of the cycle |
| fraction mix (0–1) | % | no | 40% | 40 percent |
| the animal's model units | none | — | 0.32 | 0.32 |
| whole number (`int`) | none | — | 3 | 3 |
| colour | hex | — | #A0522D | colour A0522D, plus the swatch's name if known |

"Hz" is spoken as "times a second" because "hertz" means nothing to most artists. The design's unit column is 24 px; "% of the cycle" is shown as "%" in the row and spelled out in the help line and `aria-valuetext`.

### 1.4 Keyboard shortcut notation

The studio shows one platform's notation, never both, detected from the browser.

| | macOS | Windows and Linux |
| --- | --- | --- |
| Modifier order | ⌃ ⌥ ⇧ ⌘, then the key, no separators: ⇧⌘Z | Ctrl+Alt+Shift+key, joined with "+": Ctrl+Shift+Z |
| Command | ⌘ | Ctrl |
| Option / Alt | ⌥ | Alt |
| Shift | ⇧ | Shift |
| Letters | Uppercase: ⌘S | Uppercase: Ctrl+S |
| Named keys | Space, Esc, Return, Home, End, F6, ← → ↑ ↓ | Space, Esc, Enter, Home, End, F6, ← → ↑ ↓ |
| Single keys | Shown as typed: , . [ ] / ? L C 0 + − | Same |
| Redo | ⇧⌘Z | Ctrl+Shift+Z or Ctrl+Y |

In tooltips the shortcut goes in brackets at the end: "Save… (⌘S)". In the shortcuts sheet each key is a `<kbd>`. `aria-keyshortcuts` uses the W3C names (`Meta+S Control+S`), not these symbols.

### 1.5 Words we use (and don't)

| Say | Not | Why |
| --- | --- | --- |
| value | key, tunable, parameter, field | What the artist changes. "Key" is shown only in Details |
| saved | on disk, persisted, written | The one word for "in the game's files" |
| unsaved change | dirty, pending, modified | Plain and countable |
| the game's files | config, source, repo | True and enough |
| usual range | provisional range, bounds | What the slider covers |
| first guess | provisional | What provisional means here |
| read-only | not tunable, locked | Common in every tool; paired with a lock icon |
| state | animation, clip, mode | The game's own word (Run, Jump…) |
| light, quality | lighting preset, tier | Short, and match the toolbar |
| discard | revert, rollback | Common in tools; always undoable |
| reset to saved | revert, restore default | "Default" would be wrong: it's the saved value |
| studio's server | backend, API, dev server, process | Enough for an artist; the owner hint names the command |

---

## 2. Strings

### 2.1 Shell and top bar

| Key | Text | Max | Where | Notes |
| --- | --- | --- | --- | --- |
| `studio.app.name` | Ember Run Studio | 20 | Top bar, left | Plain text, not a heading. Also the page `<title>` suffix |
| `studio.app.title` | {workspace} · Ember Run Studio | — | Browser tab title | "Characters · Ember Run Studio". With unsaved changes: `studio.app.title.unsaved` |
| `studio.app.title.unsaved` | ● {workspace} · Ember Run Studio | — | Browser tab title | The dot tells a user in another tab that work is unsaved |
| `studio.app.skip` | Skip to the 3D view | 30 | Skip link, first Tab stop | |
| `studio.app.h1.sr` | Characters | — | Visually hidden `h1` | The workspace name |
| `studio.app.banner.sr` | Studio | — | `aria-label` on the top bar if a name is needed | |
| `studio.savestate.allSaved` | All saved | 22 | Save state button | Check icon. Not announced |
| `studio.savestate.unsaved` | {n} unsaved changes | 22 | Save state button | `_one`: "1 unsaved change". Up to "999 unsaved changes" (19) |
| `studio.savestate.unsaved_one` | 1 unsaved change | 22 | | |
| `studio.savestate.saving` | Saving… | 22 | Save state button | Button disabled |
| `studio.savestate.saved` | Saved | 22 | Save state button | For 4 s, then All saved |
| `studio.savestate.failed` | Save failed | 22 | Save state button | Alert icon. Opens the summary, which keeps the failed values. The one place "failed" is allowed: it's a status, not a sentence |
| `studio.savestate.hint` | Open the list of unsaved changes | 60 | Tooltip and `aria-describedby` on the save state button | |
| `studio.savestate.hint.empty` | Nothing unsaved. Open to check | 60 | Tooltip when All saved | |
| `studio.history.group.sr` | Undo and redo | — | `aria-label` on the group | |
| `studio.save.button` | Save… | 12 | Top bar, primary button | Opens the preview; never writes directly |
| `studio.save.button.tip` | Check and save your changes ({keys}) | 60 | Tooltip | "(⌘S)" / "(Ctrl+S)" |
| `studio.save.button.tip.none` | Nothing to save yet | 40 | Tooltip, `aria-disabled` | |
| `studio.save.button.tip.busy` | Wait for the save to finish | 40 | Tooltip while saving | Also on Undo and Redo while saving |
| `studio.keys.open` | Keyboard shortcuts | 60 | `aria-label` on the keyboard icon button | |
| `studio.keys.open.tip` | Keyboard shortcuts (?) | 60 | Tooltip | |
| `studio.narrow.note` | The studio is designed for windows 1280 × 720 or larger. Panels may feel tight here. | 100 | Note bar under the switcher, below 1280 px wide | 86 |
| `studio.narrow.close` | Dismiss note | — | `aria-label` on the note's close button | |

### 2.2 Workspace switcher

| Key | Text | Max | Where | Notes |
| --- | --- | --- | --- | --- |
| `studio.switcher.label.sr` | Workspaces | — | `aria-label` on the `nav` | |
| `studio.ws.characters` | Characters | 16 | Tab | S1 |
| `studio.ws.cameras` | Cameras | 16 | Tab (example in S0) | S2 |
| `studio.ws.captures` | Captures | 16 | Pattern table | S3 |
| `studio.ws.assets` | Assets | 16 | Pattern table | S4 |
| `studio.ws.fireGround` | Fire and ground | 16 | Pattern table | S5 (15) |
| `studio.switcher.badge.sr` | , {n} unsaved changes | — | Appended to the tab's accessible name | `_one`: ", 1 unsaved change" |
| `studio.switcher.example` | Example | 10 | Tag on the dashed Cameras tab in the mockups | |
| `studio.switcher.example.tip` | An example of a later workspace. Not built in S1. | 60 | Tooltip on the example tab | |

### 2.3 Panels (collapse, resize, strips)

| Key | Text | Max | Where | Notes |
| --- | --- | --- | --- | --- |
| `studio.panel.left` | Animals and states | — | Left panel region name; collapsed strip text (vertical) | |
| `studio.panel.right` | Tuning | — | Right panel region name; collapsed strip text | |
| `studio.panel.left.hide` | Hide animals and states | — | Collapse button `aria-label` and tooltip | Tooltip adds " ({keys})" for ⌘\ |
| `studio.panel.left.show` | Show animals and states | — | Strip's expand button | |
| `studio.panel.right.hide` | Hide tuning | — | Collapse button | |
| `studio.panel.right.show` | Show tuning | — | Strip's expand button | |
| `studio.panel.strip.badge.sr` | {n} unsaved changes | — | Right strip's badge | `_one` |
| `studio.panel.resize.left.sr` | Resize animals and states | — | `aria-label` on the left separator | |
| `studio.panel.resize.right.sr` | Resize tuning | — | `aria-label` on the right separator | |
| `studio.panel.resize.valuetext.sr` | {n} pixels wide | — | `aria-valuetext` on a separator | |
| `studio.panel.resize.tip` | Drag to resize. Double-click to reset. | 60 | Tooltip on a separator | |

### 2.4 Picker and state list

| Key | Text | Max | Where | Notes |
| --- | --- | --- | --- | --- |
| `studio.picker.title` | Animals | 14 | Picker slot heading (`h2`) | Count beside it: "4" |
| `studio.animal.fox` | Fox | — | Picker item, everywhere | Fixed |
| `studio.animal.rabbit` | Rabbit | — | | Fixed |
| `studio.animal.deer` | Deer | — | | Fixed |
| `studio.animal.owlet` | Owlet | — | | Fixed |
| `studio.picker.item.sr` | {animal}, {n} unsaved changes | — | Picker item accessible name when it has changes | `_one`: "{animal}, 1 unsaved change" |
| `studio.states.title` | States | 14 | List slot heading | Count beside it |
| `studio.state.run` | Run | — | State item, everywhere | Fixed |
| `studio.state.jump` | Jump | — | | Fixed |
| `studio.state.wade` | Wade | — | | Fixed |
| `studio.state.huddle` | Huddle | — | | Fixed |
| `studio.state.fear` | Fear | — | | Fixed |
| `studio.state.climbOut` | Climb out | — | | Fixed |
| `studio.state.cheer` | Cheer | — | | Fixed |
| `studio.state.shakeDry` | Shake dry | — | | Fixed; appears once M9.99 adds it |
| `studio.state.mark.loop` | Loops | 10 | Right of a state item, with ↻ | |
| `studio.state.mark.once` | Plays once | 10 | Right of a state item, with →\| | |
| `studio.state.item.sr` | {state}, {kind} | — | State item accessible name | "Jump, plays once" (lowercase kind) |
| `studio.states.empty` | Pick an animal to see its states | 40 | List slot, first visit | |

### 2.5 Viewport toolbar: light, quality, compare

| Key | Text | Max | Where | Notes |
| --- | --- | --- | --- | --- |
| `studio.toolbar.label.sr` | View controls | — | `aria-label` on the toolbar | |
| `studio.light.label` | Light | 14 | Preset group label | Hidden visually at narrow widths, still the group's name |
| `studio.light.calm` | Calm | — | Option | Fixed. Default |
| `studio.light.fireLit` | Fire-lit | — | Option | Fixed |
| `studio.light.rain` | Rain | — | Option | Fixed |
| `studio.light.night` | Night | — | Option | Fixed |
| `studio.tier.label` | Quality | 14 | Preset group label | |
| `studio.tier.high` | High | — | Option | Fixed. Default |
| `studio.tier.medium` | Medium | — | Option | Fixed |
| `studio.tier.low` | Low | — | Option | Fixed |
| `studio.tier.high.tip` | What fast devices draw | 40 | Tooltip | |
| `studio.tier.medium.tip` | What most devices draw | 40 | Tooltip | |
| `studio.tier.low.tip` | What slower phones draw | 40 | Tooltip | |
| `studio.presets.disabled.tip` | Pick an animal first | 40 | Tooltip on disabled presets, first visit | |
| `studio.presets.note.sr` | Changes the view only, not the animal | — | `aria-describedby` on both groups | So nobody thinks Fire-lit is an edit |
| `studio.compare.button` | Compare | 12 | Toggle | |
| `studio.compare.tip` | Show saved and now side by side (C) | 60 | Tooltip | |
| `studio.compare.pane.saved` | Saved | 8 | Left pane chip | |
| `studio.compare.pane.now` | Now | 8 | Right pane chip | |
| `studio.compare.pane.saved.sr` | Saved: as in the game's files | — | Pane accessible name prefix | |
| `studio.compare.pane.now.sr` | Now: with your unsaved changes | — | Pane accessible name prefix | |
| `studio.compare.match` | No changes to this animal: both views match | 60 | Chip, top centre, compare on, no changes | 43 |
| `studio.compare.roomHint` | More room: hide the side panels ({keys}) | 50 | One-time toolbar hint at 1280 with compare on | "(⌘\)" / "(Ctrl+\)": 42 |
| `studio.compare.roomHint.action` | Hide panels | 20 | Button in the hint | Collapses both; the studio never does it by itself |
| `studio.compare.roomHint.dismiss` | Dismiss hint | — | `aria-label` | |
| `studio.view.reset.tip` | Reset view (0) | 60 | Reset view button tooltip | `aria-label`: "Reset view" |

### 2.6 Viewport

| Key | Text | Max | Where | Notes |
| --- | --- | --- | --- | --- |
| `studio.viewport.role.sr` | 3D view | 12 | `aria-roledescription` | |
| `studio.viewport.name.sr` | {animal}, {state}, {light} light, {tier} quality | — | Viewport `aria-label` | "Rabbit, Jump, Fire-lit light, Low quality". Not updated on time (design §9.9) |
| `studio.viewport.name.compare.sr` | {animal}, {state}, {light} light, {tier} quality, comparing saved and now | — | Same, compare on | |
| `studio.viewport.keys` | ←→↑↓ orbit · + − zoom · 0 reset view | 50 | Key hint chip, viewport focused | 36 |
| `studio.viewport.keys.sr` | Arrow keys turn the view, plus and minus zoom, 0 resets | — | `aria-describedby` on the viewport | |
| `studio.viewport.empty.title` | Pick an animal to start | 40 | Viewport empty state, first visit (20 px title) | |
| `studio.viewport.empty.body` | Choose one on the left to watch it move, then tune how it looks. | 120 | | |
| `studio.viewport.empty.action` | Choose an animal | 20 | Button; focuses the picker | |
| `studio.viewport.loading` | Loading {animal}… | 40 | Centre of the pane while the animal builds | |
| `studio.viewport.reducedMotion` | Paused because your system reduces motion. Press Space to play. | 80 | Chip after each visit, animal or state change | 63 |
| `studio.viewport.placeholder` | Placeholder: the live 3D view arrives in S1 | — | Bottom-centre chip on every placeholder pane (mockups only) | Decision 2's text with one word changed: "live" says what S1 adds (motion, real render), not just "real". Owner can keep the original (open question 5) |
| `studio.viewport.placeholder.lines` | {animal} · {state}<br>t {time} s<br>{light} · {tier}<br>camera: orbit {deg}° zoom {zoom} | — | Placeholder's top-left block, mono (mockups only) | Four lines, as design §5.6 |
| `studio.viewport.error.title` | Couldn't show the {animal} | 40 | Viewport `st-error` | "Couldn't show the rabbit" (name lowercase mid-sentence) |
| `studio.viewport.error.body` | The 3D view didn't load. Your changes are safe. Try again, or pick another animal. | 160 | | 83 |
| `studio.viewport.error.action` | Try again | 20 | | |

### 2.7 Timeline

| Key | Text | Max | Where | Notes |
| --- | --- | --- | --- | --- |
| `studio.timeline.label.sr` | Timeline | 30 | Section name | |
| `studio.timeline.play` | Play | 30 | `aria-label`, tooltip "Play (Space)" | Icon only on screen |
| `studio.timeline.pause` | Pause | 30 | `aria-label`, tooltip "Pause (Space)" | Swaps with Play |
| `studio.timeline.back` | Back one frame | 30 | `aria-label`; tooltip adds " (,)" | |
| `studio.timeline.forward` | Forward one frame | 30 | `aria-label`; tooltip adds " (.)" | |
| `studio.timeline.scrubber.sr` | Time in {state} | 30 | Scrubber `aria-label` | "Time in Climb out" |
| `studio.timeline.scrubber.valuetext.sr` | {time} seconds of {length} | — | Scrubber `aria-valuetext` | "0.42 seconds of 0.80" |
| `studio.timeline.readout` | {time} s / {length} s | — | Time readout, mono | "0.42 s / 0.80 s" |
| `studio.timeline.kind.loop` | {state} · loops | 30 | Kind line | |
| `studio.timeline.kind.once` | {state} · plays once | 30 | Kind line | "Climb out · plays once" (22) |
| `studio.timeline.speed` | Speed | 30 | Label before the speed group | Tooltip on the group: "Speed ([ and ])" |
| `studio.timeline.speed.1` | 1× | — | Option | `.sr`: "Full speed" |
| `studio.timeline.speed.half` | ½× | — | Option | `.sr`: "Half speed" |
| `studio.timeline.speed.quarter` | ¼× | — | Option | `.sr`: "Quarter speed" |
| `studio.timeline.speed.tenth` | ⅒× | — | Option | `.sr`: "One tenth speed" |
| `studio.timeline.loop` | Loop | 30 | Toggle | Tooltip: "Loop (L)". Pressed state is `aria-pressed`, no "on/off" text |
| `studio.timeline.empty` | Pick an animal to play its moves | 60 | Timeline empty line, first visit | |

### 2.8 Tuning panel: header, search, filters, notes

| Key | Text | Max | Where | Notes |
| --- | --- | --- | --- | --- |
| `studio.tuning.title` | Tuning | 14 | Panel heading (`h2`) | Followed by " · {animal}" |
| `studio.tuning.count` | {n} values | — | Header, right | `_one`: "1 value". "245 values" |
| `studio.tuning.search.label.sr` | Search values | — | Visually hidden label | |
| `studio.tuning.search.placeholder` | Search, like ear or tail | 30 | Placeholder | Teaches what to type without saying "by name" (it also matches keys) |
| `studio.tuning.search.clear` | Clear search | — | `aria-label` on × | Tooltip adds " (Esc)" |
| `studio.tuning.search.count` | {shown} of {total} | — | Under the field, right | "4 of 48" |
| `studio.tuning.changedOnly` | Changed only | — | Checkbox label | |
| `studio.tuning.arrange.label` | Arrange by | — | Label for the select | |
| `studio.tuning.arrange.part` | Body part | 14 | Option (default) | |
| `studio.tuning.arrange.config` | Config name | 14 | Option | Secondary detail: the one place "config" is allowed in a control |
| `studio.tuning.provisional.note` | Ranges marked ≈ are first guesses, not yet checked by eye. | 140 | Note at the panel top, with ≈ | 58. Not dismissible |
| `studio.tuning.provisional.about` | About | — | Disclosure button after the note | `aria-label`: "About first-guess ranges" |
| `studio.tuning.provisional.more` | Sliders cover the usual range. You can type a value outside it: it's applied and flagged, never refused. | 140 | The disclosure's extra line | 104 |
| `studio.tuning.footer` | This tunes how animals look and move. Gameplay, sound, cameras and fire aren't here. | 100 | Panel footer | 84 |
| `studio.tuning.otherNote` | These values aren't sorted into body parts yet. | 120 | Note in Other when all values sit there | |
| `studio.tuning.loading` | Loading values… | 40 | Panel loading line | |
| `studio.tuning.empty.title` | Pick an animal to tune it | 40 | Panel empty state, first visit | |
| `studio.tuning.empty.body` | Its values show here, sorted by body part. | 120 | | |
| `studio.tuning.changedNone.title` | No changes for this animal yet | 40 | Changed only, with none | |
| `studio.tuning.changedNone.body` | Values you change show up here until you save. | 120 | | |
| `studio.tuning.changedNone.action` | Show all values | 20 | Turns the filter off | |
| `studio.tuning.searchNone.title` | No values match “{query}” | 40 | No results | `{query}` cut to 20 + "…" (≤ 40 total) |
| `studio.tuning.searchNone.body` | Try a body part or a colour, like ear, tail or coat. | 120 | | |
| `studio.tuning.searchNone.action` | Clear search | 20 | | |
| `studio.tuning.searchNone.others` | Other animals with matches: | — | Line before the links | Shown only when some match |
| `studio.tuning.searchNone.otherLink` | {animal} has {n} | — | Link; switches the picker, keeps the search | `_one`: "{animal} has 1" |
| `studio.tuning.error.title` | Couldn't load these values | 40 | Panel `st-error` | |
| `studio.tuning.error.body` | Nothing was changed. Try again; if it keeps happening, restart the studio. | 160 | | 74 |
| `studio.tuning.error.action` | Try again | 20 | | |

### 2.9 Sections and body parts

| Key | Text | Max | Where | Notes |
| --- | --- | --- | --- | --- |
| `studio.section.pose` | Pose | 12 | Section heading | Shape, proportions, rest pose |
| `studio.section.movement` | Movement | 12 | | Gait, hop, jump, sway, per-state motion |
| `studio.section.colour` | Colour | 12 | | Coat and feature colours |
| `studio.section.effects` | Effects | 12 | | Outline, glow, trail, splashes |
| `studio.section.other` | Other | 12 | | Values not sorted yet; never hidden |
| `studio.section.count` | {n} | — | After the name | |
| `studio.section.matches` | {n} matches | — | Replaces the count while searching | `_one`: "1 match" |
| `studio.section.header.sr` | {section}, {n} values, {c} unsaved | — | Section button accessible name | Omit ", {c} unsaved" when 0. `_one` forms for both counts |
| `studio.part.*` | See §4 | 14 | Body-part headings | |
| `studio.part.wholeAnimal` | Whole animal | 14 | Part heading for values with no part | |

### 2.10 Value row

| Key | Text | Max | Where | Notes |
| --- | --- | --- | --- | --- |
| `studio.row.unsaved.sr` | Unsaved | — | Visually hidden beside the dot | |
| `studio.row.saved` | Saved {saved} | 30 | Meta line, changed rows | "Saved 8.0°". Colour rows: "Saved" + swatch + hex |
| `studio.row.saved.sr` | Unsaved; saved {saved.sr} | 120 | In the slider's description | "Unsaved; saved 8.0 degrees" |
| `studio.row.reset` | Reset to saved ({saved}) | 60 | Reset ↺ tooltip | `aria-label`: `studio.row.reset.sr` |
| `studio.row.reset.sr` | Reset {label} to saved, {saved.sr} | — | | |
| `studio.row.details` | Details | — | ⓘ tooltip | `aria-label`: "Details for {label}" |
| `studio.row.provisional.tip` | Usual range {range}, a first guess | 60 | ≈ tooltip | "Usual range 0–30°, a first guess" |
| `studio.row.provisional.sr` | Range is a first guess | 120 | Visually hidden after ≈; in the slider description | |
| `studio.row.outOfRange` | Outside the usual range ({range}) | 30 + range | Meta line with ⚠, field border | Also in summary and preview |
| `studio.row.outOfRange.sr` | Outside the usual range, {range.sr} | 120 | Slider description | "Outside the usual range, 0 to 30 degrees" |
| `studio.row.outOfRange.saved` | Saved outside the usual range ({range}) | 30 + range | Meta line when the saved value is already out of range on load | Not a change; no unsaved dot |
| `studio.row.readOnly` | Read-only | 30 | Lock + text, read-only rows | |
| `studio.row.readOnly.sr` | Read-only. {note} | 120 | Row description | |
| `studio.row.readOnly.noNote` | Set by the game; can't be changed here. | 120 | Shown when a read-only value has no note | |
| `studio.row.shared` | Also changes: {names} | 30 + names | Shared line with link icon | "Also changes: Deer, Owlet" |
| `studio.row.shared.sr` | Shared. Changing it also changes {names}. | 120 | Slider description | |
| `studio.row.noRange` | No usual range set | 30 | Meta line, number with no range | |
| `studio.row.fixed` | Fixed at {value} | 30 | Meta line, min equals max | |
| `studio.row.field.sr` | {label} value | — | Number field accessible name | |
| `studio.row.details.key` | Key | — | Label before the key in Details | Secondary detail: allowed |
| `studio.row.details.copy` | Copy | — | Copy button | `aria-label`: "Copy key {key}" |
| `studio.row.details.copied` | Copied | — | Button text for 2 s | |
| `studio.row.details.copyFailed` | Couldn't copy | — | Button text for 2 s if the clipboard refuses | Key stays selectable |
| `studio.row.details.range` | Usual range {range} | — | Details, rows with a range | Adds ", a first guess" when provisional |
| `studio.row.valuetext.sr` | {value.sr} | — | Slider `aria-valuetext` | "12.0 degrees", "0.35 seconds", "1.2 metres" (§1.3) |
| `studio.row.slider.sr` | {label} | — | Slider `aria-label` | The full label, never cut |

### 2.11 Typed entry and colour

| Key | Text | Max | Where | Notes |
| --- | --- | --- | --- | --- |
| `studio.input.error.number` | Enter a number, like 0.35 or −12 | 60 | Inline under the field | Live value unchanged |
| `studio.input.error.comma` | Use a dot for decimals, like 0.35 | 60 | Inline, when the text has a decimal comma | |
| `studio.input.error.int` | Enter a whole number, like 3 | 60 | Inline, whole-number rows | |
| `studio.input.error.hex` | Enter a colour code, like #A0522D | 60 | Inline, colour rows | Accepts `#RRGGBB`, `RRGGBB`, `#RGB` |
| `studio.input.error.empty` | Enter a value, or press Esc to keep {value} | 60 | Inline, empty field | "…to keep 8.0°" |
| `studio.input.error.save` | Fix this value first, then save | 60 | Inline, replaces the error when ⌘S is pressed with an invalid field | |
| `studio.color.swatch.sr` | {label}, colour {hex}. Open colour picker | — | Swatch button | |
| `studio.color.popover.title` | Colour: {label} | — | Popover's accessible name | |
| `studio.color.saved` | Saved | 8 | Left swatch label | Click to go back to it |
| `studio.color.saved.sr` | Use saved colour {hex} | — | | |
| `studio.color.now` | Now | 8 | Right swatch label | |
| `studio.color.pick` | Pick a colour | — | Native colour input's label | |
| `studio.color.hex.sr` | {label}, colour code | — | Hex field's accessible name | |

### 2.12 Unsaved summary

| Key | Text | Max | Where | Notes |
| --- | --- | --- | --- | --- |
| `studio.summary.title` | Unsaved changes | 40 | Popover title | Total beside it |
| `studio.summary.shared` | Shared | — | Group heading for shared values | |
| `studio.summary.change` | {saved} → {now} | — | Item, mono | |
| `studio.summary.change.sr` | from {saved.sr} to {now.sr} | — | | |
| `studio.summary.show` | Show | — | Item action | `aria-label`: "Show {label}, {animal}" |
| `studio.summary.reset` | Reset | — | ↺ tooltip | `aria-label`: `studio.row.reset.sr` |
| `studio.summary.discardAll` | Discard all | — | Footer, danger text button | |
| `studio.summary.save` | Save… | — | Footer, primary | |
| `studio.summary.empty.title` | Everything is saved | 40 | Empty state | |
| `studio.summary.empty.body` | Changes you make show up here until you save them. | 120 | | |
| `studio.summary.failed.note` | These weren't saved. Try again from Save… | — | Note at the top after a failed save | |

### 2.13 Discard all

| Key | Text | Max | Where | Notes |
| --- | --- | --- | --- | --- |
| `studio.discard.title` | Discard {n} changes? | 40 | Confirm dialog title | `_one`: "Discard 1 change?" |
| `studio.discard.body` | Every value goes back to what's saved. You can bring them back with Undo. | 120 | | 72 |
| `studio.discard.keep` | Keep changes | 20 | Secondary, focused first | |
| `studio.discard.confirm` | Discard {n} changes | 20 | Danger button | `_one`: "Discard 1 change". "Discard 999 changes" is 19 |
| `studio.toast.discarded` | Discarded {n} changes | 90 | Toast, with Undo | `_one` |
| `studio.toast.undo` | Undo | 20 | Toast action | |

### 2.14 Save preview, saving, success

| Key | Text | Max | Where | Notes |
| --- | --- | --- | --- | --- |
| `studio.save.title` | Save {n} changes | 40 | Dialog title | `_one`: "Save 1 change" |
| `studio.save.intro` | This writes the new values into the game's files on this computer. It doesn't share or publish anything. | 160 | Under the title | 104. "Commit" is kept for the owner line in the disclosure |
| `studio.save.table.caption.sr` | Changes to save | — | Visually hidden `<caption>` | |
| `studio.save.col.animal` | Animal | 20 | Column | "Shared" for shared values |
| `studio.save.col.value` | Value | 20 | Column | |
| `studio.save.col.change` | Saved → new | 20 | Column | |
| `studio.save.code` | Show the code change | 30 | `<details>` summary | Secondary detail |
| `studio.save.code.owner` | For the owner: these become uncommitted changes in git, ready to review. | — | First line inside the disclosure | Engineer words allowed here |
| `studio.save.keepEditing` | Keep editing | 24 | Secondary; closes, writes nothing | |
| `studio.save.confirm` | Save {n} changes | 24 | Primary, focused first | `_one`: "Save 1 change" |
| `studio.save.saving` | Saving… | 24 | Primary button while saving | All actions disabled; Esc ignored |
| `studio.save.success` | Saved {n} changes to the game's files. They stay on this computer until reviewed. | 90 | Toast | `_one`: "Saved 1 change to…". 82 |
| `studio.save.nothing` | Nothing to save | 90 | Toast on ⌘S with no changes | Also announced |

### 2.15 Save failures

Every failure view keeps the dialog open and follows AC 108: what happened (title), what wasn't lost, what to do.

**File changed on disk since load (conflict)**

| Key | Text | Max | Where | Notes |
| --- | --- | --- | --- | --- |
| `studio.conflict.title` | Some values changed in the game's files | 40 | Dialog title | 39 |
| `studio.conflict.intro` | {n} of these values changed in the game's files after the studio loaded them. Nothing was saved. For each one, choose which value to keep, then save again. | 200 | | `_one`: "1 of these values changed…". 158 |
| `studio.conflict.col.value` | Value | 20 | Column | |
| `studio.conflict.col.loaded` | When you started | 20 | Column: value the studio loaded | 16 |
| `studio.conflict.col.disk` | In the file now | 20 | Column | 15 |
| `studio.conflict.col.yours` | Yours | 20 | Column: your live value | |
| `studio.conflict.col.choice` | Keep | 20 | Column heading over the two choices | |
| `studio.conflict.keepMine` | Keep mine | 24 | Per-row choice | |
| `studio.conflict.useFile` | Use the file's | 24 | Per-row choice | |
| `studio.conflict.choice.sr` | Which value to keep for {label} | — | Radio group name | |
| `studio.conflict.keepMineAll` | Keep mine for all | 24 | Above the table | |
| `studio.conflict.useFileAll` | Use the file's for all | 24 | Above the table | 22 |
| `studio.conflict.others` | {n} other changes aren't affected | — | Collapsed list below | `_one`: "1 other change isn't affected" |
| `studio.conflict.back` | Back to preview | 24 | Primary | Disabled until every row has a choice |
| `studio.conflict.back.waiting` | Choose for {n} more values | 40 | Tooltip and description of the disabled Back | `_one`: "Choose for 1 more value" |
| `studio.conflict.keepEditing` | Keep editing | 24 | Secondary | Closes; changes kept; nothing written |
| `studio.conflict.useFile.note` | Using the file's value makes it your saved value too. | — | Help under the table | So nobody is surprised the row's dot may clear |

**Studio server unreachable**

| Key | Text | Max | Where | Notes |
| --- | --- | --- | --- | --- |
| `studio.unreachable.title` | Couldn't reach the studio's server | 40 | Dialog title | 34 |
| `studio.unreachable.body` | Nothing was saved, and all {n} changes are still here. Try again in a moment, or ask whoever started the studio to restart it. | 160 | | `_one`: "…and your 1 change is still here." 126 |
| `studio.unreachable.owner` | For the owner | — | `<details>` summary | |
| `studio.unreachable.owner.hint` | `npm run studio` may have stopped. Start it again in the terminal, then press Try again. | 100 | Inside the disclosure | 86 |
| `studio.unreachable.retry` | Try again | 24 | Primary | |
| `studio.unreachable.keepEditing` | Keep editing | 24 | Secondary | |

**Unknown value (no longer in the game)**

| Key | Text | Max | Where | Notes |
| --- | --- | --- | --- | --- |
| `studio.unknown.title` | Some values are no longer in the game | 40 | Dialog title | 37 |
| `studio.unknown.body` | The game renamed or removed {n} values since the studio loaded. Nothing was saved. You can save your other changes without them. | 160 | | `_one`: "…renamed or removed 1 value…". 128 |
| `studio.unknown.list.sr` | Values no longer in the game | — | List name | Each item: label, then key in mono (secondary) |
| `studio.unknown.confirm` | Save without these | 24 | Primary; drops these changes, saves the rest | Undo can't bring back a value the game no longer has; the body says they can't be saved |
| `studio.unknown.keepEditing` | Keep editing | 24 | Secondary | |

**Partial failure**

| Key | Text | Max | Where | Notes |
| --- | --- | --- | --- | --- |
| `studio.partial.title` | Some values weren't saved | 40 | Dialog title | |
| `studio.partial.body` | {saved} changes were saved. {failed} couldn't be written and are still unsaved here. Try again; if it keeps happening, ask the owner. | 160 | | `_one` forms for each count. 132 |
| `studio.partial.saved` | Saved | — | List heading with check | |
| `studio.partial.notSaved` | Not saved | — | List heading with alert | |
| `studio.partial.owner` | For the owner | — | `<details>` summary | |
| `studio.partial.owner.hint` | A game file couldn't be written. Check it isn't read-only or open elsewhere, then Try again. | 100 | | 92 |
| `studio.partial.retry` | Try again | 24 | Primary; retries only the not-saved values | |
| `studio.partial.keepEditing` | Keep editing | 24 | Secondary | |

### 2.16 Undo and redo

| Key | Text | Max | Where | Notes |
| --- | --- | --- | --- | --- |
| `studio.undo.label` | Undo: {animal}, {label} | 80 | Undo `aria-label` and tooltip; tooltip adds " ({keys})" | "Undo: Rabbit, Near ear angle at rest (⌘Z)". Longest: 6 + 6 + 2 + 54 + 8 = 76 |
| `studio.redo.label` | Redo: {animal}, {label} | 80 | Redo | |
| `studio.undo.label.shared` | Undo: {label} (shared) | 80 | When the step is a shared value | |
| `studio.undo.label.reset` | Undo: reset {label} | 80 | Step was a reset | |
| `studio.undo.label.discard` | Undo: discard {n} changes | 80 | Step was Discard all | `_one` |
| `studio.undo.label.conflict` | Undo: use the file's values | 80 | Step was a conflict choice of "Use the file's" | |
| `studio.redo.label.reset` | Redo: reset {label} | 80 | | |
| `studio.redo.label.discard` | Redo: discard {n} changes | 80 | | `_one` |
| `studio.undo.none` | Nothing to undo | 80 | Tooltip, `aria-disabled` | Shortcut does nothing, no message |
| `studio.redo.none` | Nothing to redo | 80 | | |
| `studio.toast.undone` | Undone: {label}, {animal} | 90 | Toast after undo | With Show if on another animal |
| `studio.toast.redone` | Redone: {label}, {animal} | 90 | Toast after redo | |
| `studio.toast.undone.discard` | Undone: {n} changes are back | 90 | After undoing Discard all | `_one`: "Undone: 1 change is back" |
| `studio.toast.show` | Show | 20 | Toast action | Picks the animal and focuses the row; the view never jumps by itself |
| `studio.toast.dismiss` | Dismiss message | — | Toast close `aria-label` | |
| `studio.toasts.label.sr` | Messages | — | Toast region name | |

The 100-step limit drops the oldest step silently: there is no string for it, by design (AC 78).

### 2.17 Leaving with unsaved changes

| Key | Text | Max | Where | Notes |
| --- | --- | --- | --- | --- |
| — | (browser's own text) | — | Reload or close with changes | Browsers ignore custom text; S1 only sets `returnValue` |
| `studio.mock.leaveNote.title` | Leaving with unsaved changes | 40 | Note card in the mockups (U-15) | |
| `studio.mock.leaveNote.body` | In S1 the browser warns before you reload or close the tab with unsaved changes. Mockups can't show it. | 160 | | |

### 2.18 Keyboard shortcuts sheet

| Key | Text | Max | Where | Notes |
| --- | --- | --- | --- | --- |
| `studio.keys.title` | Keyboard shortcuts | 40 | Dialog title | |
| `studio.keys.close` | Close | — | Close button `aria-label` (focused first) | |
| `studio.keys.zone.anywhere` | Anywhere | 20 | Zone heading | Modifier shortcuts; work in fields too |
| `studio.keys.zone.playback` | Playback | 20 | | Single keys |
| `studio.keys.zone.view` | View and panels | 20 | | |
| `studio.keys.zone.viewport` | In the 3D view | 20 | | |
| `studio.keys.zone.values` | Sliders and fields | 20 | | |
| `studio.keys.zone.lists` | Lists | 20 | | |
| `studio.keys.undo` | Undo | 50 | Anywhere | ⌘Z / Ctrl+Z |
| `studio.keys.redo` | Redo | 50 | | ⇧⌘Z / Ctrl+Shift+Z or Ctrl+Y |
| `studio.keys.save` | Check and save changes | 50 | | ⌘S / Ctrl+S |
| `studio.keys.panels` | Hide or show both side panels | 50 | | ⌘\ / Ctrl+\ |
| `studio.keys.zones` | Next or previous area | 50 | | F6 / ⇧F6 (Shift+F6) |
| `studio.keys.escape` | Close a popup, or clear search | 50 | | Esc |
| `studio.keys.play` | Play or pause | 50 | Playback | Space |
| `studio.keys.step` | Back or forward one frame | 50 | | , and . |
| `studio.keys.speed` | Slower or faster | 50 | | [ and ] |
| `studio.keys.loop` | Loop on or off | 50 | | L |
| `studio.keys.compare` | Compare saved and now | 50 | View and panels | C |
| `studio.keys.search` | Search values | 50 | | / |
| `studio.keys.sheet` | Show this list | 50 | | ? |
| `studio.keys.orbit` | Turn the view | 50 | In the 3D view | ← → ↑ ↓ (⇧ for bigger turns) |
| `studio.keys.zoom` | Zoom in or out | 50 | | + and − |
| `studio.keys.resetView` | Reset the view | 50 | | 0 |
| `studio.keys.nudge` | Change by one step | 50 | Sliders and fields | ← → ↑ ↓ |
| `studio.keys.nudgeBig` | Change by ten steps | 50 | | ⇧ + arrow, Page Up/Down |
| `studio.keys.nudgeFine` | Change by a tenth of a step | 50 | | ⌥ + arrow / Alt + arrow. Not for whole numbers |
| `studio.keys.ends` | Jump to the lowest or highest | 50 | | Home / End |
| `studio.keys.commit` | Apply or cancel a typed value | 50 | | Return or Esc / Enter or Esc |
| `studio.keys.lists` | Move through animals, states and options | 50 | Lists | Arrow keys; Tab leaves the list |
| `studio.keys.singleKeys` | Use single-key shortcuts | 40 | Checkbox at the sheet's foot | On by default |
| `studio.keys.singleKeys.help` | Turn off if you use speech input or hit keys by accident. Shortcuts with ⌘ still work. | — | Help under the checkbox | Platform word: "with Ctrl" elsewhere |

### 2.19 Screen-reader announcements (live regions)

One polite region, one assertive (failures). Never fired per slider frame. All ≤ 100.

| Key | Text | Region | Event |
| --- | --- | --- | --- |
| `studio.live.unsaved` | {n} unsaved changes | polite | Save state becomes Unsaved, or the count changes after a pause of 1 s (not every nudge). `_one` |
| `studio.live.saving` | Saving… | polite | |
| `studio.live.saved` | Saved {n} changes to the game's files. | polite | `_one`. "All saved" isn't announced |
| `studio.live.saveFailed` | {failure title} | assertive | The failure view's title |
| `studio.live.loadFailed` | {failure title} | assertive | The load failure title |
| `studio.live.undone` | Undone: {label}, {animal} | polite | |
| `studio.live.redone` | Redone: {label}, {animal} | polite | |
| `studio.live.search` | {shown} of {total} values match | polite | After 500 ms without typing |
| `studio.live.searchNone` | No values match | polite | |
| `studio.live.animalState` | {animal}. {state}. | polite | Animal change; state change says "{state}." only |
| `studio.live.copied` | Key copied | polite | |
| `studio.live.copyFailed` | Couldn't copy the key | polite | |
| `studio.live.nothingToSave` | Nothing to save | polite | |
| `studio.live.discarded` | Discarded {n} changes. Undo brings them back. | polite | `_one` |
| `studio.live.compareOn` | Comparing saved and now | polite | |
| `studio.live.compareOff` | Compare off | polite | |
| `studio.live.loading` | Loading {animal} | polite | Only if loading takes over 1 s |
| `studio.live.loaded` | {animal} ready | polite | Only after a `loading` announcement |
| `studio.live.reducedMotion` | Paused because your system reduces motion | polite | First visit with reduced motion |

### 2.20 App loading and load failure

| Key | Text | Max | Where | Notes |
| --- | --- | --- | --- | --- |
| `studio.load.app` | Loading the game's values… | 40 | Each panel's loading line, app start | |
| `studio.load.animals` | Loading animals… | 40 | Picker loading line | |
| `studio.load.failed.title` | Couldn't load the studio | 40 | Viewport `st-error`, app load failure or over 15 s | |
| `studio.load.failed.body` | The studio couldn't read the game's values, so nothing has changed. Try again; if it keeps happening, restart the studio. | 160 | | 119 |
| `studio.load.failed.action` | Try again | 20 | Re-runs the load, no page reload | |
| `studio.load.failed.owner` | For the owner: check `npm run studio` is running and the terminal shows no errors. | 100 | `<details>` under the body | 82 |

### 2.21 Pattern example pages (mockups only)

| Key | Text | Max | Where | Notes |
| --- | --- | --- | --- | --- |
| `studio.example.banner` | Example: a later workspace, not built in S1 | 80 | Banner on `cameras.html` | Fixed by the PM spec |
| `studio.example.cameras.picker` | Camera rigs | 14 | Picker title | |
| `studio.example.cameras.rigs` | Side-on · 35°/8° · 50°/20° · 60°/30° · Aerial backburn · Refuge inset | — | Picker items | Design §4.3's rig names, sentence case |
| `studio.example.cameras.list` | In shot | 14 | List title | |
| `studio.example.cameras.tuning` | Camera values | 14 | Tuning title | |
| `studio.example.cameras.frame` | Frame | 14 | Extra preset group | Options: Phone, Desktop |
| `studio.example.cameras.sample` | Sample values | 30 | Tag on the tuning panel if the snapshot has no camera values | |
| `studio.example.captures.timeline` | Captures don't play over time | 120 | Timeline empty line on the S3 example (P-3) | |
| `studio.example.captures.tag` | Example from S3 | 30 | Tag beside it | |
| `studio.example.slot.picker` | Picker | — | Slot outline labels (P-1) | |
| `studio.example.slot.list` | List | — | | |
| `studio.example.slot.viewport` | Viewport | — | | |
| `studio.example.slot.toolbar` | Viewport toolbar | — | | |
| `studio.example.slot.timeline` | Timeline | — | | |
| `studio.example.slot.tuning` | Tuning panel | — | | |

### 2.22 Mockups: contents page, notices and simulation strip

**Notices (everywhere in the mockups)**

| Key | Text | Max | Where | Notes |
| --- | --- | --- | --- | --- |
| `studio.mock.notice` | This is a mockup. Nothing here reads or changes the game. | 80 | Top of `index.html` and in the strip's collapsed tab tooltip | |
| `studio.mock.simulated` | Simulated | 12 | Tag on every simulated thing (load delays, saves, failures, orbit) | |
| `studio.mock.simulated.sr` | Simulated in the mockup | — | Tag's accessible text | |
| `studio.mock.strip.label.sr` | Mockup controls (not part of the studio) | — | `aria-label` on the strip | |
| `studio.mock.strip.tab` | Mockup controls | 30 | Collapsed strip tab | |
| `studio.mock.strip.hide` | Mockup: hide controls | 30 | | |
| `studio.mock.dataNote` | Values are a real snapshot of the game from commit {sha}, labels as they are today. | — | Footer of `index.html` and `characters.html` | Decision 4. Machine labels shown honestly |

**Simulation strip** (every label starts "Mockup:", AC 8, ≤ 30)

| Key | Text | Options |
| --- | --- | --- |
| `studio.mock.visit` | Mockup: visit | First visit · Returning |
| `studio.mock.app` | Mockup: app | Loading · Load fails · Ready |
| `studio.mock.animalLoading` | Mockup: animal loading | (button) |
| `studio.mock.panel` | Mockup: tuning panel | Loading · Load fails · All in Other |
| `studio.mock.nextSave` | Mockup: next save | Works · File changed · Server down · Value gone · Partly fails |
| `studio.mock.history` | Mockup: undo history | Normal · Nothing to undo · 100 steps |
| `studio.mock.reducedMotion` | Mockup: reduced motion | On · Off |
| `studio.mock.narrow` | Mockup: narrow-window note | (button) |
| `studio.mock.outOfRange` | Mockup: saved out of range | On · Off |
| `studio.mock.panels` | Mockup: hide panels | Left · Right · Both · None |
| `studio.mock.slots` | Mockup: slot outlines | On · Off |
| `studio.mock.reset` | Mockup: reset demo | (button) |

**Contents page (`index.html`)**

| Key | Text | Notes |
| --- | --- | --- |
| `studio.mock.index.title` | Character Studio mockups | `h1` and page title |
| `studio.mock.index.intro` | Click through every screen and state of the studio before any of it is built. Each link opens one state; the strip at the bottom of each page triggers the rest. | |
| `studio.mock.index.howto` | How to review: open each link, check the line beside it, and note anything that reads wrong. Simulated parts are tagged. | |
| `studio.mock.index.serve` | Running on localhost with `npm run studio:mockups` (port 5181). | Owner-facing; engineer words allowed |
| `studio.mock.index.group.shell` | The shell | Group headings follow PM §8 |
| `studio.mock.index.group.pattern` | The workspace pattern | |
| `studio.mock.index.group.characters` | Characters: animals, states and playback | |
| `studio.mock.index.group.tuning` | Characters: tuning | |
| `studio.mock.index.group.compare` | Compare and presets | |
| `studio.mock.index.group.save` | Save and undo | |
| `studio.mock.index.group.keys` | Keyboard and accessibility | |
| `studio.mock.index.group.pages` | Reference pages | tokens, rows, sizes |
| `studio.mock.index.walk.title` | Keyboard-only walk-through | K-3 |
| `studio.mock.index.walk.steps` | 1. Tab to Animals and pick Rabbit with the arrow keys. 2. Pick Jump. 3. Press ] until ¼×, then Space to play and Space to stop. 4. Press , or . to find the frame. 5. Press / and type ear. 6. Tab to a slider and press → twice. 7. Press C to compare. 8. Undo, then redo. 9. Press ⌘S (Ctrl+S) and save. | Numbered list; one step per `<li>` |

One line per coverage item, shown beside its link (what to check):

| Key | Text |
| --- | --- |
| `studio.mock.index.S-1` | This page: every screen and state, at most two clicks away |
| `studio.mock.index.S-2` | First visit: nothing picked, every panel says what to do |
| `studio.mock.index.S-3` | Loading, then a load failure with Try again |
| `studio.mock.index.S-4` | Returning visit: Rabbit, Jump, Fire-lit, Low, compare on |
| `studio.mock.index.S-5` | Side panels hidden and shown again; nothing lost |
| `studio.mock.index.S-6` | The same screen at three window sizes, and the narrow note |
| `studio.mock.index.S-7` | Workspace tabs: Characters alone, then with the Cameras example |
| `studio.mock.index.S-8` | The mockup controls strip and every trigger |
| `studio.mock.index.P-1` | The five slots, outlined and named |
| `studio.mock.index.P-2` | A later workspace (Cameras) in the same slots, three panes |
| `studio.mock.index.P-3` | A slot's standard empty state |
| `studio.mock.index.C-1` | Each animal, with its real number of values |
| `studio.mock.index.C-2` | An animal loading |
| `studio.mock.index.C-3` | Each state, marked as looping or playing once |
| `studio.mock.index.C-4` | Playing, paused, scrubbing and stepped one frame |
| `studio.mock.index.C-5` | Each speed: 1×, ½×, ¼×, ⅒× |
| `studio.mock.index.C-6` | Loop on and off; a jump stopped on its last frame |
| `studio.mock.index.C-7` | The 3D view focused, with its keys shown |
| `studio.mock.index.C-8` | Reduced motion: paused until you press play |
| `studio.mock.index.C-9` | Each light and quality, named on the view |
| `studio.mock.index.T-1` | Sections closed with counts; one open with body parts |
| `studio.mock.index.T-2` | The fox's largest section: does it stay readable? |
| `studio.mock.index.T-3` | Arranged by config name, then back |
| `studio.mock.index.T-4` | Every kind of value row |
| `studio.mock.index.T-5` | A row's details: key, note, Copy |
| `studio.mock.index.T-6` | The first-guess note and the ≈ mark |
| `studio.mock.index.T-7` | Dragging, nudging and typing a value |
| `studio.mock.index.T-8` | Each typing error |
| `studio.mock.index.T-9` | Outside the usual range: typed, and already saved that way |
| `studio.mock.index.T-10` | A changed row with its saved value, and reset |
| `studio.mock.index.T-11` | Changed only: with results and with none |
| `studio.mock.index.T-12` | Search: “ear”, no results, a 2D-only name, Esc to clear |
| `studio.mock.index.T-13` | Panel loading, panel failure, everything in Other |
| `studio.mock.index.T-14` | The panel footer: what isn't tuned here |
| `studio.mock.index.V-1` | Compare with changes, and with none |
| `studio.mock.index.V-2` | Compare at 1280 × 720 |
| `studio.mock.index.V-3` | Compare off |
| `studio.mock.index.U-1` | Unsaved marks at every level: 3 changes, 2 animals, 1 shared |
| `studio.mock.index.U-2` | The unsaved list, full and empty |
| `studio.mock.index.U-3` | Discard all, then Undo brings it back |
| `studio.mock.index.U-4` | Undo and redo named; a message with Show |
| `studio.mock.index.U-5` | Nothing to undo, nothing to redo, redo cleared, 100 steps |
| `studio.mock.index.U-6` | Save preview, with an out-of-range value and the code change |
| `studio.mock.index.U-7` | Saving: everything waits |
| `studio.mock.index.U-8` | Saved: marks clear, message shown |
| `studio.mock.index.U-9` | File changed since load: choose per value or for all |
| `studio.mock.index.U-10` | Server unreachable: nothing lost, Try again |
| `studio.mock.index.U-11` | A value the game no longer has |
| `studio.mock.index.U-12` | Some values saved, some not |
| `studio.mock.index.U-13` | Save shortcut with nothing to save |
| `studio.mock.index.U-14` | Undo after saving: the value is unsaved again |
| `studio.mock.index.U-15` | Leaving with unsaved changes (S1 only) |
| `studio.mock.index.K-1` | The shortcuts list; single keys turned off |
| `studio.mock.index.K-2` | The focus ring on every kind of control |
| `studio.mock.index.K-3` | The keyboard-only walk-through, end to end |
| `studio.mock.index.K-4` | F6 moving between areas |
| `studio.mock.index.K-5` | A message with Show, focused and paused |

**Reference pages** (titles; specimen captions are token and class names, verbatim, not copy)

| Key | Text |
| --- | --- |
| `studio.mock.tokens.title` | Visual language |
| `studio.mock.tokens.intro` | Type, spacing, colour, focus, icons and motion, as `tokens.css` defines them. |
| `studio.mock.rows.title` | Value rows |
| `studio.mock.rows.intro` | Every kind of row and every state, at the tuning panel's real width. |
| `studio.mock.rows.focusGallery` | Focus on every control |
| `studio.mock.sizes.title` | Window sizes |
| `studio.mock.sizes.intro` | The Characters screen at 1280 × 720, 1440 × 900, 2560 × 1440 and 1100 × 720, with compare off and on. |
| `studio.mock.back` | ← All mockups |

---

## 3. Label rules for values

S1 rewrites the ~465 machine labels the Characters workspace shows (decision 11 (2)), in the `.meta.ts` files, following these rules. A test fails on any label in that set that breaks rules 1–4 (AC 107).

### 3.1 The pattern

**`[Part or side] [thing] [what about it] [, when or which]`** — a noun phrase, sentence case, ≤ 54 characters, read under its animal, section and part headings.

1. **No animal name** when the label sits under that animal (the picker says it). Shared values name no animal either: the "Also changes" line does. Exception: the parent owl, which isn't the picked animal (§4.3).
2. **No unit** in the label. The unit goes in `unit` (set `rad` for radians, shown as °). No "(s)", "(m)", "(°)", "(deg)", "(rad)", "(Hz)", "deg", "s", "len".
3. **No `#` numbers, no code words.** No camelCase, no `x`/`y`/`z`, no "min values", "update", "ctor", "set", "tau", "k", "n", "w", "lo", "hi", "seg", "amp", "len", "2" suffixes. Each number in a list becomes what it is: a side, an axis, a moment, a foot, or an ordinal ("rabbit 3 in the group").
4. **Sentence case;** only the first word capitalised, plus names (Fox, Owlet).
5. **Say what you'd see, not how it's computed.** "Body tilt at take-off", not "Air pitch key 0". If you can't tell what a value does by changing it, write the best plain name, and put it under Other with a help line saying it's not yet understood.
6. **Front-load the part,** so labels sort and scan: "Near ear angle at rest", "Near ear sideways tilt", not "Angle at rest of the near ear".
7. **Moments in a move** go after a colon: "Body tilt in a jump: take-off", "…: top", "…: landing".
8. **Positions** say which way: "forward", "up", "sideways" (the game's x, y, z in the animal's own frame; S1 checks the axis per table before writing). "Head position, forward".
9. **Durations and rates** say what is timed: "Wingbeat length", "Wait before looking back", "Stride rate at a standstill".
10. **Colours** name the body area, not the paint: "Inner ear", "Tail tip", "Lower beak". No "colour" in the label (the swatch says it).

### 3.2 Sides and numbered parts

| Code | Label | Rule |
| --- | --- | --- |
| near / far (camera side) | Near ear, far ear | Keep near/far where the game means the side facing the camera (rabbit ears, follower lanes). The help line says "near = the side facing the camera" once per animal |
| L / R, LF RF LH RH | Front left, front right, hind left, hind right | The animal's own left and right, never the screen's. "Front" and "hind" for legs, never "fore" or "back" (back is a body area) |
| fore / hind | Front / hind | |
| up / lo (leg bones) | Upper / lower | "Front upper leg", "Hind lower leg" |
| `[a, b, c]` position | forward, up, sideways | After a comma: "Head position, up" |
| `[take-off, apex, landing]` | take-off, top, landing | After a colon |
| `[calm, fire]` widths | in calm, near the fire | "Outline width in calm" |
| `[start, end]` | start, end | "Halo fade-in distance: start" |
| a list of like things (lanes, rows) | 1, 2, 3… as a plain ordinal noun | "Side position of rabbit 3 in the group". Never "#3" |
| index into an unnamed tuple | name it from the code's comment; if none, the value goes to Other | Never ship "#1" |

### 3.3 The help line (one line under Details)

≤ 100 characters, plain words, stored in the entry's `note` (shown in Details; always shown on read-only rows). One sentence, in this order:

1. **What you'll see change**, and in which state if not all: "How far the ears fold back while running."
2. **Which way is more:** "Higher lays them flatter." Skip if obvious (lengths, sizes).
3. **Anything surprising:** "Rabbits hop twice per stride." "Near = the side facing the camera." "Seen only in Fire-lit."

No code, no file names, no history ("M4.9 owner bug"). Those stay in code comments.

### 3.4 Worked examples (real machine labels, S1's Characters set)

Placement is animal › section › part. "Shared" means the row also shows under the other animals named.

| # | Key | Today | New label | Unit | Placement | Help line |
| --- | --- | --- | --- | --- | --- | --- |
| 1 | `rabbitPose.ears.restNearDeg` | Rabbit ear angle at rest, near ear (°) | Near ear angle at rest | ° | Rabbit › Pose › Ears | How far the near ear leans back when still. Near = the side facing the camera. |
| 2 | `rabbitPose.ears.restFarDeg` | Rabbit ear angle at rest, far ear (°) | Far ear angle at rest | ° | Rabbit › Pose › Ears | How far the far ear leans back when still. |
| 3 | `rabbitPose.ears.splayNear` | Rabbit near ear splay, sideways tilt (rad) | Near ear sideways tilt | rad → ° | Rabbit › Pose › Ears | How far the near ear tips out to the side. |
| 4 | `rabbitPose.ears.runLayBackDeg` | Rabbit ear lay-back at a full run (°) | Ears laid back at full run | ° | Rabbit › Movement › Ears | How far the ears fold back at top speed. Higher lays them flatter. |
| 5 | `actorArt.MOTION.air.rabbit.pitch.0` | Motion air rabbit pitch #1 | Body tilt in a jump: take-off | rad → ° | Rabbit › Movement › Whole animal | Nose-up tilt as it leaves the ground. |
| 6 | `actorArt.MOTION.air.rabbit.pitch.2` | Motion air rabbit pitch #3 | Body tilt in a jump: landing | rad → ° | Rabbit › Movement › Whole animal | Below zero tips the nose down to land. |
| 7 | `actorArt.OUTLINE.rabbit.0` | Outline rabbit #1 | Outline width in calm | — | Rabbit › Effects › Whole animal | The dark edge line when the fire is far away. |
| 8 | `actorArt.OUTLINE.rabbit.1` | Outline rabbit #2 | Outline width near the fire | — | Rabbit › Effects › Whole animal | The edge line at full strength, as the fire gets close. |
| 9 | `actorArt.HALO.color` | Halo color | Glow around the outline | colour | Effects › Whole animal, shared (Fox, Rabbit) | Warm light just outside the outline, near the fire. |
| 10 | `followerMotion.rabbit.hop` | Rabbit hop height (m) | Hop height | m | Rabbit › Movement › Whole animal | How high each hop lifts it off the ground. |
| 11 | `followerMotion.rabbit.foldDrop` | Rabbit fold drop | Body drop when lying down | — | Rabbit › Pose › Body | How far the body sinks when it lies down in a refuge. |
| 12 | `followerMotion.rabbit.lanes.2` | Rabbit lanes #3 | Side position of rabbit 3 in the group | — | Rabbit › Movement › Whole animal | Where the third rabbit runs, across the path. Below zero is the far side. |
| 13 | `actorArt.MOTION.cadence.rabbit.hz0` | Rabbit hop timing: gait rate standing (Hz, hops at 2×) | Stride rate at a standstill | Hz | Rabbit › Movement › Legs | Strides per second when barely moving. Rabbits hop twice per stride. |
| 14 | `rabbitColors.earIn` | Ear in | Inner ear | colour | Rabbit › Colour › Ears | |
| 15 | `rabbitColors.scut` | Scut | Tail | colour | Rabbit › Colour › Tail | The white tail (scut). |
| 16 | `deerFrame.NECK_BASE.1` | Neck base #2 | Neck base position, up | — | Deer › Pose › Neck | Where the neck joins the body, measured up from the hips. |
| 17 | `deerFrame.NECK_LEN` | Neck len | Neck length | — | Deer › Pose › Neck | |
| 18 | `deerLook.CANNON` | Cannon | Lower leg length | — | Deer › Pose › Legs | The cannon bone, from knee or hock to hoof. |
| 19 | `deerPose.hockDeg` | Hock deg | Hock bend | ° | Deer › Pose › Legs | Angle of the hind leg's backward-pointing joint. |
| 20 | `deerFrame.SWING` | Swing | Hip swing at full stride | rad → ° | Deer › Movement › Legs | How far the legs swing forward and back at a full stride. |
| 21 | `actorArt.MOTION.air.deer.legs.foreUp.1` | Motion air deer legs fore up #2 | Front upper leg in a jump: top | rad → ° | Deer › Movement › Legs | Higher swings the front legs further forward. |
| 22 | `foxSkeleton.FOX_FOOTFALL.0` | Fox footfall #1 | Front left foot timing | % of the cycle | Fox › Movement › Legs | When this foot lands in each stride. |
| 23 | `foxLook.HEAD_AT.1` | Head at #2 | Head position, up | — | Fox › Pose › Head | |
| 24 | `foxLook.FOX_TAIL_SEG` | Fox tail seg | Tail segment length | — | Fox › Pose › Tail | Length of each joint of the tail. Longer makes a longer, looser brush. |
| 25 | `foxSkeleton.FOX_LEG.hindLo` | Fox leg hind lo | Hind lower leg length | — | Fox › Pose › Legs | |
| 26 | `foxAnim.update.lookT` | Fox idle look-back delay (s) | Wait before looking back | s | Fox › Movement › Head | How long it stands still before glancing back. |
| 27 | `foxColors.dorsal` | Dorsal | Back | colour | Fox › Colour › Body | The darker coat along the spine. |
| 28 | `owletLook.ARM` | Arm | Wing arm length | — | Owlet › Pose › Wings | From shoulder to where the long feathers start. |
| 29 | `owletLook.BEAK_HINGE.0` | Beak hinge #1 | Beak hinge position, forward | — | Owlet › Pose › Head | |
| 30 | `owletColors.beakLo` | Beak lo | Lower beak | colour | Owlet › Colour › Head | |
| 31 | `owlMotion.BEAT_S` | Beat s | Wingbeat length | s | Owlet › Movement › Parent owl | One down-and-up beat of the parent's wings. |
| 32 | `owletIdle.lookYaw.amp` | Look yaw amp | Head turn when looking aside | ° | Owlet › Movement › Head | How far it turns its head to look around. |
| 33 | `owletRide.seats.front.yawDeg` | Seats front yaw deg | Turn when riding in front | ° | Owlet › Pose › Whole animal | Which way it faces when riding the fox's front seat. |
| 34 | `owletIdle.swoopFlap.ret` | Parent swoop wing hold angle (deg) | Wing angle while gliding in | rad → ° (check) | Owlet › Movement › Parent owl | The parent's wing angle as it swoops down. |
| 35 | `rules: owlet.EVERY_MIN_S` (not in Characters; pattern only) | Every min s | Shortest wait between owlets | s | (Gameplay; a later workspace) | |

Notes on the examples:
- #6 and #21 replace a three-slot tuple; their siblings follow the same pattern (`.0` take-off, `.1` top, `.2` landing).
- #12: the six lanes become "rabbit 1" to "rabbit 6". #22: the four footfalls follow the code's order: front left, front right, hind left, hind right.
- #16, #23, #29: the axis words assume x forward, y up, z sideways in the animal's frame. S1 confirms per table before applying.
- #34: the meta says "(deg)" but carries no `unit`; S1 checks whether it is degrees or radians and sets `unit` to match.
- Values with no known meaning after a look (for example `foxAnim.update.target7`) keep a cleaned-up label ("Target 7" is still banned by rule 3) and go to Other with the help line "Not yet described. Change it and watch the fox." until someone names them.

---

## 4. Sections and parts

The tuning tree is **animal › section › part**. Sections are the same for every animal; parts depend on the body plan. Parts with no values are hidden.

### 4.1 Sections

| Key | Name | Holds |
| --- | --- | --- |
| `studio.section.pose` | Pose | Shape, proportions and rest pose: lengths, positions, rest angles |
| `studio.section.movement` | Movement | Anything that changes over time: gait, hop, jump, sway, look-around, per-state motion |
| `studio.section.colour` | Colour | Coat and feature colours, and colour mixes |
| `studio.section.effects` | Effects | Drawn with the animal but not the animal: outline, glow, trail, splashes |
| `studio.section.other` | Other | Values not sorted yet, or not yet understood. Never hidden |

### 4.2 Quadruped parts (Fox, Rabbit, Deer)

In this order (design §5.4 adds Neck after Ears):

| Key | Part | Covers |
| --- | --- | --- |
| `studio.part.head` | Head | Skull, muzzle, nose, eyes, mouth, look and head turn |
| `studio.part.ears` | Ears | Ear shape, angle, splay, flick, inner ear colour |
| `studio.part.neck` | Neck | Neck base, length, set, lift |
| `studio.part.body` | Body | Torso, chest, belly, back, hips and shoulders as body shape, lying down |
| `studio.part.legs` | Legs | Upper and lower legs, hocks, knees, feet, hooves, paws, footfall timing, stride |
| `studio.part.tail` | Tail | Tail segments, brush, tip, scut |
| `studio.part.wholeAnimal` | Whole animal | Scale, body tilt, hop height, group position, outline and glow, anything with no single part |

### 4.3 Owlet parts

| Key | Part | Covers |
| --- | --- | --- |
| `studio.part.head` | Head | Head, eyes, beak, call pose, look-aside |
| `studio.part.body` | Body | Body shape, belly, back bars |
| `studio.part.wings` | Wings | Wing arm, primaries, folding, flaps |
| `studio.part.legs` | Legs | Legs and feet |
| `studio.part.wholeAnimal` | Whole animal | Scale, riding seats, steadying, hop, tilt |
| `studio.part.parentOwl` | Parent owl | The parent that swoops in: its wings, swoop, size and timing. Labels here may say "parent" because it isn't the picked animal |

Owlet has no Ears, Neck or Tail headings unless values for them exist.

---

## 5. Rationale

- **"Saved" carries the whole trust story.** One word, one meaning ("in the game's files on this computer"), used in the save state, the compare pane, the row meta and every error. Artists don't need git to trust it; the owner gets "uncommitted" in his own line.
- **Errors lead with the loss question.** "Nothing was saved, and all 3 changes are still here" answers the first thing a non-engineer fears, before asking them to act.
- **Buttons carry counts and outcomes** ("Save 3 changes", "Discard 3 changes", "Use the file's"), so a dialog can be answered from its buttons alone.
- **≈ and "first guess"** turn an engineering caveat (provisional ranges) into something an artist can act on: the slider is a suggestion, not a wall.
- **"Search, like ear or tail"** teaches the tree's vocabulary while typing, which matters most on the fox's 245 values.
- **Label rules are mechanical on purpose** so S1 can apply them to ~465 values consistently and a test can catch the rest. Front-loading the part makes long lists scan.
- **One platform's shortcuts only** keeps tooltips short and true; the sheet is the one place to learn them.

## 6. Open questions for the owner

1. **Help lines: reuse `note` or add `help`?** Today `note` explains read-only and derived values. **Default:** reuse `note` for the help line (it's already shown in Details), so S1 adds no meta field.
2. **Model-unit lengths and positions show no unit.** Most Pose lengths are in the animal's model units, not metres. **Default:** no unit shown; the help line says "in model units" where it matters. Alternative: S1 converts to centimetres at the animal's in-game size.
3. **Parent owl as a part of Owlet.** **Default:** a "Parent owl" part inside Owlet (it only appears with owlets). Alternative: a fifth picker entry, which AC 21 doesn't list.
4. **Near/far vs left/right.** **Default:** keep near/far where the game means camera side (rabbit ears, lanes), use the animal's own left/right for legs and feet.
5. **Placeholder wording (decision 2).** **Default:** "Placeholder: the live 3D view arrives in S1" (adds "live"). Say if you want decision 2's exact text kept.
