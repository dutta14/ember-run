import { FRAMING, INSET } from '../../config/look/framing';
import { World } from '../../sim/world';
import { contentWindow, insetCandidates, insetFramed, insetRect, pickInsetRefuge, smoothDamp, targetFraming, type FramingInput, type InsetCandidate } from './framing';

const base: FramingInput = {
  viewW: 1280,
  basePpm: 24,
  foxX: 200,
  calmAnchor: 0.3,
  calmZoom: FRAMING.ZOOM_CALM,
  frontX: null,
  spotX: null,
  focusX: null,
};

/** Metres visible left of the fox for a framing. */
const behind = (f: { zoom: number; anchor: number }): number => (f.anchor * base.viewW) / (f.zoom * base.basePpm);

describe('targetFraming', () => {
  it('stays zoomed in at the calm anchor when the fire is far behind', () => {
    const f = targetFraming({ ...base, frontX: 200 - 80 });
    expect(f.zoom).toBe(FRAMING.ZOOM_CALM);
    expect(f.anchor).toBe(0.3);
    expect(f.wide).toBe(0);
  });

  it('frames the fire front with margin once it is fully close', () => {
    const gap = 30;
    const f = targetFraming({ ...base, frontX: 200 - gap });
    expect(f.wide).toBe(1);
    expect(f.anchor).toBeCloseTo(FRAMING.ANCHOR_WIDE);
    expect(behind(f)).toBeGreaterThanOrEqual(gap + FRAMING.FIRE_MARGIN - 1e-6);
  });

  it('changes zoom and anchor continuously as the gap closes (no popping)', () => {
    let prev = targetFraming({ ...base, frontX: 200 - 60 });
    for (let gap = 59.75; gap >= 5; gap -= 0.25) {
      const f = targetFraming({ ...base, frontX: 200 - gap });
      expect(Math.abs(f.zoom - prev.zoom) / FRAMING.ZOOM_CALM).toBeLessThan(0.025);
      expect(Math.abs(f.anchor - prev.anchor)).toBeLessThan(0.02);
      prev = { ...f };
    }
  });

  it('never zooms out past ZOOM_MIN', () => {
    const f = targetFraming({ ...base, viewW: 400, frontX: 200 - FRAMING.FIRE_FRAME_FULL });
    expect(f.zoom).toBeGreaterThanOrEqual(FRAMING.ZOOM_MIN);
  });

  it('pulls back for a spot fire landing behind the fox', () => {
    const f = targetFraming({ ...base, frontX: 100, spotX: 200 - 30 });
    expect(behind(f)).toBeGreaterThanOrEqual(30 + FRAMING.SPOT_MARGIN - 1e-6);
  });

  it('ignores a spot fire ahead of the fox', () => {
    expect(targetFraming({ ...base, spotX: 210 }).zoom).toBe(FRAMING.ZOOM_CALM);
  });

  it('keeps a refuge focus behind the fox in frame', () => {
    const f = targetFraming({ ...base, focusX: 200 - 25 });
    expect(behind(f)).toBeGreaterThanOrEqual(25 + FRAMING.SHELTER_MARGIN - 1e-6);
  });
});

describe('smoothDamp', () => {
  it('converges to the target without overshoot and with continuous steps', () => {
    const s = { value: 1.5, vel: 0 };
    let prev = s.value;
    let maxStep = 0;
    for (let i = 0; i < 600; i++) {
      smoothDamp(s, 0.7, 0.7, 1 / 60);
      expect(s.value).toBeGreaterThanOrEqual(0.7);
      maxStep = Math.max(maxStep, Math.abs(s.value - prev));
      prev = s.value;
    }
    expect(s.value).toBeCloseTo(0.7, 3);
    expect(maxStep).toBeLessThan(0.03);
  });
});

const cand = (patch: Partial<InsetCandidate>): InsetCandidate => ({
  id: 0,
  x0: 100,
  x1: 106,
  state: 'sheltering',
  count: 2,
  resolvedAgo: null,
  danger: 0,
  leaving: false,
  ...patch,
});

describe('pickInsetRefuge', () => {
  it('shows an off-screen refuge with sheltering rabbits', () => {
    expect(pickInsetRefuge([cand({})], 150, 200)).toBe(0);
  });

  it('hides when the refuge is on screen', () => {
    expect(pickInsetRefuge([cand({})], 90, 200)).toBeNull();
  });

  it('hides refuges nobody sheltered in', () => {
    expect(pickInsetRefuge([cand({ count: 0 }), cand({ id: 1, state: 'idle' })], 150, 200)).toBeNull();
  });

  it('lingers on a refuge whose saved animals are still walking off, emptied, up to LEAVE_MAX_S', () => {
    expect(pickInsetRefuge([cand({ state: 'banked', count: 0, leaving: true, resolvedAgo: INSET.LEAVE_MAX_S - 0.1 })], 150, 200)).toBe(0);
    expect(pickInsetRefuge([cand({ state: 'banked', count: 0, leaving: true, resolvedAgo: INSET.LEAVE_MAX_S + 0.1 })], 150, 200)).toBeNull();
    expect(pickInsetRefuge([cand({ state: 'banked', count: 0, leaving: false, resolvedAgo: INSET.LINGER_S + 0.1 })], 150, 200)).toBeNull();
  });

  it('yields a walking-off linger at once to a live refuge', () => {
    const live = cand({ id: 1, x0: 120, x1: 126 });
    expect(pickInsetRefuge([cand({ state: 'banked', count: 0, leaving: true, resolvedAgo: 1 }), live], 150, 200)).toBe(1);
  });

  it('keeps a walking-off linger past LINGER_S only off screen, and never on a refuge that was never saved (M9.99 QA)', () => {
    const leaving = cand({ state: 'banked', count: 2, leaving: true, resolvedAgo: INSET.LINGER_S + 0.1 });
    expect(pickInsetRefuge([leaving], 150, 200)).toBe(0);
    expect(pickInsetRefuge([leaving], 90, 200)).toBeNull();
    expect(pickInsetRefuge([cand({ state: 'idle', count: 0, leaving: true, resolvedAgo: 1 })], 150, 200)).toBeNull();
  });

  it('lingers on a payoff for LINGER_S and then hides', () => {
    expect(pickInsetRefuge([cand({ state: 'banked', resolvedAgo: INSET.LINGER_S - 0.1 })], 150, 200)).toBe(0);
    expect(pickInsetRefuge([cand({ state: 'failed', resolvedAgo: INSET.LINGER_S + 0.1 })], 150, 200)).toBeNull();
  });

  it('prefers a fresh payoff, then the most endangered refuge', () => {
    const a = cand({ id: 0, x0: 50, x1: 55, danger: 0.2 });
    const b = cand({ id: 1, x0: 100, x1: 106, danger: 0.8 });
    expect(pickInsetRefuge([a, b], 150, 200)).toBe(1);
    const c = cand({ id: 2, x0: 120, x1: 126, state: 'banked', resolvedAgo: 1 });
    expect(pickInsetRefuge([a, b, c], 150, 200)).toBe(2);
  });
});

describe('inset content window (3D)', () => {
  const COLS = 440;

  it('builds the main view plus the refuge surroundings when both fit', () => {
    const w = contentWindow(200, 340, { x0: 180, x1: 188 }, COLS);
    expect(w).toEqual({ c0: 180 - INSET.CONTENT_BEHIND, c1: 340, inset: true });
    expect(insetFramed({ x0: 180, x1: 188 }, w.c0, w.c1)).toBe(true);
  });

  it('trims the far side of the refuge range first, keeping the water and near bank', () => {
    const w = contentWindow(380, 590, { x0: 182, x1: 190 }, COLS);
    expect(w.inset).toBe(true);
    expect(w.c1).toBe(590);
    expect(w.c0).toBeGreaterThan(182 - INSET.CONTENT_BEHIND);
    expect(w.c1 - w.c0).toBe(COLS - 1);
    expect(insetFramed({ x0: 182, x1: 190 }, w.c0, w.c1)).toBe(true);
  });

  // Owner bug: fox at 663 m, rabbits sheltering in stream 1, fire out. The trimmed window left the
  // refuge unbuilt and the inset showed only sky.
  it('declines a refuge too far behind the main view instead of framing empty sky (no fire anywhere)', () => {
    const w = contentWindow(600, 760, { x0: 182, x1: 190 }, COLS);
    expect(w).toEqual({ c0: 600, c1: 760, inset: false });
    const c = cand({ x0: 182, x1: 191 });
    expect(pickInsetRefuge([c], 640, 720)).toBe(0);
    expect(pickInsetRefuge([c], 640, 720, { c0: 600, c1: 760, maxCols: COLS })).toBeNull();
  });

  it('still picks a nearer refuge that fits when the endangered one is out of reach', () => {
    const far = cand({ id: 0, x0: 182, x1: 191, danger: 0.9 });
    const near = cand({ id: 1, x0: 480, x1: 487, danger: 0 });
    expect(pickInsetRefuge([far, near], 640, 720, { c0: 600, c1: 760, maxCols: COLS })).toBe(1);
  });

  it('never drops the main view', () => {
    expect(contentWindow(0, 1000, null, COLS)).toEqual({ c0: 0, c1: COLS - 1, inset: false });
  });
});

describe('insetRect', () => {
  it('sits bottom-left, left of the fox, at 16:9', () => {
    const r = insetRect(1280, 720, 1, false, 0.3 * 1280);
    expect(r.visible).toBe(true);
    expect(r.x).toBe(INSET.MARGIN);
    expect(r.y + r.h).toBe(720 - INSET.MARGIN);
    expect(r.x + r.w).toBeLessThanOrEqual(0.3 * 1280 - INSET.FOX_CLEAR);
    expect(r.w / r.h).toBeCloseTo(INSET.ASPECT, 1);
  });

  it('clears the touch Brake button', () => {
    const r = insetRect(1280, 720, 1, true, 0.5 * 1280);
    expect(r.x).toBeGreaterThanOrEqual(INSET.TOUCH_CLEAR);
  });

  it('fits phone landscape in the lower band', () => {
    const r = insetRect(844, 390, 0.6, true, 0.55 * 844);
    expect(r.visible).toBe(true);
    expect(r.h).toBeLessThanOrEqual(390 * 0.3 + 1);
  });

  it('hides on very short screens', () => {
    expect(insetRect(500, 280, 0.6, false, 300).visible).toBe(false);
  });
});

describe('insetCandidates', () => {
  it('maps refuges to candidates with time since resolution, reusing the output array', () => {
    const w = new World({ seed: 1 });
    const out: InsetCandidate[] = [];
    const resolved = new Map([[1, 4]]);
    insetCandidates(w.refuges.all(), resolved, 6.5, out);
    expect(out).toHaveLength(w.refuges.size);
    expect(out[0]).toMatchObject({ id: 0, x0: w.refuges.get(0)?.def.x0, state: 'idle', resolvedAgo: null });
    expect(out[1]?.resolvedAgo).toBeCloseTo(2.5);
    const first = out[0];
    insetCandidates(w.refuges.all().slice(0, 1), resolved, 7, out);
    expect(out).toHaveLength(1);
    expect(out[0]).toBe(first);
  });
});
