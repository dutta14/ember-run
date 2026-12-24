import { describe, expect, it } from 'vitest';
import { render, waitFor } from '@solidjs/testing-library';
import { createSignal, Show } from 'solid-js';
import { hasMoreBelow, ScrollCue, scrollMore } from './ScrollCue';

/** jsdom has no layout: give the box fixed scroll and client heights. */
function size(el: HTMLElement, scrollHeight: number, clientHeight: number): void {
  Object.defineProperty(el, 'scrollHeight', { configurable: true, value: scrollHeight });
  Object.defineProperty(el, 'clientHeight', { configurable: true, value: clientHeight });
}

function mountCue() {
  const [on, setOn] = createSignal(true);
  let box!: HTMLDivElement;
  render(() => (
    <div ref={box} data-testid="box">
      <div>content</div>
      <Show when={on()}>
        <ScrollCue />
      </Show>
    </div>
  ));
  return { box, cue: box.querySelector('.scroll-cue')!, unmount: () => setOn(false) };
}

describe('scroll cue (M4.96, M96-11)', () => {
  it('shows while more than 8 px of content sits below the fold', () => {
    expect(hasMoreBelow(1000, 600, 0)).toBe(true);
    expect(hasMoreBelow(1000, 600, 391)).toBe(true);
  });

  it('hides within 8 px of the bottom and when the content fits', () => {
    expect(hasMoreBelow(1000, 600, 392)).toBe(false);
    expect(hasMoreBelow(1000, 600, 400)).toBe(false);
    expect(hasMoreBelow(600, 600, 0)).toBe(false);
    expect(hasMoreBelow(605, 600, 0)).toBe(false);
  });

  it('marks its scroll box from the first render and updates it when the box is scrolled', () => {
    const { box } = mountCue();
    expect(box.dataset.more).toBe('false');
    size(box, 1000, 600);
    box.dispatchEvent(new Event('scroll'));
    expect(box.dataset.more).toBe('true');
    box.scrollTop = 395;
    box.dispatchEvent(new Event('scroll'));
    expect(box.dataset.more).toBe('false');
    box.scrollTop = 100;
    box.dispatchEvent(new Event('scroll'));
    expect(box.dataset.more).toBe('true');
  });

  it('re-checks when content inside the box changes without a scroll (e.g. a note appears)', async () => {
    const { box } = mountCue();
    size(box, 900, 600);
    box.firstElementChild!.appendChild(document.createElement('p'));
    await waitFor(() => expect(box.dataset.more).toBe('true'));
  });

  it('is hidden from assistive tech and has nothing focusable', () => {
    const { cue } = mountCue();
    expect(cue).toHaveAttribute('aria-hidden', 'true');
    expect(cue.querySelector('button, a, input, [tabindex]')).toBeNull();
  });

  it('removes the mark from the box when it unmounts, so a reused box shows no stale fade', () => {
    const { box, unmount } = mountCue();
    size(box, 1000, 600);
    box.dispatchEvent(new Event('scroll'));
    unmount();
    expect(box.dataset.more).toBeUndefined();
  });

  it('marks the container and updates the mark when the scroll position changes', () => {
    const el = document.createElement('div');
    Object.defineProperty(el, 'scrollHeight', { value: 1000 });
    Object.defineProperty(el, 'clientHeight', { value: 600 });
    scrollMore(el);
    expect(el.dataset.more).toBe('true');
    Object.defineProperty(el, 'scrollTop', { value: 400 });
    scrollMore(el);
    expect(el.dataset.more).toBe('false');
  });
});
