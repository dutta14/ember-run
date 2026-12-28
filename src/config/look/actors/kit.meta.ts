import { defineMeta } from '../../meta';
import type { KIT_3D } from './kit';

export const KIT_3D_META = defineMeta<typeof KIT_3D>('kit3d', {
  GLINT: { label: 'Glint', kind: 'color' },
});
