# Ember Run: After M30

[← Roadmap](ROADMAP.md) · A brainstorm from the end of Phase 5 (owner, 2026-12-26), to revisit later. Nothing here is planned or scheduled; the game roadmap ends at M30.

The question: imagine M30 has shipped and the product is a success. Where would we take it next?

At that point we'd own three things:

1. **A game people play.** A calm, beautiful runner about rescue under pressure, with seasons, Zen mode, offline play and installable on phones.
2. **An engine that's proven twice.** The genre kernel plus the asset pipeline, already used by two games.
3. **A public research record.** The research lane and the agent interface: a game built in the open by human-AI teams, with data and papers.

Most games only have the first. We'd use all three, roughly in this order.

## Horizon 1: deepen the game (first 6–12 months after ship)

- **Daily seeded run.** Everyone plays the same seed each day, with a shareable result card (like Wordle). We already have deterministic seeds, the social card style and replay determinism. It's the cheapest way to get people back every day.
- **Ghost replays.** Because the sim is deterministic, a whole run is just a seed plus inputs, a few kilobytes. You could race a friend's ghost fox or watch the best run of the day, with no server-side simulation.
- **New regions as seasons.** Eucalyptus bushfire in Australia, boreal fire in Canada, Mediterranean scrub. M17 made each biome a data entry, so a region is mostly content plus a few fire rules. Each one launches like a season.
- **Accessibility as a selling point.** Zen mode, reduced motion and one-button play are already planned. Pushing further (a full one-switch mode, audio-described runs) would make it one of the few action games people with motor or visual impairments can play.

## Horizon 2: the kernel becomes the platform (year 1–2)

The roadmap says to extract an engine only once a third game needs it, and that's when this happens.

- **A third game from outside the team.** Give the kernel and the asset contract to a few indie devs or a game jam. Flood, avalanche or rising tide: the same "gather, carry, deliver while a hazard spreads" loop with different hazards and different creatures. If three outside games ship, it becomes a real package.
- **A family of hazard games.** Ember Run (fire), a flood game (water), a nightfall forager (darkness). Each teaches how a real natural hazard behaves. The physics audit from M4.9 becomes a reusable "real-world hazard" layer.
- **An education edition.** Fire ecology is real science: backburns, fuel, wind, crown fires. Lessons for schools and park rangers, using the real sim with an overlay that explains why the fire jumped. That adds mission, partnerships (park services, wildfire nonprofits) and an audience that isn't just gamers.

## Horizon 3: the research and AI angle

This is the unusual part, and it fits the owner's own background closely.

- **The agent interface as a public benchmark.** M9.95's observe-act-step protocol turns Ember Run into an AI environment that, unlike Atari games, has rescue tradeoffs. "Do you save more rabbits or protect the refuge?" is a real values-and-planning problem, not just score chasing. Publish a leaderboard and baselines, and ML researchers will use it.
- **AI companions inside the game.** An agent that plays alongside you: a second fox, or the parent owl guiding you. Calm co-op with an AI that has its own goals, rather than an NPC on rails. It shows human-AI collaboration in a form anyone can feel.
- **The "how it was built" story as its own product.** By M30 there would be 30+ milestones built by a team of AI agents, with decision logs, defect ledgers, fidelity gates and papers. That's a rare, fully documented, public example of AI-agent software engineering at production quality. It could become a book, a talk series and the research papers, and probably the biggest professional payoff for the owner.

## What to pick

If we could only do one thing per horizon:

1. **The daily seeded run.** Most retention for the least work, and everything it needs exists.
2. **A third game by someone else on the kernel.** That's the only real test of whether it's a platform.
3. **The agent benchmark plus the build story.** Most of the work is already happening in the research lane; it just needs packaging.

What to avoid: multiplayer racing, a store or microtransactions, and more realism for its own sake. Each of them pulls against the calm, high-fidelity identity that made it work.

**Open question for the owner:** what pulls hardest — the game, the platform, or the AI and research angle?
