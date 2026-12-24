# Ember Run — M3 Copy: Feel (haptics + first audio pass)

New user-facing strings for M3. M3 changes how the game sounds and feels, not what it says. Every M1 and M2 string stays as it is, except the keyboard controls lines in §3, which gain the M key. The voice, tone and banned-word rules in [`../m1/copy.md`](../m1/copy.md) still apply, and so do the settings conventions in [`../m2/copy.md`](../m2/copy.md). Keys follow `src/copy.ts` style.

**Conventions (same as M1 and M2, plus):**
- Limits: switch and slider labels ≤ 16, legends ≤ 24, slider descriptions ≤ 50, other descriptions and notes ≤ 60, toasts ≤ 24 (this brief), announcements ≤ 40. Every string below is within its limit (checked by script). The controls lines are exempt, like their M1 versions.
- `{pct}` is a whole number from 0 to 100, the same as the M1 meters.
- **Player-facing words:** "sound", "volume", "effects", "ambience", "vibration". Never "audio context", "Web Audio", "autoplay", "haptics", "bus", "SFX" or "mute" in visible text. "Mute" is fine in screen-reader text for the M key, where it's the shortest clear verb.
- Changes save the same way as M1 and M2: `settings.saved` / `settings.savedSession`. For sliders, announce "Saved" once when the player stops adjusting (on `change`, not on every `input`). The slider already speaks its value, so a "Saved" on every step is noise.

---

## 1. Settings: Sound

A group (`<fieldset>` + `<legend>`) below Graphics and View. Order: Sound switch, the three volume sliders, then Vibration (touch devices only).

```ts
// Legend. Use the second one when the Vibration row is shown, so the heading covers everything inside it.
"settings.sound": "Sound",
"settings.soundVibration": "Sound and vibration",

// Master switch (role="switch"). Default: on. Also toggled by the M key.
"settings.sound.on": "Sound",
"settings.sound.on.desc.kbd": "Fire, wind, footsteps and cues. M turns it on or off.",
"settings.sound.on.desc.touch": "Fire, wind, footsteps and cues.",

// Shown under the switch, only while sound is off. Sliders stay usable, so players can set levels before turning sound back on.
"settings.sound.offNote": "Sound is off. Volume changes apply when it's on.",

// Optional, iPhone and iPad only: the ringer switch silences web sound, and players blame the game
"settings.sound.silentSwitch": "Your phone's silent switch can mute the game too.",

// Sliders (input type="range", 0–100). Visible label = accessible name. Description via aria-describedby.
"settings.volume.master": "Master volume",
"settings.volume.master.desc": "Sets the level for every sound.",
"settings.volume.effects": "Effects volume",
"settings.volume.effects.desc": "Footsteps, jumps, embers and rabbits.",
"settings.volume.ambience": "Ambience volume",
"settings.volume.ambience.desc": "The fire, the wind and the water.",

// aria-valuetext for all three sliders. Visible value next to the slider is "{pct}%".
"settings.volume.value": "{pct}%",
"settings.volume.valuetext": "{pct} percent",
"settings.volume.valuetextZero": "0 percent, silent",

// Vibration switch (role="switch"). Default: on. Render the row only where touch AND navigator.vibrate both exist.
"settings.vibration": "Vibration",
"settings.vibration.desc": "A short pulse when you land, dash or save rabbits.",
```

**Accessible names:** the group's name is the legend. Each control's name is its visible label, and its description is its `.desc`. Example readout: "Sound and vibration, group. Sound, switch, on. Fire, wind, footsteps and cues." … "Effects volume, slider, 80 percent. Footsteps, jumps, embers and rabbits."

**Why slider labels repeat "volume":** a screen-reader user who tabs straight to a slider hears only its name. "Effects" alone could be a visual setting. "Effects volume" can't be.

**Vibration row:** hide it, don't disable it, where vibration isn't supported (desktop, iPhone Safari). A disabled switch that can never turn on is just clutter. Show the plain "Sound" legend then.

---

## 2. M key: sound on/off

Works on the title screen, mid-run and while paused. Show the visible text in the normal toast slot; announce the `.sr` text politely. It replaces any earlier sound toast that's still showing, so fast presses don't stack.

```ts
"toast.soundOn": "Sound on",
"toast.soundOn.sr": "Sound on. Press M to mute",
"toast.soundOff": "Sound off",
"toast.soundOff.sr": "Sound off. Press M to turn it on",
```

- The visible text stays two words because the player just pressed the key and only needs the result.
- The screen-reader text adds the way back. Someone who hit M by accident hears how to undo it, which matters most when the game has just gone silent.
- Don't add "Saved" here. Pressing M saves the setting quietly, like a switch flip in Settings.

---

## 3. Keyboard hint and screen-reader controls

These two strings replace their M1 versions. M goes just before Esc so the run controls stay together, with system keys at the end.

```ts
"title.controls.kbd": "→ push · ← brake · Space jump (hold to leap) · Shift dash · E ember · M sound · Esc pause",
"title.controls.kbd.sr": "Right arrow to push, left arrow to brake, Space to jump, hold to leap, Shift to dash, E for ember, M to turn sound on or off, Escape to pause.",

// Optional. Add beside a11y.escPauses if the stage's description lists keys.
"a11y.mSound": "M turns sound on or off.",
```

The touch line (`title.controls.touch`) doesn't change, because touch players have no M key. They use the Sound switch.

No new first-run hint is needed for M. The controls line already teaches it, and a mid-run hint about a setting would compete with hints about the fire and the rabbits.

---

## 4. "Tap to enable sound" — recommendation: **don't show it**

Browsers only start sound after a tap, click or key press. In Ember Run, the player always does that before any sound plays: pressing **Play** (click, tap, Enter or Space) is the first gesture, and the title screen has no music in M3. Sound starts with the run, so there's nothing to unlock and nothing to explain.

- A hint would teach players something they don't need to know and add a step to the first run.
- If the sound system is still asleep after Play (rare), try again on the next tap or key press, silently. The first jump will wake it.
- **Revisit in M29.** If title-screen music lands, sound would be expected before any gesture. Then add one quiet line under Play, e.g. `"title.soundAfterTap": "Sound starts when you press Play."`. Don't add it now.

---

## 5. Sound can't play — recommendation: **silent fallback, explained only in Settings**

If the browser can't play sound (Web Audio is missing, or the context throws on creation), the game plays on in silence. No toast, no announcement, no dialog.

```ts
// Replaces the Sound group's controls: the legend stays, switch and sliders are hidden, this note is shown and used as the group's description.
"settings.sound.unavailable": "Sound isn't available in this browser.",
"settings.sound.unavailable.sr": "Sound isn't available in this browser. The game plays the same.", // long (63), group description, not an announcement

// M key while sound is unavailable (toast + announce once per visit, then ignore the key)
"toast.soundUnavailable": "No sound in this browser",
```

- **Audio is never the only channel.** Per the architecture, every sound cue already has a visual, a toast or an announcement, so nobody loses information they need. An alert would interrupt every player to report something that doesn't change how they play.
- **Toasts are for the run** (see M2 §4). A technical notice at run start would compete with the fire and the rabbits.
- **Players who look for sound get an answer.** If they open Settings or press M, they're told plainly what's happening. The `.sr` version adds "The game plays the same", the same reassurance as `notice.fallback2d.sr`.
- **Keep the Vibration row** if it's supported. It doesn't depend on sound.
- No "failed", "error" or "crashed" (M2 convention). "Isn't available" states the fact and doesn't blame the player or their device.

---

## 6. Rationale

- **"Sound", not "Audio".** It's the word players use, and it reads the same in the legend, the switch, the toast and the M key line. One word everywhere makes the M toggle easy to remember.
- **Descriptions list what you'll hear, not how it works.** "Footsteps, jumps, embers and rabbits" lets a player tell Effects from Ambience in one glance, with no mixing jargon. Ambience names the fire first because it's the sound players will most want to adjust.
- **The master switch description names the M key on keyboard only.** Desktop players learn the shortcut where they'd look for it. Touch players never see a key they can't press.
- **"Silent" at 0 percent.** "0 percent" alone can sound like a reading glitch. "Silent" confirms the result, the same way the M1 meters add state ("Too low to dash").
- **"A short pulse", not "haptics" or "rumble".** Plain words that set the expectation: brief, not a long buzz. Naming three moments (land, dash, save rabbits) shows it's tied to play, not notifications. "Save rabbits" keeps the rabbits in the copy and stays hopeful.
- **The silent-switch note answers the most common phone complaint before it happens.** "Sound's on but I hear nothing" is usually the iPhone ringer switch, and players blame the game. One line on iOS saves a bad first impression.
- **No unlock prompt, no error notice.** Both describe browser mechanics that don't change how anyone plays. Leaving them out keeps the calm voice and keeps the screen for the fire, the fox and the rabbits.
