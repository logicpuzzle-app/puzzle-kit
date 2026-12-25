export function whiteSymbols(tool: 'circle' | 'star') {
  const star = tool === 'star';
  const operator = star ? 'black_holes::BlackHoles' : 'sight_shading::Kind::Curving';
  const cells = star
    ? [tool, tool, tool, null, null, null, null, null, null]
    : [null, tool, null, tool, null, null, null, null, null];
  const refs = [['/constraints/0', '/constraints/1'], ['/constraints/2']];
  return {
    format: 'puzzle-engine/rule-kit', version: 1, examples: 1,
    records: [{
      id: 'white-symbol-demo', recordId: 'rule-9870', source: 'native', name: '白マスの印', enName: 'Fixed marks',
      ja: [star ? '星のマスは白です。' : '丸のマスは白です。',
        star ? '星の周囲8マスに黒マスが1つあります。' : '丸から別の丸までの白い道は2回以上曲がります。'],
      en: [star ? 'Keep stars white.' : 'Keep circles white.',
        star ? 'Each star has one black neighbor.' : 'White paths between circles turn at least twice.'],
      editor: { tools: [tool], profile: {} }, player: { layers: ['shade'] },
      solver: { genre: 'white-symbol-demo', constraints: [
        { type: 'tool', tool }, { type: 'output', layer: 'shade' }, { type: 'relation', operator },
      ] },
      constraintRefs: { ja: refs, en: refs }, examples: { base: 1, variants: 0 }, boardSample: { h: 3, w: 3, cells },
    }],
  };
}
