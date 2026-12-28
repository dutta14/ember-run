import type { RendererDebugInfo } from '../../render/types';
import type { BudgetReading } from './frameBudget';

/**
 * Right edge, vertically centred: clear of the touch buttons, the pause button, the meters and the fire cue on a
 * landscape phone. Inline, so the player's stylesheet doesn't carry it; the rest of the look is `.app-debug`.
 */
const STYLE = 'left:auto;right:max(8px,var(--safe-r));top:50%;bottom:auto;transform:translateY(-50%);padding:4px 6px;font-size:10px;line-height:1.2;opacity:0.85';

const ms = (v: number | null): string => (v === null ? '-' : v.toFixed(1));
const whole = (v: number | null): string => (v === null ? 'n/a' : v >= 10_000 ? `${(v / 1000).toFixed(1)}k` : String(v));

/** Fixed columns: name, value (p50 and p95 for times), target, state. */
export function budgetText(r: BudgetReading, info: Pick<RendererDebugInfo, 'kind' | 'tier'> | null): string {
  const row = (name: string, a: string, b: string, target: string, state: string): string =>
    `${name.padEnd(6)}${a.padStart(6)}${b.padStart(7)}${target.padStart(8)}  ${state}`.trimEnd();
  const mark = (state: string): string => (state === 'over' ? 'OVER' : state === 'ok' ? 'ok' : '');
  const time = (name: string, t: BudgetReading['frame']): string => row(name, ms(t.p50), ms(t.p95), ms(t.target), mark(t.state));
  const count = (name: string, c: BudgetReading['lights']): string => row(name, '', whole(c.value), c.target === null ? '-' : whole(c.target), mark(c.state));
  return [
    `budget ${info?.tier ?? info?.kind ?? '-'} (provisional,`,
    'M12 replaces)',
    row('ms', 'p50', 'p95', 'target', ''),
    time('frame', r.frame),
    time('sim', r.sim),
    time('render', r.render),
    count('draws', r.drawCalls),
    count('tris', r.triangles),
    count('parts', r.particles),
    count('lights', r.lights),
  ].join('\n');
}

/** The overlay's own element: the store's debug text is rebuilt from the main chunk. */
export class BudgetView {
  private el: HTMLPreElement | null = null;

  show(text: string): void {
    this.el ??= mount();
    if (this.el) this.el.textContent = text;
  }
}

function mount(): HTMLPreElement | null {
  const app = document.querySelector('.app');
  if (!app) return null;
  const el = document.createElement('pre');
  el.className = 'app-debug app-budget';
  el.setAttribute('aria-hidden', 'true');
  el.style.cssText = STYLE;
  app.append(el);
  return el;
}
