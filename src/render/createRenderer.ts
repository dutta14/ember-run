import { RENDER3D } from '../config';
import type { GameRenderer, QualitySetting, RenderFlags, RendererCallbacks, RendererKind } from './types';

/** `?renderer=2d|3d` (case-insensitive); anything else is treated as absent. */
export type RendererParam = RendererKind | null;

export function parseRendererParam(search: string): RendererParam {
  const v = new URLSearchParams(search).get('renderer')?.trim().toLowerCase();
  return v === '2d' || v === '3d' ? v : null;
}

export interface RendererChoiceInput {
  param: RendererParam;
  /** Stored View setting (null = automatic). */
  view: RendererKind | null;
  webgl2: boolean;
  /** This session already fell back from 3D (too slow or lost). */
  sessionFallback: boolean;
}

export interface RendererChoice {
  kind: RendererKind;
  /** Tell the player we're on 2D because the device can't run 3D. */
  notice: 'fallback2d' | null;
  /** The 3D renderer may ask to drop to 2D when Low is still too slow. */
  autoFallback: boolean;
}

/** Which renderer to start (architecture "Renderer selection"; PM spec selection table). */
export function selectRenderer(i: RendererChoiceInput): RendererChoice {
  const explicit = i.param ?? i.view;
  if (explicit === '2d') return { kind: '2d', notice: null, autoFallback: false };
  if (!i.webgl2) return { kind: '2d', notice: 'fallback2d', autoFallback: false };
  if (explicit === '3d') return { kind: '3d', notice: null, autoFallback: false };
  if (i.sessionFallback) return { kind: '2d', notice: null, autoFallback: false };
  return { kind: '3d', notice: null, autoFallback: true };
}

/** True when the browser can create a WebGL2 context. The probe context is released straight away. */
export function probeWebGL2(): boolean {
  try {
    const c = document.createElement('canvas');
    const gl = c.getContext('webgl2');
    if (!gl || gl.isContextLost()) return false;
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return true;
  } catch {
    return false;
  }
}

export interface RendererOptions {
  quality: QualitySetting;
  flags: RenderFlags;
  autoFallback: boolean;
  callbacks: RendererCallbacks;
  /** `?debug=1`: also load the 3D diagnostics producer (debug-only code players never fetch). */
  debug?: boolean;
}

export interface LoadedRenderer {
  renderer: GameRenderer;
  /** Set when 3D was wanted but couldn't start. */
  notice: 'fallback2d' | null;
}

async function create2d(host: HTMLElement): Promise<GameRenderer> {
  const { Renderer } = await import('./pixi/Renderer');
  return Renderer.create(host);
}

async function create3d(host: HTMLElement, opts: RendererOptions, signal: AbortSignal): Promise<GameRenderer> {
  const { ThreeRenderer } = await import('./three/ThreeRenderer');
  // Timed out while the chunk downloaded: don't build anything.
  signal.throwIfAborted();
  return ThreeRenderer.create(host, opts, signal);
}

/**
 * Start the chosen renderer. 3D gets `RENDER3D.LOAD_TIMEOUT_MS` to download and build;
 * if it throws or times out we start 2D instead and report `fallback2d`. On a timeout the
 * half-built 3D view is aborted (its canvas and context torn down) before 2D starts, even if
 * shader compilation never settles, so the host only ever holds one game canvas.
 */
export async function loadRenderer(host: HTMLElement, kind: RendererKind, opts: RendererOptions): Promise<LoadedRenderer> {
  if (kind === '2d') return { renderer: await create2d(host), notice: null };
  let timedOut = false;
  let timer: ReturnType<typeof setTimeout> | undefined;
  const abort = new AbortController();
  const attempt = create3d(host, opts, abort.signal).then((r) => {
    if (timedOut) {
      r.destroy();
      throw new Error('3D view finished loading after the timeout');
    }
    return r;
  });
  const timeout = new Promise<never>((_, reject) => {
    timer = setTimeout(() => {
      timedOut = true;
      const err = new Error('3D view took too long to load');
      abort.abort(err);
      reject(err);
    }, RENDER3D.LOAD_TIMEOUT_MS);
  });
  try {
    const renderer = await Promise.race([attempt, timeout]);
    return { renderer, notice: null };
  } catch (err) {
    console.warn('Falling back to the 2D view:', err);
    attempt.catch(() => {});
    return { renderer: await create2d(host), notice: 'fallback2d' };
  } finally {
    if (timer !== undefined) clearTimeout(timer);
  }
}
