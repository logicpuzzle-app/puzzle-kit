# Library Usage (Embedded UI + Headless)

`puzzle-kit` can be consumed as a library in two modes:

- **Headless**: use core logic and (optionally) compat parsers/exporters.
- **UI embed**: use the runtime store + React components.

This is exposed as **entrypoints** under `src/lib` (logical split, no package publish required yet).

## Entrypoints

- `src/lib/core.ts`
  - Pure logic/types: `types`, `constraints`, `solver`, and key utilities.
  - Topology helpers are under the `topology` namespace.
  - Grid adjacency is exposed as `getAdjacentCellsFromGrid` (to avoid topology name collisions).
- `src/lib/rule-kit.ts`
  - Run `npm run check:rule-kit` after the library build to verify the `puzzle-kit/rule-kit` package export in Node.js and TypeScript (NodeNext).
  - [Rule database and constraint sets](rule-kit.md) for name-independent lookup, composition, variants and access to compatible solvers.
- `src/lib/compat.ts`
  - Import/export formats and legacy conversions:
    - Penpa, puzz.link, pzprv3, legacy directionalClues merge.
- `src/lib/runtime.ts`
  - Zustand store + action executor (UI-agnostic).
  - `createPuzzleStore()` returns a store + executor pair for embedded usage.
  - `createModalStore()` returns a modal store for isolated UI state.
- `src/lib/react.ts`
  - React components for embedding (`PuzzleKitApp`, `PuzzleCanvas`, panels).
  - `PuzzleStoreProvider` + `ModalStoreProvider` for supplying custom store instances.
  - `createModalStore` for per-embed modal state.

## Browser solvers

When using `solverRegistry` or `solverWorkerManager`, copy the complete
`public/solver-kit/` directory from the package to `/solver-kit/` on your
application's origin. Serve JavaScript modules with a JavaScript MIME type
and `.wasm` with `application/wasm`. Keep the notices and license files with
the SDK. Module workers and WebAssembly must be permitted by the host.
The editor loads the SDK on demand. Importing the library does not launch a
worker. `cspuzWorkerManager` remains a compatibility entry point for its
original 14 presets and routes through the same SDK.

See the [preset restrictions and verification steps](rule-kit.md#built-in-solver).

## Example (Headless)

```ts
import { PuzzleState, constraintCatalog, getDirectionalCluesFromElements } from './src/lib/core';
import { parsePuzzlinkUrl } from './src/lib/compat';

const data = parsePuzzlinkUrl('https://puzz.link/p?slither/5/5/cbcbcddad');
if (data) {
  const schema = constraintCatalog.getSchema(data.puzzleType ?? '');
  const clues = getDirectionalCluesFromElements(data.state.problem);
  // ...
}
```

## Example (UI Embed)

```tsx
import React from 'react';
import {
  PuzzleKitApp,
  PuzzleCanvas,
  PuzzleStoreProvider,
  ModalStoreProvider,
  createModalStore,
} from './src/lib/react';
import { createPuzzleStore } from './src/lib/runtime';

const { useStore } = createPuzzleStore();
const modalStore = createModalStore();

export const EmbeddedPuzzle = () => (
  <PuzzleStoreProvider store={useStore}>
    <ModalStoreProvider store={modalStore}>
      <PuzzleKitApp />
      <PuzzleCanvas />
    </ModalStoreProvider>
  </PuzzleStoreProvider>
);
```

## Example (Embedded Page)

See:
- `puzzle-kit/docs/embedded-example.md`

## Notes

- Directional numbers are stored in `numbers` with `direction`/`angle`.
- Legacy `directionalClues` exists only in compat import/export paths.
- For topology queries, use `topology.getAdjacentCells(...)` etc.
- UI components use the store from `PuzzleStoreProvider` when supplied.
- Modal state can be isolated per embed with `ModalStoreProvider`.
- Build the library with `npm run build:lib`. Its output is now `dist-lib/`. The application uses `dist/` and can be built independently.
- Import through the package exports, for example `puzzle-kit/rule-kit`. If a local script reads generated files by path, change its library root from `dist/` to `dist-lib/`.
- Run `npm run check:package` after the library build. The check creates a temporary archive with `npm pack --offline --ignore-scripts`, verifies the file list and extracts it with `tar`. An isolated consumer loads `puzzle-kit/rule-kit` in Node.js and checks its types with TypeScript in NodeNext mode. The temporary directory is removed after the check. Nothing is published.
- Keep both rule data files (`branchConditions.json` and `relationProfiles.json`) in the library. The local Engine and Tapa packs belong to the application.
- A future step can split these entrypoints into separate npm packages.
