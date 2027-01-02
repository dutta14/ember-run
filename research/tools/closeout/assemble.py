#!/usr/bin/env python3
"""Milestone research closeout assembly on codebook v1.5 (first used for M13). See README.md in this folder.

  python3 research/tools/closeout/assemble.py <milestone> <A batch> <B batch> <D packet> <seed> packet
  python3 research/tools/closeout/assemble.py <milestone> <A batch> <B batch> <D packet> <seed> write
  e.g.  python3 research/tools/closeout/assemble.py m13.5 A31 B15 D20 20261266 packet

packet: validates c1/c2 (ids, keys, pinned models, codes, unique evidence), prints κ per dimension, and writes the blind
        X/Y adjudication packet adj/<D>.jsonl and its key adj-key-<D>.jsonl (randomised with <seed>).
write:  reads adj/out-<D>.jsonl and writes research/data/{decisions,defects}.{coded.principal,coded.coder,adjudicated}.v1.5-<milestone>.jsonl
        and adjudication-log.v1.5-<milestone>.jsonl. Never writes a v1.4 file. A final `defect: no` derives B1-B5 `n/a`, `duplicate` `no` (B-r).
Working files (packets, c1/, c2/, adj/) live in the gitignored research/.closeout/ ($CLOSEOUT_HOME overrides;
$CLOSEOUT_DATA overrides research/data for a dry run).
"""
import json, os, random, sys

REPO = os.path.abspath(os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..', '..'))
HERE = os.environ.get('CLOSEOUT_HOME') or os.path.join(REPO, 'research', '.closeout')
DATA = os.environ.get('CLOSEOUT_DATA') or os.path.join(REPO, 'research', 'data')
ADJ = 'adjudicator subagent, gemini-4-neon, blind to coder identity (RD18)'
MODELS = {'c1': 'claude-opus-5.6', 'c2': 'gpt-6.1-sol'}
META = ['confidence', 'evidence', 'missing_rule', 'model']
AK = ['origin', 'trigger', 'kind', 'authority', 'level', 'multi', 'supersedes', 'duplicate']
BD = ['found_by', 'area', 'severity', 'escaped', 'fixed']
BK = BD + ['duplicate', 'defect']


def rd(p):
    return [json.loads(l) for l in open(p) if l.strip()]


def w(p, rows):
    name = os.path.basename(p)
    assert 'v1.4' not in name, p
    if os.path.abspath(os.path.dirname(p)) == os.path.abspath(DATA):
        assert '.v1.5-' in name and not name.endswith('v1.5-recode.jsonl'), p
    os.makedirs(os.path.dirname(p), exist_ok=True)
    with open(p, 'w') as f:
        f.write(''.join(json.dumps(r, ensure_ascii=False, separators=(',', ':')) + '\n' for r in rows))


def kappa(pairs):
    n = len(pairs)
    if not n:
        return None
    po = sum(a == b for a, b in pairs) / n
    cats = {c for p in pairs for c in p}
    pe = sum((sum(a == c for a, _ in pairs) / n) * (sum(b == c for _, b in pairs) / n) for c in cats)
    return 1.0 if pe == 1 and po == 1 else None if pe == 1 else round((po - pe) / (1 - pe), 3)


def load(batch, keys, kind):
    packet = rd(os.path.join(HERE, 'packets', batch + '.jsonl'))
    ids = [u['id'] for u in packet]
    raw = {'A': ['decisions.raw.jsonl', 'owner-decisions.raw.jsonl'], 'B': ['defects.raw.jsonl']}[kind]
    known = {r['id'] for f in raw for r in rd(os.path.join(DATA, f))}
    out = {}
    for c in ('c1', 'c2'):
        rows = rd(os.path.join(HERE, c, batch + '.jsonl'))
        assert [r['id'] for r in rows] == ids, f'{c}/{batch}: ids differ from the packet (order or count)'
        ev = {}
        for r in rows:
            assert set(r) == {'id', *keys, *META}, f'{c} {r["id"]}: keys differ: {sorted(set(r) ^ {"id", *keys, *META})}'
            assert r['model'] == MODELS[c], f'{c} {r["id"]}: model {r["model"]} is not the pinned {MODELS[c]}'
            assert all(isinstance(r[k], str) and r[k] for k in keys), f'{c} {r["id"]}: empty code'
            d = r['duplicate']
            if kind == 'A':
                assert d == 'n/a' if not r['id'].startswith('owner:') else d in ('no', 'abstain') or (d in known and d != r['id']), f'{c} {r["id"]}: duplicate={d}'
            else:
                assert d in ('no', 'abstain') or (d in known and d != r['id']), f'{c} {r["id"]}: duplicate={d}'
                assert r['defect'] in ('yes', 'no', 'abstain'), f'{c} {r["id"]}: defect={r["defect"]}'
            assert r['supersedes'] in ('yes', 'no', 'abstain') if kind == 'A' else True, f'{c} {r["id"]}: supersedes'
            ev.setdefault(r['evidence'], []).append(r['id'])
        rep = {e: i for e, i in ev.items() if len(i) > 1}
        if rep:
            print(f'WARNING {c}/{batch}: {sum(len(i) for i in rep.values())} rows share an evidence string (v1.6 gap 47): {list(rep.values())[:3]}')
        out[c] = rows
    return packet, out


def main():
    if len(sys.argv) != 7 or sys.argv[6] not in ('packet', 'write'):
        sys.exit(__doc__)
    M, AB, BB, DP, SEED, PHASE = sys.argv[1:7]
    PA, A = load(AB, AK, 'A')
    PB, B = load(BB, BK, 'B')
    pairs = [(u, x, y, AK, 'A') for u, x, y in zip(PA, A['c1'], A['c2'])] + [(u, x, y, BK, 'B') for u, x, y in zip(PB, B['c1'], B['c2'])]
    for kind, keys, rows in (('A', AK, A), ('B', BK, B)):
        for k in keys:
            ps = [(x[k], y[k]) for x, y in zip(rows['c1'], rows['c2'])]
            print(f'{kind} {k:10} n={len(ps)} agree={sum(a == b for a, b in ps)} kappa={kappa(ps)} abstain c1={sum(a == "abstain" for a, _ in ps)} c2={sum(b == "abstain" for _, b in ps)}')
    if PHASE == 'packet':
        rng = random.Random(int(SEED))
        out, key = [], []
        for u, x, y, K, _ in pairs:
            ds = [k for k in K if x[k] != y[k]]
            if not ds:
                continue
            xc1 = rng.random() < 0.5
            X, Y = (x, y) if xc1 else (y, x)
            out.append({'id': u['id'], 'unit': u, 'disagreements': {k: {'X': X[k], 'Y': Y[k]} for k in ds},
                        'X_evidence': X['evidence'], 'Y_evidence': Y['evidence']})
            key.append({'id': u['id'], 'X': 'c1' if xc1 else 'c2'})
        w(os.path.join(HERE, 'adj', DP + '.jsonl'), out)
        w(os.path.join(HERE, f'adj-key-{DP}.jsonl'), key)
        print(f'adjudication packet adj/{DP}.jsonl: units={len(out)} codes={sum(len(o["disagreements"]) for o in out)} seed={SEED}')
        return
    need = [u['id'] for u, x, y, K, _ in pairs if any(x[k] != y[k] for k in K)]
    path = os.path.join(HERE, 'adj', f'out-{DP}.jsonl')
    adj = {r['id']: r for r in rd(path)} if need else {}
    assert list(adj) == need, f'adj/out-{DP}.jsonl ids differ from the adjudication packet'
    key = {r['id']: r['X'] for r in rd(os.path.join(HERE, f'adj-key-{DP}.jsonl'))} if need else {}

    def coded(rows, batch, coder, K):
        return [{'id': r['id'], 'batch': batch, 'codebook': 'v1.5', 'coder': coder, **{k: r[k] for k in K}, **{k: r[k] for k in META}} for r in rows]
    w(os.path.join(DATA, f'decisions.coded.principal.v1.5-{M}.jsonl'), coded(A['c1'], AB, 'principal', AK))
    w(os.path.join(DATA, f'decisions.coded.coder.v1.5-{M}.jsonl'), coded(A['c2'], AB, 'coder', AK))
    w(os.path.join(DATA, f'defects.coded.principal.v1.5-{M}.jsonl'), coded(B['c1'], BB, 'principal', BK))
    w(os.path.join(DATA, f'defects.coded.coder.v1.5-{M}.jsonl'), coded(B['c2'], BB, 'coder', BK))
    log, outs, stat = [], {'A': [], 'B': []}, {'principal': 0, 'coder': 0, 'other': 0}
    for u, x, y, K, kind in pairs:
        ds = [k for k in K if x[k] != y[k]]
        o = {'id': u['id'], 'codebook': 'v1.5', 'adjudicator': ADJ if ds else 'none needed (full agreement)', **{k: x[k] for k in K}}
        if ds:
            j = adj[u['id']]
            assert set(j['final']) == set(ds), (u['id'], ds, j['final'])
            for k in ds:
                f = j['final'][k]
                o[k] = f
                m = 'principal' if f == x[k] else 'coder' if f == y[k] else 'other'
                stat[m] += 1
                ch = j.get('chose', {}).get(k)
                if ch in ('X', 'Y') and m != 'other':
                    assert (ch == 'X') == (key[u['id']] == ('c1' if m == 'principal' else 'c2')), (u['id'], k, 'chose disagrees with the key')
                log.append({'id': u['id'], 'dimension': k, 'principal': x[k], 'coder': y[k], 'final': f, 'matched': m,
                            'reason': j['reason'][k], 'missing_rule': j.get('missing_rule', ''), 'adjudicator': 'gemini-4-neon'})
        if kind == 'B' and o['defect'] == 'no':
            derived = {k: 'n/a' for k in BD if o[k] != 'n/a'}
            if o['duplicate'] != 'no':
                derived['duplicate'] = 'no'
            o.update({k: 'n/a' for k in BD}, duplicate='no')
            if derived:
                o['derived'] = sorted(derived)
        outs[kind].append(o)
    w(os.path.join(DATA, f'decisions.adjudicated.v1.5-{M}.jsonl'), outs['A'])
    w(os.path.join(DATA, f'defects.adjudicated.v1.5-{M}.jsonl'), outs['B'])
    w(os.path.join(DATA, f'adjudication-log.v1.5-{M}.jsonl'), log)
    left = [(r['id'], k) for r in outs['A'] + outs['B'] for k in r if r[k] == 'abstain']
    print(f'written {M}: decisions={len(outs["A"])} defects={len(outs["B"])} adjudicated codes={len(log)} matched={stat} abstain left={left}')


if __name__ == '__main__':
    main()
