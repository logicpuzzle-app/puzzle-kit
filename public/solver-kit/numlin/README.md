# Numberlink engine bundles

The engine files are copied from the public repository
https://github.com/wand125/numlin-solver, directory `web/www/`, after running its
`web/build.sh` (`nice -n 15`, four Cargo jobs). The engine revisions are listed in that
repository's `web/README.md`; the SAT bundle is built from cspuz_core `5402d1e`, which adds the cooperative web driver.
The DFS bundle is built from rowscan_dfs `ffceba7`.

## Hybrid and cooperative SAT

Use `solveNumlin(url, {engine: "portfolio", threads, signal, onProgress})` for the
hybrid. The return shape is unchanged. A cooperative win in the hybrid reports
`engine: "sat"` and `winner: "coop"`. `engine: "coop"` runs cooperative SAT by itself.
`"portfolio-old"` and `"portfolio-coop"` select the two measured hybrids explicitly.
`"sat"` and `"dfs"` retain their standalone schedulers. Omitting the engine still
selects `"sat"`.

`portfolio.js` starts one DFS worker. It gives DFS a 500 ms head start on boards
of at most 400 cells. On larger boards it starts SAT immediately. SAT gets the
remaining workers. With one worker the small-board delay ends in a handoff to
SAT, and large boards use SAT directly. The first proof ends the hybrid. Abort
clears the pending timer, terminates workers, and resolves once as `stopped`.
Worker failures in the cooperative hybrid end both searches with `error`.

`coop_scheduler.js` routes the `init`, `start`, `step` and `sync` messages of
`_numlin_coop`. Each worker has a persistent single-threaded wasm instance with
flow enabled. Worker zero also owns the Rust clause pool and adaptive partition.
It checks encoding fingerprints, commits distinct answers, and assigns both
sides of each accepted split. Blockers are installed before dependent clauses.
The exchange limits are eight literals and LBD four. Conflict budgets are 512,
or 128 for worker zero when it serves peers. Progress counts exhausted leaves
out of the current partition, which can grow during search. No shared memory
or cross-origin isolation headers are needed.

## SAT cube-and-conquer

cspuz_core fork (MIT). See `LICENSE-cspuz_core.txt`, including the upstream
backend notices.

`scheduler.js`, `coop_scheduler.js`, `portfolio.js`, `worker.js`, `cspuz_solver_backend.js` and
`cspuz_solver_backend.wasm` are copied byte-for-byte. In the original cube scheduler, boards of 225 cells or more
use the redundant flow constraints of the fork.

## Row-scan DFS

rowscan_dfs by wand125 (MIT), https://github.com/wand125/rowscan_dfs. See
`LICENSE-rowscan_dfs.txt`, copied from `rowscan_dfs/LICENSE`.

`dfs_solver.js`, `dfs_solver.wasm`, `dfs_worker.js` and `dfs_scheduler.js` are copied
byte-for-byte; verify each with `cmp`. DFS counts all solutions; the UI displays at
most “2 以上”.

## Local files

`answer.js` started as the same file and adds rendering options for the SDK; do not
overwrite it. `core.js` adapts the shared schedulers to the SDK and `detour.js`
checks for a rerouted second answer. Copy refreshed engine files together and do not
edit them here.

## Hybrid measurements

One run per configuration and board on a shared Linux host with Node.js 24.19
worker threads. Each pair ran the old hybrid first, immediately followed by the
cooperative hybrid. Both used eight workers in total. The old mix was one DFS,
one plain SAT and six row-scan cube SAT workers. The new mix was one DFS and
seven cooperative SAT workers including the coordinator. Times include module
loading, direction selection and the small-board delay. Load is the one-minute
load average at start and finish. All 22 runs returned one solution and the
two edge diagrams matched on each board.

| Board | Size | Old s | Old winner | Old load | New s | New winner | New load |
|---|---|---:|---|---|---:|---|---|
| p10157 | 20×20 | 7.68 | Plain | 33.35→34.21 | 3.14 | Cooperative | 34.21→34.21 |
| p2592 | 20×20 | 11.48 | Plain | 34.21→35.55 | 3.31 | Cooperative | 35.55→35.55 |
| p8740 | 20×20 | 15.84 | Plain | 35.55→35.27 | 4.16 | Cooperative | 35.27→35.27 |
| p16287 | 23×23 | 8.28 | Plain | 35.27→34.46 | 6.05 | Cooperative | 34.46→34.91 |
| p111581 | 36×20 | 12.54 | Plain | 34.91→35.52 | 11.23 | Cooperative | 35.52→35.60 |
| p7933 | 20×20 | 26.64 | Cubes | 35.60→36.51 | 9.11 | Cooperative | 36.51→37.43 |
| pp26_nl27 | 25×25 | 26.14 | Plain | 37.43→37.63 | 13.03 | Cooperative | 37.63→37.31 |
| p10504 | 25×25 | 50.00 | DFS | 37.31→35.54 | 56.29 | DFS | 35.54→36.20 |
| p113136 | 25×25 | 135.19 | Cubes | 36.20→40.46 | 30.33 | Cooperative | 40.46→38.46 |
| p2593 | 25×25 | 121.56 | Plain | 38.46→36.96 | 47.78 | Cooperative | 36.96→36.86 |
| p5242 | 36×20 | 450.38 | DFS | 36.86→32.53 | 145.69 | Cooperative | 32.53→24.69 |

The cooperative hybrid finished faster on ten of eleven boards. The geometric
mean speedup was 2.29×. On the seven boards previously won by plain SAT, it
was 2.20×, with improvements on all seven. This is the reason for the new Auto
policy. DFS still won p10504 in both mixes, with 12.6% longer elapsed time in
the new mix. On p5242 the cooperative search grew from 56 to 58 leaves, and
host load fell substantially during that run. With a single pair per board,
small differences may reflect contention. These figures measure the complete
policy change, including the different SAT rules and splitting strategy.

### Coordinator budget

With DFS disabled and eight cooperative workers, the table compares the native
adaptive driver with two wasm conflict budgets for worker zero. Other workers
always used 512. Each cell shows seconds and the one-minute load at start and
finish. Each board ran once per configuration, from left to right.

| Board | Native | Wasm, 128 | Wasm, 512 |
|---|---:|---:|---:|
| p10157 | 1.234 (24.81→24.81) | 2.57 (24.81→25.54) | 2.99 (25.54→25.90) |
| p2592 | 1.875 (25.90→25.90) | 2.18 (25.90→26.31) | 2.57 (26.31→26.31) |
| p7933 | 4.677 (26.05→26.68) | 6.47 (26.68→27.89) | 6.00 (27.89→27.74) |
| pp26_nl27 | 7.272 (27.68→27.18) | 9.42 (27.18→26.98) | 16.61 (26.98→27.86) |

The shorter slice won on three boards. Its geometric mean elapsed time was
0.82× that of 512 and 1.44× native. Worker zero therefore uses 128 while
serving peers and 512 when running alone.

### Long cooperative run

On p105079 (26×26), eight cooperative SAT workers proved one solution in
1,146.13 s in a single run with a 3,600 s limit. The initial 64 leaves grew
to 94 through 30 further splits. The one-minute host load fell from 27.89 to
15.78. There was no concurrent DFS search in this run.
