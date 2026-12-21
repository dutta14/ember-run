import type { TextKey } from '../copy';
import type { RefugeKind } from '../sim/types';
import type { IconName } from './icons';

export interface RefugePill {
  readonly kind: RefugeKind;
  readonly icon: IconName;
  readonly label: TextKey;
  readonly sr: TextKey;
}

/** design-spec §7: the shape tells the kind; the colour (cool ring) stays "refuge" for all of them. */
export const REFUGE_PILLS: Readonly<Record<RefugeKind, RefugePill>> = {
  stream: { kind: 'stream', icon: 'droplet', label: 'hud.nextRefuge', sr: 'hud.nextRefuge.sr' },
  rock: { kind: 'rock', icon: 'rock', label: 'hud.nextRefuge.rock', sr: 'hud.nextRefuge.rock.sr' },
  // Never shown today (copy.md §8: no distance pill for burnt ground); kept so the table is total.
  meadow: { kind: 'meadow', icon: 'meadow', label: 'refuge.meadow.name', sr: 'refuge.meadow.name' },
};
