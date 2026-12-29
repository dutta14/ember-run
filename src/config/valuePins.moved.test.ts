import { describe, expect, it } from 'vitest';
import * as audio_soundBank from '../audio/soundBank';
import * as game_hints from '../game/hints';
import * as render_three_actorsFx from '../render/three/actorsFx';
import * as render_three_actors_parts from '../render/three/actors/parts';
import * as render_three_backdrop from '../render/three/backdrop';
import * as render_three_fire from '../render/three/fire';
import * as render_three_flora_aspen from '../render/three/flora/aspen';
import * as render_three_juice from '../render/three/juice';
import * as render_three_props from '../render/three/props';
import * as render_three_refuge from '../render/three/refuge';
import * as render_three_refugeKinds_meadow from '../render/three/refugeKinds/meadow';
import * as render_three_refugeKinds_rock from '../render/three/refugeKinds/rock';
import * as render_three_refugeKinds_rockOutcrop from '../render/three/refugeKinds/rockOutcrop';
import * as render_three_refugeKinds_stream from '../render/three/refugeKinds/stream';
import * as render_three_smoke from '../render/three/smoke';
import * as render_three_species_deer from '../render/three/species/deer';
import * as render_three_species_fox from '../render/three/species/fox';
import * as render_three_species_motion from '../render/three/species/motion';
import * as render_three_species_owlMotion from '../render/three/species/owlMotion';
import * as render_three_species_owlet from '../render/three/species/owlet';
import * as render_three_species_rabbit from '../render/three/species/rabbit';
import * as render_three_terrain_ground from '../render/three/terrain/ground';
import * as render_three_terrain_shared from '../render/three/terrain/shared';
import * as render_three_trees from '../render/three/trees';
import * as sim_species from '../sim/species';
import { DEER_3D, DEER_FRAME_3D } from './look/actors/deer';
import { FOX_3D, FOX_SKELETON_3D } from './look/actors/fox';
import { KIT_3D } from './look/actors/kit';
import { OWLET_3D, OWL_MOTION_3D } from './look/actors/owlet';
import { POSE_QUADRUPED_3D } from './look/actors/rig';
import { ACTORS_WATER_3D, ACTOR_STAGE_3D, DIRECTOR_3D, FOLLOWER_STATES_3D, PARTS_3D, RIDERS_3D } from './look/actors/stage';
import { PERCH, WEATHER_MOTION } from './look/motion';
import { PALETTE } from './look/palette';
import { QUALITY } from './look/quality';
import { FOLLOWERS_2D, FOX_POSE_2D, FOX_TAIL_2D, FRAME_2D, RIDERS_2D, SPECIES_DRAW_2D } from './look/pixi/actors';
import { PARTICLES_2D, PLUME_2D } from './look/pixi/fire';
import { PARALLAX_2D, REFUGE_KINDS_2D, SMOKE_VEIL_2D, TERRAIN_VIEW_2D } from './look/pixi/scene';
import { FIRE_3D, FLAME_3D, SMOKE_3D } from './look/three/fire';
import { MEADOW_3D, REFUGE_3D, REFUGE_GROUND_3D, ROCK_FIT_3D, ROCK_OUTCROP_3D, STREAM_3D } from './look/three/refuges';
import { FRAME_3D, GRADE_3D, LIGHTING_3D, MATERIALS_3D, OVERLAY_3D, PERIMETER_3D, RIG_3D, SHADOWS_3D } from './look/three/scene';
import { GROUND_3D, RIDGES_3D, TERRAIN_SHARED_3D } from './look/three/terrain';
import { BACKDROP_ROWS_3D, BUILDER_3D, CONIFER_3D, FG_TRUNK_3D, FG_TRUNK_GEOMETRY_3D, TREES_3D, TREE_MATERIAL_3D, TREE_SPECIES_3D } from './look/three/trees';
import { FOLLOWER_SPAWN } from './rules/animals';
import { SHIFT_RULES } from './rules/fire';
import { EMBER_PICKUP } from './rules/fox';
import { REVERB } from './sound/mix';
import { HARMONY } from './sound/music';
import { FOLLOWER_FOLEY, FOLLOWER_STEP, SOUND_SCENE } from './sound/scene';
import { FLYOUT, HINT_TIMING, HUD_MARKERS, LOADING, RUN_OVER, VIEW_LOSS } from './ui/hud';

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

/** A table's data without its closures (SPECIES' `spawns`, SOUNDS' `build`, hints' `byMode` keys; the closures' numbers are covered by GOLDEN and the audio parity test) and with `Color`s as their own fields. */
function dataOf(v: unknown): unknown {
  if (typeof v === 'function') return 'fn';
  if (Array.isArray(v)) return v.map(dataOf);
  if (v && typeof v === 'object') return Object.fromEntries(Object.entries(v).filter(([, x]) => x !== undefined).map(([k, x]) => [k, dataOf(x)]));
  return v;
}

const VALUES: readonly (readonly [string, unknown, string])[] = [
  // Step 3: render/three and render/shared
  ['render/shared/palette.ts:DEPTH_WEIGHT', PALETTE.DEPTH_WEIGHT, '2877ec4e'],
  ['render/shared/palette.ts:FIXED', { ...PALETTE.FIXED, ashFloor: 0x8c857c /* dead, deleted (decision 31) */ }, 'fa11fdff'],
  ['render/shared/palette.ts:FLAME_KEYS', PALETTE.FLAME_KEYS, 'adb9df39'],
  ['render/shared/perch.ts:BACK_ROWS', PERCH.BACK_ROWS, '42bdf4bf'],
  ['render/shared/perch.ts:FOX_CLEAR', PERCH.FOX_CLEAR, '2c0d4ffb'],
  ['render/shared/weather.ts:ANTICIPATION', WEATHER_MOTION.ANTICIPATION, '4bbdc9d5'],
  ['render/shared/weather.ts:SMOKE_TAU', WEATHER_MOTION.SMOKE_TAU, '5380b33f'],
  ['render/shared/weather.ts:SMOKE_SLEW_RF', WEATHER_MOTION.SMOKE_SLEW_RF, 'ed8ffbb2'],
  ['render/three/actorStage.ts:TITLE_RABBIT_X', ACTOR_STAGE_3D.TITLE_RABBIT_X, '14eb1f3f'],
  ['render/three/actorStage.ts:SENSE_W', ACTOR_STAGE_3D.SENSE_W, '5380b33f'],
  ['render/three/actors/followerStates.ts:HOP_IN_S', FOLLOWER_STATES_3D.HOP_IN_S, 'e99efff0'],
  ['render/three/actors/followerStates.ts:CHEER_S', FOLLOWER_STATES_3D.CHEER_S, '2c1e150f'],
  ['render/three/actors/followerStates.ts:SCATTER_S', FOLLOWER_STATES_3D.SCATTER_S, 'ec421d85'],
  ['render/three/actors/parts.ts:FOX_Z', PARTS_3D.FOX_Z, '6d9303c9'],
  ['render/three/actors/parts.ts:RABBIT_NEAR_TAU', PARTS_3D.RABBIT_NEAR_TAU, '5480b4d2'],
  ['render/three/actors/riders.ts:CALL_EVERY_S', RIDERS_3D.CALL_EVERY_S, 'e94218cc'],
  ['render/three/actors/riders.ts:ARC_S', RIDERS_3D.ARC_S, '5880bb1e'],
  ['render/three/actorsWater.ts:FLAT_BED_Z', ACTORS_WATER_3D.FLAT_BED_Z, '360caa42'],
  ['render/three/backdrop.ts:C_EMIT', render_three_backdrop.C_EMIT(), '07646f06'],
  ['render/three/backdropRows.ts:DENSE', BACKDROP_ROWS_3D.DENSE, '7d99d8be'],
  ['render/three/backdropRows.ts:FINE', BACKDROP_ROWS_3D.FINE, '5280b1ac'],
  ['render/three/backdropRows.ts:KEEP_DENSE', BACKDROP_ROWS_3D.KEEP_DENSE, '340ca71c'],
  ['render/three/backdropRows.ts:KEEP', BACKDROP_ROWS_3D.KEEP, '8099dd77'],
  ['render/three/backdropRows.ts:KEEP_THIN', BACKDROP_ROWS_3D.KEEP_THIN, '5580b665'],
  ['render/three/backdropRows.ts:THIN_BAND', BACKDROP_ROWS_3D.THIN_BAND, '6e93055c'],
  ['render/three/backdropRows.ts:EDGE_BAND', BACKDROP_ROWS_3D.EDGE_BAND, '6e9543f3'],
  ['render/three/backdropRows.ts:WARM', BACKDROP_ROWS_3D.WARM, '3d0cb547'],
  ['render/three/backdropRows.ts:CELL_MARGIN', BACKDROP_ROWS_3D.CELL_MARGIN, '360caa42'],
  ['render/three/backdropRows.ts:MAX_GAP', BACKDROP_ROWS_3D.MAX_GAP, '2a1e11e9'],
  ['render/three/backdropRows.ts:BLOCK', BACKDROP_ROWS_3D.BLOCK, '330ca589'],
  ['render/three/backdropRows.ts:BLOCK_MAX', BACKDROP_ROWS_3D.BLOCK_MAX, '310ca263'],
  ['render/three/backdropRows.ts:TWIN_UP', BACKDROP_ROWS_3D.TWIN_UP, 'a014c25c'],
  ['render/three/backdropRows.ts:TWIN_DOWN', BACKDROP_ROWS_3D.TWIN_DOWN, '5880bb1e'],
  ['render/three/content/poseQuadruped.ts:SWING', POSE_QUADRUPED_3D.SWING, 'f09f0af5'],
  ['render/three/content/poseQuadruped.ts:REACH', POSE_QUADRUPED_3D.REACH, '02f19d6b'],
  ['render/three/content/poseQuadruped.ts:FOLD', POSE_QUADRUPED_3D.FOLD, '46404f18'],
  ['render/three/director.ts:TITLE_FOX_X', DIRECTOR_3D.TITLE_FOX_X, '17eb23f8'],
  ['render/three/director.ts:LEAVE_S', DIRECTOR_3D.LEAVE_S, '5380b33f'],
  ['render/three/fgTrunk.ts:FG_BAND', FG_TRUNK_3D.FG_BAND, '7c99d72b'],
  ['render/three/fgTrunk.ts:FG_BAND_RAMP', FG_TRUNK_3D.FG_BAND_RAMP, '6e93055c'],
  ['render/three/fgTrunk.ts:FG_FOX_NDC', FG_TRUNK_3D.FG_FOX_NDC, '6c930236'],
  ['render/three/fgTrunk.ts:FG_FOX_NDC_RAMP', FG_TRUNK_3D.FG_FOX_NDC_RAMP, '5080ae86'],
  ['render/three/fgTrunk.ts:FG_ASPECT_OFF', FG_TRUNK_3D.FG_ASPECT_OFF, '340ca71c'],
  ['render/three/fgTrunk.ts:FG_ASPECT_FULL', FG_TRUNK_3D.FG_ASPECT_FULL, '9c14bc10'],
  ['render/three/fgTrunk.ts:FG_TRUNK_H', FG_TRUNK_3D.FG_TRUNK_H, '8fe5d0b2'],
  ['render/three/fgTrunk.ts:FG_TRUNK_ROOT', FG_TRUNK_3D.FG_TRUNK_ROOT, '8ce38d62'],
  ['render/three/fgTrunk.ts:FG_SINK', FG_TRUNK_3D.FG_SINK, '5480b4d2'],
  ['render/three/fgTrunk.ts:FG_BASE_MARGIN', FG_TRUNK_3D.FG_BASE_MARGIN, '7a9556d7'],
  ['render/three/fgTrunkGeometry.ts:BRANCHES', FG_TRUNK_GEOMETRY_3D.BRANCHES, '7590f687'],
  ['render/three/fire.ts:LAYER_W', FIRE_3D.LAYER_W, '4f633ece'],
  ['render/three/fire.ts:C_GROUND', render_three_fire.C_GROUND(), 'b0fdb29b'],
  ['render/three/fire.ts:C_SHRUB', render_three_fire.C_SHRUB(), 'b604da1a'],
  ['render/three/fire.ts:C_CANOPY', render_three_fire.C_CANOPY(), '07646f06'],
  ['render/three/fire.ts:C_GLOW', render_three_fire.C_GLOW(), '4c47382b'],
  ['render/three/fire.ts:C_SPARK0', render_three_fire.C_SPARK0(), '9de9cfa6'],
  ['render/three/fire.ts:C_SPARK1', render_three_fire.C_SPARK1(), '4c47382b'],
  ['render/three/fire.ts:C_DRIFT', render_three_fire.C_DRIFT(), '9de9cfa6'],
  ['render/three/fire.ts:C_RING', render_three_fire.C_RING(), '441f38d1'],
  ['render/three/fire.ts:STREAK_S', FIRE_3D.STREAK_S, '6b1059b1'],
  ['render/three/fire.ts:C_FIZZLE', render_three_fire.C_FIZZLE(), '2a5ada51'],
  ['render/three/fire.ts:C_JUMP', render_three_fire.C_JUMP(), 'bef6dd4c'],
  ['render/three/fire.ts:C_BED', render_three_fire.C_BED(), '5ee42c68'],
  ['render/three/fire.ts:C_HOT', render_three_fire.C_HOT(), '2bb68725'],
  ['render/three/flame.ts:BACK_GAIN', FLAME_3D.BACK_GAIN, '5980bcb1'],
  ['render/three/flame.ts:BLOOM_THRESHOLD', QUALITY.high.bloomThreshold /* the value the game reads (decision 31) */, '7da6a4b1'],
  ['render/three/flora/aspen.ts:ASPEN_SURVIVOR', render_three_flora_aspen.ASPEN_SURVIVOR, '1beb2a44'],
  ['render/three/flora/builder.ts:TRUNK_W', BUILDER_3D.TRUNK_W, '79955544'],
  ['render/three/flora/conifer.ts:SPIRE', CONIFER_3D.SPIRE, '5d74b668'],
  ['render/three/flora/conifer.ts:SKIRT', CONIFER_3D.SKIRT, '089a815d'],
  ['render/three/frame.ts:FG_FOX_CLEAR', FRAME_3D.FG_FOX_CLEAR, '320ca3f6'],
  ['render/three/frame.ts:FG_FOX_RAMP', FRAME_3D.FG_FOX_RAMP, '330ca589'],
  ['render/three/grade.ts:ASH_NEUTRAL_K', GRADE_3D.ASH_NEUTRAL_K, '5980bcb1'],
  ['render/three/grade.ts:ASH_SAT_LO', GRADE_3D.ASH_SAT_LO, '5080ae86'],
  ['render/three/grade.ts:ASH_SAT_HI', GRADE_3D.ASH_SAT_HI, 'f2900391'],
  ['render/three/juice.ts:C_DUST_GRASS', render_three_juice.C_DUST_GRASS(), '764d7d7b'],
  ['render/three/juice.ts:C_STREAK', render_three_juice.C_STREAK(), 'fbda2769'],
  ['render/three/juice.ts:C_MOTE', render_three_juice.C_MOTE(), '137b4b47'],
  ['render/three/juice.ts:C_PALE', render_three_juice.C_PALE(), '29000ad9'],
  ['render/three/juice.ts:C_BACKBURN', render_three_juice.C_BACKBURN(), '40b54c9c'],
  ['render/three/lighting.ts:SUN_CAL', LIGHTING_3D.SUN_CAL, 'f09f0af5'],
  ['render/three/look/materials.ts:DEFAULT_LOOK_SPEC', MATERIALS_3D.DEFAULT_LOOK_SPEC, '2efea220'],
  ['render/three/look/perimeter.ts:RULE', PERIMETER_3D.RULE, 'd1856d9b'],
  ['render/three/overlay.ts:ARC_R', OVERLAY_3D.ARC_R, '320db2e8'],
  ['render/three/props.ts:C_EMBER', render_three_props.C_EMBER(), 'c414456d'],
  ['render/three/refuge.ts:AHEAD', REFUGE_3D.AHEAD, '733864ae'],
  ['render/three/refuge.ts:BEHIND', REFUGE_3D.BEHIND, '89e388a9'],
  ['render/three/refuge.ts:C_SPARK', render_three_refuge.C_SPARK(), '25050494'],
  ['render/three/refuge.ts:C_GLINT', render_three_refuge.C_GLINT(), '14facb8c'],
  ['render/three/refugeGround.ts:AHEAD', REFUGE_GROUND_3D.AHEAD, 'fb2ead6a'],
  ['render/three/refugeGround.ts:BEHIND', REFUGE_GROUND_3D.BEHIND, '15e8e23b'],
  ['render/three/refugeKinds/meadow.ts:C_LINE', render_three_refugeKinds_meadow.C_LINE(), 'fe0041be'],
  ['render/three/refugeKinds/meadow.ts:C_WISP', render_three_refugeKinds_meadow.C_WISP(), 'd9464091'],
  ['render/three/refugeKinds/meadow.ts:Z0', MEADOW_3D.Z0, 'f1bc15a6'],
  ['render/three/refugeKinds/meadow.ts:Z1', MEADOW_3D.Z1, 'f342288a'],
  ['render/three/refugeKinds/meadow.ts:DRAW_ON', MEADOW_3D.DRAW_ON, '5380b33f'],
  ['render/three/refugeKinds/meadow.ts:DASH_M', MEADOW_3D.DASH_M, '340ca71c'],
  ['render/three/refugeKinds/rock.ts:C_DUST', render_three_refugeKinds_rock.C_DUST(), 'c7ea7753'],
  ['render/three/refugeKinds/rockFit.ts:Z_MID', ROCK_FIT_3D.Z_MID, '1eaba082'],
  ['render/three/refugeKinds/rockFit.ts:Z_HALF', ROCK_FIT_3D.Z_HALF, '291e1056'],
  ['render/three/refugeKinds/rockOutcrop.ts:C_TOP', render_three_refugeKinds_rockOutcrop.C_TOP(), '71717e69'],
  ['render/three/refugeKinds/rockOutcrop.ts:C_LIP', render_three_refugeKinds_rockOutcrop.C_LIP(), '73e30486'],
  ['render/three/refugeKinds/rockOutcrop.ts:C_SHOULDER', render_three_refugeKinds_rockOutcrop.C_SHOULDER(), 'aba6056f'],
  ['render/three/refugeKinds/rockOutcrop.ts:C_SIDE', render_three_refugeKinds_rockOutcrop.C_SIDE(), 'bf7cefbc'],
  ['render/three/refugeKinds/rockOutcrop.ts:C_FOOT', render_three_refugeKinds_rockOutcrop.C_FOOT(), '662e1fc3'],
  ['render/three/refugeKinds/rockOutcrop.ts:C_SOIL', render_three_refugeKinds_rockOutcrop.C_SOIL(), '09cac56d'],
  ['render/three/refugeKinds/rockOutcrop.ts:C_MOSS', render_three_refugeKinds_rockOutcrop.C_MOSS(), '0f81a5f2'],
  ['render/three/refugeKinds/rockOutcrop.ts:C_CRACK', render_three_refugeKinds_rockOutcrop.C_CRACK(), '1ec1eb68'],
  ['render/three/refugeKinds/rockOutcrop.ts:GLOW_TOP', ROCK_OUTCROP_3D.GLOW_TOP, 'e98db6cf'],
  ['render/three/refugeKinds/rockOutcrop.ts:GLOW_LIP', ROCK_OUTCROP_3D.GLOW_LIP, '4e80ab60'],
  ['render/three/refugeKinds/rockOutcrop.ts:GLOW_SIDE', ROCK_OUTCROP_3D.GLOW_SIDE, 'e88ff3d3'],
  ['render/three/refugeKinds/rockOutcrop.ts:LIP_DROP', ROCK_OUTCROP_3D.LIP_DROP, '6c930236'],
  ['render/three/refugeKinds/rockOutcrop.ts:BURY', ROCK_OUTCROP_3D.BURY, 'e98db6cf'],
  ['render/three/refugeKinds/rockOutcrop.ts:SHOULDER_AT', ROCK_OUTCROP_3D.SHOULDER_AT, 'e99efff0'],
  ['render/three/refugeKinds/rockOutcrop.ts:SHOULDER_OUT', ROCK_OUTCROP_3D.SHOULDER_OUT, '9f14c0c9'],
  ['render/three/refugeKinds/rockOutcrop.ts:FOOT_OUT', ROCK_OUTCROP_3D.FOOT_OUT, 'ea421a5f'],
  ['render/three/refugeKinds/rockOutcrop.ts:BASE_OUT', ROCK_OUTCROP_3D.BASE_OUT, '2b0d4e68'],
  ['render/three/refugeKinds/rockOutcrop.ts:SKIRT_OUT', ROCK_OUTCROP_3D.SKIRT_OUT, 'ac0a47e4'],
  ['render/three/refugeKinds/stream.ts:C_SPARK', render_three_refugeKinds_stream.C_SPARK(), '25050494'],
  ['render/three/refugeKinds/stream.ts:HUDDLE_Z', STREAM_3D.HUDDLE_Z, 'dab2ed8f'],
  ['render/three/ridges.ts:H_SCALE', RIDGES_3D.H_SCALE, 'c50b472a'],
  ['render/three/ridges.ts:BASE', RIDGES_3D.BASE, 'f61e76db'],
  ['render/three/rig.ts:DRIFT', RIG_3D.DRIFT, 'f9657472'],
  ['render/three/shadows.ts:DIST', SHADOWS_3D.DIST, '733864ae'],
  ['render/three/smoke.ts:C_TOP', render_three_smoke.C_TOP(), 'a42e4a60'],
  ['render/three/smoke.ts:COLUMN_PUFFS', SMOKE_3D.COLUMN_PUFFS, '8be38bcf'],
  ['render/three/smoke.ts:COLUMN_Z', SMOKE_3D.COLUMN_Z, 'd9d3b474'],
  ['render/three/species/deer.ts:coat', render_three_species_deer.deerColors().coat, '606b1124'],
  ['render/three/species/deer.ts:UPPER', DEER_3D.UPPER, 'ee8ffd45'],
  ['render/three/species/deer.ts:CANNON', DEER_3D.CANNON, 'eb8ff88c'],
  ['render/three/species/deer.ts:HIND_Y', DEER_3D.HIND_Y, 'a1bf2372'],
  ['render/three/species/deerFrame.ts:FORE_Y', DEER_FRAME_3D.FORE_Y, 'ea9cc2ec'],
  ['render/three/species/deerFrame.ts:SWING', DEER_FRAME_3D.SWING, 'f09f0af5'],
  ['render/three/species/deerFrame.ts:NECK_BASE', DEER_FRAME_3D.NECK_BASE, '437847af'],
  ['render/three/species/deerFrame.ts:NECK_LEN', DEER_FRAME_3D.NECK_LEN, 'e68db216'],
  ['render/three/species/fox.ts:FOX_TAIL_SEG', FOX_3D.FOX_TAIL_SEG, 'de17ca7f'],
  ['render/three/species/fox.ts:BODY', FOX_3D.BODY, '5b50ce14'],
  ['render/three/species/fox.ts:HEAD_AT', FOX_3D.HEAD_AT, 'dca830fc'],
  ['render/three/species/fox.ts:EAR_AT', FOX_3D.EAR_AT, 'd360187f'],
  ['render/three/species/fox.ts:FORE_HIP', FOX_3D.FORE_HIP, '2c743b3e'],
  ['render/three/species/fox.ts:HIND_HIP', FOX_3D.HIND_HIP, '37a2913b'],
  ['render/three/species/fox.ts:TAIL_AT', FOX_3D.TAIL_AT, '5627952d'],
  ['render/three/species/foxSkeleton.ts:FOX_LEG', FOX_SKELETON_3D.FOX_LEG, 'bdf3894c'],
  ['render/three/species/foxSkeleton.ts:FOX_HOCK', FOX_SKELETON_3D.FOX_HOCK, '30aa4f34'],
  ['render/three/species/foxSkeleton.ts:FOX_FOOTFALL', FOX_SKELETON_3D.FOX_FOOTFALL, '0eac9877'],
  ['render/three/species/kit.ts:GLINT', KIT_3D.GLINT, 'b8317261'],
  ['render/three/species/owlMotion.ts:CALL_OPEN_S', OWL_MOTION_3D.CALL_OPEN_S, '6d9303c9'],
  ['render/three/species/owlMotion.ts:P', OWL_MOTION_3D.P, '5d3cf5ba'],
  ['render/three/species/owlMotion.ts:PICK_S', OWL_MOTION_3D.PICK_S, '5480b4d2'],
  ['render/three/species/owlMotion.ts:BEAT_S', OWL_MOTION_3D.BEAT_S, 'f2900391'],
  ['render/three/species/owlMotion.ts:HOLD_EASE_S', OWL_MOTION_3D.HOLD_EASE_S, '5080ae86'],
  ['render/three/species/owlet.ts:NECK', OWLET_3D.NECK, 'cf4486bd'],
  ['render/three/species/owlet.ts:HEAD_S', OWLET_3D.HEAD_S, 'ea421a5f'],
  ['render/three/species/owlet.ts:BEAK_HINGE', OWLET_3D.BEAK_HINGE, 'dbefef76'],
  ['render/three/species/owlet.ts:ARM', OWLET_3D.ARM, '6b9300a3'],
  ['render/three/terrain/ground.ts:C_SCORCH', render_three_terrain_ground.C_SCORCH(), '8520eb8e'],
  ['render/three/terrain/ground.ts:WARM_R', GROUND_3D.WARM_R, '320ca3f6'],
  ['render/three/terrain/shared.ts:C_EMBER', render_three_terrain_shared.C_EMBER(), 'c414456d'],
  ['render/three/terrain/shared.ts:TRAMPLE_TINT', TERRAIN_SHARED_3D.TRAMPLE_TINT, 'e98db6cf'],
  ['render/three/terrain/shared.ts:TRAMPLE_FLAT', TERRAIN_SHARED_3D.TRAMPLE_FLAT, 'e98db6cf'],
  ['render/three/treeMaterial.ts:TREE_FAR_FOG_CUT', TREE_MATERIAL_3D.TREE_FAR_FOG_CUT, '5380b33f'],
  ['render/three/treeSpecies.ts:GAP_WHORL', TREE_SPECIES_3D.GAP_WHORL, '310ca263'],
  ['render/three/trees.ts:IGNITE_S', TREES_3D.IGNITE_S, 'e94218cc'],
  ['render/three/trees.ts:COLLAPSE_S', TREES_3D.COLLAPSE_S, '5880bb1e'],
  ['render/three/trees.ts:C_EM_IGNITE', render_three_trees.C_EM_IGNITE(), 'd688b3c2'],
  ['render/three/trees.ts:C_EM_BURN', render_three_trees.C_EM_BURN(), '07646f06'],
  ['render/three/trees.ts:C_CRACK_HOT', render_three_trees.C_CRACK_HOT(), '4b8e365f'],
  ['render/three/trees.ts:C_CRACK_MID', render_three_trees.C_CRACK_MID(), 'c414456d'],
  ['render/three/trees.ts:C_CRACK_COLD', render_three_trees.C_CRACK_COLD(), '5a2077f8'],
  // pixi
  ['render/pixi/actors/followers.ts:HOP_IN_S', FOLLOWERS_2D.HOP_IN_S, '5380b33f'],
  ['render/pixi/actors/followers.ts:CHEER_S', FOLLOWERS_2D.CHEER_S, '2c1e150f'],
  ['render/pixi/actors/followers.ts:SCATTER_S', FOLLOWERS_2D.SCATTER_S, '2c1e150f'],
  ['render/pixi/actors/followers.ts:SLOT_DX', FOLLOWERS_2D.SLOT_DX, '4e80ab60'],
  ['render/pixi/actors/foxTail.ts:TAIL_LEN', FOX_TAIL_2D.TAIL_LEN, 'ed9cc7a5'],
  ['render/pixi/actors/riders.ts:CALL_OPEN_S', RIDERS_2D.CALL_OPEN_S, '6d9303c9'],
  ['render/pixi/foxPose.ts:TITLE_FOX_X', FOX_POSE_2D.TITLE_FOX_X, '17eb23f8'],
  ['render/pixi/foxPose.ts:LEAVE_S', FOX_POSE_2D.LEAVE_S, '5380b33f'],
  ['render/pixi/frame.ts:TITLE_RABBIT_X', FRAME_2D.TITLE_RABBIT_X, '14eb1f3f'],
  ['render/pixi/speciesDraw.ts:DEER_UPPER', SPECIES_DRAW_2D.DEER_UPPER, 'e88ff3d3'],
  ['render/pixi/speciesDraw.ts:DEER_CANNON', SPECIES_DRAW_2D.DEER_CANNON, 'ed8ffbb2'],
  ['render/pixi/speciesDraw.ts:DEER_HOCK', SPECIES_DRAW_2D.DEER_HOCK, '5580b665'],
  ['render/pixi/fire/particles.ts:WALL_DARK', PARTICLES_2D.WALL_DARK, 'b515a347'],
  ['render/pixi/fire/plume.ts:PLUME_LIT', PLUME_2D.PLUME_LIT, '3e6163f4'],
  ['render/pixi/fire/plume.ts:PLUME_DARK', PLUME_2D.PLUME_DARK, '652ca7d0'],
  ['render/pixi/fire/plume.ts:PLUME_TOP', PLUME_2D.PLUME_TOP, 'c94ea23d'],
  ['render/pixi/parallax.ts:DEPTH', PARALLAX_2D.DEPTH, 'e60f1638'],
  ['render/pixi/parallax.ts:LAYERS', PARALLAX_2D.LAYERS, '21f73f78'],
  ['render/pixi/smokeVeil.ts:RAMP_M', SMOKE_VEIL_2D.RAMP_M, '330ca589'],
  ['render/pixi/smokeVeil.ts:MAX_ALPHA', SMOKE_VEIL_2D.MAX_ALPHA, 'e99efff0'],
  ['render/pixi/terrainView.ts:TRAMPLE_FLAT', TERRAIN_VIEW_2D.TRAMPLE_FLAT, 'e98db6cf'],
  ['render/pixi/terrainView.ts:TRAMPLE_TINT', TERRAIN_VIEW_2D.TRAMPLE_TINT, 'e98db6cf'],
  ['render/pixi/terrainView.ts:TUFT_LEANS', TERRAIN_VIEW_2D.TUFT_LEANS, 'b94ccf4e'],
  ['render/pixi/terrainView.ts:TRAMPLE_LEANS', TERRAIN_VIEW_2D.TRAMPLE_LEANS, '2fc5d62f'],
  ['render/pixi/refugeKinds.ts:ROCK_TOP', REFUGE_KINDS_2D.ROCK_TOP, '1546c188'],
  ['render/pixi/refugeKinds.ts:ROCK_LIP', REFUGE_KINDS_2D.ROCK_LIP, '6ed14334'],
  ['render/pixi/refugeKinds.ts:ROCK_SIDE', REFUGE_KINDS_2D.ROCK_SIDE, 'c615d19d'],
  ['render/pixi/refugeKinds.ts:ROCK_LICHEN', REFUGE_KINDS_2D.ROCK_LICHEN, '8a60a6ca'],
  ['render/pixi/refugeKinds.ts:ROCK_TUFT', REFUGE_KINDS_2D.ROCK_TUFT, 'db6fa00c'],
  ['render/pixi/refugeKinds.ts:MEADOW_LINE', REFUGE_KINDS_2D.MEADOW_LINE, '79a3087c'],
  // audio
  ['audio/music.ts:CHORDS', HARMONY.CHORDS, 'c945e030'],
  ['audio/music.ts:PENTATONIC', HARMONY.PENTATONIC, 'f8c05539'],
  ['audio/music.ts:CS5', HARMONY.CS5, '8ee5cf1f'],
  ['audio/scene.ts:SCENE', SOUND_SCENE, 'fa260450'],
  ['audio/scene.ts:FOLLOWER_STEP', FOLLOWER_STEP, 'ca6debc1'],
  ['audio/scene.ts:FOLLOWER_FOLEY', FOLLOWER_FOLEY, 'bb401800'],
  ['audio/synth.ts:FDN_LINES', REVERB.FDN_LINES, 'd1c190e8'],
  // sweep
  ['sim/embers.ts:FOX_MOUTH_Y', EMBER_PICKUP.FOX_MOUTH_Y, 'e99efff0'],
  ['sim/followers.ts:SPAWN_AHEAD', FOLLOWER_SPAWN.SPAWN_AHEAD, '733864ae'],
  ['game/hints.ts:HINT_DEER_NEAR_M', HINT_TIMING.HINT_DEER_NEAR_M, '87f05176'],
  ['game/hints.ts:HINT_TRAMPLE_AFTER_S', HINT_TIMING.HINT_TRAMPLE_AFTER_S, '360caa42'],
  ['game/rendererHost.ts:LOADING_SHOW_MS', LOADING.LOADING_SHOW_MS, '454ff132'],
  ['game/rendererHost.ts:LOADING_SLOW_MS', LOADING.LOADING_SLOW_MS, 'd49e09f1'],
  ['game/viewLoss.ts:LOST_FINAL_MS', VIEW_LOSS.LOST_FINAL_MS, '2147cf80'],
  ['game/viewLoss.ts:RESTORED_SHOW_MS', VIEW_LOSS.RESTORED_SHOW_MS, '1ed86626'],
  ['ui/Flyout.tsx:EDGE', FLYOUT.EDGE, '19eb271e'],
  ['ui/Flyout.tsx:GAP', FLYOUT.GAP, '1deb2d6a'],
  ['ui/Flyout.tsx:SIDE_MIN_W', FLYOUT.SIDE_MIN_W, 'd1e0881f'],
  ['ui/Flyout.tsx:SIDE_EDGE', FLYOUT.SIDE_EDGE, '91e39541'],
  ['ui/Hud.tsx:FIRE_HIDDEN_GAP', HUD_MARKERS.FIRE_HIDDEN_GAP, '0bfe98cc'],
  ['ui/Hud.tsx:CALLER_MARKER_M', HUD_MARKERS.CALLER_MARKER_M, '1beb2a44'],
  ['ui/Hud.tsx:FIRE_NEAR_GAP', HUD_MARKERS.FIRE_NEAR_GAP, '8df2997f'],
  ['ui/Hud.tsx:STREAM_NEAR', HUD_MARKERS.STREAM_NEAR, '89e388a9'],
  ['ui/RunOver.tsx:COUNT_MS', RUN_OVER.COUNT_MS, '2b98a2b0'],
  ['ui/RunOver.tsx:STAGGER_MS', RUN_OVER.STAGGER_MS, '15e8e23b'],
  ['sim/weather.ts:SHIFT_RULES', SHIFT_RULES, 'e12126e8'],
  // Completion pass (decision 18): the counted tables
  ['render/three/actors/parts.ts:ACTOR_C', dataOf(render_three_actors_parts.ACTOR_C), '7f5fe9ac'],
  ['render/three/actorsFx.ts:C', dataOf(render_three_actorsFx.C), '23af0147'],
  ['render/three/species/deer.ts:C', dataOf(render_three_species_deer.deerColors()), '7e845846'],
  ['render/three/species/fox.ts:C', dataOf(render_three_species_fox.foxColors()), '5f0d84cf'],
  ['render/three/species/owlet.ts:C', dataOf(render_three_species_owlet.owletColors()), '5af46b02'],
  ['render/three/species/rabbit.ts:C', dataOf(render_three_species_rabbit.rabbitColors()), '5dc6329d'],
  ['render/three/refugeKinds/rockOutcrop.ts:C_LICHEN', dataOf(render_three_refugeKinds_rockOutcrop.C_LICHEN.map((c) => c())), 'b7c01748'],
  ['render/three/refugeKinds/rockOutcrop.ts:C_TUFT', dataOf(render_three_refugeKinds_rockOutcrop.C_TUFT.map((c) => c())), '1410a5a7'],
  ['render/three/terrain/ground.ts:C_ASH_WARM', dataOf(render_three_terrain_ground.C_ASH_WARM()), '8001874c'],
  ['render/three/species/motion.ts:FOLLOWER_MOTION', dataOf(render_three_species_motion.FOLLOWER_MOTION), 'cedbe1b8'],
  ['render/three/species/motion.ts:owlet', dataOf(render_three_species_motion.owlet), '51165110'],
  ['render/three/species/motion.ts:FOX_LOOK', dataOf(render_three_species_motion.FOX_LOOK), '02e04b24'],
  ['render/three/species/owlMotion.ts:RIDE_SEATS', dataOf(render_three_species_owlMotion.RIDE_SEATS), '04bc95e3'],
  ['render/three/species/owlMotion.ts:RIDE_STEADY', dataOf(render_three_species_owlMotion.RIDE_STEADY), 'f94fe885'],
  ['render/three/backdrop.ts:ROWS', dataOf(render_three_backdrop.ROWS), '35be9a0c'],
  ['render/three/flora/aspen.ts:FORKS0', dataOf(render_three_flora_aspen.FORKS0), '72316035'],
  ['render/three/flora/aspen.ts:FORKS1', dataOf(render_three_flora_aspen.FORKS1), 'd692b9e9'],
  ['game/hints.ts:REFUGE_HINTS', dataOf(game_hints.REFUGE_HINTS), '4b86286f'],
  ['sim/species.ts:SPECIES', dataOf(sim_species.SPECIES), '8120aaa4'],
  ['audio/soundBank.ts:SOUNDS', dataOf(audio_soundBank.SOUNDS), 'f1750dbc'],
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
