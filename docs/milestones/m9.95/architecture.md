# M9.95: architecture

[← M9.95](README.md) · The agent contract (v1), the runner and the external protocol. Decisions are numbered in [decisions.md](decisions.md).

## 1. Modules

```
src/agents/                 pure, headless; no DOM, render, UI, audio or src/game imports
  contract.ts               AgentEnv, Policy, RunRow, CONTRACT_VERSION = 1
  forager/env.ts            ForagerEnv: ForagerWorld → observation, action, reward, done
  forager/policies.ts       autopilot (wraps src/games/forager/autopilot.ts), random, greedy
  ember/env.ts              EmberEnv: sim World → observation, action, reward, done
  ember/policies.ts         random, autopilot (fair: no debug hooks, decision 8)
  runner.ts                 runBatch(env, policy, seeds, opts) → RunRow[] (pure, in-process)
  protocol.ts               JSON-lines messages, encode/decode, version check
  *.test.ts                 unit tests (Vitest), including a layering guard
scripts/agents/
  run.mjs                   CLI: bundles src/agents with Vite SSR (decision 9), runs a batch in-process or
                            against an external agent, writes JSONL rows
  sample_agent.py           Python 3.9+, standard library only (decision 4): the forager `greedy` policy
```

Dependency direction: `src/agents` → `src/kernel`, `src/games/forager`, `src/sim`, `src/config`. Nothing imports `src/agents` except its tests and `scripts/agents/run.mjs`, so player bundles don't change (the build's chunk list is the check). The layering guard extends the existing guard tests' pattern: `src/agents` imports none of `src/render`, `src/ui`, `src/game`, `src/audio`, and contains no `grantEmber` or `__ember` reference.

## 2. Contract v1

```ts
interface AgentEnv<Obs, Act> {
  readonly game: 'forager' | 'ember';
  readonly actionKeys: readonly (keyof Act)[];   // announced in the protocol's hello
  reset(seed: number): Obs;
  step(act: Act): { obs: Obs; reward: number; done: boolean };
  stats(): RunStats;                              // the final row's game fields
}
interface Policy<Obs, Act> { readonly name: string; reset(seed: number): void; act(obs: Obs): Act; }
```

- **Step:** one fixed sim step (`SIM.DT`, 1/60 s) per `step` for both games.
- **Action:** the game's own input booleans: the forager's `BodyInput` (`right`, `left`, `jumpHeld`, `jumpPressed`, `dashPressed`), Ember Run's `Input` (the same plus `emberPressed`). Edge-triggered keys (`jumpPressed`, `dashPressed`, `emberPressed`) count only on the step they are true, as with a keyboard. Missing keys are `false`; unknown keys are an error.
- **Observation (decision 3):** a plain JSON object, positions relative to the body (metres, + ahead):
  - `self`: `vx`, `vy`, `grounded`, `dashing` (decision 12), `stamina`, plus the game's exposure (forager `chill`, Ember Run `heat`) and what's carried (basket berries; ember held, owlets carried).
  - `ground`: `dx`, the offset of the first sample (sample *i* sits at `dx + i`, on a whole-metre column edge); heights relative to the body, one sample per metre across the window; and a parallel `water` array.
  - `front`: distance to the hazard front (nightfall or fire) if it is inside the window, else `null`.
  - `wind` (Ember Run): the HUD's cue, a strength band and the trend phase (`warning` / `active` gust or lull), not the raw value.
  - `entities`: what is inside the window, each `{ kind, dx, … }` with only what the screen shows (bushes and berries; camps; animals and whether they follow; embers on the ground; refuges with their kind).
  - **Window:** 18 m behind to 35 m ahead: the camera's base scale (`RENDER.BASE_PX_PER_M` 24 across 1,280 px, body at `FOX_ANCHOR` 0.35; decision 11). This is not the calm framing: a player sees about 11 m / 21 m in calm play and up to about 29 m / 56 m when the fire is close, so the fixed window sits inside what a player can see (decision 18).
  - **Never included:** the seed, generator or RNG state, anything beyond the window, hidden timers, director state.
- **Reward:** the step's change in the game's own score (decision 6). **Done:** the run is over, or `maxSteps` reached.

## 3. Run rows

One JSON line per run, keys in this order (decision 7):

`contract`, `game`, `policy`, `seed`, `build`, `maxSteps`, `steps`, `cause` (`chill`, `heat` or `maxSteps`), `score`, `distance`, then per game: forager `deliveries`; Ember Run `saved`, `ranOff`, `refugesProtected`; then R4's summary numbers where the sim exposes them cheaply: Ember Run `heatMax` and `heatAbove` (seconds above the HUD's warning threshold); forager `chillMax`. No traces, no wall-clock time. `build` is a CLI argument (`git rev-parse --short HEAD` by default), so a row doesn't depend on the clock.

## 4. External protocol v1

Line-delimited JSON over the agent's stdin and stdout; the runner owns the sim and the seeds, the agent only chooses actions. One external process plays the whole batch.

| Direction | Message |
| --- | --- |
| runner → agent | `{"type":"hello","protocol":1,"contract":1,"game":"forager","actions":["right","left",…]}` |
| agent → runner | `{"type":"ready","name":"<policy name>"}` |
| runner → agent | `{"type":"reset","seed":7,"obs":{…}}` |
| agent → runner | `{"type":"act","act":{"right":true}}` |
| runner → agent | `{"type":"step","obs":{…},"reward":0,"done":false}` (after each act) |
| runner → agent | `{"type":"end","row":{…}}` (after `done`; then the next `reset`, or `bye`) |
| runner → agent | `{"type":"bye"}` |

- One reply per message: exactly one `ready`, then exactly one `act` for each `reset` and each `step` that isn't `done`. An extra line is an error, even one that arrives after `bye`.
- After `bye` the runner closes the agent's input and waits up to `--timeout` for it to exit, then kills it; the rows still count.
- A malformed or extra line, an unknown action key, a version mismatch or the agent exiting early stops the batch with a message naming the seed and step, and a non-zero exit. A `--timeout` (wall-clock, default 10 s per message) catches a hung agent; it affects only failure, never output.
- The rows the runner writes are identical whether the policy ran in-process or over the protocol.

## 5. Policies

- **Forager:** `autopilot` (the M9.5 seeded bot, unchanged), `random` (seeded per run: holds `right`, jumps and dashes at random), `greedy` (deterministic and simple enough to port line for line to Python: stops at every full bush in reach, jumps water and drops, dashes when the front is close). `greedy` is the TypeScript twin of `sample_agent.py`.
- **Ember Run:** `random`, and a fair `autopilot`: runs on, jumps water it isn't sheltering in, picks embers up at the fire edge or a drift when in reach, drops one before a stream refuge with followers, shelters at streams and rock refuges (rocks with a half-second stop; decision 15). Ember pickup is automatic in the game; `emberPressed` only drops. It never calls debug hooks (decision 8). Personas wait for M13 (decision 2).

## 6. Tests and checks

| Check | How |
| --- | --- |
| Observation holds only the window | Unit: entities and samples beyond the window never appear; seed and RNG state absent |
| Determinism | Unit: two `runBatch` calls give equal rows; CLI: two runs' JSONL files are byte-identical (CI step) |
| Protocol | Unit: encode/decode round trip, every error case; CLI: a Node echo agent over the protocol gives the same rows as in-process |
| Python twin | CI: `sample_agent.py` and in-process `greedy` on the same forager seeds give byte-identical rows |
| Speed | CLI: a 1,000-seed forager batch under a minute on a laptop; time recorded in the README (not asserted in CI) |
| Fair play | Layering guard: no `grantEmber` or `__ember` in `src/agents` |
| Player bundles | Production build chunk list and gzip per load path unchanged |
