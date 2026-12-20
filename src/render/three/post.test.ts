import { describe, expect, it, vi } from 'vitest';
import { WebGLRenderTarget } from 'three';
import { setSamples } from './post';

describe('setSamples', () => {
  it('disposes the target when the sample count changes so the new MSAA level is reallocated', () => {
    const rt = new WebGLRenderTarget(4, 4, { samples: 4 });
    const onDispose = vi.fn();
    rt.addEventListener('dispose', onDispose);
    expect(setSamples(rt, 0)).toBe(true);
    expect(rt.samples).toBe(0);
    expect(onDispose).toHaveBeenCalledTimes(1);
  });

  it('leaves the target allocated when the sample count is unchanged', () => {
    const rt = new WebGLRenderTarget(4, 4, { samples: 2 });
    const onDispose = vi.fn();
    rt.addEventListener('dispose', onDispose);
    expect(setSamples(rt, 2)).toBe(false);
    expect(onDispose).not.toHaveBeenCalled();
  });
});
