# Ember Run — M2 Copy: 2.5D renderer (Three.js)

New user-facing strings for M2. M2 changes how the game is drawn, not what it says, so every M1 string in [`../m1/copy.md`](../m1/copy.md) stays as it is. The voice, tone and banned-word rules there apply here unchanged. Keys follow `src/copy.ts` style.

**Conventions (same as M1, plus):**
- Limits: buttons ≤ 16, toasts ≤ 32 (inside this brief's 40), announcements ≤ 40 unless marked `long`, option descriptions ≤ 60, loading text ≤ 24, meta description ≤ 155. Every string below is within its limit (checked by script).
- `.sr` keys are screen-reader text when it differs from the visible text. If there's no `.sr` key, announce the visible text.
- **Player-facing words:** "3D view" and "2D view". Never "2.5D", "WebGL", "renderer", "GPU", "context", "frame rate" or "fps". Never "failed", "crashed" or "error" in visible text.
- `{tier}` is the visible option label (`High`, `Medium` or `Low`), never the internal value.

---

## 1. Settings: Graphics

A radio group (`<fieldset>` + `<legend>`) below the Comfort settings. It changes the 3D view straight away. Saving reuses `settings.saved` / `settings.savedSession`.

```ts
"settings.graphics": "Graphics",                                       // legend
"settings.graphics.desc": "Higher looks richer. Lower runs smoother.", // aria-describedby on the fieldset
"settings.graphics.auto": "Auto",
"settings.graphics.auto.desc": "Adjusts as you play to keep the run smooth.",
"settings.graphics.high": "High",
"settings.graphics.high.desc": "Bloom, heat shimmer and the most firelight.",
"settings.graphics.medium": "Medium",
"settings.graphics.medium.desc": "No heat shimmer. Smooth on most devices.",
"settings.graphics.low": "Low",
"settings.graphics.low.desc": "No glow effects. Smoothest on older phones.",

// Small text under Auto, only while Auto is selected and the 3D view is running
"settings.graphics.autoNow": "Now: {tier}",
"settings.graphics.autoNow.sr": "Auto is using {tier} right now",

// Small text under the group. Players who chose comfort settings shouldn't wonder if Low/High overrides them.
"settings.graphics.comfort": "Reduced motion and flashing apply at every level.",

// Shown instead of the options' descriptions when the 2D view is running. The group is disabled (aria-disabled + this text as description).
"settings.graphics.only3d": "Graphics levels apply to the 3D view.",
```

**Accessible name/description:** the group's name is the legend ("Graphics"), its description is `settings.graphics.desc`. Each radio's name is its option label; its `aria-describedby` points to its `.desc`. Example readout: "Graphics, radio group. Higher looks richer. Lower runs smoother. Medium, radio button, 3 of 4. No heat shimmer. Smooth on most devices."

---

## 2. Settings: View (optional control)

A two-option radio group under Graphics. The renderer only swaps between runs (architecture: "never mid-run"), so the note is always visible, not just after a change.

```ts
"settings.view": "View",                                     // legend
"settings.view.3d": "3D",
"settings.view.3d.desc": "Depth, firelight and smoke. Best on newer devices.",
"settings.view.2d": "2D",
"settings.view.2d.desc": "Flat and light. Runs on almost any device.",
"settings.view.next": "Changes start with your next run.",   // aria-describedby on the fieldset
"settings.view.next.sr": "View changes start with your next run", // announced with "Saved" after a change mid-run

// When WebGL2 isn't available: 3D radio is disabled and described by this
"settings.view.3dUnavailable": "The 3D view isn't available on this device.",
```

Accessible names: legend "View". Options are read as "3D" and "2D". Most voices say "three D" and "two D", so no `.sr` spelling is needed.

---

## 3. Fallback notices (toast, once per install)

```ts
// The device can't run the 3D view (no WebGL2, Three init threw, or chunk failed to load)
"notice.fallback2d": "Using the 2D view on this device",
"notice.fallback2d.sr": "Using the 2D view on this device. The game plays the same.", // long (58)

// The 3D view on Low was still too slow → swapped to 2D at the start of the next run
"notice.fallbackSlow": "Now using 2D for a smoother run",
"notice.fallbackSlow.sr": "Now using the 2D view for a smoother run. You can change this in Settings.", // long (74)
```

- Show it on the title screen or at run start, never mid-run, and show it only once (store a flag). The `.sr` version adds the reassurance a sighted player gets by just seeing that the game looks fine.
- The architecture doc's draft line, "Using the simpler 2D view on this device." (41 chars), is replaced by `notice.fallback2d`. "Simpler" reads as a downgrade, and the player can't do anything about it.
- After `notice.fallbackSlow`, the View setting shows **2D** selected. The player can switch back. If they do, respect it and don't auto-fall back again in this session.

---

## 4. Auto-downgrade (quality steps down) — recommendation: **no notice**

Don't show a toast or announcement when Auto steps High → Medium → Low.

- **Auto already promised this.** Its description says "Adjusts as you play to keep the run smooth." A toast would report something the player opted into.
- **Toasts are for the run.** Every M1 toast is about the fox, the rabbits or the fire. A technical message mid-run competes with "Too hot. Find water or space." and breaks the calm voice.
- **Screen-reader users** would hear an interruption about visuals they may not use at all.
- **Where it shows instead:** `settings.graphics.autoNow` ("Now: Medium") under Auto, for anyone who goes looking.

If the player picks High, Medium or Low by hand, keep that choice. Auto-downgrade only runs under Auto. The only exception is the 2D fallback (§3), which is announced.

---

## 5. 3D view interrupted (WebGL context lost)

The game pauses automatically while the view is gone, like `pause.autoSub`. Show a small overlay on the canvas. Pause controls stay available.

```ts
// Lost → trying to restore
"view.lost": "The view paused. Redrawing…",
"view.lost.sr": "The view paused. Your run is paused while it redraws.",  // long (53), polite

// Restored
"view.restored": "View restored. Still paused.",
"view.restored.sr": "View restored. Your run is paused. Resume when ready.",  // long (53)

// Couldn't restore (e.g. no `webglcontextrestored` within ~5 s, or restore throws)
"view.lostFinal.heading": "The 3D view couldn't restart",
"view.lostFinal.body": "Switch to the 2D view to keep playing. Your saved progress is safe.",
"view.lostFinal.cta": "Continue in 2D",      // primary: swap to 2D, keep the run paused
"view.lostFinal.reload": "Reload",           // secondary

// If the current run can't continue across the swap, use this body + CTA instead
"view.lostFinal.bodyNewRun": "Start a fresh run in the 2D view. Your saved progress is safe.",
"view.lostFinal.ctaNewRun": "Play in 2D",
```

- After a restore, the run stays paused. The player resumes it, so nobody comes back to a fox already in the flames.
- "Couldn't restart" says what happened without "failed" or "error". The body leads with the way forward. "Your saved progress is safe" matches `error.generic.body`.
- Move focus to the primary CTA when the final overlay appears. Its heading is the dialog's accessible name.
- Choosing 2D here sets the View setting to 2D (same rules as §3).

---

## 6. Loading the 3D view

Shown on the title/stage while the Three.js chunk downloads and the scene builds. Skip it if loading takes under ~300 ms, so it doesn't flash.

```ts
"loading.view3d": "Drawing the forest…",
"loading.view3d.sr": "Loading the 3D view",       // aria-live polite, once
"loading.view3dSlow": "Still drawing…",            // after ~4 s
"loading.done.sr": "Ready",                        // optional, announce when Play becomes enabled
```

"Drawing the forest" matches the M1 error heading ("The forest can't be drawn here") and describes what the player is about to see. The SR text is literal, because a metaphor gives no status.

---

## 7. Meta

Only the description changes. Title, OG title and README intro stay as they are. The README intro could add "in 3D" if marketing wants it.

```ts
"meta.description": "Race a wildfire as a fox through a 3D forest. Lead rabbits to safety and burn firebreaks to protect them. A calm, hopeful browser runner.", // 137
"meta.ogDescription": "A fox, a wildfire and the rabbits who follow, in a glowing 3D forest. Lead them to the stream and keep it safe. Play free in your browser.", // optional, 138
```

---

## 8. Rationale

- **"3D view / 2D view", not "2.5D" or "renderer".** Players know "3D", and "view" says only the look changes, not the game. "The game plays the same" puts that in words for screen-reader users.
- **Option descriptions trade gain against cost in one line.** High names what you see (bloom, shimmer, firelight). Medium and Low name what you give up and where they fit. Players pick by device ("older phones"), not by knowing graphics terms.
- **Auto is the default, and it doesn't nag.** Its promise is in its description, its current level is in Settings, and the run stays free of technical messages. This keeps the calm-under-pressure voice.
- **Notices make no apology and assign no blame.** "Using the 2D view on this device" states the fact. It doesn't say the device is bad or that the player did anything wrong.
- **Interruptions keep the run safe.** The game pauses through the interruption and the restore, and the next step is always one tap ("Continue in 2D"). This mirrors M1's auto-pause and error copy.
- **The comfort note answers a fear before it's asked.** People who rely on Reduced motion or Reduced flashing often worry that a "High" setting will bring flashing back. One line says it won't.
