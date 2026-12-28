import { Container, Graphics } from 'pixi.js';
import { fbm1D } from '../../sim/noise';
import { hash01 } from '../../kernel/rng';

/** Layer-space tile width in base pixels (720-px-tall viewport). */
const TILE = 2048;
/** How far each layer polygon extends below its baseline (base px). */
export const DEPTH = 1400;

interface LayerSpec {
  baseline: number;
  amp: number;
  wavelength: number;
  octaves: number;
  gain: number;
  factor: number;
  reducedFactor: number;
  trees: null | { gapMin: number; gapMax: number; hMin: number; hMax: number; kind: 'tip' | 'single' | 'double' };
}

/** Design spec §A3. */
export const LAYERS: readonly LayerSpec[] = [
  { baseline: 0.58, amp: 70, wavelength: 900, octaves: 3, gain: 0.45, factor: 0.05, reducedFactor: 0.05, trees: null },
  { baseline: 0.64, amp: 55, wavelength: 600, octaves: 3, gain: 0.5, factor: 0.15, reducedFactor: 0.15, trees: { gapMin: 40, gapMax: 90, hMin: 10, hMax: 18, kind: 'tip' } },
  { baseline: 0.7, amp: 30, wavelength: 420, octaves: 2, gain: 0.5, factor: 0.3, reducedFactor: 0.3, trees: { gapMin: 10, gapMax: 22, hMin: 24, hMax: 48, kind: 'single' } },
  { baseline: 0.76, amp: 18, wavelength: 300, octaves: 2, gain: 0.5, factor: 0.5, reducedFactor: 0.3, trees: { gapMin: 18, gapMax: 40, hMin: 50, hMax: 110, kind: 'double' } },
];

function buildTile(spec: LayerSpec, seed: number, index: number): Graphics {
  const g = new Graphics();
  const x0 = index * TILE;
  const ridge = (lx: number): number => -spec.amp * fbm1D(lx / spec.wavelength, seed, spec.octaves, spec.gain);
  const pts: number[] = [];
  for (let x = 0; x <= TILE + 16; x += 16) pts.push(x, ridge(x0 + x));
  pts.push(TILE + 16, DEPTH, 0, DEPTH);
  g.poly(pts).fill(0xffffff);
  const t = spec.trees;
  if (t) {
    let x = hash01(index, seed) * t.gapMax;
    let k = 0;
    while (x < TILE) {
      const h = t.hMin + (t.hMax - t.hMin) * hash01(index * 977 + k, seed + 3);
      const base = ridge(x0 + x) + 4;
      if (t.kind === 'tip') {
        const w = 6 + 3 * hash01(index * 131 + k, seed + 5);
        g.poly([x - w / 2, base, x + w / 2, base, x, base - h]);
      } else if (t.kind === 'single') {
        const w = 0.42 * h;
        g.poly([x - w / 2, base, x + w / 2, base, x, base - h]);
      } else {
        const lw = 0.45 * h;
        const uw = 0.32 * h;
        g.poly([x - lw / 2, base, x + lw / 2, base, x, base - 0.62 * h]);
        g.poly([x - uw / 2, base - 0.38 * h, x + uw / 2, base - 0.38 * h, x, base - h]);
        g.rect(x - 1.5, base - 4, 3, 8);
      }
      x += t.gapMin + (t.gapMax - t.gapMin) * hash01(index * 7919 + k, seed + 11);
      k++;
    }
    g.fill(0xffffff);
  }
  return g;
}

/** Four tinted silhouette layers built from cached 2048-px tiles. */
export class Parallax {
  readonly layers: Container[] = [];
  private readonly tiles: Map<number, Graphics>[] = [];
  private seed = -1;

  constructor() {
    for (let i = 0; i < LAYERS.length; i++) {
      this.layers.push(new Container());
      this.tiles.push(new Map());
    }
  }

  setSeed(seed: number): void {
    if (seed === this.seed) return;
    this.seed = seed;
    for (let i = 0; i < this.tiles.length; i++) {
      const map = this.tiles[i];
      if (!map) continue;
      for (const g of map.values()) g.destroy();
      map.clear();
    }
  }

  /**
   * @param camXm camera world x (m) — layer scroll = camXm · 24 · factor base px
   * @param camYm camera world y (m) — layers rise slightly with the terrain trend
   */
  update(camXm: number, camYm: number, w: number, h: number, uiScale: number, ppm: number, colors: readonly number[], reducedMotion: boolean): void {
    for (let li = 0; li < LAYERS.length; li++) {
      const spec = LAYERS[li];
      const layer = this.layers[li];
      const map = this.tiles[li];
      if (!spec || !layer || !map) continue;
      const factor = reducedMotion ? spec.reducedFactor : spec.factor;
      const scroll = camXm * 24 * factor;
      const first = Math.floor(scroll / TILE);
      const last = Math.floor((scroll + w / uiScale) / TILE);
      for (const [idx, g] of map) {
        if (idx < first || idx > last) {
          g.destroy();
          map.delete(idx);
        }
      }
      const tint = colors[li] ?? 0xffffff;
      const y = h * spec.baseline + camYm * ppm * factor;
      for (let i = first; i <= last; i++) {
        let g = map.get(i);
        if (!g) {
          g = buildTile(spec, (this.seed ^ (li + 1)) >>> 0, i);
          map.set(i, g);
          layer.addChild(g);
        }
        g.scale.set(uiScale);
        g.x = (i * TILE - scroll) * uiScale;
        g.y = y;
        g.tint = tint;
      }
    }
  }

  destroy(): void {
    this.setSeed(-2);
  }
}
