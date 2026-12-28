import { CONTRACT_VERSION, readAction, type Game, type RunRow } from './contract';

/** The external protocol, v1 (docs/milestones/m9.95/architecture.md §4): one JSON message per line. */
export const PROTOCOL_VERSION = 1;

export type RunnerMessage<Obs> =
  | { readonly type: 'hello'; readonly protocol: number; readonly contract: number; readonly game: Game; readonly actions: readonly string[] }
  | { readonly type: 'reset'; readonly seed: number; readonly obs: Obs }
  | { readonly type: 'step'; readonly obs: Obs; readonly reward: number; readonly done: boolean }
  | { readonly type: 'end'; readonly row: RunRow }
  | { readonly type: 'bye' };

export type AgentMessage<Act> =
  | { readonly type: 'ready'; readonly name: string }
  | { readonly type: 'act'; readonly act: Partial<Act> };

export function encode<Obs, Act>(message: RunnerMessage<Obs> | AgentMessage<Act>): string {
  return JSON.stringify(message);
}

const RUNNER_TYPES: readonly string[] = ['hello', 'reset', 'step', 'end', 'bye'] satisfies RunnerMessage<unknown>['type'][];

function parse(line: string): Record<string, unknown> {
  let value: unknown;
  try {
    value = JSON.parse(line);
  } catch {
    throw new Error(`not JSON: ${line.slice(0, 80)}`);
  }
  if (typeof value !== 'object' || value === null || Array.isArray(value)) throw new Error(`not a message object: ${line.slice(0, 80)}`);
  return value as Record<string, unknown>;
}

function expectType(message: Record<string, unknown>, type: AgentMessage<unknown>['type']): void {
  if (message['type'] !== type) throw new Error(`expected "${type}", got ${JSON.stringify(message['type'] ?? null)}`);
}

/** The policy name from an agent's `ready` line. */
export function decodeReady(line: string): string {
  const message = parse(line);
  expectType(message, 'ready');
  const name = message['name'];
  if (typeof name !== 'string' || name === '') throw new Error('"ready" needs a policy name');
  return name;
}

/** The full action from an agent's `act` line. */
export function decodeAct<Act extends Record<keyof Act, boolean>>(line: string, keys: readonly (keyof Act & string)[]): Act {
  const message = parse(line);
  expectType(message, 'act');
  return readAction<Act>(keys, message['act']);
}

/** A runner's line, as an agent reads it. The runner is trusted beyond its message type and versions. */
export function decodeRunner<Obs>(line: string): RunnerMessage<Obs> {
  const message = parse(line);
  if (!RUNNER_TYPES.includes(String(message['type']))) throw new Error(`unknown message type ${JSON.stringify(message['type'] ?? null)}`);
  if (message['type'] === 'hello') {
    const { protocol, contract } = message;
    if (protocol !== PROTOCOL_VERSION || contract !== CONTRACT_VERSION) {
      throw new Error(`version mismatch: the runner speaks protocol ${protocol}, contract ${contract}; this agent speaks ${PROTOCOL_VERSION} and ${CONTRACT_VERSION}`);
    }
  }
  return message as RunnerMessage<Obs>;
}
