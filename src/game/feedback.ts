import { OWLET } from '../config/rules/animals';
import { UI } from '../config/ui/hud';
import type { ObjectiveId } from '../config/rules/world';
import { COPY, fmt, formatInt, pickVariantIndex, plural, t, type TextKey, type VariantKey } from '../copy';
import type { GameEvent, RefugeKind, RunStats } from '../sim/types';
import type { IconName } from '../iconPaths';
import { SPECIES, type Species } from '../sim/species';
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
  // M4 T1: owlet calls are a decision (go back?); the swoop is reassurance.
  owletCalling: 5,
  owletRescued: 3,
  carryFull: 1,
  // M4 T3: a wind warning is time-critical; the shift itself is confirmation.
  windWarning: 6,
  windShift: 2,
  // M4 T2: a newly safe meadow is a decision; a full refuge and a close call are information.
  meadow: 5,
  refugeFull: 4,
  refugeCloseCall: 3,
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

interface FeedbackSink {
  toasts(list: ToastItem[]): void;
  announce(text: string): void;
}

const objName = (id: ObjectiveId): string => t(`obj.${id}`);

interface SpeciesFeedback {
  /** Toast type for joins/pickups; same-type toasts merge, so each species gets its own. */
  joinType: string;
  joined: VariantKey;
  /** Spoken join text; null = the first variant. */
  joinedSr: TextKey | null;
  /** Rabbits merge into "{n} rabbits joined you"; other species don't merge. */
  joinedMany: TextKey | null;
  scattered: VariantKey;
  /** Toast when this species is at its own cap; null = no toast (owlets: a soft chirp only, PM edge cases). */
  full: TextKey | null;
  fullSr: TextKey | null;
}

/** M4 A1: per-species feedback copy. */
const SPECIES_FEEDBACK = {
  rabbit: { joinType: 'followerJoined', joined: 'toast.followerJoined', joinedSr: null, joinedMany: 'toast.followersJoined', scattered: 'toast.scattered', full: null, fullSr: null },
  deer: { joinType: 'deerJoined', joined: 'toast.deerJoined', joinedSr: 'toast.deerJoined.sr', joinedMany: null, scattered: 'toast.deerScattered', full: 'toast.deerFull', fullSr: 'toast.deerFull' },
  owlet: { joinType: 'followerCarried', joined: 'toast.owletCarried', joinedSr: 'toast.owletCarried.sr', joinedMany: null, scattered: 'toast.scattered', full: null, fullSr: 'toast.carryFull.sr' },
} as const satisfies Record<Species, SpeciesFeedback>;

interface RefugeFeedback {
  icon: IconName;
  /** Plural toast while animals settle in. */
  sheltered: TextKey;
  /** Toast and spoken text once the sheltered animals escape safe. */
  banked(fb: Feedback, n: number, isProtected: boolean): { text: string; sr: string };
  failed(fb: Feedback): { text: string; sr: string };
  /** Toast when the refuge's capacity splits the line; null = the kind has no cap that matters. */
  full: { text: TextKey; sr: TextKey } | null;
  /** Toast (variants) and spoken text for a close-call bonus; null = the kind has none. */
  closeCall: { text: VariantKey; sr: TextKey } | null;
}

/** M4 A5–A8: per-kind refuge feedback copy (copy.md §4–5). */
const REFUGE_FEEDBACK: Readonly<Record<RefugeKind, RefugeFeedback>> = {
  stream: {
    icon: 'droplet',
    sheltered: 'toast.sheltered',
    banked(fb, n, isProtected) {
      if (isProtected) {
        const text = plural('toast.bankedProtected', n);
        return { text, sr: text };
      }
      const text = n === 1 ? fb.variant('toast.banked_one') : fb.variant('toast.banked', { n });
      return { text, sr: n === 1 ? COPY['toast.banked_one'][0] : fmt(COPY['toast.banked'][0], { n }) };
    },
    failed: (fb) => ({ text: fb.variant('toast.failed'), sr: COPY['toast.failed'][0] }),
    full: null,
    closeCall: null,
  },
  rock: {
    icon: 'rock',
    sheltered: 'toast.shelteredRock',
    banked(fb, n, isProtected) {
      if (isProtected) {
        const text = plural('toast.bankedProtected', n);
        return { text, sr: text };
      }
      const text = n === 1 ? t('toast.bankedRock_one') : fb.variant('toast.bankedRock', { n });
      return { text, sr: n === 1 ? text : fmt(COPY['toast.bankedRock'][0], { n }) };
    },
    failed: () => ({ text: t('toast.failedRock'), sr: t('toast.failedRock.sr') }),
    // M9.98 decision 4: a rock takes the whole line, so it never reports full.
    full: null,
    closeCall: { text: 'toast.closeCallRock', sr: 'toast.closeCallRock.sr' },
  },
  meadow: {
    icon: 'meadow',
    sheltered: 'toast.shelteredMeadow',
    banked(_fb, n) {
      const text = plural('toast.bankedMeadow', n);
      return { text, sr: text };
    },
    failed: () => ({ text: t('toast.failedMeadow'), sr: t('toast.failedMeadow.sr') }),
    full: null,
    closeCall: null,
  },
};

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
  /** M96-14: the last Soaked row's id and when it leaves the screen (expiry or push-out, plus the exit fade). */
  private soakedRow: { id: number; goneMs: number } | null = null;
  private readonly lastVariant = new Map<string, number>();
  private lowStaminaAnnounced = false;

  constructor(
    private readonly sink: FeedbackSink,
    private readonly rand: () => number = Math.random,
  ) {}

  /** Debug (E2E): what is waiting to be announced, highest priority first, and when the last one went out. */
  announceQueue(): { queued: { type: string; text: string }[]; lastAnnounceMs: number } {
    const queued = [...this.queue].sort((a, b) => PRIORITY[b.type] - PRIORITY[a.type] || a.seq - b.seq).map(({ type, text }) => ({ type, text }));
    return { queued, lastAnnounceMs: this.lastAnnounceMs };
  }

  /** Reset per-run state (toasts, queue, first-per-run flags). */
  reset(): void {
    this.toastList = [];
    this.soakedRow = null;
    this.queue = [];
    this.lowStaminaAnnounced = false;
    this.sink.toasts([]);
  }

  variant(key: VariantKey, vars?: Record<string, string | number>): string {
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

  /** Extend the life of a visible toast of `type` in place (same id, text and position). False when none is showing. */
  private refreshToast(type: string, nowMs: number): boolean {
    const live = this.toastList.find((x) => x.type === type && x.expiresMs > nowMs);
    if (!live) return false;
    live.expiresMs = nowMs + UI.TOAST_MS;
    return true;
  }

  /**
   * M96-14: a new Soaked toast. If the previous Soaked row may still be fading out of the HUD, it reuses that row's
   * id, so the stack revives the leaving row instead of showing a second one.
   */
  private soakToast(nowMs: number): void {
    const prev = this.soakedRow;
    this.toastList = this.toastList.filter((x) => x.type !== 'soaked');
    this.toast('soaked', 'info', 'droplet', t('toast.soaked'), nowMs);
    const row = this.toastList[this.toastList.length - 1];
    if (row && prev && nowMs < prev.goneMs) {
      row.id = prev.id;
      this.publish();
    }
  }

  private trackSoaked(): void {
    const row = this.toastList.find((x) => x.type === 'soaked');
    if (row) this.soakedRow = { id: row.id, goneMs: row.expiresMs + UI.TOAST_EXIT_MS };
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
      case 'followerJoined':
      case 'followerCarried': {
        const sp = SPECIES_FEEDBACK[e.species];
        const manyKey = sp.joinedMany;
        const many = manyKey === null ? undefined : (n: number) => t(manyKey, { n });
        this.toast(sp.joinType, 'positive', SPECIES[e.species].icon, this.variant(sp.joined), nowMs, many);
        this.announce('followerJoined', sp.joinedSr === null ? COPY[sp.joined][0] : t(sp.joinedSr), many);
        break;
      }
      case 'lineFull': {
        const sp = SPECIES_FEEDBACK[e.species];
        if (e.cap === 'line') this.toast(e.type, 'info', SPECIES[e.species].icon, t('toast.lineFull'), nowMs);
        else {
          if (sp.full !== null) this.toast(e.type, 'info', SPECIES[e.species].icon, t(sp.full), nowMs);
          if (sp.fullSr !== null) this.announce('carryFull', t(sp.fullSr));
        }
        break;
      }
      case 'followerScattered': {
        const many = (n: number) => fmt(COPY['toast.scatteredMany'], { n });
        this.toast(e.type, 'caution', 'arrowAway', this.variant(SPECIES_FEEDBACK[e.species].scattered), nowMs, many);
        this.announce('followerScattered', COPY[SPECIES_FEEDBACK[e.species].scattered][0], many);
        break;
      }
      case 'owletCalling':
        if (e.behind <= OWLET.ANNOUNCE_WITHIN) this.announce('owletCalling', t('announce.owletCalling'));
        break;
      case 'owletRescuedByParent':
        this.toast(e.type, 'info', SPECIES[e.species].icon, this.variant('toast.owletSwoop'), nowMs);
        this.announce('owletRescued', t('toast.owletSwoop.sr'));
        break;
      case 'idleFled':
      case 'spotFire':
      case 'runOver':
        break;
      case 'sheltered': {
        const rf = REFUGE_FEEDBACK[e.kind];
        const text = plural(rf.sheltered, e.n);
        this.toast(e.type, 'positive', rf.icon, text, nowMs, () => text);
        const latest = this.queue.find((p) => p.type === 'sheltered');
        if (latest) latest.text = text;
        else this.announce('sheltered', text);
        break;
      }
      case 'refugeBanked':
        // D6, D17: the "saved" message waits for the escape (rabbitsEscaping), the climb out: the visible payoff.
        break;
      case 'rabbitsEscaping': {
        const { text, sr } = REFUGE_FEEDBACK[e.kind].banked(this, e.n, e.protected);
        this.toast('refugeBanked', 'positive', 'checkCircle', text, nowMs);
        this.announce('refugeBanked', sr);
        break;
      }
      case 'refugeFailed': {
        const { text, sr } = REFUGE_FEEDBACK[e.kind].failed(this);
        this.toast(e.type, 'caution', 'arrowAway', text, nowMs);
        this.announce('refugeFailed', sr);
        break;
      }
      case 'refugeFull': {
        const full = REFUGE_FEEDBACK[e.kind].full;
        if (full) {
          this.toast(e.type, 'info', REFUGE_FEEDBACK[e.kind].icon, t(full.text), nowMs);
          this.announce('refugeFull', t(full.sr));
        }
        break;
      }
      case 'refugeCloseCall': {
        const cc = REFUGE_FEEDBACK[e.kind].closeCall;
        if (cc) {
          this.toast(e.type, 'positive', 'star', this.variant(cc.text), nowMs);
          this.announce('refugeCloseCall', t(cc.sr));
        }
        break;
      }
      case 'meadowQualified':
        this.announce('meadow', t('announce.meadow'));
        break;
      case 'refugeEntered':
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
        // M96-14: one Soaked row at most; a re-soak while it shows only extends its life.
        // Refresh in place only while it's the newest row (always shown, even under a hint); otherwise bring it to the front.
        if (this.toastList[this.toastList.length - 1]?.type !== 'soaked' || !this.refreshToast(e.type, nowMs)) this.soakToast(nowMs);
        this.trackSoaked();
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
      // M4 A10: no wind toasts (A12); `windSettled` is not announced (PM §4: noise).
      case 'windWarning':
        this.announce('windWarning', t(`announce.windWarn.${e.kind}`));
        break;
      case 'windShift':
        this.announce('windShift', t(`announce.windShift.${e.kind}`));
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

  /** A one-off notice (e.g. `notice.lowest`) as an info toast plus its screen-reader text. */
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
