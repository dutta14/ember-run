import { batch, createMemo, createSignal, type Accessor } from 'solid-js';
import { createStore, produce } from 'solid-js/store';
import {
  ANIMALS,
  allTunables,
  saved as markSavedInApi,
  setValue as setLiveInApi,
  states as statesOf,
  tunables,
  type Animal,
  type LightId,
  type SaveConflict,
  type SavePreview,
  type SaveRequest,
  type StateId,
  type StateInfo,
  type Tier,
  type Tunable,
} from '../../src/studio-api/index';
import { t, type CopyKey } from './copy';
import { emptyHistory, push, redo as redoStep, undo as undoStep, type History, type Step, type StepKind, type ValueChange } from './history';
import { Unreachable, type SaveClient } from './saveClient';

/**
 * The studio's state (design-spec §4–§6): what is picked, playback, every value's live and saved copy, undo history,
 * the save flow, toasts and announcements. Components read it; only the actions here change it.
 */

export type Workspace = 'characters' | 'cameras' | 'captures' | 'assets' | 'fireGround';
export const WORKSPACES: readonly Workspace[] = ['characters', 'cameras', 'captures', 'assets', 'fireGround'];

export type Speed = 1 | 0.5 | 0.25 | 0.1;
export const SPEEDS: readonly Speed[] = [1, 0.5, 0.25, 0.1];

type Arrange = 'part' | 'config';

/** One-shots hold their last frame this long (wall time) before a looped replay (`--st-oneshot-hold`). */
const ONESHOT_HOLD_S = 0.5;
/** A value differs from saved by more than this (design-spec §6.1). */
const CHANGED_EPS = 1e-9;
const TOAST_MAX = 3;
const SAVED_LABEL_MS = 4000;

interface ViewState {
  workspace: Workspace;
  animal: Animal | null;
  state: StateId;
  light: LightId;
  tier: Tier;
  compare: boolean;
  speed: Speed;
  loop: boolean;
  playing: boolean;
  time: number;
  /** Wall seconds left on a one-shot's end hold. */
  hold: number;
  query: string;
  changedOnly: boolean;
  arrange: Arrange;
  singleKeys: boolean;
  leftOpen: boolean;
  rightOpen: boolean;
  leftW: number;
  rightW: number;
  /** Open sections, `${animal}:${section}`. */
  open: Record<string, boolean>;
  loading: boolean;
  viewError: boolean;
  reducedPause: boolean;
  /** The game's own reduced-motion setting on the stage (a bank shake becomes its still pause, M9.99). */
  gameReduced: boolean;
}

export const PANEL = { left: { min: 200, max: 320, def: 240 }, right: { min: 320, max: 480, def: 380 } } as const;

type SaveState = 'idle' | 'saving' | 'saved' | 'failed';

export type ConflictChoice = 'mine' | 'file';

export type DialogState =
  | { kind: 'preview'; preview: SavePreview; changes: SaveRequest['changes']; busy: boolean }
  | { kind: 'conflict'; conflicts: SaveConflict[]; others: number; choices: Record<string, ConflictChoice> }
  | { kind: 'unreachable'; n: number; busy: boolean }
  | { kind: 'unknown'; refused: SavePreview['refused'] }
  | { kind: 'discard'; n: number }
  | { kind: 'keys' };

interface Toast {
  id: number;
  text: string;
  tone: 'info' | 'success' | 'danger';
  action?: { label: string; run: () => void };
}

interface Announcement {
  id: number;
  text: string;
}

interface Deps {
  client: SaveClient;
  storage?: Pick<Storage, 'getItem' | 'setItem'> | null;
  now?: () => number;
  reducedMotion?: () => boolean;
}

const STORAGE_KEY = 'ember-run-studio:view';

/** View settings kept between visits (AC 9: a first visit picks nothing). */
type Remembered = Pick<ViewState, 'animal' | 'state' | 'light' | 'tier' | 'compare' | 'speed' | 'loop' | 'arrange' | 'singleKeys' | 'leftW' | 'rightW'>;

function defaults(): ViewState {
  return {
    workspace: 'characters',
    animal: null,
    state: 'run',
    light: 'calm',
    tier: 'high',
    compare: false,
    speed: 1,
    loop: true,
    playing: true,
    time: 0,
    hold: 0,
    query: '',
    changedOnly: false,
    arrange: 'part',
    singleKeys: true,
    leftOpen: true,
    rightOpen: true,
    leftW: PANEL.left.def,
    rightW: PANEL.right.def,
    open: {},
    loading: false,
    viewError: false,
    reducedPause: false,
    gameReduced: false,
  };
}

/** The same moment under the other owl. */
const PAIRED: Partial<Record<StateId, StateId>> = { swoop: 'pickedUp', pickedUp: 'swoop' };

function remembered(storage: Deps['storage']): Partial<Remembered> {
  try {
    const raw = storage?.getItem(STORAGE_KEY);
    if (!raw) return {};
    const o = JSON.parse(raw) as Partial<Remembered>;
    const out: Partial<Remembered> = {};
    if (o.animal && ANIMALS.includes(o.animal)) out.animal = o.animal;
    if (out.animal) {
      const list = statesOf(out.animal).filter((s) => s.available);
      out.state = list.some((s) => s.id === o.state) ? o.state : list[0]?.id;
    }
    if (o.light === 'calm' || o.light === 'fire' || o.light === 'rain' || o.light === 'night') out.light = o.light;
    if (o.tier === 'high' || o.tier === 'medium' || o.tier === 'low') out.tier = o.tier;
    if (typeof o.compare === 'boolean') out.compare = o.compare;
    if (o.speed !== undefined && SPEEDS.includes(o.speed)) out.speed = o.speed;
    if (typeof o.loop === 'boolean') out.loop = o.loop;
    if (o.arrange === 'part' || o.arrange === 'config') out.arrange = o.arrange;
    if (typeof o.singleKeys === 'boolean') out.singleKeys = o.singleKeys;
    if (typeof o.leftW === 'number') out.leftW = clamp(o.leftW, PANEL.left.min, PANEL.left.max);
    if (typeof o.rightW === 'number') out.rightW = clamp(o.rightW, PANEL.right.min, PANEL.right.max);
    return out;
  } catch {
    return {};
  }
}

const clamp = (v: number, lo: number, hi: number): number => Math.max(lo, Math.min(hi, v));

export const animalName = (a: Animal): string => t(`studio.animal.${a}` as CopyKey);
export const stateName = (s: StateId): string => t(`studio.state.${s}` as CopyKey);

export function createStudio(deps: Deps) {
  const now = deps.now ?? (() => Date.now());
  const meta = new Map<string, Tunable>(allTunables().map((tu) => [tu.key, tu]));
  const byAnimal = Object.fromEntries(ANIMALS.map((a) => [a, tunables(a)])) as Record<Animal, Tunable[]>;

  const [view, setView] = createStore<ViewState>({ ...defaults(), ...remembered(deps.storage) });
  const [values, setValues] = createStore<{ live: Record<string, number>; saved: Record<string, number> }>({
    live: Object.fromEntries([...meta.values()].map((tu) => [tu.key, tu.value])),
    saved: Object.fromEntries([...meta.values()].map((tu) => [tu.key, tu.savedValue])),
  });
  const [history, setHistory] = createSignal<History>(emptyHistory());
  const [rawSaveState, setSaveState] = createSignal<SaveState>('idle');
  const [dialog, setDialog] = createSignal<DialogState | null>(null);
  const [summaryOpen, setSummaryOpen] = createSignal(false);
  const [toasts, setToasts] = createStore<Toast[]>([]);
  const [polite, setPolite] = createSignal<Announcement>({ id: 0, text: '' });
  const [assertive, setAssertive] = createSignal<Announcement>({ id: 0, text: '' });
  /** A request to scroll to and focus a row's control (summary Show). */
  const [focusRow, setFocusRow] = createSignal<{ key: string; n: number } | null>(null);
  /** Keys whose field holds text that doesn't parse (save waits for them). */
  const [invalid, setInvalid] = createStore<Record<string, boolean>>({});
  /** Bumped by Reset view (toolbar, 0 key, double-click); the viewport puts the camera back. */
  const [viewResets, setViewResets] = createSignal(0);
  const resetView = (): void => {
    setViewResets((n) => n + 1);
  };
  let seq = 0;
  let savedTimer: ReturnType<typeof setTimeout> | undefined;

  function persist(): void {
    const r: Remembered = {
      animal: view.animal,
      state: view.state,
      light: view.light,
      tier: view.tier,
      compare: view.compare,
      speed: view.speed,
      loop: view.loop,
      arrange: view.arrange,
      singleKeys: view.singleKeys,
      leftW: view.leftW,
      rightW: view.rightW,
    };
    try {
      deps.storage?.setItem(STORAGE_KEY, JSON.stringify(r));
    } catch {
      // Private mode or a full store: the view just isn't remembered.
    }
  }

  function setViewKept<K extends keyof Remembered>(k: K, v: Remembered[K]): void {
    (setView as (k: K, v: Remembered[K]) => void)(k, v);
    persist();
  }

  // ---------- Announcements and toasts ----------

  function announce(text: string, urgent = false): void {
    (urgent ? setAssertive : setPolite)({ id: ++seq, text });
  }

  function toast(text: string, tone: Toast['tone'] = 'info', action?: Toast['action']): void {
    setToasts(
      produce((list) => {
        list.push({ id: ++seq, text, tone, action });
        while (list.length > TOAST_MAX) list.shift();
      }),
    );
  }

  function dismissToast(id: number): void {
    setToasts((list) => list.filter((x) => x.id !== id));
  }

  // ---------- Values ----------

  const isChanged = (key: string): boolean => Math.abs((values.live[key] ?? 0) - (values.saved[key] ?? 0)) > CHANGED_EPS;
  const changedKeys: Accessor<string[]> = createMemo(() => [...meta.keys()].filter((k) => isChanged(k)));
  const changedCount = (a?: Animal): number => (a ? changedKeys().filter((k) => meta.get(k)?.animals.includes(a)).length : changedKeys().length);

  function writeLive(key: string, v: number): void {
    setValues('live', key, v);
    void setLiveInApi(key, v);
  }

  // "Save failed" lasts until the next save or until nothing is left unsaved (pm-spec 61).
  const saveState = (): SaveState => (rawSaveState() === 'failed' && changedKeys().length === 0 ? 'idle' : rawSaveState());
  const blocked = (): boolean => saveState() === 'saving';

  /** A live change with no undo step (a slider being dragged). */
  function preview(key: string, v: number): void {
    if (blocked() || !meta.get(key)?.tunable) return;
    writeLive(key, v);
  }

  function record(kind: StepKind, changes: ValueChange[], merge?: string): void {
    const real = changes.filter((c) => Math.abs(c.before - c.after) > CHANGED_EPS);
    if (!real.length) return;
    setHistory((h) => push(h, { kind, changes: real, merge, animal: view.animal ?? undefined, at: now() }));
  }

  /** One committed edit: `before` is the value when the gesture started (a drag's press, a field's focus). */
  function commit(key: string, before: number, after: number, merge?: string): void {
    if (blocked() || !meta.get(key)?.tunable) return;
    writeLive(key, after);
    record('edit', [{ key, before, after }], merge);
  }

  function reset(key: string): void {
    if (blocked() || !isChanged(key)) return;
    const before = values.live[key] ?? 0;
    const after = values.saved[key] ?? 0;
    writeLive(key, after);
    record('reset', [{ key, before, after }]);
  }

  function discardAll(): void {
    if (blocked()) return;
    const changes = changedKeys().map((key) => ({ key, before: values.live[key] ?? 0, after: values.saved[key] ?? 0 }));
    if (!changes.length) return;
    batch(() => changes.forEach((c) => writeLive(c.key, c.after)));
    record('discard', changes);
    const n = changes.length;
    toast(t('studio.toast.discarded', { n }), 'info', { label: t('studio.toast.undo'), run: () => undo() });
    announce(t('studio.live.discarded', { n }));
  }

  // ---------- Undo and redo ----------

  function stepLabel(step: Step, dir: 'undo' | 'redo'): string {
    const n = step.changes.length;
    if (step.kind === 'discard') return t(dir === 'undo' ? 'studio.undo.label.discard' : 'studio.redo.label.discard', { n });
    if (step.kind === 'conflict' && dir === 'undo') return t('studio.undo.label.conflict');
    const first = step.changes[0];
    const m = first ? meta.get(first.key) : undefined;
    const label = m?.label ?? '';
    if (step.kind === 'reset') return t(dir === 'undo' ? 'studio.undo.label.reset' : 'studio.redo.label.reset', { label });
    if (m && m.animals.length > 1 && dir === 'undo') return t('studio.undo.label.shared', { label });
    const animal = animalName(stepAnimal(step));
    return t(dir === 'undo' ? 'studio.undo.label' : 'studio.redo.label', { animal, label });
  }

  function stepAnimal(step: Step): Animal {
    const recorded = ANIMALS.find((a) => a === step.animal);
    if (recorded) return recorded;
    const first = step.changes[0];
    return (first && meta.get(first.key)?.animals[0]) || 'fox';
  }

  const undoLabel = (): string | null => {
    const s = history().past[history().past.length - 1];
    return s ? stepLabel(s, 'undo') : null;
  };
  const redoLabel = (): string | null => {
    const s = history().future[history().future.length - 1];
    return s ? stepLabel(s, 'redo') : null;
  };

  function applyStep(step: Step, dir: 'undo' | 'redo'): void {
    batch(() => step.changes.forEach((c) => writeLive(c.key, dir === 'undo' ? c.before : c.after)));
    const n = step.changes.length;
    let text: string;
    if (step.kind === 'discard' && dir === 'undo') text = t('studio.toast.undone.discard', { n });
    else {
      const first = step.changes[0];
      const label = (first && meta.get(first.key)?.label) ?? '';
      const animal = animalName(stepAnimal(step));
      text = t(dir === 'undo' ? 'studio.toast.undone' : 'studio.toast.redone', { label, animal });
    }
    const a = stepAnimal(step);
    const first = step.changes[0];
    const elsewhere = n === 1 && first && view.animal !== null && !meta.get(first.key)?.animals.includes(view.animal);
    toast(text, 'info', elsewhere && first ? { label: t('studio.toast.show'), run: () => show(first.key, a) } : undefined);
    announce(text);
  }

  function undo(): void {
    if (blocked()) return;
    const r = undoStep(history());
    if (!r) return;
    setHistory(r.history);
    applyStep(r.step, 'undo');
  }

  function redo(): void {
    if (blocked()) return;
    const r = redoStep(history());
    if (!r) return;
    setHistory(r.history);
    applyStep(r.step, 'redo');
  }

  // ---------- Selection and playback ----------

  const stateList = (): StateInfo[] => (view.animal ? statesOf(view.animal).filter((s) => s.available) : []);
  const stateInfo = (): StateInfo | undefined => {
    // Durations follow live timing values.
    void changedKeys();
    return stateList().find((s) => s.id === view.state);
  };
  const duration = (): number => stateInfo()?.duration ?? 1;

  function pauseForReducedMotion(): void {
    if (deps.reducedMotion?.()) {
      setView({ playing: false, reducedPause: true });
      announce(t('studio.live.reducedMotion'));
    }
  }

  function pickAnimal(a: Animal): void {
    if (view.animal === a) return;
    const list = statesOf(a).filter((s) => s.available);
    const keep = list.some((s) => s.id === view.state);
    // Swoop and Picked up are one moment seen from each owl: switching owls keeps it (S1.1 decision 15).
    const paired = PAIRED[view.state];
    const st = keep ? view.state : paired && list.some((s) => s.id === paired) ? paired : (list[0]?.id ?? 'run');
    batch(() => {
      setView({ animal: a, state: st, time: 0, hold: 0 });
      persist();
    });
    announce(t('studio.live.animalState', { animal: animalName(a), state: stateName(st) }));
    pauseForReducedMotion();
  }

  function pickState(s: StateId): void {
    if (!view.animal || view.state === s) return;
    if (!stateList().some((x) => x.id === s)) return;
    setView({ state: s, time: 0, hold: 0 });
    persist();
    announce(stateName(s));
    pauseForReducedMotion();
  }

  function setPlaying(p: boolean): void {
    if (p && view.time >= duration() - 1e-6) setView({ time: 0, hold: 0 });
    setView({ playing: p, reducedPause: p ? false : view.reducedPause });
  }

  /** Moves time on by `dt` wall seconds (the viewport calls this each frame). */
  function tick(dt: number): void {
    if (!view.playing || !view.animal) return;
    if (view.hold > 0) {
      const hold = view.hold - dt;
      setView(hold <= 0 ? { hold: 0, time: 0 } : { hold });
      return;
    }
    const d = duration();
    let time = view.time + dt * view.speed;
    if (time >= d) {
      if (!view.loop) {
        setView({ time: d, playing: false });
        return;
      }
      if (stateInfo()?.loop ?? true) time %= d;
      else {
        setView({ time: d, hold: ONESHOT_HOLD_S });
        return;
      }
    }
    setView('time', time);
  }

  /** Scrub or step: pauses, then moves time (clamped). */
  function seek(time: number): void {
    setView({ playing: false, hold: 0, time: clamp(time, 0, duration()) });
  }

  /** One frame (1/60 s) back or forward: clamps at 0; at the end clamps, or wraps to 0 with loop on. */
  function step(dir: -1 | 1): void {
    const d = duration();
    let time = view.time + dir / 60;
    if (time > d + 1e-9) time = view.loop ? 0 : d;
    seek(time);
  }

  function setSpeed(s: Speed): void {
    setViewKept('speed', s);
  }

  function shiftSpeed(dir: -1 | 1): void {
    const i = SPEEDS.indexOf(view.speed);
    // `[` slower (further along the list), `]` faster.
    const next = SPEEDS[clamp(i - dir, 0, SPEEDS.length - 1)];
    if (next !== undefined) setSpeed(next);
  }

  function toggleGameReduced(): void {
    setView({ gameReduced: !view.gameReduced });
    announce(t(view.gameReduced ? 'studio.live.gameReducedOn' : 'studio.live.gameReducedOff'));
  }

  function toggleCompare(): void {
    setViewKept('compare', !view.compare);
    announce(t(view.compare ? 'studio.live.compareOn' : 'studio.live.compareOff'));
  }

  /** Summary "Show": picks the animal, opens the section and asks the row to take focus. */
  function show(key: string, animal?: Animal): void {
    const m = meta.get(key);
    if (!m) return;
    const a = animal && m.animals.includes(animal) ? animal : view.animal && m.animals.includes(view.animal) ? view.animal : m.animals[0];
    if (!a) return;
    batch(() => {
      setView({ workspace: 'characters', rightOpen: true, query: '', changedOnly: false });
      pickAnimal(a);
      setView('open', `${a}:${view.arrange === 'part' ? m.section : configGroup(key)}`, true);
    });
    setSummaryOpen(false);
    setFocusRow({ key, n: ++seq });
  }

  // ---------- Save ----------

  const request = (): SaveRequest => ({ changes: changedKeys().map((key) => ({ key, from: values.saved[key] ?? 0, to: values.live[key] ?? 0 })) });

  function failed(n: number): void {
    setSaveState('failed');
    setDialog({ kind: 'unreachable', n, busy: false });
    announce(t('studio.unreachable.title'), true);
  }

  function routeProblems(p: SavePreview, n: number): boolean {
    if (p.conflicts.length) {
      setDialog({ kind: 'conflict', conflicts: p.conflicts, others: Math.max(0, n - p.conflicts.length), choices: {} });
      announce(t('studio.conflict.title'), true);
      return true;
    }
    if (p.refused.length) {
      setDialog({ kind: 'unknown', refused: p.refused });
      announce(t('studio.unknown.title'), true);
      return true;
    }
    return false;
  }

  /** Save… or ⌘S: checks the changes with the server and opens the preview (or a failure view). */
  async function openSave(): Promise<void> {
    if (blocked()) return;
    const bad = Object.keys(invalid).find((k) => invalid[k]);
    if (bad) {
      announce(t('studio.input.error.save'), true);
      show(bad);
      return;
    }
    const req = request();
    if (!req.changes.length) {
      toast(t('studio.save.nothing'));
      announce(t('studio.live.nothingToSave'));
      return;
    }
    setSummaryOpen(false);
    try {
      const p = await deps.client.preview(req);
      if (routeProblems(p, req.changes.length)) return;
      setDialog({ kind: 'preview', preview: p, changes: req.changes, busy: false });
    } catch (e) {
      if (e instanceof Unreachable || e instanceof TypeError) failed(req.changes.length);
      else throw e;
    }
  }

  async function confirmSave(): Promise<void> {
    const d = dialog();
    if (!d || d.kind !== 'preview' || d.busy) return;
    const req: SaveRequest = { changes: d.changes };
    setDialog({ ...d, busy: true });
    setSaveState('saving');
    announce(t('studio.live.saving'));
    try {
      const r = await deps.client.save(req);
      if (!r.written) {
        setSaveState('failed');
        if (!routeProblems(r, req.changes.length)) failed(req.changes.length);
        return;
      }
      const written = Object.fromEntries(req.changes.map((c) => [c.key, c.to]));
      batch(() => {
        for (const [k, v] of Object.entries(written)) setValues('saved', k, v);
      });
      await markSavedInApi(written);
      const n = req.changes.length;
      setDialog(null);
      setSaveState('saved');
      clearTimeout(savedTimer);
      savedTimer = setTimeout(() => setSaveState((s) => (s === 'saved' ? 'idle' : s)), SAVED_LABEL_MS);
      toast(t('studio.save.success', { n }), 'success');
      announce(t('studio.live.saved', { n }));
    } catch (e) {
      if (e instanceof Unreachable || e instanceof TypeError) failed(req.changes.length);
      else throw e;
    }
  }

  async function retrySave(): Promise<void> {
    const d = dialog();
    if (d?.kind === 'unreachable') setDialog({ ...d, busy: true });
    setSaveState('idle');
    await openSave();
  }

  function chooseConflict(key: string, choice: ConflictChoice): void {
    const d = dialog();
    if (d?.kind !== 'conflict') return;
    setDialog({ ...d, choices: { ...d.choices, [key]: choice } });
  }

  function chooseAllConflicts(choice: ConflictChoice): void {
    const d = dialog();
    if (d?.kind !== 'conflict') return;
    setDialog({ ...d, choices: Object.fromEntries(d.conflicts.map((c) => [c.key, c.found === null ? 'mine' : choice])) });
  }

  /** Back to preview: every conflict now starts from the file's value; "Use the file's" also takes it as live. */
  async function resolveConflicts(): Promise<void> {
    const d = dialog();
    if (d?.kind !== 'conflict') return;
    if (d.conflicts.some((c) => !d.choices[c.key])) return;
    const onDisk: Record<string, number> = {};
    const taken: ValueChange[] = [];
    for (const c of d.conflicts) {
      if (c.found === null) continue;
      onDisk[c.key] = c.found;
      if (d.choices[c.key] === 'file') taken.push({ key: c.key, before: values.live[c.key] ?? 0, after: c.found });
    }
    batch(() => {
      for (const [k, v] of Object.entries(onDisk)) setValues('saved', k, v);
      taken.forEach((c) => writeLive(c.key, c.after));
    });
    record('conflict', taken);
    await markSavedInApi(onDisk);
    setDialog(null);
    await openSave();
  }

  /** "Save without these": puts the refused values back to saved (one undo step), then previews the rest. */
  async function dropRefused(): Promise<void> {
    const d = dialog();
    if (d?.kind !== 'unknown') return;
    const changes = d.refused
      .filter((r) => meta.has(r.key))
      .map((r) => ({ key: r.key, before: values.live[r.key] ?? 0, after: values.saved[r.key] ?? 0 }));
    batch(() => changes.forEach((c) => writeLive(c.key, c.after)));
    record('discard', changes);
    setDialog(null);
    await openSave();
  }

  function closeDialog(): void {
    const d = dialog();
    if (d && ((d.kind === 'preview' && d.busy) || (d.kind === 'unreachable' && d.busy))) return;
    setDialog(null);
  }

  return {
    meta,
    byAnimal,
    view,
    setView,
    setViewKept,
    values,
    history,
    saveState,
    dialog,
    setDialog,
    summaryOpen,
    setSummaryOpen,
    toasts,
    dismissToast,
    toast,
    polite,
    assertive,
    announce,
    focusRow,
    viewResets,
    resetView,
    invalid,
    setInvalid,
    isChanged,
    changedKeys,
    changedCount,
    blocked,
    preview,
    commit,
    reset,
    discardAll,
    undo,
    redo,
    undoLabel,
    redoLabel,
    stateList,
    stateInfo,
    duration,
    pickAnimal,
    pickState,
    setPlaying,
    tick,
    seek,
    step,
    setSpeed,
    shiftSpeed,
    toggleCompare,
    toggleGameReduced,
    show,
    openSave,
    confirmSave,
    retrySave,
    chooseConflict,
    chooseAllConflicts,
    resolveConflicts,
    dropRefused,
    closeDialog,
  };
}

export type Studio = ReturnType<typeof createStudio>;

/** "Arrange by config name" groups a key under everything before its last dot. */
export function configGroup(key: string): string {
  const i = key.lastIndexOf('.');
  return i < 0 ? key : key.slice(0, i);
}
