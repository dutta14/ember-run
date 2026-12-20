import { AUDIO, MUSIC } from '../config';
import type { QualitySetting, RendererKind } from '../render/types';
import { parseRecord, type SafeStorage } from './storage';

export const SETTINGS_KEY = 'emberrun.settings';

export interface Settings {
  v: 1;
  /** null = follow the OS `prefers-reduced-motion` setting. */
  reducedMotion: boolean | null;
  reducedFlash: boolean;
  /** 3D graphics level ('auto' adapts to the device). */
  quality: QualitySetting;
  /** Chosen view; null = automatic (3D when the device can run it). */
  view: RendererKind | null;
  /** M3: sound on/off (also the M key) and the three volume sliders (0..100). */
  sound: boolean;
  volMaster: number;
  volEffects: number;
  volAmbience: number;
  /** M3.5: music bed volume (0..100). */
  volMusic: number;
  /** M3: vibration on supported touch devices. */
  vibration: boolean;
}

export const DEFAULT_SETTINGS: Readonly<Settings> = Object.freeze({
  v: 1,
  reducedMotion: null,
  reducedFlash: false,
  quality: 'auto',
  view: null,
  sound: true,
  volMaster: AUDIO.VOL_MASTER,
  volEffects: AUDIO.VOL_EFFECTS,
  volAmbience: AUDIO.VOL_AMBIENCE,
  volMusic: MUSIC.VOL_DEFAULT,
  vibration: true,
});

/** A whole-number volume in 0..100, or null when the stored value is unusable. */
export function readVolume(v: unknown): number | null {
  return typeof v === 'number' && Number.isFinite(v) ? Math.max(0, Math.min(100, Math.round(v))) : null;
}

const QUALITY_VALUES: readonly QualitySetting[] = ['auto', 'high', 'medium', 'low'];

/** Load settings; corrupt or unknown-version data falls back to defaults with a field-wise merge. */
export function loadSettings(storage: SafeStorage): Settings {
  const out: Settings = { ...DEFAULT_SETTINGS };
  const rec = parseRecord(storage.get(SETTINGS_KEY));
  if (!rec) return out;
  if (typeof rec.reducedMotion === 'boolean' || rec.reducedMotion === null) out.reducedMotion = rec.reducedMotion;
  if (typeof rec.reducedFlash === 'boolean') out.reducedFlash = rec.reducedFlash;
  const q = QUALITY_VALUES.find((v) => v === rec.quality);
  if (q) out.quality = q;
  if (rec.view === '3d' || rec.view === '2d') out.view = rec.view;
  if (typeof rec.sound === 'boolean') out.sound = rec.sound;
  if (typeof rec.vibration === 'boolean') out.vibration = rec.vibration;
  out.volMaster = readVolume(rec.volMaster) ?? out.volMaster;
  out.volEffects = readVolume(rec.volEffects) ?? out.volEffects;
  out.volAmbience = readVolume(rec.volAmbience) ?? out.volAmbience;
  out.volMusic = readVolume(rec.volMusic) ?? out.volMusic;
  return out;
}

export function saveSettings(storage: SafeStorage, s: Settings): void {
  storage.set(SETTINGS_KEY, JSON.stringify(s));
}

/** Effective reduced-motion flag: an explicit user choice beats the OS preference. */
export function effectiveReducedMotion(s: Settings, osPrefersReduced: boolean): boolean {
  return s.reducedMotion ?? osPrefersReduced;
}

export function osPrefersReducedMotion(): boolean {
  try {
    return typeof window !== 'undefined' && typeof window.matchMedia === 'function'
      ? window.matchMedia('(prefers-reduced-motion: reduce)').matches
      : false;
  } catch {
    return false;
  }
}
