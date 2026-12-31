import { describe, expect, it } from 'vitest';
import { COPY, fmt, t } from '../copy';
import type { ToastItem } from '../ui/store';
import { UI } from '../config/ui/hud';
import { stackItems } from '../ui/toastRows';
import { Feedback } from './feedback';

function setup() {
  const sink = { list: [] as ToastItem[], said: [] as string[] };
  const fb = new Feedback(
    {
      toasts: (l) => {
        sink.list = l;
      },
      announce: (s) => {
        sink.said.push(s);
      },
    },
    () => 0,
  );
  return { fb, sink };
}

describe('Feedback', () => {
  it('merges rapid follower joins into one counted toast', () => {
    const { fb, sink } = setup();
    fb.handle({ type: 'followerJoined', id: 1, species: 'rabbit' }, 0);
    fb.handle({ type: 'followerJoined', id: 2, species: 'rabbit' }, 500);
    expect(sink.list).toHaveLength(1);
    expect(sink.list[0]?.text).toBe(fmt(COPY['toast.followersJoined'], { n: 2 }));
  });

  it('shows at most two toasts at once, dropping the oldest', () => {
    const { fb, sink } = setup();
    fb.handle({ type: 'soaked' }, 0);
    fb.handle({ type: 'noEmber' }, 10);
    fb.handle({ type: 'nothingToBurn' }, 20);
    expect(sink.list.map((x) => x.type)).toEqual(['noEmber', 'nothingToBurn']);
  });

  it('expires toasts after their lifetime', () => {
    const { fb, sink } = setup();
    fb.handle({ type: 'soaked' }, 0);
    fb.update(10_000);
    expect(sink.list).toHaveLength(0);
  });

  it('announces the highest-priority message first and spaces announcements apart', () => {
    const { fb, sink } = setup();
    fb.handle({ type: 'emberPicked', source: 'fire' }, 0);
    fb.handle({ type: 'heatWarning' }, 0);
    fb.update(0);
    expect(sink.said).toEqual([COPY['toast.tooHot'][0]]);
    fb.update(500);
    expect(sink.said).toHaveLength(1);
    fb.update(2000);
    expect(sink.said[1]).toBe(t('toast.emberPicked.sr'));
  });

  it('announces low stamina only once per run', () => {
    const { fb, sink } = setup();
    fb.handle({ type: 'lowStamina' }, 0);
    fb.update(0);
    fb.handle({ type: 'lowStamina' }, 0);
    fb.update(5000);
    expect(sink.said).toEqual([t('toast.lowStamina')]);
  });

  it('announces several quick follower joins as one counted message', () => {
    const { fb, sink } = setup();
    fb.handle({ type: 'followerJoined', id: 1, species: 'rabbit' }, 0);
    fb.handle({ type: 'followerJoined', id: 2, species: 'rabbit' }, 100);
    fb.update(200);
    expect(sink.said).toEqual([fmt(COPY['toast.followersJoined'], { n: 2 })]);
  });

  it('announces the run result ahead of pending hints and drops the hints', () => {
    const { fb, sink } = setup();
    fb.hint('Press E to pick up the ember');
    fb.announceRunOver({ score: 1200, distance: 300, saved: 2, ranOff: 0, refugesProtected: 0, stillSheltering: 0, objectivesCompleted: [] }, false);
    fb.update(0);
    fb.update(5000);
    expect(sink.said).toHaveLength(1);
    expect(sink.said[0]).toContain('300');
  });
});

describe('Feedback (M3)', () => {
  it('holds the saved message back until the animals start their climb out (escape start)', () => {
    const { fb, sink } = setup();
    fb.handle({ type: 'refugeBanked', kind: 'stream', refugeId: 0, n: 2, protected: false, points: 10 }, 0);
    expect(sink.list).toHaveLength(0);
    fb.handle({ type: 'rabbitsEscaping', kind: 'stream', refugeId: 0, n: 2, protected: false }, 800);
    expect(sink.list[0]?.text).toBe(fmt(COPY['toast.banked'][0], { n: 2 }));
  });

  it('says the backburn held when the escaping rabbits were protected', () => {
    const { fb, sink } = setup();
    fb.handle({ type: 'rabbitsEscaping', kind: 'stream', refugeId: 0, n: 3, protected: true }, 0);
    fb.update(10_000);
    expect(sink.said).toEqual([fmt(COPY['toast.bankedProtected'], { n: 3 })]);
  });

  it('shows the short rock failure toast but announces the fuller timing lesson (M9.98 toast.failedRock.sr)', () => {
    const { fb, sink } = setup();
    fb.handle({ type: 'refugeFailed', kind: 'rock', refugeId: 2, n: 3 }, 0);
    fb.update(1);
    expect(sink.list[0]?.text).toBe(t('toast.failedRock'));
    expect(sink.said).toEqual([t('toast.failedRock.sr')]);
  });

  it('never shows a full toast at a rock, whatever the line', () => {
    const { fb, sink } = setup();
    fb.handle({ type: 'refugeFull', kind: 'rock', refugeId: 2, n: 9, left: 3 }, 0);
    fb.update(10_000);
    expect(sink.list).toHaveLength(0);
    expect(sink.said).toHaveLength(0);
  });

  it('shows and announces the rock close call in its own words', () => {
    const { fb, sink } = setup();
    fb.handle({ type: 'refugeCloseCall', kind: 'rock', refugeId: 2, points: 50 }, 0);
    fb.update(1);
    expect(COPY['toast.closeCallRock']).toContain(sink.list[0]?.text);
    expect(sink.said).toEqual([t('toast.closeCallRock.sr')]);
  });

  it('shows and announces that rabbits were saved when the fire stops at a firebreak behind a saved refuge', () => {
    const { fb, sink } = setup();
    fb.fireStopped(true, 0);
    fb.update(1);
    expect(sink.list[0]?.text).toBe(t('toast.fireStoppedSaved'));
    expect(sink.said).toEqual([t('toast.fireStoppedSaved.sr')]);
  });

  it('shows and announces the sparks-jumped callout', () => {
    const { fb, sink } = setup();
    fb.sparksJumped(0);
    fb.update(1);
    expect(sink.list[0]?.text).toBe(t('toast.sparksJumped'));
    expect(sink.said).toEqual([t('toast.sparksJumped.sr')]);
  });

  it('replaces an earlier sound toast instead of stacking on fast M presses', () => {
    const { fb, sink } = setup();
    fb.sound('off', 0);
    fb.sound('on', 100);
    fb.update(101);
    expect(sink.list.map((x) => x.text)).toEqual([t('toast.soundOn')]);
    expect(sink.said).toEqual([t('toast.soundOn.sr')]);
  });
});

describe('Feedback: species (M4)', () => {
  it('toasts a deer join with deer copy and does not merge it into the rabbit count', () => {
    const { fb, sink } = setup();
    fb.handle({ type: 'followerJoined', id: 1, species: 'rabbit' }, 0);
    fb.handle({ type: 'followerJoined', id: 2, species: 'deer' }, 300);
    expect(sink.list.map((x) => [x.type, x.icon])).toEqual([
      ['followerJoined', 'rabbit'],
      ['deerJoined', 'deer'],
    ]);
    expect(COPY['toast.deerJoined']).toContain(sink.list[1]?.text);
  });

  it('confirms an owlet pickup with a toast and the slower-run sr text', () => {
    const { fb, sink } = setup();
    fb.handle({ type: 'followerCarried', id: 4, species: 'owlet' }, 0);
    fb.update(0);
    expect(COPY['toast.owletCarried']).toContain(sink.list[0]?.text);
    expect(sink.said).toEqual([t('toast.owletCarried.sr')]);
  });

  it('says "Two deer is the most" for a third deer, but only the line-full toast for a seventh animal', () => {
    const { fb, sink } = setup();
    fb.handle({ type: 'lineFull', id: 3, species: 'deer', cap: 'species' }, 0);
    expect(sink.list[0]?.text).toBe(t('toast.deerFull'));
    fb.handle({ type: 'lineFull', id: 9, species: 'deer', cap: 'line' }, 5000);
    expect(sink.list[1]?.text).toBe(t('toast.lineFull'));
  });

  it('shows no toast for a third owlet, only the polite "back is full" line', () => {
    const { fb, sink } = setup();
    fb.handle({ type: 'lineFull', id: 5, species: 'owlet', cap: 'species' }, 0);
    fb.update(0);
    expect(sink.list).toHaveLength(0);
    expect(sink.said).toEqual([t('toast.carryFull.sr')]);
  });

  it('announces an owlet call only when it is within 40 m behind the fox', () => {
    const { fb, sink } = setup();
    fb.handle({ type: 'owletCalling', id: 1, x: 100, behind: 60, species: 'owlet' }, 0);
    fb.update(0);
    expect(sink.said).toEqual([]);
    fb.handle({ type: 'owletCalling', id: 2, x: 170, behind: 12, species: 'owlet' }, 10);
    fb.update(10);
    expect(sink.said).toEqual([t('announce.owletCalling')]);
  });

  it('reassures, never grieves, when a parent fetches an owlet', () => {
    const { fb, sink } = setup();
    fb.handle({ type: 'owletRescuedByParent', id: 1, x: 100, species: 'owlet' }, 0);
    fb.update(0);
    expect(COPY['toast.owletSwoop']).toContain(sink.list[0]?.text);
    expect(sink.list[0]?.kind).toBe('info');
    expect(sink.said).toEqual([t('toast.owletSwoop.sr')]);
  });

  it('uses deer copy when a deer runs off', () => {
    const { fb, sink } = setup();
    fb.handle({ type: 'followerScattered', id: 1, species: 'deer' }, 0);
    expect(COPY['toast.deerScattered']).toContain(sink.list[0]?.text);
  });
});

describe('Feedback: one Soaked toast (M4.96, M96-14)', () => {
  it('refreshes a young Soaked toast in place instead of adding a row', () => {
    const { fb, sink } = setup();
    fb.handle({ type: 'soaked' }, 0);
    const first = sink.list[0];
    fb.handle({ type: 'soaked' }, 1000);
    expect(sink.list).toHaveLength(1);
    expect(sink.list[0]).toEqual(first);
    expect(first?.text).toBe(COPY['toast.soaked']);
    fb.update(2400 + 500);
    expect(sink.list).toHaveLength(1);
  });

  it('keeps one Soaked row when a re-soak comes after the merge window with another toast in between', () => {
    const { fb, sink } = setup();
    fb.handle({ type: 'soaked' }, 0);
    fb.handle({ type: 'noEmber' }, 1000);
    fb.handle({ type: 'soaked' }, 2000);
    // The re-soaked row moves to the front (newest), so a tutorial hint can never hide it.
    expect(sink.list.map((x) => x.type)).toEqual(['noEmber', 'soaked']);
    fb.update(3500);
    expect(sink.list.map((x) => x.type)).toEqual(['soaked']);
    fb.update(4401);
    expect(sink.list).toHaveLength(0);
  });

  it('shows a fresh Soaked toast once the earlier one has expired', () => {
    const { fb, sink } = setup();
    fb.handle({ type: 'soaked' }, 0);
    const first = sink.list[0];
    fb.update(2500);
    fb.handle({ type: 'soaked' }, 2600);
    expect(sink.list).toHaveLength(1);
    expect(sink.list[0]?.id).not.toBe(first?.id);
  });

  it('revives the fading Soaked row (same id) when a re-soak comes during its exit fade', () => {
    const { fb, sink } = setup();
    fb.handle({ type: 'soaked' }, 0);
    const first = sink.list[0];
    fb.update(2450);
    fb.handle({ type: 'soaked' }, 2500);
    expect(sink.list).toHaveLength(1);
    expect(sink.list[0]?.id).toBe(first?.id);
  });

  it('revives the pushed-out Soaked row (same id) when a re-soak follows two newer toasts', () => {
    const { fb, sink } = setup();
    fb.handle({ type: 'soaked' }, 0);
    const first = sink.list[0];
    fb.handle({ type: 'noEmber' }, 100);
    fb.handle({ type: 'nothingToBurn' }, 200);
    expect(sink.list.some((x) => x.type === 'soaked')).toBe(false);
    fb.handle({ type: 'soaked' }, 250);
    const soaked = sink.list.filter((x) => x.type === 'soaked');
    expect(soaked).toHaveLength(1);
    expect(soaked[0]?.id).toBe(first?.id);
  });
});

describe('Feedback: Soaked refresh under a tutorial hint (M4.96 QA)', () => {
  // QA-1 (Minor): with a hint up the HUD stack has room for one toast (stackItems), so a Soaked row that is still
  // in the toast list but sits behind a newer toast is hidden. A re-soak then only refreshes that hidden row, so the
  // player gets no Soaked feedback at all; before M4.96 the re-soak pushed a new, visible row.
  it('shows a Soaked row after a re-soak while a tutorial hint hides the older Soaked toast', () => {
    const { fb, sink } = setup();
    const hint = { id: 'tut', text: 'hint' };
    fb.handle({ type: 'soaked' }, 0);
    fb.handle({ type: 'noEmber' }, 100);
    expect(stackItems(hint, sink.list, UI.MAX_TOASTS).some((r) => r.role === 'toast' && r.type === 'soaked')).toBe(false);
    fb.handle({ type: 'soaked' }, 500);
    expect(stackItems(hint, sink.list, UI.MAX_TOASTS).some((r) => r.role === 'toast' && r.type === 'soaked')).toBe(true);
  });

  it('still merges other toast types and keeps the two-row cap around a refreshed Soaked row', () => {
    const { fb, sink } = setup();
    fb.handle({ type: 'soaked' }, 0);
    fb.handle({ type: 'followerJoined', id: 1, species: 'rabbit' }, 100);
    fb.handle({ type: 'followerJoined', id: 2, species: 'rabbit' }, 200);
    fb.handle({ type: 'soaked' }, 300);
    expect(sink.list.map((x) => x.type)).toEqual(['followerJoined', 'soaked']);
    expect(sink.list[0]?.text).toBe(fmt(COPY['toast.followersJoined'], { n: 2 }));
  });
});
