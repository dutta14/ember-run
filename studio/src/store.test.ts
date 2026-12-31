import { afterEach, describe, expect, it } from 'vitest';
import { createRoot } from 'solid-js';
import { Unreachable } from './saveClient';
import { fakeClient, makeStudio, okPreview } from './test/harness';
import { HISTORY_LIMIT } from './history';
import { createStudio } from './store';

const KEY = 'foxLook.FOX_TAIL_SEG';
const SHARED = 'actorArt.MOTION.fox.crouchMax';

let end: (() => void) | undefined;
afterEach(() => end?.());

function studio(client?: Parameters<typeof makeStudio>[0]): ReturnType<typeof makeStudio> {
  const h = makeStudio(client);
  end = h.dispose;
  h.s.pickAnimal('fox');
  return h;
}

describe('undo and redo', () => {
  it('starts with nothing to undo or redo', () => {
    const { s } = studio();
    expect(s.undoLabel()).toBeNull();
    expect(s.redoLabel()).toBeNull();
  });

  it('undoes an edit back to the value before it and redoes it', () => {
    const { s } = studio();
    s.commit(KEY, 0.042, 0.06);
    expect(s.values.live[KEY]).toBe(0.06);
    expect(s.undoLabel()).toBe('Undo: Fox, Tail segment length');
    s.undo();
    expect(s.values.live[KEY]).toBe(0.042);
    expect(s.isChanged(KEY)).toBe(false);
    expect(s.redoLabel()).toBe('Redo: Fox, Tail segment length');
    s.redo();
    expect(s.values.live[KEY]).toBe(0.06);
  });

  it('names a shared value as shared instead of by animal', () => {
    const { s } = studio();
    s.commit(SHARED, 0.075, 0.1);
    expect(s.undoLabel()).toBe('Undo: Most crouch when running (shared)');
  });

  it('treats a slider drag (many previews, one commit on release) as one step', () => {
    const { s } = studio();
    for (const v of [0.045, 0.05, 0.055]) s.preview(KEY, v);
    s.commit(KEY, 0.042, 0.06);
    s.undo();
    expect(s.values.live[KEY]).toBe(0.042);
    expect(s.undoLabel()).toBeNull();
  });

  it('merges keyboard nudges on one row within the nudge window, and not after it', () => {
    const { s, tick } = studio();
    s.commit(KEY, 0.042, 0.043, KEY);
    tick(200);
    s.commit(KEY, 0.043, 0.044, KEY);
    tick(5000);
    s.commit(KEY, 0.044, 0.045, KEY);
    s.undo();
    expect(s.values.live[KEY]).toBe(0.044);
    s.undo();
    expect(s.values.live[KEY]).toBe(0.042);
    expect(s.undoLabel()).toBeNull();
  });

  it(`keeps only the last ${HISTORY_LIMIT} steps`, () => {
    const { s, tick } = studio();
    for (let i = 1; i <= HISTORY_LIMIT + 5; i++) {
      tick(2000);
      s.commit(KEY, 0.042 + (i - 1) / 1e4, 0.042 + i / 1e4);
    }
    let n = 0;
    while (s.undoLabel()) {
      s.undo();
      n++;
    }
    expect(n).toBe(HISTORY_LIMIT);
    expect(s.values.live[KEY]).toBeCloseTo(0.042 + 5 / 1e4, 9);
  });

  it('clears redo when a new edit is made', () => {
    const { s } = studio();
    s.commit(KEY, 0.042, 0.06);
    s.undo();
    s.commit(KEY, 0.042, 0.05);
    expect(s.redoLabel()).toBeNull();
  });

  it('makes reset-to-saved an undoable step', () => {
    const { s } = studio();
    s.commit(KEY, 0.042, 0.06);
    s.reset(KEY);
    expect(s.values.live[KEY]).toBe(0.042);
    s.undo();
    expect(s.values.live[KEY]).toBe(0.06);
    s.redo();
    expect(s.values.live[KEY]).toBe(0.042);
  });

  it('undoes an edit to another animal after the picked animal changed', () => {
    const { s } = studio();
    const RABBIT = 'followerMotion.rabbit.scale';
    s.commit(KEY, 0.042, 0.06);
    s.pickAnimal('rabbit');
    const size = s.values.live[RABBIT] ?? 0;
    s.commit(RABBIT, size, size * 1.5);
    s.undo();
    s.undo();
    expect(s.values.live[RABBIT]).toBe(size);
    expect(s.values.live[KEY]).toBe(0.042);
  });

  it('undoes and redoes a parent owl edit by name after switching to another animal, with a Show action back to it', () => {
    const { s } = studio();
    const TIP = 'actorArt.OWL_WING.tip';
    s.pickAnimal('parentOwl');
    const was = s.values.live[TIP] ?? 0;
    s.commit(TIP, was, 0x123456);
    s.pickAnimal('fox');
    expect(s.undoLabel()).toBe('Undo: Parent owl, Wing feather tips');
    s.undo();
    expect(s.values.live[TIP]).toBe(was);
    expect(s.redoLabel()).toBe('Redo: Parent owl, Wing feather tips');
    const toast = s.toasts[s.toasts.length - 1];
    expect(toast?.text).toBe('Undone: Wing feather tips, Parent owl');
    expect(toast?.action?.label).toBe('Show');
    toast?.action?.run();
    expect(s.view.animal).toBe('parentOwl');
    expect(s.view.state).toBe('swoop');
    s.redo();
    expect(s.values.live[TIP]).toBe(0x123456);
  });

  it('undoes edits across Owlet and Parent owl in order, naming a shared swoop value as shared', () => {
    const { s } = studio();
    const PICK = 'owlMotion.PICK_S';
    const BEAT = 'owlMotion.BEAT_S';
    s.pickAnimal('owlet');
    s.pickState('pickedUp');
    const pick = s.values.live[PICK] ?? 0;
    s.commit(PICK, pick, pick + 0.1);
    s.pickAnimal('parentOwl');
    const beat = s.values.live[BEAT] ?? 0;
    s.commit(BEAT, beat, beat + 0.1);
    expect(s.undoLabel()).toBe('Undo: Parent owl, Wingbeat length');
    s.undo();
    expect(s.values.live[BEAT]).toBe(beat);
    expect(s.undoLabel()).toBe('Undo: Pickup moment (shared)');
    s.undo();
    expect(s.values.live[PICK]).toBe(pick);
    expect(s.isChanged(PICK)).toBe(false);
  });

  it('refuses edits to a read-only value', () => {
    const { s } = studio();
    const ro = 'actorArt.MOTION.fox.nod';
    const before = s.values.live[ro];
    s.commit(ro, before ?? 0, 1);
    expect(s.values.live[ro]).toBe(before);
    expect(s.undoLabel()).toBeNull();
  });
});

describe('save', () => {
  it('opens the preview with every change and its file lines', async () => {
    const client = fakeClient((r) => okPreview(r));
    const { s } = studio(client);
    s.commit(KEY, 0.042, 0.06);
    await s.openSave();
    const d = s.dialog();
    expect(d?.kind).toBe('preview');
    expect(client.calls).toEqual([{ kind: 'preview', req: { changes: [{ key: KEY, from: 0.042, to: 0.06 }] } }]);
  });

  it('does not call the server when nothing changed', async () => {
    const client = fakeClient((r) => okPreview(r));
    const { s } = studio(client);
    await s.openSave();
    expect(client.calls).toHaveLength(0);
    expect(s.dialog()).toBeNull();
  });

  it('after a save the value is saved, the dialog closes and the state reads saved', async () => {
    const { s } = studio(fakeClient((r, kind) => okPreview(r, kind === 'save')));
    s.commit(KEY, 0.042, 0.06);
    await s.openSave();
    await s.confirmSave();
    expect(s.dialog()).toBeNull();
    expect(s.isChanged(KEY)).toBe(false);
    expect(s.values.saved[KEY]).toBe(0.06);
    expect(s.saveState()).toBe('saved');
  });

  it('opens the unreachable view when the server is down, keeping every change', async () => {
    const { s } = studio(fakeClient(() => new Unreachable('down')));
    s.commit(KEY, 0.042, 0.06);
    await s.openSave();
    expect(s.dialog()).toEqual({ kind: 'unreachable', n: 1, busy: false });
    expect(s.saveState()).toBe('failed');
    expect(s.isChanged(KEY)).toBe(true);
  });

  it('retries after the server comes back and reaches the preview', async () => {
    let down = true;
    const { s } = studio(fakeClient((r) => (down ? new TypeError('fetch failed') : okPreview(r))));
    s.commit(KEY, 0.042, 0.06);
    await s.openSave();
    down = false;
    await s.retrySave();
    expect(s.dialog()?.kind).toBe('preview');
  });

  it('opens the conflict view when the file changed, and "Use the file\'s" takes the file value as live and saved', async () => {
    let first = true;
    const { s } = studio(
      fakeClient((r) => {
        if (!first) return okPreview(r);
        first = false;
        return { ...okPreview(r), ok: false, files: [], conflicts: [{ key: KEY, expected: 0.042, found: 0.05 }] };
      }),
    );
    s.commit(KEY, 0.042, 0.06);
    await s.openSave();
    expect(s.dialog()?.kind).toBe('conflict');
    s.chooseConflict(KEY, 'file');
    await s.resolveConflicts();
    expect(s.values.live[KEY]).toBe(0.05);
    expect(s.values.saved[KEY]).toBe(0.05);
    expect(s.isChanged(KEY)).toBe(false);
    expect(s.undoLabel()).toBe("Undo: use the file's values");
  });

  it('"Keep mine" keeps the edit and previews it against the file value', async () => {
    let first = true;
    const client = fakeClient((r) => {
      if (!first) return okPreview(r);
      first = false;
      return { ...okPreview(r), ok: false, files: [], conflicts: [{ key: KEY, expected: 0.042, found: 0.05 }] };
    });
    const { s } = studio(client);
    s.commit(KEY, 0.042, 0.06);
    await s.openSave();
    s.chooseConflict(KEY, 'mine');
    await s.resolveConflicts();
    expect(s.dialog()?.kind).toBe('preview');
    expect(client.calls[1]?.req.changes).toEqual([{ key: KEY, from: 0.05, to: 0.06 }]);
  });

  it('does not leave the conflict view until every value has a choice', async () => {
    const { s } = studio(fakeClient((r) => ({ ...okPreview(r), ok: false, files: [], conflicts: [{ key: KEY, expected: 0.042, found: 0.05 }] })));
    s.commit(KEY, 0.042, 0.06);
    await s.openSave();
    await s.resolveConflicts();
    expect(s.dialog()?.kind).toBe('conflict');
  });

  it('blocks edits and closing while saving', async () => {
    let release: (() => void) | undefined;
    const { s } = studio({
      preview: (r) => Promise.resolve(okPreview(r)),
      save: (r) => new Promise((res) => (release = () => res(okPreview(r, true)))),
    });
    s.commit(KEY, 0.042, 0.06);
    await s.openSave();
    const saving = s.confirmSave();
    expect(s.saveState()).toBe('saving');
    s.commit(KEY, 0.06, 0.07);
    s.closeDialog();
    expect(s.values.live[KEY]).toBe(0.06);
    expect(s.dialog()?.kind).toBe('preview');
    release?.();
    await saving;
    expect(s.saveState()).toBe('saved');
  });
});

describe('remembered view', () => {
  const restore = (stored: object): { animal: string | null; state: string } =>
    createRoot((dispose) => {
      const storage = { getItem: () => JSON.stringify(stored), setItem: () => {} };
      const s = createStudio({ client: fakeClient((r) => okPreview(r)), storage, reducedMotion: () => false });
      const out = { animal: s.view.animal, state: s.view.state };
      dispose();
      return out;
    });

  it('keeps a remembered state the remembered animal can play', () => {
    expect(restore({ animal: 'owlet', state: 'pickedUp' })).toEqual({ animal: 'owlet', state: 'pickedUp' });
  });

  it("opens the remembered animal's first state when its remembered state isn't one it plays", () => {
    expect(restore({ animal: 'parentOwl', state: 'run' })).toEqual({ animal: 'parentOwl', state: 'swoop' });
  });
});

describe('switching owls', () => {
  it('opens Picked up when going from Parent owl to Owlet', () => {
    const { s } = studio();
    s.pickAnimal('parentOwl');
    s.pickAnimal('owlet');
    expect(s.view.state).toBe('pickedUp');
  });

  it('opens Swoop when going from Owlet Picked up to Parent owl, and keeps a state both share otherwise', () => {
    const { s } = studio();
    s.pickAnimal('owlet');
    s.pickState('pickedUp');
    s.pickAnimal('parentOwl');
    expect(s.view.state).toBe('swoop');
    s.pickAnimal('fox');
    expect(s.view.state).toBe('run');
    s.pickAnimal('owlet');
    expect(s.view.state).toBe('run');
  });
});
