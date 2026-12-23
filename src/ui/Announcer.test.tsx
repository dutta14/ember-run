import { afterEach, describe, expect, it, vi } from 'vitest';
import { render, screen, waitFor } from '@solidjs/testing-library';
import { createAppStore } from './store';
import { Announcer } from './Announcer';

describe('Announcer', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('reads an announcement even while no animation frame arrives (a stalled or very slow frame)', async () => {
    vi.stubGlobal('requestAnimationFrame', () => 0);
    const [state, setState] = createAppStore();
    render(() => <Announcer announcement={state.announcement} />);
    const region = screen.getByRole('status');
    setState('announcement', { id: 1, text: 'Sparks jumped the gap!' });
    await waitFor(() => expect(region).toHaveTextContent('Sparks jumped the gap!'));
  });

  it('reads every announcement in order when the next arrives before the previous one is shown', () => {
    vi.useFakeTimers();
    try {
      const [state, setState] = createAppStore();
      render(() => <Announcer announcement={state.announcement} />);
      const region = screen.getByRole('status');
      setState('announcement', { id: 1, text: 'Sparks jumped the gap!' });
      setState('announcement', { id: 2, text: 'Glowing ember ahead' });
      const read: string[] = [];
      for (let i = 0; i < 6; i++) {
        vi.advanceTimersByTime(50);
        const t = region.textContent ?? '';
        if (t && read[read.length - 1] !== t) read.push(t);
      }
      expect(read).toEqual(['Sparks jumped the gap!', 'Glowing ember ahead']);
    } finally {
      vi.useRealTimers();
    }
  });

  it('reads new announcements through a single polite live region', async () => {
    const [state, setState] = createAppStore();
    render(() => <Announcer announcement={state.announcement} />);
    const region = screen.getByRole('status');
    expect(region).toHaveAttribute('aria-live', 'polite');
    setState('announcement', { id: 1, text: 'Rabbit joined' });
    await waitFor(() => expect(region).toHaveTextContent('Rabbit joined'));
  });

  it('re-reads an identical message when it is announced again', async () => {
    const [state, setState] = createAppStore();
    render(() => <Announcer announcement={state.announcement} />);
    const region = screen.getByRole('status');
    setState('announcement', { id: 1, text: 'Too hot' });
    await waitFor(() => expect(region).toHaveTextContent('Too hot'));
    setState('announcement', { id: 2, text: 'Too hot' });
    expect(region).toHaveTextContent('');
    await waitFor(() => expect(region).toHaveTextContent('Too hot'));
  });
});
