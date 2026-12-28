import { Color } from 'three';
import { smoulderFloor } from '../../../sim/refugeKinds';
import { REFUGE_KINDS } from '../../../config/rules/animals';
import { h01 } from '../frame';
import { floorY } from '../terrain';
import { spreadPerch } from '../../shared/perch';
import type { RefugeView } from './types';

export const C_LINE = new Color(0xe6e0d6);
export const C_WISP = new Color(0xb8b0a4);
/** design-spec §5: the outline spans z −2.2…+1.8 and draws on over 600 ms. */
export const Z0 = -2.2;
export const Z1 = 1.8;
export const DRAW_ON = 0.6;
/** 0.6 m dashes / 0.4 m gaps: one dash per metre of perimeter. */
export const DASH_M = 1;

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
    const h = Z1 - Z0;
    const y = d.waterY + 0.05;
    const perim = Math.PI * (w + h) * 0.5;
    const drawn = fx.flags.reducedMotion ? 1 : Math.min(1, ages.seenAge / DRAW_ON);
    fx.rings.pushC(midX, y, (Z0 + Z1) / 2, w, h, C_LINE, 0.6, Math.round(perim / DASH_M), 0.05 / Math.max(1, w / h), drawn, 0);

    const heat = smoulderFloor(d.burntAt, fx.simTime) / REFUGE_KINDS.meadow.SMOULDER;
    if (heat <= 0.01 || fx.flags.reducedMotion) return;
    for (let k = 0; k < 5; k++) {
      const tt = (fx.time * 0.35 + h01(k, d.id)) % 1;
      const x = d.x0 + h01(k, d.id + 3) * (d.x1 - d.x0);
      const z = Z0 + h01(k, d.id + 5) * h;
      fx.glows.pushC(x + 0.4 * tt, y + 0.1 + 1.4 * tt, z, 0.3, 0.3, C_WISP, 0.35 * heat * Math.sin(tt * Math.PI), 0, 1.5, 0, k);
    }
  },
};
