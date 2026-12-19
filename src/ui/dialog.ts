import { onCleanup, onMount } from 'solid-js';

const FOCUSABLE = 'button:not([disabled]), input:not([disabled]), [href], select, textarea, [tabindex]:not([tabindex="-1"])';

/** Tab / Shift+Tab cycle inside `panel`. */
export function trapTab(panel: HTMLElement, e: KeyboardEvent): void {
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
      if (!p) return;
      trapTab(p, e);
      onKey?.(e);
    };
    window.addEventListener('keydown', handler, true);
    onCleanup(() => window.removeEventListener('keydown', handler, true));
  });
}

export function focusLater(el: () => HTMLElement | undefined | null): void {
  queueMicrotask(() => el()?.focus());
}
