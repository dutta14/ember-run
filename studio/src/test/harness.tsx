import { createRoot, type JSX } from 'solid-js';
import { render } from '@solidjs/testing-library';
import { StudioContext } from '../context';
import type { SaveClient } from '../saveClient';
import { createStudio, type Studio } from '../store';
import { allTunables, saved, setValue, type SavePreview, type SaveRequest, type SaveResult } from '../../../src/studio-api/index';

/** A save client that answers every request with `answer` (or throws it), recording what it was asked. */
export function fakeClient(answer: (req: SaveRequest, kind: 'preview' | 'save') => SavePreview | SaveResult | Error): SaveClient & { calls: { kind: string; req: SaveRequest }[] } {
  const calls: { kind: string; req: SaveRequest }[] = [];
  const run = <T,>(kind: 'preview' | 'save', req: SaveRequest): Promise<T> => {
    calls.push({ kind, req });
    const a = answer(req, kind);
    return a instanceof Error ? Promise.reject(a) : Promise.resolve(a as T);
  };
  return { calls, preview: (req) => run('preview', req), save: (req) => run('save', req) };
}

/** A clean preview of `req` (one fake line per change). */
export function okPreview(req: SaveRequest, written = false): SaveResult {
  return {
    ok: true,
    written,
    conflicts: [],
    refused: [],
    files: [{ path: 'src/config/look/actors/fox.ts', lines: req.changes.map((c, i) => ({ key: c.key, line: 10 + i, before: `${c.from}`, after: `${c.to}` })) }],
  };
}

let clock = 0;
const ORIGINAL = Object.fromEntries(allTunables().map((tu) => [tu.key, tu.savedValue]));

/** A store in its own root, with a manual clock; `dispose` ends it. */
export function makeStudio(client: SaveClient = fakeClient((r) => okPreview(r))): { s: Studio; dispose: () => void; tick: (ms: number) => void } {
  return createRoot((dispose) => {
    const s = createStudio({ client, storage: null, now: () => clock, reducedMotion: () => false });
    const end = (): void => {
      dispose();
      // The live config and the saved values are module state; put both back so the next store starts clean.
      for (const [k, v] of Object.entries(ORIGINAL)) void setValue(k, v);
      void saved(ORIGINAL);
    };
    return { s, dispose: end, tick: (ms: number) => void (clock += ms) };
  });
}

export function renderWith(s: Studio, ui: () => JSX.Element): ReturnType<typeof render> {
  return render(() => <StudioContext.Provider value={s}>{ui()}</StudioContext.Provider>);
}
