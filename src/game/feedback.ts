import { UI, type ObjectiveId } from '../config';
import { COPY, fmt, formatInt, pickVariantIndex, plural, t, type VariantKey } from '../copy';
import type { GameEvent, RunStats } from '../sim/types';
import type { IconName } from '../iconPaths';
import type { ToastItem, ToastKind } from '../ui/store';

/** Announcer priority (higher jumps the queue, never cuts the message in progress). */
const PRIORITY = {
  runOver: 10,
  tooHot: 9,
  refugeFailed: 8,
  refugeBanked: 7,
  fireStopped: 7,
  sparksJumped: 6,
  sound: 6,
  objective: 6,
  sheltered: 5,
  followerScattered: 4,
  emberOut: 3,
  emberFading: 3,
  lowStamina: 3,
  emberPicked: 2,
  emberDropped: 2,
  followerJoined: 1,
  hint: 0,
} as const;
type AnnounceType = keyof typeof PRIORITY;

interface Pending {
  type: AnnounceType;
  text: string;
  count: number;
  seq: number;
}

interface LiveToast extends ToastItem {
  bornMs: number;
  expiresMs: number;
  count: number;
}

export interface FeedbackSink {
  toasts(list: ToastItem[]): void;
  announce(text: string): void;
}

const objName = (id: ObjectiveId): string => t(`obj.${id}`);

/**
 * Turns sim events into visual toasts (max 2, merged within 1.5 s) and a
 * polite announcer queue (≥ 1.5 s apart, priority ordered, same-type merge).
 * Time is injected so the logic is testable.
 */
export class Feedback {
  private toastList: LiveToast[] = [];
  private queue: Pending[] = [];
  private lastAnnounceMs = -Infinity;
  private seq = 0;
  private toastId = 0;
  private readonly lastVariant = new Map<string, number>();
  private lowStaminaAnnounced = false;

  constructor(
    private readonly sink: FeedbackSink,
    private readonly rand: () => number = Math.random,
  ) {}

  /** Reset per-run state (toasts, queue, first-per-run flags). */
  reset(): void {
    this.toastList = [];
    this.queue = [];
    this.lowStaminaAnnounced = false;
    this.sink.toasts([]);
  }

  private variant(key: VariantKey, vars?: Record<string, string | number>): string {
    const list = COPY[key];
    const i = pickVariantIndex(list.length, this.lastVariant.get(key) ?? -1, this.rand);
    this.lastVariant.set(key, i);
    return fmt(list[i] ?? list[0] ?? '', vars);
  }

  private toast(type: string, kind: ToastKind, icon: IconName, text: string, nowMs: number, merged?: (n: number) => string): void {
    const newest = this.toastList[this.toastList.length - 1];
    if (merged && newest && newest.type === type && nowMs - newest.bornMs <= UI.MERGE_WINDOW_MS) {
      newest.count++;
      newest.text = merged(newest.count);
      newest.bornMs = nowMs;
      newest.expiresMs = nowMs + UI.TOAST_MS;
      this.publish();
      return;
    }
    const life = kind === 'objective' ? UI.OBJECTIVE_TOAST_MS : UI.TOAST_MS;
    this.toastList.push({ id: ++this.toastId, type, kind, icon, text, bornMs: nowMs, expiresMs: nowMs + life, count: 1 });
    while (this.toastList.length > UI.MAX_TOASTS) this.toastList.shift();
    this.publish();
  }

  private publish(): void {
    this.sink.toasts(this.toastList.map(({ id, type, kind, icon, text }) => ({ id, type, kind, icon, text })));
  }

  /** Queue an announcement. Same-type pending messages merge via `merged`. */
  announce(type: AnnounceType, text: string, merged?: (n: number) => string): void {
    const pending = this.queue.find((p) => p.type === type);
    if (pending && merged) {
      pending.count++;
      pending.text = merged(pending.count);
      return;
    }
    if (pending && type === 'hint') {
      pending.text = text;
      return;
    }
    this.queue.push({ type, text, count: 1, seq: ++this.seq });
  }

  handle(e: GameEvent, nowMs: number): void {
    switch (e.type) {
      case 'followerJoined': {
        const many = (n: number) => fmt(COPY['toast.followersJoined'], { n });
        this.toast(e.type, 'positive', 'rabbit', this.variant('toast.followerJoined'), nowMs, many);
        this.announce('followerJoined', COPY['toast.followerJoined'][0], many);
        break;
      }
      case 'lineFull':
        this.toast(e.type, 'info', 'rabbit', t('toast.lineFull'), nowMs);
        break;
      case 'followerScattered': {
        const many = (n: number) => fmt(COPY['toast.scatteredMany'], { n });
        this.toast(e.type, 'caution', 'arrowAway', this.variant('toast.scattered'), nowMs, many);
        this.announce('followerScattered', COPY['toast.scattered'][0], many);
        break;
      }
      case 'idleFled':
      case 'spotFire':
      case 'runOver':
        break;
      case 'sheltered': {
        const text = plural('toast.sheltered', e.n);
        this.toast(e.type, 'positive', 'droplet', text, nowMs, () => text);
        const latest = this.queue.find((p) => p.type === 'sheltered');
        if (latest) latest.text = text;
        else this.announce('sheltered', text);
        break;
      }
      case 'refugeBanked':
        // D6: the "saved" message waits for the escape downstream (rabbitsEscaping), the visible payoff.
        break;
      case 'rabbitsEscaping': {
        let text: string;
        if (e.protected) text = plural('toast.bankedProtected', e.n);
        else if (e.n === 1) text = this.variant('toast.banked_one');
        else text = this.variant('toast.banked', { n: e.n });
        const sr = e.protected ? text : e.n === 1 ? COPY['toast.banked_one'][0] : fmt(COPY['toast.banked'][0], { n: e.n });
        this.toast('refugeBanked', 'positive', 'checkCircle', text, nowMs);
        this.announce('refugeBanked', sr);
        break;
      }
      case 'refugeFailed':
        this.toast(e.type, 'caution', 'arrowAway', this.variant('toast.failed'), nowMs);
        this.announce('refugeFailed', COPY['toast.failed'][0]);
        break;
      case 'emberPicked':
        this.toast(e.type, 'info', 'ember', this.variant('toast.emberPicked'), nowMs);
        this.announce('emberPicked', t('toast.emberPicked.sr'));
        break;
      case 'emberDropped':
        this.toast(e.type, 'info', 'flame', this.variant('toast.emberDropped'), nowMs);
        this.announce('emberDropped', COPY['toast.emberDropped'][0]);
        break;
      case 'emberFading':
        this.announce('emberFading', t('toast.emberFading'));
        break;
      case 'emberOut': {
        const text = e.reason === 'water' ? t('toast.emberOutWater') : t('toast.emberOutExpired');
        this.toast(e.type, 'caution', e.reason === 'water' ? 'droplet' : 'ember', text, nowMs);
        this.announce('emberOut', text);
        break;
      }
      case 'noEmber':
        this.toast(e.type, 'info', 'ember', t('toast.noEmber'), nowMs);
        break;
      case 'nothingToBurn':
        this.toast(e.type, 'info', 'ember', t('toast.nothingToBurn'), nowMs);
        break;
      case 'soaked':
        this.toast(e.type, 'info', 'droplet', this.variant('toast.soaked'), nowMs);
        break;
      case 'closeCall':
        this.toast(e.type, 'positive', 'star', this.variant('toast.closeCall'), nowMs);
        break;
      case 'heatWarning':
        this.toast(e.type, 'caution', 'flameAlert', this.variant('toast.tooHot'), nowMs);
        this.announce('tooHot', COPY['toast.tooHot'][0]);
        break;
      case 'lowStamina':
        if (!this.lowStaminaAnnounced) {
          this.lowStaminaAnnounced = true;
          this.announce('lowStamina', t('toast.lowStamina'));
        }
        break;
      case 'objectiveComplete': {
        const text = t('toast.objective', { name: objName(e.id) });
        this.toast(e.type, 'objective', 'star', text, nowMs);
        this.announce('objective', text);
        break;
      }
    }
  }

  /** §4.1b / D7a: the first time the fire dies at the player's firebreak in a run. */
  fireStopped(saved: boolean, nowMs: number): void {
    this.toast('fireStopped', 'positive', 'checkCircle', t(saved ? 'toast.fireStoppedSaved' : 'toast.fireStopped'), nowMs);
    this.announce('fireStopped', t(saved ? 'toast.fireStoppedSaved.sr' : 'toast.fireStopped.sr'));
  }

  /** D7b: the first spark that jumps a gap in a run. */
  sparksJumped(nowMs: number): void {
    this.toast('sparksJumped', 'caution', 'flameAlert', t('toast.sparksJumped'), nowMs);
    this.announce('sparksJumped', t('toast.sparksJumped.sr'));
  }

  /** M key: replaces any sound toast still showing so fast presses don't stack. */
  sound(state: 'on' | 'off' | 'unavailable', nowMs: number): void {
    const before = this.toastList.length;
    this.toastList = this.toastList.filter((x) => x.type !== 'sound');
    if (this.toastList.length !== before) this.publish();
    this.queue = this.queue.filter((p) => p.type !== 'sound');
    const text = state === 'on' ? t('toast.soundOn') : state === 'off' ? t('toast.soundOff') : t('toast.soundUnavailable');
    const sr = state === 'on' ? t('toast.soundOn.sr') : state === 'off' ? t('toast.soundOff.sr') : text;
    this.toast('sound', 'info', state === 'on' ? 'sound' : 'soundOff', text, nowMs);
    this.announce('sound', sr);
  }

  /** The once-per-run results announcement. */
  announceRunOver(stats: RunStats, newBest: boolean): void {
    const key = newBest ? 'announce.runOverBest' : 'announce.runOver';
    this.queue = this.queue.filter((p) => p.type !== 'hint');
    this.announce('runOver', t(key, { score: formatInt(stats.score), n: stats.distance, saved: stats.saved }));
  }

  /** A one-off notice (e.g. the 2D fallback) as an info toast plus its screen-reader text. */
  notice(text: string, srText: string, nowMs: number): void {
    this.toast('notice', 'info', 'alert', text, nowMs);
    this.announce('hint', srText);
  }

  hint(text: string): void {
    this.announce('hint', text);
  }

  /** Expire toasts and release at most one announcement per gap. */
  update(nowMs: number): void {
    const before = this.toastList.length;
    this.toastList = this.toastList.filter((x) => x.expiresMs > nowMs);
    if (this.toastList.length !== before) this.publish();

    if (this.queue.length === 0 || nowMs - this.lastAnnounceMs < UI.ANNOUNCE_GAP_MS) return;
    let best = 0;
    for (let i = 1; i < this.queue.length; i++) {
      const a = this.queue[i];
      const b = this.queue[best];
      if (a && b && (PRIORITY[a.type] > PRIORITY[b.type] || (PRIORITY[a.type] === PRIORITY[b.type] && a.seq < b.seq))) best = i;
    }
    const [next] = this.queue.splice(best, 1);
    if (!next) return;
    this.lastAnnounceMs = nowMs;
    this.sink.announce(next.text);
  }
}
