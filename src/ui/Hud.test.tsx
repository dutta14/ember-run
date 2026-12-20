import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@solidjs/testing-library';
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

  it('keeps a visible toast on screen (no re-mount) when another toast arrives, it merges, or one expires', () => {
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
    expect(screen.queryByText('2 sheltering')).not.toBeInTheDocument();
    expect(screen.getByText('Soaked')).toBeInTheDocument();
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
