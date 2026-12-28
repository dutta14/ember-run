import { ActorsView } from './actors/view';
import { FireView, type FireViewOptions } from './fire/view';
import { TerrainView } from './terrainView';
import type { Textures } from './textures';

/** The views that draw a stretch of the world. The main scene and the refuge inset each own a set. */
export interface PlayViews {
  terrain: TerrainView;
  fire: FireView;
  actors: ActorsView;
}

export function buildPlayViews(tex: Textures, fireOpts: FireViewOptions): PlayViews {
  const terrain = new TerrainView();
  const fire = new FireView(tex, fireOpts);
  return { terrain, fire, actors: new ActorsView(tex, fire.glowLayer) };
}
