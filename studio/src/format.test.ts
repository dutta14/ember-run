import { describe, expect, it } from 'vitest';
import { formatRange, formatValue, outOfRange, parseEntry, shownStep, spokenValue } from './format';

const deg = { kind: 'number', unit: 'rad', range: [0.21, 0.84] } as const;
const secs = { kind: 'number', unit: 's', range: [0.15, 0.6] } as const;
const neg = { kind: 'number', range: [-0.28, -0.07] } as const;
const colour = { kind: 'color' } as const;

describe('format', () => {
  it('shows radians as degrees with one decimal', () => {
    expect(formatValue(deg, Math.PI / 6)).toBe('30.0°');
    expect(spokenValue(deg, -Math.PI / 6)).toBe('minus 30.0 degrees');
  });

  it('sets decimals from the step and uses a true minus', () => {
    expect(shownStep(secs)).toBe(0.001);
    expect(shownStep({ kind: 'number', range: [0.021, 0.084] })).toBe(0.0001);
    expect(formatValue(secs, 0.35)).toBe('0.350 s');
    expect(formatRange(neg)).toBe('\u22120.280 to \u22120.070');
    expect(formatRange(secs)).toBe('0.150–0.600 s');
  });

  it('writes colours as #RRGGBB', () => {
    expect(formatValue(colour, 0xa0522d)).toBe('#A0522D');
  });

  it('flags a stored value outside the usual range, not one on its edge', () => {
    expect(outOfRange(secs, 0.6)).toBe(false);
    expect(outOfRange(secs, 0.61)).toBe(true);
  });
});

describe('parseEntry', () => {
  it('reads degrees back as radians and accepts the true minus', () => {
    const p = parseEntry(deg, '\u221230');
    expect(p.ok && p.value).toBeCloseTo(-Math.PI / 6, 12);
  });

  it('names each kind of bad entry', () => {
    expect(parseEntry(secs, '0,35')).toEqual({ ok: false, error: 'comma' });
    expect(parseEntry(secs, 'abc')).toEqual({ ok: false, error: 'number' });
    expect(parseEntry(secs, ' ')).toEqual({ ok: false, error: 'empty' });
    expect(parseEntry({ kind: 'int' }, '2.5')).toEqual({ ok: false, error: 'int' });
    expect(parseEntry(colour, '#12345')).toEqual({ ok: false, error: 'hex' });
    expect(parseEntry(colour, 'a0522d')).toEqual({ ok: true, value: 0xa0522d });
    expect(parseEntry(colour, '#F0a')).toEqual({ ok: true, value: 0xff00aa });
    expect(parseEntry(colour, 'f0a')).toEqual({ ok: false, error: 'hex' });
  });
});
