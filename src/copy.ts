/**
 * Every user-facing string in Ember Run (M1). Keys match the copy doc exactly.
 * Arrays are variants (see `pickVariant`); `.sr` keys are screen-reader text;
 * `_one` keys are singular forms (see `plural`).
 */
export const COPY = {
  // Title
  'title.name': 'Ember Run',
  'title.tagline': 'Outrun the fire. Bring them home.',
  'title.settings': 'Settings',
  'title.howTo': 'How to play',
  'title.best': 'Best: {score}',
  'title.bestDistance': 'Farthest: {n} m',
  'title.objectivesHeading': 'Level 1',
  'title.levelComplete': 'Level 1 complete',
  'title.levelCompleteSub': 'All three done. Run on for a new best.',
  'title.storageWarning': "Progress can't be saved in this browser. You can still play.",
  'title.controls.kbd': '→ push · ← brake · Space jump (hold to leap) · Shift dash · E ember · M sound · Esc pause',
  'title.controls.touch': 'Tap to jump · hold to leap · Dash · Ember · Brake · ‖ pause',
  'title.controls.kbd.sr':
    'Right arrow to push, left arrow to brake, Space to jump, hold to leap, Shift to dash, E for ember, M to turn sound on or off, Escape to pause.',
  'title.controls.touch.sr': 'Tap anywhere to jump, hold to leap. Buttons for Dash, Ember and Brake. Pause is top right.',
  'title.howToHeading': 'How to play',
  'title.howTo.1': 'Run ahead of the fire. Jump, leap and dash to keep your lead.',
  'title.howTo.2': 'Run past rabbits to gather them. Stop in a stream to shelter them.',
  'title.howTo.3': 'Drop an ember just before the stream. The burned gap keeps them safe.',
  // M3 (D7c): the wildfire is endless; refuges are checkpoints.
  'title.howTo.4': "The fire never stops. Each stream is a checkpoint, so keep running.",
  'title.best.empty': 'No best score yet',
  // M3.6: minimal title. The prompt label follows state.input; Space also starts but isn't advertised.
  'title.prompt.kbd': 'Press Enter to play',
  'title.prompt.touch': 'Tap to play',
  'title.goals': 'Goals',
  'title.goals.progress': '{done}/{total}',
  'title.goals.progress.sr': 'Goals, {done} of {total} done',
  'title.controlsHeading': 'Controls',
  'title.howTo.close': 'Close how to play',
  /** Screen-reader suffix on the How to play footer prompt, so it isn't a second identical "Press Enter to play". */
  'title.howTo.play.sr': ', closes How to play',
  'title.goals.close': 'Close goals',

  // HUD
  'hud.distance': '{n} m',
  'hud.score': '{n}',
  /** M4.5 U1: names the number under the distance (it read as a bug unlabelled). */
  'hud.score.label': 'Score',
  'hud.following': 'Following {n}',
  'hud.saved': 'Saved {n}',
  'hud.heat': 'Heat',
  'hud.stamina': 'Stamina',
  'hud.ember': 'Ember',
  'hud.soaked': 'Soaked',
  'hud.nextRefuge': 'Stream {n} m',
  'hud.wind': 'Wind {n}',
  'hud.pause': 'Pause',
  'touch.dash': 'Dash',
  'touch.ember': 'Ember',
  'touch.brake': 'Brake',
  'hud.distance.sr': '{n} metres',
  'hud.score.sr': 'Score {n}',
  'hud.following.sr': '{list} following',
  'hud.saved.sr': '{n} animals saved',
  'hud.saved.sr_one': '1 animal saved',
  'hud.nextRefuge.sr': 'Next stream in {n} metres',
  'hud.wind.sr': 'Wind {n} metres per second, at your back',
  'hud.fireGap': 'Fire {n} m behind',
  'hud.fireGap.sr': 'Fire {n} metres behind',
  'hud.fireGapHeld': 'Fire stopped {n} m behind',
  'hud.fireGapHeld.sr': 'Fire stopped {n} metres behind',
  'hud.caller.behind': '{name} {n} m back',
  'hud.caller.behind.sr': '{name} calling {n} metres behind you',
  'name.rabbit': 'Rabbit',
  'name.deer': 'Deer',
  'name.owlet': 'Owlet',
  'hud.heat.valuetext': 'Heat {pct} percent',
  'hud.heat.valuetextWarn': 'Heat {pct} percent. Too hot',
  'hud.heat.valuetextSoaked': 'Heat {pct} percent. Soaked, heat-proof',
  'hud.stamina.valuetext': 'Stamina {pct} percent',
  'hud.stamina.valuetextLow': 'Stamina {pct} percent. Too low to dash',
  'hud.stamina.valuetextSmoke': 'Stamina {pct} percent. Smoke is slowing recovery',
  'hud.ember.valuetext': 'Ember, {secs} seconds left',
  'hud.ember.valuetextFading': 'Ember fading, {secs} seconds left',
  'hud.heat.tip': 'Rises near flames. Cool off in water or open ground.',
  'hud.stamina.tip': 'Dashing uses stamina. Smoke slows recovery.',
  'hud.ember.tip': 'Drop it on fuel before it fades.',
  'hud.soaked.tip': "Flames can't add heat while you're soaked.",
  'world.refuge.idle': '',
  'world.refuge.sheltering': '{n}',
  'world.refuge.banked': '{n}',
  'world.refuge.failed': '',
  'world.refuge.safe': 'Safe',
  // M3 (§4.1b): world-space label over the first backburned gap of a run.
  'world.firebreak': 'Firebreak',
  'inset.sheltering': '{name} {n} · {count} sheltering',
  'inset.danger': '{name} {n} · fire closing in',
  'inset.banked': '{name} {n} · {count} safe',
  'inset.failed': '{name} {n} · they ran off',

  // In-run events
  'toast.followerJoined': ['A rabbit joined you', 'Another rabbit in line', 'A rabbit falls in behind', 'One more follows you'],
  'toast.followersJoined': '{n} rabbits joined you',
  'toast.lineFull': 'Your line is full',
  'toast.lineFull.sr': 'Your line is full. 6 is the most',
  'toast.scattered': ['A rabbit ran off', 'A rabbit scattered', 'A rabbit bolted for cover'],
  'toast.scatteredMany': '{n} animals ran off',
  'toast.sheltered_one': '1 sheltering in the stream',
  'toast.sheltered': '{n} sheltering in the stream',
  'toast.banked_one': ['1 safe. The fire passed.', '1 safe. The stream held.'],
  'toast.banked': ['{n} safe. The fire passed.', '{n} safe. The stream held.', '{n} safe and sound.'],
  'toast.bankedProtected_one': '1 safe. Your backburn held.',
  'toast.bankedProtected': '{n} safe. Your backburn held.',
  // M3 (§4.1b, D6, D7)
  'toast.fireStopped': 'The fire stopped at your firebreak',
  'toast.fireStoppedSaved': 'Animals saved. The fire stopped at your firebreak',
  'toast.fireStopped.sr': 'The fire stopped at your firebreak.',
  'toast.fireStoppedSaved.sr': 'Animals saved. The fire stopped at your firebreak.',
  'toast.sparksJumped': 'Sparks jumped the gap!',
  'toast.sparksJumped.sr': 'Sparks jumped the gap. The fire is behind you again.',
  'toast.soundOn': 'Sound on',
  'toast.soundOn.sr': 'Sound on. Press M to mute',
  'toast.soundOff': 'Sound off',
  'toast.soundOff.sr': 'Sound off. Press M to turn it on',
  'toast.soundUnavailable': 'No sound in this browser',
  'toast.failed': ['Too hot. They fled downstream.', 'Too hot. They ran for cover.'],
  'toast.emberPicked': ['Ember in mouth', 'Ember carried. Find fuel.', 'Got an ember'],
  'toast.emberPicked.sr': 'Ember in mouth. 14 seconds',
  'toast.emberDropped': ['Backburn lit', 'Backburn lit. Clear the way.', 'Burn line started'],
  'toast.nothingToBurn': 'Nothing to burn here',
  'toast.nothingToBurn.sr': 'Nothing to burn here. Still carrying',
  'toast.noEmber': 'No ember in reach',
  'toast.emberFading': 'Ember fading',
  'toast.emberOutExpired': 'Your ember went out',
  'toast.emberOutWater': 'The water put out your ember',
  'toast.soaked': ['Soaked. Heat-proof for now.', "Soaked. Flames can't touch you."],
  'toast.soaked.sr': 'Soaked. Heat-proof for a moment',
  'toast.closeCall': ['Close call +50', 'Just made it +50', 'Cooled off in time +50'],
  'toast.closeCall.sr': 'Close call. 50 points',
  'toast.tooHot': ['Too hot. Find water or space.', 'Too hot. Get clear of flames.'],
  'toast.lowStamina': 'Not enough stamina to dash',
  'toast.objective': 'Objective complete: {name}',
  'announce.runOver': 'The heat turned you back. Score {score}. {n} metres. {saved} saved.',
  'announce.runOverBest': 'The heat turned you back. New best: {score}. {n} metres. {saved} saved.',

  // Hints
  'hint.jump.kbd': 'Space to jump. Hold it to leap further.',
  'hint.jump.touch': 'Tap to jump. Hold to leap further.',
  'hint.dash.kbd': 'Shift to dash ahead. It uses stamina.',
  'hint.dash.touch': 'Dash bursts you ahead. It uses stamina.',
  'hint.recruit': 'Run past rabbits to bring them along',
  'hint.emberDrift': 'Glowing drift ahead. Embers can be carried.',
  'hint.grabEmber.kbd': 'Near the flames? Press E to grab an ember.',
  'hint.grabEmber.touch': 'Near the flames? Tap Ember to grab one.',
  'hint.refugeAhead': "Stream ahead. It's a safe place for rabbits.",
  'hint.backburn.kbd': 'Press E just before the stream to backburn',
  'hint.backburn.touch': 'Tap Ember just before the stream to backburn',
  'hint.emberNearWater': 'Water puts embers out. Drop it before the stream.',
  'hint.shelter': 'Stop in the stream to shelter your rabbits',
  'hint.waitPass': "They're safe once the fire passes them",
  'hint.followersDanger': 'Your rabbits are too close to the flames. Move on.',
  // M3 (D7c): after the first save, explain why the fire keeps coming.
  'hint.fireEndless': "The fire won't stop. Run on to the next stream.",

  // Pause & settings
  'pause.heading': 'Paused',
  'pause.autoSub': 'Paused while you were away.',
  'pause.resume': 'Resume',
  'pause.restart': 'Restart',
  'pause.settings': 'Settings',
  'pause.quit': 'Quit to title',
  'pause.quitNote': 'Best scores count only when a run ends.',
  'settings.heading': 'Settings',
  'settings.reducedMotion': 'Reduced motion',
  'settings.reducedMotion.desc': 'Steadier camera and trees, fewer particles, gentler moves.',
  'settings.reducedFlash': 'Reduced flashing',
  'settings.reducedFlash.desc': 'A steady fire glow with no flicker or flashing light.',
  'settings.osDefault': 'Matches your system setting until you change it.',
  'settings.saved': 'Saved',
  'settings.savedSession': 'Applied for this visit',
  'settings.back': 'Back',

  // Settings: Sound (M3)
  'settings.sound': 'Sound',
  'settings.soundVibration': 'Sound and vibration',
  'settings.sound.on': 'Sound',
  'settings.sound.on.desc.kbd': 'Music, fire, wind, footsteps and cues. M turns it on or off.',
  'settings.sound.on.desc.touch': 'Music, fire, wind, footsteps and cues.',
  'settings.sound.offNote': "Sound is off. Volume changes apply when it's on.",
  'settings.sound.silentSwitch': "Your phone's silent switch can mute the game too.",
  'settings.sound.unavailable': "Sound isn't available in this browser.",
  'settings.sound.unavailable.sr': "Sound isn't available in this browser. The game plays the same.",
  'settings.volume.master': 'Master volume',
  'settings.volume.master.desc': 'Sets the level for every sound.',
  'settings.volume.effects': 'Effects volume',
  'settings.volume.effects.desc': 'Footsteps, jumps, embers and rabbits.',
  'settings.volume.ambience': 'Ambience volume',
  'settings.volume.ambience.desc': 'The fire, the wind and the water.',
  'settings.volume.value': '{pct}%',
  'settings.volume.valuetext': '{pct} percent',
  'settings.volume.valuetextZero': '0 percent, silent',
  'settings.vibration': 'Vibration',
  'settings.vibration.desc': 'A short pulse when you land, dash or save rabbits.',

  // Settings: Graphics + View (M2)
  'settings.graphics': 'Graphics',
  'settings.graphics.desc': 'Higher looks richer. Lower runs smoother.',
  'settings.graphics.auto': 'Auto',
  'settings.graphics.auto.desc': 'Adjusts as you play to keep the run smooth.',
  'settings.graphics.high': 'High',
  'settings.graphics.high.desc': 'Richest fire, real tree shadows, sun rays through smoke and heat shimmer.',
  'settings.graphics.medium': 'Medium',
  'settings.graphics.medium.desc': 'Soft shadows and the full colour grade, no heat shimmer. Smooth on most devices.',
  'settings.graphics.low': 'Low',
  'settings.graphics.low.desc': 'Simpler fire, trees and shadows, no glow. Smoothest on older phones.',
  'settings.graphics.autoNow': 'Now: {tier}',
  'settings.graphics.autoNow.sr': 'Auto is using {tier} right now',
  'settings.graphics.comfort': 'Reduced motion and flashing apply at every level.',
  'settings.graphics.only3d': 'Graphics levels apply to the 3D view.',
  'settings.view': 'View',
  'settings.view.3d': '3D',
  'settings.view.3d.desc': 'Depth, firelight and smoke. Best on newer devices.',
  'settings.view.2d': '2D',
  'settings.view.2d.desc': 'Flat and light. Runs on almost any device.',
  'settings.view.next': 'Changes start with your next run.',
  'settings.view.next.sr': 'View changes start with your next run',
  'settings.view.3dUnavailable': "The 3D view isn't available on this device.",

  // 3D view notices (M2)
  'notice.fallback2d': 'Using the 2D view on this device',
  'notice.fallback2d.sr': 'Using the 2D view on this device. The game plays the same.',
  'notice.fallbackSlow': 'Now using 2D for a smoother run',
  'notice.fallbackSlow.sr': 'Now using the 2D view for a smoother run. You can change this in Settings.',
  'view.lost': 'The view paused. Redrawing…',
  'view.lost.sr': 'The view paused. Your run is paused while it redraws.',
  'view.restored': 'View restored. Still paused.',
  'view.restored.sr': 'View restored. Your run is paused. Resume when ready.',
  'view.lostFinal.heading': "The 3D view couldn't restart",
  'view.lostFinal.body': 'Switch to the 2D view to keep playing. Your saved progress is safe.',
  'view.lostFinal.cta': 'Continue in 2D',
  'view.lostFinal.reload': 'Reload',
  'loading.view3d': 'Drawing the forest…',
  'loading.view3d.sr': 'Loading the 3D view',
  'loading.view3dSlow': 'Still drawing…',
  'loading.done.sr': 'Ready',

  // Run over
  'runOver.heading.newBest': 'New best. Time to rest',
  'runOver.heading.savedMany': '{n} safe. Well run',
  'runOver.heading.savedSome': 'They made it. You did too',
  'runOver.heading.heat': 'The heat turned you back',
  'runOver.sub': 'The fox slipped away to rest.',
  'runOver.sub.savedMany': "The fox slipped away to rest. They're safe because of you.",
  'runOver.sub.savedSome': 'The fox slipped away to rest. Every one counts.',
  'runOver.sub.savedNone': 'The fox slipped away to rest. Next run, lead one to safety.',
  'runOver.sub.sheltering': 'Some were still sheltering. They count once the fire has passed them.',
  'runOver.score': 'Score',
  'runOver.distance': 'Distance',
  'runOver.saved': 'Animals saved',
  'runOver.lost': 'Ran off',
  'runOver.protected': 'Saved by your backburn',
  'runOver.sheltering': 'Still sheltering',
  'runOver.newBest': 'New best!',
  'runOver.again': 'Run again',
  'runOver.title': 'Title',
  'runOver.objectivesHeading': 'Level 1',

  // Objectives
  'obj.save3InRun': 'Save 3 animals in one run',
  'obj.save3InRun.desc': 'Get 3 animals to safety in a single run. They count once the fire passes them.',
  'obj.backburnRefuge': 'Save rabbits using a backburn',
  'obj.backburnRefuge.desc': 'Burn the ground just before a stream, then shelter rabbits there until the fire passes.',
  'obj.reach800': 'Run 800 m',
  'obj.reach800.desc': 'Stay ahead of the fire for 800 metres.',
  'obj.state.done': 'Done',
  'obj.state.todo': 'Not yet',
  'obj.state.new': 'Just now',
  'obj.item.sr': '{name}: {state}',

  // Errors & device states
  'error.webgl.heading': "The forest can't be drawn here",
  'error.webgl.body': 'Ember Run needs WebGL. Turn on hardware acceleration or try another browser.',
  'error.webgl.retry': 'Try again',
  'error.generic.heading': 'Something went wrong',
  'error.generic.body': 'Reload the page to start a fresh run. Your saved progress is safe.',
  'error.generic.reload': 'Reload',
  'rotate.heading': 'Turn your phone sideways',
  'rotate.body': 'Ember Run plays in landscape. Your run is paused and waiting.',
  'rotate.bodyTitle': 'Ember Run plays in landscape.',

  // Meta
  'meta.title': 'Ember Run: outrun the wildfire',
  'meta.description':
    'Race a wildfire as a fox through a 3D forest. Lead rabbits to safety and burn firebreaks to protect them. A calm, hopeful browser runner.',
  'meta.ogTitle': 'Ember Run: lead them out of the fire',
  'meta.ogDescription':
    'A fox, a wildfire and the rabbits who follow, in a glowing 3D forest. Lead them to the stream and keep it safe. Play free in your browser.',
  'meta.readmeIntro':
    "Ember Run is a calm, side-scrolling browser runner. You're a fox racing ahead of a wildfire, gathering rabbits along the way and leading them to the safety of a stream. Carry embers to burn firebreaks behind each refuge so they're still there when the fire passes.",

  // UI-only additions not in the copy doc (accessible names for structural regions)
  'a11y.stage': 'Ember Run',
  'a11y.hud': 'Run status',
  'a11y.escPauses': 'Escape pauses.',
  'a11y.mSound': 'M turns sound on or off.',
  'a11y.comfort': 'Comfort settings',
  'a11y.newThisRun': 'new this run',

  // M3.5 music (append-only block, copy.md §1)
  'settings.volume.music': 'Music volume',
  'settings.volume.music.desc': 'Soft, slow music that plays throughout.',

  // M4 wind (T3, copy.md §6)
  'hud.windWarn.gust': 'Gust coming',
  'hud.windWarn.lull': 'Wind dropping',
  'hud.wind.gust': 'Gust {n}',
  'hud.wind.lull': 'Calm {n}',
  'hud.wind.gust.sr': 'Wind {n} metres per second, gusting',
  'hud.wind.lull.sr': 'Wind {n} metres per second, calm',
  'announce.windWarn.gust': 'Gust coming. The fire will run faster.',
  'announce.windWarn.lull': 'Wind dropping. The fire will slow.',
  'announce.windShift.gust': 'Gusting. The fire is running fast.',
  'announce.windShift.lull': 'The wind dropped. The fire has slowed.',
  'hint.wind': 'Watch the leaves. A gust makes the fire run faster.',

  // M4 followers (T1, copy.md §1–3, §8–9)
  'species.rabbit': '{n} rabbits',
  'species.rabbit_one': '1 rabbit',
  'species.deer': '{n} deer',
  'species.deer_one': '1 deer',
  'species.owlet': '{n} owlets',
  'species.owlet_one': '1 owlet',
  'hint.owlet.kbd': 'An owlet is calling behind you. Press ← to go back.',
  'hint.owlet.touch': 'An owlet is calling behind you. Brake to go back.',
  'toast.owletCarried': ['Owlet on your back', 'An owlet rides with you', 'Got the owlet'],
  'toast.owletCarried.sr': 'Owlet on your back. You run a bit slower',
  'hint.owletLoad': "Owlets weigh you down. You'll run and jump a little less.",
  'toast.carryFull': 'You can carry 2 owlets',
  'toast.carryFull.sr': 'Your back is full. 2 owlets is the most',
  'toast.owletSwoop': ['Its parent swooped in', 'A parent owl took it home', 'Safe with its parent now'],
  'toast.owletSwoop.sr': 'A parent owl flew the owlet to safety',
  'hint.owletSwoop': "A parent owl fetches any owlet you can't reach. It's safe.",
  'hud.carried.sr': 'Carrying {list}',
  'hint.deer': "A deer. It's sturdy and tramples brush as it runs.",
  'toast.deerJoined': ['A deer joined you', 'A deer falls in behind'],
  'toast.deerJoined.sr': 'A deer joined you',
  'hint.trample': "Deer flatten brush. Fire crawls slower where they've run.",
  'toast.deerScattered': ['A deer ran off', 'A deer bounded away'],
  'toast.deerFull': 'Two deer is the most',
  'runOver.savedBreakdown': '{list}',
  'title.howTo.5': 'Owlets ride on your back. Deer flatten brush as they run.',
  // Not in copy.md: the per-owlet polite call (PM §7 announcer row), worded from hint.owlet.
  'announce.owletCalling': 'An owlet is calling behind you.',

  // M4 refuges (T2, copy.md §4–5)
  'refuge.stream.name': 'Stream',
  'refuge.rock.name': 'Rocks',
  'refuge.meadow.name': 'Burnt ground',
  'hud.nextRefuge.rock': 'Rocks {n} m',
  'hud.nextRefuge.rock.sr': 'Next rock clearing in {n} metres',
  'hint.rockAhead': 'Rocks ahead. Nothing burns there, but nothing cools you.',
  'hint.rockNoWater': 'No water here, so no soaking. Arrive just ahead of the fire.',
  'toast.rockFull': 'Room for 4. The rest follow you',
  'toast.rockFull.sr': 'The rocks hold 4. The rest follow you',
  'toast.shelteredRock': '{n} sheltering on the rocks',
  'toast.shelteredRock_one': '1 sheltering on the rocks',
  'toast.closeCallRock': ['Close call +50', 'The rocks held, just +50'],
  'toast.closeCallRock.sr': 'Close call on the rocks. 50 points',
  'toast.bankedRock': ['{n} safe. The rocks held.', '{n} safe. The fire passed.'],
  'toast.bankedRock_one': '1 safe. The rocks held.',
  'toast.failedRock': 'Too hot. They ran off the rocks.',
  'world.meadow': 'Burnt ground',
  'announce.meadow': 'Safe burnt ground. Brake to shelter.',
  'hint.meadowShelter.kbd': 'Your backburn made safe ground. Hold ← on it to shelter.',
  'hint.meadowShelter.touch': 'Your backburn made safe ground. Hold Brake on it to shelter.',
  'toast.shelteredMeadow': '{n} sheltering on burnt ground',
  'toast.shelteredMeadow_one': '1 sheltering on burnt ground',
  'toast.bankedMeadow': '{n} safe. Saved by your backburn',
  'toast.bankedMeadow_one': '1 safe. Saved by your backburn',
  'toast.failedMeadow': 'A patch caught. They ran off.',
  'toast.failedMeadow.sr': 'An unburnt patch caught. They ran off.',
  'title.howTo.6': 'Rocks and your own burnt ground shelter them too.',
} as const;

type Copy = typeof COPY;
export type CopyKey = keyof Copy;
export type TextKey = { [K in CopyKey]: Copy[K] extends string ? K : never }[CopyKey];
export type VariantKey = { [K in CopyKey]: Copy[K] extends readonly string[] ? K : never }[CopyKey];

export type FmtVars = Readonly<Record<string, string | number>>;

/** Replace `{name}` placeholders. Unknown placeholders are left untouched. */
export function fmt(template: string, vars: FmtVars = {}): string {
  return template.replace(/\{(\w+)\}/g, (m, k: string) => {
    const v = vars[k];
    return v === undefined ? m : String(v);
  });
}

/** Look up a single-string key and interpolate. */
export function t(key: TextKey, vars?: FmtVars): string {
  return fmt(COPY[key], vars);
}

/** Use the `_one` form when n === 1 and it exists. */
export function plural(key: TextKey, n: number, vars?: FmtVars): string {
  const one = `${key}_one` as CopyKey;
  const raw = n === 1 && one in COPY ? COPY[one] : COPY[key];
  const s = typeof raw === 'string' ? raw : (raw[0] ?? '');
  return fmt(s, { n, ...vars });
}

/** Pick a variant index at random but never repeat `lastIndex`. */
export function pickVariantIndex(count: number, lastIndex: number, rand: () => number = Math.random): number {
  if (count <= 1) return 0;
  let i = Math.floor(rand() * (count - 1));
  if (i >= lastIndex && lastIndex >= 0) i++;
  return Math.min(i, count - 1);
}

/** Thousands-separated integer, e.g. 1,240. */
export function formatInt(n: number): string {
  return Math.round(n).toLocaleString('en-US');
}
