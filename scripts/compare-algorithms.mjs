// Compare release and host builds at the actual WebAssembly ABI. A host
// may make different LLVM optimization decisions for the same wasm32 target.
import assert from 'node:assert/strict';

function client(bytes) {
  const { memory, reserve, run, result_len: length } =
    new WebAssembly.Instance(new WebAssembly.Module(bytes)).exports;
  return request => {
    const data = Buffer.from(JSON.stringify(request));
    const ptr = reserve(data.byteLength);
    assert(ptr);
    new Uint8Array(memory.buffer, ptr, data.length).set(data);
    const answer = run();
    if (!answer) { assert.equal(length(), 0); return null; }
    return JSON.parse(Buffer.from(memory.buffer, answer, length()).toString());
  };
}

export function compareModules(embedded, rebuilt) {
  const shipped = client(embedded), local = client(rebuilt);
  let count = 0;
  function check(request, valid = true) {
    const expected = shipped(request);
    assert.equal(expected !== null, valid, JSON.stringify(request));
    assert.deepEqual(local(request), expected, JSON.stringify(request));
    count++;
  }
  check({ components: [[1], []] }, false);
  check({ components: [[2], [], [0]] });
  check({ tetromino: [[1, 1], [1, 2], [1, 3], [2, 2]] });
  const adj = [[1, 3], [0, 2, 4], [1, 5], [0, 4], [1, 3, 5], [2, 4]];
  const cells = adj.map((edges, i) => [Math.floor(i / 3), i % 3, edges]);
  const board = { height: 2, width: 3, cells };
  for (let code = 0; code < 128; code++) {
    const borders = Array.from({ length: 7 }, (_, i) => (code >> i) & 1);
    const layout = { h: 2, w: 3, borders };
    check({ partition: { ...layout, excluded: [] } });
    check({ limits: layout });
    const marks = cells.map((_, i) => borders[i] ? 1 : null);
    check({ witnesses: { layer: 'shade', board: layout, marks, quota: 1 } });
    check({ witnesses: { layer: 'value', board: layout, marks } });
    const black = cells.flatMap((_, i) => borders[i] ? [i] : []);
    const labels = [[code % 6, code % 4 + 1]];
    check({ validate: { board, rules: { hitori: { black, labels } } } });
    check({ validate: { board, rules: { nurikabe: { black, labels } } } });
    const clues = black.map(i => [i, (i + code) % 4]);
    const puzzle = code % 2 ? { slither: { labels: clues } } : { nurikabe: { labels, fixed: [] } };
    check({ solve: { height: 2, width: 3, puzzle, limit: code + 1 } });
  }
  console.log(count, 'equivalent WebAssembly results');
}
