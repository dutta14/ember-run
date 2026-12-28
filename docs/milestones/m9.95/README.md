# M9.95: Forager as a research test bed

**Status:** in progress · **Branch / merge:** `game/m9.95` · not merged · **Record:** light (headless scripts and an agent interface, nothing a player sees, [decision 1](decisions.md); adds: [architecture.md](architecture.md))

## Scope

A seeded batch runner that plays N seeds under named policies and writes one JSON line per run, behind a real agent interface: a versioned observe → act → step contract ([architecture §2](architecture.md#2-contract-v1)), usable in-process from TypeScript and from an outside process over JSON lines on stdin and stdout ([§4](architecture.md#4-external-protocol-v1)). The forager is covered fully; Ember Run gets the same interface with `random` and a fair `autopilot`, and its personas wait for M13 ([decision 2](decisions.md)). Agents see what a player could see ([decision 3](decisions.md)). Deterministic, no rendering, no change to either game's rules.

**Exit test:** Two runs of the runner with the same seeds and policy give byte-identical output, in-process and over the external protocol. An external sample agent (a short Python script) plays a seeded forager run to the same result as its TypeScript twin. A 1,000-seed forager batch runs in under a minute on a laptop. The research lane has a request in instrumentation.md that this answers → **pending**

## Kickoff checks

| # | Conflict or question (R8) | Resolution |
| --- | --- | --- |
| 1 | The row covers Ember Run "where it's cheap"; R4 asks for it from the start, with cautious, greedy and fast personas | Forager fully, Ember Run at R4's minimum, personas at M13; [decision 2](decisions.md) |
| 2 | The row doesn't say what an agent may observe | What a player could see; [decision 3](decisions.md) |
| 3 | The exit test needs a Python agent; the repo has no Python | Standard library only, 3.9-compatible, run in CI; [decision 4](decisions.md) |
| 4 | Ember Run's only bot (the debug autopilot) grants itself embers | A new fair autopilot; a guard keeps debug hooks out; [decision 8](decisions.md) |
| 5 | Ember Run's run stats have no cause of end, which R4's rows need | The env adds it; [decision 6](decisions.md) |

- **Polish items that fit here:** none.
- **Research requests:** R4's spec (instrumentation.md): accepted, with the Ember Run personas moved to M13 (decision 2).
- **Research prerequisites:** R4's request spec (ready, re-pointed 2026-12-27).
- **Carried in from M9.8:** the M10 and M12 follow-up lines (`850cd4f`, owner: "merge with next feature work").

## Plan

1. `src/agents/contract.ts`, `runner.ts` and `protocol.ts`, with unit tests.
2. `ForagerEnv` and its three policies (`autopilot`, `random`, `greedy`); determinism and window tests.
3. `EmberEnv`, `random` and the fair `autopilot`; the cause of end and summary numbers.
4. `scripts/agents/run.mjs` (Vite SSR bundle, in-process and `--external`), and `sample_agent.py`.
5. CI steps: two identical runs compared byte for byte, a Node echo agent, the Python twin.
6. Timing of a 1,000-seed forager batch on the owner's laptop; the player bundles checked unchanged.
7. Research closeout: a first seeded batch per built-in policy for paper 4, plus this milestone's units coded.

**Code architecture:** a new pure module `src/agents/` that depends on the kernel, the forager and the sim, and that nothing in the game imports ([architecture §1](architecture.md#1-modules)).

## Evidence

| Check | Result |
| --- | --- |
| 1,000-seed forager batch (`autopilot`, seeds 1–1000, in-process) | **7.1 s** wall time including the bundle step (3,372,740 steps); a second run gives the same bytes. MacBook Air (M1, 8 GB), macOS 26.6.2, Node 22.21.0 |
| The same over the external protocol | Slower: `sample_agent.py` takes 47.9 s for 300 seeds on that machine, so 1,000 would take about 2 min 40 s. Its rows match in-process `greedy` byte for byte |
| Byte-identical batches | CI's `build` job compares with `cmp`: forager `autopilot` twice, `greedy` in TypeScript against Python (40 seeds each), Ember Run `random` in-process against a Node agent over the protocol (24 seeds, 3,600 steps). All equal locally |
| Protocol errors | Unit tests for every case; also run through the CLI: malformed line, unknown key, early exit and timeout each exit 1 and name the seed and step, and write no rows |
| Player bundles (`gzip -9`, sum of the JS each load path downloads) | `5f3b91d` → M9.95: 3D 362,784 → 362,784 B, 2D 207,374 → 207,374 B. Built in sibling folders the two `dist/` trees are identical, file names and hashes included |

## Defect ledger (R2)

| # | Milestone | Finder | Stage found | Severity | Area | Escaped-to | Description | Fix commit |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 1 | M9.95 | game QA | QA | Minor | agents CLI | none | `--timeout` above 2,147,483 s (for example `1e10`) overflowed Node's 32-bit timer, which fires at once: every external batch failed with "no message from the agent" before the first run | `8bf67fa` |
| 2 | M9.95 | game QA | QA | Minor | agents protocol | none | An agent that sends two `act` lines per message is not caught: the runner reads the spare line as the next step's action, so the batch exits 0 with rows played one step out of sync. Repro: an agent answering each `reset`/`step` with two acts, `--seeds 1-2 --max-steps 50` | `82035d0` |
| 3 | M9.95 | game QA | QA | Minor | agents CLI | none | `--seeds 1-4294967295` passes `parseSeeds` and builds a 4-billion-entry array: Node aborts out of memory after about 14 s (exit 134) instead of a clean error | `82035d0` |
| 4 | M9.95 | code review | Review | Medium | agents CLI | none | After a successful external batch the runner only closed the agent's input: an agent that ignores that (a Python loop on `readline()` returning `''`) kept the runner alive for good. It now waits up to `--timeout`, then kills the agent | `82035d0` |
| 5 | M9.95 | code review | Review | Medium | agents tests | none | The Ember Run env tests played up to 18,000 steps (about 3 s alone) and passed the 5 s default timeout on a loaded machine. They now play 1,800 or 3,600 steps, which still reach a pickup and a save, on the default timeout | `82035d0` |
| 6 | before M9.95 | game QA | CI | Minor | debug hook tests | none | `loop.trace.test.ts` never waited for the debug hook's lazy timing chunk; when it landed after teardown CI failed with "document is not defined" (run 52234506373, first attempt). Test-only race, older than M9.95; `loop.test.ts` and `loop.renderer.test.ts` had the same gap | `b256521` |

## Effort (R3)

| Item | Record |
| --- | --- |
| Dates | 2026-12-27 → |

## Research closeout

| Item | Record |
| --- | --- |

## Still weak

- To be filled at closeout.
