import { describe, expect, it } from 'vitest';
import { PerspectiveCamera } from 'three';
import { fgAspectScale, fgGroundedZ, fgInnerEdgeNdc, fgSpansFrame, fgTrunkAlpha, fgTrunkOpacity, fgTrunkScreenScale } from './fgTrunk';
import { FG_TRUNK_3D } from '../../config/look/three/trees';

describe('foreground trunk screen clearance (M3.5 owner bug: black slab mid-screen)', () => {
  const farFox = -0.95;

  it('removes a trunk at the screen centre', () => {
    expect(fgTrunkScreenScale(0, 0.05, farFox)).toBe(0);
    expect(fgTrunkScreenScale(0.4, 0.05, farFox)).toBe(0);
  });

  it('keeps a trunk at the screen edge at full width', () => {
    expect(fgTrunkScreenScale(0.95, 0.05, farFox)).toBe(1);
    expect(fgTrunkScreenScale(-0.95, 0.05, 0.95)).toBe(1);
  });

  it('thins smoothly (no popping) as the trunk approaches the central band', () => {
    let prev = 0;
    for (let cx = 0; cx <= 1.2; cx += 0.01) {
      const k = fgTrunkScreenScale(cx, 0.05, farFox);
      expect(k).toBeGreaterThanOrEqual(prev - 1e-9);
      expect(k - prev).toBeLessThan(0.15);
      prev = k;
    }
  });

  it('never draws any part of a trunk inside the central band', () => {
    for (let cx = -1.3; cx <= 1.3; cx += 0.005) {
      for (const hw of [0.01, 0.05, 0.12]) {
        const k = fgTrunkScreenScale(cx, hw, 2);
        if (k > 0) expect(Math.abs(cx) - k * hw).toBeGreaterThanOrEqual(FG_TRUNK_3D.FG_BAND - 1e-9);
      }
    }
  });

  it('clears the fox wherever the fox is on screen', () => {
    for (let fox = -1; fox <= 1; fox += 0.05) {
      // A trunk right over the fox is always gone, even out in the edge band.
      expect(fgTrunkScreenScale(fox, 0.05, fox)).toBe(0);
      expect(fgTrunkScreenScale(fox + 0.1, 0.05, fox)).toBe(0);
    }
    // Fox near the right edge: a right-edge trunk on top of it goes, a left-edge one stays.
    expect(fgTrunkScreenScale(0.9, 0.05, 0.85)).toBe(0);
    expect(fgTrunkScreenScale(-0.9, 0.05, 0.85)).toBe(1);
  });

  it('measures the projected inner edge for the QA check', () => {
    const cam = new PerspectiveCamera(30, 16 / 9, 0.1, 500);
    cam.position.set(100, 3, 30);
    cam.lookAt(100, 3, 0);
    cam.updateMatrixWorld();
    expect(fgInnerEdgeNdc(cam, 100, 0, 5, 1)).toBe(0);
    const side = fgInnerEdgeNdc(cam, 109, 0, 5, 1);
    expect(side).toBeGreaterThan(0.6);
    expect(side).toBeLessThan(1);
    expect(fgInnerEdgeNdc(cam, 160, 0, 5, 1)).toBe(Infinity);
  });

  it('disables foreground trunks in portrait and narrow frames, fading in smoothly above aspect 1', () => {
    expect(fgAspectScale(0.55)).toBe(0);
    expect(fgAspectScale(0.99)).toBe(0);
    expect(fgAspectScale(1.0)).toBe(0);
    expect(fgAspectScale(16 / 9)).toBe(1);
    const mid = fgAspectScale(1.07);
    expect(mid).toBeGreaterThan(0);
    expect(mid).toBeLessThan(1);
  });

  it('runs a trunk past both frame edges even with the camera pulled far back over low ground', () => {
    for (const [dist, camY, aspect] of [
      [28, 3, 16 / 9],
      [70, 12, 16 / 9],
      [70, -8, 0.55],
    ] as const) {
      const cam = new PerspectiveCamera(30, aspect, 0.1, 800);
      cam.position.set(100, camY + 2, dist);
      cam.lookAt(100, camY, 0);
      cam.updateMatrixWorld();
      // Trunk planted on a hill 10 m above the camera's ground line, at the grounded depth.
      const ground = (z: number): number => camY + 10 - Math.max(0, z - 3) / 17;
      const z = fgGroundedZ(cam, 112, 5, ground);
      if (z === null) continue;
      expect(fgSpansFrame(cam, 112, ground(z) - FG_TRUNK_3D.FG_SINK, z)).toBe(true);
    }
  });

  it('never leaves a trunk base visible on the meadow (owner: floating trunk at y≈570/720)', () => {
    const cam = new PerspectiveCamera(30, 16 / 9, 0.1, 800);
    cam.position.set(100, 3, 30);
    cam.lookAt(100, 1, 0);
    cam.updateMatrixWorld();
    const ground = (z: number): number => -Math.max(0, z - 3) / 17;
    // The old fixed depth (z 5) meets the floor inside the frame: the check must flag it.
    expect(fgSpansFrame(cam, 112, ground(5) - FG_TRUNK_3D.FG_SINK, 5)).toBe(false);
    const z = fgGroundedZ(cam, 112, 5, ground);
    expect(z).not.toBeNull();
    const zz = z as number;
    expect(zz).toBeGreaterThan(5);
    expect(zz).toBeLessThan(28);
    expect(fgSpansFrame(cam, 112, ground(zz) - FG_TRUNK_3D.FG_SINK, zz)).toBe(true);
    // Continuous in the camera: a tiny dolly moves the depth a little, never a jump.
    cam.position.z = 30.05;
    cam.updateMatrixWorld();
    const z2 = fgGroundedZ(cam, 112, 5, ground) as number;
    expect(Math.abs(z2 - zz)).toBeLessThan(0.2);
  });
});

describe('foreground trunk fade (M96-9: no thin dark line)', () => {
  it('culls a trunk squeezed below a third of its width', () => {
    expect(fgTrunkAlpha(0.34, 200)).toBe(0);
  });

  it('is already translucent while half thinned and opaque from 0.65', () => {
    expect(fgTrunkOpacity(0.5)).toBeGreaterThan(0);
    expect(fgTrunkOpacity(0.5)).toBeLessThan(1);
    expect(fgTrunkOpacity(0.7)).toBe(1);
  });

  it('never draws a trunk narrower than 8 css px', () => {
    expect(fgTrunkAlpha(1, 7.9)).toBe(0);
  });

  it('fades a narrow trunk in with its on-screen width so the cull never pops', () => {
    expect(fgTrunkAlpha(1, 10)).toBeGreaterThan(0);
    expect(fgTrunkAlpha(1, 10)).toBeLessThan(fgTrunkAlpha(1, 14));
    expect(fgTrunkAlpha(1, 40)).toBe(1);
  });
});
