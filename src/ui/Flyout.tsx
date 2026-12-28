import { createEffect, onCleanup, Show, type JSX } from 'solid-js';
import { Icon } from './icons';
import { ScrollCue } from './ScrollCue';

interface FlyoutProps {
  id: string;
  open: boolean;
  /** Bottom-sheet layout (narrow or short viewport) instead of a popover under the trigger. */
  sheet: boolean;
  labelledBy: string;
  closeLabel: string;
  class?: string;
  ref?: (el: HTMLElement) => void;
  onClose(): void;
  children: JSX.Element;
}

/** Keep a popover at least this far inside the viewport edge (design spec §4.1). */
export const EDGE = 16;
/** Gap between the trigger row and the popover. */
export const GAP = 12;
/** U6: at this width and up, a panel that can't sit below its trigger docks in the right third. */
export const SIDE_MIN_W = 992;
/** Gap between a docked panel and the viewport's right edge (matches title.css `--title-side`). */
export const SIDE_EDGE = 48;

/**
 * Non-modal popover anchored under its trigger (the trigger owns aria-expanded/controls and the
 * open state). Becomes a bottom sheet on small viewports. Esc and outside clicks are the owner's job.
 */
export function Flyout(props: FlyoutProps): JSX.Element {
  let el: HTMLElement | undefined;

  const clamp = (): void => {
    if (!el) return;
    el.style.setProperty('--flyout-shift', '0px');
    el.style.removeProperty('max-height');
    el.style.removeProperty('top');
    delete el.dataset.place;
    if (!props.open || props.sheet) return;
    const r = el.getBoundingClientRect();
    const anchor = (el.offsetParent ?? el.parentElement)?.getBoundingClientRect();
    if (anchor && r.height > 0) {
      // Collision-aware placement: below the trigger, else above it, else centred in the viewport.
      const vh = window.innerHeight;
      const h = r.height;
      if (anchor.bottom + GAP + h > vh - EDGE && window.innerWidth >= SIDE_MIN_W) {
        // U6: on wide screens a panel that can't drop below moves to the right third, so it never covers the
        // wordmark; the title column makes room for it (title.css `[data-place="side"]`).
        el.dataset.place = 'side';
        const a = (el.offsetParent ?? el.parentElement)?.getBoundingClientRect() ?? anchor;
        const s = el.getBoundingClientRect();
        const top = Math.max(EDGE, (vh - s.height) / 2);
        if (s.height > vh - 2 * EDGE) el.style.maxHeight = `${Math.floor(vh - 2 * EDGE)}px`;
        el.style.top = `${Math.round(top - a.top)}px`;
        const vw = document.documentElement.clientWidth;
        el.style.setProperty('--flyout-shift', `${Math.round(vw - SIDE_EDGE - s.right)}px`);
        return;
      }
      if (anchor.bottom + GAP + h > vh - EDGE) {
        let top: number;
        if (anchor.top - GAP - h >= EDGE) {
          top = anchor.top - GAP - h;
          el.dataset.place = 'above';
        } else {
          top = Math.max(EDGE, (vh - h) / 2);
          el.dataset.place = 'centre';
          // Last resort: the panel is taller than the viewport, so cap it and scroll inside.
          if (h > vh - 2 * EDGE) el.style.maxHeight = `${Math.floor(vh - 2 * EDGE)}px`;
        }
        el.style.top = `${Math.round(top - anchor.top)}px`;
      }
    }
    const vw = document.documentElement.clientWidth;
    let shift = 0;
    // A centred panel is no longer tied to its trigger: centre it horizontally too.
    if (el.dataset.place === 'centre') shift = (vw - r.width) / 2 - r.left;
    if (r.right + shift > vw - EDGE) shift = vw - EDGE - r.right;
    if (r.left + shift < EDGE) shift = EDGE - r.left;
    el.style.setProperty('--flyout-shift', `${Math.round(shift)}px`);
  };

  createEffect(() => {
    // Re-place whenever open or layout changes; clamp also resets inline placement for closed panels and sheets.
    void props.open;
    void props.sheet;
    clamp();
    if (props.open && !props.sheet) void document.fonts?.ready.then(() => clamp());
  });
  const onResize = (): void => clamp();
  const onFontsLoaded = (): void => clamp();
  window.addEventListener('resize', onResize);
  document.fonts?.addEventListener('loadingdone', onFontsLoaded);
  onCleanup(() => {
    window.removeEventListener('resize', onResize);
    document.fonts?.removeEventListener('loadingdone', onFontsLoaded);
  });

  return (
    <section
      ref={(e) => {
        el = e;
        props.ref?.(e);
      }}
      id={props.id}
      class={props.class ? `title-flyout ${props.class}` : 'title-flyout'}
      data-layout={props.sheet ? 'sheet' : 'popover'}
      aria-labelledby={props.labelledBy}
      hidden={!props.open}
    >
      <span class="title-flyout-grabber" aria-hidden="true" />
      <button type="button" class="title-flyout-close" aria-label={props.closeLabel} onClick={() => props.onClose()}>
        <Icon name="close" size={20} />
      </button>
      {props.children}
      <Show when={props.sheet}>
        <ScrollCue />
      </Show>
    </section>
  );
}
