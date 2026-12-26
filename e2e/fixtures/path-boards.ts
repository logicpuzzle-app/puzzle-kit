interface Example {
  name: string;
  operator: string;
  layer: 'line' | 'border' | 'vertexLine';
  tools: string[];
  cells: (number | string | null)[];
  borders?: number[];
}

/** Small boards for the real installed provider. Deliberately use unrelated
 * display labels and keys so choosing a workspace cannot depend on either. */
export function pathBoard({ name, operator, tools, cells, layer, borders }: Example) {
  const profile = layer === 'vertexLine' ? { topology: 'vertex' } : tools.includes('region') ? { regions: true } : {};
  const constraints = [
    ...tools.map(tool => ({ type: 'tool', tool })),
    { type: 'output', layer }, { type: 'relation', operator },
  ];
  const refs = [constraints.map((_, i) => '/constraints/' + i)];
  return {
    format: 'puzzle-engine/rule-kit', version: 1, examples: 1,
    records: [{
      id: 'path-demo', recordId: 'rule-9826', source: 'native', name, enName: name,
      ja: [name], en: [name], editor: { tools, profile }, player: { layers: [layer] },
      solver: { genre: 'path-demo', constraints }, constraintRefs: { ja: refs, en: refs },
      examples: { base: 1, variants: 0 },
      boardSample: { h: 2, w: 2, cells, ...(borders && { borders }) },
    }],
  };
}

export const around = pathBoard({
  name: 'Count the visited corners', operator: 'lattice_loops::Lattice::Vertex',
  tools: ['side-count'], layer: 'vertexLine', cells: [3, 3, 3, 3],
});
export const pearls = pathBoard({
  name: 'Join three circles', operator: 'pair_routes::Kind::Coffee',
  tools: ['white', 'gray', 'black'], layer: 'line', cells: ['white', 'gray', null, 'black'],
});
export const regions = pathBoard({
  name: 'Pair the regions', operator: 'boundary_rooms::Division::Sendai',
  tools: ['region', 'number', 'question'], layer: 'border', cells: [1, null, 1, null], borders: [0, 0, 1, 1],
});
export const rings = pathBoard({
  name: 'One rectangle', operator: 'measured_circuits::Kind::Rings', tools: ['unused'],
  layer: 'line', cells: [null, null, null, null],
});
