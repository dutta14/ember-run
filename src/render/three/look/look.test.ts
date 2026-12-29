import { describe, expect, it } from 'vitest';
import { ACTOR_ART } from '../../../config/look/actors/shared';
import { hexLin, luminance } from '../colorMath';
import { airborneShadow, backdropWanted, contourColor, fade, lookParams } from './params';
import { bgFromStrips } from './sense';
import { ContrastSensor, type SenseBox } from './sensor';
import { longestRun, perimeter, safeDeltaE, traceBoundary, verdict } from './perimeter';
import type { LookMood, LookSpec } from './types';

const fox: LookSpec = { contour: 'large', coat: 0xe07a3a, length: 0.8 };
const rabbit: LookSpec = { contour: 'small', coat: 0x8a7258, length: 0.5 };
const mood = (m: Partial<LookMood> = {}): LookMood => ({ n: 0, s: 0, soak: 0, bgL: null, dt: 1 / 60, ...m });

describe('lookParams (spec §2 mood blend)', () => {
  it('uses the calm row in calm and the crown row at full nearness', () => {
    const calm = lookParams(fox, mood());
    const crown = lookParams(fox, mood({ n: 1 }));
    expect(calm.warmI).toBeCloseTo(ACTOR_ART.LOOK.warm.i[0]);
    expect(calm.coolI).toBeCloseTo(ACTOR_ART.LOOK.cool.i[0]);
    expect(crown.warmI).toBeCloseTo(ACTOR_ART.LOOK.warm.i[2]);
    expect(crown.coolPow).toBeCloseTo(ACTOR_ART.LOOK.cool.pow[2]);
  });

  it('widens the contour with the fire, thinner for small animals, in CSS px', () => {
    expect(lookParams(fox, mood()).contourPx).toBeCloseTo(1.0);
    expect(lookParams(fox, mood({ n: 1 })).contourPx).toBeCloseTo(1.25);
    expect(lookParams(rabbit, mood()).contourPx).toBeCloseTo(0.85);
    expect(lookParams(rabbit, mood({ n: 1 })).contourAlpha).toBe(1);
  });

  it('reports the smoke-row weight that blends the rims (M5 actors.foxLook.smoke): 0 in clear air, 1 in thick smoke', () => {
    const clear = lookParams(fox, mood());
    const thick = lookParams(fox, mood({ s: ACTOR_ART.LOOK.smoke.s[1] }));
    expect(clear.smokeK).toBe(0);
    expect(clear.warmPow).toBeCloseTo(ACTOR_ART.LOOK.warm.pow[0]);
    expect(thick.smokeK).toBe(1);
    expect(thick.warmPow).toBeCloseTo(Math.max(1, ACTOR_ART.LOOK.smoke.warmPow));
  });

  it('uses a species lift when declared, capped at 0.30', () => {
    for (const n of [0, 0.5, 1]) expect(lookParams(fox, mood({ n, s: 1 })).lift).toBeLessThanOrEqual(0.3);
    expect(lookParams({ ...rabbit, lift: 0.28 }, mood({ n: 1 })).lift).toBeCloseTo(0.28);
    expect(lookParams({ ...rabbit, lift: 0.9 }, mood()).lift).toBeCloseTo(0.3);
  });

  it('shows a lighter backdrop in calm against a hostile background (art review §3.4)', () => {
    expect(lookParams(rabbit, mood({ bgL: 0.09 })).backdrop).toBeCloseTo(ACTOR_ART.LOOK.backdrop.a[0]);
    expect(lookParams(rabbit, mood({ n: 1, bgL: 0.09 })).backdrop).toBeCloseTo(ACTOR_ART.LOOK.backdrop.a[1]);
  });

  it('darkens the contour toward k 0.30 in fire', () => {
    expect(lookParams(fox, mood()).contourK).toBeCloseTo(0.22);
    expect(lookParams(fox, mood({ n: 1 })).contourK).toBeCloseTo(0.3);
  });

  it('adds the lower-leg cool rim only as the fire comes near', () => {
    expect(lookParams(fox, mood()).legI).toBe(0);
    expect(lookParams(fox, mood({ n: 1 })).legI).toBeCloseTo(ACTOR_ART.LOOK.leg.i[1]);
  });

  it('shows the backdrop in fire only when body, contour and edge all fail', () => {
    // Mid-tone fire background (the m3.5 decision 19 band): orange body and dark line both near it.
    expect(lookParams(fox, mood({ n: 1, bgL: 0.09 })).backdrop).toBeGreaterThan(0);
    // A bright flame wall: the dark contour alone clears 3.8:1.
    expect(lookParams(fox, mood({ n: 1, bgL: 0.5 })).backdrop).toBe(0);
  });

  it('ramps the backlit edge only behind bright backgrounds', () => {
    expect(lookParams(fox, mood({ n: 1, bgL: 0.05 })).backlit).toBe(0);
    expect(lookParams(fox, mood({ n: 1, bgL: 0.3 })).backlit).toBeCloseTo(ACTOR_ART.LOOK.backlit.max);
  });

  it('turns the cool rim to the soak colour when soaked', () => {
    const p = lookParams(fox, mood({ soak: 1 }));
    const want = hexLin(ACTOR_ART.LOOK.soak.cool);
    expect(p.coolCol[2]).toBeCloseTo(want[2]);
    expect(p.warmI).toBeCloseTo(ACTOR_ART.LOOK.warm.i[0] * ACTOR_ART.LOOK.soak.warmK);
  });
});

describe('look helpers', () => {
  it('senses the median linear luminance of the strips around an actor', () => {
    const px = (v: number): number[] => [v, v, v, 255];
    const data = new Uint8Array([...px(0), ...px(255), ...px(188), ...px(188), ...px(188)]);
    expect(bgFromStrips(data, [[0, 8], [8, 12]])).toBeCloseTo(0.5, 2);
    expect(bgFromStrips(data, [])).toBeNull();
  });

  it('tints the contour by the coat and caps it at L 0.030, never white', () => {
    const white = contourColor(hexLin(0xffffff));
    expect(luminance(white)).toBeLessThanOrEqual(0.0301);
    const c = contourColor(hexLin(0xe07a3a));
    expect(c[0]).toBeGreaterThan(c[2]);
  });

  it('holds the backdrop state between the on and off thresholds', () => {
    expect(backdropWanted(3.0, false)).toBe(true);
    expect(backdropWanted(3.7, true)).toBe(true);
    expect(backdropWanted(3.7, false)).toBe(false);
    expect(backdropWanted(4.0, true)).toBe(false);
  });

  it('fades without popping and reaches the target', () => {
    const one = fade(0, 1, 1 / 60, 0.25, 0.6);
    expect(one).toBeGreaterThan(0);
    expect(one).toBeLessThan(0.2);
    let v = 0;
    for (let i = 0; i < 60; i++) v = fade(v, 1, 1 / 60, 0.25, 0.6);
    expect(v).toBeGreaterThan(0.99);
  });

  it('shrinks and fades the contact shadow with height', () => {
    expect(airborneShadow(0)).toEqual({ scale: 1, alpha: 1 });
    const up = airborneShadow(1);
    expect(up.scale).toBeCloseTo(0.4);
    expect(up.alpha).toBeCloseTo(0.25);
  });
});

/** A w×h image with a filled disc of `label` at (cx, cy) radius r. */
function disc(w: number, h: number, cx: number, cy: number, r: number, label = 1): Uint8Array {
  const m = new Uint8Array(w * h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if ((x - cx) ** 2 + (y - cy) ** 2 <= r * r) m[y * w + x] = label;
  return m;
}

describe('perimeter metric (spec §2.5)', () => {
  const W = 64;
  const H = 64;

  it('traces a closed boundary around a disc', () => {
    const edge = traceBoundary(disc(W, H, 32, 32, 12), W, H, 1);
    expect(edge.length).toBeGreaterThan(50);
    for (const [x, y] of edge) expect(Math.hypot(x - 32, y - 32)).toBeGreaterThan(10);
  });

  it('passes a dark actor on a bright background', () => {
    const m = disc(W, H, 32, 32, 14);
    const lum = new Float32Array(W * H).map((_, i) => (m[i] ? 0.02 : 0.6));
    const r = perimeter(m, lum, W, H, 1);
    expect(r.samples).toHaveLength(64);
    expect(r.median).toBeGreaterThan(3.5);
    expect(r.pass).toBe(true);
  });

  it('fails an actor whose edge matches the background (a sticker-free mid-tone)', () => {
    const m = disc(W, H, 32, 32, 14);
    const lum = new Float32Array(W * H).fill(0.2);
    expect(perimeter(m, lum, W, H, 1).pass).toBe(false);
  });

  it('fails when one side vanishes into the background even if the median is high', () => {
    const m = disc(W, H, 32, 32, 14);
    // Background bright on the left, matching the body on the right.
    const lum = new Float32Array(W * H).map((_, i) => (m[i] ? 0.02 : i % W < 32 ? 0.8 : 0.02));
    const r = perimeter(m, lum, W, H, 1);
    expect(r.minRun).toBeGreaterThan(6);
    expect(r.pass).toBe(false);
  });

  it('reads the inner band from the side furthest from the background (dark line on a bright bg)', () => {
    // Bright body with a 2 px dark contour on a bright background: the P10 of the inner band sees the line.
    const m = disc(W, H, 32, 32, 14);
    const lum = new Float32Array(W * H).map((_, i) => {
      const x = i % W;
      const y = Math.floor(i / W);
      const d = Math.hypot(x - 32, y - 32);
      return m[i] ? (d > 12 ? 0.02 : 0.5) : 0.5;
    });
    expect(perimeter(m, lum, W, H, 1).pass).toBe(true);
  });

  it('ignores outer pixels that belong to another actor', () => {
    const m = disc(W, H, 24, 32, 10);
    const other = disc(W, H, 46, 32, 10, 2);
    for (let i = 0; i < m.length; i++) if (other[i]) m[i] = 2;
    const lum = new Float32Array(W * H).map((_, i) => (m[i] ? 0.02 : 0.6));
    const r = perimeter(m, lum, W, H, 1);
    for (const s of r.samples) if (Number.isFinite(s.outer)) expect(s.outer).toBeCloseTo(0.6);
  });

  it('counts the longest run circularly', () => {
    expect(longestRun([true, false, false, true, true])).toBe(3);
    expect(verdict([]).pass).toBe(false);
  });
});

describe('revised perimeter metric (art review 2 §2)', () => {
  const W = 64;
  const H = 64;
  type Rgb3 = [number, number, number];
  const ORANGE: Rgb3 = [0.75, 0.15, 0.01];
  const EMBER: Rgb3 = [0.08, 0.06, 0.05];
  const RED: Rgb3 = [0.5, 0.05, 0.05];
  const GREEN: Rgb3 = [0.05, 0.18, 0.05];
  const lumOf = (c: Rgb3): number => 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
  function scene(body: Rgb3, ground: Rgb3): { m: Uint8Array; lum: Float32Array; rgb: Float32Array } {
    const m = disc(W, H, 32, 32, 14);
    const rgb = new Float32Array(W * H * 3);
    const lum = new Float32Array(W * H);
    for (let i = 0; i < W * H; i++) {
      const c = m[i] ? body : ground;
      rgb.set(c, i * 3);
      lum[i] = lumOf(c);
    }
    return { m, lum, rgb };
  }

  it('passes saturated orange on ember ground by colour although luminance stays under 3:1', () => {
    const { m, lum, rgb } = scene(ORANGE, EMBER);
    const lumOnly = perimeter(m, lum, W, H, 1);
    const r = perimeter(m, lum, W, H, 1, 1, 64, rgb);
    expect(r.median).toBeLessThan(3);
    expect(lumOnly.pass).toBe(false);
    expect(r.pass).toBe(true);
  });

  it('fails a hue-only red/green edge that vanishes under deuteranopia', () => {
    expect(safeDeltaE(RED, GREEN)).toBeLessThan(0.1);
    const { m, lum, rgb } = scene(RED, GREEN);
    expect(perimeter(m, lum, W, H, 1, 1, 64, rgb).pass).toBe(false);
  });

  it('fails a cell whose samples all pass on colour when the median luminance is under 2.5:1', () => {
    expect(verdict(Array<number>(64).fill(2.4), Array<number>(64).fill(0.3))).toMatchObject({ p3: 1, pass: false });
    expect(verdict(Array<number>(64).fill(2.6), Array<number>(64).fill(0.3)).pass).toBe(true);
  });

  it('counts a weak run only where luminance is under 2:1 and ΔE under 0.10', () => {
    const ratios = [...Array<number>(8).fill(1.5), ...Array<number>(56).fill(4)];
    expect(verdict(ratios, Array<number>(64).fill(0.12)).minRun).toBe(0);
    const weak = verdict(ratios, Array<number>(64).fill(0.05));
    expect(weak.minRun).toBe(8);
    expect(weak.pass).toBe(false);
  });
});

describe('ContrastSensor recovery', () => {
  /** Just enough WebGL2 for the sensor: fences signal on demand, readback fills mid-grey. */
  function fakeGl() {
    const st = { lost: false, signal: true, buffers: 0 };
    const gl = {
      SYNC_STATUS: 1,
      SIGNALED: 2,
      PIXEL_PACK_BUFFER: 3,
      READ_FRAMEBUFFER: 4,
      SYNC_GPU_COMMANDS_COMPLETE: 5,
      STREAM_READ: 6,
      RGBA: 7,
      UNSIGNED_BYTE: 8,
      isContextLost: () => st.lost,
      getSyncParameter: () => (st.signal ? 2 : 0),
      deleteSync: () => {},
      createBuffer: () => ({ id: ++st.buffers }),
      deleteBuffer: () => {},
      bindBuffer: () => {},
      bufferData: () => {},
      bindFramebuffer: () => {},
      readPixels: () => {},
      fenceSync: () => ({}),
      flush: () => {},
      getBufferSubData: (_t: number, _o: number, d: Uint8Array) => void d.fill(128),
    };
    return { st, gl: gl as unknown as WebGL2RenderingContext };
  }
  const boxes = (): SenseBox[] => [{ key: 'fox', cx: 100, top: 50, feet: 100, wk: 0.6 }];
  const run = (s: ContrastSensor, frames: number): void => {
    for (let i = 0; i < frames; i++) s.tick(boxes, 400, 300, 1);
  };
  const every = ACTOR_ART.LOOK.sensor.every;

  it('abandons a fence that never signals and clears the stale reading', () => {
    const { st, gl } = fakeGl();
    const s = new ContrastSensor(gl);
    run(s, every + 1);
    expect(s.bgL.get('fox')).toBeGreaterThan(0);
    st.signal = false;
    run(s, every);
    run(s, ACTOR_ART.LOOK.sensor.timeout - 1);
    expect(s.bgL.get('fox')).toBeGreaterThan(0);
    run(s, 1);
    expect(s.bgL.size).toBe(0);
    st.signal = true;
    run(s, every + 1);
    expect(s.bgL.get('fox')).toBeGreaterThan(0);
  });

  it('drops its reading and GPU objects on context loss and reads again after restore', () => {
    const { st, gl } = fakeGl();
    const s = new ContrastSensor(gl);
    run(s, every + 1);
    expect(st.buffers).toBe(1);
    st.lost = true;
    run(s, 3);
    expect(s.bgL.size).toBe(0);
    st.lost = false;
    run(s, every + 1);
    expect(st.buffers).toBe(2);
    expect(s.bgL.get('fox')).toBeGreaterThan(0);
  });
});
