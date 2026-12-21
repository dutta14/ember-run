# M1: First playable

**Status:** done on 2026-12-19, in commit `1c1de7e`.
**Pipeline:** Architect, then PM, Designer and Copywriter, then Engineer, then QA and code review in parallel, then fixes.

- **Specs:**
  - [architecture](architecture.md)
  - [PM spec](pm-spec.md)
  - [design spec](design-spec.md)
  - [copy](copy.md)
- **Decisions:** [decisions](decisions.md)
- **QA:** [QA report](qa-report.md). QA found and fixed 5 bugs; tests went from 162 to 215.
- **Code review:** 2 bugs found, both fixed.
  - Rabbits heading into a refuge that resolved before they arrived were never counted.
  - Mouse jump got stuck when the button was released off the game area.
- **What the engineer changed from the specs:**
  - Backburns are their own low-intensity kind of fire.
  - Fire climbs into treetops twice as readily (`FIRE.UP_TWO` doubled).
  - Spot fires land at least 12 m behind the fox.
  - A refuge fails at 0.22 heat exposure held for 0.6 s.
  - Actors are drawn at 1.6× scale.
- **Outcome:** everything works, but the playtest failed on visuals (see [GAME_DESIGN §4.1](../../GAME_DESIGN.md)). That led to [M1.5](../m1.5/README.md).

*Screenshots from the visual checks are kept locally only (`screens/` is gitignored), so they are not in the repo.*
