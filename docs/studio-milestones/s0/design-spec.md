# Ember Run — S0 Design spec: the Character Studio

[← S0](README.md) · Carries out [pm-spec.md](pm-spec.md) (criteria cited as **AC n**) within [architecture.md](architecture.md) and [decisions.md](decisions.md) (1–11). This doc owns **how the studio looks and behaves**: tokens, layout, components, states, keyboard and accessibility. The copywriter (`copy.md`) owns the final words; every string here marked **[copy]** is a placeholder with a slot name and a maximum length. The engineer builds `studio/mockups/` from §10; S1 builds the real studio to the same spec.

**Conventions.**
- Sizes are CSS px at 100% zoom. "At 1440" means a 1440×900 browser viewport, the design size.
- Contrast ratios are WCAG 2.1, computed from the hex values given. Text needs 4.5:1; UI parts and focus need 3:1 (AC 88).
- Every token is a CSS custom property named `--st-*`, defined once in `styles/tokens.css`. `studio.css` uses no raw colour, size or duration (AC 86).
- Every class is prefixed `st-`. Block, then element with `__`, then modifier with `--` (for example `st-row__label`, `st-row--changed`).
- "Primary text" means the 13 px body text in the UI stack. "Mono" means the monospaced stack with tabular figures.

---

## 1. Principles

1. **The viewport is the hero.** Chrome is neutral grey and quiet, so the game's fire, coats and light read true. No tint, glow or saturated colour touches the viewport's edge (AC 7).
2. **One accent, three jobs.** Blue marks focus, the current selection and the primary action. Nothing else is blue.
3. **Status is a shape first, a colour second.** Unsaved, out of range, provisional, read-only, error and success each have an icon or word. Colour only confirms it (AC 87).
4. **Dense, not cramped.** A 245-value panel needs tight rows. Hierarchy comes from weight, spacing and indentation, not boxes and borders.
5. **One pattern, many workspaces.** Five slots in fixed places. Later rows fill slots; they never move them (AC 13–20).
6. **Nothing changes the game's files without a look first.** Every save goes through a preview; every edit can be undone (AC 64, 73).
7. **Plain words up front, engineer detail on request.** Labels for the artist; keys, notes and code changes one click away for the owner (AC 37, 105).

---

## 2. Tokens (`styles/tokens.css`)

S1 reuses these names unchanged (architecture §3). Values may be tuned in S1 only through this file.

### 2.1 Type

The studio uses system fonts: no webfont to load, and a clear signal that this is a tool, not the game (the game uses Manrope on blue-black glass).

```css
--st-font-ui:   system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif;
--st-font-mono: ui-monospace, "SF Mono", SFMono-Regular, "Cascadia Mono", "Segoe UI Mono", Menlo, Consolas, "Liberation Mono", monospace;

/* Five sizes (AC 85). Compact step for a dense tool. */
--st-fs-xs: 12px;   --st-lh-xs: 16px;   /* keys, counts, badges, captions, tick text */
--st-fs-sm: 13px;   --st-lh-sm: 20px;   /* body: labels, values, controls, menus (minimum body size) */
--st-fs-md: 14px;   --st-lh-md: 20px;   /* panel titles, section names, dialog body lead */
--st-fs-lg: 16px;   --st-lh-lg: 24px;   /* dialog titles, empty-state titles */
--st-fs-xl: 20px;   --st-lh-xl: 28px;   /* load-failure and first-visit titles in the viewport */

--st-fw-regular: 400;
--st-fw-medium:  500;   /* control labels, picker names */
--st-fw-semibold: 600;  /* titles, selected items, section names */

--st-ls-normal: 0;
--st-ls-tight: -0.01em; /* --st-fs-xl only */

--st-numeric: tabular-nums;  /* font-variant-numeric on every number, both stacks (AC 85) */
```

Rules: sentence case everywhere; no all-caps labels; mono only for values, keys, hex codes, times and the code change. Measure: dialog body text max 72 characters per line (`max-inline-size: 72ch`).

### 2.2 Spacing (4 px base)

```css
--st-space-0: 0;
--st-space-half: 2px;
--st-space-1: 4px;
--st-space-2: 8px;
--st-space-3: 12px;
--st-space-4: 16px;
--st-space-5: 20px;
--st-space-6: 24px;
--st-space-8: 32px;
--st-space-10: 40px;
--st-space-12: 48px;
```

Layout sizes are tokens too, so S1 matches the mockups:

```css
--st-topbar-h: 52px;
--st-switcher-h: 36px;
--st-toolbar-h: 40px;      /* viewport toolbar */
--st-timeline-h: 96px;
--st-panel-header-h: 36px;
--st-strip-w: 32px;        /* collapsed panel strip */
--st-left-w: 240px;   --st-left-min: 200px;   --st-left-max: 320px;
--st-right-w: 380px;  --st-right-min: 320px;  --st-right-max: 480px;
--st-target-min: 24px;     /* WCAG 2.5.8 */
--st-target-main: 44px;    /* play, save, undo, redo, picker items (AC 90) */
--st-row-min-h: 56px;      /* tuning value row */
```

### 2.3 Radii

```css
--st-radius-xs: 2px;    /* slider track, badges */
--st-radius-sm: 4px;    /* buttons, fields, segments, rows on hover */
--st-radius-md: 6px;    /* popovers, toasts, menus */
--st-radius-lg: 8px;    /* dialogs */
--st-radius-round: 999px; /* slider thumb, dots */
```

### 2.4 Colour

Neutral greys with no hue, so nothing tints the viewport by contrast. Surfaces step up in lightness with elevation.

```css
/* Surfaces */
--st-surface-0: #111111;   /* app background, gutters between zones, collapsed strips, inset fields */
--st-surface-1: #1a1a1a;   /* top bar, switcher, panels, timeline */
--st-surface-2: #222222;   /* viewport toolbar, section headers, row hover */
--st-surface-3: #2b2b2b;   /* popovers, menus, dialogs */
--st-surface-4: #333333;   /* hover inside popovers and dialogs, tooltips, toasts */
--st-viewport-bg: #3a3a3a; /* the stage behind the game (AC 7): mid-dark neutral, L* ≈ 24 */
--st-scrim: rgba(0, 0, 0, 0.6);
--st-overlay-chip: rgba(18, 18, 18, 0.85);  /* labels drawn on the viewport (pane labels, placeholder text) */

/* Lines */
--st-border-subtle: #3d3d3d;   /* dividers, popover and dialog edges (decorative, not a boundary that must be seen) */
--st-border-control: #858585;  /* field, segmented control and checkbox edges (meets 3:1) */

/* Text */
--st-text-primary: #ececec;
--st-text-secondary: #a3a3a3;
--st-text-disabled: #737373;
--st-text-on-accent: #0b1220;

/* Accent: focus, current selection, primary action only */
--st-accent: #6ea8ff;
--st-accent-hover: #8cbcff;
--st-accent-active: #5996f0;
--st-selected-bg: #24344d;     /* selected picker item, state, segment, workspace tab */
--st-highlight-bg: #2c4166;    /* search match <mark>, always with an underline */
--st-focus: #8cbcff;

/* Slider and scrubber */
--st-track: #6e6e6e;
--st-track-fill: #b0b0b0;
--st-thumb: #e6e6e6;

/* Status (never the only signal: AC 87) */
--st-changed: #c4a1ff;       /* unsaved change: dot, saved-value tick */
--st-warning: #e8b04a;       /* out of range */
--st-warning-bg: #3a2e14;
--st-danger: #ff7a72;        /* errors, destructive actions */
--st-danger-hover: #ff928b;
--st-danger-active: #f0625a;
--st-danger-bg: #3d1f1d;
--st-success: #5cc98e;       /* saved */
--st-success-bg: #17301f;
--st-provisional: #a3a3a3;   /* = secondary text; the ≈ mark is quiet on purpose */
--st-readonly: #a3a3a3;      /* = secondary text, with a lock icon */

/* Mockup simulation strip only (never in S1) */
--st-mock-bg: #2a2233;
--st-mock-edge: #d68cf0;
```

**Why blue.** The game's HUD is warm (amber `#ffc27a`, ember oranges) with a teal "cool" note, on blue-black glass. A cool, mid blue on neutral grey reads as a sibling tool, never as game UI, and never competes with fire in the viewport. Amber stays a status colour (out of range) and appears only on rows, never next to the viewport.

**Contrast, text on surface** (ratios rounded down):

| Text token | surface-0 | surface-1 | surface-2 | surface-3 | surface-4 | viewport-bg | selected-bg |
| --- | --- | --- | --- | --- | --- | --- | --- |
| text-primary `#ececec` | 15.98 | 14.73 | 13.47 | 11.99 | 10.69 | 9.63 | 10.62 |
| text-secondary `#a3a3a3` | 7.49 | 6.90 | 6.31 | 5.61 | 5.01 | 4.51 | 4.98 |
| text-disabled `#737373` (exempt) | 3.98 | 3.67 | 3.36 | 2.99 | — | — | — |
| accent `#6ea8ff` (links, selected icon) | 7.83 | 7.22 | 6.60 | 5.87 | 5.24 | 4.72 | 5.20 |
| changed `#c4a1ff` | 8.89 | 8.20 | 7.49 | 6.67 | 5.95 | — | 5.91 |
| warning `#e8b04a` | 9.66 | 8.90 | 8.14 | 7.24 | 6.46 | — | 6.42 |
| danger `#ff7a72` | 7.44 | 6.86 | 6.27 | 5.58 | 4.98 | — | — |
| success `#5cc98e` | 9.17 | 8.45 | 7.73 | 6.88 | 6.14 | — | — |

Other pairs: text-on-accent on accent 7.76, on accent-hover 9.59, on accent-active 6.28. text-on-accent on danger (destructive button fill) 7.38, on danger-hover 8.68, on danger-active 5.88. Mockup strip: primary on mock-bg 12.93, mock-edge on mock-bg 6.45. text-primary on highlight-bg 8.65 (match text is always primary). warning on warning-bg 6.79; primary on warning-bg 11.24. danger on danger-bg 5.86; primary on danger-bg 12.59. success on success-bg 6.90; primary on success-bg 12.02. text-primary on overlay-chip ≈ 15.8. Secondary text on highlight-bg is 4.05, so it is **never** used inside a match.

**Contrast, UI parts (3:1, AC 88):** border-control on surface-0 5.12, -1 4.72, -2 4.31, -3 3.84, -4 3.42. Track on surface-1 3.41, on surface-2 3.12 (sliders sit only on surface-1 or -2; row hover is surface-2). Thumb on track 4.09, on surface-1 13.94. Focus ring on surface-0 9.67, -1 8.91, -2 8.15, -3 7.25, viewport-bg 5.82, selected-bg 6.43. Accent (primary button fill) on surface-1 7.22, -2 6.60, -3 5.87. Danger fill on surface-3 5.58. Accent selection bar on surface-1 7.22. Placeholder silhouette `#9a9a9a` on viewport-bg 4.04.

### 2.5 Focus

```css
--st-focus-width: 2px;
--st-focus-offset: 2px;        /* outside the control */
--st-focus-offset-inset: -4px; /* controls flush with a panel or viewport edge, so the ring is never clipped (AC 89) */
```

One indicator everywhere: `outline: var(--st-focus-width) solid var(--st-focus); outline-offset: var(--st-focus-offset);` on `:focus-visible`. The ring is an outline, so it survives Windows forced colours. The 2 px offset means the ring always sits on the surface, never on the control's own fill (ring vs accent fill would be only 2.40).

### 2.6 Elevation

```css
--st-shadow-popover: 0 4px 12px rgba(0, 0, 0, 0.45), 0 0 0 1px var(--st-border-subtle);
--st-shadow-dialog:  0 16px 48px rgba(0, 0, 0, 0.6), 0 0 0 1px var(--st-border-subtle);
--st-shadow-toast:   0 4px 16px rgba(0, 0, 0, 0.5), 0 0 0 1px var(--st-border-subtle);
```

Panels and bars have no shadow; zones are separated by 1 px surface-0 gutters.

### 2.7 Z-layers

```css
--st-z-base: 0;
--st-z-viewport-overlay: 5;  /* pane labels, placeholder text */
--st-z-panel: 10;
--st-z-resizer: 20;
--st-z-sticky: 30;           /* sticky section headers, panel search */
--st-z-drawer: 40;           /* side panels as overlays below 1024 px */
--st-z-popover: 100;         /* unsaved summary, menus, colour popover */
--st-z-toast: 200;
--st-z-scrim: 300;
--st-z-dialog: 310;
--st-z-tooltip: 400;
--st-z-mock: 900;            /* mockup simulation strip */
```

### 2.8 Motion

```css
--st-dur-micro: 150ms;   /* hover, press, toggle, chevron rotate */
--st-dur-short: 200ms;   /* popover, tooltip, toast in */
--st-dur-layout: 300ms;  /* panel collapse and expand, dialog in */
--st-dur-pulse: 1600ms;  /* skeleton rows (opacity 0.5 ↔ 1, not a sweep) */
--st-ease-standard: cubic-bezier(0.2, 0, 0, 1);
--st-ease-exit: cubic-bezier(0.3, 0, 1, 1);
--st-ease-linear: linear;
--st-tooltip-delay: 500ms;
--st-toast-min: 6000ms;        /* AC 104 */
--st-toast-action: 10000ms;    /* toasts with Show or Try again */
--st-saved-hold: 4000ms;       /* "Saved" before "All saved" (AC 61) */
--st-oneshot-hold: 500ms;      /* pause at the end of a one-shot before it loops (AC 29) */
--st-nudge-window: 1000ms;     /* keyboard nudges within this merge into one undo step (AC 74) */
```

Under `prefers-reduced-motion: reduce`, `tokens.css` sets every `--st-dur-*` to `0ms` and the skeleton pulse stops at opacity 0.7 (AC 33, 92). Exits run faster than entrances (exit uses 2/3 of the entry duration). Nothing flashes; nothing repeats faster than once a second.

### 2.9 Icons

Inline SVG, 16×16, 1.5 px stroke, `currentColor`, `aria-hidden="true"` (the text beside them carries the meaning). Set: play, pause, step back, step forward, loop (↻), plays once (→|), undo, redo, chevron, close, search, lock, link (shared), alert triangle (out of range), filled dot (unsaved), ≈ (provisional), check, copy, info, reset (↺), keyboard, panel-collapse-left, panel-collapse-right, compare (split square), reset view (target).

---

## 3. The shell

### 3.1 Layout at 1440×900

```
┌──────────────────────────────────────────────────────────────────────────────┐ 0
│ st-topbar (banner) 52                                                        │
│ Ember Run Studio        [● 3 unsaved changes ▾] [↶][↷] [Save…] [⌨]          │
├──────────────────────────────────────────────────────────────────────────────┤ 52
│ st-switcher (nav) 36   Characters ●3                                        │
├────────────┬─────────────────────────────────────────────┬───────────────────┤ 88
│ st-panel   │ st-toolbar 40  Light [Calm|Fire-lit|Rain|Night]  Quality […]  │ st-panel │
│ --left     ├─────────────────────────────────────────────┤ --right           │ 128
│ 240        │ st-viewport                                 │ 380               │
│ Picker     │ 820 × 676                                   │ Tuning panel      │
│ List       │                                             │                   │
│            ├─────────────────────────────────────────────┤                   │ 804
│            │ st-timeline 96                              │                   │
└────────────┴─────────────────────────────────────────────┴───────────────────┘ 900
```

Exact at 1440×900: left panel 240, right panel 380, centre column 1440 − 240 − 380 − 2 gutters = 818 wide. Viewport 818 × (900 − 52 − 36 − 40 − 96 − gutters) ≈ 818 × 674. Side panels run from y 88 to the bottom; the toolbar, viewport and timeline stack in the centre column. Nothing scrolls the page (AC 5).

### 3.2 Component hierarchy

```html
<body class="st-app">
  <a class="st-skip" href="#st-viewport">[copy: skip.toViewport ≤ 30]</a>
  <header class="st-topbar" role="banner">
    <p class="st-topbar__name">[copy: app.name ≤ 20]</p>
    <button class="st-savestate" aria-haspopup="dialog" aria-expanded="false" aria-controls="st-summary"
            aria-describedby="st-savestate-hint">…</button>
    <div class="st-topbar__history" role="group" aria-label="[copy: history.group]">
      <button class="st-iconbtn st-iconbtn--main" id="st-undo" aria-label="Undo: {label}" aria-keyshortcuts="Meta+Z Control+Z">…</button>
      <button class="st-iconbtn st-iconbtn--main" id="st-redo" aria-label="Redo: {label}" aria-keyshortcuts="Meta+Shift+Z Control+Shift+Z Control+Y">…</button>
    </div>
    <button class="st-btn st-btn--primary st-btn--main" id="st-save" aria-keyshortcuts="Meta+S Control+S">Save…</button>
    <button class="st-iconbtn" id="st-keys" aria-label="[copy: shortcuts.open]" aria-keyshortcuts="Shift+?">…</button>
  </header>
  <nav class="st-switcher" aria-label="[copy: switcher.label]"> <ul> <li><a class="st-tab" aria-current="page">Characters <span class="st-badge">…</span></a></li> </ul> </nav>
  <div class="st-note st-note--narrow" role="note" hidden>…</div>
  <div class="st-body">
    <section class="st-panel st-panel--left" aria-labelledby="st-left-title"> … picker slot, list slot … </section>
    <div class="st-resizer" role="separator" aria-orientation="vertical" aria-controls="…" tabindex="0" …></div>
    <main class="st-centre">
      <div class="st-toolbar" role="toolbar" aria-label="[copy: toolbar.label]"> … presets, compare, reset view … </div>
      <div class="st-viewport" id="st-viewport" role="group" aria-roledescription="[copy: viewport.role ≤ 12]"
           aria-label="Rabbit, Jump, 0.42 seconds, Fire-lit, Low" aria-describedby="st-viewport-keys" tabindex="0">
        <div class="st-pane"> … </div>   <!-- one, or two in compare -->
        <div class="st-toasts" role="region" aria-label="[copy: toasts.label]"></div>
      </div>
      <section class="st-timeline" aria-label="[copy: timeline.label]"> … </section>
    </main>
    <div class="st-resizer" …></div>
    <section class="st-panel st-panel--right" aria-labelledby="st-right-title"> … tuning panel … </section>
  </div>
  <div class="st-live" aria-live="polite" aria-atomic="true"></div>
  <div class="st-live" aria-live="assertive" aria-atomic="true"></div>
  <!-- mockups only -->
  <aside class="st-mock" aria-label="Mockup controls (not part of the studio)">…</aside>
</body>
```

### 3.3 Zones

**Top bar** (`st-topbar`, surface-1, 52 tall, padding 0 12, bottom gutter). Left to right (AC 2):

| Item | Size | Notes |
| --- | --- | --- |
| Studio name | 14/600 primary, ≤ 20 chars | Not a link. Plain text, not a heading (the workspace has the `h1`, §9.2) |
| Save state button `st-savestate` | height 32, auto width, max 240 | See §6.2. Label is the save state itself (AC 61, 62). Sits 24 px right of the name |
| Undo, Redo | 44×44 each, 4 gap | Icon buttons. Tooltip `Undo: {label} (⌘Z)` ≤ 80 |
| Save… | height 44 hit area (visual 32 + 6 above and below), min width 88 | Primary: accent fill, text-on-accent, 13/600 |
| Shortcuts | 32×32 | Keyboard icon; tooltip `Keyboard shortcuts (?)` |

The right cluster (undo → shortcuts) aligns right; the name and save state align left. No workspace adds anything here (AC 2).

**Workspace switcher** (`st-switcher`, surface-1, 36 tall, a horizontal tab list of links). Each tab: 13/500 secondary, padding 0 12, height 36. Active: primary 600, 2 px accent bar under the text, `aria-current="page"` (more than colour: weight and bar, AC 3). Tab shows an unsaved badge (dot + count) when the session has changes for values that workspace shows (AC 58). Max label 16 chars. In S1 only Characters shows; the mockups add a dashed-outline "Cameras" tab tagged `Example` (AC 3, 20). Switching keeps changes and history (AC 3).

**Left panel** (`st-panel--left`, surface-1): Picker slot then List slot (§4). Default 240, min 200, max 320.

**Viewport toolbar** (`st-toolbar`, surface-2, 40 tall, padding 0 12). Left: preset groups. Right: Compare, then Reset view (§5.6).

**Viewport** (`st-viewport`, viewport-bg). One pane, or two (S1 compare) or three (S2) panes in compare. Panes are separated by a 2 px surface-0 gap. Toasts float in its bottom-right corner.

**Timeline** (`st-timeline`, surface-1, 96 tall) under the viewport, same width (§5.3).

**Right panel** (`st-panel--right`, surface-1): the tuning panel (§5.4). Default 380, min 320, max 480.

**Status and announcements.** No visible status bar: at 1280×720 every pixel of height goes to the viewport. Instead:
- two visually hidden live regions (`st-live`): polite and assertive (§9.3);
- toasts (`st-toasts`) for messages with an action (§6.9);
- the save state button for persistent save status.

**Narrow-window note** (`st-note--narrow`): below 1280 px wide, a 32 px bar under the switcher, surface-2, info icon, text ≤ 100 chars [copy: narrow.note], close button 24×24. Dismissed for the session (AC 6).

### 3.4 Panels: resize and collapse

- **Resizable:** both side panels, by a 6 px wide `st-resizer` (visual 1 px gutter; cursor `col-resize`; 2 px accent line on hover and drag after 150 ms). Keyboard: focusable separator; Left/Right ±16 px, Shift ±64, Home = min, End = max, Enter collapses or expands. Double-click resets to the default width. `aria-valuenow/min/max` in px, `aria-valuetext="240 pixels wide"`.
- **Collapsible:** both side panels (AC 4). Each panel header has a collapse button (24×24, panel-collapse icon, `aria-expanded="true"`, `aria-controls`). Collapsed, the panel becomes a 32 px `st-strip` (surface-0): an expand button (32×32) at the top, the panel's name written vertically (12/500 secondary, `writing-mode: vertical-rl`), and the unsaved badge for the right panel. The width animates over `--st-dur-layout` with `--st-ease-standard`; content does not animate.
- **⌘\ / Ctrl+\\** toggles both: if either is open, both collapse; if both are collapsed, both open.
- **The timeline is not collapsible** (it is short and always needed). The top bar and switcher are fixed.
- Collapsing never discards anything (AC 4). Widths and collapsed state are view settings, stored in the browser in S1 (AC 10); the mockups simulate this from the strip (no storage, architecture §1).

### 3.5 Widths and heights

| Browser size | Left | Right | Viewport (centre column) | Behaviour |
| --- | --- | --- | --- | --- |
| **2560×1440** | 240 (user max 320) | 380 (user max 480) | 1936 × 1212 | Extra space goes to the viewport only (AC 5). Type and panels never scale |
| **1920×1080** | 240 | 380 | 1296 × 852 | Same |
| **1440×900** (design) | 240 | 380 | 818 × 674 | Everything visible, no page scroll |
| **1280×720** | 240 | 380 | 658 × 494 | Panels scroll inside. Toolbar group labels hide visually below 640 px toolbar width (still named for screen readers). With compare on, each pane is 328 × 494 and the placeholder framing fits the whole animal (AC 54); a one-time hint appears in the toolbar: "More room: hide side panels (⌘\\)" [copy: compare.roomHint ≤ 50] with a button that collapses them. The studio never collapses a panel itself |
| **1024–1279 wide** | as set | as set | narrower | Narrow note shows (AC 6). Compare hint shows whenever a pane is under 320 px wide |
| **< 1024 wide** | overlay | overlay | full width | Side panels become overlay drawers over the viewport (`--st-z-drawer`, surface-1, shadow-popover, width = their set width, max 85% of the window). Their open/closed state is the same collapsed setting; opening one closes the other's overlay. Escape closes an overlay and returns focus to its strip button |
| **Heights < 720** | scroll inside | scroll inside | min 240 tall | Below 600 px tall the whole shell scrolls vertically; the top bar stays sticky |

200% zoom on 2560×1440 gives a 1280×720 CSS viewport, so it uses the 1280 row (AC 91). 200% zoom on 1440×900 gives 720×450: the < 1024 row, with the shell scrolling.

---

## 4. The workspace pattern

### 4.1 Slots

Five slots, always in the same place (AC 13). Each has one header pattern and one empty state, defined here once.

| Slot | Place | Size | Header (`st-slot__header`, 36 tall, 14/600) | Content component |
| --- | --- | --- | --- | --- |
| **Picker** | Top of left panel | Height fits its items, max 50% of the panel; scrolls inside beyond that | Slot title + item count, collapse button for the panel | `st-choicelist` (single choice, 44 px items) |
| **List** | Rest of left panel | Fills the remaining height; scrolls | Slot title + item count | `st-choicelist` (single choice, 32 px items) |
| **Viewport** | Centre | Fills | The **viewport toolbar** acts as its header: preset groups left, Compare and workspace actions right | `st-pane` × 1–3 |
| **Timeline** | Under viewport | 96 tall, full centre width | None (controls are self-labelled) | `st-timeline` |
| **Tuning panel** | Right panel | Fills; scrolls | Slot title + value count; search; filters; provisional note | `st-tuning` (§5.4) |

**Standard empty state** (`st-empty`), used in every slot: centred in the slot, max width 280 (viewport: 360). Icon 24 px secondary; title 14/600 primary (≤ 40 chars); one-line reason 13 secondary (≤ 120 chars); optional action (secondary button, ≤ 20 chars). In the viewport the title is 20/600. The timeline's empty state is one line: reason only, centred, with all transport controls hidden (AC 14).

**Standard loading state** (`st-loading`): the slot title stays; content is 4–8 skeleton rows (surface-2 bars, radius-xs, heights 12 and 8, pulse) plus one line of text saying what is loading (≤ 40 chars, AC 11). `aria-busy="true"` on the slot.

**Standard failure state** (`st-error`): like empty, with the alert icon in danger, title, body (what failed, what's not lost, what to do; ≤ 160), and **Try again** (primary when it's the only action).

### 4.2 Slot rules

1. A workspace fills slots; it never moves one, resizes it past its min and max, or replaces it (AC 14).
2. A slot a workspace doesn't use shows the standard empty state with its reason (AC 14).
3. **Presets** are `st-segmented` groups in the viewport toolbar, left to right. A workspace may add groups (max 4 groups before they collapse into a "View" menu at narrow widths). Presets are view settings: never undone, saved or counted (AC 16).
4. **Compare** is one toggle in the toolbar for every workspace, with 2 or 3 panes, each labelled, all in step (AC 17).
5. **Workspace actions:** the toolbar's right end may hold at most two workspace commands that don't change config values (for example S3 "Run capture set", S4 "Run gate"). They sit left of Compare as secondary buttons. Saving never goes here (AC 19).
6. The tuning panel component is shared; a workspace supplies only the values and their grouping (AC 18).
7. A layout that doesn't fit needs a decision first (AC 15).

### 4.3 How later rows fill it (AC 20)

| Row | Picker | List | Viewport (and compare) | Timeline | Tuning panel | Presets (toolbar) |
| --- | --- | --- | --- | --- | --- | --- |
| **S1 Characters** | Animals: Fox, Rabbit, Deer, Owlet | States of the animal | The animal on a stage. Compare: Saved \| Now | State playback | The animal's look values: Pose, Movement, Colour, Effects, Other | Light, Quality |
| **S2 Cameras** | Camera rigs: side-on, 35°/8°, 50°/20°, 60°/30°, aerial backburn, refuge inset | Animals in shot (multi-show toggles inside a single-choice "focus animal") | Terrain stretch with animals. Compare: up to 3 rigs side by side | The animals' state playback | Camera values for the picked rig | Light, Quality, Frame (phone, desktop aspect) |
| **S3 Captures** | Capture sets | Captures in the set (actor × state × light × tier × scale) | The selected capture. Compare: this run \| last run | Empty: "Captures don't play over time" [copy] | Capture settings, mostly read-only rows | Scale (1×, 2×), Quality. Action: Run capture set |
| **S4 Assets** | Authored assets (content IDs) | The asset's clips, matched to states | Compare: Procedural \| Authored, same light, camera and tier | Clip playback | Gate checks as read-only rows (budget vs measured, pass or fail) plus the asset's material look values | Light, Quality, Camera (S2 rigs). Action: Run gate |
| **S5 Fire and ground** | Scenes: fire front, burnt ground, terrain stretch | Fire stages (unburnt, catching, burning, burnt out) | The scene. Compare: Saved \| Now | Burn progression time | Fire, smoke, burnt ground and terrain look values | Light, Quality, Camera |

---

## 5. S1: the Characters workspace

The workspace's heading is a visually hidden `h1` "Characters" [copy]. Default context: Rabbit, Run, Calm, High, 1×, loop on, compare off.

### 5.1 Animal picker (Picker slot)

- `<div class="st-choicelist st-picker" role="radiogroup" aria-labelledby="st-picker-title">`, header "Animals" [copy ≤ 14] with count "4".
- Items `role="radio"`, in order Fox, Rabbit, Deer, Owlet (AC 21). Each 44 tall, full panel width, padding 0 12: silhouette (inline SVG 24×24, secondary) · name 13/500 primary · right-aligned unsaved badge.
- Unsaved badge `st-badge--changed`: 8 px changed dot + count 12/600 primary tabular; accessible text via the item's name: "Rabbit, 2 unsaved changes" [copy]. Hidden when 0.
- Selected (`aria-checked="true"`): selected-bg, 2 px accent bar on the left edge, name 600. Exactly one selected, except on first visit (none; the group still takes focus on its first item).
- Roving tabindex: one Tab stop; ↑/↓ move and select (selection follows focus, which changes the animal); Home/End jump (AC 100).
- **Changing animal** (AC 22): state kept if the new animal has it, else its first; time to 0; playing or paused kept; light, tier, speed, loop, compare and search kept (search re-runs). Viewport and tuning panel show their loading state until the actor is built (mockup: 600 ms simulated, labelled). Announce "Rabbit. Jump." [copy].

### 5.2 State list (List slot)

- `role="radiogroup"`, header "States" [copy] + count. Items `role="radio"`, 32 tall, padding 0 12: name 13/500 · right: kind mark 12 secondary, icon + word: "↻ Loop" or "→| Once" [copy ≤ 10] (AC 24).
- Order: Run, Jump, Wade, Huddle, Fear, Climb out, Cheer, then Shake dry when the API reports it (AC 23). Missing states are absent, never disabled.
- Selected: as the picker. Roving tabindex and arrows as the picker (AC 100).
- **Changing state** resets time to 0 and keeps play/pause (AC 25). Announce the state name.

### 5.3 Timeline (Timeline slot)

```
┌ st-timeline 96 ────────────────────────────────────────────────────────────┐
│ 8                                                                           │
│ [ scrubber: track, 0.1 s ticks, saved-free playhead  ················· ] 32 │
│ 4                                                                           │
│ [|◀][ ▶ ][▶|]  0.42 s / 0.80 s   Jump · plays once      Speed [1×|½×|¼×|⅒×]  [↻ Loop] 44 │
│ 8                                                                           │
└─────────────────────────────────────────────────────────────────────────────┘
```

Padding 0 12. Two rows (AC 26):

**Scrubber** `st-scrubber` (`role="slider"`, full width): track 6 px, radius-xs, track colour; played part track-fill; minor ticks every 0.1 s (1×4 px, secondary, 50% opacity) and major every 0.5 s (1×8 px); thumb 14 px circle (thumb colour) with a 1 px surface-0 ring; hit area 32 tall. `aria-valuemin=0`, `aria-valuemax={length}`, `aria-valuenow`, `aria-valuetext="0.42 seconds of 0.80"` [copy]. Drag, click on the track or keys pause playback and move time; release doesn't resume (AC 27). Keys: ←/→ one frame (1/60 s), Shift ±0.1 s, Home 0, End the end, PageUp/PageDown ±0.5 s.

**Controls row** (44 tall):
- Step back `|◀` 32×32, Play/Pause 44×44 (icon swaps; `aria-label` "Play"/"Pause", not `aria-pressed`), Step forward `▶|` 32×32. Stepping pauses first; clamps at 0; at the end clamps (loop off) or wraps to 0 (loop on) (AC 30).
- Time readout: mono 13 tabular, "0.42 s / 0.80 s", fixed width 120 so it never jumps (AC 26). Not live (the scrubber's value text covers it).
- Kind: 12 secondary "Jump · plays once" [copy ≤ 30] (hidden below 560 px timeline width).
- Spacer.
- Speed: label "Speed" 12 secondary + `st-segmented` radio group `1× ½× ¼× ⅒×`, each 36×28 (AC 28). Always visible: below 560 px width the group becomes a single `<select>` showing the current speed.
- Loop: toggle button `aria-pressed`, 28 tall, icon + "Loop" [copy]; on: selected-bg, accent inset border, 600 (AC 29).

**Playback rules** (AC 29): loop on: loops repeat; one-shots hold `--st-oneshot-hold` (0.5 s wall time, any speed) on the last frame, then restart. Loop off: one cycle or one play, then stop (on the last frame). Play while stopped at the end restarts from 0.

**Empty** (first visit): controls hidden; one line "Pick an animal to play its moves" [copy: empty.timeline ≤ 60].
**Loading:** controls shown, all disabled, scrubber track skeleton.

### 5.4 Tuning panel (Tuning panel slot)

**Anatomy, top to bottom** (scrolling body between a sticky header and a static footer):

```
┌ st-tuning (380) ─────────────────────────────┐
│ Tuning · Rabbit                48 values [⇤] │ header 36
│ [🔍 Search values            ] [×]          │ 40 (sticky)
│ [□ Changed only]     Arrange: [Body part ▾] │ 32 (sticky)
│ ≈ Ranges are first guesses. [About]         │ note, 1–2 lines
├──────────────────────────────────────────────┤
│ ▸ Pose                         12   ● 1     │ section header 36
│ ▾ Movement                     20           │
│    Ears                         4           │ part heading 28
│    ┌ value row ─────────────────────────┐   │
│    └────────────────────────────────────┘   │
│ ▸ Colour                        9           │
│ ▸ Effects                       7           │
├──────────────────────────────────────────────┤
│ Gameplay and sound aren't tuned here. […]   │ footer, 1–2 lines
└──────────────────────────────────────────────┘
```

**Header:** title "Tuning" 14/600 + animal name; value count 12 secondary tabular "48 values" from the snapshot (AC 35); collapse button.

**Search** `st-search` (`<input type="search">` in a `role="search"` wrapper, label "Search values" [copy] visually hidden, placeholder "Search by name" [copy ≤ 30]): height 32, surface-0 fill, border-control, search icon left, clear button (×, 24×24) right when non-empty. Mono? No: UI font. Matches label, key and prefix, case-insensitive substring, against the picked animal in the current grouping (AC 50). Results filter as you type (no debounce; the fox's 245 rows are pre-indexed). Total under the field, 12 secondary, right-aligned: "4 of 48" [copy]. Escape clears (AC 50); a second Escape leaves the field.

**Highlighting:** each match in a label or key is wrapped in `<mark class="st-hl">`: highlight-bg, primary text, 1 px underline in accent. Matching sections open (their open state is restored when search clears) and show a match count "3 matches" instead of the value count. Non-matching rows and empty parts hide.

**Filters row:**
- **Changed only** `st-check` (checkbox, 16 box with border-control, 24 hit area) (AC 49).
- **Arrange** `<select>` "Body part" / "Config name" [copy ≤ 14 each] (AC 36). Remembered as a view setting.

**Provisional note** `st-note--provisional` (AC 43): 12/16 secondary, ≈ icon, ≤ 140 chars [copy: tuning.provisionalNote], "About" disclosure for one more line. Always present while any shown row is provisional; not dismissible (it explains a mark on the rows).

**Sections** `st-section` (AC 34): an `h3` containing a `<button aria-expanded aria-controls>` 36 tall, surface-2 when hovered, sticky under the filters while scrolling its rows. Chevron (rotates 90° in `--st-dur-micro`) · name 14/600 · count 12 secondary · unsaved badge (dot + count). Order: Pose, Movement, Colour, Effects, Other; empty ones hidden. Collapsed by default; open state remembered per animal. Enter/Space toggle (AC 101).

**Body-part headings** `st-part`: `h4`, 28 tall, indent 12, 12/600 secondary, count, unsaved badge. Order: Head, Ears, Body, Legs, Tail, Wings, Whole animal. Not collapsible (one less thing to manage on 245 rows).

**Arrange by config name:** sections become key prefixes (`rabbitPose.ears`) in mono 13/500, sorted; no part headings; every row shows its key under the label without opening details. Same rows, same states.

**Footer** `st-tuning__footer`: 12 secondary, ≤ 100 chars [copy: tuning.footer] (PM §4.D, T-14), surface-1, top divider.

#### 5.4.1 Value row (`st-row`)

```
 gutter 12 │ label (wraps)                                  │ actions
     ●     │ Ear angle at rest, near ear                    │ [↺][ⓘ]
           │ [══════════●──────────────]  [  12.0 ] °   ≈   │
           │ Saved 8.0° · ⚠ Outside the usual range (0–30°) │
           │ ↳ Also changes: Deer, Owlet                    │
           │ (details) rabbitPose.ears.restNearDeg [Copy]   │
           │           note text…                           │
```

Grid: `grid-template-columns: 12px 1fr auto`. Padding 8 12 8 4 (the gutter sits inside the left padding). Min height 56 (AC 90 targets inside: 24). Rows are separated by 4 px of space, no lines. Hover: surface-2, radius-sm. Row is `role="group"` with `aria-labelledby` its label and `aria-describedby` its meta line.

| Part | Spec |
| --- | --- |
| **Gutter** | Changed dot (8 px, changed colour), aligned to the label's first line. Visually hidden text "Unsaved" [copy] beside it (AC 47) |
| **Label** `st-row__label` | 13/500 primary, wraps, never truncated (AC 37). At 380 the label column is ~270 px ≈ 40 chars per line, so a 54-char label takes 2 lines. Full text in the slider's accessible name |
| **Actions** `st-row__actions` | Reset `↺` 24×24, only on changed rows (AC 48), tooltip "Reset to saved (8.0°)" [copy ≤ 60]; Details `ⓘ` 24×24, `aria-expanded` (AC 37). 4 gap |
| **Slider** `st-slider` | `<input type="range">` styled: track 4 px, radius-xs; fill from min to value in track-fill; thumb 14 px circle with 1 px surface-0 ring; hit area 24 tall. When changed, a 2×12 tick in changed colour marks the saved value on the track. Snaps to step (AC 38) |
| **Number field** `st-field--num` | 72 wide (96 with no slider), 28 tall, mono 13 tabular, right-aligned, surface-0, border-control, radius-sm. Accepts a leading minus (AC edge cases) |
| **Unit** `st-row__unit` | 13 secondary, 24 wide, left-aligned: °, s, m, ×, %. Absent when the entry has none |
| **Provisional mark** `st-mark--provisional` | ≈ glyph 12 provisional colour, 16×24 target with tooltip "Usual range 0–30°, a first guess" [copy ≤ 60]; visually hidden text "range is a first guess" [copy] (AC 43). Disappears when `provisional: false` |
| **Meta line** `st-row__meta` | 12/16 secondary. Pieces joined by " · ": "Saved 8.0°" when changed (AC 47); out-of-range flag; read-only text |
| **Out-of-range flag** `st-mark--range` | Alert-triangle icon + "Outside the usual range (0–30°)" [copy ≤ 30 + range], warning colour; the number field gets a 1 px warning border; thumb pins to the nearer end with a 4×8 warning notch past it (AC 44) |
| **Shared line** `st-mark--shared` | Link icon + "Also changes: Deer, Owlet" [copy ≤ 30 visible + names] 12 secondary (AC 46) |
| **Details** `st-row__details` | Open: key in mono 12 primary (wraps on `.`, never cut, AC 37) + Copy button (24 tall, "Copy" → "Copied" with check for 2 s; announce "Key copied" [copy]); the registry note 12 secondary; "Usual range 0–30°" for rows with a range |

**Row kinds:**

| Kind | Control |
| --- | --- |
| Number with range | Slider + number field + unit (+ ≈) |
| Whole number (`int`) | Same; step 1; field rejects fractions (AC 39) |
| Number, no range | Number field (96) + unit; meta "No usual range set" [copy ≤ 30] |
| Number, min = max | Number field + unit; meta "Fixed at 0.5" [copy] |
| Angle (unit `rad`) | Shown, typed and stepped in degrees to 0.1°, unit "°"; saved in radians (AC 41) |
| Colour | Swatch button 32×24 (border-control, radius-sm) + hex field 88 wide mono uppercase `#RRGGBB` (AC 40). Changed: meta "Saved" + 12×12 saved swatch + hex |
| Read-only (`tunable: false`) | Value in mono 13 primary + unit; lock icon + "Read-only" [copy ≤ 30] in readonly colour; note always visible (not behind details); no slider, field, reset (AC 45). Details still offer key and Copy |

**Default step when the entry has none** (AC 38): the power of ten at or below (max − min) / 200. For example a 0.07–0.28 range steps by 0.001; a 0–30 range by 0.1. Degrees step 0.1° unless set. Display decimals = the step's decimals.

**Colour popover** `st-colorpop` (opens from the swatch; non-modal `role="dialog"` with name "Colour: {label}", 240 wide, surface-3, shadow-popover, radius-md): two swatches side by side 104×40 labelled "Saved" and "Now" (click Saved to go back), the native `<input type="color">` labelled "Pick a colour" [copy] as a full-width 32 tall button, and the hex field again. Live updates while picking; one undo step per committed change (the native `change` event). Escape closes and returns focus to the swatch.

**Input validation** (AC 42): commits on Enter or blur; Escape restores the value from before typing. Invalid text stays in the field; the field gets a danger border; an inline message `st-field__error` (12 danger, alert icon, ≤ 60 chars) appears under the control row, linked by `aria-describedby` and `aria-invalid="true"`. Kinds: number, whole number, hex, empty [copy: input.error.*]. Live value unchanged. Ctrl/⌘+S with an invalid field shows the error and doesn't open the preview.

**Shared values** (AC 46): the row shows under every animal it affects; one change; changed mark everywhere.

#### 5.4.2 Panel states (AC 52)

| State | What shows |
| --- | --- |
| Empty (no animal) | Header without count; search and filters disabled; `st-empty`: "Pick an animal to tune it" [copy] |
| Loading | Header + "Loading values…" [copy ≤ 40]; 8 skeleton rows; search disabled; `aria-busy` |
| Loaded | Sections collapsed, counts, note, footer |
| Searched, results | Matching sections open, marks, "4 of 48" |
| Searched, none | `st-empty` in the body: "No values match "ear"" [copy ≤ 40], body ≤ 120, "Clear search" button; then, if other animals match, a list of links "Deer has 3" [copy] which switch the picker (search kept) (AC 51) |
| Changed only, none | `st-empty`: "No changes for this animal yet" + "Show all values" button (AC 49) |
| All in Other | One section, Other, open by default, with a note "These values aren't sorted into body parts yet" [copy ≤ 120] |
| Load failure | `st-error` with Try again |

### 5.5 Light and quality presets (viewport toolbar)

`st-segmented` radio groups, each with a visible label (12 secondary) and `aria-labelledby`:
- **Light:** Calm (default), Fire-lit, Rain, Night (AC 55).
- **Quality:** High (default), Medium, Low (AC 56).

Segment: 28 tall, padding 0 10, 13/500 secondary; container surface-0 with border-control, radius-sm, 2 px inner padding. Selected: selected-bg, primary 600, 1 px accent inset border. Roving tabindex, arrows select (AC 100). Disabled on first visit with a tooltip "Pick an animal first" [copy ≤ 40] (`aria-disabled`, still focusable so the reason is reachable) (AC 9). Changing either keeps state, time and playback and applies to every pane (AC 55, 56).

### 5.6 Compare and the viewport

- **Compare** toggle (`aria-pressed`, 28 tall, compare icon + "Compare" [copy ≤ 12]) at the toolbar's right; C toggles it (AC 17).
- **Off:** one pane showing Now.
- **On (AC 53):** two equal panes, **Saved** left, **Now** right, 2 px surface-0 gap. Each pane has a label chip top-left (inset 8): overlay-chip, 12/600 primary, radius-sm, "Saved" / "Now" [copy ≤ 8]. Panes share state, time, speed, camera, light, tier and play in step. With no unsaved changes for this animal, a centred chip top-centre: "No changes yet: both views match" [copy ≤ 60].
- **"Saved" means the values in the game's files as loaded (or as of the last save)**, for the picked animal, including shared values.
- **Reset view** icon button 28×28 (target icon, tooltip "Reset view (0)" [copy]).
- **Viewport focus:** the whole viewport is one focus stop. Focused: inset focus ring (offset −4) and a key hint chip bottom-left: "←→↑↓ orbit · +− zoom · 0 reset" [copy ≤ 50] (AC 31). Camera is shared by panes.
- **Placeholder (mockups, AC 32):** inline SVG per pane: floor ellipse `#474747`, the animal silhouette (`#9a9a9a`, 40% of pane height), and an overlay-chip block top-left with 4 lines in 12 mono: animal · state, "t 0.42 s", light · tier, "camera: orbit 30° zoom 1.0". Bottom-centre chip: "Placeholder: the real 3D view arrives in S1" (fixed). Simulated orbit updates the camera line only.
- **First visit:** `st-empty` at 20 px: "Pick an animal to start" [copy] with a "Choose an animal" button that focuses the picker (AC 9).
- **Animal loading:** pane content fades to 40%, centred "Loading Rabbit…" [copy ≤ 40] (no spinner; a 2 px indeterminate bar at the pane's top edge in track-fill, static under reduced motion).
- **Reduced motion (AC 33):** paused on each visit and after each animal or state change, with a chip "Paused because your system reduces motion. Press Space to play." [copy ≤ 80].

---

## 6. Save and undo

### 6.1 Model

- **Live value:** what the studio shows and draws. **Saved value:** what the game's files held at load or last save.
- An unsaved change is a value whose live and saved values differ by more than 1e-9 (AC 60). Counts are of values, not edits (AC 59). A shared value counts once in totals and once under each animal it affects.
- Nothing is written until the save preview is confirmed (AC 83).

### 6.2 Unsaved indicators (AC 58)

| Level | Indicator |
| --- | --- |
| Row | Changed dot + hidden "Unsaved", "Saved 8.0°" in meta, saved tick on track |
| Body part, section | Dot + count |
| Animal picker | Dot + count, and in the item's accessible name |
| Workspace tab | Dot + count |
| Right panel strip (collapsed) | Dot + count |
| Top bar | The save state button |

**Save state button** (`st-savestate`, AC 61, 62). Its visible label **is** the save state, so the summary button and the save state are one control:

| State | Icon | Label [copy ≤ 22] | Colour | Opens summary |
| --- | --- | --- | --- | --- |
| All saved | check | "All saved" | secondary | Yes (empty state) |
| Unsaved | changed dot | "3 unsaved changes" | primary 600 | Yes |
| Saving | none (2 px bar under the label, static under reduced motion) | "Saving…" | secondary | No (disabled) |
| Saved | check in success | "Saved" (4 s, then All saved) | success | Yes |
| Save failed | alert in danger | "Save failed" | danger | Yes; the list keeps the failed values |

Button: 32 tall, padding 0 10, radius-sm, transparent; hover surface-2; caret after the label.

### 6.3 Unsaved summary (popover)

`st-summary`, `role="dialog"` (non-modal), `aria-labelledby` its title, anchored under the save state button, 400 wide, max height 60% of the window, surface-3, shadow-popover, radius-md. Opens on click or Enter; focus moves to the title; Escape or click outside closes and returns focus to the button (AC 62).

- Title "Unsaved changes" [copy] 14/600 + total.
- Groups by animal (`h3` 12/600 secondary), plus "Shared" for shared values. Each item (min 48 tall): label 13/500 (wraps), "8.0° → 12.0°" mono 13 (old in secondary, arrow, new in primary), out-of-range flag if any; actions **Show** (link-style button, picks the animal, opens the section, scrolls and focuses the row's control) and **Reset** (↺ 24×24).
- Footer (sticky): **Discard all** (danger text button, left) and **Save…** (primary, right).
- Empty: check icon, "Everything is saved" [copy ≤ 40], body ≤ 120.

**Discard all** (AC 63) opens a confirm `alertdialog` (440 wide): title "Discard 3 changes?" [copy ≤ 40], body ≤ 120 saying undo brings them back, buttons **Keep changes** (default focus) and **Discard 3 changes** (danger fill: danger with text-on-accent). Confirming is one undo step; toast "Discarded 3 changes" with **Undo** [copy].

### 6.4 Save preview (dialog)

Opens from **Save…** or ⌘S/Ctrl+S anywhere (AC 64). With no changes: Save… is `aria-disabled` with tooltip "Nothing to save yet" [copy ≤ 40]; ⌘S shows a 6 s toast "Nothing to save" and announces it (AC 64, U-13).

`st-dialog st-dialog--save`: modal `role="dialog"` `aria-modal="true"`, width 640 (min 480, max 720, max 90% of window), max height 80% with the list scrolling, surface-3, shadow-dialog, radius-lg, padding 24. Scrim behind. In over `--st-dur-layout`: fade + 8 px rise.

1. Title "Save 3 changes" [copy ≤ 40] 16/600.
2. Intro ≤ 160 [copy]: saving changes the game's files on this computer; nothing is committed.
3. List (`<table>`, caption visually hidden): columns Animal · Value · Saved → New. Mono for values. Out-of-range rows carry the flag. Shared values list "Shared" as animal.
4. **Show the code change** `<details>` (≤ 30): per value, key mono 12 and the before/after text from the dry run as a two-line diff (`−` line on danger-bg, `+` line on success-bg, mono 12, primary text, horizontally scrollable, never wrapped).
5. Actions, right-aligned: **Keep editing** (secondary) · **Save 3 changes** (primary, `--st-target-main` tall). Focus starts on the primary button.

### 6.5 Saving, success

- **Saving… (AC 66, 81):** the primary button shows "Saving…" with `aria-disabled`; all dialog actions disabled; the dialog is `aria-busy`; Escape is ignored; edits, undo and redo are blocked across the studio (their buttons `aria-disabled` with tooltip "Wait for the save to finish" [copy]).
- **Success (AC 67):** dialog closes; focus returns to the Save… button (now disabled) so focus is never lost; marks clear; Saved pane equals Now; save state "Saved"; toast and polite announcement "Saved 3 values to the game's files. They're not committed yet." [copy ≤ 90]. View, scroll and selection unchanged.

### 6.6 Failures

All inside the same dialog, which switches view (title and body change; the dialog keeps its focus trap). Each follows AC 108: what happened, what isn't lost, what to do.

| Failure | View | Actions |
| --- | --- | --- |
| **File changed on disk** (AC 68) | Title "Some values changed in the game's files" [copy ≤ 40]; intro ≤ 200. Table: Value · Loaded · On disk now · Yours · Choice. Choice per row: two-option radio group "Keep mine" / "Use the file's" [copy ≤ 24], none chosen at first. Above the table: "Keep mine for all", "Use the file's for all" (secondary). Non-conflicting values are listed below, collapsed: "4 other changes aren't affected" | **Back to preview** (primary), disabled with "Choose for 2 more values" [copy] until every row has a choice; **Keep editing**. Back returns to the preview with updated saved values for a fresh confirm |
| **Server unreachable** (AC 69) | Alert icon (danger), title "Couldn't reach the studio's server" [copy ≤ 40], body ≤ 160 (changes are still here, unsaved). `<details>` "For the owner" ≤ 100: `npm run studio` may have stopped | **Try again** (primary), **Keep editing** |
| **Unknown value** (AC 70) | Title ≤ 40; body ≤ 160; list of values the game no longer has (label, key mono) | **Discard these and save the rest** (primary), **Keep editing** |
| **Partial failure** (AC 71) | Title ≤ 40; two lists with icons: "Saved" (check, success) and "Not saved" (alert, danger) | **Try again** (for the not-saved ones; primary), **Keep editing** |

Save state reads "Save failed" for unreachable and partial; the assertive region announces the title.

### 6.7 Undo and redo

- **One step** (AC 74): a slider drag from press to release; consecutive arrow nudges on one row within 1 s (`--st-nudge-window`); a committed typed entry; one colour-picker commit; a reset; Discard all. View settings are never steps.
- **Buttons** name the next step: `aria-label` and tooltip "Undo: Rabbit, ear angle at rest, near ear" [copy ≤ 80] (AC 75).
- **After undo or redo:** polite announcement and a toast naming the value and animal. If it's on another animal, the toast has **Show**; the view never jumps (AC 75).
- **Limits** (AC 76, 78): 100 steps; the 101st drops the oldest silently. With nothing to undo, Undo is `aria-disabled` (still focusable) with tooltip "Nothing to undo" [copy]; the shortcut does nothing. Same for Redo. A new edit clears redo (AC 77).
- **Across save** (AC 79): history survives; undoing a saved edit makes it unsaved again.
- **In text fields** (AC 80): while a field has uncommitted text, ⌘Z is the browser's text undo; after commit it undoes the edit.
- **Blocked while saving** (AC 81).

### 6.8 Leaving

Switching animal, state, preset, compare, grouping, filter or workspace keeps changes (AC 82). Reload or close with changes triggers the browser's warning (AC 12, S1 only); the mockups show a note card in U-15. Nothing auto-saves (AC 83).

### 6.9 Toasts

`st-toast`: surface-4, radius-md, shadow-toast, padding 12, width 320–400, stacked bottom-right of the viewport, inset 12, newest at the bottom, max 3 (the oldest goes first). Icon · text 13 primary (≤ 90) · optional action (link-style button) · close 24×24. Stay 6 s, or 10 s with an action; hover or focus pauses the timer (AC 104). Enter: 200 ms fade + 8 px rise; exit 130 ms fade. Toasts are not live regions; the matching message goes to the live region once. Every toast action exists elsewhere (Show → summary; Try again → save preview; Undo → Undo button).

---

## 7. States

`—` means not applicable. Disabled controls use `aria-disabled="true"` and stay focusable when they need to explain why (Save…, Undo, Redo, presets on first visit); otherwise native `disabled`.

| Component | Default | Hover | Focus-visible | Active (pressed/selected) | Disabled | Loading | Empty | Error |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Primary button `st-btn--primary` | accent fill, text-on-accent 600 | accent-hover | ring, offset 2 | accent-active | surface-2 fill, disabled text | label "Saving…", disabled | — | — |
| Secondary button `st-btn` | transparent, border-control, primary text | surface-2 | ring | surface-3 | disabled text and border at 50% | — | — | — |
| Danger button `st-btn--danger` | danger fill, text-on-accent | `#ff928b` (text 8.68) | ring | `#f0625a` (text 5.88) | as primary | — | — | — |
| Icon button `st-iconbtn` | secondary icon, transparent | surface-2, primary icon | ring | surface-3 | disabled icon; tooltip with reason | — | — | — |
| Save state button | §6.2 | surface-2 | ring | surface-3, popover open (`aria-expanded`) | Saving… | Saving… bar | "All saved" | "Save failed", danger |
| Workspace tab | secondary 500 | primary | ring (inset −4) | primary 600, accent bar, `aria-current` | — | — | — | — |
| Picker item | primary 500 | surface-2 | ring (inset) | selected-bg, accent bar, 600 | first visit: none selected (not disabled) | skeleton silhouettes | — | — |
| State item | as picker | surface-2 | ring (inset) | as picker | — | skeleton rows | "Pick an animal" | panel error |
| Segmented option (presets, speed) | secondary 500 | primary text | ring around the option | selected-bg, accent inset border, 600 | disabled text; tooltip reason | — | — | — |
| Toggle (Loop, Compare) | secondary, icon + word | surface-2 | ring | `aria-pressed`: selected-bg, accent inset, 600 | disabled text | — | — | — |
| Checkbox (Changed only, single keys) | border-control box | box border primary | ring | accent fill, check in text-on-accent | 50% | — | — | — |
| Select (Arrange, speed at narrow) | surface-0, border-control | border primary | ring | open list surface-3 | disabled | — | — | — |
| Search field | surface-0, border-control, placeholder secondary | border primary | ring (field) | typing: clear button shows | disabled on first visit, loading | — | no results (panel) | — |
| Section header | surface-1 | surface-2 | ring (inset) | expanded chevron 90° | — | skeleton bar | hidden when empty | — |
| Slider `st-slider` | track, fill, thumb | thumb 16 px | ring around thumb, offset 2 | dragging: thumb 16, `cursor: grabbing` | read-only rows have none | skeleton | — | out of range: warning notch past the end |
| Scrubber | as slider, 6 px track | thumb 16 | ring around thumb | dragging pauses playback | first visit hidden; loading disabled | track skeleton | empty line | — |
| Number / hex field | surface-0, border-control, mono | border primary | ring | editing | read-only: none | — | — | danger border, `aria-invalid`, inline message; out of range: warning border |
| Colour swatch | swatch, border-control | border primary | ring | popover open | — | — | — | — |
| Row action (Reset, Details, Copy) | secondary icon | surface-3, primary icon | ring | Details: `aria-expanded`; Copy → "Copied" 2 s | Reset hidden unless changed | — | — | Copy failure: "Couldn't copy" [copy] |
| Value row | surface-1 | surface-2 | contains focus: no row ring (control has it) | — | read-only variant | skeleton | — | input error inside |
| Link-style button (Show, "Deer has 3") | accent text, underline on hover | underline | ring | accent-active | — | — | — | — |
| Panel resizer | 1 px gutter | 2 px accent line | ring (inset), 2 px accent line | dragging | — | — | — | — |
| Collapse / expand button | secondary icon | surface-2 | ring | — | — | — | — | — |
| Viewport | viewport-bg | `cursor: grab` | inset ring, key hint chip | orbiting: `grabbing` | — | "Loading Rabbit…" | first-visit empty | load failure `st-error` |
| Dialog | surface-3 | — | first control focused | — | actions disabled while saving | Saving… | — | failure views §6.6 |
| Popover (summary, colour) | surface-3 | items surface-4 | ring | — | — | — | empty state | — |
| Toast | surface-4 | timer paused | timer paused, ring on action | — | — | — | — | assertive message for failures |
| Conflict choice radio | border-control circle | border primary | ring | accent dot | — | — | none chosen | "Choose for N more values" |

---

## 8. Interaction and keyboard

### 8.1 Shortcuts (AC 98)

Shown with ⌘ on macOS and Ctrl elsewhere. Every shortcut is also in `aria-keyshortcuts` on its control.

| Zone | Key | Action |
| --- | --- | --- |
| Anywhere (modifier, work in fields too) | ⌘/Ctrl+Z | Undo (text undo while a field has uncommitted text) |
| | ⌘/Ctrl+Shift+Z, Ctrl+Y (Windows) | Redo |
| | ⌘/Ctrl+S | Commit the focused field if valid, then open the save preview (or "Nothing to save") |
| | ⌘/Ctrl+\\ | Collapse or expand both side panels |
| | F6 / Shift+F6 | Next / previous zone (§8.3) |
| | Escape | Close the top popover, dialog, overlay drawer or tooltip; in search, clear |
| Anywhere (single keys, not in a text field) | Space | Play / pause (not when focus is on a button, checkbox or option, where Space activates it) |
| | , and . | Step one frame back / forward |
| | [ and ] | Slower / faster speed |
| | L | Loop on / off |
| | C | Compare on / off |
| | / | Focus search |
| | ? | Shortcuts sheet |
| Viewport focused | ← → ↑ ↓ | Orbit (15° per press; Shift 45°) |
| | + / − | Zoom in / out |
| | 0 | Reset view |
| Slider focused | ← ↓ / → ↑ | −/+ one step |
| | Shift + arrow, PageDown/PageUp | −/+ ten steps |
| | Alt/Option + arrow | −/+ one tenth of a step (numbers only, not snapped; not for whole numbers) |
| | Home / End | Range min / max |
| Number field focused | ↑ / ↓ (with Shift, Alt as above) | Nudge and apply live, same undo burst rule |
| | Enter / Escape | Commit / restore |
| Scrubber focused | ← / →, Shift, Home/End, PageUp/PageDown | §5.3 |
| Choice groups | arrows, Home/End | Move and select (§8.4) |

**Not while typing.** One `keydown` listener on `document` ignores single-key shortcuts when the event target is an `input` (other than range, checkbox, radio), `textarea`, `select` or `[contenteditable]`, when a modifier other than Shift is held, or when `event.isComposing`. Modifier shortcuts always run. Single-key shortcuts can be turned off in the shortcuts sheet with a checkbox "Use single-key shortcuts" [copy ≤ 40] (WCAG 2.1.4); the setting is a view setting.

### 8.2 Tab order (AC 96)

Skip link → top bar (save state, undo, redo, Save…, shortcuts) → switcher tabs → left panel collapse → picker (one stop) → list (one stop) → left resizer → viewport toolbar (Light, Quality, workspace actions, Compare, Reset view) → viewport → timeline (scrubber, step back, play, step forward, speed, loop) → right resizer → tuning panel (collapse, search, clear, Changed only, Arrange, note's About, then each section header and, inside open sections, each row's slider, field, swatch, reset, details, copy) → footer. Toasts are reached by F6 when present (they are a zone while visible). No trap outside dialogs.

### 8.3 Zones and F6 (AC 97)

F6 cycles: top bar (lands on the save state) → left panel (selected animal) → viewport (the view) → timeline (play) → right panel (search) → toasts if any → top bar. Each zone shows the normal focus ring on its landing control.

### 8.4 Roving tabindex

Used for the picker, state list, each preset group, the speed group and the conflict choices (AC 100): `tabindex="0"` on the selected (or first) item, `-1` on the rest. Arrows move and select; selection follows focus (cheap view changes). Tab leaves the group.

### 8.5 Focus management

- **Dialogs** (save, discard, shortcuts) trap focus, start on the most useful action (save: primary; discard: Keep changes; shortcuts: the close button), close on Escape except while saving, and return focus to the opener (AC 95). If the opener no longer exists (Save… after success is disabled but still focusable), focus goes there anyway.
- **Popovers** move focus inside on open and return it on close.
- **Panel collapse** from its button: focus moves to the strip's expand button. From ⌘\\: focus stays put unless it was inside a collapsed panel, then it moves to the viewport. Expanding from the strip moves focus to the panel's landing control.
- **Show** (summary, toast, other-animal link): focus moves to the target row's first control, which scrolls into view with 48 px margin (smooth scroll only without reduced motion).
- **Section collapse** with focus inside a row: focus moves to the section header.
- **Search clear:** focus stays in the field.

### 8.6 Pointer details

Slider drag updates live on every `input` event (AC 38); one undo step on release. Click on the track jumps there (one step). Shift-drag on a slider: one tenth speed (fine). Scrubber drag pauses. Viewport drag orbits, wheel zooms, double-click resets. Tooltips show after 500 ms hover or at once on keyboard focus, and stay while hovered (WCAG 1.4.13); Escape dismisses.

---

## 9. Accessibility notes

### 9.1 Landmarks

`header[role=banner]` top bar; `nav` switcher; `section` left panel ("Animals and states" [copy]); `main` centre column (toolbar, viewport, timeline); `section` right panel ("Tuning" [copy]); `aside` mockup strip (mockups only, named "Mockup controls (not part of the studio)"). The timeline is a named `section`. The toast stack is a named `region` (AC 93).

### 9.2 Headings

`h1` Characters (visually hidden) → `h2` per slot title (Animals, States, Tuning; the viewport toolbar and timeline are named by `aria-label`) → `h3` tuning sections → `h4` body parts. Dialog titles are `h2` inside the dialog.

### 9.3 Live region messages (AC 103)

Polite unless noted. Never on each slider frame.

| Event | Message [copy ≤ 100] |
| --- | --- |
| Save state changes | "3 unsaved changes", "Saving…", "Saved 3 values. Not committed yet.", "All saved" is not announced |
| Save failure (assertive) | The failure view's title |
| Undo / redo | "Undid: Rabbit, ear angle at rest, near ear" |
| Search | "4 of 48 values match" after 500 ms without typing; "No values match" |
| Animal or state change | "Rabbit. Jump." |
| Load failure (assertive) | The failure title |
| Key copied | "Key copied" |
| Nothing to save | "Nothing to save" |
| Discard all | "Discarded 3 changes" |
| Compare on/off | "Comparing saved and now" / "Compare off" |

### 9.4 Sliders (AC 94)

Native `<input type="range">` with `aria-label` = the full label; `aria-valuetext` = value + spoken unit ("12.0 degrees", "0.35 seconds", "1.2 metres"); `aria-describedby` → the meta line, which holds the changed ("Unsaved; saved 8.0 degrees"), provisional ("range is a first guess"), out-of-range and shared texts. The number field has the same label with "value" appended visually hidden. Read-only rows have no slider; their value is text in the row group, with "Read-only" and the note.

### 9.5 Grouping: disclosure, not `role="tree"`

The tuning panel's animal → section → part hierarchy uses headings and disclosure buttons, not the ARIA tree pattern. A tree's items must be simple and non-interactive inside; each row here holds a slider, a field and buttons, which a tree would hide from Tab. Headings give screen-reader users the same hierarchy (h3/h4 navigation), and each section button exposes `aria-expanded` and controls its region (`role="region"`, `aria-labelledby` the heading). The picker supplies the "animal" level as a radio group.

### 9.6 Reduced motion

All `--st-dur-*` become 0; skeletons stop pulsing; indeterminate bars freeze; smooth scroll off; the viewport starts paused (§5.6). The game's own animation is never altered (AC 33).

### 9.7 Targets (WCAG 2.5.8, AC 90)

Minimum 24×24 everywhere (row actions, chevrons, clear, close, segments, checkboxes, the ≈ mark's hit area). **44×44** for play, Save…, undo, redo and picker items. State items are 32 tall full-width. Slider and scrubber hit areas are 24 and 32 tall over the full track.

### 9.8 Never colour alone (AC 87)

| Status | Non-colour signal |
| --- | --- |
| Unsaved | Dot shape + "Saved …" text + hidden "Unsaved" + counts |
| Out of range | Triangle icon + "Outside the usual range (…)" |
| Provisional | ≈ glyph + hidden text + panel note |
| Read-only | Lock icon + "Read-only" + no control |
| Error | Alert icon + message text + `aria-invalid` |
| Success | Check icon + "Saved" |
| Selected | Weight 600 + accent bar or inset border + `aria-checked`/`aria-current` |

### 9.9 Other

- Text zoom to 200% keeps all functions (§3.5; AC 91). The viewport and timeline use the 1.4.10 two-dimensional exception.
- Forced colours: focus uses `outline`, icons use `currentColor`, selected states add a border so they survive.
- Labels and keys up to 54 and 53 chars wrap; the full text is in the DOM, never only in a tooltip (AC 37).
- Viewport accessible name updates on animal, state, light and tier change (not on time) (AC 93).

---

## 10. Mockup screen list

Files under `studio/mockups/` (architecture §1). Every page loads `styles/tokens.css`, `styles/studio.css`, `scripts/mockup.js` and, where it shows values, `data/registry-sample.js`. States are set by a `?s=` query (so `index.html` links straight to them, ≤ 2 clicks, AC 109) and can be changed live from the **simulation strip**.

**Simulation strip** `st-mock` (AC 8, 111): fixed at the bottom of the window, below the shell (the shell's height shrinks by it), 32 tall, `--st-mock-bg` with a 2 px dashed `--st-mock-edge` top border, every label prefixed "Mockup:" [copy ≤ 30]. Collapses to a 24 px tab "Mockup controls". Controls: Visit (first / returning) · App (loading / failed / ready) · Animal loading · Panel (loading / failed / all in Other) · Next save (success / conflict / unreachable / unknown value / partial) · Undo history (normal / at limit / 100 steps) · Reduced motion (on/off) · Narrow note (show) · Saved value out of range on load · Panels (left / right / both collapsed) · Slot outlines (on/off) · Reset demo. Every simulated thing in the studio area also carries a "Simulated" tag (12, mock-edge colour on overlay-chip).

### 10.1 Pages

| File | What it is |
| --- | --- |
| `index.html` | Contents page (S-1): every item below as a link with one line on what to check, grouped as PM §8; plus the K-3 walk-through steps |
| `tokens.html` | Visual language specimen: type scale, spacing, colour roles with the §2.4 contrast tables, focus ring on each surface, icons, motion samples (supports AC 85–89 review) |
| `characters.html` | The Characters workspace: the shell and every S1 state, driven by `?s=` and the strip |
| `rows.html` | Value row specimen at real panel width: every row kind and state side by side, plus the K-2 focus gallery |
| `cameras.html` | Example S2 workspace (P-2), banner "Example: a later workspace, not built in S1" |
| `sizes.html` | Three scaled `<iframe>`s of `characters.html` at 1280×720, 1440×900 and 2560×1440, plus one at 1100×720 (narrow note), and the compare-on variants |

### 10.2 Coverage map (PM §8)

| PM item | Page and state |
| --- | --- |
| S-1 | `index.html` |
| S-2 | `characters.html?s=first-visit` |
| S-3 | `characters.html?s=app-loading` → strip "App: failed" (`?s=app-failed`); Try again returns to loading then ready |
| S-4 | `characters.html?s=returning` (Rabbit, Jump, Fire-lit, Low, compare on) |
| S-5 | `characters.html?s=collapsed-left`, `collapsed-right`, `collapsed-both`; strip Panels toggles; ⌘\\ works |
| S-6 | `sizes.html`; also resize `characters.html`; narrow note via `?s=narrow` |
| S-7 | `characters.html` (Characters only) and `characters.html?s=with-example` (adds the Cameras example tab) |
| S-8 | The strip on `characters.html` |
| P-1 | `characters.html?s=slots` (dashed outlines with slot names over each slot; strip toggle) |
| P-2 | `cameras.html` (three-pane compare on) |
| P-3 | `cameras.html?s=empty-slot` (Timeline showing the standard empty state "Captures don't play over time", labelled as an S3 example) |
| C-1 | `characters.html?s=fox`, `rabbit`, `deer`, `owlet` (picker clicks too) |
| C-2 | `characters.html?s=animal-loading` (strip "Animal loading") |
| C-3 | Click each state; `?s=state-cheer` etc.; marks in the list |
| C-4 | `?s=playing`, `paused`, `scrubbing`, `stepped` |
| C-5 | Speed group; `?s=speed-quarter` etc. |
| C-6 | Loop toggle; `?s=oneshot-end` (Jump, loop off, stopped on last frame) |
| C-7 | `?s=viewport-focus` (focused, key hint shown) |
| C-8 | `?s=reduced-motion` (strip "Reduced motion") |
| C-9 | Preset clicks; the placeholder names each combination |
| T-1 | `?s=sections` (collapsed) and `?s=section-open` (Movement open with part headings) |
| T-2 | `?s=fox-scale` (Fox, largest section open) |
| T-3 | `?s=config-names` |
| T-4 | `rows.html#kinds` (number, whole number, colour with popover open, no-range, min = max, angle, read-only, shared); also live in `characters.html` |
| T-5 | `rows.html#details` (key, note, Copied) |
| T-6 | `?s=sections` (note + ≈ on rows) |
| T-7 | `rows.html#editing` (dragging, nudged, typed) and live on `characters.html` |
| T-8 | `rows.html#errors` (number, whole number, hex, empty) |
| T-9 | `rows.html#range`; `?s=out-of-range-load` (strip toggle) |
| T-10 | `rows.html#changed`; live reset on `characters.html?s=unsaved` |
| T-11 | `?s=changed-only` and `?s=changed-only-none` |
| T-12 | `?s=search-ear`, `?s=search-none` (with "Deer has 3"), `?s=search-2d`; Escape clears |
| T-13 | `?s=panel-loading`, `?s=panel-failed`, `?s=all-other` |
| T-14 | Footer visible on every loaded panel |
| V-1 | `?s=compare-changes`, `?s=compare-match` |
| V-2 | `sizes.html#compare-1280` |
| V-3 | `?s=compare-off` |
| U-1 | `?s=unsaved` (3 changes: 1 Rabbit, 1 Deer, 1 shared) |
| U-2 | `?s=summary-open`, `?s=summary-empty` |
| U-3 | `?s=discard-confirm`; confirm, then Undo restores |
| U-4 | `?s=undo-named` (tooltip shown); `?s=undo-other-animal` (toast with Show) |
| U-5 | `?s=undo-empty`, `redo-empty`, `redo-cleared`, `history-full` (strip "Undo history") |
| U-6 | `?s=save-preview` and `?s=save-preview-code` (disclosure open, an out-of-range row) |
| U-7 | `?s=saving` |
| U-8 | `?s=save-success` |
| U-9 | `?s=conflict`, `conflict-chosen`, then Back to preview |
| U-10 | `?s=unreachable` |
| U-11 | `?s=unknown-value` |
| U-12 | `?s=partial` |
| U-13 | `?s=nothing-to-save` (press ⌘S: toast) |
| U-14 | `?s=undo-after-save` |
| U-15 | `?s=leave-note` (a note card: "S1 adds the browser's leave-page warning") |
| K-1 | `?s=shortcuts` (sheet open), single-key checkbox off |
| K-2 | `rows.html#focus` (`?focus=all` draws the ring on one of every control type) |
| K-3 | `characters.html?s=first-visit` with the steps listed on `index.html` |
| K-4 | Any page; F6 |
| K-5 | `?s=toast-show` (a toast with Show, focused and paused) |

---

## 11. Text slots and maximum lengths

Final strings come from `copy.md`. Lengths are characters; at 13 px the UI stack averages about 6.6 px per character.

| Slot | Max | Overflow |
| --- | --- | --- |
| App name | 20 | Never wraps |
| Workspace tab | 16 | Never wraps |
| Save state | 22 | Never wraps |
| Top-bar tooltips | 60 | — |
| Undo/redo tooltip and name | 80 | Wraps in tooltip (max 320 wide) |
| Slot titles (Animals, States, Tuning) | 14 | — |
| Loop / once marks | 10 | — |
| Timeline kind line | 30 | Hidden below 560 px |
| Timeline accessible names | 30 | — |
| Preset group label | 14 | Hidden visually at narrow widths |
| Compare label / pane labels | 12 / 8 | — |
| Panes-match note | 60 | — |
| Compare room hint | 50 | — |
| Section / part names | 12 / 14 | — |
| Value label | 54 | Wraps (2 lines at 380) |
| Key | 53 | Wraps at `.` |
| Row marks visible / accessible | 30 / 120 | — |
| Provisional note | 140 | Wraps |
| Panel footer | 100 | Wraps |
| Inline input errors | 60 | Wraps |
| Search placeholder | 30 | — |
| Empty states: title / body / action | 40 / 120 / 20 | Wraps |
| Loading lines | 40 | — |
| Load failure: title / body / action | 40 / 160 / 20 | — |
| Save preview: title / intro / disclosure / actions | 40 / 160 / 30 / 24 | — |
| Save success | 90 | — |
| Conflict: title / intro / columns / actions | 40 / 200 / 20 / 24 | — |
| Unreachable, unknown, partial: title / body / owner hint | 40 / 160 / 100 | — |
| Discard confirm: title / body / actions | 40 / 120 / 20 | — |
| Narrow note | 100 | — |
| Viewport key hint | 50 | — |
| Reduced-motion chip | 80 | — |
| Toast text | 90 | Wraps |
| Mockup strip labels | 30 | — |
| Shortcuts: zone heading / description | 20 / 50 | — |
| Announcements | 100 | — |
| Example banner | 80 | — |

---

## 12. For the owner to decide

1. **Save state and summary are one control** (§6.2): the button's label is the save state ("3 unsaved changes"), and it opens the summary. AC 2 lists them as two items; one control avoids showing the same count twice. Default: one control.
2. **Accent blue `#6ea8ff`** (§2.4), not the game's amber or teal. Default: blue.
3. **Alt/Option + arrow fine step** (a tenth of a step, unsnapped) goes beyond AC 38. Default: include.
4. **Below 1024 px the side panels become overlays** (§3.5). AC 6 only asks that they be collapsible. Default: overlays.
5. **Workspace actions** in the viewport toolbar (§4.2 rule 5) for S3 "Run capture set" and S4 "Run gate". The pattern otherwise has no place for commands. Default: allow up to two.
6. **Every row shows ≈ today**, because every range is provisional (AC 43). It is kept quiet (secondary grey, one glyph). Alternative: hide row marks while every row in view is provisional and rely on the note.
7. **Viewport grey `#3a3a3a`** is a starting point; S1 should check it by eye against Night and Fire-lit and change only the token.
