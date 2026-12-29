# M9.975: design spec

[← M9.975](README.md) · How the three failure states and the trimmed Settings screen look and behave. Binding inputs: [architecture](architecture.md) §2, [PM spec](pm-spec.md) §3.B–3.H, [decisions](decisions.md) 4, 6, 7, 9 and 10. Strings are referred to by key; [copy.md](copy.md) owns the words.

**Design principle for this milestone: no new visual language.** Every surface reuses an existing component, class and token: the `.error` overlay (M2), the `.view-status` pill (M2), the HUD toast (`Feedback.notice`, M2/U2), the Settings fieldsets (M2/M3), the `.btn` family, and the busy-button pattern the title prompt already uses while a view loads (`aria-busy` plus `aria-disabled`, label swapped). This spec adds two small classes (`.error-actions`, `.error-status`) and one cursor rule, and deletes the 2D-only CSS. No new token, colour, font size, animation or z-layer.

The game has one theme (dark plates over the world, `:root` tokens in `src/index.css`); there is no light mode to check. Every colour below is a token already used on the same background.

## 0. Surfaces and the states that lead to them

| Trigger (architecture §2) | Surface | Section |
| --- | --- | --- |
| No WebGL 2 at boot; 3D load throws or times out; a Redraw build fails | `ErrorScreen` kind `webgl` (Retry) | §1 |
| Retry pressed | Same screen, Retry busy, then success (screen closes) or failed line | §1.3 |
| 2nd 3D frame throw in a session, or the 1st-throw rebuild fails | `ErrorScreen` kind `generic` (Reload) | §2 |
| Context lost, then restored | `.view-status` pill: `view.lost` → `view.restored` (unchanged) | §3.1 |
| 2nd loss in a cycle, or no restore in `VIEW_LOSS.LOST_FINAL_MS` | `ViewLostDialog` (Redraw, Reload) | §3.2 |
| Redraw, Retry or the 1st frame-throw rebuild in flight | `.view-status` pill (`loading.view3d` / `loading.view3dSlow`) and busy buttons | §3.3 |
| Auto on Low still too slow; saved `view: '2d'` migrated | HUD info toast at the next run start | §4 |
| Settings (title dialog and pause view) | Graphics group last; View group gone | §5 |

---

## 1. "Can't start" screen (`ErrorScreen`, kind `webgl`)

### 1.1 Component hierarchy

```html
<div class="error" role="alertdialog" aria-modal="true"
     aria-labelledby="error-heading" aria-describedby="error-body">
  <div class="error-panel">
    <Icon name="alert" size={32} class="error-icon" />          <!-- decorative, aria-hidden as today -->
    <h2 id="error-heading" class="error-heading">{error.webgl.heading}</h2>
    <p id="error-body" class="error-body">{error.webgl.body}</p>
    <div class="error-actions">                                  <!-- new wrapper -->
      <button type="button" class="btn btn--primary error-action--main"
              aria-busy="true|undefined" aria-disabled="true|undefined">
        {busy ? error.webgl.retrying : error.webgl.retry}
      </button>
    </div>
    <p class="error-status" aria-hidden="true">{failed ? error.webgl.retryFailed : ''}</p>  <!-- new -->
  </div>
</div>
```

- **The help steps are in `error.webgl.body`, one paragraph, not a list** (copy.md §2: need, then "update your browser", then "turn on hardware acceleration", then the button by name). It is the `aria-describedby` target, so both steps are read the moment the dialog opens. No step keys, no `<ol>`.
- The panel is unchanged in order and structure apart from the `.error-actions` wrapper and the `.error-status` line. `.error-status` is always rendered (empty when there is nothing to say) so it reserves its height and the panel never jumps (§1.2).
- `ErrorScreen` takes two new props from the store: `busy: boolean` (a view build is in flight while the screen is open) and `failed: boolean` (the last Retry failed and Retry hasn't been pressed since). The engineer chooses the store fields; one flag the host sets from build start to install-or-fail (proposed name `viewBuilding`) serves this screen and §3.3.

### 1.2 Visual spec

Unchanged from M2 (`src/index.css`, "Error overlay"):

| Element | Spec |
| --- | --- |
| `.error` | `position: absolute; inset: 0; z-index: var(--z-rotate)`; opaque `#0d161c` (= `--c-plate-solid`); `display: grid; place-items: center; padding: 16px`. **Add** `overflow-y: auto` so the panel scrolls rather than clips on a 320 px-tall landscape phone |
| `.error-panel` | flex column, `align-items: flex-start`, `gap: var(--sp-3)` (12 px), `max-width: 440px` (≈ 55 characters of body text at 16 px, inside the 45–75 measure) |
| `.error-icon` | 32 px, `color: var(--c-heat-warn)` |
| `.error-heading` | `var(--fs-28)` (24 px at `max-height: 420px`, already global), weight 600, line-height 1.2, `--c-ink` |
| `.error-body` | `var(--fs-16)`, line-height 1.45, `color: var(--c-ink-2)` (#c9c2b6 on #0d161c ≈ 10.3:1), `margin-bottom: var(--sp-3)` |

New, reusing the run-over action row (`.runover-actions`, `dialogs.css`) so both full-screen messages and the run-over screen share one button layout:

```css
.error-actions {
  display: flex;
  gap: var(--sp-3);            /* 12px, as .runover-actions */
  width: 100%;
}
.error-actions .btn--primary { flex: 1; }          /* as .runover-again */
.error-status {
  min-height: 1.45em;          /* reserves one line: no layout shift when it appears (as .pause-setting-note) */
  font-size: var(--fs-14);
  font-weight: 600;
  line-height: 1.45;
  color: var(--c-heat-warn);   /* the panel's own warning colour (icon); #ffd089 on #0d161c ≈ 12.7:1 */
}
.btn[aria-busy="true"] { cursor: progress; }        /* as .title-prompt[aria-busy="true"] */

@media (max-width: 480px) {
  .error-actions { flex-direction: column; }
  .error-actions .btn { width: 100%; }
}
```

- Retry is `.btn--primary`: 56 px tall, amber `--c-accent`, `--c-ink-inverse` text, `--fs-18`/700, pill radius. On ≥ 481 px it fills the panel width (`flex: 1`), which is the same as the column layout below 481 px, so the single-button screen looks the same at every width. Touch target 56 px ≥ 44 px.
- **Busy Retry keeps its full colour** (no opacity drop), like the title prompt while a view loads: it is working, not unavailable. Only the label and cursor change.
- Spacing, top to bottom: icon → 12 → heading → 12 → body → 12 + 12 (body margin) → actions → 12 → status line (≈ 20 px reserved). Total at 440 px wide ≈ 300 px, which fits a 320 px-tall landscape phone with the 16 px padding; `overflow-y: auto` covers larger text sizes.
- **Where the CSS goes:** next to the existing `.error-*` rules. Today that is `src/index.css`; if polish item P9 is folded into this milestone (see "For the architect" at the end), it is `src/ui/overlays.css`.

### 1.3 States

| State | When | What the player sees | Focus and announcement |
| --- | --- | --- | --- |
| **Open** | Boot probe fails; 3D load throws or times out; a Redraw build fails (PM 3, 4, 14) | Icon, heading, body, Retry (`error.webgl.retry`), empty status line. Opaque: nothing of the stage, title, HUD or pause menu shows through, and **no game canvas sits behind it** (a timed-out half-built view is removed, PM 4) | Focus to Retry on mount (existing `onMount` + `queueMicrotask`). The `alertdialog` opening announces heading and body; no extra announcement |
| **Busy** | Retry pressed: re-probe, then (if WebGL 2) a fresh 3D load (decision 9, PM 6) | Label becomes `error.webgl.retrying` at once; `aria-busy="true"`, `aria-disabled="true"`, `cursor: progress`. The status line clears. The screen stays up throughout; **it never closes to an empty stage while loading** (PM 5) | Focus stays on Retry (`aria-disabled`, never native `disabled`, so focus is not lost). Further presses, Enter and Space are ignored while busy. If the load passes `LOADING.LOADING_SHOW_MS`, the host's `loading.view3d.sr` is announced as today (PM 36); the `.view-status` pill renders under the opaque screen and is not seen; that is intended, the busy label is the visible progress |
| **Retry failed** | Re-probe fails, or the load throws or times out (`LOAD_TIMEOUT_MS`, 10 s) | Label back to `error.webgl.retry`, `aria-busy`/`aria-disabled` removed; `.error-status` shows `error.webgl.retryFailed` in the reserved line | Focus on Retry (re-focus it if anything moved it). `error.webgl.retryFailed.sr` announced **once per failed press** through the store `announcement` (decision 10, PM 33). The visible line is `aria-hidden` so it is not read twice |
| **Retry again** | Pressed after a failure | Status line clears (empty, height kept), back to Busy | As Busy |
| **Success** | View installed | The screen unmounts with no exit animation (same frame the view is up). Title screen, or the held run paused under the pause menu (PM 15) | Title: the title screen's own mount focus (prompt, quiet ring). Held run: **the engineer focuses Resume explicitly**, because the pause menu was already mounted and won't re-run its mount focus. `loading.done.sr` as today |

**Timing:** a re-probe that fails at once can flip Busy → Failed within a frame. That is acceptable because the failed line is the visible acknowledgement; no minimum busy time and no new tunable.

### 1.4 Responsive

| Width | Behaviour |
| --- | --- |
| ≤ 480 px | `.error-actions` stacks (one button anyway); panel fills the width minus 16 px padding each side |
| 481–991 px | Panel `max-width: 440px`, centred |
| ≥ 992 px | Same; the panel never grows past 440 px |
| `max-height: 420px` (landscape phones) | Heading drops to 24 px through the existing global `--fs-28` override; `.error` scrolls if the panel is still taller than the viewport |

Portrait phones get the Rotate overlay on the same z-layer; `Rotate` renders before `ErrorScreen` in `App.tsx`, so the error screen paints over it. Keep that order: a "can't start" message matters more than "rotate your phone".

### 1.5 Interaction and keyboard

- **Enter / Space** on Retry: retry (ignored while busy).
- **Tab / Shift+Tab:** trapped in the panel (one stop: Retry). Use `useDialogKeys` from `src/ui/dialog.ts`, which `ErrorScreen` doesn't use today.
- **Escape and P:** do nothing; the screen is dismissed only by its button (PM 33). The `useDialogKeys` handler calls `preventDefault()` and `stopPropagation()` so the loop's pause keys (`input.ts` `PAUSE_KEYS`) never see them.
- **Pointer:** no hover-only affordance; the existing `@media (hover: hover) and (pointer: fine)` hover on `.btn--primary` applies, except while busy (add `:not([aria-busy="true"])` to the hover rule, or accept the hover tint; either is fine visually, the engineer picks the smaller diff).

---

## 2. Generic error (`ErrorScreen`, kind `generic`)

Shown on a second 3D frame throw in a session, or when the first-throw rebuild itself fails (decision 7, PM 19).

- **Same component and layout as §1**, with `error.generic.heading`, `error.generic.body` and one `.btn--primary` button `error.generic.reload` inside `.error-actions`. No busy state (it navigates), no `.error-status` content (render the empty line or omit it; it must not show text).
- **Reload** calls `window.location.reload()` (unchanged).
- Focus to Reload on mount; Tab trapped; Escape and P swallowed (§1.5).
- It can open mid-run (`screen === 'playing'`). Everything behind is inert (§6.2) and the pause keys don't reach the loop, so the run can't be paused or resumed under it.
- Kind `generic` is terminal for the session: no Retry, never replaced by the `webgl` screen.

---

## 3. Lost view

### 3.1 "Redrawing…" and "View restored" (unchanged)

The `.view-status` pill (`ViewStatus`, `aria-hidden`) with `view.lost` then `view.restored`, over the pause menu, bottom-centre at `max(24px, var(--safe-b))`, `--c-plate-fallback`, `--fs-14`/600, pill radius, `z-index: var(--z-toast)`, no animation. `view.lost.sr` and `view.restored.sr` through the announcer. No change in this milestone (PM 9, 10).

### 3.2 `ViewLostDialog`: Redraw and Reload

```html
<div class="error" role="alertdialog" aria-modal="true"
     aria-labelledby="viewlost-heading" aria-describedby="viewlost-body">
  <div class="error-panel">
    <Icon name="alert" size={32} class="error-icon" />
    <h2 id="viewlost-heading" class="error-heading">{view.lostFinal.heading}</h2>
    <p id="viewlost-body" class="error-body">{view.lostFinal.body}</p>
    <div class="error-actions">
      <button type="button" class="btn btn--primary">{view.lostFinal.redraw}</button>   <!-- first, focused -->
      <button type="button" class="btn btn--ghost">{view.lostFinal.reload}</button>
    </div>
  </div>
</div>
```

- Props: `onRedraw()` replaces `onContinue()`; it calls `actions.redraw()`.
- **Visual:** the §1.2 panel. Actions row: Redraw `.btn--primary` (56 px, `flex: 1`) then Reload `.btn--ghost` (52 px, 1.5 px `--c-line-strong` border, `--c-ink`, `--fs-16`/600), 12 px apart, both vertically centred in the row (`align-items: center` is the flex default for `.error-actions`; add it explicitly so the 56/52 px heights centre). ≤ 480 px: stacked, both full width, Redraw on top. This replaces today's two left-aligned buttons of unequal width, and matches the run-over screen's "Run again" / "Title" row.
- Button order in the DOM = visual order = Tab order: Redraw, Reload. The primary is first and leftmost (top when stacked), as on run-over and pause.
- **No 2D wording anywhere** (copy.md §3).

| State | What the player sees | Focus and announcement |
| --- | --- | --- |
| **Open** | Opaque panel over everything; the pause menu (in a run) or title / run-over is hidden and inert | Focus to Redraw on mount. The alertdialog announces heading and body |
| **Redraw pressed** | Per PM 12, the dialog closes at once (`viewLost` cleared) and the fresh build starts (§3.3) | See §3.3 |
| **Reload pressed** | Page reloads (unchanged handler) | — |

Keyboard: Enter/Space activate the focused button; Tab/Shift+Tab cycle Redraw ↔ Reload only (`useDialogKeys`); **Escape and P do nothing** and are swallowed so the pause menu underneath can't resume the run (PM 34, and §6.3).

### 3.3 While a view rebuilds (Redraw, and the first frame-throw rebuild)

The visual for "the view is being rebuilt" is **the existing loading pill**, nothing new.

| Context | Screen during the build | Pill | Focus | After success | After failure |
| --- | --- | --- | --- | --- | --- |
| **Redraw during a run** | The pause menu, over the empty stage (the run was auto-paused at the loss). This is the same picture as the "Redrawing…" state the player just saw | `loading.view3d` after `LOADING.LOADING_SHOW_MS` (300 ms), `loading.view3dSlow` after `LOADING.LOADING_SLOW_MS` (4 s); `loading.view3d.sr` once if the pill shows | **Move focus to Resume immediately on Redraw** (the dialog unmounts and focus would otherwise drop to `<body>`). Resume is **busy**: `aria-busy="true"`, `aria-disabled="true"`, label unchanged (`pause.resume`), `cursor: progress`. Resume, Escape and P do nothing while busy, because no sim step may run with no view installed (PM 12) | Pill clears; Resume no longer busy; focus stays on Resume (PM 35); `view.restored.sr` announced. Run still paused, same score and distance | `ErrorScreen` `webgl` (§1) over everything; Retry focused. A later successful Retry returns here, focus to Resume |
| **Redraw on the title screen** | Title screen over the empty stage | As above | Focus to the title prompt (its primary). If pressed, the existing `playPending` path holds Play and swaps the prompt's label to `loading.view3d` (unchanged) | `loading.done.sr` only (copy.md §3: no "Resume" line without a run). Prompt focused | As above |
| **Redraw on run-over** | Run-over panel | As above | Focus to "Run again" (`.runover-again`). If pressed, `holdPlay` queues the run as on the title | `loading.done.sr`; focus stays | As above |
| **First 3D frame throws** (decision 7) | Whatever was on screen; while playing, the HUD stays and the stage is empty for the build | Only if the build passes 300 ms (PM 18) | **No focus change.** If the pause menu is open, Resume is busy as above | `loading.done.sr` only if the pill showed. No notice, no toast | `ErrorScreen` `generic` (§2) |

- Resume's busy state reuses the title prompt's convention (`aria-disabled` + `aria-busy`, never native `disabled`). It needs no new style beyond `.btn[aria-busy="true"] { cursor: progress; }` from §1.2.
- The one guard belongs in the action, not in each control: `resume()` no-ops while the view is building, which covers the button, Escape and P at once.

---

## 4. One-time notices (`notice.lowest`, `notice.retired2d`)

Both use **`Feedback.notice(text, srText, nowMs)` exactly as the deleted 2D notices did**: one row in the HUD toast stack (`ToastStack`, `.hud-toast[data-tone="info"]`).

| Property | Spec (existing, unchanged) |
| --- | --- |
| Row | `.hud-toast` glass plate (`--c-glass`, `--blur-glass`, 1 px `--c-glass-edge` inset, `--shadow-plate`), radius 24 px, padding 8 × 16 px, `--fs-14`/600, line-height 1.3, `--c-ink` text; wraps to two lines and stays rounded |
| Icon | `alert`, 16 px, `--c-ember` (info tone) |
| Position | Bottom-centre stack (`.hud-toasts`), `bottom: max(32px, var(--safe-b))`; touch layout lifts it above the controls (existing breakpoints) |
| Life | `UI.TOAST_MS` (2.4 s), then `hud-toast-out` 160 ms `--ease-in`. Entrance `hud-toast-in` 200 ms `--ease-out`; reduced motion uses the existing 100 ms fade |
| Stack | Max `UI.MAX_TOASTS` (2) rows; the tutorial hint, if any, is the top row |
| Announcement | The `.sr` string through the announcer queue (`hint` priority), the only announcement (PM 37). The toast stack is `aria-hidden` and not focusable; nothing moves focus |

- **When:** at the start of a run (`showPendingNotice`), never on the title screen or mid-run; at most one per run start, `retired2d` before `lowest` (PM 32). This milestone adds no visual for "pending".
- **No new tone.** These are informational, not warnings: no `caution` left border, no `objective` outline. Copy length (39 and 48 chars, copy.md §4) fits one line at the 420 px row limit on ≥ 481 px, and two lines on a 360 px phone.
- **For the engineer:** `Feedback.notice`'s comment changes from "(e.g. the 2D fallback)" to "(e.g. `notice.lowest`)" (copy.md §6). Nothing else in the toast path changes.

---

## 5. Settings without the View group

Applies to both hosts of `SettingsView`: the title Settings dialog and the pause menu's Settings view.

### 5.1 Hierarchy after the change

```
.pause-view.pause-view--settings
  h2.pause-heading                         settings.heading
  fieldset.pause-settings                  (comfort: reduced motion, reduced flash)
  fieldset.pause-settings--sound           (sound, four volumes, vibration on touch)
  fieldset.pause-settings--radio           Graphics
    legend.pause-settings-legend           settings.graphics
    p#…-gfx-desc.pause-settings-desc       settings.graphics.desc            (always; only3d gone)
    label.pause-setting--radio × 4         Auto (with "Now: {tier}"), High, Medium, Low
    p.pause-settings-desc                  settings.graphics.comfort
  p.pause-setting-note                     (unchanged)
  button.btn--ghost.btn--block             settings.back
```

- **Deleted:** the second `fieldset.pause-settings--radio` (View legend, `settings.view.next` description, 3D and 2D radios) and its ids (`…-view-desc`, `…-v3`, `…-v2`).
- **Graphics is never disabled:** the fieldset loses `aria-disabled`; each radio loses `aria-disabled`, the conditional `aria-describedby` (always `…-q-{value}-desc`), and the `onClick` cancel-and-restore guard. `onChange` calls `onQuality` unconditionally.
- **"Now: {tier}"** shows whenever `quality === 'auto'` and `autoTier` is known (PM 30); the `rendererKind === '3d'` condition goes.
- `DisplaySettingsGroups` becomes a single `GraphicsSettingsGroup` (one fieldset, no fragment); `DisplaySettings` drops `view`, `rendererKind` and `webgl2`; `SettingsView` and both callers drop `onView`.

### 5.2 Spacing: nothing looks missing

No layout CSS changes are needed, because every group carries its own top margin and nothing referenced the View group's position:

| Gap | Value | Source |
| --- | --- | --- |
| Heading → comfort group | 16 px | `.pause-settings { margin-top: 16px }` |
| Comfort → Sound | 20 px | `.pause-settings--sound { margin-top: 20px }` |
| Sound → Graphics | 20 px | `.pause-settings--radio { margin-top: 20px }` |
| Graphics' comfort line → note → Back | 4 px (desc bottom) + 8 px + note line (min 1.4em ≈ 18 px) + 16 px | `.pause-settings-desc`, `.pause-setting-note` |

The Graphics group now ends the list, closed by its own `settings.graphics.comfort` line, then the note and Back: the same ending the screen had before the View group was added in M2's tail. No divider, no placeholder, no "View" heading kept.

**Scroll cue:** the pause and title Settings panels scroll at small heights and show the scroll-cue fade (`ScrollCue`). The content is now about 170 px shorter, so at some heights the panel no longer scrolls; `ScrollCue` already measures overflow, so the cue simply doesn't show. Nothing to change; QA checks it at `max-height: 420px`.

### 5.3 CSS to delete (dead after this milestone)

In `src/ui/dialogs.css`:
- the comment `/* graphics + view radio groups */` becomes `/* graphics radio group */`;
- the rule for `.pause-setting input:disabled`, `.pause-setting input:disabled + .pause-setting-text`, `.pause-setting input[aria-disabled="true"]` and `.pause-setting input[aria-disabled="true"] + .pause-setting-text` (only the 3D radio without WebGL 2 and the Graphics radios under 2D used it; `RunOver`'s `aria-disabled` is on `.btn`, not `.pause-setting input`). The engineer greps before deleting.

### 5.4 Keyboard order (PM 31)

Reduced motion → Reduced flash → Sound switch → Master, Music, Effects, Ambience → Vibration (touch only) → Graphics radio group (one Tab stop; arrows move between Auto, High, Medium, Low) → Back. That is the old order with the View radios (one Tab stop) removed. First focus on open is unchanged (Reduced motion).

---

## 6. Accessibility

### 6.1 Roles and names

| Surface | Role | Name | Description | Initial focus |
| --- | --- | --- | --- | --- |
| `ErrorScreen` `webgl` / `generic` | `alertdialog`, `aria-modal="true"` | `#error-heading` | `#error-body` | Retry / Reload |
| `ViewLostDialog` | `alertdialog`, `aria-modal="true"` | `#viewlost-heading` | `#viewlost-body` | Redraw |
| `.view-status` pill | none (`aria-hidden`) | — | — | — |
| Notice toast | none (stack `aria-hidden`) | — | — | — |

### 6.2 Inert background (PM 33, 34)

While `error !== null` or `viewLost === 'final'`, **everything else is `inert`**: the stage, HUD and touch controls (already, via `dialogOpen()`), **and the title screen, pause menu and run-over**, which today stay interactive under these overlays. Wrap or flag them so they are inert only for these two blocking overlays, not when the pause menu or run-over is itself the top dialog. Verified by: Tab from Retry/Redraw/Reload never reaches a control behind, and a screen reader's virtual cursor can't read the pause menu under the dialog.

### 6.3 Keys reaching the screens behind

`PauseMenu` registers its own capture-phase `keydown` handler earlier than the overlays, so its Escape/P-resume runs before an overlay's handler can stop the event. **The pause menu's handler must no-op while a blocking overlay is open** (for example: return when its panel is inside an `inert` ancestor). The same applies to the title screen's Escape handler (flyouts). Otherwise Escape on the view-lost dialog resumes the run under it.

### 6.4 Announcements (in order, per journey)

| Journey | Announced |
| --- | --- |
| Boot, no WebGL 2 | Dialog opens: `error.webgl.heading` + `error.webgl.body` (by the alertdialog) |
| Retry, quick failure | `error.webgl.retryFailed.sr` |
| Retry, slow failure | `loading.view3d.sr` (at 300 ms), then `error.webgl.retryFailed.sr` |
| Retry, success to title | `loading.view3d.sr` if the pill showed, then `loading.done.sr` |
| Context loss → restore | `view.lost.sr`, then `view.restored.sr` (unchanged) |
| Context loss → dialog → Redraw (in run) | Dialog: heading + body; then `loading.view3d.sr` if > 300 ms; then `view.restored.sr` |
| Redraw on title / run-over | `loading.view3d.sr` if > 300 ms; `loading.done.sr` |
| Frame throw, 1st | `loading.view3d.sr` + `loading.done.sr` only if the pill showed; nothing else |
| Frame throw, 2nd | Dialog: `error.generic.heading` + body |
| Notice at run start | The notice's `.sr` |

No announcement says "2D" except `notice.retired2d.sr`. A failed Retry's `.sr` must fire even when its text equals the previous announcement: bump the `announcement` id each press, as the host already does.

### 6.5 Contrast (all on existing pairs)

| Text | On | Ratio |
| --- | --- | --- |
| `--c-ink` heading | `#0d161c` | ≈ 16:1 |
| `--c-ink-2` body | `#0d161c` | ≈ 10.3:1 |
| `--c-heat-warn` status line | `#0d161c` | ≈ 12.7:1 |
| `--c-ink-inverse` on `--c-accent` (primary) | — | ≈ 11.7:1 |
| `--c-ink` on ghost, 1.5 px `--c-line-strong` border | `#0d161c` | text ≈ 16:1; border ≈ 8:1 (1.4.11) |
| Focus ring `--c-focus` 3 px, 2 px offset, + 2 px `--c-focus-halo` | `#0d161c` | ring ≈ 16.6:1 on the panel; on the amber button the dark halo carries it (≈ 11.5:1). Existing global `:focus-visible` |

### 6.6 Motion

No new animation (PM 38). The overlays appear and disappear without transition (as today); the busy label swaps instantly; the status line appears instantly; toasts keep their existing entrance and exit with the reduced-motion fade.

---

## 7. Summary for the engineer

| File | Change |
| --- | --- |
| `src/ui/Overlays.tsx` | `ErrorScreen`: `busy` and `failed` props, `.error-actions` wrapper, `.error-status` line, `useDialogKeys` (Tab trap, swallow Escape/P). `ViewLostDialog`: `onRedraw`, Redraw primary + Reload ghost in `.error-actions`, `useDialogKeys`. Comments per copy.md §6 |
| `src/ui/App.tsx` | Pass `busy`/`failed`; `onRedraw={() => actions.redraw()}`; title, pause and run-over inert while a blocking overlay is open (§6.2); "Pixi stage" comment becomes "stage" |
| `src/ui/PauseMenu.tsx` | Resume busy (`aria-busy`, `aria-disabled`) while the view builds; key handler no-ops under a blocking overlay (§6.3); drop `setView` |
| `src/ui/TitleScreen.tsx` | Drop `setView`/`onView`; Escape handler no-ops under a blocking overlay |
| `src/ui/Settings.tsx` | §5.1 |
| CSS | Add `.error { overflow-y: auto }`, `.error-actions`, `.error-status`, `.btn[aria-busy="true"]` (§1.2); delete §5.3 |
| Host / store | A view-building flag (§1.1, §3.3); `failed` set on a failed Retry, cleared on the next press; `resume()` no-ops while building; focus to Resume after a held run comes back |

## For the architect

- **Polish item P9** (`docs/POLISH_ROADMAP.md`: move the `.error-*`, `.rotate-*` and `.view-status` rules from `src/index.css` to `src/ui/overlays.css`) has **Fits best with: "The next milestone that edits `src/ui/Overlays.tsx`"**, which is this one. The README's kickoff says no polish items fit. Fold it in (no visual change; this spec's new rules then land in `overlays.css`) or record why not.
