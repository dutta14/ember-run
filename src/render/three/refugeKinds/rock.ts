import { Color } from 'three';
import { FIXED } from '../../shared/palette';
import { h01 } from '../frame';
import { rockPerch } from '../../shared/perch';
import { rockOutcropGeometry } from './rockOutcrop';
import type { RefugeView } from './types';

const C_COOL = new Color(FIXED.coolRing);
const C_HOT = new Color(FIXED.hotRing);
const C_DUST = new Color(0x9a968c);
const c = new Color();

const smooth = (a: number, b: number, x: number): number => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

/**
 * Rocks: the granite outcrop with the cool light column over it (no ground ring: audit W2), heat shimmer over
 * it that warms with exposure, and a grey dust ring on landing.
 */
export const rockView: RefugeView<'rock'> = {
  column: true,
  ring: false,
  ground: rockOutcropGeometry,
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
      c.copy(C_COOL).lerp(C_HOT, 0.22 + 0.78 * smooth(0.04, 0.22, r.exposure));
      const a = 0.15 + 0.35 * smooth(0.04, 0.22, r.exposure);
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
      fx.rings.pushC(midX, top + 0.03, 0, rr * 2, rr * 2 * 0.55, C_DUST, 0.7 * (1 - k), 0, 0.25, 1, 0);
    }
  },
};
