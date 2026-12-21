import { Color, MeshBasicMaterial, Vector2, WebGLRenderTarget, type Camera, type Object3D, type Scene, type WebGLRenderer } from 'three';
import { srgbToLinear as lin } from '../colorMath';
import type { PerimeterResult } from './perimeter';

/**
 * Debug-only perimeter probe capture (spec §2.5): reads the finished frame, then renders the fox and the
 * followers alone with a flat white override into same-size targets, and runs the pure perimeter metric
 * per actor. Debug draws do not count toward the budget; nothing here runs unless a script asks.
 */

export interface ProbeActor {
  who: string;
  /** `p3` is the passing share under the revised rule (art review 2 §2); `medDe` the median colour-blind-safe ΔE. */
  result: Omit<PerimeterResult, 'samples'> & { n: number; worst: number; medDe: number };
}

export interface ProbeTargets {
  fox: Object3D;
  followers: readonly Object3D[];
  /** Follower screen boxes [cx, top, feet] in CSS px (debugInfo.rabbitBoxes) and their names. */
  boxes: readonly number[];
  names: readonly string[];
}


function readMask(gl: WebGLRenderer, scene: Scene, camera: Camera, show: readonly Object3D[], rt: WebGLRenderTarget, out: Uint8Array): void {
  const hidden: Object3D[] = [];
  const keep = new Set<Object3D>();
  for (const o of show) o.traverse((c) => void keep.add(c));
  for (const o of show) for (let p = o.parent; p; p = p.parent) keep.add(p);
  scene.traverse((o) => {
    if (o.visible && !keep.has(o) && o !== scene) {
      hidden.push(o);
      o.visible = false;
    }
  });
  const bg = scene.background;
  const ov = scene.overrideMaterial;
  const white = new MeshBasicMaterial({ color: 0xffffff, fog: false });
  scene.background = null;
  scene.overrideMaterial = white;
  const cc = gl.getClearColor(new Color());
  const ca = gl.getClearAlpha();
  gl.setClearColor(0x000000, 0);
  gl.setRenderTarget(rt);
  gl.clear();
  gl.render(scene, camera);
  gl.readRenderTargetPixels(rt, 0, 0, rt.width, rt.height, out);
  gl.setRenderTarget(null);
  gl.setClearColor(cc, ca);
  scene.background = bg;
  scene.overrideMaterial = ov;
  white.dispose();
  for (const o of hidden) o.visible = true;
}

/** Capture the current frame and measure every drawn actor. Call right after the frame is drawn. */
export async function probeActors(gl: WebGLRenderer, scene: Scene, camera: Camera, t: ProbeTargets): Promise<{ w: number; h: number; actors: ProbeActor[] }> {
  const size = gl.getDrawingBufferSize(new Vector2());
  const w = size.x;
  const h = size.y;
  const ctx = gl.getContext();
  gl.setRenderTarget(null);
  const frame = new Uint8Array(w * h * 4);
  ctx.readPixels(0, 0, w, h, ctx.RGBA, ctx.UNSIGNED_BYTE, frame);
  const rt = new WebGLRenderTarget(w, h);
  const fox = new Uint8Array(w * h * 4);
  const fol = new Uint8Array(w * h * 4);
  readMask(gl, scene, camera, [t.fox], rt, fox);
  readMask(gl, scene, camera, t.followers, rt, fol);
  rt.dispose();
  const k = w / Math.max(1, gl.domElement.clientWidth || w);
  const lum = new Float32Array(w * h);
  const rgb = new Float32Array(w * h * 3);
  const mask = new Uint8Array(w * h);
  const nb = Math.floor(t.boxes.length / 3);
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      // GL rows are bottom-up; flip into screen space.
      const src = ((h - 1 - y) * w + x) * 4;
      const i = y * w + x;
      const r = lin((frame[src] ?? 0) / 255);
      const g = lin((frame[src + 1] ?? 0) / 255);
      const b = lin((frame[src + 2] ?? 0) / 255);
      rgb[i * 3] = r;
      rgb[i * 3 + 1] = g;
      rgb[i * 3 + 2] = b;
      lum[i] = 0.2126 * r + 0.7152 * g + 0.0722 * b;
      if ((fox[src] ?? 0) > 127 && t.fox.visible) mask[i] = 1;
      else if ((fol[src] ?? 0) > 127) {
        let best = 0;
        let bd = Infinity;
        for (let b = 0; b < nb; b++) {
          const dx = Math.abs(x / k - (t.boxes[b * 3] ?? 0));
          if (dx < bd) {
            bd = dx;
            best = b;
          }
        }
        mask[i] = 2 + Math.min(best, 250);
      }
    }
  const { perimeter } = await import('./perimeter');
  const actors: ProbeActor[] = [];
  const labels = new Set<number>();
  for (const v of mask) if (v) labels.add(v);
  for (const label of [...labels].sort((a, b) => a - b)) {
    const r = perimeter(mask, lum, w, h, label, k, 64, rgb);
    const ratios = r.samples.map((s) => s.ratio).filter((x) => Number.isFinite(x));
    const des = r.samples.map((s) => s.de).filter((x) => Number.isFinite(x)).sort((a, b) => a - b);
    const who = label === 1 ? 'fox' : `${t.names[label - 2] ?? 'animal'}${label - 2}`;
    actors.push({ who, result: { p3: r.p3, median: r.median, minRun: r.minRun, pass: r.pass, n: ratios.length, worst: ratios.length ? Math.min(...ratios) : 0, medDe: des[Math.floor(des.length / 2)] ?? 0 } });
  }
  return { w, h, actors };
}
