import { createSignal, onMount, Show, type JSX } from 'solid-js';
import { formatInt, t } from '../copy';
import type { AppState, GameActions } from './store';
import { Objectives } from './Objectives';
import { SettingsView, type SoundActionName } from './Settings';
import { blockingOverlayOpen, useDialogKeys, useFocusAfterUnblock } from './dialog';
import { ScrollCue } from './ScrollCue';

interface PauseMenuProps {
  state: AppState;
  actions: Pick<GameActions, 'resume' | 'restart' | 'quitToTitle' | 'setReducedMotion' | 'setReducedFlash' | 'setQuality' | SoundActionName>;
}

/** Pause dialog with an in-place Settings view. Esc/P resume; in Settings, Esc goes back. */
export function PauseMenu(props: PauseMenuProps): JSX.Element {
  const [view, setView] = createSignal<'menu' | 'settings'>('menu');
  let panel: HTMLDivElement | undefined;
  let resumeBtn: HTMLButtonElement | undefined;
  let settingsBtn: HTMLButtonElement | undefined;

  onMount(() => queueMicrotask(() => resumeBtn?.focus()));
  // Back from the error screen or the view-lost dialog: Resume (or the open settings' first control) has focus again.
  useFocusAfterUnblock(
    () => props.state,
    () => (resumeBtn?.isConnected ? resumeBtn : (panel?.querySelector<HTMLElement>('button, input') ?? undefined)),
  );
  // Resume waits for the rebuilt view: the run can't start with nothing on screen.
  const building = (): boolean => props.state.viewBuilding;

  const back = (): void => {
    setView('menu');
    queueMicrotask(() => settingsBtn?.focus());
  };

  useDialogKeys(
    () => panel,
    (e) => {
      if (e.repeat) return;
      const k = e.key;
      if (view() === 'settings') {
        if (k === 'Escape') {
          e.preventDefault();
          e.stopPropagation();
          back();
        }
        return;
      }
      if (k === 'Escape' || k === 'p' || k === 'P') {
        e.preventDefault();
        e.stopPropagation();
        props.actions.resume();
      }
    },
  );

  const stats = (): string =>
    [
      t('hud.distance', { n: formatInt(props.state.hud.distance) }),
      t('hud.score.sr', { n: formatInt(props.state.hud.score) }),
      t('hud.saved', { n: props.state.hud.saved }),
    ].join(' · ');

  return (
    <div
      class="pause"
      inert={blockingOverlayOpen(props.state)}
      role="dialog"
      aria-modal="true"
      aria-labelledby={view() === 'menu' ? 'pause-heading' : 'settings-heading'}
    >
      <div class="pause-scrim" aria-hidden="true" />
      <div class="pause-panel" ref={panel} data-view={view()}>
        <Show
          when={view() === 'menu'}
          fallback={
            <SettingsView
              headingId="settings-heading"
              reducedMotion={props.state.reducedMotion}
              reducedMotionSetting={props.state.reducedMotionSetting}
              reducedFlash={props.state.reducedFlash}
              note={props.state.settingsNote}
              onReducedMotion={(v) => props.actions.setReducedMotion(v)}
              onReducedFlash={(v) => props.actions.setReducedFlash(v)}
              display={props.state}
              onQuality={(q) => props.actions.setQuality(q)}
              sound={{ state: props.state, actions: props.actions }}
              onBack={back}
            />
          }
        >
          <div class="pause-view pause-view--menu">
            <div class="pause-main">
              <h2 id="pause-heading" class="pause-heading">
                {t('pause.heading')}
              </h2>
              <Show when={props.state.autoPaused}>
                <p class="pause-sub">{t('pause.autoSub')}</p>
              </Show>
              <p class="pause-stats">{stats()}</p>
              <div class="pause-actions">
                <button
                  ref={resumeBtn}
                  type="button"
                  class="btn btn--primary btn--block"
                  aria-disabled={building() ? 'true' : undefined}
                  aria-busy={building() ? 'true' : undefined}
                  onClick={() => !building() && props.actions.resume()}
                >
                  {t('pause.resume')}
                </button>
                <button type="button" class="btn btn--ghost btn--block" onClick={() => props.actions.restart()}>
                  {t('pause.restart')}
                </button>
                <button
                  ref={settingsBtn}
                  type="button"
                  class="btn btn--ghost btn--block"
                  aria-haspopup="dialog"
                  onClick={() => setView('settings')}
                >
                  {t('pause.settings')}
                </button>
                <button
                  type="button"
                  class="btn btn--quiet btn--block"
                  aria-describedby="pause-quit-note"
                  onClick={() => props.actions.quitToTitle()}
                >
                  {t('pause.quit')}
                </button>
                <p id="pause-quit-note" class="pause-note">
                  {t('pause.quitNote')}
                </p>
              </div>
            </div>
            <Objectives objectives={props.state.objectives} headingId="pause-obj-heading" class="pause-objectives" />
          </div>
        </Show>
        <ScrollCue />
      </div>
    </div>
  );
}
