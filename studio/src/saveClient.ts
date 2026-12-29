import type { SavePreview, SaveRequest, SaveResult } from '../../src/studio-api/index';

/** The browser half of the save protocol (S1 architecture §5): the dev server runs the writer. */
export interface SaveClient {
  preview(req: SaveRequest): Promise<SavePreview>;
  save(req: SaveRequest): Promise<SaveResult>;
}

/** The server didn't answer, or answered with an error: nothing was written. */
export class Unreachable extends Error {}

async function post<T>(url: string, body: SaveRequest): Promise<T> {
  let res: Response;
  try {
    res = await fetch(url, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });
  } catch (e) {
    throw new Unreachable(e instanceof Error ? e.message : String(e));
  }
  if (!res.ok) throw new Unreachable(`${res.status} ${res.statusText}`);
  return (await res.json()) as T;
}

export const httpSaveClient: SaveClient = {
  preview: (req) => post<SavePreview>('/save/preview', req),
  save: (req) => post<SaveResult>('/save', req),
};
