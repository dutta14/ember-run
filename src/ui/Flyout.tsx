import { createEffect, onCleanup, Show, type JSX } from 'solid-js';
import { Icon } from './icons';
import { ScrollCue } from './ScrollCue';
import { FLYOUT } from '../config/ui/hud';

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
      if (anchor.bottom + FLYOUT.GAP + h > vh - FLYOUT.EDGE && window.innerWidth >= FLYOUT.SIDE_MIN_W) {
        // U6: on wide screens a panel that can't drop below moves to the right third, so it never covers the
        // wordmark; the title column makes room for it (title.css `[data-place="side"]`).
        el.dataset.place = 'side';
        const a = (el.offsetParent ?? el.parentElement)?.getBoundingClientRect() ?? anchor;
        const s = el.getBoundingClientRect();
        const top = Math.max(FLYOUT.EDGE, (vh - s.height) / 2);
        if (s.height > vh - 2 * FLYOUT.EDGE) el.style.maxHeight = `${Math.floor(vh - 2 * FLYOUT.EDGE)}px`;
        el.style.top = `${Math.round(top - a.top)}px`;
        const vw = document.documentElement.clientWidth;
        el.style.setProperty('--flyout-shift', `${Math.round(vw - FLYOUT.SIDE_EDGE - s.right)}px`);
        return;
      }
      if (anchor.bottom + FLYOUT.GAP + h > vh - FLYOUT.EDGE) {
        let top: number;
        if (anchor.top - FLYOUT.GAP - h >= FLYOUT.EDGE) {
          top = anchor.top - FLYOUT.GAP - h;
          el.dataset.place = 'above';
        } else {
          top = Math.max(FLYOUT.EDGE, (vh - h) / 2);
          el.dataset.place = 'centre';
          // Last resort: the panel is taller than the viewport, so cap it and scroll inside.
          if (h > vh - 2 * FLYOUT.EDGE) el.style.maxHeight = `${Math.floor(vh - 2 * FLYOUT.EDGE)}px`;
        }
        el.style.top = `${Math.round(top - anchor.top)}px`;
      }
    }
    const vw = document.documentElement.clientWidth;
    let shift = 0;
    // A centred panel is no longer tied to its trigger: centre it horizontally too.
    if (el.dataset.place === 'centre') shift = (vw - r.width) / 2 - r.left;
    if (r.right + shift > vw - FLYOUT.EDGE) shift = vw - FLYOUT.EDGE - r.right;
    if (r.left + shift < FLYOUT.EDGE) shift = FLYOUT.EDGE - r.left;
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
