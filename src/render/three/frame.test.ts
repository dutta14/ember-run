import { describe, expect, it } from 'vitest';
import { PerspectiveCamera, Vector3 } from 'three';
import { fgTrunkScale, stripX } from './frame';
import { FRAME_3D } from '../../config/look/three/scene';

describe('foreground trunk clearance (M3 QA bug b)', () => {
  it('projects a near-camera point onto the strip the way the camera sees it', () => {
    const cam = new PerspectiveCamera(30, 16 / 9, 0.1, 500);
    cam.position.set(100, 0, 30);
    cam.lookAt(100, 0, 0);
    cam.updateMatrixWorld();
    const f = { camX: 100, camDist: 30 };
    const trunk = new Vector3(112, 0, 6).project(cam);
    const onStrip = new Vector3(stripX(f, 112, 6), 0, 0).project(cam);
    expect(onStrip.x).toBeCloseTo(trunk.x, 5);
  });

  it('removes a trunk that would sit over the fox while the camera holds ahead of it', () => {
    // Screenshot 05: the camera leads the fox and a trunk in front lands on the fox's screen position.
    const f = { camX: 990, camDist: 28 };
    const foxX = 975;
    const x = 978.5;
    expect(Math.abs(stripX(f, x, 6) - foxX)).toBeLessThan(FRAME_3D.FG_FOX_CLEAR);
    expect(fgTrunkScale(stripX(f, x, 6), foxX)).toBe(0);
  });

  it('keeps trunks well clear of the fox at full width and thins them smoothly in between', () => {
    expect(fgTrunkScale(500 + FRAME_3D.FG_FOX_CLEAR + FRAME_3D.FG_FOX_RAMP + 1, 500)).toBe(1);
    expect(fgTrunkScale(500 - FRAME_3D.FG_FOX_CLEAR - FRAME_3D.FG_FOX_RAMP - 1, 500)).toBe(1);
    const mid = fgTrunkScale(500 + FRAME_3D.FG_FOX_CLEAR + FRAME_3D.FG_FOX_RAMP / 2, 500);
    expect(mid).toBeGreaterThan(0);
    expect(mid).toBeLessThan(1);
    let prev = 0;
    for (let d = 0; d <= FRAME_3D.FG_FOX_CLEAR + FRAME_3D.FG_FOX_RAMP; d += 0.5) {
      const s = fgTrunkScale(500 + d, 500);
      expect(s).toBeGreaterThanOrEqual(prev);
      prev = s;
    }
  });
});
