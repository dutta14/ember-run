import { BoxGeometry, ConeGeometry, IcosahedronGeometry, type BufferGeometry } from 'three';
import { FIXED } from '../../shared/palette';
import { mergeOwned } from '../geometry';
import { DEG, ico, lin, part, shape, type Shape } from './kit';
import type { ActorBuilder, Limb } from './types';

const C = {
  rabbit: lin(FIXED.rabbit),
  belly: lin(FIXED.rabbitBelly),
  haunch: lin(0xcdbda4),
  ear: lin(FIXED.rabbitEar),
  puff: lin(FIXED.rabbitTail),
  nose: lin(0xc98a80),
  ink: lin(0x1a120d),
};

function rabbitBody(): Shape {
  return shape([
    part(ico(), 0.15, 0.1, 0.09, 0, 0.12, 0, (_x, _y, _z, _nx, ny) => (ny < -0.4 ? C.belly : C.rabbit)),
    part(ico(0), 0.07, 0.06, 0.04, -0.07, 0.08, 0.06, C.haunch),
    part(ico(0), 0.07, 0.06, 0.04, -0.07, 0.08, -0.06, C.haunch),
    part(ico(), 0.085, 0.08, 0.075, 0.12, 0.21, 0, (_x, y) => (y < -0.5 ? C.belly : C.rabbit)),
    part(new IcosahedronGeometry(0.015, 0), 1, 1, 1, 0.17, 0.22, 0.05, C.ink),
    part(new IcosahedronGeometry(0.015, 0), 1, 1, 1, 0.17, 0.22, -0.05, C.ink),
    part(new IcosahedronGeometry(0.012, 0), 1, 1, 1, 0.2, 0.2, 0, C.nose),
    part(ico(0), 0.05, 0.05, 0.05, -0.15, 0.15, 0, C.puff),
    part(new BoxGeometry(0.03, 0.06, 0.03), 1, 1, 1, 0.08, 0.03, 0.03, C.haunch),
    part(new BoxGeometry(0.03, 0.06, 0.03), 1, 1, 1, 0.08, 0.03, -0.03, C.haunch),
  ]);
}

/** One ear, base at the origin, pointing +y; inner (+x) face pink. */
function rabbitEar(): BufferGeometry {
  return mergeOwned([part(new ConeGeometry(0.025, 0.14, 4), 1, 1, 0.45, 0, 0.07, 0, (x) => (x > 0.008 ? C.ear : C.rabbit))]);
}

const ears = (): Limb => ({
  geo: rabbitEar(),
  hull: null,
  anchors: [
    [0.1, 0.27, 0.03],
    [0.1, 0.27, -0.03],
  ],
  pose: (i, p, out) => {
    out.set(i === 0 ? 0.12 : -0.12, 0, (i === 0 ? 20 : 10) * DEG + p.ear);
  },
});

/** The M1–M3.7 rabbit, unchanged. */
export const rabbit: ActorBuilder = {
  body: rabbitBody,
  limbs: () => [ears()],
  scale: 1,
  hop: 0.12,
  squash: true,
  lanes: [0.3, -0.3, 0.5, -0.1, 0.2, -0.4],
  top: 0.3,
  foldDrop: 0,
};
