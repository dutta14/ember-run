import { Graphics, Sprite, type Container } from 'pixi.js';
import type { Drift } from '../../../sim/embers';
import type { Camera } from '../camera';
import type { ViewFlags } from '../terrainView';
import type { Textures } from '../textures';
import { PALETTE } from '../../../config/look/palette';

const MAX_DRIFT_GLOWS = 8;

/** Drifting and smouldering embers, each with a glow. */
export class Drifts {
  readonly g = new Graphics();
  private readonly glows: Sprite[] = [];

  constructor(tex: Textures, glowLayer: Container) {
    for (let i = 0; i < MAX_DRIFT_GLOWS; i++) {
      const s = new Sprite(tex.softDisc);
      s.anchor.set(0.5);
      s.tint = PALETTE.FIXED.driftGlow;
      s.visible = false;
      glowLayer.addChild(s);
      this.glows.push(s);
    }
  }

  draw(cam: Camera, drifts: readonly Drift[], simTime: number, time: number, flags: ViewFlags): void {
    const g = this.g;
    g.clear();
    const S = cam.actorScale;
    let gi = 0;
    for (const d of drifts) {
      if (d.x < cam.left - 2 || d.x > cam.right + 2) continue;
      let x = d.x;
      let scale = 1;
      let a = 1;
      if (!d.landed && !flags.reducedMotion) x += 0.3 * Math.sin((simTime - d.bornT) * 1.5);
      if (d.landed) {
        const amp = flags.reducedMotion ? 0 : flags.reducedFlash ? 0.05 : 0.1;
        scale = 1 + amp * Math.sin(time * 1.2 * 2 * Math.PI);
        const left = d.smolderT;
        if (left < 3) a = 0.3 + 0.7 * (left / 3);
        if (left < 0.2) a *= left / 0.2;
      }
      const sx = cam.sx(x);
      const sy = cam.sy(d.y + 0.12 * S);
      const h = 0.18 * S * cam.ppm * scale;
      const w = 0.12 * S * cam.ppm * scale;
      g.poly([sx, sy - h / 2, sx + w / 2, sy, sx, sy + h / 2, sx - w / 2, sy])
        .fill({ color: PALETTE.FIXED.driftCore, alpha: a })
        .stroke({ width: 1.5, color: PALETTE.FIXED.driftLine, alpha: a });
      const s = this.glows[gi++];
      if (s) {
        s.visible = true;
        s.x = sx;
        s.y = sy;
        s.width = s.height = 0.6 * 2 * S * cam.ppm;
        s.alpha = 0.5 * a;
      }
    }
    for (let i = gi; i < MAX_DRIFT_GLOWS; i++) {
      const s = this.glows[i];
      if (s) s.visible = false;
    }
  }
}
