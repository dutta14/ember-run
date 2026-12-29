import type { Rabbit } from '../../sim/followers';
import type { World } from '../../sim/world';
import type { RenderMode } from '../types';
import type { AtmosphereStage } from './atmosphereStage';
import type { Camera } from './camera';
import { createFoxPose, poseForTitle, poseFromSim, type FoxPose, type LeaveArc } from './foxPose';
import type { CameraFraming } from './framing';
import type { SceneViews } from './sceneGraph';
import type { ScreenFx } from './screenFx';
import type { ViewFlags } from './terrainView';
import { FOX_POSE_2D, FRAME_2D } from '../../config/look/pixi/actors';

/** What the renderer remembers between frames, shared with the reactions. Mutated in place. */
export interface ViewState {
  world: World | null;
  mode: RenderMode;
  /** Render clock (s): advances while not paused. */
  time: number;
  pose: FoxPose;
  flags: ViewFlags;
  /** Touch controls shown. */
  touch: boolean;
}

export const createViewState = (): ViewState => ({
  world: null,
  mode: 'title',
  time: 0,
  pose: createFoxPose(),
  flags: { reducedMotion: false, reducedFlash: false },
  touch: false,
});

/** Draws one frame: pose, camera, atmosphere, playfield, actors, screen, inset. The order matters throughout. */
export class FramePainter {
  private readonly titleRabbit: Rabbit[] = [
    { id: 9999, kind: 'rabbit', x: FRAME_2D.TITLE_RABBIT_X, y: 0, prevX: FRAME_2D.TITLE_RABBIT_X, prevY: 0, vx: 0, state: 'idle', delaySteps: 0, refugeId: -1, scareT: 0, lineFullNotified: false, stateT: 0 } as Rabbit,
  ];

  constructor(
    private readonly s: ViewState,
    private readonly v: SceneViews,
    private readonly cam: Camera,
    private readonly framing: CameraFraming,
    private readonly leave: LeaveArc,
    private readonly air: AtmosphereStage,
    private readonly screen: ScreenFx,
  ) {}

  /** `dt` is 0 while paused. */
  draw(world: World, alpha: number, dt: number): void {
    const { s, v, cam, air } = this;
    const { flags, pose, time } = s;
    const title = s.mode === 'title';
    const terrain = world.terrain;

    // ── actor pose & camera ──
    if (title) {
      poseForTitle(terrain, pose);
      this.framing.frameTitle(terrain, FOX_POSE_2D.TITLE_FOX_X);
    } else {
      poseFromSim(world.fox, alpha, terrain, pose);
      if (world.over) this.leave.apply(pose, dt);
      else pose.leaveT = -1;
      this.framing.frameRun(world, pose, time, dt, flags);
    }
    cam.updateShake(dt, !flags.reducedMotion && s.mode === 'play' && !world.over);

    air.update(world, title, cam, dt, flags);
    const { atm, look, n, weather } = air;

    // ── playfield ──
    const fire = title ? null : world.fire;
    v.terrain.draw(cam, terrain, world.refuges, fire, atm, look.GROUND.litter[0], time, weather.windVis, flags);
    v.fire.update(cam, fire, terrain, title ? 0 : world.wind, n, dt, flags);
    v.smokeVeil.draw(cam, pose.x, weather.smoke);
    this.screen.updateShimmer(cam, fire, terrain, dt, flags);

    this.drawActors(world, title, alpha, dt);
    this.screen.updateHaze(cam, atm, time, flags);
    v.inset.update(world, cam, atm, look.GROUND.litter[0], s.touch, alpha, dt, flags, !title && !world.over, weather.windVis);
  }

  private drawActors(world: World, title: boolean, alpha: number, dt: number): void {
    const { cam } = this;
    const { flags, pose } = this.s;
    const { atm, n } = this.air;
    const { actors } = this.v;
    const terrain = world.terrain;
    actors.beginFrame(dt);
    actors.drawRefuges(cam, world.refuges.all(), terrain, atm.water, flags, !title);
    if (title) {
      const r = this.titleRabbit[0];
      if (r) {
        r.y = r.prevY = terrain.heightAt(FRAME_2D.TITLE_RABBIT_X);
      }
      actors.drawRabbits(cam, this.titleRabbit, world.refuges, terrain, 0, 1, 0, dt, flags);
      actors.drawDrifts(cam, [], 0, flags);
      actors.drawFox(cam, pose, 0, dt, flags, null);
    } else {
      actors.drawRabbits(cam, world.followers.rabbits, world.refuges, terrain, world.time, alpha, n, dt, flags, world.fox.x);
      actors.drawDrifts(cam, world.embers.drifts, world.time, flags);
      actors.drawFox(cam, pose, n, dt, flags, world.embers.carried);
    }
    actors.drawFx(cam, dt, flags);
  }
}
