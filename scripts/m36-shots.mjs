// M3.6 Title screen: screenshots of the title at desktop, portrait and phone landscape, closed and with each flyout open.
// Usage: npx vite --config e2e/vite.e2e.config.ts --port 4324 --strictPort & node scripts/m36-shots.mjs <outDir> [baseUrl]
// Env: PREFIX=after|before (file prefix), FLYOUTS=0 to skip the flyout shots (the pre-M3.6 title has none),
//      CLOSEUP=0 to skip the 2× logo/wordmark close-up.
import { chromium } from 'playwright';
import { mkdirSync } from 'node:fs';
import { join, resolve } from 'node:path';

const out = resolve(process.argv[2] ?? 'docs/milestones/m3.6/screens');
const base = process.argv[3] ?? 'http://localhost:4324/';
const prefix = process.env.PREFIX ?? 'after';
const flyouts = process.env.FLYOUTS !== '0';
const closeup = process.env.CLOSEUP !== '0';
mkdirSync(out, { recursive: true });
const glArgs = process.platform === 'darwin' ? ['--use-angle=metal'] : [];
const browser = await chromium.launch({ args: ['--enable-unsafe-swiftshader', '--autoplay-policy=user-gesture-required', '--disable-gpu-vsync', ...glArgs] });
const errors = [];

const VIEWPORTS = {
  desktop: { width: 1280, height: 720 },
  portrait: { width: 430, height: 860 },
  landscape: { width: 844, height: 390 },
};

/** A returning player with a best score and 2 of 3 goals, so How to play starts closed. */
async function open(viewport, dpr = 1) {
  const page = await browser.newPage({ viewport, deviceScaleFactor: dpr });
  page.on('console', (m) => m.type() === 'error' && errors.push(`[console] ${m.text()}`));
  page.on('pageerror', (e) => errors.push(`[pageerror] ${e.message}`));
  await page.addInitScript(() => {
    localStorage.setItem('emberrun.settings', JSON.stringify({ v: 1, reducedMotion: false, reducedFlash: false, quality: 'high', view: '3d', sound: true, vibration: false }));
    localStorage.setItem('emberrun.progress', JSON.stringify({ v: 1, bestScore: 4151, bestDistance: 900, objectives: { save3InRun: true, reach800: true }, hintsSeen: [] }));
  });
  await page.goto(`${base}?seed=1&debug=1`, { waitUntil: 'networkidle' });
  await page.addStyleTag({ content: '.app-debug{display:none !important}' });
  await page.waitForFunction(() => window.__ember?.info() != null, null, { timeout: 30000 });
  await page.waitForTimeout(1200);
  // Hide the initial focus ring so the shot shows the resting state.
  await page.evaluate(() => document.activeElement?.blur());
  return page;
}

const shot = (page, name) => page.screenshot({ path: join(out, `${prefix}-${name}.png`), animations: 'disabled' });

for (const [vpName, vp] of Object.entries(VIEWPORTS)) {
  const page = await open(vp);
  await shot(page, `title-${vpName}`);
  if (flyouts) {
    for (const [label, file] of [
      ['How to play', 'howto'],
      [/^Goals,/, 'goals'],
    ]) {
      await page.getByRole('button', { name: label, exact: typeof label === 'string' }).click();
      await page.waitForTimeout(500);
      await shot(page, `title-${vpName}-${file}`);
      await page.keyboard.press('Escape');
      await page.waitForTimeout(200);
    }
  }
  await page.close();
}

if (closeup) {
  const page = await open(VIEWPORTS.desktop, 2);
  const box = await page.locator('.title-col').boundingBox();
  await page.screenshot({
    path: join(out, `${prefix}-title-closeup-2x.png`),
    animations: 'disabled',
    clip: { x: box.x, y: box.y - 16, width: box.width, height: 260 },
  });
  await page.close();
}

await browser.close();
if (errors.length) {
  console.error(errors.join('\n'));
  process.exit(1);
}
console.log(`screenshots written to ${out}`);
