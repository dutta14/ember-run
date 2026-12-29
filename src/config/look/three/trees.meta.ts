import { defineMeta } from '../../meta';
import type { BACKDROP_3D, BACKDROP_ROWS_3D, FG_TRUNK_3D, FG_TRUNK_GEOMETRY_3D, BUILDER_3D, CONIFER_3D, TREE_MATERIAL_3D, TREE_SPECIES_3D, TREES_3D, BACKDROP_PINE_ROWS_3D, ASPEN_FORKS_3D } from './trees';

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

export const BACKDROP_PINE_ROWS_3D_META = defineMeta<typeof BACKDROP_PINE_ROWS_3D>('backdropPineRows3d', {
  'far.z': { label: 'Far z', range: [-120, -30] },
  'far.spacing': { label: 'Far spacing', range: [1.3, 5.2] },
  'far.hMin': { label: 'Far h min', range: [3.5, 14] },
  'far.hMax': { label: 'Far h max', range: [6, 24] },
  'mid.z': { label: 'Mid z', range: [-60, -15] },
  'mid.spacing': { label: 'Mid spacing', range: [1.2, 4.8] },
  'mid.hMin': { label: 'Mid h min', range: [3, 12] },
  'mid.hMax': { label: 'Mid h max', range: [5.5, 22] },
  'near.z': { label: 'Near z', range: [-24, -6] },
  'near.spacing': { label: 'Near spacing', range: [1.7, 6.8] },
  'near.hMin': { label: 'Near h min', range: [3.5, 14] },
  'near.hMax': { label: 'Near h max', range: [6.5, 26] },
});

export const ASPEN_FORKS_3D_META = defineMeta<typeof ASPEN_FORKS_3D>('aspenForks3d', {
  'young.0.0': { label: 'Young #1 #1', range: [0.24, 0.96] },
  'young.0.1': { label: 'Young #1 #2', range: [0.15, 0.6] },
  'young.0.2': { label: 'Young #1 #3', range: [0.1, 0.4] },
  'young.0.3': { label: 'Young #1 #4', range: [20, 80] },
  'young.1.0': { label: 'Young #2 #1', range: [0.275, 1.1] },
  'young.1.1': { label: 'Young #2 #2', range: [1.6422565104551516, 6.569026041820607] },
  'young.1.2': { label: 'Young #2 #3', range: [0.095, 0.38] },
  'young.1.3': { label: 'Young #2 #4', range: [22, 88] },
  'young.2.0': { label: 'Young #3 #1', range: [0.315, 1.26] },
  'young.2.1': { label: 'Young #3 #2', range: [0.95, 3.8] },
  'young.2.2': { label: 'Young #3 #3', range: [0.08, 0.32] },
  'young.2.3': { label: 'Young #3 #4', range: [18, 72] },
  'young.3.0': { label: 'Young #4 #1', range: [0.35, 1.4] },
  'young.3.1': { label: 'Young #4 #2', range: [2.2, 8.8] },
  'young.3.2': { label: 'Young #4 #3', range: [0.07, 0.28] },
  'young.3.3': { label: 'Young #4 #4', range: [17, 68] },
  'young.4.0': { label: 'Young #5 #1', range: [0.38, 1.52] },
  'young.4.1': { label: 'Young #5 #2', range: [1.45, 5.8] },
  'young.4.2': { label: 'Young #5 #3', range: [0.05, 0.2] },
  'young.4.3': { label: 'Young #5 #4', range: [11, 44] },
  'young.5.0': { label: 'Young #6 #1', range: [0.39, 1.56] },
  'young.5.1': { label: 'Young #6 #2', range: [2.8, 11.2] },
  'young.5.2': { label: 'Young #6 #3', range: [0.045, 0.18] },
  'young.5.3': { label: 'Young #6 #4', range: [13, 52] },
  'old.0.0': { label: 'Old #1 #1', range: [0.26, 1.04] },
  'old.0.1': { label: 'Old #1 #2', range: [0.15, 0.6] },
  'old.0.2': { label: 'Old #1 #3', range: [0.1, 0.4] },
  'old.0.3': { label: 'Old #1 #4', range: [21, 84] },
  'old.1.0': { label: 'Old #2 #1', range: [0.31, 1.24] },
  'old.1.1': { label: 'Old #2 #2', range: [1.7207963267948965, 6.883185307179586] },
  'old.1.2': { label: 'Old #2 #3', range: [0.09, 0.36] },
  'old.1.3': { label: 'Old #2 #4', range: [20, 80] },
  'old.2.0': { label: 'Old #3 #1', range: [0.36, 1.44] },
  'old.2.1': { label: 'Old #3 #2', range: [0.95, 3.8] },
  'old.2.2': { label: 'Old #3 #3', range: [0.065, 0.26] },
  'old.2.3': { label: 'Old #3 #4', range: [16, 64] },
});
