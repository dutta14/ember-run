import { describe, expect, it, vi } from 'vitest';
import { t } from '../copy';
import { Hints, nearestCaller, speciesHintFacts, type HintContext } from './hints';

const ctx = (patch: Partial<HintContext> = {}): HintContext => ({
  runTime: 1,
  mode: 'kbd',
  jumped: false,
  dashed: false,
  following: 0,
  idleRabbitAhead: null,
  driftAhead: null,
  carrying: false,
  refugeAhead: null,
  refugeAheadKind: null,
  sheltering: false,
  shelteringKind: null,
  readyKind: null,
  followerInDanger: false,
  bankedThisRun: false,
  windPhase: null,
  callerBehind: null,
  carried: 0,
  carryRoom: true,
  tramplerNear: null,
  tramplerFollowingS: null,
  parentFetched: false,
  ...patch,
});

describe('Hints', () => {
  it('shows the jump hint in the current input mode wording', () => {
    const h = new Hints(new Set(), () => {});
    expect(h.update(ctx({ mode: 'touch' }), 0)?.text).toBe(t('hint.jump.touch'));
  });

  it('hides a hint as soon as its action is done and never shows it again', () => {
    const onShown = vi.fn();
    const h = new Hints(new Set(), onShown);
    h.update(ctx(), 0);
    expect(h.update(ctx({ jumped: true }), 100)).toBeNull();
    expect(onShown).toHaveBeenCalledTimes(1);
  });

  it('skips hints already seen on earlier visits', () => {
    const h = new Hints(new Set(['jump']), () => {});
    expect(h.update(ctx(), 0)).toBeNull();
  });

  it('expires a hint after its display time', () => {
    const h = new Hints(new Set(), () => {});
    h.update(ctx(), 0);
    expect(h.update(ctx(), 10_000)).toBeNull();
  });

  it("says the fire won't stop once a refuge has banked and the fox has moved on", () => {
    const h = new Hints(new Set(['jump']), () => {});
    expect(h.update(ctx({ bankedThisRun: true, runTime: 0.1 }), 0)?.text).toBe(t('hint.fireEndless'));
  });
});

describe('M4 wind hint', () => {
  it('teaches the wind warning ahead of lower-priority hints and ends when the shift lands', () => {
    const h = new Hints(new Set(['jump']), () => {});
    expect(h.update(ctx({ runTime: 5, windPhase: 'warning', idleRabbitAhead: 5 }), 0)?.text).toBe(t('hint.wind'));
    expect(h.update(ctx({ runTime: 5, windPhase: 'active' }), 100)?.id).not.toBe('windShift');
  });

  it('teaches rocks ahead within 45 m before the generic refuge hint, until animals shelter on them', () => {
    const h = new Hints(new Set(), () => {});
    const seen = { jumped: true, dashed: true };
    expect(h.update(ctx({ ...seen, refugeAhead: 50, refugeAheadKind: 'rock' }), 0)?.id).not.toBe('rockCrack');
    expect(h.update(ctx({ ...seen, refugeAhead: 40, refugeAheadKind: 'rock' }), 0)?.text).toBe(t('hint.rockAhead'));
    expect(h.update(ctx({ ...seen, shelteringKind: 'rock', sheltering: true }), 100)?.id).not.toBe('rockCrack');
  });

  it('shows the renamed rock hints once each to a returning player who saw the old ones (M9.98 copy.md)', () => {
    const saved: string[] = [];
    const seen = new Set(['jump', 'dash', 'rocks', 'rockNoWater']);
    const h = new Hints(seen, (id) => saved.push(id));
    const basics = { jumped: true, dashed: true };
    const ahead = h.update(ctx({ ...basics, refugeAhead: 40, refugeAheadKind: 'rock' }), 0);
    expect([ahead?.id, ahead?.text]).toEqual(['rockCrack', t('hint.rockAhead')]);
    const shelter = h.update(ctx({ ...basics, shelteringKind: 'rock', sheltering: true }), 100_000);
    expect([shelter?.id, shelter?.text]).toEqual(['rockShelter', t('hint.rockShelter')]);
    expect(saved).toEqual(['rockCrack', 'rockShelter']);
    const again = new Hints(seen, () => {});
    expect(again.update(ctx({ ...basics, refugeAhead: 40, refugeAheadKind: 'rock' }), 0)?.id).not.toBe('rockCrack');
    expect(again.update(ctx({ ...basics, shelteringKind: 'rock', sheltering: true }), 100_000)?.id).not.toBe('rockShelter');
  });

  it('teaches burnt ground once a meadow is ready and nobody shelters yet', () => {
    const h = new Hints(new Set(), () => {});
    const seen = { jumped: true, dashed: true };
    expect(h.update(ctx({ ...seen, readyKind: 'meadow', sheltering: true }), 0)?.id).not.toBe('meadow');
    const fresh = new Hints(new Set(), () => {});
    expect(fresh.update(ctx({ ...seen, readyKind: 'meadow' }), 0)?.text).toBe(t('hint.meadowShelter.kbd'));
  });
});

describe('M4 T1 animal hints', () => {
  const seenBasics = () => new Set(['jump', 'dash']);
  const first = (patch: Partial<HintContext>) => new Hints(seenBasics(), () => {}).update(ctx(patch), 0)?.id ?? null;

  it('shows the owlet hint when an owlet calls within reach behind the fox', () => {
    expect(first({ callerBehind: 20 })).toBe('owlet');
  });

  it('skips the owlet hint when the owlet is too far back or the fox already carries two', () => {
    expect(first({ callerBehind: 80 })).toBeNull();
    expect(first({ callerBehind: 20, carried: 2, carryRoom: false })).not.toBe('owlet');
  });

  it('explains the load after the first pickup and the parent after the first swoop', () => {
    expect(first({ carried: 1 })).toBe('owletLoad');
    expect(first({ parentFetched: true })).toBe('owletSwoop');
  });

  it('introduces deer when one is near, and trampling only ~3 s after the first deer joins', () => {
    expect(first({ tramplerNear: 25 })).toBe('deer');
    expect(first({ tramplerNear: 50 })).toBeNull();
    expect(first({ tramplerFollowingS: 1 })).toBeNull();
    expect(first({ tramplerFollowingS: 3.2 })).toBe('trample');
  });

  it('derives the species facts from the table flags: callers behind, carry room and the nearest trampler', () => {
    const facts = speciesHintFacts({
      line: { rabbit: 0, deer: 0, owlet: 0 },
      carried: { rabbit: 0, deer: 0, owlet: 2 },
      nearestIdle: { rabbit: -3, deer: 12, owlet: -20 },
    });
    expect(facts).toEqual({ callerBehind: 20, carried: 2, carryRoom: false, tramplerNear: 12 });
  });

  it('ignores a calling animal ahead of the fox', () => {
    const facts = speciesHintFacts({ line: { rabbit: 0, deer: 0, owlet: 0 }, carried: { rabbit: 0, deer: 0, owlet: 0 }, nearestIdle: { rabbit: null, deer: null, owlet: 8 } });
    expect(facts.callerBehind).toBeNull();
    expect(facts.carryRoom).toBe(true);
  });

  it('names the species of the nearest calling animal behind the fox', () => {
    const s = { line: { rabbit: 0, deer: 0, owlet: 0 }, carried: { rabbit: 0, deer: 0, owlet: 0 }, nearestIdle: { rabbit: -2, deer: -4, owlet: -14 } };
    expect(nearestCaller(s)).toEqual({ species: 'owlet', dist: 14 });
  });
});
