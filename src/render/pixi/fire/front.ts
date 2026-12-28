import { Sprite, type Container } from 'pixi.js';
import type { FireGrid } from '../../../sim/fire';
import type { Terrain } from '../../../sim/terrain';
import type { Camera } from '../camera';
import type { ViewFlags } from '../terrainView';
import type { Textures } from '../textures';
import { PALETTE } from '../../../config/look/palette';

/** The fire front's heat glow, its light on the smoke, and the edge glow while the front is off screen. */
export class FrontGlow {
  private readonly burnGlow: Sprite;
  private readonly front: Sprite;
  private readonly frontCore: Sprite;
  private readonly wall: Sprite;

  constructor(
    tex: Textures,
    layer: Container,
    private readonly spectacle: boolean,
  ) {
    this.burnGlow = new Sprite(tex.softDisc);
    this.burnGlow.anchor.set(0.5);
    this.burnGlow.tint = PALETTE.FIXED.frontGlow;
    this.burnGlow.visible = false;
    this.front = new Sprite(tex.softDisc);
    this.front.anchor.set(0.5);
    this.front.tint = PALETTE.FIXED.frontGlow;
    this.frontCore = new Sprite(tex.softDisc);
    this.frontCore.anchor.set(0.5);
    this.frontCore.tint = PALETTE.FIXED.frontCore;
    this.wall = new Sprite(tex.hRamp);
    this.wall.tint = PALETTE.FIXED.frontGlow;
    layer.addChild(this.burnGlow, this.front, this.frontCore, this.wall);
  }

  draw(cam: Camera, fire: FireGrid | null, terrain: Terrain, n: number, time: number, flags: ViewFlags): void {
    const vis = fire !== null && fire.burningCount > 0;
    this.front.visible = this.frontCore.visible = this.burnGlow.visible = vis;
    this.wall.visible = false;
    if (!vis || !fire) return;
    const breathe = flags.reducedFlash ? 1 : 1 + 0.08 * Math.sin(time * Math.PI);
    const ppm = cam.ppm;
    const fx = cam.sx(fire.frontX + 1);
    const gy = cam.sy(terrain.heightAt(fire.frontX));
    // Heat glow reaching ahead of the front (world-anchored, so it moves with the fire).
    this.front.x = fx;
    this.front.y = gy - 4 * ppm;
    this.front.width = 22 * ppm;
    this.front.height = 20 * ppm;
    this.front.alpha = 0.45 * breathe;
    this.frontCore.x = fx - 1 * ppm;
    this.frontCore.y = gy - 1.5 * ppm;
    this.frontCore.width = 7 * ppm;
    this.frontCore.height = 6 * ppm;
    this.frontCore.alpha = 0.4 * breathe;
    // Firelight on the smoke over the burning band.
    this.burnGlow.x = fx - 14 * ppm;
    this.burnGlow.y = gy - 8 * ppm;
    this.burnGlow.width = 40 * ppm;
    this.burnGlow.height = 26 * ppm;
    this.burnGlow.alpha = 0.3 * breathe;
    if (this.spectacle && fx < 0) {
      // Off-screen front: the left edge glows, stronger as it nears.
      this.wall.visible = true;
      this.wall.x = 0;
      this.wall.y = 0;
      this.wall.width = cam.w * (0.1 + 0.2 * n);
      this.wall.height = cam.h;
      this.wall.alpha = (0.3 + 0.4 * n) * breathe;
    }
  }
}
