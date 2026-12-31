/**
 * `npm run assets:check` (architecture §8): every content entry (fixtures included) through the runtime schema, then
 * every `.glb` under `assets/` through gltf-validator and the contract. One line per problem, a summary line, and
 * exit 1 on any problem. Runs on Node's built-in TypeScript stripping (decision 11).
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { CONTRACT_VERSION, TIERS } from '../../src/content/contract.ts';
import { parseManifest } from '../../src/content/manifest.ts';
import { entryPath, validateEntry } from '../../src/content/schema.ts';
import { checkGlb, checkKitTiers, type GlbInput } from './checks.ts';
import { contentJson, filesUnder, isMain, ROOT } from './repo.ts';

interface RepoReport {
  readonly problems: readonly string[];
  readonly summary: string;
}

/** Checks a repo given as files: `json` (`content/**.json` → text) and `glbs` (`assets/**` → bytes). */
export async function validateRepo(json: Readonly<Record<string, string>>, glbs: Readonly<Record<string, Uint8Array>>): Promise<RepoReport> {
  const problems: string[] = [];
  const parsed: Record<string, unknown> = {};
  // The repo always has entries (content/species/fox.json): none means the script read the wrong place.
  if (Object.keys(json).length === 0) problems.push('content/: no content entries found; nothing was checked');
  for (const [path, text] of Object.entries(json)) {
    try {
      parsed[`/${path}`] = JSON.parse(text);
    } catch (e) {
      problems.push(`${path}: not valid JSON (${(e as Error).message})`);
    }
  }
  // Generator sources live in `assets/src/<id>/` (AGENTS.md): they make the `.glb`s and are not assets themselves.
  const files = Object.keys(glbs).filter((p) => !p.endsWith('/.gitkeep') && !p.startsWith('assets/src/'));
  for (const p of files) if (!p.endsWith('.glb')) problems.push(`${p}: not a .glb; every asset is one self-contained .glb`);
  const m = parseManifest(parsed, Object.fromEntries(files.map((p) => [`/${p}`, p])), validateEntry);
  problems.push(...m.errors);
  const referenced = new Set(m.urls.values());
  // A file named by an entry that failed validation is not an orphan: its entry's own lines say what's wrong.
  for (const [key, raw] of Object.entries(parsed)) {
    const at = entryPath(key.slice(1));
    const tiers = (raw as { source?: { tiers?: unknown } } | null)?.source?.tiers;
    if (!at || !tiers || typeof tiers !== 'object') continue;
    for (const t of Object.values(tiers)) if (typeof t === 'string') referenced.add(`${at.fixture ? 'assets/fixtures' : 'assets'}/${at.folder}/${t}`);
  }
  for (const p of files) if (p.endsWith('.glb') && !referenced.has(p)) problems.push(`${p}: not referenced by any content entry`);
  for (const entry of m.entries) {
    if (entry.source.kind !== 'authored') continue;
    const tiers: GlbInput[] = [];
    for (const tier of TIERS) {
      const path = m.urls.get(`${entry.id}/${tier}`);
      const bytes = path === undefined ? undefined : glbs[path];
      if (path !== undefined && bytes) {
        tiers.push({ path, bytes, entry, tier });
        problems.push(...(await checkGlb({ path, bytes, entry, tier })));
      }
    }
    if (entry.parts) problems.push(...(await checkKitTiers(tiers)));
  }
  const bad = new Set(problems.map((p) => p.slice(0, p.indexOf(': '))));
  const summary =
    problems.length > 0
      ? `assets:check: ${problems.length.toLocaleString('en-US')} problems in ${bad.size.toLocaleString('en-US')} files`
      : `assets:check: ${Object.keys(json).length} entries, ${files.length} files, contract v${CONTRACT_VERSION}, OK`;
  return { problems, summary };
}

async function main(): Promise<void> {
  const json = contentJson();
  const glbs = Object.fromEntries(filesUnder('assets').map((p) => [p, new Uint8Array(readFileSync(join(ROOT, p)))]));
  const { problems, summary } = await validateRepo(json, glbs);
  for (const p of problems) console.log(p);
  console.log(summary);
  process.exitCode = problems.length > 0 ? 1 : 0;
}

if (isMain(import.meta.url)) await main();
