import { expect, test, type Page } from '@playwright/test';
import type { ContentDrawn, ThreeDiagnostics } from '../src/render/diagnostics';
import { ConsoleWatch, open, RUN_ON, startRun } from './helpers';

/**
 * M9.985 criterion 64: in the running game, the rabbit, deer and owlet draw as skinned models on every tier (decision 27:
 * Low too), a riding owlet sits on the fox's back (`socket_back`, P15), and nothing logs an error. The owlet is put on
 * the fox's back as the sim's pickup would (`carried`), since a seeded run meets one only minutes in.
 */
const TIERS = ['high', 'medium', 'low'] as const;
/** The seat's distance ahead of the fox's root at the game's actor scale, plus one step of interpolation, rounded up. */
const SEAT_X = 0.6;

const drawn = (page: Page): Promise<Record<string, ContentDrawn> | null> =>
  page.evaluate(() => (window.__ember!.diagnostics({ content: true }) as ThreeDiagnostics | null)?.content?.drawn ?? null);

for (const tier of TIERS) {
  test(`(64) on ${tier}, the followers draw as skinned models and a riding owlet sits on the fox's back`, async ({ page }) => {
    test.setTimeout(120_000);
    const watch = new ConsoleWatch(page);
    await open(page, { settings: { quality: tier } });
    await startRun(page, RUN_ON);
    await page.waitForFunction(() => (window.__ember!.diagnostics({ content: true }) as ThreeDiagnostics | null)?.content?.drawn?.rabbit?.copies?.length, null, {
      timeout: 90_000,
      polling: 50,
    });
    const d = (await drawn(page))!;
    for (const id of ['rabbit', 'deer', 'owlet']) expect(d[id], id).toMatchObject({ form: 'model', tier });
    expect(d.rabbit?.copies?.length, 'skinned rabbit copies drawn').toBeGreaterThan(0);

    const seats = await page.evaluate(async () => {
      const e = window.__ember!;
      const w = e.world;
      // At a refuge the sim drops a carried animal in to shelter, so the owlet goes up clear of them all, with room ahead
      // for CI's slow frames (30 drawn frames can play a few seconds of the run); a frame after a drop isn't read.
      const clear = (w: typeof e.world): boolean => w.refuges.all().every((r) => w.fox.x < r.def.x0 - 30 || w.fox.x > r.def.x1 + 2);
      if (!clear(w)) e.advance(30, { until: clear, settle: true });
      const y = w.terrain.heightAt(w.fox.x);
      const id = w.followers.nextId++;
      w.followers.rabbits.push({ id, kind: 'owlet', x: w.fox.x, y, prevX: w.fox.x, prevY: y, vx: 0, state: 'carried', delaySteps: 0, refugeId: -1, scareT: 0, lineFullNotified: false, stateT: w.time });
      w.followers.carried.push(id);
      const out: { fox: number; owlet: number[] }[] = [];
      for (let i = 0; i < 30; i++) {
        await new Promise((r) => requestAnimationFrame(r));
        const c = (e.diagnostics({ content: true }) as ThreeDiagnostics | null)?.content?.drawn?.owlet?.copies ?? [];
        if (!w.followers.carried.includes(id)) break;
        out.push({ fox: w.fox.x, owlet: c.map((s) => s.x) });
      }
      return out;
    });
    const seen = seats.filter((s) => s.owlet.length === 1);
    expect(seen.length, 'the riding owlet draws as one skinned copy').toBeGreaterThan(20);
    for (const s of seen) expect(Math.abs((s.owlet[0] ?? Infinity) - s.fox), `owlet ${s.owlet[0]} on the fox at ${s.fox}`).toBeLessThan(SEAT_X);
    watch.expectClean();
  });
}
