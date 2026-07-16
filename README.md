# Valence

Valence is a browser-based, chemistry-themed tower-defense game. Unstable matter streams from an inlet toward a collector; you freely place towers beside the paths to break the matter into harmless atoms before it escapes.

## Install

Requires Node.js (npm 10 or later).

```bash
npm ci
```

## Development

```bash
npm run dev
```

This starts Vite's development server. The game will scale to fit the browser window while keeping the full 1280 × 720 stage visible.

## Production build

```bash
npm run build
```

The static site is built into `dist/` with a relative base path, so it works when served from any sub-path.

```bash
npm run preview
```

Serves the built `dist/` locally for a quick check.

## Controls

- **Mouse**: click a tower in the shop to enter build mode, then click a legal spot on the board to place it. Click a built tower to select it.
- **Shop hotkeys**: `1`–`7` select the seven towers in order.
- **U**: upgrade the selected tower (tier II, then choose a tier-III branch when prompted).
- **S**: sell the selected tower.
- **T**: cycle targeting priority (`first` → `last` → `nearest` → `farthest` → `strongest` → `weakest`).
- **I**: toggle inert-priority on the selected damage tower.
- **Space**: start the next round, or pause/resume a live round in place.
- **F**: cycle game speed (`1×` / `2×` / `3×`).
- **M**: toggle audio mute.
- **Esc**: cancel build/selection or open the pause menu.

## Assets

All sprites, animations, particle systems, sound effects, and music under `public/assets/` were produced during this build using the on-`PATH` asset-generation tools (`draw`, `draw-sheet`, `particle-2d`, `sfx-synth`, `sfx-sample`, `music`) and then committed. The production build bundles only the committed assets and does not invoke those tools.
