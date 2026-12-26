/** Shared by the `scripts/assets/` command-line tools: where the repo is, what's in it, and whether we're the entry. */
import { readdirSync, readFileSync, realpathSync } from 'node:fs';
import { join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';

export const ROOT = fileURLToPath(new URL('../../', import.meta.url));

/**
 * Whether the module at `url` is the script Node was started with. Compares real paths, so a run through a symlink
 * (macOS `/tmp` → `/private/tmp`, a linked checkout) still counts; a bare string compare would skip `main()` and exit 0.
 */
export function isMain(url: string, argv1: string | undefined = process.argv[1]): boolean {
  if (!argv1) return false;
  try {
    return realpathSync(argv1) === realpathSync(fileURLToPath(url));
  } catch {
    return false;
  }
}

/** Repo-relative paths of every file under `dir` (none when it doesn't exist). */
export function filesUnder(dir: string, root = ROOT): string[] {
  try {
    return readdirSync(join(root, dir), { recursive: true, withFileTypes: true })
      .filter((d) => d.isFile())
      .map((d) => relative(root, join(d.parentPath, d.name)).split('\\').join('/'))
      .sort();
  } catch {
    return [];
  }
}

/** Every `content/**.json` as text, keyed by repo-relative path. */
export function contentJson(root = ROOT): Record<string, string> {
  return Object.fromEntries(
    filesUnder('content', root)
      .filter((p) => p.endsWith('.json'))
      .map((p) => [p, readFileSync(join(root, p), 'utf8')]),
  );
}
