import { joints } from '../../utils/vertexClueSymbols.js';
import type { ConstraintSchema } from '../types.js';

const pid = 'kouchoku';
const text = (key: string) => ({
  title: 'constraint.kouchoku.' + key + '.title',
  description: 'constraint.kouchoku.' + key + '.description',
});
const edit = joints.map(j => j.mode);
export const kouchokuChecks = ['straightDegree', 'straightMarks', 'straightAngle', 'straightLetters', 'straightLoop'];

export const kouchokuSchema: ConstraintSchema = {
  pid, name: 'Kouchoku', nameKey: 'puzzle.kouchoku',
  grid: 'square', gridStyle: 'dots', frameStyle: 'none', lineTarget: 'edge',
  inputModes: { edit, play: ['line'] },
  problem: [{ id: pid + '.points', scope: 'problem', ...text('points'), targets: ['vertex'], toolPalette: edit }],
  answer: [{ id: pid + '.segments', scope: 'answer', ...text('segments'),
    targets: ['vertex'], states: ['line', 'none'], toolPalette: ['line'] }],
  validation: kouchokuChecks.map(check => ({
    id: pid + '.' + check, scope: 'validation', defaultOn: true, ...text(check), targets: ['vertex'],
    pzpr: { pid, checklist: [check], failcodes: [check] },
  })),
};
