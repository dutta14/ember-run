import { FRAMING, INSET } from '../../config/look/framing';
import { refugeDanger, type Refuge } from '../../sim/refuges';

/**
 * Camera-framing and refuge-inset logic for the 3D camera rig and inset. Pure and unit-tested.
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
  /** M9.99: some of its saved animals are still walking off on screen (the inset may linger on them). */
  leaving: boolean;
}

const scratchWin: ContentWindow = { c0: 0, c1: 0, inset: false };

/**
 * Which refuge (if any) the inset should show: one the player sheltered rabbits in,
 * that is off screen, and is either still sheltering or resolved within LINGER_S.
 * A fresh payoff wins, then the most endangered, then the leftmost (fire reaches it first).
 * M9.99 (design §1.9): a resolved refuge whose animals are still walking off lingers up to LEAVE_MAX_S, even emptied,
 * but below every other candidate, so a live refuge takes the inset at once.
 */
export function pickInsetRefuge(
  list: readonly InsetCandidate[],
  viewLeft: number,
  viewRight: number,
  /** 3D: built-column budget around the main view; refuges that can't fit in it are skipped. */
  room: { c0: number; c1: number; maxCols: number } | null = null,
): number | null {
  let best: InsetCandidate | null = null;
  let bestScore = -Infinity;
  /** The best lingering-while-leaving refuge, taken only when nothing else is. */
  let after: InsetCandidate | null = null;
  for (const r of list) {
    if (r.state === 'idle') continue;
    const resolved = r.state !== 'sheltering';
    const linger = resolved && r.resolvedAgo !== null && r.resolvedAgo <= INSET.LINGER_S && r.count > 0;
    const leave = resolved && r.leaving && r.resolvedAgo !== null && r.resolvedAgo <= INSET.LEAVE_MAX_S;
    if (!linger && !leave && (resolved || r.count <= 0)) continue;
    if (room && !contentWindow(room.c0, room.c1, { x0: r.x0, x1: r.x1 - 1 }, room.maxCols, scratchWin).inset) continue;
    const onScreen = r.x1 > viewLeft && r.x0 < viewRight;
    if (onScreen) continue;
    if (!linger && resolved) {
      if (!after || r.x0 < after.x0) after = r;
      continue;
    }
    const score = (resolved ? 10 : 0) + r.danger * 5 - r.x0 * 1e-4;
    if (score > bestScore) {
      bestScore = score;
      best = r;
    }
  }
  const pick = best ?? after;
  return pick ? pick.id : null;
}

export interface ContentWindow {
  c0: number;
  c1: number;
  /** The inset refuge (water plus CONTENT_MIN_BEHIND of ground) is inside [c0, c1]. */
  inset: boolean;
}

/**
 * 3D scene columns to build this frame: the main view [mainC0, mainC1] plus, room permitting
 * (at most `maxCols` columns), the inset refuge's surroundings. The main view always wins. A refuge
 * too far from it to fit even its water and CONTENT_MIN_BEHIND of ground gets `inset: false`: the
 * inset camera would otherwise look at unbuilt ground and show only sky (owner bug, fox far ahead
 * of a sheltering refuge). `x1` is one past the last water column.
 */
export function contentWindow(
  mainC0: number,
  mainC1: number,
  refuge: { x0: number; x1: number } | null,
  maxCols: number,
  out: ContentWindow = { c0: 0, c1: 0, inset: false },
): ContentWindow {
  const span = maxCols - 1;
  let c0 = mainC0;
  let c1 = Math.min(mainC1, mainC0 + span);
  out.inset = false;
  if (refuge) {
    const want0 = Math.floor(refuge.x0 - INSET.CONTENT_BEHIND);
    const need0 = Math.floor(refuge.x0 - INSET.CONTENT_MIN_BEHIND);
    const need1 = Math.ceil(refuge.x1 + INSET.CONTENT_AHEAD);
    const lo = Math.min(c0, need0);
    const hi = Math.max(c1, need1);
    if (hi - lo <= span) {
      // Grow towards the refuge's far side as far as the budget allows.
      c0 = Math.max(Math.min(c0, want0), hi - span);
      c1 = hi;
      out.inset = true;
    }
  }
  out.c0 = c0;
  out.c1 = c1;
  return out;
}

/** True when the refuge's water [x0, x1) lies inside the built columns [c0, c1]. */
export function insetFramed(refuge: { x0: number; x1: number }, c0: number, c1: number): boolean {
  return refuge.x0 - INSET.CONTENT_MIN_BEHIND >= c0 && refuge.x1 <= c1;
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
export function insetCandidates(refuges: readonly Refuge[], resolvedAt: ReadonlyMap<number, number>, now: number, out: InsetCandidate[], leaving: (id: number) => boolean = () => false): InsetCandidate[] {
  let n = 0;
  for (const r of refuges) {
    const at = resolvedAt.get(r.def.id);
    let c = out[n];
    if (!c) {
      c = { id: 0, x0: 0, x1: 0, state: 'idle', count: 0, resolvedAgo: null, danger: 0, leaving: false };
      out[n] = c;
    }
    c.id = r.def.id;
    c.x0 = r.def.x0;
    c.x1 = r.def.x1 + 1;
    c.state = r.state;
    c.count = r.count;
    c.resolvedAgo = at === undefined ? null : now - at;
    c.danger = refugeDanger(r);
    c.leaving = leaving(r.def.id);
    n++;
  }
  out.length = n;
  return out;
}
