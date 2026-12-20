# Ember Run — M1 Copy

Source of truth for every user-facing string in M1. Keys match the PM spec's Content spec (§4) IDs exactly. Keys that aren't in the spec are additions requested for this pass and are marked `// new`.

**Conventions for engineering**
- `{placeholders}` are interpolated. `{n}` is an integer. `{pct}` is 0–100. `{secs}` is whole seconds. `{name}` is an objective name. `{score}` is pre-formatted with thousands separators.
- Arrays are **variants**. Pick at random, but never repeat the last-shown variant (`pickVariant(list, lastIndex)`). Announcer text always uses index 0 so screen-reader output stays predictable.
- `_one` / `_other` keys are plural forms. Use `_one` when `n === 1`.
- `.sr` keys are the screen-reader (announcer or `aria-*`) text when it differs from the visual toast. If there's no `.sr` key, announce the visual text.
- Limits: buttons ≤ 16, HUD labels ≤ 12, toasts ≤ 32 (this brief is stricter than the spec's 40), announcements ≤ 40, hints ≤ 60, headlines ≤ 32, body ≤ 120. `toast.objective` uses the spec's 60 because it embeds an objective name. Every string below is within its limit (checked by script).
- Units are always `m`, with a space: `120 m`. Screen-reader text spells out "metres" because some voices read "m" as "minutes".
- Words never used anywhere: die, dead, death, killed, burned (of an animal), perish, victim, game over, fail/failed (in player-facing text), lose/lost (of rabbits).

---

## 1. Voice & tone

1. **Calm under pressure.** Short, steady sentences, even when the fire is close. Urgency comes from the verb, not exclamation marks. Use at most one "!" per screen.
   - Do: "Too hot. Find water or space."
   - Don't: "WATCH OUT!!! You're burning up!"
2. **Hopeful, never morbid.** Rabbits *run off* or *scatter*, and they always get away. The fox is *turned back by the heat* and *slips away to rest*. Nobody dies.
   - Do: "A rabbit ran off."
   - Don't: "You lost a rabbit." / "Rabbit died."
3. **Quietly brave.** Celebrate care, not domination. The fox protects; it doesn't defeat the fire.
   - Do: "3 safe. Your backburn held."
   - Don't: "Fire destroyed! +250 combo!"
4. **Plain verbs, second person, present tense.** Say what to do and what happens next. Name the real key or button.
   - Do: "Press E before the stream to backburn."
   - Don't: "Utilize the ember mechanic strategically."
5. **Respect the fire.** Wildfire is real and it is not a joke, a villain or a punchline. Describe it plainly: heat, flames, smoke, front.
   - Do: "The fire passed. They're safe."
   - Don't: "Toasty!" / "Hot stuff!" / "Roasted."

---

## 2. Title screen

```ts
// Title
"title.name": "Ember Run",
"title.tagline": "Outrun the fire. Bring them home.",
"title.play": "Play",
"title.settings": "Settings",
"title.howTo": "How to play",                  // new: secondary button that toggles the 3 steps
"title.best": "Best: {score}",
"title.bestDistance": "Farthest: {n} m",        // new: optional, shown beside best score
"title.objectivesHeading": "Level 1",
"title.levelComplete": "Level 1 complete",
"title.levelCompleteSub": "All three done. Run on for a new best.", // new
"title.storageWarning": "Progress can't be saved in this browser. You can still play.",

// Controls summary (shown for the current input mode)
"title.controls.kbd": "→ push · ← brake · Space jump (hold to leap) · Shift dash · E ember · Esc pause",
"title.controls.touch": "Tap to jump · hold to leap · Dash · Ember · Brake · ‖ pause",
"title.controls.kbd.sr": "Right arrow to push, left arrow to brake, Space to jump, hold to leap, Shift to dash, E for ember, Escape to pause.", // new
"title.controls.touch.sr": "Tap anywhere to jump, hold to leap. Buttons for Dash, Ember and Brake. Pause is top right.", // new

// First-run "How to play" (shown expanded on first launch, collapsed afterwards)
"title.howToHeading": "How to play",           // new
"title.howTo.1": "Run ahead of the fire. Jump, leap and dash to keep your lead.",
"title.howTo.2": "Run past rabbits to gather them. Stop in a stream to shelter them.",
"title.howTo.3": "Drop an ember just before the stream. The burned gap keeps them safe.",
```

---

## 3. HUD

```ts
// Visible labels
"hud.distance": "{n} m",
"hud.score": "{n}",
"hud.following": "Following {n}",
"hud.saved": "Saved {n}",
"hud.heat": "Heat",
"hud.stamina": "Stamina",
"hud.ember": "Ember",
"hud.soaked": "Soaked",
"hud.nextRefuge": "Stream {n} m",
"hud.wind": "Wind {n}",
"hud.pause": "Pause",

// Touch buttons (visible label = aria-label)
"touch.dash": "Dash",
"touch.ember": "Ember",
"touch.brake": "Brake",

// Accessible names / values
"hud.distance.sr": "{n} metres",
"hud.score.sr": "Score {n}",
"hud.following.sr": "{n} rabbits following",
"hud.following.sr_one": "1 rabbit following",
"hud.saved.sr": "{n} rabbits saved",
"hud.saved.sr_one": "1 rabbit saved",
"hud.nextRefuge.sr": "Next stream in {n} metres",
"hud.wind.sr": "Wind {n} metres per second, at your back",
"hud.fireGap": "Fire {n} m behind",
"hud.fireGap.sr": "Fire {n} metres behind",

// role="meter": aria-label is the label; aria-valuetext is the template
"hud.heat.valuetext": "Heat {pct} percent",
"hud.heat.valuetextWarn": "Heat {pct} percent. Too hot",
"hud.heat.valuetextSoaked": "Heat {pct} percent. Soaked, heat-proof",
"hud.stamina.valuetext": "Stamina {pct} percent",
"hud.stamina.valuetextLow": "Stamina {pct} percent. Too low to dash",
"hud.stamina.valuetextSmoke": "Stamina {pct} percent. Smoke is slowing recovery",
"hud.ember.valuetext": "Ember, {secs} seconds left",
"hud.ember.valuetextFading": "Ember fading, {secs} seconds left",

// Tooltips (title attribute on desktop only, never required to understand the HUD)
"hud.heat.tip": "Rises near flames. Cool off in water or open ground.",
"hud.stamina.tip": "Dashing uses stamina. Smoke slows recovery.",
"hud.ember.tip": "Drop it on fuel before it fades.",
"hud.soaked.tip": "Flames can't add heat while you're soaked.",

// Refuge marker text in the world (≤ 4 chars; shapes carry the meaning)
"world.refuge.idle": "",
"world.refuge.sheltering": "{n}",
"world.refuge.banked": "{n}",
"world.refuge.failed": "",
```

---

## 4. In-run events

Toasts ≤ 32 chars. Announcer text ≤ 40 chars. Variants rotate as described in Conventions; the announcer uses index 0.

```ts
// followerJoined
"toast.followerJoined": [
  "A rabbit joined you",
  "Another rabbit in line",
  "A rabbit falls in behind",
  "One more follows you",
],
"toast.followersJoined": "{n} rabbits joined you",         // announcer, combined (n ≥ 2)
"toast.lineFull": "Your line is full",
"toast.lineFull.sr": "Your line is full. 6 is the most", // new

// followerScattered
"toast.scattered": [
  "A rabbit ran off",
  "A rabbit scattered",
  "A rabbit bolted for cover",
],
"toast.scatteredMany": "{n} rabbits ran off",              // announcer, combined (n ≥ 2)

// sheltered
"toast.sheltered_one": "1 sheltering in the stream",
"toast.sheltered": "{n} sheltering in the stream",

// refugeBanked
"toast.banked_one": [
  "1 safe. The fire passed.",
  "1 safe. The stream held.",
],
"toast.banked": [
  "{n} safe. The fire passed.",
  "{n} safe. The stream held.",
  "{n} safe and sound.",
],
"toast.bankedProtected_one": "1 safe. Your backburn held.",
"toast.bankedProtected": "{n} safe. Your backburn held.",

// refugeFailed
"toast.failed": [
  "Too hot. They fled downstream.",
  "Too hot. They ran for cover.",
],

// emberPicked
"toast.emberPicked": [
  "Ember in mouth",
  "Ember carried. Find fuel.",
  "Got an ember",
],
"toast.emberPicked.sr": "Ember in mouth. 14 seconds",

// emberDropped
"toast.emberDropped": [
  "Backburn lit",
  "Backburn lit. Clear the way.",
  "Burn line started",
],
"toast.nothingToBurn": "Nothing to burn here",
"toast.nothingToBurn.sr": "Nothing to burn here. Still carrying",
"toast.noEmber": "No ember in reach",

// emberOut
"toast.emberFading": "Ember fading",                       // announcer only
"toast.emberOutExpired": "Your ember went out",
"toast.emberOutWater": "The water put out your ember",

// soaked
"toast.soaked": [
  "Soaked. Heat-proof for now.",
  "Soaked. Flames can't touch you.",
],
"toast.soaked.sr": "Soaked. Heat-proof for a moment",

// closeCall
"toast.closeCall": [
  "Close call +50",
  "Just made it +50",
  "Cooled off in time +50",
],
"toast.closeCall.sr": "Close call. 50 points",

// Heat warning (crossing 0.75)
"toast.tooHot": [
  "Too hot. Find water or space.",
  "Too hot. Get clear of flames.",
],

// Stamina (announcer only, first time per run)
"toast.lowStamina": "Not enough stamina to dash",

// objectiveComplete (spec limit 60)
"toast.objective": "Objective complete: {name}",

// runOver (announcer, once; body limit 120)
"announce.runOver": "The heat turned you back. Score {score}. {n} metres. {saved} saved.",
"announce.runOverBest": "The heat turned you back. New best: {score}. {n} metres. {saved} saved.",
```

### Contextual hints (once per install, ≤ 60 chars)

```ts
"hint.jump.kbd": "Space to jump. Hold it to leap further.",
"hint.jump.touch": "Tap to jump. Hold to leap further.",
"hint.dash.kbd": "Shift to dash ahead. It uses stamina.",
"hint.dash.touch": "Dash bursts you ahead. It uses stamina.",
"hint.recruit": "Run past rabbits to bring them along",
"hint.emberDrift": "Glowing drift ahead. Embers can be carried.", // new: first drift on screen
"hint.grabEmber.kbd": "Near the flames? Press E to grab an ember.",
"hint.grabEmber.touch": "Near the flames? Tap Ember to grab one.",
"hint.refugeAhead": "Stream ahead. It's a safe place for rabbits.", // new: first refuge on screen
"hint.backburn.kbd": "Press E just before the stream to backburn",
"hint.backburn.touch": "Tap Ember just before the stream to backburn",
"hint.emberNearWater": "Water puts embers out. Drop it before the stream.", // new
"hint.shelter": "Stop in the stream to shelter your rabbits",
"hint.waitPass": "They're safe once the fire passes them",
"hint.followersDanger": "Your rabbits are too close to the flames. Move on.", // new
```

---

## 5. Pause, Settings, Run Over, Objectives

```ts
// Pause
"pause.heading": "Paused",
"pause.autoSub": "Paused while you were away.",   // new: shown after blur/hidden auto-pause
"pause.resume": "Resume",
"pause.restart": "Restart",
"pause.settings": "Settings",
"pause.quit": "Quit to title",
"pause.quitNote": "Best scores count only when a run ends.", // new: small text under Quit

// Settings
"settings.heading": "Settings",
"settings.reducedMotion": "Reduced motion",
"settings.reducedMotion.desc": "Steadier camera, fewer particles and gentler transitions.",
"settings.reducedFlash": "Reduced flashing",
"settings.reducedFlash.desc": "A steady fire glow with no flicker or flashing light.",
"settings.osDefault": "Matches your system setting until you change it.", // new: under Reduced motion
"settings.saved": "Saved",                         // new: brief status after a toggle
"settings.savedSession": "Applied for this visit",  // new: same, when storage is unavailable
"settings.back": "Back",

// Run Over: headline (pick ONE, in priority order)
"runOver.heading.newBest": "New best. Time to rest",             // 1. best beaten
"runOver.heading.savedMany": "{n} rabbits safe. Well run",         // 2. saved ≥ 3
"runOver.heading.savedSome": "They made it. You did too",          // 3. saved 1–2
"runOver.heading.heat": "The heat turned you back",                // 4. saved 0 (default)

// Run Over: subline (matches the headline's outcome)
"runOver.sub": "The fox slipped away to rest.",
"runOver.sub.savedMany": "The fox slipped away to rest. They're safe because of you.",
"runOver.sub.savedSome": "The fox slipped away to rest. Every one counts.",
"runOver.sub.savedNone": "The fox slipped away to rest. Next run, lead one to a stream.",
"runOver.sub.sheltering": "Some were still sheltering. Rabbits count once the fire has passed them.",

// Run Over: stats
"runOver.score": "Score",
"runOver.distance": "Distance",
"runOver.saved": "Rabbits saved",
"runOver.lost": "Ran off",
"runOver.protected": "Refuges protected",
"runOver.sheltering": "Still sheltering",
"runOver.newBest": "New best!",
"runOver.again": "Run again",
"runOver.title": "Title",
"runOver.objectivesHeading": "Level 1",

// Objectives
"obj.save3InRun": "Save 3 rabbits in one run",
"obj.save3InRun.desc": "Get 3 rabbits to safety in a single run. They count once the fire passes them.",
"obj.backburnRefuge": "Protect a refuge with a backburn",
"obj.backburnRefuge.desc": "Burn the ground just before a stream, then shelter rabbits there until the fire passes.",
"obj.reach800": "Run 800 m",
"obj.reach800.desc": "Stay ahead of the fire for 800 metres.",
"obj.state.done": "Done",
"obj.state.todo": "Not yet",
"obj.state.new": "Just now",                       // new: badge for objectives completed this run
"obj.item.sr": "{name}: {state}",                  // new: accessible name, e.g. "Run 800 m: Done"
```

---

## 6. Empty, error and device states

```ts
// localStorage unavailable (title footer; also see settings.savedSession)
"title.storageWarning": "Progress can't be saved in this browser. You can still play.",

// WebGL / renderer init failed (full-screen, replaces the canvas)
"error.webgl.heading": "The forest can't be drawn here",
"error.webgl.body": "Ember Run needs WebGL. Turn on hardware acceleration or try another browser.",
"error.webgl.retry": "Try again",
"error.generic.heading": "Something went wrong",
"error.generic.body": "Reload the page to start a fresh run. Your saved progress is safe.",
"error.generic.reload": "Reload",

// Portrait phone (coarse pointer, aspect < 1); game pauses
"rotate.heading": "Turn your phone sideways",
"rotate.body": "Ember Run plays in landscape. Your run is paused and waiting.",
"rotate.bodyTitle": "Ember Run plays in landscape.", // when shown before any run starts

// No best yet (title hides best when 0; this is for screen readers only if needed)
"title.best.empty": "No best score yet",
```

---

## 7. Meta

```ts
"meta.title": "Ember Run: outrun the wildfire",
"meta.description": "Race ahead of a wildfire as a fox, lead rabbits to safety and burn firebreaks to protect them. A calm, hopeful browser runner.",
"meta.ogTitle": "Ember Run: lead them out of the fire",
"meta.ogDescription": "A fox, a wildfire and the rabbits who follow. Lead them to the stream and keep it safe. Play free in your browser.",
"meta.readmeIntro": "Ember Run is a calm, side-scrolling browser runner. You're a fox racing ahead of a wildfire, gathering rabbits along the way and leading them to the safety of a stream. Carry embers to burn firebreaks behind each refuge so they're still there when the fire passes.",
```

---

## 8. Rationale

- **"Turned back by the heat", not "game over".** It's literal (the heat meter maxed out), it keeps the fox alive and it frames ending a run as a choice to rest, not a punishment. That lowers the sting and makes "Run again" an easy next tap.
- **Outcome headlines lead with the rabbits.** "3 safe" first, then the ending. Players remember what they protected. That reinforces the M1 loop the fun gate measures: lead, shelter, backburn.
- **"Safe" and "ran off" are the only outcome words.** Two plain, symmetric words keep the HUD, toasts and stats consistent and never imply harm. "Failed" stays internal to code.
- **Short, action-first hints that name the real key** ("Press E just before the stream") teach in context. That matches the PM goal of playing before reading. "Just before" is easier to picture than "upwind".
- **Variants only on high-frequency events** (join, scatter, bank, ember, close call) avoid a robotic feel. The announcer always uses variant 0, so screen-reader users get stable wording they can learn.
- **Screen-reader variants spell out units and state**, because "m" is ambiguous in speech and a meter's value means little without context ("too low to dash").
- **Meta copy puts the verbs and stakes first** ("race", "lead", "protect") for scanning and search, and "calm, hopeful" sets the tone before anyone presses Play.
