/** Focus helpers: what can take focus, the F6 zones, and whether a key press is typing. */

const FOCUSABLE =
  'button:not([disabled]), [href], input:not([disabled]):not([type="hidden"]), select:not([disabled]), textarea:not([disabled]), summary, [tabindex]:not([tabindex="-1"])';

export function focusables(root: ParentNode): HTMLElement[] {
  return [...root.querySelectorAll<HTMLElement>(FOCUSABLE)].filter(
    (el) => el.getAttribute('tabindex') !== '-1' && !el.closest('[hidden]') && !el.closest('[inert]'),
  );
}

/** Text entry has the keys: single-key shortcuts stay off (design-spec §8). Sliders and buttons don't count. */
export function isTyping(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  if (target.isContentEditable) return true;
  if (target instanceof HTMLTextAreaElement || target instanceof HTMLSelectElement) return true;
  if (target instanceof HTMLInputElement) return !['range', 'checkbox', 'radio', 'button', 'color'].includes(target.type);
  return false;
}

/** F6 / Shift+F6: top bar → left → viewport → timeline → right → toasts, skipping hidden or empty zones. */
export function cycleZone(dir: 1 | -1, doc: Document = document): void {
  const zones = [...doc.querySelectorAll<HTMLElement>('[data-zone]')].filter((z) => !z.closest('[hidden]') && !z.closest('[inert]'));
  if (!zones.length) return;
  const active = doc.activeElement;
  const at = zones.findIndex((z) => z === active || z.contains(active));
  // A zone that can't take focus (not rendered, like the narrow strips at full width, or empty, like the toasts with
  // none showing) is skipped: try the next one until focus actually moves.
  for (let i = 1; i <= zones.length; i++) {
    const next = zones[(at + dir * i + zones.length * 2) % zones.length];
    if (!next || next === zones[at]) continue;
    const mark = next.matches('[data-zone-land]') ? next : next.querySelector<HTMLElement>('[data-zone-land]');
    const land = mark && mark.tabIndex >= 0 ? mark : ((mark && focusables(mark)[0]) ?? focusables(next)[0] ?? (next.tabIndex >= 0 ? next : null));
    land?.focus();
    if (land && doc.activeElement === land) return;
  }
}
