import { ACTOR_ART } from '../../../config/look/actors/shared';
import type { Species } from '../../../sim/species';
import type { Batch } from '../batch';
import type { ActorLook } from '../look';
import { FOX_LOOK } from '../species/motion';
import type { FollowerMotion } from './followers';
import type { FoxActor } from './fox';
import { ACTOR_C } from './parts';

/** R5b: a soft dark sprite 0.6 m behind each exposed actor, only while its family's backdrop is fading in. */
export function pushBackdrops(backdrops: Batch, fox: FoxActor, followers: FollowerMotion, looks: Readonly<Record<Species, ActorLook>>): void {
  const B = ACTOR_ART.LOOK.backdrop;
  const { feet, top, root, look: foxLook } = fox;
  const fa = foxLook.backdropA;
  if (fa > 0 && root.visible) {
    const d = B.size * Math.hypot(top.y - feet.y, FOX_LOOK.length * root.scale.x);
    backdrops.pushC(feet.x, (feet.y + top.y) / 2, feet.z - B.push, d, d, ACTOR_C.backdrop, fa, 0, 1, 0, 0);
  }
  const p = followers.pts;
  const kinds = followers.kinds;
  for (let i = 0; i + 3 < p.length; i += 4) {
    const kind = kinds[i / 4];
    const look = kind ? looks[kind] : undefined;
    if (!look || look.backdropA <= 0) continue;
    const y0 = p[i + 1] ?? 0;
    const y1 = p[i + 3] ?? 0;
    const d = B.size * 1.5 * (y1 - y0);
    backdrops.pushC(p[i] ?? 0, (y0 + y1) / 2, (p[i + 2] ?? 0) - B.push, d, d, ACTOR_C.backdrop, look.backdropA, 0, 1, 0, 0);
  }
}
