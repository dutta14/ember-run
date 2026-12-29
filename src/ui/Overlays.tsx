import { createEffect, on, onMount, type JSX } from 'solid-js';
import { t } from '../copy';
import { useDialogKeys } from './dialog';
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

/** Escape and P do nothing under a blocking overlay: it can't be dismissed, and the paused run behind it must not resume. */
function swallowDismissKeys(e: KeyboardEvent): void {
  if (e.key === 'Escape' || e.key === 'p' || e.key === 'P') {
    e.preventDefault();
    e.stopPropagation();
  }
}

/**
 * Blocking error. `webgl`: the view can't start here (Retry probes and builds again; `busy` while it does, `failed`
 * after a Retry that failed again). `generic`: a crash, with Reload.
 */
export function ErrorScreen(props: { kind: 'webgl' | 'generic'; busy: boolean; failed: boolean; onRetry(): void }): JSX.Element {
  let panel: HTMLDivElement | undefined;
  let btn: HTMLButtonElement | undefined;
  onMount(() => queueMicrotask(() => btn?.focus()));
  useDialogKeys(() => panel, swallowDismissKeys);
  const webgl = (): boolean => props.kind === 'webgl';
  const busy = (): boolean => webgl() && props.busy;
  // Focus returns to Retry when an attempt ends (it may have moved while the busy label showed).
  createEffect(on(busy, (b, was) => was && !b && queueMicrotask(() => btn?.focus()), { defer: true }));
  return (
    <div class="error" role="alertdialog" aria-modal="true" aria-labelledby="error-heading" aria-describedby="error-body">
      <div class="error-panel" ref={panel}>
        <Icon name="alert" size={32} class="error-icon" />
        <h2 id="error-heading" class="error-heading">
          {webgl() ? t('error.webgl.heading') : t('error.generic.heading')}
        </h2>
        <p id="error-body" class="error-body">
          {webgl() ? t('error.webgl.body') : t('error.generic.body')}
        </p>
        <div class="error-actions">
          <button
            ref={btn}
            type="button"
            class="btn btn--primary"
            // Not `disabled` while busy, so focus stays on the button.
            aria-disabled={busy() ? 'true' : undefined}
            aria-busy={busy() ? 'true' : undefined}
            onClick={() => {
              if (!webgl()) window.location.reload();
              else if (!busy()) props.onRetry();
            }}
          >
            {!webgl() ? t('error.generic.reload') : busy() ? t('error.webgl.retrying') : t('error.webgl.retry')}
          </button>
        </div>
        <p class="error-status" aria-hidden="true">
          {webgl() && props.failed && !busy() ? t('error.webgl.retryFailed') : ''}
        </p>
      </div>
    </div>
  );
}

/** Small status pill over the stage: view loading, or redrawing after an interruption. */
export function ViewStatus(props: { text: string }): JSX.Element {
  return (
    <p class="view-status" aria-hidden="true">
      {props.text}
    </p>
  );
}

/** The view couldn't come back: Redraw (keeps the run) or Reload. */
export function ViewLostDialog(props: { onRedraw(): void }): JSX.Element {
  let panel: HTMLDivElement | undefined;
  let btn: HTMLButtonElement | undefined;
  onMount(() => queueMicrotask(() => btn?.focus()));
  useDialogKeys(() => panel, swallowDismissKeys);
  return (
    <div class="error" role="alertdialog" aria-modal="true" aria-labelledby="viewlost-heading" aria-describedby="viewlost-body">
      <div class="error-panel" ref={panel}>
        <Icon name="alert" size={32} class="error-icon" />
        <h2 id="viewlost-heading" class="error-heading">
          {t('view.lostFinal.heading')}
        </h2>
        <p id="viewlost-body" class="error-body">
          {t('view.lostFinal.body')}
        </p>
        <div class="error-actions">
          <button ref={btn} type="button" class="btn btn--primary" onClick={() => props.onRedraw()}>
            {t('view.lostFinal.redraw')}
          </button>
          <button type="button" class="btn btn--ghost" onClick={() => window.location.reload()}>
            {t('view.lostFinal.reload')}
          </button>
        </div>
      </div>
    </div>
  );
}
