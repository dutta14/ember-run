// @vitest-environment node
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { buildFixture, FIXTURES } from './make-fixtures';
import { validateRepo } from './validate';

const ROOT = join(__dirname, '../..');
const IDS = Object.keys(FIXTURES);

describe('assets:fixtures', () => {
  it('builds byte-identical files on every run', async () => {
    for (const id of IDS) expect(await buildFixture(id), id).toEqual(await buildFixture(id));
  });

  it('every committed fixture is exactly what the generator writes (re-running leaves git clean)', async () => {
    const committed = IDS.filter((id) => existsSync(join(ROOT, `content/fixtures/${FIXTURES[id]?.type}/${id}.json`)));
    expect(committed).toContain('test-quadruped');
    for (const id of committed) for (const [path, bytes] of Object.entries(await buildFixture(id))) expect(new Uint8Array(readFileSync(join(ROOT, path))), path).toEqual(bytes);
  });

  it('every fixture passes the contract check', async () => {
    const json: Record<string, string> = {};
    const glbs: Record<string, Uint8Array> = {};
    for (const id of IDS)
      for (const [path, bytes] of Object.entries(await buildFixture(id))) {
        if (path.endsWith('.json')) json[path] = new TextDecoder().decode(bytes);
        else glbs[path] = bytes;
      }
    expect((await validateRepo(json, glbs)).problems).toEqual([]);
  });
});
