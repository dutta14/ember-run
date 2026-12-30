import { Box3, BoxGeometry, Mesh, Object3D } from 'three';
import { describe, expect, it } from 'vitest';
import type { RefugeDefOf } from '../../../sim/terrain';
import { fitRock } from './rockFit';
import { ROCK_OUTCROP_3D } from '../../../config/look/three/refuges';

function rock(x0: number, x1: number, foot: number, top: number): RefugeDefOf<'rock'> {
  const sx0 = Math.floor((x0 + x1) / 2) - 2;
  return { id: 1, kind: 'rock', x0, x1, bedY: foot, waterY: foot, shelter: { x0: sx0, x1: sx0 + 4 }, mass: { height: top - foot, depth: 8, seed: 1 } };
}

function fitted(def: RefugeDefOf<'rock'>): { root: Object3D; box: Box3 } {
  const root = new Object3D().add(new Mesh(new BoxGeometry(2, 1, 3).translate(5, 0.5, -1)));
  fitRock(root, def);
  root.updateMatrixWorld(true);
  return { root, box: new Box3().setFromObject(root) };
}

describe('fitRock (M9 WP-3: an authored rock refuge fitted per placement)', () => {
  it('stretches the model over the outcrop span and mass height, seated on the trail with its front at the face line and its depth the mass’s', () => {
    const { box } = fitted(rock(10, 16, 2, 4.5));
    expect(box.min.x).toBeCloseTo(10);
    expect(box.max.x).toBeCloseTo(16);
    expect(box.min.y).toBeCloseTo(2);
    expect(box.max.y).toBeCloseTo(4.5);
    expect(box.max.z).toBeCloseTo(ROCK_OUTCROP_3D.FACE_Z);
    expect(box.min.z).toBeCloseTo(ROCK_OUTCROP_3D.FACE_Z - 8);
  });

  it('gives two refuges of different size two different scales', () => {
    const a = fitted(rock(0, 6, 0, 2)).root.scale;
    const b = fitted(rock(0, 9, 0, 3)).root.scale;
    expect(b.x).toBeGreaterThan(a.x);
    expect(b.y).toBeGreaterThan(a.y);
  });

  it('fits again from scratch when the same root is placed for another refuge', () => {
    const def = rock(3, 8, 1, 2);
    const { root } = fitted(rock(0, 20, 0, 9));
    fitRock(root, def);
    root.updateMatrixWorld(true);
    const box = new Box3().setFromObject(root);
    expect(box.min.x).toBeCloseTo(3);
    expect(box.max.y).toBeCloseTo(2);
  });
});
