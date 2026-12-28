import { HAPTICS } from '../config/ui/haptics';
import type { FeelCue } from './feel';

/** Platform hooks (injected so the gate is testable). */
export interface HapticsEnv {
  vibrate: ((pattern: number | number[]) => boolean) | null;
  /** Primary pointer is coarse (`(pointer: coarse)`): desktops never vibrate. */
  coarse: boolean;
  visible: () => boolean;
  now: () => number;
}

export function browserHapticsEnv(): HapticsEnv {
  const nav = typeof navigator !== 'undefined' ? navigator : null;
  const vib = nav && typeof nav.vibrate === 'function' ? nav.vibrate.bind(nav) : null;
  const coarse = typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches;
  return {
    vibrate: vib,
    coarse,
    visible: () => typeof document === 'undefined' || document.visibilityState !== 'hidden',
    now: () => performance.now(),
  };
}

/** Pattern priority (higher wins inside the min gap). */
const PRIO = { banked: 5, runOver: 4, land: 3, dash: 2, ember: 1 } as const;

/** Short `navigator.vibrate` patterns on touch devices for a handful of feel cues. */
export class Haptics {
  enabled = true;
  private broken = false;
  private lastAt = -Infinity;
  private lastPrio = 0;

  constructor(private readonly env: HapticsEnv) {}

  /** Device can vibrate at all (drives whether the Settings row renders). */
  get supported(): boolean {
    return this.env.vibrate !== null && this.env.coarse;
  }

  private ok(): boolean {
    return this.enabled && !this.broken && this.supported && this.env.visible();
  }

  /** `active`: Playing (or the run just ended, for the run-over pattern). */
  cue(c: FeelCue, active: boolean): void {
    if (!active) return;
    switch (c.type) {
      case 'land':
        if (c.tier === 'hard' && c.surface !== 'water') this.play(HAPTICS.LAND_HARD, PRIO.land);
        return;
      case 'dash':
        this.play(HAPTICS.DASH, PRIO.dash);
        return;
      case 'emberPicked':
        this.play(HAPTICS.EMBER, PRIO.ember);
        return;
      case 'refugeBanked':
        this.play(HAPTICS.BANKED, PRIO.banked);
        return;
      case 'runOver':
        this.play(HAPTICS.RUN_OVER, PRIO.runOver);
        return;
      default:
        return;
    }
  }

  /** One tap when the player turns Vibration on. */
  sample(): void {
    this.play(HAPTICS.SAMPLE, 0, true);
  }

  /** Cancel any pattern (pause, tab hidden, quit). */
  stop(): void {
    if (!this.env.vibrate || this.broken) return;
    try {
      this.env.vibrate(0);
    } catch {
      this.broken = true;
    }
  }

  private play(pattern: readonly number[], prio: number, force = false): void {
    if (!this.ok()) return;
    const now = this.env.now();
    const inGap = now - this.lastAt < HAPTICS.MIN_GAP_MS;
    // Inside the gap only a higher-priority pattern replaces; banked and run over always do.
    if (inGap && !force && prio <= this.lastPrio && prio < PRIO.runOver) return;
    try {
      const vib = this.env.vibrate;
      if (!vib || vib([...pattern]) === false) this.broken = true;
    } catch {
      this.broken = true;
    }
    this.lastAt = now;
    this.lastPrio = prio;
  }
}
