# S0: architecture

[← S0](README.md) · How the mockups are built. S0 writes no studio app code; this covers only the static mockups.

## 1. Layout

```
studio/mockups/              never ships, never imported by src/
  index.html                 a contents page: every screen and flow, linked
  <screen>.html              one page per screen or flow the spec names
  styles/tokens.css          the design spec's tokens (type, spacing, colour, focus)
  styles/studio.css          shell, workspace pattern and panel styles
  scripts/mockup.js          vanilla JS: switching panel states, opening dialogs,
                             fake undo/redo and save flows; no network, no storage
  data/registry-sample.js    snapshot of real registry entries (decision 4)
```

## 2. Rules

- **No game code.** Nothing under `studio/mockups/` imports from `src/` or `node_modules/`. No framework, no build step: the files are served as they are.
- **No images in git** (AGENTS.md). The viewport is an inline SVG placeholder (decision 2). Icons are inline SVG or text.
- **Serving:** `npm run studio:mockups` runs `vite studio/mockups --port 5181 --strictPort`. Port 5180 stays reserved for S1's `npm run studio`.
- **Out of the game build:** the game builds from the root `index.html`, which reaches nothing in `studio/`; knip's `project` doesn't include `studio/`. The engineer measures both player bundles before and after (unchanged expected).
- **The sample registry** is produced once by a throwaway script reading `src/config/registry.ts`, then committed as plain data with the source commit noted in its header. The script is not committed (no dead code).
- **Fidelity:** the mockups show layout, states, copy and flows faithfully at 1440×900, and hold at 1280×720 and 2560×1440. Interactions that only S1 can make real (live 3D, real save) are simulated and labelled.

## 3. What S1 takes from S0

S1 builds the real studio (React, `src/studio-api/`) to match `design-spec.md` and `copy.md`, and its exit test includes "matches the approved S0 mockups". `tokens.css` names are the ones S1's styles use.

## Research requests

| Request | Status | Why |
| --- | --- | --- |
| — | none open | — |
