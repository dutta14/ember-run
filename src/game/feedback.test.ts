import { describe, expect, it } from 'vitest';
import { COPY, fmt, t } from '../copy';
import type { ToastItem } from '../ui/store';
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
    fb.handle({ type: 'followerJoined', id: 1 }, 0);
    fb.handle({ type: 'followerJoined', id: 2 }, 500);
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
    fb.handle({ type: 'followerJoined', id: 1 }, 0);
    fb.handle({ type: 'followerJoined', id: 2 }, 100);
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
