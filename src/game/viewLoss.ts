import { t } from '../copy';
import type { AppStore } from '../ui/store';
import { VIEW_LOSS } from '../config/ui/hud';

/** The 3D view's GPU context was lost: the "lost → restored / Redraw offer" state, its two timers and announcements. */
export class ViewLoss {
  private losses = 0;
  private lostTimer: ReturnType<typeof setTimeout> | undefined;
  private restoredTimer: ReturnType<typeof setTimeout> | undefined;

  constructor(private readonly store: AppStore) {}

  /** Called after the run has auto-paused. */
  lost(): void {
    const [, set] = this.store;
    clearTimeout(this.restoredTimer);
    clearTimeout(this.lostTimer);
    // A second loss in one cycle goes straight to the Redraw offer: no loop of retries.
    if (++this.losses > 1) {
      set('viewLost', 'final');
      return;
    }
    set('viewLost', 'lost');
    set('announcement', (a) => ({ id: a.id + 1, text: t('view.lost.sr') }));
    clearTimeout(this.lostTimer);
    this.lostTimer = setTimeout(() => {
      if (this.store[0].viewLost === 'lost') set('viewLost', 'final');
    }, VIEW_LOSS.LOST_FINAL_MS);
  }

  restored(): void {
    const [, set] = this.store;
    clearTimeout(this.lostTimer);
    if (this.store[0].viewLost === 'final') return;
    set('viewLost', 'restored');
    set('announcement', (a) => ({ id: a.id + 1, text: t('view.restored.sr') }));
    clearTimeout(this.restoredTimer);
    this.restoredTimer = setTimeout(() => {
      if (this.store[0].viewLost === 'restored') set('viewLost', null);
    }, VIEW_LOSS.RESTORED_SHOW_MS);
  }

  /** The player pressed Redraw: the offer's timers no longer matter, and the next loss starts a new cycle. */
  acceptRedraw(): void {
    clearTimeout(this.lostTimer);
    clearTimeout(this.restoredTimer);
    this.losses = 0;
  }

  dispose(): void {
    clearTimeout(this.lostTimer);
    clearTimeout(this.restoredTimer);
  }
}
