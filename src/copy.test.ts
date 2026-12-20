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
    expect(t('runOver.protected')).toBe('Saved by your backburn');
  });

  it('formats the held fire distance in both the visible and screen-reader forms', () => {
    expect(t('hud.fireGapHeld', { n: 18 })).toBe('Fire stopped 18 m behind');
    expect(t('hud.fireGapHeld.sr', { n: 18 })).toBe('Fire stopped 18 metres behind');
  });
});
