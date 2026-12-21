import { describe, expect, it } from 'vitest';
import { DirectionalLight, Vector3 } from 'three';
import { blobAlpha, shadowStrength, snapTexel, SunShadow, TREE_BLOB_CAP, TreeBlobs } from './shadows';

const SUN = new Vector3(0.55, 0.42, 0.72).normalize();

function fill(tier: 'high' | 'medium' | 'low', trees: number): number {
  const b = new TreeBlobs(SUN);
  b.begin(tier, 0);
  for (let i = 0; i < trees; i++) b.push(i * 3, 0, -2, 12, 0);
  b.end();
  const n = b.mesh.count;
  b.dispose();
  return n;
}

describe('tree blob shadows', () => {
  it('caps the Medium tier at its budget however many trees are in view', () => {
    expect(fill('medium', 200)).toBe(TREE_BLOB_CAP.medium);
  });

  it('draws one blob per tree under the Medium cap', () => {
    expect(fill('medium', 10)).toBe(10);
  });

  it('draws no tree blobs on High (shadow map) or Low (fox and rabbits only)', () => {
    expect(fill('high', 50)).toBe(0);
    expect(fill('low', 50)).toBe(0);
  });

  it('skips fully collapsed crowns', () => {
    const b = new TreeBlobs(SUN);
    b.begin('medium', 0);
    b.push(0, 0, -2, 12, 1);
    b.end();
    expect(b.mesh.count).toBe(0);
    expect(b.mesh.visible).toBe(false);
  });

  it('fades blob alpha from 0.38 calm to 0.22 under smoke', () => {
    expect(blobAlpha(0)).toBeCloseTo(0.38, 5);
    expect(blobAlpha(1)).toBeCloseTo(0.22, 5);
  });
});

describe('sun shadow map', () => {
  it('weakens from 0.55 calm to 0.30 at full nearness', () => {
    expect(shadowStrength(0)).toBeCloseTo(0.55, 5);
    expect(shadowStrength(1)).toBeCloseTo(0.3, 5);
  });

  it('snaps to whole texels', () => {
    expect(snapTexel(1.26, 0.1)).toBeCloseTo(1.3, 9);
    expect(snapTexel(-0.04, 0.1)).toBeCloseTo(0, 9);
  });

  it('moves the light in whole-texel steps so the map does not shimmer as the camera pans', () => {
    const light = new DirectionalLight();
    const rig = new SunShadow(light, SUN);
    const cam = light.shadow.camera;
    const texel = (cam.right - cam.left) / light.shadow.mapSize.x;
    rig.fit(10, 0, 0);
    const a = light.position.clone();
    rig.fit(10.013, 0, 0);
    const b = light.position.clone();
    const right = new Vector3().crossVectors(new Vector3(0, 1, 0), SUN).normalize();
    const steps = b.sub(a).dot(right) / texel;
    expect(Math.abs(steps - Math.round(steps))).toBeLessThan(1e-6);
    expect(light.shadow.mapSize.x).toBe(1024);
  });
});
