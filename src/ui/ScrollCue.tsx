import { onCleanup, onMount, type JSX } from 'solid-js';
import { Icon } from './icons';

/** The cue hides once the panel is scrolled within this many px of its bottom (M96-11). */
const SCROLL_CUE_END_PX = 8;

/** True while more than `SCROLL_CUE_END_PX` of content sits below the visible part of a scroll box. */
export function hasMoreBelow(scrollHeight: number, clientHeight: number, scrollTop: number): boolean {
  return scrollHeight - clientHeight - scrollTop > SCROLL_CUE_END_PX;
}

/** Mark a scroll container `data-more="true|false"` from its current scroll state. */
export function scrollMore(el: HTMLElement): void {
  const more = String(hasMoreBelow(el.scrollHeight, el.clientHeight, el.scrollTop));
  if (el.dataset.more !== more) el.dataset.more = more;
}

/**
 * M96-11: decorative bottom fade and chevron for a scrolling panel. Render it as the scroll container's
 * last child; it tracks the container's scroll, size and content. Hidden from assistive tech and the pointer.
 */
export function ScrollCue(): JSX.Element {
  let el: HTMLDivElement | undefined;
  onMount(() => {
    const box = el?.parentElement;
    if (!box) return;
    const check = (): void => scrollMore(box);
    const ro = typeof ResizeObserver === 'function' ? new ResizeObserver(check) : null;
    // Watch the box (resize, orientation) and its children (content height changes without a box resize).
    const watch = (): void => {
      ro?.observe(box);
      for (const child of Array.from(box.children)) if (child !== el) ro?.observe(child);
    };
    watch();
    check();
    box.addEventListener('scroll', check, { passive: true });
    const mo =
      typeof MutationObserver === 'function'
        ? new MutationObserver(() => {
            watch();
            check();
          })
        : null;
    mo?.observe(box, { subtree: true, childList: true, characterData: true });
    onCleanup(() => {
      box.removeEventListener('scroll', check);
      ro?.disconnect();
      mo?.disconnect();
      delete box.dataset.more;
    });
  });
  return (
    <div ref={el} class="scroll-cue" aria-hidden="true">
      <span class="scroll-cue-pill">
        <Icon name="chevron" size={16} />
      </span>
    </div>
  );
}
