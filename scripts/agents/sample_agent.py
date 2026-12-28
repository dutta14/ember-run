#!/usr/bin/env python3
"""A sample agent for the forager, using only the standard library (Python 3.9 or later).

    node scripts/agents/run.mjs --game forager --external "python3 scripts/agents/sample_agent.py" --seeds 1-20

It is the `greedy` policy in src/agents/forager/policies.ts line for line, and CI checks that both give the same
rows, so change them together. The protocol is described in docs/milestones/m9.95/architecture.md.
"""
import json
import math
import sys

PROTOCOL = 1
CONTRACT = 1

# From src/games/forager/tuning.ts.
BASKET_REACH = 1
BODY_BRAKE = 14
BODY_DASH_COST = 0.35

LOOK = 1.5
DROP = 0.6
STOP_SLACK = 0.5
DASH_NEAR = 8


def act(obs):
    me, ground, front = obs["self"], obs["ground"], obs["front"]
    stop_at = (me["vx"] * me["vx"]) / (2 * BODY_BRAKE) + STOP_SLACK
    brake = False
    for e in obs["entities"]:
        if e["kind"] == "bush" and e["berries"] > 0 and me["basket"] == 0 and -BASKET_REACH <= e["dx"] <= stop_at:
            brake = True
    i = math.floor(LOOK - ground["dx"])
    jump = me["grounded"] and (ground["water"][i] or ground["height"][i] < -DROP)
    can_dash = not me["dashing"] and me["stamina"] >= BODY_DASH_COST
    return {
        "right": not brake,
        "left": brake,
        "jumpHeld": jump or me["vy"] > 0,
        "jumpPressed": jump,
        "dashPressed": not brake and can_dash and front is not None and front > -DASH_NEAR,
    }


def send(message):
    print(json.dumps(message), flush=True)


def main():
    for line in sys.stdin:
        message = json.loads(line)
        kind = message["type"]
        if kind == "hello":
            if message["protocol"] != PROTOCOL or message["contract"] != CONTRACT:
                sys.exit("this agent speaks protocol 1, contract 1")
            if message["game"] != "forager":
                sys.exit("this agent only plays the forager")
            send({"type": "ready", "name": "greedy"})
        elif kind == "reset" or (kind == "step" and not message["done"]):
            send({"type": "act", "act": act(message["obs"])})
        elif kind == "bye":
            return


if __name__ == "__main__":
    main()
