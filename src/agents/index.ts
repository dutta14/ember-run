import { REFUGE_KINDS } from '../config/rules/animals';
import { EmberEnv } from './ember/env';
import * as ember from './ember/policies';
import { ForagerEnv } from './forager/env';
import * as forager from './forager/policies';

/** What `scripts/agents/run.mjs` bundles. Nothing in the game imports this folder. */
export { parseSeeds, runBatch } from './runner';
export { runExternalBatch, serveAgent } from './session';
/** M13's difficulty sweep (`scripts/m13-sweep.mjs`): one seed and policy per record, then the summary and report. */
export { definitionsHash, DIFFICULTY } from './ember/difficulty/definitions';
export { measureRun, SWEEP_POLICIES } from './ember/difficulty/sweep';
export { mergeShards, summarize } from './ember/difficulty/summary';
export { renderMarkdown, reportModel } from './ember/difficulty/report';
export { renderHtml } from './ember/difficulty/html';

/** The rock's crawl window (s), read live: `scripts/m998-bank-rates.mjs` reports failures inside it. */
export const rockCrawlS = (): number => REFUGE_KINDS.rock.CRAWL_S;

export const GAMES = {
  forager: { createEnv: (maxSteps?: number) => new ForagerEnv(maxSteps), policies: { ...forager } },
  ember: { createEnv: (maxSteps?: number) => new EmberEnv(maxSteps), policies: { ...ember } },
};
