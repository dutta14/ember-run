import { createEffect, on, onMount, Show, type JSX } from 'solid-js';
import { t } from '../copy';
import type { AppState, GameActions } from './store';
import { Hud } from './Hud';
import { TitleScreen } from './TitleScreen';
import { PauseMenu } from './PauseMenu';
import { RunOver } from './RunOver';
import { TouchControls } from './TouchControls';
import { Announcer } from './Announcer';
import { ErrorScreen, Rotate, ViewLostDialog, ViewStatus } from './Overlays';

interface AppProps {
  state: AppState;
  actions: GameActions;
}

/** App shell: the stage plus DOM overlays. All game state arrives through `state`. */
export function App(props: AppProps): JSX.Element {
  let stage: HTMLDivElement | undefined;
  const s = () => props.state;
  const dialogOpen = (): boolean =>
    s().screen === 'paused' || s().screen === 'runOver' || s().rotate || s().error !== null || s().titleSettingsOpen || s().viewLost === 'final';

  onMount(() => {
    if (stage) props.actions.attachStage(stage);
  });

  // Focus the stage whenever play (re)starts so keys go to the game.
  createEffect(
    on(
      () => s().screen,
      (screen, prev) => {
        if (screen === 'playing' && prev !== 'playing') queueMicrotask(() => stage?.focus({ preventScroll: true }));
      },
    ),
  );

  const onPointerDown = (e: PointerEvent): void => {
    if (e.pointerType === 'touch' || e.pointerType === 'pen') props.actions.markTouch();
    const mode = e.pointerType === 'mouse' ? 'kbd' : 'touch';
    props.actions.stagePointer(e.pointerId, true, mode);
    // Capture so the release still reaches the stage if it happens over the HUD or outside the window.
    try {
      (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    } catch {
      // Pointer already released or capture unsupported.
    }
  };
  const onPointerUp = (e: PointerEvent): void => props.actions.stagePointer(e.pointerId, false, 'touch');

  return (
    <div
      class="app"
      data-screen={s().screen}
      data-input={s().input}
      data-touch={s().touch}
      data-reduced-motion={s().reducedMotion}
      data-reduced-flash={s().reducedFlash}
    >
      <div
        ref={stage}
        class="app-stage"
        tabindex="-1"
        role="application"
        aria-roledescription="game"
        aria-label={t('a11y.stage')}
        aria-describedby="app-controls-desc"
        inert={dialogOpen()}
        onPointerDown={onPointerDown}
        onPointerUp={onPointerUp}
        onPointerCancel={onPointerUp}
        onLostPointerCapture={onPointerUp}
        onContextMenu={(e) => e.preventDefault()}
      />
      <p id="app-controls-desc" class="sr-only">
        {s().input === 'touch' ? t('title.controls.touch.sr') : t('title.controls.kbd.sr')} {t('a11y.escPauses')}
      </p>

      <Show when={s().screen === 'playing' || s().screen === 'paused'}>
        <div class="app-hud" inert={dialogOpen()}>
          <Hud state={s()} actions={props.actions} />
        </div>
      </Show>

      <Show when={s().touch && s().screen === 'playing'}>
        <div inert={dialogOpen()}>
          <TouchControls state={s()} actions={props.actions} />
        </div>
      </Show>

      <Show when={s().screen === 'title'}>
        <TitleScreen state={s()} actions={props.actions} />
      </Show>

      <Show when={s().screen === 'paused' && !s().rotate}>
        <PauseMenu state={s()} actions={props.actions} />
      </Show>

      <Show when={s().screen === 'runOver'}>
        <RunOver state={s()} actions={props.actions} />
      </Show>

      <Show when={s().rotate}>
        <Rotate inRun={s().screen !== 'title'} />
      </Show>

      <Show when={s().loading !== 'none'}>
        <ViewStatus text={s().loading === 'slow' ? t('loading.view3dSlow') : t('loading.view3d')} />
      </Show>

      <Show when={s().viewLost === 'lost' || s().viewLost === 'restored'}>
        <ViewStatus text={s().viewLost === 'lost' ? t('view.lost') : t('view.restored')} />
      </Show>

      <Show when={s().viewLost === 'final' && !s().error}>
        <ViewLostDialog onRedraw={() => props.actions.redraw()} />
      </Show>

      <Show when={s().error}>
        {(kind) => <ErrorScreen kind={kind()} busy={s().viewBuilding} failed={s().retryFailed} onRetry={() => props.actions.retryRenderer()} />}
      </Show>

      <Show when={s().debug !== null}>
        <pre class="app-debug" aria-hidden="true">
          {s().debug}
        </pre>
      </Show>

      <Announcer announcement={s().announcement} />
    </div>
  );
}
