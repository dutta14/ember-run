import { Color, OctahedronGeometry, type BufferGeometry } from 'three';
import { ACTOR_ART } from '../../../config/art/actors';
import { FIXED } from '../../shared/palette';
import { mergeOwned } from '../geometry';
import { DEG, eye, ico, lin, loft, part, shape, smooth, type LoftPainter, type Shape } from './kit';
import type { ActorBuilder, Limb } from './types';

/**
 * M4.5 A7: the cottontail (actor-fidelity-spec §5.2), rabbit-local units (feet y 0, facing +x).
 * A lofted pear body (haunch mass at the rear, a short neck), an agouti coat (darker ticked back, warm
 * flank, cream belly), long ears with a dark rim and pink inner, a white scut and a big eye with a catchlight.
 */
const C = {
  back: lin(0x8a725a),
  // Art review A7: flank L −10% so it separates from the cream halo/backdrop in fire.
  flank: lin(0xa08a70),
  belly: lin(FIXED.rabbitBelly),
  cream: lin(0xefe6d8),
  rim: lin(0x3a2e24),
  earIn: lin(0xe7b7a8),
  scut: lin(0xfbf6ee),
  nose: lin(0xb48e88),
  eye: lin(0x1c120c),
  ring: lin(0xe9dcc4),
  foot: lin(0xa48c70),
};

const tmp = new Color();

/** Agouti: ticked dark back → warm flank → cream belly, blended by the surface normal. */
const coat: LoftPainter = (_x, _y, _z, _nx, ny) => {
  tmp.copy(C.flank).lerp(C.back, smooth(0.2, 0.85, ny));
  return tmp.lerp(C.belly, smooth(-0.2, -0.65, ny));
};

/** Head: the flank colour with a cream muzzle and eye area underneath. */
const headCoat: LoftPainter = (x, _y, _z, _nx, ny) => {
  coat(x, 0, 0, 0, ny, 0, 0);
  return tmp.lerp(C.cream, smooth(-0.1, -0.6, ny) * 0.8 + smooth(0.17, 0.215, x) * 0.35);
};

function rabbitBody(): Shape {
  // Spine rings [x, y, z, vertical radius, depth radius]: scut end → haunch → shoulder → neck.
  const body = loft(
    [
      [-0.16, 0.12, 0, 0.035, 0.035],
      [-0.135, 0.13, 0, 0.085, 0.08],
      [-0.075, 0.135, 0, 0.1, 0.095],
      [-0.005, 0.135, 0, 0.085, 0.078],
      [0.055, 0.16, 0, 0.068, 0.062],
      [0.09, 0.195, 0, 0.05, 0.048],
    ],
    7,
    coat,
    0.07,
  );
  const head = loft(
    [
      [0.075, 0.215, 0, 0.045, 0.045],
      [0.11, 0.222, 0, 0.066, 0.056],
      [0.15, 0.215, 0, 0.06, 0.052],
      [0.19, 0.2, 0, 0.042, 0.036],
      [0.212, 0.193, 0, 0.02, 0.018],
    ],
    7,
    headCoat,
    0.04,
  );
  const parts: BufferGeometry[] = [
    body,
    head,
    // White scut, cocked up at the rump.
    part(ico(0), 0.05, 0.05, 0.045, -0.172, 0.175, 0.012, C.scut),
    part(new OctahedronGeometry(0.014, 0), 1, 0.8, 1.1, 0.214, 0.197, 0, C.nose),
    // Long hind feet flat on the ground (the fore paws stay tucked inside the chest silhouette).
    part(ico(0), 0.065, 0.022, 0.026, -0.07, 0.022, 0.06, C.foot),
    part(ico(0), 0.065, 0.022, 0.026, -0.07, 0.022, -0.06, C.foot),
  ];
  // Big dark eye (0.04 u) with a cream ring and catchlight, both sides so the turn-around reads.
  for (const side of [1, -1] as const) parts.push(...eye(0.142, 0.232, 0.05 * side, side, 0.04, 0.034, C.eye, { ring: C.ring, tilt: 8 * DEG }));
  return shape(parts);
}

/** One ear, base at the origin, pointing +y: agouti back, pink inner (+x) face, dark rim at the tip. */
function rabbitEar(): BufferGeometry {
  const paint: LoftPainter = (_x, _y, _z, nx, _ny, _nz, t) => {
    tmp.copy(C.flank).lerp(C.earIn, smooth(0.2, 0.6, nx) * smooth(0.95, 0.6, t));
    return tmp.lerp(C.rim, smooth(0.72, 0.92, t));
  };
  return mergeOwned([
    loft(
      [
        [0, 0, 0, 0.016, 0.012],
        [0, 0.05, 0, 0.028, 0.011],
        [0, 0.11, 0, 0.026, 0.01],
        [0, 0.15, 0, 0.015, 0.008],
        [0, 0.168, 0, 0.004, 0.004],
      ],
      5,
      paint,
      0.03,
    ),
  ]);
}

const ears = (): Limb => ({
  geo: rabbitEar(),
  hull: null,
  anchors: [
    [0.105, 0.26, 0.022],
    [0.1, 0.26, -0.022],
  ],
  // Upright and a little back at rest; laid back along the spine at a run (half-bound), the far ear trailing more.
  pose: (i, p, out) => {
    out.set(i === 0 ? 0.14 : -0.14, 0, -(i === 0 ? 8 : 14) * DEG + p.ear - 38 * DEG * p.stride);
  },
});

export const rabbit: ActorBuilder = {
  body: rabbitBody,
  limbs: () => [ears()],
  scale: 1,
  cadence: ACTOR_ART.MOTION.cadence.rabbit,
  air: ACTOR_ART.MOTION.air.rabbit,
  hop: 0.12,
  squash: true,
  lanes: [0.3, -0.3, 0.5, -0.1, 0.2, -0.4],
  top: 0.3,
  foldDrop: 0,
  look: { contour: 'small', coat: FIXED.rabbit, length: 0.38, lift: ACTOR_ART.LOOK.liftBy.rabbit, senseW: 0.6 },
};
