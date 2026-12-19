import { createEffect, createSignal, on, onCleanup, type JSX } from 'solid-js';

export interface AnnouncerProps {
  announcement: { id: number; text: string };
}

/**
 * The single polite live region. Queueing/merging/priority happen in game/feedback;
 * this only clears and re-sets the text on the next frame so repeats are re-read.
 */
export function Announcer(props: AnnouncerProps): JSX.Element {
  const [text, setText] = createSignal('');
  let raf = 0;
  const schedule = (fn: () => void): number =>
    typeof requestAnimationFrame === 'function' ? requestAnimationFrame(fn) : (setTimeout(fn, 16) as unknown as number);
  createEffect(
    on(
      () => props.announcement.id,
      () => {
        const next = props.announcement.text;
        setText('');
        if (typeof cancelAnimationFrame === 'function') cancelAnimationFrame(raf);
        raf = schedule(() => setText(next));
      },
      { defer: true },
    ),
  );
  onCleanup(() => {
    if (typeof cancelAnimationFrame === 'function') cancelAnimationFrame(raf);
  });
  return (
    <div class="sr-only" role="status" aria-live="polite" aria-atomic="true">
      {text()}
    </div>
  );
}
