import { describe, expect, it } from 'vitest';
import { ICON_GRID, ICONS } from './iconPaths';

/** Every absolute point (end and control points) a path visits. Handles M L H V C S Q T A Z, absolute and relative. */
function points(d: string): [number, number][] {
  const toks = d.match(/[a-zA-Z]|-?(?:\d*\.\d+|\d+)/g) ?? [];
  const out: [number, number][] = [];
  const ARGS: Record<string, number> = { m: 2, l: 2, h: 1, v: 1, c: 6, s: 4, q: 4, t: 2, a: 7, z: 0 };
  let x = 0;
  let y = 0;
  let sx = 0;
  let sy = 0;
  let cmd = '';
  let i = 0;
  while (i < toks.length) {
    const tk = toks[i] as string;
    if (/[a-zA-Z]/.test(tk)) {
      cmd = tk;
      i++;
      if (cmd.toLowerCase() === 'z') {
        x = sx;
        y = sy;
      }
      continue;
    }
    const lc = cmd.toLowerCase();
    const rel = cmd === lc;
    const n = ARGS[lc] ?? 0;
    const a = toks.slice(i, i + n).map(Number);
    i += n;
    const px = (v: number): number => (rel ? x + v : v);
    const py = (v: number): number => (rel ? y + v : v);
    if (lc === 'h') x = px(a[0] ?? 0);
    else if (lc === 'v') y = py(a[0] ?? 0);
    else if (lc === 'a') [x, y] = [px(a[5] ?? 0), py(a[6] ?? 0)];
    else {
      for (let k = 0; k + 1 < n - 2; k += 2) out.push([px(a[k] ?? 0), py(a[k + 1] ?? 0)]);
      [x, y] = [px(a[n - 2] ?? 0), py(a[n - 1] ?? 0)];
    }
    if (lc === 'm') {
      [sx, sy] = [x, y];
      cmd = rel ? 'l' : 'L';
    }
    out.push([x, y]);
  }
  return out;
}

describe('icon grid table (U4)', () => {
  const half = ICON_GRID.stroke / 2;
  const lo = half;
  const hi = ICON_GRID.size - half;

  it.each(Object.entries(ICONS))('keeps every point of %s inside the grid, stroke included', (_name, def) => {
    const all = [...def.paths, ...('fills' in def ? def.fills : [])].flatMap(points);
    expect(all.length).toBeGreaterThan(0);
    for (const [x, y] of all) {
      expect(x).toBeGreaterThanOrEqual(lo);
      expect(x).toBeLessThanOrEqual(hi);
      expect(y).toBeGreaterThanOrEqual(lo);
      expect(y).toBeLessThanOrEqual(hi);
    }
  });

  it('fills the live area: each redrawn glyph spans at least half the grid', () => {
    for (const name of ['deer', 'rabbit', 'owlet', 'windArrow', 'droplet', 'hourglass'] as const) {
      const pts = ICONS[name].paths.flatMap(points);
      const w = Math.max(...pts.map((p) => p[0])) - Math.min(...pts.map((p) => p[0]));
      const h = Math.max(...pts.map((p) => p[1])) - Math.min(...pts.map((p) => p[1]));
      expect(Math.max(w, h), name).toBeGreaterThanOrEqual(ICON_GRID.size / 2);
    }
  });
});
