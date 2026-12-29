// @vitest-environment node
import { createServer, request, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { SaveRequest } from '../src/studio-api/saveTypes';
import { MAX_BODY, saveMiddleware } from './saveServer';

type SaveModule = typeof import('../src/studio-api/save.node');

const calls: { kind: 'preview' | 'save'; req: SaveRequest }[] = [];
const written: string[][] = [];
const empty = { ok: true, files: [{ path: 'src/config/look/actors/fox.ts', lines: [] }], conflicts: [], refused: [] };
const writer = {
  previewSave: (req: SaveRequest) => (calls.push({ kind: 'preview', req }), empty),
  save: (req: SaveRequest) => (calls.push({ kind: 'save', req }), { ...empty, written: true }),
} as unknown as SaveModule;

let server: Server;
let port = 0;

beforeAll(async () => {
  const mw = saveMiddleware(async () => writer, '/repo', (p) => written.push(p));
  server = createServer((req, res) => void mw(req, res, () => ((res.statusCode = 404), res.end())));
  await new Promise<void>((r) => server.listen(0, '127.0.0.1', r));
  port = (server.address() as AddressInfo).port;
});

afterAll(() => new Promise<void>((r) => server.close(() => r())));

const BODY = JSON.stringify({ changes: [{ key: 'foxLook.FOX_TAIL_SEG', from: 0.042, to: 0.05 }] });

function post(path: string, headers: Record<string, string>, body = BODY): Promise<{ status: number; body: string }> {
  return new Promise((resolve, reject) => {
    const r = request({ host: '127.0.0.1', port, path, method: 'POST', headers }, (res) => {
      let text = '';
      res.setEncoding('utf8');
      res.on('data', (c: string) => (text += c));
      res.on('end', () => resolve({ status: res.statusCode ?? 0, body: text }));
    });
    r.on('error', reject);
    r.end(body);
  });
}

const json = { 'content-type': 'application/json' };
const own = (): Record<string, string> => ({ ...json, origin: `http://localhost:${port}` });

describe('save endpoints', () => {
  it('serves the studio page: own origin, JSON', async () => {
    calls.length = 0;
    written.length = 0;
    expect((await post('/save/preview', own())).status).toBe(200);
    expect((await post('/save', { ...json, origin: `http://127.0.0.1:${port}` })).status).toBe(200);
    expect(calls.map((c) => c.kind)).toEqual(['preview', 'save']);
    expect(written).toEqual([['src/config/look/actors/fox.ts']]);
  });

  it('accepts Sec-Fetch-Site same-origin when no Origin is sent', async () => {
    expect((await post('/save/preview', { ...json, 'sec-fetch-site': 'same-origin' })).status).toBe(200);
  });

  it('refuses another origin, even one naming this port, with 403 and writes nothing', async () => {
    calls.length = 0;
    for (const origin of ['https://evil.example', `http://evil.example:${port}`, `http://localhost:${port + 1}`, 'null']) {
      expect((await post('/save', { ...json, origin })).status, origin).toBe(403);
    }
    expect(calls).toEqual([]);
  });

  it('refuses a cross-site or unproven request without an Origin (403)', async () => {
    expect((await post('/save', { ...json, 'sec-fetch-site': 'cross-site' })).status).toBe(403);
    expect((await post('/save', { ...json, 'sec-fetch-site': 'same-site' })).status).toBe(403);
    expect((await post('/save', json)).status).toBe(403);
  });

  it('refuses a body that is not JSON (415), so a cross-site page cannot skip the preflight', async () => {
    calls.length = 0;
    for (const type of ['text/plain', 'application/x-www-form-urlencoded', 'multipart/form-data; boundary=x']) {
      expect((await post('/save', { ...own(), 'content-type': type })).status, type).toBe(415);
    }
    expect((await post('/save', { origin: `http://localhost:${port}` })).status).toBe(415);
    expect((await post('/save', { ...own(), 'content-type': 'application/json; charset=utf-8' })).status).toBe(200);
    expect(calls).toHaveLength(1);
  });

  it('refuses a body over 1 MB (413), by its length header or by what arrives', async () => {
    calls.length = 0;
    const big = JSON.stringify({ changes: [], pad: 'x'.repeat(MAX_BODY) });
    expect((await post('/save', own(), big)).status).toBe(413);
    expect((await post('/save', { ...own(), 'transfer-encoding': 'chunked' }, big)).status).toBe(413);
    expect(calls).toEqual([]);
  });

  it('refuses a malformed request (400) and passes other routes on', async () => {
    expect((await post('/save', own(), '{"changes":[{"key":1}]}')).status).toBe(400);
    expect((await post('/other', own())).status).toBe(404);
  });
});
