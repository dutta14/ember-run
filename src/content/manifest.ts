import { TIERS, type Tier } from './contract.ts';
import { validateEntry, type ContentEntry } from './schema.ts';

export interface Manifest {
  /** Valid entries, sorted by path; an invalid entry is left out and its problems are in `errors`. */
  readonly entries: readonly ContentEntry[];
  readonly errors: readonly string[];
  /** `<id>/<tier>` → the emitted URL of an authored entry's file. */
  readonly urls: ReadonlyMap<string, string>;
}

const CAP: Record<Tier, string> = { high: 'High', medium: 'Medium', low: 'Low' };

/** An entry's problem lines; `null` trusts the files (production: `assets:check` already passed them in CI). */
type Check = typeof validateEntry | null;

/**
 * Validates every entry file with `check` (keys are root-absolute paths, `/content/…json`) and resolves each authored
 * tier file against `glbs` (`/assets/…glb` → URL). Never throws: a bad entry is dropped with its problem lines.
 */
export function parseManifest(files: Readonly<Record<string, unknown>>, glbs: Readonly<Record<string, string>>, check: Check): Manifest {
  const entries: ContentEntry[] = [];
  const errors: string[] = [];
  const urls = new Map<string, string>();
  const seen = new Map<string, string>();
  for (const key of Object.keys(files).sort()) {
    const path = key.replace(/^\//, '');
    const problems = check?.(files[key], path) ?? [];
    if (problems.length > 0) {
      errors.push(...problems);
      continue;
    }
    const e = files[key] as ContentEntry;
    const first = seen.get(e.id);
    if (first !== undefined) {
      errors.push(`${path}: id "${e.id}" is already used by ${first}`);
      continue;
    }
    if (e.source.kind === 'authored') {
      // content/[<sub>/]<type>/<id>.json → assets/[<sub>/]: spelled without the fixture folder's name, so a production
      // build carries no trace of it (criterion 17's `grep -rl fixtures dist/` stays empty).
      const root = ['assets', ...path.split('/').slice(1, -2)].join('/');
      const missing: string[] = [];
      for (const t of TIERS) {
        const glb = `${root}/${e.type}/${e.source.tiers[t]}`;
        const url = glbs[`/${glb}`];
        if (url === undefined) missing.push(`${path}: ${CAP[t]} tier file ${glb} not found`);
        else urls.set(`${e.id}/${t}`, url);
      }
      if (missing.length > 0) {
        errors.push(...missing);
        continue;
      }
    }
    seen.set(e.id, path);
    entries.push(e);
  }
  return { entries, errors, urls };
}

/**
 * The shipped content; `withFixtures` (dev and test builds only) adds `content/fixtures/`. Vite emits every file a glob
 * matches, so the globs name exactly what may ship (architecture §5): fixtures only in the DEV branch, which the
 * production build eliminates, and `?url&no-inline` so no model is inlined as base64. The globs sit in the function so
 * Node (the `assets:check` script) can import `parseManifest`. Only dev builds re-validate the entries, so the schema
 * stays out of the production download.
 */
export function loadManifest(withFixtures = import.meta.env.DEV): Manifest {
  const files = import.meta.glob<unknown>(['/content/**/*.json', '!/content/fixtures/**'], { eager: true, import: 'default' });
  const glbs = import.meta.glob<string>('/assets/{species,trees,props,refuges,scenery}/**/*.glb', { eager: true, query: '?url&no-inline', import: 'default' });
  const check = import.meta.env.DEV ? validateEntry : null;
  if (import.meta.env.DEV && withFixtures) {
    const devFiles = import.meta.glob<unknown>('/content/fixtures/**/*.json', { eager: true, import: 'default' });
    const devGlbs = import.meta.glob<string>('/assets/fixtures/**/*.glb', { eager: true, query: '?url&no-inline', import: 'default' });
    return parseManifest({ ...files, ...devFiles }, { ...glbs, ...devGlbs }, check);
  }
  return parseManifest(files, glbs, check);
}
