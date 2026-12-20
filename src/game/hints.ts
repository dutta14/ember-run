import { UI } from '../config';
import { t, type TextKey } from '../copy';
import type { InputMode } from './input';

/** Per-frame facts the hint system reacts to (computed by the loop from the world). */
export interface HintContext {
  runTime: number;
  mode: InputMode;
  jumped: boolean;
  dashed: boolean;
  following: number;
  /** Distance to the nearest idle rabbit ahead (m), or null. */
  idleRabbitAhead: number | null;
  driftAhead: number | null;
  emberInReach: boolean;
  carrying: boolean;
  refugeAhead: number | null;
  sheltering: boolean;
  followerInDanger: boolean;
  /** A refuge has banked this run (D7c: then say the fire keeps going). */
  bankedThisRun: boolean;
}

interface HintDef {
  id: string;
  key: TextKey | ((m: InputMode) => TextKey);
  when: (c: HintContext) => boolean;
  done?: (c: HintContext) => boolean;
}

const byMode =
  (kbd: TextKey, touch: TextKey) =>
  (m: InputMode): TextKey =>
    m === 'touch' ? touch : kbd;

/** In priority order: earlier entries win when several are eligible. */
export const HINTS: readonly HintDef[] = [
  { id: 'followersDanger', key: 'hint.followersDanger', when: (c) => c.followerInDanger && c.following > 0 },
  { id: 'jump', key: byMode('hint.jump.kbd', 'hint.jump.touch'), when: (c) => c.runTime >= 0.6, done: (c) => c.jumped },
  {
    id: 'dash',
    key: byMode('hint.dash.kbd', 'hint.dash.touch'),
    when: (c) => c.runTime >= UI.DASH_HINT_DELAY_S + 0.6,
    done: (c) => c.dashed,
  },
  {
    id: 'recruit',
    key: 'hint.recruit',
    when: (c) => c.idleRabbitAhead !== null && c.idleRabbitAhead <= 15,
    done: (c) => c.following > 0,
  },
  {
    id: 'shelter',
    key: 'hint.shelter',
    when: (c) => c.following > 0 && c.refugeAhead !== null && c.refugeAhead <= 22,
    done: (c) => c.sheltering,
  },
  { id: 'waitPass', key: 'hint.waitPass', when: (c) => c.sheltering },
  {
    id: 'emberNearWater',
    key: 'hint.emberNearWater',
    when: (c) => c.carrying && c.refugeAhead !== null && c.refugeAhead < 12,
    done: (c) => !c.carrying,
  },
  {
    id: 'backburn',
    key: byMode('hint.backburn.kbd', 'hint.backburn.touch'),
    when: (c) => c.carrying && c.refugeAhead !== null && c.refugeAhead >= 15 && c.refugeAhead <= 40,
    done: (c) => !c.carrying,
  },
  {
    id: 'grabEmber',
    key: byMode('hint.grabEmber.kbd', 'hint.grabEmber.touch'),
    when: (c) => c.emberInReach && !c.carrying,
    done: (c) => c.carrying,
  },
  { id: 'emberDrift', key: 'hint.emberDrift', when: (c) => c.driftAhead !== null && c.driftAhead <= 30 && !c.carrying },
  { id: 'fireEndless', key: 'hint.fireEndless', when: (c) => c.bankedThisRun && !c.sheltering },
  {
    id: 'refugeAhead',
    key: 'hint.refugeAhead',
    when: (c) => c.refugeAhead !== null && c.refugeAhead <= 45 && c.following === 0,
  },
];

export interface ActiveHint {
  id: string;
  text: string;
}

/**
 * Contextual first-time hints: each shows once per install, one at a time, for
 * 4 s or until its action is done.
 */
export class Hints {
  private current: { def: HintDef; text: string; until: number } | null = null;

  constructor(
    private readonly seen: Set<string>,
    private readonly onShown: (id: string, text: string) => void,
  ) {}

  /** Returns the hint to display (or null). `nowMs` is wall time. */
  update(c: HintContext, nowMs: number): ActiveHint | null {
    if (this.current) {
      const { def } = this.current;
      if (nowMs >= this.current.until || (def.done && def.done(c))) this.current = null;
      else return { id: def.id, text: this.current.text };
    }
    for (const def of HINTS) {
      if (this.seen.has(def.id) || !def.when(c)) continue;
      if (def.done && def.done(c)) continue;
      const key = typeof def.key === 'function' ? def.key(c.mode) : def.key;
      const text = t(key);
      this.seen.add(def.id);
      this.current = { def, text, until: nowMs + UI.HINT_MS };
      this.onShown(def.id, text);
      return { id: def.id, text };
    }
    return null;
  }

  clear(): void {
    this.current = null;
  }
}
