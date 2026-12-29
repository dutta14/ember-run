import { onCleanup, onMount, type JSX } from 'solid-js';
import { focusables } from '../focus';

/**
 * A modal dialog (design-spec §6.4, S0 R2 #3–#6): focus starts on `initial` (else the first `[data-autofocus]`, else
 * the first control), Tab and F6 stay inside, Escape calls `onEscape`, and focus goes back to `opener` on close.
 */
export function Modal(props: {
  role?: 'dialog' | 'alertdialog';
  labelledby: string;
  describedby?: string;
  class?: string;
  busy?: boolean;
  onEscape: () => void;
  /** Where focus returns; when it has left the page, `fallback` is used. */
  opener?: HTMLElement | null;
  fallback?: () => HTMLElement | null | undefined;
  children: JSX.Element;
}): JSX.Element {
  let box!: HTMLDivElement;
  const opener = props.opener ?? (document.activeElement instanceof HTMLElement ? document.activeElement : null);

  onMount(() => {
    const first = box.querySelector<HTMLElement>('[data-autofocus]') ?? focusables(box)[0] ?? box;
    first.focus();
  });

  onCleanup(() => {
    // Runs before the next view mounts; a later view takes focus itself, so only restore when no dialog follows.
    queueMicrotask(() => {
      if (document.querySelector('.st-dialog')) return;
      const back = opener?.isConnected ? opener : props.fallback?.();
      back?.focus();
    });
  });

  function onKeyDown(e: KeyboardEvent): void {
    if (e.key === 'Escape') {
      e.preventDefault();
      e.stopPropagation();
      if (!props.busy) props.onEscape();
      return;
    }
    if (e.key === 'F6') {
      // The dialog is the only zone while it is open.
      e.preventDefault();
      e.stopPropagation();
      return;
    }
    if (e.key !== 'Tab') return;
    const list = focusables(box);
    if (!list.length) {
      e.preventDefault();
      return;
    }
    const first = list[0];
    const last = list[list.length - 1];
    const active = document.activeElement;
    if (e.shiftKey && (active === first || active === box)) {
      e.preventDefault();
      last?.focus();
    } else if (!e.shiftKey && active === last) {
      e.preventDefault();
      first?.focus();
    }
  }

  return (
    <div class="st-scrim">
      <div
        ref={box}
        class={`st-dialog ${props.class ?? ''}`}
        role={props.role ?? 'dialog'}
        aria-modal="true"
        aria-labelledby={props.labelledby}
        aria-describedby={props.describedby}
        aria-busy={props.busy ? 'true' : undefined}
        tabindex="-1"
        onKeyDown={onKeyDown}
      >
        {props.children}
      </div>
    </div>
  );
}
