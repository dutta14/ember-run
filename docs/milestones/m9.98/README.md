# M9.98: A rock refuge that makes sense

**Status:** 🚧 in progress · **Branch / merge:** `game/m9.98` · PR pending · **Record:** full (players see a new outcrop and shelter, and the refuge's rules change; [decision 1](decisions.md)) · adds [physics-note.md](physics-note.md) from the physics consultant

## Scope

The rock refuge becomes a believable outcrop, still procedural. A 20–30 m granite mass rises beside and behind the trail into the scenery, where it reads as a landmark from a distance. A shelter crack opens at trail level; the followers crawl into it when they commit, and it protects them. Around the rock, a sparse apron of thin soil, grass and lichen burns low and patchily, never in the crowns. The rules follow the picture: the shelter cuts most of the radiant heat, so the danger is arriving late with the fire alongside. The physics consultant retunes the heat numbers and sets the banking band.

**Out:**
- after-banking climb-down (D17, M9.99);
- the authored rock (M16 A3);
- the "rising heat tick" sound from the design doc (never built; not needed to explain the refuge);
- studio tuning of the rock's look (S5).

**Exit test:** In a side-by-side screenshot, the owner can say why the animals survive at the rock without being told. Followers visibly go into the shelter. The fire around the outcrop is low and patchy, never a crown fire at the rock's edge. Seeded runs: rock refuges bank at a rate within the physics consultant's band of streams. Each tier holds the frame target from the M9.8 overlay.

## Kickoff checks

| # | Conflict or question (R8) | Resolution |
| --- | --- | --- |
| 1 | Should it stay? (AGENTS.md) | Owner: keep it and rebuild it (D16). [Decision 2](decisions.md) |
| 2 | Layout: the fox climbing a 20–30 m rock vs running past it | Owner: the trail runs along the outcrop's foot and the shelter crack opens at trail level. The fox runs past at ground level; followers peel off into the crack. [Decision 3](decisions.md) |
| 3 | Capacity 4 ("the rocks are small") vs a big outcrop | Owner: the same as a stream (the whole line). [Decision 4](decisions.md) |
| 4 | The heat rule | Owner: the shelter mostly protects; the danger is the approach and arriving late; the physics consultant sets the numbers and the band; it still banks once the fire front passes. [Decision 5](decisions.md) |
| 5 | The row says "GOLDEN re-pinned", but GOLDEN covers runs only up to 340 m and rocks start at 600 m | Owner: re-pin the terrain parity pin (and late-game parity, if rocks appear in it), each in its own commit with a diff. If GOLDEN moves, stop and ask. [Decision 6](decisions.md) |
| 6 | Merge gate | Owner: he signs off on a before-and-after side by side on localhost before merge. [Decision 7](decisions.md) |
| 7 | Nothing measures banking by refuge kind (`scripts/agents/run.mjs` reports whole-run totals) | A per-kind banking measurement is added for the band and the exit test. [Decision 8](decisions.md) |

- **Polish items that fit here:** none. (P1, burn-down after the fire passes, names M12; the apron's low fire is in this scope.)
- **Research requests:** none open for this milestone.
- **Research prerequisites:** none.

## Plan

1. Architect: [architecture.md](architecture.md). Physics consultant: [physics-note.md](physics-note.md) (heat rule, apron fire, band).
2. PM spec, then the design spec (with art direction) and copy.
3. Game engineer: the work packages in architecture §4.
4. Game QA engineer and code review in parallel, then the engineer's fix pass.
5. The owner's side by side on localhost, then the research closeout and this README's closeout.
