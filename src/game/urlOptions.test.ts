import { describe, expect, it, vi } from 'vitest';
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

  it('reads ?asset= only together with ?debug=1, with no count unless given', () => {
    expect(parseUrlOptions('?debug=1&asset=test-crate').asset).toEqual({ id: 'test-crate' });
    expect(parseUrlOptions('?asset=test-crate').asset).toBeUndefined();
    expect(parseUrlOptions('?debug=1&asset=').asset).toBeUndefined();
  });

  it('reads ?swap= pairs only together with ?debug=1, skipping a malformed pair with one warning', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    expect(parseUrlOptions('?debug=1&swap=fox:test-quadruped,rabbit:test-quadruped').swaps).toEqual([
      { id: 'fox', fixture: 'test-quadruped' },
      { id: 'rabbit', fixture: 'test-quadruped' },
    ]);
    expect(parseUrlOptions('?swap=fox:test-quadruped').swaps).toBeUndefined();
    expect(parseUrlOptions('?debug=1&swap=fox,deer:test-quadruped').swaps).toEqual([{ id: 'deer', fixture: 'test-quadruped' }]);
    expect(warn).toHaveBeenCalledTimes(1);
    warn.mockRestore();
  });

  it('reads ?count= only with ?debug=1&asset=', () => {
    expect(parseUrlOptions('?debug=1&asset=fox&count=15').asset).toEqual({ id: 'fox', count: 15 });
    expect(parseUrlOptions('?debug=1&count=15').asset).toBeUndefined();
  });

  it.each([
    ['0', 1],
    ['99', 24],
    ['2.6', 3],
    ['abc', 2],
    ['', 2],
  ])('clamps ?count=%s to %i with one warning', (raw, n) => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    expect(parseUrlOptions(`?debug=1&asset=fox&count=${raw}`).asset?.count).toBe(n);
    expect(warn).toHaveBeenCalledTimes(1);
    warn.mockRestore();
  });

  it('takes an in-range ?count= without a warning', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    expect(parseUrlOptions('?debug=1&asset=fox&count=24').asset?.count).toBe(24);
    expect(warn).not.toHaveBeenCalled();
    warn.mockRestore();
  });

  it('reads ?turn= in degrees only with ?debug=1&asset=, ignoring a non-number', () => {
    expect(parseUrlOptions('?debug=1&asset=fox&count=8&turn=45').asset).toEqual({ id: 'fox', count: 8, turn: 45 });
    expect(parseUrlOptions('?debug=1&asset=fox&turn=x').asset).toEqual({ id: 'fox' });
    expect(parseUrlOptions('?debug=1&turn=45').asset).toBeUndefined();
  });
});
