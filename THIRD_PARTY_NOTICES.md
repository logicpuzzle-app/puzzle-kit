# Third-party notices

## NPGenerator 2007

The bundled `src/wasm/npgen/npgen_bg.wasm` module is built from the Rust
rewrite in `../../Puzzle/npgenerator/rust`.

- Original work: Number Place Generator Version 2.0.2
- Copyright: © 2007 Time Intermedia Corporation
- Director: Hirofumi Fujiwara
- Puzzler: Naoki Inaba
- Programmer: Masaya Kiwada
- License: GPL-3.0-or-later

The corresponding source is included in this workspace under
`Puzzle/npgenerator/rust`. The Wasm module and the code that links it remain
subject to the GNU General Public License, version 3 or later. PuzzleKit's
pre-existing MIT-licensed code retains its existing copyright and license;
distributors are responsible for complying with the GPL obligations created
by distributing the combined application.

## IPAex fonts

The print exporter uses the unmodified IPAex Mincho and IPAex Gothic fonts,
[version 004.01](https://moji.or.jp/ipafont/ipaex00401/). Both are distributed
under the [IPA Font License Agreement v1.0](public/fonts/ipa/IPA_Font_License_Agreement_v1.0.txt).

## solver-kit browser SDK 1.15.0

`public/solver-kit/` contains the unmodified SDK, browser workers and WebAssembly
assets from [solver-kit at 469201b](https://github.com/logicpuzzle-app/solver-kit/tree/469201bc77ccad99c31869205c3b81764733d6a2/web/web).
See the bundled [license](public/solver-kit/LICENSE.txt),
[third-party notices](public/solver-kit/THIRD_PARTY_NOTICES.md),
[cspuz_core notices](public/solver-kit/numlin/LICENSE-cspuz_core.txt) and
[rowscan_dfs license](public/solver-kit/numlin/LICENSE-rowscan_dfs.txt).

The upstream `pkg/solver_wasm_bg.wasm` includes NPGenerator and is distributed
under [GPL-3.0-or-later](public/solver-kit/COPYING.txt).
[Source and build files](https://github.com/logicpuzzle-app/solver-kit/tree/469201bc77ccad99c31869205c3b81764733d6a2)
include the [NPGenerator submodule](https://github.com/logicpuzzle-app/npgenerator/tree/af86c53171d4733749208753ec36faf99c8c0b29).
The pinned file hashes are in `scripts/solver-kit.lock.json` in this repository.
