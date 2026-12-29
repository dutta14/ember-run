import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, screen, within } from '@solidjs/testing-library';
import { App } from './App';
import { t } from './copy';
import { makeStudio, renderWith } from './test/harness';
import type { Studio } from './store';

// No WebGL in jsdom: the viewport shows its error state, which these tests don't look at.
vi.mock('../../src/studio-api/index', async (load) => ({
  ...(await load<typeof import('../../src/studio-api/index')>()),
  createStage: () => Promise.reject(new Error('no WebGL in jsdom')),
}));

const KEY = 'foxLook.FOX_TAIL_SEG';
let end: (() => void) | undefined;
beforeEach(() => {
  vi.stubGlobal(
    'ResizeObserver',
    class {
      observe(): void {}
      disconnect(): void {}
    },
  );
});
afterEach(() => {
  end?.();
  vi.unstubAllGlobals();
});

function setup(): Studio {
  const h = makeStudio();
  end = h.dispose;
  h.s.pickAnimal('fox');
  renderWith(h.s, () => <App />);
  return h.s;
}

describe('studio shell', () => {
  it('asks before leaving only while there are unsaved changes', () => {
    const s = setup();
    const quiet = new Event('beforeunload', { cancelable: true });
    window.dispatchEvent(quiet);
    expect(quiet.defaultPrevented).toBe(false);
    s.commit(KEY, 0.042, 0.05);
    const ask = new Event('beforeunload', { cancelable: true });
    window.dispatchEvent(ask);
    expect(ask.defaultPrevented).toBe(true);
  });

  it('runs single-key shortcuts from the page but not while typing in a field', () => {
    const s = setup();
    const loop = s.view.loop;
    fireEvent.keyDown(document.body, { key: 'l' });
    expect(s.view.loop).toBe(!loop);
    fireEvent.keyDown(screen.getByRole('searchbox'), { key: 'l' });
    expect(s.view.loop).toBe(!loop);
  });

  it('undoes with Mod+Z on the page but leaves Mod+Z to a text field being typed in', () => {
    const s = setup();
    s.commit(KEY, 0.042, 0.05);
    fireEvent.keyDown(screen.getByRole('searchbox'), { key: 'z', ctrlKey: true });
    expect(s.values.live[KEY]).toBe(0.05);
    fireEvent.keyDown(document.body, { key: 'z', ctrlKey: true });
    expect(s.values.live[KEY]).toBe(0.042);
  });

  it('hides the app from assistive tech while a dialog is open', () => {
    const s = setup();
    s.setDialog({ kind: 'keys' });
    expect(document.querySelector('.st-app')).toHaveAttribute('aria-hidden', 'true');
    expect(screen.getByRole('dialog')).toBeInTheDocument();
  });

  it('lists the parent owl in the picker with Swoop as its only state, playing once', () => {
    setup();
    fireEvent.click(screen.getByRole('radio', { name: /^Parent owl,/ }));
    const states = within(screen.getByRole('radiogroup', { name: t('studio.states.title') })).getAllByRole('radio');
    expect(states.map((r) => r.getAttribute('aria-label'))).toEqual(['Swoop, Plays once']);
    expect(states[0]).toBeChecked();
  });

  it("lists Picked up among the owlet's states", () => {
    setup();
    fireEvent.click(screen.getByRole('radio', { name: /^Owlet,/ }));
    const states = within(screen.getByRole('radiogroup', { name: t('studio.states.title') }));
    expect(states.getByRole('radio', { name: 'Picked up, Plays once' })).toBeInTheDocument();
  });

  it('shows the S0 empty state for a workspace that is not built yet', () => {
    const s = setup();
    s.setView('workspace', 'cameras');
    expect(screen.queryByRole('searchbox')).toBeNull();
    expect(document.querySelector('canvas')).toBeNull();
    expect(screen.getAllByText(t('studio.example.banner')).length).toBeGreaterThan(0);
  });
});
