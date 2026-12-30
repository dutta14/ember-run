import { COPY, t } from './copy';

describe('M3 copy', () => {
  it('has a non-empty string for every backburn, D6 and D7 key the game shows', () => {
    const keys = [
      'title.howTo.4',
      'world.firebreak',
      'toast.fireStopped',
      'toast.fireStoppedSaved',
      'toast.fireStopped.sr',
      'toast.fireStoppedSaved.sr',
      'toast.sparksJumped',
      'toast.sparksJumped.sr',
      'hint.fireEndless',
      'runOver.protected',
      'hud.fireGapHeld',
      'hud.fireGapHeld.sr',
    ] as const;
    for (const k of keys) expect(typeof COPY[k] === 'string' && COPY[k].length > 0, k).toBe(true);
  });

  it('tells the player the fire never stops and credits the backburn on the run-over screen', () => {
    expect(t('title.howTo.4')).toMatch(/fire never stops/i);
    expect(t('hint.fireEndless')).toMatch(/won't stop/i);
    expect(t('runOver.protected')).toBe('Backburns held');
  });

  it('formats the held fire distance in both the visible and screen-reader forms', () => {
    expect(t('hud.fireGapHeld', { n: 18 })).toBe('Fire stopped 18 m behind');
    expect(t('hud.fireGapHeld.sr', { n: 18 })).toBe('Fire stopped 18 metres behind');
  });
});

describe('M9.975 copy', () => {
  it('has no key or text for the retired 2D view', () => {
    const gone = [
      'settings.view',
      'settings.view.3d',
      'settings.view.3d.desc',
      'settings.view.2d',
      'settings.view.2d.desc',
      'settings.view.next',
      'settings.view.next.sr',
      'settings.view.3dUnavailable',
      'settings.graphics.only3d',
      'notice.fallback2d',
      'notice.fallback2d.sr',
      'notice.fallbackSlow',
      'notice.fallbackSlow.sr',
      'view.lostFinal.cta',
    ];
    for (const k of gone) expect(k in COPY, k).toBe(false);
    expect(Object.entries(COPY).filter(([, v]) => [v].flat().some((x) => /\b2D\b/.test(x))).map(([k]) => k)).toEqual([]);
  });

  it('has the failure-handling and notice strings', () => {
    expect(t('error.webgl.body')).toBe('Ember Run needs WebGL 2. Update your browser, or turn on hardware acceleration in its settings, then press Try again.');
    expect(t('error.webgl.retrying')).toBe('Trying…');
    expect(t('error.webgl.retryFailed')).toBe('Still not working. Try a fix above first.');
    expect(t('view.lostFinal.heading')).toBe("The view didn't come back");
    expect(t('view.lostFinal.redraw')).toBe('Redraw');
    expect(t('notice.lowest')).toBe('Graphics are on Low, the lightest level');
  });
});

describe('M9.98 copy', () => {
  it('has no rock full, no-water or "on the rocks" text, and every rock string says "in", not "on"', () => {
    for (const k of ['toast.rockFull', 'toast.rockFull.sr', 'hint.rockNoWater']) expect(COPY, k).not.toHaveProperty(k);
    const rock = Object.entries(COPY).filter(([k]) => /rock/i.test(k));
    expect(rock.length).toBeGreaterThan(10);
    for (const [k, v] of rock) {
      for (const s of [v].flat()) {
        expect(s, k).not.toMatch(/on the rocks|rock clearing|hold 4|nothing burns/i);
      }
    }
  });
});
