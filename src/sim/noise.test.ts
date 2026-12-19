import { fbm1D, valueNoise1D } from './noise';

describe('noise', () => {
  it('returns the same value for the same x and seed', () => {
    expect(valueNoise1D(12.3, 5)).toBe(valueNoise1D(12.3, 5));
    expect(fbm1D(12.3, 5, 3, 0.5, 2)).toBe(fbm1D(12.3, 5, 3, 0.5, 2));
  });

  it('is continuous: nearby x give nearby values', () => {
    const a = valueNoise1D(10, 3);
    const b = valueNoise1D(10.001, 3);
    expect(Math.abs(a - b)).toBeLessThan(0.01);
  });

  it('changes with the seed', () => {
    let differs = false;
    for (let x = 0.5; x < 10; x++) if (valueNoise1D(x, 1) !== valueNoise1D(x, 2)) differs = true;
    expect(differs).toBe(true);
  });
});
