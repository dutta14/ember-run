import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@solidjs/testing-library';
import { t } from '../copy';
import { PauseMenu } from './PauseMenu';
import { createAppStore, emptyHud, type AppState } from './store';

function renderPause(overrides: Partial<AppState> = {}) {
  const [state] = createAppStore({ screen: 'paused', hud: { ...emptyHud(), distance: 49, score: 49 }, ...overrides });
  const actions = {
    resume: vi.fn(),
    restart: vi.fn(),
    quitToTitle: vi.fn(),
    setReducedMotion: vi.fn(),
    setReducedFlash: vi.fn(),
    setQuality: vi.fn(),
    setView: vi.fn(),
    setSound: vi.fn(),
    setVolume: vi.fn(),
    volumeTick: vi.fn(),
    setVibration: vi.fn(),
  };
  render(() => <PauseMenu state={state} actions={actions} />);
  return actions;
}

describe('PauseMenu', () => {
  it('is a labelled modal dialog that focuses Resume', async () => {
    renderPause();
    expect(screen.getByRole('dialog', { name: t('pause.heading') })).toHaveAttribute('aria-modal', 'true');
    await waitFor(() => expect(screen.getByRole('button', { name: t('pause.resume') })).toHaveFocus());
  });

  it('resumes when Escape is pressed', () => {
    const actions = renderPause();
    fireEvent.keyDown(window, { key: 'Escape', code: 'Escape' });
    expect(actions.resume).toHaveBeenCalledTimes(1);
  });

  it('resumes when P is pressed', () => {
    const actions = renderPause();
    fireEvent.keyDown(window, { key: 'p', code: 'KeyP' });
    expect(actions.resume).toHaveBeenCalledTimes(1);
  });

  it('restarts and quits from their buttons', () => {
    const actions = renderPause();
    fireEvent.click(screen.getByRole('button', { name: t('pause.restart') }));
    fireEvent.click(screen.getByRole('button', { name: t('pause.quit') }));
    expect(actions.restart).toHaveBeenCalledTimes(1);
    expect(actions.quitToTitle).toHaveBeenCalledTimes(1);
  });

  it('swaps to settings in place and goes back with Escape instead of resuming', () => {
    const actions = renderPause();
    fireEvent.click(screen.getByRole('button', { name: t('pause.settings') }));
    expect(screen.getByRole('dialog', { name: t('settings.heading') })).toBeInTheDocument();
    fireEvent.keyDown(window, { key: 'Escape', code: 'Escape' });
    expect(actions.resume).not.toHaveBeenCalled();
    expect(screen.getByRole('button', { name: t('pause.resume') })).toBeInTheDocument();
  });

  it('returns focus to the Settings button when Back leaves the settings view (M96-11)', async () => {
    renderPause();
    fireEvent.click(screen.getByRole('button', { name: t('pause.settings') }));
    fireEvent.click(screen.getByRole('button', { name: t('settings.back') }));
    await waitFor(() => expect(screen.getByRole('button', { name: t('pause.settings') })).toHaveFocus());
  });

  it('returns focus to the Settings button when Escape leaves the settings view (M96-11)', async () => {
    renderPause();
    fireEvent.click(screen.getByRole('button', { name: t('pause.settings') }));
    fireEvent.keyDown(window, { key: 'Escape', code: 'Escape' });
    await waitFor(() => expect(screen.getByRole('button', { name: t('pause.settings') })).toHaveFocus());
  });

  it('keeps one decorative scroll cue at the end of the panel in both the menu and settings views (M96-11)', () => {
    renderPause();
    const panel = document.querySelector('.pause-panel')!;
    const cueAtEnd = (): void => {
      expect(panel.querySelectorAll('.scroll-cue')).toHaveLength(1);
      expect(panel.lastElementChild).toHaveClass('scroll-cue');
      expect(panel.lastElementChild).toHaveAttribute('aria-hidden', 'true');
    };
    cueAtEnd();
    fireEvent.click(screen.getByRole('button', { name: t('pause.settings') }));
    cueAtEnd();
  });

  it('explains an automatic pause after the tab was hidden', () => {
    renderPause({ autoPaused: true });
    expect(screen.getByText(t('pause.autoSub'))).toBeInTheDocument();
  });

  it('summarises the run so far', () => {
    renderPause();
    expect(screen.getByText(/49 m/)).toBeInTheDocument();
  });
});
