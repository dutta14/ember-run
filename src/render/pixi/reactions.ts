import { FRAMING } from '../../config/look/framing';
import type { FeelCue } from '../../game/feel';
import type { GameEvent } from '../../sim/types';
import type { World } from '../../sim/world';
import type { Camera } from './camera';
import type { ViewState } from './frame';
import type { CameraFraming } from './framing';
import type { SceneViews } from './sceneGraph';
import type { ScreenFx } from './screenFx';

/** What the 2D view does when something happens: sim events, feel cues and crown flares. */
export class Reactions {
  constructor(
    private readonly s: ViewState,
    private readonly v: SceneViews,
    private readonly cam: Camera,
    private readonly framing: CameraFraming,
    private readonly screen: ScreenFx,
  ) {}

  /** A tree's crown caught at `x`: shake when it is near the fox. */
  crownFlare(x: number): void {
    if (this.s.mode === 'play' && Math.abs(x - this.s.pose.x) < 20) this.cam.addTrauma(0.5);
  }

  onEvent(e: GameEvent, world: World): void {
    switch (e.type) {
      case 'followerJoined': {
        const r = world.followers.rabbits.find((x) => x.id === e.id);
        if (r) this.v.actors.recruitRing(r.x, r.y);
        break;
      }
      case 'emberDropped':
        this.v.actors.dropRing(e.x, world.terrain.heightAt(e.x));
        break;
      case 'refugeBanked':
        this.v.actors.refugeBanked(e.refugeId, world.refuges.get(e.refugeId)?.def);
        this.v.inset.onResolved(e.refugeId, world, true);
        break;
      case 'refugeFailed':
        this.v.actors.refugeFailed(e.refugeId);
        this.v.inset.onResolved(e.refugeId, world, false);
        break;
      case 'sheltered': {
        const d = world.refuges.get(e.refugeId)?.def;
        if (d && e.n === 1) {
          this.framing.holdFocus((d.x0 + d.x1 + 1) / 2, this.s.time + FRAMING.SHELTER_HOLD_S);
        }
        break;
      }
      case 'spotFire': {
        const fromTree = world.terrain.treeAtCol(Math.floor(e.fromX));
        const fy = world.terrain.heightAt(e.fromX) + (fromTree ? fromTree.height * 0.8 : 4);
        this.v.fire.spotArc(e.fromX, fy, e.toX, world.terrain.heightAt(e.toX));
        this.framing.holdSpot(e.toX, this.s.time + FRAMING.SPOT_HOLD_S);
        break;
      }
      default:
        break;
    }
  }

  /** M3 feel cues, cheap 2D subset: dust, ember flash, near-miss vignette, story-beat framing. */
  cue(c: FeelCue): void {
    const world = this.s.world;
    if (!world) return;
    const t = world.terrain;
    const p = this.s.pose;
    switch (c.type) {
      case 'land':
        if (c.surface !== 'water') this.v.actors.landDust(p.x, t.heightAt(p.x), c.surface === 'ash');
        break;
      case 'emberPicked':
        this.v.actors.emberFlash(p.x, p.y + 0.8 * this.cam.actorScale);
        break;
      case 'nearMiss':
        this.screen.nearMiss(c.strength, this.s.time);
        break;
      case 'fireStopped':
        this.framing.holdFocus(c.x0 + 1, this.s.time + 4);
        break;
      case 'sparksJumped':
        this.framing.holdSpot(c.toX, this.s.time + FRAMING.SPOT_HOLD_S * 1.5);
        break;
      case 'rabbitsEscaping': {
        const d = world.refuges.get(c.refugeId)?.def;
        if (d) {
          this.framing.holdFocus((d.x0 + d.x1 + 1) / 2, this.s.time + 3.5);
        }
        break;
      }
      default:
        break;
    }
  }
}
