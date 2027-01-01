// @vitest-environment node
import { execFile } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { DIFFICULTY } from '../src/agents/ember/difficulty/definitions';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const SWEEP = path.join(root, 'scripts/m13-sweep.mjs');

interface Result {
  readonly code: number;
  readonly stdout: string;
  readonly stderr: string;
}

/** Runs the sweep CLI as a user would; a call past argument checks bundles `src/agents` first. */
function cli(...args: string[]): Promise<Result> {
  return new Promise((resolve) => {
    execFile(process.execPath, [SWEEP, ...args], { cwd: root }, (error, stdout, stderr) => {
      resolve({ code: error === null ? 0 : (error.code as number), stdout, stderr });
    });
  });
}

describe('m13-sweep CLI (decisions 49–50)', { timeout: 120_000 }, () => {
  let dir = '';
  beforeAll(() => {
    mkdirSync(path.join(root, 'scripts/out'), { recursive: true });
    dir = mkdtempSync(path.join(root, 'scripts/out/m13-cli-'));
  });
  afterAll(() => rmSync(dir, { recursive: true, force: true }));

  it.each(['2.5', '0', 'abc', '1e1'])('refuses --workers %s with exit 1 rather than dropping seeds or running on one worker', async (w) => {
    const r = await cli('--workers', w, '--seeds', '1-3', '--out', path.join(dir, 'never'));
    expect(r.code).toBe(1);
    expect(r.stderr).toContain(`m13-sweep: --workers must be a positive integer, got "${w}"`);
    expect(existsSync(path.join(dir, 'never'))).toBe(false);
  });

  it('refuses --summary over a partial shard set, and leaves no stale SUMMARY.json or reports behind', async () => {
    const out = path.join(dir, 'partial');
    mkdirSync(out);
    const head = { recordVersion: DIFFICULTY.RECORD_VERSION, build: 'abc1234', definitions: '00000000' };
    const requested = { seeds: [1, 2], policies: ['autopilot'] };
    writeFileSync(path.join(out, 'shard-0.json'), JSON.stringify({ ...head, requested, records: [{ ...head, seed: 1, policy: 'autopilot', error: 'x' }] }));
    for (const f of ['SUMMARY.json', 'report.md', 'report.html']) writeFileSync(path.join(out, f), 'stale');
    const r = await cli('--summary', '--out', out);
    expect(r.code).toBe(1);
    expect(r.stderr).toContain('m13-sweep: shards hold 1 of 2 requested runs (first missing: seed 2 under autopilot)');
    for (const f of ['SUMMARY.json', 'report.md', 'report.html']) expect(existsSync(path.join(out, f))).toBe(false);
  });

  it('writes shards that name the whole request, and a summary over them', async () => {
    const out = path.join(dir, 'whole');
    const r = await cli('--seeds', '1-2', '--policies', 'autopilot', '--workers', '2', '--out', out);
    expect(r.code).toBe(0);
    for (const f of ['shard-0.json', 'shard-1.json']) {
      expect(JSON.parse(readFileSync(path.join(out, f), 'utf8'))).toMatchObject({ requested: { seeds: [1, 2], policies: ['autopilot'] } });
    }
    expect(JSON.parse(readFileSync(path.join(out, 'SUMMARY.json'), 'utf8'))).toMatchObject({ seeds: { first: 1, last: 2, count: 2 } });
  });
});
