// Compare release and host builds at the actual WebAssembly ABI. A host
// may make different LLVM optimization decisions for the same wasm32 target.
import assert from 'node:assert/strict';

function client(bytes) {
  const { memory, reserve, run, hit, grid, result_len: length } =
    new WebAssembly.Instance(new WebAssembly.Module(bytes)).exports;
  const call = request => {
    const data = Buffer.from(JSON.stringify(request));
    const ptr = reserve(data.byteLength);
    assert(ptr);
    new Uint8Array(memory.buffer, ptr, data.length).set(data);
    const answer = run();
    if (!answer) { assert.equal(length(), 0); return null; }
    return JSON.parse(Buffer.from(memory.buffer, answer, length()).toString());
  };
  call.hit = (kind, x, y, r, values) => {
    const ptr = reserve(values.length * 8);
    assert(ptr);
    const view = new DataView(memory.buffer, ptr, values.length * 8);
    values.forEach((v, i) => view.setFloat64(8 * i, v, true));
    const index = hit(kind, x, y, r);
    assert.equal(length(), 0);
    return index;
  };
  call.grid = (kind, x, y, radius, values) => {
    const ptr = reserve(values.length * 8);
    assert(ptr);
    const view = new DataView(memory.buffer, ptr, values.length * 8);
    values.forEach((v, i) => view.setFloat64(8 * i, v, true));
    const out = grid(kind, x, y, radius);
    if (!out) { assert.equal(length(), 0); return null; }
    assert(length() % 8 === 0 && length() <= ((kind >= 30 && kind <= 32 || kind >= 39 && kind <= 45) ? 16*1024*1024 : kind === 35 || kind === 36 ? 96 : 64));
    const data = new DataView(memory.buffer, out, length());
    return Array.from({ length: length() / 8 }, (_, i) => data.getFloat64(i * 8, true));
  };
  return call;
}

export function compareModules(embedded, rebuilt) {
  const shipped = client(embedded), local = client(rebuilt);
  let count = 0;
  function pick(expected, ...args) {
    assert.equal(shipped.hit(...args), expected);
    assert.equal(local.hit(...args), expected);
    count++;
  }
  for (let i = 1; i <= 64; i++) {
    const k = i / 8, p = Math.PI + i;
    const ring = [0, 0, k, 0, k, k, 0, k];
    const cell = [k/2, k/2, 4, ...ring];
    pick(0, 2, 0, k/2, 0, ring);
    pick(-1, 2, k, k/2, 0, ring);
    pick(0, 1, k/2, k/2, 0, cell);
    pick(-1, 1, k/2, k/2, Infinity, [...cell, ...cell]);
    pick(-2, 1, k/2, k/2, Infinity, [...cell, 0, 0, 3.5, ...ring]);
    pick(1, 0, p, k, Infinity, [0,0,p,k]);
    pick(-1, 0, k, 0, k, [0,0]);
    pick(-1, 0, 0, 0, Infinity, [p,0,-p,0]);
    pick(-2, 0, 0, 0, Infinity, [0,0,0,NaN]);
  }
  for (let i = 1; i <= 64; i++) {
    const size = i / 2, pad = 3, mid = pad + size / 2;
    const rect = [2, 3, size, pad, 1, 2, 0, 3];
    function sample(expected, kind, x, y, radius = 0, fields = rect) {
      for (const api of [shipped, local]) assert.deepEqual(api.grid(kind, x, y, radius, fields), expected);
      count++;
    }
    sample(null, 0, mid, mid);
    const choices = [3, 0, 3*size, 4*size, -3*size, 4*size, size, 0];
    sample([2, size], 19, 0, 0, size, choices);
    sample(null, 19, 0, 0, size, [3,1,...choices.slice(2)]);
    sample([0, 5*size], 19, 0, 0, Infinity, [2,0,...choices.slice(2)]);
    sample([2, size], 19, 0, 0, size*2, [3,3,...choices.slice(2)]);
    sample(null, 19, 0, 0, size*2, [3,4,...choices.slice(2)]);
    sample(null, 19, 0, 0, size, [3,1,...choices.slice(2,-1),NaN]);
    sample([0,0], 0, mid + 3*size, mid + size);
    sample([-1,-3], 1, mid, mid);
    sample([0,0], 2, pad, pad);
    sample(null, 2, mid, pad, Infinity);
    sample([0,0,0], 3, mid, pad);
    sample([0,0,1], 3, pad, mid);
    sample(null, 3, pad, pad, size);
    sample([1], 4, pad + 8*size, pad + 3*size);
    sample([-1,-3], 5, mid, mid);
    sample([1,1], 6, mid, mid);
    sample([1,0], 7, mid, mid);
    sample([0,1], 8, mid, mid);
    sample([1,1,0,0,0,2], 9, 1, 0);
    sample([1,0,1,2], 10, 1, 0);
    sample(null, 3, mid, pad, size, rect.slice(1));
    sample(null, 3, NaN, pad, size);
    const alt = size * Math.sqrt(3) / 2;
    const tri = [0,4,3,1,0,0,0,0], pyr = [1,0,4,2,0,0,0,0];
    sample([0], 20, size/4, alt/2, size, tri);
    sample([-1,0,0], 21, 0, alt/2, size, tri);
    sample([0,0,1], 21, size/4, alt/2, size, tri);
    sample(null, 21, 0, 0, size, pyr);
    sample([size/2,alt*(2/3)], 22, 0, 0, size, tri);
    sample([0,alt*(2/3),-size/2,-alt/3,size/2,-alt/3], 23, 0, 0, size, tri);
    sample([0,1,2,1,1,2], 24, 1, 1, size, tri);
    sample([0,1,2,1,0,0], 24, 1, 1, size, pyr);
    sample([5], 25, 3, 3, size, tri);
    sample([0], 26, 2, 3, size, tri);
    sample([1], 26, 2, 3, size, pyr);
    sample([7,15], 27, 6, 3, size, pyr);
    sample([6,3], 28, 15, 0, size, pyr);
    sample(null, 28, 16, 0, size, pyr);
    sample([7,4,11,8,4,16,15,20], 29, 0, 0, size, pyr);
    sample([3*size,2*alt+alt*(2/3),0,0,0,2,-1,-1,16,17,18],30,0,0,size,pyr);
    sample([3*size,2*alt,1,2],31,0,0,size,pyr);
    sample([2.75*size,2*alt+alt*(2/3)-alt/6,1,2,3*size,2*alt+alt*(2/3)+alt/3,1,3],32,0,0,size,pyr);
    sample(null,30,0,4,size,pyr);
    sample(null,29,0,0,size,[0,1e8,1,0,0,0,0,0]);
    const tiny = [1,1,0,0,0,0,0,0];
    const corners = shipped.grid(40, 0, 0, 0.25, tiny);
    assert.deepEqual(corners.slice(2,6), [0.2957531754730548, 0, 0.5290063509461096, 0.0625]);
    sample(corners, 40, 0, 0, 0.25, tiny);
    const cairo = [3, 2, pad, 0, 0, 0, 0, 0];
    const faces = shipped.grid(40, 0, 0, size, cairo);
    assert.equal(faces.length, 24 * 12);
    for (let j = 0; j < faces.length; j += 12) {
      assert.equal(faces[j], Math.floor(j / 72));
      assert.equal(faces[j + 1], (j / 12) % 6);
      assert(faces.slice(j + 2, j + 12).every(v => Number.isFinite(v) && v >= pad - 1e-10));
    }
    sample(faces, 40, 0, 0, size, cairo);
    sample([], 40, 0, 0, size, [1,0,pad,0,0,0,0,0]);
    sample(null, 40, 0, 0, 0, cairo);
    sample(null, 40, 0, 0, size, [210,210,pad,0,0,0,0,0]);
    const altitude = Math.sqrt(3) / 2 * size;
    const empty = [0,0,0,0,0,0,0,0];
    sample([altitude,size,1],46,i,i,size,empty);
    sample([altitude,size,0],46,-i,i+1,size,empty);
    sample([i+1,i*(i+1)/2],47,0,i,0,empty);
    sample(null,47,0,-i,0,empty);
    for (const kind of [41,42,43,44,45]) {
      const n = kind === 41 ? 64 : 3;
      const stride = kind < 43 ? 14 : 8;
      const strip = shipped.grid(kind, -1, 0, n, rect);
      assert.equal(strip.length, n*stride);
      assert(strip.every(Number.isFinite));
      sample(strip,kind,-1,0,n);
      sample(strip.slice(stride,2*stride),kind,0,0,1);
      sample([0,0],kind-30,strip[stride],strip[stride+1]);
      sample(null,kind,0,0,65);
      const frame = shipped.grid(kind + 7, 0, 0, 0, rect);
      assert.equal(frame.length, kind === 45 ? 6 : 4);
      sample(frame,kind + 7,0,0);
      sample(null,kind + 7,0,1);
    }
    sample(null,46,0,0,0,empty);
    sample(null,41,0,0,1,empty);
    const hexFields = [4,3,0,3,3,0,0,0];
    const width = Math.sqrt(3)*size;
    sample([0,1],33,width/2,1.5*size,size,hexFields);
    sample([-1,1],33,width/2-size/100,1.5*size,size,hexFields);
    sample([width,2.5*size],34,0,1,size,hexFields);
    sample(Array.from({ length:6 },(_,j) => Math.PI/3*j - Math.PI/2)
      .flatMap(a => [Math.cos(a)*size,Math.sin(a)*size]),35,0,0,size,hexFields);
    sample([1,0,2,0,0,1,2,1,1,2,2,2],36,1,1,size,hexFields);
    sample([1,0,0,1],36,0,0,size,hexFields);
    sample([5],37,0,0,size,hexFields);
    sample([4,3,12,47,86],38,0,0,size,hexFields);
    sample(null,39,0,3,size,hexFields);
    sample(null,38,0,0,size,[1e8,2,0,0,0,0,0,0]);
    const dirs = [Math.PI/6,Math.PI/2,5*Math.PI/6];
    sample([width/2,size,0,0,-1,-1,-1,-1,-1,-1,1,2,3,4,5,6,
      ...dirs.flatMap(a => [width/2+Math.cos(a)*(width/2),size-Math.sin(a)*(width/2)]),
      1,width/2,0,1,2,width,size/2,1,3,width,3*size/2,1,4,width/2,2*size,1,5,0,3*size/2,1,6,0,size/2,1],
      39,0,0,size,[1,1,0,0,0,0,0,0]);
    sample([0,0], 11, pad + 4*alt, pad + 1.25*size);
    sample(null, 12, pad + 4*alt, pad + 1.25*size);
    sample([0,1], 12, pad + 4.5*alt, pad + 1.25*size);
    sample([1,2], 13, pad + 3*size, pad + 7*alt/3);
    sample([1,2], 14, pad + 3*size, pad + 8*alt/3);
    sample(null, 14, pad + 2.25*size, pad + 1.5*alt);
    sample([1,1], 15, pad + 2*size, pad + 1.5*alt);
    sample(null, 15, pad + size, pad + 1.5*alt);
    const hex = [8*alt + alt/2 + 2*pad, 2.5*size + 2*pad];
    const triangle = [4.5*size + 2*pad, 3*alt + 2*pad];
    const pyramid = [2*size + 2*pad, 2*alt + 2*pad];
    for (const [kind, dims] of [[16, hex], [17, triangle], [18, pyramid]]) {
      sample([...dims, 1], kind, dims[0] - pad, dims[1] - pad);
      sample([...dims, 0], kind, dims[0] - pad + 0.001, pad);
    }
  }
  function check(request, valid = true) {
    const expected = shipped(request);
    assert.equal(expected !== null, valid, JSON.stringify(request));
    assert.deepEqual(local(request), expected, JSON.stringify(request));
    count++;
    return expected;
  }
  for (const size of [[1, 1], [3, 4], [5, 5], [7, 6], [50, 2]]) {
    const [h, w] = size;
    const sides = check({ inputHexSides: size });
    const matrix = { h, w, cells: Array(h * w).fill(null) };
    const links = check({ inputHexLayout: { genre: 'hex-loop', ...matrix } });
    assert.deepEqual(sides.map(s => s.cells), links.pairs);
    for (const genre of ['honey-dozen', 'slicy']) {
      const board = { genre, ...matrix };
      const spec = check({ inputHexLayout: board });
      const name = genre === 'slicy' ? 'shade' : 'value';
      const layer = { phase: 'check', values: matrix.cells, fixed: spec[name], max: name === 'shade' ? 1 : 9 };
      if (name === 'value') layer.allowed = [1, 2, 3, 4, 5, 6, 7, 8, 9];
      assert.deepEqual(check({ inputHexLayers: { board, [name]: layer } }), { [name]: spec[name] });
      check({ inputHexLayers: { board, [name]: { ...layer, max: 0 } } }, false);
    }
  }
  check({ inputHexSides: [51, 1] }, false);
  for (const [h, w] of [[1, 1], [2, 4], [3, 3], [8, 7], [20, 15]]) {
    const cells = Array(h * w).fill(null);
    cells[Math.floor((Math.min(h, w) - 1) / 2)] = 'chords:258';
    const board = { genre: 'turtle-shell-loop', h, w, cells };
    const { centers, mesh, vertexLine: fixed } = check({ inputHexLayout: board });
    assert.equal(mesh.segments.length, centers.filter(Boolean).length * 9);
    assert.equal(mesh.segments[1].tool, 'diag-03');
    assert.equal(fixed.length, mesh.segments.length);
    assert.deepEqual(fixed.slice(0, 9), [null, 1, null, null, null, null, null, null, 1]);
    const vertexLine = { fixed, phase: 'check', max: 1, values: fixed.map(() => null) };
    assert.deepEqual(check({ inputHexLayers: { board, vertexLine } }), { vertexLine: fixed });
    check({ inputHexLayers: { board, vertexLine: { ...vertexLine, values: vertexLine.values.with(1, 0) } } }, false);
    check({ inputHexLayers: { board, vertexLine: { ...vertexLine, fixed: fixed.with(1, null) } } }, false);
  }
  assert.deepEqual(check({ inputHexToggle: ['diag-03', 'diag-35'] }), { clue: 'chords:258' });
  assert.deepEqual(check({ inputHexToggle: ['chords:258', 'diag-03'] }), { clue: 'diag-35' });
  assert.deepEqual(check({ inputHexToggle: ['diag-35', 'diag-35'] }), { clue: null });
  check({ inputHexToggle: ['chords:512', 'diag-03'] }, false);
  {
    const board = { h: 2, w: 3, cells: [1, null, 'question', 0, null, null], secondCells: [3, null, null, 1, null, 0] };
    const { cells, borders } = check({ inputPanelLayout: board });
    assert.equal(cells.length, 12);
    assert.equal(borders.length, 14);
    assert.deepEqual(borders[0], { panel: 'left', cells: [0, 1], vertices: [1, 5], ends: [[48, 0], [48, 48]] });
    assert.equal(borders[7].panel, 'right');
    assert.deepEqual(borders[7].vertices, borders[0].vertices);
    assert.equal(check({ inputCursor: { points: cells.map(c => c.center), direction: 'Right', at: 2 } }), 6);
    assert.equal(check({ inputCursor: { points: cells.map(c => c.center), direction: 'Left', at: 6 } }), 2);
    const layer = { phase: 'check', fixed: Array(14).fill(null), max: 1, values: Array(14).fill(null).with(0, 1).with(7, 0) };
    assert.deepEqual(check({ inputPanelLayer: { board, layer } }), layer.values);
    assert.deepEqual(check({ inputPanelLayer: { board, layer: { ...layer, phase: 'judge' } } }), [1, ...Array(13).fill(0)]);
    for (const secondCells of [null, [], board.secondCells.with(3, -1), board.secondCells.with(0, 2147483648)])
      check({ inputPanelLayout: { ...board, secondCells } }, false);
    for (const values of [layer.values.slice(7), layer.values.with(7, 2)])
      check({ inputPanelLayer: { board, layer: { ...layer, values } } }, false);
  }
  {
    const board = { h: 2, w: 3, cells: ['wall', null, null, null, null, null] };
    const { centers, fixed } = check({ inputArcLayout: board });
    assert.deepEqual(centers[5], [120, 72]);
    assert.deepEqual(fixed, [0, null, null, null, null, null]);
    const layer = { phase: 'check', fixed, max: 4, allowed: [1, 2, 3, 4], values: [null, 2, 4, 1, 3, null] };
    assert.deepEqual(check({ inputArcLayer: { board, layer } }), [0, 2, 4, 1, 3, null]);
    check({ inputArcLayout: { ...board, cells: board.cells.with(0, 'black') } }, false);
    for (const [at, value] of [[0, 1], [1, 0], [2, 5]])
      check({ inputArcLayer: { board, layer: { ...layer, values: layer.values.with(at, value) } } }, false);
  }
  {
    const board = { h: 1, w: 2, cells: [null, null], triangleClues: [1, null, null, 8, null, null, 'question', null] };
    const { faces, fixed } = check({ inputTriangleLayout: board });
    assert.deepEqual(fixed, [0, null, null, 0, null, null, 0, null]);
    assert.deepEqual(faces.map(([name]) => name), ['top', 'right', 'bottom', 'left']);
    for (const [i, [, [dx, dy]]] of faces.entries())
      assert.equal(check({ inputTriangleHit: { h: 1, w: 2, x: 72 + dx, y: 24 + dy } }), i + 4);
    check({ inputTriangleHit: { h: 1, w: 2, x: 96, y: 24 } }, false);
    const next = { h: 1, w: 2, direction: 'Right' };
    assert.equal(check({ inputTriangleCursor: { ...next, at: 0 } }), 1);
    assert.equal(check({ inputTriangleCursor: { ...next, at: 1 } }), 7);
    assert.equal(check({ inputTriangleCursor: { ...next, at: 5 } }), 5);
    check({ inputTriangleCursor: { ...next, at: 8 } }, false);
    check({ inputTriangleLayout: { ...board, triangleClues: board.triangleClues.with(0, 9) } }, false);
    const layer = { fixed, max: 1, allowed: [1, 0], phase: 'check', values: Array(8).fill(null).with(5, 1) };
    assert.deepEqual(check({ inputTriangleLayer: { board, layer } }), fixed.with(5, 1));
    check({ inputTriangleLayer: { board, layer: { ...layer, fixed: fixed.with(0, null) } } }, false);
  }
  for (const genre of ['tawamurenga', 'pointing-at-the-crowd', 'honey-circuit', 'arrow-loop', 'hex-loop', 'hex-turn',
    'bouba-kiki-loop', 'ornamented-tree', 'rgb-loop', 'tring-tring']) {
    const cells = Array(9).fill(null);
    const board = { genre, h: 3, w: 3, cells };
    const { pairs, centers, shade, line } = check({ inputHexLayout: board });
    assert.equal(centers.filter(Boolean).length, 7);
    assert.equal(pairs.length, line ? 12 : 0);
    const layer = (fixed, max = 1) => fixed && { phase: 'check', fixed, values: fixed.map(() => null), max,
      allowed: max === 3 ? [1, 2, 3, 0] : max === 2 ? [1, 2, 0] : undefined };
    const args = { board, shade: layer(shade), line: layer(line, genre === 'rgb-loop' ? 3 : genre === 'bouba-kiki-loop' ? 2 : 1) };
    assert.deepEqual(check({ inputHexLayers: args }), { ...(shade && { shade }), ...(line && { line }) });
    check({ inputHexLayers: { ...args, line: layer([]) } }, false);
    check({ inputHexLayout: { ...board, cells: cells.with(genre === 'tawamurenga' ? 2 : 0, 1) } }, false);
    check({ inputHexLayout: { ...board, brickLayout: 4 } }, false);
  }
  for (const genre of ['kouchoku', 'unparalleled', 'taj-mahal', 'oddstitch', 'unrectangles', 'untangram']) {
    const vertexClues = genre === 'taj-mahal' ? Array.from({ length: 9 }, (_, i) => i === 4 ? 'circle' : null)
      : ['kouchoku', 'unparalleled'].includes(genre) ? ['dot', null, 'dot', null, null, null, 'dot', null, 'dot'] : undefined;
    const board = { genre, h: 2, w: 2, cells: [genre === 'unrectangles' ? 'unused' : null, null, null, null], vertexClues };
    const { pairs, fixed } = check({ inputVertexSegments: board });
    assert.equal(pairs.length, fixed.length);
    assert.equal(pairs.length, genre === 'oddstitch' || genre === 'taj-mahal' ? 8 : vertexClues ? 6 : 28);
    const layer = { fixed, max: 1, phase: 'check', values: fixed.map(() => null) };
    assert.deepEqual(check({ inputSegmentLayer: { board, layer } }), fixed);
    check({ inputSegmentLayer: { board, layer: { ...layer, max: 2 } } }, false);
    check({ inputSegmentLayer: { board, layer: { ...layer, fixed: fixed.slice(1) } } }, false);
    check({ inputVertexSegments: { ...board, w: 1 } }, false);
  }
  for (const [genre, cells, ends] of [
    ['dot-square', ['dot', null, 'dot', 'dot'], [0, 2, 3]],
    ['dot-triangle', [null, null, null, null], []],
    ['tricky-tour', ['dot', 'dot', 'dot', null], [0, 1, 2]],
    ['try-angles', [null, 'dot', null, null], [1]],
    ['non-crossing', [8, null, 'dot', 1], [0, 2, 3]],
    ['house', ['house', null, 'house', null], [0, 2]],
    ['zukei', ['dot', 'dot', 'dot', 'dot'], [0, 1, 2, 3]],
    ['zig-zag', ['finish', 'start', 'dot', null], [0, 1, 2]],
    ['tectonic-squares', ['unused', null, 'dot', null], [0, 1, 2, 3]],
    ['dream-sequence', [3, null, 'dot', 'dot'], [0, 2, 3]],
  ]) {
    const board = { genre, cells, h: 2, w: 2 };
    const d = check({ inputPointPairs: board });
    assert.deepEqual(d.ends, ends);
    assert.deepEqual(d.pairs, ends.flatMap((a, i) => ends.slice(i + 1).map(b => [a, b])));
    const layer = fixed => ({ phase: 'check', values: fixed.map(() => null), fixed, max: 1 });
    const entry = { board, line: layer(d.line), shade: d.shade && layer(d.shade) };
    const { line, shade } = check({ inputPointLayers: entry });
    assert.deepEqual(line, d.line);
    assert.deepEqual(shade, d.shade);
    check({ inputPointLayers: { ...entry, line: { ...entry.line, values: [...line, null] } } }, false);
    check({ inputPointPairs: { ...board, w: 3 } }, false);
  }
  for (const [pattern, length] of [['octo', 55], ['knight', 34], ['jumprope', 56], ['twothree', 25], ['octovertex', 89]]) {
    const layout = { pattern, w: 5, h: 4 };
    const pairs = check({ inputMoves: layout });
    assert.equal(pairs.length, length);
    const vertices = pattern === 'octovertex';
    assert(pairs.every(([a, b]) => 0 <= a && a < b && b < (vertices ? 30 : 20)));
    if (vertices) {
      assert.deepEqual(pairs.slice(49, 51), [[0, 7], [1, 6]]);
      assert.deepEqual(pairs.slice(-2), [[22, 29], [23, 28]]);
    }
    const fixed = Array(length).fill(null);
    const values = Array(length).fill(null);
    const project = overrides => ({ inputMoveLayer: { layout, layer: { phase: 'check', fixed, values, max: 1, ...overrides } } });
    if (vertices) check(project({ max: 2 }), false);
    assert.deepEqual(check(project({})), values);
    assert.deepEqual(check(project({ phase: 'judge' })), Array(length).fill(0));
    check(project({ phase: 'unique' }), false);
    check(project({ fixed: fixed.slice(1), values: values.slice(1) }), false);
    check(project({ fixed: fixed.with(0, 2) }), false);
    check(project({ values: values.with(0, 2) }), false);
    check(project({ phase: 'multiple', fixed: fixed.with(0, 0), values: values.with(0, 1) }), false);
  }
  for (const inputMoves of [{ h: 2, w: 2, pattern: 'unknown' }, { h: 0, w: 3, pattern: 'knight' },
    { h: 50, w: 51, pattern: 'octo' }, { h: 2, w: 2, pattern: 'knight', cells: [] }]) check({ inputMoves }, false);
  for (const phase of ['check', 'judge', 'unique', 'multiple']) {
    const layer = { phase, max: 26, allowed: [0, 3, 26], fixed: [null] };
    check({ inputLayer: { ...layer, values: [2] } }, false);
    assert.deepEqual(check({ inputLayer: { ...layer, values: [3] } }), [3]);
    const shade = { phase, max: 2, fixed: [null, null], values: [2, 0] };
    const line = { phase, max: 1, fixed: [null], values: [1] };
    const paired = { h: 2, w: 1, shade, line };
    assert.deepEqual(check({ inputShadeLine: paired }), { shade: [2, 0], line: [1] });
    check({ inputShadeLine: { ...paired, w: 2 } }, false);
    check({ inputShadeLine: { ...paired, line: { ...line, values: [2] } } }, false);
    check({ inputShadeLine: { ...paired, shade: { ...shade, fixed: [3, null] } } }, false);
    const walls = { h: 2, w: 1, shade: { ...shade, max: 1, values: [1, 0] }, border: line };
    assert.deepEqual(check({ inputShadeBorder: walls }), { shade: [1, 0], border: [1] });
    const cells = { h: 2, w: 1, shade: walls.shade,
      value: { phase, max: 13, fixed: [null, null], values: [0, 13] } };
    assert.deepEqual(check({ inputShadeValue: cells }), { shade: [1, 0], value: [0, 13] });
    check({ inputShadeValue: { ...cells, w: 2 } }, false);
    check({ inputShadeValue: { ...cells, line } }, false);
    check({ inputShadeValue: { ...cells, shade } }, false);
    check({ inputShadeValue: { ...cells, value: { ...cells.value, fixed: [null] } } }, false);
    check({ inputShadeValue: { ...cells, value: { ...cells.value, max: 12 } } }, false);
    const wrong = { ...cells, value: { ...cells.value, values: [2, 13] } };
    if (phase === 'unique' || phase === 'multiple') check({ inputShadeValue: wrong }, false);
    else assert.deepEqual(check({ inputShadeValue: wrong }).value, [2, 13]);
    const mixed = layers => ({ inputMixedEdges: { h: 2, w: 1, layers } });
    const value = { ...cells.value, allowed: [0, 13] };
    const border = { ...line, values: [0] };
    assert.deepEqual(check(mixed({ value, line })), { value: [0, 13], line: [1] });
    assert.deepEqual(check(mixed({ value, border })), { value: [0, 13], border: [0] });
    assert.deepEqual(check(mixed({ line, border })), { line: [1], border: [0] });
    assert.deepEqual(check(mixed({ value, line, border })), { value: [0, 13], line: [1], border: [0] });
    check(mixed({ line }), false);
    check(mixed({ shade, border }), false);
    check(mixed({ border, line: { ...line, max: 2 } }), false);
    check(mixed({ line, border: { ...border, fixed: [1, 0] } }), false);
    check(mixed({ value: { ...value, allowed: [0, 3] }, line, border }), false);
    check(mixed({ value: { ...value, fixed: [3, null] }, border }), false);
    check(mixed({ value, border: { ...border, phase: phase === 'judge' ? 'check' : 'judge' } }), false);
    check({ inputMixedEdges: { h: 51, w: 1, layers: { value, line } } }, false);
    check({ inputMixedEdges: { h: 1, w: 0, layers: { line, border } } }, false);
    check({ inputShadeBorder: paired }, false);
    check({ inputShadeLine: walls }, false);
    check({ inputShadeBorder: { ...walls, line } }, false);
    check({ inputShadeBorder: { ...walls, shade } }, false);
    check({ inputShadeBorder: { ...walls, border: { ...line, max: 2 } } }, false);
    check({ inputShadeBorder: { ...walls, w: 2 } }, false);
    const gap = { ...walls, border: { ...line, values: [null] } };
    if (phase === 'unique') check({ inputShadeBorder: gap }, false);
    else assert.deepEqual(check({ inputShadeBorder: gap }).border, [phase === 'judge' ? 0 : null]);
    if (phase !== 'unique') {
      const partial = { ...paired, line: { ...line, values: [null] } };
      assert.deepEqual(check({ inputShadeLine: partial }).line, [phase === 'judge' ? 0 : null]);
    }
  }
  const square = Array(12).fill('#'.repeat(12)).join('/');
  for (const piece of ['#', '##/#.', '#/#/#', '###/#.#/###', '.#./.##/...', square]) {
    assert.deepEqual(check({ inputShapes: { piece } }), piece.split('/'));
  }
  for (const piece of [null, 1, [], '', '.', '#/', '##/#', '＃', '..#/#..', '#./.#', '#'.repeat(13), square + '.']) {
    check({ inputShapes: { piece } }, false);
  }
  for (const [h, w] of [[1, 6], [6, 1], [3, 5], [50, 50]]) {
    const count = h * (w - 1) + (h - 1) * w;
    const edges = Array.from({ length: count }, (_, i) => count - 1 - i);
    const decode = [{ h, w, edges }];
    const encode = check({ inputShapes: { decode } });
    assert.deepEqual(check({ inputShapes: { encode } }), decode);
    check({ inputShapes: { decode: [{ h, w, edges: [count] }] } }, false);
    check({ inputShapes: { encode: [{ h, w, segments: [[[0, 0], [1, 1]]] }] } }, false);
    const paths = [[0, w === 1 ? w : 1]];
    assert.deepEqual(check({ inputShapes: { paths: { h, w, paths } } }), paths);
    check({ inputShapes: { paths: { h, w, paths: [...paths, ...paths] } } }, false);
  }
  for (let i = 1; i <= 96; i++) {
    const points = [[0,0],[i,0],[i,1],[0,1]];
    const records = [[0,0,1],[1,1,2],[2,3,2],[3,0,3]];
    const lines = { points, records, join: true };
    const drawing = check({ print: { lines } });
    assert.deepEqual(drawing.paths, [[0,1,2,3,0]]);
    check({ print: { lines: { ...lines, records: [...records, [0,2,1]] } } }, false);
    const grid = { cols: i, rows: 3, missing: [i] };
    const rim = check({ print: { rim: {grid, outset: Math.PI / i} } });
    assert(rim.frames.length);
    check({ print: { lines: { ...lines, trim: grid } } });
    const cut = check({ print: { cutouts: {grid, erased: [[1,0],[0,1]], borders: [[[i,0],[0,0]]]} } });
    assert.deepEqual(cut, [i,0]);
    const gaps = check({ print: { gaps: {
      paths: [[points, false]], circles: [[1,0]], compass: [[[0,0],1,.3]],
      offset: .31, cell: 24.5, margin: .35, origin: [-1,-2],
    } } });
    assert.equal(gaps.overlap, true);
    assert.deepEqual(gaps.strokes[0].moves,[2]);
  }
  for (let step = 1; step <= 128; step++) {
    const points = Array.from({ length: 7 }, (_, i) => [step * i, i % 3 === 1 ? 0 : i % 2 * 0.0000001]);
    const lines = [[1, [2, 4], Boolean(step % 2)], [1, [1, 3], false], [1, [5, 3], true],
      [2, [0, 4], false], [1, [5, 6], false], null];
    const point = [step + 0.1, 2];
    const pair = [points[0], points[1]];
    const merged = check({ segments: { merge: { points, lines } } });
    assert.deepEqual(merged.removed, [1,2]);
    assert.deepEqual(merged.line, [0,[1,5],true]);
    check({ segments: { normalize: { points, lines } } });
    check({ segments: { nearest: { point, limit: 3, lines: [pair, pair.toReversed()] } } });
    check({ segments: { distance: [point,pair] } });
    check({ segments: { merge: { points, lines: [[1,[0,7],false]] } } }, false);
  }
  const directions = { orthogonal: true, diagonal: true, half: true };
  const from = ['cell', -2, 3];
  for (const to of [['cell', 6, 11], ['cell', -2, -7], ['vertex', -1, 4], ['edge-h', -1, 3], ['edge-v', -2, 4]]) {
    check({ gridHeading: { from, to, directions } });
    check({ gridPath: { from, to, directions } });
  }
  check({ gridPath: { from, to: ['cell', 1, 1], directions } }, false);
  for (let k = 1; k <= 64; k++) {
    const lines = [
      [[[k, 0], [0, 0]], [1, 0], k % 2 === 0],
      [[[k, 0], [k, k]], [1, 2], null],
    ];
    for (const mode of ['normalize', 'existing', 'endpoint', 'midpoint']) {
      check({ arrows: { chain: { lines, mode } } });
    }
    check({ arrows: { chain: { lines, mode: 'from', point: [k, k] } } });
    check({ arrows: { split: { lines, order: [[0, false], [1, true]], bounds: [[0, 0], [k, k]], at: 1 } } });
    check({ arrows: { groups: { lines, collinear: k % 2 === 1 } } });
    check({ arrows: { join: lines } });
    check({ arrows: { custom: { count: 2, links: [[0, 1]] } } });
    check({ arrows: { custom: { count: 2, links: [[0, k + 1]] } } }, false);
    const start = [Math.sqrt(3) * k, Math.PI * k];
    const precise = check({ arrows: { chain: {
      lines: [[[start, [start[0] + 20, start[1]]], [0, 1], null]], mode: 'normalize',
    } } });
    assert.deepEqual(precise.path.start, start);
    check({ arrows: { direction: [[0, 0], [k, -1]] } });
    check({ arrows: { near: [[k, 0], [k + 0.05, 0], 0.1] } });
    check({ arrows: { aligned: [[1, 0], [1, 1 / k], 0.05] } });
    const vertexSnap = { from: [0, 0], to: [k, 0], bounds: [64, 4], delta: [0, k],
      directions: { ...directions, orthogonal: false } };
    check({ vertexSnap }, k % 2 === 0);
    check({ vertexSnap: { ...vertexSnap, directions } });
    const collinear = { points: [[0, 0], [k, k], [0.5, 0.5], [0.3, 0.5]], from: 0, to: 1 };
    check({ collinear });
    check({ collinear: { ...collinear, points: [...collinear.points, [0.5, 0.5]] } }, false);
  }
  const nodes = [{ cell: { slot: 1, vertices: [1,2], neighbors: [], edges: [1] } },
    { edge: { slot: 1, cells: [1], vertices: [1,2], ends: [[0,0],[1,0]] } }];
  check({ touches: { nodes, directions } });
  check({ touches: { nodes, directions: { ...directions, half: false } } });
  check({ region: { adj: [[1],[0,2],[1]], included: [true,false,true], start: 0 } });
  check({ region: { adj: [[1],[0,2],[]], included: [true,false,true], start: 0 } }, false);
  for (const faces of ['outlined-cells', 'cube-faces', 'perspective-projection', 'merged-squares',
    'arched-strips', 'subdivided-squares', 'stacked-cubes', 'irregular-tiling', 'rhombuses']) {
    check({ faces });
  }
  check({ faces: 'unknown' }, false);
  for (const rooms of [true, false]) for (const side of [0, 5, 7, 9, 11]) {
    check({ hexagons: { rooms, side } }, rooms ? side === 5 : side === 7 || side === 9);
  }
  const stroke = { points: [[4,1],[3,0],[3,2],[3,1],[4,2]], edges: [[3,1],[0,3],[2,3],[2,4],[0,4]] };
  for (const geometry of ['centers', 'vertices', { boundary: {
    cells: [[3,1],[3,0],[2,0]], sides: [[2,1],[0,1],[0],[0],[0]],
  } }]) {
    for (const [from, to] of [[1,2],[2,1]]) {
      const strokes = { ...stroke, geometry, lines: [[from,to],[4,2]] };
      check({ strokes });
      check({ strokes: { ...strokes, lines: [[from,to],[3,from]] } }, geometry !== 'centers');
      check({ strokes: { ...strokes, points: [...stroke.points,[3,1]] } }, false);
      check({ strokes: { ...strokes, lines: [[1,0]] } }, false);
    }
  }
  check({ components: [[1], []] }, false);
  check({ components: [[2], [], [0]] });
  check({ tetromino: [[1, 1], [1, 2], [1, 3], [2, 2]] });
  for (const reading of [
    { roman: 'VIII' }, { roman: 'VV' }, { powers: [0, 2, 0] }, { powers: [2, 0, 0] },
    { colors: [1, 2, 2, 3] }, { colors: [0, 8] }, { shades: [2, 2, 1, 1] }, { shades: [2, 2, 2, 1] },
    { circles: [2, 0] }, { circles: [3, 0] }, { groups: { values: [1, 3], capacity: 4 } },
    { hundredths: [11, 789] }, { hundredths: [3] }, { sums: { unit: 3, values: [8, 9] } },
    { sums: { unit: 32, values: [64, 96] } }, { sums: { unit: 5, values: [41] } },
  ]) check({ reading });
  for (let length = 1; length <= 10; length++) {
    for (const values of [[0], [1, 2, 3, 4, 5], [3, 3], [15], [2, 2], [8, 7]])
      check({ reading: { whiteSums: { length, values } } });
  }
  check({ reading: { powers: [2, -1, 3] } }, false);
  check({ reading: { sums: { values: [3] } } }, false);
  check({ expressions: 3 });
  check({ expressions: 14 });
  check({ expressions: 51 }, false);
  check({ ratio: [432, 192] });
  check({ ratio: [2, 0] }, false);
  check({ runs: { length: 8, ring: true, values: [2, null, 2] } });
  check({ runs: { length: 5, ring: false, values: [2, null] } });
  for (const entries of [[-1], [-2], [1,-2,2], [-1,1,-2], [0], [1,-3], [], [4096]]) {
    for (const length of [1,3,5,8,5000]) check({ stream: [length,entries] });
  }
  check({ guides: { kind: 'path', h: 2, w: 2, paths: [[1, 2], [0, 3]] } });
  check({ guides: { kind: 'thermo', h: 2, w: 2, paths: [[0, 1, 3]] } });
  check({ steps: { h: 2, w: 2, flags: [6, 16, 2, 1] } });
  check({ block: [6, 6, 0, 0] });
  check({ districtRank: 10 });
  for (const kind of ['area', 'activeCells', 'halfSide', 'pathDistance', 'distance', 'visibleCells', 'cornerSpan',
    'longSide', 'positionSum', 'sandwich', 'blockSum', 'blockDigits', 'alphabetLimit', 'lineStars', 'lineHoles', 'lineDigits', { fixed: 999 }]) {
    check({ bound: { h: 5, w: 9, kind } });
    check({ digitLimits: { h: 2, w: 4, domain: { uniform: kind }, unused: [0, 3] } });
  }
  check({ bound: { h: 1, w: 92681, kind: 'positionSum' } });
  check({ bound: { h: 1, w: 92682, kind: 'positionSum' } }, false);
  check({ bound: { h: 2, w: 2, kind: 'activeCells', blocked: 5 } }, false);
  check({ digitLimits: { h: 1, w: 2, domain: 'roomSize', borders: [], unused: [] } }, false);
  check({ digitLimits: { h: 1, w: 2, domain: 'roomSize', borders: [0], unused: [0, 0] } }, false);
  check({ layout: { h: 2, w: 3, rooms: [[3, 4, 5], [1, 2]] } });
  check({ layout: { h: 2, w: 3, rooms: [[3, 5], [1, 2]] } }, false);
  const adj = [[1, 3], [0, 2, 4], [1, 5], [0, 4], [1, 3, 5], [2, 4]];
  check({ neighborCounts: { adj, occupied: [true] } }, false);
  const cells = adj.map((edges, i) => [Math.floor(i / 3), i % 3, edges]);
  const board = { height: 2, width: 3, cells };
  // All subsets of the seven grid links, once as cell centers and once
  // as lattice vertices. The degree checks also see untouched vertices.
  for (let mask = 0; mask < 128; mask++) {
    const vertices = adj.map(() => []);
    const drawn = [];
    const segments = [[0,1],[1,2],[3,4],[4,5],[0,3],[1,4],[2,5]];
    for (const [i,[a,b]] of segments.entries()) {
      if (!(mask & (1 << i))) continue;
      vertices[a].push(b);
      vertices[b].push(a);
      drawn.push(i);
    }
    const paths = vertices.map(row => row.map(j => [j,1]));
    const entries = vertices.map((row,i) => [i,row.length]);
    const west = check({ validate: { board, rules: { keywest: { paths, given: [], entries } } } });
    assert(west.checks.westBridges.ok);
    check({ validate: { board, rules: { coffeemilk: { paths, labels: [[0,1],[2,3],[5,2]] } } } });
    check({ validate: { board, rules: { castle: { paths, walls: [[3,[1,4,0]],[0,[0,3,-1]]] } } } });
    check({ validate: { board, rules: { loopsp: { paths, circles: [[0,0],[4,-1]], pipes: [[3,9],[2,6]] } } } });
    check({ validate: { board, rules: { roomLoop: {
      paths, labels: [[1,1],[4,2]], borders: [[0,1],[1,2]],
      checks: ['roomLoopDegree','roomLoopSingle','diagonalTurn','diagonalRooms'],
    } } } });
    check({ validate: { board, rules: { bdwalk: { paths, start:[0], goal:[4], labels:[[0,1],[2,-2],[5,3]], unlimited:!!(mask&1) } } } });
    check({ validate: { board, rules: { pencils: {
      paths, tips: [[1,mask % 4 + 1],[4,4]], labels: [[0,mask % 3 - 1]], borders: [[0,3]],
    } } } });
    check({ validate: { board, rules: { shugaku: {
      pillars:[[0,(mask%6)-1]], beds: mask&1 ? [[4,1]] : [[1,4]], black:[2,3,5].filter((_,i) => mask & (2 << i)),
    } } } });
    check({ validate: { board, rules: { herugolf: { paths, labels:[[0,mask&1?2:-1],[2,0]], water:[1] } } } });
    const lights = [[0,[4,0]],[2,[2,-1]],[4,[0,1]],[5,[3,1]]];
    check({ validate: { board, rules: { firefly: { paths, clues: lights } } } });
    const body = [2,1,0,3,4].flatMap((site,i) => (mask & (1 << i)) ? [[site,i+1]] : []);
    check({ validate: { board, rules: { hebiichigo: { clues: [[5,[mask % 5,(mask % 7)-1]]], entries: body } } } });
    for (const entries of [[],[[2,1]]]) {
      check({ validate: { board, rules: { armyants: {
        paths, given: [[0,-1],[5,2]], walls: [[1,2],[3,4]], entries,
      } } } });
    }
    check({ validate: { board, rules: { timebomb: { paths, labels: [[0,2],[2,0],[5,-1]] } } } });
    check({ validate: { board, rules: { mintonette: { paths, labels: [[0,1],[2,-1],[3,0],[5,0]] } } } });
    check({ validate: { board, rules: { nuriloop: { paths, labels: [[1,-1],[2,2]] } } } });
    check({ litherslink: { vertices, drawn, boundaries: [[0,2,4,5],[1,3,5,6]], clues: [[1,2]] } });
  }
  const timer = { width: 3, height: 2, given: [2,null,null,null,null,0], complete: true };
  assert.deepEqual(check({ countdown: { ...timer, reports: [null,1,-1,-1,0,null] } }), [[0,0,true],[0,1,false]]);
  check({ countdown: { ...timer, reports: [null,1,-1,-1,null,null] } }, false);
  check({ countdown: { ...timer, given: [2,1,null,null,null,0], complete: false } }, false);
  const checks = [
    'fillBlackSquares', 'fillPositiveTouch', 'fillDarkArea', 'fillDistinctChain',
    'fillLetters', 'fillTruth', 'fillShort', 'fillSingles', 'fillWhiteEdge',
    'fillFourWhite', 'fillDifferentWhite', 'fillRoomSeries', 'fillCityLabels',
    'fillGiveWhite', 'fillSight', 'fillSeparate', 'fillWhite', 'fillTouch',
    'fillEdge', 'fillTotal', 'fillBlack', 'fillRun', 'fillCanal',
    'fillDarkSquare', 'fillSome', 'fillRectangle', 'fillContext', 'fillMines',
    'fillPairs', 'fillArea', 'fillRoomSome', 'fillOnePiece', 'fillNoContact',
    'fillDifferent', 'fillGravity', 'fillRoomColor', 'fillSides', 'fillLightSquare',
    'fillVertex', 'fillCornerArea', 'fillIslandArea', 'fillChain', 'fillTree',
    'fillBars', 'fillCornerNetwork', 'fillCircles', 'fillSquares', 'fillTwice',
    'fillTwins', 'fillTwoPieces',
  ];
  const valueChecks = [
    'valueComplete', 'valueRequired', 'valueNeighbours', 'valueConnected', 'valueUnequal',
    'valueSeparate', 'valueLatin', 'valueLineOnce', 'valueSpacing', 'valueDifferences',
    'valueRoomRange', 'valueRoomOnce', 'valueRoomSize', 'valueRoomOne', 'valueBorders',
    'valueDistricts', 'valueRanks', 'valueDots',
  ];
  const two = { height: 2, width: 2, cells: [
    [1, 0, [3, 1]], [1, 1, [0, 2]], [0, 1, [3, 1]], [0, 0, [2, 0]],
  ] };
  const tile = (tiles, valid=true) => check({ validate: { board: two, rules: { tiles } } }, valid);
  for (let k = 0; k < 256; k++) {
    const marks = Array.from({ length: 4 }, (_, i) => [i, 1 + ((k >> (2 * i)) & 3)]);
    tile({ shakashaka: { given: [], marks } });
    const slashes = marks.map(([i, n]) => [i, 1 + (n % 2)]);
    tile({ slant: { vertices: Array(9).fill(k % 5), marks: slashes } });
    tile({ slashPack: { given: [[1,1], [3,k % 2 ? -1 : 1]], marks: [slashes[0], slashes[2]] } });
  }
  tile({ slant: { vertices: Array(9).fill(null), marks: [[4,1]] } }, false);
  tile({ shakashaka: { given: [[2,0]], marks: [[2,1]] } }, false);
  tile({ slashPack: { given: [], marks: [[0,3]] } }, false);
  const signs = {
    checks: ['valueSignGroup', 'valueSignPair', 'valueSignSize', 'valueComplete'], signs: true,
    given: [], blocked: [], rooms: [[0, 1], [2, 3]],
  };
  for (let mask = 0; mask < 256; mask++) {
    const marks = Array.from({ length: 4 }, (_, i) => [i, (mask >> (2 * i)) & 3]);
    const entries = { ...signs, entries: marks.filter(([, n]) => n > 0),
      given: marks.filter(([, n]) => n === 0).map(([i]) => [i, -1]) };
    check({ validate: { board: two, rules: { entries } } });
  }
  check({ validate: { board: two, rules: { entries: { ...signs, entries: [[0, 4]] } } } }, false);
  const goalArrows = { arrows: true, checks: ['valueComplete','valueRoomDirections','valueGoal'],
    given: [[0,5],[1,-1]], blocked: [], rooms: [[0,1],[2,3]] };
  for (let code=0; code<125; code++) {
    const entries = [1,2,3].map((i,k)=>[i,Math.floor(code/5**k)%5]).filter(([,n])=>n);
    check({ validate: { board: two, rules: { entries: { ...goalArrows, entries } } } });
  }
  check({ validate: { board: two, rules: { entries: { ...goalArrows, entries: [[3,5]] } } } }, false);
  const towers = { checks: ['valueSkyline'], given: [[3, 1]], entries: [[0, 2], [1, 1], [2, 2]],
    blocked: [], outside: [2, 1, 1, 2, 1, 2, 2, 1] };
  check({ validate: { board: two, rules: { entries: towers } } });
  check({ validate: { board: two, rules: { entries: { ...towers, blocked: [3] } } } }, false);
  const four = { height: 4, width: 4, cells: Array.from({ length: 16 }, (_, i) => {
    const y = i >> 2, x = i % 4;
    return [y, x, [...(y ? [i - 4] : []), ...(x ? [i - 1] : []), ...(y < 3 ? [i + 4] : []), ...(x < 3 ? [i + 1] : [])]];
  }) };
  for (let mask = 0; mask < 256; mask++) {
    const positions = [1, 3, 4, 6, 9, 11, 12, 14];
    const entries = positions.map((p, i) => [p, 1 + ((mask >> i) & 1)]);
    for (const letters of [true, false]) {
      const data = { given: [], entries, blocked: letters ? [] : [0, 2, 5, 7, 8, 10, 13, 15],
        checks: ['valueLineOnce', ...(letters ? ['valueFirstLetter', 'valueLetterCount'] :
          ['valueComplete', 'valueTwoBlocks', 'valueBetweenBlocks'])],
        rim: letters ? { letters: 2 } : 'blocks',
        outside: Array.from({ length: 16 }, (_, i) => !letters && i >= 4 && i < 12 ? null : i % 2 + 1) };
      check({ validate: { board: four, rules: { entries: data } } });
    }
  }
  const divisionChecks = [
    'divideBorders', 'divideThree', 'divideFour', 'divideFive', 'divideSides', 'divideHetero',
    'divideBetween', 'divideCross', 'divideMat', 'divideLength', 'divideTouch', 'divideSquare',
    'divideSideLength', 'divideLetter', 'divideElbow', 'divideCorner', 'divideArrow', 'divideCompass',
    'divideTetromino', 'dividePentomino', 'divideDistinct', 'divideRuns',
  ];
  const roomLoopChecks = [
    'roomLoopDegree', 'roomLoopSingle', 'roomLoopOnce', 'roomLoopCount',
    'roomLoopSide', 'roomLoopCover', 'roomLoopTurns', 'roomLoopTwice',
    'roomLoopSymbols', 'roomLoopAlternate', 'roomLoopRectangles', 'roomLoopAll',
    'roomLoopApart', 'roomLoopShade', 'roomLoopBlack',
  ];
  const sides = adj.flatMap((others, i) => others.filter(j => j > i).map(j => [i, j]));
  for (let code = 0; code < 128; code++) {
    const borders = Array.from({ length: 7 }, (_, i) => (code >> i) & 1);
    const layout = { h: 2, w: 3, borders };
    check({ partition: { ...layout, excluded: [] } });
    check({ limits: layout });
    for (const domain of ['roomSize', 'activeRoomSize', 'districtRank'])
      check({ digitLimits: { ...layout, domain, unused: [2] } });
    const marks = cells.map((_, i) => borders[i] ? 1 : null);
    check({ witnesses: { layer: 'shade', board: layout, marks, quota: 1 } });
    check({ witnesses: { layer: 'value', board: layout, marks } });
    check({ neighborCounts: { adj, occupied: cells.map((_, i) => Boolean(borders[i])) } });
    const black = cells.flatMap((_, i) => borders[i] ? [i] : []);
    const labels = [[code % 6, code % 4 + 1]];
    const coloring = { black, labels, checks, rooms: [[0, 1, 3], [2, 4, 5]], vertices: Array(12).fill(code % 5) };
    check({ validate: { board, rules: { coloring } } });
    const sides = [[0, 1], [1, 2], [3, 4], [4, 5], [0, 3], [1, 4], [2, 5]];
    const boundary = { quota: 1 + code % 2, totals: [1, null, 2, null, 0],
      runs: [[1, 1], null, [2], [0], null], walls: sides.filter((_, i) => borders[i]) };
    const pointsOnBoard = { ...coloring, dots: [[0,0,'one'],[0,3,'one'],[1,3,'one']],
      checks: ['fillOneDot','fillNoThree','fillFour','fillCornerNetwork','fillDifferentTouch'] };
    check({ validate: { board, rules: { coloring: pointsOnBoard } } });
    for (const [checks, directions] of [
      [['fillGuide'], { star: 3, entries: [[1,4,-1],[2,0,-1]] }],
      [['fillArrowShade','fillArrowWhite'], { entries: [[0,4,1],[2,3,0],[5,1,1]] }],
    ]) check({ validate: { board, rules: { coloring: { ...coloring, checks, directions } } } });
    check({ validate: { board, rules: { coloring: { ...coloring,
      dots: [[0,0,'black'],[0,1,'white'],[1,1,'gray']], checks: ['fillChainTone'] } } } });
    for (const symbols of [[[0,1],[2,2],[1,3],[5,4]],[[4,5],[0,4]],[[0,2],[2,1],[3,3]]]) {
      const maze = { ...coloring, labels: symbols, checks: ['fillMaze', 'fillRoomColor', 'fillWhite',
        'fillTree', 'fillDarkSquare', 'fillLightSquare', 'fillGiveWhite'] };
      check({ validate: { board, rules: { coloring: maze } } });
    }
    const streams = { ...coloring, checks: ['fillStreams'], boundary: { runs: [[-2,1], [-1], null, [-2], [1]] } };
    check({ validate: { board, rules: { coloring: streams } } });
    const rim = { ...coloring, boundary, checks: ['fillLineQuota', 'fillRoomQuota', 'fillFixedArea',
      'fillApart', 'fillWater', 'fillSnake', 'fillLineCount', 'fillLooseRuns', 'fillCamps'] };
    check({ validate: { board, rules: { coloring: rim } } });
    check({ validate: { board, rules: { coloring: { ...rim, boundary: { ...boundary, walls: [[0, 4]] } } } } }, false);
    const divisions = { checks: divisionChecks, borders: sides.filter((_, i) => borders[i]),
      lengths: [[4, [1, code % 2 ? -1 : 2]]], labels: [[0, code % 3 + 1], [5, -1]], compass: [[2, [-1, 0, 3, 2]]], arrows: [[3, code % 4 + 1]] };
    check({ validate: { board, rules: { divisions } } });
    const dominoes = { borders: divisions.borders, shaded: black, labels: [[0, code % 3], [4, -1]],
      checks: ['divideBorders', 'divideWhiteClue', 'divideIsolated', 'divideDomino', 'divideBlackCount'] };
    check({ validate: { board, rules: { divisions: dominoes } } });
    const chocolate = { borders: divisions.borders, gray: black, labels: [[0, 2], [4, -1]],
      checks: ['divideBorders', 'divideHalves', 'divideTwins', 'divideHalfArea'] };
    check({ validate: { board, rules: { divisions: chocolate } } });
    const cities = { borders: divisions.borders, provinceBorders: divisions.borders.filter((_, i) => i%2 === 0),
      labels: [[0, 1], [4, -1]], checks: ['divideBorders', 'divideProvince', 'divideCities', 'divideNeighbour'] };
    check({ validate: { board, rules: { divisions: cities } } });
    check({ validate: { board, rules: { divisions: { ...cities, provinceBorders: [[0, 0]] } } } }, false);
    const fence = { borders: divisions.borders, labels: [[0, 1], [5, code % 3 === 0 ? -1 : 1 + code % 2]],
      checks: ['divideBorders', 'divideNonRect', 'divideMark', 'divideCongruent', 'divideBlock'] };
    check({ validate: { board, rules: { divisions: fence } } });
    check({ validate: { board, rules: { divisions: { ...divisions, borders: [[0, 1], [1, 0]] } } } }, false);
    const paths = adj.map((ns, i) => ns.filter(j => borders[sides.findIndex(([a, b]) =>
      a === Math.min(i, j) && b === Math.max(i, j))]).map(j => [j, 1]));
    const tc = (kind, checks, extra = {}, valid = true) =>
      check({ validate: { board, rules: { terrain: { kind, checks, paths, ...extra } } } }, valid);
    const numbered = { labels: [[1, 2], [4, -1]] };
    tc('barns', ['terrainCycle', 'terrainIce', 'terrainCover', 'terrainWalls'], { marks: black, borders: divisions.borders });
    tc('icewalk', ['terrainCycle', 'terrainIce', 'terrainLength', 'terrainVisit'], { marks: black, ...numbered });
    tc('energywalk', ['terrainNetwork', 'terrainReturn', 'terrainLength', 'terrainVisit'], { marks: black, ...numbered });
    tc('firewalk', ['terrainCycle', 'terrainFire', 'terrainLength', 'terrainVisit'], { marks: black, ...numbered });
    tc('forestwalk', ['terrainForest', 'terrainLength', 'terrainVisit'], { marks: black, ...numbered });
    tc('morningwalk', ['terrainCycle', 'terrainChange', 'terrainLength', 'terrainVisit'], { marks: black, ...numbered });
    tc('waterwalk', ['terrainCycle', 'terrainWater', 'terrainLength', 'terrainVisit'], { marks: black, ...numbered });
    tc('waterwalk', ['terrainForest'], {}, false);
    const reflected = ['terrainCycle', 'reflectTurn', 'reflectCross', 'reflectLength'];
    tc('reflect', reflected, { mirrors: [[0, 'bend-rd'], [4, 'junction']], labels: [[0, 3]] });
    tc('reflect', reflected, { mirrors: [[0, 'junction']], labels: [[0, 3]] }, false);
    tc('reflect', reflected, { mirrors: [[0, 'bend-ur'], [0, 'bend-lu']] }, false);
    tc('geradeweg', ['terrainCycle', 'terrainMeasure', 'terrainVisit'], numbered);
    tc('koburin', ['terrainCycle', 'terrainBlack', 'terrainAdjacent', 'terrainCover'], { black, ...numbered });
    tc('ringring', ['terrainBoxes', 'terrainCover'], { marks: black });
    tc('barns', ['terrainWalls'], { borders: [[1, 2], [2, 1]] }, false);
    tc('icewalk', ['terrainVisit'], { labels: [[0, 1], [0, -1]] }, false);
    const roomLoop = { checks: roomLoopChecks, paths, black, labels: [[0, 1], [4, 2]], borders: divisions.borders };
    check({ validate: { board, rules: { roomLoop } } });
    check({ validate: { board, rules: { roomLoop: { ...roomLoop, borders: [[0, 1], [1, 0]] } } } }, false);
    const entries = { checks: valueChecks, given: [[code % 6, -1]], blocked: [], rooms: coloring.rooms,
      dots: borders.map((b, i) => b && i % 2 + 1), entries: black.map(i => [i, (code + i) % 3 + 1]) };
    check({ validate: { board, rules: { entries } } });
    check({ validate: { board, rules: { hitori: { black, labels } } } });
    check({ validate: { board, rules: { nurikabe: { black, labels } } } });
    check({ validate: { board, rules: { simplegako: { given: labels, entries: [] } } } });
  }
  console.log(count, 'equivalent WebAssembly results');
}
