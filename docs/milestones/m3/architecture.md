# Ember Run — M3 Architecture: Feel (juice + first audio pass)

Vision: [`docs/GAME_DESIGN.md`](../../GAME_DESIGN.md) §1 pillar 1 (Flow) and 5 (Atmosphere), §3.1 movement, §3.9 audio, §6 M3.
Exit test (§6): players want "one more run". Proxy we can verify automatically: every player action and every key event has immediate audiovisual feedback; no action feels dead. Human playtest pending like M2.

## Process note
Started while M2's human playtest is pending, at the owner's request ("continue building"). M3 is renderer-independent so it doesn't build on unverified visuals. Logged in decisions.md.

## Scope
IN
1. **Movement feel** (sim, small and test-covered): jump buffer + coyote already exist (0.1 s) — verify and tune; variable jump height; landing recovery (brief speed dip on hard landings, none on slopes); dash startup/recovery; downhill speed reward that feels like Alto ("a good line rewards you with speed").
   Any sim change must keep the refuge/backburn tests passing; tuning goes in config.ts.
2. **Visual juice** (render, both 3D and 2D where cheap): landing squash + dust puff scaled by impact speed; jump stretch; dash streak + speed lines when speed > threshold; ember pickup flash; follower-join "pop" + trail sparkle; refuge-banked burst; near-miss heat vignette pulse; camera micro-kick on landing/dash (disabled under reduced motion); HUD meter pulse on stamina empty and heat critical (CSS, respects reduced motion).
3. **Haptics**: `navigator.vibrate` short patterns on touch devices for landing (hard), dash, ember pickup, refuge banked, run over; off under a "Vibration" setting; never on desktop.
4. **Audio (first pass)** — new `src/audio/`:
   - Procedural Web Audio (no audio files in M3, zero download cost): noise-based fire crackle + low roar bed scaled by fire nearness/intensity; wind bed scaled by speed and wind; footsteps synced to gait phase (surface-aware: grass / ash / water splash); jump/land; dash whoosh; ember pickup sizzle + carried hiss; ember drop ignition whump; follower join (soft chirp); sheltered (water plop + calm chord); refuge banked (gentle chime arpeggio); refuge failed / followers scattered (soft descending rustle, never harsh); close call (heartbeat thump); run over (calm fade); UI clicks.
   - Optional sample upgrade path later (M29): sound IDs are abstract; synth implementations live behind `SoundBank`.
   - Mixer: master / sfx / ambience buses, compressor/limiter on master, ducking of ambience under key stingers, spatial pan by screen-x (StereoPanner) and distance attenuation for fire.
   - Lifecycle: AudioContext created/resumed on first user gesture (autoplay policy); suspended on pause/tab hidden; resumed on resume; disposed nodes pooled; ≤ 24 simultaneous voices (voice stealing by priority).
   - Settings: Sound on/off (also `M` key), Master volume, Effects volume, Ambience volume; persisted. Respect reduced motion? No — audio has its own settings. Reduced flash doesn't affect audio.
   - Accessibility: audio is never the only channel — every audio cue already has a visual/toast/announcement. Captions are out of scope.

OUT: music (M29), recorded samples (M29), voice, per-biome ambience (world expansion).

## Module layout
```
src/audio/
  AudioEngine.ts   context lifecycle, buses, limiter, voice pool + stealing, setVolumes, suspend/resume, dispose
  synth.ts         pure-ish synthesis helpers: noise buffers (seeded at startup), envelopes, filters, oscillators → returns node graphs
  soundBank.ts     SoundId union → play(id, params) implementations using synth.ts
  ambience.ts      continuous beds (fire roar/crackle, wind, water near stream) driven per frame by AudioScene params
  scene.ts         PURE: maps world snapshot + events → AudioScene params (bed levels, pan, footstep triggers from gait phase, which stingers to play). Fully unit-tested
src/game/
  feel.ts          PURE: maps world events + fox state deltas → FeelCues (landing impact, dash, near-miss…) consumed by renderer juice + haptics + audio. Unit-tested
  haptics.ts       vibrate patterns, gated by setting + touch + support
```
- Loop wiring: `loop.ts` gets one `FeelCues` per frame from `feel.ts` (derived from world state + drained events) and fans out to renderer (`renderer.cue?.(cue)` optional method on GameRenderer), audio, haptics. Renderers implement juice from cues; the sim stays unaware.
- `GameRenderer` gains optional `cue(c: FeelCue): void` — both renderers implement it (3D fully, 2D the cheap subset).

## Testing
- Unit: feel.ts cue derivation (landing impact thresholds, near-miss), audio scene.ts (bed levels vs nearness, pan, footstep cadence vs speed, surface switching, stinger mapping per event), AudioEngine with a fake AudioContext (voice cap + stealing, suspend on pause/hidden, settings → gains, mute key), haptics gating, settings persistence, any sim tuning (existing refuge scenario tests must stay green).
- Browser (Playwright): no console errors with audio on; AudioContext starts only after a gesture; mute toggles; pause suspends context; 20 restarts don't grow live voice/node count (expose a debug counter via ?debug=1).
