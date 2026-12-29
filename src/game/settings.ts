import { AUDIO } from '../config/sound/mix';
import { MUSIC } from '../config/sound/music';
import { COPY } from '../copy';
import type { GameRenderer, QualitySetting } from '../render/types';
import type { AppState, AppStore } from '../ui/store';
import { parseRecord, type SafeStorage } from './storage';

export const SETTINGS_KEY = 'emberrun.settings';

export interface Settings {
  v: 1;
  /** null = follow the OS `prefers-reduced-motion` setting. */
  reducedMotion: boolean | null;
  reducedFlash: boolean;
  /** 3D graphics level ('auto' adapts to the device). */
  quality: QualitySetting;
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
  sound: true,
  get volMaster(): number {
    return AUDIO.VOL_MASTER;
  },
  get volEffects(): number {
    return AUDIO.VOL_EFFECTS;
  },
  get volAmbience(): number {
    return AUDIO.VOL_AMBIENCE;
  },
  get volMusic(): number {
    return MUSIC.VOL_DEFAULT;
  },
  vibration: true,
});

/** A whole-number volume in 0..100, or null when the stored value is unusable. */
function readVolume(v: unknown): number | null {
  return typeof v === 'number' && Number.isFinite(v) ? Math.max(0, Math.min(100, Math.round(v))) : null;
}

const QUALITY_VALUES: readonly QualitySetting[] = ['auto', 'high', 'medium', 'low'];

/**
 * Read the stored record. Corrupt or unknown-version data falls back to defaults with a field-wise
 * merge, and unknown fields are ignored, so dropping `view` (M9.975) needs no version bump.
 * A record from before M9.975 that chose the 2D view loads as Graphics Low, the lightest 3D level;
 * `retired2d` tells the caller to show `notice.retired2d` once.
 */
function readSettings(storage: SafeStorage): { settings: Settings; retired2d: boolean } {
  const out: Settings = { ...DEFAULT_SETTINGS };
  const rec = parseRecord(storage.get(SETTINGS_KEY));
  if (!rec) return { settings: out, retired2d: false };
  if (typeof rec.reducedMotion === 'boolean' || rec.reducedMotion === null) out.reducedMotion = rec.reducedMotion;
  if (typeof rec.reducedFlash === 'boolean') out.reducedFlash = rec.reducedFlash;
  const q = QUALITY_VALUES.find((v) => v === rec.quality);
  if (q) out.quality = q;
  const retired2d = rec.view === '2d';
  if (retired2d) out.quality = 'low';
  if (typeof rec.sound === 'boolean') out.sound = rec.sound;
  if (typeof rec.vibration === 'boolean') out.vibration = rec.vibration;
  out.volMaster = readVolume(rec.volMaster) ?? out.volMaster;
  out.volEffects = readVolume(rec.volEffects) ?? out.volEffects;
  out.volAmbience = readVolume(rec.volAmbience) ?? out.volAmbience;
  out.volMusic = readVolume(rec.volMusic) ?? out.volMusic;
  return { settings: out, retired2d };
}

/** Load settings (see `readSettings`). */
export function loadSettings(storage: SafeStorage): Settings {
  return readSettings(storage).settings;
}

export function saveSettings(storage: SafeStorage, s: Settings): void {
  storage.set(SETTINGS_KEY, JSON.stringify(s));
}

/** Effective reduced-motion flag: an explicit user choice beats the OS preference. */
export function effectiveReducedMotion(s: Settings, osPrefersReduced: boolean): boolean {
  return s.reducedMotion ?? osPrefersReduced;
}

function osPrefersReducedMotion(): boolean {
  try {
    return typeof window !== 'undefined' && typeof window.matchMedia === 'function'
      ? window.matchMedia('(prefers-reduced-motion: reduce)').matches
      : false;
  } catch {
    return false;
  }
}

/** This session's settings: loaded once, saved on change, and projected onto the store and the renderer flags. */
export class SettingsSession {
  readonly settings: Settings;
  /** The stored record chose the retired 2D view: it loaded as Graphics Low and is rewritten without `view` at the next save. */
  readonly retired2d: boolean;
  /** The OS reduced-motion query (its `change` listener lives in `BrowserBindings`). */
  readonly mql: MediaQueryList | null;

  constructor(
    private readonly storage: SafeStorage,
    private readonly store: AppStore,
  ) {
    const read = readSettings(storage);
    this.settings = read.settings;
    this.retired2d = read.retired2d;
    this.mql = typeof window !== 'undefined' && window.matchMedia ? window.matchMedia('(prefers-reduced-motion: reduce)') : null;
  }

  /** Save without the Settings note (changes the player didn't make on the Settings screen). */
  persist(): void {
    saveSettings(this.storage, this.settings);
  }

  /** Save and show the Settings note. */
  save(): void {
    saveSettings(this.storage, this.settings);
    this.store[1]('settingsNote', this.storage.available ? COPY['settings.saved'] : COPY['settings.savedSession']);
  }

  reducedMotion(): boolean {
    return effectiveReducedMotion(this.settings, this.mql?.matches ?? false);
  }

  applyFlags(renderer: GameRenderer | null): void {
    const [, set] = this.store;
    const rm = this.reducedMotion();
    set('reducedMotion', rm);
    set('reducedFlash', this.settings.reducedFlash);
    renderer?.setFlags({ reducedMotion: rm, reducedFlash: this.settings.reducedFlash });
  }

  setReducedMotion(v: boolean, renderer: GameRenderer | null): void {
    this.settings.reducedMotion = v;
    this.store[1]('reducedMotionSetting', v);
    this.save();
    this.applyFlags(renderer);
  }

  setReducedFlash(v: boolean, renderer: GameRenderer | null): void {
    this.settings.reducedFlash = v;
    this.save();
    this.applyFlags(renderer);
  }

  /** The settings half of the controller's first store write. */
  projection(): Partial<AppState> {
    const s = this.settings;
    return {
      reducedMotionSetting: s.reducedMotion,
      reducedMotion: effectiveReducedMotion(s, osPrefersReducedMotion()),
      reducedFlash: s.reducedFlash,
      quality: s.quality,
      sound: s.sound,
      volMaster: s.volMaster,
      volEffects: s.volEffects,
      volAmbience: s.volAmbience,
      volMusic: s.volMusic,
      vibration: s.vibration,
    };
  }
}
