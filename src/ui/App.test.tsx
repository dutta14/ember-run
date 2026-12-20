import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@solidjs/testing-library';
import { t } from '../copy';
import { App } from './App';
import { createAppStore, type GameActions } from './store';

function actions(): GameActions {
  return {
    play: vi.fn(),
    pause: vi.fn(),
    resume: vi.fn(),
    restart: vi.fn(),
    quitToTitle: vi.fn(),
    runAgain: vi.fn(),
    openTitleSettings: vi.fn(),
    setReducedMotion: vi.fn(),
    setReducedFlash: vi.fn(),
    setQuality: vi.fn(),
    setView: vi.fn(),
    setSound: vi.fn(),
    setVolume: vi.fn(),
    volumeTick: vi.fn(),
    setVibration: vi.fn(),
    continueIn2d: vi.fn(),
    retryRenderer: vi.fn(),
    attachStage: vi.fn(),
    heldKeys: () => new Set<string>(),
    touchBrake: vi.fn(),
    touchPress: vi.fn(),
    stagePointer: vi.fn(),
    markTouch: vi.fn(),
  };
}

describe('App', () => {
  it('moves keyboard focus to the game stage when a run starts', async () => {
    const [state, setState] = createAppStore();
    render(() => <App state={state} actions={actions()} />);
    setState('screen', 'playing');
    await Promise.resolve();
    expect(screen.getByRole('application')).toHaveFocus();
  });

  it('hides the game stage from assistive tech while the pause dialog is open', () => {
    const [state] = createAppStore({ screen: 'paused' });
    render(() => <App state={state} actions={actions()} />);
    expect(screen.getByRole('dialog')).toBeInTheDocument();
    const stage = screen.getByRole('application', { hidden: true });
    // jsdom lacks native `inert`; Solid sets the property, which browsers reflect to the attribute.
    expect(stage.inert || stage.hasAttribute('inert')).toBe(true);
  });

  it('releases the jump when the stage loses pointer capture after a release elsewhere', () => {
    const [state] = createAppStore({ screen: 'playing' });
    const a = actions();
    render(() => <App state={state} actions={a} />);
    const stage = screen.getByRole('application');
    fireEvent.pointerDown(stage, { pointerId: 1, pointerType: 'mouse' });
    fireEvent(stage, new Event('lostpointercapture'));
    expect(a.stagePointer).toHaveBeenLastCalledWith(undefined, false, 'touch');
  });
});

describe('App: 3D view status', () => {
  it('offers to continue in 2D in a focused alert dialog when the 3D view cannot restart', async () => {
    const [state] = createAppStore({ screen: 'paused', viewLost: 'final' });
    const a = actions();
    render(() => <App state={state} actions={a} />);
    const dialog = screen.getByRole('alertdialog', { name: t('view.lostFinal.heading') });
    expect(dialog).toHaveAccessibleDescription(t('view.lostFinal.body'));
    const cta = screen.getByRole('button', { name: t('view.lostFinal.cta') });
    await Promise.resolve();
    expect(cta).toHaveFocus();
    fireEvent.click(cta);
    expect(a.continueIn2d).toHaveBeenCalledTimes(1);
  });

  it('keeps the loading and redrawing notes out of the accessibility tree', () => {
    const [state] = createAppStore({ loading: 'loading', viewLost: 'lost' });
    render(() => <App state={state} actions={actions()} />);
    expect(screen.getByText(t('loading.view3d'))).toHaveAttribute('aria-hidden', 'true');
    expect(screen.getByText(t('view.lost'))).toHaveAttribute('aria-hidden', 'true');
  });
});
