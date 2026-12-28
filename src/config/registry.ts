/**
 * M9.97 (architecture §4, decision 7): every tunable, built at load from the config modules and their `.meta.ts`
 * declarations. Only tests and, from S1, `src/studio-api/` import this file; game code never does (layering guard).
 */
import * as animals from './animals';
import * as animalsMeta from './animals.meta';
import * as actorsArt from './art/actors';
import * as actorsArtMeta from './art/actors.meta';
import * as fireArt from './art/fire';
import * as fireArtMeta from './art/fire.meta';
import * as groundArt from './art/ground';
import * as groundArtMeta from './art/ground.meta';
import * as skyArt from './art/sky';
import * as skyArtMeta from './art/sky.meta';
import * as treesArt from './art/trees';
import * as treesArtMeta from './art/trees.meta';
import * as audio from './audio';
import * as audioMeta from './audio.meta';
import * as engine from './engine';
import * as engineMeta from './engine.meta';
import * as fire from './fire';
import * as fireMeta from './fire.meta';
import * as fox from './fox';
import * as foxMeta from './fox.meta';
import type { Meta, TableMeta } from './meta';
import * as ui from './ui';
import * as uiMeta from './ui.meta';
import * as view from './view';
import * as viewMeta from './view.meta';
import * as world from './world';
import * as worldMeta from './world.meta';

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
  { module: 'animals', group: 'rules', tables: animals, meta: animalsMeta },
  { module: 'engine', group: 'rules', tables: engine, meta: engineMeta },
  { module: 'fire', group: 'rules', tables: fire, meta: fireMeta },
  { module: 'fox', group: 'rules', tables: fox, meta: foxMeta },
  { module: 'world', group: 'rules', tables: world, meta: worldMeta },
  { module: 'art/actors', group: 'look', tables: actorsArt, meta: actorsArtMeta },
  { module: 'art/fire', group: 'look', tables: fireArt, meta: fireArtMeta },
  { module: 'art/ground', group: 'look', tables: groundArt, meta: groundArtMeta },
  { module: 'art/sky', group: 'look', tables: skyArt, meta: skyArtMeta },
  { module: 'art/trees', group: 'look', tables: treesArt, meta: treesArtMeta },
  { module: 'view', group: 'look', tables: view, meta: viewMeta },
  { module: 'audio', group: 'sound', tables: audio, meta: audioMeta },
  { module: 'ui', group: 'ui', tables: ui, meta: uiMeta },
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

function build(): Map<string, Located> {
  const out = new Map<string, Located>();
  for (const m of CONFIG_MODULES) {
    for (const [name, tm] of Object.entries(m.meta)) {
      const table = name.slice(0, -META_SUFFIX.length);
      for (const [path, meta] of Object.entries(tm.leaves)) {
        const key = path === '' ? tm.prefix : `${tm.prefix}.${path}`;
        const [holder, leaf] = holderOf(m.tables, table, path);
        out.set(key, { module: m.module, table, path, group: m.group, meta, holder, leaf });
      }
    }
  }
  return out;
}

const REGISTRY = build();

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
