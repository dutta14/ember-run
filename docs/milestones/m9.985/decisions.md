# M9.985: decisions

[← M9.985](README.md) · Every decision made during the milestone (R1). Pinned-test failures, if any, go in the R5 table below.

| # | Decision | Options considered | Why | Raised by | Kind | Supersedes |
| --- | --- | --- | --- | --- | --- | --- |
| 1 | **Full record** | (a) Light; (b) full | Every follower looks and moves differently; parity re-pins | architect | process | — |
| 2 | **One branch, `game/m9.985`, also carries the rock's round 3** (M9.982 decision 63); **finish, then show the owner on localhost** before any re-pin or merge (owner, 2026-12-30: *"thereafter work on 9.985 in the same branch. When all is done, show it to me on localhost"*). The branch may be pushed for CI; nothing merges without the owner | (a) One branch; (b) a branch each | The owner's instruction | owner | process | — |
| 3 | **Procedural bodies become rigid-skinned models:** each faceted piece weighted 1 to one standard bone, merged into one `SkinnedMesh` per species | (a) Rigid skinning, one mesh; (b) one `Object3D` per piece parented to bones; (c) smooth weights | One draw per animal copy; the same pool and pose code as authored models; (c) needs authored weights, which is M16's job | architect | technical | — |
| 4 | **One quadruped gait solver, generalised from the fox's;** the fox's parity must hold exactly, or the fox keeps its own code | (a) Shared, fox proven unchanged; (b) a separate solver for followers | One solver for M16's proportions; the fox is pinned and not in scope | architect | technical | — |
| 5 | **The parent owl stays on the batch path until M16 A2,** but takes the P12 disc fix and P17 | (a) Batch plus fixes; (b) skeleton now | The roadmap row; the parent is rare and large | architect | scope | — |
| 6 | **Low may keep the rigid batch path** if skinned followers miss the provisional M9.8 target at maximum followers; decided by measurement | (a) Measure, then decide; (b) skinned everywhere | The roadmap row allows it; desktop High is primary (D21) | architect | technical | — |
| 7 | **The rabbit, deer, owlet and parent owl parity phases are re-pinned in one commit after the owner's side-by-side;** the fox's, GOLDEN, the sim, terrain and value pins don't move | — | The roadmap row's exit test | architect | process | — |
| 8 | **Kickoff checks:** P12–P19 are owned here, with no other open polish item on animals; research requests name no M9.985 work; the milestone stays (the owner asked for it on 2026-12-28 and 2026-12-29) | — | Kickoff | architect | process | — |
