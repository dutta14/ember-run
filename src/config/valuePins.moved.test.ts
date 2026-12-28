import { describe, expect, it } from 'vitest';
import * as render_shared_palette from '../render/shared/palette';
import * as render_shared_perch from '../render/shared/perch';
import * as render_shared_weather from '../render/shared/weather';
import * as render_three_actorStage from '../render/three/actorStage';
import * as render_three_actorsWater from '../render/three/actorsWater';
import * as render_three_actors_followerStates from '../render/three/actors/followerStates';
import * as render_three_actors_parts from '../render/three/actors/parts';
import * as render_three_actors_riders from '../render/three/actors/riders';
import * as render_three_backdrop from '../render/three/backdrop';
import * as render_three_backdropRows from '../render/three/backdropRows';
import * as render_three_content_poseQuadruped from '../render/three/content/poseQuadruped';
import * as render_three_director from '../render/three/director';
import * as render_three_fgTrunk from '../render/three/fgTrunk';
import * as render_three_fgTrunkGeometry from '../render/three/fgTrunkGeometry';
import * as render_three_fire from '../render/three/fire';
import * as render_three_flame from '../render/three/flame';
import * as render_three_flora_aspen from '../render/three/flora/aspen';
import * as render_three_flora_builder from '../render/three/flora/builder';
import * as render_three_flora_conifer from '../render/three/flora/conifer';
import * as render_three_frame from '../render/three/frame';
import * as render_three_grade from '../render/three/grade';
import * as render_three_juice from '../render/three/juice';
import * as render_three_lighting from '../render/three/lighting';
import * as render_three_look_materials from '../render/three/look/materials';
import * as render_three_look_perimeter from '../render/three/look/perimeter';
import * as render_three_overlay from '../render/three/overlay';
import * as render_three_props from '../render/three/props';
import * as render_three_refuge from '../render/three/refuge';
import * as render_three_refugeGround from '../render/three/refugeGround';
import * as render_three_refugeKinds_meadow from '../render/three/refugeKinds/meadow';
import * as render_three_refugeKinds_rock from '../render/three/refugeKinds/rock';
import * as render_three_refugeKinds_rockFit from '../render/three/refugeKinds/rockFit';
import * as render_three_refugeKinds_rockOutcrop from '../render/three/refugeKinds/rockOutcrop';
import * as render_three_refugeKinds_stream from '../render/three/refugeKinds/stream';
import * as render_three_ridges from '../render/three/ridges';
import * as render_three_rig from '../render/three/rig';
import * as render_three_shadows from '../render/three/shadows';
import * as render_three_smoke from '../render/three/smoke';
import * as render_three_species_deer from '../render/three/species/deer';
import * as render_three_species_deerFrame from '../render/three/species/deerFrame';
import * as render_three_species_fox from '../render/three/species/fox';
import * as render_three_species_foxSkeleton from '../render/three/species/foxSkeleton';
import * as render_three_species_kit from '../render/three/species/kit';
import * as render_three_species_owlMotion from '../render/three/species/owlMotion';
import * as render_three_species_owlet from '../render/three/species/owlet';
import * as render_three_terrain_ground from '../render/three/terrain/ground';
import * as render_three_terrain_shared from '../render/three/terrain/shared';
import * as render_three_treeMaterial from '../render/three/treeMaterial';
import * as render_three_treeSpecies from '../render/three/treeSpecies';
import * as render_three_trees from '../render/three/trees';

/**
 * M9.97 (decision 9): module-level tables outside config that M9.97 moves into config, pinned at their kickoff path
 * (`file:NAME`, file relative to `src/`) by the M7 method, in the commit before each move, against untouched code
 * (the only change in that commit is the `export` keyword the pin needs). Column 2 is the expression that reads the
 * value today; moves re-point it and its import, and never edit a hash.
 */

function stable(v: unknown): string {
  if (typeof v === 'number') return Number.isFinite(v) ? (Object.is(v, -0) ? '"-0"' : String(v)) : `"${v}"`;
  if (typeof v === 'string' || typeof v === 'boolean' || v === null) return JSON.stringify(v);
  if (Array.isArray(v)) return `[${v.map(stable).join(',')}]`;
  if (typeof v === 'object') {
    const o = v as Record<string, unknown>;
    return `{${Object.keys(o)
      .sort()
      .map((k) => `${JSON.stringify(k)}:${stable(o[k])}`)
      .join(',')}}`;
  }
  throw new Error(`unserializable ${typeof v}`);
}

function hash(v: unknown): string {
  const s = stable(v);
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return h.toString(16).padStart(8, '0');
}

const VALUES: readonly (readonly [string, unknown, string])[] = [
  // Step 3: render/three and render/shared
  ['render/shared/palette.ts:DEPTH_WEIGHT', render_shared_palette.DEPTH_WEIGHT, '2877ec4e'],
  ['render/shared/palette.ts:FIXED', render_shared_palette.FIXED, 'fa11fdff'],
  ['render/shared/palette.ts:FLAME_KEYS', render_shared_palette.FLAME_KEYS, 'adb9df39'],
  ['render/shared/perch.ts:BACK_ROWS', render_shared_perch.BACK_ROWS, '42bdf4bf'],
  ['render/shared/perch.ts:FOX_CLEAR', render_shared_perch.FOX_CLEAR, '2c0d4ffb'],
  ['render/shared/weather.ts:ANTICIPATION', render_shared_weather.ANTICIPATION, '4bbdc9d5'],
  ['render/shared/weather.ts:SMOKE_TAU', render_shared_weather.SMOKE_TAU, '5380b33f'],
  ['render/shared/weather.ts:SMOKE_SLEW_RF', render_shared_weather.SMOKE_SLEW_RF, 'ed8ffbb2'],
  ['render/three/actorStage.ts:TITLE_RABBIT_X', render_three_actorStage.TITLE_RABBIT_X, '14eb1f3f'],
  ['render/three/actorStage.ts:SENSE_W', render_three_actorStage.SENSE_W, '5380b33f'],
  ['render/three/actors/followerStates.ts:HOP_IN_S', render_three_actors_followerStates.HOP_IN_S, 'e99efff0'],
  ['render/three/actors/followerStates.ts:CHEER_S', render_three_actors_followerStates.CHEER_S, '2c1e150f'],
  ['render/three/actors/followerStates.ts:SCATTER_S', render_three_actors_followerStates.SCATTER_S, 'ec421d85'],
  ['render/three/actors/parts.ts:FOX_Z', render_three_actors_parts.FOX_Z, '6d9303c9'],
  ['render/three/actors/parts.ts:RABBIT_NEAR_TAU', render_three_actors_parts.RABBIT_NEAR_TAU, '5480b4d2'],
  ['render/three/actors/riders.ts:CALL_EVERY_S', render_three_actors_riders.CALL_EVERY_S, 'e94218cc'],
  ['render/three/actors/riders.ts:ARC_S', render_three_actors_riders.ARC_S, '5880bb1e'],
  ['render/three/actorsWater.ts:FLAT_BED_Z', render_three_actorsWater.FLAT_BED_Z, '360caa42'],
  ['render/three/backdrop.ts:C_EMIT', render_three_backdrop.C_EMIT, '07646f06'],
  ['render/three/backdropRows.ts:DENSE', render_three_backdropRows.DENSE, '7d99d8be'],
  ['render/three/backdropRows.ts:FINE', render_three_backdropRows.FINE, '5280b1ac'],
  ['render/three/backdropRows.ts:KEEP_DENSE', render_three_backdropRows.KEEP_DENSE, '340ca71c'],
  ['render/three/backdropRows.ts:KEEP', render_three_backdropRows.KEEP, '8099dd77'],
  ['render/three/backdropRows.ts:KEEP_THIN', render_three_backdropRows.KEEP_THIN, '5580b665'],
  ['render/three/backdropRows.ts:THIN_BAND', render_three_backdropRows.THIN_BAND, '6e93055c'],
  ['render/three/backdropRows.ts:EDGE_BAND', render_three_backdropRows.EDGE_BAND, '6e9543f3'],
  ['render/three/backdropRows.ts:WARM', render_three_backdropRows.WARM, '3d0cb547'],
  ['render/three/backdropRows.ts:CELL_MARGIN', render_three_backdropRows.CELL_MARGIN, '360caa42'],
  ['render/three/backdropRows.ts:MAX_GAP', render_three_backdropRows.MAX_GAP, '2a1e11e9'],
  ['render/three/backdropRows.ts:BLOCK', render_three_backdropRows.BLOCK, '330ca589'],
  ['render/three/backdropRows.ts:BLOCK_MAX', render_three_backdropRows.BLOCK_MAX, '310ca263'],
  ['render/three/backdropRows.ts:TWIN_UP', render_three_backdropRows.TWIN_UP, 'a014c25c'],
  ['render/three/backdropRows.ts:TWIN_DOWN', render_three_backdropRows.TWIN_DOWN, '5880bb1e'],
  ['render/three/content/poseQuadruped.ts:SWING', render_three_content_poseQuadruped.SWING, 'f09f0af5'],
  ['render/three/content/poseQuadruped.ts:REACH', render_three_content_poseQuadruped.REACH, '02f19d6b'],
  ['render/three/content/poseQuadruped.ts:FOLD', render_three_content_poseQuadruped.FOLD, '46404f18'],
  ['render/three/director.ts:TITLE_FOX_X', render_three_director.TITLE_FOX_X, '17eb23f8'],
  ['render/three/director.ts:LEAVE_S', render_three_director.LEAVE_S, '5380b33f'],
  ['render/three/fgTrunk.ts:FG_BAND', render_three_fgTrunk.FG_BAND, '7c99d72b'],
  ['render/three/fgTrunk.ts:FG_BAND_RAMP', render_three_fgTrunk.FG_BAND_RAMP, '6e93055c'],
  ['render/three/fgTrunk.ts:FG_FOX_NDC', render_three_fgTrunk.FG_FOX_NDC, '6c930236'],
  ['render/three/fgTrunk.ts:FG_FOX_NDC_RAMP', render_three_fgTrunk.FG_FOX_NDC_RAMP, '5080ae86'],
  ['render/three/fgTrunk.ts:FG_ASPECT_OFF', render_three_fgTrunk.FG_ASPECT_OFF, '340ca71c'],
  ['render/three/fgTrunk.ts:FG_ASPECT_FULL', render_three_fgTrunk.FG_ASPECT_FULL, '9c14bc10'],
  ['render/three/fgTrunk.ts:FG_TRUNK_H', render_three_fgTrunk.FG_TRUNK_H, '8fe5d0b2'],
  ['render/three/fgTrunk.ts:FG_TRUNK_ROOT', render_three_fgTrunk.FG_TRUNK_ROOT, '8ce38d62'],
  ['render/three/fgTrunk.ts:FG_SINK', render_three_fgTrunk.FG_SINK, '5480b4d2'],
  ['render/three/fgTrunk.ts:FG_BASE_MARGIN', render_three_fgTrunk.FG_BASE_MARGIN, '7a9556d7'],
  ['render/three/fgTrunkGeometry.ts:BRANCHES', render_three_fgTrunkGeometry.BRANCHES, '7590f687'],
  ['render/three/fire.ts:LAYER_W', render_three_fire.LAYER_W, '4f633ece'],
  ['render/three/fire.ts:C_GROUND', render_three_fire.C_GROUND, 'b0fdb29b'],
  ['render/three/fire.ts:C_SHRUB', render_three_fire.C_SHRUB, 'b604da1a'],
  ['render/three/fire.ts:C_CANOPY', render_three_fire.C_CANOPY, '07646f06'],
  ['render/three/fire.ts:C_GLOW', render_three_fire.C_GLOW, '4c47382b'],
  ['render/three/fire.ts:C_SPARK0', render_three_fire.C_SPARK0, '9de9cfa6'],
  ['render/three/fire.ts:C_SPARK1', render_three_fire.C_SPARK1, '4c47382b'],
  ['render/three/fire.ts:C_DRIFT', render_three_fire.C_DRIFT, '9de9cfa6'],
  ['render/three/fire.ts:C_RING', render_three_fire.C_RING, '441f38d1'],
  ['render/three/fire.ts:STREAK_S', render_three_fire.STREAK_S, '6b1059b1'],
  ['render/three/fire.ts:C_FIZZLE', render_three_fire.C_FIZZLE, '2a5ada51'],
  ['render/three/fire.ts:C_JUMP', render_three_fire.C_JUMP, 'bef6dd4c'],
  ['render/three/fire.ts:C_BED', render_three_fire.C_BED, '5ee42c68'],
  ['render/three/fire.ts:C_HOT', render_three_fire.C_HOT, '2bb68725'],
  ['render/three/flame.ts:BACK_GAIN', render_three_flame.BACK_GAIN, '5980bcb1'],
  ['render/three/flame.ts:BLOOM_THRESHOLD', render_three_flame.BLOOM_THRESHOLD, '7da6a4b1'],
  ['render/three/flora/aspen.ts:ASPEN_SURVIVOR', render_three_flora_aspen.ASPEN_SURVIVOR, '1beb2a44'],
  ['render/three/flora/builder.ts:TRUNK_W', render_three_flora_builder.TRUNK_W, '79955544'],
  ['render/three/flora/conifer.ts:SPIRE', render_three_flora_conifer.SPIRE, '5d74b668'],
  ['render/three/flora/conifer.ts:SKIRT', render_three_flora_conifer.SKIRT, '089a815d'],
  ['render/three/frame.ts:FG_FOX_CLEAR', render_three_frame.FG_FOX_CLEAR, '320ca3f6'],
  ['render/three/frame.ts:FG_FOX_RAMP', render_three_frame.FG_FOX_RAMP, '330ca589'],
  ['render/three/grade.ts:ASH_NEUTRAL_K', render_three_grade.ASH_NEUTRAL_K, '5980bcb1'],
  ['render/three/grade.ts:ASH_SAT_LO', render_three_grade.ASH_SAT_LO, '5080ae86'],
  ['render/three/grade.ts:ASH_SAT_HI', render_three_grade.ASH_SAT_HI, 'f2900391'],
  ['render/three/juice.ts:C_DUST_GRASS', render_three_juice.C_DUST_GRASS, '764d7d7b'],
  ['render/three/juice.ts:C_STREAK', render_three_juice.C_STREAK, 'fbda2769'],
  ['render/three/juice.ts:C_MOTE', render_three_juice.C_MOTE, '137b4b47'],
  ['render/three/juice.ts:C_PALE', render_three_juice.C_PALE, '29000ad9'],
  ['render/three/juice.ts:C_BACKBURN', render_three_juice.C_BACKBURN, '40b54c9c'],
  ['render/three/lighting.ts:SUN_CAL', render_three_lighting.SUN_CAL, 'f09f0af5'],
  ['render/three/look/materials.ts:DEFAULT_LOOK_SPEC', render_three_look_materials.DEFAULT_LOOK_SPEC, '2efea220'],
  ['render/three/look/perimeter.ts:RULE', render_three_look_perimeter.RULE, 'd1856d9b'],
  ['render/three/overlay.ts:ARC_R', render_three_overlay.ARC_R, '320db2e8'],
  ['render/three/props.ts:C_EMBER', render_three_props.C_EMBER, 'c414456d'],
  ['render/three/refuge.ts:AHEAD', render_three_refuge.AHEAD, '733864ae'],
  ['render/three/refuge.ts:BEHIND', render_three_refuge.BEHIND, '89e388a9'],
  ['render/three/refuge.ts:C_SPARK', render_three_refuge.C_SPARK, '25050494'],
  ['render/three/refuge.ts:C_GLINT', render_three_refuge.C_GLINT, '14facb8c'],
  ['render/three/refugeGround.ts:AHEAD', render_three_refugeGround.AHEAD, 'fb2ead6a'],
  ['render/three/refugeGround.ts:BEHIND', render_three_refugeGround.BEHIND, '15e8e23b'],
  ['render/three/refugeKinds/meadow.ts:C_LINE', render_three_refugeKinds_meadow.C_LINE, 'fe0041be'],
  ['render/three/refugeKinds/meadow.ts:C_WISP', render_three_refugeKinds_meadow.C_WISP, 'd9464091'],
  ['render/three/refugeKinds/meadow.ts:Z0', render_three_refugeKinds_meadow.Z0, 'f1bc15a6'],
  ['render/three/refugeKinds/meadow.ts:Z1', render_three_refugeKinds_meadow.Z1, 'f342288a'],
  ['render/three/refugeKinds/meadow.ts:DRAW_ON', render_three_refugeKinds_meadow.DRAW_ON, '5380b33f'],
  ['render/three/refugeKinds/meadow.ts:DASH_M', render_three_refugeKinds_meadow.DASH_M, '340ca71c'],
  ['render/three/refugeKinds/rock.ts:C_DUST', render_three_refugeKinds_rock.C_DUST, 'c7ea7753'],
  ['render/three/refugeKinds/rockFit.ts:Z_MID', render_three_refugeKinds_rockFit.Z_MID, '1eaba082'],
  ['render/three/refugeKinds/rockFit.ts:Z_HALF', render_three_refugeKinds_rockFit.Z_HALF, '291e1056'],
  ['render/three/refugeKinds/rockOutcrop.ts:C_TOP', render_three_refugeKinds_rockOutcrop.C_TOP, '71717e69'],
  ['render/three/refugeKinds/rockOutcrop.ts:C_LIP', render_three_refugeKinds_rockOutcrop.C_LIP, '73e30486'],
  ['render/three/refugeKinds/rockOutcrop.ts:C_SHOULDER', render_three_refugeKinds_rockOutcrop.C_SHOULDER, 'aba6056f'],
  ['render/three/refugeKinds/rockOutcrop.ts:C_SIDE', render_three_refugeKinds_rockOutcrop.C_SIDE, 'bf7cefbc'],
  ['render/three/refugeKinds/rockOutcrop.ts:C_FOOT', render_three_refugeKinds_rockOutcrop.C_FOOT, '662e1fc3'],
  ['render/three/refugeKinds/rockOutcrop.ts:C_SOIL', render_three_refugeKinds_rockOutcrop.C_SOIL, '09cac56d'],
  ['render/three/refugeKinds/rockOutcrop.ts:C_MOSS', render_three_refugeKinds_rockOutcrop.C_MOSS, '0f81a5f2'],
  ['render/three/refugeKinds/rockOutcrop.ts:C_CRACK', render_three_refugeKinds_rockOutcrop.C_CRACK, '1ec1eb68'],
  ['render/three/refugeKinds/rockOutcrop.ts:GLOW_TOP', render_three_refugeKinds_rockOutcrop.GLOW_TOP, 'e98db6cf'],
  ['render/three/refugeKinds/rockOutcrop.ts:GLOW_LIP', render_three_refugeKinds_rockOutcrop.GLOW_LIP, '4e80ab60'],
  ['render/three/refugeKinds/rockOutcrop.ts:GLOW_SIDE', render_three_refugeKinds_rockOutcrop.GLOW_SIDE, 'e88ff3d3'],
  ['render/three/refugeKinds/rockOutcrop.ts:LIP_DROP', render_three_refugeKinds_rockOutcrop.LIP_DROP, '6c930236'],
  ['render/three/refugeKinds/rockOutcrop.ts:BURY', render_three_refugeKinds_rockOutcrop.BURY, 'e98db6cf'],
  ['render/three/refugeKinds/rockOutcrop.ts:SHOULDER_AT', render_three_refugeKinds_rockOutcrop.SHOULDER_AT, 'e99efff0'],
  ['render/three/refugeKinds/rockOutcrop.ts:SHOULDER_OUT', render_three_refugeKinds_rockOutcrop.SHOULDER_OUT, '9f14c0c9'],
  ['render/three/refugeKinds/rockOutcrop.ts:FOOT_OUT', render_three_refugeKinds_rockOutcrop.FOOT_OUT, 'ea421a5f'],
  ['render/three/refugeKinds/rockOutcrop.ts:BASE_OUT', render_three_refugeKinds_rockOutcrop.BASE_OUT, '2b0d4e68'],
  ['render/three/refugeKinds/rockOutcrop.ts:SKIRT_OUT', render_three_refugeKinds_rockOutcrop.SKIRT_OUT, 'ac0a47e4'],
  ['render/three/refugeKinds/stream.ts:C_SPARK', render_three_refugeKinds_stream.C_SPARK, '25050494'],
  ['render/three/refugeKinds/stream.ts:HUDDLE_Z', render_three_refugeKinds_stream.HUDDLE_Z, 'dab2ed8f'],
  ['render/three/ridges.ts:H_SCALE', render_three_ridges.H_SCALE, 'c50b472a'],
  ['render/three/ridges.ts:BASE', render_three_ridges.BASE, 'f61e76db'],
  ['render/three/rig.ts:DRIFT', render_three_rig.DRIFT, 'f9657472'],
  ['render/three/shadows.ts:DIST', render_three_shadows.DIST, '733864ae'],
  ['render/three/smoke.ts:C_TOP', render_three_smoke.C_TOP, 'a42e4a60'],
  ['render/three/smoke.ts:COLUMN_PUFFS', render_three_smoke.COLUMN_PUFFS, '8be38bcf'],
  ['render/three/smoke.ts:COLUMN_Z', render_three_smoke.COLUMN_Z, 'd9d3b474'],
  ['render/three/species/deer.ts:coat', render_three_species_deer.coat, '606b1124'],
  ['render/three/species/deer.ts:UPPER', render_three_species_deer.UPPER, 'ee8ffd45'],
  ['render/three/species/deer.ts:CANNON', render_three_species_deer.CANNON, 'eb8ff88c'],
  ['render/three/species/deer.ts:HIND_Y', render_three_species_deer.HIND_Y, 'a1bf2372'],
  ['render/three/species/deerFrame.ts:FORE_Y', render_three_species_deerFrame.FORE_Y, 'ea9cc2ec'],
  ['render/three/species/deerFrame.ts:SWING', render_three_species_deerFrame.SWING, 'f09f0af5'],
  ['render/three/species/deerFrame.ts:NECK_BASE', render_three_species_deerFrame.NECK_BASE, '437847af'],
  ['render/three/species/deerFrame.ts:NECK_LEN', render_three_species_deerFrame.NECK_LEN, 'e68db216'],
  ['render/three/species/fox.ts:FOX_TAIL_SEG', render_three_species_fox.FOX_TAIL_SEG, 'de17ca7f'],
  ['render/three/species/fox.ts:BODY', render_three_species_fox.BODY, '5b50ce14'],
  ['render/three/species/fox.ts:HEAD_AT', render_three_species_fox.HEAD_AT, 'dca830fc'],
  ['render/three/species/fox.ts:EAR_AT', render_three_species_fox.EAR_AT, 'd360187f'],
  ['render/three/species/fox.ts:FORE_HIP', render_three_species_fox.FORE_HIP, '2c743b3e'],
  ['render/three/species/fox.ts:HIND_HIP', render_three_species_fox.HIND_HIP, '37a2913b'],
  ['render/three/species/fox.ts:TAIL_AT', render_three_species_fox.TAIL_AT, '5627952d'],
  ['render/three/species/foxSkeleton.ts:FOX_LEG', render_three_species_foxSkeleton.FOX_LEG, 'bdf3894c'],
  ['render/three/species/foxSkeleton.ts:FOX_HOCK', render_three_species_foxSkeleton.FOX_HOCK, '30aa4f34'],
  ['render/three/species/foxSkeleton.ts:FOX_FOOTFALL', render_three_species_foxSkeleton.FOX_FOOTFALL, '0eac9877'],
  ['render/three/species/kit.ts:GLINT', render_three_species_kit.GLINT, 'b8317261'],
  ['render/three/species/owlMotion.ts:CALL_OPEN_S', render_three_species_owlMotion.CALL_OPEN_S, '6d9303c9'],
  ['render/three/species/owlMotion.ts:P', render_three_species_owlMotion.P, '5d3cf5ba'],
  ['render/three/species/owlMotion.ts:PICK_S', render_three_species_owlMotion.PICK_S, '5480b4d2'],
  ['render/three/species/owlMotion.ts:BEAT_S', render_three_species_owlMotion.BEAT_S, 'f2900391'],
  ['render/three/species/owlMotion.ts:HOLD_EASE_S', render_three_species_owlMotion.HOLD_EASE_S, '5080ae86'],
  ['render/three/species/owlet.ts:NECK', render_three_species_owlet.NECK, 'cf4486bd'],
  ['render/three/species/owlet.ts:HEAD_S', render_three_species_owlet.HEAD_S, 'ea421a5f'],
  ['render/three/species/owlet.ts:BEAK_HINGE', render_three_species_owlet.BEAK_HINGE, 'dbefef76'],
  ['render/three/species/owlet.ts:ARM', render_three_species_owlet.ARM, '6b9300a3'],
  ['render/three/terrain/ground.ts:C_SCORCH', render_three_terrain_ground.C_SCORCH, '8520eb8e'],
  ['render/three/terrain/ground.ts:WARM_R', render_three_terrain_ground.WARM_R, '320ca3f6'],
  ['render/three/terrain/shared.ts:C_EMBER', render_three_terrain_shared.C_EMBER, 'c414456d'],
  ['render/three/terrain/shared.ts:TRAMPLE_TINT', render_three_terrain_shared.TRAMPLE_TINT, 'e98db6cf'],
  ['render/three/terrain/shared.ts:TRAMPLE_FLAT', render_three_terrain_shared.TRAMPLE_FLAT, 'e98db6cf'],
  ['render/three/treeMaterial.ts:TREE_FAR_FOG_CUT', render_three_treeMaterial.TREE_FAR_FOG_CUT, '5380b33f'],
  ['render/three/treeSpecies.ts:GAP_WHORL', render_three_treeSpecies.GAP_WHORL, '310ca263'],
  ['render/three/trees.ts:IGNITE_S', render_three_trees.IGNITE_S, 'e94218cc'],
  ['render/three/trees.ts:COLLAPSE_S', render_three_trees.COLLAPSE_S, '5880bb1e'],
  ['render/three/trees.ts:C_EM_IGNITE', render_three_trees.C_EM_IGNITE, 'd688b3c2'],
  ['render/three/trees.ts:C_EM_BURN', render_three_trees.C_EM_BURN, '07646f06'],
  ['render/three/trees.ts:C_CRACK_HOT', render_three_trees.C_CRACK_HOT, '4b8e365f'],
  ['render/three/trees.ts:C_CRACK_MID', render_three_trees.C_CRACK_MID, 'c414456d'],
  ['render/three/trees.ts:C_CRACK_COLD', render_three_trees.C_CRACK_COLD, '5a2077f8'],
];

describe('M9.97 value pins: tables moved from outside config', () => {
  it('covers every kickoff path exactly once', () => {
    expect(new Set(VALUES.map((r) => r[0])).size).toBe(VALUES.length);
  });

  for (const [path, value, pin] of VALUES) {
    it(`${path} is unchanged`, () => {
      expect(hash(value)).toBe(pin);
    });
  }
});
