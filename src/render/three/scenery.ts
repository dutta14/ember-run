import { type Camera, Vector3 } from 'three';
import { SKY_ART } from '../../config/look/sky';
import type { QualityTier } from '../types';
import type { Backdrop } from './backdrop';
import { l3 } from './colorMath';
import type { ContentTiers } from './content/tiers';
import type { Forest } from './forest';
import type { Frame } from './frame';
import type { PropsView } from './props';
import type { RidgeLight, Ridges } from './ridges';
import type { SkyQuads } from './sky';
import type { SkyAnchor } from './skyAnchor';
import type { TerrainView } from './terrain';
import type { TreesView } from './trees';

interface SceneryParts {
  sky: SkyQuads;
  ridges: Ridges;
  skyAnchor: SkyAnchor;
  forest: Forest;
  backdrop: Backdrop;
  terrain: TerrainView;
  trees: TreesView;
  props: PropsView;
  /** The scenery's content claims (trees, props, understorey, the foreground trunk) and their tier swaps. */
  tiers: ContentTiers;
}

/** Biome scenery: sky and its anchor, far ridges, the forest (gameplay row and backdrop rows), ground, water and props. */
export class Scenery {
  readonly sky: SkyQuads;
  readonly ridges: Ridges;
  readonly skyAnchor: SkyAnchor;
  readonly forest: Forest;
  readonly backdrop: Backdrop;
  readonly terrain: TerrainView;
  readonly trees: TreesView;
  readonly props: PropsView;
  readonly tiers: ContentTiers;
  private readonly crestP = new Vector3();
  private lastSeed = -1;

  constructor(p: SceneryParts) {
    this.sky = p.sky;
    this.ridges = p.ridges;
    this.skyAnchor = p.skyAnchor;
    this.forest = p.forest;
    this.backdrop = p.backdrop;
    this.terrain = p.terrain;
    this.trees = p.trees;
    this.props = p.props;
    this.tiers = p.tiers;
  }

  /** New run: props and tree state, the inset sky, and the ridges when the seed changes. */
  reset(seed: number): void {
    this.props.reset();
    this.trees.reset();
    this.skyAnchor.insetSky.drawn = false;
    if (seed !== this.lastSeed) {
      this.lastSeed = seed;
      this.ridges.setSeed(seed);
    }
  }

  /** Forest instances (backdrop rows, then the gameplay row), ground, props, ridges, then the sky anchored to the crest. */
  update(f: Frame, camera: Camera, w: number, h: number, ridgeLight: RidgeLight, tier: QualityTier): void {
    this.forest.begin();
    this.backdrop.update(f, camera, w);
    this.terrain.update(f);
    // ── M3.7 B: world detail ──
    this.props.update(f);
    this.trees.update(f);
    this.forest.end();
    this.ridges.update(f, ridgeLight);
    this.tiers.request(tier);
    this.anchorSky(f, camera, f.camX, w, h, f.n, false, tier);
  }

  /** M4.94: anchor the sky band and sun to the far crest as seen by `cam` (main view, or the inset at `x`). */
  anchorSky(f: Frame, cam: Camera, x: number, w: number, h: number, n: number, inset: boolean, tier: QualityTier): void {
    const S = f.look.SKY;
    const rH = l3((S.sunR[0] * Math.min(w, h)) / h, S.sunR[1], S.sunR[2], n);
    const crest = this.ridges.farCrest(f.art.ridges, this.crestP);
    this.skyAnchor.apply(this.sky, cam, crest, x, w, h, rH, l3(S.sunDiscA[0], S.sunDiscA[1], S.sunDiscA[2], n), SKY_ART.SKY_ANCHOR.cloud.oct[tier], inset);
  }

  /** Hide the main-view-only layers (screen overlay, foreground trunks) for the inset draw, or show them again. */
  mainOnly(on: boolean): void {
    this.sky.overlay.visible = on;
    this.backdrop.fg.visible = on;
  }
}
