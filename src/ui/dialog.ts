import { createEffect, on, onCleanup, onMount } from 'solid-js';
import type { AppState } from './store';

const FOCUSABLE = 'button:not([disabled]), input:not([disabled]), [href], select, textarea, [tabindex]:not([tabindex="-1"])';

/** Tab / Shift+Tab cycle inside `panel`. */
function trapTab(panel: HTMLElement, e: KeyboardEvent): void {
  if (e.key !== 'Tab') return;
  const items = Array.from(panel.querySelectorAll<HTMLElement>(FOCUSABLE)).filter((el) => !el.closest('[hidden]'));
  if (items.length === 0) {
    e.preventDefault();
    return;
  }
  const first = items[0];
  const last = items[items.length - 1];
  const active = document.activeElement;
  if (e.shiftKey && (active === first || !panel.contains(active))) {
    e.preventDefault();
    last?.focus();
  } else if (!e.shiftKey && (active === last || !panel.contains(active))) {
    e.preventDefault();
    first?.focus();
  }
}

/**
 * Modal behaviour for a dialog panel: traps Tab, routes Escape/P to `onKey`
 * (capture phase, so the game never sees them).
 */
export function useDialogKeys(panel: () => HTMLElement | undefined, onKey?: (e: KeyboardEvent) => void): void {
  onMount(() => {
    const handler = (e: KeyboardEvent): void => {
      const p = panel();
      // Behind a blocking overlay the dialog is inert: its keys (Escape/P, Tab) belong to the overlay.
      if (!p || isInert(p)) return;
      trapTab(p, e);
      onKey?.(e);
    };
    window.addEventListener('keydown', handler, true);
    onCleanup(() => window.removeEventListener('keydown', handler, true));
  });
}

/** True when `el` or an ancestor is inert (the property, as jsdom sets it, or the attribute, as browsers reflect it). */
export function isInert(el: Element): boolean {
  for (let n: Element | null = el; n; n = n.parentElement) if ((n as HTMLElement).inert || n.hasAttribute('inert')) return true;
  return false;
}

/** The error screen or the view-lost dialog is open: everything behind it is inert and ignores its keys. */
export function blockingOverlayOpen(s: Pick<AppState, 'error' | 'viewLost'>): boolean {
  return s.error !== null || s.viewLost === 'final';
}

/** When a blocking overlay closes, give focus back to this screen's primary control. */
export function useFocusAfterUnblock(state: () => Pick<AppState, 'error' | 'viewLost'>, target: () => HTMLElement | undefined): void {
  createEffect(
    on(
      () => blockingOverlayOpen(state()),
      (blocked, was) => {
        if (was && !blocked) queueMicrotask(() => target()?.focus());
      },
    ),
  );
}
