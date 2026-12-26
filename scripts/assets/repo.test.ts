// @vitest-environment node
import { mkdirSync, rmSync, symlinkSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { isMain, ROOT } from './repo';

const LINKS = join(ROOT, 'node_modules/.cache/repo-test');

describe('isMain', () => {
  afterAll(() => rmSync(LINKS, { recursive: true, force: true }));

  it('recognises the script when Node is started through a symlinked path', () => {
    mkdirSync(LINKS, { recursive: true });
    const link = join(LINKS, `scripts-${process.pid}`);
    symlinkSync(join(ROOT, 'scripts'), link, 'dir');
    const url = pathToFileURL(join(ROOT, 'scripts/assets/validate.ts')).href;
    expect(isMain(url, join(link, 'assets/validate.ts'))).toBe(true);
    expect(isMain(url, join(link, 'assets/checks.ts'))).toBe(false);
    expect(isMain(url, undefined)).toBe(false);
  });
});
