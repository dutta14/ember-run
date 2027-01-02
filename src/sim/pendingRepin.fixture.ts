/**
 * M13.5 pending re-pin (decision 8; engineer decision 29). The tuning candidate moved these pins and fixtures; they are
 * held (skipped, or filtered out of a pin table) until the owner approves the values at the preview, not re-pinned.
 * WP-4's re-pin commit updates each one, records old → new in decisions.md's R5 table, and deletes this file and every
 * use of it. Ids read `<test file> › <test or key>`; the README's "Pins failing" cell lists the same set.
 */
const PENDING_REPIN_M135: ReadonlySet<string> = new Set([
  // Value pins: exactly the keys the candidate changed (criterion 39).
  'valuePins › fire:DIRECTOR.WIND_START',
  'valuePins › fire:DIRECTOR.SPOT_RAMP_M',
  'valuePins › fire:DIRECTOR.RUBBER_BAND_GAP',
  'valuePins › fire:DIRECTOR.RUBBER_BAND_BEHIND',
  'pine.parity › DIRECTOR.WIND_START',
  'pine.parity › DIRECTOR.SPOT_RAMP_M',
  'pine.parity › DIRECTOR.RUBBER_BAND_GAP',
  'pine.parity › DIRECTOR.RUBBER_BAND_BEHIND',
  'pine.parity › TERRAIN.STREAM_GAP_MIN',
  'pine.parity › TERRAIN.STREAM_GAP_MAX',
  // Digests and seeded replays: every number downstream of the wind, the rubber band or the stream layout.
  'world › GOLDEN seed 1',
  'world › GOLDEN seed 7',
  'world › GOLDEN seed 42',
  'terrainParity › director wind and dryness',
  'terrainParity › seed 1',
  'terrainParity › seed 7',
  'terrainParity › seed 42',
  'terrainParity › seed 1234',
  'renderParity › phase over',
  'renderParity › phase play',
  'renderParity › phase reduced',
  'renderParity › phase restart',
  'renderParity › phase tiers',
  'audioParity › seeded run',
  'lateGame.parity › seed 11 hashes',
  'lateGame.parity › seed 42 hashes',
  'lateGame.parity › live steps',
  'lateGame.parity › reaches the late game',
  'rareBranches.parity › feel=false hashes',
  'rareBranches.parity › riders hashes',
  'rareBranches.parity › feel=false scenario',
  'rareBranches.parity › riders scenario',
  'loop.trace › call trace',
  'env › contract v1 fields',
  'env › rock line seed 1',
  'env › stretch before the first rock',
  // Single-seed fixtures whose scenario moved to other seeds (decision 24: the rule still holds across seeds).
  'autopilot › undefended refuge 1 fails',
  'rockShelter › debug fixtures',
  'refugeGround › pile seat',
  'leavers.seeds › seed 3 meadow',
  'view.m999.qa › two banks settle',
  // E2E seeded scenarios that stopped happening on their seed (criterion 55: a new seed or plan at the re-pin, never a looser assertion).
  'e2e m15-camera › inset seed refuge 1 banks',
  'e2e m4-refuges › seed 3 meadow',
  'e2e m9982-rock-kit › seed 7 pile',
  'e2e m999-exit › seed 3 meadow',
  // Gameplay change from the radiant pre-heat (decision 40): a fox that waits in a rock's crack dies as the front passes.
  'e2e m998-rock-shelter › fox stays at the seed 6 rock',
  // Probe distance inside the longer spot ramp (the rule is unchanged: spotting passes 1 after the ramp).
  'director › spotScale at 1000 m',
]);

export const pendingRepin = (id: string): boolean => PENDING_REPIN_M135.has(id);

/** Drops the pending keys (`<file> › <prefix><key>`) from a pin record, so the rest still pins (M9.99's `held`). */
export const heldPins = (file: string, prefix: string, o: Readonly<Record<string, string>>): Record<string, string> =>
  Object.fromEntries(Object.entries(o).filter(([k]) => !PENDING_REPIN_M135.has(`${file} › ${prefix}${k}`)));
