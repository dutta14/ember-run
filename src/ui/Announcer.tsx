import { createEffect, createSignal, on, onCleanup, type JSX } from 'solid-js';

export interface AnnouncerProps {
  announcement: { id: number; text: string };
}

/** Delay between clearing the live region and setting the new text, so a repeat is re-read. */
const RESET_MS = 50;

/**
 * The single polite live region. Queueing/merging/priority happen in game/feedback;
 * this only clears and re-sets the text after a short timer so repeats are re-read.
 * A timer, not the next animation frame, and messages that arrive while one is still
 * pending wait their turn: on a slow or stalled frame the next message can arrive before
 * the timer fires, and replacing the pending one would mean it is never read.
 */
export function Announcer(props: AnnouncerProps): JSX.Element {
  const [text, setText] = createSignal('');
  const pending: string[] = [];
  let timer: ReturnType<typeof setTimeout> | undefined;
  const show = (): void => {
    timer = undefined;
    const next = pending.shift();
    if (next === undefined) return;
    setText(next);
    if (pending.length > 0) timer = setTimeout(clearThenShow, RESET_MS);
  };
  const clearThenShow = (): void => {
    setText('');
    timer = setTimeout(show, RESET_MS);
  };
  createEffect(
    on(
      () => props.announcement.id,
      () => {
        pending.push(props.announcement.text);
        if (timer === undefined) clearThenShow();
      },
      { defer: true },
    ),
  );
  onCleanup(() => clearTimeout(timer));
  return (
    <div class="sr-only" role="status" aria-live="polite" aria-atomic="true">
      {text()}
    </div>
  );
}
