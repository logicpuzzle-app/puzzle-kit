/** The inactive middle column separates the rooms even with no drawn walls. */
export function numberRooms(kind: 'Cojun' | 'Meander' | 'Ripple' = 'Cojun') {
  const tools = ['number', 'region', 'unused'];
  const refs = [['/constraints/0', '/constraints/1', '/constraints/2'], ['/constraints/3', '/constraints/4']];
  const rules = {
    Cojun: ['同じ部屋の上下のマスは上を大きくします。', 'Put the larger digit above the smaller one in the same room.'],
    Meander: ['部屋の中で連続する数字を辺でつなぎます。', 'Consecutive digits share a side in each room.'],
    Ripple: ['同じ行か列の同じ数字の間は、その数以上のマスを空けます。', 'Leave at least N cells between equal digits N in a row or column.'],
  };
  return {
    format: 'puzzle-engine/rule-kit', version: 1, examples: 1,
    records: [{
      id: 'example', recordId: 'rule-9842', source: 'native', name: '部屋の数字', enName: 'Room digits',
      ja: ['盤外を除いた各部屋に1から部屋の大きさまでの数字を入れます。', rules[kind][0]],
      en: ['Use 1 through the room size once in each room. Skip unused cells.', rules[kind][1]],
      editor: { tools, profile: { regions: true } }, player: { layers: ['value'] },
      solver: { genre: 'example', constraints: [
        ...tools.map(tool => ({ type: 'tool', tool })),
        { type: 'output', layer: 'value' }, { type: 'relation', operator: 'number_rooms::Numbers::' + kind },
      ] },
      examples: { base: 1, variants: 0 }, constraintRefs: { ja: refs, en: refs },
      boardSample: {
        h: 2, w: 3, cells: [2, 'unused', kind === 'Cojun' ? null : 1, null, 'unused', null],
        borders: [0, 0, 0, 0, 0, 0, 0],
      },
    }],
  };
}
