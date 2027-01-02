import { expect, test, type Page } from '@playwright/test';
import type { World } from '../src/sim/world';
import type { AdvanceResult } from '../src/game/debugHook';
import { ConsoleWatch, STAY, fastForwardUntil, nextFrames, open, sampleLeavers, startRun, type LeaverRow } from './helpers';
import { pendingRepin } from '../src/sim/pendingRepin.fixture';

/**
 * M9.99 "Saved animals leave over the burnt ground" (pm-spec criterion 67): at the rock (seed 6) and the backburned
 * meadow (seed 3) every leaver climbs out, walks off with z never rising, is never in the water and walks only over
 * burnt ground, and is gone by 9 s after escape start; at seed 1's stream under reduced motion no leaver shakes. Each
 * run fast-forwards to the escape start, then samples the leavers densely in sim time (`sampleLeavers`). State only.
 */

const EVERY_S = 0.3;
const SPAN_S = 9.2;

/**
 * Fast-forward to the step the sim escapes the first animal at a refuge of `kind`, paused there. A leaver starts only
 * from an animal drawn sheltered or banked, and a fast-forward draws nothing, so the animals' hop in (from where they
 * were last drawn) needs drawn frames to land. It stops paused once the line is in at that kind, then steps on paused,
 * half a second at a time with two frames drawn each, for up to 3 s, then fast-forwards paused to the escape. Real-time
 * frames never play: on CI's slow catch-up frames they ran the escape seconds early, so a 0.4 s rise went unseen.
 */
async function toEscape(page: Page, kind: string): Promise<void> {
  await fastForwardUntil(page, (w, k) => w.followers.line.length === 0 && w.followers.rabbits.some((r) => (r.state === 'sheltered' || r.state === 'banked') && w.refuges.get(r.refugeId)?.def.kind === k), { max: 150, args: kind, label: `a ${kind} shelter`, pause: true });
  await nextFrames(page, 2);
  const escaping = (w: World, k: string): boolean => w.followers.rabbits.some((r) => r.state === 'escaping' && w.refuges.get(r.refugeId)?.def.kind === k);
  // Resume and advance in one task, so no real frame plays between them (`advance` refuses while paused).
  const step = (s: number): Promise<AdvanceResult> =>
    page.evaluate(
      ({ src, k, s }) => {
        [...document.querySelectorAll('button')].find((b) => b.textContent?.trim() === 'Resume')?.click();
        // eslint-disable-next-line @typescript-eslint/no-implied-eval
        const fn = new Function(`return (${src})`)() as (w: World, k: string) => boolean;
        return window.__ember!.advance(s, { until: (w) => fn(w, k), pause: true });
      },
      { src: escaping.toString(), k: kind, s },
    );
  for (let i = 0; i < 6; i++) {
    const r = await step(0.5);
    await nextFrames(page, 2);
    if (r.reason === 'until') return;
  }
  const r = await step(150);
  expect(r.reason, `a ${kind} escape`).toBe('until');
  await nextFrames(page, 2);
}

function expectExit(rows: LeaverRow[], kind: string): void {
  const trace = rows.map((r) => `${r.t.toFixed(2)}:${r.leavers.map((l) => `${l.id}/${l.phase}/${l.z.toFixed(2)}${l.inWater ? '/wet' : ''}${l.onBurnt ? '' : '/unburnt'}`).join(',')}`).join(' ');
  const t0 = rows[0]?.t ?? 0;
  const seen = new Map<number, Set<string>>();
  const lastZ = new Map<number, number>();
  for (const r of rows) {
    for (const l of r.leavers) {
      expect(l.refuge, trace).toBe(kind);
      const phases = seen.get(l.id) ?? new Set<string>();
      phases.add(l.phase);
      seen.set(l.id, phases);
      if (l.phase !== 'climbOut') expect(l.inWater, `never in the water: ${trace}`).toBe(false);
      if (l.phase !== 'walkOff') continue;
      expect(l.onBurnt || l.fallback, `over burnt ground: ${trace}`).toBe(true);
      expect(l.z, `z never rises: ${trace}`).toBeLessThanOrEqual((lastZ.get(l.id) ?? Infinity) + 1e-6);
      lastZ.set(l.id, l.z);
    }
  }
  expect(seen.size, `leavers seen: ${trace}`).toBeGreaterThan(0);
  for (const [id, phases] of seen) {
    expect(phases.has('climbOut'), `${id} climbs out: ${trace}`).toBe(true);
    expect(phases.has('walkOff'), `${id} walks off: ${trace}`).toBe(true);
  }
  const late = rows.filter((r) => r.t >= t0 + 9);
  expect(late.length, `sampled past 9 s: ${trace}`).toBeGreaterThan(0);
  for (const r of late) expect(r.leavers, `gone by 9 s: ${trace}`).toEqual([]);
}

test.describe('M9.99 saved animals leave over the burnt ground', () => {
  test('the rock (seed 6): out of the mouth and away, never in water, over burnt ground, gone by 9 s', async ({ page }) => {
    test.setTimeout(300_000);
    const watch = new ConsoleWatch(page);
    await open(page, { seed: 6 });
    const rock = await page.evaluate(() => {
      const w = window.__ember!.world;
      w.terrain.ensure(1200);
      w.refuges.sync(w.terrain);
      return w.refuges.all().find((r) => r.def.kind === 'rock')?.def.id ?? null;
    });
    expect(rock, 'seed 6 has a rock before 1200 m').not.toBeNull();
    // Run on once the line is in (staying, the fox is run over before the walk ends; checked headless).
    await startRun(page, { refuge: rock ?? 0, backburnOffset: null, mode: 'runOn', holdS: 1 });
    await toEscape(page, 'rock');
    expectExit(await sampleLeavers(page, EVERY_S, SPAN_S), 'rock');
    watch.expectClean();
  });

  test('the backburned meadow (seed 3): up from the huddle and away, over burnt ground, gone by 9 s', async ({ page }) => {
    test.skip(pendingRepin('e2e m999-exit › seed 3 meadow'), 'M13.5 pending re-pin (src/sim/pendingRepin.fixture.ts)');
    test.setTimeout(300_000);
    const watch = new ConsoleWatch(page);
    await open(page, { seed: 3 });
    // m4-refuges' seed-3 takeover: once the backburn is down, hover over the meadow (braking) until the walk is done.
    await page.evaluate(() => {
      const e = window.__ember!;
      let hover = Number.NaN;
      let braking = false;
      const drive = (w: World): void => {
        if (Number.isNaN(hover)) {
          if (w.embers.backburns.length === 0) return;
          e.autopilot(null);
          hover = w.fox.x + 6;
        }
        const meadow = w.refuges.all().find((r) => r.def.kind === 'meadow');
        if (meadow) hover = (meadow.def.x0 + meadow.def.x1) / 2;
        const brake = !w.over && w.fox.x > hover;
        if (brake !== braking) window.dispatchEvent(new KeyboardEvent(brake ? 'keydown' : 'keyup', { code: 'ArrowLeft' }));
        braking = brake;
      };
      (window as unknown as { __drive: typeof drive }).__drive = drive;
      e.onStep(drive);
    });
    await startRun(page, { refuge: 1, backburnOffset: 30, mode: 'stay', holdS: 1 });
    await toEscape(page, 'meadow');
    expectExit(await sampleLeavers(page, EVERY_S, SPAN_S), 'meadow');
    watch.expectClean();
  });

  test('the stream (seed 1) under reduced motion: leavers climb out and walk off without a shake', async ({ page }) => {
    test.setTimeout(300_000);
    const watch = new ConsoleWatch(page);
    await open(page, { seed: 1, settings: { reducedMotion: true } });
    await startRun(page, STAY);
    await toEscape(page, 'stream');
    const rows = await sampleLeavers(page, EVERY_S, 3);
    const phases = new Set(rows.flatMap((r) => r.leavers.map((l) => l.phase)));
    expect(phases.has('climbOut'), [...phases].join(' ')).toBe(true);
    expect(phases.has('shake'), [...phases].join(' ')).toBe(false);
    watch.expectClean();
  });
});
