import { ACTOR_ART } from '../../../config/look/actors/shared';
import { bgFromStrips } from './sense';

/**
 * R5 contrast sensor (spec §2.4, art review §3.5): the real background luminance behind each actor, from
 * the finished frame. Every `ACTOR_ART.LOOK.sensor.every` frames it queues async `readPixels` of four thin strips
 * just outside each actor's screen box into a pixel-pack buffer and fences it; a later frame collects the
 * bytes once the fence has signalled, so the GPU never stalls. WebGL2 only; elsewhere `bgL` stays empty
 * and the looks fall back to `fallbackBgL`. A fence that has not signalled within `sensor.timeout` frames,
 * or a lost context, drops the read and clears `bgL` (stale readings would hold the wrong mood).
 */

/** One actor's screen box in CSS px: centre x, top and feet y, half-width as a fraction of its height. */
export interface SenseBox {
  key: string;
  cx: number;
  top: number;
  feet: number;
  wk: number;
}

interface Read {
  sync: WebGLSync;
  buf: WebGLBuffer;
  bytes: number;
  /** Frames this read has waited for its fence. */
  age: number;
  /** Per actor: key and its byte ranges [offset, length] in the buffer. */
  rects: { key: string; parts: [number, number][] }[];
}

export class ContrastSensor {
  /** Latest sensed background luminance per actor key (fox, rabbit, deer, owlet), linear 0..1. */
  readonly bgL = new Map<string, number>();
  private frame = 0;
  private pending: Read | null = null;
  private spare: WebGLBuffer | null = null;
  private spareBytes = 0;
  private lost = false;

  constructor(private readonly gl: WebGL2RenderingContext | null) {}

  /** Call once per frame after everything is drawn. `k` is device px per CSS px. */
  tick(getBoxes: () => readonly SenseBox[], cssW: number, cssH: number, k: number): void {
    const gl = this.gl;
    if (!gl) return;
    // Objects die with the context: forget them (no deletes on a lost context) and start fresh on restore.
    if (gl.isContextLost()) {
      if (!this.lost) this.reset();
      this.lost = true;
      return;
    }
    this.lost = false;
    this.collect(gl);
    if (this.pending || ++this.frame % ACTOR_ART.LOOK.sensor.every !== 0) return;
    const boxes = getBoxes();
    const W = Math.round(cssW * k);
    const H = Math.round(cssH * k);
    const rects: Read['rects'] = [];
    const strips: [number, number, number, number][] = [];
    for (const b of boxes) {
      const h = b.feet - b.top;
      if (!(h > 2) || b.cx < 0 || b.cx > cssW || b.feet < 0 || b.top > cssH) continue;
      const hw = b.wk * h;
      const pad = Math.max(4, 0.1 * h);
      const t = 6;
      const x0 = b.cx - hw;
      const x1 = b.cx + hw;
      const css: [number, number, number, number][] = [
        [x0 - pad - t, b.top, t, h],
        [x1 + pad, b.top, t, h],
        [x0, b.top - pad - t, x1 - x0, t],
        [x0, b.feet + pad * 0.5, x1 - x0, t],
      ];
      const parts: [number, number][] = [];
      for (const [x, y, w, hh] of css) {
        const dx = Math.max(0, Math.round(x * k));
        const dy = Math.max(0, Math.round(y * k));
        const dw = Math.min(W - dx, Math.round(w * k), ACTOR_ART.LOOK.sensor.cap);
        const dh = Math.min(H - dy, Math.round(hh * k), ACTOR_ART.LOOK.sensor.cap);
        if (dw <= 0 || dh <= 0) continue;
        strips.push([dx, H - dy - dh, dw, dh]);
        parts.push([0, dw * dh * 4]);
      }
      if (parts.length) rects.push({ key: b.key, parts });
    }
    let bytes = 0;
    for (const r of rects)
      for (const p of r.parts) {
        p[0] = bytes;
        bytes += p[1];
      }
    if (!bytes) return;
    const buf = this.spare && this.spareBytes >= bytes ? this.spare : gl.createBuffer();
    if (!buf) return;
    gl.bindBuffer(gl.PIXEL_PACK_BUFFER, buf);
    if (buf !== this.spare) {
      if (this.spare) gl.deleteBuffer(this.spare);
      gl.bufferData(gl.PIXEL_PACK_BUFFER, bytes * 2, gl.STREAM_READ);
      this.spare = buf;
      this.spareBytes = bytes * 2;
    }
    gl.bindFramebuffer(gl.READ_FRAMEBUFFER, null);
    let off = 0;
    for (const [x, y, w, h] of strips) {
      gl.readPixels(x, y, w, h, gl.RGBA, gl.UNSIGNED_BYTE, off);
      off += w * h * 4;
    }
    gl.bindBuffer(gl.PIXEL_PACK_BUFFER, null);
    const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
    if (!sync) return;
    gl.flush();
    this.pending = { sync, buf, bytes, age: 0, rects };
  }

  private collect(gl: WebGL2RenderingContext): void {
    const p = this.pending;
    if (!p) return;
    if (gl.getSyncParameter(p.sync, gl.SYNC_STATUS) !== gl.SIGNALED) {
      if (++p.age > ACTOR_ART.LOOK.sensor.timeout) {
        gl.deleteSync(p.sync);
        this.pending = null;
        this.bgL.clear();
      }
      return;
    }
    gl.deleteSync(p.sync);
    this.pending = null;
    const data = new Uint8Array(p.bytes);
    gl.bindBuffer(gl.PIXEL_PACK_BUFFER, p.buf);
    gl.getBufferSubData(gl.PIXEL_PACK_BUFFER, 0, data);
    gl.bindBuffer(gl.PIXEL_PACK_BUFFER, null);
    const sum = new Map<string, [number, number]>();
    for (const r of p.rects) {
      const l = bgFromStrips(data, r.parts);
      if (l === null) continue;
      const s = sum.get(r.key) ?? [0, 0];
      sum.set(r.key, [s[0] + l, s[1] + 1]);
    }
    this.bgL.clear();
    for (const [key, [s, n]] of sum) this.bgL.set(key, s / n);
  }

  private reset(): void {
    this.pending = null;
    this.spare = null;
    this.spareBytes = 0;
    this.frame = 0;
    this.bgL.clear();
  }

  dispose(): void {
    const gl = this.gl;
    if (!gl || gl.isContextLost()) return this.reset();
    if (this.pending) gl.deleteSync(this.pending.sync);
    if (this.spare) gl.deleteBuffer(this.spare);
    this.pending = null;
    this.spare = null;
  }
}
