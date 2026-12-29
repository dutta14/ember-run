import { smoulderFloor } from '../../../sim/refugeKinds';
import { REFUGE_KINDS } from '../../../config/rules/animals';
import { h01 } from '../frame';
import { floorY } from '../terrain';
import { spreadPerch } from '../../shared/perch';
import type { RefugeView } from './types';
import { MEADOW_3D } from '../../../config/look/three/refuges';
import { liveColor } from '../liveColor';

export const C_LINE = liveColor(() => MEADOW_3D.C_LINE);
export const C_WISP = liveColor(() => MEADOW_3D.C_WISP);

/** Burnt ground: a dashed outline (the player's own safe ground) and fading smoulder wisps. */
export const meadowView: RefugeView<'meadow'> = {
  ring: false,
  // Crouched on the ash, spread over the span.
  perch(d, k, total, _size, t, foxX) {
    const p = spreadPerch(d.x0 + 0.5, d.x1 - 0.5, k, total, foxX);
    return { x: p.x, y: floorY(t, p.x, p.z), z: p.z, wet: false };
  },
  draw(fx, r, d, ages) {
    if (r.state === 'failed') return;
    const midX = (d.x0 + d.x1) / 2;
    const w = d.x1 - d.x0 + 1;
    const h = MEADOW_3D.Z1 - MEADOW_3D.Z0;
    const y = d.waterY + 0.05;
    const perim = Math.PI * (w + h) * 0.5;
    const drawn = fx.flags.reducedMotion ? 1 : Math.min(1, ages.seenAge / MEADOW_3D.DRAW_ON);
    fx.rings.pushC(midX, y, (MEADOW_3D.Z0 + MEADOW_3D.Z1) / 2, w, h, C_LINE(), 0.6, Math.round(perim / MEADOW_3D.DASH_M), 0.05 / Math.max(1, w / h), drawn, 0);

    const heat = smoulderFloor(d.burntAt, fx.simTime) / REFUGE_KINDS.meadow.SMOULDER;
    if (heat <= 0.01 || fx.flags.reducedMotion) return;
    for (let k = 0; k < 5; k++) {
      const tt = (fx.time * 0.35 + h01(k, d.id)) % 1;
      const x = d.x0 + h01(k, d.id + 3) * (d.x1 - d.x0);
      const z = MEADOW_3D.Z0 + h01(k, d.id + 5) * h;
      fx.glows.pushC(x + 0.4 * tt, y + 0.1 + 1.4 * tt, z, 0.3, 0.3, C_WISP(), 0.35 * heat * Math.sin(tt * Math.PI), 0, 1.5, 0, k);
    }
  },
};
