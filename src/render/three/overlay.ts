import './overlay.css';
import { t, type TextKey } from '../../copy';
import type { Refuge } from '../../sim/refuges';
import { cssHex, lerp3 } from '../shared/palette';
import { insetLabel } from '../shared/refugeLabel';
import { ICON_GRID, ICONS, type IconName } from '../../iconPaths';
import { rulesOf } from '../../sim/refugeKinds';
import type { RefugeKind } from '../../sim/types';
import type { World } from '../../sim/world';
import type { Display } from './display';
import type { InsetPass } from './inset';
import type { RefugeLayer } from './refuge';
import { viewOf } from './refugeKinds';
import { ROCK_SHELTER_3D } from '../../config/look/three/refuges';
import type { CameraRig } from './rig';
import { OVERLAY_3D } from '../../config/look/three/scene';
import { PALETTE } from '../../config/look/palette';

const NS = 'http://www.w3.org/2000/svg';
const POOL = 6;

/** U5: the marker glyph tells the refuge kind (same icon grid as the HUD pill); resolved states swap it. */
const KIND_GLYPH: Readonly<Record<RefugeKind, IconName>> = { stream: 'droplet', rock: 'rock', meadow: 'meadow' };
const STATE_GLYPH: Readonly<Partial<Record<Refuge['state'], IconName>>> = { banked: 'check', failed: 'arrowAway' };
const glyphPath = (name: IconName): string => ICONS[name].paths.join(' ');

/** Shelter countdown 1 → 0: time left until the kind's safety valve resolves it (render-facing read only). */
function shelterLeft(r: Refuge): number {
  const valve = rulesOf(r.def).valveS;
  return valve > 0 ? Math.max(0, Math.min(1, 1 - r.shelterT / valve)) : 0;
}

interface Marker {
  root: HTMLDivElement;
  path: SVGPathElement;
  arc: SVGCircleElement;
  badge: HTMLSpanElement;
  pill: HTMLSpanElement;
  glyph: string;
  state: string;
  label: string;
  count: string;
  left: number;
  hot: boolean;
}

interface MarkerInput {
  refuge: Refuge;
  /** Screen position (CSS px) of the anchor, or null when behind the camera. */
  x: number;
  y: number;
  danger: number;
  bankAge: number;
  failAge: number;
}

/**
 * DOM layer over the 3D canvas (aria-hidden; the Announcer owns screen-reader output):
 * refuge marker plates and the inset frame + label. DOM text stays crisp at any DPR and
 * reuses the M1 HUD tokens directly.
 */
export class Overlay {
  readonly root = document.createElement('div');
  private readonly markers: Marker[] = [];
  private readonly inset = document.createElement('div');
  private readonly insetLabel = document.createElement('div');
  private insetText = '';
  private insetState = '';
  /** §4.1b: world-space "Firebreak" label over the first wide-enough backburned gap. */
  private readonly fb = new FloatLabel('world.firebreak');
  /** M4 copy.md §5: one-time "Burnt ground" label over a meadow when it qualifies. */
  private readonly meadow = new FloatLabel('world.meadow');

  constructor(host: HTMLElement) {
    this.root.className = 'er3d-overlay';
    this.root.setAttribute('aria-hidden', 'true');
    for (let i = 0; i < POOL; i++) {
      const root = document.createElement('div');
      root.className = 'er3d-marker';
      root.style.display = 'none';
      const plate = document.createElement('div');
      plate.className = 'er3d-plate';
      const svg = document.createElementNS(NS, 'svg');
      svg.setAttribute('viewBox', `0 0 ${ICON_GRID.size} ${ICON_GRID.size}`);
      const path = document.createElementNS(NS, 'path');
      path.setAttribute('fill', 'none');
      path.setAttribute('stroke', cssHex(PALETTE.FIXED.plateInk));
      path.setAttribute('stroke-width', String(ICON_GRID.stroke));
      path.setAttribute('stroke-linecap', 'round');
      path.setAttribute('stroke-linejoin', 'round');
      svg.appendChild(path);
      const flame = document.createElement('span');
      flame.className = 'er3d-flame';
      flame.innerHTML = `<svg viewBox="-6 -6 12 12" width="9" height="9"><path d="M0 -5 Q5 0 2.5 4 L-2.5 4 Q-5 0 0 -5 Z" fill="${cssHex(PALETTE.FIXED.dangerRing)}"/></svg>`;
      // U5: the countdown is a thin arc around the plate (no separate bubble); the count rides on the plate.
      const ring = document.createElementNS(NS, 'svg');
      ring.setAttribute('class', 'er3d-arc');
      ring.setAttribute('viewBox', '-20 -20 40 40');
      const track = document.createElementNS(NS, 'circle');
      track.setAttribute('class', 'er3d-arc-track');
      const arc = document.createElementNS(NS, 'circle');
      arc.setAttribute('class', 'er3d-arc-fill');
      for (const c of [track, arc]) {
        c.setAttribute('r', String(OVERLAY_3D.ARC_R));
        c.setAttribute('pathLength', '1');
      }
      ring.append(track, arc);
      const badge = document.createElement('span');
      badge.className = 'er3d-count';
      plate.append(ring, svg, flame, badge);
      const pill = document.createElement('span');
      pill.className = 'er3d-pill';
      root.append(plate, pill);
      this.root.appendChild(root);
      this.markers.push({ root, path, arc, badge, pill, glyph: '', state: '', label: '', count: '', left: -1, hot: false });
    }
    this.inset.className = 'er3d-inset';
    this.inset.style.display = 'none';
    this.insetLabel.className = 'er3d-inset-label';
    this.inset.appendChild(this.insetLabel);
    this.root.appendChild(this.inset);
    this.root.append(this.fb.el, this.meadow.el);
    host.appendChild(this.root);
  }

  /** Place marker `i`; call `endMarkers(n)` after the last one. */
  marker(i: number, m: MarkerInput, uiScale: number): void {
    const mk = this.markers[i];
    if (!mk) return;
    const r = m.refuge;
    const state = r.state;
    if (mk.state !== state) {
      mk.state = state;
      mk.root.dataset.state = state;
    }
    const glyph = STATE_GLYPH[state] ?? KIND_GLYPH[r.def.kind];
    if (glyph !== mk.glyph) {
      mk.glyph = glyph;
      mk.root.dataset.kind = r.def.kind;
      mk.path.setAttribute('d', glyphPath(glyph));
    }
    const left = state === 'sheltering' ? Math.round(shelterLeft(r) * 200) / 200 : -1;
    if (left !== mk.left) {
      mk.left = left;
      mk.arc.style.strokeDasharray = left < 0 ? '' : `${left} 1`;
    }
    const count = state === 'sheltering' ? String(r.count) : '';
    if (count !== mk.count) {
      mk.count = count;
      mk.badge.textContent = count;
    }
    const hot = state === 'sheltering' && m.danger >= 0.7;
    if (hot !== mk.hot) {
      mk.hot = hot;
      mk.root.dataset.hot = hot ? '1' : '0';
    }
    const label = state === 'banked' ? `${t('world.refuge.safe')} ${r.count}` : '';
    if (label !== mk.label) {
      mk.label = label;
      mk.pill.textContent = label;
    }
    if (state === 'sheltering') mk.root.style.setProperty('--er-ring', cssHex(lerp3(PALETTE.FIXED.coolRing, PALETTE.FIXED.hotRing, PALETTE.FIXED.dangerRing, m.danger)));
    else mk.root.style.removeProperty('--er-ring');
    let sc = Math.max(0.8, uiScale);
    let op = 1;
    if (state === 'banked') {
      if (m.bankAge < 0.3) sc *= 1 + 0.2 * Math.sin((m.bankAge / 0.3) * Math.PI);
      else if (m.bankAge > 4) {
        sc *= 0.7;
        op = 0.6;
      }
    } else if (state === 'failed' && m.failAge > 3) op = 0.5;
    mk.root.style.display = '';
    mk.root.style.opacity = String(op);
    mk.root.style.transform = `translate(${(m.x - 15).toFixed(1)}px, ${(m.y - 15).toFixed(1)}px) scale(${sc.toFixed(3)})`;
  }

  endMarkers(n: number): void {
    for (let i = n; i < POOL; i++) {
      const mk = this.markers[i];
      if (mk && mk.root.style.display !== 'none') mk.root.style.display = 'none';
    }
  }

  get markerCap(): number {
    return POOL;
  }

  /** Inset frame + label (rect in CSS px); `a` is the fade 0..1. */
  setInset(visible: boolean, x: number, y: number, w: number, h: number, a: number, ref: Refuge | null, danger: number, reducedMotion: boolean): void {
    const el = this.inset;
    if (!visible || !ref || a <= 0.001) {
      if (el.style.display !== 'none') el.style.display = 'none';
      return;
    }
    el.style.display = '';
    el.style.left = `${x}px`;
    el.style.top = `${y}px`;
    el.style.width = `${w}px`;
    el.style.height = `${h}px`;
    el.style.opacity = a.toFixed(3);
    el.style.transform = reducedMotion ? '' : `scale(${(0.96 + 0.04 * a).toFixed(4)})`;
    const state = ref.state;
    if (state !== this.insetState) {
      this.insetState = state;
      el.dataset.state = state;
    }
    const ring = state === 'sheltering' ? lerp3(PALETTE.FIXED.coolRing, PALETTE.FIXED.hotRing, PALETTE.FIXED.dangerRing, danger) : state === 'failed' ? PALETTE.FIXED.failedRing : PALETTE.FIXED.coolRing;
    el.style.setProperty('--er-ring', cssHex(ring));
    const text = insetLabel(ref, danger);
    if (text !== this.insetText) {
      this.insetText = text;
      this.insetLabel.textContent = text;
    }
  }

  /** Place the Firebreak label (CSS px, centred above the gap); `a` 0 hides it. */
  firebreak(x: number, y: number, a: number, uiScale: number): void {
    this.fb.place(x, y, a, uiScale);
  }

  /** Place the "Burnt ground" label (CSS px, centred above the meadow); `a` 0 hides it. */
  meadowLabel(x: number, y: number, a: number, uiScale: number): void {
    this.meadow.place(x, y, a, uiScale);
  }

  dispose(): void {
    this.root.remove();
  }
}

/** A calm world-space plate label (firebreak, burnt ground) that fades in and out. */
class FloatLabel {
  readonly el = document.createElement('div');
  private on = false;

  constructor(key: TextKey) {
    this.el.className = 'er3d-firebreak';
    this.el.dataset.key = key;
    this.el.style.display = 'none';
    this.el.textContent = t(key);
  }

  place(x: number, y: number, a: number, uiScale: number): void {
    const el = this.el;
    if (a <= 0.001) {
      if (this.on) {
        this.on = false;
        el.style.display = 'none';
      }
      return;
    }
    if (!this.on) {
      this.on = true;
      el.style.display = '';
    }
    el.style.opacity = a.toFixed(3);
    el.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px) translate(-50%, -100%) scale(${Math.max(0.85, uiScale).toFixed(3)})`;
  }
}

/** Label fade: in 0.4 s, hold to 7 s, out over 1 s. */
function labelAlpha(age: number): number {
  return age < 0.4 ? age / 0.4 : age < 7 ? 1 : Math.max(0, 1 - (age - 7) / 1);
}

/**
 * World-anchored DOM labels, placed each frame: the inset frame, refuge markers, the once-per-run
 * Firebreak label (§4.1b) and the one-time "Burnt ground" meadow label (M4).
 */
export class WorldLabels {
  /** Render time the Firebreak label appeared (-1 none). */
  fbT0 = -1;
  private fbX = 0;
  private fbShown = false;
  private meadowId = -1;
  private meadowT0 = -1;

  constructor(
    private readonly overlay: Overlay,
    private readonly refuge: RefugeLayer,
    private readonly display: Display,
    private readonly rig: CameraRig,
  ) {}

  reset(): void {
    this.fbT0 = -1;
    this.meadowId = -1;
    this.meadowT0 = -1;
    this.fbShown = false;
  }

  /** The first firebreak of the run labels the gap x0..x1. */
  firebreak(x0: number, x1: number, clock: number): void {
    if (this.fbShown) return;
    this.fbShown = true;
    this.fbX = (x0 + x1 + 1) / 2;
    this.fbT0 = clock;
  }

  meadow(refugeId: number, clock: number): void {
    this.meadowId = refugeId;
    this.meadowT0 = clock;
  }

  update(world: World, title: boolean, rm: boolean, clock: number, inset: InsetPass): void {
    const { overlay, refuge, display: d, rig } = this;
    const ref = inset.ref;
    const rect = inset.rect;
    overlay.setInset(ref !== null, rect.x, rect.y, rect.w, rect.h, inset.alpha, ref, ref ? refuge.dangerOf(ref.def.id) : 0, rm);
    // Markers above each visible refuge.
    let mi = 0;
    if (!title) {
      for (const r of world.refuges) {
        if (mi >= overlay.markerCap) break;
        const def = r.def;
        if (def.x1 < rig.left - 2 || def.x0 > rig.right + 2) continue;
        const bob = rm ? 0 : 0.1 * Math.sin(clock * Math.PI + def.id);
        // M9.98: a rock's marker sits on its face over the mouth (just under the summit, clear of the opening).
        const an = viewOf(def).anchor?.(def);
        if (an) d.project(an.x, def.waterY + an.rise + ROCK_SHELTER_3D.MARKER_UP + bob, an.z);
        else d.project((def.x0 + def.x1 + 1) / 2, def.waterY + 3.2 * rig.actorScale * 0.6 + bob, 0);
        if (d.v.z > 1) continue;
        overlay.marker(mi++, { refuge: r, x: d.v.x, y: d.v.y, danger: refuge.dangerOf(def.id), bankAge: refuge.bankAge(def.id), failAge: refuge.failAge(def.id) }, rig.uiScale);
      }
    }
    overlay.endMarkers(mi);
    // Both labels read the shared projection scratch as it stands (a hidden label passes its stale value).
    let fbA = 0;
    if (!title && this.fbT0 >= 0) {
      const age = clock - this.fbT0;
      fbA = labelAlpha(age);
      if (fbA > 0) {
        const lift = rm ? 0 : 0.15 * Math.min(1, age / 0.4);
        d.project(this.fbX, world.terrain.heightAt(this.fbX) + 2.4 + lift, 0);
        if (this.offScreen()) fbA = 0;
      }
    }
    overlay.firebreak(d.v.x, d.v.y, fbA, rig.uiScale);
    overlay.meadowLabel(d.v.x, d.v.y, this.meadowAlpha(world, title, rm, clock), rig.uiScale);
  }

  /** Fade the meadow label like the firebreak one, projecting it into `display.v`. */
  private meadowAlpha(world: World, title: boolean, rm: boolean, clock: number): number {
    const ref = this.meadowId >= 0 ? world.refuges.get(this.meadowId) : undefined;
    if (title || !ref || this.meadowT0 < 0) return 0;
    const age = clock - this.meadowT0;
    const a = labelAlpha(age);
    if (a <= 0) return 0;
    const def = ref.def;
    const lift = rm ? 0 : 0.15 * Math.min(1, age / 0.4);
    this.display.project((def.x0 + def.x1) / 2, def.waterY + 2.4 + lift, 0);
    return this.offScreen() ? 0 : a;
  }

  private offScreen(): boolean {
    const v = this.display.v;
    return v.z > 1 || v.x < -40 || v.x > this.display.w + 40;
  }
}
