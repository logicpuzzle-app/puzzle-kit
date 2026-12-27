import { arrowPuzzles } from '../src/constraints/schemas/arrowClues';
import { numberedLines } from '../src/constraints/schemas/numberedLines';
import { tilePuzzles } from '../src/constraints/schemas/tilePuzzles';
import { terrainLoops } from '../src/constraints/schemas/terrainLoops';
import { roomLoops } from '../src/constraints/schemas/roomLoops';
import { divisions } from '../src/constraints/schemas/divisions';
import { numberEntries } from '../src/constraints/schemas/numberEntries';
import { colorings } from '../src/constraints/schemas/coloring';

// Shared genres may have different providers (for example, the two piece sizes).
export const sources = [
  ...arrowPuzzles.map(({ genre, pid }) => [genre, pid] as const),
  ...numberedLines.map(({ genre, pid }) => [genre, pid] as const),
  ...tilePuzzles.map(({ genre, pid }) => [genre, pid] as const),
  ...terrainLoops.map(({ genre, pid }) => [genre, pid] as const),
  ...roomLoops.map(({ genre, pid }) => [genre, pid] as const),
  ...divisions.map(({ genre, pid }) => [genre, pid] as const),
  ...numberEntries.map(({ genre, pid }) => [genre, pid] as const),
  ...colorings.map(({ genre, pid }) => [genre, pid] as const),
  ['kouchoku', 'kouchoku'],
  ['numberlink', 'numlin'],
  ['fillomino', 'fillomino'], ['akari', 'lightup'], ['simple-loop', 'simpleloop'],
  ['lits', 'lits'], ['norinori', 'norinori'], ['akichiwake', 'akichi'],
  ['nanro', 'nanro'], ['choco-banana', 'cbanana'],
  ['shikaku', 'shikaku'], ['hashiwokakero', 'hashikake'],
  ['nonogram', 'nonogram'], ['hitori', 'hitori'],
  ['sudoku', 'sudoku'], ['kakuro', 'kakuro'], ['simple-gako', 'simplegako'],
  ['slitherlink', 'slither'], ['masyu', 'mashu'], ['yajilin', 'yajilin'],
  ['heyawake', 'heyawake'], ['nurikabe', 'nurikabe'], ['nurimisaki', 'nurimisaki'],
] as const;

export const tapaProvider = 'tapa';
export const customSources = [['rule-0071', 'ayeheya']] as const;
