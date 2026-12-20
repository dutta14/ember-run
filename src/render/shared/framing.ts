import { FRAMING, INSET } from '../../config';
import { refugeDanger, type Refuge } from '../../sim/refuges';

/**
 * Renderer-agnostic camera-framing and refuge-inset logic (no Pixi), shared by the
 * 2D renderer and reusable by the planned Three.js renderer. Pure and unit-tested.
 */

export interface FramingInput {
  viewW: number;
  /** Pixels per metre at zoom 1. */
  basePpm: number;
  foxX: number;
  /** Calm fox anchor (fraction of width from the left). */
  calmAnchor: number;
  calmZoom: number;
  /** Rightmost burning x, or null when nothing burns. */
  frontX: number | null;
  /** A recent spot fire to keep in frame, or null. */
  spotX: number | null;
  /** A refuge moment (rabbits hopping in) to keep in frame, or null. */
  focusX: number | null;
}

export interface Framing {
  zoom: number;
  /** Fox anchor as a fraction of the viewport width. */
  anchor: number;
  /** 0 = calm, 1 = fully pulled back (drives baseline and parallax). */
  wide: number;
}

function smoothstep(e0: number, e1: number, x: number): number {
  const t = Math.min(1, Math.max(0, (x - e0) / (e1 - e0)));
  return t * t * (3 - 2 * t);
}

/** Zoom that shows `behind` metres left of the fox at the given anchor. */
function zoomForBehind(behind: number, anchor: number, i: FramingInput): number {
  return (anchor * i.viewW) / (Math.max(1, behind) * i.basePpm);
}

function zoomForAhead(ahead: number, anchor: number, i: FramingInput): number {
  return ((1 - anchor) * i.viewW) / (Math.max(1, ahead) * i.basePpm);
}

/**
 * Where the camera wants to be this frame. Calm running is zoomed in; a fire front
 * within FIRE_FRAME_DIST behind the fox, a nearby spot fire or a refuge moment pull
 * back just far enough to keep them in frame. Blends continuously (no popping).
 */
export function targetFraming(i: FramingInput, out: Framing = { zoom: 1, anchor: 0, wide: 0 }): Framing {
  let zoom = i.calmZoom;
  let anchor = i.calmAnchor;
  let wide = 0;

  const consider = (k: number, behind: number | null, ahead: number | null): void => {
    if (k <= 0) return;
    const a = i.calmAnchor + (FRAMING.ANCHOR_WIDE - i.calmAnchor) * k;
    let z = i.calmZoom;
    if (behind !== null) z = Math.min(z, zoomForBehind(behind, a, i));
    if (ahead !== null) z = Math.min(z, zoomForAhead(ahead, a, i));
    z = i.calmZoom + (z - i.calmZoom) * k;
    if (z < zoom) zoom = z;
    if (a > anchor) anchor = a;
    if (k > wide) wide = k;
  };

  if (i.frontX !== null) {
    const gap = i.foxX - i.frontX;
    if (gap > -FRAMING.FIRE_MARGIN) {
      const k = 1 - smoothstep(FRAMING.FIRE_FRAME_FULL, FRAMING.FIRE_FRAME_DIST, gap);
      consider(k, Math.max(0, gap) + FRAMING.FIRE_MARGIN, null);
    }
  }
  if (i.spotX !== null) {
    const d = i.foxX - i.spotX;
    if (d > 0 && d < FRAMING.SPOT_DIST) consider(1, d + FRAMING.SPOT_MARGIN, null);
  }
  if (i.focusX !== null) {
    const d = i.focusX - i.foxX;
    if (d < 0) consider(1, -d + FRAMING.SHELTER_MARGIN, null);
    else consider(1, null, d + FRAMING.SHELTER_MARGIN);
  }

  out.zoom = Math.max(FRAMING.ZOOM_MIN, Math.min(i.calmZoom, zoom));
  out.anchor = anchor;
  out.wide = wide;
  return out;
}

export interface Spring {
  value: number;
  vel: number;
}

/**
 * Critically damped spring towards `target` (Unity-style SmoothDamp). Continuous in
 * value and velocity, never overshoots by more than a hair, frame-rate independent.
 */
export function smoothDamp(s: Spring, target: number, smoothTime: number, dt: number): number {
  if (dt <= 0) return s.value;
  const omega = 2 / Math.max(1e-4, smoothTime);
  const x = omega * dt;
  const exp = 1 / (1 + x + 0.48 * x * x + 0.235 * x * x * x);
  const change = s.value - target;
  const temp = (s.vel + omega * change) * dt;
  s.vel = (s.vel - omega * temp) * exp;
  let v = target + (change + temp) * exp;
  // Prevent overshoot.
  if (target - s.value > 0 === v > target) {
    v = target;
    s.vel = 0;
  }
  s.value = v;
  return v;
}

// ───────────────────────────── picture-in-picture ─────────────────────────────

export interface InsetCandidate {
  id: number;
  x0: number;
  x1: number;
  state: 'idle' | 'sheltering' | 'banked' | 'failed';
  count: number;
  /** Seconds since it banked/failed, or null while unresolved. */
  resolvedAgo: number | null;
  danger: number;
}

/**
 * Which refuge (if any) the inset should show: one the player sheltered rabbits in,
 * that is off screen, and is either still sheltering or resolved within LINGER_S.
 * A fresh payoff wins, then the most endangered, then the leftmost (fire reaches it first).
 */
export function pickInsetRefuge(list: readonly InsetCandidate[], viewLeft: number, viewRight: number): number | null {
  let best: InsetCandidate | null = null;
  let bestScore = -Infinity;
  for (const r of list) {
    if (r.count <= 0) continue;
    if (r.state === 'idle') continue;
    if (r.state !== 'sheltering' && (r.resolvedAgo === null || r.resolvedAgo > INSET.LINGER_S)) continue;
    const onScreen = r.x1 > viewLeft && r.x0 < viewRight;
    if (onScreen) continue;
    const score = (r.state === 'sheltering' ? 0 : 10) + r.danger * 5 - r.x0 * 1e-4;
    if (score > bestScore) {
      bestScore = score;
      best = r;
    }
  }
  return best ? best.id : null;
}

export interface InsetRect {
  x: number;
  y: number;
  w: number;
  h: number;
  visible: boolean;
}

/**
 * Bottom-left inset rectangle in CSS px (right of the touch Brake button when touch
 * controls show). It never reaches the fox; hidden when there's no room for it.
 */
export function insetRect(viewW: number, viewH: number, uiScale: number, touch: boolean, foxPx: number, out: InsetRect = { x: 0, y: 0, w: 0, h: 0, visible: false }): InsetRect {
  const margin = INSET.MARGIN * Math.min(1, uiScale);
  const x = margin + (touch ? INSET.TOUCH_CLEAR : 0);
  let w = Math.min(INSET.MAX_W, Math.max(INSET.MIN_W, viewW * INSET.WIDTH_FRAC));
  w = Math.min(w, foxPx - INSET.FOX_CLEAR - x);
  // Stay in the lower 30% band (below the HUD, toasts and hints).
  let h = w / INSET.ASPECT;
  const maxH = viewH * 0.3;
  if (h > maxH) {
    h = maxH;
    w = h * INSET.ASPECT;
  }
  out.w = Math.round(w);
  out.h = Math.round(h);
  out.x = Math.round(x);
  out.y = Math.round(viewH - margin - h);
  out.visible = viewH >= INSET.MIN_VIEW_H && w >= INSET.MIN_W * 0.75;
  return out;
}

/**
 * Fill `out` with inset candidates from the world's refuges, reusing its objects.
 * `resolvedAt` maps refuge id → sim time it banked/failed (from refugeBanked/refugeFailed events).
 */
export function insetCandidates(refuges: readonly Refuge[], resolvedAt: ReadonlyMap<number, number>, now: number, out: InsetCandidate[]): InsetCandidate[] {
  let n = 0;
  for (const r of refuges) {
    const at = resolvedAt.get(r.def.id);
    let c = out[n];
    if (!c) {
      c = { id: 0, x0: 0, x1: 0, state: 'idle', count: 0, resolvedAgo: null, danger: 0 };
      out[n] = c;
    }
    c.id = r.def.id;
    c.x0 = r.def.x0;
    c.x1 = r.def.x1 + 1;
    c.state = r.state;
    c.count = r.count;
    c.resolvedAgo = at === undefined ? null : now - at;
    c.danger = refugeDanger(r);
    n++;
  }
  out.length = n;
  return out;
}
