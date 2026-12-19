import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@solidjs/testing-library';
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
