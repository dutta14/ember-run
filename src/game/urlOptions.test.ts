import { describe, expect, it } from 'vitest';
import { parseUrlOptions } from './urlOptions';

describe('parseUrlOptions', () => {
  it('uses a random seed and no debug overlay by default', () => {
    expect(parseUrlOptions('')).toEqual({ seed: null, debug: false });
  });

  it('reads a fixed seed and the debug flag', () => {
    expect(parseUrlOptions('?seed=12345&debug=1')).toEqual({ seed: 12345, debug: true });
  });

  it('coerces seeds to unsigned 32-bit integers', () => {
    expect(parseUrlOptions('?seed=-1').seed).toBe(0xffffffff);
  });

  it('ignores a non-numeric seed', () => {
    expect(parseUrlOptions('?seed=abc').seed).toBeNull();
  });

  it('reads ?catchup=1 only together with ?debug=1', () => {
    expect(parseUrlOptions('?debug=1&catchup=1').catchup).toBe(true);
    expect(parseUrlOptions('?catchup=1').catchup).toBeUndefined();
  });
});
