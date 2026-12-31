// @vitest-environment node
import { checkDist, repoGlbs } from './dist-check';

const bytes = (s: string): Uint8Array => new TextEncoder().encode(s);
const entry = (tiers: Record<string, string>): string => JSON.stringify({ source: { kind: 'authored', tiers } });
const FILES: Record<string, Uint8Array> = {
  'assets/refuges/rock/high.glb': bytes('shipped rock'),
  'assets/fixtures/refuges/test-rock-kit/high.glb': bytes('fixture rock'),
};
const repo = repoGlbs(
  {
    'content/refuges/rock.json': entry({ high: 'rock/high.glb' }),
    'content/fixtures/refuges/test-rock-kit.json': entry({ high: 'test-rock-kit/high.glb' }),
  },
  (p) => {
    const b = FILES[p];
    if (!b) throw new Error(`no ${p}`);
    return b;
  },
);

describe('dist:check (M8 criterion 17, M9.982 decision 59)', () => {
  it('passes a build whose only .glb is a shipped manifest’s file under a hashed name', () => {
    expect(checkDist({ 'dist/assets/high-BUzAZSfA.glb': bytes('shipped rock'), 'dist/assets/index-x.js': bytes('load("high-BUzAZSfA.glb")') }, repo)).toEqual([]);
  });

  it('names a fixture .glb, whatever Vite called it', () => {
    expect(checkDist({ 'dist/assets/high-Q1.glb': bytes('fixture rock') }, repo)).toEqual([
      'dist/assets/high-Q1.glb: is the fixture assets/fixtures/refuges/test-rock-kit/high.glb',
    ]);
  });

  it('names a .glb no shipped manifest references', () => {
    expect(checkDist({ 'dist/assets/stray-Z.glb': bytes('something else') }, repo)).toEqual(['dist/assets/stray-Z.glb: matches no .glb a shipped manifest references']);
  });

  it('names a fixture id or the fixtures folder in a built text file', () => {
    expect(checkDist({ 'dist/assets/a.js': bytes('"test-quadruped"'), 'dist/index.html': bytes('/fixtures/x') }, repo)).toEqual([
      'dist/assets/a.js: names fixture content ("test-quadruped")',
      'dist/index.html: names fixture content ("fixtures")',
    ]);
  });
});
