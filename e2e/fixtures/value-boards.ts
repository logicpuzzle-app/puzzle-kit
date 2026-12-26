export function valueBoard(tools: string[], operator: string, cells: (string | number | null)[], w = 2, borders?: number[]) {
  const outside = tools.find(t => t === 'outside-number' || t === 'outside-number-zero');
  const refs = [tools.map((_, i) => '/constraints/' + i), ['/constraints/' + tools.length, '/constraints/' + (tools.length + 1)]];
  return {
    format: 'puzzle-engine/rule-kit', version: 1, examples: 1,
    records: [{
      id: 'digits', recordId: 'rule-9846', source: 'native', name: '数字を置く', enName: 'Place digits',
      ja: ['盤面にあるヒントを使います。', '条件に合う数字を入れます。'],
      en: ['Use the clues on the grid.', 'Enter the numbers that satisfy the rules.'],
      editor: { tools, profile: tools.includes('region') ? { regions: true } :
        outside ? { outsideClue: [outside === 'outside-number' ? 'number' : 'number-zero'] } : {} },
      player: { layers: ['value'] },
      solver: { genre: 'digits', constraints: [
        ...tools.map(tool => ({ type: 'tool', tool })),
        { type: 'output', layer: 'value' }, { type: 'relation', operator },
      ] },
      examples: { base: 1, variants: 0 }, constraintRefs: { ja: refs, en: refs },
      boardSample: { h: cells.length / w, w, cells, ...(borders && { borders }) },
    }],
  };
}

export const question = () => valueBoard(['tetro-count', 'question'], 'number_islands::Kind::Sukoro', [1, 'question', null, 1]);
export const visible = () => valueBoard(['number-zero', 'question'], 'number_islands::Kind::View', [1, 'question', null, 1]);
export const product = () => valueBoard(['product', 'region'], 'number_rooms::Numbers::Factors',
  ['product:1', 'product:2', 'product:2', 'product:1'], 2, [1, 1, 1, 1]);
export const crosses = () => valueBoard(['region', 'number', 'cross'], 'number_islands::Kind::Putteria',
  ['cross', 'cross', 'cross', null], 2, [0, 0, 0, 0]);
export const blocked = () => valueBoard(['sum', 'wall', 'question'], 'number_islands::Kind::Sananko', [6, null, null, null]);
export const sequence = () => valueBoard(['number', 'unused'], 'hidoku::Hidoku', [1, 2, 'unused', null]);

export const stones = (cells: (string | null)[] = ['stone', null, null, null]) =>
  valueBoard(['stone'], 'number_islands::Kind::Goishi', cells);
export const circles = () => valueBoard(['circle', 'bound-number'], 'number_rooms::Numbers::Bosanowa',
  [5, 'circle', null, 5]);
export const squares = () => valueBoard(['number', 'no-number', 'some-number', 'unused'], 'soulmates::Soulmates',
  [1, 'some-number', 'no-number', 'unused']);

export const hundreds = () => valueBoard(['bound-number', 'region'], 'number_rooms::Numbers::Renban',
  [100, null, 102, 103], 2, [0, 0, 1, 1]);

export function perimeterBoard(sandwich: boolean) {
  const pack = sandwich ? valueBoard(['outside-number-zero'], 'x_sandwich::XSandwich', Array(4).fill(null)) :
    valueBoard(['outside-number', 'number'], 'rim_clues::Kind::Towers', [1, null, null, null]);
  Object.assign(pack.records[0].boardSample, {
    outside: sandwich ? [0, null, 0, null, 0, null, 0, null] : [2, 1, 1, 2, 1, 2, 2, 1],
  });
  return pack;
}
