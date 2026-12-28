// Visual smoke test: loads the built game, plays a few seconds, captures screenshots and console errors.
// Usage: npm run build && node scripts/smoke.mjs [outDir] [baseUrl]
import { chromium } from 'playwright';
import { mkdirSync } from 'node:fs';
import { join, resolve } from 'node:path';

const out = resolve(process.argv[2] ?? 'smoke-screens');
const base = process.argv[3] ?? 'http://localhost:4173/';
const query = process.env.SMOKE_QUERY ?? '?seed=12345&debug=1';
mkdirSync(out, { recursive: true });

// Hardware GL where available (SwiftShader runs the game at single-digit fps). Override with SMOKE_GL_ARGS.
const glArgs = (process.env.SMOKE_GL_ARGS ?? (process.platform === 'darwin' ? '--use-angle=metal' : '')).split(' ').filter(Boolean);
const browser = await chromium.launch({ args: glArgs });
const page = await browser.newPage({ viewport: { width: 1280, height: 720 }, deviceScaleFactor: 1 });
const errors = [];
page.on('console', (m) => {
  if (m.type() === 'error' || m.type() === 'warning') errors.push(`[${m.type()}] ${m.text()}`);
});
page.on('pageerror', (e) => errors.push(`[pageerror] ${e.message}`));

const shot = (name) => page.screenshot({ path: join(out, `${name}.png`) });
const hold = async (key, ms) => {
  await page.keyboard.down(key);
  await page.waitForTimeout(ms);
  await page.keyboard.up(key);
};

await page.goto(base + query, { waitUntil: 'networkidle' });
await page.waitForTimeout(1500);
await shot('01-title');

await page.keyboard.press('Enter');
await page.waitForTimeout(400);
await page.keyboard.down('ArrowRight');
for (let i = 0; i < 8; i++) {
  await page.waitForTimeout(450);
  await page.keyboard.press('Space');
}
await page.keyboard.press('ShiftLeft');
await page.waitForTimeout(600);
await shot('02-mid-run');
await page.keyboard.up('ArrowRight');

// Stand still (walk back if needed) until the fire is close; uses the ?debug=1 overlay when present.
const gap = async () => {
  const t = (await page.locator('.app-debug:not(.app-budget)').textContent().catch(() => null)) ?? '';
  const m = /gap (-?[\d.]+)/.exec(t);
  return m ? Number(m[1]) : null;
};
const deadline = Date.now() + Number(process.env.SMOKE_BACK_MS ?? 9000);
while (Date.now() < deadline) {
  const g = await gap();
  if (g !== null && g < 7) break;
  await hold('ArrowLeft', 250);
}
await shot('03-near-fire');

await page.keyboard.press('Escape');
await page.waitForTimeout(500);
await shot('04-paused');
await page.keyboard.press('Escape');
await page.waitForTimeout(300);

// Let the fire win: dither inside the flames.
for (let i = 0; i < 24; i++) {
  await hold(i % 2 === 0 ? 'ArrowLeft' : 'ArrowRight', i % 2 === 0 ? 420 : 300);
}
await page.waitForTimeout(2500);
await shot('05-run-over');

console.log(JSON.stringify({ errors }, null, 2));
await browser.close();
