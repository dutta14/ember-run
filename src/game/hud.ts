import { batch } from 'solid-js';
import { UI } from '../config/ui/hud';
import type { GameEvent, RunStats, Snapshot } from '../sim/types';
import type { AppState, AppStore, HudState } from '../ui/store';
import type { FireWatch } from './feel';
import { hintContextOf, nearestCaller, type Hints } from './hints';
import type { InputController } from './input';
import { completedObjectives, type Progress } from './progress';
import type { RunState } from './run';

/** The progress half of the controller's first store write: bests, objectives, first launch. */
export function progressProjection(progress: Progress, objectivesNow: AppState['objectives']): Partial<AppState> {
  const objectives = { ...objectivesNow };
  for (const id of completedObjectives(progress)) objectives[id] = true;
  return {
    bestScore: progress.bestScore,
    bestDistance: progress.bestDistance,
    objectives,
    firstLaunch: progress.bestScore === 0 && progress.bestDistance === 0,
  };
}

interface HudDeps {
  store: AppStore;
  run: RunState;
  hints: Hints;
  input: InputController;
  progress: Progress;
  fireWatch: FireWatch;
}

/**
 * Projects the run onto the HUD store: the fast fields every frame, the 20 Hz snapshot fields,
 * hint polling, score pops and the stamina pulse, and the run-over result.
 */
export class HudProjector {
  private hud: HudState;
  private scorePopId = 0;
  private lastStoreMs = 0;

  constructor(private readonly d: HudDeps) {
    this.hud = { ...d.store[0].hud };
  }

  /** A run is starting: fresh fast fields, no pulse or pop. */
  reset(): void {
    this.hud = { ...this.d.store[0].hud, ...this.readHud(), staminaPulse: 0, scorePop: null };
    this.d.store[1]('hud', this.hud);
  }

  /** Pausing: the throttled fields can lag the sim by up to 50 ms; freeze them on the paused state. */
  freeze(): void {
    this.d.store[1]('hud', this.readHud());
    this.pushSnapshot();
  }

  onEvent(e: GameEvent): void {
    const set = this.d.store[1];
    switch (e.type) {
      case 'lowStamina':
        this.hud.staminaPulse++;
        set('hud', 'staminaPulse', this.hud.staminaPulse);
        break;
      case 'refugeBanked':
        set('hud', 'scorePop', { id: ++this.scorePopId, points: e.points });
        break;
      case 'closeCall':
        set('hud', 'scorePop', { id: ++this.scorePopId, points: e.points });
        break;
      default:
        break;
    }
  }

  /** Once per frame while playing or paused; the snapshot and hints only while live, at 20 Hz. */
  update(nowMs: number, live: boolean): void {
    const [, set] = this.d.store;
    set('hud', this.readHud());
    if (!live || nowMs - this.lastStoreMs < 1000 / UI.STORE_HZ) return;
    this.lastStoreMs = nowMs;
    const w = this.d.run.world;
    const s = this.pushSnapshot();
    if (w.over) return;
    const hint = this.d.hints.update(hintContextOf(w, s, this.d.input.mode, this.d.run), nowMs);
    const cur = this.d.store[0].hint;
    if ((hint?.id ?? null) !== (cur?.id ?? null)) set('hint', hint);
  }

  runOver(stats: RunStats, newBest: boolean): void {
    const { store, progress } = this.d;
    const [, set] = store;
    const objectives = { ...store[0].objectives };
    for (const id of stats.objectivesCompleted) objectives[id] = true;
    batch(() => {
      set('hint', null);
      set({
        runOver: { stats, newBest },
        bestScore: progress.bestScore,
        bestDistance: progress.bestDistance,
        objectives,
        firstLaunch: false,
      });
    });
  }

  private readHud(): Partial<HudState> {
    const f = this.d.run.world.fox;
    const c = this.d.run.world.embers.carried;
    return {
      heat: f.heat,
      stamina: f.stamina,
      emberLife: c ? c.life : 0,
      carrying: c !== null,
      soaked: f.soakT > 0,
      soakT: f.soakT,
    };
  }

  /** Push the throttled (20 Hz) HUD fields from a fresh snapshot. */
  private pushSnapshot(): Snapshot {
    const w = this.d.run.world;
    const fw = this.d.fireWatch;
    const s = w.snapshot();
    this.d.store[1]('hud', {
      distance: s.distance,
      score: s.score,
      smoky: s.smoky,
      following: s.following,
      followingBy: s.animals.line,
      carriedBy: s.animals.carried,
      callerBehind: nearestCaller(s.animals),
      saved: s.saved,
      wind: s.wind,
      windTrend: s.windTrend,
      // While the wild front is held at a gap, measure to it: the backburn flames beyond are the fox's own fire.
      fireGap: fw.held ? w.fox.x - fw.heldX : s.fireGap,
      fireHeld: fw.held,
      nextRefuge: s.nearestRefugeAhead?.dist ?? null,
      nextRefugeKind: s.nearestRefugeAhead?.kind ?? null,
    });
    return s;
  }
}
