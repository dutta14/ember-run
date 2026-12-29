import { posix } from 'node:path';

/**
 * M9.95 agents guard: `src/agents/` imports only the kernel, the games, the sim, config and itself, and never names a
 * debug hook, so an agent plays by a player's rules (decision 8). Nothing outside it imports it, so it never reaches a
 * player build; `scripts/agents/` bundles it for Node. Scans source text (M7 pattern), except this file, whose
 * fixtures break the rules on purpose. Tests may also use `node:` modules.
 */
/** Static, side-effect, dynamic and `import.meta.glob` specifiers, in any quote style (as the forager's guard). */
const IMPORT = /(?:^|\n)\s*(?:import|export)\s+(?:type\s+)?[^'"`;]*?from\s+(['"`])([^'"`]+)\1|(?:^|\n)\s*import\s+(['"`])([^'"`]+)\3|import(?:\.meta\.glob(?:<[^>]*>)?)?\(\s*\[?\s*(['"`])([^'"`]+)\5/g;
const ALLOWED = ['agents/', 'kernel/', 'games/forager/', 'sim/', 'config/'];
const DEBUG_HOOK = /grantEmber|__ember/g;

const SELF = 'agents/layering.guard.test.ts';
const resolve = (file: string, spec: string): string => (spec.startsWith('.') ? posix.join(posix.dirname(file), spec) : spec);
const SRC: Record<string, string> = Object.fromEntries(
  Object.entries(import.meta.glob<string>('../**/*.{ts,tsx}', { query: '?raw', import: 'default', eager: true }))
    .map(([k, v]) => [resolve(SELF, k), v] as const)
    .filter(([k]) => k !== SELF),
);

/** Every broken agents rule in `files`, as "file → import: why". */
function agentViolations(files: Record<string, string>): string[] {
  const out: string[] = [];
  for (const [file, src] of Object.entries(files)) {
    const agent = file.startsWith('agents/');
    for (const m of src.matchAll(IMPORT)) {
      const to = resolve(file, m[2] ?? m[4] ?? m[6] ?? '');
      const testOnly = file.endsWith('.test.ts') && to.startsWith('node:');
      if (agent && !testOnly && !ALLOWED.some((dir) => to.startsWith(dir))) {
        out.push(`${file} → ${to}: agents import only the kernel, the forager, the sim, config and themselves`);
      }
      if (!agent && /^agents(\/|$)/.test(to)) out.push(`${file} → ${to}: agents never reach a player build`);
    }
    if (agent) for (const m of src.matchAll(DEBUG_HOOK)) out.push(`${file}: ${m[0]} is a debug hook`);
  }
  return out;
}

describe('M9.95 agents guard', () => {
  it('scans the agents and the rest of src/', () => {
    expect(Object.keys(SRC)).toEqual(expect.arrayContaining(['agents/ember/policies.ts', 'agents/index.ts', 'game/loop.ts', 'main.tsx']));
  });

  it('finds no forbidden import or debug hook', () => {
    expect(agentViolations(SRC)).toEqual([]);
  });

  it('flags each forbidden kind and allows the layers below', () => {
    const only = 'agents import only the kernel, the forager, the sim, config and themselves';
    expect(
      agentViolations({
        'agents/ember/env.ts': [
          "import { World } from '../../sim/world';",
          "import { SIM } from '../../config/rules/engine';",
          "import type { Ground } from '../../kernel/ground';",
          "import { ForagerWorld } from '../../games/forager/world';",
          "import { readAction } from '../contract';",
          "import type { Hud } from '../../ui/Hud';",
          "import { Autopilot } from '../../game/autopilot';",
          "const r = import('../../render/shared/view3d');",
          "import { readFileSync } from 'node:fs';",
          'w.grantEmber();',
          'window.__ember.world();',
        ].join('\n'),
        'agents/runner.test.ts': "import { posix } from 'node:path';",
        'main.tsx': "import { GAMES } from './agents';\nconst g = import('./agents/forager/env');",
        'game/loop.ts': 'w.grantEmber();',
      }),
    ).toEqual([
      `agents/ember/env.ts → ui/Hud: ${only}`,
      `agents/ember/env.ts → game/autopilot: ${only}`,
      `agents/ember/env.ts → render/shared/view3d: ${only}`,
      `agents/ember/env.ts → node:fs: ${only}`,
      'agents/ember/env.ts: grantEmber is a debug hook',
      'agents/ember/env.ts: __ember is a debug hook',
      'main.tsx → agents: agents never reach a player build',
      'main.tsx → agents/forager/env: agents never reach a player build',
    ]);
  });
});
