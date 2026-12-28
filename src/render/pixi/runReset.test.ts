import { Container, Sprite, Texture } from 'pixi.js';
import { describe, expect, it } from 'vitest';
import { PINE_PRESENTATION } from '../../biomes/pine/presentation';
import { World } from '../../sim/world';
import { atmosphere } from '../shared/palette';
import { Camera } from './camera';
import { createFoxPose, LeaveArc, poseFromSim } from './foxPose';
import { CameraFraming } from './framing';
import type { SceneViews } from './sceneGraph';
import { ScreenFx } from './screenFx';

// M9.96 QA: the state `Renderer.resetRun` used to reset inline now lives in the parts. Each must forget the last run.

const FLAGS = { reducedMotion: false, reducedFlash: false };

function framedCamera(): { cam: Camera; framing: CameraFraming; world: World } {
  const cam = new Camera();
  cam.resize(960, 540);
  const framing = new CameraFraming(cam);
  const world = new World({ seed: 20261225, completedObjectives: [], feel: true });
  framing.snap(world);
  return { cam, framing, world };
}

describe('LeaveArc after reset', () => {
  it('starts the next leap-out from where the new run caught the fox, not where the last one did', () => {
    const arc = new LeaveArc();
    const pose = createFoxPose();
    pose.x = 100;
    pose.y = 5;
    arc.apply(pose, 0.1);
    arc.reset();
    pose.x = 20;
    pose.y = 3;

    arc.apply(pose, 0);

    expect([pose.x, pose.y, pose.leaveT]).toEqual([20, 3, 0]);
  });
});

describe('CameraFraming after reset', () => {
  it('drops a spot-fire hold from the last run, framing exactly as a fresh camera does', () => {
    const used = framedCamera();
    const fresh = framedCamera();
    used.framing.holdSpot(used.world.fox.x - 20, 1e9);
    used.framing.holdFocus(used.world.fox.x - 30, 1e9);
    used.framing.reset();
    used.framing.snap(used.world);
    const pose = poseFromSim(used.world.fox, 1, used.world.terrain, createFoxPose());

    for (let i = 0; i < 30; i++) {
      used.framing.frameRun(used.world, pose, 5 + i / 60, 1 / 60, FLAGS);
      fresh.framing.frameRun(fresh.world, pose, 5 + i / 60, 1 / 60, FLAGS);
    }

    expect([used.cam.zoom, used.cam.anchorPx, used.cam.x]).toEqual([fresh.cam.zoom, fresh.cam.anchorPx, fresh.cam.x]);
  });

  it('shakes again when the new run’s fox first gets hot, even if the last run ended hot', () => {
    const { cam, framing, world } = framedCamera();
    const pose = poseFromSim(world.fox, 1, world.terrain, createFoxPose());
    world.fox.heat = 0.9;
    framing.frameRun(world, pose, 1, 1 / 60, FLAGS);
    framing.reset();
    framing.snap(world);

    framing.frameRun(world, pose, 2, 1 / 60, FLAGS);

    expect(cam.trauma).toBeGreaterThan(0);
  });

  it('cuts the zoom springs to calm on snap, so a new run never eases in from the last run’s pulled-back framing', () => {
    const { cam, framing, world } = framedCamera();
    world.fox.heat = 0;
    const pose = poseFromSim(world.fox, 1, world.terrain, createFoxPose());
    framing.holdSpot(world.fox.x - 20, 1e9);
    for (let i = 0; i < 60; i++) framing.frameRun(world, pose, i / 60, 1 / 60, FLAGS);
    expect(cam.zoom).not.toBe(cam.calmZoom);
    framing.reset();
    framing.snap(world);

    framing.frameRun(world, pose, 100, 1 / 60, FLAGS);

    expect(cam.zoom).toBeCloseTo(cam.calmZoom, 6);
  });
});

describe('ScreenFx after reset', () => {
  const views = (): SceneViews => ({ playfield: new Container(), hazeLow: new Sprite(Texture.WHITE), vignette: new Sprite(Texture.WHITE), shimmerMap: new Sprite(Texture.WHITE) }) as unknown as SceneViews;
  const cam = new Camera();
  cam.resize(960, 540);

  it('drops a near-miss vignette pulse that was still running when the run restarted', () => {
    const v = views();
    const fx = new ScreenFx(v);
    const atm = atmosphere(0, PINE_PRESENTATION.ATMOS);
    fx.nearMiss(1, 10);
    fx.updateHaze(cam, atm, 10.2, FLAGS);
    const pulsing = v.vignette.alpha;
    fx.reset();

    fx.updateHaze(cam, atm, 10.3, FLAGS);

    expect(pulsing).toBeGreaterThan(atm.vignetteAlpha);
    expect(v.vignette.alpha).toBe(Math.min(1, atm.vignetteAlpha));
  });
});
