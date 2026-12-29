import { LEVEL_1_OBJECTIVES, SCORE } from '../config/rules/world';
import { bankPoints, createScore, distanceFrom, newlyCompleted, rabbitPoints, totalScore } from './scoring';

describe('scoring', () => {
  it('values rabbits more in deeper refuges', () => {
    expect(rabbitPoints(0)).toBe(100);
    expect(rabbitPoints(1000)).toBe(200);
    expect(rabbitPoints(181)).toBe(118);
  });

  it('adds the protected bonus once per banked refuge', () => {
    expect(bankPoints(2, 0, false)).toBe(200);
    expect(bankPoints(2, 0, true)).toBe(200 + SCORE.PROTECTED_BONUS);
    expect(bankPoints(2.5, 0, false)).toBe(Math.floor(2.5 * rabbitPoints(0)));
    expect(bankPoints(3.5, 37, false)).toBe(Math.floor(3.5 * rabbitPoints(37)));
  });

  it('measures whole metres from the start and never goes negative', () => {
    expect(distanceFrom(120.9, 20)).toBe(100);
    expect(distanceFrom(5, 20)).toBe(0);
  });

  it('totals distance, banked points and close calls', () => {
    const s = createScore();
    s.distance = 300;
    s.bankPoints = 236;
    s.closeCallPoints = 50;
    expect(totalScore(s)).toBe(586);
  });

  it('completes each objective when its target is met, but only if not already done', () => {
    const s = createScore();
    s.saved = 3;
    s.distance = 800;
    expect(newlyCompleted(LEVEL_1_OBJECTIVES, s, new Set())).toEqual(['save3InRun', 'reach800']);
    expect(newlyCompleted(LEVEL_1_OBJECTIVES, s, new Set(['save3InRun']))).toEqual(['reach800']);
    s.refugesProtected = 1;
    expect(newlyCompleted(LEVEL_1_OBJECTIVES, s, new Set(['save3InRun', 'reach800']))).toEqual(['backburnRefuge']);
  });
});
