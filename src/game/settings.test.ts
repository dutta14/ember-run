import { describe, expect, it } from 'vitest';
import { effectiveReducedMotion, loadSettings, saveSettings, SETTINGS_KEY } from './settings';
import { SafeStorage } from './storage';

describe('settings', () => {
  it('follows the OS preference until the user makes a choice', () => {
    const s = loadSettings(new SafeStorage(null));
    expect(s.reducedMotion).toBeNull();
    expect(effectiveReducedMotion(s, true)).toBe(true);
    expect(effectiveReducedMotion(s, false)).toBe(false);
  });

  it('lets an explicit user choice override the OS preference', () => {
    expect(effectiveReducedMotion({ v: 1, reducedMotion: false, reducedFlash: false }, true)).toBe(false);
  });

  it('round-trips saved settings', () => {
    const st = new SafeStorage(null);
    saveSettings(st, { v: 1, reducedMotion: true, reducedFlash: true });
    expect(loadSettings(st)).toEqual({ v: 1, reducedMotion: true, reducedFlash: true });
  });

  it('falls back to defaults for corrupt or wrongly typed values', () => {
    const st = new SafeStorage(null);
    st.set(SETTINGS_KEY, JSON.stringify({ reducedMotion: 'on', reducedFlash: 1 }));
    expect(loadSettings(st)).toEqual({ v: 1, reducedMotion: null, reducedFlash: false });
    st.set(SETTINGS_KEY, 'not json');
    expect(loadSettings(st).reducedFlash).toBe(false);
  });
});
