import { Color, Vector3, type Camera, type Vector2, type Vector4 } from 'three';
import { PINE_PRESENTATION } from '../../biomes/pine/presentation';
import { SKY_ART } from '../../config/look/sky';

/**
 * M4.94 calm-scene fidelity (design spec §2–§4): the sky gradient is anchored to the projected crest of the
 * farthest drawn ridge, the sun sits in the visible band above it, and the ridge/fog haze takes its colour
 * from that sky. Pure helpers are exported for tests; `SkyAnchor` wires them per view (main and inset).
 */
const A = SKY_ART.SKY_ANCHOR;

/** Gradient band height (fraction of frame height from the top) for a crest at clip-space y `ndcY`. */
export function horizonFrac(ndcY: number, visible: boolean, fallback: number = A.insetFallback): number {
  const t = visible && ndcY >= -1 && ndcY <= 1 ? 0.5 - 0.5 * ndcY + A.glowBelow : fallback;
  return Math.min(A.bandMax, Math.max(A.bandMin, t));
}

export interface SunPlace {
  /** Centre (0..1 from the top-left; y in frame-height units). */
  x: number;
  y: number;
  /** Radius as a fraction of frame height. */
  r: number;
  /** Disc visibility 0..1 (fades once the crest would cover more than `sunCover` of it). */
  k: number;
}

/** §3 sun placement for a band of height `hY` in a `w × h` frame with radius `rH` (fraction of height). */
export function sunInBand(hY: number, w: number, h: number, rH: number, out: SunPlace): SunPlace {
  out.r = rH;
  const portrait = w < h;
  out.x = portrait ? A.sunX[1] : A.sunX[0];
  out.y = Math.min(A.sunYMax, Math.max(rH + (portrait ? A.sunTopPx / h : 0.012), hY * A.sunBandY));
  const crest = hY - A.glowBelow;
  const line = out.y + out.r * (1 - 2 * A.sunCover);
  out.k = Math.min(1, Math.max(0, (crest - line + A.sunFadeW) / A.sunFadeW));
  return out;
}

const sst = (t: number): number => t * t * (3 - 2 * t);

/** CPU mirror of the sky gradient (`SKY_GLSL` `erSkyAt`) at band position `tb` (0 top → 1 horizon), linear RGB. */
export function skyAt(tb: number, top: Color, mid: Color, hor: Color, out: Color): Color {
  const t = Math.min(1, Math.max(0, tb));
  if (t < 0.55) return out.copy(top).lerp(mid, sst(t / 0.55));
  return out.copy(mid).lerp(hor, Math.pow((t - 0.55) / 0.45, 1.4));
}

const tmpC = new Color();
/** §4 aerial colour at band position `tb`: the sky there, biased toward the horizon glow. */
export function aerialAt(tb: number, top: Color, mid: Color, hor: Color, out: Color): Color {
  skyAt(Math.min(tb, A.aerialT), top, mid, hor, out);
  return out.lerp(skyAt(1, top, mid, hor, tmpC), A.horizonBias);
}

/**
 * §4/§7 haze weight toward the fire path for nearness `n`: 0 below `hazeN[0]` (the calm sky haze holds while the
 * fire is still far), then eases in to exactly `n` from `hazeN[1]` (the old fire path, unchanged).
 */
export function hazeW(n: number): number {
  const t = Math.min(1, Math.max(0, (n - A.hazeN[0]) / (A.hazeN[1] - A.hazeN[0])));
  return n * sst(t);
}

/** The calm aerial colour (§4, about `#bacfd4`) from the calm sky stops, linear RGB. */
export function calmAerial(out: Color): Color {
  const S = PINE_PRESENTATION.SKY;
  return aerialAt(1, new Color(S.top[0]), new Color(S.mid[0]), new Color(S.horizon[0]), out);
}

interface SkyTarget {
  readonly top: Color;
  readonly mid: Color;
  readonly horizon: Color;
  readonly sun: Vector4;
  readonly view: Vector2;
  readonly anchorU: { uHorizonY: { value: number }; uCloudOct: { value: number } };
}

/** Per-view anchor state: projects the far crest, places the sun, keeps the ridges' shared horizon uniform. */
export class SkyAnchor {
  private readonly p = new Vector3();
  private readonly place: SunPlace = { x: 0, y: 0, r: 0, k: 1 };
  hY = 0.12;
  /** M5 diagnostics record: the inset's last anchored sky, mutated in place (`drawn` false until the inset draws, cleared each run). */
  readonly insetSky = { horizonY: 0, sunAlpha: 0, drawn: false };

  /**
   * `crest` is the world point of the farthest drawn ridge's mean crest (x is replaced by `camX`).
   * `rH` is the sun radius as a fraction of the view height, `discA` its alpha before the band fade, `oct` the
   * cloud shape octaves (≤ 3 takes the Low path). The inset hides the disc and uses the Low cloud path (§8).
   */
  apply(sky: SkyTarget, camera: Camera, crest: Vector3, camX: number, w: number, h: number, rH: number, discA: number, oct: number, inset: boolean): void {
    const v = this.p.set(camX, crest.y, crest.z).project(camera);
    this.hY = horizonFrac(v.y, v.z < 1, inset ? A.insetFallback : A.bandMin);
    sky.anchorU.uHorizonY.value = this.hY;
    const s = sunInBand(this.hY, w, h, rH, this.place);
    sky.sun.set(s.x, s.y, s.r, inset ? 0 : discA * s.k);
    sky.anchorU.uCloudOct.value = inset ? Math.min(oct, A.cloud.oct.low) : oct;
    sky.view.set(w, h);
    if (!inset) return;
    const r = this.insetSky;
    r.horizonY = this.hY;
    r.sunAlpha = sky.sun.w;
    r.drawn = true;
  }
}
