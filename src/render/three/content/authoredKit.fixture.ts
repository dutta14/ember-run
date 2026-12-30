import { readFileSync } from 'node:fs';
import { Color, Vector4 } from 'three';
import { WebIO } from '@gltf-transform/core';
import type { Tier } from '../../../content/contract';
import type { ContentEntry } from '../../../content/schema';
import type { RockFormation } from '../../shared/rockShelter';
import { createFogUniforms } from '../materials';
import type { KitShapes } from '../refugeKinds/rockKit';
import { parseRockKit } from './gltf';
import type { ModelContent, RockKitPlacer } from './types';

/**
 * Test-only: the shipped refuge rock kits (M9.982 WP-3) read from `assets/` and `content/` on disk, for node tests. Their
 * textures are dropped (node has no image decoder; the assembler and the slot rays never read them).
 */

const ROOT = new URL('../../../../', import.meta.url);
export const AUTHORED_IDS: Record<RockFormation, string> = { pile: 'refuge-rock-pile', knoll: 'refuge-rock-knoll' };

export const authoredEntry = (formation: RockFormation): ContentEntry =>
  JSON.parse(readFileSync(new URL(`content/refuges/${AUTHORED_IDS[formation]}.json`, ROOT), 'utf8')) as ContentEntry;

/** The kit's file for `tier`, as shipped, its textures dropped. */
export async function authoredBytes(formation: RockFormation, tier: Tier): Promise<ArrayBuffer> {
  const io = new WebIO();
  const doc = await io.readBinary(new Uint8Array(readFileSync(new URL(`assets/refuges/${AUTHORED_IDS[formation]}/${tier}.glb`, ROOT))));
  for (const t of doc.getRoot().listTextures()) t.dispose();
  const b = await io.writeBinary(doc);
  return b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength) as ArrayBuffer;
}

const ctx = { fog: createFogUniforms(), ember: { uEmber: { value: new Vector4() }, uEmberCol: { value: new Color() } } };

/** The shipped kit parsed as the game parses it. */
export async function authoredKit(formation: RockFormation, tier: Tier): Promise<ModelContent & { rockKit: RockKitPlacer }> {
  const m = await parseRockKit(await authoredBytes(formation, tier), authoredEntry(formation), ctx);
  if (!m.rockKit) throw new Error(`${formation} ${tier}: not a rock kit`);
  return m as ModelContent & { rockKit: RockKitPlacer };
}

/** Every shipped kit's measured shapes, per formation and tier. */
export async function authoredShapes(): Promise<Record<RockFormation, Record<Tier, KitShapes>>> {
  const out = { pile: {}, knoll: {} } as Record<RockFormation, Record<Tier, KitShapes>>;
  for (const f of ['pile', 'knoll'] as const)
    for (const t of ['high', 'medium', 'low'] as const) {
      const m = await authoredKit(f, t);
      out[f][t] = m.rockKit.shapes;
      m.dispose();
    }
  return out;
}
