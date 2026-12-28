import type { FrameClock } from '../frameClock';
import type { RendererHost } from '../rendererHost';
import { RenderTimer } from '../renderTiming';
import { budgetText, BudgetView } from './budgetView';
import { FrameBudget } from './frameBudget';

/** Overlay refresh, like the debug text (4 Hz). */
const REFRESH_MS = 250;

/**
 * The lazy entry of the debug timing chunk (`?debug=1` only): the render timer behind `timeRender`, and the frame
 * budget overlay fed by it and by the clock's probe.
 */
export function installFrameBudget(clock: Pick<FrameClock, 'probe'>, host: Pick<RendererHost, 'renderer'>): RenderTimer {
  const budget = new FrameBudget();
  const view = new BudgetView();
  const timer = new RenderTimer((ms) => budget.render(ms));
  let sinceMs = REFRESH_MS;
  clock.probe = {
    step: (ms) => budget.step(ms),
    frame: (ms, drawn) => {
      // A `timeRender` window's GPU fence stalls this frame and the next: like a fast-forward, they aren't samples.
      budget.frame(ms, drawn && !(timer.gpuSync && host.renderer?.syncGpu));
      sinceMs += ms;
      if (!drawn || sinceMs < REFRESH_MS) return;
      sinceMs = 0;
      const info = host.renderer?.debugInfo ?? null;
      view.show(budgetText(budget.read(info), info));
    },
  };
  // The clock restarts its timing only on resume, so a paused tab's first frame back carries the whole hidden time.
  document.addEventListener('visibilitychange', () => budget.skipFrame());
  return timer;
}
