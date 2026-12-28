import { spawn } from 'node:child_process';
import { createInterface } from 'node:readline';
import type { Link } from '../../src/agents/session.ts';

interface AgentProcess {
  readonly link: Link;
  /**
   * Close the agent's input and wait for it to exit, killing it after the timeout: an agent may ignore the end of its
   * input. Rejects if it sent a line nobody asked for.
   */
  finish(): Promise<void>;
  kill(): void;
}

/** Node fires a longer timer at once (TimeoutOverflowWarning), so a huge `--timeout` waits about 24.8 days instead. */
const MAX_TIMER_MS = 2 ** 31 - 1;

/**
 * Start an external agent and wrap its pipes as a `Link`. Its standard error is passed through. The protocol is one
 * reply per prompt, so call `receive` in the same tick as the `send` it answers: a line that arrives while nothing is
 * waiting for one is an error, not the next reply.
 */
export function openAgent(command: string, timeoutS: number): AgentProcess {
  const [file = '', ...args] = command.trim().split(/\s+/);
  const child = spawn(file, args, { stdio: ['pipe', 'pipe', 'inherit'] });
  const timeoutMs = Math.min(timeoutS * 1000, MAX_TIMER_MS);
  let failure: Error | null = null;
  let unsolicited: Error | null = null;
  let waiting: { resolve(line: string): void; reject(e: Error): void } | null = null;

  const fail = (e: Error): void => {
    failure ??= e;
    waiting?.reject(failure);
  };
  createInterface({ input: child.stdout }).on('line', (line) => {
    if (waiting !== null) return waiting.resolve(line);
    unsolicited ??= new Error(`the agent sent a line nobody asked for (send one per message): ${line}`);
    fail(unsolicited);
  });
  child.on('error', (e) => fail(new Error(`could not start the agent: ${e.message}`)));
  // 'close' comes after the last output, so every line the agent managed to send is read first.
  const closed = new Promise<void>((resolve) => {
    child.on('close', (code, signal) => {
      fail(new Error(`the agent exited early (${signal ?? `code ${code}`})`));
      resolve();
    });
  });
  // Writing to an agent that has gone fails here; 'close' reports it.
  child.stdin.on('error', () => {});

  const receive = (): Promise<string> =>
    new Promise((resolve, reject) => {
      if (failure !== null) return reject(failure);
      const settle = (): void => {
        clearTimeout(timer);
        waiting = null;
      };
      const timer = setTimeout(() => {
        settle();
        reject(new Error(`no message from the agent in ${timeoutS} s`));
      }, timeoutMs);
      waiting = {
        resolve: (line) => {
          settle();
          resolve(line);
        },
        reject: (e) => {
          settle();
          reject(e);
        },
      };
    });

  const kill = (): void => {
    child.kill('SIGKILL');
    // A process the agent started can hold the pipes open after it: without this, 'close' would wait for that too.
    child.stdin.destroy();
    child.stdout.destroy();
  };

  return {
    link: { send: (line) => void child.stdin.write(`${line}\n`), receive },
    finish: async () => {
      child.stdin.end();
      const timer = setTimeout(kill, timeoutMs);
      await closed;
      clearTimeout(timer);
      if (unsolicited !== null) throw unsolicited;
    },
    kill,
  };
}
