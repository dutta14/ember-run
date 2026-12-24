# Ember Run — M3.5 Copy: Visual fidelity + music bed

New and changed user-facing strings for M3.5. M3.5 changes how the game looks and adds a music bed. It says almost nothing new. Every M1–M3 string stays as it is, except the five replacements in §2–§4. The voice, tone and banned-word rules in [`../m1/copy.md`](../m1/copy.md) still apply, and so do the settings and sound conventions in [`../m2/copy.md`](../m2/copy.md) and [`../m3/copy.md`](../m3/copy.md). Keys follow `src/copy.ts` style. Per the architecture, add the new music keys in their own append-only block.

**Conventions (same as M3):**
- Limits: slider labels ≤ 16, slider descriptions ≤ 50, other descriptions and notes ≤ 60. Every string below is within its limit (checked by script).
- **Player-facing words:** "music", "sound", "volume". Never "bus", "pad", "generative", "procedural", "BGM", "soundtrack" or "score" in visible text. "Score" already means points in this game.
- Graphics words stay plain: "shadows", "glow", "fire", "trees". Never "LUT", "grade", "tone mapping", "impostor" or "shader".
- Slider changes announce `settings.saved` once on `change`, as in M3.

---

## 1. Settings: Music volume slider (new)

A fourth slider in the existing Sound group, built from the same row as the other three (`VOLUME_ROWS` in `Settings.tsx`). **Order:** Master, Music, Effects, Ambience. Music sits right under Master because it's the slider players will reach for most, either to turn it down or to turn it off. Default 40.

```ts
// Visible label = accessible name (same pattern as settings.volume.master / .effects / .ambience)
"settings.volume.music": "Music volume",            // 12
// Description via aria-describedby
"settings.volume.music.desc": "Soft, slow music that plays throughout.", // 39
```

**Value and screen-reader value text: no new keys.** The Music slider reuses the shared keys, exactly like the other three:

```ts
"settings.volume.value": "{pct}%",                  // visible value
"settings.volume.valuetext": "{pct} percent",       // aria-valuetext
"settings.volume.valuetextZero": "0 percent, silent", // aria-valuetext at 0
```

Example readout: "Music volume, slider, 40 percent. Soft, slow music that plays throughout."

**Rationale**
- **"Music volume", not "Music".** It matches the M3 rule: a screen-reader user who tabs straight to the slider hears only its name, and "Music" alone could be a switch.
- **The description sets expectations, not genre.** "Soft, slow" tells players it won't compete with the fire or the cues. "Plays throughout" explains why it doesn't stop between runs, so nobody thinks it's stuck. It avoids the words "ambient" and "ambience", which already belong to the fire, wind and water slider.
- **"Silent" at 0 is the answer for players who want no music.** No separate music on/off switch. The slider at 0 does the job, and a fifth control would add clutter.

---

## 2. Settings: Sound switch descriptions (replace)

The Sound switch and the M key now silence music too. The current descriptions list only game sounds, so a player could reasonably expect music to keep playing when sound is off.

| Key | Current | Replace with |
|---|---|---|
| `settings.sound.on.desc.kbd` | `Fire, wind, footsteps and cues. M turns it on or off.` | `Music, fire, wind, footsteps and cues. M turns it on or off.` (60) |
| `settings.sound.on.desc.touch` | `Fire, wind, footsteps and cues.` | `Music, fire, wind, footsteps and cues.` (38) |

**Rationale:** adding one word keeps the list accurate and answers "does M stop the music?" before anyone asks. Music goes first because it's the new sound and the one most players will notice.

No change to `settings.volume.master.desc` ("Sets the level for every sound."), `settings.sound.offNote`, the M-key toasts or `a11y.mSound`. They already cover music.

---

## 3. Settings: Graphics level descriptions (replace)

The tiers now differ in shadows and fire detail, not just glow and shimmer (architecture §Tiers and §4). The current Low line, "No glow effects", now hides what Low gives up, and Medium's "No heat shimmer" implies that shimmer is the only thing it's missing.

| Key | Current | Replace with |
|---|---|---|
| `settings.graphics.high.desc` | `Bloom, heat shimmer and the most firelight.` | `Real shadows, light through smoke and heat shimmer.` (51) |
| `settings.graphics.medium.desc` | `No heat shimmer. Smooth on most devices.` | `Soft shadows, no heat shimmer. Smooth on most devices.` (54) |
| `settings.graphics.low.desc` | `No glow effects. Smoothest on older phones.` | `Simpler fire, no shadows or glow. Smoothest on older phones.` (60) |

Unchanged: `settings.graphics.desc`, `settings.graphics.auto.desc`, `settings.graphics.comfort`, `settings.graphics.only3d` (still true: the 2D view gets music but no art pass), and the View descriptions.

**Rationale**
- **Each line names what you see, then what it costs.** The three lines step down in the same order (shadows, then light, then fire detail), so players can compare tiers at a glance.
- **"Real" vs "Soft" shadows** is the honest player-level difference between the High shadow map and the Medium blob shadows, without naming either.
- **"Bloom" goes.** It's the only jargon in the old set, and "light through smoke" is the High-only effect players will actually notice now.
- **"Fewer trees" is left out on purpose.** It's true, but it sounds like a gameplay change. The trees you can hit come from the sim and don't change.
- **The endings stay** ("Smooth on most devices", "Smoothest on older phones"), so returning players recognise the options.

---

## 4. Settings: Reduced motion description (replace)

Reduced motion now also stops tree sway and flame turbulence (architecture §Accessibility). The players who use this setting are the ones who most need to know that swaying trees stop.

| Key | Current | Replace with |
|---|---|---|
| `settings.reducedMotion.desc` | `Steadier camera, fewer particles and gentler transitions.` | `Steadier camera and trees, fewer particles, gentler moves.` (58) |

**Rationale:** "and trees" adds the new behaviour in two words and stays under the 60 limit. "Calmer flames" was considered and left out: flames still flicker in brightness, so "calmer" could suggest that Reduced motion also covers flashing, which is the job of Reduced flashing. "Gentler moves" replaces "gentler transitions" only to fit the limit; the meaning is the same.

---

## 5. What M3.5 doesn't need

- **No "Tap to start music" prompt.** Music starts on the first tap, click or key press, under the M3 unlock rule. Before that there's nothing to hear and nothing to explain. The M3 §4 "revisit in M29" note stands: add `title.soundAfterTap` only if music must play before any gesture.
- **No music toast, announcement or "now playing".** Music is a bed, not an event. Announcing it would break the calm it exists to create.
- **No music error copy.** If sound is unavailable, the existing `settings.sound.unavailable` note already replaces the whole group, Music slider included.
- **No new loading, notice or meta copy.** The new graphics load with the existing `loading.view3d` ("Drawing the forest…"), and "a glowing 3D forest" in the meta copy is still accurate.
- **No new controls.** The controls lines don't change; M already covers all sound.

---

## 6. Summary of keys

**New (append-only music block):** `settings.volume.music`, `settings.volume.music.desc`.
**Changed:** `settings.sound.on.desc.kbd`, `settings.sound.on.desc.touch`, `settings.graphics.high.desc`, `settings.graphics.medium.desc`, `settings.graphics.low.desc`, `settings.reducedMotion.desc`.
**Reused unchanged:** `settings.volume.value`, `settings.volume.valuetext`, `settings.volume.valuetextZero`.
