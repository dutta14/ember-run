import { Container, Graphics, Sprite, Text } from 'pixi.js';
import { REFUGE } from '../../../config/rules/animals';
import { t } from '../../../copy';
import { hash01 } from '../../../kernel/rng';
import { REFUGE_RULES } from '../../../sim/refugeKinds';
import { refugeDanger, type Refuge } from '../../../sim/refuges';
import { lerp3, mix } from '../../shared/palette';
import type { Camera } from '../camera';
import type { ViewFlags } from '../terrainView';
import type { Textures } from '../textures';
import type { ActorFx } from './fx';
import { iconAway, iconCheck, iconDrop, iconFlame, iconHourglass } from './refugeIcons';
import { PALETTE } from '../../../config/look/palette';

const MAX_BADGES = 6;

interface Badge {
  root: Container;
  g: Graphics;
  pill: Graphics;
  text: Text;
  shown: string;
}

/** Refuge beacons, blooms, danger rings and marker badges, and the glow pointing at the next refuge. */
export class RefugeMarkers {
  /** Danger rings on the water. */
  readonly g = new Graphics();
  readonly badgeLayer = new Container();
  /** View time each refuge banked or failed. */
  readonly bankedAt = new Map<number, number>();
  private readonly failedAt = new Map<number, number>();
  private readonly badges: Badge[] = [];
  private readonly beacons: Sprite[] = [];
  private readonly blooms: Sprite[] = [];
  private readonly edgeGlow: Sprite;

  constructor(
    tex: Textures,
    glowLayer: Container,
    private readonly fx: ActorFx,
  ) {
    for (let i = 0; i < MAX_BADGES; i++) {
      const root = new Container();
      const pill = new Graphics();
      const g = new Graphics();
      const text = new Text({
        text: '',
        style: { fontFamily: 'Manrope, system-ui, sans-serif', fontWeight: '700', fontSize: 12, fill: PALETTE.FIXED.plateInk },
      });
      text.anchor.set(0, 0.5);
      root.addChild(pill, g, text);
      root.visible = false;
      this.badgeLayer.addChild(root);
      this.badges.push({ root, g, pill, text, shown: '' });
      const b = new Sprite(tex.beam);
      b.tint = PALETTE.FIXED.coolRing;
      b.visible = false;
      glowLayer.addChild(b);
      this.beacons.push(b);
      const bl = new Sprite(tex.softDisc);
      bl.anchor.set(0.5);
      bl.tint = PALETTE.FIXED.coolRing;
      bl.visible = false;
      glowLayer.addChild(bl);
      this.blooms.push(bl);
    }
    this.edgeGlow = new Sprite(tex.softDisc);
    this.edgeGlow.anchor.set(0.5);
    this.edgeGlow.tint = PALETTE.FIXED.coolRing;
    this.edgeGlow.visible = false;
    glowLayer.addChild(this.edgeGlow);
  }

  reset(): void {
    this.bankedAt.clear();
    this.failedAt.clear();
  }

  banked(id: number, time: number): void {
    this.bankedAt.set(id, time);
  }

  failed(id: number, time: number): void {
    this.failedAt.set(id, time);
  }

  /**
   * Refuges: a tall cool light column visible from a distance, a danger ring on the
   * water that warms with exposure, a bloom + "Safe" when banked, and a grey-out when failed.
   */
  draw(cam: Camera, refuges: readonly Refuge[], time: number, flags: ViewFlags, edgeMarker: boolean): void {
    let bi = 0;
    this.g.clear();
    let nextAhead: Refuge | null = null;
    for (const r of refuges) {
      const d = r.def;
      if (edgeMarker && r.state === 'idle' && d.x0 > cam.right && d.x0 < cam.right + 60 && (!nextAhead || d.x0 < nextAhead.def.x0)) nextAhead = r;
      if (d.x1 < cam.left - 2 || d.x0 > cam.right + 20 || bi >= MAX_BADGES) continue;
      const beacon = this.beacons[bi];
      const badge = this.badges[bi];
      const bloom = this.blooms[bi];
      bi++;
      if (!beacon || !badge || !bloom) continue;
      const danger = refugeDanger(r);
      const bankAge = time - (this.bankedAt.get(d.id) ?? -99);
      const failAge = time - (this.failedAt.get(d.id) ?? -99);
      this.drawBeacon(cam, r, beacon, bloom, danger, bankAge, failAge, time, flags);
      this.drawSparkles(cam, d, time, flags);
      this.drawRing(cam, r, danger, bankAge, failAge, time, flags);
      this.drawBadge(cam, r, badge, danger, bankAge, failAge, time, flags);
    }
    for (let i = bi; i < MAX_BADGES; i++) {
      const b = this.badges[i];
      const be = this.beacons[i];
      const bl = this.blooms[i];
      if (b) b.root.visible = false;
      if (be) be.visible = false;
      if (bl) bl.visible = false;
    }
    this.drawEdgeGlow(cam, nextAhead, time, flags);
  }

  /** The light column, and the bloom as it banks. */
  private drawBeacon(cam: Camera, r: Refuge, beacon: Sprite, bloom: Sprite, danger: number, bankAge: number, failAge: number, time: number, flags: ViewFlags): void {
    const d = r.def;
    const midX = (d.x0 + d.x1 + 1) / 2;
    const width = d.x1 - d.x0 + 1;
    // Light column.
    let colA = 0.3;
    let colTint: number = PALETTE.FIXED.coolRing;
    if (r.state === 'idle') colA = 0.3 + (flags.reducedFlash ? 0 : 0.06 * Math.sin(time * 2));
    else if (r.state === 'sheltering') {
      colA = 0.36;
      colTint = lerp3(PALETTE.FIXED.coolRing, PALETTE.FIXED.hotRing, PALETTE.FIXED.dangerRing, danger);
    } else if (r.state === 'banked') colA = 0.22 + 0.4 * Math.max(0, 1 - bankAge / 3);
    else {
      colTint = PALETTE.FIXED.failedRing;
      colA = 0.25 * Math.max(0, 1 - failAge / 2);
    }
    beacon.visible = colA > 0.01;
    beacon.tint = colTint;
    beacon.x = cam.sx(d.x0 - 2);
    beacon.width = (width + 4) * cam.ppm;
    beacon.height = 16 * cam.ppm;
    beacon.y = cam.sy(d.waterY) - beacon.height;
    beacon.alpha = Math.min(1, colA * 1.4);
    // Banked bloom.
    if (r.state === 'banked' && bankAge < 3.5) {
      const k = bankAge / 3.5;
      bloom.visible = true;
      bloom.tint = PALETTE.FIXED.coolRing;
      bloom.x = cam.sx(midX);
      bloom.y = cam.sy(d.waterY + 1);
      bloom.width = (width + 6) * cam.ppm * (0.7 + 0.5 * k);
      bloom.height = 7 * cam.ppm * (0.7 + 0.5 * k);
      bloom.alpha = (flags.reducedFlash ? 0.4 : 0.75) * (1 - k);
    } else bloom.visible = false;
  }

  private drawSparkles(cam: Camera, d: Refuge['def'], time: number, flags: ViewFlags): void {
    if (!flags.reducedMotion && REFUGE_RULES[d.kind].soaks) {
      for (let k = 0; k < 3; k++) {
        const cyc = Math.floor((time + k * 0.4) / 1.2);
        const ph = ((time + k * 0.4) % 1.2) / 1.2;
        const sxm = d.x0 + hash01(cyc * 3 + k, d.id + 41) * (d.x1 - d.x0);
        const sa = Math.sin(ph * Math.PI);
        this.fx.g.circle(cam.sx(sxm), cam.sy(d.waterY + 0.02), Math.max(1.2, 0.05 * cam.ppm)).fill({ color: PALETTE.FIXED.waterSparkle, alpha: sa });
      }
    }
  }

  private drawRing(cam: Camera, r: Refuge, danger: number, bankAge: number, failAge: number, time: number, flags: ViewFlags): void {
    const d = r.def;
    const midX = (d.x0 + d.x1 + 1) / 2;
    const width = d.x1 - d.x0 + 1;
    // Danger ring on the water around the huddle.
    if (r.state === 'sheltering' || (r.state === 'banked' && bankAge < 3) || (r.state === 'failed' && failAge < 1.5)) {
      const pulse = r.state === 'sheltering' && danger >= 0.6 && !flags.reducedFlash ? 0.5 + 0.5 * Math.sin(time * 3 * Math.PI) : 0;
      const color = r.state === 'sheltering' ? lerp3(PALETTE.FIXED.coolRing, PALETTE.FIXED.hotRing, PALETTE.FIXED.dangerRing, danger) : r.state === 'banked' ? PALETTE.FIXED.coolRing : PALETTE.FIXED.failedRing;
      const ra = r.state === 'failed' ? 1 - failAge / 1.5 : r.state === 'banked' ? 1 - bankAge / 3 : 0.9;
      const rx = (width / 2 + 0.6) * cam.ppm;
      const ry = 0.45 * cam.ppm;
      this.g.ellipse(cam.sx(midX - 0.4), cam.sy(d.waterY - 0.05), rx, ry).stroke({ width: Math.max(2, (0.08 + 0.1 * danger) * cam.ppm) + 2 * pulse, color, alpha: ra });
      if (r.state === 'sheltering' && danger > 0.05) {
        this.g.ellipse(cam.sx(midX - 0.4), cam.sy(d.waterY - 0.05), rx * 1.12, ry * 1.6).stroke({ width: 1.5, color, alpha: 0.5 * danger * ra });
      }
    }
  }

  private drawBadge(cam: Camera, r: Refuge, badge: Badge, danger: number, bankAge: number, failAge: number, time: number, flags: ViewFlags): void {
    const d = r.def;
    const S = cam.actorScale;
    const u = cam.uiScale;
    // Marker badge
    const cx = cam.sx((d.x0 + d.x1 + 1) / 2);
    let bob = 0;
    if (r.state === 'idle' && !flags.reducedMotion) bob = 0.1 * Math.sin(time * Math.PI);
    const cy = cam.sy(d.waterY + 3.4 * (S / 1.3) + bob);
    const { root, g, pill, text } = badge;
    root.visible = true;
    root.x = cx;
    root.y = cy;
    root.alpha = 1;
    root.scale.set(1);
    g.clear();
    pill.clear();
    const R = 15 * u;
    g.circle(0, 0, R).fill({ color: PALETTE.FIXED.plate, alpha: 0.78 });
    let label = '';
    if (r.state === 'idle') {
      g.circle(0, 0, R).stroke({ width: 2.5, color: PALETTE.FIXED.coolRing });
      iconDrop(g, 8 * u);
    } else if (r.state === 'sheltering') {
      const pulse = danger >= 0.7 && !flags.reducedFlash ? Math.sin(time * 3 * Math.PI) : 0;
      g.circle(0, 0, R).stroke({ width: 2.5 + 1.5 * danger + pulse, color: lerp3(PALETTE.FIXED.coolRing, PALETTE.FIXED.hotRing, PALETTE.FIXED.dangerRing, danger) });
      const sweep = Math.min(1, r.failAccum / REFUGE.FAIL_TIME);
      if (sweep > 0.01) {
        g.arc(0, 0, R + 3 * u, -Math.PI / 2, -Math.PI / 2 + sweep * Math.PI * 2).stroke({ width: 4, color: PALETTE.FIXED.sweep });
      }
      iconHourglass(g, 8 * u);
      if (danger >= 0.7) iconFlame(g, R * 0.75, -R * 0.75, 5 * u);
      label = String(r.count);
    } else if (r.state === 'banked') {
      let sc = 1;
      if (bankAge < 0.3) sc = 1 + 0.25 * Math.sin((bankAge / 0.3) * Math.PI);
      if (bankAge > 6) {
        sc = 0.8;
        root.alpha = 0.7;
      }
      root.scale.set(sc);
      g.circle(0, 0, R).fill({ color: mix(PALETTE.FIXED.plate, PALETTE.FIXED.coolRing, 0.25), alpha: 0.9 });
      g.circle(0, 0, R).stroke({ width: 3, color: PALETTE.FIXED.coolRing });
      iconCheck(g, 8 * u);
      label = `${t('world.refuge.safe')} ${r.count}`;
    } else {
      if (failAge > 3) root.alpha = 0.5;
      for (let k = 0; k < 10; k++) {
        const a0 = (k / 10) * Math.PI * 2;
        g.arc(0, 0, R, a0, a0 + (Math.PI * 2) / 10 * 0.6).stroke({ width: 2.5, color: PALETTE.FIXED.failedRing });
      }
      iconAway(g, 8 * u);
    }
    if (label) {
      if (badge.shown !== label) {
        text.text = label;
        badge.shown = label;
      }
      text.style.fontSize = 12 * u;
      text.visible = true;
      const pw = text.width + 12 * u;
      const ph = text.height + 4 * u;
      pill.roundRect(R + 2 * u, -ph / 2, pw, ph, ph / 2).fill({ color: PALETTE.FIXED.plate, alpha: 0.78 });
      text.x = R + 8 * u;
      text.y = 0;
    } else {
      text.visible = false;
    }
  }

  private drawEdgeGlow(cam: Camera, nextAhead: Refuge | null, time: number, flags: ViewFlags): void {
    // A stream ahead, off screen: a cool glow on the right edge at water height.
    const eg = this.edgeGlow;
    if (nextAhead) {
      const dist = nextAhead.def.x0 - cam.right;
      const k = 1 - dist / 60;
      eg.visible = true;
      eg.x = cam.w;
      eg.y = Math.min(cam.h * 0.85, Math.max(cam.h * 0.2, cam.sy(nextAhead.def.waterY + 2)));
      eg.width = 5 * cam.ppm;
      eg.height = 12 * cam.ppm;
      eg.alpha = 0.25 + 0.35 * k + (flags.reducedFlash ? 0 : 0.08 * Math.sin(time * 3));
    } else eg.visible = false;
  }
}
