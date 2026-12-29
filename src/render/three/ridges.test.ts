import { BufferAttribute, Color, Mesh, type ShaderMaterial, Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { SKY_ART } from '../../config/look/sky';
import { RENDER3D } from '../../config/look/camera';
import type { Frame } from './frame';
import { Ridges, type RidgeLight } from './ridges';

const TIER = SKY_ART.TIER;
const COLS = 160;
const ROWS = 6;

const light = (): RidgeLight => ({ sunDir: new Vector3(0.76, 0.5, 0.42).normalize(), sunCol: new Color(1, 1, 1), hemiSky: new Color(), hemiGround: new Color(), fogCol: new Color(), inscat: new Color() });

/** Just the frame fields `Ridges.update` reads (desktop calm framing). */
const frame = (tier: 'high' | 'medium' | 'low', camX = 300): Frame =>
  ({ n: 0, art: TIER[tier], camX, camY: 4, camDist: 30, aspect: 16 / 9, tanHalf: Math.tan((RENDER3D.FOV * Math.PI) / 360), frontX: -1e6 }) as unknown as Frame;

/** The saw layer's impostor-spire pass (a child of the nearest ridge mesh). */
const spires = (r: Ridges): Mesh => r.meshes[r.meshes.length - 1]!.children.find((c): c is Mesh => c instanceof Mesh)!;

/** Saw (R1 canopy impostor) tip heights above their base, from the built triangles. */
function sawTips(r: Ridges): number[] {
  const g = spires(r).geometry;
  const P = (g.getAttribute('position') as BufferAttribute).array as Float32Array;
  const n = g.drawRange.count / 3;
  const base = (COLS + 1) * ROWS;
  const out: number[] = [];
  for (let k = 0; k < n; k++) {
    const v = (base + k * 3) * 3;
    out.push((P[v + 7]! - P[v + 1]! - 3) / 1.15);
  }
  return out;
}

describe('Ridges.farCrest (sky anchor ridge per tier)', () => {
  it.each([
    ['high', 0],
    ['medium', 0],
    ['low', 1],
  ] as const)('on %s anchors the sky to the farthest ridge actually drawn (SKY_ART.RIDGES[%i])', (tier, idx) => {
    const r = new Ridges();
    r.setSeed(7);
    r.update(frame(tier), light());
    const c = r.farCrest(TIER[tier].ridges, new Vector3());
    expect(c.z).toBe(SKY_ART.RIDGES[idx]!.z);
    const mesh = r.meshes[idx]!;
    expect(mesh.visible).toBe(true);
    // Every farther layer is hidden on this tier, so no drawn ridge sits above the anchored band.
    for (let i = 0; i < idx; i++) expect(r.meshes[i]!.visible).toBe(false);
    // The anchor is the layer's mean crest: above its base, within its height range.
    expect(c.y).toBeGreaterThan(mesh.position.y);
    expect(c.y - mesh.position.y).toBeLessThan(SKY_ART.RIDGES[idx]!.hMax);
  });

  it('gives the same crest for the same seed and spot, and a different one for another seed', () => {
    const at = (seed: number): Vector3 => {
      const r = new Ridges();
      r.setSeed(seed);
      r.update(frame('high'), light());
      return r.farCrest(4, new Vector3());
    };
    expect(at(7).y).toBe(at(7).y);
    expect(at(7).y).not.toBe(at(8).y);
  });
});

describe('Ridges far saw (design spec §6)', () => {
  const tipsAt = (seed: number, camX: number): number[] => {
    const r = new Ridges();
    r.setSeed(seed);
    r.update(frame('high', camX), light());
    return sawTips(r);
  };

  it('builds the same skyline for the same seed and spot, and a different one for another seed', () => {
    expect(tipsAt(7, 300)).toEqual(tipsAt(7, 300));
    expect(tipsAt(7, 300)).not.toEqual(tipsAt(8, 300));
  });

  it.each([1, 7, 16, 22])('seed %i never stands 5 consecutive tips within ±10% of one height (no comb)', (seed) => {
    for (const camX of [0, 400, 1200]) {
      const t = tipsAt(seed, camX);
      expect(t.length).toBeGreaterThan(20);
      for (let k = 4; k < t.length; k++) {
        const th = t[k]!;
        const comb = [1, 2, 3, 4].every((d) => Math.abs(t[k - d]! - th) <= 0.1 * th);
        expect(comb, `seed ${seed} camX ${camX} tip ${k}`).toBe(false);
      }
    }
  });

  it('has occasional emergent spires well above the typical tip', () => {
    const t = [1, 7, 16, 22].flatMap((s) => tipsAt(s, 600));
    const sorted = [...t].sort((a, b) => a - b);
    const median = sorted[Math.floor(sorted.length / 2)]!;
    const spires = t.filter((h) => h > 1.6 * median).length / t.length;
    expect(spires).toBeGreaterThan(0.02);
    expect(spires).toBeLessThan(0.25);
  });
});

describe('Ridges impostor spire pass (review: coplanar blended spires)', () => {
  it('draws the spires after the ridge, in their own range, without depth writes', () => {
    const r = new Ridges();
    r.setSeed(7);
    r.update(frame('high'), light());
    const ridge = r.meshes[r.meshes.length - 1]!;
    const imp = spires(r);
    const ridgeRange = ridge.geometry.drawRange;
    const impRange = imp.geometry.drawRange;
    expect(ridgeRange.start + ridgeRange.count).toBe(COLS * (ROWS - 1) * 6);
    expect(impRange.start).toBe(COLS * (ROWS - 1) * 6);
    expect(impRange.count).toBeGreaterThan(0);
    expect((imp.material as ShaderMaterial).depthWrite).toBe(false);
    expect((ridge.material as ShaderMaterial).depthWrite).toBe(true);
    expect(imp.renderOrder).toBeGreaterThan(ridge.renderOrder);
    expect((imp.material as ShaderMaterial).uniforms).toBe(ridge.material.uniforms);
  });
});
