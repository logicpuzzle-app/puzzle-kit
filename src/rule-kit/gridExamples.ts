import { pencilExample } from '../constraints/helpers/pencilMarks.js';
import { wallExample } from '../constraints/helpers/wallPipes.js';
import { sampleDirection } from '../constraints/helpers/roomDirections';
import { terrainFill } from '../constraints/helpers/terrainClues';
import { divisionById } from '../constraints/schemas/divisions';
import { grayClueColor } from '../constraints/helpers/cellBackground';
import { chocolateClue, divisionMark } from '../constraints/helpers/divisionClues';
import { dotSymbol, guideSymbol, mazeSymbol } from '../constraints/helpers/fillMarks';
import { dotTargets } from '../constraints/helpers/entryClues';
import { readOutsideSlot, sideAxis } from '../constraints/helpers/perimeter';
import { shipExample } from '../constraints/helpers/fleet';
import { growthMark, growthArrow } from '../constraints/helpers/growth';
import type { createPuzzleStore } from '../store/puzzleStore';
import { borders, lattice } from '../constraints/helpers/lattice';
import { vertexRows } from '../constraints/helpers/vertexRows';
import { exampleVertex, type ExampleVertex } from './exampleVertex';
import { boundaryAppearance } from './edgeClues';
import { lineLayout } from './lineSlots';

interface Sample {
  figures?: import('../constraints/helpers/curves').CurveFigure[];
  shapeBank?: string[];
  growthArrows?: number[][];
  h: number;
  w: number;
  cells: (number | string | null)[];
  clusterSize?: number;
  abcSize?: number;
  sumDigits?: number;
  outside?: (number | string | null)[];
  edgeClues?: (keyof typeof dotSymbol | null)[];
  vertices?: (ExampleVertex | null)[];
  borders?: number[];
}

// First generated problem per preset from the engine pack, except Firewalk
// example 15, which shows a double bend (see docs/rule-kit.md).
// Only clue positions and borders are included. No saved IDs or answers.
const samples = new Map<string, Sample>([
  ['roma', { h: 5, w: 5,
    cells: ['right', null, 'right', null, 'down', 'down', 'down', 'right', null, null, null, null, 'right', 'goal', 'left', null, 'up', 'right', null, 'left', null, 'right', null, 'up', null],
    borders: [1, 1, 0, 1, 1, 1, 0, 1, 1, 1, 0, 0, 0, 1, 1, 1, 0, 1, 0, 0, 1, 0, 1, 1, 0, 0, 1, 1, 1, 1, 1, 1, 1, 0, 1, 1, 1, 1, 1, 1],
  }],
  ['shugaku', { h: 5, w: 5,
    cells: [
      null, null, 0, 0, '?',
      null, null, 2, 0, 0,
      null, null, null, 1, 0,
      null, null, null, 0, 0,
      null, 1, null, 1, 0,
    ],
  }],
  ['nurimaze', { h: 5, w: 5,
    cells: ['goal', null, null, null, 'start', null, null, null, null, 'triangle', null, null, null, null, null, null, 'circle', null, null, null, 'triangle', null, 'triangle', null, 'triangle'],
    borders: [1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 0, 0, 0, 1, 0, 1, 0, 0, 0, 1, 0, 1, 1, 0, 0, 1, 1, 0, 0, 0],
  }],
  ['curvedata', { h: 5, w: 5,
    figures: [
      { h: 2, w: 3, edges: [0,1,4] },
      { h: 3, w: 3, edges: [4,5,8,11] },
      { h: 2, w: 3, edges: [0,1,2,4,5] },
      { h: 1, w: 4, edges: [0,1,2] },
      { h: 4, w: 2, edges: [1,2,4,7,8] },
    ],
    cells: [5, null, null, 4, null, null, null, null, null, null, null, null, 3, null, null, null, null, null, null, null, 'unused', 1, null, 2, null],
    borders: [1, 0, 0, 0, 0, 1, 0, 0, 0, 1, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 1, 1, 1, 0, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0, 1, 1, 0],
  }],
  ['balloon', { h: 5, w: 5,
    cells: [
      null, 4, 'gray', 'gray', 6,
      'gray', 'gray', 'gray', 'gray', null,
      'gray', 'gray', 'gray', 'gray', null,
      'gray', 2, 4, 'gray', 'gray',
      'gray', null, null, 'gray', 'gray',
    ],
  }],

  ['pencils', { h: 5, w: 5,
    cells: [
      'length:2', 'length:2', 'right', null, null,
      null, null, 'left', 'length:2', 'length:2',
      'length:2', 'length:2', 'right', null, null,
      null, null, 'length:2', 'right', null,
      null, 'left', 'length:2', 'length:2', null,
    ],
  }],

  ['slalom', { h: 4, w: 4,
    cells: [
      'start', 'vertical/1', 'vertical/2', null,
      'horizontal/6', 'wall', 'horizontal', 'horizontal/3',
      'horizontal/5', 'wall', 'wall', null,
      null, 'vertical/4', null, null,
    ],
  }],


  ['bdwalk', { h: 4, w: 4,
    cells: [
      3, 3, 3, 'start/3',
      'lift', 5, 'lift', 2,
      4, 5, 2, 2,
      4, 'lift-up', 2, 'finish/2',
    ],
  }],
  ['herugolf', { h: 5, w: 5,
    cells: [
      null, null, 'hole', 4, null,
      null, 'hole', 'water', 'water', 2,
      null, 2, null, null, 'water',
      2, null, 'water', null, null,
      'hole', null, 4, 'hole', 'hole',
    ],
  }],
  ['castle', { h: 5, w: 5,
    cells: [
      null, 'outer-wall/right:2', null, null, null,
      'outer-wall', 'wall/up:0', null, null, null,
      'wall', 'outer-wall/up:0', null, 'inside', null,
      'outer-wall', null, null, null, null,
      null, 'outer-wall', 'outer-wall', 'outer-wall/up:0', null,
    ],
  }],
  ['loopsp', { h: 5, w: 5,
    cells: [
      'pipe-rd', null, null, 'pipe-lr', null,
      1, 'pipe-ur', null, null, 'pipe-lu',
      null, 1, 'pipe-ud', null, null,
      1, null, null, 'pipe-lu', null,
      null, 'pipe-lr', null, null, 'pipe-lu',
    ],
  }],
  ['yajisoko', { h: 6, w: 6,
    cells: [
      'right:1', 'left:0', 'right:4', 'left:1', 'left:1', 'box',
      null, 'left:0', 'left:0', null, 'box', 'up:2',
      'box', 'left:2', 'box', 'up:0', 'up:0', null,
      'up:0', 'up:1', 'box', 'right:1', 'down:0', 'down:3',
      'up:0', 'up:1', 'down:2', 'left:1', 'down:0', 'left:1',
      'down:0', 'right:0', 'box', 'left:1', 'down:0', 'down:0',
    ],
  }],


  ['firefly', { h: 5, w: 5,
    cells: [
      null, null, null, null, null,
      null, null, null, null, null,
      'right:0', null, null, 'down:0', null,
      null, null, null, null, null,
      'up:0', null, null, 'left:0', null,
    ],
  }],
  ['hebiichigo', { h: 5, w: 5,
    cells: [
      'wall', null, null, 'wall', 'wall',
      'wall', null, 'wall', 'wall', 'down:4',
      null, null, null, 'wall', null,
      'up:5', 'wall', 'right:5', null, null,
      'wall', 'wall', null, null, null,
    ],
  }],
  ['armyants', { h: 5, w: 5,
    cells: [1, null, null, null, 3, null, null, 1, 2, null, null, null, null, null, 4, 2, 2, null, 1, 3, null, null, null, null, null],
    borders: [0, 0, 1, 1, 1, 0, 1, 0, 1, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 1, 1, 1, 0, 1, 0, 1, 1, 1, 0, 1, 0, 1, 1, 1, 0, 1, 1, 1, 0],
  }],
  ['timebomb', { h: 5, w: 5,
    cells: [
      null, null, 'rock', null, null,
      'rock', null, 'rock', 'rock', 2,
      3, null, null, 'rock', 'rock',
      'rock', 'rock', null, 'rock', null,
      null, null, 2, 'rock', 1,
    ],
  }],
  ['coffeemilk', { h: 5, w: 5,
    cells: [
      null, 'white', 'white', null, 'gray',
      'white', null, 'white', null, null,
      'gray', 'gray', 'gray', 'black', null,
      'black', null, null, null, 'black',
      null, 'black', null, null, null,
    ],
  }],
  ['mintonette', { h: 5, w: 5,
    cells: [
      0, 0, null, 'question', 1,
      null, 'question', 1, null, null,
      0, 0, 1, null, null,
      null, 2, 1, null, null,
      null, null, 2, 1, 1,
    ],
  }],
  ['keywest', { h: 5, w: 5,
    cells: [
      1, null, null, 2, null,
      null, 1, null, null, 0,
      1, 2, 3, null, null,
      2, null, 4, 3, null,
      null, 2, null, null, 1,
    ],
  }],
  ['litherslink', { h: 5, w: 5,
    cells: [
      2, 2, 2, 2, 2,
      null, 0, 0, 0, null,
      2, 2, 2, null, 2,
      0, 0, null, 1, 0,
      2, null, 1, 2, 1,
    ],
  }],
  ['nuriloop', { h: 5, w: 5,
    cells: [
      null, null, null, null, null,
      2, null, null, null, null,
      null, null, null, null, null,
      null, null, 6, null, null,
      1, null, null, null, null,
    ],
  }],
  ['kouchoku', { h: 4, w: 4, cells: Array(16).fill(null),
    vertices: [
      'A', null, null, null, 'B',
      null, null, 'dot', null, null,
      null, null, null, null, null,
      null, null, 'dot', null, null,
      'B', null, null, null, 'A',
    ] }],
  ['gokigen', { h: 5, w: 5,
    cells: Array(25).fill(null),
    vertices: [
      0, 2, 0, 2, 0, 1,
      2, 1, 2, 1, 3, 1,
      1, 1, 3, null, 1, 1,
      0, 3, 2, 1, 3, 1,
      2, 1, 3, 1, 2, 1,
      0, 2, 0, 2, 1, 0,
    ],
  }],
  ['shakashaka', { h: 5, w: 5,
    cells: [
      null, null, null, null, 1,
      null, null, null, null, '?',
      1, 2, '?', null, null,
      1, null, null, null, null,
      1, null, null, 2, '?',
    ],
  }],
  ['slashpack', { h: 5, w: 5,
    cells: [
      6, 1, 8, 7, 4,
      3, 5, null, null, 2,
      null, null, null, 2, null,
      8, 1, 5, 3, 7,
      null, 4, 6, null, null,
    ],
  }],
  ['firewalk', { h: 4, w: 6,
    cells: [
      'fire', 1, 'fire', null, 'fire', 'fire',
      'fire', 1, 'fire', 'fire', 1, null,
      2, 2, 'fire', 'fire', 'fire', null,
      'fire', 7, 7, 7, 7, null,
    ] }],
  ['forestwalk', { h: 4, w: 4,
    cells: [
      2, 'forest', 'forest', 4,
      2, 'forest', 'forest', 4,
      'forest', 'forest', null, 4,
      null, 'forest', 'forest', 4,
    ] }],
  ['morningwalk', { h: 4, w: 4,
    cells: [
      5, 5, 2, 2,
      'tint', null, 'tint', 'tint',
      2, 5, null, null,
      2, 'tint', 3, 3,
    ] }],
  ['waterwalk', { h: 4, w: 4,
    cells: [
      null, 'water', 4, 'water',
      4, 'water', 4, 3,
      4, null, 4, 3,
      4, 'water', 'water', 3,
    ] }],
  ['barns', { h: 4, w: 4,
    cells: [
      null, 'ice', null, null,
      'ice', null, 'ice', null,
      'ice', null, 'ice', null,
      null, null, 'ice', null,
    ],
    borders: [0, 0, 0, 1, 0, 0, 1, 0, 0, 0, 0, 0,
      0, 1, 1, 0, 0, 0, 1, 1, 0, 1, 1, 0] }],
  ['energywalk', { h: 4, w: 4,
    cells: [
      2, 'energy', 'energy', 2,
      null, null, 1, 2,
      'energy', 'energy', 'energy', 'energy',
      1, 'energy', 'energy', 1,
    ] }],
  ['reflect', { h: 5, w: 5,
    cells: [
      'bend-rd/3', 'bend-dl/6', null, null, null,
      'bend-ur/5', 'junction', null, 'bend-dl/7', null,
      null, null, null, null, null,
      null, null, null, null, null,
      null, 'bend-ur/7', null, 'bend-lu/6', null,
    ],
  }],
  ['geradeweg', { h: 5, w: 5,
    cells: [
      null, null, null, null, null,
      null, 2, 4, null, null,
      null, null, 4, null, null,
      2, null, 4, null, null,
      2, 2, null, null, null,
    ] }],
  ['icewalk', { h: 4, w: 4,
    cells: [
      2, 'ice', 'ice', 2,
      2, 2, 'ice', null,
      'ice', 2, 'ice', 2,
      null, 2, 'ice', 2,
    ] }],
  ['koburin', { h: 5, w: 5,
    cells: [
      1, null, null, null, null,
      1, null, null, null, null,
      null, null, null, null, null,
      null, null, 2, null, null,
      null, null, null, null, null,
    ] }],
  ['ringring', { h: 5, w: 5,
    cells: [
      null, null, null, 'unused', 'unused',
      null, null, null, null, null,
      null, null, null, 'unused', null,
      null, null, null, 'unused', null,
      'unused', null, null, null, null,
    ] }],
  ['railpool', { h: 4, w: 4,
    cells: ['seq:3', null, null, 'seq:1,3', null, 'unused', null, null, 'seq:3', 'unused', 'seq:1', null, null, null, null, null],
    borders: [0, 0, 1, 1, 1, 0, 1, 1, 0, 0, 1, 0, 0, 1, 1, 0, 1, 0, 1, 1, 0, 1, 1, 1],
  }],

  ['nanameguri', { h: 5, w: 5,
    cells: [null, null, null, null, null, null, null, null, 'slash', 'slash', null, 'slash', null, 'slash', null, null, 'backslash', 'backslash', null, null, null, null, 'slash', null, null],
    borders: [1, 1, 1, 1, 1, 0, 0, 1, 0, 1, 1, 0, 0, 1, 0, 0, 1, 1, 0, 0, 1, 1, 1, 1, 1, 1, 1, 0, 1, 0, 1, 1, 0, 0, 0, 1, 1, 1, 0, 0],
  }],
  ['country', { h: 4, w: 4,
    cells: [
      4, null, null, null,
      5, null, null, 5,
      null, null, null, null,
      null, null, null, null,
    ],
    borders: [0, 0, 0, 0, 0, 1, 1, 0, 1, 1, 0, 0,
      1, 1, 1, 1, 1, 0, 0, 0, 0, 1, 1, 0] }],
  ['detour', { h: 4, w: 4,
    cells: [
      2, 0, null, 1,
      null, null, null, 0,
      2, null, null, null,
      null, 0, null, 1,
    ],
    borders: [1, 0, 1, 1, 1, 1, 1, 1, 1, 1, 0, 1,
      0, 0, 1, 1, 1, 0, 0, 0, 0, 1, 1, 1] }],
  ['doubleback', { h: 4, w: 4,
    cells: [
      null, null, null, null,
      null, null, null, null,
      null, null, null, null,
      null, null, 'unused', 'unused',
    ],
    borders: [0, 1, 0, 0, 1, 0, 1, 0, 0, 0, 1, 0,
      0, 0, 0, 0, 0, 1, 1, 1, 1, 0, 1, 1] }],
  ['moonsun', { h: 4, w: 4,
    cells: [
      'moon', 'moon', 'moon', 'moon',
      'sun', 'moon', 'moon', 'sun',
      null, 'sun', null, 'sun',
      'moon', 'moon', 'sun', null,
    ],
    borders: [0, 0, 0, 1, 0, 1, 0, 1, 0, 0, 1, 0,
      1, 1, 1, 1, 0, 1, 1, 0, 0, 0, 0, 0] }],
  ['nagenawa', { h: 5, w: 5,
    cells: [
      0, null, 0, 0, null,
      null, null, null, null, null,
      5, null, null, null, null,
      2, 2, null, 0, 3,
      null, null, null, null, null,
    ],
    borders: [0, 1, 1, 0, 1, 0, 0, 0, 0, 0, 0, 0, 1, 0, 1, 1, 1, 0, 1, 0,
      0, 1, 1, 0, 0, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 0, 0, 0, 1, 0] }],
  ['nothing', { h: 4, w: 4,
    cells: [
      null, null, null, null,
      null, null, null, null,
      null, null, null, null,
      null, null, null, null,
    ],
    borders: [0, 1, 0, 0, 1, 1, 1, 0, 1, 0, 0, 1,
      1, 1, 0, 1, 0, 1, 0, 0, 1, 1, 1, 0] }],
  ['yajilin-regions', { h: 5, w: 5,
    cells: [
      1, 0, null, 0, 1,
      0, 0, 1, null, 0,
      0, 1, 0, 0, null,
      0, 0, 0, null, 0,
      0, 0, 1, null, 0,
    ],
    borders: [1, 0, 1, 1, 1, 1, 0, 1, 1, 1, 1, 0, 1, 1, 0, 1, 1, 1, 0, 1,
      1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1] }],
  ['araf', { h: 5, w: 5,
    cells: [
      2, 2, null, 4, 3,
      null, 4, 3, 1, 1,
      1, 3, 3, 1, 3,
      5, 3, null, 2, null,
      null, null, null, 5, 4,
    ] }],
  ['fillmat', { h: 5, w: 5,
    cells: [
      null, 2, null, 2, null,
      3, null, null, null, 4,
      null, 4, 3, 1, null,
      null, null, null, 2, null,
      1, null, null, 3, null,
    ] }],
  ['tetrominous', { h: 5, w: 5,
    cells: [
      'unused', 'S', 'S', 'unused', 'unused',
      'I', 'unused', 'S', 'S', null,
      'I', 'unused', null, 'L', 'L',
      null, 'T', 'T', null, 'unused',
      'I', 'unused', 'T', 'unused', 'unused',
    ] }],
  ['pentominous', { h: 5, w: 5,
    cells: [
      'unused', 'F', 'unused', null, 'unused',
      'F', null, 'F', 'N', null,
      'F', 'U', null, 'U', 'N',
      null, 'U', 'unused', null, 'N',
      'L', null, 'L', 'L', 'unused',
    ] }],
  ['lohkous', { h: 5, w: 5,
    cells: [
      'seq:1', 'seq:1', null, 'seq:1,2', 'seq:1',
      null, 'seq:1,2', 'seq:1', 'seq:1,3', 'seq:1',
      null, null, null, null, null,
      null, 'seq:2', null, null, null,
      'seq:1,3', 'seq:1', 'seq:1', 'seq:1', 'seq:1,3',
    ] }],
  ['fivecells', { h: 5, w: 5,
    cells: [
      null, 3, null, 2, null,
      2, null, 2, 3, 3,
      2, 2, 2, null, 3,
      1, 2, 2, 2, 1,
      3, 3, 2, 2, 2,
    ] }],
  ['fourcells', { h: 5, w: 5,
    cells: [
      3, 3, 2, 2, 3,
      2, null, 3, 2, 2,
      null, 2, 2, 2, null,
      2, 2, null, 'unused', null,
      null, 3, 3, 2, 2,
    ] }],
  ['heteromino', { h: 5, w: 5,
    cells: [
      null, null, null, null, null,
      null, null, 'unused', null, null,
      'unused', null, 'unused', null, null,
      null, null, 'unused', null, 'unused',
      null, null, 'unused', null, 'unused',
    ] }],
  ['squarejam', { h: 6, w: 6,
    cells: [
      null, null, 4, null, null, null,
      null, null, null, null, null, null,
      null, null, null, null, null, null,
      1, null, null, null, null, null,
      null, null, null, null, null, null,
      null, null, null, null, null, null,
    ] }],
  ['dbchoco', { h: 3, w: 6,
    cells: [
      'gray:3', 3, 'gray:3', 3, 1, 'gray:1',
      'gray:3', null, 'gray:3', 3, 'gray:2', 2,
      'gray', 3, 'gray:3', 3, 'gray:2', 2,
    ],
  }],
  ['sendai', { h: 5, w: 5,
    cells: [null, null, null, null, 1, null, 2, null, 1, null, 1, null, null, null, null, 1, null, null, 4, null, 2, null, 2, null, 1],
    borders: [0, 0, 1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 1, 0, 1, 0, 0, 0, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 0, 0, 1, 1, 1, 1, 1],
  }],
  ['lapaz', { h: 5, w: 5,
    cells: [
      1, null, 1, 1, null,
      null, 1, 1, 1, 1,
      0, 0, 0, 0, 1,
      1, null, 0, 0, 1,
      1, 0, 0, 0, 0,
    ],
  }],
  ['narrowfence', { h: 6, w: 6,
    cells: [
      'unused', 'unused', 'unused', 'triangle', 'unused', 'unused',
      'unused', 'unused', null, null, 'unused', 'unused',
      'unused', 'unused', null, 'unused', null, 'unused',
      'diamond', null, null, null, 'square', 'unused',
      'unused', null, null, 'unused', 'unused', 'unused',
      'unused', 'unused', 'circle', 'unused', 'unused', 'unused',
    ],
  }],
  ['nikoji', { h: 5, w: 5,
    cells: [
      'B', null, null, null, 'A',
      null, null, 'D', null, null,
      null, 'C', 'A', 'D', 'B',
      null, 'B', 'B', 'B', null,
      'C', null, null, null, 'A',
    ] }],
  ['sashigane', { h: 5, w: 5,
    cells: [
      'down', 'down', 'right', null, 4,
      null, 4, null, 'left', 'up',
      7, null, null, null, 'left',
      5, null, null, 'left', 'down',
      'up', 'right', null, null, 'circle',
    ] }],
  ['compass', { h: 5, w: 5,
    cells: [
      'seq:0,2,0,0', null, null, 'seq:0,0,0,0', 'seq:0,0,0,0',
      'seq:0,0,0,0', 'seq:0,0,0,0', null, 'seq:0,0,0,1', 'seq:0,0,0,0',
      null, 'seq:0,1,0,1', null, 'seq:0,0,0,0', 'seq:0,0,0,0',
      null, null, 'seq:0,0,0,2', 'seq:0,2,2,0', null,
      null, null, 'seq:0,0,0,2', null, null,
    ] }],
  ['nothree', { h: 5, w: 5,
    cells: [null, null, 'circle', null, null, null, null, null, null, null, null, null, 'circle', null, 'circle', 'circle', null, null, 'circle', null, null, null, null, null, null],
    edgeClues: [null, null, 'circle', null, null, null, null, null, null, 'circle', 'circle', null, null, null, null, null, null, null, null, null, null, null, 'circle', null, null, 'circle', null, null, null, null, null, null, 'circle', 'circle', null, null, null, null, 'circle', null],
    vertices: [null, null, null, null, null, null, null, 'circle', 'circle', 'circle', 'circle', null, null, 'circle', null, 'circle', 'circle', null, null, 'circle', null, null, null, null, null, null, null, 'circle', 'circle', null, null, null, null, null, null, null],
  }],
  ['battleship', { h: 5, w: 5,
    shapeBank: ['##/##', '...#/####', '#/#'],
    outside: [0,3,3,1,4, null,null,null,null,null, null,null,null,null,null, 1,3,2,1,4],
    cells: [
      null, 'water', 'water', null, null,
      'water', null, 'pipe-dl', null, null,
      'water', 'pipe-ur', null, 'water', 'water',
      null, null, 'water', null, 'pipe-d',
      null, null, 'center-hull', 'center-hull', null,
    ],
  }],

  ['statuepark', { h: 5, w: 5,
    shapeBank: ['###/.#.', '#./##/.#', '##/##', '#'],
    cells: [
      null, 'black', 'black', null, null,
      'white', null, 'white', null, null,
      'white', 'white', null, 'black', 'white',
      null, null, 'white', null, 'black',
      null, null, 'white', 'white', null,
    ],
  }],

  ['evolmino', { h: 5, w: 5,
    growthArrows: [[12, 13, 14], [23, 22, 21], [8, 3, 2]],
    cells: [
      'unused', null, null, null, 'unused',
      'unused', 'unused', 'unused', null, 'unused',
      'unused', 'unused', null, null, null,
      'unused', 'black', 'unused', 'unused', null,
      'unused', null, null, null, 'unused',
    ],
  }],

  ['kurarin', { h: 4, w: 4,
    cells: [
      'white', null, null, 'white',
      null, null, null, null,
      null, null, null, null,
      'white', null, null, 'white',
    ],
    edgeClues: [null, null, null, null, 'black', null, null, 'black', null, null, null, null, null, null, null, null, null, null, null, null, null, null, null, null],
    vertices: [null, null, null, null, null, null, null, 'gray', null, null, null, null, null, null, null, null, 'white', null, null, null, null, null, null, null, null],
  }],
  ['sansaroad', { h: 5, w: 5,
    cells: [
      null, null, 'triangle', null, null,
      null, null, null, null, null,
      null, null, null, null, null,
      null, null, 'triangle', null, null,
      null, null, null, null, null,
    ],
    edgeClues: [null, null, null, null, null, null, null, null, null, null, null, null, null, null, null, 'white', null, 'white', null, null, null, null, null, null, null, null, null, null, 'black', null, null, 'black', null, 'gray', null, null, null, null, null, null],
    vertices: [null, null, null, null, null, null, null, null, null, 'white', null, null, null, null, null, null, null, null, null, null, 'gray', 'white', null, null, null, null, null, null, null, null, null, null, null, null, null, null],
  }],
  ['tetrochaink', { h: 5, w: 5,
    cells: [null, null, null, 'white', 'black', 'black', null, null, null, 'black', 'white', null, null, null, 'black', 'white', null, null, 'black', 'white', null, 'white', null, 'black', null],
    edgeClues: ['gray', null, null, 'gray', null, null, null, 'black', null, null, null, 'gray', null, null, null, null, null, 'gray', null, null, null, null, 'gray', null, null, null, null, null, 'gray', null, null, null, 'gray', null, null, null, null, null, null, null],
    vertices: [null, null, null, null, null, null, null, null, 'black', null, 'black', null, null, 'gray', null, null, null, null, null, 'white', 'white', null, null, null, null, 'white', 'gray', null, null, null, null, null, null, null, null, null],
  }],
  ['tetrochain', { h: 5, w: 5,
    cells: [null, 'right:1', null, 'right:0', null, null, null, null, null, null, null, 'down:1', null, 'right:0', null, null, null, null, 'right:0', null, 'up:2', null, null, 'left:0', null],
  }],
  ['guidearrow', { h: 5, w: 5,
    cells: ['down', null, null, null, null, null, null, 'left', null, 'up', null, 'star', null, null, 'up', null, null, 'down', null, null, 'right', null, 'right', 'right', null],
  }],
  ['yajikazu', { h: 5, w: 5,
    cells: ['right:1', 'left:1', 'down:2', 'left:1', 'left:1', 'right:1', 'up:1', 'left:0', 'right:0', 'left:1', 'right:4', 'left:1', 'left:2', 'up:1', 'up:1', 'up:1', 'down:0', 'left:0', 'right:0', 'left:0', 'right:4', 'right:2', 'right:0', 'up:1', 'up:2'],
  }],
  ['starbattle', { h: 5, w: 5,
    cells: [null, null, null, null, null, null, null, null, null, null, null, null, null, null, null, null, null, null, null, null, null, null, null, null, null],
    borders: [1, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0, 1, 1, 1, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 1, 1, 1, 0, 0, 1, 1, 1, 1],
    clusterSize: 1,
  }],
  ['isowatari', { h: 5, w: 5,
    cells: [null, 'black', null, null, null, null, null, null, null, null, null, null, null, null, 'white', null, null, null, null, null, 'black', 'black', 'black', null, null],
    clusterSize: 3,
  }],
  ['aquarium', { h: 5, w: 5,
    cells: [null, null, null, null, null, null, null, null, null, null, null, null, null, null, null, null, null, null, null, null, null, null, null, null, null],
    borders: [1, 1, 0, 0, 1, 1, 0, 0, 1, 1, 1, 0, 1, 1, 1, 1, 1, 1, 1, 1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
    outside: [1, 5, 3, null, 2, null, null, null, null, null, null, null, null, null, null, 1, 1, null, 3, 4],
  }],
  ['snake', { h: 5, w: 5,
    cells: [null, null, null, 'white', 'white', null, null, 'white', null, null, null, null, null, null, null, 'white', 'white', 'white', null, 'white', null, null, 'white', null, null],
    outside: [4, null, null, null, 5, null, 4, null, null, null, null, null, null, null, null, null, null, null, null, null],
  }],
  ['cts', { h: 7, w: 7, cells: Array(49).fill(null),
    outside: [
      '1', '2,1,*', '1,?', '2,1,2', '5', '1,1,1', '6',
      null, null, null, null, null, null, null,
      null, null, null, null, null, null, null,
      '*,1', '1,4', '1,1,1', '7', '1,1,1', '6', '1',
    ],
  }],
  ['coral', { h: 5, w: 5,
    cells: [null, null, null, null, null, null, null, null, null, null, null, null, null, null, null, null, null, null, null, null, null, null, null, null, null],
    outside: [null, '1', '4', '1', '5', null, null, null, null, null, null, null, null, null, null, '1, 1', '1, 1', '4', '1, 1', '1'],
  }],
  ['tents', { h: 5, w: 5,
    cells: [null, null, null, null, null, null, null, 'tree', 'tree', null, null, null, 'tree', null, null, null, null, 'tree', null, null, null, null, null, null, 'tree'],
    outside: [null, null, null, null, 2, null, null, null, null, null, null, null, null, null, null, null, null, null, null, null],
  }],
  ['tasquare', { h: 5, w: 5,
    cells: [null, 4, null, null, 1, null, null, null, null, null, 4, null, null, null, null, null, null, null, null, 1, null, null, 2, null, null],
  }],
  ['chainedb', { h: 5, w: 5,
    cells: [null, null, null, null, null, null, null, null, null, null, 16, null, null, 2, null, null, null, null, null, null, null, null, null, null, 1],
  }],
  ['bramble', { h: 5, w: 5,
    cells: [2, null, null, 4, null, null, null, null, null, 3, null, null, null, null, null, 0, null, null, null, null, null, null, null, null, null],
    borders: [1, 0, 1, 1, 0, 1, 0, 1, 0, 0, 0, 1, 0, 1, 0, 0, 0, 0, 1, 0, 0, 1, 1, 0, 1, 1, 1, 0, 0, 0, 1, 1, 1, 1, 0, 0, 0, 1, 0, 0],
  }],
  ['smullyan', { h: 5, w: 5,
    cells: [null, 2, null, 2, 5, null, 0, 2, 3, 2, 1, 2, null, null, null, 1, null, 3, 2, 2, 2, null, 1, 2, 1],
  }],
  ['invlitso', { h: 5, w: 5,
    cells: [null, null, null, null, null, null, null, null, null, null, null, null, null, null, null, null, null, null, null, null, null, null, null, null, null],
    borders: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 1, 0, 1, 1, 0, 1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 1, 1, 0, 0, 1, 0, 1, 0],
  }],
  ['tilecity', { h: 5, w: 5,
    cells: [null, null, null, null, null, null, null, 1, null, null, null, null, null, null, null, null, 1, null, null, null, null, null, null, null, null],
    borders: [0, 0, 0, 0, 1, 1, 1, 1, 0, 0, 0, 0, 1, 1, 1, 1, 0, 0, 0, 0, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1],
  }],
  ['dominion', { h: 5, w: 5,
    cells: [null, null, 'A', null, null, null, 'B', null, 'B', null, null, null, null, null, null, 'B', null, null, 'B', null, null, null, null, null, 'C'],
  }],
  ['lightshadow', { h: 5, w: 5,
    cells: [1, null, 'white', 'black:5', null, null, 'black', null, null, null, null, null, 4, null, null, 4, null, null, null, null, null, null, 'black:4', null, 1],
  }],
  ['japanesesums', { h: 5, w: 5, sumDigits: 3,
    cells: [
      null, null, null, null, null,
      3, 2, null, null, null,
      null, null, 1, null, null,
      null, null, null, null, null,
      null, null, null, null, null,
    ],
    outside: ['?,3', '3,3', '3,3', '2,1', '3,3', null, null, null, null, null,
      null, null, null, null, null, '6', '5,1', '1,2', '6', '2,?'] }],
  ['doppelblock', { h: 5, w: 5,
    cells: [
      null, null, null, null, 1,
      null, 3, 1, null, 2,
      null, null, null, null, null,
      null, 2, null, null, null,
      null, null, null, 3, null,
    ],
    outside: [4, 3, 0, 0, 0, null, null, null, null, null, null, null, null, null, null, 3, 4, 0, 1, 6] }],
  ['easyasabc', { h: 5, w: 5, abcSize: 3,
    cells: [
      null, null, 'A', null, null,
      null, null, null, null, 'A',
      null, null, null, null, null,
      null, null, null, null, null,
      null, null, null, null, 'B',
    ],
    outside: ['A', 'B', null, 'C', 'A', 'C', null, 'C', null, null, 'C', null, 'B', 'A', 'B', 'B', null, 'A', null, 'C'] }],
  ['tontonbeya', { h: 5, w: 5,
    cells: ['triangle', null, null, null, 'square', null, 'square', null, null, 'circle', null, 'circle', 'triangle', null, null, null, 'triangle', 'square', 'square', null, null, 'square', null, null, 'circle'],
    borders: [1, 1, 0, 1, 1, 1, 1, 0, 1, 1, 1, 0, 1, 1, 1, 0, 1, 1, 1, 0, 0, 1, 1, 1, 1, 1, 0, 0, 0, 0, 1, 1, 1, 1, 1, 0, 0, 1, 0, 0],
  }],
  ['sukoro', { h: 5, w: 5,
    cells: [null, null, null, null, null, 2, 3, null, null, null, null, null, 4, null, null, null, null, 2, 4, 1, null, null, null, null, null],
  }],
  ['ripple', { h: 5, w: 5,
    cells: [1, null, null, 1, 3, null, null, 6, null, 2, null, null, 5, null, 1, 3, null, null, 2, 5, null, null, null, 4, null],
    borders: [0, 1, 0, 1, 0, 0, 1, 1, 1, 0, 1, 1, 0, 1, 0, 1, 0, 1, 1, 0, 0, 0, 1, 1, 0, 0, 1, 1, 0, 0, 1, 0, 1, 0, 0, 0, 0, 0, 1, 0],
  }],
  ['numcity', { h: 5, w: 5,
    cells: [1, 1, 3, 1, null, 2, 1, 2, 2, null, 2, 1, null, 1, 1, 2, 1, 2, 2, 1, 2, 1, 2, 1, 1],
    borders: [0, 1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
  }],
  ['putteria', { h: 5, w: 5,
    cells: [null, 3, null, null, 9, null, null, null, null, null, 8, null, null, null, null, null, null, null, null, null, null, null, null, null, null],
    borders: [0, 0, 1, 0, 0, 0, 1, 0, 1, 1, 1, 0, 1, 0, 1, 0, 0, 1, 0, 1, 1, 1, 1, 0, 0, 0, 1, 0, 0, 0, 0, 0, 1, 0, 0, 0, 1, 1, 1, 0],
  }],
  ['skyscrapers', { h: 5, w: 5,
    cells: [null, null, 4, null, 1, null, null, null, null, null, null, null, null, null, null, null, null, null, null, null, null, null, 2, null, null],
    outside: [2, 3, 2, 1, 4, 2, 4, 2, 2, 1, 3, 3, 2, 2, 1, 4, 1, 2, 2, 3],
  }],
  ['bosanowa', { h: 5, w: 5,
    cells: [10, null, 'circle', 10, 'circle', 'circle', null, 'circle', 10, 'circle', 'circle', null, 5, 'circle', null, null, null, null, 'circle', 'circle', 'circle', 10, 'circle', 5, 'circle'],
  }],
  ['kropki', { h: 5, w: 5,
    cells: [null, null, null, null, null, null, null, null, null, null, null, null, null, null, null, null, null, null, null, null, null, null, null, null, null],
    edgeClues: ['white', null, null, 'white', 'white', 'white', null, 'white', 'white', 'white', null, null, 'white', 'white', null, 'white', null, 'white', 'black', 'white', 'white', 'white', null, 'white', 'white', 'white', 'white', 'white', 'white', null, 'white', 'white', 'white', null, 'white', null, 'white', 'white', 'black', 'white'],
  }],
  ['kurodoko', { h: 5, w: 5,
    cells: [null, null, null, null, null, 5, 5, null, null, null, null, null, null, null, 2, null, null, 6, null, null, 2, null, null, null, null],
  }],
  ['kurotto', { h: 5, w: 5,
    cells: [null, 1, 1, null, null, null, null, null, null, null, null, 4, null, null, 0, null, 4, null, null, 0, 0, null, null, null, null],
  }],
  ['cave', { h: 5, w: 5,
    cells: [null, null, null, null, 3, 5, null, null, null, null, null, null, null, null, null, 4, null, 7, null, null, null, 6, null, 7, null],
  }],
  ['aqre', { h: 5, w: 5,
    cells: [2, null, 1, 2, null, null, 1, 1, 3, null, 0, 1, 2, null, null, 1, 1, null, 0, null, 1, 0, null, null, null],
    borders: [1, 1, 1, 0, 1, 1, 1, 0, 1, 1, 1, 0, 1, 1, 1, 0, 1, 1, 1, 0, 0, 1, 1, 1, 1, 1, 1, 1, 0, 0, 1, 1, 0, 1, 1, 1, 1, 0, 0, 0],
  }],
  ['canalview', { h: 5, w: 5,
    cells: [null, 1, 0, 0, 0, null, 2, 3, 1, 0, null, null, null, null, 4, null, 4, null, 3, null, null, null, null, null, 4],
  }],
  ['chocona', { h: 5, w: 5,
    cells: [2, 2, 0, null, null, null, null, null, 1, null, null, 1, 0, null, 1, 2, null, null, 0, 0, 1, 0, null, null, 1],
    borders: [1, 1, 0, 0, 1, 0, 1, 1, 1, 1, 0, 1, 0, 0, 1, 1, 1, 1, 1, 1, 0, 0, 1, 1, 0, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 0, 1, 1],
  }],
  ['context', { h: 5, w: 5,
    cells: [1, 0, null, null, null, 0, 1, 1, 1, 0, 1, null, 1, null, 0, 2, 2, null, 1, null, 1, 2, null, 0, 1],
  }],
  ['minesweeper', { h: 5, w: 5,
    cells: [2, 3, 4, null, 2, null, null, null, null, 3, null, 7, null, 6, null, 3, null, null, 7, null, null, 4, null, null, null],
  }],
  ['norinuri', { h: 5, w: 5,
    cells: [null, null, null, null, null, null, null, null, null, null, null, null, null, null, null, null, null, null, null, null, 20, null, null, null, 1],
  }],
  ['shimaguni', { h: 5, w: 5,
    cells: [8, null, null, null, null, null, null, null, null, 3, null, null, null, null, null, 2, null, null, null, null, null, null, null, null, null],
    borders: [0, 0, 0, 0, 0, 0, 0, 1, 0, 0, 0, 1, 0, 1, 0, 1, 0, 0, 0, 0, 0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 1, 1, 0, 0, 0, 1, 1, 0, 0, 1],
  }],
  ['disco', { h: 5, w: 5,
    cells: [null, null, null, null, null, null, null, null, null, null, null, null, null, null, null, null, null, null, null, null, null, null, null, null, null],
    borders: [0, 1, 0, 0, 1, 1, 0, 0, 0, 1, 1, 0, 1, 0, 1, 1, 0, 1, 1, 0, 1, 0, 1, 1, 1, 0, 1, 0, 1, 1, 1, 1, 1, 0, 1, 0, 1, 0, 1, 0],
  }],
  ['stostone', { h: 4, w: 4,
    cells: [2, null, 1, 1, null, 1, null, 2, null, null, null, null, 1, null, null, null],
    borders: [0, 1, 1, 1, 1, 1, 0, 0, 1, 1, 1, 0, 0, 1, 0, 1, 1, 0, 1, 0, 1, 0, 1, 0],
  }],
  ['paintarea', { h: 5, w: 5,
    cells: [null, 1, 3, null, 1, 1, 4, 2, null, null, null, 2, null, 2, 1, 1, 4, null, null, null, null, 1, null, 2, 1],
    borders: [1, 1, 1, 1, 1, 0, 1, 1, 1, 1, 1, 1, 1, 1, 0, 1, 1, 1, 1, 0, 1, 0, 1, 0, 0, 1, 0, 1, 1, 1, 1, 1, 1, 0, 1, 1, 1, 1, 0, 1],
  }],
  ['creek', { h: 5, w: 5,
    cells: [null, null, null, null, null, null, null, null, null, null, null, null, null, null, null, null, null, null, null, null, null, null, null, null, null],
    vertices: [1, null, 1, 0, 0, 0, 1, 3, 2, null, 2, 1, null, 1, 1, 2, 3, 1, 0, 1, 1, 1, 1, 0, 0, 2, 2, 1, null, 1, null, 1, 1, null, 2, 1],
  }],
  ['aquapelago', { h: 5, w: 5,
    cells: [null, null, null, null, 1, null, null, null, null, null, null, null, null, 1, null, null, 1, null, null, null, null, null, null, '?', null],
  }],
  ['archipelago', { h: 5, w: 5,
    cells: [null, null, null, null, null, 4, null, 2, 2, null, null, 4, null, null, 1, 4, null, 3, '?', null, null, null, 3, null, null],
  }],
  ['cityspace', { h: 5, w: 5,
    cells: [null, null, null, 2, null, 4, 3, null, null, 5, null, null, 4, null, null, 3, 3, null, null, 5, null, null, null, 3, 7],
  }],
  ['cocktail', { h: 5, w: 5,
    cells: [4, null, null, 0, null, 0, null, null, null, null, null, null, 4, null, null, null, null, null, null, null, null, null, null, null, null],
    borders: [0, 0, 1, 0, 1, 0, 1, 0, 1, 1, 1, 1, 0, 1, 1, 1, 1, 0, 1, 1, 1, 0, 0, 0, 0, 0, 1, 1, 1, 0, 0, 1, 0, 1, 1, 0, 1, 0, 0, 0],
  }],
  ['circlesquare', { h: 5, w: 5,
    cells: ['black', 'white', 'black', null, null, null, null, 'white', null, null, null, 'white', null, null, 'white', null, null, 'black', 'white', null, null, 'white', null, 'black', null],
  }],
  ['yinyang', { h: 6, w: 6,
    cells: [null, null, null, null, null, null, 'white', null, 'white', null, null, null, null, null, null, 'black', null, null, null, null, null, null, null, null, null, null, 'black', null, 'black', null, 'black', null, 'black', null, null, null],
  }],
  ['nuritwin', { h: 5, w: 5,
    cells: [null, null, null, null, null, null, null, null, null, null, null, null, null, null, null, null, null, null, null, null, null, null, null, null, null],
    borders: [1, 0, 1, 0, 0, 1, 1, 1, 0, 1, 0, 0, 1, 1, 1, 0, 0, 1, 0, 1, 0, 1, 0, 0, 1, 1, 1, 1, 1, 0, 0, 1, 1, 1, 1, 1, 0, 0, 1, 0],
  }],
]);

export const hasGridExample = (provider: string) => samples.has(provider);

export function gridExample(store: ReturnType<typeof createPuzzleStore>['useStore'], pid: string, provider: string) {
  const { h, w, cells, growthArrows, shapeBank, figures, vertices, outside, edgeClues, clusterSize, abcSize, sumDigits, borders: sides } = samples.get(provider)!;
  store.getState().newPuzzle({ rows: h, cols: w, gridType: 'square' });
  store.getState().setCurrentSchemaId(pid);
  store.getState().setActiveLayer('problem');
  const state = store.getState();
  const ctx = { ...state, referenceMode: state.useTopology ? 'topology' as const : 'grid' as const };
  const board = lattice(ctx);
  if (!board || board.cells.size !== h*w || cells.length !== h*w) throw Error('Unavailable example board');
  if (figures && !state.setCurveFigures(figures)) throw Error('Unavailable example diagrams');
  if (shapeBank && !state.setShapeBank(shapeBank)) throw Error('Unavailable example pieces');
  if (sumDigits !== undefined && !state.setRuleCount('sumDigits', sumDigits)) throw Error('Unavailable example digits');
  if (abcSize !== undefined && !state.setRuleCount('abcSize', abcSize)) throw Error('Unavailable example alphabet');
  if (clusterSize !== undefined && !state.setClusterSize(clusterSize)) throw Error('Unavailable example quota');
  if (sides) {
    const edges = borders(ctx, board, state.puzzle.problem);
    if (!edges) throw Error('Unavailable borders');
    const slots = lineLayout(ctx, board.rows, edges).slots('border');
    if (slots.length !== sides.length) throw Error('Incorrect example borders');
    for (const [i, on] of sides.entries()) {
      if (on && !state.addLine({ layer: 'problem', ...slots[i].placement, ...boundaryAppearance() }))
        throw Error('Unavailable example border');
    }
  }
  if (outside) {
    if (outside.length !== 2 * (h + w)) throw Error('Incorrect example perimeter');
    for (const [slot, n] of outside.entries()) {
      if (n === null) continue;
      const p = readOutsideSlot(h, w, slot);
      if (!p || !state.setOutsideClue(sideAxis(p.side), p.index, String(n), p.side)) throw Error('Unavailable side clue');
    }
  }
  if (edgeClues) {
    const slots = dotTargets(ctx, board);
    if (!slots || slots.size !== edgeClues.length) throw Error('Incorrect example edges');
    for (const [cellId, slot] of slots) {
      const dot = edgeClues[slot];
      if (dot !== null && !state.addSymbol({ layer: 'problem', cellId, pointType: 'edge', rotation: 0,
        symbolType: dotSymbol[dot], size: 'large', color: '#000000' }))
        throw Error('Unavailable example dot');
    }
  }
  if (vertices) {
    const keys = vertexRows(state.grid, state).flat();
    if (keys.length !== vertices.length) throw Error('Incorrect example intersections');
    for (const [slot, n] of vertices.entries()) {
      if (n !== null && !state.addSymbol({ layer: 'problem', cellId: keys[slot], pointType: 'vertex',
        ...exampleVertex(provider, n), rotation: 0, size: 'large', color: '#000000' }))
        throw Error('Unavailable example intersection');
    }
  }
  const keys = board.rows.flat();
  for (const path of growthArrows ?? []) for (let i = 1; i < path.length; i++) {
    if (!state.addLine(growthArrow(keys[path[i-1]],keys[path[i]]))) throw Error('Unavailable growth arrow');
  }
  for (const [slot, value] of cells.entries()) {
    if (value === null) continue;
    const common = { layer: 'problem' as const, cellId: keys[slot], size: 'large' as const, color: '#000000' };
    if (provider === 'battleship') {
      const part = shipExample(value);
      if (!part || !state.addSymbol({ ...common, symbolType: part.symbol, rotation: 0, pointType: 'cell' }))
        throw Error('Unavailable ship part');
      continue;
    }
    if (provider === 'evolmino') {
      if ((value !== 'black' && value !== 'unused') ||
          !state.addSymbol({ ...common, symbolType: growthMark[value], rotation: 0, pointType: 'cell' }))
        throw Error('Unavailable growth cell');
      continue;
    }
    if (provider === 'balloon' && value === 'gray') {
      if (!state.addSurface({ layer: 'problem', cellId: common.cellId, color: grayClueColor }))
        throw Error('Unavailable balloon cell');
      continue;
    }
    if (provider === 'pencils') {
      const clue = pencilExample(value);
      const id = clue.symbol ? state.addSymbol({ ...common, pointType: 'cell', rotation: 0, symbolType: clue.symbol })
        : state.addNumber({ ...common, position: 'center', value: clue.number });
      if (!id) throw Error('Unavailable pencil clue');
      continue;
    }
    if (provider === 'dbchoco') {
      const { gray, number } = chocolateClue(value);
      if (gray && !state.addSurface({ layer: 'problem', cellId: common.cellId, color: grayClueColor }))
        throw Error('Unavailable gray cell');
      if (number && !state.addNumber({ ...common, position: 'center', value: number }))
        throw Error('Unavailable chocolate clue');
      continue;
    }
    const color = provider === 'herugolf' ? undefined : terrainFill(value);
    if (color) {
      if (!state.addSurface({ layer: 'problem', cellId: common.cellId, color }))
        throw Error('Unavailable terrain mark');
      continue;
    }
    if ((provider === 'doubleback' || provider === 'ringring') && value === 'unused') {
      if (!state.addSurface({ layer: 'problem', cellId: common.cellId, color: common.color }))
        throw Error('Unavailable blocked cell');
      continue;
    }
    if (provider === 'nanameguri') {
      if (value !== 'slash' && value !== 'backslash' || !state.addSymbol({ ...common, size: 'large',
        pointType: 'cell', rotation: 0, symbolType: value === 'slash' ? 'diagonal-slash' : 'diagonal-backslash' }))
        throw Error('Unavailable diagonal boundary');
      continue;
    }
    if (provider === 'moonsun') {
      if (value !== 'sun' && value !== 'moon' || !state.addSymbol({ ...common, size: 'medium',
        pointType: 'cell', rotation: 0, symbolType: value === 'sun' ? 'circle' : 'circle-filled' }))
        throw Error('Unavailable room symbol');
      continue;
    }
    if (provider === 'roma') {
      if (!state.addNumber({ ...common, position: 'center', value: sampleDirection(value) }))
        throw Error('Unavailable direction clue');
      continue;
    }
    const division = divisionById.get(provider);
    if (provider === 'curvedata') {
      if (!state.addNumber({ ...common, position:'center', value:value === 'unused' ? '#' : String(value) }))
        throw Error('Unavailable reference clue');
      continue;
    }
    if (provider === 'railpool') {
      if (!state.addNumber({ ...common, position:'center', value: divisionMark(value, 'lengths') }))
        throw Error('Unavailable track lengths');
      continue;
    }
    if (division || provider === 'tontonbeya') {
      if (!state.addNumber({ ...common, position: 'center', value: divisionMark(value, division?.clue ?? 'sign') }))
        throw Error('Unavailable partition clue');
      continue;
    }
    if (provider === 'nurimaze' || provider === 'sansaroad') {
      const symbolType = mazeSymbol[value as keyof typeof mazeSymbol];
      if (!symbolType || !state.addSymbol({ ...common, pointType: 'cell', rotation: 0, symbolType }))
        throw Error('Unavailable maze mark');
      continue;
    }
    if (provider === 'coffeemilk' || provider === 'guidearrow' || provider === 'nothree' || provider === 'kurarin' || provider === 'tetrochaink') {
      const symbolType = provider === 'guidearrow'
        ? guideSymbol[value as keyof typeof guideSymbol] : dotSymbol[value as keyof typeof dotSymbol];
      if (!symbolType || !state.addSymbol({ ...common, pointType: 'cell', rotation: 0, symbolType }))
        throw Error('Unavailable example mark');
      continue;
    }
    if (provider === 'slalom' || provider === 'bdwalk' || provider === 'herugolf' || provider === 'castle' || provider === 'loopsp') {
      const clue = provider === 'castle' ? wallExample(value) : { value: value === 'circle' ? '?' : String(value) };
      if (!state.addNumber({ ...common, position: 'center', ...clue })) throw Error('Unavailable loop clue');
      continue;
    }
    if (provider === 'yajisoko' && (value === 'box' || value === 'wall')) {
      if (!state.addNumber({ ...common, position: 'center', value, direction: 0 }))
        throw Error('Unavailable box mark');
      continue;
    }
    if (provider === 'hebiichigo' && value === 'wall') {
      if (!state.addNumber({ ...common, position: 'center', value: '?', direction: 0 }))
        throw Error('Unavailable wall clue');
      continue;
    }
    if (provider === 'tetrochain' || provider === 'yajikazu' || provider === 'yajisoko' || provider === 'firefly' || provider === 'hebiichigo') {
      const [name, digits] = String(value).split(':');
      const direction = ({ up: 1, down: 2, left: 3, right: 4 } as const)[name as 'up' | 'down' | 'left' | 'right'];
      if (!direction || !state.addNumber({ ...common, position: 'center', value: digits, direction }))
        throw Error('Unavailable example arrow');
      continue;
    }
    if (value === 'tree') {
      if (!state.addSymbol({ ...common, pointType: 'cell', rotation: 0, symbolType: 'treePine', color: '#155032' }))
        throw Error('Unavailable example tree');
      continue;
    }
    if (provider === 'lightshadow') {
      const clueShade = String(value).startsWith('black') ? 'black' : 'white';
      const digit = value === 'black' || value === 'white' ? '?' : String(value).replace(/^black:/, '');
      if (!state.addNumber({ ...common, position: 'center', value: digit, clueShade }))
        throw Error('Unavailable two-color clue');
      continue;
    }
    if (provider === 'timebomb' && value === 'rock') {
      if (!state.addNumber({ ...common, position: 'center', value: '0' })) throw Error('Unavailable rock');
      continue;
    }
    const placed = value === 'circle' || value === 'cross' ?
      state.addSymbol({ ...common, pointType: 'cell', rotation: 0, symbolType: value }) :
      value === 'white' || value === 'black' ?
      state.addSymbol({ ...common, pointType: 'cell', rotation: 0,
        symbolType: value === 'white' ? 'circle' : 'circle-filled' }) :
      state.addNumber({ ...common, position: 'center', value: value === 'question' ? '?' : String(value) });
    if (!placed) throw Error('Unavailable example clue');
  }
}
