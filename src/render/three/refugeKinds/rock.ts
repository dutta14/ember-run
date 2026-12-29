import { Color } from 'three';
import { smoothstep } from '../colorMath';
import { h01 } from '../frame';
import { rockPerch } from '../../shared/perch';
import type { RefugeView } from './types';
import { ROCK_REFUGE_3D } from '../../../config/look/three/refuges';
import { PALETTE } from '../../../config/look/palette';
import { liveColor } from '../liveColor';

const C_COOL = liveColor(() => PALETTE.FIXED.coolRing);
const C_HOT = liveColor(() => PALETTE.FIXED.hotRing);
export const C_DUST = liveColor(() => ROCK_REFUGE_3D.C_DUST);
const c = new Color();

/**
 * Rocks: the granite outcrop (the `refuge-rock` content, `RefugeGround`; no ground ring: audit W2), heat shimmer over
 * it that warms with exposure, and a grey dust ring on landing.
 */
export const rockView: RefugeView<'rock'> = {
  ring: false,
  // Crouched on the boulder tops (the sim surface), kept off the 1 m ramps between blocks.
  perch(d, k, total, _size, t, foxX) {
    const p = rockPerch(d, k, total, foxX);
    return { x: p.x, y: p.y ?? t.heightAt(p.x), z: p.z, wet: false };
  },
  draw(fx, r, d, ages) {
    const top = d.waterY;
    const midX = (d.x0 + d.x1) / 2;
    const fl = fx.flags;
    if (r.state === 'sheltering' && !fl.reducedMotion) {
      // design-spec §4: tint toward the hot ring by 0.22·smoothstep(0.04, 0.22, exposure).
      c.copy(C_COOL()).lerp(C_HOT(), 0.22 + 0.78 * smoothstep(0.04, 0.22, r.exposure));
      const a = 0.15 + 0.35 * smoothstep(0.04, 0.22, r.exposure);
      for (let k = 0; k < 6; k++) {
        const tt = (fx.time * 0.5 + h01(k, d.id) ) % 1;
        const x = d.x0 + 0.5 + h01(k, d.id + 9) * (d.x1 - d.x0 - 1);
        const z = (h01(k, d.id + 13) - 0.5) * 2.4;
        fx.glows.pushC(x, top + 0.2 + 1.6 * tt, z, 0.18, 0.18, c, a * Math.sin(tt * Math.PI), 0, 2, 0, k);
      }
    }
    if (ages.enterAge < 0.6) {
      const k = ages.enterAge / 0.6;
      const rr = 0.6 + 1.6 * (1 - (1 - k) * (1 - k));
      fx.rings.pushC(midX, top + 0.03, 0, rr * 2, rr * 2 * 0.55, C_DUST(), 0.7 * (1 - k), 0, 0.25, 1, 0);
    }
  },
};
