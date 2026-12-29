import { createStore, reconcile, type SetStoreFunction } from 'solid-js/store';
import { LEVEL_1_OBJECTIVES, type ObjectiveId } from '../config/rules/world';
import type { RefugeKind, RunStats } from '../sim/types';
import type { WindTrend } from '../sim/weather';
import { perSpecies, type Species } from '../sim/species';
import type { InputMode } from '../game/input';
import type { QualitySetting, QualityTier } from '../render/types';
import type { IconName } from './icons';

export type Screen = 'title' | 'playing' | 'paused' | 'runOver';
export type ToastKind = 'positive' | 'caution' | 'info' | 'objective';

export interface ToastItem {
  id: number;
  /** Event family, e.g. `followerJoined` (exposed as `data-kind` for tests). */
  type: string;
  kind: ToastKind;
  icon: IconName;
  text: string;
}

export interface HintItem {
  id: string;
  text: string;
}

export interface HudState {
  distance: number;
  score: number;
  heat: number;
  stamina: number;
  smoky: boolean;
  following: number;
  /** M4: the line per species (sums to `following`) and owlets on the fox's back. */
  followingBy: Readonly<Record<Species, number>>;
  /** On the fox's back per species (A3 carried badge). */
  carriedBy: Readonly<Record<Species, number>>;
  /** M4 A2: the nearest idle calling animal behind the fox, for the left-edge marker. */
  callerBehind: { species: Species; dist: number } | null;
  saved: number;
  carrying: boolean;
  emberLife: number;
  soaked: boolean;
  soakT: number;
  wind: number;
  /** M4 A10: drives the wind row's warning/active state. */
  windTrend: WindTrend | null;
  fireGap: number;
  /** The wild front is held at a gap (fire stopped): the distance shows without closing-in styling. */
  fireHeld: boolean;
  nextRefuge: number | null;
  /** M4: the kind of `nextRefuge` (drives the pill's glyph and label). */
  nextRefugeKind: RefugeKind | null;
  /** Increments every time a dash is refused for low stamina (drives the meter pulse). */
  staminaPulse: number;
  scorePop: { id: number; points: number } | null;
}

export interface RunOverState {
  stats: RunStats;
  newBest: boolean;
}

export interface AppState {
  screen: Screen;
  autoPaused: boolean;
  titleSettingsOpen: boolean;
  input: InputMode;
  touch: boolean;
  reducedMotion: boolean;
  /** The stored user choice (null = follow the OS). */
  reducedMotionSetting: boolean | null;
  reducedFlash: boolean;
  settingsNote: string | null;
  storageOk: boolean;
  bestScore: number;
  bestDistance: number;
  objectives: Record<ObjectiveId, boolean>;
  firstLaunch: boolean;
  hud: HudState;
  toasts: ToastItem[];
  hint: HintItem | null;
  announcement: { id: number; text: string };
  runOver: RunOverState | null;
  error: 'webgl' | 'generic' | null;
  rotate: boolean;
  debug: string | null;
  /** Stored Graphics setting (3D quality). */
  quality: QualitySetting;
  /** The tier Auto is using right now (null until the view is up). */
  autoTier: QualityTier | null;
  /** A view is being built (first load, Retry, Redraw or the frame-throw rebuild): Retry shows "Trying…", Resume waits. */
  viewBuilding: boolean;
  /** The last Retry failed again (the error screen's status line); cleared when Retry is pressed. */
  retryFailed: boolean;
  /** 3D view loading text: shown after 300 ms, "slow" after 4 s. */
  loading: 'none' | 'loading' | 'slow';
  /** Play was pressed before the view was ready; the run starts once it is. */
  playPending: boolean;
  /** 3D view interrupted (context lost) state. */
  viewLost: 'lost' | 'restored' | 'final' | null;
  /** M3 sound settings (volumes 0..100). */
  sound: boolean;
  volMaster: number;
  volEffects: number;
  volAmbience: number;
  /** M3.5 music bed volume. */
  volMusic: number;
  /** The browser can't play sound (Settings explains; M toasts once). */
  soundUnavailable: boolean;
  vibration: boolean;
  /** Touch device with navigator.vibrate (the Vibration row renders only then). */
  vibrationSupported: boolean;
}

export type VolumeKind = 'master' | 'effects' | 'ambience' | 'music';

export function emptyHud(): HudState {
  return {
    distance: 0,
    score: 0,
    heat: 0,
    stamina: 1,
    smoky: false,
    following: 0,
    followingBy: perSpecies(0),
    carriedBy: perSpecies(0),
    callerBehind: null,
    saved: 0,
    carrying: false,
    emberLife: 0,
    soaked: false,
    soakT: 0,
    wind: 2.5,
    windTrend: null,
    fireGap: 25,
    fireHeld: false,
    nextRefuge: null,
    nextRefugeKind: null,
    staminaPulse: 0,
    scorePop: null,
  };
}

export function noObjectives(): Record<ObjectiveId, boolean> {
  const o = {} as Record<ObjectiveId, boolean>;
  for (const d of LEVEL_1_OBJECTIVES) o[d.id] = false;
  return o;
}

function initialAppState(overrides: Partial<AppState> = {}): AppState {
  return {
    screen: 'title',
    autoPaused: false,
    titleSettingsOpen: false,
    input: 'kbd',
    touch: false,
    reducedMotion: false,
    reducedMotionSetting: null,
    reducedFlash: false,
    settingsNote: null,
    storageOk: true,
    bestScore: 0,
    bestDistance: 0,
    objectives: noObjectives(),
    firstLaunch: true,
    hud: emptyHud(),
    toasts: [],
    hint: null,
    announcement: { id: 0, text: '' },
    runOver: null,
    error: null,
    rotate: false,
    debug: null,
    quality: 'auto',
    autoTier: null,
    viewBuilding: false,
    retryFailed: false,
    loading: 'none',
    playPending: false,
    viewLost: null,
    sound: true,
    volMaster: 80,
    volEffects: 80,
    volAmbience: 60,
    volMusic: 40,
    soundUnavailable: false,
    vibration: true,
    vibrationSupported: false,
    ...overrides,
  };
}

export type AppStore = [AppState, SetStoreFunction<AppState>];

export function createAppStore(overrides: Partial<AppState> = {}): AppStore {
  return createStore<AppState>(initialAppState(overrides));
}

/**
 * Publish the toast list, keeping each toast's store object (and so its DOM node) by id. Feedback sends
 * fresh objects every time; without this the HUD's <For> re-mounts every toast and replays its entry animation.
 */
export function setToasts(set: SetStoreFunction<AppState>, list: ToastItem[]): void {
  set('toasts', reconcile(list, { key: 'id' }));
}

/** Everything the UI can ask the game to do. The UI never touches the sim or the renderer directly. */
export interface GameActions {
  play(): void;
  pause(): void;
  resume(): void;
  restart(): void;
  quitToTitle(): void;
  runAgain(): void;
  openTitleSettings(open: boolean): void;
  setReducedMotion(v: boolean): void;
  setReducedFlash(v: boolean): void;
  setQuality(q: QualitySetting): void;
  /** M3: sound on/off (Settings switch; the M key goes through the loop directly). */
  setSound(on: boolean): void;
  /** Volume slider: `commit` false on `input` (live), true on `change` (persist + preview). */
  setVolume(kind: VolumeKind, v: number, commit: boolean): void;
  /** Keyboard step on a volume slider: a pitched tick. */
  volumeTick(kind: VolumeKind, v: number): void;
  setVibration(on: boolean): void;
  /** The view didn't come back: rebuild it and keep the same run, paused (or the screen as it was). */
  redraw(): void;
  retryRenderer(): void;
  attachStage(el: HTMLElement): void;
  /** Keys held right now (run-over lockout ignores them). */
  heldKeys(): ReadonlySet<string>;
  touchBrake(pointerId: number, down: boolean): void;
  touchPress(button: 'dash' | 'ember'): void;
  stagePointer(pointerId: number, down: boolean, mode: InputMode): void;
  markTouch(): void;
}
