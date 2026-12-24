import { describe, expect, it } from 'vitest';
import { World } from '../../sim/world';
import { CameraRig } from './rig';

describe('CameraRig.projectToScreen', () => {
  it('projects the camera target to the centre of the view, in input order, in CSS px', () => {
    const rig = new CameraRig();
    rig.resize(800, 600);
    rig.place(rig.zoomS.value, rig.anchorS.value, 0);
    rig.update(0, 'paused', false, true);
    const [c, left, behind] = rig.projectToScreen([
      [rig.tx, rig.ty, 0],
      [rig.left, rig.ty, 0],
      [rig.tx, rig.ty, rig.dist * 2],
    ]);
    expect(Math.abs(c!.x - 400)).toBeLessThan(1);
    expect(Math.abs(c!.y - 300)).toBeLessThan(1);
    expect(c!.depth).toBeGreaterThan(-1);
    expect(c!.depth).toBeLessThan(1);
    expect(left!.x).toBeLessThan(c!.x);
    expect(behind!.depth).toBeGreaterThan(1);
  });
});

describe('CameraRig.snap (M5 settle)', () => {
  it('is idempotent: snapping an already-settled camera changes nothing', () => {
    const w = new World({ seed: 7 });
    const rig = new CameraRig();
    rig.resize(800, 600);
    const state = () => {
      rig.update(0, 'paused', false, true);
      rig.camera.updateMatrixWorld();
      return { x: rig.tx, y: rig.ty, zoom: rig.zoomS.value, anchor: rig.anchorS.value, m: [...rig.camera.matrixWorld.elements] };
    };
    rig.snap(w.fox.x, w.terrain);
    const once = state();
    rig.snap(w.fox.x, w.terrain);
    expect(state()).toEqual(once);
  });
});
