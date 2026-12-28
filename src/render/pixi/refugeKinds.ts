import type { Graphics } from 'pixi.js';
import { hash01 } from '../../kernel/rng';
import type { RefugeDefOf, Terrain } from '../../sim/terrain';
import type { RefugeKind } from '../../sim/types';
import type { Atmosphere } from '../shared/palette';
import { rockPerch, spreadPerch } from '../shared/perch';
import type { Camera } from './camera';

export interface RefugeDrawCtx {
  readonly g: Graphics;
  readonly cam: Camera;
  readonly atm: Atmosphere;
  readonly time: number;
  readonly reducedMotion: boolean;
}

type DrawFn<K extends RefugeKind> = (ctx: RefugeDrawCtx, def: RefugeDefOf<K>) => void;
/** Where sheltered animal `k` of `total` rests (x, ground y), or null for the stream's water huddle. */
type PerchFn<K extends RefugeKind> = (def: RefugeDefOf<K>, k: number, total: number, terrain: Terrain, foxX: number | null) => { x: number; y: number };

/** Pixi fallback (design-spec §8: simple versions): `under` draws behind the ground body, `over` on top of it. */
interface RefugeDraw<K extends RefugeKind = RefugeKind> {
  readonly under: DrawFn<K> | null;
  readonly over: DrawFn<K> | null;
  readonly perch: PerchFn<K> | null;
}

function drawStream({ g, cam, atm, time, reducedMotion }: RefugeDrawCtx, r: RefugeDefOf<'stream'>): void {
  const xa = cam.sx(r.x0 - 0.6);
  const xb = cam.sx(r.x1 + 0.6);
  const top = cam.sy(r.waterY);
  const bot = cam.sy(r.bedY - 0.4);
  g.rect(xa, top, xb - xa, bot - top).fill(atm.water);
  g.rect(xa, top - 1, xb - xa, 2).fill(atm.waterLine);
  // Drifting highlight dashes (flat + horizontal = safe).
  const drift = reducedMotion ? 0 : time * 0.15;
  const span = r.x1 - r.x0 + 1.2;
  for (let i = 0; i < 3; i++) {
    const len = 0.4 + 0.5 * hash01(r.id * 7 + i, 91);
    const off = (hash01(r.id * 13 + i, 37) * span + drift * (1 + i * 0.3)) % span;
    const x = r.x0 - 0.6 + off;
    const xe = Math.min(r.x1 + 0.6, x + len);
    if (xe <= x) continue;
    const y = r.waterY - 0.12 - i * 0.1;
    g.rect(cam.sx(x), cam.sy(y), (xe - x) * cam.ppm, 1.5).fill({ color: atm.waterDash, alpha: atm.waterDashAlpha });
  }
}

export const ROCK_TOP = 0x4a4844;
export const ROCK_LIP = 0xa8a398;
export const ROCK_SIDE = 0x3a3834;
export const ROCK_LICHEN = [0xa4a868, 0xb89a52] as const;
export const ROCK_TUFT = 0x7a8a3a;

/**
 * The outcrop: one faceted granite block per sim boulder (its flat top is the column height the fox
 * and the animals stand on), a pale lip along each top, lichen flecks and grass in the cracks.
 */
function drawRock({ g, cam }: RefugeDrawCtx, r: RefugeDefOf<'rock'>): void {
  r.boulders.forEach((b, i) => {
    const xa = b.x0 - 0.55;
    const xb = b.x1 - 0.45;
    const foot = b.foot - 0.4;
    const j = (k: number): number => (hash01(r.id * 31 + i, k) - 0.5) * 0.08;
    const pts = [xa - 0.25, foot, xa - 0.1, b.top - 0.3 + j(1), xa + 0.15, b.top + j(2), (xa + xb) / 2, b.top + 0.03, xb - 0.15, b.top + j(3), xb + 0.1, b.top - 0.28 + j(4), xb + 0.25, foot];
    const flat: number[] = [];
    for (let k = 0; k < pts.length; k += 2) flat.push(cam.sx(pts[k] ?? 0), cam.sy(pts[k + 1] ?? 0));
    g.poly(flat).fill(ROCK_TOP);
    // Shaded lower half, then the lit lip along the top facets.
    g.poly([cam.sx(xa - 0.2), cam.sy(b.top - 0.45), cam.sx(xb + 0.2), cam.sy(b.top - 0.45), cam.sx(xb + 0.25), cam.sy(foot), cam.sx(xa - 0.25), cam.sy(foot)]).fill({ color: ROCK_SIDE, alpha: 0.8 });
    g.poly(flat.slice(2, 12)).stroke({ color: ROCK_LIP, width: 2 });
    for (let k = 0; k < 3; k++) {
      const lx = xa + 0.3 + hash01(r.id * 7 + i, k + 11) * (xb - xa - 0.6);
      const ly = b.top - 0.15 - hash01(r.id * 7 + i, k + 13) * 0.35;
      g.circle(cam.sx(lx), cam.sy(ly), 1.5 + hash01(r.id + i, k + 15) * 1.5).fill(ROCK_LICHEN[k & 1] ?? ROCK_LIP);
    }
    const prev = r.boulders[i - 1];
    if (prev) {
      const x = b.x0 - 0.5;
      const y = Math.min(prev.top, b.top) - 0.05;
      for (let k = -1; k <= 1; k++) g.moveTo(cam.sx(x + k * 0.06), cam.sy(y)).lineTo(cam.sx(x + k * 0.14), cam.sy(y + 0.3 - Math.abs(k) * 0.08));
      g.stroke({ color: ROCK_TUFT, width: 1.5 });
    }
  });
}

export const MEADOW_LINE = 0xe6e0d6;

/** Burnt ground: a dashed line along the span (0.6 m on, 0.4 m off). */
function drawMeadow({ g, cam }: RefugeDrawCtx, r: RefugeDefOf<'meadow'>): void {
  const y = cam.sy(r.waterY) - 3;
  for (let x = r.x0; x < r.x1; x += 1) {
    const xe = Math.min(r.x1, x + 0.6);
    g.rect(cam.sx(x), y, (xe - x) * cam.ppm, 2).fill({ color: MEADOW_LINE, alpha: 0.85 });
  }
}

const REFUGE_DRAW: { readonly [K in RefugeKind]: RefugeDraw<K> } = {
  stream: { under: drawStream, over: null, perch: null },
  rock: {
    under: null,
    over: drawRock,
    perch: (d, k, total, terrain, foxX) => {
      const p = rockPerch(d, k, total, foxX);
      return { x: p.x, y: p.y ?? terrain.heightAt(p.x) };
    },
  },
  meadow: {
    under: null,
    over: drawMeadow,
    perch: (d, k, total, terrain, foxX) => {
      const x = spreadPerch(d.x0 + 0.5, d.x1 - 0.5, k, total, foxX).x;
      return { x, y: terrain.heightAt(x) };
    },
  },
};

/** The draw row for `def`, typed so it takes that def. */
export function drawOf<K extends RefugeKind>(def: RefugeDefOf<K>): RefugeDraw<K> {
  return REFUGE_DRAW[def.kind];
}
