import { describe, expect, it } from 'vitest';
import { DEFAULT_SETTINGS, effectiveReducedMotion, loadSettings, saveSettings, SETTINGS_KEY, type Settings } from './settings';
import { SafeStorage } from './storage';

const S = (patch: Partial<Settings>): Settings => ({ ...DEFAULT_SETTINGS, ...patch });

describe('settings', () => {
  it('follows the OS preference until the user makes a choice', () => {
    const s = loadSettings(new SafeStorage(null));
    expect(s.reducedMotion).toBeNull();
    expect(effectiveReducedMotion(s, true)).toBe(true);
    expect(effectiveReducedMotion(s, false)).toBe(false);
  });

  it('lets an explicit user choice override the OS preference', () => {
    expect(effectiveReducedMotion(S({ reducedMotion: false, reducedFlash: false, quality: 'auto', view: null }), true)).toBe(false);
  });

  it('round-trips saved settings', () => {
    const st = new SafeStorage(null);
    saveSettings(st, S({ reducedMotion: true, reducedFlash: true, quality: 'auto', view: null }));
    expect(loadSettings(st)).toEqual(S({ reducedMotion: true, reducedFlash: true, quality: 'auto', view: null }));
  });

  it('falls back to defaults for corrupt or wrongly typed values', () => {
    const st = new SafeStorage(null);
    st.set(SETTINGS_KEY, JSON.stringify({ reducedMotion: 'on', reducedFlash: 1 }));
    expect(loadSettings(st)).toEqual(S({ reducedMotion: null, reducedFlash: false, quality: 'auto', view: null }));
    st.set(SETTINGS_KEY, 'not json');
    expect(loadSettings(st).reducedFlash).toBe(false);
  });

  it('saves and restores the chosen graphics level and view', () => {
    const st = new SafeStorage(null);
    saveSettings(st, S({ reducedMotion: null, reducedFlash: false, quality: 'low', view: '2d' }));
    const s = loadSettings(st);
    expect(s.quality).toBe('low');
    expect(s.view).toBe('2d');
  });

  it('treats an unknown graphics level or view as Auto', () => {
    const st = new SafeStorage(null);
    st.set(SETTINGS_KEY, JSON.stringify({ v: 1, quality: 'ultra', view: '4d' }));
    const s = loadSettings(st);
    expect(s.quality).toBe('auto');
    expect(s.view).toBeNull();
  });

  it('keeps comfort settings saved before graphics settings existed', () => {
    const st = new SafeStorage(null);
    st.set(SETTINGS_KEY, JSON.stringify({ v: 1, reducedMotion: true, reducedFlash: true }));
    expect(loadSettings(st)).toEqual(S({ reducedMotion: true, reducedFlash: true, quality: 'auto', view: null }));
  });

  it('defaults sound on with 80/80/60 volumes and vibration on', () => {
    const s = loadSettings(new SafeStorage(null));
    expect([s.sound, s.volMaster, s.volEffects, s.volAmbience, s.vibration]).toEqual([true, 80, 80, 60, true]);
  });

  it('round-trips sound, volumes and vibration, clamping volumes into 0 to 100', () => {
    const st = new SafeStorage(null);
    st.set(SETTINGS_KEY, JSON.stringify({ v: 1, sound: false, volMaster: 140, volEffects: -5, volAmbience: 33.4, vibration: false }));
    const s = loadSettings(st);
    expect([s.sound, s.volMaster, s.volEffects, s.volAmbience, s.vibration]).toEqual([false, 100, 0, 33, false]);
  });

  it('ignores wrongly typed sound settings', () => {
    const st = new SafeStorage(null);
    st.set(SETTINGS_KEY, JSON.stringify({ v: 1, sound: 'off', volMaster: 'loud', vibration: 0 }));
    const s = loadSettings(st);
    expect([s.sound, s.volMaster, s.vibration]).toEqual([true, 80, true]);
  });
});
