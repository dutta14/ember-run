# Animals (followers)

[← Game design](../GAME_DESIGN.md) · Section numbers match the original single-file design doc, so references like "GAME_DESIGN §3.4" still point here.

## 3.4 Followers (animals)
- **Following:** an animal joins when you run past it, then follows your exact path a moment behind you. Up to 6 can follow at once.
- **Scattering:** if an animal stays in flames or heavy heat for too long, it runs off and is lost.

| Animal | Behavior | When |
| --- | --- | --- |
| Rabbit | Fast but fragile | M1 (built) |
| Owlet | You carry it, so you move slower. Two at most. | Later |
| Deer | Can't make big jumps, but tramples brush into a small firebreak | Later |
| Hedgehog | Slow but tough; rolls through small flames | M25 (appears after level 2; see [systems.md §3.7.1](systems.md#371-levels-goals-and-unlocks-m25m26)) |

**Proposed details (owner reviewed, 2026-12-20; the M4 PM and designer finalise them).** M4's goal is that each animal changes *how* you play.
- **Owlet: precious cargo.**
  - **Where:** found on the ground under burning or scorched trees, so you go *toward* danger to grab it.
  - **How it's carried:** on the fox's back, not in the line, so it can't trail behind. Each owlet makes you about 10–15% slower and your jumps shorter. Max 2.
  - **Score:** about 2.5× a rabbit.
  - **Strategy:** grab owlets and accept being slower, or skip them to keep your speed.
- **Deer: a living firebreak.**
  - **Following:** follows like a rabbit but can't clear big jumps. It waits at a gap it can't make, and you find a lower route or come back for it.
  - **Trampling:** flattens brush along the route (clears the shrub layer in a narrow strip), so fire crawls slower there. Weaker than an ember backburn, but free.
  - **Score:** sturdier than rabbits (tolerates more heat), about 2×.
  - **Strategy:** lead deer along a route that makes your firebreak for you.
- **Hedgehog: can't keep up, but can't burn.** *Scheduled for M25 as an unlock (owner, 2026-12-20; milestone sequencing updated 2026-12-22).*
  - **Speed:** slower than the fox, so the follower line stretches.
  - **Toughness:** curls and rolls through ground and shrub flames unharmed for a few seconds; crown fire or long exposure still scatters it.
  - **Score:** about 1.5×, but it's rarely lost.
  - **Strategy:** slow down to keep the line together, or let it fall behind and trust it.
