import { createEffect, createSignal, on, onCleanup, type JSX } from 'solid-js';

export interface AnnouncerProps {
  announcement: { id: number; text: string };
}

/** Delay between clearing the live region and setting the new text, so a repeat is re-read. */
const RESET_MS = 50;

/**
 * The single polite live region. Queueing/merging/priority happen in game/feedback;
 * this only clears and re-sets the text after a short timer so repeats are re-read.
 * A timer, not the next animation frame: on a slow or stalled frame the next queued
 * message could otherwise arrive first and cancel this one before it was ever read.
 */
export function Announcer(props: AnnouncerProps): JSX.Element {
  const [text, setText] = createSignal('');
  let timer: ReturnType<typeof setTimeout> | undefined;
  createEffect(
    on(
      () => props.announcement.id,
      () => {
        const next = props.announcement.text;
        setText('');
        clearTimeout(timer);
        timer = setTimeout(() => setText(next), RESET_MS);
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
