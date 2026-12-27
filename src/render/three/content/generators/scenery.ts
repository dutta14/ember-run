import { fgTrunkGeometry } from '../../fgTrunkGeometry';
import { buildShrubGeometry, buildTuftGeometry } from '../../terrain/understoreyGeometry';
import { proceduralKit } from '../kit';
import type { KitContent } from '../types';

/** Scenery pieces (`kit` form): the understorey's shrub and grass tuft, the backdrop's foreground trunk. */
export const shrubKit = (): KitContent => proceduralKit([buildShrubGeometry()]);
export const tuftKit = (): KitContent => proceduralKit([buildTuftGeometry()]);
export const trunkKit = (): KitContent => proceduralKit([fgTrunkGeometry()]);
