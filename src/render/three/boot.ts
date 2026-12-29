import { type Camera, NeutralToneMapping, type Object3D, PCFShadowMap, type Scene, SRGBColorSpace, WebGLRenderer } from 'three';

type Diagnostics = typeof import('./diagnostics');

/** What `bootThree` needs from the renderer it builds: the scene and camera to precompile, the debug slot, teardown. */
interface Bootable {
  readonly scene: Scene;
  readonly camera: Camera;
  diag: Diagnostics | null;
  destroy(): void;
}

/** The renderer before its views exist: the critical-content preload, the views built on it, or its loader freed. */
export interface Staged<R> {
  readonly ready: Promise<void>;
  attach(): R;
  abandon(): void;
}

/**
 * WebGL setup, canvas attach, then in order (architecture §3.1): the critical-content preload (`ready`), the views
 * attach (built from the loaded handles, in the pre-M9 allocation and add order; the title screen waits behind it),
 * the up-front compile, and the debug-only diagnostics chunk. `signal` aborts a slow start at any step (load timeout),
 * and a failed critical entry fails the start (the host shows the can't-start screen): either way the partial renderer
 * (or the staged loader) is torn down and the promise rejects.
 */
export async function bootThree<R extends Bootable>(host: HTMLElement, debug: boolean | undefined, signal: AbortSignal | undefined, make: (gl: WebGLRenderer) => Staged<R>): Promise<R> {
  signal?.throwIfAborted();
  // No default-framebuffer MSAA: anti-aliasing comes from the composer target per tier (Low: none).
  const gl = new WebGLRenderer({ antialias: false, alpha: false, powerPreference: 'high-performance', stencil: false });
  gl.outputColorSpace = SRGBColorSpace;
  gl.toneMapping = NeutralToneMapping;
  gl.toneMappingExposure = 1;
  gl.info.autoReset = false;
  // ── M4.5 A2 (A8): actor materials carry a waterline clip plane (actors.ts `waterClip`). ──
  gl.localClippingEnabled = true;
  // ── M3.7 A: one sun shadow map (High). r187 folded PCFSoft into PCF (Vogel-disk soft taps, radius-driven). ──
  gl.shadowMap.enabled = true;
  gl.shadowMap.type = PCFShadowMap;
  gl.shadowMap.autoUpdate = false;
  gl.setClearColor(0x1d3b4a, 1);
  const canvas = gl.domElement;
  canvas.setAttribute('aria-hidden', 'true');
  canvas.classList.add('stage-canvas');
  host.appendChild(canvas);
  let staged: Staged<R> | undefined;
  let r: R | undefined;
  let onAbort: (() => void) | undefined;
  try {
    staged = make(gl);
    // Preload and compile can hang (slow network, some drivers), so an abort wins each race and we clean up below.
    const aborted = new Promise<never>((_, reject) => {
      onAbort = () => reject(signal?.reason ?? new Error('3D view start aborted'));
      if (signal?.aborted) onAbort();
      else signal?.addEventListener('abort', onAbort, { once: true });
    });
    await Promise.race([staged.ready, aborted]);
    signal?.throwIfAborted();
    r = staged.attach();
    // Compile every program up front so the first frames don't hitch.
    // compileAsync skips invisible objects, and the fire/smoke batches hide while empty, so
    // the first flame used to compile its programs mid-run (a ~1.3 s hitch, item 5). Show
    // everything for the compile, then restore.
    const hidden: Object3D[] = [];
    r.scene.traverse((o) => {
      if (!o.visible) {
        hidden.push(o);
        o.visible = true;
      }
    });
    try {
      await Promise.race([gl.compileAsync(r.scene, r.camera), aborted]);
    } finally {
      for (const o of hidden) o.visible = false;
    }
    if (debug) r.diag = await import('./diagnostics');
    return r;
  } catch (err) {
    // Leave no partial 3D state behind: the error screen or a rebuild must not find a stale canvas.
    if (r) r.destroy();
    else {
      staged?.abandon();
      gl.dispose();
      gl.forceContextLoss();
      canvas.remove();
    }
    throw err;
  } finally {
    if (onAbort) signal?.removeEventListener('abort', onAbort);
  }
}
