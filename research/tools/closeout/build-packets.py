#!/usr/bin/env python3
"""Milestone closeout packets (codebook v1.5): every raw unit not yet in any *.adjudicated.* file. See README.md here.
Usage: python3 research/tools/closeout/build-packets.py <A batch> <B batch>   (e.g. A32 B16)
Writes research/.closeout/packets/<batch>.jsonl (gitignored; $CLOSEOUT_HOME overrides).
Retired owner-level units never coded before stay out (RD17), as do ids already adjudicated."""
import glob, json, os, sys
REPO = os.path.abspath(os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..', '..'))
DATA = os.path.join(REPO, 'research', 'data')
HERE = os.environ.get('CLOSEOUT_HOME') or os.path.join(REPO, 'research', '.closeout')
rd = lambda p: [json.loads(l) for l in open(p) if l.strip()]
done = set()
for f in glob.glob(os.path.join(DATA, '*.adjudicated.*.jsonl')):
    done |= {r['id'] for r in rd(f)}
a_batch, b_batch = sys.argv[1:3]
A = [u for u in rd(os.path.join(DATA, 'decisions.raw.jsonl')) + rd(os.path.join(DATA, 'owner-decisions.raw.jsonl')) if u['id'] not in done]
skipped = [u['id'] for u in A if u.get('retired')]
A = [u for u in A if not u.get('retired')]
B = [u for u in rd(os.path.join(DATA, 'defects.raw.jsonl')) if u['id'] not in done]
for name, units in ((a_batch, A), (b_batch, B)):
    ids = [u['id'] for u in units]
    if not ids:
        print(name, 0, 'no new units: no packet written; skip this batch')
        continue
    assert len(ids) == len(set(ids)) and len(ids) <= 100, (name, len(ids))
    os.makedirs(os.path.join(HERE, 'packets'), exist_ok=True)
    with open(os.path.join(HERE, 'packets', name + '.jsonl'), 'w') as f:
        f.write(''.join(json.dumps(u, ensure_ascii=False) + '\n' for u in units))
    print(name, len(units), ids[0], ids[-1])
print('retired, never coded, left out (RD17):', skipped)
