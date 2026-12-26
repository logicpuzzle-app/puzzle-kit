# Puzzle Kit algorithms

The app and library include a WebAssembly module built from `algorithms/`.
Normal builds consume a checked-in byte string. They require neither Rust nor a
network request for this module. The app's built-in solver uses a dedicated
Worker, while a call through the library adapter runs on the calling thread.
Use a Worker for an interactive host. Allow WebAssembly in the host's content
security policy, e.g. with `'wasm-unsafe-eval'` in `script-src`.

## Responsibilities

- Rust evaluates the 24 built-in checklists, highlights, board connectivity,
  room and section membership, supplementary conflict explanations and native
  constraint search. The search supports Slitherlink, Masyu, Yajilin,
  Heyawake, Nurikabe and Nurimisaki.
- TypeScript selects the applicable constraints and provider, projects the
  editor state, performs format checks and restores the result for display.
  It handles plugin registration, editing, history, persistence, cancellation
  and rendering. The saved backend name `solver-kit` continues to select the
  built-in solver.
- cspuz, installed rule programs, Tapa packs and NPGenerator retain their
  own WebAssembly providers. Installed programs and cspuz keep their existing
  precedence. An installed rule program remains authoritative for a verdict.
  Optional Rust explanations may identify a conflict on that same input.

## Boundary and failures

A JSON request contains a single operation. All positions come from an explicit
lookup for one board, kind and call. A projected index has no meaning on
another board or after an edit. Puzzle Kit resolves Grid and Topology IDs
through their own lookups. It uses the original projection to restore results
and drops stale Worker results. It never stores solver indices as board IDs.
An unsupported layer or unresolved reference cannot silently erase a given.

The module has no host imports. It exports `memory`, `reserve`, `run` and
`result_len`. Allocation and ownership stay with Rust. The host copies UTF-8
bytes in and decodes the response before the next synchronous request. A
malformed request, a blocked module or a trap returns no result. Validators
then report an unavailable check. A missing explanation preserves the verdict.

The solver requires a complete, nonempty square-cell rectangle with at most
4,096 cells. Individual presets impose further input constraints. The search
stops once it proves uniqueness, exhausts all possibilities, finds a second
solution or reaches its node budget (up to 100,000). The editor also stops
the Worker after 30 seconds. Only a unique solution yields a complete answer.
Partial overlays contain deductions made without guessing. An unsupported
input is an error. An exhausted budget leaves uniqueness unknown.

## Rebuild and test

The release compiler runs on Apple Silicon macOS (aarch64-apple-darwin).
Use Rust 1.99.0, its standard library sources and the locked dependency graph.
Run these commands from the repository root with Node 24.

```sh
rustup toolchain install 1.99.0 --profile minimal --component rust-src,rustfmt,clippy --target wasm32-unknown-unknown
export RUSTUP_TOOLCHAIN=1.99.0
cargo fmt --manifest-path algorithms/Cargo.toml --check
cargo clippy --manifest-path algorithms/Cargo.toml --locked --all-targets -- -D warnings
cargo clippy --manifest-path algorithms/Cargo.toml --locked --target wasm32-unknown-unknown -- -D warnings
cargo test --manifest-path algorithms/Cargo.toml --locked
# On both Linux and macOS, compare execution with the shipped module
node scripts/build-algorithms.mjs --compare
# Regenerate the embedded file on the release host after a Rust change
npm run build:algorithms
npm run check:algorithms
npm run test:unit
npm run build:lib
npm run check:rule-kit
npm run check:package
```

Commit the regenerated `src/algorithms/bytes.ts` with each Rust change.
The build script remaps local paths, checks the ABI and embeds a SHA-256
digest. CI compares the complete generated file on the release host. Linux
and macOS also compare computed results with the shipped module, as LLVM
can produce different instruction streams by host. A mismatch requires reviewing
the compiler revision, lockfile and source before updating the artifact.

With the [Engine examples](rule-kit.md) installed, run `npm run check:builtins`
to solve the supported fixtures in the built-in module and validate the result
using the corresponding preset. This command reads fixture data only.
