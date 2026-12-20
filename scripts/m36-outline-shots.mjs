// M3.6 owner bug (animal outline/halo): 2× close-ups of the fox and rabbits in a calm meadow and with the fire near.
// Usage: npm run build && npx vite preview --port 4322 --strictPort & node scripts/m36-outline-shots.mjs <outDir> [baseUrl]
// Env: PREFIX=after|before (file prefix).
import { chromium } from 'playwright';
import { mkdirSync } from 'node:fs';
import { join, resolve } from 'node:path';

const out = resolve(process.argv[2] ?? 'docs/milestones/m3.6/screens');
const base = process.argv[3] ?? 'http://localhost:4322/';
const prefix = process.env.PREFIX ?? 'after';
mkdirSync(out, { recursive: true });
const glArgs = process.platform === 'darwin' ? ['--use-angle=metal'] : [];
const browser = await chromium.launch({ args: ['--enable-unsafe-swiftshader', '--disable-gpu-vsync', ...glArgs] });
const errors = [];

async function open() {
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 }, deviceScaleFactor: 2 });
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
  page.on('pageerror', (e) => errors.push(e.message));
  await page.addInitScript(() => {
    localStorage.setItem('emberrun.settings', JSON.stringify({ v: 1, reducedMotion: false, reducedFlash: false, quality: 'high', view: '3d', sound: false, vibration: false }));
  });
  await page.goto(`${base}?seed=1&debug=1&renderer=3d`, { waitUntil: 'networkidle' });
  await page.addStyleTag({ content: '.app-debug,.title-col,.title-scrim,.title::before,.title::after{display:none !important;background:none !important}' });
  await page.waitForFunction(() => window.__ember?.info() !== null, null, { timeout: 20000 });
  return page;
}

/** Clip around the fox and every rabbit box (CSS px), padded. */
async function closeup(page, name) {
  const info = await page.evaluate(() => window.__ember.info());
  const xs = [], ys = [];
  const add = (cx, top, feet, k) => {
    const h = Math.max(8, feet - top);
    xs.push(cx - k * h, cx + k * h);
    ys.push(top - 0.2 * h, feet + 0.1 * h);
  };
  if (info?.foxBox) add(info.foxBox[0], info.foxBox[1], info.foxBox[2], 1.3);
  const r = info?.rabbitBoxes ?? [];
  for (let i = 0; i + 2 < r.length; i += 3) if (Math.abs(r[i] - (info.foxBox?.[0] ?? r[i])) < 260) add(r[i], r[i + 1], r[i + 2], 1);
  const pad = 24;
  const x0 = Math.max(0, Math.min(...xs) - pad), x1 = Math.min(1280, Math.max(...xs) + pad);
  const y0 = Math.max(0, Math.min(...ys) - pad), y1 = Math.min(720, Math.max(...ys) + pad);
  await page.screenshot({ path: join(out, `${prefix}-outline-${name}.png`), clip: { x: x0, y: y0, width: Math.max(80, x1 - x0), height: Math.max(60, y1 - y0) } });
}

// Calm: the title meadow (fire far away, n = 0).
{
  const page = await open();
  await page.waitForTimeout(1800);
  await closeup(page, 'calm');
  await page.close();
}
// Fire near: the fox stands still and the fire comes to it.
{
  const page = await open();
  await page.evaluate(() => document.querySelector('.title-prompt')?.click());
  const t0 = Date.now();
  let shot = false;
  while (Date.now() - t0 < 90000) {
    const s = await page.evaluate(() => window.__ember.world.snapshot());
    if (s.fireGap !== null && s.fireGap < 10) {
      await page.waitForTimeout(150);
      await closeup(page, 'fire-near');
      shot = true;
      break;
    }
    await page.waitForTimeout(50);
  }
  if (!shot) errors.push('fire never came near');
  await page.close();
}
await browser.close();
console.log(errors.length ? `errors: ${errors.join(' | ')}` : 'ok');
if (errors.length) process.exitCode = 1;
