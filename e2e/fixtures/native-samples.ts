// Reviewed schemas with a matching rule-engine preset adapter.
export const presetSamples = [
  'rule-0003', 'rule-0004', 'rule-0005', 'rule-0007', 'rule-0008', 'rule-0009',
  'rule-0010', 'rule-0012', 'rule-0014', 'rule-0017', 'rule-0018', 'rule-0020',
  'rule-0021', 'rule-0022', 'rule-0023', 'rule-0026', 'rule-0047', 'rule-0062',
  'rule-0071', 'rule-0154', 'rule-0162', 'rule-0182', 'rule-0283', 'rule-0515',
];

export const coloringSamples = [
  'rule-0165', 'rule-0121', 'evolmino', 'kurarin', 'sansa-road',
  'rule-0058',
  'rule-0176', 'tetro-chain-k', 'rule-0504', 'rule-0016', 'rule-0526', 'rule-0035',
  'rule-0067', 'isowatari', 'rule-0139', 'rule-0142', 'rule-0479', 'coral', 'rule-0168',
  'rule-0029', 'rule-0377', 'bramble', 'smullyanic-dynasty',
  'rule-0821', 'inverse-litso', 'rule-0386', 'rule-0412', 'rule-0150',
  'rule-0011', 'rule-0031', 'rule-0048', 'rule-0221', 'rule-0193',
  'rule-0054', 'rule-0411', 'rule-0111', 'rule-0367', 'rule-0032',
  'rule-0033', 'rule-0099', 'rule-0030', 'aquapelago', 'archipelago',
  'city-space', 'rule-0285', 'rule-0499', 'rule-0072', 'nuritwin',
];

export const entrySamples = [
  'japanese-sums', 'rule-0167', 'rule-0090', 'rule-0100', 'rule-0502',
  'rule-0043', 'rule-0024', 'number-city', 'rule-0187', 'rule-0059', 'rule-0254', 'rule-0070',
];

export const divisionSamples = [
  'tetrominous', 'pentominous', 'rule-0384',
  'rule-0095', 'rule-0096', 'rule-0051', 'four-cells', 'rule-0247',
  'rule-0406', 'rule-0065', 'rule-0476', 'rule-0484', 'narrowfence', 'rule-0135', 'rule-0040', 'rule-0152',
] as const;

export const roomLoopSamples = [
  'rail-pool', 'rule-0507', 'rule-0052', 'rule-0219', 'rule-0181', 'rule-0044', 'rule-0092', 'rule-0646', 'rule-0064',
] as const;

export const terrainSamples = [
  'rule-0089',
  'fire-walk', 'forest-walk', 'morning-walk', 'water-walk',
  'rule-0122', 'energy-walk', 'rule-0130', 'rule-0173', 'rule-0488', 'rule-0097',
] as const;

export const tileSamples = ['rule-0113', 'rule-0013', 'rule-0517'] as const;

export const numberedLineSamples = ['rule-0133', 'balloon-box', 'rule-0006', 'rule-0049', 'rule-0385', 'rule-0015', 'rule-0091', 'rule-0163', 'rule-0281', 'rule-0401', 'mintonette', 'rule-0341', 'rule-0413', 'rule-0355'] as const;

export const arrowSamples = ['rule-0490', 'rule-0119', 'rule-0081', 'rule-0025'] as const;
export const standardSamples = [...presetSamples, 'rule-0079', ...arrowSamples, ...numberedLineSamples, ...tileSamples, ...coloringSamples, ...entrySamples, ...divisionSamples, ...roomLoopSamples, ...terrainSamples];
