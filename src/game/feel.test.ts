import { PINE_FIRE } from '../biomes/pine/fire';
import { LAYER } from '../config/rules/engine';
import { FEEL } from '../config/ui/feel';
import { FRAMING } from '../config/look/framing';
import { CELL_BURNT, FireGrid, KIND_BACKBURN } from '../sim/fire';
import { createFox, exposeFox, type FoxState } from '../sim/fox';
import { createRng } from '../kernel/rng';
import { flatTerrain, setColumn } from '../sim/testHelpers';
import type { RefugeDef, Terrain } from '../sim/terrain';
import type { GameEvent } from '../sim/types';
import {
  Feel,
  FireWatch,
  firebreakAt,
  frontStalledAtGap,
  landIntensity,
  landTier,
  spotCrossedGap,
  type FeelCue,
  type FeelWorld,
  type WatchWorld,
} from './feel';

const DT = 1 / 60;

function fakeWorld(opts: { burning?: boolean; water?: boolean } = {}): FeelWorld & { fox: FoxState } {
  const terrain = flatTerrain();
  const fox = createFox(terrain, 20);
  return {
    fox,
    terrain: { isWater: () => opts.water ?? false, heightAt: (x: number) => terrain.heightAt(x) },
    fire: { intensityAt: () => (opts.burning ? 1 : 0), isBurning: () => opts.burning ?? false, isSpent: () => false },
    followers: { rabbits: [{ id: 7, x: 31, state: 'following', kind: 'rabbit' }], line: [3, 7], carried: [] },
    refuges: new Map<number, { def: RefugeDef }>([
      [0, { def: { kind: 'stream', id: 0, x0: 100, x1: 110, bedY: 0, waterY: 0 } }],
      [1, { def: { kind: 'rock', id: 1, x0: 200, x1: 224, bedY: 0, waterY: 0, shelter: { x0: 208, x1: 212 }, mass: { height: 6, depth: 9, seed: 1 } } }],
    ]),
  };
}

function ready(w: FeelWorld): Feel {
  const f = new Feel();
  f.reset(w.fox);
  return f;
}

describe('feel cues', () => {
  it('classifies landing impact into soft, medium and hard tiers', () => {
    expect(landTier(5)).toBe('soft');
    expect(landTier(9)).toBe('medium');
    expect(landTier(13.6)).toBe('hard');
  });

  it('scales landing intensity from about a third for a hop to most of the range for a leap', () => {
    expect(landIntensity(9)).toBeCloseTo(0.33, 2);
    expect(landIntensity(13.6)).toBeCloseTo(0.84, 2);
    expect(landIntensity(2)).toBe(0);
    expect(landIntensity(40)).toBe(1);
  });

  it('emits a land cue with impact, tier, surface and slope boost when the fox touches down', () => {
    const w = fakeWorld();
    const feel = ready(w);
    w.fox.lands++;
    w.fox.landImpact = 12;
    w.fox.landClean = false;
    const cues = feel.update(w, [], DT).cues;
    expect(cues).toEqual([{ type: 'land', impact: 12, i: landIntensity(12), tier: 'hard', surface: 'grass', slope: 0, slopeBoost: false }]);
  });

  it('reports water as the landing surface in a stream', () => {
    const w = fakeWorld({ water: true });
    const feel = ready(w);
    w.fox.lands++;
    const cue = feel.update(w, [], DT).cues[0];
    expect(cue?.type === 'land' && cue.surface).toBe('water');
  });

  it('emits a jump cue only when the fox jumped, not when it walked off a crest', () => {
    const w = fakeWorld();
    const feel = ready(w);
    w.fox.grounded = false;
    expect(feel.update(w, [], DT).cues).toEqual([]);
    w.fox.jumps++;
    expect(feel.update(w, [], DT).cues.map((c) => c.type)).toEqual(['jump']);
  });

  it('emits a dash cue when a dash was applied and dashDenied on low stamina', () => {
    const w = fakeWorld();
    const feel = ready(w);
    w.fox.dashes++;
    expect(feel.update(w, [{ type: 'lowStamina' }], DT).cues.map((c) => c.type)).toEqual(['dash', 'dashDenied']);
  });

  it('maps sim events to cues with world positions for panning', () => {
    const w = fakeWorld();
    const feel = ready(w);
    const events: GameEvent[] = [
      { type: 'followerJoined', id: 7, species: 'rabbit' },
      { type: 'refugeBanked', kind: 'stream', refugeId: 0, n: 3, protected: true, points: 10 },
      { type: 'noEmber' },
      { type: 'spotFire', fromX: 1, toX: 50 },
    ];
    expect(feel.update(w, events, DT).cues).toEqual([
      { type: 'followerJoined', id: 7, index: 1, x: 31, species: 'rabbit' },
      { type: 'refugeBanked', refugeId: 0, protected: true, x: 105 },
      { type: 'emberDenied', reason: 'noEmber' },
      { type: 'spotFire', toX: 50 },
    ]);
  });

  it('places a rock’s stone scrape at its crack mouth, not the middle of its span', () => {
    const w = fakeWorld();
    const feel = ready(w);
    const cues = feel.update(w, [{ type: 'refugeEntered', refugeId: 1, kind: 'rock' }], DT).cues;
    expect(cues).toEqual([{ type: 'refugeEntered', refugeId: 1, kind: 'rock', x: 210 }]);
  });

  it('produces no cue for an idle rabbit fleeing', () => {
    const w = fakeWorld();
    const feel = ready(w);
    expect(feel.update(w, [{ type: 'idleFled', id: 2 }], DT).cues).toEqual([]);
  });

  it('produces no cues on a frame where the sim did not step', () => {
    const w = fakeWorld();
    const feel = ready(w);
    w.fox.jumps++;
    expect(feel.update(w, [{ type: 'closeCall', points: 50 }], 0).cues).toEqual([]);
  });

  it('flags a near miss when the fox is airborne low over burning ground, at most once per cooldown', () => {
    const w = fakeWorld({ burning: true });
    const feel = ready(w);
    w.fox.grounded = false;
    w.fox.y += 1;
    expect(feel.update(w, [], DT).cues).toEqual([{ type: 'nearMiss', strength: 0.5 }]);
    expect(feel.update(w, [], DT).cues).toEqual([]);
    expect(feel.update(w, [], FEEL.NEAR_MISS_COOLDOWN).cues).toEqual([{ type: 'nearMiss', strength: 0.5 }]);
  });

  it('does not flag a near miss when the fox clears the flames by more than two metres', () => {
    const w = fakeWorld({ burning: true });
    const feel = ready(w);
    w.fox.grounded = false;
    w.fox.y += 2.5;
    expect(feel.update(w, [], DT).cues).toEqual([]);
  });

  it('turns a heat warning into a strong near miss', () => {
    const w = fakeWorld();
    const feel = ready(w);
    expect(feel.update(w, [{ type: 'heatWarning' }], DT).cues).toEqual([{ type: 'nearMiss', strength: 1 }]);
  });

  it('latches heat-critical on at the warning level and off only below the lower threshold', () => {
    const w = fakeWorld();
    const feel = ready(w);
    w.fox.heat = FEEL.HEAT_ON;
    expect(feel.update(w, [], DT).heatHigh).toBe(true);
    w.fox.heat = FEEL.HEAT_OFF + 0.02;
    expect(feel.update(w, [], DT).heatHigh).toBe(true);
    w.fox.heat = FEEL.HEAT_OFF - 0.01;
    expect(feel.update(w, [], DT).heatHigh).toBe(false);
  });

  it('keeps heat-critical (heartbeat and tunnel) latched for a fox held just ahead of the wildfire head by the pre-heat alone (M13.5)', () => {
    const w = fakeWorld();
    const feel = ready(w);
    const t = flatTerrain();
    const fire = new FireGrid(t, PINE_FIRE);
    fire.setWindow(-60, 300);
    const fox = createFox(t, 120);
    let high = false;
    for (let i = 0; i < 60 * 20; i++) {
      exposeFox(fox, t, fire, 0, DT, [], 0, fox.x - 1, false);
      w.fox.heat = fox.heat;
      high = feel.update(w, [], DT).heatHigh;
    }
    expect(fox.heat).toBeLessThan(1);
    expect(high).toBe(true);
  });

  it('reports full speed level while dashing and zero at run speed', () => {
    const w = fakeWorld();
    const feel = ready(w);
    w.fox.vx = 7.5;
    expect(feel.update(w, [], DT).speed).toBe(0);
    w.fox.dashT = 0.2;
    expect(feel.update(w, [], DT).speed).toBe(1);
  });

  it('gives the same cues for the same inputs', () => {
    const run = (): string => {
      const w = fakeWorld({ burning: true });
      const feel = ready(w);
      w.fox.jumps++;
      w.fox.grounded = false;
      return JSON.stringify(feel.update(w, [{ type: 'emberPicked', source: 'drift' }], DT));
    };
    expect(run()).toBe(run());
  });
});

describe('firebreak watch', () => {
  /**
   * M4.9 backing creep: a backburn widens upwind (about 0.4 m/s at wind 2.5) until the wildfire meets it, so the
   * held edge (x0) sits upwind of the ignition column: 80 → 77 after the 4 s lead, 300 → 296 for the late second break.
   */
  const HELD_80 = 77;
  const HELD_300 = 296;

  interface Scene {
    t: Terrain;
    f: FireGrid;
    world: WatchWorld;
    watch: FireWatch;
    cues: FeelCue[];
  }

  function scene(opts: { backburnAt?: number; refugeState?: string } = {}): Scene {
    const t = flatTerrain();
    const f = new FireGrid(t, PINE_FIRE);
    f.setWindow(-60, 380);
    const backburns = opts.backburnAt === undefined ? [] : [{ x: opts.backburnAt + 0.5 }];
    if (opts.backburnAt !== undefined) f.ignite(opts.backburnAt, LAYER.GROUND, KIND_BACKBURN);
    const refuges = opts.refugeState ? [{ state: opts.refugeState, def: { x0: 140, x1: 150 } }] : [];
    const world: WatchWorld = { fire: f, terrain: t, embers: { backburns }, refuges, fox: { x: 90 } };
    return { t, f, world, watch: new FireWatch(), cues: [] };
  }

  /** Light the wildfire at column 40 after `delay` s, then step the fire and the watch together. */
  function play(s: Scene, seconds: number, delay = 4): void {
    const rng = createRng(1);
    for (let i = 0; i < seconds * 60; i++) {
      if (i === delay * 60) s.f.ignite(40, LAYER.GROUND);
      s.f.step(DT, 2.5, 1, rng, 0);
      s.watch.spots(s.world);
      s.watch.update(s.world, DT, s.cues);
    }
  }

  const ofType = <T extends FeelCue['type']>(cues: FeelCue[], type: T): Extract<FeelCue, { type: T }>[] =>
    cues.filter((c): c is Extract<FeelCue, { type: T }> => c.type === type);

  it('marks the firebreak once the backburned strip is wide enough to stop ground fire', () => {
    const s = scene({ backburnAt: 80 });
    play(s, 6, 99);
    const marks = ofType(s.cues, 'firebreak');
    expect(marks).toHaveLength(1);
    expect((marks[0]?.x1 ?? 0) - (marks[0]?.x0 ?? 0)).toBeGreaterThanOrEqual(FEEL.GAP_MIN);
    expect(firebreakAt(s.f, s.t, 80.5)).not.toBeNull();
  });

  it('does not mark a firebreak while the backburn is still a single burning column', () => {
    const s = scene({ backburnAt: 80 });
    s.watch.update(s.world, DT, s.cues);
    expect(ofType(s.cues, 'firebreak')).toHaveLength(0);
  });

  it('waits for the backburned strip to burn out before marking the firebreak, though it is already wide and alight', () => {
    const s = scene({ backburnAt: 80 });
    play(s, 1, 99);
    let alight = 0;
    for (let c = 70; c < 100; c++) if (s.f.isBurning(c)) alight++;
    expect(alight).toBeGreaterThanOrEqual(FEEL.GAP_MIN);
    expect(ofType(s.cues, 'firebreak')).toHaveLength(0);
    expect(firebreakAt(s.f, s.t, 80.5)).toBeNull();
  });

  it('reports the wildfire stopped at the firebreak once, after it has held still', () => {
    const s = scene({ backburnAt: 80 });
    play(s, 30);
    const stops = ofType(s.cues, 'fireStopped');
    expect(stops).toHaveLength(1);
    expect(stops[0]).toMatchObject({ x0: HELD_80, firebreak: true, first: true, saved: false });
  });

  it('catches the stall when the watch steps every sim step but flushes only once per long frame (catch-up)', () => {
    const s = scene({ backburnAt: 80 });
    const rng = createRng(1);
    for (let i = 0; i < 30 * 60; i++) {
      if (i === 4 * 60) s.f.ignite(40, LAYER.GROUND);
      s.f.step(DT, 2.5, 1, rng, 0);
      s.watch.spots(s.world);
      s.watch.step(s.world, DT);
      if (i % 240 === 239) s.watch.flush(s.cues);
    }
    s.watch.flush(s.cues);
    expect(ofType(s.cues, 'fireStopped')).toEqual([expect.objectContaining({ x0: HELD_80, firebreak: true, first: true })]);
  });

  it('says rabbits were saved when the refuge behind the firebreak has banked', () => {
    const s = scene({ backburnAt: 80, refugeState: 'banked' });
    play(s, 30);
    expect(ofType(s.cues, 'fireStopped')[0]?.saved).toBe(true);
  });

  it('never reports a stall for a wildfire running through continuous grass', () => {
    const s = scene();
    play(s, 30, 0);
    expect(ofType(s.cues, 'fireStopped')).toHaveLength(0);
    expect(frontStalledAtGap(s.f, s.t)).toBeNull();
  });

  it('reports a stream stop as a stall that is not the player\'s firebreak', () => {
    const s = scene();
    for (let c = 90; c < 94; c++) setColumn(s.t, c, { water: true });
    play(s, 30, 0);
    expect(ofType(s.cues, 'fireStopped')[0]).toMatchObject({ x0: 90, firebreak: false, first: false });
  });

  /** Keep stepping without re-lighting; optionally light a wild spot fire at `spotAt` first. Stops early when `until` holds. */
  function more(s: Scene, seconds: number, spotAt?: number, until?: () => boolean): void {
    const rng = createRng(2);
    if (spotAt !== undefined) s.f.ignite(spotAt, LAYER.GROUND);
    for (let i = 0; i < seconds * 60; i++) {
      s.f.step(DT, 2.5, 1, rng, 0);
      s.watch.spots(s.world);
      s.watch.update(s.world, DT, s.cues);
      if (until?.()) return;
    }
  }

  /** A stream that stops the first backburn's own run downwind. */
  function stream(s: Scene): Scene {
    for (let c = 170; c < 174; c++) setColumn(s.t, c, { water: true });
    return s;
  }

  /** A second firebreak far downwind, lit when sparks carry the wildfire past the first (needs `stream`). */
  function secondFirebreak(s: Scene): void {
    s.f.ignite(300, LAYER.GROUND, KIND_BACKBURN);
    more(s, 40, 200);
  }

  it('gives the "fire stopped" callout to the first firebreak stop of the run only', () => {
    const s = stream(scene({ backburnAt: 80 }));
    play(s, 30);
    secondFirebreak(s);
    const stops = ofType(s.cues, 'fireStopped').filter((c) => c.firebreak);
    expect(stops.map((c) => [c.x0, c.first])).toEqual([
      [HELD_80, true],
      [HELD_300, false],
    ]);
  });

  it('reports the held front only after it has stalled at the gap, keeps it after the flames there burn out, and lets go when sparks light past it', () => {
    const s = stream(scene({ backburnAt: 80 }));
    expect(s.watch.held).toBe(false);
    let firstStopAt = -1;
    play(s, 5);
    more(s, 30, undefined, () => {
      if (firstStopAt < 0 && ofType(s.cues, 'fireStopped').length > 0) firstStopAt = s.cues.length;
      return s.watch.held;
    });
    expect(s.watch.held).toBe(true);
    expect(s.watch.heldX).toBe(HELD_80);
    expect(firstStopAt).toBeGreaterThan(0);
    more(s, 10);
    expect(frontStalledAtGap(s.f, s.t)).toBeNull();
    expect(s.watch.heldX).toBe(HELD_80);
    more(s, 0.1, 200);
    expect(frontStalledAtGap(s.f, s.t)).toBeNull();
    expect(s.watch.held).toBe(false);
    expect(s.watch.heldX).toBeNaN();
  });

  it('clears the held state and the stopped and sparks callouts on reset', () => {
    const s = stream(scene({ backburnAt: 80 }));
    play(s, 5);
    more(s, 30, undefined, () => s.watch.held);
    const spots = s.f.spots as { fromX: number; toX: number }[];
    spots.push({ fromX: 70.5, toX: 90.5 });
    s.watch.spots(s.world);
    more(s, 30);
    expect(ofType(s.cues, 'fireStopped')[0]?.first).toBe(true);
    s.watch.reset();
    expect(s.watch.held).toBe(false);
    s.cues.length = 0;
    spots.length = 0;
    spots.push({ fromX: 70.5, toX: 90.5 });
    s.watch.spots(s.world);
    secondFirebreak(s);
    expect(ofType(s.cues, 'sparksJumped')[0]?.first).toBe(true);
    expect(ofType(s.cues, 'fireStopped').find((c) => c.firebreak)).toMatchObject({ x0: HELD_300, first: true });
  });

  it('starts the once-per-run flags over after reset', () => {
    const s = scene({ backburnAt: 80 });
    play(s, 6, 99);
    s.watch.reset();
    s.cues.length = 0;
    s.watch.update(s.world, DT, s.cues);
    expect(ofType(s.cues, 'firebreak')).toHaveLength(1);
  });

  describe('spotCrossedGap (D7b)', () => {
    function burnt(f: FireGrid, from: number, to: number, kind: number): void {
      for (let c = from; c < to; c++) {
        const k = (c - f.minCol) * 3;
        f.state[k] = f.state[k + 1] = CELL_BURNT;
        f.kind[k] = kind;
      }
    }

    it('detects a spot fire that lands across a backburned gap', () => {
      const s = scene();
      burnt(s.f, 60, 64, KIND_BACKBURN);
      expect(spotCrossedGap(s.f, s.t, 50.5, 80.5)).toBe(true);
    });

    it('detects a spot fire that lands across a stream too wide for ground fire', () => {
      const s = scene();
      for (let c = 60; c < 63; c++) setColumn(s.t, c, { water: true });
      expect(spotCrossedGap(s.f, s.t, 50.5, 80.5)).toBe(true);
    });

    it('ignores spots over unburned grass, over the wildfire\'s own ash, or over a gap narrower than three columns', () => {
      const s = scene();
      expect(spotCrossedGap(s.f, s.t, 50.5, 80.5)).toBe(false);
      burnt(s.f, 60, 70, 0);
      expect(spotCrossedGap(s.f, s.t, 50.5, 80.5)).toBe(false);
      burnt(s.f, 72, 74, KIND_BACKBURN);
      expect(spotCrossedGap(s.f, s.t, 50.5, 80.5)).toBe(false);
    });

    it('emits sparksJumped with first set only on the first crossing of the run', () => {
      const s = scene();
      burnt(s.f, 60, 64, KIND_BACKBURN);
      const spots = s.f.spots as { fromX: number; toX: number }[];
      spots.push({ fromX: 50.5, toX: 80.5 });
      s.watch.spots(s.world);
      s.watch.spots(s.world);
      s.watch.update(s.world, DT, s.cues);
      expect(ofType(s.cues, 'sparksJumped').map((c) => c.first)).toEqual([true, false]);
    });

    it('saves the one-time callout for a jump that lands within the camera framing distance of the fox', () => {
      const s = scene();
      burnt(s.f, 60, 64, KIND_BACKBURN);
      const spots = s.f.spots as { fromX: number; toX: number }[];
      spots.push({ fromX: 50.5, toX: 80.5 });
      const far: WatchWorld = { ...s.world, fox: { x: 80.5 + FRAMING.SPOT_DIST + 5 } };
      s.watch.spots(far);
      s.watch.spots(s.world);
      s.watch.update(s.world, DT, s.cues);
      expect(ofType(s.cues, 'sparksJumped').map((c) => c.first)).toEqual([false, true]);
    });
  });
});

describe('feel: M4 animals', () => {
  it('repeats an idle owlet call every few seconds while it is in earshot', () => {
    const w = fakeWorld();
    const feel = ready(w);
    const owlet = { id: 20, x: 10, state: 'idle', kind: 'owlet' as const };
    const world = { ...w, followers: { ...w.followers, rabbits: [...w.followers.rabbits, owlet] } };
    let calls = 0;
    for (let i = 0; i < 300; i++) calls += feel.update(world, [], 1 / 60).cues.filter((c) => c.type === 'animalCall').length;
    expect(calls).toBe(2);
  });

  it('maps a pickup to a join cue and a parent fetch to a swoop', () => {
    const w = fakeWorld();
    const feel = ready(w);
    const cues = feel.update(w, [{ type: 'followerCarried', id: 9, species: 'owlet' }, { type: 'owletRescuedByParent', id: 3, x: 44, species: 'owlet' }], DT).cues;
    expect(cues).toContainEqual({ type: 'followerJoined', id: 9, index: 0, x: w.fox.x, species: 'owlet' });
    expect(cues).toContainEqual({ type: 'parentSwoop', x: 44 });
  });
});
