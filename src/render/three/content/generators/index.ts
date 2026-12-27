import type { GeneratorName, Tier } from '../../../../content/contract';
import type { ProceduralSource } from '../../../../content/schema';
import type { ContentModel, LookContext } from '../types';
import { followerBatch } from './followers';
import { foxModel } from './fox';
import { boulderKit, logKit, stumpKit } from './props';
import { rockModel } from './rock';
import { shrubKit, trunkKit, tuftKit } from './scenery';
import { treeKit } from './trees';

/** A generator builds one entry's shared resources for a tier, from the manifest's `source.params`. */
type Generator = (ctx: LookContext, tier: Tier, params: ProceduralSource['params']) => ContentModel;

/**
 * Procedural generators (architecture §3.3): a manifest `source.generator` name → the builder behind it. Each returns
 * the same `ContentModel` an authored file gives, so the loader and the debug placement can't tell them apart. Only
 * modules in this folder may import a builder (`generators.guard.test.ts`). Typed against the contract's list, so a
 * name with no generator (or the reverse) is a type error (decision 15).
 */
export const GENERATORS: Readonly<Record<GeneratorName, Generator>> = {
  fox: foxModel,
  rabbit: () => followerBatch('rabbit'),
  deer: () => followerBatch('deer'),
  owlet: () => followerBatch('owlet'),
  'parent-owl': () => followerBatch('parent-owl'),
  pine: () => treeKit('pine'),
  fir: () => treeKit('fir'),
  aspen: () => treeKit('aspen'),
  boulder: boulderKit,
  log: logKit,
  stump: stumpKit,
  'refuge-rock': rockModel,
  shrub: shrubKit,
  tuft: tuftKit,
  trunk: trunkKit,
};
