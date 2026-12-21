import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@solidjs/testing-library';
import { t } from '../copy';
import { Hud } from './Hud';
import { createAppStore, emptyHud, setToasts, type HudState, type ToastItem } from './store';

function renderHud(patch: Partial<HudState> = {}) {
  const [state, setState] = createAppStore({ screen: 'playing', hud: { ...emptyHud(), ...patch } });
  const pause = vi.fn();
  render(() => <Hud state={state} actions={{ pause }} />);
  return { state, setState, pause };
}

describe('Hud', () => {
  it('exposes heat and stamina as labelled meters with spoken values', () => {
    renderHud({ heat: 0.42, stamina: 0.8 });
    const heat = screen.getByRole('meter', { name: t('hud.heat') });
    expect(heat).toHaveAttribute('aria-valuenow', '42');
    expect(heat).toHaveAttribute('aria-valuetext', t('hud.heat.valuetext', { pct: 42 }));
    expect(screen.getByRole('meter', { name: t('hud.stamina') })).toHaveAttribute('aria-valuenow', '80');
  });

  it('warns in the heat value text when the fox is too hot', () => {
    renderHud({ heat: 0.9 });
    expect(screen.getByRole('meter', { name: t('hud.heat') })).toHaveAttribute(
      'aria-valuetext',
      t('hud.heat.valuetextWarn', { pct: 90 }),
    );
  });

  it('says when stamina is too low to dash', () => {
    renderHud({ stamina: 0.05 });
    expect(screen.getByRole('meter', { name: t('hud.stamina') })).toHaveAttribute(
      'aria-valuetext',
      t('hud.stamina.valuetextLow', { pct: 5 }),
    );
  });

  it('keeps a visible toast on screen (no re-mount) when another toast arrives, it merges, or one expires', async () => {
    const { setState } = renderHud();
    const a: ToastItem = { id: 1, type: 'sheltered', kind: 'positive', icon: 'rabbit', text: '1 sheltering' };
    const b: ToastItem = { id: 2, type: 'soaked', kind: 'info', icon: 'droplet', text: 'Soaked' };
    setToasts(setState, [{ ...a }]);
    const first = screen.getByText('1 sheltering').closest('.hud-toast');
    setToasts(setState, [{ ...a }, { ...b }]);
    expect(screen.getByText('1 sheltering').closest('.hud-toast')).toBe(first);
    setToasts(setState, [{ ...a, text: '2 sheltering' }, { ...b }]);
    expect(screen.getByText('2 sheltering').closest('.hud-toast')).toBe(first);
    setToasts(setState, [{ ...b }]);
    // U2: an expired toast fades out (data-leaving) before it is removed.
    expect(screen.getByText('2 sheltering').closest('.hud-toast')).toHaveAttribute('data-leaving');
    expect(screen.getByText('Soaked')).toBeInTheDocument();
    await waitFor(() => expect(screen.queryByText('2 sheltering')).not.toBeInTheDocument());
  });

  it('labels the score under the distance', () => {
    renderHud({ score: 421 });
    expect(screen.getByText(t('hud.score.label')).closest('.hud-score')).toHaveTextContent(`${t('hud.score.label')}421`);
  });

  it('shows the hint as the top row of the one toast stack, with at most two rows in all', () => {
    const { setState } = renderHud();
    setToasts(setState, [1, 2].map((id) => ({ id, type: 'x', kind: 'info', icon: 'ember', text: `toast ${id}` }) satisfies ToastItem));
    setState('hint', { id: 'dash', text: t('hint.dash.kbd') });
    const rows = document.querySelectorAll('.hud-toasts > .hud-toast:not([data-leaving])');
    expect(rows).toHaveLength(2);
    expect(rows[0]).toHaveAttribute('data-hint', 'dash');
    expect(rows[1]).toHaveTextContent('toast 2');
  });

  it('shows the ember meter only while carrying an ember', () => {
    const { setState } = renderHud();
    expect(screen.queryByRole('meter', { name: t('hud.ember') })).not.toBeInTheDocument();
    setState('hud', { carrying: true, emberLife: 5 });
    expect(screen.getByRole('meter', { name: t('hud.ember') })).toBeInTheDocument();
  });

  it('shows the fire distance when the fire is within 90 metres and hides it beyond', () => {
    const { setState } = renderHud({ fireGap: 32.4 });
    expect(screen.getByRole('img', { name: t('hud.fireGap.sr', { n: 32 }) })).toBeInTheDocument();
    setState('hud', 'fireGap', 120);
    expect(screen.queryByRole('img', { name: /Fire/ })).not.toBeInTheDocument();
  });

  it('clamps the fire distance at zero once the fire has overtaken the fox', () => {
    renderHud({ fireGap: -12 });
    expect(screen.getByRole('img', { name: t('hud.fireGap.sr', { n: 0 }) })).toBeInTheDocument();
  });

  it('drops the closing-in chevrons and says the fire stopped while the front is held at a gap', () => {
    const { setState } = renderHud({ fireGap: 6 });
    expect(screen.getByRole('img', { name: t('hud.fireGap.sr', { n: 6 }) })).toHaveAttribute('data-near', 'true');
    setState('hud', 'fireHeld', true);
    const el = screen.getByRole('img', { name: t('hud.fireGapHeld.sr', { n: 6 }) });
    expect(el).toHaveAttribute('data-near', 'false');
    expect(el.querySelector('.hud-fire-chevrons')).toBeNull();
    expect(el).toHaveTextContent(t('hud.fireGapHeld', { n: 6 }));
  });

  it('pauses the game from the pause button', () => {
    const { pause } = renderHud();
    fireEvent.click(screen.getByRole('button', { name: t('hud.pause') }));
    expect(pause).toHaveBeenCalledTimes(1);
  });

  it('announces distance and score in full words for screen readers', () => {
    renderHud({ distance: 120, score: 450 });
    expect(screen.getByText(t('hud.distance.sr', { n: '120' }))).toBeInTheDocument();
    expect(screen.getByText(t('hud.score.sr', { n: '450' }))).toBeInTheDocument();
  });

  it('shows the soaked chip while the fox is soaked', () => {
    renderHud({ soaked: true });
    expect(screen.getByText(t('hud.soaked'))).toBeInTheDocument();
  });

  it('renders the current hint with key names marked up as keys', () => {
    const { setState } = renderHud();
    setState('hint', { id: 'dash', text: t('hint.dash.kbd') });
    expect(screen.getByText('Shift').tagName).toBe('KBD');
  });
});

describe('Hud wind row (M4)', () => {
  it('shows the gust warning state with its own label and spoken consequence', () => {
    renderHud({ wind: 3, windTrend: { kind: 'gust', phase: 'warning', t: 1 } });
    const row = screen.getByText(t('hud.windWarn.gust')).closest('.hud-wind');
    expect(row).toHaveAttribute('data-trend', 'gust');
    expect(row).toHaveAttribute('data-phase', 'warning');
    expect(screen.getByText(t('announce.windWarn.gust'))).toBeInTheDocument();
  });

  it('shows an active lull as "Calm {n}" and returns to the plain wind row when settled', () => {
    const { setState } = renderHud({ wind: 0.9, windTrend: { kind: 'lull', phase: 'active', t: 2 } });
    expect(screen.getByText(t('hud.wind.lull', { n: 0.9 }))).toBeInTheDocument();
    setState('hud', 'windTrend', null);
    const row = screen.getByText(t('hud.wind', { n: 0.9 })).closest('.hud-wind');
    expect(row).not.toHaveAttribute('data-trend');
  });
});

describe('Hud following row (M4 species)', () => {
  it('still reads "0 rabbits following" with an empty line', () => {
    renderHud();
    expect(screen.getByText('0 rabbits following')).toBeInTheDocument();
  });

  it('groups glyphs by species in table order and drops ×1', () => {
    renderHud({ following: 4, followingBy: { rabbit: 3, deer: 1, owlet: 0 } });
    const groups = document.querySelectorAll('.hud-following .hud-group');
    expect(Array.from(groups).map((g) => [g.getAttribute('data-species'), g.textContent])).toEqual([
      ['rabbit', '×3'],
      ['deer', ''],
    ]);
    expect(screen.getByText('3 rabbits and 1 deer following')).toBeInTheDocument();
    expect(screen.getByText(t('hud.following', { n: 4 }))).toBeInTheDocument();
  });

  it('shows no carried badge without owlets', () => {
    renderHud({ following: 1, followingBy: { rabbit: 1, deer: 0, owlet: 0 } });
    expect(screen.queryByRole('img', { name: /Carrying/ })).toBeNull();
  });

  it('labels the carried badge for one and two owlets', () => {
    const { setState } = renderHud({ carriedBy: { rabbit: 0, deer: 0, owlet: 1 } });
    expect(screen.getByRole('img', { name: 'Carrying 1 owlet' })).toBeInTheDocument();
    setState('hud', 'carriedBy', { rabbit: 0, deer: 0, owlet: 2 });
    const badge = screen.getByRole('img', { name: 'Carrying 2 owlets' });
    expect(badge).toHaveTextContent('×2');
  });

  it('marks a calling owlet off screen behind the fox at the left edge, with its distance', () => {
    const { setState } = renderHud({ callerBehind: { species: 'owlet', dist: 12.4 } });
    const mark = screen.getByRole('img', { name: 'Owlet calling 12 metres behind you' });
    expect(mark).toHaveTextContent('Owlet 12 m back');
    setState('hud', 'callerBehind', { species: 'owlet', dist: 18 });
    expect(screen.getByRole('img', { name: 'Owlet calling 18 metres behind you' })).toBe(mark);
  });

  it('hides the caller marker while the caller is near enough to see, unless smoke hides it', () => {
    const { setState } = renderHud({ callerBehind: { species: 'owlet', dist: 6 } });
    expect(screen.queryByRole('img', { name: /calling/ })).toBeNull();
    setState('hud', 'smoky', true);
    expect(screen.getByRole('img', { name: 'Owlet calling 6 metres behind you' })).toBeInTheDocument();
  });

  it('drops the caller marker beyond the announce range', () => {
    renderHud({ callerBehind: { species: 'owlet', dist: 60 } });
    expect(screen.queryByRole('img', { name: /calling/ })).toBeNull();
  });
});
