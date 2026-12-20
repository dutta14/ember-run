import { describe, expect, it } from 'vitest';
import { parseRendererParam, selectRenderer, type RendererChoiceInput } from './createRenderer';

const auto: RendererChoiceInput = { param: null, view: null, webgl2: true, sessionFallback: false };

describe('parseRendererParam', () => {
  it('reads 2d and 3d from the query string regardless of case', () => {
    expect(parseRendererParam('?renderer=2d')).toBe('2d');
    expect(parseRendererParam('?seed=1&renderer=3D')).toBe('3d');
  });

  it('treats a missing or unknown renderer value as absent', () => {
    expect(parseRendererParam('')).toBeNull();
    expect(parseRendererParam('?renderer=4d')).toBeNull();
  });
});

describe('selectRenderer', () => {
  it('starts the 3D view with automatic fallback when nothing is chosen and WebGL2 works', () => {
    expect(selectRenderer(auto)).toEqual({ kind: '3d', notice: null, autoFallback: true });
  });

  it('falls back to 2D with a notice when the device has no WebGL2', () => {
    expect(selectRenderer({ ...auto, webgl2: false })).toEqual({ kind: '2d', notice: 'fallback2d', autoFallback: false });
  });

  it('honours a 2D query parameter even when the stored view is 3D', () => {
    expect(selectRenderer({ ...auto, param: '2d', view: '3d' }).kind).toBe('2d');
  });

  it('lets the query parameter override a stored 2D view', () => {
    expect(selectRenderer({ ...auto, param: '3d', view: '2d' })).toEqual({ kind: '3d', notice: null, autoFallback: false });
  });

  it('keeps an explicitly chosen 3D view from auto-falling back to 2D', () => {
    expect(selectRenderer({ ...auto, view: '3d', sessionFallback: true })).toEqual({ kind: '3d', notice: null, autoFallback: false });
  });

  it('stays on 2D for the rest of a session that already fell back from automatic 3D', () => {
    expect(selectRenderer({ ...auto, sessionFallback: true })).toEqual({ kind: '2d', notice: null, autoFallback: false });
  });

  it('still shows the no-WebGL2 notice when 3D was asked for explicitly', () => {
    expect(selectRenderer({ ...auto, param: '3d', webgl2: false })).toEqual({ kind: '2d', notice: 'fallback2d', autoFallback: false });
  });
});

describe('renderer selection edge cases', () => {
  it('treats an empty or unsupported renderer value as absent', () => {
    expect(parseRendererParam('?renderer=')).toBeNull();
    expect(parseRendererParam('?renderer=webgpu')).toBeNull();
    expect(parseRendererParam('?renderer=foo')).toBeNull();
  });

  it('reads an upper-case 2D value as the 2D view', () => {
    expect(parseRendererParam('?renderer=2D')).toBe('2d');
  });

  it('starts 3D with an unknown renderer value when WebGL2 works', () => {
    const param = parseRendererParam('?renderer=webgpu');
    expect(selectRenderer({ ...auto, param }).kind).toBe('3d');
  });

  it('shows no notice for an explicit 2D choice even without WebGL2', () => {
    expect(selectRenderer({ ...auto, param: '2d', webgl2: false })).toEqual({ kind: '2d', notice: null, autoFallback: false });
  });

  it('ignores the session fallback when 3D is asked for in the URL', () => {
    expect(selectRenderer({ ...auto, param: '3d', sessionFallback: true }).kind).toBe('3d');
  });
});
