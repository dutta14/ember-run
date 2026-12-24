import { afterEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@solidjs/testing-library';
import { t } from '../copy';
import type { RunStats } from '../sim/types';
import { RunOver, runOverCopy } from './RunOver';
import { createAppStore } from './store';

const stats = (patch: Partial<RunStats> = {}): RunStats => ({
  score: 812,
  distance: 640,
  saved: 0,
  ranOff: 1,
  refugesProtected: 0,
  stillSheltering: 0,
  objectivesCompleted: [],
  ...patch,
});

function renderRunOver(s: RunStats, newBest = false, held: string[] = []) {
  const [state] = createAppStore({ screen: 'runOver', reducedMotion: true, runOver: { stats: s, newBest } });
  const actions = { runAgain: vi.fn(), quitToTitle: vi.fn(), heldKeys: () => new Set(held) };
  render(() => <RunOver state={state} actions={actions} />);
  return actions;
}

afterEach(() => {
  vi.useRealTimers();
});

describe('runOverCopy', () => {
  it('celebrates a new best above everything else', () => {
    expect(runOverCopy(stats({ saved: 5 }), true).heading).toBe(t('runOver.heading.newBest'));
  });

  it('names the count when three or more rabbits were saved', () => {
    expect(runOverCopy(stats({ saved: 4 }), false).heading).toBe(t('runOver.heading.savedMany', { n: 4 }));
  });

  it('uses the gentle heat heading when no rabbits were saved', () => {
    const c = runOverCopy(stats(), false);
    expect(c.heading).toBe(t('runOver.heading.heat'));
    expect(c.sub).toBe(t('runOver.sub.savedNone'));
  });
});

describe('RunOver', () => {
  it('shows the score, distance and rabbit outcomes', () => {
    renderRunOver(stats({ saved: 2 }));
    expect(screen.getByRole('dialog', { name: t('runOver.heading.savedSome') })).toBeInTheDocument();
    expect(screen.getAllByText('812').length).toBeGreaterThan(0);
    expect(screen.getAllByText('640 m').length).toBeGreaterThan(0);
  });

  it('ignores Run again clicks during the 600 ms lockout, then accepts them', () => {
    vi.useFakeTimers();
    const actions = renderRunOver(stats());
    const again = screen.getByRole('button', { name: t('runOver.again') });
    expect(again).toHaveAttribute('aria-disabled', 'true');
    fireEvent.click(again);
    expect(actions.runAgain).not.toHaveBeenCalled();
    vi.advanceTimersByTime(600);
    expect(again).toHaveAttribute('aria-disabled', 'false');
    fireEvent.click(again);
    expect(actions.runAgain).toHaveBeenCalledTimes(1);
  });

  it('moves focus to Run again when it opens', async () => {
    renderRunOver(stats());
    await Promise.resolve();
    expect(screen.getByRole('button', { name: t('runOver.again') })).toHaveFocus();
  });

  it('swallows a key that was still held from the run, even after the lockout', () => {
    vi.useFakeTimers();
    renderRunOver(stats(), false, ['Space']);
    vi.advanceTimersByTime(1000);
    const e = new KeyboardEvent('keydown', { code: 'Space', key: ' ', bubbles: true, cancelable: true });
    window.dispatchEvent(e);
    expect(e.defaultPrevented).toBe(true);
  });

  it('accepts a fresh key press once the held key was released and the lockout ended', () => {
    vi.useFakeTimers();
    renderRunOver(stats(), false, ['Space']);
    window.dispatchEvent(new KeyboardEvent('keyup', { code: 'Space', key: ' ' }));
    vi.advanceTimersByTime(1000);
    const e = new KeyboardEvent('keydown', { code: 'Space', key: ' ', bubbles: true, cancelable: true });
    window.dispatchEvent(e);
    expect(e.defaultPrevented).toBe(false);
  });

  it('returns to the title from the Title button after the lockout', () => {
    vi.useFakeTimers();
    const actions = renderRunOver(stats());
    vi.advanceTimersByTime(600);
    fireEvent.click(screen.getByRole('button', { name: t('runOver.title') }));
    expect(actions.quitToTitle).toHaveBeenCalledTimes(1);
  });

  it('notes rabbits still sheltering when the run ended before the fire passed them', () => {
    renderRunOver(stats({ stillSheltering: 2 }));
    expect(screen.getByText(t('runOver.sub.sheltering'))).toBeInTheDocument();
    expect(screen.getByText(t('runOver.sheltering'))).toBeInTheDocument();
  });

  it('pairs the short "Backburns held" label with the protected refuge count (M96-12)', () => {
    renderRunOver(stats({ refugesProtected: 3 }));
    const dt = screen.getByText(t('runOver.protected'));
    expect(dt.tagName).toBe('DT');
    expect(t('runOver.protected')).toBe('Backburns held');
    expect(dt.nextElementSibling?.tagName).toBe('DD');
    expect(dt.nextElementSibling).toHaveTextContent('3');
  });

  it('keeps every stat as one label then one value in reading order, including Still sheltering (M96-12)', () => {
    renderRunOver(stats({ stillSheltering: 1 }));
    const groups = Array.from(document.querySelectorAll('.runover-stats > .runover-stat'));
    expect(groups.map((g) => Array.from(g.children).map((c) => c.tagName))).toEqual(groups.map(() => ['DT', 'DD']));
    expect(groups.map((g) => g.querySelector('dt')?.textContent)).toEqual([
      t('runOver.score'),
      t('runOver.distance'),
      t('runOver.saved'),
      t('runOver.lost'),
      t('runOver.protected'),
      t('runOver.sheltering'),
    ]);
  });

  it('marks objectives completed during this run as new', () => {
    renderRunOver(stats({ objectivesCompleted: ['reach800'] }));
    expect(screen.getByText(t('obj.state.new'))).toBeInTheDocument();
  });

  it('shows the new best badge for a new best', () => {
    renderRunOver(stats(), true);
    expect(screen.getByText(t('runOver.newBest'))).toBeInTheDocument();
  });
});
