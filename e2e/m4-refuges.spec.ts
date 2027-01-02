import { expect, test } from '@playwright/test';
import { ConsoleWatch, fastForwardUntil, nextFrames, open, startRun, until } from './helpers';
import { t } from '../src/copy';
import { pendingRepin } from '../src/sim/pendingRepin.fixture';

/**
 * M4 A5–A9: rock shelters and burnt meadows, end to end.
 * Seeds: on seed 6 the third refuge (id 2, x0 ≈ 730, crack mouth ≈ 738–742 since M9.98) is a rock that the autopilot
 * reaches with 6 animals in line; since M9.98 a rock has no capacity, so all of them shelter (decision 4). On seed 3 a backburn 30 m before stream 1 qualifies a
 * meadow at ≈ 423–439 m; braking on it commits the line and it banks (checked headless after M4.9).
 */
test.describe('M4 refuges', () => {
  test('a rock shelter takes the whole line, shows its pill and banks', async ({ page }) => {
    const watch = new ConsoleWatch(page);
    await open(page, { seed: 6 });
    const rockId = await page.evaluate(() => {
      const w = window.__ember!.world;
      w.terrain.ensure(1200);
      w.refuges.sync(w.terrain);
      return w.refuges.all().find((r) => r.def.kind === 'rock')?.def.id ?? null;
    });
    expect(rockId, 'seed 6 has a rock before 1200 m').not.toBeNull();
    await startRun(page, { refuge: rockId ?? -1, backburnOffset: 12, mode: 'stay', holdS: 1 });

    // The HUD pill names the nearest refuge ahead; the HUD updates on the step the fast-forward stops on. Paused
    // there: playing on, one CI frame (up to ~3 s of sim) could carry the fox past the rock before the pill is read.
    await fastForwardUntil(page, (w) => w.snapshot().nearestRefugeAhead?.kind === 'rock', { max: 120, pause: true, label: 'the rock to be the next refuge' });
    await expect(page.locator('.hud-refuge[data-kind="rock"]')).toContainText('Rocks');
    // M9.98 criterion 51: the pill counts to the crack mouth's near edge, and its visible and .sr texts agree.
    const toMouth = await page.evaluate(() => {
      const w = window.__ember!.world;
      const d = w.refuges.all().find((r) => r.def.kind === 'rock')?.def;
      return d && d.kind === 'rock' ? Math.round(d.shelter.x0 - w.fox.x) : null;
    });
    expect(toMouth, 'the rock has a crack mouth ahead').toBeGreaterThan(0);
    await expect(page.locator('.hud-refuge[data-kind="rock"] > span[aria-hidden="true"]')).toHaveText(t('hud.nextRefuge.rock', { n: toMouth ?? 0 }));
    await expect(page.locator('.hud-refuge[data-kind="rock"] > .sr-only')).toHaveText(t('hud.nextRefuge.rock.sr', { n: toMouth ?? 0 }));
    // The longest line on the way in (it is still growing when the pill first names the rock), checked every step.
    await page.evaluate((id) => {
      const rec = { line: 0 };
      (window as unknown as { __rockLine: typeof rec }).__rockLine = rec;
      window.__ember!.onStep((w) => {
        if (w.refuges.get(id)?.state === 'idle') rec.line = Math.max(rec.line, w.followers.line.length);
      });
    }, rockId ?? -1);
    await page.keyboard.press('Escape');
    await expect(page.getByRole('button', { name: 'Resume', exact: true })).toBeHidden();

    await fastForwardUntil(
      page,
      (w) => {
        const r = w.refuges.all().find((x) => x.def.kind === 'rock');
        return !!r && (r.state === 'banked' || r.state === 'failed');
      },
      { max: 120, label: 'the rock to resolve' },
    );
    expect(await page.evaluate(() => window.__ember!.cues.refugeEntered ?? 0), 'animals entered the rock').toBeGreaterThan(0);
    // Draw the resolved rock (3D), for the console check.
    await nextFrames(page, 2);
    const r = await page.evaluate(() => {
      const x = window.__ember!.world.refuges.all().find((y) => y.def.kind === 'rock');
      return x ? { state: x.state, count: x.count } : null;
    });
    expect(r?.state).toBe('banked');
    const line = await page.evaluate(() => {
      window.__ember!.onStep(null);
      return (window as unknown as { __rockLine: { line: number } }).__rockLine.line;
    });
    expect(line, 'the line is longer than 4 when the rock is next').toBeGreaterThan(4);
    expect(r?.count ?? 0, 'more than 4 sheltered: a rock has no capacity (M9.98 decision 4)').toBeGreaterThan(4);
    watch.expectClean();
  });

  test('a backburn leaves burnt ground that is labelled, sheltered on and banked as saved by the backburn', async ({ page }) => {
    test.skip(pendingRepin('e2e m4-refuges › seed 3 meadow'), 'M13.5 pending re-pin (src/sim/pendingRepin.fixture.ts)');
    const watch = new ConsoleWatch(page);
    await open(page, { seed: 3 });

    // The "Burnt ground" label fades in when the meadow qualifies and out 8 s later on the renderer clock, which
    // under ?catchup=1 jumps by the whole frame (up to 4 s on CI): it can be up for a single drawn frame, so a
    // live toBeVisible() lands outside that window. Record each show/hide as the renderer writes it instead.
    await page.evaluate(() => {
      const shown: { t: number; visible: boolean; opacity: number; text: string }[] = [];
      (window as unknown as { __meadowLabel: typeof shown }).__meadowLabel = shown;
      let last = false;
      new MutationObserver((muts) => {
        for (const m of muts) {
          const el = m.target as HTMLElement;
          if (el.dataset?.key !== 'world.meadow') continue;
          const visible = el.checkVisibility();
          if (visible === last) continue;
          last = visible;
          shown.push({ t: window.__ember?.world.time ?? -1, visible, opacity: Number(el.style.opacity || '1'), text: el.textContent ?? '' });
        }
      }).observe(document, { subtree: true, attributes: true, attributeFilter: ['style'] });
    });

    // Once the ember is down, take over: hold just ahead of the backburn, then brake back onto the meadow.
    // All in one per-step tap (onStep), so the takeover happens on the step the backburn lands: after M4.9 the fox
    // runs 8.5 m/s, and a Node-side poll a frame late (up to 4 s on CI) leaves it 30+ m past, where no meadow
    // qualifies. Seed 3, checked headless: backburn ≈ 38.3 s at x ≈ 425, meadow 423–439 qualifies ≈ 46.5 s,
    // shelters ≈ 47.3 s and banks ≈ 48.5 s. Sheltering lasts ≈ 1.2 s (under one drawn frame on CI), so it and
    // the outcome are recorded per step and asserted from that record. Installed on the title (Play keeps it), so it
    // runs from the first step and the takeover is the same sim step every run.
    await page.evaluate(() => {
      const e = window.__ember!;
      const rec = { takenAt: -1, hover: 0, braking: false, qualifiedAt: -1, shelteredAt: -1, sheltering: 0, outcome: null as { state: string; protected: boolean } | null };
      (window as unknown as { __meadow: typeof rec }).__meadow = rec;
      const key = (type: 'keydown' | 'keyup'): void => void window.dispatchEvent(new KeyboardEvent(type, { code: 'ArrowLeft' }));
      const labelSeen = (): boolean => (window as unknown as { __meadowLabel: { visible: boolean }[] }).__meadowLabel.some((r) => r.visible);
      e.onStep((w) => {
        // Stay over the meadow until the label has been drawn (or its 8 s are up): the label is first drawn at the
        // end of the frame it qualified in (up to 4 s of sim later on CI), and released at the bank (~2 s after
        // qualifying) the fox can be 17+ m on by then, with the label off screen. Checked headless: hovering until
        // 12 s after qualifying keeps the fox ≥ 8.9 m ahead of the fire and the meadow still banks.
        if (w.over || (rec.outcome && (labelSeen() || w.time >= rec.qualifiedAt + 8))) {
          if (rec.braking) key('keyup');
          rec.braking = false;
          e.onStep(null);
          return;
        }
        if (rec.takenAt < 0) {
          if (w.embers.backburns.length === 0) return;
          e.autopilot(null);
          rec.takenAt = w.time;
          rec.hover = w.fox.x + 6;
        }
        const meadow = w.refuges.all().find((r) => r.def.kind === 'meadow');
        if (meadow) {
          rec.hover = (meadow.def.x0 + meadow.def.x1) / 2;
          if (rec.qualifiedAt < 0) rec.qualifiedAt = w.time;
          if (meadow.state === 'sheltering' && rec.shelteredAt < 0) {
            rec.shelteredAt = w.time;
            rec.sheltering = meadow.count;
          }
          if (meadow.state === 'sheltering') rec.sheltering = Math.max(rec.sheltering, meadow.count);
          if (!rec.outcome && (meadow.state === 'banked' || meadow.state === 'failed')) rec.outcome = { state: meadow.state, protected: meadow.protected };
        }
        const brake = w.fox.x > rec.hover;
        if (brake !== rec.braking) key(brake ? 'keydown' : 'keyup');
        rec.braking = brake;
      });
    });
    await startRun(page, { refuge: 1, backburnOffset: 30, mode: 'stay', holdS: 1 });
    type Rec = { takenAt: number; qualifiedAt: number; shelteredAt: number; sheltering: number; outcome: { state: string; protected: boolean } | null };

    // Fast-forward (no drawing) to 5 s after the takeover, about 3 s before the meadow qualifies, then play the
    // qualifying moment in real frames so the 3D label is drawn and the camera has caught up with the fox.
    await fastForwardUntil(
      page,
      (w) => {
        const m = (window as unknown as { __meadow: Rec }).__meadow;
        return m.qualifiedAt >= 0 || (m.takenAt >= 0 && w.time >= m.takenAt + 5);
      },
      { max: 90, label: 'the backburn' },
    );
    expect(await page.evaluate(() => (window as unknown as { __meadow: Rec }).__meadow.takenAt), 'the backburn').toBeGreaterThanOrEqual(0);
    await until(page, () => (window as unknown as { __meadow: Rec }).__meadow.qualifiedAt >= 0 || null, 60_000, 'a meadow to qualify');
    type Shown = { t: number; visible: boolean; opacity: number; text: string };
    // Any frame within 8 s of qualifying draws it (each frame carries at most 4 s), so it shows within a few frames.
    const label = await until(page, () => (window as unknown as { __meadowLabel: Shown[] }).__meadowLabel.find((r) => r.visible) ?? null, 30_000, 'the Burnt ground label');

    const outcome = await until(page, () => (window as unknown as { __meadow: Rec }).__meadow.outcome, 60_000, 'the meadow to resolve');
    const r = await page.evaluate(() => (window as unknown as { __meadow: Rec }).__meadow);
    expect(r.shelteredAt, 'animals sheltered on the meadow').toBeGreaterThanOrEqual(r.qualifiedAt);
    expect(r.sheltering, 'animals sheltered on the meadow').toBeGreaterThan(0);
    expect(outcome).toEqual({ state: 'banked', protected: true });
    expect(label.text, 'the meadow label').toBe('Burnt ground');
    expect(label.opacity, 'the label was drawn, not fully faded').toBeGreaterThan(0);
    expect(label.t, 'the label showed once the meadow qualified').toBeGreaterThanOrEqual(r.qualifiedAt);
    watch.expectClean();
  });
});
