interface Sample {
  cells: (number | string | null)[];
  borders?: number[];
  outside?: (number | string | null)[];
  vertexClues?: (number | string | null)[];
  clusterSize?: number;
}

// Small, independent examples. The installed operator and editor contract,
// not the display name or record key, determine the board.
export function shading(name: string, operator: string, tools: string[], sample: Sample,
  profile: Record<string, unknown> = tools.includes('region') ? { regions: true } : {}) {
  const constraints = [
    ...tools.map(tool => ({ type: 'tool', tool })),
    { type: 'output', layer: 'shade' }, { type: 'relation', operator },
  ];
  const refs = [constraints.map((_, i) => '/constraints/' + i)];
  return {
    format: 'puzzle-engine/rule-kit', version: 1, examples: 1,
    records: [{
      id: 'shade-demo', recordId: 'rule-9827', source: 'native', name, enName: name,
      ja: [name], en: [name], editor: { tools, profile }, player: { layers: ['shade'] },
      solver: { genre: 'shade-demo', constraints }, constraintRefs: { ja: refs, en: refs },
      examples: { base: 1, variants: 0 },
      boardSample: { h: 2, w: 2, ...sample },
    }],
  };
}

export const beads = shading('Fill the beads', 'symbol_rooms::Symbols::Dango', ['circle', 'region'],
  { cells: ['circle', null, null, 'circle'], borders: [0, 0, 1, 1] });
export const colors = shading('Light and dark groups', 'shade_routes::Kind::Light', ['number', 'white', 'black'],
  { cells: ['black:2', null, 2, null] });
export const sites = shading('Single islands', 'isowatari::Isowatari', ['black', 'white', 'unused'],
  { cells: ['black', null, null, 'white'], clusterSize: 1 });
export const boxes = shading('Weight sums', 'rim_clues::Kind::Box', ['outside-sum'],
  { cells: [null, null, null, null], outside: [1, 2, null, null, null, null, 1, 2] },
  { outsideClue: ['sum'] });
export const trees = shading('Camp', 'number_islands::Kind::Tents', ['tree', 'outside-number-zero'],
  { cells: ['tree', null, null, null], outside: [0, 1, null, null, null, null, 1, 0] },
  { outsideClue: ['number-zero'] });
export const guides = shading('Follow the arrow', 'sight_shading::Kind::Guide', ['star', 'up', 'right', 'down', 'left', 'question'],
  { cells: ['star', 'left', 'up', null] });
export const paths = shading('White maze', 'shade_routes::Kind::Maze', ['region', 'start', 'goal', 'start-finish', 'circle', 'triangle'],
  { cells: ['start', 'circle', null, 'goal'], borders: [1, 1, 1, 1] });
export const snakes = shading('Path clues', 'shade_routes::Kind::Snake', ['black', 'white', 'outside-number-zero', 'outside-question'],
  { cells: ['black', 'white', null, 'black'], outside: [1, null, 2, null, null, 'question', null, 1] },
  { outsideClue: ['number-zero', 'question'] });
export const caves = shading('Black rectangles', 'shade_routes::Kind::Scrin', ['number', 'circle'],
  { cells: [null, 'circle', 1, null] });
export const signs = shading('Letter regions', 'island_chains::Kind::Dominion', ['letter', 'question'],
  { cells: ['a', null, 'question', 'A'] });
export const turns = shading('White elbows', 'shade_routes::Kind::Sashi', ['number', 'circle', 'up', 'right', 'down', 'left', 'question'],
  { cells: [3, 'left', 'up', null] });
export const lamps = shading('Boats', 'lighthouses::Lighthouses', ['number-zero', 'question', 'boat', 'unused'],
  { cells: ['boat', null, 'unused', null] });
export const corners = shading('Vertex totals', 'shade_routes::Kind::Nibun', ['vertex-side-count', 'vertex-question'],
  { cells: [null, null, null, null], vertexClues: [0, null, 1, null, 2, null, 1, null, 'question'] },
  { vertexClue: ['side-count', 'question'] });
export const shapes = shading('Square hints', 'sight_shading::Kind::Look', ['corner-count', 'question'],
  { cells: [null, 5, 'question', null] });
export const islands = shading('Sea and land', 'one_two_zone::OneTwoZone', ['number-zero', 'question', 'sea', 'unused'],
  { cells: [0, 'sea', 'unused', 'question'] });
