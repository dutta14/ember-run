# Ember Run — M3.6 Product Spec: Minimal title screen

Source of truth: [`architecture.md`](architecture.md). Visuals are in [`design-spec.md`](design-spec.md) and strings in [`copy.md`](copy.md). UI-only: nothing in `sim/` or `render/` changes.

**Owner ask (2026-12-20):** *"make this page a bit more minimal. I want Ember Run in the middle. Press Enter to play. and the keystroke explanation inside the how to play flyout. And a small ember logo."*

Tags:
- **[E2E]** needs a real browser. Covered by `e2e/m36-title.spec.ts` (new) or the updated `e2e/journey.spec.ts`, with a fixed `?seed=` and the `window.__ember` hook. Pass/fail comes from game state, DOM, focus and computed style. Screenshots are only attachments.
- Untagged criteria are covered by component tests in `src/ui/TitleScreen.test.tsx` (@solidjs/testing-library).

---

## 1. Goal

A player who lands on the title sees one thing to do, which is to press Enter (or tap) to play. Everything else stays one quiet click away.

## 2. User stories

1. As a **returning keyboard player**, I want to press Enter as soon as the page loads, so I'm running within a second and don't have to hunt for a button.
2. As a **first-time player**, I want "How to play" already open the first time, so I learn the goal and the keys before my first run.
3. As a **touch player**, I want the prompt to say "Tap to play" and the controls to show the touch layout, so I'm never told to press a key I don't have.
4. As a **player chasing goals**, I want to see my goal progress ("Goals 2/3") at a glance, and open the full list only when I want it.
5. As a **screen-reader user**, I want focus to land on the play prompt, and every flyout to be announced, reachable and closable by keyboard.
6. As a **phone player**, I want the title to fit a narrow screen without sideways scrolling, and flyouts that rise from the bottom like a native sheet.

## 3. Acceptance criteria

### 3.1 Layout and content
1. The title shows, top to bottom and centred horizontally: the ember logo, the "Ember Run" wordmark (`<h1>`), the tagline, the play prompt, a row with How to play · Settings · Goals, and the best score. Nothing else is visible unless a flyout or dialog is open, or the storage warning applies. **[E2E]**
2. At 1440×900, 1024×768, 390×844 (portrait) and 844×390 (landscape), the wordmark's horizontal centre is within 4 px of the viewport's centre. **[E2E]**
3. The old Play, Settings and How to play buttons, the inline how-to section, the always-visible Objectives panel and the key-controls strip are no longer rendered on the title. **[E2E]**
4. The ember logo is an inline SVG with `aria-hidden="true"`, between 32 px and 48 px square. It isn't announced and doesn't take focus. **[E2E]**
5. The best score ("Best: 4,151") shows only when `bestScore > 0`. With no best score, the line isn't rendered and no placeholder is shown.
6. `public/favicon.svg` exists and `index.html` links it with `<link rel="icon" type="image/svg+xml">`. **[E2E]** (the link resolves with a 200 response)
7. The 3D idle scene stays live behind the title, and no new console errors or warnings appear on load. **[E2E]**

### 3.2 Play prompt
8. The prompt is a real `<button>`. Its label is `title.prompt.kbd` ("Press Enter to play") when `input === 'kbd'` and `title.prompt.touch` ("Tap to play") when `input === 'touch'`.
9. The prompt has focus once the title mounts. **[E2E]**
10. Pressing **Enter** anywhere on the title (focus on the prompt, on `<body>` or on the title's `<main>`) calls `actions.play()` exactly once, and the game reaches `screen === 'playing'`. **[E2E]**
11. Pressing **Space** does the same, but Space isn't mentioned in any visible text. **[E2E]**
12. Clicking or tapping the prompt starts a run. **[E2E]** (run once with mouse and once with touch emulation)
13. Holding Enter (`event.repeat`) doesn't call `play()` again, and Enter with Ctrl, Meta or Alt held is ignored. Enter during IME composition (`isComposing`) is ignored.
14. Enter or Space on a focused How to play, Settings or Goals button activates that button and doesn't start a run. **[E2E]**
15. While `playPending` is true, the prompt shows `loading.view3d` ("Drawing the forest…"), has `aria-busy="true"` and stops pulsing. Enter, Space, clicks and taps don't call `play()` again. **[E2E]** (`play()` call count stays 1)
16. The prompt pulses (opacity 0.55↔1, about 2.4 s). When reduced motion is on (the setting or the OS preference), the computed `animation-name` on the label is `none` and its opacity is 1. **[E2E]**
17. The key handler is attached when the title mounts and removed when it unmounts. Pressing Enter during a run or on Run Over never goes through the title handler. **[E2E]** (Enter mid-run doesn't restart the run or change the seed)

### 3.3 How to play flyout
18. "How to play" is a button with `aria-expanded` and `aria-controls` pointing at the flyout. Activating it toggles the flyout. **[E2E]**
19. The flyout contains a heading ("How to play"), the 4 steps (`title.howTo.1`–`.4`) as an ordered list, a "Controls" subheading, and the controls for the current input mode (`title.controls.kbd` or `.touch` drawn with `KbdText`, plus the matching `.sr` text for screen readers). **[E2E]**
20. The flyout auto-opens on first launch (`firstLaunch === true`). The prompt keeps focus. **[E2E]** (fresh storage)
21. On later launches (`firstLaunch === false`), the flyout starts closed.
22. **Esc** closes an open flyout and returns focus to its trigger. **[E2E]**
23. The flyout's close button (named "Close how to play") closes it and returns focus to the trigger.
24. A click or tap outside the flyout and its trigger closes it. If focus was inside the flyout, it moves to the trigger.
25. Only one flyout is open at a time. Opening Goals closes How to play, and the other way round. Opening Settings closes any open flyout.

### 3.4 Goals flyout
26. The "Goals" button's visible text is "Goals {done}/{total}" (e.g. "Goals 2/3"). Its accessible name is `title.goals.progress.sr` ("Goals, 2 of 3 done"). `total` comes from `LEVEL_1_OBJECTIVES.length`, not a hard-coded 3. **[E2E]**
27. Activating it opens a flyout holding the existing `Objectives` component (heading "Level 1", or "Level 1 complete" with the sub-line when all are done). It follows the same `aria-expanded`/`aria-controls`, Esc, close-button and outside-click rules as 3.3. **[E2E]**
28. When every goal is done, the count is shown in the accent colour with a star icon (decorative), and the accessible name still reads "Goals, 3 of 3 done".

### 3.5 Settings
29. "Settings" opens the existing `TitleSettingsDialog`, unchanged. Closing it returns focus to the Settings button. While it's open, Enter and Space only act inside the dialog and never start a run. **[E2E]**

### 3.6 Responsive and accessibility
30. Below 480 px wide, or below 480 px tall (phone landscape), flyouts show as a bottom sheet anchored to the bottom safe area, with the same content, close button and Esc behaviour. **[E2E]** (390×844: the sheet's bottom edge is within 1 px of the viewport bottom)
31. At 320×568 the page has no horizontal scroll (`scrollWidth <= clientWidth`), the wordmark is on one line, and every interactive element is at least 44×44 px. **[E2E]**
32. All interactive elements on the title (prompt, the three links, close buttons) have a visible focus ring when focused with the keyboard.
33. Title text over the scene meets 4.5:1 contrast against the worst-case backdrop (design spec §6). This is checked in design review against the computed scrim values, not with screenshots.
34. Tab order: prompt → How to play → (How to play flyout contents, when open) → Settings → Goals → (Goals flyout contents, when open). **[E2E]**

## 4. Edge cases

| Case | Expected behaviour |
| --- | --- |
| **First launch** | How to play is open, and focus is on the prompt, so the advertised Enter still works. Pressing Enter with the flyout open **and focus on the prompt** starts a run (this is the native button press, not the title key handler). On sheet layouts the sheet covers the prompt, so the player closes it first (close button, Esc or a tap on the backdrop). |
| **Touch ↔ keyboard switch mid-screen** | `state.input` drives the prompt label and the flyout's controls variant live. No focus move and no announcement. A key press after a touch flips to "Press Enter to play", and a touch flips back. An open flyout stays open and swaps its controls in place. Layout (popover or sheet) follows viewport size, not input mode. |
| **Enter while a flyout is open** | If focus is inside the flyout (on its close button, say), Enter activates that element. If focus is on the prompt, Enter starts the run. If focus is anywhere else (`<body>`, `<main>`), the title handler ignores Enter while a flyout is open, so the player doesn't start a run by accident while reading. Esc closes the flyout first. |
| **Enter while Settings is open** | The dialog is modal and the title column is `inert`. The title handler ignores all keys. |
| **Enter on a focused link** | It activates that link (opens the flyout or Settings). No run starts (AC 14). |
| **Play pending / loading** | One `play()` call only. The label reads "Drawing the forest…" with `aria-busy`. The pulse stops. Any open flyout closes. The three links stay visible but get `aria-disabled="true"` and do nothing, so a dialog can't open over the switch to the run. Focus stays on the prompt. |
| **Storage warning** (`storageOk === false`) | The existing note ("Progress can't be saved in this browser. You can still play.") shows pinned to the bottom of the screen, never overlapping the prompt or links. First-launch auto-open still happens (`firstLaunch` stays true). Goals show "Goals 0/3". |
| **No best score yet** | The best line isn't rendered. The layout doesn't leave an empty gap. |
| **0 goals done** | "Goals 0/3", named "Goals, 0 of 3 done", in the normal (not accent) colour. |
| **Very narrow phone (320 px)** | The wordmark scales down to stay on one line. The link row may wrap to two lines, centred, with each target still ≥ 44 px. No horizontal scroll (AC 31). |
| **Screen reader** | On load it reads "Ember Run" (main landmark), then the focused "Press Enter to play, button". The logo is hidden. Each flyout is a labelled `<section>`, and triggers say expanded or collapsed. Controls are read from the `.sr` sentence, not the keycap glyphs. On touch screen readers the label "Tap to play" is kept; the platform's double-tap is understood. |
| **Window resized with a flyout open** | It switches between popover and sheet without closing and without moving focus. |
| **Returning from a run** (Run Over → title) | The title remounts. How to play starts closed (`firstLaunch` is now false), and focus is on the prompt. |

## 5. Out of scope

- **Advertising Space**, or any other key, in the prompt. One verb keeps it calm. Space works silently.
- **Gamepad "Press A".** There's no gamepad input yet.
- **Changing Settings**, the Objectives content or the how-to steps. They're reused as they are.
- **New title animations** beyond the prompt pulse, the logo flicker and the existing fade-in, such as camera moves or a logo intro.
- **Changes to the idle scene or camera** (UI-only milestone).
- **A visible "No best score yet" line.** `title.best.empty` stays unused. Minimal means showing nothing.
- **Changing in-run controls hints or the Pause menu.**

## 6. Decisions for the owner

1. **Enter on the focused prompt always plays, even with How to play open.** The architecture says the key handler ignores Enter while a flyout is open. Taken literally, that would break "Press Enter to play" on first launch, because the flyout auto-opens there. The handler still ignores Enter from `<body>`, but the prompt button's own Enter is native and always works.
2. **Phone landscape uses the bottom sheet too.** The trigger is short height (< 480 px), not only narrow width, because a popover under the link row has no room in 390 px of height.
3. **The links are disabled while play is pending**, so Settings can't open over the switch to the run.
