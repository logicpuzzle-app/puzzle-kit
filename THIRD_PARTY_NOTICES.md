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


## Kit algorithms

Dependency notices for the embedded WebAssembly module built from the locked
Rust sources in `algorithms/`.

### itoa 1.0.19, proc-macro2 1.0.107, quote 1.0.47, serde 1.0.230, serde_core 1.0.230, serde_derive 1.0.230, serde_json 1.0.157, syn 3.0.10, unicode-ident 1.0.27, zmij 1.0.23

```text
Permission is hereby granted, free of charge, to any
person obtaining a copy of this software and associated
documentation files (the "Software"), to deal in the
Software without restriction, including without
limitation the rights to use, copy, modify, merge,
publish, distribute, sublicense, and/or sell copies of
the Software, and to permit persons to whom the Software
is furnished to do so, subject to the following
conditions:

The above copyright notice and this permission notice
shall be included in all copies or substantial portions
of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF
ANY KIND, EXPRESS OR IMPLIED, INCLUDING BUT NOT LIMITED
TO THE WARRANTIES OF MERCHANTABILITY, FITNESS FOR A
PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT
SHALL THE AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY
CLAIM, DAMAGES OR OTHER LIABILITY, WHETHER IN AN ACTION
OF CONTRACT, TORT OR OTHERWISE, ARISING FROM, OUT OF OR
IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER
DEALINGS IN THE SOFTWARE.
```

### memchr 2.8.4

```text
The MIT License (MIT)

Copyright (c) 2015 Andrew Gallant

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in
all copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN
THE SOFTWARE.
```

### unicode-ident 1.0.27

```text
UNICODE LICENSE V3

COPYRIGHT AND PERMISSION NOTICE

Copyright © 1991-2023 Unicode, Inc.

NOTICE TO USER: Carefully read the following legal agreement. BY
DOWNLOADING, INSTALLING, COPYING OR OTHERWISE USING DATA FILES, AND/OR
SOFTWARE, YOU UNEQUIVOCALLY ACCEPT, AND AGREE TO BE BOUND BY, ALL OF THE
TERMS AND CONDITIONS OF THIS AGREEMENT. IF YOU DO NOT AGREE, DO NOT
DOWNLOAD, INSTALL, COPY, DISTRIBUTE OR USE THE DATA FILES OR SOFTWARE.

Permission is hereby granted, free of charge, to any person obtaining a
copy of data files and any associated documentation (the "Data Files") or
software and any associated documentation (the "Software") to deal in the
Data Files or Software without restriction, including without limitation
the rights to use, copy, modify, merge, publish, distribute, and/or sell
copies of the Data Files or Software, and to permit persons to whom the
Data Files or Software are furnished to do so, provided that either (a)
this copyright and permission notice appear with all copies of the Data
Files or Software, or (b) this copyright and permission notice appear in
associated Documentation.

THE DATA FILES AND SOFTWARE ARE PROVIDED "AS IS", WITHOUT WARRANTY OF ANY
KIND, EXPRESS OR IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF
MERCHANTABILITY, FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT OF
THIRD PARTY RIGHTS.

IN NO EVENT SHALL THE COPYRIGHT HOLDER OR HOLDERS INCLUDED IN THIS NOTICE
BE LIABLE FOR ANY CLAIM, OR ANY SPECIAL INDIRECT OR CONSEQUENTIAL DAMAGES,
OR ANY DAMAGES WHATSOEVER RESULTING FROM LOSS OF USE, DATA OR PROFITS,
WHETHER IN AN ACTION OF CONTRACT, NEGLIGENCE OR OTHER TORTIOUS ACTION,
ARISING OUT OF OR IN CONNECTION WITH THE USE OR PERFORMANCE OF THE DATA
FILES OR SOFTWARE.

Except as contained in this notice, the name of a copyright holder shall
not be used in advertising or otherwise to promote the sale, use or other
dealings in these Data Files or Software without prior written
authorization of the copyright holder.
```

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
