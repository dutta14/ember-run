import { expect, test, type Page } from '@playwright/test';
import { ART } from '../src/config';
import { buildTree, SPECIES, type Lod } from '../src/render/three/treeKit';
import { ConsoleWatch, fastForwardUntil, nextFrames, open, startRun } from './helpers';

/**
 * M4.95 "Trees up close": the needle-spray and leaf-card trees render on High and Low with no WebGL errors, the
 * tree meshes carry the generator's per-species × LOD triangle counts, alpha-to-coverage follows the live
 * (multisampled or not) scene target across a tier switch, and reduced motion freezes flutter, gusts and z-orbit.
 * Expected triangle counts come from `buildTree` run in Node: the generator is deterministic, so the browser's
 * geometry must match it exactly.
 * Private reads (documented here, until the M5 typed diagnostics): `forest.meshes` (name, visible, count,
 * position count, material `alphaToCoverage`), `forest.shared` (`uA2C`, `uFlutter`, `uGust`, `uSwayZ`),
 * `post.enabled`, `tier`, and the public `setQuality` / `setFlags`.
 */

const DESKTOP = { width: 1280, height: 720 };

interface TreeMeshInfo {
  name: string;
  visible: boolean;
  count: number;
  tris: number;
  a2c: boolean;
}

interface R3 {
  forest: {
    meshes: Array<{ name: string; visible: boolean; count: number; geometry: { attributes: { position: { count: number } } }; material: { alphaToCoverage: boolean } }>;
    shared: Record<'uA2C' | 'uFlutter' | 'uGust' | 'uSwayZ', { value: number }>;
  };
  post: { enabled: boolean };
  tier: string;
  setQuality(q: 'high' | 'medium' | 'low'): void;
  setFlags(f: { reducedMotion: boolean; reducedFlash: boolean }): void;
}

interface ForestState {
  tier: string;
  post: boolean;
  meshes: TreeMeshInfo[];
  u: { a2c: number; flutter: number; gust: number; swayZ: number };
  triangles: number;
}

const forest = (page: Page): Promise<ForestState> =>
  page.evaluate(() => {
    const r = window.__ember!.renderer as R3;
    const s = r.forest.shared;
    return {
      tier: r.tier,
      post: r.post.enabled,
      meshes: r.forest.meshes.map((m) => ({ name: m.name, visible: m.visible, count: m.count, tris: m.geometry.attributes.position.count / 3, a2c: m.material.alphaToCoverage })),
      u: { a2c: s.uA2C.value, flutter: s.uFlutter.value, gust: s.uGust.value, swayZ: s.uSwayZ.value },
      triangles: window.__ember!.info()?.triangles ?? 0,
    };
  });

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
    expect(f.u.a2c).toBe(1);
    expect(f.u.flutter, 'flutter is on at High').toBe(1);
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
    expect(drawn.some((m) => m.name.endsWith(`-${ART.TIER.low.lod[0]}`)), 'the gameplay row LOD is drawn').toBe(true);
    for (const m of f.meshes) expect(m.a2c, `${m.name} alpha-to-coverage`).toBe(false);
    expect(f.u.a2c).toBe(0);
    expect(f.u.flutter, 'no flutter on Low').toBe(0);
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
    expect(hi.u.a2c).toBe(1);
    await page.evaluate(() => (window.__ember!.renderer as R3).setQuality('low'));
    await nextFrames(page, 3);
    const lo = await forest(page);
    expect(lo.tier).toBe('low');
    expect(lo.post, 'Low renders without the multisampled composer').toBe(false);
    for (const m of lo.meshes) expect(m.a2c, `${m.name} after the switch`).toBe(false);
    expect(lo.u.a2c).toBe(0);
    expectTreeGeometry(lo);
    // And back: no stale state on the return trip.
    await page.evaluate(() => (window.__ember!.renderer as R3).setQuality('high'));
    await nextFrames(page, 3);
    const back = await forest(page);
    expect(back.meshes.every((m) => m.a2c)).toBe(true);
    expect(back.u.a2c).toBe(1);
    expect(watch.glErrors(), 'no WebGL or shader errors across the recompiles').toEqual([]);
    watch.expectClean();
  });

  test('High with reduced motion: flutter, gusts and z-orbit stay 0 across frames, and come back with the flag off', async ({ page }) => {
    const watch = new ConsoleWatch(page);
    await calmScene(page, 'high', true);
    for (let k = 0; k < 3; k++) {
      const { u } = await forest(page);
      expect(u, `frame sample ${k}`).toMatchObject({ flutter: 0, gust: 0, swayZ: 0 });
      await nextFrames(page, 2);
    }
    // Control: the same scene with the flag off turns the High motion back on, so the check above can fail.
    await page.evaluate(() => (window.__ember!.renderer as R3).setFlags({ reducedMotion: false, reducedFlash: false }));
    await nextFrames(page, 2);
    const { u } = await forest(page);
    expect(u.flutter).toBe(ART.TIER.high.flutter ? 1 : 0);
    expect(u.gust).toBe(ART.TIER.high.gusts ? 1 : 0);
    expect(u.swayZ).toBe(ART.TIER.high.swayZ ? 1 : 0);
    expect(watch.glErrors(), 'no WebGL or shader errors').toEqual([]);
    watch.expectClean();
  });
});
