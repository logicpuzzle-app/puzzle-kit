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
