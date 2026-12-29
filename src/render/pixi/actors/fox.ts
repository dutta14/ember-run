import { Graphics, Sprite, type Container } from 'pixi.js';
import { valueNoise1D } from '../../../sim/noise';
import type { Camera } from '../camera';
import type { FoxPose } from '../foxPose';
import type { ViewFlags } from '../terrainView';
import type { Textures } from '../textures';
import { FoxShape } from './foxShape';
import { FoxTail } from './foxTail';
import { FoxTrail } from './foxTrail';
import type { ActorFx } from './fx';
import { PALETTE } from '../../../config/look/palette';
import { FOX_MOTION_2D } from '../../../config/look/pixi/actors';

/** The fox: gait, dash afterimages, soaked droplets and the ember carried at its snout. */
export class Fox {
  /** Dash afterimages, behind the tail. */
  readonly back = new Graphics();
  readonly g = new Graphics();
  readonly tail = new FoxTail();
  private readonly trail = new FoxTrail();
  private readonly shape = new FoxShape();
  private readonly emberGlow: Sprite;
  private runPhase = 0;
  private dropletClock = 0;

  constructor(
    tex: Textures,
    glowLayer: Container,
    private readonly fx: ActorFx,
  ) {
    this.emberGlow = new Sprite(tex.softDisc);
    this.emberGlow.anchor.set(0.5);
    this.emberGlow.visible = false;
    glowLayer.addChild(this.emberGlow);
  }

  reset(): void {
    this.tail.reset();
    this.trail.reset();
  }

  draw(cam: Camera, pose: FoxPose, n: number, time: number, dt: number, flags: ViewFlags, carried: { life: number } | null): void {
    const S = cam.actorScale;
    const g = this.g;
    g.clear();
    this.tail.g.clear();
    this.back.clear();
    this.shape.turn(pose.vx, dt, flags);

    let alpha = 1;
    const p = pose;
    if (p.leaveT >= 0) alpha = 1 - p.leaveT;
    let rot: number;
    let legA = 0;
    let legB = 0;
    let bob = 0;
    if (p.grounded) {
      const speed = Math.abs(p.vx);
      this.runPhase += dt * 2 * Math.PI * ((FOX_MOTION_2D.draw.runPhase * speed) / 2);
      if (speed > FOX_MOTION_2D.draw.n) {
        const sw = Math.sin(this.runPhase) * ((FOX_MOTION_2D.draw.sw * Math.PI) / FOX_MOTION_2D.draw.sw2) * Math.min(1, speed / FOX_MOTION_2D.draw.swMinValues);
        legA = sw;
        legB = -sw;
        bob = FOX_MOTION_2D.draw.bob * Math.abs(Math.sin(this.runPhase));
      }
      rot = Math.atan(p.slope) * FOX_MOTION_2D.draw.rot * this.shape.facing;
    } else {
      legA = (FOX_MOTION_2D.draw.legA * Math.PI) / FOX_MOTION_2D.draw.legA2;
      legB = (FOX_MOTION_2D.draw.legB * Math.PI) / FOX_MOTION_2D.draw.legB2;
      rot = Math.max(FOX_MOTION_2D.draw.rot2, Math.min(FOX_MOTION_2D.draw.rotMinValues, Math.atan2(p.vy, Math.abs(p.vx) + FOX_MOTION_2D.draw.rotAtan2X) * FOX_MOTION_2D.draw.rotMinValues2));
    }
    if (p.inWater) bob -= FOX_MOTION_2D.draw.bob2;
    const sxS = p.dashing ? FOX_MOTION_2D.draw.sxS : 1;
    const syS = p.dashing ? FOX_MOTION_2D.draw.syS : 1;

    this.tail.update(p, S, this.shape.facing, time, dt);
    this.trail.draw(this.tail.g, this.tail, cam, S, p, dt, flags);
    // Dash afterimages
    if (p.dashing && !flags.reducedMotion) {
      const alphas = FOX_MOTION_2D.draw.alphas;
      for (let i = 0; i < 3; i++) {
        this.shape.draw(this.back, cam, p, S, rot, (alphas[i] ?? 0) * alpha, 0, 0, sxS, syS, bob, 0, -(i + 1) * FOX_MOTION_2D.draw.drawOx * this.shape.facing, PALETTE.FIXED.fox);
      }
    }
    this.tail.draw(cam, S, alpha);
    this.shape.draw(g, cam, p, S, rot, alpha, legA, legB, sxS, syS, bob, n);

    // Soaked droplets
    if (p.soakT > 0 && !flags.reducedMotion) {
      this.dropletClock += dt;
      if (this.dropletClock > 1 / FOX_MOTION_2D.draw.n2) {
        this.dropletClock = 0;
        this.fx.add('droplet', p.x + (Math.random() - FOX_MOTION_2D.draw.addX) * 0.5 * S, p.y + 0.5 * S, 0.5);
      }
    }

    // Carried ember at the snout tip
    const eg = this.emberGlow;
    if (carried && alpha > 0) {
      const L = this.shape.body(cam, p, S, rot, sxS, syS, 0);
      const ex = L.lx(FOX_MOTION_2D.draw.exLxMx, FOX_MOTION_2D.draw.exLxMy + bob);
      const ey = L.ly(FOX_MOTION_2D.draw.eyLyMx, FOX_MOTION_2D.draw.eyLyMy + bob);
      const fading = carried.life <= FOX_MOTION_2D.draw.fading;
      let flick = 1;
      if (!flags.reducedFlash) flick = fading ? 1 + FOX_MOTION_2D.draw.flick * Math.sin(time * FOX_MOTION_2D.draw.flickSinX * Math.PI) : FOX_MOTION_2D.draw.flick2 + FOX_MOTION_2D.draw.flick3 * valueNoise1D(time * FOX_MOTION_2D.draw.flickValueNoise1DX, 5);
      const glowR = (fading ? FOX_MOTION_2D.draw.glowR : FOX_MOTION_2D.draw.glowR2) * S * cam.ppm;
      eg.visible = true;
      eg.x = ex;
      eg.y = ey;
      eg.width = eg.height = glowR * FOX_MOTION_2D.draw.widthHeight;
      eg.tint = fading ? PALETTE.FIXED.emberFade : PALETTE.FIXED.emberGlow;
      eg.alpha = Math.max(0, Math.min(1, (flags.reducedFlash && fading ? 0.5 : FOX_MOTION_2D.draw.alphaMinValues) * flick)) * alpha;
      g.circle(ex, ey, Math.max(2, FOX_MOTION_2D.draw.maxValues * S * cam.ppm)).fill({ color: PALETTE.FIXED.emberCore, alpha: Math.min(1, flick) * alpha });
    } else {
      eg.visible = false;
    }
  }
}
