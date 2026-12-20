# Ember Run — M3.6 Copy: Minimal title screen

New and changed title strings for M3.6. The voice, tone and banned-word rules in [`../m1/copy.md`](../m1/copy.md) still apply: calm under pressure, hopeful, plain verbs, second person. Keys follow `src/copy.ts` style. Layout and ARIA wiring are in [`design-spec.md`](design-spec.md), and behaviour is in [`pm-spec.md`](pm-spec.md).

**Conventions (same as M1–M3, plus):**
- **Limits:** links ≤ 16, headings ≤ 24, aria labels ≤ 40. The prompt is a button, but it's allowed up to 24 characters rather than 16, because it names a key and a verb. Every string below is within its limit.
- **Placeholders:** `{done}` and `{total}` are whole numbers. `{total}` comes from `LEVEL_1_OBJECTIVES.length`.
- **No exclamation marks** on the title. The prompt invites; it doesn't shout.
- **Name the real key.** The keyboard prompt says "Enter", because that's the key the owner asked for and the one most players reach for first. Space also works but isn't mentioned (see §1).

---

## 1. Play prompt

```ts
// The primary action, centred under the tagline. Label chosen by state.input.
"title.prompt.kbd": "Press Enter to play",
"title.prompt.touch": "Tap to play",
```

**While loading:** reuse `loading.view3d` ("Drawing the forest…") unchanged, together with `aria-busy`, as today.

- **"Press Enter to play"** is the owner's exact wording. It's a plain imperative that names the key and the outcome. This is the one place the title speaks in a full sentence, which is what makes it the obvious next step.
- **"Tap to play", not "Tap anywhere to play".** Only the prompt starts a run, so the copy shouldn't promise more than it does. It's three words, parallel to the keyboard line.
- **Why not "Press Enter or Space to play".** Two keys double the reading for no gain. Space players find it by habit, and Enter players are the ones who read prompts.
- **Accessible name = visible label**, so there's no `.sr` variant. "Press Enter to play, button" reads naturally, and Enter is also the key a screen-reader user presses on a focused button.

## 2. Goals link

```ts
// Quiet link in the row under the prompt. Visible: "Goals 2/3"
"title.goals": "Goals",
"title.goals.progress": "{done}/{total}",
// aria-label on the Goals button. Starts with the visible word (WCAG 2.5.3, label in name).
"title.goals.progress.sr": "Goals, {done} of {total} done",
```

- **Why "Goals"** and not "Objectives" or "Level 1". It's the shortest word that a player who's never opened it will understand. "Objectives" is formal, and "Level 1" doesn't say what's inside. The flyout's own heading stays "Level 1" (`title.objectivesHeading`), which names the set once the player is looking at it.
- **"2/3"** is a compact count that's read at a glance. Screen readers would read "2 slash 3", so the aria text spells it out.
- **"done", not "complete".** The architecture's example says "complete". The aria text uses "done" because the goals list itself already uses "Done" (`obj.state.done`). A screen-reader user hears the same word on the link and in the list. It's also shorter.
- **All done:** the text and the key are the same ("Goals 3/3", "Goals, 3 of 3 done"). The accent colour and star are decorative, and "Level 1 complete" inside the flyout does the celebrating.

## 3. How to play flyout

```ts
// Subheading above the controls, inside the How to play flyout
"title.controlsHeading": "Controls",
```

- **"Controls"** is the word players already use for this, and it covers keys and touch buttons alike, so one heading works for both variants. "Keys" would be wrong on touch.
- The flyout heading reuses `title.howToHeading` ("How to play"). It's the same as the trigger, so the player sees that the thing they opened is the thing they asked for.

## 4. Close labels

```ts
// aria-label on each flyout's × button (icon only, nothing visible)
"title.howTo.close": "Close how to play",
"title.goals.close": "Close goals",
```

- **Name the thing being closed.** A bare "Close" is ambiguous when you're browsing by buttons, especially with a dialog and a flyout in the same session. Starting with the verb puts the action first.
- **Sentence case.** It follows the visible labels ("How to play"), and screen readers say "close how to play" either way.
- There's no `settings.close` here. The Settings dialog keeps its own "Back" button (`settings.back`), unchanged.

---

## 5. Reused keys (unchanged)

| Key | String | Where it's used in M3.6 |
| --- | --- | --- |
| `title.name` | Ember Run | `<h1>` wordmark (uppercased by CSS) |
| `title.tagline` | Outrun the fire. Bring them home. | Under the wordmark |
| `title.settings` | Settings | Link in the row |
| `title.howTo` | How to play | Link in the row (trigger) |
| `title.howToHeading` | How to play | Flyout heading |
| `title.howTo.1`–`.4` | (the four steps) | Flyout, ordered list |
| `title.controls.kbd` / `.touch` | (the controls lines) | Flyout, split on `" · "` into a visual list (`aria-hidden`) |
| `title.controls.kbd.sr` / `.touch.sr` | (the spoken controls) | Flyout, `sr-only` |
| `title.objectivesHeading` | Level 1 | Goals flyout heading, via `Objectives` |
| `title.levelComplete` / `title.levelCompleteSub` | Level 1 complete / All three done. Run on for a new best. | Goals flyout, all done |
| `obj.*` | (goal names and states) | Goals flyout, via `Objectives` |
| `title.best` | Best: {score} | Best line, only when the best is above 0 |
| `title.storageWarning` | Progress can't be saved in this browser. You can still play. | Storage note |
| `loading.view3d` | Drawing the forest… | Prompt label while play is pending |

## 6. Retired or unused

- **`title.play` ("Play")** is no longer shown. Nothing outside the title used it (checked: `App.tsx`, `PauseMenu.tsx`, `RunOver.tsx`). Remove it from `copy.ts` and update the two tests that query it (`TitleScreen.test.tsx`, `Settings.test.tsx:167`) to query the prompt instead. If the engineer would rather keep it for now, that's fine, but `decisions.md` should say so.
- **`title.best.empty` ("No best score yet")** stays unused. The PM spec hides the Best line when there's no score rather than showing an empty state.

## 7. Readouts (for QA)

- **Load, keyboard:** "Ember Run, main" … "Press Enter to play, button".
- **Tab to Goals:** "Goals, 2 of 3 done, button, collapsed".
- **Open How to play, then Tab:** "Close how to play, button" → "How to play, heading level 2" … "Controls, heading level 3" … "Right arrow to push, left arrow to brake, …".
- **Touch input:** "Tap to play, button".
