import { afterEach, describe, expect, it } from 'vitest';
import { fireEvent, screen, within } from '@solidjs/testing-library';
import { TuningPanel } from './TuningPanel';
import { TopBar } from './TopBar';
import { makeStudio, renderWith } from '../test/harness';
import type { Studio } from '../store';

let end: (() => void) | undefined;
afterEach(() => end?.());

function setup(ui: () => import('solid-js').JSX.Element): Studio {
  const h = makeStudio();
  end = h.dispose;
  h.s.pickAnimal('fox');
  renderWith(h.s, ui);
  return h.s;
}

describe('tuning panel search', () => {
  it('shows only matching values and highlights the match', () => {
    setup(() => <TuningPanel />);
    fireEvent.input(screen.getByRole('searchbox', { name: 'Search values' }), { target: { value: 'tail segment' } });
    const rows = document.querySelectorAll('[data-key]');
    expect(rows.length).toBeGreaterThan(0);
    for (const r of rows) expect(r.querySelector('.st-row__label')).toHaveTextContent(/tail segment/i);
    expect(document.querySelector('mark')).toHaveTextContent(/tail segment/i);
  });

  it('says nothing matches, offers to clear, and clearing brings every value back', () => {
    const s = setup(() => <TuningPanel />);
    const all = document.querySelectorAll('[data-key]').length;
    fireEvent.input(screen.getByRole('searchbox'), { target: { value: 'zzqx' } });
    expect(screen.getByText('No values match “zzqx”')).toBeInTheDocument();
    expect(document.querySelectorAll('[data-key]')).toHaveLength(0);
    const clears = screen.getAllByRole('button', { name: 'Clear search' });
    fireEvent.click(clears[clears.length - 1] as HTMLElement);
    expect(s.view.query).toBe('');
    expect(document.querySelectorAll('[data-key]').length).toBe(all);
  });

  it('points to other animals that have matches when this one has none', () => {
    setup(() => <TuningPanel />);
    fireEvent.input(screen.getByRole('searchbox'), { target: { value: 'beak' } });
    const none = screen.getByText(/No values match/).parentElement as HTMLElement;
    expect(within(none).getByRole('button', { name: /^Owlet has \d+$/ })).toBeInTheDocument();
  });

  it('finds a value by its config key in the body-part arrangement too', () => {
    setup(() => <TuningPanel />);
    fireEvent.input(screen.getByRole('searchbox'), { target: { value: 'FOX_TAIL_SEG' } });
    expect([...document.querySelectorAll('[data-key]')].map((r) => r.getAttribute('data-key'))).toContain('foxLook.FOX_TAIL_SEG');
    expect(screen.queryByText(/No values match/)).toBeNull();
  });

  it('arranges by config name with the keys shown', () => {
    const s = setup(() => <TuningPanel />);
    s.setView('arrange', 'config');
    fireEvent.input(screen.getByRole('searchbox'), { target: { value: 'tail segment' } });
    expect(screen.getAllByText('foxLook.FOX_TAIL_SEG').length).toBeGreaterThan(0);
  });
});

describe('undo and redo buttons', () => {
  it('are unavailable with nothing to undo or redo, and name the step when there is one', () => {
    const s = setup(() => <TopBar onKeys={() => undefined} />);
    const undo = screen.getByRole('button', { name: 'Nothing to undo' });
    const redo = screen.getByRole('button', { name: 'Nothing to redo' });
    expect(undo).toHaveAttribute('aria-disabled', 'true');
    expect(redo).toHaveAttribute('aria-disabled', 'true');
    s.commit('foxLook.FOX_TAIL_SEG', 0.042, 0.05);
    fireEvent.click(screen.getByRole('button', { name: 'Undo: Fox, Tail segment length' }));
    expect(s.values.live['foxLook.FOX_TAIL_SEG']).toBe(0.042);
    expect(screen.getByRole('button', { name: 'Nothing to undo' })).toHaveAttribute('aria-disabled', 'true');
    expect(screen.getByRole('button', { name: 'Redo: Fox, Tail segment length' })).not.toHaveAttribute('aria-disabled');
  });
});
