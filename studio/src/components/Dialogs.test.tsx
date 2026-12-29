import { afterEach, describe, expect, it } from 'vitest';
import { fireEvent, screen, waitFor, within } from '@solidjs/testing-library';
import { Dialogs } from './Dialogs';
import { TopBar } from './TopBar';
import { Unreachable } from '../saveClient';
import { fakeClient, makeStudio, okPreview, renderWith } from '../test/harness';
import type { Studio } from '../store';
import type { SavePreview, SaveRequest } from '../../../src/studio-api/index';

const KEY = 'foxLook.FOX_TAIL_SEG';
let end: (() => void) | undefined;
afterEach(() => end?.());

/** The top bar (Save… is the opener) and the dialogs, with one unsaved change. */
function setup(answer: (req: SaveRequest, kind: 'preview' | 'save') => SavePreview | Error): { s: Studio; save: HTMLElement } {
  const h = makeStudio(fakeClient(answer));
  end = h.dispose;
  h.s.pickAnimal('fox');
  h.s.commit(KEY, 0.042, 0.05);
  renderWith(h.s, () => (
    <>
      <TopBar onKeys={() => undefined} />
      <Dialogs opener={() => document.querySelector<HTMLElement>('[data-save-button]')} />
    </>
  ));
  return { s: h.s, save: screen.getByRole('button', { name: 'Save…' }) };
}

async function openFrom(save: HTMLElement): Promise<HTMLElement> {
  save.focus();
  fireEvent.click(save);
  await waitFor(() => expect(document.querySelector('.st-dialog')).not.toBeNull());
  return document.querySelector<HTMLElement>('.st-dialog') as HTMLElement;
}

describe('save preview', () => {
  it('lists the change with saved → new and shows the code change on request', async () => {
    const { save } = setup((r) => okPreview(r));
    const dlg = await openFrom(save);
    expect(within(dlg).getByRole('heading', { name: 'Save 1 change' })).toBeInTheDocument();
    const row = within(dlg).getByRole('row', { name: /Tail segment length/ });
    expect(row).toHaveTextContent('Fox');
    expect(row).toHaveTextContent('0.0420');
    expect(row).toHaveTextContent('0.0500');
    expect(within(dlg).getByText('Show the code change')).toBeInTheDocument();
    expect(dlg.querySelector('.st-diff__key')).toHaveTextContent(`src/config/look/actors/fox.ts:10 · ${KEY}`);
    expect(dlg.querySelector('.st-diff__add')).toHaveTextContent('+ 0.05');
  });

  it('puts focus on the confirm button, keeps Tab and F6 inside, and returns focus to Save… on Escape', async () => {
    const { save } = setup((r) => okPreview(r));
    const dlg = await openFrom(save);
    const confirm = within(dlg).getByRole('button', { name: 'Save 1 change' });
    expect(document.activeElement).toBe(confirm);
    // Tab from the last control wraps to the first; Shift+Tab from the first wraps to the last.
    fireEvent.keyDown(confirm, { key: 'Tab' });
    const first = document.activeElement as HTMLElement;
    expect(dlg.contains(first)).toBe(true);
    fireEvent.keyDown(first, { key: 'Tab', shiftKey: true });
    expect(document.activeElement).toBe(confirm);
    const f6 = fireEvent.keyDown(confirm, { key: 'F6' });
    expect(f6).toBe(false);
    expect(document.activeElement).toBe(confirm);
    fireEvent.keyDown(confirm, { key: 'Escape' });
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    await waitFor(() => expect(document.activeElement).toBe(save));
  });

  it('closes on success and announces it', async () => {
    const { s, save } = setup((r, kind) => okPreview(r, kind === 'save'));
    const dlg = await openFrom(save);
    fireEvent.click(within(dlg).getByRole('button', { name: 'Save 1 change' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(s.isChanged(KEY)).toBe(false);
    expect(s.polite().text).toMatch(/Saved 1 change/);
  });
});

describe('save failures', () => {
  it('server unreachable: an alert dialog says nothing was saved, keeps the change, and Try again recovers', async () => {
    let down = true;
    const { s, save } = setup((r) => (down ? new Unreachable('down') : okPreview(r)));
    const dlg = await openFrom(save);
    expect(dlg).toHaveAttribute('role', 'alertdialog');
    expect(within(dlg).getByRole('heading')).toHaveTextContent("Couldn't reach the studio's server");
    expect(dlg).toHaveTextContent('Nothing was saved, and your 1 change is still here.');
    expect(document.activeElement).toBe(within(dlg).getByRole('button', { name: 'Try again' }));
    expect(s.isChanged(KEY)).toBe(true);
    down = false;
    fireEvent.click(within(dlg).getByRole('button', { name: 'Try again' }));
    expect(await screen.findByRole('heading', { name: 'Save 1 change' })).toBeInTheDocument();
  });

  it('conflict: shows the loaded, file and own values, and waits for a choice before going back to the preview', async () => {
    let first = true;
    const { save } = setup((r) => {
      if (!first) return okPreview(r);
      first = false;
      return { ok: false, files: [], refused: [], conflicts: [{ key: KEY, expected: 0.042, found: 0.06 }] };
    });
    const dlg = await openFrom(save);
    expect(within(dlg).getByRole('heading')).toHaveTextContent("Some values changed in the game's files");
    const row = within(dlg).getByRole('row', { name: /Tail segment length/ });
    expect(row).toHaveTextContent('0.0420');
    expect(row).toHaveTextContent('0.0600');
    expect(row).toHaveTextContent('0.0500');
    const back = within(dlg).getByRole('button', { name: /Choose for 1 more|Back to preview/ });
    expect(back).toHaveAttribute('aria-disabled', 'true');
    fireEvent.click(within(dlg).getByRole('radio', { name: 'Keep mine' }));
    const ready = within(dlg).getByRole('button', { name: 'Back to preview' });
    expect(ready).not.toHaveAttribute('aria-disabled');
    fireEvent.click(ready);
    expect(await screen.findByRole('heading', { name: 'Save 1 change' })).toBeInTheDocument();
  });
});
