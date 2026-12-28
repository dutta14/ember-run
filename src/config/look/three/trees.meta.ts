import { defineMeta } from '../../meta';
import type { BACKDROP_3D, BACKDROP_ROWS_3D, FG_TRUNK_3D, FG_TRUNK_GEOMETRY_3D, BUILDER_3D, CONIFER_3D, TREE_MATERIAL_3D, TREE_SPECIES_3D, TREES_3D } from './trees';

export const BACKDROP_3D_META = defineMeta<typeof BACKDROP_3D>('backdrop3d', {
  C_EMIT: { label: 'C emit', kind: 'color' },
});

export const BACKDROP_ROWS_3D_META = defineMeta<typeof BACKDROP_ROWS_3D>('backdropRows3d', {
  DENSE: { label: 'Dense', range: [0.325, 1.3] },
  FINE: { label: 'Fine', range: [0.35, 1.4] },
  KEEP_DENSE: { label: 'Keep dense', range: [0.5, 2] },
  KEEP: { label: 'Keep', range: [0.31, 1.24] },
  KEEP_THIN: { label: 'Keep thin', range: [0.2, 0.8] },
  THIN_BAND: { label: 'Thin band', range: [0.06, 0.24] },
  EDGE_BAND: { label: 'Edge band', range: [0.04, 0.16] },
  WARM: { label: 'Warm', range: [4, 16] },
  CELL_MARGIN: { label: 'Cell margin', range: [1.5, 6] },
  MAX_GAP: { label: 'Max gap', range: [1.1, 4.4] },
  BLOCK: { label: 'Block', range: [3, 12] },
  BLOCK_MAX: { label: 'Block max', range: [2, 8] },
  TWIN_UP: { label: 'Twin up', range: [0.555, 2.22] },
  TWIN_DOWN: { label: 'Twin down', range: [0.45, 1.8] },
});

export const FG_TRUNK_3D_META = defineMeta<typeof FG_TRUNK_3D>('fgTrunk3d', {
  FG_BAND: { label: 'Fg band', range: [0.33, 1.32] },
  FG_BAND_RAMP: { label: 'Fg band ramp', range: [0.06, 0.24] },
  FG_FOX_NDC: { label: 'Fg fox ndc', range: [0.07, 0.28] },
  FG_FOX_NDC_RAMP: { label: 'Fg fox ndc ramp', range: [0.05, 0.2] },
  FG_ASPECT_OFF: { label: 'Fg aspect off', range: [0.5, 2] },
  FG_ASPECT_FULL: { label: 'Fg aspect full', range: [0.575, 2.3] },
  FG_TRUNK_H: { label: 'Fg trunk h', range: [35, 140] },
  FG_TRUNK_ROOT: { label: 'Fg trunk root', range: [22.5, 90] },
  FG_SINK: { label: 'Fg sink', range: [0.25, 1] },
  FG_BASE_MARGIN: { label: 'Fg base margin', range: [0.02, 0.08] },
});

export const FG_TRUNK_GEOMETRY_3D_META = defineMeta<typeof FG_TRUNK_GEOMETRY_3D>('fgTrunkGeometry3d', {
  'BRANCHES.0.y': { label: 'Branches #1 y', range: [2.6, 10.4] },
  'BRANCHES.0.len': { label: 'Branches #1 len', range: [1.2, 4.8] },
  'BRANCHES.0.r': { label: 'Branches #1 r', range: [0.0425, 0.17] },
  'BRANCHES.0.up': { label: 'Branches #1 up', range: [0.175, 0.7] },
  'BRANCHES.0.yaw': { label: 'Branches #1 yaw', range: [0.125, 0.5] },
  'BRANCHES.1.y': { label: 'Branches #2 y', range: [4.2, 16.8] },
  'BRANCHES.1.len': { label: 'Branches #2 len', range: [0.9, 3.6] },
  'BRANCHES.1.r': { label: 'Branches #2 r', range: [0.035, 0.14] },
  'BRANCHES.1.up': { label: 'Branches #2 up', range: [0.1, 0.4] },
  'BRANCHES.1.yaw': { label: 'Branches #2 yaw', range: [-0.7, -0.175] },
  'BRANCHES.2.y': { label: 'Branches #3 y', range: [1.55, 6.2] },
  'BRANCHES.2.len': { label: 'Branches #3 len', range: [0.35, 1.4] },
  'BRANCHES.2.r': { label: 'Branches #3 r', range: [0.03, 0.12] },
  'BRANCHES.2.up': { label: 'Branches #3 up', range: [0.25, 1] },
  'BRANCHES.2.yaw': { label: 'Branches #3 yaw', range: [0.3, 1.2] },
});

export const BUILDER_3D_META = defineMeta<typeof BUILDER_3D>('builder3d', {
  TRUNK_W: { label: 'Trunk w', range: [0.025, 0.1] },
});

export const CONIFER_3D_META = defineMeta<typeof CONIFER_3D>('conifer3d', {
  'SPIRE.rMax': { label: 'Spire r max', range: [0.0575, 0.23] },
  'SPIRE.yWide': { label: 'Spire y wide', range: [0.1, 0.4] },
  'SPIRE.y0': { label: 'Spire y0', range: [0.045, 0.18] },
  'SPIRE.yLeader': { label: 'Spire y leader', range: [0.45, 1.8] },
  'SPIRE.taper': { label: 'Spire taper', range: [0.45, 1.8] },
  'SPIRE.w0': { label: 'Spire w0', range: [6, 24] },
  'SPIRE.w1': { label: 'Spire w1', range: [3.5, 14] },
  'SPIRE.bias': { label: 'Spire bias', range: [0.425, 1.7] },
  'SPIRE.droopLo': { label: 'Spire droop lo', range: [0.275, 1.1] },
  'SPIRE.droopHi': { label: 'Spire droop hi', range: [0.1, 0.4] },
  'SPIRE.trunkTop': { label: 'Spire trunk top', range: [0.41, 1.64] },
  'SPIRE.stubs.0': { label: 'Spire stubs #1', range: [0.2, 0.8] },
  'SPIRE.stubs.1': { label: 'Spire stubs #2', range: [0.275, 1.1] },
  'SPIRE.stubs.2': { label: 'Spire stubs #3', range: [0.35, 1.4] },
  'SKIRT.rMax': { label: 'Skirt r max', range: [0.0725, 0.29] },
  'SKIRT.yWide': { label: 'Skirt y wide', range: [0.08, 0.32] },
  'SKIRT.y0': { label: 'Skirt y0', range: [0.0475, 0.19] },
  'SKIRT.yLeader': { label: 'Skirt y leader', range: [0.45, 1.8] },
  'SKIRT.taper': { label: 'Skirt taper', range: [0.425, 1.7] },
  'SKIRT.w0': { label: 'Skirt w0', range: [6, 24] },
  'SKIRT.w1': { label: 'Skirt w1', range: [3.5, 14] },
  'SKIRT.bias': { label: 'Skirt bias', range: [0.45, 1.8] },
  'SKIRT.droopLo': { label: 'Skirt droop lo', range: [0.35, 1.4] },
  'SKIRT.droopHi': { label: 'Skirt droop hi', range: [0.125, 0.5] },
  'SKIRT.trunkTop': { label: 'Skirt trunk top', range: [0.4, 1.6] },
  'SKIRT.stubs.0': { label: 'Skirt stubs #1', range: [0.15, 0.6] },
  'SKIRT.stubs.1': { label: 'Skirt stubs #2', range: [0.24, 0.96] },
  'SKIRT.stubs.2': { label: 'Skirt stubs #3', range: [0.33, 1.32] },
});

export const TREE_MATERIAL_3D_META = defineMeta<typeof TREE_MATERIAL_3D>('treeMaterial3d', {
  TREE_FAR_FOG_CUT: { label: 'Tree far fog cut', range: [0.3, 1.2] },
});

export const TREE_SPECIES_3D_META = defineMeta<typeof TREE_SPECIES_3D>('treeSpecies3d', {
  GAP_WHORL: { label: 'Gap whorl', range: [2, 8] },
});

export const TREES_3D_META = defineMeta<typeof TREES_3D>('trees3d', {
  IGNITE_S: { label: 'Ignite s', unit: 's', range: [0.6, 2.4] },
  COLLAPSE_S: { label: 'Collapse s', unit: 's', range: [0.45, 1.8] },
  C_EM_IGNITE: { label: 'C em ignite', kind: 'color' },
  C_EM_BURN: { label: 'C em burn', kind: 'color' },
  C_CRACK_HOT: { label: 'C crack hot', kind: 'color' },
  C_CRACK_MID: { label: 'C crack mid', kind: 'color' },
  C_CRACK_COLD: { label: 'C crack cold', kind: 'color' },
});
