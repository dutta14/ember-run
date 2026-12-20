import { createSignal, For, onMount, Show, type JSX } from 'solid-js';
import { formatInt, t } from '../copy';
import type { AppState, GameActions } from './store';
import { Icon } from './icons';
import { KbdText } from './KbdText';
import { Objectives } from './Objectives';
import { SettingsView, type SoundActionName } from './Settings';
import { useDialogKeys } from './dialog';

export interface TitleScreenProps {
  state: AppState;
  actions: Pick<GameActions, 'play' | 'openTitleSettings' | 'setReducedMotion' | 'setReducedFlash' | 'setQuality' | 'setView' | SoundActionName>;
}

/** Title over the live idle scene: Play, Settings, how-to, objectives, best, controls. */
export function TitleScreen(props: TitleScreenProps): JSX.Element {
  let playBtn: HTMLButtonElement | undefined;
  let settingsBtn: HTMLButtonElement | undefined;
  const [howTo, setHowTo] = createSignal(props.state.firstLaunch);

  onMount(() => queueMicrotask(() => playBtn?.focus()));

  const closeSettings = (): void => {
    props.actions.openTitleSettings(false);
    queueMicrotask(() => settingsBtn?.focus());
  };

  const touch = (): boolean => props.state.input === 'touch';

  return (
    <main class="title" aria-labelledby="title-name">
      <div class="title-scrim" aria-hidden="true" />
      <div class="title-col" inert={props.state.titleSettingsOpen}>
        <div class="title-main">
          <h1 id="title-name" class="title-name">
            {t('title.name')}
          </h1>
          <p class="title-tagline">{t('title.tagline')}</p>
          <div class="title-actions">
            <button
              ref={playBtn}
              type="button"
              class="btn btn--primary title-play"
              aria-busy={props.state.playPending ? 'true' : undefined}
              onClick={() => props.actions.play()}
            >
              {props.state.playPending ? t('loading.view3d') : t('title.play')}
            </button>
            <button
              ref={settingsBtn}
              type="button"
              class="btn btn--ghost title-settings"
              aria-haspopup="dialog"
              onClick={() => props.actions.openTitleSettings(true)}
            >
              {t('title.settings')}
            </button>
            <button
              type="button"
              class="btn btn--quiet title-howto-toggle"
              aria-expanded={howTo()}
              aria-controls="title-howto"
              onClick={() => setHowTo(!howTo())}
            >
              {t('title.howTo')}
            </button>
          </div>
        </div>
        <div class="title-side">
          <Show when={howTo()}>
            <section id="title-howto" class="title-howto" aria-labelledby="title-howto-heading">
              <h2 id="title-howto-heading" class="obj-heading">
                {t('title.howToHeading')}
              </h2>
              <ol class="title-howto-list">
                <For each={[t('title.howTo.1'), t('title.howTo.2'), t('title.howTo.3'), t('title.howTo.4')]}>{(s) => <li>{s}</li>}</For>
              </ol>
            </section>
          </Show>
          <Objectives objectives={props.state.objectives} headingId="obj-heading" class="title-objectives" />
          <Show when={props.state.bestScore > 0}>
            <p class="title-best">
              {t('title.best', { score: '' }).trim()}{' '}
              <span class="title-best-num">{formatInt(props.state.bestScore)}</span>
            </p>
          </Show>
          <p class="title-controls">
            <span aria-hidden="true">
              <KbdText text={touch() ? t('title.controls.touch') : t('title.controls.kbd')} />
            </span>
            <span class="sr-only">{touch() ? t('title.controls.touch.sr') : t('title.controls.kbd.sr')}</span>
          </p>
        </div>
      </div>
      <Show when={!props.state.storageOk}>
        <p class="title-storage" role="note">
          <Icon name="alert" size={16} />
          {t('title.storageWarning')}
        </p>
      </Show>
      <Show when={props.state.titleSettingsOpen}>
        <TitleSettingsDialog state={props.state} actions={props.actions} onClose={closeSettings} />
      </Show>
    </main>
  );
}

function TitleSettingsDialog(props: {
  state: AppState;
  actions: TitleScreenProps['actions'];
  onClose(): void;
}): JSX.Element {
  let panel: HTMLDivElement | undefined;
  useDialogKeys(
    () => panel,
    (e) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        props.onClose();
      }
    },
  );
  return (
    <div class="pause pause--title" role="dialog" aria-modal="true" aria-labelledby="settings-heading">
      <div class="pause-scrim" aria-hidden="true" onClick={() => props.onClose()} />
      <div class="pause-panel" ref={panel}>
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
          onView={(v) => props.actions.setView(v)}
          sound={{ state: props.state, actions: props.actions }}
          onBack={() => props.onClose()}
        />
      </div>
    </div>
  );
}
