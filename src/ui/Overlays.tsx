import { onMount, type JSX } from 'solid-js';
import { t } from '../copy';
import { Icon } from './icons';

/** Portrait-on-touch overlay. Dismissed by rotating; the run stays paused underneath. */
export function Rotate(props: { inRun: boolean }): JSX.Element {
  let heading: HTMLHeadingElement | undefined;
  onMount(() => queueMicrotask(() => heading?.focus()));
  return (
    <div class="rotate" role="dialog" aria-modal="true" aria-labelledby="rotate-heading">
      <Icon name="phone" size={64} class="rotate-icon" strokeWidth={1.25} />
      <h2 id="rotate-heading" class="rotate-heading" tabindex="-1" ref={heading}>
        {t('rotate.heading')}
      </h2>
      <p class="rotate-body">{props.inRun ? t('rotate.body') : t('rotate.bodyTitle')}</p>
    </div>
  );
}

/** Blocking error (WebGL unavailable or a crash). */
export function ErrorScreen(props: { kind: 'webgl' | 'generic'; onRetry(): void }): JSX.Element {
  let btn: HTMLButtonElement | undefined;
  onMount(() => queueMicrotask(() => btn?.focus()));
  const webgl = (): boolean => props.kind === 'webgl';
  return (
    <div class="error" role="alertdialog" aria-modal="true" aria-labelledby="error-heading" aria-describedby="error-body">
      <div class="error-panel">
        <Icon name="alert" size={32} class="error-icon" />
        <h2 id="error-heading" class="error-heading">
          {webgl() ? t('error.webgl.heading') : t('error.generic.heading')}
        </h2>
        <p id="error-body" class="error-body">
          {webgl() ? t('error.webgl.body') : t('error.generic.body')}
        </p>
        <button
          ref={btn}
          type="button"
          class="btn btn--primary"
          onClick={() => (webgl() ? props.onRetry() : window.location.reload())}
        >
          {webgl() ? t('error.webgl.retry') : t('error.generic.reload')}
        </button>
      </div>
    </div>
  );
}

/** Small status pill over the stage: 3D view loading, or redrawing after an interruption. */
export function ViewStatus(props: { text: string }): JSX.Element {
  return (
    <p class="view-status" aria-hidden="true">
      {props.text}
    </p>
  );
}

/** The 3D view couldn't come back: offer 2D (keeps the run) or a reload. */
export function ViewLostDialog(props: { onContinue(): void }): JSX.Element {
  let btn: HTMLButtonElement | undefined;
  onMount(() => queueMicrotask(() => btn?.focus()));
  return (
    <div class="error" role="alertdialog" aria-modal="true" aria-labelledby="viewlost-heading" aria-describedby="viewlost-body">
      <div class="error-panel">
        <Icon name="alert" size={32} class="error-icon" />
        <h2 id="viewlost-heading" class="error-heading">
          {t('view.lostFinal.heading')}
        </h2>
        <p id="viewlost-body" class="error-body">
          {t('view.lostFinal.body')}
        </p>
        <button ref={btn} type="button" class="btn btn--primary" onClick={() => props.onContinue()}>
          {t('view.lostFinal.cta')}
        </button>
        <button type="button" class="btn btn--ghost" onClick={() => window.location.reload()}>
          {t('view.lostFinal.reload')}
        </button>
      </div>
    </div>
  );
}
