import { expect, test, type Page } from '@playwright/test';
import { SKY_ART } from '../src/config/art/sky';
import { buildTree, SPECIES, type Lod } from '../src/render/three/treeKit';
import { ConsoleWatch, diag3, fastForwardUntil, nextFrames, open, startRun } from './helpers';

/**
 * M4.95 "Trees up close": the needle-spray and leaf-card trees render on High and Low with no WebGL errors, the
 * tree meshes carry the generator's per-species × LOD triangle counts, alpha-to-coverage follows the live
 * (multisampled or not) scene target across a tier switch, and reduced motion freezes flutter, gusts and z-orbit.
 * Expected triangle counts come from `buildTree` run in Node: the generator is deterministic, so the browser's
 * geometry must match it exactly.
 * Renderer state comes from the typed `window.__ember.diagnostics()` snapshot (M5): `forest.meshes` (species, LOD,
 * visible, count, triangles, alpha-to-coverage), `forest.alphaToCoverage`, `forest.motion`, `effects.post` and
 * `tier`. The tier switch and the reduced-motion toggle go through the pause menu's Settings, as a player would.
 */

const DESKTOP = { width: 1280, height: 720 };

interface TreeMeshInfo {
  name: string;
  visible: boolean;
  count: number;
  tris: number;
  a2c: boolean;
}

interface ForestState {
  tier: string;
  post: boolean;
  meshes: TreeMeshInfo[];
  u: { a2c: boolean; flutter: boolean; gust: boolean; swayZ: boolean };
  triangles: number;
}

async function forest(page: Page): Promise<ForestState> {
  const d = await diag3(page);
  const { meshes, alphaToCoverage, motion } = d.forest;
  return {
    tier: d.tier,
    post: d.effects.post,
    meshes: meshes.map((m) => ({ name: `tree-${m.species}-${m.lod}`, visible: m.visible, count: m.count, tris: m.triangles, a2c: m.alphaToCoverage })),
    u: { a2c: alphaToCoverage, flutter: motion.flutter, gust: motion.gusts, swayZ: motion.swayZ },
    triangles: (await page.evaluate(() => window.__ember!.info()?.triangles)) ?? 0,
  };
}

/** From the pause menu: open Settings, change one control, and come back to the (still paused) menu. */
async function inSettings(page: Page, change: (page: Page) => Promise<void>): Promise<void> {
  await page.getByRole('button', { name: 'Settings', exact: true }).click();
  await change(page);
  await page.getByRole('button', { name: 'Back', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Resume', exact: true })).toBeVisible();
}

/** Every tree mesh holds exactly the generator's geometry for its species × LOD. */
const EXPECTED_TRIS: Record<string, number> = Object.fromEntries(SPECIES.flatMap((s) => ([0, 1, 2] as Lod[]).map((l) => [`tree-${s}-${l}`, buildTree(s, l).triangles])));

function expectTreeGeometry(f: ForestState): TreeMeshInfo[] {
  expect(f.meshes.map((m) => m.name).sort()).toEqual(Object.keys(EXPECTED_TRIS).sort());
  for (const m of f.meshes) expect(m.tris, `${m.name} triangles`).toBe(EXPECTED_TRIS[m.name]);
  const drawn = f.meshes.filter((m) => m.visible && m.count > 0);
  expect(drawn.length, 'trees are on screen').toBeGreaterThan(0);
  // The colour pass alone draws every instance (tree meshes are not frustum-culled); shadows only add to it.
  const sum = drawn.reduce((a, m) => a + m.count * m.tris, 0);
  expect(f.triangles, 'renderer info counts at least the drawn tree triangles').toBeGreaterThanOrEqual(sum);
  return drawn;
}

/** Seed 7, 35 m in: calm forest on both sides of the fox, fire still at the left edge (as M4.94). Paused, so the tier never auto-drops. */
async function calmScene(page: Page, quality: 'high' | 'low', reducedMotion = false): Promise<void> {
  await open(page, { seed: 7, settings: { quality, reducedMotion } });
  await startRun(page);
  await fastForwardUntil(page, (w) => w.fox.x >= 35, { pause: true, label: 'fox at x 35' });
  await nextFrames(page, 3);
}

test.describe('M4.95 trees up close', () => {
  test.use({ viewport: DESKTOP });

  test('High: the card trees draw their generator triangle counts with LOD0 near, alpha-to-coverage on, and no WebGL errors', async ({ page }) => {
    const watch = new ConsoleWatch(page);
    await calmScene(page, 'high');
    const f = await forest(page);
    expect(f.tier).toBe('high');
    const drawn = expectTreeGeometry(f);
    expect(drawn.some((m) => m.name.endsWith('-0')), 'the gameplay row draws LOD0').toBe(true);
    expect(f.post, 'the High scene target is the multisampled composer').toBe(true);
    for (const m of f.meshes) expect(m.a2c, `${m.name} alpha-to-coverage`).toBe(true);
    expect(f.u.a2c).toBe(true);
    expect(f.u.flutter, 'flutter is on at High').toBe(true);
    await test.info().attach('m495-trees-high-wide', { body: await page.screenshot(), contentType: 'image/png' });
    await test.info().attach('m495-trees-high-close', { body: await page.screenshot({ clip: { x: 320, y: 140, width: 640, height: 440 } }), contentType: 'image/png' });
    expect(watch.glErrors(), 'no WebGL or shader errors').toEqual([]);
    watch.expectClean();
  });

  test('Low: the gameplay row draws LOD1 cards with the hard alpha test, flutter off, matching triangle counts and no WebGL errors', async ({ page }) => {
    const watch = new ConsoleWatch(page);
    await calmScene(page, 'low');
    const f = await forest(page);
    expect(f.tier).toBe('low');
    const drawn = expectTreeGeometry(f);
    expect(drawn.filter((m) => m.name.endsWith('-0')).map((m) => m.name), 'no LOD0 on Low').toEqual([]);
    expect(drawn.some((m) => m.name.endsWith(`-${SKY_ART.TIER.low.lod[0]}`)), 'the gameplay row LOD is drawn').toBe(true);
    for (const m of f.meshes) expect(m.a2c, `${m.name} alpha-to-coverage`).toBe(false);
    expect(f.u.a2c).toBe(false);
    expect(f.u.flutter, 'no flutter on Low').toBe(false);
    await test.info().attach('m495-trees-low-wide', { body: await page.screenshot(), contentType: 'image/png' });
    await test.info().attach('m495-trees-low-close', { body: await page.screenshot({ clip: { x: 320, y: 140, width: 640, height: 440 } }), contentType: 'image/png' });
    expect(watch.glErrors(), 'no WebGL or shader errors').toEqual([]);
    watch.expectClean();
  });

  test('High → Low in one session: alpha-to-coverage and uA2C follow the live target, and the recompiled trees draw without errors', async ({ page }) => {
    const watch = new ConsoleWatch(page);
    await calmScene(page, 'high');
    const hi = await forest(page);
    expect(hi.meshes.every((m) => m.a2c)).toBe(true);
    expect(hi.u.a2c).toBe(true);
    await inSettings(page, (p) => p.getByRole('radio', { name: 'Low', exact: true }).check());
    await nextFrames(page, 3);
    const lo = await forest(page);
    expect(lo.tier).toBe('low');
    expect(lo.post, 'Low renders without the multisampled composer').toBe(false);
    for (const m of lo.meshes) expect(m.a2c, `${m.name} after the switch`).toBe(false);
    expect(lo.u.a2c).toBe(false);
    expectTreeGeometry(lo);
    // And back: no stale state on the return trip.
    await inSettings(page, (p) => p.getByRole('radio', { name: 'High', exact: true }).check());
    await nextFrames(page, 3);
    const back = await forest(page);
    expect(back.meshes.every((m) => m.a2c)).toBe(true);
    expect(back.tier).toBe('high');
    expect(back.u.a2c).toBe(true);
    expect(watch.glErrors(), 'no WebGL or shader errors across the recompiles').toEqual([]);
    watch.expectClean();
  });

  test('High with reduced motion: flutter, gusts and z-orbit stay 0 across frames, and come back with the flag off', async ({ page }) => {
    const watch = new ConsoleWatch(page);
    await calmScene(page, 'high', true);
    for (let k = 0; k < 3; k++) {
      const { u } = await forest(page);
      expect(u, `frame sample ${k}`).toMatchObject({ flutter: false, gust: false, swayZ: false });
      await nextFrames(page, 2);
    }
    // Control: the same scene with the setting turned off turns the High motion back on, so the check above can fail.
    await inSettings(page, async (p) => {
      const rm = p.getByRole('checkbox', { name: 'Reduced motion', exact: true });
      await rm.uncheck();
      await expect(rm).not.toBeChecked();
    });
    await nextFrames(page, 2);
    const { u } = await forest(page);
    expect(u.flutter).toBe(!!SKY_ART.TIER.high.flutter);
    expect(u.gust).toBe(!!SKY_ART.TIER.high.gusts);
    expect(u.swayZ).toBe(!!SKY_ART.TIER.high.swayZ);
    expect(watch.glErrors(), 'no WebGL or shader errors').toEqual([]);
    watch.expectClean();
  });
});
