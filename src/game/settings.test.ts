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
    expect(effectiveReducedMotion(S({ reducedMotion: false, reducedFlash: false, quality: 'auto' }), true)).toBe(false);
  });

  it('round-trips saved settings', () => {
    const st = new SafeStorage(null);
    saveSettings(st, S({ reducedMotion: true, reducedFlash: true, quality: 'auto' }));
    expect(loadSettings(st)).toEqual(S({ reducedMotion: true, reducedFlash: true, quality: 'auto' }));
  });

  it('falls back to defaults for corrupt or wrongly typed values', () => {
    const st = new SafeStorage(null);
    st.set(SETTINGS_KEY, JSON.stringify({ reducedMotion: 'on', reducedFlash: 1 }));
    expect(loadSettings(st)).toEqual(S({ reducedMotion: null, reducedFlash: false, quality: 'auto' }));
    st.set(SETTINGS_KEY, 'not json');
    expect(loadSettings(st).reducedFlash).toBe(false);
  });

  it('saves and restores the chosen graphics level, with no view field', () => {
    const st = new SafeStorage(null);
    saveSettings(st, S({ reducedMotion: null, reducedFlash: false, quality: 'low' }));
    expect(loadSettings(st).quality).toBe('low');
    expect(JSON.parse(st.get(SETTINGS_KEY) ?? '{}')).not.toHaveProperty('view');
    expect(DEFAULT_SETTINGS).not.toHaveProperty('view');
  });

  it('treats an unknown graphics level as Auto', () => {
    const st = new SafeStorage(null);
    st.set(SETTINGS_KEY, JSON.stringify({ v: 1, quality: 'ultra' }));
    expect(loadSettings(st).quality).toBe('auto');
  });

  it('loads a stored 2D view as Graphics Low, whatever quality was stored, keeping every other setting', () => {
    const st = new SafeStorage(null);
    const rec = { v: 1, reducedMotion: true, reducedFlash: true, quality: 'high', view: '2d', sound: false, volMaster: 70, volEffects: 50, volAmbience: 20, volMusic: 10, vibration: false };
    st.set(SETTINGS_KEY, JSON.stringify(rec));
    const s = loadSettings(st);
    const { view: _view, ...rest } = rec;
    expect(s).toEqual({ ...rest, quality: 'low' });
  });

  it.each([['3d'], [null], [undefined], ['4d'], [2]])('keeps the stored quality and drops a stored view of %s', (view) => {
    const st = new SafeStorage(null);
    st.set(SETTINGS_KEY, JSON.stringify({ v: 1, quality: 'high', view }));
    const s = loadSettings(st);
    expect(s.quality).toBe('high');
    expect(s).not.toHaveProperty('view');
  });

  it('keeps comfort settings saved before graphics settings existed', () => {
    const st = new SafeStorage(null);
    st.set(SETTINGS_KEY, JSON.stringify({ v: 1, reducedMotion: true, reducedFlash: true }));
    expect(loadSettings(st)).toEqual(S({ reducedMotion: true, reducedFlash: true, quality: 'auto' }));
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

  it('defaults the music volume to 40 and keeps old records without it at 40', () => {
    const st = new SafeStorage(null);
    expect(loadSettings(st).volMusic).toBe(40);
    st.set(SETTINGS_KEY, JSON.stringify({ v: 1, sound: true, volMaster: 70, volEffects: 50, volAmbience: 20 }));
    const s = loadSettings(st);
    expect([s.volMusic, s.volMaster, s.volEffects, s.volAmbience]).toEqual([40, 70, 50, 20]);
  });

  it('saves the music volume as volMusic, clamps and rounds it, and loads invalid values as 40', () => {
    const st = new SafeStorage(null);
    saveSettings(st, S({ volMusic: 0 }));
    expect(JSON.parse(st.get(SETTINGS_KEY) ?? '{}')).toMatchObject({ v: 1, volMusic: 0 });
    expect(loadSettings(st).volMusic).toBe(0);
    for (const [raw, want] of [[140, 100], [-3, 0], [12.6, 13], ['loud', 40], [null, 40], [Number.NaN, 40]] as const) {
      st.set(SETTINGS_KEY, JSON.stringify({ v: 1, volMusic: raw }));
      expect(loadSettings(st).volMusic).toBe(want);
    }
  });
});
