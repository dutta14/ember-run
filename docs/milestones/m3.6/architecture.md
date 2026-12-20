# M3.6 Title screen: architecture

**Owner ask (2026-12-20, with a screenshot of the current title):** *"make this page a bit more minimal. I want Ember Run in the middle. Press Enter to play. and the keystroke explanation inside the how to play flyout. And a small ember logo."*

## Today
`src/ui/TitleScreen.tsx` + `title.css` render a left-aligned column over the live idle 3D scene:
- the wordmark and tagline;
- Play, Settings and How to play buttons;
- an inline how-to `<section>` (auto-open on first launch);
- the `Objectives` panel;
- the best score;
- a key-controls strip (`title.controls.kbd` / `.touch`).

## Target
A centred, minimal composition. The live forest stays as the backdrop.

```
            (ember logo, small)
              E M B E R   R U N
        Outrun the fire. Bring them home.

             Press Enter to play           ← the primary action, a real <button>
     How to play  ·  Settings  ·  Goals 3/3 ← quiet text buttons
                 Best 4,151
```

- **Start prompt.** Pressing **Enter** on the title starts a run; **Space** also works but isn't advertised. A click or tap on the prompt starts it too.
  - The label comes from input mode: "Press Enter to play" for keyboard, "Tap to play" for touch.
  - It reuses `actions.play()` and `playPending`, with the loading label.
  - Key handling lives in the title component, not globally. It's ignored while a flyout or dialog is open, while focus is on another button (Enter activates that button instead), and while play is pending.
- **How to play flyout.** A non-modal popover anchored to its link (`aria-expanded`/`aria-controls`, Esc closes it and focus returns to the link). It contains the 4 how-to steps plus the **controls** (keyboard or touch variant, reusing `KbdText` and the existing `title.controls.*` keys).
  - It auto-opens on first launch (the existing `firstLaunch` behaviour).
  - On narrow screens it becomes a bottom sheet.
- **Goals flyout.** The same popover pattern, holding the existing `Objectives` component. The link shows compact progress (e.g. "Goals 3/3", with an aria label like "Goals, 3 of 3 complete").
- **Settings.** The existing `TitleSettingsDialog`, unchanged.
- **Ember logo.** A new inline SVG component `EmberLogo` in `src/ui/`, about 40–48 px: a stylised ember/flame glyph in the brand warm palette.
  - A gentle glow flicker via CSS (opacity/filter), off under reduced motion.
  - `aria-hidden`, since the wordmark carries the name.
  - Also usable as the favicon: add `public/favicon.svg` and link it in `index.html`.
- **Copy.** Everything goes through `src/copy.ts`. New keys include `title.prompt.kbd`, `title.prompt.touch`, `title.goals`, `title.goals.progress` and its aria variant. The `title.play` key is kept if other screens use it.

## Constraints
- UI-only: no sim or render changes.
- Accessibility:
  - the prompt is a real focusable button and gets initial focus;
  - the visible focus ring is kept;
  - the pulse animation stops under reduced motion;
  - flyouts are keyboard operable;
  - contrast ≥ 4.5:1 for text over the scene, keeping the scrim;
  - touch targets ≥ 44 px.
- Responsive: phone portrait, phone landscape and desktop, with nothing overlapping the touch controls.
- Tests:
  - update `TitleScreen.test.tsx` for the new structure (Enter starts, Enter on a focused link doesn't start, flyouts open/close/Esc, first-launch auto-open, goals progress text, touch label);
  - update the E2E `journey.spec.ts` and the title screenshot baselines;
  - add `e2e/m36-title.spec.ts`.
