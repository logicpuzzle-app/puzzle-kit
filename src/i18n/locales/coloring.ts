import { arrowPuzzles } from '../../constraints/schemas/arrowClues.js';
import { numberedLines } from '../../constraints/schemas/numberedLines.js';
import { kouchokuChecks } from '../../constraints/schemas/kouchoku.js';
import { tilePuzzles } from '../../constraints/schemas/tilePuzzles.js';
import { terrainLoops } from '../../constraints/schemas/terrainLoops.js';
import { roomLoops } from '../../constraints/schemas/roomLoops.js';
import { divisions } from '../../constraints/schemas/divisions.js';
import { numberEntries } from '../../constraints/schemas/numberEntries.js';
import { colorings } from '../../constraints/schemas/coloring.js';

type Messages = Record<string, [title: string, description: string]>;

// Use the same rule text in the constraint list and the answer check.
export const arrowMessages = (copy: Messages) => messages('arrows', arrowPuzzles, copy);
export const numberedLineMessages = (copy: Messages) => messages('numberedLine', numberedLines, copy);
export const kouchokuMessages = (copy: Messages) => messages('kouchoku', [{ pid: 'kouchoku', checks: kouchokuChecks }], copy);
export const tileMessages = (copy: Messages) => messages('tiles', tilePuzzles, copy);
export const terrainMessages = (copy: Messages) => messages('terrain', terrainLoops, copy);
export const roomLoopMessages = (copy: Messages) => messages('roomLoop', roomLoops, copy);
export const divisionMessages = (copy: Messages) => messages('division', divisions, copy);
export const entryMessages = (copy: Messages) => messages('entries', numberEntries, copy);
export const coloringMessages = (copy: Messages) => messages('fill', colorings, copy);

function messages(group: string, presets: readonly { pid: string; checks: readonly string[] }[], copy: Messages) {
  const keys: Record<string, string> = {};
  for (const [key, [title, description]] of Object.entries(copy)) {
    keys['constraint.' + group + '.' + key + '.title'] = title;
    keys['constraint.' + group + '.' + key + '.description'] = description;
  }
  for (const { pid, checks } of presets) {
    for (const check of checks) keys['validation.' + pid + '.' + check] = copy[check][1];
  }
  return keys;
}
