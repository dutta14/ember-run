import { Color } from 'three';
import { smoothstep } from '../colorMath';
import { h01 } from '../frame';
import { mouthHeight, rockAnchor, type RockAnchor } from '../../shared/rockShelter';
import type { RefugeAnchor, RefugeView } from './types';
import { ROCK_OUTCROP_3D, ROCK_REFUGE_3D, ROCK_SHELTER_3D } from '../../../config/look/three/refuges';
import { REFUGE_KINDS } from '../../../config/rules/animals';
import { PALETTE } from '../../../config/look/palette';
import { liveColor } from '../liveColor';

const C_COOL = liveColor(() => PALETTE.FIXED.coolRing);
const C_HOT = liveColor(() => PALETTE.FIXED.hotRing);
export const C_DUST = liveColor(() => ROCK_REFUGE_3D.C_DUST);
const c = new Color();
type MutableAnchor = { -readonly [K in keyof RefugeAnchor]: RefugeAnchor[K] };
const blankAnchor = (): MutableAnchor => ({ x: 0, z: 0, half: 0, rise: 0 });
const scratch: RockAnchor = blankAnchor();
/** `anchor`'s result, overwritten by the next call: every reader uses it at once (refuge rings, marker, inset). */
const anchorOut = blankAnchor();

/**
 * Rocks (M9.98 design-spec §5): the granite tor (its formation's rock kit or stand-in, `RefugeGround`; no ground ring: audit W2),
 * heat shimmer at the crack mouth that is strong and hot exactly while the rule takes open exposure (a crawl window
 * with fire near), and a grey dust ring on the worn patch in front of the mouth on landing. Bank and fail effects play at the
 * mouth (`anchor`).
 */
export const rockView: RefugeView<'rock'> = {
  ring: false,
  anchor(d) {
    rockAnchor(d, anchorOut);
    anchorOut.rise = mouthHeight(d);
    return anchorOut;
  },
  // The threshold in front of the mouth: where a crawl turns in (the slots are `planRockSlots`).
  perch(d, _k, _total, _size, t) {
    const x = (d.shelter.x0 + d.shelter.x1) / 2;
    return { x, y: t.heightAt(x), z: ROCK_OUTCROP_3D.FACE_Z + ROCK_SHELTER_3D.THRESHOLD, wet: false };
  },
  draw(fx, r, d, ages) {
    const top = d.waterY;
    const fl = fx.flags;
    const a = rockAnchor(d, scratch);
    if (r.state === 'sheltering' && !fl.reducedMotion) {
      const k = smoothstep(0.02, 0.22, r.exposure);
      c.copy(C_COOL()).lerp(C_HOT(), k);
      const alpha = 0.08 + 0.4 * k;
      const lo = d.shelter.x0 + ROCK_SHELTER_3D.EDGE;
      const w = d.shelter.x1 - ROCK_SHELTER_3D.EDGE - lo;
      const rise = mouthHeight(d) - 0.2;
      const n = fx.tier === 'high' ? 6 : 4;
      for (let i = 0; i < n; i++) {
        // A period of 2–3 s per particle: a slow waver, never a flicker.
        const tt = (fx.time / (2 + h01(i, d.id + 7)) + h01(i, d.id)) % 1;
        const x = lo + h01(i, d.id + 9) * w;
        fx.glows.pushC(x, top + 0.2 + rise * tt, ROCK_OUTCROP_3D.FACE_Z + 0.15, 0.18, 0.18, c, alpha * Math.sin(tt * Math.PI), 0, 2, 0, i);
      }
    }
    if (ages.enterAge < 0.6) {
      const k = ages.enterAge / 0.6;
      const rr = 0.6 + (REFUGE_KINDS.rock.MOUTH_W / 2 + 0.4 - 0.6) * (1 - (1 - k) * (1 - k));
      fx.rings.pushC(a.x, top + 0.03, a.z, rr * 2, rr * 2 * 0.55, C_DUST(), 0.7 * (1 - k), 0, 0.25, 1, 0);
    }
  },
};
