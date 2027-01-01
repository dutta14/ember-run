import { FOLLOWER } from '../../../config/rules/animals';
import { SIM } from '../../../config/rules/engine';
import type { RabbitState, Species } from '../../../sim/model';
import type { RefugeKind, RefugeStatus } from '../../../sim/types';
import { OBS_WINDOW } from '../../observation';
import { ArrivalSampler, decisionStages, emberReach, firstArrivals, varietyPrefix, type Arrival, type ArrivalView } from './decisions';
import { stepsAt } from './stage';

type Animal = { id: number; kind: Species; x: number; state: RabbitState };
type Refuge = { def: { id: number; kind: RefugeKind; x0: number }; state: RefugeStatus };

const refuge = (id: number, kind: RefugeKind, x0: number, state: RefugeStatus = 'idle'): Refuge => ({ def: { id, kind, x0 }, state });

function view(step: number, over: Partial<Omit<ArrivalView, 'herd'>> & { animals?: Animal[]; line?: number[] } = {}): ArrivalView {
  const animals = over.animals ?? [];
  return {
    step,
    foxX: 0,
    gap: null,
    refuges: [],
    drifts: [],
    carrying: false,
    owletCalls: [],
    ...over,
    herd: { line: over.line ?? animals.filter((a) => a.state === 'following').map((a) => a.id), carried: [], rabbits: animals },
  };
}

const run = (views: ArrivalView[]): Arrival[] => {
  const s = new ArrivalSampler();
  for (const v of views) s.see(v);
  return s.arrivals();
};

describe('ArrivalSampler (decision 12; PM criteria 22–24)', () => {
  it('counts a terrain refuge once, on its first step within 35 m ahead, and never a meadow', () => {
    const rs = [refuge(1, 'stream', OBS_WINDOW.AHEAD + 1), refuge(2, 'meadow', 10)];
    const a = run([view(1, { refuges: rs }), view(2, { refuges: rs, foxX: 1 }), view(3, { refuges: rs, foxX: 2 })]);
    expect(a.map((x) => [x.step, x.type, x.id])).toEqual([[2, 'stream', 1]]);
  });

  it('stamps every arrival at step × SIM.DT, the run’s first observed step included (decision 53)', () => {
    const a = run([view(1, { refuges: [refuge(1, 'rock', 5)] }), view(2, { refuges: [refuge(2, 'rock', 6)] })]);
    expect(a.map((x) => x.t)).toEqual([SIM.DT, 2 * SIM.DT]);
  });

  it('tags a refuge worth a backburn at 2 followers, or 1 plus a carried ember, and pressed when the fire is nearer than the refuge', () => {
    const following = (n: number): Animal[] => Array.from({ length: n }, (_, i) => ({ id: 10 + i, kind: 'rabbit', x: -5, state: 'following' }));
    const tokens = [
      view(1, { refuges: [refuge(1, 'stream', 20)], animals: following(1) }),
      view(2, { refuges: [refuge(2, 'stream', 20)], animals: following(2) }),
      view(3, { refuges: [refuge(3, 'rock', 20)], animals: following(1), carrying: true, gap: 19 }),
      view(4, { refuges: [refuge(4, 'rock', 20)], gap: 20 }),
    ].map((v) => run([v])[0]?.token);
    expect(tokens).toEqual(['stream', 'stream+worth', 'rock+worth+pressed', 'rock']);
  });

  it('counts an idle animal that could join, considers each id once, and skips a following one or a full line', () => {
    const idle: Animal = { id: 1, kind: 'rabbit', x: 10, state: 'idle' };
    expect(run([view(1, { animals: [idle] }), view(2, { animals: [idle] })]).map((a) => a.type)).toEqual(['animal']);
    expect(run([view(1, { animals: [{ ...idle, state: 'following' }] })])).toEqual([]);
    const full = Array.from({ length: FOLLOWER.MAX_LINE }, (_, i): Animal => ({ id: 20 + i, kind: 'rabbit', x: -3, state: 'following' }));
    const late = run([view(1, { animals: [...full, idle] }), view(2, { animals: [idle] })]);
    expect(late).toEqual([]);
  });

  it('counts an ember only with the mouth empty and an idle terrain refuge within carrying reach ahead of it', () => {
    const d = { id: 7, x: 10 };
    const reach = emberReach();
    expect(run([view(1, { drifts: [d], refuges: [refuge(1, 'stream', 10 + reach)] })]).map((a) => a.type)).toEqual(['ember']);
    expect(run([view(1, { drifts: [d], refuges: [refuge(1, 'stream', 10 + reach + 1)] })])).toEqual([]);
    expect(run([view(1, { drifts: [d], refuges: [refuge(1, 'stream', 50, 'banked')] })])).toEqual([]);
    expect(run([view(1, { drifts: [d], refuges: [refuge(1, 'meadow', 50)] })])).toEqual([]);
    expect(run([view(1, { drifts: [d], carrying: true, refuges: [refuge(1, 'stream', 50)] })])).toEqual([]);
  });

  it('counts every owlet call, and orders one step’s arrivals by type then id', () => {
    const a = run([
      view(1, {
        owletCalls: [{ id: 9 }],
        animals: [{ id: 5, kind: 'deer', x: 3, state: 'idle' }, { id: 4, kind: 'rabbit', x: 4, state: 'idle' }],
        refuges: [refuge(8, 'rock', 30), refuge(3, 'stream', 30)],
      }),
    ]);
    expect(a.map((x) => `${x.type}:${x.id}`)).toEqual(['stream:3', 'rock:8', 'animal:4', 'animal:5', 'owlet:9']);
  });
});

const at = (s: number, type: Arrival['type'] = 'animal', id = 0): Arrival => ({ step: stepsAt(s), t: s, type, id, token: type === 'stream' ? 'stream' : 'animal' });

describe('decision gaps, first arrivals and the variety prefix (PM criteria 25–27)', () => {
  it('counts same-step arrivals as one moment and files each gap in its later moment’s stage', () => {
    const d = decisionStages([at(10), at(10, 'animal', 1), at(50), at(70), at(200)], 250);
    expect(d.arrivals).toEqual([3, 2, 0, 0]);
    expect(d.gaps).toEqual([[40], [20, 130], [], []]);
    expect(d.quietTail).toBe(50);
  });

  it('gives no gaps and no quiet tail with no arrivals', () => {
    expect(decisionStages([], 30)).toEqual({ arrivals: [0, 0, 0, 0], gaps: [[], [], [], []], quietTail: null });
  });

  it('takes first arrivals only inside the first minute', () => {
    expect(firstArrivals([at(3, 'stream'), at(61), at(80, 'ember')])).toEqual({ animal: null, ember: null, refuge: 3 });
  });

  it('keeps at most six tokens, all before 300 s', () => {
    expect(varietyPrefix([at(1), at(2, 'stream'), at(299.9), at(300, 'stream')])).toEqual(['animal', 'stream', 'animal']);
    expect(varietyPrefix(Array.from({ length: 9 }, (_, i) => at(i)))).toHaveLength(6);
  });
});
