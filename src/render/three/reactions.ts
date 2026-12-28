import { FEEL } from '../../config/ui/feel';
import { FRAMING } from '../../config/look/framing';
import type { FeelCue } from '../../game/feel';
import type { GameEvent } from '../../sim/types';
import type { World } from '../../sim/world';
import type { ActorsView } from './actors/view';
import type { CameraDirector } from './director';
import type { FireView } from './fire';
import type { JuiceView } from './juice';
import type { WorldLabels } from './overlay';
import type { RefugeLayer } from './refuge';

interface ReactionParts {
  actors: ActorsView;
  refuge: RefugeLayer;
  fire: FireView;
  juice: JuiceView;
}

/**
 * Story beats → part calls: sim events and M3 feel cues become rings, bursts, arcs, camera kicks and holds,
 * labels and the near-miss vignette (§4.1b / D6 / D7).
 */
export class Reactions {
  private nearT0 = -99;
  private nearPeak = 0;

  constructor(
    private readonly p: ReactionParts,
    private readonly director: CameraDirector,
    private readonly labels: WorldLabels,
    private readonly resolvedAt: Map<number, number>,
  ) {}

  reset(): void {
    this.nearT0 = -99;
  }

  /** Near-miss vignette α at render time `clock` (fast in, slow out), softer in reduced flash. */
  near(clock: number, reducedFlash: boolean): number {
    const na = clock - this.nearT0;
    const peak = reducedFlash ? FEEL.VIGNETTE_PEAK_RF : FEEL.VIGNETTE_PEAK;
    return na < 0 || na > 0.7 ? 0 : peak * this.nearPeak * (na < 0.08 ? na / 0.08 : 1 - (na - 0.08) / 0.62);
  }

  onEvent(e: GameEvent, world: World, clock: number): void {
    const { actors, refuge, fire } = this.p;
    switch (e.type) {
      case 'followerJoined': {
        const r = world.followers.rabbits.find((x) => x.id === e.id);
        if (r) actors.recruitRing(r.x, r.y);
        break;
      }
      case 'emberDropped':
        actors.dropRing(e.x, world.terrain.heightAt(e.x));
        break;
      case 'refugeBanked':
        actors.refugeBanked(e.refugeId);
        refuge.banked(e.refugeId);
        this.resolvedAt.set(e.refugeId, world.time);
        break;
      case 'refugeEntered':
        refuge.entered(e.refugeId);
        break;
      case 'meadowQualified':
        this.labels.meadow(e.refugeId, clock);
        break;
      case 'refugeFailed':
        refuge.failed(e.refugeId);
        this.resolvedAt.set(e.refugeId, world.time);
        break;
      case 'sheltered': {
        const d = world.refuges.get(e.refugeId)?.def;
        if (d && e.n === 1) this.director.focus((d.x0 + d.x1 + 1) / 2, clock + FRAMING.SHELTER_HOLD_S);
        break;
      }
      case 'spotFire': {
        const fromTree = world.terrain.treeAtCol(Math.floor(e.fromX));
        const fy = world.terrain.heightAt(e.fromX) + (fromTree ? fromTree.height * 0.8 : 4);
        fire.spotArc(e.fromX, fy, e.toX, world.terrain.heightAt(e.toX));
        this.director.spot(e.toX, clock + FRAMING.SPOT_HOLD_S);
        break;
      }
      default:
        break;
    }
  }

  cue(c: FeelCue, world: World, clock: number, rm: boolean): void {
    const { fire, juice } = this.p;
    const t = world.terrain;
    const pose = this.director.pose;
    const rig = this.director.rig;
    switch (c.type) {
      case 'land': {
        const ppm = rig.ppm;
        juice.land(pose.x, t.heightAt(pose.x), 0.3, c.i, c.surface);
        if (!rm && c.i >= FEEL.KICK_LAND_MIN_I && ppm > 0) rig.kick((FEEL.KICK_LAND_PX * c.i) / ppm);
        if (!rm && c.tier === 'hard') rig.addTrauma(0.12);
        break;
      }
      case 'dash':
        juice.dash(pose.x, pose.y, pose.facing);
        rig.widen(FEEL.FOV_DASH_DEG, 0);
        break;
      case 'emberPicked':
        juice.emberFlash(pose.x - pose.facing * 0.45 * rig.actorScale, pose.y + 0.9 * rig.actorScale);
        break;
      case 'emberDropped':
        juice.backburnLit(c.x, t.heightAt(c.x));
        break;
      case 'followerJoined':
        juice.followerPop(c.x, t.heightAt(c.x));
        break;
      case 'refugeBanked': {
        const d = world.refuges.get(c.refugeId)?.def;
        if (d) juice.bankedBurst((d.x0 + d.x1 + 1) / 2, d.waterY, d.x1 - d.x0 + 1);
        break;
      }
      case 'nearMiss':
        this.nearT0 = clock;
        this.nearPeak = Math.min(1, c.strength);
        break;
      case 'firebreak':
        this.labels.firebreak(c.x0, c.x1, clock);
        break;
      case 'fireStopped':
        fire.gutter(c.x0);
        juice.gutter(c.x0, t.heightAt(c.x0));
        // Keep the stopped front and the gap on screen (pull back toward it).
        this.director.focus(c.x0 + 1, clock + 4);
        break;
      case 'sparksJumped':
        fire.jumpArc(c.fromX, c.toX);
        this.director.spot(c.toX, clock + FRAMING.SPOT_HOLD_S * 1.5);
        break;
      case 'rabbitsEscaping': {
        const d = world.refuges.get(c.refugeId)?.def;
        if (d) this.director.focus((d.x0 + d.x1 + 1) / 2, clock + 3.5);
        break;
      }
      default:
        break;
    }
  }
}
