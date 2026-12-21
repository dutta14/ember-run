import type { RefugeDefOf } from '../../../sim/terrain';
import type { RefugeKind } from '../../../sim/types';
import { meadowView } from './meadow';
import { rockView } from './rock';
import { streamView } from './stream';
import type { RefugeView } from './types';

export type { RefugeAges, RefugeFx, RefugeView } from './types';
export type { Perch } from './perch';

/** The one place the 3D refuge layer looks up a kind. */
export const REFUGE_VIEWS: { readonly [K in RefugeKind]: RefugeView<K> } = {
  stream: streamView,
  rock: rockView,
  meadow: meadowView,
};

/** The view for `def`, typed so it takes that def. */
export function viewOf<K extends RefugeKind>(def: RefugeDefOf<K>): RefugeView<K> {
  return REFUGE_VIEWS[def.kind];
}
