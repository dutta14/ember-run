# Modes: normal, Zen, and the end of the season

[← Game design](../GAME_DESIGN.md) · Section numbers continue the original single-file design doc.

Ember Run has two modes. **Normal mode** is the game: run ahead of the fire, save animals, chase goals. **Zen mode** is the world without the threat: the same forest months later, regrowing, with the animals you saved living in it. Normal mode's campaign (levels 1–10) ends in a finale that leads straight into Zen mode.

Both serve the north star directly: *the world is the reward*. Zen mode is where you go to look at it; the ending is the moment the game hands it to you.

## 3.12 The two modes at a glance

| | Normal mode | Zen mode |
| --- | --- | --- |
| **When** | The forest is burning | Months later, the fire long gone. Day and night keep cycling |
| **What you do** | Gather animals, carry embers, backburn, bank refuges | Walk through the regrowth and find the animals you saved |
| **Threat** | Fire, heat, stamina, wind, smoke | None. No fire, heat or stamina; nothing can go wrong |
| **Score and goals** | Score, best distance, levels of three goals | None. No score, goals, timer or informational HUD |
| **How it ends** | Each run ends when the heat turns you back. The campaign ends with the finale after level 10 (§3.12.2) | It doesn't. You leave from the pause menu |
| **Animals** | Followers you protect | Residents: the animals you saved, where you saved them |
| **Milestone** | Built; onboarding is M15 — First-minute onboarding, the ending M27 — The end of the season | M21 |

## 3.12.1 Zen mode (M21)

### The idea

You walk the land of your last run, months after the fire went through. The ground is ash and charcoal with green coming back through it: grass shoots, fireweed, aspen suckers. Most trees are charred snags. Where you banked a refuge, the forest is greener, because your backburn kept the fire off it, and the animals you saved there live there now: rabbits along the stream bank, deer grazing in the old meadow, young owls on a snag with their parent.

It answers the question a run leaves open (*what happened to them?*) and shows that the backburn worked, without a single word of tutorial.

### Rules

- **Unlock:** Zen mode unlocks the first time a refuge banks with at least one animal in it. The unlock is saved at that moment, together with the land to revisit (see the lifetime record below), so it survives a closed tab. The run-over screen says so once ("Zen mode is open"), and from then on the title shows a fourth quiet link beside How to play · Settings · Goals. Before that, the link isn't shown, so the minimal title (M3.6) stays minimal for a first-time player.
- **Which land:** the **most recent run that saved at least one animal**.
  - **Geography:** the base terrain, streams and biome order regenerate from that run's seed and world-generation version.
  - **Refuges:** banked refuges are **restored from their saved definitions**, never rediscovered by simulating fire. A burnt meadow only exists because of a run's backburns, so it can't be regenerated from the seed alone. If the generation version has changed since, the islands are laid onto the current terrain at their saved spans.
  - **Extent:** the land runs from the start of that run and carries on past where it ended, so you can walk both ways and the walk forward is endless.
- **Where you start:** beside the most recently banked island (after the finale, the rain clearing, §3.12.2), with its residents in the first view. The payoff is never a long walk away.
- **Who lives there:**
  - **At your refuges:** the most recent 20 refuges banked in that run (in banking order) appear at their saved spans as green islands, each with the animals saved there, by species and count. Every rescue still counts in the lifetime totals.
  - **Everywhere else:** a sparse scattering of residents drawn from your **lifetime record** of saved animals (below), so a long-time player's forest is fuller than a new player's. Density is capped by the wildlife budget, not by the record: the record changes how full the forest feels, not the frame time.
  - **Growing up:** months have passed, so owlets appear as young owls with a parent; rabbits and deer appear as themselves.
  - **Behaviour:** residents go about their lives (grazing, hopping, preening). They notice the fox and look up, but they don't flee and can't be gathered. They are scenery with a life, not followers.
  - **Every quality tier:** island residents are never removed for quality. Low shows fewer of them (a bounded number per island), never none. The Low-tier rule "only birds and sound" (§3.8.3) applies to ambient wildlife, not to your residents.
- **The fox:**
  - Walks on its own by default (about a third of normal cruise speed). → trots; ← walks back at the same pace, so turning round costs nothing.
  - Jump works as normal. There is no dash and no stamina.
  - Water is just water: wading splashes, with no soak timer or ember to put out.
  - **E sits.** The fox sits down, its automatic walking stops, and the camera eases out slowly to frame the scene. Only an explicit movement or jump input ends it. It's the one "verb" Zen mode adds, and it reuses the D2 pull-back.
- **No fail state, no score:** no fire ever ignites. Heat, stamina, embers, the director, followers, refuge banking and scoring are all off. Nothing in Zen mode changes progress, goals or best scores.
- **Leaving:** pause (Esc, or the pause button on touch), then *Back to title*. There's no run-over screen.
- **Time and weather:**
  - **Time:** day and night keep cycling, using the M20 day/night system at its normal pace. Each visit starts in early morning, and the clock runs from there.
  - **Night:** with no fire to light it, Zen mode's night is lit by moonlight and a cool sky, and the fox and residents stay readable. Residents settle at dusk (rabbits by their burrows, deer bedded down), and owls are most active at night. From M24, fireflies come out at dusk.
  - **Weather:** gentle only. Soft morning mist and light rain are allowed. Heat waves, smoke inversions and dry lightning never happen, since they exist to threaten a run.

### What you see and hear

- **Look:** the "after" state of every biome: charred-stage trees (snags), ash ground with green breaking through, clear streams. A calm colour grade with green accents and no amber, following the time of day: warm dawn, clear day, cool blue night. Refuge islands are visibly unburnt, greener and fuller, so they read from a distance.
- **2D:** the Pixi fallback supports Zen mode with its simpler look (D1: same game, lighter presentation).
- **Sound:** only the calm layer of the music bed, never the tense or urgent layers. Ambience: wind, water, and the residents' calls. From M22 the returning birds come in too.
- **Entry card:** "Months later." fades in over the first view and out after a few seconds. With reduced motion, it appears and disappears without a fade.
- **No informational HUD:** no score, distance, heat or goals. Touch keeps its movement and jump controls, and the pause control stays.

### Accessibility

- Entering Zen mode is announced politely ("Months later. The forest is growing back.").
- Passing a refuge island is announced politely, at most once per island and rate-limited (for example "Rabbits you saved, by the stream"), so a screen-reader player gets the same payoff as a sighted one.
- Reduced motion: no camera drift while sitting (a held wider frame), fewer and slower residents, no card fade.
- Keyboard, touch and one-button play all work. In one-button mode the fox walks on its own and the button jumps; *Sit* and *Walk on* are in the pause menu.

### Lifetime record of saved animals

Today's save file only keeps best score, best distance, goals and hints, and the sim's `refugeBanked` event and `RunStats` carry only totals. M21 extends the bank event with the refuge's identity, kind, span and animals by species, and adds three fields to the save file (progress schema v2):

- **`zenUnlocked`:** set explicitly the first time a refuge banks with an animal in it. Nothing else unlocks Zen mode for a new v2 player.
- **`rescued`:** lifetime counts of saved animals by biome and species. It never decreases.
- **`zenLand`:** the land to revisit:
  - **Run:** the seed and world-generation version of the most recent run that saved an animal, and how far it went.
  - **Islands:** its banked refuges in banking order (stable ID, kind, span from x0 to x1, and animals by species), keeping the most recent 20.

**When it's written:** on every bank, in one save write, the lifetime counts and the current run's `zenLand` are updated together (and `zenUnlocked` on the first one), like goals today. A run's first rescue replaces the previous `zenLand`; runs that save nothing never touch it. Closing the tab mid-run loses neither the animals nor the land.

**Migrating from v1:** a player with any best score or completed goal is given `zenUnlocked`, written in the migration so later checks never re-derive it from best scores. With no `zenLand` yet, Zen mode uses a fixed showcase seed until their next rescue. Every valid v1 field carries over unchanged, and invalid fields are dropped one by one, as `loadProgress` does today. If storage is unavailable, the record lives in memory for the visit, as progress does today.

### How it fits the architecture

- **Modes are data.** A `RUN_MODES` rules table (`normal`, `zen`) says which systems step: fire, director, embers, heat, stamina, followers, refuge banking, scoring, and the fox's pace profile. `World` orchestrates the systems a mode turns on; rules don't branch on the mode name. Normal mode's GOLDEN test is unchanged.
- **Generated geography plus saved overlays.** Base terrain, streams and biomes come from the same seeded generation in both modes. Refuge islands are saved overlays restored on top. Residents are placed by their own `deriveRng` stream, so they never shift normal-mode seeds.
- **The resident system is built here.** M21 builds the reusable foundation for calm animals in the world: seeded placement, pooling, quality tiers and calm behaviours. M22 extends it with ambient species and the alert and flee states, rather than building a second system.
- **Presentation reads the mode.** Renderers pick the "after" scene preset (charred stage, regrowth layer, grade, no fire cards or smoke). Audio creates no fire buses. The UI shows no informational HUD.
- **Content through the registry.** Regrowth vegetation and refuge-island dressing are content entries per biome (asset row A7.5), with procedural placeholders until authored assets land.
- **Budget:** a Zen scene costs no more than a calm scene of the same biome under the M12 budgets, at any time of day. With no fire or smoke it should be cheaper; the regrowth layer is instanced. The fidelity gate checks Zen at dawn, day and night.
- **Test seam:** the debug hook reports the mode and the resident counts per refuge island, so E2E can assert that the animals saved in a run appear in Zen mode.

### Tests (M21 definition of done)

- **Vitest:**
  - Across the seed sweep, nothing ever ignites in Zen mode, and score and progress don't change.
  - Zen base terrain matches normal terrain for the same seed.
  - Two different input histories on the same seed (one banking a burnt meadow) restore their own islands.
  - Saving: a rescue followed by a reload, with no run-over, keeps the unlock, the counts and the land. A run with no rescues leaves the land unchanged. The v1 → v2 migration handles partially invalid saves. The lifetime record only ever grows.
  - Resident placement is deterministic per seed.
  - Sitting holds across many steps and ends only on movement or jump input.
  - The day/night clock runs in sim time from early morning, so the same visit length gives the same time of day. Threatening weather never occurs in Zen mode.
- **E2E:**
  - A seeded run that banks a refuge unlocks Zen mode.
  - Zen mode opens from the title, starts beside the most recent island with its residents in view, and has no informational HUD or run-over screen.
  - The animals saved in that run are reported at their refuge island.
  - On touch, the movement, jump and pause controls work.
  - Pause → *Back to title* returns to the title.
  - It works in the 2D renderer.

### Out of scope for M21

- Several seasons or stages of regrowth.
- A photo mode, collectibles, or goals inside Zen mode.
- Naming animals.
- Ambient wildlife beyond your residents: M22–M24 add it.
- Adaptive music: M29.

### How later milestones extend it

- **M22–M23:** each adds its wildlife to Zen mode in its calm state only (no alert or flee, since there is no fire).
- **M24:** adds the first returners (a bird on a charred snag, beetles on ash) and the small life (butterflies, bees, dragonflies).
- **M25:** new characters can walk it.
- **M27:** the finale's epilogue opens Zen mode (§3.12.2).
- **M29:** Zen mode gets its own arrangement in the adaptive music, and the final art pass.

## 3.12.2 The end of normal mode (M27)

### What ends

Runs stay endless (D4). What ends is the **campaign**: once you've completed all ten levels, the fire season ends. The finale needs no new rules: it pays off the rain that already brings relief at biome boundaries (M17) and Zen mode (M21).

### The last run

- **Arming the finale:** completing the 30th goal (the last goal of level 10) arms the finale. That run ends normally. Its run-over screen adds one line ("The season is turning."), and the title tagline changes ("The rains are coming."). The **next** run is the finale. It's its own run, rather than starting the moment the last goal ticks, so it has a full arc and the player chooses when to play it.
- **The finale run:** a normal run plus one seeded weather event, **the season-breaking rain**. It's a deliberate, scoped exception to D4 (runs are endless) and D7 (the wildfire never stops). Both still apply to every other run, and to the finale until the rain succeeds. The sim owns it as a small state machine, stepped in fixed sim ticks, so it's identical at any frame rate and across pauses:
  1. **Armed:** the run plays normally.
  2. **Warning:** the first time the run's furthest distance crosses the second generated biome boundary (about 3 km; M27 tunes it against the difficulty curve), the rain is announced like every M20 weather event (sky, sound, HUD). Walking back across the boundary doesn't trigger it again.
  3. **The storm moves in (about 20–30 seconds):** rain is a sim field, not a switch. It sweeps along the fire from upwind as an advancing rain front, and its intensity rises over fixed ticks. Under the rain, fuel moisture climbs, spread slows to zero, and burning cells lose intensity and go out one by one, crowns first, then shrubs, then ground fire. The fire visibly dies from one end of the front to the other. Heat still applies until the fire near the fox is out, so the run can still be lost here.
  4. **Success tick:** the tick the last burning cell goes out (with a cap: when the storm reaches full strength, any cell still burning goes out then). From this tick on, **every ignition source is off**: the director, crown spotting, lightning, and ember drops (a carried ember fizzles in the rain). If heat would end the run on the same tick, success wins.
- **Settling the rescue (once, on the success tick):**
  - Every refuge still sheltering banks under the normal scoring rules, including the backburn bonus where it applies.
  - The animals with the fox shelter in a **rain clearing**, a refuge created at the fox's position. They score like a banked refuge at that distance, with no backburn bonus. Followers still running to catch up join it.
  - The run ends with a "season ended" outcome rather than a heat run-over. It goes through the same run-over record as any run, so best score, best distance and goals update as normal.
  - One save write commits the run's statistics, the rescues, `zenLand` (this run, with the rain clearing as its newest island) and `seasonComplete`, before the ending starts.
- **If the heat wins first:** the run ends like any other, and the finale stays armed for the next run. Nothing is lost.

### The storm, built for real

The rain is the ending's main event, so it's built to the same fidelity bar as the fire. It extends the rain relief that M17 adds at biome boundaries: the same rain system, scaled up into a season-ending storm.

- **Before (the warning):**
  - Clouds build on the upwind horizon and roll in over the smoke column. The sky darkens, and the fire's amber light starts to fight a cooler grey.
  - The wind shifts and gusts (leaves and smoke turn, as in M20).
  - Distant thunder rolls. The first heavy drops land, leaving dark spots on ash and stone.
- **The storm arrives:**
  - The rain front is visible as a moving wall of rain, with sheets and streaks at several depths, slanted by the wind. You can see it cross the land toward the fire.
  - The ground darkens and turns glossy under it, puddles form, and streams swell.
  - Where rain meets flame, the flames shrink and gutter, and **steam** rises white in place of black smoke.
  - Embers hiss out mid-air. The smoke column breaks up and thins as the storm passes.
- **The fire dies in front of you:** cells go out in the order the sim puts them out, so the player watches the front collapse: crowns first, then shrubs, then the last ground fire flickering out into steam. The final flames die where the player can see them.
- **The fox and animals:** the fox's fur darkens with wet and it shakes itself once the fire near it is out (the shake M9.99 builds for leaving a stream). The followers huddle in close, then lift their heads.
- **Light:** the colour grade moves from fire amber to a storm blue-grey, and the vignette relaxes. After the last flame, a break in the clouds lets light through over the route.
- **Sound:** the rain grows from patter to a downpour, with drops on leaves, rock and water. Flames hiss and sizzle where they go out, and the fire's roar fades out under the storm. The tense and urgent music layers fall away to the calm bed.
- **Readability:** the rain must never hide the fox, the followers or the last flames. Rain layers sit behind and around them, not over them.
- **Quality tiers:**
  - **High:** layered rain particles, splashes, wet-surface sheen and per-cell steam.
  - **Medium:** fewer layers and no surface sheen.
  - **Low:** a screen-space rain layer, a darkened ground tint and pooled steam puffs.
  - Every tier stays within the M12 frame budget at peak storm, with the fire still burning underneath.
- **2D:** the Pixi fallback draws the rain sheets, the steam and the fire dying, in its lighter style.
- **Fidelity gate:** the storm passes the art-direction gate like any visible feature, at 1× and 2×, at day and at night, against reference footage of heavy rain on a wildfire.

### The ending

1. **The fire goes out.** The storm passes over the last flames (above). The fox slows to a stop and the followers gather round it. The camera pulls back over the route you ran, now dark with rain and steaming (D2: a pull-back, never a cut). Caption: "The rains came."
2. **Months later.** A slow dissolve into Zen mode on the same seed, the land you just ran, regrowing. As always, it starts in early morning and the day/night cycle runs on from there. You start beside the rain clearing with the animals you just saved: the fox is home, among the neighbours it ran for (GAME_DESIGN §1). The finale's islands (the most recent 20) hold their animals, and your lifetime record fills the rest of the forest.
3. **Credits.** A short, quiet column drifts up over the walk. You can move the whole time, and you can skip it (Esc, or tap the *Skip* control). When it's done, you stay in Zen mode; pause leads back to the title.

The season is recorded as complete in the success-tick save, so closing the tab during the ending or credits doesn't mean replaying the finale.

### After the ending

- **The title changes, permanently:** the ember logo carries a small green sprout (the designer finalises it), and the Goals flyout reads "Season complete".
- **Normal mode carries on:** endless runs for best score and distance, with every unlocked character.
- **Replaying:** the Goals flyout offers *Play the last run again*, which arms the finale for the next run. It never resets progress.

### Accessibility

- The rain warning, the fire going out and the ending are each announced politely.
- Reduced motion: the pull-back becomes a held wide frame followed by a fade, and the rain is drawn as fewer, slower streaks.
- Reduced flash: the storm has no lightning flashes; thunder is sound only.
- The credits are real text, in reading order for screen readers. They're readable at 1× on a phone and never block input.

### Persistence

- **`seasonComplete`:** set in the success-tick save. It drives the title sprout and the Goals text.
- **`finaleArmed`:** true when every goal is done and the season isn't complete yet, or after *Play the last run again*. It's cleared in the success-tick save.

### Tests (M27 definition of done)

- **Vitest:**
  - Completing the last goal arms the finale.
  - The warning fires once, when the furthest distance first crosses the second boundary, and recrossing doesn't trigger it again.
  - The build-up and success happen on the same tick at different frame rates and across a pause.
  - After success, every fire cell is out and no ignition source (director, spotting, lightning, ember drop) lights anything.
  - The rain field moves from upwind, and cells under it go out in a deterministic order: crowns, then shrubs, then ground. The full-strength cap puts out anything left.
  - Heat and success on the same tick: success wins.
  - Settlement happens exactly once: sheltering refuges bank, the rain clearing holds the fox's followers, and bests and goals update.
  - A heat run-over before success keeps the finale armed.
  - *Play the last run again* re-arms it without touching progress.
- **E2E:** with a debug-seeded save where every goal is done:
  - The title tagline shows the finale.
  - Fast-forwarding to the rain warning, then watching in real frames: the storm appears (the debug hook reports rain intensity and the number of burning cells falling), the fire goes out, and the ending captions are announced.
  - The storm draws without console errors on Low and in 2D.
  - The epilogue opens Zen mode on the same seed, beside the rain clearing.
  - The credits can be skipped.
  - The title then shows "Season complete".

### Out of scope for M27

- New Game+, resetting progress, or a second season.
- Multiple endings.
- Achievements.
- Sharing the ending (M30's share card may pick it up).

Its dependencies are M17 (rain relief), M20 (weather), M21 (Zen mode), M25 (levels 1–10) and M26 (Badger).
