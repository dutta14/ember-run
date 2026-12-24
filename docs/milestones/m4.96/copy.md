# M4.96 copy

Copywriter pass on the [PM spec's content spec](pm-spec.md#4-content-spec) for WP E ([architecture](architecture.md), findings M96-11 to M96-14 in the [fidelity audit](../../fidelity-audit.md#m496-audit-2026-12-23)). Every string lives in `src/copy.ts`. The voice follows [M1 copy, §1](../m1/copy.md#1-voice--tone): calm, plain verbs, and the fox protects rather than defeats.

## Changed strings

| Slot | Current | New | Chars | Rationale |
| --- | --- | --- | --- | --- |
| `runOver.protected` (`src/copy.ts`, shown in `RunOver.tsx` stat grid) | Saved by your backburn | **Backburns held** | 14 | Same wording as the toast the player sees at that moment ("Your backburn held."), and it counts refuges, not animals. "Backburn saves" would read as a second animal count next to "Animals saved" |
| `toast.soaked` (`src/copy.ts`, shown by `game/feedback.ts` line 321) | `['Soaked. Heat-proof for now.', "Soaked. Flames can't touch you."]` (two variants) | **`'Soaked. Heat-proof for now.'`** (one plain string, not an array) | 27 | One state, one line. The player soaks at every stream, so a rotating second wording looks like a second state. "Heat-proof for now" says the effect and that it ends. "Flames can't touch you" promises more than the game gives |

### Fit check: run-over label

Measured with Manrope Bold at the label's real style (`--fs-13` = 13 px, uppercase, `--ls-overline` 0.12em):

| Label (as shown) | Width |
| --- | --- |
| SAVED BY YOUR BACKBURN (old) | 206.6 px: wraps |
| **BACKBURNS HELD** (new) | **136.4 px** |
| STILL SHELTERING (existing, for comparison) | 140.5 px |
| ANIMALS SAVED (existing) | 122.2 px |

At 390 px the column is about 142 px wide: panel `min(480, 390 − 32)` = 358 px, minus 2 × 24 px padding and 2 px border, minus a 24 px gap, divided by 2. At 1280 px it is about 196 px. "Backburns held" fits on one line in both, and it's narrower than "Still sheltering", which already fits.

Engineer note: below about 380 px wide (for example a 375 px iPhone SE), both "Backburns held" and "Still sheltering" can wrap. The PM's baseline-alignment requirement (criterion 43) covers this case, so no shorter label is needed.

Rejected options: "Backburn saves" (reads as animals), "Refuges held" and "Streams held" (drop the backburn, and a stream holds without one too), "Firebreaks held" (135.7 px, but "firebreak" is the in-world marker, not the action the player took).

### Soaked: code impact

- Because `toast.soaked` becomes a string, it drops out of `VariantKey`. In `feedback.ts`, change `this.variant('toast.soaked')` to `t('toast.soaked')`.
- Merge behaviour is as the PM specified (criteria 49 and 50): one row, its lifetime refreshed, and no count or "again" text. No merged-string key is needed.
- `toast.soaked.sr` ("Soaked. Heat-proof for a moment") stays as it is. It isn't wired to an announcement today, and the HUD heat `valuetext` already says "Soaked, heat-proof". A refreshed toast must not add an announcement (criterion 62).

## Confirmed: no text change

| Slot | Text | Finding |
| --- | --- | --- |
| `title.controls.touch` | Tap to jump · hold to leap · Dash · Drop ember · Brake · ‖ pause | Matches `TouchControls.tsx`: tap anywhere to jump, and the Brake, Drop (ember icon) and Dash buttons, plus the HUD Pause button (pause icon, `aria-label` "Pause"). It contains none of `KbdText`'s key tokens, so no `<kbd>` renders (criterion 48 holds). "Drop ember" stays longer than the button's "Drop" label on purpose, so it tells new players what Drop does |
| `title.controls.touch.sr` | Tap anywhere to jump, hold to leap. Buttons for Dash, Drop ember and Brake. Pause is top right. | Correct: pause is in `.hud-tr` |
| `title.prompt.touch` | Tap to play | No change. It now shows from first load on coarse pointers |
| `toast.bankedMeadow`, `toast.bankedMeadow_one` | {n} safe. Saved by your backburn | Toasts aren't in the grid, so length doesn't matter there. The sentence still reads well and keeps the M1 voice. Left as it is |

## Scroll cue (M96-11): visual only, no text

- **Decision:** a decorative chevron and a bottom fade, with no visible text and no new copy key.
- **Why:** the chevron and fade are a common scroll sign and work in any language. A "More below" label would cover the content it points to, and it would need its own contrast check over the fade.
- **ARIA:** the cue and the fade are `aria-hidden="true"`, aren't focusable, and use `pointer-events: none`. Screen-reader and keyboard users reach the hidden content through normal reading and Tab order, and the panels are already labelled dialogs. No `aria-label`, live region or announcement is added.

## ARIA labels

None change. The title column, dimmed behind Settings, keeps `inert` (plus `aria-hidden` if the design spec adds it), which needs no string. The run-over `dt`/`dd` pairing reads "Backburns held, 1".

## Code comments and docs that quote the old label

These should be updated with the label change:

- `src/sim/refugeKinds.ts` line 34, doc comment: `A bank always counts as "Saved by your backburn".` → `"Backburns held"`. It's a comment only; the sim's behaviour doesn't change.
- `docs/design/refuges.md` line 35, the Scoring row: `Counts toward "Saved by your backburn"` → `"Backburns held"`.
- Historical milestone docs (m1, m3, m3.5, m4) stay as they are. They record what shipped then.

## Tests that assert the old strings (stale by design, M4.96)

| File | Line | Assertion | Update to |
| --- | --- | --- | --- |
| `src/copy.test.ts` | 25 | `expect(t('runOver.protected')).toBe('Saved by your backburn')` | `'Backburns held'` |
| `e2e/m3-feel.spec.ts` | 286–287 | Test title, and `.runover-stat` filtered by `hasText: 'Saved by your backburn'` | Title "…under "Backburns held"" and `hasText: 'Backburns held'` |
| `src/game/feedback.test.ts` | 33, 41 | Uses `{ type: 'soaked' }` events but doesn't assert the text | No change needed. Add the merge tests (criteria 49 and 50) that assert `COPY['toast.soaked']` |
| `src/ui/TitleScreen.test.tsx` | 76–78, 216–218 | Touch prompt and touch controls | No change (strings unchanged). Add the coarse-pointer initial-mode test (criterion 48) |
| `e2e/m36-title.spec.ts` | 486–492 | "Tap to play", "Tap to jump", "Tap anywhere to jump" | No change |

Also check, with no change expected: `src/ui/Hud.test.tsx` lines 42–52 use a literal `'Soaked'` fixture toast, and nothing that asserts a `toast.soaked` array type or variant count.
