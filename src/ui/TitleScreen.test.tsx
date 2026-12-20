import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@solidjs/testing-library';
import { t } from '../copy';
import { TitleScreen } from './TitleScreen';
import { createAppStore, type AppState } from './store';

function renderTitle(overrides: Partial<AppState> = {}) {
  const [state, setState] = createAppStore(overrides);
  const actions = {
    play: vi.fn(),
    openTitleSettings: vi.fn((open: boolean) => setState('titleSettingsOpen', open)),
    setReducedMotion: vi.fn(),
    setReducedFlash: vi.fn(),
    setQuality: vi.fn(),
    setView: vi.fn(),
    setSound: vi.fn(),
    setVolume: vi.fn(),
    volumeTick: vi.fn(),
    setVibration: vi.fn(),
  };
  render(() => <TitleScreen state={state} actions={actions} />);
  return { state, setState, actions };
}

describe('TitleScreen', () => {
  it('shows the game name as the page heading', () => {
    renderTitle();
    expect(screen.getByRole('heading', { level: 1, name: t('title.name') })).toBeInTheDocument();
  });

  it('moves focus to Play when the title opens', async () => {
    renderTitle();
    await Promise.resolve();
    expect(screen.getByRole('button', { name: t('title.play') })).toHaveFocus();
  });

  it('describes touch controls once the player has used touch', () => {
    renderTitle({ input: 'touch', firstLaunch: true });
    expect(screen.getByText(t('title.controls.touch.sr'))).toBeInTheDocument();
  });

  it('starts a run when Play is pressed', () => {
    const { actions } = renderTitle();
    fireEvent.click(screen.getByRole('button', { name: t('title.play') }));
    expect(actions.play).toHaveBeenCalledTimes(1);
  });

  it('expands how to play on first launch and collapses it on request', () => {
    renderTitle({ firstLaunch: true });
    const toggle = screen.getByRole('button', { name: t('title.howTo') });
    expect(toggle).toHaveAttribute('aria-expanded', 'true');
    expect(screen.getByText(t('title.howTo.1'))).toBeInTheDocument();
    fireEvent.click(toggle);
    expect(toggle).toHaveAttribute('aria-expanded', 'false');
    expect(screen.queryByText(t('title.howTo.1'))).not.toBeInTheDocument();
  });

  it('keeps how to play collapsed for returning players', () => {
    renderTitle({ firstLaunch: false });
    expect(screen.getByRole('button', { name: t('title.howTo') })).toHaveAttribute('aria-expanded', 'false');
  });

  it('shows the best score only once one exists', () => {
    const { setState } = renderTitle({ bestScore: 0 });
    expect(screen.queryByText('1,234')).not.toBeInTheDocument();
    setState('bestScore', 1234);
    expect(screen.getByText('1,234')).toBeInTheDocument();
  });

  it('warns when progress cannot be saved', () => {
    renderTitle({ storageOk: false });
    expect(screen.getByRole('note')).toHaveTextContent(t('title.storageWarning'));
  });

  it('lists the three level objectives', () => {
    renderTitle();
    expect(screen.getByText(t('obj.save3InRun'))).toBeInTheDocument();
    expect(screen.getByText(t('obj.backburnRefuge'))).toBeInTheDocument();
    expect(screen.getByText(t('obj.reach800'))).toBeInTheDocument();
  });

  it('opens a settings dialog and closes it with Escape, returning focus to Settings', async () => {
    const { actions } = renderTitle();
    const settings = screen.getByRole('button', { name: t('title.settings') });
    fireEvent.click(settings);
    expect(screen.getByRole('dialog')).toBeInTheDocument();
    expect(screen.getByRole('checkbox', { name: t('settings.reducedMotion') })).toBeInTheDocument();
    fireEvent.keyDown(window, { key: 'Escape', code: 'Escape' });
    expect(actions.openTitleSettings).toHaveBeenLastCalledWith(false);
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    await waitFor(() => expect(settings).toHaveFocus());
  });

  it('saves a reduced flashing choice from the settings dialog', () => {
    const { actions } = renderTitle({ titleSettingsOpen: true });
    fireEvent.click(screen.getByRole('checkbox', { name: t('settings.reducedFlash') }));
    expect(actions.setReducedFlash).toHaveBeenCalledWith(true);
  });
  it('saves a graphics quality chosen from the settings dialog', () => {
    const { actions } = renderTitle({ titleSettingsOpen: true, webgl2: true, rendererKind: '3d' });
    fireEvent.click(screen.getByRole('radio', { name: new RegExp(`^${t('settings.graphics.low')}`) }));
    expect(actions.setQuality).toHaveBeenCalledWith('low');
  });

  it('switches to the 2D view from the settings dialog', () => {
    const { actions } = renderTitle({ titleSettingsOpen: true, webgl2: true, rendererKind: '3d' });
    fireEvent.click(screen.getByRole('radio', { name: new RegExp(`^${t('settings.view.2d')}`) }));
    expect(actions.setView).toHaveBeenCalledWith('2d');
  });

  it('disables the 3D view and explains why when the device has no WebGL2', () => {
    renderTitle({ titleSettingsOpen: true, webgl2: false, rendererKind: '2d' });
    expect(screen.getByRole('radio', { name: new RegExp(`^${t('settings.view.3d')}`) })).toBeDisabled();
    expect(screen.getByText(t('settings.view.3dUnavailable'))).toBeInTheDocument();
  });

  it('marks graphics levels aria-disabled while playing in the 2D view', () => {
    renderTitle({ titleSettingsOpen: true, webgl2: true, rendererKind: '2d' });
    expect(screen.getByRole('radio', { name: new RegExp(`^${t('settings.graphics.high')}`) })).toHaveAttribute('aria-disabled', 'true');
  });
});
