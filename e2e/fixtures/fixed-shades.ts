export function fixedShades(rooms: boolean) {
  const tools = rooms ? ['region', 'black'] : ['white', 'black'];
  const operator = rooms ? 'anymino::Anymino' : 'island_chains::Kind::Squares';
  const refs = [['/constraints/0', '/constraints/1'], ['/constraints/2', '/constraints/3']];
  const boardSample = rooms ? {
    h: 3, w: 3, cells: ['black', 'black', 'black', 'black', null, null, 'black', 'black', null],
    borders: [0, 0, 0, 0, 0, 0, 1, 1, 1, 0, 0, 0],
  } : { h: 3, w: 3, cells: ['black', null, 'black', null, 'white', null, 'black', null, 'black'] };
  return {
    format: 'puzzle-engine/rule-kit', version: 1, examples: 1,
    records: [{
      id: 'fixed-demo', recordId: 'rule-9871', source: 'native', name: '塗り分け', enName: 'Shading',
      ja: [rooms ? '部屋の中の黒丸を黒くします。' : '白丸は白、黒丸は黒にします。',
        rooms ? '辺で接する同じ面積の異なる形を作ります。' : '白のかたまりを正方形にします。'],
      en: [rooms ? 'Shade the black circles in the rooms.' : 'Keep the color of each circle.',
        rooms ? 'Make adjacent shapes of equal area and different outlines.' : 'Make each white group a square.'],
      editor: { tools, profile: rooms ? { regions: true } : {} }, player: { layers: ['shade'] },
      solver: { genre: 'fixed-demo', constraints: [
        ...tools.map(tool => ({ type: 'tool', tool })), { type: 'output', layer: 'shade' }, { type: 'relation', operator },
      ] },
      constraintRefs: { ja: refs, en: refs }, examples: { base: 1, variants: 0 }, boardSample,
    }],
  };
}

export function fixedRoomBranches() {
  const pack = fixedShades(true);
  const [record] = pack.records;
  const nodes = [
    { id: 'rv-south', target: record.id, name: 'First', examples: [2] },
    { id: 'rv-north', target: record.id, name: 'Second', examples: [3] },
  ];
  // The two cells in the rightmost room have to stay white.
  const plus = {
    h: 3, w: 3, cells: ['black', null, null, 'black', null, null, null, null, null],
    borders: [0, 0, 0, 1, 0, 1, 1, 1, 1, 0, 0, 0],
  };
  // Two rooms, each with a tetromino and a tromino touching its mate.
  const double = {
    h: 5, w: 5, cells: ['black', ...Array(8).fill(null), 'black', ...Array(15).fill(null)],
    borders: [...Array(5).fill([0, 0, 1, 0]).flat(), ...Array(20).fill(0)],
  };
  const variantSamples = [
    { nodeId: nodes[1].id, number: 3, condition: 'double', sample: double },
    { nodeId: nodes[0].id, number: 2, condition: 'plus', sample: plus },
  ];
  return {
    ...pack, examples: 3, variantTrees: [{ root: record.recordId, nodes }],
    records: [{ ...record, variantSamples, examples: { base: 1, variants: 2 } }],
  };
}
