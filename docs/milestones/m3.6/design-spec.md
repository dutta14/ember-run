# Ember Run — M3.6 Design Spec: Minimal title screen

Follows [`architecture.md`](architecture.md) and [`pm-spec.md`](pm-spec.md). Strings are in [`copy.md`](copy.md). Every token is an existing variable in `src/index.css` unless it's marked **new (local)**, which means a custom property scoped to `.title` in `title.css`. Class prefix: `.title-`.

The idea is one centred column over the live forest, with a single warm point of focus: the logo, then the name, then the prompt. Everything else sits at the volume of a footnote.

---

## 1. Component hierarchy

```html
<main class="title" aria-labelledby="title-name">
  <div class="title-scrim" aria-hidden="true"></div>

  <div class="title-col" inert={titleSettingsOpen}>
    <EmberLogo class="title-logo" />                    <!-- <svg aria-hidden="true" focusable="false"> -->

    <h1 id="title-name" class="title-name">Ember Run</h1>
    <p class="title-tagline">Outrun the fire. Bring them home.</p>

    <button type="button" class="title-prompt" aria-busy={pending || undefined}>
      <span class="title-prompt-label">Press Enter to play</span>   <!-- or "Tap to play", or the loading label -->
    </button>

    <ul class="title-links" role="list">
      <li class="title-link-item">
        <button type="button" class="title-link" aria-expanded="false" aria-controls="title-howto"
                aria-disabled={pending || undefined}>How to play</button>
        <!-- flyout comes right after its trigger in the DOM, so Tab goes from the trigger into it -->
        <section id="title-howto" class="title-flyout" aria-labelledby="title-howto-heading" hidden>
          <button type="button" class="title-flyout-close" aria-label="Close how to play">
            <Icon name="close" size={20} />
          </button>
          <h2 id="title-howto-heading" class="title-flyout-heading">How to play</h2>
          <ol class="title-howto-list"> 4 × <li> </ol>
          <h3 class="title-flyout-subheading">Controls</h3>
          <ul class="title-controls-list" aria-hidden="true">   <!-- title.controls.* split on " · " -->
            <li><KbdText text="→ push" /></li> …
          </ul>
          <p class="sr-only">{title.controls.kbd.sr | .touch.sr}</p>
        </section>
      </li>
      <li class="title-link-item">
        <button type="button" class="title-link" aria-haspopup="dialog">Settings</button>
      </li>
      <li class="title-link-item">
        <button type="button" class="title-link" aria-expanded="false" aria-controls="title-goals"
                aria-label="Goals, 2 of 3 done" data-complete="false">
          Goals <span class="title-link-count">2/3</span>
          <!-- when complete: <Icon name="star" size={14} class="title-link-star" /> before the count -->
        </button>
        <section id="title-goals" class="title-flyout title-flyout--goals" aria-labelledby="obj-heading" hidden>
          <button type="button" class="title-flyout-close" aria-label="Close goals"> … </button>
          <Objectives objectives={…} headingId="obj-heading" class="title-goals-obj" />
        </section>
      </li>
    </ul>

    <p class="title-best">Best: <span class="title-best-num">4,151</span></p>   <!-- only when bestScore > 0 -->
  </div>

  <div class="title-sheet-backdrop" aria-hidden="true"></div>   <!-- sheet layouts only, while a flyout is open -->
  <p class="title-storage" role="note"> … </p>                  <!-- unchanged, when !storageOk -->
  <TitleSettingsDialog />                                        <!-- unchanged -->
</main>
```

Notes:
- **Separators are CSS, not markup.** Draw the dots with `.title-link-item + .title-link-item::before { content: "·" }`, so screen readers hear "list, 3 items" with no stray punctuation.
- **`Icon name="close"` is new.** Add it to `src/iconPaths.ts`: two strokes, `M6 6 18 18 M18 6 6 18`, at stroke-width 2 with round caps, in the same style as `check`.
- **Controls as a list.** The visible controls string is split on `" · "` into list items, so each control sits on its own line inside the flyout. The string in `copy.ts` doesn't change.
- **Objectives inside the Goals flyout** keep their own `<section>` and `<h2>`. The flyout's `aria-labelledby` points at that `h2`.

---

## 2. Layout and type

### 2.1 The column

- `.title` is `display: grid; place-items: center`, with padding `max(24px, var(--safe-t)) max(16px, var(--safe-r)) max(24px, var(--safe-b)) max(16px, var(--safe-l))`, and `overflow-y: auto`.
- `.title-col` has `display: flex; flex-direction: column; align-items: center; text-align: center` and `width: min(640px, 100%)`.
- **Optical centre:** apply `transform: translateY(-3vh)` (or `margin-bottom: 6vh`) so the wordmark sits slightly above the true middle. Text that's exactly centred reads as sagging. The PM's ±4 px centring check is horizontal only.
- Keep the existing `title-in` entrance (450 ms, `--ease-out`, rises 12 px) on `.title-col`.

### 2.2 Vertical rhythm (≥ 768 px)

| From → to | Gap |
| --- | --- |
| logo → wordmark | 20px |
| wordmark → tagline | 16px |
| tagline → prompt | 48px (`--sp-12`) |
| prompt → link row | 24px (`--sp-6`) |
| link row → best | 12px (`--sp-3`) |

Below 768 px the 48 becomes 40, and in short landscape (§5) everything tightens.

### 2.3 Type scale

**new (local)** `--title-wordmark` sets the wordmark size per breakpoint (§5). The global `--fs-display` stays as it is, for other screens.

| Element | Size | Weight | Line-height | Tracking | Colour | Notes |
| --- | --- | --- | --- | --- | --- | --- |
| Wordmark `.title-name` | `--title-wordmark`: 72 / 60 / 48 / `clamp(30px, 9.2vw, 40px)` | 300 | 1 | `--ls-display` (0.24em) | `--c-ink` | Uppercase, `white-space: nowrap`, `text-shadow: 0 2px 24px rgba(0,0,0,.35)`. **Fix the centring:** letter-spacing adds trailing space after the final N, so add `padding-left: 0.24em` (equal to the tracking) to keep the visible glyphs centred. |
| Tagline | 20 (`--fs-20`) ≥ 768, 16 (`--fs-16`) below | 500 | 1.4 | 0 | `--c-ink-2` | `text-shadow: 0 1px 12px rgba(0,0,0,.4)`, `max-width: 32ch`, `text-wrap: balance` |
| Prompt label | 22px ≥ 768, 20 (`--fs-20`) below | 600 | 1.2 | `--ls-button` (0.04em) | `--c-ink` | `white-space: nowrap` |
| Link | 16 (`--fs-16`) ≥ 480, 14 (`--fs-14`) below | 600 | 1.2 | 0 | `--c-ink-2` | The count uses `tabular-nums` |
| Best | 14 (`--fs-14`) | 600 | 1.4 | 0 | `--c-ink-2`, with the number in `--c-ink` at 700 and `tabular-nums` | Unchanged from today apart from centring |

### 2.4 Play prompt

- `.title-prompt` uses `display: inline-flex; align-items: center; justify-content: center`, with `min-height: 56px`, `min-width: 240px` (≥ 480 px), `padding: 0 32px` and `border-radius: var(--r-pill)`.
- **Backing:** **new (local)** `--title-prompt-bg: rgba(13, 22, 28, 0.6)`, which is `--c-plate-solid` at 60%. Add `backdrop-filter: var(--blur-plate)` and a `1px solid var(--c-line)` border. The backing is what keeps the pulsing text above 4.5:1 at its dimmest (§6).
- It's deliberately **not** the amber primary button. The minimal look is light text on a dark pill, and the logo carries the warmth. Amber text at 55% opacity would also fail contrast (3.8:1).
- **Pulse:** the animation is on `.title-prompt-label`, not the pill, so the border and backing stay steady.

```css
@keyframes title-pulse { 0%, 100% { opacity: 1; } 50% { opacity: 0.55; } }
.title-prompt-label { animation: title-pulse 2.4s var(--ease-in-out) infinite; }
.title-prompt:hover .title-prompt-label,
.title-prompt:focus-visible .title-prompt-label,
.title-prompt[aria-busy="true"] .title-prompt-label { animation: none; opacity: 1; }
.app[data-reduced-motion="true"] .title-prompt-label { animation: none; opacity: 1; }
```

`data-reduced-motion` already follows the OS preference by default, so no separate media query is needed.

### 2.5 Link row

- `.title-links` uses `display: flex; flex-wrap: wrap; justify-content: center; align-items: center; column-gap: 4px; row-gap: 0`.
- `.title-link`: `min-height: 44px`, `padding: 0 12px`, transparent, no border, `border-radius: var(--r-md)` (for the focus ring shape), `color: var(--c-ink-2)` and `text-underline-offset: 4px`.
- Separator: a `·` in `--c-ink-2` at `opacity: .6`, 16px, aligned to the text baseline, with no hit area.
- **Goals when complete** (`data-complete="true"`): the count turns `--c-accent` and a 14 px `star` icon in `--c-accent` sits 4 px before it.
- **Open trigger** (`aria-expanded="true"`): `color: var(--c-ink)` with a 2 px underline in `--c-accent`, so the trigger visibly owns its flyout.
- **Disabled while pending** (`aria-disabled="true"`): `opacity: .5`, `cursor: default`, no hover.

### 2.6 Best

`margin-top: 12px`. When `bestScore === 0` it isn't rendered, so it leaves no gap.

---

## 3. EmberLogo

`src/ui/EmberLogo.tsx` is an inline SVG with `viewBox="0 0 24 24"`, `aria-hidden="true"` and `focusable="false"`, wrapped in `<span class="title-logo">` (the glow layer lives in the wrapper).

### 3.1 Shape

It's a single upright flame with a smaller tongue licking up on its left, plus a teardrop core of hotter light low in the body. It's built from two closed paths.

**Outer flame** (the body). Its tip is at (12, 2.5) and leans slightly right. The base is a round bowl with radius 7 centred at (12, 15.2), so it's 14 wide from x 5 to 19, with its bottom at y 22. A notch at (9.5, 13.2) splits off the left tongue, whose peak is at about (7.5, 9.9):

```
M12 2.5
c.6 2.9 2.6 4.6 4.3 6.5            right shoulder
c1.6 1.8 2.7 3.8 2.7 6.2           down to the bowl
A7 7 0 0 1 12 22                   right half of the bowl
a7 7 0 0 1 -7 -6.8                 left half of the bowl
c0-2.2 1-4 2.5-5.3                 up to the left tongue's peak
c.2 1.6.9 2.7 2 3.3                into the notch
c-.4-3.6.6-7.6 2.5-10.7Z           back up to the tip
```

**Inner core.** A teardrop with its tip at (12, 12.5) and a round base of radius 2.8 centred at (12, 17.2), with its bottom at y 20:

```
M12 12.5
c1.4 1.5 2.8 2.9 2.8 4.7
A2.8 2.8 0 0 1 12 20
a2.8 2.8 0 0 1 -2.8 -2.8
c0-1.6 1.2-3.1 2.8-4.7Z
```

### 3.2 Colour (palette only)

- **Outer:** a `linearGradient` from bottom (`y1=22`) to top (`y2=2.5`) in `userSpaceOnUse`. The stops are `--c-heat` `#ffa057` at 0, `--c-ember` `#ffb36b` at 0.55 and `--c-accent` `#ffc27a` at 1. It's hottest at the base and dawn amber at the tip.
- **Core:** a `radialGradient` centred at (12, 17.4) with r 3.4. The stops are `--c-focus` `#fff3d6` at 0 and `--c-heat-warn` `#ffd089` at 1. This is the "inner hot core".
- Use the hex values in the SVG stops, with the variable names in a comment. CSS variables inside `<stop>` work in browsers, but not in the favicon.
- Gradient IDs must be unique per instance. Use Solid's `createUniqueId()`.
- **Favicon** (`public/favicon.svg`): the same two paths with flat fills, `#ffa057` outer and `#fff3d6` core, on a transparent background. At 16 px the gradient turns to mud, so flat is clearer.

### 3.3 Size

| Viewport | Box |
| --- | --- |
| ≥ 480 px wide | 44×44 |
| < 480 px wide | 36×36 |
| short landscape (§5) | 32×32 |

### 3.4 Glow and flicker

- **Glow layer:** `.title-logo::before` is positioned absolutely at `inset: -40%`. It's a `radial-gradient(circle, rgba(255,160,87,.45) 0%, rgba(255,160,87,0) 65%)` (`--c-heat` at 45%) and sits behind the SVG (`z-index: -1` inside an `isolation: isolate` wrapper).
- **Flicker:** it only animates `opacity` and `transform`, which are compositor-only. Its rhythm is irregular, so it never reads as a metronome next to the prompt's steady 2.4 s pulse.

```css
@keyframes ember-glow {
  0%, 100% { opacity: .55; transform: scale(1); }
  17%      { opacity: .75; transform: scale(1.06); }
  31%      { opacity: .50; transform: scale(.98); }
  54%      { opacity: .70; transform: scale(1.04); }
  72%      { opacity: .58; transform: scale(1); }
  86%      { opacity: .68; transform: scale(1.03); }
}
@keyframes ember-core {
  0%, 100% { opacity: 1;   transform: scaleY(1); }
  23%      { opacity: .82; transform: scaleY(.95); }
  48%      { opacity: .95; transform: scaleY(1.02); }
  77%      { opacity: .86; transform: scaleY(.97); }
}
.title-logo::before { animation: ember-glow 3.6s linear infinite; }
.title-logo .ember-core { transform-origin: 12px 20px; transform-box: view-box; animation: ember-core 2.9s var(--ease-in-out) infinite; }
.app[data-reduced-motion="true"] .title-logo::before,
.app[data-reduced-motion="true"] .title-logo .ember-core { animation: none; }
```

Under reduced motion, the glow rests at opacity .6 with no scale, and the core rests at opacity 1.

---

## 4. Flyouts

### 4.1 Popover (≥ 480 px wide and ≥ 480 px tall)

- **Position:** `.title-link-item` is `position: relative`. The flyout is `position: absolute; top: calc(100% + 12px); left: 50%; transform: translateX(-50%)`. If that would cross the viewport edge, which can happen with the right-hand Goals link, JS clamps it by setting `--flyout-shift`, so the flyout stays at least 16 px inside the edge. The caret keeps pointing at the trigger.
- **Size:** How to play is `width: 360px`. Goals is `width: 320px`. Both have `max-width: calc(100vw - 32px)` and `max-height: calc(100dvh - <trigger bottom> - 28px)`, with `overflow-y: auto` and `overscroll-behavior: contain`. A popover never flips above its trigger, because then it would cover the prompt.
- **Surface:** `background: var(--c-panel)`, `backdrop-filter: var(--blur-plate)` (use `--c-plate-fallback` when that's unsupported), `border: 1px solid var(--c-line)`, `border-radius: var(--r-lg)`, `box-shadow: var(--shadow-panel)`, `padding: 20px 24px 24px` and `text-align: left`.
- **Caret:** a 12×12 square rotated 45°, centred on the trigger and pushed up by 6 px, with the same background and only its top and left borders drawn in `--c-line`.
- **Close button:** `.title-flyout-close` is 44×44, `position: absolute; top: 6px; right: 6px`, transparent, `--c-ink-2` (turns `--c-ink` on hover), `border-radius: var(--r-md)` and a 20 px icon. The heading gets `padding-right: 40px` so it never runs under the button.
- **Heading:** `.title-flyout-heading` reuses the `.obj-heading` overline style: 13px, weight 700, uppercase, `--ls-overline`, `--c-ink-2`.
- **Steps:** `.title-howto-list` has `margin-top: 12px`, `padding-left: 1.3em`, gap 8px, and text at 15px/1.5 weight 500 in `--c-ink`. The markers are `--c-accent` at weight 700.
- **Controls:** a 1px `--c-line` divider (`margin: 16px 0`) first. `.title-flyout-subheading` is styled like the heading. `.title-controls-list` has no bullets, gap 6px and 14px/1.9 text in `--c-ink-2`. `.hud-kbd` inside is `--c-ink`.
- **Goals:** inside the flyout, `.title-goals-obj` gets `padding: 0; background: none; box-shadow: none`. The complete state's inset accent ring moves to the flyout: `.title-flyout--goals:has(.obj[data-complete="true"]) { box-shadow: inset 0 0 0 1.5px var(--c-accent), var(--shadow-panel); }`.

### 4.2 Bottom sheet (`(max-width: 479px), (max-height: 479px)`)

- **Position:** the flyout becomes `position: fixed; left: 0; right: 0; bottom: 0`, with no transform (beyond the motion below) and no caret. Use `width: auto` with `max-width: 560px` and `margin: 0 auto`, so in landscape it's a centred card rising from the bottom.
- **Size:** `max-height: min(70dvh, 560px)` in portrait and `85dvh` in landscape, with `overflow-y: auto`.
- **Shape:** `border-radius: var(--r-xl) var(--r-xl) 0 0`. Bottom padding is `calc(24px + var(--safe-b))`, sides 20px and top 12px.
- **Grabber:** a decorative handle, 36×4, `--c-line-strong` at opacity .5, `border-radius: var(--r-pill)`, centred, with 12px below it. It's visual only. There's no drag-to-dismiss in M3.6.
- **Surface:** `background: var(--c-panel)`, `--shadow-panel`, `z-index: var(--z-dialog)`.
- **Backdrop:** `.title-sheet-backdrop` is fixed at `inset: 0` with `background: rgba(8, 12, 15, .4)` (`--c-scrim` at a lighter alpha) and `z-index: calc(var(--z-dialog) - 1)`. A tap on it closes the sheet and is swallowed, so it can't fall through to the prompt and start a run.
- **Focus:** when the sheet opens because the player activated a trigger, focus moves to the sheet heading (`tabindex="-1"`), since the trigger is now hidden behind the sheet. On first-launch auto-open, focus stays on the prompt (PM §4).

### 4.3 Motion

| Transition | Properties | Duration | Easing |
| --- | --- | --- | --- |
| Popover in | opacity 0→1, `translateY(-4px)`→0, `scale(.98)`→1 (origin: caret) | `--dur-short` (200ms) | `--ease-out` |
| Popover out | opacity 1→0, `translateY(-2px)` | `--dur-micro` (120ms) | `--ease-in` |
| Sheet in | `translateY(100%)`→0; backdrop opacity 0→1 | `--dur-med` (300ms) | `--ease-out` |
| Sheet out | `translateY(100%)`; backdrop opacity 1→0 | `--dur-short` (200ms) | `--ease-in` |
| Link colour on hover/open | color | `--dur-micro` | `--ease-out` |

Under reduced motion there are no transforms. Opacity only, and the existing `.app[data-reduced-motion]` overrides already shrink the durations. Swapping between popover and sheet on resize happens instantly, with no animation.

---

## 5. Responsive

| Breakpoint | Logo | Wordmark | Tagline | Tagline→prompt | Prompt | Links | Flyout |
| --- | --- | --- | --- | --- | --- | --- | --- |
| ≥ 992 | 44 | 72px | 20px | 48 | 22px, min-w 240 | 16px | popover |
| 768–991 | 44 | 60px | 20px | 48 | 22px, min-w 240 | 16px | popover |
| 480–767 | 44 | 48px | 16px | 40 | 20px, min-w 240 | 16px | popover |
| < 480 | 36 | `clamp(30px, 9.2vw, 40px)` | 16px | 40 | 20px, `width: min(100%, 320px)` | 14px, may wrap to 2 centred lines | sheet |
| short landscape (`max-height: 479px`) | 32 | 36px | 16px | 20 | 18px, height 48 | 14px | sheet |

- **Short landscape gaps:** logo→wordmark 12, wordmark→tagline 8, prompt→links 12, links→best 4.
- **Fitting at 320 px:** the wordmark's 30px × 9 glyphs (about 0.68em advance + 0.24em tracking) plus 0.24em of padding comes to about 255 px, which fits in the 288 px column.
- **Touch controls** only render while `screen === 'playing'`, so the title can't overlap them. Safe-area padding on `.title` keeps content clear of notches and the home indicator.
- **Storage note:** it's fixed bottom-centre: `left: 50%; transform: translateX(-50%)`, with `bottom: max(16px, var(--safe-b))` and `max-width: calc(100vw - 32px)`. At heights under 600, it moves into the flow below Best (`position: static; margin-top: 16px`), so it never covers the link row. It's hidden behind the sheet backdrop while a sheet is open, which is acceptable.

---

## 6. Scrim and contrast

The old scrim was a left-to-right gradient for a left column. It's replaced by a centred ellipse that's darkest behind the text:

```css
.title-scrim {
  position: fixed; inset: 0; pointer-events: none;
  background:
    radial-gradient(ellipse 60% 55% at 50% 47%,
      rgba(13, 22, 28, .78) 0%, rgba(13, 22, 28, .78) 45%, rgba(13, 22, 28, .45) 80%, rgba(13, 22, 28, .25) 100%),
    linear-gradient(180deg, rgba(13, 22, 28, .15), rgba(13, 22, 28, .35));
}
@media (max-width: 767px) {
  .title-scrim { background: linear-gradient(180deg, rgba(13,22,28,.55), rgba(13,22,28,.78) 35%, rgba(13,22,28,.78) 70%, rgba(13,22,28,.6)); }
}
```

The core of the ellipse is alpha .78 or more, and it covers the whole column at every breakpoint (the column is ≤ 640 wide, while the ellipse's flat core is 54% of the viewport width, or ≥ 535 px at 992). The contrast numbers below are worst-case, assuming the scene behind is **pure white** (the brightest dawn sky is about `#c8d8e0`, which scores higher):

| Text | On | Ratio (white backdrop) | Ratio (sky `#c8d8e0`) |
| --- | --- | --- | --- |
| Wordmark / Best number, `--c-ink` | scrim .78 | 7.97:1 | 9.19:1 |
| Tagline / links / Best label, `--c-ink-2` | scrim .78 | 5.16:1 | 5.94:1 |
| Prompt, `--c-ink` at full opacity | scrim .78 + pill .6 | 12.65:1 | 13.27:1 |
| Prompt, `--c-ink` at **0.55** (bottom of the pulse) | scrim .78 + pill .6 | **4.91:1** | 5.04:1 |
| Flyout text, `--c-ink` / `--c-ink-2` | `--c-panel` (.90) | > 9:1 / > 6:1 | |

- **Don't lower the scrim's core alpha below .78**, or `--c-ink-2` drops under 4.5:1 (at .72 it's 4.14:1).
- **Don't remove the prompt's pill**, or the dimmest point of the pulse drops under 4.5:1.
- The ink-on-scrim text keeps its existing `text-shadow` as a second line of defence.

---

## 7. States

| Element | Default | Hover (fine pointer only) | Focus-visible | Active | Disabled / pending |
| --- | --- | --- | --- | --- | --- |
| Prompt | pill, label pulsing | border `--c-line-strong`, label steady at 1 | global ring (§8), label steady | `scale(.97)`, `--dur-micro` | label `loading.view3d`, steady, `aria-busy`, `cursor: progress` |
| Link | `--c-ink-2` | `--c-ink`, underline | ring with `--r-md` corners | `--c-ink` | `aria-disabled`: opacity .5, no hover |
| Link (open) | `--c-ink`, 2px accent underline | same | ring | | |
| Goals complete | count and star in `--c-accent` | | | | |
| Flyout close | `--c-ink-2` | `--c-ink`, bg `rgba(245,239,228,.08)` | ring | bg `rgba(245,239,228,.14)` | |

Empty states: with no best score, Best isn't rendered. With 0 goals done, the link reads "Goals 0/3" in the normal colours.

## 8. Focus

- **Ring:** keep the global `:focus-visible` style: a 3 px `--c-focus` outline, 2 px offset, and a 2 px `--c-focus-halo` box-shadow. On the pill prompt, add `outline-offset: 3px` so the ring follows the pill (outlines follow `border-radius` in all target browsers).
- **Initial focus:** on mount, the prompt gets focus via `focus({ preventScroll: true })` in a microtask, as `playBtn` did before. The ring appears only for keyboard modality, which `:focus-visible` handles natively.
- **Focus return:** Esc, the close button or an outside click returns focus to the trigger. Closing Settings returns focus to the Settings link (the existing behaviour).
- **Pointer focus:** no ring shows after a mouse click, again because of `:focus-visible`.

## 9. Accessibility checklist

- `main` is labelled by the `h1`. The logo is hidden from assistive tech. Heading order is h1 (Ember Run) → h2 (flyout heading) → h3 (Controls).
- Triggers have `aria-expanded` and `aria-controls`, and the flyouts are labelled `<section>`s. Settings keeps `aria-haspopup="dialog"`.
- The Goals accessible name ("Goals, 2 of 3 done") starts with the visible word "Goals", which meets WCAG 2.5.3 (label in name).
- Controls are read once, from the `.sr` sentence. The visible keycap list is `aria-hidden`.
- Every target is ≥ 44×44: the prompt is 56 tall (48 in short landscape), links 44, close buttons 44.
- The pulse and flicker stop under reduced motion. Neither flashes: both change opacity by under 0.5, slowly, and nowhere near 3 Hz.
