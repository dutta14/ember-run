import { spawn } from 'node:child_process';
import { createInterface } from 'node:readline';
import type { Link } from '../../src/agents/session.ts';

interface AgentProcess {
  readonly link: Link;
  /** Let the agent exit once it has read everything sent. */
  finish(): void;
  kill(): void;
}

/** Node fires a longer timer at once (TimeoutOverflowWarning), so a huge `--timeout` waits about 24.8 days instead. */
const MAX_TIMER_MS = 2 ** 31 - 1;

/** Start an external agent and wrap its pipes as a `Link`. Its standard error is passed through. */
export function openAgent(command: string, timeoutS: number): AgentProcess {
  const [file = '', ...args] = command.trim().split(/\s+/);
  const child = spawn(file, args, { stdio: ['pipe', 'pipe', 'inherit'] });
  const lines: string[] = [];
  let failure: Error | null = null;
  /** Hands the next line or the failure to a waiting `receive`. */
  let wake = (): void => {};

  const fail = (message: string): void => {
    failure ??= new Error(message);
    wake();
  };
  createInterface({ input: child.stdout }).on('line', (line) => {
    lines.push(line);
    wake();
  });
  child.on('error', (e) => fail(`could not start the agent: ${e.message}`));
  // 'close' comes after the last output, so every line the agent managed to send is read first.
  child.on('close', (code, signal) => fail(`the agent exited early (${signal ?? `code ${code}`})`));
  // Writing to an agent that has gone fails here; 'close' reports it.
  child.stdin.on('error', () => {});

  const receive = (): Promise<string> =>
    new Promise((resolve, reject) => {
      const timer = setTimeout(() => {
        wake = () => {};
        reject(new Error(`no message from the agent in ${timeoutS} s`));
      }, Math.min(timeoutS * 1000, MAX_TIMER_MS));
      wake = () => {
        const line = lines.shift();
        if (line === undefined && failure === null) return;
        clearTimeout(timer);
        wake = () => {};
        if (line !== undefined) resolve(line);
        else reject(failure);
      };
      wake();
    });

  return {
    link: { send: (line) => void child.stdin.write(`${line}\n`), receive },
    finish: () => void child.stdin.end(),
    kill: () => void child.kill('SIGKILL'),
  };
}
