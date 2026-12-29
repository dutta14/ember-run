import { afterEach, describe, expect, it } from 'vitest';
import { cycleZone, focusables } from './focus';

afterEach(() => {
  document.body.innerHTML = '';
});

/** Top bar, a strip that can't take focus (display:none in a browser), an empty zone, then a list with a roving stop. */
function zones(): { save: HTMLButtonElement; deer: HTMLButtonElement; strip: HTMLButtonElement } {
  document.body.innerHTML = `
    <header data-zone><button id="save">Save…</button></header>
    <div data-zone><button id="strip">Show animals</button></div>
    <div data-zone aria-live="polite"></div>
    <section data-zone>
      <div role="radiogroup" data-zone-land>
        <button role="radio" tabindex="-1" id="fox">Fox</button>
        <button role="radio" tabindex="0" aria-checked="true" id="deer">Deer</button>
      </div>
    </section>`;
  const get = <T extends HTMLElement>(id: string): T => document.getElementById(id) as T;
  const strip = get<HTMLButtonElement>('strip');
  // jsdom has no layout: stand in for a browser refusing focus on an element that isn't rendered.
  strip.focus = (): void => undefined;
  return { save: get('save'), deer: get('deer'), strip };
}

describe('F6 zones', () => {
  it('skips a zone that cannot take focus and an empty one, landing on the selected item of the next list', () => {
    const { save, deer } = zones();
    save.focus();
    cycleZone(1);
    expect(document.activeElement).toBe(deer);
  });

  it('goes back with Shift+F6 past the same zones to the top bar', () => {
    const { save, deer } = zones();
    deer.focus();
    cycleZone(-1);
    expect(document.activeElement).toBe(save);
  });

  it('leaves roving-tabindex items that are not the stop out of the Tab order', () => {
    zones();
    expect(focusables(document.body).map((el) => el.id)).toEqual(['save', 'strip', 'deer']);
  });
});
