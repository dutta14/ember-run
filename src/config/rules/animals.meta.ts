import { defineMeta } from '../meta';
import type { FOLLOWER, REFUGE, REFUGE_KINDS, OWLET, FOLLOWER_SPAWN, SPECIES_RULES } from './animals';

export const FOLLOWER_META = defineMeta<typeof FOLLOWER>('follower', {
  MAX_LINE: { label: 'Max line', kind: 'int', range: [0, 12], step: 1 },
  RECRUIT_RADIUS: { label: 'Recruit radius', range: [1.5, 6] },
  CRUMB_SECONDS: { label: 'Crumb seconds', range: [3, 12] },
  DELAY_PER_SLOT: { label: 'Delay per slot', range: [0.16, 0.64] },
  MAX_SPEED: { label: 'Max speed', range: [8, 32] },
  SCARE_INTENSITY: { label: 'Scare intensity', range: [0.275, 1.1] },
  SCARE_EXPOSURE: { label: 'Scare exposure', range: [0.45, 1.8] },
  SCARE_RADIUS: { label: 'Scare radius', range: [2, 8] },
  SCARE_TIME: { label: 'Scare time', range: [0.3, 1.2] },
  ESCAPE_DELAY: { label: 'Escape delay', range: [0.4, 1.6] },
  ESCAPE_S: { label: 'Escape s', unit: 's', range: [1.75, 7] },
});

export const REFUGE_META = defineMeta<typeof REFUGE>('refuge', {
  SAFE_RADIUS: { label: 'Safe radius', range: [5, 20] },
  EXPOSURE_INSET: { label: 'Exposure inset', range: [0.5, 2] },
  FAIL_EXPOSURE: { label: 'Fail exposure', range: [0.11, 0.44] },
  FAIL_TIME: { label: 'Fail time', range: [0.3, 1.2] },
  APPROACH: { label: 'Approach', range: [20, 80] },
  CLEAR_TIME: { label: 'Clear time', range: [0.5, 2] },
  SAFETY_VALVE: { label: 'Safety valve', range: [45, 180] },
  PROTECT_RANGE: { label: 'Protect range', range: [15, 60] },
});

export const REFUGE_KINDS_META = defineMeta<typeof REFUGE_KINDS>('refugeKinds', {
  'stream.CAPACITY': { label: 'Stream capacity', tunable: false, note: 'Unbounded (Infinity): the limit is off in this tuning' },
  'stream.SCORE_MULT': { label: 'Stream score mult', range: [0.5, 2] },
  'rock.CAPACITY': { label: 'Rock capacity', range: [2, 8] },
  'rock.SCORE_MULT': { label: 'Rock score mult', range: [0.5, 2] },
  'rock.FROM_X': { label: 'Rock from x', range: [300, 1200] },
  'rock.W_MIN': { label: 'Rock w min', range: [3, 12] },
  'rock.W_MAX': { label: 'Rock w max', range: [4.5, 18] },
  'rock.RAISE_MIN': { label: 'Rock raise min', range: [0.3, 1.2] },
  'rock.RAISE_MAX': { label: 'Rock raise max', range: [0.55, 2.2] },
  'rock.MAX_STEP': { label: 'Rock max step', range: [0.175, 0.7] },
  'rock.THREE_FROM_W': { label: 'Rock three from w', range: [4, 16] },
  'rock.CLEAR_M': { label: 'Rock clear m', unit: 'm', range: [3, 12] },
  'rock.EXPOSURE_RADIUS': { label: 'Rock exposure radius', range: [7.5, 30] },
  'rock.EXPOSURE_MULT': { label: 'Rock exposure mult', range: [0.75, 3] },
  'rock.CLOSE_CALL_PEAK': { label: 'Rock close call peak', range: [0.09, 0.36] },
  'rock.CLOSE_CALL_POINTS': { label: 'Rock close call points', range: [25, 100] },
  'meadow.CAPACITY': { label: 'Meadow capacity', range: [3, 12] },
  'meadow.SCORE_MULT': { label: 'Meadow score mult', range: [0.6, 2.4] },
  'meadow.MIN_W': { label: 'Meadow min w', range: [7, 28] },
  'meadow.BACKBURN_SHARE': { label: 'Meadow backburn share', range: [0.3, 1.2] },
  'meadow.FOX_RANGE': { label: 'Meadow fox range', range: [20, 80] },
  'meadow.DETECT_EVERY': { label: 'Meadow detect every', range: [0.125, 0.5] },
  'meadow.STILL_VX': { label: 'Meadow still vx', range: [0.25, 1] },
  'meadow.COMMIT_HOLD': { label: 'Meadow commit hold', range: [0.15, 0.6] },
  'meadow.SMOULDER': { label: 'Meadow smoulder', range: [0.025, 0.1] },
  'meadow.SMOULDER_S': { label: 'Meadow smoulder s', unit: 's', range: [10, 40] },
  'meadow.VALVE': { label: 'Meadow valve', range: [22.5, 90] },
  'meadow.RETIRE_BEHIND_FOX': { label: 'Meadow retire behind fox', range: [30, 120] },
});

export const OWLET_META = defineMeta<typeof OWLET>('owlet', {
  FROM_M: { label: 'From m', unit: 'm', range: [125, 500] },
  EVERY_MIN_S: { label: 'Every min s', unit: 's', range: [22.5, 90] },
  EVERY_MAX_S: { label: 'Every max s', unit: 's', range: [37.5, 150] },
  AHEAD_OF_FRONT_MIN: { label: 'Ahead of front min', range: [4, 16] },
  AHEAD_OF_FRONT_MAX: { label: 'Ahead of front max', range: [15, 60] },
  BEHIND_FOX_MIN: { label: 'Behind fox min', range: [3, 12] },
  FORGET_BEHIND: { label: 'Forget behind', range: [75, 300] },
  SWOOP_S: { label: 'Swoop s', unit: 's', range: [0.6, 2.4] },
  ANNOUNCE_WITHIN: { label: 'Announce within', range: [20, 80] },
  CALL_EVERY_S: { label: 'Call every s', unit: 's', range: [1.2, 4.8] },
  CALL_HEAR_M: { label: 'Call hear m', unit: 'm', range: [30, 120] },
});

export const FOLLOWER_SPAWN_META = defineMeta<typeof FOLLOWER_SPAWN>('followerSpawn', {
  SPAWN_AHEAD: { label: 'Spawn ahead', range: [60, 240] },
});

export const SPECIES_RULES_META = defineMeta<typeof SPECIES_RULES>('speciesRules', {
  'rabbit.scoreWeight': { label: 'Rabbit score weight', range: [0.5, 2] },
  'rabbit.water': { label: 'Rabbit water', range: [0.2, 0.8] },
  'deer.scoreWeight': { label: 'Deer score weight', range: [1, 4] },
  'deer.scareIntensity': { label: 'Deer scare intensity', range: [0.4, 1.6] },
  'deer.max': { label: 'Deer max', range: [1, 4] },
  'deer.water': { label: 'Deer water', range: [0.275, 1.1] },
  'deer.trample': { label: 'Deer trample', range: [0.175, 0.7] },
  'deer.scareTimeBy': { label: 'Deer scare time by', range: [1.25, 5] },
  'owlet.scoreWeight': { label: 'Owlet score weight', range: [1.25, 5] },
  'owlet.max': { label: 'Owlet max', range: [1, 4] },
  'owlet.load.speed': { label: 'Owlet load speed', range: [0.035, 0.14] },
  'owlet.load.jump': { label: 'Owlet load jump', range: [0.03, 0.12] },
  'owlet.water': { label: 'Owlet water', range: [0.2, 0.8] },
});
