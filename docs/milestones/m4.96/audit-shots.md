# M4.96 audit: shot commands

These commands produced the screenshots behind the [M4.96 audit](../../fidelity-audit.md#m496-audit-2026-12-23). The shots go to `docs/milestones/m4.96/screens/`, which is gitignored. None of this runs the Playwright E2E suite.

## Build under audit

Commit `9c470af` (M4.94 plus the haze fix), built in a separate worktree so the M4.95 work in progress in the main tree stays untouched. The lead prepared and served this build before the audit; the commands below are an equivalent sketch:

```sh
git worktree add ../ember-run-play 9c470af
cd ../ember-run-play && npm ci
npx vite build --outDir node_modules/.dist-m496
npx vite preview --outDir node_modules/.dist-m496 --port 4397 --host 127.0.0.1
```

## Shots

Run from the main repo. The script `scripts/m496-shots.mjs` adapts `m45-gate-shots`, `m45-u-shots`, `m45-actor-shots` and `m494-shots`. Its environment variables:
- `DPR`: `1`, `2` (1280×720 @2×) or `mobile` (390×844 @2×).
- `TIERS`: any of `high`, `medium` and `low`.
- `RUNS`: any of `wide`, `scenes`, `meadow`, `actors`, `ui` and `motion`.
- `STALE=1`: skips the camera settle, to reproduce the owner's stale paused frames.

```sh
OUT=docs/milestones/m4.96/screens
URL=http://127.0.0.1:4397/

# Wide calm and fire, High, desktop: with and without the camera settle
STALE=1 DPR=2 TIERS=high RUNS=wide node scripts/m496-shots.mjs $OUT $URL
DPR=2 TIERS=high RUNS=wide node scripts/m496-shots.mjs $OUT $URL

# High, desktop: scenes, actors, motion and UI
DPR=2 TIERS=high RUNS=scenes,meadow,actors,motion,ui node scripts/m496-shots.mjs $OUT $URL

# Medium and Low, desktop
DPR=2 TIERS=medium,low RUNS=wide,scenes,actors node scripts/m496-shots.mjs $OUT $URL

# Phone, High and Low
DPR=mobile TIERS=high,low RUNS=wide,scenes node scripts/m496-shots.mjs $OUT $URL
DPR=mobile TIERS=high RUNS=ui,actors node scripts/m496-shots.mjs $OUT $URL

# Meadow re-run (the first meadow attempt found no meadow on seeds 1, 2 and 4), using the e2e m4-refuges recipe
# (seed 3, autopilot backburn offset 30, braking onto the meadow span)
DPR=2 TIERS=high RUNS=meadow node scripts/m496-shots.mjs $OUT $URL
```

The script writes a per-shot log of sim state to `a-log-<tag>.txt`. It includes fox x, fire gap, refuge states and cue counts.

## Crops and contact sheets (Python with PIL)

The crops are cut from the full frames:

| Crop | Source |
|---|---|
| `a-crop-owl-swoop-high-2x.png` | `a-actor-high-owl-2x` |
| `a-crop-line-high-2x.png` | `a-actor-high-calm-2x` |
| `a-crop-bottomedge-high-2x.png` | `a-actor-high-calm-2x`, rows 1380–1440 |
| `a-crop-hotprops-high-2x.png` | `a-burnt-high-2x` |
| `a-crop-edgeglow-m390.png` | `a-wide-high-s1-calm60-m390` |

The `c-*.png` contact sheets put tiers and phone screens side by side. Each was made with a variation of this:

```sh
python3 -c "from PIL import Image; Image.open('a-actor-high-calm-2x.png').crop((x0,y0,x1,y1)).resize((w*2,h*2)).save('a-crop-...png')"
```
