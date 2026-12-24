// Same board, tools, output and name. Only the installed relation differs.
export function roomProgram(operator = 'lots::Lots') {
  return {
    id: 'demo', name: 'Rooms', enName: 'Rooms', source: 'native',
    ja: ['各部屋に4マスずつ塗ります。'], en: ['Shade four cells in each room.'],
    editor: { tools: ['region'], profile: { regions: true } },
    player: { layers: ['shade'] },
    solver: { genre: 'demo', constraints: [
      { type: 'tool', tool: 'region' }, { type: 'output', layer: 'shade' }, { type: 'relation', operator },
    ] },
    constraintRefs: { ja: [['/constraints/2']], en: [['/constraints/2']] },
    examples: { base: 1, variants: 0 },
    boardSample: { h: 2, w: 2, cells: [null, null, null, null], borders: [0, 0, 0, 0] },
  };
}

export function roomPack(record: unknown = roomProgram()) {
  return { format: 'puzzle-engine/rule-kit', version: 1, examples: 1, records: [record] };
}

// The short room can stay empty only in the plus variant. These examples
// include impossible boards so the base preset cannot answer in their place.
export function quotaRooms() {
  const item = roomProgram('lits::Lits::Classic');
  const recordId = 'rule-0012';
  const sample = { h: 2, w: 4, cells: Array(8).fill(null), borders: [0, 0, 1, 0, 0, 1, 0, 0, 0, 0] };
  // A preset row keeps the built-in genre ID when it gains a provider.
  // Its record key is shared by the local menu and the installed document.
  const nodes = [
    { id: 'rv-a', target: recordId, name: 'First', examples: [2, 4] },
    { id: 'rv-b', target: recordId, name: 'Second', examples: [3] },
    { id: 'rv-c', target: recordId, name: 'Third', examples: [5] },
    { id: 'rv-d', target: recordId, name: 'Fourth', examples: [6] },
  ];
  const variantSamples = [
    { nodeId: 'rv-a', number: 4, condition: 'triple', sample },
    { nodeId: 'rv-a', number: 2, condition: 'triple', sample },
    { nodeId: 'rv-b', number: 3, condition: 'plus', sample },
    { nodeId: 'rv-c', number: 5, condition: 'double', sample },
    { nodeId: 'rv-d', number: 6, condition: 'quadruple', sample },
  ];
  const record = { ...item, recordId, variantSamples, boardSample: sample, examples: { base: 1, variants: 5 } };
  return { ...roomPack(), examples: 6, records: [record], variantTrees: [{ root: recordId, nodes }] };
}

export function roomVariants() {
  const item = roomProgram();
  const sample = { h: 2, w: 3, cells: Array(6).fill(null), borders: [0, 1, 0, 1, 0, 0, 0] };
  const nodes = [
    { id: 'rv-left', target: item.id, name: 'First', examples: [2] },
    { id: 'rv-right', target: item.id, name: 'Second', examples: [3] },
  ];
  const variantSamples = [
    { nodeId: nodes[1].id, number: 3, condition: 'double', sample },
    { nodeId: nodes[0].id, number: 2, condition: 'plus', sample },
  ];
  const record = { ...item, variantSamples, boardSample: sample, examples: { base: 1, variants: 2 } };
  return { ...roomPack(), examples: 3, records: [record], variantTrees: [{ root: item.id, nodes }] };
}

// Four rooms of sizes 4, 5, 5 and 5. Border entries follow the provider's
// ordered adjacent slot pairs. All six corners outside the mesh stay empty.
export function hexRooms() {
  const item = roomProgram();
  const sample = { h: 5, w: 5, cells: Array(25).fill(null), borders: [
    0, 0, 0, 1, 0, 0, 1, 0, 0, 1, 1, 0, 1, 1, 1, 1, 1, 0, 1, 0, 0,
    1, 0, 0, 0, 1, 1, 1, 1, 1, 0, 0, 0, 1, 0, 1, 0, 0, 0, 0, 1, 0,
  ] };
  const node = { id: 'rv-shape', target: item.id, name: 'Shape', examples: [2] };
  const variantSamples = [{ nodeId: node.id, number: 2, condition: 'hex', sample }];
  const record = { ...item, variantSamples, examples: { base: 1, variants: 1 } };
  return { ...roomPack(), examples: 2, records: [record], variantTrees: [{ root: item.id, nodes: [node] }] };
}

export const hexSolution = [
  0, 0, 1, 1, 1,
  0, 1, 1, 0, 1,
  1, 0, 1, 1, 1,
  1, 1, 0, 1, 0,
  1, 1, 1, 0, 0,
];
