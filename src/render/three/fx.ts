import type { RenderFlags } from '../types';
import type { CameraDirector } from './director';
import type { FireView } from './fire';
import type { ArtTier, Frame } from './frame';
import type { JuiceView } from './juice';
import type { SmokeView } from './smoke';

/** The fire, smoke and juice particle passes: their per-frame flags, updates and speed lines. */
export class FireFx {
  constructor(
    readonly fire: FireView,
    readonly smoke: SmokeView,
    readonly juice: JuiceView,
  ) {}

  /** Run reset in the M5 order: fire, juice, then `between` (actors, refuges), then smoke. */
  reset(between: () => void): void {
    this.fire.reset();
    this.juice.reset();
    between();
    this.smoke.reset();
  }

  /** §D.2/§F.1/§H flame switches: octaves and tear by tier, frozen turbulence (RM), gentler cores and flicker (RF). */
  syncFlags(art: ArtTier, flags: RenderFlags): void {
    const fx = this.fire.fx;
    fx.uOct.value = art.flameOct;
    fx.uTear.value = art.tear ? 1 : 0;
    fx.uFrozen.value = flags.reducedMotion ? 1 : 0;
    fx.uCoreK.value = flags.reducedFlash ? 0.7 : 1;
    fx.uFlick.value = flags.reducedFlash ? 0 : 1;
    this.fire.streaks = art.streaks;
  }

  update(f: Frame, director: CameraDirector): void {
    this.fire.update(f, true);
    this.smoke.update(f);
    const juice = this.juice;
    juice.reducedMotion = f.flags.reducedMotion;
    juice.reducedFlash = f.flags.reducedFlash;
    const pose = director.pose;
    if (!f.title && director.linesOn && f.dt > 0) juice.speedLines(pose.x, pose.y, pose.vx, Math.max(0.2, director.speed), f.dt);
    juice.update(f);
  }
}
