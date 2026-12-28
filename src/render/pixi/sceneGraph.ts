import { Container, Graphics, Sprite } from 'pixi.js';
import { RefugeInset } from './inset';
import { Parallax } from './parallax';
import { buildPlayViews, type PlayViews } from './playViews';
import { SmokeVeil } from './smokeVeil';
import { createTextures, type Textures } from './textures';

/** Every view on the stage. Built once; the frame and the reactions draw into them. */
export interface SceneViews extends PlayViews {
  tex: Textures;
  sky: Sprite;
  parallax: Parallax;
  hazeBack: Graphics;
  /** The band of the world the heat shimmer bends: terrain, smoke veil, actors and flames. */
  playfield: Container;
  smokeVeil: SmokeVeil;
  hazeLow: Sprite;
  vignette: Sprite;
  /** Displacement map for the heat shimmer (never drawn itself). */
  shimmerMap: Sprite;
  inset: RefugeInset;
}

/** Builds the views and adds them to the stage, back to front. This order is what the player sees. */
export function buildScene(stage: Container, onCrownFlare: (x: number) => void): SceneViews {
  const tex = createTextures();
  const sky = new Sprite(tex.sky);
  const parallax = new Parallax();
  const hazeBack = new Graphics();
  const play = buildPlayViews(tex, { onCrownFlare });
  const { terrain, fire, actors } = play;
  const smokeVeil = new SmokeVeil();
  const playfield = new Container();
  playfield.addChild(terrain.view, smokeVeil.view, fire.glowLayer, actors.view, fire.flameLayer);

  const hazeFront = new Container();
  const hazeLow = new Sprite(tex.vRamp);
  const vignette = new Sprite(tex.vignette);
  vignette.tint = 0xffffff;
  hazeFront.addChild(hazeLow, vignette);

  const shimmerMap = new Sprite(tex.shimmer);
  shimmerMap.renderable = false;
  const inset = new RefugeInset(tex);

  stage.addChild(
    sky,
    ...parallax.layers,
    fire.plumeLayer,
    hazeBack,
    fire.wallLayer,
    playfield,
    fire.smokeLayer,
    fire.frontGlow,
    hazeFront,
    shimmerMap,
    inset.view,
  );
  return { ...play, tex, sky, parallax, hazeBack, playfield, smokeVeil, hazeLow, vignette, shimmerMap, inset };
}

/** Releases what the stage's own destroy doesn't: the inset, the parallax ridges and the shared textures. */
export function disposeScene(v: SceneViews): void {
  v.inset.destroy();
  v.parallax.destroy();
  v.tex.destroy();
}
