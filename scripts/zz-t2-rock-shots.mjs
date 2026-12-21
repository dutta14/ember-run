// T2 scratch (deleted after use): rock clearing with animals sheltering, calm (teleported, fire far) and fire-lit (full run).
import { chromium } from 'playwright';
import { join, resolve } from 'node:path';

const out = resolve(process.argv[2] ?? 'docs/milestones/m4/screens');
const base = process.argv[3] ?? 'http://localhost:4328/';
const which = (process.argv[4] ?? 'calm,fire').split(',');
const views = (process.argv[5] ?? '3d').split(',');
const seed = Number(process.env.SEED ?? 6);
const glArgs = process.platform === 'darwin' ? ['--use-angle=metal'] : [];
const browser = await chromium.launch({ args: ['--enable-unsafe-swiftshader', '--autoplay-policy=user-gesture-required', ...glArgs] });
const errors = [];

async function open(view) {
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 }, deviceScaleFactor: 2 });
  page.on('pageerror', (e) => errors.push(`[${view}] ${e.message}`));
  await page.addInitScript((v) => {
    localStorage.setItem('emberrun.settings', JSON.stringify({ v: 1, reducedMotion: false, reducedFlash: false, quality: 'high', view: v, sound: false, vibration: false }));
  }, view);
  await page.goto(`${base}?seed=${seed}&debug=1&renderer=${view}`, { waitUntil: 'networkidle' });
  await page.waitForFunction(() => window.__ember?.world, null, { timeout: 20000 });
  await page.waitForTimeout(800);
  await page.keyboard.press('Enter');
  await page.waitForTimeout(150);
  return page;
}

const rockOf = (page) =>
  page.evaluate(() => {
    const w = window.__ember.world;
    w.terrain.ensure(1400);
    const r = w.terrain.refuges.find((d) => d.kind === 'rock');
    return r ? { id: r.id, x0: r.x0, x1: r.x1, boulders: r.boulders } : null;
  });

const state = (page, id) =>
  page.evaluate((id) => {
    const w = window.__ember.world;
    const f = w.followers;
    return {
      t: w.time.toFixed(1),
      fox: [w.fox.x.toFixed(2), w.fox.y.toFixed(2), w.terrain.heightAt(w.fox.x).toFixed(2)],
      gap: w.snapshot().fireGap,
      ref: w.refuges.get(id)?.state,
      animals: f.rabbits.filter((r) => r.refugeId === id).map((r) => `${r.kind}:${r.state}`),
      phase: window.__ember.phase,
    };
  }, id);

for (const view of views) {
  for (const mode of which) {
    const page = await open(view);
    const rock = await rockOf(page);
    if (!rock) throw new Error('no rock');
    console.log(view, mode, JSON.stringify(rock));
    await page.evaluate((id) => window.__ember.autopilot({ refuge: id, backburnOffset: null, mode: 'stay', holdS: 60 }), rock.id);
    if (mode === 'calm') {
      await page.waitForFunction(() => window.__ember.world.followers.line.length >= 3, null, { timeout: 60000 }).catch(() => {});
      await page.evaluate((x0) => {
        const w = window.__ember.world;
        const f = w.followers;
        const dx = x0 - 18 - w.fox.x;
        w.fox.x += dx;
        w.fox.y = w.terrain.heightAt(w.fox.x);
        for (const r of f.rabbits) {
          if (r.state !== 'following') continue;
          r.x += dx;
          r.y = w.terrain.heightAt(r.x);
        }
        const line = f.rabbits.filter((r) => r.state === 'following');
        if (line[1]) line[1].kind = 'deer';
      }, rock.x0);
    } else {
      await page.waitForFunction(() => window.__ember.world.followers.line.length >= 2, null, { timeout: 60000 }).catch(() => {});
      await page.evaluate(() => {
        const f = window.__ember.world.followers;
        const line = f.rabbits.filter((r) => r.state === 'following');
        if (line[1]) line[1].kind = 'deer';
      });
    }
    await page
      .waitForFunction((id) => window.__ember.world.followers.rabbits.filter((r) => r.refugeId === id && r.state === 'sheltered').length >= 2, rock.id, { timeout: 120000 })
      .catch(() => {});
    if (mode === 'fire') await page.waitForFunction(() => Math.abs(window.__ember.world.snapshot().fireGap) < 7, null, { timeout: 120000 }).catch(() => {});
    else await page.waitForTimeout(2500);
    console.log(JSON.stringify(await state(page, rock.id)));
    await page.screenshot({ path: join(out, `t2-rock-v2-${mode}-${view}.png`) });
    await page.screenshot({ path: join(out, `t2-rock-v2-${mode}-${view}-zoom.png`), clip: { x: 400, y: 300, width: 480, height: 300 } });
    await page.close();
  }
}
await browser.close();
if (errors.length) console.log(errors.join('\n'));
