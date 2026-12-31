/**
 * M9.985 local captures (WP-2 to WP-7 prep): close-ups of each follower in each studio state, drawn by the studio's own
 * `Stage` (the real game renderer) on a canvas laid over the running studio. Images go to the gitignored
 * scripts/out/m9985/<label>/; never commit them.
 *
 *   node scripts/m9985-shots.mjs <studio-url> <label>      # e.g. http://localhost:5191/ after
 *
 * Env: ANIMALS (comma list, default rabbit,deer,owlet,parentOwl), STATES (comma list of studio state ids, default
 * every state the animal has), TIMES (comma list of fractions of the state's duration, default 0.1,0.35,0.6,0.85),
 * VIEWS (comma list of yaw:pitch:zoom, default 0:5:0.55 side-on and 35:15:0.7 three-quarter), TIER (default high), ROOT
 * (the checkout the studio serves, default this one; e.g. a baseline worktree for the before shots), LIGHT (calm, fire,
 * rain or night; default calm), DPR (1 or 2, default 1: the stage's pixel ratio and the page's scale) and SIZE (WxH CSS
 * px, default 960x640; 390x844 for the phone).
 */
import { chromium } from 'playwright';
import { mkdirSync } from 'node:fs';
import { join, resolve } from 'node:path';

const [base, label] = process.argv.slice(2);
if (!base || !label) {
  console.error('usage: node scripts/m9985-shots.mjs <studio-url> <label>');
  process.exit(2);
}
const out = resolve('scripts/out/m9985', label);
mkdirSync(out, { recursive: true });
const list = (k, d) => (process.env[k] ?? d).split(',').filter(Boolean);
const animals = list('ANIMALS', 'rabbit,deer,owlet,parentOwl');
const states = process.env.STATES ? list('STATES', '') : null;
const times = list('TIMES', '0.1,0.35,0.6,0.85').map(Number);
const views = list('VIEWS', '0:5:0.55,35:15:0.7').map((v) => v.split(':').map(Number));
const tier = process.env.TIER ?? 'high';
const [W, H] = (process.env.SIZE ?? '960x640').split('x').map(Number);
const light = process.env.LIGHT ?? 'calm';
const dpr = Number(process.env.DPR ?? 1);
const glArgs = process.platform === 'darwin' ? ['--use-angle=metal'] : [];

const browser = await chromium.launch({ args: ['--enable-unsafe-swiftshader', ...glArgs] });
const page = await browser.newPage({ viewport: { width: W, height: H }, deviceScaleFactor: dpr });
const errors = [];
page.on('pageerror', (e) => errors.push(e.message));
await page.goto(base, { waitUntil: 'networkidle' });
const root = resolve(process.env.ROOT ?? '.');
const ids = await page.evaluate(
  async ([root, W, H, tier, dpr]) => {
    const { Stage } = await import(`/@fs${root}/src/studio-api/stage.ts`);
    const c = document.createElement('canvas');
    c.width = W * dpr;
    c.height = H * dpr;
    Object.assign(c.style, { position: 'fixed', inset: '0', zIndex: '99999', width: `${W}px`, height: `${H}px` });
    document.body.append(c);
    const st = await Stage.create(c, { animal: 'rabbit', tier, pixelRatio: dpr });
    st.resize(W, H);
    window.__m9985 = { st };
    return true;
  },
  [root, W, H, tier, dpr],
);
console.log(`stage ready: ${ids}`);

for (const a of animals) {
  const ss =
    states ??
    (await page.evaluate(async ([root, a]) => {
      const m = await import(`/@fs${root}/src/studio-api/states.ts`);
      return m.states(a).filter((i) => i.available).map((i) => i.id);
    }, [root, a]));
  for (const s of ss) {
    const ok = await page.evaluate(
      async ([a, s, light]) => {
        const { st } = window.__m9985;
        try {
          st.setAnimal(a);
          st.setState(s);
          st.applyLight(light);
          await st.rebuild();
          return true;
        } catch (e) {
          return String(e);
        }
      },
      [a, s, light],
    );
    if (ok !== true) {
      console.log(`${a}/${s}: ${ok}`);
      continue;
    }
    for (const [vi, [yaw, pitch, zoom]] of views.entries()) {
      for (const t of times) {
        await page.evaluate(
          ([t, yaw, pitch, zoom]) =>
            new Promise((res) => {
              const { st } = window.__m9985;
              st.setTime(t * st.duration());
              st.applyCamera({ yaw, pitch, zoom });
              st.render();
              requestAnimationFrame(() => {
                st.render();
                res();
              });
            }),
          [t, yaw, pitch, zoom],
        );
        await page.screenshot({ path: join(out, `${a}-${s}-v${vi}-t${String(Math.round(t * 100)).padStart(2, '0')}.png`), clip: { x: 0, y: 0, width: W, height: H } });
      }
    }
    console.log(`${a}/${s}: ${views.length * times.length} shots`);
  }
}
if (errors.length) console.log(`page errors:\n${errors.join('\n')}`);
await browser.close();
