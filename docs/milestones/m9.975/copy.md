# M9.975 copy

[← M9.975](README.md) · Copywriter pass on the [PM spec's content spec](pm-spec.md#4-content-spec) for the three failure states and the removal of the View setting ([architecture §2](architecture.md#2-after-one-renderer-three-failure-states), [decisions](decisions.md) 4, 6, 9 and 10). Every string lives in `src/copy.ts`. The voice follows [M1 copy, §1](../m1/copy.md#1-voice--tone): calm, plain verbs, second person, no exclamation marks, and the real button named. Spelling follows `copy.ts` (British: "colour", "metres").

Rules for this milestone (PM spec §4):
- Never blame the player or their device. Say what the game needs and what to do.
- "WebGL 2" appears once, in `error.webgl.body`, as the term a player may need to search for. No other jargon.
- "2D" appears only in `notice.retired2d` and its `.sr`. With one view, "3D" is dropped wherever it only told the two views apart.
- Every button says what happens when you press it. The lost-view dialog makes it plain which button keeps the run.

Char counts are JavaScript `length` (the ellipsis `…` counts as 1).

## 1. Deleted strings

Delete these keys from `copy.ts` (PM criterion 44). None has a replacement unless the last column says so.

| Key | Current text | Why it goes |
| --- | --- | --- |
| `settings.view` | View | The View group is removed (criterion 30) |
| `settings.view.3d` | 3D | Same |
| `settings.view.3d.desc` | Depth, firelight and smoke. Best on newer devices. | Same |
| `settings.view.2d` | 2D | Same |
| `settings.view.2d.desc` | Flat and light. Runs on almost any device. | Same |
| `settings.view.next` | Changes start with your next run. | Only the View group used it. Graphics changes apply at once |
| `settings.view.next.sr` | View changes start with your next run | Same (announced by `RendererHost.setView`, which is deleted) |
| `settings.view.3dUnavailable` | The 3D view isn't available on this device. | No WebGL 2 now means the error screen, not a disabled radio |
| `settings.graphics.only3d` | Graphics levels apply to the 3D view. | Graphics always applies; its description is always `settings.graphics.desc` (criterion 30) |
| `notice.fallback2d` | Using the 2D view on this device | No silent fallback. Replaced by the error screen (`error.webgl.*`) |
| `notice.fallback2d.sr` | Using the 2D view on this device. The game plays the same. | Same |
| `notice.fallbackSlow` | Now using 2D for a smoother run | The game stays on Low. Replaced by `notice.lowest` |
| `notice.fallbackSlow.sr` | Now using the 2D view for a smoother run. You can change this in Settings. | Replaced by `notice.lowest.sr` |
| `view.lostFinal.cta` | Continue in 2D | Replaced by `view.lostFinal.redraw` |

Section comments in `copy.ts`: `// Settings: Graphics + View (M2)` becomes `// Settings: Graphics (M2)`, and `// 3D view notices (M2)` becomes `// View notices (M2, M9.975)`.

## 2. The "can't start" screen (`ErrorScreen`, kind `webgl`)

Shown full-screen when there's no WebGL 2 at boot, the 3D load fails or times out, or a Redraw fails (criteria 3, 4 and 14). Layout is unchanged: icon, heading, body, one button.

| Slot | Current | New | Chars | Rationale |
| --- | --- | --- | --- | --- |
| `error.webgl.heading` | The forest can't be drawn here | **The forest can't be drawn here** (unchanged) | 30 / 40 | It says what happened in the game's own world and blames no one. "Here" points at this browser, which is where both fixes are |
| `error.webgl.body` | Ember Run needs WebGL. Turn on hardware acceleration or try another browser. | **Ember Run needs WebGL 2. Update your browser, or turn on hardware acceleration in its settings, then press Try again.** | 117 / 140 | Need first, then the two fixes in order of likelihood, then the button by name (voice rule 4). "WebGL 2" is the exact term to search for. "In its settings" says where, for every browser, without naming menus that differ by browser and OS. "Try another browser" is dropped: updating is the more likely fix, and the PM spec names only these two |
| `error.webgl.retry` | Try again | **Try again** (unchanged) | 9 / 16 | A verb, and the body names it |

**The help steps are in the body, not a list.** The body is what `aria-describedby` points at, so a screen reader reads the need and both fixes as soon as the dialog opens. Two short steps fit in one sentence, and a list would add structure without making it clearer. No step keys are added.

### Retry: busy and failed (decisions 9 and 10)

| Slot | Status | Text | Chars | Where and when |
| --- | --- | --- | --- | --- |
| `error.webgl.retrying` | **new** | **Trying…** | 7 / 16 | The Retry button's label while the check and load are in flight. The button keeps focus, gets `aria-disabled="true"` and ignores presses (not `disabled`, so focus isn't lost). It goes back to "Try again" when the attempt ends |
| `error.webgl.retryFailed` | **new** | **Still not working. Try a fix above first.** | 41 / 48 | Visible line under the button after a failed Retry, so a sighted player knows the press did something. `aria-hidden="true"`: the `.sr` below is the announcement. Cleared when Retry is pressed again |
| `error.webgl.retryFailed.sr` | **new** | **Still can't draw the forest. Update your browser or turn on hardware acceleration, then try again.** | 98 / 100 | Announced once per failed press, through the announcer, after focus returns to Retry (criterion 33). It repeats both fixes because the open dialog won't re-read its body |

Why a visible line as well as the `.sr`: decision 10's reason ("a silent failure looks like a button that does nothing") holds for sighted players too. A button that flips from "Trying…" back to "Try again" in under a second is easy to miss.

While the load runs, `loading.view3d` ("Drawing the forest…") and `loading.view3d.sr` behave as today (criteria 6 and 36). If the pill sits behind the error screen, the busy label is what the player sees.

### Kind `generic` (second frame throw, criterion 19)

`error.generic.heading` ("Something went wrong"), `error.generic.body` ("Reload the page to start a fresh run. Your saved progress is safe.") and `error.generic.reload` ("Reload") are unchanged. They already say the run is lost and progress isn't.

## 3. Lost-view dialog (`ViewLostDialog`)

Shown after a second context loss, or no restore within `VIEW_LOSS.LOST_FINAL_MS` (criterion 11). Two buttons: Redraw (primary, first, focused) and Reload (secondary).

| Slot | Current | New | Chars | Rationale |
| --- | --- | --- | --- | --- |
| `view.lostFinal.heading` | The 3D view couldn't restart | **The view didn't come back** | 25 / 40 | Drops "3D". "Couldn't restart" read as final, then offered a button that restarts it. "Didn't come back" says what happened after the "Redrawing…" pill, and leaves Redraw as the obvious next step |
| `view.lostFinal.body` | Switch to the 2D view to keep playing. Your saved progress is safe. | **Redraw keeps your run where it was. Reload starts a fresh run. Your saved progress is safe either way.** | 102 / 140 | Each button gets one short sentence, in button order, starting with its name. "Where it was" promises the same score, distance and animals (criterion 12). "Starts a fresh run" is the honest cost of Reload, said plainly. The last sentence covers best scores and objectives (criterion 16) |
| `view.lostFinal.redraw` | — | **Redraw** (**new**) | 6 / 16 | The same word as the "Redrawing…" pill the player just saw, so it reads as "try that again". The body says it keeps the run, so the label doesn't have to |
| `view.lostFinal.reload` | Reload | **Reload** (unchanged) | 6 / 16 | Same word as `error.generic.reload` |

**After Redraw.** During a run, `view.restored.sr` ("View restored. Your run is paused. Resume when ready.") is announced and focus moves to Resume (criterion 35). **Engineer:** on the title or run-over screen there's no run to resume, so don't announce `view.restored.sr` there. Announce `loading.done.sr` ("Ready") instead. No new key.

`view.lost`, `view.lost.sr`, `view.restored` and `view.restored.sr` are unchanged. None mentions 2D or 3D.

## 4. One-time notices

Both are info toasts shown at the start of a run, at most once per install (criterion 32). For comparison, the deleted notices were 32 and 31 chars. The toast wraps to two lines if it has to, but these fit the 48-char limit.

| Slot | Status | Text | Chars | Rationale |
| --- | --- | --- | --- | --- |
| `notice.lowest` | **new** | **Graphics are on Low, the lightest level** | 39 / 48 | Says the state and that there's nowhere lower to go, using the setting's own word ("Low"), which matches Settings' "Now: Low". It doesn't say the device is slow; the `.sr` says the run may still be slow |
| `notice.lowest.sr` | **new** | **Graphics are on Low, the lightest level. The game may still run slowly on this device.** | 86 / 120 | Adds the honest expectation (story 6: "so I understand why it's choppy"). "May" and "on this device" describe; they don't blame. There's no Settings pointer because no setting helps |
| `notice.retired2d` | **new** | **2D view retired. Graphics set to Low in Settings** | 48 / 48 | Two facts and where to look, no apology. "Retired" is honest and calm, and is the word the project uses. "Set to Low in Settings" says what changed and where to change it, in one phrase |
| `notice.retired2d.sr` | **new** | **The 2D view has been retired. Graphics are set to Low, the lightest level. You can change this in Settings.** | 107 / 120 | Full sentences for the announcement. "The lightest level" tells the player why Low was chosen for them |

Rejected: "The 2D view is gone" (abrupt, sounds like a bug), "Sorry, 2D is no longer available" (apologetic, and says nothing about what they got instead), "Running at the lowest graphics level" (the PM draft: "running" is vague, and "lowest graphics level" isn't a label the player sees anywhere).

## 5. Unchanged on purpose

| Key | Text | Why it stays |
| --- | --- | --- |
| `loading.view3d` | Drawing the forest… | No "3D" in the visible text |
| `loading.view3d.sr` | Loading the 3D view | Still true. PM §4 keeps the `loading.*` keys |
| `settings.graphics.desc` | Higher looks richer. Lower runs smoother. | Now always shown (criterion 30) |
| `meta.description`, `meta.ogTitle`, `meta.ogDescription` | "…a 3D forest…", "…a glowing 3D forest…" | They describe the game, not a choice of view, and are still true |

## 6. Code comments that mention 2D

Not player-facing, but they'd be wrong after this milestone. Update with the code:

| File | Line | Comment now | Change to |
| --- | --- | --- | --- |
| `src/ui/Overlays.tsx` | 57 | The 3D view couldn't come back: offer 2D (keeps the run) or a reload. | The view couldn't come back: Redraw (keeps the run) or Reload |
| `src/ui/Overlays.tsx` | 48 | Small status pill over the stage: 3D view loading, or redrawing… | Drop "3D" |
| `src/ui/Settings.tsx` | 199 | Graphics (3D quality) and View (3D / 2D) radio groups. | The Graphics radio group |
| `src/ui/store.ts` | 230 | After the 3D view couldn't restart: switch to 2D and keep the run paused. | Replaced by the `redraw` action's comment |
| `src/game/feedback.ts` | 419 | A one-off notice (e.g. the 2D fallback)… | (e.g. `notice.lowest`) |
| `src/game/renderTiming.ts` | 74 | …renderer swap or 2D fallback… | …renderer swap or rebuild… |
| `src/game/viewLoss.ts`, `rendererHost.ts`, `debugHook.ts` | various | 2D offer, forced 2D, `{ kind: '2d' }` | Rewritten with the code (architecture §2) |

## 7. Tests that assert the old strings (stale by design, M9.975)

| File | Lines | Asserts | Update to |
| --- | --- | --- | --- |
| `src/ui/Settings.test.tsx` | 24, 75–77, 104–122 | The View group, `settings.view.*`, `settings.graphics.only3d` | Delete. Add: no View group, and Graphics described by `settings.graphics.desc` |
| `src/ui/TitleScreen.test.tsx` | 464–471 | 2D radio, disabled 3D radio, `settings.view.3dUnavailable` | Delete |
| `src/ui/App.test.tsx` | 69–71 | Dialog heading and body, and the `view.lostFinal.cta` button | New heading and body; `view.lostFinal.redraw` |
| `src/game/loop.renderer.test.ts` | 175–262, 444, 571 | `notice.fallback2d*`, `notice.fallbackSlow`, `settings.view.next.sr` | Deleted with the 2D fallback. Add `notice.lowest` and `notice.retired2d` cases (criteria 22–28, 32) |
| `src/copy.test.ts` | — | Key list, if it pins one | Remove the 14 deleted keys; add the 8 new ones |

New tests should assert through `t('…')`, not literal text, as the existing ones do.

## 8. Other places that mention 2D

**Player-facing:** none outside `copy.ts`. The title screen, the controls help, `index.html` (its `<noscript>` mentions only JavaScript) and the repo `README.md` don't mention 2D, Pixi or WebGL.

**Live docs** (architecture §6 owns these; listed here so none is missed): `docs/design/tech.md` (27 hits), `presentation.md` (5), `modes.md` (4), `systems.md` (2), `kernel.md` (2), `refuges.md` (1), `docs/STUDIO_ROADMAP.md` (4), `docs/ROADMAP.md` (10, the later rows), `AGENTS.md` (the hub rule and the game QA rule "Use `query: 'renderer=2d'` for UI, layout, keyboard, a11y and audio checks"). One more not in §6:
- `docs/fidelity-audit.md` row A9 ("Pixi 2D fallback actors", status "Later"): close it as retired by M9.975 rather than leaving it open.

**History that stays:** `docs/README.md` (the milestone log), `docs/design/decisions.md` (D1 and its log entries; M9.975 adds its own), and every frozen record under `docs/milestones/`.

## 9. Summary of keys

- **Deleted (14):** `settings.view`, `settings.view.3d`, `settings.view.3d.desc`, `settings.view.2d`, `settings.view.2d.desc`, `settings.view.next`, `settings.view.next.sr`, `settings.view.3dUnavailable`, `settings.graphics.only3d`, `notice.fallback2d`, `notice.fallback2d.sr`, `notice.fallbackSlow`, `notice.fallbackSlow.sr`, `view.lostFinal.cta`.
- **Changed (3):** `error.webgl.body`, `view.lostFinal.heading`, `view.lostFinal.body`.
- **New (8):** `error.webgl.retrying`, `error.webgl.retryFailed`, `error.webgl.retryFailed.sr`, `view.lostFinal.redraw`, `notice.lowest`, `notice.lowest.sr`, `notice.retired2d`, `notice.retired2d.sr`. Two of these (`error.webgl.retrying` and the visible `error.webgl.retryFailed`) go beyond the PM's key list. They support decisions 9 and 10 for sighted players, and the design spec places them.
