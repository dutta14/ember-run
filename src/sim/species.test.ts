import { FOLLOWER } from '../config/rules/animals';
import { canJoin, foxLoad, scoreWeight, SPECIES, waterSpeedMult, type Herd, type Species } from './species';

function herd(line: Species[], carried: Species[] = []): Herd {
  const rabbits = [...line, ...carried].map((kind, i) => ({ id: i + 1, kind }));
  return { line: line.map((_, i) => i + 1), carried: carried.map((_, i) => line.length + i + 1), rabbits };
}

describe('species rules', () => {
  it('weights saved animals rabbit 1, deer 2, owlet 2.5 (A4)', () => {
    expect(SPECIES.rabbit.scoreWeight).toBe(1);
    expect(SPECIES.deer.scoreWeight).toBe(2);
    expect(SPECIES.owlet.scoreWeight).toBe(2.5);
    expect(scoreWeight(['rabbit', 'deer', 'owlet'])).toBe(5.5);
  });

  it('makes deer sturdier than rabbits: scare time ×2.5 and intensity 0.8', () => {
    expect(SPECIES.deer.scareTime).toBeCloseTo(FOLLOWER.SCARE_TIME * 2.5);
    expect(SPECIES.deer.scareIntensity).toBe(0.8);
    expect(SPECIES.rabbit.scareIntensity).toBe(FOLLOWER.SCARE_INTENSITY);
  });

  it('lets a deer join until two deer are in the line', () => {
    expect(canJoin(herd(['rabbit', 'deer']), 'deer')).toBe('ok');
    expect(canJoin(herd(['deer', 'rabbit', 'deer']), 'deer')).toBe('speciesFull');
    expect(canJoin(herd(['deer', 'rabbit', 'deer']), 'rabbit')).toBe('ok');
  });

  it('keeps the whole line at six regardless of species', () => {
    const six: Species[] = ['rabbit', 'rabbit', 'rabbit', 'rabbit', 'deer', 'rabbit'];
    expect(canJoin(herd(six), 'rabbit')).toBe('lineFull');
    expect(canJoin(herd(six), 'deer')).toBe('lineFull');
  });

  it('carries owlets off the line: a full line still takes an owlet, a third owlet is refused', () => {
    const six: Species[] = ['rabbit', 'rabbit', 'rabbit', 'rabbit', 'rabbit', 'rabbit'];
    expect(canJoin(herd(six), 'owlet')).toBe('ok');
    expect(canJoin(herd([], ['owlet', 'owlet']), 'owlet')).toBe('speciesFull');
  });

  it('slows the fox ~7% and weakens the jump ~6% per carried owlet (A3, M4.9)', () => {
    expect(foxLoad(herd(['rabbit', 'deer']))).toEqual({ speed: 1, jump: 1 });
    const one = foxLoad(herd([], ['owlet']));
    expect(one.speed).toBeCloseTo(1 - SPECIES.owlet.load.speed);
    expect(one.jump).toBeCloseTo(1 - SPECIES.owlet.load.jump);
    const two = foxLoad(herd([], ['owlet', 'owlet']));
    expect(two.speed).toBeCloseTo(0.86);
    expect(two.jump).toBeCloseTo(0.88);
  });

  it('slows wading animals by species: deer wade best, rabbits least; dry ground is unaffected (M4.9)', () => {
    expect(waterSpeedMult('deer', true)).toBe(0.55);
    expect(waterSpeedMult('rabbit', true)).toBe(0.4);
    expect(waterSpeedMult('deer', true)).toBeGreaterThan(waterSpeedMult('rabbit', true));
    for (const kind of ['rabbit', 'deer', 'owlet'] as const) expect(waterSpeedMult(kind, false)).toBe(1);
  });
});
