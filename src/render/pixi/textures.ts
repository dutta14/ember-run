import { Texture } from 'pixi.js';
import { cssHex, type RGB } from '../shared/palette';

function canvas(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d');
  if (!ctx) throw new Error('2D canvas unavailable');
  return [c, ctx];
}

/** Radial white disc with (1 − r)² alpha falloff. */
function softDisc(size: number): HTMLCanvasElement {
  const [c, ctx] = canvas(size, size);
  const img = ctx.createImageData(size, size);
  const r0 = size / 2;
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const d = Math.hypot(x + 0.5 - r0, y + 0.5 - r0) / r0;
      const a = d >= 1 ? 0 : (1 - d) * (1 - d);
      const k = (y * size + x) * 4;
      img.data[k] = img.data[k + 1] = img.data[k + 2] = 255;
      img.data[k + 3] = Math.round(a * 255);
    }
  }
  ctx.putImageData(img, 0, 0);
  return c;
}

/** White teardrop: round base, top 40% tapered to a point. */
function flameTongue(w: number, h: number): HTMLCanvasElement {
  const [c, ctx] = canvas(w, h);
  const img = ctx.createImageData(w, h);
  const cx = w / 2;
  for (let y = 0; y < h; y++) {
    const v = 1 - y / h; // 0 bottom → 1 top
    // Half-width profile: bulb at v≈0.3, tapering to a point at the top.
    const bulb = Math.sin(Math.min(1, v / 0.62) * Math.PI * 0.5 + 0.0001);
    const taper = v > 0.45 ? Math.pow(1 - (v - 0.45) / 0.55, 1.4) : 1;
    const half = (w / 2) * Math.max(0, bulb * taper) * 0.96;
    for (let x = 0; x < w; x++) {
      const dx = Math.abs(x + 0.5 - cx) / (half || 0.001);
      const core = dx >= 1 ? 0 : 1 - dx * dx;
      const vert = Math.min(1, v / 0.12) * (1 - Math.pow(v, 3) * 0.5);
      const a = Math.max(0, core * vert);
      const k = (y * w + x) * 4;
      img.data[k] = img.data[k + 1] = img.data[k + 2] = 255;
      img.data[k + 3] = Math.round(a * 255);
    }
  }
  ctx.putImageData(img, 0, 0);
  return c;
}

/** Five overlapping soft discs: a fluffy smoke puff. */
function smokePuff(size: number): HTMLCanvasElement {
  const [c, ctx] = canvas(size, size);
  const lobes: readonly [number, number, number][] = [
    [0.5, 0.55, 0.32],
    [0.34, 0.6, 0.24],
    [0.66, 0.6, 0.25],
    [0.44, 0.4, 0.24],
    [0.6, 0.42, 0.22],
  ];
  for (const [x, y, r] of lobes) {
    const g = ctx.createRadialGradient(x * size, y * size, 0, x * size, y * size, r * size);
    g.addColorStop(0, 'rgba(255,255,255,0.55)');
    g.addColorStop(0.6, 'rgba(255,255,255,0.28)');
    g.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, size, size);
  }
  return c;
}

function vignette(size: number): HTMLCanvasElement {
  const [c, ctx] = canvas(size, size);
  const g = ctx.createRadialGradient(size * 0.6, size * 0.5, size * 0.2, size * 0.6, size * 0.5, size * 0.78);
  g.addColorStop(0, 'rgba(26,8,6,0)');
  g.addColorStop(1, 'rgba(26,8,6,1)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, size, size);
  return c;
}

/** Horizontal white ramp, alpha (1 − u)² from left to right. */
function hRamp(w: number): HTMLCanvasElement {
  const [c, ctx] = canvas(w, 4);
  const img = ctx.createImageData(w, 4);
  for (let x = 0; x < w; x++) {
    const u = x / (w - 1);
    for (let y = 0; y < 4; y++) {
      const k = (y * w + x) * 4;
      img.data[k] = img.data[k + 1] = img.data[k + 2] = 255;
      img.data[k + 3] = Math.round((1 - u) * (1 - u) * 255);
    }
  }
  ctx.putImageData(img, 0, 0);
  return c;
}

/** Vertical white ramp: opaque at the bottom, transparent at the top. */
function vRamp(h: number): HTMLCanvasElement {
  const [c, ctx] = canvas(4, h);
  const g = ctx.createLinearGradient(0, 0, 0, h);
  g.addColorStop(0, 'rgba(255,255,255,0)');
  g.addColorStop(1, 'rgba(255,255,255,1)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 4, h);
  return c;
}

/** Light beam: soft left/right edges, fading out towards the top. */
function beam(w: number, h: number): HTMLCanvasElement {
  const [c, ctx] = canvas(w, h);
  const img = ctx.createImageData(w, h);
  for (let y = 0; y < h; y++) {
    const v = y / (h - 1);
    for (let x = 0; x < w; x++) {
      const u = x / (w - 1);
      const k = (y * w + x) * 4;
      img.data[k] = img.data[k + 1] = img.data[k + 2] = 255;
      img.data[k + 3] = Math.round(Math.sin(Math.PI * u) ** 1.5 * v ** 1.6 * 255);
    }
  }
  ctx.putImageData(img, 0, 0);
  return c;
}

/**
 * Heat-shimmer displacement map: smooth R/G noise under a soft envelope that is
 * exactly neutral (0.5) at the edges, so with clamped sampling only the area under
 * the map sprite is displaced.
 */
function shimmerNoise(size: number): HTMLCanvasElement {
  const [c, ctx] = canvas(size, size);
  const img = ctx.createImageData(size, size);
  const TAU = Math.PI * 2;
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const u = x / size;
      const v = y / size;
      const env = Math.sin(Math.PI * u) ** 2 * Math.sin(Math.PI * v) ** 1.5;
      const r = 0.5 + env * (0.25 * Math.sin(TAU * (v * 3 + u)) + 0.25 * Math.sin(TAU * (v * 7 - u * 2) + 1.3));
      const g = 0.5 + env * (0.3 * Math.sin(TAU * (v * 4 + u * 2) + 0.7) + 0.2 * Math.sin(TAU * (u * 3 - v * 5)));
      const k = (y * size + x) * 4;
      img.data[k] = Math.round(Math.min(1, Math.max(0, r)) * 255);
      img.data[k + 1] = Math.round(Math.min(1, Math.max(0, g)) * 255);
      if (env < 0.004) img.data[k] = img.data[k + 1] = 128;
      img.data[k + 2] = 128;
      img.data[k + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  return c;
}

export interface Textures {
  softDisc: Texture;
  flameTongue: Texture;
  smokePuff: Texture;
  vignette: Texture;
  hRamp: Texture;
  vRamp: Texture;
  beam: Texture;
  shimmer: Texture;
  sky: Texture;
  paintSky(top: RGB, mid: RGB, horizon: RGB): void;
  destroy(): void;
}

/** Generate every runtime texture once. */
export function createTextures(): Textures {
  const [skyCanvas, skyCtx] = canvas(4, 256);
  const sky = Texture.from(skyCanvas);
  const list: Texture[] = [];
  const tex = (c: HTMLCanvasElement): Texture => {
    const t = Texture.from(c);
    list.push(t);
    return t;
  };
  return {
    softDisc: tex(softDisc(64)),
    flameTongue: tex(flameTongue(32, 64)),
    smokePuff: tex(smokePuff(128)),
    vignette: tex(vignette(512)),
    hRamp: tex(hRamp(256)),
    vRamp: tex(vRamp(256)),
    beam: tex(beam(32, 128)),
    shimmer: (() => {
      const t = tex(shimmerNoise(256));
      t.source.addressMode = 'clamp-to-edge';
      return t;
    })(),
    sky,
    paintSky(top, mid, horizon) {
      const g = skyCtx.createLinearGradient(0, 0, 0, 256);
      g.addColorStop(0, cssHex(top));
      g.addColorStop(0.55, cssHex(mid));
      g.addColorStop(1, cssHex(horizon));
      skyCtx.fillStyle = g;
      skyCtx.fillRect(0, 0, 4, 256);
      sky.source.update();
    },
    destroy() {
      for (const t of list) t.destroy(true);
      sky.destroy(true);
    },
  };
}
