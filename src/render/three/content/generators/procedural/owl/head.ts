import { CircleGeometry, Color, ConeGeometry, SphereGeometry, type BufferGeometry } from 'three';
import { ACTOR_ART } from '../../../../../../config/look/actors/shared';
import { DEG, fluff, hash3, lin, part, shape, type Painter, type Shape } from '../../../../species/kit';
import { OWLET_3D, OWLET_COLORS_3D } from '../../../../../../config/look/actors/owlet';
import { PALETTE } from '../../../../../../config/look/palette';

/**
 * The owls' shared plumage and head (M9.985 WP-1): the owlet and the parent owl both draw this head, so it lives
 * beside them rather than in either. Painters read the colours set by the last `owlColors()` call.
 */
const OL = ACTOR_ART.OWLET_LOOK;
const OW = ACTOR_ART.OWL_WING;
/** Filled from config each time the actor is built (decision 28), so a live edit shows on the next build. */
export function owletColors() {
  return {
    // M4.5 art review N7: grey-brown down (#7a6a58), not cream, so the pale facial disc and dark eyes carry the read.
    belly: lin(OWLET_COLORS_3D.belly),
    buff: lin(OWLET_COLORS_3D.buff),
    crown: lin(OWLET_COLORS_3D.crown),
    bar: lin(OWLET_COLORS_3D.bar),
    // M96-10: a paler disc (L* 86) is the lightest mass on the bird.
    disc: lin(OL.disc),
    rim: lin(OWLET_COLORS_3D.rim),
    pupil: lin(OWLET_COLORS_3D.pupil),
    glint: lin(OWLET_COLORS_3D.glint),
    beak: lin(OWLET_COLORS_3D.beak),
    beakLo: lin(OWLET_COLORS_3D.beakLo),
    feet: lin(OWLET_COLORS_3D.feet),
    back: lin(PALETTE.FIXED.owlBack),
    backBar: lin(OWLET_COLORS_3D.backBar),
    under: lin(OWLET_COLORS_3D.under),
    tuft: lin(OL.tuftCol),
    edge: lin(OW.edge),
    primary: lin(OW.primary),
    tip: lin(OW.tip),
  };
}
let C: ReturnType<typeof owletColors>;

/** Fill the colours from config (decision 28) for this build, and return them for the caller's own painters. */
export function owlColors(): ReturnType<typeof owletColors> {
  C = owletColors();
  return C;
}
const tmp = new Color();

/** The 3-band down gradient (O4): light belly → buff → darker crown, with soft hashed mottling. */
export const down =
  (lo: Color, mid: Color, hi: Color, mottle: number, salt: number): Painter =>
  (x, y, z, nx) => {
    const t = Math.min(1, Math.max(0, (y + 0.2) / 1.1));
    tmp.copy(lo).lerp(mid, Math.min(1, t * 2)).lerp(hi, Math.max(0, t * 2 - 1));
    // Pale front (breast) fading round to the flanks.
    if (nx > 0.2 && y < 0.5) tmp.lerp(lo, Math.min(1, (nx - 0.2) * 1.5) * 0.6);
    const h = hash3(x, y, z, salt);
    tmp.multiplyScalar(1 + (h - 0.5) * 0.16 - (h > 1 - mottle ? 0.18 : 0));
    return tmp.clone();
  };

/** A shallow dome whose pole faces +x (a facial disc), unit radius. */
const dome = (): BufferGeometry => new SphereGeometry(1, 8, 3, 0, Math.PI * 2, 0, Math.PI / 2);
/** Pale disc fading to the dark rim at its edge (painted, so the ring costs no triangles). */
// M96-10: a thinner rim ramp, so the pale face is larger.
const discPaint: Painter = (_x, y) => tmp.copy(C.rim).lerp(C.disc, Math.min(1, Math.max(0, (y - OL.rim[0]) / OL.rim[1]))).clone();
/** A low-poly ball (`w`×`h` segments) for small fluffy parts, cheaper than ico(1). */
export const ball = (w: number, h: number): BufferGeometry => new SphereGeometry(1, w, h);

/** Head parts, pivot at the neck (O1: 0.16 wide × 0.10 tall, flat on top; O3 face plate, eyes, beak). */
export function headParts(s: number, salt: number): BufferGeometry[] {
  const parts = [
    part(fluff(ball(8, 4), 0.07, 0, salt), 0.072 * s, 0.06 * s, 0.083 * s, 0, 0.045 * s, 0, down(C.belly, C.buff, C.crown, 0.3, salt)),
    // P12: a shallow pale face plate with a dark rim (the ringed disc reads "owl" at 1×). The dome's pole is +y and
    // `part` scales before it turns it to face +x, so its x scale is the plate's height and its y scale its depth.
    part(dome(), OL.discR[0] * OWLET_3D.FACE_PLATE[0] * s, OWLET_3D.FACE_DEPTH * s, OL.discR[1] * OWLET_3D.FACE_PLATE[1] * s, 0.05 * s, 0.042 * s, 0, discPaint, 0, 0, -90 * DEG),
    // Hooked upper beak, pointing down and forward.
    part(new ConeGeometry(0.011 * s, 0.028 * s, 3), 1, 1, 1, 0.083 * s, 0.026 * s, 0, C.beak, 0, 0, 156 * DEG),
  ];
  for (const side of [1, -1] as const) {
    const ry = (90 - 24 * side) * DEG;
    const ex = 0.076 * s;
    const ez = OL.eyeZ * side * s;
    // Big dark eyes (owlet chicks read by their black eyes and the catchlight, not an iris ring).
    parts.push(part(new CircleGeometry(OL.pupilR * s, 9), 1, 1, 1, ex + 0.006 * s, 0.05 * s, ez + 0.002 * side * s, C.pupil, 0, ry, 0));
    parts.push(part(new CircleGeometry(0.012 * s, 5), 1, 1, 1, ex + 0.01 * s, 0.063 * s, ez + 0.008 * side * s, C.glint, 0, ry, 0));
    // Ear tufts: M96-10 taller, darker and splayed 26° so the tips clear the crown and the head reads as two points.
    parts.push(part(new ConeGeometry(OL.tuft[0] * s, OL.tuft[1] * s, 3), 1, 1, 0.6, 0.01 * s, OL.tuftY * s, 0.045 * side * s, C.tuft, OL.tuftSplay * side * DEG, 0, 8 * DEG));
  }
  return parts;
}

/** Head geometry and hull, pivot at the neck. */
export const head = (s: number, salt: number): Shape => shape(headParts(s, salt));

/** The lower mandible's parts, about its hinge: a small cone that swings open on a call (O6). */
export function lowerBeakParts(s: number): BufferGeometry[] {
  return [part(new ConeGeometry(0.008 * s, 0.017 * s, 3), 1, 1, 1, 0.002 * s, -0.008 * s, 0, C.beakLo, 0, 0, 160 * DEG)];
}
