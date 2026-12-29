import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, within } from '@solidjs/testing-library';
import { t } from '../copy';
import { App } from './App';
import { createAppStore, type GameActions } from './store';

// jsdom lacks native `inert`; Solid may set only the property, which browsers reflect to the attribute.
const isInert = (el: Element): boolean => {
  for (let n: Element | null = el; n; n = n.parentElement) if ((n as HTMLElement).inert || n.hasAttribute('inert')) return true;
  return false;
};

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
    setSound: vi.fn(),
    setVolume: vi.fn(),
    volumeTick: vi.fn(),
    setVibration: vi.fn(),
    redraw: vi.fn(),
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
  it('offers Redraw first and focused, then Reload, in an alert dialog when the view cannot come back', async () => {
    const [state] = createAppStore({ screen: 'paused', viewLost: 'final' });
    const a = actions();
    render(() => <App state={state} actions={a} />);
    const dialog = screen.getByRole('alertdialog', { name: t('view.lostFinal.heading') });
    expect(dialog).toHaveAttribute('aria-modal', 'true');
    expect(dialog).toHaveAccessibleDescription(t('view.lostFinal.body'));
    const buttons = within(dialog).getAllByRole('button');
    expect(buttons.map((b) => b.textContent)).toEqual([t('view.lostFinal.redraw'), t('view.lostFinal.reload')]);
    await Promise.resolve();
    expect(buttons[0]).toHaveFocus();
    fireEvent.click(buttons[0]!);
    expect(a.redraw).toHaveBeenCalledTimes(1);
    expect(dialog.textContent).not.toMatch(/2D/);
  });

  it('keeps Tab and Shift+Tab between Redraw and Reload', async () => {
    const [state] = createAppStore({ screen: 'paused', viewLost: 'final' });
    render(() => <App state={state} actions={actions()} />);
    await Promise.resolve();
    const [redraw, reload] = within(screen.getByRole('alertdialog')).getAllByRole('button');
    // jsdom has no native Tab move: put focus where Tab from Redraw lands, then check both wraps.
    reload!.focus();
    fireEvent.keyDown(window, { key: 'Tab' });
    expect(redraw).toHaveFocus();
    fireEvent.keyDown(window, { key: 'Tab', shiftKey: true });
    expect(reload).toHaveFocus();
  });

  it.each([['Escape', 'Escape'], ['p', 'KeyP']])('does not resume the paused run behind the view-lost dialog on %s', async (key, code) => {
    const [state] = createAppStore({ screen: 'paused', viewLost: 'final' });
    const a = actions();
    render(() => <App state={state} actions={a} />);
    fireEvent.keyDown(window, { key, code });
    expect(a.resume).not.toHaveBeenCalled();
    expect(screen.getByRole('alertdialog')).toBeInTheDocument();
  });

  it('makes the pause menu inert behind the view-lost dialog, and focuses Resume once it closes', async () => {
    const [state, setState] = createAppStore({ screen: 'paused', viewLost: 'final' });
    render(() => <App state={state} actions={actions()} />);
    const pause = screen.getByRole('dialog', { name: t('pause.heading'), hidden: true });
    expect(isInert(pause)).toBe(true);
    setState('viewLost', null);
    await Promise.resolve();
    await Promise.resolve();
    expect(isInert(pause)).toBe(false);
    expect(screen.getByRole('button', { name: t('pause.resume') })).toHaveFocus();
  });

  it.each([
    ['the error screen', { error: 'webgl' as const }, { error: null }],
    ['the view-lost dialog', { viewLost: 'final' as const }, { viewLost: null }],
  ])('focuses the title Settings first control when %s closes over it', async (_name, open, closed) => {
    const [state, setState] = createAppStore({ screen: 'title', titleSettingsOpen: true, ...open });
    render(() => <App state={state} actions={actions()} />);
    await Promise.resolve();
    (document.activeElement as HTMLElement | null)?.blur();
    setState(closed);
    await Promise.resolve();
    await Promise.resolve();
    const dialog = screen.getByRole('dialog', { name: t('settings.heading') });
    expect(dialog.querySelector('button, input')).toHaveFocus();
  });

  it('marks Resume busy while a view is being built', () => {
    const [state] = createAppStore({ screen: 'paused', viewBuilding: true });
    render(() => <App state={state} actions={actions()} />);
    const resume = screen.getByRole('button', { name: t('pause.resume') });
    expect(resume).toHaveAttribute('aria-busy', 'true');
    expect(resume).toHaveAttribute('aria-disabled', 'true');
  });

  it('keeps the loading and redrawing notes out of the accessibility tree', () => {
    const [state] = createAppStore({ loading: 'loading', viewLost: 'lost' });
    render(() => <App state={state} actions={actions()} />);
    expect(screen.getByText(t('loading.view3d'))).toHaveAttribute('aria-hidden', 'true');
    expect(screen.getByText(t('view.lost'))).toHaveAttribute('aria-hidden', 'true');
  });
});

describe('App: error screen', () => {
  it('shows the WebGL message as an alert dialog with Retry focused', async () => {
    const [state] = createAppStore({ error: 'webgl' });
    const a = actions();
    render(() => <App state={state} actions={a} />);
    const dialog = screen.getByRole('alertdialog', { name: t('error.webgl.heading') });
    expect(dialog).toHaveAttribute('aria-modal', 'true');
    expect(dialog).toHaveAccessibleDescription(t('error.webgl.body'));
    const retry = within(dialog).getByRole('button', { name: t('error.webgl.retry') });
    await Promise.resolve();
    expect(retry).toHaveFocus();
    fireEvent.click(retry);
    expect(a.retryRenderer).toHaveBeenCalledTimes(1);
  });

  it('shows the busy label and ignores presses while the retry is building the view', async () => {
    const [state] = createAppStore({ error: 'webgl', viewBuilding: true });
    const a = actions();
    render(() => <App state={state} actions={a} />);
    const btn = within(screen.getByRole('alertdialog')).getByRole('button');
    expect(btn).toHaveTextContent(t('error.webgl.retrying'));
    expect(btn).toHaveAttribute('aria-busy', 'true');
    expect(btn).toHaveAttribute('aria-disabled', 'true');
    expect(btn).toBeEnabled();
    fireEvent.click(btn);
    expect(a.retryRenderer).not.toHaveBeenCalled();
  });

  it('shows the failed-retry line, kept out of the accessibility tree, and focuses Retry again when the build ends', async () => {
    const [state, setState] = createAppStore({ error: 'webgl', viewBuilding: true });
    render(() => <App state={state} actions={actions()} />);
    const status = document.querySelector('.error-status')!;
    expect(status).toHaveAttribute('aria-hidden', 'true');
    expect(status.textContent).toBe('');
    (document.activeElement as HTMLElement | null)?.blur();
    setState({ viewBuilding: false, retryFailed: true });
    await Promise.resolve();
    await Promise.resolve();
    expect(status.textContent).toBe(t('error.webgl.retryFailed'));
    expect(screen.getByRole('button', { name: t('error.webgl.retry') })).toHaveFocus();
  });

  it('offers Reload with no status line for the generic error', () => {
    const [state] = createAppStore({ error: 'generic' });
    render(() => <App state={state} actions={actions()} />);
    const dialog = screen.getByRole('alertdialog', { name: t('error.generic.heading') });
    expect(within(dialog).getByRole('button', { name: t('error.generic.reload') })).toBeInTheDocument();
    expect(dialog.querySelector('.error-status')?.textContent ?? '').toBe('');
  });

  it.each([['Escape', 'Escape'], ['p', 'KeyP']])('does not resume the paused run behind the error screen on %s', (key, code) => {
    const [state] = createAppStore({ screen: 'paused', error: 'webgl' });
    const a = actions();
    render(() => <App state={state} actions={a} />);
    fireEvent.keyDown(window, { key, code });
    expect(a.resume).not.toHaveBeenCalled();
  });

  it('makes the title screen inert behind the error screen and ignores its Enter shortcut', () => {
    const [state] = createAppStore({ screen: 'title', error: 'webgl' });
    const a = actions();
    render(() => <App state={state} actions={a} />);
    const title = document.querySelector<HTMLElement>('.title')!;
    expect(isInert(title)).toBe(true);
    fireEvent.keyDown(window, { key: 'Enter', code: 'Enter' });
    expect(a.play).not.toHaveBeenCalled();
  });
});
