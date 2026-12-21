import { speciesList } from './speciesList';

describe('speciesList', () => {
  it('reads one species alone, with the singular form', () => {
    expect(speciesList({ rabbit: 1, deer: 0, owlet: 0 }, 'sr')).toBe('1 rabbit');
  });

  it('joins visible lists with a middle dot and sr lists with commas and "and"', () => {
    const c = { rabbit: 4, deer: 1, owlet: 1 };
    expect(speciesList(c, 'visible')).toBe('4 rabbits · 1 deer · 1 owlet');
    expect(speciesList(c, 'sr')).toBe('4 rabbits, 1 deer and 1 owlet');
  });

  it('falls back to "0 rabbits" when empty', () => {
    expect(speciesList({ rabbit: 0, deer: 0, owlet: 0 }, 'sr')).toBe('0 rabbits');
  });
});
