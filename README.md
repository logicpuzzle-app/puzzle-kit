# Puzzle Kit

> **Warning**: This project is under active development. Breaking changes may occur frequently.

A web-based puzzle editor for creating and solving logic puzzles. Built with React + TypeScript + Vite.

**Demo:** https://puzzle-kit.logicpuzzle.app/

## Features

- Multiple grid types: Square, Hexagonal, Triangular, Isometric (3D cube)
- Drawing tools: Lines, surfaces, numbers, symbols, cages, thermometers, arrows
- Problem/Answer layer separation
- Export/Import puzzles as JSON
- PNG export
- [Print-ready board materials from Penpa+](docs/svg-export/README.md) at `/svg-export` (CMYK PDF and SVG)
- Undo/Redo support
- [Rule database and constraint sets](docs/rule-kit.md) for editing, playing and checking named sets and variants

## Getting Started

```bash
# Install locked dependencies
npm ci

# Copy environment file and configure Firebase (optional)
cp .env.example .env.local

# Start development server
npm run dev

# Build the standalone app
npm run build

# Build library artifacts independently of the app in dist/
npm run build:lib
npm run check:rule-kit
npm run check:package
```

See [Publishing the catalog on Firebase Hosting](docs/rule-kit.md#publishing-the-catalog-on-firebase-hosting) for the site build with approved rules, Engine and the Tapa collection.

## Development and QA

Generate the [offline QA list](docs/qa-list.md) with `npm run qa:list -- /path/to/new-qa-directory` to compare standard examples, UI actions and saved results.

Board and reference changes follow the [board ID contract](docs/board-id-contract.md)
and its [migration inventory](docs/board-id-migration.md).

See [Testing and development harness](docs/testing.md) for unit/E2E commands,
local scenario debugging, and before/after video capture. The latest verification is in [touch and WebKit QA results](docs/qa/2026-09-06-touch-webkit.md),
with [before/after recordings](docs/qa/evidence-touch-webkit-20260906/README.md).

## Solver Backend

The [Rust and WebAssembly algorithms](docs/algorithms.md) run standard
checklists and produce conflict explanations locally.
Open `/rules/?source=presets` for all 142 standard puzzles, including Creek,
Stostone, Cross the Streams, Disconnection, Dominion, Light and Shadow, Ripple Effect, Roma, Tontonbeya, Skyscrapers, Doppelblock, Easy as ABC,
Yajisan-Sokoban, Slalom, Pencils, School Trip, Building Walk, Herugolf, Castle Wall, Loop Special, Coffee Milk, Mintonette, Firefly, Hebi-Ichigo, Army Ants, Time Bomb, Nurimaze, Litherslink, Nurikabe Loop, Key West, Slant, Shakashaka, Slash Pack, Star Battle, Tents, No Three, Tetrochain K and Y, Guide Arrow, Yajisan Kazusan,
Araf, Fillmat, Four Cells, Five Cells, Heteromino, Square Jam, Double Choco, Sendai-Miyagi, La Paz, Narrowfence, NIKOJI,
Sashigane, Compass, Tetrominous, Pentominous, Lohkous, Rail Pool, Nanameguri, Country Road, Detour,
Double Back, Moon or Sun, Nagenawa, All or Nothing, Yajilin (Regions),
Barns, Energy Walk, Firewalk, Forest Walk, Geradeweg, Ice Walk, Koburin, Morning Walk,
Reflect Link, Ring-Ring and Water Walk.
Choose **Play example**, **Editor**, then **Solve**.
This view uses [solver-kit](https://github.com/logicpuzzle-app/solver-kit)
even in installations with optional rule packs. The browser loads the SDK
and its WebAssembly workers on demand from `public/solver-kit/`. No service, Rust
toolchain or separate solver installation is required. See the
[supported formats](docs/rule-kit.md#built-in-solver) and
[third-party notices](THIRD_PARTY_NOTICES.md).

## NPGenerator WebAssembly

Choose **New → NPGenerator…** to open the Number Place generator. The dialog
exposes solve/evaluate, pattern generation, symmetric random generation,
benchmarking, all solver-method and uniqueness switches, difficulty bounds,
forbidden numbers, sizes 2–25, rectangular/random/custom blocks, diagonal
constraints, deterministic seeds, and NPGenerator XML import/export.
An imported file is marked **Not judged** until you run an evaluation.
XML export preserves the primary block, additional constraint groups, hidden
digits and initial solution seed. Kit reopens the serialized matrices with
the bundled WebAssembly reader before downloading. SudokuPad export is
unavailable when extra constraint groups are present.

The checked-in Wasm artifact is rebuilt from the verified Rust port with:

```bash
npm run build:npgen-wasm
```

Generation runs in a Web Worker so the editor UI remains responsive.

### Browser test

Install the Playwright-managed browsers once, then run the development and built-app
end-to-end tests:

```bash
npx playwright install chromium webkit
npm run test:e2e
npm run build
npm run qa:production
```

The built-app Chromium cases use `@production` and run once against the build.
`npm run qa:check` and `npm run qa:production` keep the newest 5 timestamped runs of each kind in
`artifacts/check/` and delete older ones before starting. Set `QA_KEEP_RUNS` to another number,
or to `all` to keep everything. Named folders there are never deleted.
See [testing and before/after capture](docs/testing.md) for development debugging and optional UI recordings.

## Library Usage

Use the [library entry points](docs/library-usage.md) or the [embedded example](docs/embedded-example.md).
The library builds into `dist-lib/`. Use the package names such as `puzzle-kit/rule-kit` to import it.
The web application, including any locally installed puzzle packs, builds into `dist/`.

## Environment Variables

Firebase integration is optional. To enable it, create `.env.local` with your Firebase credentials:

```
VITE_FIREBASE_API_KEY=your-api-key
VITE_FIREBASE_AUTH_DOMAIN=your-project.firebaseapp.com
VITE_FIREBASE_PROJECT_ID=your-project-id
...
```

See `.env.example` for all available options.

## Acknowledgments

This project is inspired by these wonderful tools:

**pzpr family**
- [pzprjs](https://github.com/sabo2/pzprjs)
- [pzpr-puzzlink](https://github.com/robx/pzpr-puzzlink)

**penpa family**
- [penpa-edit (original)](https://github.com/opt-pan/penpa-edit/)
- [penpa-edit (enhanced)](https://github.com/swaroopg92/penpa-edit)

**Kudamono editor**
- [Kudamono](https://pedros.works/kudamono/)

## License

The pre-existing Puzzle Kit source is MIT-licensed; see [LICENSE](LICENSE).
The bundled NPGenerator Wasm component is GPL-3.0-or-later. See
[THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md) before distributing the
combined application.
