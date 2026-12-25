# Ember Run: Polish roadmap

[← Roadmap](ROADMAP.md) · A parallel track of small, player-facing polish items, picked up on days the owner chooses to work on polish. It never changes the milestone timeline in [ROADMAP.md](ROADMAP.md): milestones don't wait for polish, and polish doesn't block milestones.

Items come from findings that are already documented (audits, art reviews, owner reviews) but were deferred. New items are added as they come up; the owner sets the order.

## How a polish day works

1. **Pick** the first open row (top to bottom) whose **Waits for** is satisfied. Don't start a second item until the first is merged or parked.
2. **Branch** `polish/<id>-<slug>` from `main` (for example `polish/p1-burn-down`), in its own worktree, so it never shares a directory with an in-flight milestone.
3. **Pipeline (light):** art director (designer agent) states the target with before shots → game engineer → game QA engineer → code review → fix. Skip PM, copywriter and the Architect unless the item turns out to need them; if it does, it's too big for polish (see rule 5).
4. **Document** in `docs/polish/<id>.md`: the problem, the target, what changed, before/after evidence (described, never committed images), and any decisions. Mark the row ✅ here and add a row to the log in [docs/README.md](README.md).
5. **Scope limits:**
   - About one day of work. If it grows past that, stop, write up what you found in `docs/polish/<id>.md`, and either split the row or propose it for a milestone.
   - Render, audio and UI only. `src/sim` is untouched; GOLDEN, `loop.trace`, terrain parity and the config value snapshot stay pinned.
   - A deliberate visual change re-pins `renderParity.test.ts` in its own commit, with the reason in the commit message and in `docs/polish/<id>.md`.
   - Never edit files an in-flight milestone branch is changing; if the item needs them, it waits (the **Waits for** column).
   - Every quality tier (High, Medium, Low) and both 1× and 2×, calm and fire, desktop and phone (390 px). Respect reduced motion and reduced flash.
   - Budgets from [docs/design/tech.md](design/tech.md) still apply (draw calls, ms per frame, bundle).
6. **Ship** through the normal PR flow (push only when the owner says so; green CI; merge commit).

## Items

| # | Item | Source | Target | Waits for |
| --- | --- | --- | --- | --- |
| **P1** | **Burn-down after "Fire stopped."** When a firebreak or backburn holds, the fire simply stops: no smoulder, no thinning smoke, no char settling | [M4.96](milestones/m4.96/README.md) audit M96-21 (P2, carried) | A short wind-down (a few seconds) after `fireStopped`: flames shrink to embers, smoke thins and lifts, char settles, so the player's biggest win moment lands. Render-only; reduced flash and reduced motion honoured | — |
| **P2** | **Smoke and spot fires on Low.** Low-tier smoke reads as balls; spot fires read as tufts | M4.96 audit M96-17, M96-18 (P2, carried) | Low smoke reads as soft volume and spot fires as small flames, within Low's draw-call and particle budgets | M7 merged (art config moves) |
| **P3** | **Fox readability in fire on phones.** The fox reads but is soft at 390 px in fire; the deer's back washes toward its flank value | [M4.5 art review 2](milestones/m4.5/art-review-2.md) P1-5 | Fox, followers and deer read at a glance in fire at 390 px on every tier, through the existing `look/` system (lift, rim, contour) | M7 merged (art config moves) |
| **P4** | **Banked meadow ring and riding owlet.** The banked ring is still a large ellipse on dark ash; the owlet (×1.3 since M4.96) may hide the fox's head while riding | [M4.96](milestones/m4.96/README.md) owner review items | The banked cue reads as part of the meadow, not a shape on the ground; the fox's head stays visible with an owlet aboard, at every tier and on phones | M7 merged (art config moves) |
| **P5** | **Heat shimmer judged in motion.** It has only been reviewed in still frames | M4.96 owner review items | Shimmer reads as heat, not noise, in motion at 1× and 2×; off or reduced under reduced motion; no measurable frame-time cost on Low | — |
| **P6** | **Pine forest too sparse in depth.** Behind the gameplay row there are only three backdrop rows (z −12, −30, −60 m; `render/three/backdrop.ts` `ROWS`) with 30–50% of cells cleared (`TREE_ART.BACKDROP`), so the 0–12 m and 12–30 m bands read as empty meadow (owner screenshot, 2026-12-25). Real stands: ~100–160 trees/ha in open historic ponderosa (8–10 m apart), ~300/ha moderately dense (~6 m), ~700/ha mature lodgepole (~4 m); spacing = √(10,000 ÷ trees/ha). That is ~15 trees visible per 10 m of run within 50 m of depth at 300/ha; the game shows ~8 | Owner review 2026-12-25; densities from Biology Insights (ponderosa reconstructions), FPInnovations (lodgepole, 700 stems/ha) | Trunks behind trunks at every depth, reading as a moderately dense pine forest (~300/ha equivalent) with occasional real clearings. Render-only: add intermediate depth rows or jitter trees in z, and narrow the clearings; the gameplay row (`TREE_GAP_MIN/MAX` = 3–9 m, already realistic) and `src/sim` stay unchanged. Instanced, within each tier's triangle and draw budgets (Low may thin). **Keep sightlines for background wildlife** ([M22](ROADMAP.md) Living wildlife: distant deer, elk and moose grazing then bounding away, squirrels on trunks; [world.md §3.8](design/world.md)): density comes from **more trunks with lifted crowns** (mature pines self-prune their lower branches, so you see under the canopy between bare trunks), plus clustered stands with real openings at mid depth, not a solid wall of foliage. Measurable: in the 12–40 m band, at least ~50% of the ground strip at deer height (0–2 m) stays unoccluded in a typical frame; record the measurement in `docs/polish/p6.md` so M22 can rely on it | M7 merged (`TREE_ART` and `backdrop.ts` change in M7) |
