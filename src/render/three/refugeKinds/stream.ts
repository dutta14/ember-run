import { h01 } from '../frame';
import type { RefugeView } from './types';
import { STREAM_3D } from '../../../config/look/three/refuges';
import { liveColor } from '../liveColor';

export const C_SPARK = liveColor(() => STREAM_3D.C_SPARK);

/** Stream: water sparkles while it's live, and the water bloom when it banks. */
export const streamView: RefugeView<'stream'> = {
  ring: true,
  // Huddled in fours mid-stream, half-sunk at the waterline.
  perch(d, k, total, size) {
    const groups = Math.ceil(total / 4);
    const x = (d.x0 + d.x1) / 2 + ((k >> 2) - (groups - 1) / 2) * 0.62 * size * 0.6 + ((k & 3) - 1.5) * 0.12;
    return { x, y: d.waterY - 0.4 * 0.22 * size, z: STREAM_3D.HUDDLE_Z[k & 3] ?? 0, wet: true };
  },
  draw(fx, r, d, ages) {
    const id = d.id;
    const wy = d.waterY;
    const fl = fx.flags;
    if (!fl.reducedMotion && r.state !== 'failed') {
      for (let k = 0; k < 3; k++) {
        const tt = fx.time + k * 0.4;
        const cyc = Math.floor(tt / 1.2);
        const ph = (tt % 1.2) / 1.2;
        const sx = d.x0 + h01(cyc * 3 + k, id + 41) * (d.x1 - d.x0);
        const sz = (h01(cyc * 5 + k, id + 7) - 0.5) * 2;
        fx.glows.pushC(sx, wy + 0.04, sz, 0.12, 0.12, C_SPARK(), Math.sin(ph * Math.PI), 0, 2.5, 0, k);
      }
    }
    if (r.state === 'banked' && ages.bankAge < 0.6) {
      const rx = (d.x1 - d.x0) / 2 + 0.4;
      const k = ages.bankAge / 0.6;
      const ek = 1 - (1 - k) * (1 - k) * (1 - k);
      const br = rx + (3 - rx) * ek;
      fx.rings.pushC((d.x0 + d.x1) / 2, wy + 0.04, 0, br * 2, br * 2 * 0.55, C_SPARK(), (fl.reducedFlash ? 0.5 : 0.8) * (1 - k), 0, fl.reducedFlash ? 0.05 : 0.3, 1, 0);
    }
  },
};
