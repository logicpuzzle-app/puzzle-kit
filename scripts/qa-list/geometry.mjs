import assert from 'node:assert/strict';
import { expect } from '@playwright/test';
import { suite } from './registry.mjs';

// Independent check on exported polygons. No board IDs enter the geometric predicate.
function edgeChecks({ vertices, edges, cells }) {
  const points = new Map(vertices);
  assert.equal(points.size, vertices.length);
  const draw = edges.map(([, edge]) => {
    const { startVertex, endVertex } = edge;
    assert(points.has(startVertex) && points.has(endVertex) && startVertex !== endVertex);
    const a = points.get(startVertex).position;
    const b = points.get(endVertex).position;
    assert([a.x, a.y, b.x, b.y].every(Number.isFinite));
    return { a, b, left: Math.min(a.x, b.x), right: Math.max(a.x, b.x),
      top: Math.min(a.y, b.y), bottom: Math.max(a.y, b.y) };
  });
  const area = (a, b, c) => (b.x - a.x) * (c.y - a.y) - (b.y - a.y) * (c.x - a.x);
  const opposite = (e, f) => {
    const x = area(e.a, e.b, f.a), y = area(e.a, e.b, f.b);
    return (x < -1e-6 && y > 1e-6) || (x > 1e-6 && y < -1e-6);
  };
  const examples = [];
  let crossings = 0;
  for (const [i, e] of draw.entries()) for (let j = i + 1; j < draw.length; j++) {
    const f = draw[j];
    if (e.right < f.left || f.right < e.left || e.top > f.bottom || f.top > e.bottom) continue;
    if (opposite(e, f) && opposite(f, e)) {
      crossings++;
      if (examples.length < 3) examples.push([[e.a, e.b], [f.a, f.b]]);
    }
  }
  const shared = edges.filter(([, edge]) => edge.adjacentCells.length > 2).length;
  const graph = new Map(cells.map(([id]) => [id, []]));
  assert.equal(graph.size, cells.length);
  for (const [, { adjacentCells }] of edges) {
    for (const a of adjacentCells) {
      assert(graph.has(a));
      for (const b of adjacentCells) if (b !== a) graph.get(a).push(b);
    }
  }
  const unseen = new Set(graph.keys());
  const parts = [];
  for (const start of graph.keys()) {
    if (!unseen.has(start)) continue;
    const queue = [start];
    unseen.delete(start);
    for (const id of queue) for (const next of graph.get(id)) if (unseen.delete(next)) queue.push(next);
    parts.push(queue.length);
  }
  const sides = {};
  for (const [, cell] of cells) {
    const n = cell.boundaryVertices.length;
    sides[n] = (sides[n] ?? 0) + 1;
  }
  return { components: parts.length, sides, cells: cells.length, edges: edges.length, vertices: vertices.length, crossings, shared, examples };
}
suite('shapes', '/master', async ({ page, button, title, canvas, master, record, save, upload }) => {
  const picker = page.locator('select').first();
  const choices = await picker.locator('option').evaluateAll(options => options.map(o => [o.value, o.text]));
  assert(choices.length >= 22);
  const grid = canvas.locator('[data-board-coordinates]');
  const normal = page.viewportSize();
  for (const [i, [kind, label]] of choices.entries()) {
    assert(/^[a-zA-Z\d_-]+$/.test(kind));
    if (i) {
      await picker.selectOption(kind);
      await button('適用').click();
    }
    const bytes = await master();
    const original = JSON.parse(bytes);
    const topology = original.topologySettings?.topology;
    const paths = grid.locator('polygon, path, line, rect, polyline');
    const shapes = await paths.count();
    assert.equal(original.grid.gridType, kind);
    assert(shapes > 1);
    const file = 'grid-' + kind.toLowerCase() + '.json';
    // Switch to a different document before opening the saved file so
    // an ignored upload cannot pass just by leaving the old state intact.
    const alternate = kind === 'square' ? 'triangle' : 'square';
    await picker.selectOption(alternate);
    await button('適用').click();
    await expect(paths).not.toHaveCount(shapes);
    await upload(title('開く (Ctrl+O)'), file, bytes);
    await expect(picker).toHaveValue(kind);
    await expect(paths).toHaveCount(shapes);
    const fresh = JSON.parse(await master());
    assert.deepEqual(fresh.grid, original.grid);
    assert.deepEqual(fresh.topologySettings, original.topologySettings);
    await expect(paths).toHaveCount(shapes);
    const code = 'SHAPE-' + String(i + 1).padStart(2, '0');
    const report = edgeChecks(topology);
    const { crossings, shared, components, sides } = report;
    const isFloret = kind === 'floret-pentagonal';
    const isSnub = kind === 'snub-trihexagonal';
    let correctSnub = true;
    if (isSnub) {
      const faces = new Map(topology.cells);
      const boundary = new Set(topology.edges.flatMap(([, e]) =>
        e.adjacentCells.length === 1 ? [e.startVertex, e.endVertex] : []));
      const inside = topology.vertices.filter(([key]) => !boundary.has(key));
      const matches = inside.filter(([, v]) => {
        const counts = v.adjacentCells.map(id => faces.get(id).boundaryVertices.length);
        return counts.length === 5 && counts.filter(n => n === 3).length === 4 && counts.includes(6);
      });
      report.interiorVertices = inside.length;
      report.validInteriorVertices = matches.length;
      const { rows, cols } = original.grid;
      correctSnub = sides[6] === rows * cols && sides[3] + sides[6] === (3*rows-2)*(3*cols-2) &&
        report.cells === sides[3] + sides[6] && inside.length > 0 && matches.length === inside.length;
    }
    let correctFloret = true;
    if (isFloret) {
      const centers = new Set(topology.vertices.filter(([, v]) => v.adjacentCells.length === 6).map(([key]) => key));
      report.flowers = centers.size;
      report.petals = topology.cells.filter(([, c]) =>
        c.boundaryVertices.filter(key => centers.has(key)).length === 1 && c.boundaryVertices.length === 5).length;
      correctFloret = sides[5] === report.cells && report.flowers === original.grid.rows * original.grid.cols &&
        report.petals === report.cells && report.petals === 6 * report.flowers;
    }
    const isPyramid = kind === 'pyramid';
    const unique = components === 1 || isPyramid;
    const correct = !crossings && !shared && unique && correctSnub && correctFloret;
    const dataFile = save('outline-' + kind.toLowerCase() + '.json', JSON.stringify(report, null, 2));
    const { width, height, minY } = topology.bounds;
    await page.setViewportSize({
      width: Math.max(normal.width, Math.ceil(width) + 310),
      height: Math.max(normal.height, Math.ceil(height) + Math.max(0, -Math.floor(minY)) + 310),
    });
    // Resizing can preserve a prior board's pan. Move using the same UI as a human.
    await page.evaluate(() => new Promise(done => requestAnimationFrame(() => requestAnimationFrame(done))));
    const bounds = async () => grid.evaluate(group => {
      const m = group.getScreenCTM();
      const { x, y, width, height } = group.getBBox();
      const start = new DOMPoint(x,y).matrixTransform(m), end = new DOMPoint(x+width,y+height).matrixTransform(m);
      const box = group.ownerSVGElement.getBoundingClientRect();
      return { dx: Math.round(box.x + (box.width - end.x - start.x) / 2),
        dy: Math.round(box.y + (box.height - end.y - start.y) / 2),
        l: Math.round(start.x - box.x), t: Math.round(start.y - box.y),
        r: Math.round(box.right - end.x), b: Math.round(box.bottom - end.y) };
    });
    const move = async (dx, dy) => {
      const box = await canvas.boundingBox();
      const x = box.x + box.width / 2 - dx / 2, y = box.y + box.height / 2 - dy / 2;
      await page.mouse.move(x, y);
      await page.mouse.down();
      await page.mouse.move(x + dx, y + dy, { steps: 7 });
      await page.mouse.up();
    };
    const initial = await bounds();
    const toggler = title('パンモード');
    await toggler.click();
    await move(initial.dx, initial.dy);
    await toggler.click();
    const visible = await bounds();
    assert(Math.min(visible.l, visible.t, visible.r, visible.b) >= 0, 'Board clipped: ' + kind);
    const pan = ' パンモードで中央に移動する。';
    const connected = isPyramid ? '半マスずつずらした段を表示する。' : '全体が共有辺でつながる。';
    const detail = isSnub ? ' 三角形' + sides[3] + '個と六角形' + sides[6] + '個。内側の頂点' +
      report.interiorVertices + '個中' + report.validInteriorVertices + '個で三角形4個と六角形1個が接した。' :
      isFloret ? ' 花の中心は' + report.flowers + '個。五角形の花弁は' + report.petals + '個。' : '';
    const parts = isPyramid ? '上下の段は半マスずれているため、同じ辺を共有するかの判定から除外。' : '共有辺でつながる範囲は' + components + '組。';
    await record(code, label, 'マスターの盤面形状で「' + label + '」を選択。JSONを保存し、別の形状に変えてから「開く」で読み直す。' + pan,
      '設定と構造を保持し、辺どうしが途中で交差しない。' + connected + (isSnub ? '内部の各頂点で三角形4個と六角形1個が接する。' : isFloret ? '中心ごとに五角形の花弁が6個ずつ接する。' : ''),
      'グリッドと構造は再保存後も一致。' + report.cells + 'マス、辺の交差' + crossings + '組。' + parts + detail,
      [save(file, bytes), dataFile], correct ? '合格' : '要修正');
  }
});
