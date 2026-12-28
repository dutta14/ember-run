// @vitest-environment node
import { execFile } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, rmSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const RUN = path.join(root, 'scripts/agents/run.mjs');

interface Result {
  readonly code: number;
  readonly stdout: string;
  readonly stderr: string;
}

/** Run the CLI as a user would; each call bundles `src/agents` first, so a call takes about a second. */
function cli(...args: string[]): Promise<Result> {
  return new Promise((resolve) => {
    execFile(process.execPath, [RUN, '--build', 'test', ...args], { cwd: root }, (error, stdout, stderr) => {
      resolve({ code: error === null ? 0 : (error.code as number), stdout, stderr });
    });
  });
}

/** A Node agent running `script` (no spaces: `--external` is split on them). */
const agent = (script: string): string => `${process.execPath} -e ${script}`;
const READY = 'console.log(JSON.stringify({type:"ready",name:"t"}))';

describe('agents CLI', { timeout: 60_000 }, () => {
  let dir = '';
  beforeAll(() => {
    mkdirSync(path.join(root, 'scripts/out'), { recursive: true });
    dir = mkdtempSync(path.join(root, 'scripts/out/agents-cli-'));
  });
  afterAll(() => rmSync(dir, { recursive: true, force: true }));

  it('gives the same bytes for the same arguments, one row per seed', async () => {
    const args = ['--game', 'ember', '--policy', 'random', '--seeds', '3,1-2', '--max-steps', '300'];
    const [a, b] = await Promise.all([cli(...args), cli(...args)]);
    expect(a.code).toBe(0);
    expect(a.stdout).toBe(b.stdout);
    expect(a.stdout.trim().split('\n').map((l) => (JSON.parse(l) as { seed: number }).seed)).toEqual([3, 1, 2]);
  });

  it('exits 1 naming the seed and step when the agent hangs, and writes no output file', async () => {
    const out = path.join(dir, 'hung.jsonl');
    const r = await cli('--game', 'forager', '--seeds', '6', '--timeout', '0.5', '--out', out, '--external', agent(`process.stdin.once("data",()=>${READY})`));
    expect(r.code).toBe(1);
    expect(r.stderr).toContain('agents: seed 6, step 1: no message from the agent in 0.5 s');
    expect(existsSync(out)).toBe(false);
  });

  it('exits 1 naming the seed and step when the agent prints garbage mid-run, and prints no rows', async () => {
    const script = `n=0;require("readline").createInterface({input:process.stdin}).on("line",()=>{n++;console.log(n===1?JSON.stringify({type:"ready",name:"t"}):n<4?JSON.stringify({type:"act",act:{}}):"garbage")})`;
    const r = await cli('--game', 'forager', '--seeds', '2', '--external', agent(script));
    expect(r.code).toBe(1);
    expect(r.stderr).toContain('agents: seed 2, step 3: not JSON: garbage');
    expect(r.stdout).toBe('');
  });

  it('exits 1 when the agent exits before the first run', async () => {
    const r = await cli('--game', 'forager', '--seeds', '1', '--external', agent('process.exit(4)'));
    expect(r.code).toBe(1);
    expect(r.stderr).toContain('agents: before the first run: the agent exited early (code 4)');
    expect(r.stdout).toBe('');
  });

  it.each([
    [['--game', 'forager', '--policy', 'greedy', '--seeds', '9-2'], 'bad seeds "9-2"'],
    [['--game', 'ember', '--policy', 'greedy'], '--policy must be one of autopilot, random, got "greedy"'],
    [['--game', 'forager'], 'give either --policy or --external'],
    [['--game', 'forager', '--policy', 'greedy', '--max-steps', '0'], '--max-steps must be a positive number'],
    [['--game', 'forager', '--policy', 'greedy', '--wat'], "Unknown option '--wat'"],
  ])('exits 1 with a message and no rows on bad arguments: %j', async (args, message) => {
    const r = await cli(...args);
    expect(r.code).toBe(1);
    expect(r.stderr).toContain(message);
    expect(r.stdout).toBe('');
  });
});
