import { Container, Graphics, Sprite, Text } from 'pixi.js';
import { FIRE_FX } from '../../config/look/fire';
import { INSET } from '../../config/look/framing';
import { RENDER } from '../../config/look/camera';
import { refugeDanger, type Refuge } from '../../sim/refuges';
import type { World } from '../../sim/world';
import { Camera } from './camera';
import { insetCandidates, insetRect, pickInsetRefuge, type InsetCandidate, type InsetRect } from '../shared/framing';
import { type Atmosphere } from '../shared/palette';
import { insetLabel } from '../shared/refugeLabel';
import { buildPlayViews, type PlayViews } from './playViews';
import type { Textures } from './textures';
import type { ViewFlags } from './terrainView';
import { PALETTE } from '../../config/look/palette';

/**
 * Picture-in-picture view of an off-screen refuge the player sheltered rabbits in:
 * its own camera, terrain, fire and actor views drawing the refuge's x-range live,
 * clipped to a rounded, bordered, labelled frame in the bottom-left corner.
 */
export class RefugeInset {
  readonly view = new Container();
  private readonly cam = new Camera();
  private readonly content = new Container();
  private readonly sky: Sprite;
  private readonly haze = new Graphics();
  private readonly play: PlayViews;
  private readonly maskG = new Graphics();
  private readonly frame = new Graphics();
  private readonly labelBg = new Graphics();
  private readonly label: Text;
  private readonly rect: InsetRect = { x: 0, y: 0, w: 0, h: 0, visible: false };
  private readonly candidates: InsetCandidate[] = [];
  private readonly resolvedAt = new Map<number, number>();
  private shownId = -1;
  private alpha = 0;
  private labelKey = '';
  private lastW = -1;
  private lastH = -1;

  constructor(tex: Textures) {
    this.sky = new Sprite(tex.sky);
    this.play = buildPlayViews(tex, { onCrownFlare: () => {}, budget: FIRE_FX.INSET_SCALE, spectacle: false });
    const { terrain, fire, actors } = this.play;
    this.content.addChild(
      this.sky,
      this.haze,
      fire.wallLayer,
      terrain.view,
      fire.glowLayer,
      actors.view,
      fire.flameLayer,
      fire.smokeLayer,
      fire.frontGlow,
    );
    this.content.mask = this.maskG;
    this.label = new Text({
      text: '',
      style: { fontFamily: 'Manrope, system-ui, sans-serif', fontWeight: '700', fontSize: 12, fill: PALETTE.FIXED.plateInk },
    });
    this.label.anchor.set(0, 0.5);
    this.view.addChild(this.content, this.maskG, this.frame, this.labelBg, this.label);
    this.view.visible = false;
  }

  reset(): void {
    this.play.fire.reset();
    this.play.actors.reset();
    this.resolvedAt.clear();
    this.shownId = -1;
    this.alpha = 0;
    this.view.visible = false;
  }

  onResolved(id: number, world: World, banked: boolean): void {
    this.resolvedAt.set(id, world.time);
    const def = world.refuges.get(id)?.def;
    if (banked) this.play.actors.refugeBanked(id, def);
    else this.play.actors.refugeFailed(id);
  }

  /** Current refuge id shown (or −1); debug/test helper. */
  get showing(): number {
    return this.view.visible ? this.shownId : -1;
  }

  update(world: World, main: Camera, atm: Atmosphere, litter: number, touch: boolean, alpha: number, dt: number, flags: ViewFlags, active: boolean, windVis: number): void {
    // Keep actor state (last positions, hop-ins) in step even while hidden.
    this.play.actors.beginFrame(dt);
    const cands = this.candidates;
    if (active) insetCandidates(world.refuges.all(), this.resolvedAt, world.time, cands);
    else cands.length = 0;
    const want = active ? pickInsetRefuge(cands, main.left, main.right) : null;
    const rect = insetRect(main.w, main.h, main.uiScale, touch, main.anchorPx, this.rect);
    const target = want !== null && rect.visible ? 1 : 0;
    if (target === 1 && want !== null) this.shownId = want;
    const fade = flags.reducedMotion ? 0.12 : INSET.FADE_S;
    this.alpha = target ? Math.min(1, this.alpha + dt / fade) : Math.max(0, this.alpha - dt / fade);
    const ref = this.shownId >= 0 ? world.refuges.get(this.shownId) : undefined;
    if (this.alpha <= 0 || !ref || !rect.visible) {
      this.view.visible = false;
      return;
    }
    this.view.visible = true;
    this.view.alpha = this.alpha;
    this.view.x = rect.x;
    this.view.y = rect.y;
    this.layout(rect, main);
    this.drawContent(world, ref, atm, litter, alpha, dt, flags, windVis);
    this.drawLabel(ref, main.uiScale);
  }

  private layout(rect: InsetRect, main: Camera): void {
    if (rect.w === this.lastW && rect.h === this.lastH) return;
    this.lastW = rect.w;
    this.lastH = rect.h;
    const r = 10 * Math.min(1, main.uiScale);
    this.maskG.clear().roundRect(0, 0, rect.w, rect.h, r).fill(0xffffff);
    this.frame
      .clear()
      .roundRect(0, 0, rect.w, rect.h, r)
      .stroke({ width: 4, color: PALETTE.FIXED.plate, alpha: 0.8 })
      .roundRect(0, 0, rect.w, rect.h, r)
      .stroke({ width: 1.5, color: PALETTE.FIXED.plateInk, alpha: 0.85 });
  }

  private drawContent(world: World, ref: Refuge, atm: Atmosphere, litter: number, alpha: number, dt: number, flags: ViewFlags, windVis: number): void {
    const d = ref.def;
    const rect = this.rect;
    const x0 = d.x0 - INSET.VIEW_BEHIND;
    const x1 = d.x1 + 1 + INSET.VIEW_AHEAD;
    const ppm = rect.w / (x1 - x0);
    const cam = this.cam;
    const S = RENDER.ACTOR_SCALE * INSET.ACTOR_BOOST;
    cam.setView(rect.w, rect.h, ppm, 0, rect.h * 0.7, S, Math.max(0.6, rect.h / 260));
    const terrain = world.terrain;
    cam.x = x0;
    cam.y = terrain.heightAt(d.x0 - 2);
    cam.shakeX = cam.shakeY = 0;

    this.sky.width = rect.w;
    this.sky.height = rect.h;
    this.haze.clear().rect(0, 0, rect.w, rect.h).fill({ color: atm.haze, alpha: atm.hazeBackAlpha });
    // M4 A10: the effective wind for the fire, the shared anticipation-led wind for sway (as the main view).
    this.play.terrain.draw(cam, terrain, world.refuges, world.fire, atm, litter, world.time, windVis, flags);
    this.play.fire.update(cam, world.fire, terrain, world.wind, 1, dt, flags);
    this.play.actors.drawRefuges(cam, world.refuges.all(), terrain, atm.water, flags, false);
    this.play.actors.drawRabbits(cam, world.followers.rabbits, world.refuges, terrain, world.time, alpha, 0, dt, flags, world.fox.x);
    this.play.actors.drawFx(cam, dt, flags);
  }

  private drawLabel(ref: Refuge, uiScale: number): void {
    const danger = refugeDanger(ref);
    const text = insetLabel(ref, danger);
    const u = Math.min(1, Math.max(0.75, uiScale));
    if (text !== this.labelKey) {
      this.labelKey = text;
      this.label.text = text;
    }
    this.label.style.fontSize = 12 * u;
    const pad = 6 * u;
    const h = this.label.height + 4 * u;
    const w = this.label.width + pad * 2;
    const color = ref.state === 'banked' ? PALETTE.FIXED.coolRing : ref.state === 'failed' ? PALETTE.FIXED.failedRing : danger >= 0.6 ? PALETTE.FIXED.dangerRing : PALETTE.FIXED.coolRing;
    this.labelBg
      .clear()
      .roundRect(8 * u, 8 * u, w, h, h / 2)
      .fill({ color: PALETTE.FIXED.plate, alpha: 0.82 })
      .roundRect(8 * u, 8 * u, w, h, h / 2)
      .stroke({ width: 1.5, color });
    this.label.x = 8 * u + pad;
    this.label.y = 8 * u + h / 2;
  }

  destroy(): void {
    this.view.destroy({ children: true });
  }
}
