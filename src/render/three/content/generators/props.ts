import { propPiece } from '../../propGeometry';
import { PROP_BOULDER, PROP_BOULDER_B, PROP_BOULDER_C, PROP_LOG, PROP_STUMP } from '../../propKinds';
import { proceduralKit } from '../kit';
import type { KitContent } from '../types';

/** The props (`kit` form): `boulder` holds its three shape variants, `log` and `stump` one piece each; `PropsView` packs them. */
export const boulderKit = (): KitContent => proceduralKit([PROP_BOULDER, PROP_BOULDER_B, PROP_BOULDER_C].map(propPiece));
export const logKit = (): KitContent => proceduralKit([propPiece(PROP_LOG)]);
export const stumpKit = (): KitContent => proceduralKit([propPiece(PROP_STUMP)]);
