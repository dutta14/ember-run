# M1 decisions

| # | Type | Decision | Options considered | Why | Source |
| --- | --- | --- | --- | --- | --- |
| 1 | Product | Concept: Ember Run, a fox outruns a wildfire and saves animals | Updraft (wingsuit), Swell (surfing), Ember Run | The strategy layer (using the fire) adds depth beyond movement | Owner, 2026-12-18 |
| 2 | Product | Side-on camera | Side-on, angled top-down | Keeps the flow and look of Alto. Strategy plays out along one line | Owner |
| 3 | Product | Endless runs with groups of three goals | Endless, hand-made levels | Replayable, and matches the Alto reference | Owner |
| 4 | Architecture | UI in Solid 1.9, game drawn with PixiJS 8 | React, Solid; drawing the game with the UI framework | Neither framework should draw a game at 60 fps. Solid is smaller and updates only what changes. Solid 2 isn't supported by vite-plugin-solid yet | Architect, owner |
| 5 | Architecture | Game rules are pure and deterministic: seeded randomness, fixed 60 Hz updates, smoothing between them | Variable-timestep updates | Runs can be replayed and tested, with no frame-rate dependence | Architect |
| 6 | Architecture | Fire grid stored in typed arrays, three fuel layers per 1 m column, only simulated near the player | 2D cell grid | Matches the side-on game and stays cheap | Architect |
| 7 | Product | A refuge banks only once the ground to its left has fully burnt. The catch-up fire stays left of any refuge with animals sheltering. A 90 s fallback settles a refuge that never resolves | Bank when the rightmost fire passes the refuge (original architecture) | The original rule let spot fires bank refuges early, which made backburning pointless | PM review |
| 8 | Product | Rabbits shelter only when the fox lands in the stream, so jumping over one doesn't count | Shelter as soon as the fox is inside the stream's x-range | Makes sheltering a choice the player makes on purpose | PM |
| 9 | Product | Tone: animals "run off" or "scatter", and the run ends when "the heat turned you back". No deaths shown | | Hopeful, respectful of real wildfires | Design, copy |
| 10 | Design | Safe vs dangerous ground is told apart by shape and brightness, never red vs green alone | Color alone | Accessibility | Designer |
| 11 | Design | Actors drawn larger than true scale; a minimum pixels-per-meter on short screens | True scale | At the architecture's scale the fox would be about 13 px tall on a phone | Designer |
| 12 | Architecture | Backburns are their own low-intensity kind of fire (0.2× intensity, 0.85× spread, no spot fires) | One kind of fire for everything | Makes the player's own fire predictable and controllable | Engineer, while tuning |
| 13 | Architecture | `FIRE.UP_TWO` raised from 0.55 to 1.1; spot fires land at least 12 m behind the fox; a refuge fails at 0.22 heat exposure held for 0.6 s | The spec values | With the spec values the treetops never caught fire, and refuges failed or banked unfairly | Engineer, while tuning |
| 14 | Architecture | Rabbits that arrive after their refuge has resolved count with its outcome | Leave them uncounted | Bug: they were stuck uncounted forever | QA and code review |
| 15 | Architecture | The game area captures the pointer while it's pressed | Listen for releases on `window` | Bug: jump stuck on when the mouse was released off the game area | Code review |
