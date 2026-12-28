import { EmberEnv } from './ember/env';
import * as ember from './ember/policies';
import { ForagerEnv } from './forager/env';
import * as forager from './forager/policies';

/** What `scripts/agents/run.mjs` bundles. Nothing in the game imports this folder. */
export { parseSeeds, runBatch } from './runner';
export { runExternalBatch, serveAgent } from './session';

export const GAMES = {
  forager: { createEnv: (maxSteps?: number) => new ForagerEnv(maxSteps), policies: { ...forager } },
  ember: { createEnv: (maxSteps?: number) => new EmberEnv(maxSteps), policies: { ...ember } },
};
