import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@solidjs/testing-library';
import { t } from '../copy';
import { TouchControls } from './TouchControls';
import { createAppStore } from './store';

function renderTouch() {
  const [state] = createAppStore({ screen: 'playing', touch: true, input: 'touch' });
  const actions = { touchBrake: vi.fn(), touchPress: vi.fn() };
  render(() => <TouchControls state={state} actions={actions} />);
  return actions;
}

describe('TouchControls', () => {
  it('brakes while the Brake button is held and releases on pointer up', () => {
    const actions = renderTouch();
    const brake = screen.getByRole('button', { name: t('touch.brake') });
    fireEvent.pointerDown(brake, { pointerId: 7 });
    expect(actions.touchBrake).toHaveBeenLastCalledWith(7, true);
    fireEvent.pointerUp(brake, { pointerId: 7 });
    expect(actions.touchBrake).toHaveBeenLastCalledWith(7, false);
  });

  it('presses Dash and Ember once per touch', () => {
    const actions = renderTouch();
    fireEvent.pointerDown(screen.getByRole('button', { name: t('touch.dash') }), { pointerId: 1 });
    fireEvent.pointerDown(screen.getByRole('button', { name: t('touch.ember') }), { pointerId: 2 });
    expect(actions.touchPress.mock.calls).toEqual([['dash'], ['ember']]);
  });
});
