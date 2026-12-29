import { RENDER3D } from '../config/look/camera';
import type { GameRenderer, RendererOptions } from './types';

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

async function create3d(host: HTMLElement, opts: RendererOptions, signal: AbortSignal): Promise<GameRenderer> {
  const { ThreeRenderer } = await import('./three/ThreeRenderer');
  // Timed out while the chunk downloaded: don't build anything.
  signal.throwIfAborted();
  return ThreeRenderer.create(host, opts, signal);
}

/**
 * Start the 3D view. It gets `RENDER3D.LOAD_TIMEOUT_MS` to download and build; if the chunk
 * fails, `ThreeRenderer.create` throws or the timeout fires, this rejects and the host shows the
 * error screen. On a timeout the half-built view is aborted (its canvas and context torn down),
 * even if shader compilation never settles, and a view that finishes late is destroyed, so the
 * page never holds a game canvas behind the error screen.
 */
export async function loadRenderer(host: HTMLElement, opts: RendererOptions): Promise<GameRenderer> {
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
    return await Promise.race([attempt, timeout]);
  } catch (err) {
    attempt.catch(() => {});
    throw err;
  } finally {
    if (timer !== undefined) clearTimeout(timer);
  }
}
