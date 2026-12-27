import { Color, Vector4 } from 'three';
import { soundErrors } from '../../../audio/sounds';
import { loadVisualManifest } from '../../../content/visualManifest';
import { ContentRegistry } from '../../../content/registry';
import { coarsePointer, startTier } from '../../shared/tierManager';
import type { RendererOptions } from '../../types';
import type { Staged } from '../boot';
import type { Ember } from '../look';
import { createFogUniforms, type FogUniforms } from '../materials';
import { createContentLoader, type ContentLoader } from './loader';

/** What the scene is built from once the critical content is in (architecture §3.1): the uniforms its looks share, and the loader. */
export interface ContentPrelude {
  readonly fog: FogUniforms;
  readonly ember: Ember;
  readonly loader: ContentLoader;
  /** Settles once every critical entry (and each debug swap) for the starting tier is loaded; rejects if a critical one fails. */
  readonly ready: Promise<void>;
}

/**
 * The boot's first step (`bootThree`): the scene's fog and ember uniforms, the content loader on them, and the
 * critical preload (plus `?swap=` fixtures) at the tier the display will start on (the `startTier` rule `TierManager`
 * uses), with the shipped sound entries' problems in its errors. `attach` builds the renderer on them once loaded; an
 * abandoned start frees the loader.
 */
export function stageContent<R>(opts: Pick<RendererOptions, 'quality' | 'swaps'>, attach: (content: ContentPrelude) => R): Staged<R> {
  const fog = createFogUniforms();
  const ember: Ember = { uEmber: { value: new Vector4() }, uEmberCol: { value: new Color() } };
  const loader = createContentLoader(new ContentRegistry(loadVisualManifest()), { fog, ember });
  // A bad sound entry would play nothing; it is listed beside the visual manifest's problems, never thrown.
  for (const e of soundErrors()) loader.note(e);
  const content: ContentPrelude = { fog, ember, loader, ready: loader.preload(startTier(opts.quality, coarsePointer()), opts.swaps) };
  return { ready: content.ready, attach: () => attach(content), abandon: () => loader.destroy() };
}
