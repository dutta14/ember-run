import { Color, PerspectiveCamera, Vector2, Vector3, Vector4 } from 'three';
import { describe, expect, it } from 'vitest';
import { PINE_PRESENTATION } from '../../biomes/pine/presentation';
import { SKY_ART } from '../../config/look/sky';
import { SkyAnchor, aerialAt, calmAerial, hazeW, horizonFrac, skyAt, sunInBand, type SunPlace } from './skyAnchor';

const A = SKY_ART.SKY_ANCHOR;
const place = (): SunPlace => ({ x: 0, y: 0, r: 0, k: 0 });

describe('horizonFrac', () => {
  it('maps a crest at clip y 0.8 to 10% from the top plus the glow band', () => {
    expect(horizonFrac(0.8, true)).toBeCloseTo(0.1 + A.glowBelow, 6);
  });

  it('clamps a crest above the frame to the minimum band', () => {
    expect(horizonFrac(0.99, true)).toBe(A.bandMin);
  });

  it('clamps a crest low in the frame to the maximum band', () => {
    expect(horizonFrac(-0.9, true)).toBe(A.bandMax);
  });

  it('stays inside the configured band (0…1) for any crest position, on or off the frame', () => {
    expect(A.bandMin).toBeGreaterThan(0);
    expect(A.bandMax).toBeLessThan(1);
    for (let y = -4; y <= 4; y += 0.01)
      for (const vis of [true, false]) {
        const t = horizonFrac(y, vis);
        expect(t).toBeGreaterThanOrEqual(A.bandMin);
        expect(t).toBeLessThanOrEqual(A.bandMax);
      }
  });

  it('uses the fallback when the crest is behind the camera or off the frame', () => {
    expect(horizonFrac(0.5, false, 0.35)).toBe(0.35);
    expect(horizonFrac(3, true, 0.35)).toBe(0.35);
  });
});

describe('sunInBand', () => {
  const sizes: [number, number][] = [
    [844, 390],
    [1280, 720],
    [1920, 1080],
    [2560, 1080],
    [3840, 1080],
  ];

  it.each(sizes)('keeps the full disc inside a %i×%i frame and above the desktop horizon', (w, h) => {
    const s = sunInBand(0.12, w, h, 0.04, place());
    expect(s.y - s.r).toBeGreaterThan(0);
    expect(s.y + s.r).toBeLessThan(0.12);
    expect(s.x).toBeGreaterThan(0.5);
    expect(s.x + (s.r * h) / w).toBeLessThan(1);
    expect(s.k).toBe(1);
  });

  it('keeps the portrait disc below the top HUD row and under the band on a 390×844 phone', () => {
    const s = sunInBand(0.11, 390, 844, (0.028 * 390) / 844, place());
    expect(s.y - s.r).toBeGreaterThanOrEqual(A.sunTopPx / 844 - 1e-9);
    expect(s.k).toBe(1);
  });

  it('moves the sun left of the landscape position on portrait frames', () => {
    expect(sunInBand(0.2, 390, 844, 0.03, place()).x).toBe(A.sunX[1]);
    expect(sunInBand(0.2, 1280, 720, 0.03, place()).x).toBe(A.sunX[0]);
  });

  // Criterion 15: any band the anchor can produce, any frame from 390×844 portrait to 3840×1080 (radius as anchorSky).
  const frames: [number, number][] = [
    [390, 844],
    [360, 740],
    [430, 932],
    [768, 1024],
    [1024, 768],
    [1280, 720],
    [1920, 1080],
    [2560, 1080],
    [3840, 1080],
  ];
  const rOf = (w: number, h: number): number => (PINE_PRESENTATION.SKY.sunR[0] * Math.min(w, h)) / h;

  it.each(frames)('keeps the disc inside a %i×%i frame and above the crest whenever it shows, for every band height', (w, h) => {
    const rH = rOf(w, h);
    for (let hY = A.bandMin; hY <= A.bandMax + 1e-9; hY += 0.005) {
      const s = sunInBand(hY, w, h, rH, place());
      const rx = (s.r * h) / w;
      expect(s.y - s.r, `hY ${hY}`).toBeGreaterThan(0);
      expect(s.y).toBeLessThanOrEqual(A.sunYMax);
      expect(s.x - rx).toBeGreaterThan(0.5);
      expect(s.x + rx).toBeLessThan(1);
      expect(s.k).toBeGreaterThanOrEqual(0);
      expect(s.k).toBeLessThanOrEqual(1);
      // Visible at all → the crest covers no more than `sunCover` of the disc plus the fade band.
      if (s.k > 0) expect(s.y + s.r * (1 - 2 * A.sunCover), `hY ${hY}`).toBeLessThan(hY - A.glowBelow + A.sunFadeW);
    }
  });

  it.each(frames)('shows the full calm disc on a %i×%i frame once the band is a fifth of the frame or more', (w, h) => {
    for (let hY = 0.2; hY <= A.bandMax + 1e-9; hY += 0.01) expect(sunInBand(hY, w, h, rOf(w, h), place()).k, `hY ${hY}`).toBe(1);
  });

  it.each(frames.filter(([w, h]) => w < h))('keeps the %i×%i portrait disc top at least sunTopPx below the frame top, under the HUD row', (w, h) => {
    for (let hY = A.bandMin; hY <= A.bandMax + 1e-9; hY += 0.01) {
      const s = sunInBand(hY, w, h, rOf(w, h), place());
      expect((s.y - s.r) * h, `hY ${hY}`).toBeGreaterThanOrEqual(A.sunTopPx - 1e-6);
      // Between the meters plate (≤ 0.5 W) and the stats column (≥ 0.73 W), decision 17.
      expect(s.x - (s.r * h) / w).toBeGreaterThan(0.5);
      expect(s.x + (s.r * h) / w).toBeLessThan(0.73);
    }
  });

  it('caps the sun height on very tall bands', () => {
    expect(sunInBand(A.bandMax, 1280, 720, 0.04, place()).y).toBe(A.sunYMax);
  });

  it('fades the disc out once the crest covers most of it', () => {
    const s = sunInBand(A.bandMin, 1280, 720, 0.045, place());
    expect(s.k).toBe(0);
  });
});

describe('skyAt / aerialAt', () => {
  const top = new Color(0.1, 0.2, 0.6);
  const mid = new Color(0.4, 0.5, 0.7);
  const hor = new Color(0.9, 0.8, 0.6);

  it('returns the top colour at 0 and the horizon colour at 1 and below', () => {
    const near = (a: Color, b: Color): void => {
      expect(a.r).toBeCloseTo(b.r, 6);
      expect(a.g).toBeCloseTo(b.g, 6);
      expect(a.b).toBeCloseTo(b.b, 6);
    };
    near(skyAt(0, top, mid, hor, new Color()), top);
    near(skyAt(1, top, mid, hor, new Color()), hor);
    near(skyAt(1.7, top, mid, hor, new Color()), hor);
  });

  it('passes through the mid colour at 55% of the band', () => {
    const c = skyAt(0.55, top, mid, hor, new Color());
    expect(c.r).toBeCloseTo(mid.r, 6);
    expect(c.b).toBeCloseTo(mid.b, 6);
  });

  it('gives an aerial colour between the sky above the horizon and the horizon glow', () => {
    const a = aerialAt(1, top, mid, hor, new Color());
    const above = skyAt(A.aerialT, top, mid, hor, new Color());
    expect(a.r).toBeGreaterThan(above.r);
    expect(a.r).toBeLessThan(hor.r);
  });

  it('tracks the live sky: equals calmAerial on the calm stops and darkens with the fire sky', () => {
    const S = PINE_PRESENTATION.SKY;
    const stops = (i: 0 | 1) => [new Color(S.top[i]), new Color(S.mid[i]), new Color(S.horizon[i])] as const;
    const calm = aerialAt(1, ...stops(0), new Color());
    const ref = calmAerial(new Color());
    expect(calm.r).toBeCloseTo(ref.r, 6);
    expect(calm.g).toBeCloseTo(ref.g, 6);
    expect(calm.b).toBeCloseTo(ref.b, 6);
    const fire = aerialAt(1, ...stops(1), new Color());
    const lum = (c: Color): number => 0.2126 * c.r + 0.7152 * c.g + 0.0722 * c.b;
    expect(lum(fire)).toBeLessThan(lum(ref));
  });
});

describe('hazeW', () => {
  it('holds the calm haze while the fire is far', () => {
    expect(hazeW(0)).toBe(0);
    expect(hazeW(A.hazeN[0])).toBe(0);
  });

  it('matches the old fire path (factor n) from hazeN[1] up', () => {
    for (const n of [A.hazeN[1], 0.7, 1]) expect(hazeW(n)).toBeCloseTo(n, 9);
  });

  it('eases in between without overshooting n', () => {
    const n = (A.hazeN[0] + A.hazeN[1]) / 2;
    expect(hazeW(n)).toBeGreaterThan(0);
    expect(hazeW(n)).toBeLessThan(n);
  });
});

describe('calmAerial', () => {
  it('is a pale cool blue-grey (blue ≥ green > red, light)', () => {
    const c = calmAerial(new Color()).convertLinearToSRGB();
    expect(c.b).toBeGreaterThanOrEqual(c.g);
    expect(c.g).toBeGreaterThan(c.r);
    expect(c.r).toBeGreaterThan(0.6);
  });
});

describe('SkyAnchor', () => {
  const sky = () => ({
    top: new Color(),
    mid: new Color(),
    horizon: new Color(),
    sun: new Vector4(),
    view: new Vector2(),
    anchorU: { uHorizonY: { value: 0 }, uCloudOct: { value: 0 } },
  });
  const cam = new PerspectiveCamera(40, 16 / 9, 0.5, 2000);
  cam.position.set(0, 6, 22);
  cam.lookAt(0, 6, 0);
  cam.updateMatrixWorld();

  it('anchors the band to the projected crest and puts the sun above it', () => {
    const s = sky();
    new SkyAnchor().apply(s, cam, new Vector3(0, 60, -420), 0, 1280, 720, 0.04, 0.95, 5, false);
    const hY = s.anchorU.uHorizonY.value;
    expect(hY).toBeGreaterThan(A.bandMin);
    expect(hY).toBeLessThan(0.5);
    expect(s.sun.y + s.sun.z).toBeLessThan(hY);
    expect(s.sun.w).toBeCloseTo(0.95, 6);
    expect(s.anchorU.uCloudOct.value).toBe(5);
  });

  it('moves the band when the camera framing changes vertically (criterion 7)', () => {
    const crest = new Vector3(0, 60, -420);
    const at = (camY: number, lookY: number): number => {
      const c = new PerspectiveCamera(30, 16 / 9, 0.5, 2000);
      c.position.set(0, camY, 30);
      c.lookAt(0, lookY, 0);
      c.updateMatrixWorld();
      const s = sky();
      new SkyAnchor().apply(s, c, crest, 0, 1280, 720, 0.03, 0.95, 5, false);
      return s.anchorU.uHorizonY.value;
    };
    const base = at(6, 6);
    // Tilting up raises the frame, so the crest (and the band's foot) moves down the screen; tilting down, up.
    expect(at(6, 9)).toBeGreaterThan(base);
    expect(at(6, 3)).toBeLessThan(base);
    // Raising the camera at the same tilt brings it closer to the crest's height, so the crest drops down the frame.
    expect(at(14, 14)).toBeGreaterThan(base);
  });

  it('keeps the band inside 0…1 and the shown disc above the crest for every camera position along a run', () => {
    const c = new PerspectiveCamera(30, 16 / 9, 0.5, 2000);
    const s = sky();
    const anchorer = new SkyAnchor();
    for (let x = 0; x <= 2000; x += 25)
      for (const [camY, dist] of [
        [3, 18],
        [6, 30],
        [12, 60],
      ] as const) {
        c.position.set(x, camY, dist);
        c.lookAt(x, camY * 0.8, 0);
        c.updateMatrixWorld();
        anchorer.apply(s, c, new Vector3(0, 0.9 * camY + 70, -420), x, 1280, 720, 0.028, 0.95, 5, false);
        const hY = s.anchorU.uHorizonY.value;
        expect(hY).toBeGreaterThan(0);
        expect(hY).toBeLessThan(1);
        if (s.sun.w > 0) expect(s.sun.y + s.sun.z * (1 - 2 * A.sunCover)).toBeLessThan(hY - A.glowBelow + A.sunFadeW);
      }
  });

  it('hides the disc and uses the Low cloud path in the inset', () => {
    const s = sky();
    new SkyAnchor().apply(s, cam, new Vector3(0, 60, -420), 0, 320, 180, 0.04, 0.95, 5, true);
    expect(s.sun.w).toBe(0);
    expect(s.anchorU.uCloudOct.value).toBe(A.cloud.oct.low);
  });
});
