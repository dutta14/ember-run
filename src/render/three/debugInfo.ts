import type { WebGLRenderer } from 'three';
import type { RendererDebugInfo } from '../types';
import type { ThreeDiagSource } from './diagnostics';

export type { ThreeDiagSource };

/** `GameRenderer.debugInfo` for the 3D view (the loop's `info()` and auto tier); moved out of the renderer unchanged. */
export function readThreeDebugInfo(src: ThreeDiagSource): RendererDebugInfo {
  const mem = src.gl.info.memory;
  const cam = src.rig.camera;
  return {
    kind: '3d',
    zoom: src.rig.zoomS.value,
    inset: src.insetId,
    insetFramed: src.insetFramed,
    particles: src.fire.particles + src.smoke.batch.count,
    tier: src.tier,
    drawCalls: src.drawCalls,
    triangles: src.triangles,
    lights: src.fire.activeLights,
    geometries: mem.geometries,
    textures: mem.textures,
    foxPx: Math.round(src.foxPx),
    fgInnerNdc: src.backdrop.fgMinInnerNdc(cam),
    fgFloating: src.backdrop.fgFloating(cam),
    foxBox: src.foxBox(),
    rabbitBoxes: src.rabbitBoxes(),
    fireLeadX: src.fire.front.leadX,
    frameMs: src.frameMs,
  };
}

const PX1 = new Uint8Array(4);
/** Debug-only GPU fence for the loop's render timer (`syncGpu`): a 1-px read waits for the frame to finish. */
export function gpuFence(gl: Pick<WebGLRenderer, 'getContext'>): void {
  const c = gl.getContext();
  c.readPixels(0, 0, 1, 1, c.RGBA, c.UNSIGNED_BYTE, PX1);
}
