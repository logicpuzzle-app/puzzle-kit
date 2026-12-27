import type { ConstraintRule, ConstraintSchema, EntryClue, InputMode } from '../types';

export interface NumberEntryPreset {
  pid: string;
  name: string;
  genre: string;
  key: string;
  clue: EntryClue;
  checks: string[];
}

// Metadata for local puzzles only. Imported sets keep their own semantics.
export const numberEntries: readonly NumberEntryPreset[] = [
  { pid: 'japanesesums', name: 'Japanese Sums', genre: 'japanese-sums', key: 'japanese-sums',
    clue: 'sums', checks: ['valueComplete', 'valueLineOnce', 'valueRunSums'] },
  { pid: 'doppelblock', name: 'Doppelblock', genre: 'doppelblock', key: 'rule-0167',
    clue: 'blocks', checks: ['valueTwoBlocks', 'valueLineOnce', 'valueComplete', 'valueBetweenBlocks'] },
  { pid: 'easyasabc', name: 'Easy as ABC', genre: 'easy-as-abc', key: 'rule-0090',
    clue: 'abc', checks: ['valueLetterCount', 'valueLineOnce', 'valueFirstLetter'] },
  { pid: 'roma', name: 'Roma', genre: 'roma', key: 'rule-0100',
    clue: 'directions', checks: ['valueComplete', 'valueRoomDirections', 'valueGoal'] },
  { pid: 'tontonbeya', name: 'Tontonbeya', genre: 'tontonbeya', key: 'rule-0502',
    clue: 'signs', checks: ['valueComplete', 'valueSignGroup', 'valueSignSize', 'valueSignPair'] },
  { pid: 'sukoro', name: 'Sukoro', genre: 'sukoro', key: 'rule-0043',
    clue: 'degree', checks: ['valueRequired', 'valueNeighbours', 'valueUnequal', 'valueConnected'] },
  { pid: 'ripple', name: 'Ripple Effect', genre: 'ripple-effect', key: 'rule-0024',
    clue: 'permutation', checks: ['valueRoomRange', 'valueRoomOnce', 'valueSpacing', 'valueComplete'] },
  { pid: 'numcity', name: 'Number City', genre: 'number-city', key: 'number-city',
    clue: 'district', checks: ['valueBorders', 'valueComplete', 'valueDistricts', 'valueRanks'] },
  { pid: 'putteria', name: 'Putteria', genre: 'putteria', key: 'rule-0187',
    clue: 'spot', checks: ['valueRoomSize', 'valueRoomOne', 'valueSeparate', 'valueLineOnce'] },
  { pid: 'skyscrapers', name: 'Skyscrapers', genre: 'skyscrapers', key: 'rule-0059',
    clue: 'skyline', checks: ['valueLatin', 'valueLineOnce', 'valueComplete', 'valueSkyline'] },
  { pid: 'bosanowa', name: 'Bosanowa', genre: 'bosanowa', key: 'rule-0254',
    clue: 'circles', checks: ['valueComplete', 'valueDifferences'] },
  { pid: 'kropki', name: 'Kropki', genre: 'kropki', key: 'rule-0070',
    clue: 'dots', checks: ['valueLatin', 'valueLineOnce', 'valueDots', 'valueComplete'] },
];

export const entryById = new Map(numberEntries.map(p => [p.pid, p]));
export const entryChecks = Array.from(new Set(numberEntries.flatMap(p => p.checks)));
export const entryRooms = (kind: EntryClue) => kind === 'permutation' || kind === 'district' || kind === 'spot' || kind === 'signs' || kind === 'directions';

export const blockEntry = (kind?: EntryClue) => kind === 'blocks' || kind === 'sums';
export const sparseEntry = (kind: EntryClue) => kind === 'spot' || kind === 'degree' || kind === 'abc';
export function entryRim(kind?: EntryClue) {
  if (kind === 'skyline') return 'heights';
  if (kind === 'blocks') return 'block-sum';
  if (kind === 'sums') return 'sum-runs';
  if (kind === 'abc') return 'first-letter';
}

function entrySchema({ pid, name, clue, checks }: NumberEntryPreset): ConstraintSchema {
  const rooms = entryRooms(clue);
  const outside = entryRim(clue);
  const edit: InputMode[] = clue === 'dots' ? ['white-edge-dot', 'black-edge-dot'] :
    rooms ? ['auto', 'border', 'number'] : ['auto', 'number'];
  if (clue === 'degree') edit.push('entry-question');
  if (clue === 'spot') edit.push('entry-cross');
  if (clue === 'circles') edit.push('entry-circle');
  edit.push('clear');
  const text = (key: string) => ({
    title: 'constraint.entries.' + key + '.title', description: 'constraint.entries.' + key + '.description',
  });
  const problem: ConstraintRule[] = [];
  if (rooms) problem.push({
    id: pid + '.rooms', scope: 'problem', input: { rooms: 'grid' }, ...text('rooms'),
    targets: ['border'], toolPalette: ['border'],
  });
  problem.push({
    id: pid + '.clues', scope: 'problem', ...text(clue),
    input: { entry: clue, ...(outside && { outside }) },
    targets: [clue === 'dots' ? 'border' : 'cell'], toolPalette: edit,
  });
  const play: InputMode[] = blockEntry(clue) ? ['auto', 'number', 'shade', 'clear'] :
    sparseEntry(clue) ? ['auto', 'number', 'objblank', 'clear'] : ['auto', 'number', 'clear'];
  return {
    pid, name, nameKey: 'puzzle.' + pid, grid: 'square', gridStyle: 'normal', frameStyle: 'thick',
    ...(clue !== 'dots' && { autoModeEdit: rooms ? 'border-number' : 'number' }),
    autoModePlay: 'number', inputModes: { edit, play }, problem,
    answer: [{
      id: pid + '.entries', scope: 'answer', ...text(clue === 'directions' ? 'fillDirections' : clue === 'signs' ? 'fillSigns' : clue === 'abc' ? 'letters' : clue === 'sums' ? 'fillSums' : clue === 'blocks' ? 'twoBlocks' : sparseEntry(clue) ? 'optional' : 'entries'),
      input: { lockGivens: true, numbers: clue === 'abc' || clue === 'signs' || clue === 'directions' ? undefined : { min: 1, max: clue === 'sums' ? 9 : clue === 'degree' ? 4 : clue === 'circles' ? 999 : 2500 } },
      targets: ['cell'], states: blockEntry(clue) ? ['number', 'shade', 'none'] : ['number', 'none'], toolPalette: play.slice(1),
    }],
    validation: checks.map(check => ({
      id: pid + '.' + check, scope: 'validation', defaultOn: true, ...text(check === 'valueComplete' && clue === 'sums' ? 'completeSums' : check === 'valueComplete' && clue === 'directions' ? 'allDirections' : check),
      targets: ['cell'], pzpr: { pid, checklist: [check], failcodes: [check] },
    })),
  };
}

export const numberEntrySchemas = numberEntries.map(entrySchema);
