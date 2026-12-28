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
      this.runPhase += dt * 2 * Math.PI * ((1.6 * speed) / 2);
      if (speed > 0.3) {
        const sw = Math.sin(this.runPhase) * ((35 * Math.PI) / 180) * Math.min(1, speed / 3);
        legA = sw;
        legB = -sw;
        bob = 0.03 * Math.abs(Math.sin(this.runPhase));
      }
      rot = Math.atan(p.slope) * 0.8 * this.shape.facing;
    } else {
      legA = (-30 * Math.PI) / 180;
      legB = (40 * Math.PI) / 180;
      rot = Math.max(-0.35, Math.min(0.35, Math.atan2(p.vy, Math.abs(p.vx) + 0.001) * 0.4));
    }
    if (p.inWater) bob -= 0.12;
    const sxS = p.dashing ? 1.15 : 1;
    const syS = p.dashing ? 0.9 : 1;

    this.tail.update(p, S, this.shape.facing, time, dt);
    this.trail.draw(this.tail.g, this.tail, cam, S, p, dt, flags);
    // Dash afterimages
    if (p.dashing && !flags.reducedMotion) {
      const alphas = [0.25, 0.15, 0.08];
      for (let i = 0; i < 3; i++) {
        this.shape.draw(this.back, cam, p, S, rot, (alphas[i] ?? 0) * alpha, 0, 0, sxS, syS, bob, 0, -(i + 1) * 0.25 * this.shape.facing, PALETTE.FIXED.fox);
      }
    }
    this.tail.draw(cam, S, alpha);
    this.shape.draw(g, cam, p, S, rot, alpha, legA, legB, sxS, syS, bob, n);

    // Soaked droplets
    if (p.soakT > 0 && !flags.reducedMotion) {
      this.dropletClock += dt;
      if (this.dropletClock > 1 / 3) {
        this.dropletClock = 0;
        this.fx.add('droplet', p.x + (Math.random() - 0.3) * 0.5 * S, p.y + 0.5 * S, 0.5);
      }
    }

    // Carried ember at the snout tip
    const eg = this.emberGlow;
    if (carried && alpha > 0) {
      const L = this.shape.body(cam, p, S, rot, sxS, syS, 0);
      const ex = L.lx(0.56, 0.52 + bob);
      const ey = L.ly(0.56, 0.52 + bob);
      const fading = carried.life <= 3;
      let flick = 1;
      if (!flags.reducedFlash) flick = fading ? 1 + 0.35 * Math.sin(time * 12 * Math.PI) : 0.85 + 0.15 * valueNoise1D(time * 6, 5);
      const glowR = (fading ? 0.2 : 0.35) * S * cam.ppm;
      eg.visible = true;
      eg.x = ex;
      eg.y = ey;
      eg.width = eg.height = glowR * 2.6;
      eg.tint = fading ? PALETTE.FIXED.emberFade : PALETTE.FIXED.emberGlow;
      eg.alpha = Math.max(0, Math.min(1, (flags.reducedFlash && fading ? 0.5 : 0.8) * flick)) * alpha;
      g.circle(ex, ey, Math.max(2, 0.05 * S * cam.ppm)).fill({ color: PALETTE.FIXED.emberCore, alpha: Math.min(1, flick) * alpha });
    } else {
      eg.visible = false;
    }
  }
}
