import type { IncomingHttpHeaders, IncomingMessage, ServerResponse } from 'node:http';
import type { SaveRequest } from '../src/studio-api/saveTypes';

/**
 * The dev server's save endpoints (S1 architecture §5): `POST /save/preview` (dry run) and `POST /save`, both through
 * `src/studio-api/save.node.ts`. Only the studio's own page may call them (S1 decision 25): a page on another site
 * can POST to localhost, so a request needs the server's own Origin (or `Sec-Fetch-Site: same-origin` when no Origin
 * is sent), a JSON body (which a cross-site page can only send after a CORS preflight this server never answers) and
 * at most `MAX_BODY` bytes.
 */

type SaveModule = typeof import('../src/studio-api/save.node');

export const MAX_BODY = 1024 * 1024;

const LOCAL_HOSTS = ['localhost', '127.0.0.1', '[::1]'];

interface Refusal {
  status: number;
  error: string;
}

/** Why a request must be refused before its body is read, or null. `port` is the port the request arrived on. */
function refusal(h: IncomingHttpHeaders, port: number): Refusal | null {
  const origin = h.origin;
  if (origin !== undefined) {
    if (!LOCAL_HOSTS.some((host) => origin === `http://${host}:${port}`)) return { status: 403, error: 'forbidden: another origin' };
  } else if (h['sec-fetch-site'] !== 'same-origin') {
    return { status: 403, error: 'forbidden: no same-origin proof' };
  }
  const type = (h['content-type'] ?? '').split(';')[0]?.trim().toLowerCase();
  if (type !== 'application/json') return { status: 415, error: 'expected application/json' };
  if (Number(h['content-length'] ?? 0) > MAX_BODY) return { status: 413, error: 'request too large' };
  return null;
}

class TooLarge extends Error {}

function readBody(req: IncomingMessage): Promise<string> {
  return new Promise((resolve, reject) => {
    let body = '';
    req.setEncoding('utf8');
    req.on('data', (c: string) => {
      body += c;
      if (Buffer.byteLength(body) > MAX_BODY) {
        // Stop keeping it, but drain the rest so the 413 still reaches the client.
        req.removeAllListeners('data');
        req.resume();
        reject(new TooLarge());
      }
    });
    req.on('end', () => resolve(body));
    req.on('error', reject);
  });
}

function isRequest(x: unknown): x is SaveRequest {
  if (!x || typeof x !== 'object' || !Array.isArray((x as SaveRequest).changes)) return false;
  return (x as SaveRequest).changes.every((c) => typeof c?.key === 'string' && Number.isFinite(c.from) && Number.isFinite(c.to));
}

/**
 * Connect middleware for the two endpoints. `load` returns the save writer (the dev server loads it fresh per request);
 * `written` hears every file a save wrote, so the server can refresh those modules.
 */
export function saveMiddleware(load: () => Promise<SaveModule>, root: string, written: (paths: string[]) => void = () => {}) {
  return async (req: IncomingMessage, res: ServerResponse, next: () => void): Promise<void> => {
    const url = req.url?.split('?')[0];
    if (req.method !== 'POST' || (url !== '/save/preview' && url !== '/save')) return next();
    res.setHeader('content-type', 'application/json');
    const send = (status: number, body: unknown): void => {
      res.statusCode = status;
      res.end(JSON.stringify(body));
    };
    const no = refusal(req.headers, req.socket.localPort ?? 0);
    if (no) return send(no.status, { error: no.error });
    try {
      const body: unknown = JSON.parse(await readBody(req));
      if (!isRequest(body)) return send(400, { error: 'bad request' });
      const mod = await load();
      if (url === '/save/preview') return send(200, mod.previewSave(body, { root }));
      const out = mod.save(body, { root });
      if (out.written) written(out.files.map((f) => f.path));
      send(200, out);
    } catch (e) {
      if (e instanceof TooLarge) return send(413, { error: 'request too large' });
      if (e instanceof SyntaxError) return send(400, { error: 'bad request' });
      send(500, { error: e instanceof Error ? e.message : String(e) });
    }
  };
}
