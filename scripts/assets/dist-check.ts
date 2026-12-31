/**
 * `npm run dist:check` (M8 criterion 17 as amended by M9.982 decision 59): the production build carries no fixture
 * file, URL or name, and its only `.glb` files are the ones shipped (non-fixture) manifests reference. Vite hashes asset
 * names (`high-BUzAZSfA.glb`), so a `.glb` is matched on its content (SHA-256) against the repo's files, not its name.
 * Runs on Node's built-in TypeScript stripping, like `assets:check`.
 */
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { entryPath } from '../../src/content/schema.ts';
import { contentJson, filesUnder, isMain, ROOT } from './repo.ts';

/** Names that mark fixture content in a build: the fixture folder and every fixture id (`test-*`). */
export const FIXTURE_TEXT = /test-crate|test-quadruped|test-rock|fixtures/;

const sha = (b: Uint8Array): string => createHash('sha256').update(b).digest('hex');

/**
 * The repo's `.glb` files split by who references them: `shipped` (a non-fixture entry's tier file) and `fixtures`
 * (a fixture entry's), each as content hash → repo path.
 */
export function repoGlbs(json: Readonly<Record<string, string>>, read: (path: string) => Uint8Array): { shipped: Map<string, string>; fixtures: Map<string, string> } {
  const shipped = new Map<string, string>();
  const fixtures = new Map<string, string>();
  for (const [path, text] of Object.entries(json)) {
    const at = entryPath(path);
    if (!at) continue;
    let tiers: unknown;
    try {
      tiers = (JSON.parse(text) as { source?: { kind?: string; tiers?: unknown } }).source?.tiers;
    } catch {
      continue; // assets:check names it
    }
    if (!tiers || typeof tiers !== 'object') continue;
    for (const t of Object.values(tiers)) {
      if (typeof t !== 'string') continue;
      const file = `${at.fixture ? 'assets/fixtures' : 'assets'}/${at.folder}/${t}`;
      let bytes: Uint8Array;
      try {
        bytes = read(file);
      } catch {
        continue; // assets:check names a missing tier file
      }
      (at.fixture ? fixtures : shipped).set(sha(bytes), file);
    }
  }
  return { shipped, fixtures };
}

/** Every problem with a build given as files (`dist/**` path → bytes). */
export function checkDist(
  dist: Readonly<Record<string, Uint8Array>>,
  repo: { shipped: ReadonlyMap<string, string>; fixtures: ReadonlyMap<string, string> },
): string[] {
  const out: string[] = [];
  for (const [path, bytes] of Object.entries(dist)) {
    if (path.endsWith('.glb')) {
      const h = sha(bytes);
      const fixture = repo.fixtures.get(h);
      if (fixture) out.push(`${path}: is the fixture ${fixture}`);
      else if (!repo.shipped.has(h)) out.push(`${path}: matches no .glb a shipped manifest references`);
      continue;
    }
    if (/\.(png|jpe?g|webp|ktx2|ogg|mp3|wav|woff2?)$/.test(path)) continue;
    const m = FIXTURE_TEXT.exec(new TextDecoder().decode(bytes));
    if (m) out.push(`${path}: names fixture content ("${m[0]}")`);
  }
  return out;
}

function main(): void {
  const read = (p: string): Uint8Array => new Uint8Array(readFileSync(join(ROOT, p)));
  const files = filesUnder('dist');
  if (files.length === 0) {
    console.log('dist:check: dist/ is empty; run `npm run build` first');
    process.exitCode = 1;
    return;
  }
  const problems = checkDist(Object.fromEntries(files.map((p) => [p, read(p)])), repoGlbs(contentJson(), read));
  for (const p of problems) console.log(p);
  const glbs = files.filter((p) => p.endsWith('.glb')).length;
  console.log(problems.length > 0 ? `dist:check: ${problems.length} problems (M8 criterion 17)` : `dist:check: ${files.length} files, ${glbs} shipped .glb, no fixtures, OK`);
  process.exitCode = problems.length > 0 ? 1 : 0;
}

if (isMain(import.meta.url)) main();
