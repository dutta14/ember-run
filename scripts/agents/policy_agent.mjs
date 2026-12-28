/**
 * An in-process policy behind the external protocol: `node scripts/agents/policy_agent.mjs GAME POLICY`. CI runs it
 * to check that a batch gives the same rows both ways, and it is a small example of an agent in JavaScript.
 */
import { createInterface } from 'node:readline';
import { loadAgents } from './bundle.mjs';

const [game, policy] = process.argv.slice(2);
const { GAMES, serveAgent } = await loadAgents();
const create = GAMES[game]?.policies[policy];
if (create === undefined) throw new Error('usage: node scripts/agents/policy_agent.mjs GAME POLICY');

const lines = createInterface({ input: process.stdin })[Symbol.asyncIterator]();
await serveAgent(create(), game, {
  send: (line) => void process.stdout.write(`${line}\n`),
  receive: async () => {
    const { value, done } = await lines.next();
    if (done) throw new Error('the runner closed the connection');
    return value;
  },
});
process.stdin.destroy();
