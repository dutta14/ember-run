import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { GameRenderer, RendererDebugInfo } from '../../render/types';
import type { FrameClock } from '../frameClock';
import { installFrameBudget } from './budgetProbe';

const LOW: RendererDebugInfo = { kind: '3d', tier: 'low', zoom: 1, inset: -1, particles: 40, drawCalls: 30, triangles: 30_000, lights: 2 };

const view = (info: RendererDebugInfo, fence = true): GameRenderer =>
  ({ debugInfo: info, ...(fence ? { syncGpu: () => undefined } : {}) }) as unknown as GameRenderer;

function setup(renderer: GameRenderer | null) {
  const clock: Pick<FrameClock, 'probe'> = { probe: null };
  const host = { renderer };
  const timer = installFrameBudget(clock, host);
  const probe = clock.probe;
  if (!probe) throw new Error('installFrameBudget installs the clock probe');
  /** One drawn frame as the loop reports it: a sim step, the draw, then the frame. */
  const frame = (ms: number, sim = 1, render = 2): void => {
    probe.step(sim);
    timer.sample(render, 'play');
    probe.frame(ms, true);
  };
  return { host, timer, frame };
}

const text = (): string => document.querySelector('.app-budget')?.textContent ?? '';
const row = (name: string): string => text().split('\n').find((l) => l.startsWith(`${name} `)) ?? '';

describe('installFrameBudget', () => {
  beforeEach(() => {
    document.body.innerHTML = '<div class="app"></div>';
  });
  afterEach(() => {
    document.body.innerHTML = '';
  });

  it('shows a single sample as both p50 and p95, and keeps refreshing one element', () => {
    const { frame } = setup(view(LOW));
    frame(16);
    expect(row('frame')).toMatch(/^frame +16\.0 +16\.0 +16\.7 +ok$/);
    for (let i = 0; i < 40; i++) frame(16);
    expect(document.querySelectorAll('.app-budget')).toHaveLength(1);
  });

  it('mounts once the app element exists, after frames that found none', () => {
    document.body.innerHTML = '';
    const { frame } = setup(view(LOW));
    frame(300);
    expect(document.querySelector('.app-budget')).toBeNull();
    document.body.innerHTML = '<div class="app"></div>';
    frame(300);
    expect(row('frame')).toMatch(/^frame +300\.0/);
  });

  it('compares the counts with the targets of the tier drawn now, after a mid-session switch', () => {
    const { host, frame } = setup(view(LOW));
    frame(300);
    expect(row('draws')).toMatch(/ 47 +ok$/);
    host.renderer = view({ ...LOW, tier: 'high' });
    frame(300);
    expect(text()).toMatch(/^budget high /);
    expect(row('draws')).toMatch(/ 84 +ok$/);
  });

  it('shows n/a for every count, without a crash, while no renderer is up', () => {
    const { host, frame } = setup(view(LOW));
    frame(300);
    host.renderer = null;
    frame(300);
    expect(text()).toMatch(/^budget - /);
    expect(row('draws')).toMatch(/n\/a +-$/);
    expect(row('lights')).toMatch(/n\/a +-$/);
  });

  it('leaves the frames of a GPU-fenced timeRender window, and the one after it, out of every timing', async () => {
    const { timer, frame } = setup(view(LOW));
    for (let i = 0; i < 10; i++) frame(16);
    const window = timer.start({ seconds: 1, warmupFrames: 0 });
    for (let i = 0; i < 10; i++) frame(90, 9, 40);
    timer.finish();
    frame(120, 9, 40);
    frame(300);
    expect(row('frame')).toMatch(/^frame +16\.0 +300\.0/);
    expect(row('sim')).toMatch(/^sim +1\.0 +1\.0/);
    expect(row('render')).toMatch(/^render +2\.0 +2\.0/);
    expect(await window).toMatchObject({ frames: 10, maxMs: 40 });
  });

  it('keeps sampling frames in a timeRender window on a view that cannot fence', () => {
    const { timer, frame } = setup(view({ kind: '3d', zoom: 1, inset: -1, particles: 5 }, false));
    void timer.start({ seconds: 1, warmupFrames: 0 });
    frame(300);
    timer.finish();
    expect(text()).toMatch(/^budget 3d /);
    expect(row('frame')).toMatch(/^frame +300\.0 +300\.0/);
  });
});
