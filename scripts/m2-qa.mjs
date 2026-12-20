// M2 QA browser checks (renderer selection, fallback, lifecycle, layout).
// Usage: npm run build && npx vite preview --port 4319 --strictPort & node scripts/m2-qa.mjs [baseUrl]
// Prints one line per check and exits non-zero if any check fails.
import { chromium } from 'playwright';

const base = process.argv[2] ?? 'http://localhost:4319/';
const glArgs = (process.env.SMOKE_GL_ARGS ?? (process.platform === 'darwin' ? '--use-angle=metal' : '')).split(' ').filter(Boolean);
const browser = await chromium.launch({ args: ['--enable-unsafe-swiftshader', ...glArgs] });
const results = [];
const check = (name, ok, detail = '') => {
  results.push({ name, ok, detail });
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? `  — ${detail}` : ''}`);
};

const PLAN = { refuge: 0, backburnOffset: 6, holdS: 2, mode: 'runOn' };

async function open(query, { viewport = { width: 1280, height: 720 }, init, route, waitReady = true } = {}) {
  const page = await browser.newPage({ viewport, deviceScaleFactor: 1 });
  const errors = [];
  const warnings = [];
  const requests = [];
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text());
    if (m.type() === 'warning') warnings.push(m.text());
  });
  page.on('pageerror', (e) => errors.push(`pageerror: ${e.message}`));
  page.on('request', (r) => requests.push(r.url()));
  if (init) await page.addInitScript(init);
  if (route) await route(page);
  await page.goto(`${base}?seed=1&debug=1${query}`, { waitUntil: 'domcontentloaded' });
  if (waitReady) await page.waitForFunction(() => window.__ember?.info() !== null, null, { timeout: 20000 });
  return { page, errors, warnings, requests };
}

const info = (page) => page.evaluate(() => window.__ember.info());
const steps = (page) => page.evaluate(() => window.__ember.world.steps);
const canvases = (page) => page.evaluate(() => document.querySelectorAll('canvas').length);
const startRun = async (page) => {
  await page.getByRole('button', { name: 'Play', exact: true }).click();
  await page.evaluate((p) => window.__ember.autopilot(p), PLAN);
};

const threeChunk = (u) => /ThreeRenderer-[^/]*\.js/.test(u);
const pixiChunk = (u) => /\/assets\/Renderer-[^/]*\.js/.test(u);

// 1–3. Both renderers load cleanly; each path fetches only its own chunk.
for (const kind of ['3d', '2d']) {
  const { page, errors, requests } = await open(`&renderer=${kind}`);
  await startRun(page);
  await page.waitForTimeout(4000);
  const i = await info(page);
  check(`?renderer=${kind} starts the ${kind} view`, i.kind === kind, `kind ${i.kind} tier ${i.tier ?? '-'} draws ${i.drawCalls ?? '-'}`);
  check(`?renderer=${kind} plays 4 s with 0 console errors`, errors.length === 0, errors.join(' | '));
  if (kind === '2d') check('2D path makes no request for the Three chunk', !requests.some(threeChunk), requests.filter(threeChunk).join(','));
  else check('3D path makes no request for the Pixi chunk', !requests.some(pixiChunk), requests.filter(pixiChunk).join(','));
  check(`?renderer=${kind} has exactly one canvas, aria-hidden`, (await canvases(page)) === 1 && (await page.locator('canvas').getAttribute('aria-hidden')) === 'true');
  await page.close();
}

// 4. No WebGL2: 2D with the notice at the first run, and the 3D option disabled.
{
  const init = () => {
    const orig = HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext = function (type, ...rest) {
      if (type === 'webgl2') return null;
      return orig.call(this, type, ...rest);
    };
  };
  const { page, errors, requests } = await open('&renderer=3d', { init });
  const i = await info(page);
  check('No WebGL2 + ?renderer=3d falls back to the 2D view', i.kind === '2d', `kind ${i.kind}`);
  check('No WebGL2 never requests the Three chunk', !requests.some(threeChunk));
  await page.getByRole('button', { name: 'Settings', exact: true }).click();
  const three = page.getByRole('radio', { name: '3D', exact: true });
  check('No WebGL2 disables the 3D view option in Settings', await three.isDisabled());
  {
    const high = page.getByRole('radio', { name: 'High', exact: true });
    const wasChecked = await high.isChecked();
    await high.focus();
    const focused = await high.evaluate((el) => el === document.activeElement);
    await page.keyboard.press('Space');
    check(
      'No WebGL2: graphics levels are aria-disabled, focusable and inert in Settings',
      (await high.getAttribute('aria-disabled')) === 'true' && !(await high.evaluate((el) => el.disabled)) && focused && (await high.isChecked()) === wasChecked,
      `aria-disabled ${await high.getAttribute('aria-disabled')} native disabled ${await high.evaluate((el) => el.disabled)} focused ${focused} checked ${wasChecked}→${await high.isChecked()}`,
    );
  }
  await page.getByRole('button', { name: 'Back', exact: true }).click();
  await startRun(page);
  await page.waitForTimeout(300);
  check('No WebGL2 shows "Using the 2D view on this device" at the first run', (await page.getByText('Using the 2D view on this device', { exact: true }).count()) === 1);
  check('No WebGL2 shows no error screen and logs 0 errors', errors.length === 0 && (await page.getByRole('alertdialog').count()) === 0, errors.join(' | '));
  await page.close();
}

// 5. Three chunk 404 → 2D with the notice, one warning, no error screen.
{
  const route = (p) => p.route(/ThreeRenderer-[^/]*\.js/, (r) => r.fulfill({ status: 404, body: '' }));
  const { page, errors, warnings } = await open('', { route });
  const i = await info(page);
  check('Three chunk 404 falls back to the 2D view', i.kind === '2d');
  check('Three chunk 404 logs the 3D failure once (warning)', warnings.filter((w) => /Falling back/.test(w)).length === 1, warnings.join(' | '));
  check('Three chunk 404 leaves exactly one canvas', (await canvases(page)) === 1);
  await startRun(page);
  await page.waitForTimeout(300);
  check('Three chunk 404 shows the 2D notice at run start', (await page.getByText('Using the 2D view on this device', { exact: true }).count()) === 1);
  check('Three chunk 404 shows no error screen', (await page.getByRole('alertdialog').count()) === 0, errors.filter((e) => !/404|Failed to (load|fetch)/i.test(e)).join(' | '));
  await page.close();
}

// 5b. Shader compile that never finishes → load timeout → 2D, with the half-built 3D canvas gone.
{
  const init = () => {
    const orig = WebGL2RenderingContext.prototype.getProgramParameter;
    WebGL2RenderingContext.prototype.getProgramParameter = function (p, pname) {
      if (pname === 0x91b1) return false; // COMPLETION_STATUS_KHR: never ready
      return orig.call(this, p, pname);
    };
  };
  const { page, errors } = await open('&renderer=3d', { init });
  const i = await info(page);
  check('Hung 3D shader compile times out to the 2D view', i.kind === '2d', `kind ${i.kind}`);
  check('Hung 3D start leaves exactly one canvas', (await canvases(page)) === 1, `canvases ${await canvases(page)}`);
  await startRun(page);
  await page.waitForTimeout(1500);
  check('Hung 3D start: run plays with no error screen and 0 errors', (await page.getByRole('alertdialog').count()) === 0 && errors.length === 0 && (await steps(page)) > 0, errors.join(' | '));
  await page.close();
}

// 5c. The first 3D frame throws → 2D with the notice, not the error screen.
{
  const init = () => {
    let thrown = false;
    for (const name of ['drawElements', 'drawArrays', 'drawElementsInstanced', 'drawArraysInstanced']) {
      const orig = WebGL2RenderingContext.prototype[name];
      WebGL2RenderingContext.prototype[name] = function (...a) {
        if (!thrown) {
          thrown = true;
          throw new Error('simulated first-frame GPU failure');
        }
        return orig.apply(this, a);
      };
    }
  };
  const { page, errors, warnings } = await open('&renderer=3d', { init, waitReady: false });
  await page.waitForFunction(() => window.__ember?.info()?.kind === '2d', null, { timeout: 20000 });
  check('First 3D frame throwing falls back to the 2D view', true);
  check('First-frame failure logs one warning and no errors', warnings.filter((w) => /3D view failed while drawing/.test(w)).length === 1 && errors.length === 0, `${warnings.join(' | ')} / ${errors.join(' | ')}`);
  check('First-frame failure leaves exactly one canvas and no error screen', (await canvases(page)) === 1 && (await page.getByRole('alertdialog').count()) === 0);
  await startRun(page);
  await page.waitForTimeout(300);
  check('First-frame failure shows the 2D notice at run start', (await page.getByText('Using the 2D view on this device', { exact: true }).count()) === 1);
  await page.close();
}

// 6. Play pressed while the 3D chunk is still loading.
{
  const route = (p) =>
    p.route(/ThreeRenderer-[^/]*\.js/, async (r) => {
      await new Promise((res) => setTimeout(res, 2500));
      await r.continue();
    });
  const { page } = await open('', { route, waitReady: false });
  const play = page.locator('.title-play');
  await play.waitFor();
  await play.click();
  await play.click();
  await page.waitForTimeout(400);
  const busy = await play.getAttribute('aria-busy');
  const label = (await play.textContent())?.trim();
  const screenPlaying = await page.evaluate(() => document.querySelector('.title') === null);
  check('Play pressed during loading is marked busy with the loading label', busy === 'true' && label === 'Drawing the forest…', `aria-busy ${busy} label "${label}"`);
  check('Play pressed during loading keeps the title (no invisible run)', !screenPlaying);
  await page.keyboard.press('Escape');
  await page.waitForFunction(() => window.__ember?.info() !== null, null, { timeout: 20000 });
  await page.waitForTimeout(600);
  const s1 = await steps(page);
  check('The queued run starts once the view is ready (Esc ignored, one run)', s1 > 0 && (await page.locator('.title').count()) === 0, `steps ${s1}`);
  await page.close();
}

// 7. Resize mid-run, pause/resume, tab hidden, 20 restarts, context loss (3D).
{
  const { page, errors } = await open('&renderer=3d');
  await startRun(page);
  await page.waitForTimeout(1500);
  const tierBefore = (await info(page)).tier;
  for (const vp of [{ width: 844, height: 390 }, { width: 1920, height: 1080 }, { width: 1280, height: 720 }]) {
    const a = await steps(page);
    await page.setViewportSize(vp);
    await page.waitForTimeout(400);
    const b = await steps(page);
    const size = await page.evaluate(() => {
      const c = document.querySelector('canvas');
      const host = c.parentElement;
      return { cw: c.width, ch: c.height, hw: host.clientWidth, hh: host.clientHeight, dpr: devicePixelRatio };
    });
    const paused = await page.getByRole('dialog').count();
    check(
      `Resize to ${vp.width}×${vp.height} mid-run keeps playing and resizes the canvas`,
      b > a && paused === 0 && Math.abs(size.cw - size.hw * size.dpr) <= 2 && Math.abs(size.ch - size.hh * size.dpr) <= 2,
      `steps ${a}→${b} canvas ${size.cw}×${size.ch} host ${size.hw}×${size.hh}`,
    );
  }

  await page.keyboard.press('Escape');
  await page.waitForTimeout(100);
  const p0 = await steps(page);
  await page.waitForTimeout(600);
  const p1 = await steps(page);
  check('Pause freezes the simulation', p0 === p1 && (await page.getByRole('dialog').count()) === 1, `steps ${p0}→${p1}`);
  await page.keyboard.press('Escape');
  await page.waitForTimeout(500);
  check('Resume continues the run', (await steps(page)) > p1);

  await page.evaluate(() => {
    Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => 'hidden' });
    document.dispatchEvent(new Event('visibilitychange'));
  });
  await page.waitForTimeout(300);
  const hiddenPaused = (await page.getByRole('dialog').count()) === 1;
  await page.evaluate(() => {
    Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => 'visible' });
    document.dispatchEvent(new Event('visibilitychange'));
  });
  await page.waitForTimeout(300);
  check('Tab hidden auto-pauses without a tier change or extra canvas', hiddenPaused && (await info(page)).tier === tierBefore && (await canvases(page)) === 1);
  await page.keyboard.press('Escape');

  const mem = [];
  for (let i = 0; i < 20; i++) {
    await page.evaluate(() => window.__ember.restart());
    await page.waitForTimeout(120);
    const d = await info(page);
    mem.push([d.geometries, d.textures]);
  }
  const g0 = mem[0];
  const stable = mem.every(([g, t]) => Math.abs(g - g0[0]) <= 2 && Math.abs(t - g0[1]) <= 2);
  check('20 restarts: geometries/textures stay within ±2 and one canvas', stable && (await canvases(page)) === 1, `first ${g0} last ${mem[mem.length - 1]}`);

  // Context loss → restore → resume.
  await page.evaluate((p) => window.__ember.autopilot(p), PLAN);
  await page.waitForTimeout(800);
  await page.evaluate(() => {
    window.__lose = document.querySelector('canvas').getContext('webgl2').getExtension('WEBGL_lose_context');
    window.__lose.loseContext();
  });
  await page.waitForTimeout(300);
  const lostNote = await page.getByText('The view paused. Redrawing…').count();
  const lostPaused = (await page.getByRole('dialog').count()) === 1;
  const l0 = await steps(page);
  await page.waitForTimeout(400);
  check('Context lost auto-pauses, freezes the sim and shows the redrawing note', lostNote === 1 && lostPaused && (await steps(page)) === l0);
  await page.evaluate(() => window.__lose.restoreContext());
  await page.waitForTimeout(500);
  check('Context restored shows "View restored. Still paused."', (await page.getByText('View restored. Still paused.').count()) === 1);
  await page.keyboard.press('Escape');
  await page.waitForTimeout(600);
  const after = await info(page);
  check('After restore the run resumes and renders', (await steps(page)) > l0 && after.drawCalls > 0, `draws ${after.drawCalls}`);

  // Second loss → straight to the 2D offer → Continue in 2D keeps the run.
  const worldSeed = await page.evaluate(() => window.__ember.world.seed);
  await page.evaluate(() => {
    window.__lose = document.querySelector('canvas').getContext('webgl2').getExtension('WEBGL_lose_context');
    window.__lose.loseContext();
  });
  await page.waitForTimeout(300);
  const offer = page.getByRole('alertdialog', { name: "The 3D view couldn't restart" });
  check('A second context loss goes straight to the 2D offer', (await offer.count()) === 1);
  const s2 = await steps(page);
  await page.getByRole('button', { name: 'Continue in 2D' }).click();
  await page.waitForFunction(() => window.__ember.info()?.kind === '2d', null, { timeout: 10000 });
  await page.waitForTimeout(300);
  const same = (await page.evaluate(() => window.__ember.world.seed)) === worldSeed && (await steps(page)) === s2;
  check('Continue in 2D keeps the same paused run with one canvas', same && (await canvases(page)) === 1 && (await page.getByRole('dialog').count()) === 1);
  await page.keyboard.press('Escape');
  await page.waitForTimeout(400);
  check('The run resumes in 2D', (await steps(page)) > s2);
  check('3D lifecycle checks log 0 console errors', errors.filter((e) => !/CONTEXT_LOST|context lost/i.test(e)).length === 0, errors.join(' | '));
  await page.close();
}

// 8. Settings keyboard: arrow keys move between quality levels and save.
{
  const { page } = await open('&renderer=3d');
  await page.getByRole('button', { name: 'Settings', exact: true }).click();
  const auto = page.getByRole('radio', { name: 'Auto', exact: true });
  await auto.focus();
  await page.keyboard.press('ArrowDown');
  await page.waitForTimeout(100);
  const stored = await page.evaluate(() => JSON.parse(localStorage.getItem('emberrun.settings') ?? '{}').quality);
  const focusedName = await page.evaluate(() => document.activeElement?.getAttribute('value'));
  check('Arrow keys move through graphics levels and save the choice', stored === 'high' && focusedName === 'high', `stored ${stored} focus ${focusedName}`);
  const ring = await page.evaluate(() => {
    const s = getComputedStyle(document.activeElement);
    return `${s.outlineStyle} ${s.outlineWidth} ${s.outlineColor}`;
  });
  check('Focused graphics radio has a visible outline', !/^none/.test(ring) && !/ 0px /.test(ring), ring);
  await page.close();
}

// 9. Objective toast shows its full text (no ellipsis) at desktop and phone sizes.
for (const vp of [{ width: 1280, height: 720 }, { width: 844, height: 390 }, { width: 568, height: 320 }]) {
  const { page } = await open('&renderer=2d', { viewport: vp });
  await startRun(page);
  await page.waitForTimeout(200);
  const m = await page.evaluate(() => {
    const box = document.querySelector('.hud-toasts');
    const mk = (tone, text) => {
      const p = document.createElement('p');
      p.className = 'hud-toast';
      p.dataset.tone = tone;
      p.innerHTML = '<svg class="icon" width="16" height="16"></svg><span></span>';
      p.querySelector('span').textContent = text;
      box.appendChild(p);
      return p;
    };
    const long = mk('objective', 'Objective complete: Protect a refuge with a backburn');
    const short = mk('positive', 'A rabbit joined you');
    const span = long.querySelector('span');
    const r = long.getBoundingClientRect();
    return {
      fits: span.scrollWidth <= span.clientWidth + 1,
      inView: r.left >= 0 && r.right <= innerWidth,
      longH: r.height,
      shortH: short.getBoundingClientRect().height,
    };
  });
  check(`Objective toast shows full text at ${vp.width}×${vp.height}`, m.fits && m.inView, `long ${m.longH.toFixed(0)}px short ${m.shortH.toFixed(0)}px`);
  if (vp.width === 1280) check('Objective toast stays on one line at 1280×720; short toasts unchanged', m.longH < 48 && m.shortH < 40);
  await page.close();
}

await browser.close();
const failed = results.filter((r) => !r.ok);
console.log(`\n${results.length - failed.length}/${results.length} checks passed`);
process.exit(failed.length ? 1 : 0);
