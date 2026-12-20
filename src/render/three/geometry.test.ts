import { BoxGeometry, Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { withOutlineNormals } from './geometry';

describe('withOutlineNormals', () => {
  it('gives every copy of a hard-edged corner the same averaged normal so the hull cannot tear', () => {
    const g = withOutlineNormals(new BoxGeometry(1, 1, 1).toNonIndexed());
    const pos = g.getAttribute('position');
    const on = g.getAttribute('outlineNormal');
    const n = new Vector3();
    for (let i = 0; i < pos.count; i++) {
      n.fromBufferAttribute(on, i);
      const corner = new Vector3(Math.sign(pos.getX(i)), Math.sign(pos.getY(i)), Math.sign(pos.getZ(i))).normalize();
      expect(n.distanceTo(corner)).toBeLessThan(1e-5);
    }
  });
});
