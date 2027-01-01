import { OWLET, REFUGE } from '../config/rules/animals';
import { FEEL } from '../config/ui/feel';
import { FRAMING } from '../config/look/framing';
import { CELL_BURNING, CELL_BURNT, KIND_BACKBURN, KIND_WILD } from '../sim/fire';
import type { FoxState } from '../sim/fox';
import type { RefugeDef } from '../sim/terrain';
import { refugeCenter } from '../sim/refuges';
import type { GameEvent, RefugeKind } from '../sim/types';
import { SPECIES, type Species } from '../sim/species';

/**
 * Feel cues (M3): pure derivation of "something felt happened" from the fox's action
 * counters and the drained sim events. No DOM, no audio, no randomness, never writes the world.
 * Consumed by the renderer juice, the audio scene and haptics.
 */

export type Surface = 'grass' | 'ash' | 'water';
export type LandTier = 'soft' | 'medium' | 'hard';

export type FeelCue =
  | { type: 'jump'; surface: Surface }
  | { type: 'land'; impact: number; i: number; tier: LandTier; surface: Surface; slope: number; slopeBoost: boolean }
  | { type: 'dash' }
  | { type: 'dashDenied' }
  | { type: 'emberPicked'; source: 'fire' | 'drift' }
  | { type: 'emberDropped'; x: number }
  | { type: 'emberOut'; reason: string }
  | { type: 'emberDenied'; reason: 'noEmber' | 'nothingToBurn' }
  | { type: 'followerJoined'; id: number; index: number; x: number; species: Species }
  | { type: 'followerScattered'; id: number; x: number }
  | { type: 'lineFull'; species: Species; cap: 'line' | 'species' }
  /** M4: an idle animal that `calls` (owlets): on placement, then every OWLET.CALL_EVERY_S while in earshot. */
  | { type: 'animalCall'; id: number; x: number; species: Species }
  /** M4: a parent owl fetched an owlet the fire reached first. */
  | { type: 'parentSwoop'; x: number }
  | { type: 'sheltered'; refugeId: number; n: number; x: number }
  | { type: 'refugeBanked'; refugeId: number; protected: boolean; x: number }
  | { type: 'refugeFailed'; refugeId: number; x: number }
  /** M4 A6: the first animal of a line reached a refuge's commit stance (rock: stone scrape). */
  | { type: 'refugeEntered'; refugeId: number; kind: RefugeKind; x: number }
  /** M4 A8: a backburned span qualified as a burnt meadow (smoulder hiss). */
  | { type: 'meadowQualified'; refugeId: number; x: number }
  | { type: 'nearMiss'; strength: number }
  | { type: 'closeCall' }
  | { type: 'spotFire'; toX: number }
  /** D6, D17: a banked refuge's animals start their escape, climbing out to walk off over the burnt ground (the "Rabbits saved" moment). */
  | { type: 'rabbitsEscaping'; refugeId: number; n: number; protected: boolean; x: number }
  /** §4.1b: the first backburned gap wide enough to stop ground fire (once per run). */
  | { type: 'firebreak'; x0: number; x1: number }
  /** §4.1b / D7a: a wild front sat still at a gap. `first` = first firebreak stop this run; `saved` = the refuge it protects has banked. */
  | { type: 'fireStopped'; x0: number; x1: number; firebreak: boolean; first: boolean; saved: boolean }
  /** D7b: a crown spot fire landed across a gap the ground fire could not cross. */
  | { type: 'sparksJumped'; fromX: number; toX: number; first: boolean }
  | { type: 'objective' }
  | { type: 'runOver' };

export type FeelCueType = FeelCue['type'];

/** Read-only world view needed for cue payloads (structural, so tests can fake it). */
export interface FeelWorld {
  readonly fox: FoxState;
  readonly terrain: { isWater(col: number): boolean; heightAt(x: number): number };
  readonly fire: { intensityAt(x: number): number; isBurning(col: number): boolean; isSpent(col: number): boolean };
  readonly followers: {
    readonly rabbits: readonly { id: number; x: number; state: string; kind: Species }[];
    readonly line: readonly number[];
    readonly carried: readonly number[];
  };
  /** Refuges by id (A9: never by array position). */
  readonly refuges: { get(id: number): { readonly def: RefugeDef } | undefined };
}

/** One frame of feel: the discrete cues plus continuous levels. Reused (no per-frame allocation). */
interface FeelFrame {
  cues: FeelCue[];
  /** 0..1: 0 at FEEL.SPEED_MIN m/s, 1 at FEEL.SPEED_MAX or while dashing. */
  speed: number;
  /** Heat-critical latch (on ≥ HEAT_ON, off < HEAT_OFF). */
  heatHigh: boolean;
}

export function landTier(impact: number): LandTier {
  return impact >= FEEL.LAND_HARD ? 'hard' : impact >= FEEL.LAND_MEDIUM ? 'medium' : 'soft';
}

/** Normalised landing intensity 0..1 (hop on flat ≈ 0.33, full leap ≈ 0.85). */
export function landIntensity(impact: number): number {
  return Math.max(0, Math.min(1, (impact - FEEL.LAND_I0) / FEEL.LAND_I_RANGE));
}

export function surfaceAt(world: FeelWorld, x: number): Surface {
  const col = Math.floor(x);
  if (world.terrain.isWater(col)) return 'water';
  if (world.fire.isSpent(col) || world.fire.isBurning(col)) return 'ash';
  return 'grass';
}

function speedLevel(fox: FoxState): number {
  if (fox.dashT > 0) return 1;
  const v = Math.abs(fox.vx);
  return Math.max(0, Math.min(1, (v - FEEL.SPEED_MIN) / (FEEL.SPEED_MAX - FEEL.SPEED_MIN)));
}

export class Feel {
  readonly frame: FeelFrame = { cues: [], speed: 0, heatHigh: false };
  private jumps = 0;
  private dashes = 0;
  private lands = 0;
  private nearMissCd = 0;
  private callT = 0;

  /** Sync the counters to a fresh world so nothing replays. */
  reset(fox: FoxState): void {
    this.jumps = fox.jumps;
    this.dashes = fox.dashes;
    this.lands = fox.lands;
    this.nearMissCd = 0;
    this.callT = 0;
    this.frame.cues.length = 0;
    this.frame.speed = 0;
    this.frame.heatHigh = false;
  }

  /** Cues for one rendered frame in which the sim stepped `dt` seconds in total. */
  update(world: FeelWorld, events: readonly GameEvent[], dt: number): FeelFrame {
    const out = this.frame;
    out.cues.length = 0;
    const fox = world.fox;
    if (dt <= 0) return out;
    const cues = out.cues;
    this.nearMissCd = Math.max(0, this.nearMissCd - dt);

    // Takeoff before the landing so a buffered jump-on-touchdown reads land → jump.
    if (fox.lands !== this.lands) {
      const impact = fox.landImpact;
      cues.push({
        type: 'land',
        impact,
        i: landIntensity(impact),
        tier: landTier(impact),
        surface: surfaceAt(world, fox.x),
        slope: fox.landSlope,
        slopeBoost: fox.landClean,
      });
      this.lands = fox.lands;
    }
    if (fox.jumps !== this.jumps) {
      cues.push({ type: 'jump', surface: surfaceAt(world, fox.x) });
      this.jumps = fox.jumps;
    }
    if (fox.dashes !== this.dashes) {
      cues.push({ type: 'dash' });
      this.dashes = fox.dashes;
    }

    for (const e of events) this.fromEvent(world, e, cues);
    this.calls(world, dt, cues);

    // Near miss: airborne over burning ground with little clearance.
    if (this.nearMissCd <= 0 && !fox.grounded) {
      const clearance = fox.y - world.terrain.heightAt(fox.x);
      if (clearance < FEEL.NEAR_MISS_CLEARANCE && world.fire.intensityAt(fox.x) > FEEL.NEAR_MISS_INTENSITY) {
        cues.push({ type: 'nearMiss', strength: 0.5 });
        this.nearMissCd = FEEL.NEAR_MISS_COOLDOWN;
      }
    }

    out.speed = speedLevel(fox);
    if (fox.heat >= FEEL.HEAT_ON) out.heatHigh = true;
    else if (fox.heat < FEEL.HEAT_OFF) out.heatHigh = false;
    return out;
  }

  private fromEvent(world: FeelWorld, e: GameEvent, cues: FeelCue[]): void {
    switch (e.type) {
      case 'lowStamina':
        cues.push({ type: 'dashDenied' });
        return;
      case 'emberPicked':
        cues.push({ type: 'emberPicked', source: e.source });
        return;
      case 'emberDropped':
        cues.push({ type: 'emberDropped', x: e.x });
        return;
      case 'emberOut':
        cues.push({ type: 'emberOut', reason: e.reason });
        return;
      case 'noEmber':
      case 'nothingToBurn':
        cues.push({ type: 'emberDenied', reason: e.type });
        return;
      case 'followerJoined':
        cues.push({ type: 'followerJoined', id: e.id, index: Math.max(0, world.followers.line.indexOf(e.id)), x: rabbitX(world, e.id), species: e.species });
        return;
      case 'followerCarried':
        cues.push({ type: 'followerJoined', id: e.id, index: Math.max(0, world.followers.carried.indexOf(e.id)), x: world.fox.x, species: e.species });
        return;
      case 'lineFull':
        cues.push({ type: 'lineFull', species: e.species, cap: e.cap });
        return;
      case 'owletCalling':
        cues.push({ type: 'animalCall', id: e.id, x: e.x, species: e.species });
        return;
      case 'owletRescuedByParent':
        cues.push({ type: 'parentSwoop', x: e.x });
        return;
      case 'followerScattered':
        cues.push({ type: 'followerScattered', id: e.id, x: rabbitX(world, e.id) });
        return;
      case 'sheltered':
        cues.push({ type: 'sheltered', refugeId: e.refugeId, n: e.n, x: refugeX(world, e.refugeId) });
        return;
      case 'refugeBanked':
        cues.push({ type: 'refugeBanked', refugeId: e.refugeId, protected: e.protected, x: refugeX(world, e.refugeId) });
        return;
      case 'refugeFailed':
        cues.push({ type: 'refugeFailed', refugeId: e.refugeId, x: refugeX(world, e.refugeId) });
        return;
      case 'refugeEntered':
        cues.push({ type: 'refugeEntered', refugeId: e.refugeId, kind: e.kind, x: refugeX(world, e.refugeId) });
        return;
      case 'meadowQualified':
        cues.push({ type: 'meadowQualified', refugeId: e.refugeId, x: (e.x0 + e.x1) / 2 });
        return;
      case 'heatWarning':
        cues.push({ type: 'nearMiss', strength: 1 });
        this.nearMissCd = FEEL.NEAR_MISS_COOLDOWN;
        return;
      case 'closeCall':
        cues.push({ type: 'closeCall' });
        return;
      case 'spotFire':
        cues.push({ type: 'spotFire', toX: e.toX });
        return;
      case 'rabbitsEscaping':
        cues.push({ type: 'rabbitsEscaping', refugeId: e.refugeId, n: e.n, protected: e.protected, x: refugeX(world, e.refugeId) });
        return;
      case 'objectiveComplete':
        cues.push({ type: 'objective' });
        return;
      case 'runOver':
        cues.push({ type: 'runOver' });
        return;
      default:
        // idleFled, emberFading, soaked: no feel cue (M1 keeps these silent/visual-only).
        return;
    }
  }

  /** AC 5: the calling loop, as repeated positional cues (stays pure: no audio state here). */
  private calls(world: FeelWorld, dt: number, cues: FeelCue[]): void {
    this.callT += dt;
    if (this.callT < OWLET.CALL_EVERY_S) return;
    this.callT -= OWLET.CALL_EVERY_S;
    for (const r of world.followers.rabbits) {
      if (r.state !== 'idle' || !SPECIES[r.kind].calls || Math.abs(r.x - world.fox.x) > OWLET.CALL_HEAR_M) continue;
      cues.push({ type: 'animalCall', id: r.id, x: r.x, species: r.kind });
    }
  }
}

function rabbitX(world: FeelWorld, id: number): number {
  for (const r of world.followers.rabbits) if (r.id === id) return r.x;
  return world.fox.x;
}

function refugeX(world: FeelWorld, id: number): number {
  const r = world.refuges.get(id);
  // A rock's cues sit at its crack mouth (M9.98), every other refuge's at its span's middle.
  return r ? refugeCenter(r) : world.fox.x;
}

// ---------------------------------------------------------------------------
// Firebreak readability (§4.1b, D7): pure reads of the fire grid. Never writes the sim.
// ---------------------------------------------------------------------------

/** Read-only fire grid view (structural, the real FireGrid satisfies it). */
export interface GapFire {
  readonly activeMin: number;
  readonly activeMax: number;
  inGrid(col: number): boolean;
  isBurning(col: number): boolean;
  cellState(col: number, layer: number): number;
  cellFuel(col: number, layer: number): number;
  cellKind(col: number, layer: number): number;
}
export interface GapTerrain {
  isWater(col: number): boolean;
}

interface Gap {
  /** First and one-past-last cleared column. */
  x0: number;
  x1: number;
  /** Contains backburned ground. */
  firebreak: boolean;
  /** Contains water. */
  water: boolean;
}

/**
 * How a still-burning backburn column counts. `'burnt'` (the default, for the firebreak marker and the sparks cue):
 * only spent ground is a firebreak, so those cues wait until the strip has burnt out. `'alight'` (the stalled-front
 * check): a burning backburn column already stops the wildfire, which can't take it. M4.9 backing creep keeps a
 * backburn's upwind edge alight as it walks toward the wildfire, so the front often stalls against flames.
 */
type BackburnMode = 'burnt' | 'alight';

/** Backburn ground or shrub in `col` that counts as a break under `mode`. */
function isBackburnCell(fire: GapFire, col: number, l: number, mode: BackburnMode): boolean {
  if (fire.cellKind(col, l) !== KIND_BACKBURN) return false;
  const st = fire.cellState(col, l);
  return st === CELL_BURNT || (mode === 'alight' && st === CELL_BURNING);
}

/**
 * A column ground fire can't cross: water, or ground and shrub layers spent and nothing burning (under `'alight'`,
 * burning backburn is allowed). Ground the wildfire itself burnt is not a gap (that's just the fire's wake).
 */
function isGapCol(fire: GapFire, terrain: GapTerrain, col: number, mode: BackburnMode = 'burnt'): boolean {
  if (!fire.inGrid(col)) return false;
  if (terrain.isWater(col)) return true;
  if (mode === 'alight' ? isWildBurning(fire, col) : fire.isBurning(col)) return false;
  for (let l = 0; l < 2; l++) {
    if (isBackburnCell(fire, col, l, mode)) continue;
    if (fire.cellState(col, l) !== CELL_BURNT && fire.cellFuel(col, l) > 0) return false;
  }
  return !(fire.cellState(col, 0) === CELL_BURNT && fire.cellKind(col, 0) === KIND_WILD);
}

function isBackburnt(fire: GapFire, col: number, mode: BackburnMode = 'burnt'): boolean {
  return isBackburnCell(fire, col, 0, mode);
}

/** The gap run containing `col` (expanding both ways, at most `reach` columns each way), or null. */
function gapAround(fire: GapFire, terrain: GapTerrain, col: number, reach = 60, mode: BackburnMode = 'burnt'): Gap | null {
  if (!isGapCol(fire, terrain, col, mode)) return null;
  let x0 = col;
  while (x0 > col - reach && isGapCol(fire, terrain, x0 - 1, mode)) x0--;
  let x1 = col + 1;
  while (x1 < col + reach && isGapCol(fire, terrain, x1, mode)) x1++;
  let firebreak = false;
  let water = false;
  for (let c = x0; c < x1; c++) {
    if (terrain.isWater(c)) water = true;
    else if (isBackburnt(fire, c, mode)) firebreak = true;
  }
  return { x0, x1, firebreak, water };
}

function isWildBurning(fire: GapFire, col: number): boolean {
  for (let l = 0; l < 3; l++) if (fire.cellState(col, l) === CELL_BURNING && fire.cellKind(col, l) === KIND_WILD) return true;
  return false;
}

/** Rightmost column with wild (not backburn) flame, or −Infinity. */
function rightmostWild(fire: GapFire): number {
  for (let c = fire.activeMax; c >= fire.activeMin; c--) if (isWildBurning(fire, c)) return c;
  return -Infinity;
}

/**
 * The gap holding the wild front: the rightmost wild flame's next FEEL.GAP_MIN columns are a
 * real gap (water or a backburn), so ground fire there has nowhere to go. Null when the
 * rightmost wild flame is not at a gap (including when sparks have already lit wild fire beyond one).
 */
export function frontStalledAtGap(fire: GapFire, terrain: GapTerrain): Gap | null {
  for (let c = fire.activeMax; c >= fire.activeMin; c--) {
    if (!isWildBurning(fire, c)) continue;
    const g = gapAround(fire, terrain, c + 1, undefined, 'alight');
    return g && g.x1 - g.x0 >= FEEL.GAP_MIN && (g.firebreak || g.water) ? g : null;
  }
  return null;
}

/** The backburned gap around a backburn origin once it is wide enough to stop ground fire, else null. */
export function firebreakAt(fire: GapFire, terrain: GapTerrain, originX: number): Gap | null {
  const col = Math.floor(originX);
  for (let d = 0; d <= 2; d++) {
    for (const c of d === 0 ? [col] : [col + d, col - d]) {
      const g = gapAround(fire, terrain, c);
      if (g && g.firebreak && g.x1 - g.x0 >= FEEL.GAP_MIN) return g;
    }
  }
  return null;
}

/**
 * D7b: did a spot fire thrown from `fromX` to `toX` cross a gap (water or backburn at least
 * FEEL.GAP_MIN wide) that ground fire could not?
 */
export function spotCrossedGap(fire: GapFire, terrain: GapTerrain, fromX: number, toX: number): boolean {
  const a = Math.floor(Math.min(fromX, toX)) + 1;
  const b = Math.floor(Math.max(fromX, toX));
  let run = 0;
  let real = false;
  for (let c = a; c < b; c++) {
    if (isGapCol(fire, terrain, c)) {
      run++;
      if (terrain.isWater(c) || isBackburnt(fire, c)) real = true;
      if (run >= FEEL.GAP_MIN && real) return true;
    } else {
      run = 0;
      real = false;
    }
  }
  return false;
}

export interface WatchWorld {
  readonly fire: GapFire & { readonly spots: readonly { fromX: number; toX: number }[] };
  readonly terrain: GapTerrain;
  readonly embers: { readonly backburns: readonly { x: number }[] };
  readonly refuges: Iterable<{ readonly state: string; readonly def: { x0: number; x1: number } }>;
  readonly fox: { readonly x: number };
}

/**
 * Watches the fire for the backburn story beats (§4.1b, D7): firebreak formed, fire stopped
 * at a gap, sparks jumped a gap. Holds the once-per-run flags. Call `spots` and `step` right after
 * each sim step (the grid reuses its spot list; a stall can be shorter than a frame's worth of steps),
 * and `flush` once per rendered frame.
 */
export class FireWatch {
  private firebreakShown = false;
  private stoppedShown = false;
  private sparksShown = false;
  private holdX0 = NaN;
  private holdT = 0;
  /** Right edge (m) of the wild front once it has held at a gap for FEEL.STALL_HOLD_S, until wild fire burns past it; else NaN. */
  heldX = NaN;
  private readonly stopped: number[] = [];
  private readonly pending: FeelCue[] = [];

  get held(): boolean {
    return !Number.isNaN(this.heldX);
  }

  reset(): void {
    this.firebreakShown = false;
    this.stoppedShown = false;
    this.sparksShown = false;
    this.holdX0 = NaN;
    this.holdT = 0;
    this.heldX = NaN;
    this.stopped.length = 0;
    this.pending.length = 0;
  }

  /** Classify the spot throws of the step that just ran. */
  spots(world: WatchWorld): void {
    for (const s of world.fire.spots) {
      if (!spotCrossedGap(world.fire, world.terrain, s.fromX, s.toX)) continue;
      // The one-time callout waits for a jump the camera can frame (an off-screen arc would only confuse).
      const visible = Math.abs(world.fox.x - s.toX) < FRAMING.SPOT_DIST;
      this.pending.push({ type: 'sparksJumped', fromX: s.fromX, toX: s.toX, first: visible && !this.sparksShown });
      if (visible) this.sparksShown = true;
    }
  }

  /** Append the cues raised since the last flush to `cues`. */
  flush(cues: FeelCue[]): void {
    for (const c of this.pending) cues.push(c);
    this.pending.length = 0;
  }

  /** `step` then `flush`: one sim step per call. */
  update(world: WatchWorld, dt: number, cues: FeelCue[]): void {
    this.step(world, dt);
    this.flush(cues);
  }

  /** Watch the front after one sim step of `dt` s: the firebreak marker and a front held at a gap. */
  step(world: WatchWorld, dt: number): void {
    if (dt <= 0) return;
    const cues = this.pending;
    const { fire, terrain } = world;

    if (!this.firebreakShown) {
      for (const b of world.embers.backburns) {
        const g = firebreakAt(fire, terrain, b.x);
        if (!g) continue;
        this.firebreakShown = true;
        cues.push({ type: 'firebreak', x0: g.x0, x1: g.x1 });
        break;
      }
    }

    // Once held, the front stays held (its trailing flames may burn out short of the gap) until wild fire burns at or past it again.
    if (!Number.isNaN(this.heldX) && rightmostWild(fire) >= this.heldX) this.heldX = NaN;
    const g = frontStalledAtGap(fire, terrain);
    if (!g) {
      this.holdX0 = NaN;
      this.holdT = 0;
      return;
    }
    if (g.x0 !== this.holdX0) {
      this.holdX0 = g.x0;
      this.holdT = 0;
    }
    this.holdT += dt;
    if (this.holdT >= FEEL.STALL_HOLD_S) this.heldX = g.x0;
    if (this.holdT < FEEL.STALL_HOLD_S || this.stopped.includes(g.x0)) return;
    if (this.stopped.length >= 16) this.stopped.shift();
    this.stopped.push(g.x0);
    const first = g.firebreak && !this.stoppedShown;
    if (g.firebreak) this.stoppedShown = true;
    cues.push({ type: 'fireStopped', x0: g.x0, x1: g.x1, firebreak: g.firebreak, first, saved: g.firebreak && savedBehind(world, g) });
  }
}

/** A refuge just past the gap (within protect range) has banked or its rabbits are escaping. */
function savedBehind(world: WatchWorld, g: Gap): boolean {
  for (const r of world.refuges) {
    if (r.def.x0 >= g.x0 && r.def.x0 <= g.x1 + REFUGE.PROTECT_RANGE && r.state === 'banked') return true;
  }
  return false;
}
