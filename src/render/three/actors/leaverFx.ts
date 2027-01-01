import { EXIT_3D } from '../../../config/look/actors/exit';
import { SHAKE_3D } from '../../../config/look/actors/shake';
import type { ActorFx } from '../actorsFx';
import { smoothstep } from '../colorMath';
import { h01 } from '../frame';
import { DEG } from '../species/kit';
import type { Leaver } from './leavers';
import type { Placement } from './parts';

/** One shake's droplet spray (`SHAKE_3D.drops`). */
export type DropSpec = (typeof SHAKE_3D.drops)[keyof typeof SHAKE_3D.drops];

/**
 * Fling the droplets due `t` s into a shake (design §2, §3): `N` spread evenly over `FROM`–`TO`, alternately to either
 * side of the body (yaw `yaw`) at its centre (`x`, `y`, `z`), run along it over `len` from front to back, speeds in m/s
 * at `S` world units a metre. `done` were flung before; returns the new count. The shared pool drops what it can't hold.
 */
export function spray(fxs: ActorFx, d: DropSpec, t: number, done: number, seed: number, x: number, y: number, z: number, yaw: number, len: number, S: number): number {
  const due = Math.floor(d.N * Math.min(1, Math.max(0, (t - d.FROM) / Math.max(Number.EPSILON, d.TO - d.FROM))));
  const fx = Math.cos(yaw);
  const fz = -Math.sin(yaw);
  for (let i = done; i < due; i++) {
    const side = i % 2 === 0 ? 1 : -1;
    const sp = side * S * (d.V0 + (d.V1 - d.V0) * h01(seed, i));
    const along = len * (0.5 - i / Math.max(1, d.N - 1));
    fxs.add('droplet', x + fx * along, y, z + fz * along, d.LIFE, -fz * sp, S * d.UP * (0.5 + h01(seed, i + d.N)), fx * sp);
  }
  return Math.max(done, due);
}

/**
 * Design §1.6: whether `l` glances back, picked in spawn order (replays repeat): `h01(id)` under `SHARE`, at most `MAX`
 * of its refuge, never an owlet. Its start is `FROM`–`TO` s into its walk. The salt has the studio's stage animal (id 7)
 * glance, so its walk-off shows the look.
 */
export function pickGlance(l: Leaver, others: readonly Leaver[]): void {
  const G = EXIT_3D.glance;
  let n = 0;
  for (const o of others) if (o !== l && o.refugeId === l.refugeId && !Number.isNaN(o.glanceIn)) n++;
  l.glanceIn = l.kind !== 'owlet' && n < G.MAX && h01(l.id, 43) < G.SHARE ? G.FROM + (G.TO - G.FROM) * h01(l.id, 59) : Number.NaN;
}

/** 0 → 1 → 0: up over `a`, held `b`, down over `c` (s), `u` s from its start. */
function glanceEnv(u: number, a: number, b: number, c: number): number {
  if (u <= 0 || u >= a + b + c) return 0;
  return u < a ? smoothstep(0, a, u) : u < a + b ? 1 : 1 - smoothstep(a + b, a + b + c, u);
}

/**
 * Design §1.6: a glancing leaver's head turns toward the fox (`foxX`, `foxZ`), clamped to `YAW`, `walkT` s into its
 * walk; a deer lifts its head too, over its halt. Reduced motion: one slower glance. Adds to `o`'s head channels.
 */
export function glance(l: Leaver, walkT: number, reduced: boolean, foxX: number, foxZ: number, o: Placement): void {
  if (Number.isNaN(l.glanceIn)) return;
  const G = EXIT_3D.glance;
  const D = G.deer;
  const u = walkT - l.glanceIn;
  const deer = l.kind === 'deer';
  const k = reduced ? glanceEnv(u, G.RM_IN, G.RM_HOLD, G.RM_OUT) : deer ? glanceEnv(u, D.EASE, D.LOOK, D.EASE) : glanceEnv(u, G.IN, G.HOLD, G.OUT);
  if (k <= 0) return;
  const want = Math.atan2(-(foxZ - o.z), foxX - o.x);
  const rel = ((((want - o.yaw + Math.PI) % (2 * Math.PI)) + 2 * Math.PI) % (2 * Math.PI)) - Math.PI;
  const max = G.YAW * DEG;
  o.headYaw += k * Math.min(max, Math.max(-max, rel));
  if (deer) o.headPitch += k * D.UP * DEG;
}

/**
 * Design §1.9: an ash puff where a walking leaver's foot comes down (a rabbit's hind landing, every other deer step),
 * at most `MAX` live per animal. `on` is its feet's plant state this frame (1 planted); `age` its clock. The feet are
 * tracked every frame; a puff only when `emit` (walking, High and Medium, never under reduced motion).
 */
export function puffs(fxs: ActorFx, l: Leaver, on: ArrayLike<number>, age: number, x: number, y: number, z: number, S: number, emit: boolean): void {
  const P = EXIT_3D.puff;
  let feet = 0;
  let down = 0;
  for (let i = 0; i < on.length; i++) {
    if (on[i] !== 1) continue;
    feet |= 1 << i;
    if (!(l.feet & (1 << i))) down |= 1 << i;
  }
  l.feet = feet;
  if (!down || !emit) return;
  // The rabbit's hop lands on its hind feet (legs 2, 3); a deer puffs on every other touchdown.
  if (l.kind === 'rabbit' && !(down & 0b1100)) return;
  if (l.kind === 'deer' && l.steps++ % 2 !== 0) return;
  let slot = -1;
  for (let i = 0; i < l.puffs.length; i++) if (age - (l.puffs[i] ?? 0) >= P.LIFE && slot < 0) slot = i;
  if (slot < 0) return;
  if (fxs.add('ash', x, y, z, P.LIFE, P.W * S, P.RISE * S)) l.puffs[slot] = age;
}
