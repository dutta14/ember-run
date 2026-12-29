/**
 * M9.97 (architecture §4, decision 7): every tunable, built at load from the config modules and their `.meta.ts`
 * declarations. Only tests and, from S1, `src/studio-api/` import this file; game code never does (layering guard).
 */
import * as lookActorsDeer from './look/actors/deer';
import * as lookActorsDeerMeta from './look/actors/deer.meta';
import * as lookActorsFox from './look/actors/fox';
import * as lookActorsFoxMeta from './look/actors/fox.meta';
import * as lookActorsKit from './look/actors/kit';
import * as lookActorsKitMeta from './look/actors/kit.meta';
import * as lookActorsMotion from './look/actors/motion';
import * as lookActorsMotionMeta from './look/actors/motion.meta';
import * as lookActorsOwlet from './look/actors/owlet';
import * as lookActorsOwletMeta from './look/actors/owlet.meta';
import * as lookActorsRabbit from './look/actors/rabbit';
import * as lookActorsRabbitMeta from './look/actors/rabbit.meta';
import * as lookActorsRig from './look/actors/rig';
import * as lookActorsRigMeta from './look/actors/rig.meta';
import * as lookActorsShared from './look/actors/shared';
import * as lookActorsSharedMeta from './look/actors/shared.meta';
import * as lookActorsStage from './look/actors/stage';
import * as lookActorsStageMeta from './look/actors/stage.meta';
import * as lookCamera from './look/camera';
import * as lookCameraMeta from './look/camera.meta';
import * as lookFire from './look/fire';
import * as lookFireMeta from './look/fire.meta';
import * as lookFraming from './look/framing';
import * as lookFramingMeta from './look/framing.meta';
import * as lookGround from './look/ground';
import * as lookGroundMeta from './look/ground.meta';
import * as lookMotion from './look/motion';
import * as lookMotionMeta from './look/motion.meta';
import * as lookPalette from './look/palette';
import * as lookPaletteMeta from './look/palette.meta';
import * as lookPixiActors from './look/pixi/actors';
import * as lookPixiActorsMeta from './look/pixi/actors.meta';
import * as lookPixiFire from './look/pixi/fire';
import * as lookPixiFireMeta from './look/pixi/fire.meta';
import * as lookPixiScene from './look/pixi/scene';
import * as lookPixiSceneMeta from './look/pixi/scene.meta';
import * as lookQuality from './look/quality';
import * as lookQualityMeta from './look/quality.meta';
import * as lookSky from './look/sky';
import * as lookSkyMeta from './look/sky.meta';
import * as lookThreeFire from './look/three/fire';
import * as lookThreeFireMeta from './look/three/fire.meta';
import * as lookThreeRefuges from './look/three/refuges';
import * as lookThreeRefugesMeta from './look/three/refuges.meta';
import * as lookThreeScene from './look/three/scene';
import * as lookThreeSceneMeta from './look/three/scene.meta';
import * as lookThreeTerrain from './look/three/terrain';
import * as lookThreeTerrainMeta from './look/three/terrain.meta';
import * as lookThreeTrees from './look/three/trees';
import * as lookThreeTreesMeta from './look/three/trees.meta';
import * as lookTrees from './look/trees';
import * as lookTreesMeta from './look/trees.meta';
import type { Meta, TableMeta } from './meta';
import * as rulesAnimals from './rules/animals';
import * as rulesAnimalsMeta from './rules/animals.meta';
import * as rulesEngine from './rules/engine';
import * as rulesEngineMeta from './rules/engine.meta';
import * as rulesFire from './rules/fire';
import * as rulesFireMeta from './rules/fire.meta';
import * as rulesFox from './rules/fox';
import * as rulesFoxMeta from './rules/fox.meta';
import * as rulesWorld from './rules/world';
import * as rulesWorldMeta from './rules/world.meta';
import * as soundAmbience from './sound/ambience';
import * as soundAmbienceMeta from './sound/ambience.meta';
import * as soundMix from './sound/mix';
import * as soundMixMeta from './sound/mix.meta';
import * as soundMusic from './sound/music';
import * as soundMusicMeta from './sound/music.meta';
import * as soundRecipes from './sound/recipes';
import * as soundRecipesMeta from './sound/recipes.meta';
import * as soundScene from './sound/scene';
import * as soundSceneMeta from './sound/scene.meta';
import * as soundSynth from './sound/synth';
import * as soundSynthMeta from './sound/synth.meta';
import * as uiFeel from './ui/feel';
import * as uiFeelMeta from './ui/feel.meta';
import * as uiHaptics from './ui/haptics';
import * as uiHapticsMeta from './ui/haptics.meta';
import * as uiHud from './ui/hud';
import * as uiHudMeta from './ui/hud.meta';

export type TunableGroup = 'rules' | 'look' | 'sound' | 'ui';

export type TunableEntry = {
  /** Stable and declared: the meta prefix plus the leaf path ('fox.RUN_SPEED'). */
  key: string;
  group: TunableGroup;
  /** The value now (sliders change config live). */
  value: number;
} & Meta;

export interface TunableLocation {
  /** Relative to `src/config/`, without extension ('rules/fox'). For S1's save only; the studio never sees it. */
  module: string;
  table: string;
  /** Leaf path within the table ('' for a bare number). */
  path: string;
}

export interface ConfigModule {
  module: string;
  group: TunableGroup;
  tables: Readonly<Record<string, unknown>>;
  meta: Readonly<Record<string, TableMeta>>;
}

/** Every config module with its meta. `registry.test.ts` fails if a module under `src/config/` is missing here. */
export const CONFIG_MODULES: readonly ConfigModule[] = [
  { module: 'rules/animals', group: 'rules', tables: rulesAnimals, meta: rulesAnimalsMeta },
  { module: 'rules/engine', group: 'rules', tables: rulesEngine, meta: rulesEngineMeta },
  { module: 'rules/fire', group: 'rules', tables: rulesFire, meta: rulesFireMeta },
  { module: 'rules/fox', group: 'rules', tables: rulesFox, meta: rulesFoxMeta },
  { module: 'rules/world', group: 'rules', tables: rulesWorld, meta: rulesWorldMeta },
  { module: 'look/actors/deer', group: 'look', tables: lookActorsDeer, meta: lookActorsDeerMeta },
  { module: 'look/actors/fox', group: 'look', tables: lookActorsFox, meta: lookActorsFoxMeta },
  { module: 'look/actors/kit', group: 'look', tables: lookActorsKit, meta: lookActorsKitMeta },
  { module: 'look/actors/motion', group: 'look', tables: lookActorsMotion, meta: lookActorsMotionMeta },
  { module: 'look/actors/owlet', group: 'look', tables: lookActorsOwlet, meta: lookActorsOwletMeta },
  { module: 'look/actors/rabbit', group: 'look', tables: lookActorsRabbit, meta: lookActorsRabbitMeta },
  { module: 'look/actors/rig', group: 'look', tables: lookActorsRig, meta: lookActorsRigMeta },
  { module: 'look/actors/shared', group: 'look', tables: lookActorsShared, meta: lookActorsSharedMeta },
  { module: 'look/actors/stage', group: 'look', tables: lookActorsStage, meta: lookActorsStageMeta },
  { module: 'look/camera', group: 'look', tables: lookCamera, meta: lookCameraMeta },
  { module: 'look/fire', group: 'look', tables: lookFire, meta: lookFireMeta },
  { module: 'look/framing', group: 'look', tables: lookFraming, meta: lookFramingMeta },
  { module: 'look/ground', group: 'look', tables: lookGround, meta: lookGroundMeta },
  { module: 'look/motion', group: 'look', tables: lookMotion, meta: lookMotionMeta },
  { module: 'look/palette', group: 'look', tables: lookPalette, meta: lookPaletteMeta },
  { module: 'look/pixi/actors', group: 'look', tables: lookPixiActors, meta: lookPixiActorsMeta },
  { module: 'look/pixi/fire', group: 'look', tables: lookPixiFire, meta: lookPixiFireMeta },
  { module: 'look/pixi/scene', group: 'look', tables: lookPixiScene, meta: lookPixiSceneMeta },
  { module: 'look/quality', group: 'look', tables: lookQuality, meta: lookQualityMeta },
  { module: 'look/sky', group: 'look', tables: lookSky, meta: lookSkyMeta },
  { module: 'look/three/fire', group: 'look', tables: lookThreeFire, meta: lookThreeFireMeta },
  { module: 'look/three/refuges', group: 'look', tables: lookThreeRefuges, meta: lookThreeRefugesMeta },
  { module: 'look/three/scene', group: 'look', tables: lookThreeScene, meta: lookThreeSceneMeta },
  { module: 'look/three/terrain', group: 'look', tables: lookThreeTerrain, meta: lookThreeTerrainMeta },
  { module: 'look/three/trees', group: 'look', tables: lookThreeTrees, meta: lookThreeTreesMeta },
  { module: 'look/trees', group: 'look', tables: lookTrees, meta: lookTreesMeta },
  { module: 'sound/ambience', group: 'sound', tables: soundAmbience, meta: soundAmbienceMeta },
  { module: 'sound/mix', group: 'sound', tables: soundMix, meta: soundMixMeta },
  { module: 'sound/music', group: 'sound', tables: soundMusic, meta: soundMusicMeta },
  { module: 'sound/recipes', group: 'sound', tables: soundRecipes, meta: soundRecipesMeta },
  { module: 'sound/scene', group: 'sound', tables: soundScene, meta: soundSceneMeta },
  { module: 'sound/synth', group: 'sound', tables: soundSynth, meta: soundSynthMeta },
  { module: 'ui/feel', group: 'ui', tables: uiFeel, meta: uiFeelMeta },
  { module: 'ui/haptics', group: 'ui', tables: uiHaptics, meta: uiHapticsMeta },
  { module: 'ui/hud', group: 'ui', tables: uiHud, meta: uiHudMeta },
];

const META_SUFFIX = '_META';

interface Located extends TunableLocation {
  group: TunableGroup;
  meta: Meta;
  holder: Record<string, unknown>;
  leaf: string;
}

/** The object holding a leaf and its key, so `value` reads the live number. */
function holderOf(tables: Readonly<Record<string, unknown>>, table: string, path: string): [Record<string, unknown>, string] {
  if (path === '') return [tables as Record<string, unknown>, table];
  const parts = path.split('.');
  const leaf = parts.pop() ?? '';
  let o = tables[table] as Record<string, unknown>;
  for (const p of parts) o = o[p] as Record<string, unknown>;
  return [o, leaf];
}

/** Builds the key → leaf map. Throws on a prefix containing '.' or on a duplicate key, so no entry is ever overwritten. */
export function buildRegistry(modules: readonly ConfigModule[]): Map<string, Located> {
  const out = new Map<string, Located>();
  for (const m of modules) {
    for (const [name, tm] of Object.entries(m.meta)) {
      const table = name.slice(0, -META_SUFFIX.length);
      if (tm.prefix.includes('.')) throw new Error(`config prefix '${tm.prefix}' (${m.module}.${table}) contains '.'`);
      for (const [path, meta] of Object.entries(tm.leaves)) {
        const key = path === '' ? tm.prefix : `${tm.prefix}.${path}`;
        const prev = out.get(key);
        if (prev) throw new Error(`duplicate config key '${key}': ${prev.module}.${prev.table} and ${m.module}.${table}`);
        const [holder, leaf] = holderOf(m.tables, table, path);
        out.set(key, { module: m.module, table, path, group: m.group, meta, holder, leaf });
      }
    }
  }
  return out;
}

const REGISTRY = buildRegistry(CONFIG_MODULES);

/** Every numeric leaf of every config table, with its meta and its value now. No file paths (decision 8). */
export function listTunables(): readonly TunableEntry[] {
  const out: TunableEntry[] = [];
  for (const [key, l] of REGISTRY) out.push({ key, group: l.group, value: l.holder[l.leaf] as number, ...l.meta });
  return out;
}

/** Where a key's value is declared, for S1's save. Throws for an unknown key. */
export function locate(key: string): TunableLocation {
  const l = REGISTRY.get(key);
  if (!l) throw new Error(`unknown tunable ${key}`);
  return { module: l.module, table: l.table, path: l.path };
}
