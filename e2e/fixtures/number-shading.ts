/** Same inputs and interface for distinct installed predicates. */
export function numberShading(operator = 'sight_shading::Kind::Chute', number = 'number') {
  const refs = [['/constraints/0', '/constraints/1'], ['/constraints/2', '/constraints/3']];
  return {
    id: 'example', recordId: 'rule-9842', name: 'Clues', enName: 'Clues', source: 'native',
    ja: ['数字と記号のあるマスは白です。', '指定の条件で黒マスを置きます。'],
    en: ['Clue cells stay white.', 'Shade the other cells according to the selected rule.'],
    editor: { tools: [number, 'question'], profile: {} },
    player: { layers: ['shade'] },
    solver: { genre: 'example', constraints: [
      { type: 'tool', tool: number }, { type: 'tool', tool: 'question' },
      { type: 'output', layer: 'shade' }, { type: 'relation', operator },
    ] },
    constraintRefs: { ja: refs, en: refs },
    examples: { base: 1, variants: 0 },
    boardSample: { h: 3, w: 3, cells: [2, 2, null, null, 'question', null, null, null, null] },
  };
}

export function numberPack(record = numberShading()) {
  return { format: 'puzzle-engine/rule-kit', version: 1, examples: 1, records: [record] };
}

export function circleShading(operator = 'kurotto::Kurotto') {
  const record = numberShading(operator, 'number-zero');
  return { ...record, boardSample: { ...record.boardSample, cells: [1, 3, null, null, 'question', null, null, null, null] } };
}

export function blackShading() {
  const record = numberShading('island_chains::Kind::Chained');
  return { ...record, ja: ['数字と記号のあるマスは黒です。', '島を角でつなぎます。'],
    en: ['Clue cells stay black.', 'Join islands at their corners.'],
    boardSample: { h: 2, w: 3, cells: [1, null, 'question', null, null, null] } };
}

export function groupBranches() {
  const source = circleShading();
  const nodes = [
    { id: 'rv-first', name: 'Count groups', target: source.id, examples: [2] },
    { id: 'rv-second', name: 'Area or count', target: source.id, examples: [3] },
  ];
  const puzzle = (n: number) => ({ h: 3, w: 3, cells: [null, null, null, null, n, null, null, null, null] });
  const variantSamples = [
    { nodeId: nodes[0].id, number: 2, condition: 'cell-to-block', sample: puzzle(1) },
    { nodeId: nodes[1].id, number: 3, condition: 'cell-or-block', sample: puzzle(3) },
  ];
  const record = { ...source, boardSample: puzzle(1), examples: { base: 1, variants: 2 }, variantSamples };
  return { ...numberPack(), examples: 3, records: [record], variantTrees: [{ root: source.recordId, nodes }] };
}

/** Top corners are black. The center cell has both a circled 0 and a 5. */
export function sightBranch() {
  const source = circleShading();
  const node = { id: 'rv-sight', name: 'Sight', target: source.id, examples: [2] };
  const sample = {
    h: 3, w: 3, cells: [null, null, null, null, 0, null, null, null, null],
    bounds: [{ cell: 7, value: 5 }, { cell: 4, value: 5 }, { cell: 1, value: 3 }],
  };
  const variantSamples = [{ nodeId: node.id, number: 2, condition: 'kurodoko', sample }];
  const record = { ...source, examples: { base: 1, variants: 1 }, variantSamples };
  return { ...numberPack(), examples: 2, records: [record], variantTrees: [{ root: source.recordId, nodes: [node] }] };
}
