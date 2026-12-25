import { describe, expect, it } from 'vitest';
import { Renderer } from './Renderer';

describe('2D renderer diagnostics (M5)', () => {
  it('reports exactly { kind: "2d" } and ignores detail', () => {
    const r = Object.create(Renderer.prototype) as Renderer;
    expect(r.diagnostics()).toStrictEqual({ kind: '2d' });
    expect((r.diagnostics as (o?: { detail?: boolean }) => unknown)({ detail: true })).toStrictEqual({ kind: '2d' });
  });

  it('implements none of the 3D-only hooks', () => {
    for (const k of ['syncGpu', 'snapCamera', 'projectToScreen'] as const) expect(k in Renderer.prototype, k).toBe(false);
  });
});
