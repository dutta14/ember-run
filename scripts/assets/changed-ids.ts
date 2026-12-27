/**
 * CI's asset-preview filter (M8 decision 1): `git diff --name-only -z … -- assets content | node
 * scripts/assets/changed-ids.ts` prints the comma-joined ids of the **authored** content entries the changed files
 * belong to. A `.glb` maps to its entry through the manifests' `source.tiers` (the same resolution the runtime uses), so
 * any file layout works; a changed `.glb` or entry that maps to no valid entry is a problem (stderr, exit 1), never a
 * silent "nothing to preview". A changed procedural entry (code, covered by render parity) or audio entry (never
 * authored) is skipped silently (M9 decision 59). Imports no dependency, so it runs before `npm ci`.
 */
import { readFileSync } from 'node:fs';
import { parseManifest } from '../../src/content/manifest.ts';
import { SAFE_ID, validateEntry } from '../../src/content/schema.ts';
import { contentJson, filesUnder, isMain } from './repo.ts';

/**
 * `json`: every `content/**.json` (path → text); `assets`: every file under `assets/`; `changed`: the changed paths.
 * Returns the sorted ids to preview and one line per changed file that maps to none.
 */
export function changedIds(json: Readonly<Record<string, string>>, assets: readonly string[], changed: readonly string[]): { ids: string[]; problems: string[] } {
  const parsed: Record<string, unknown> = {};
  for (const [path, text] of Object.entries(json)) {
    try {
      parsed[`/${path}`] = JSON.parse(text);
    } catch {
      // Left out: if it changed, it's reported below as mapping to no entry.
    }
  }
  const m = parseManifest(parsed, Object.fromEntries(assets.map((p) => [`/${p}`, p])), validateEntry);
  const valid = new Map(m.entries.map((e) => [e.id, e]));
  const byGlb = new Map<string, string>();
  for (const [key, path] of m.urls) byGlb.set(path, key.slice(0, key.lastIndexOf('/')));
  const ids = new Set<string>();
  const problems: string[] = [];
  for (const path of changed) {
    let id: string | undefined;
    if (path.startsWith('content/') && path.endsWith('.json')) {
      const raw = (parsed[`/${path}`] as { id?: unknown } | undefined)?.id;
      id = typeof raw === 'string' && valid.has(raw) ? raw : undefined;
    } else if (path.startsWith('assets/') && path.endsWith('.glb')) id = byGlb.get(path);
    else continue;
    // Ids reach `$GITHUB_OUTPUT` and the shots script's env: only the schema's safe shape is ever printed.
    if (id === undefined) problems.push(`${path}: maps to no valid content entry (run npm run assets:check)`);
    else if (valid.get(id)?.source.kind !== 'authored') continue;
    else if (!SAFE_ID.test(id)) problems.push(`${path}: entry id ${JSON.stringify(id)} is not [a-z0-9_-]`);
    else ids.add(id);
  }
  return { ids: [...ids].sort(), problems };
}

function main(): void {
  const input = readFileSync(0, 'utf8');
  const changed = input.split(input.includes('\0') ? '\0' : '\n').filter(Boolean);
  const { ids, problems } = changedIds(contentJson(), filesUnder('assets'), changed);
  for (const p of problems) console.error(p);
  console.log(ids.join(','));
  process.exitCode = problems.length > 0 ? 1 : 0;
}

if (isMain(import.meta.url)) main();
