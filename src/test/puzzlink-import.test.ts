import { gridCellAt } from '../utils/gridReferences';
import { describe, it, expect } from 'vitest';
import { generatePuzzlinkUrl, parsePuzzlinkUrl } from '../utils/penpaCompat';
import { isDirectionalNumber } from '../utils/numberEntries';

describe('Puzz.link Slitherlink import', () => {
  it('should parse slither URL', () => {
    const testUrl = 'https://puzz.link/p?slither/10/10/dgj2l2i3i11c0c22c2ci1g3h2h1g0ci2c23c1c02ci1i3i2l2jgd';
    const result = parsePuzzlinkUrl(testUrl);

    expect(result).not.toBeNull();
    expect(result?.puzzleType).toBe('slither');
  });

  it('should parse slitherlink URL (alternate name)', () => {
    // Some puzz.link URLs use 'slitherlink' instead of 'slither'
    const testUrl = 'https://puzz.link/p?slitherlink/5/5/cbcbcddad';
    const result = parsePuzzlinkUrl(testUrl);

    expect(result).not.toBeNull();
    expect(result?.puzzleType).toBe('slitherlink');
  });

  it('should parse slitherlink clues into directional numbers', () => {
    const testUrl = 'https://puzz.link/p?slither/5/5/cbcbcddad';
    const result = parsePuzzlinkUrl(testUrl);

    expect(result).not.toBeNull();
    const numbers = Object.values(result?.state?.problem?.numbers || {}).filter(isDirectionalNumber);
    expect(numbers.length).toBeGreaterThan(0);

    // Check clue structure
    const firstClue = numbers[0];
    expect(firstClue).toHaveProperty('id');
    expect(firstClue).toHaveProperty('cellId');
    expect(firstClue).toHaveProperty('direction');
    expect(firstClue).toHaveProperty('value');
    expect(firstClue.direction).toBe(0); // Slitherlink has no direction
    const value = parseInt(firstClue.value, 10);
    expect(value).toBeGreaterThanOrEqual(0);
    expect(value).toBeLessThanOrEqual(3);
  });
});

describe('Puzz.link Simple Gako import', () => {
  it('should parse simplegako URL', () => {
    const testUrl = 'https://puzz.link/p?simplegako/2/2/1234';
    const result = parsePuzzlinkUrl(testUrl);

    expect(result).not.toBeNull();
    expect(result?.puzzleType).toBe('simplegako');
  });

  it('should parse simplegako numbers into problem layer', () => {
    const testUrl = 'https://puzz.link/p?simplegako/2/2/1234';
    const result = parsePuzzlinkUrl(testUrl);

    expect(result).not.toBeNull();
    const numbers = Object.values(result?.state?.problem?.numbers || {});
    expect(numbers.length).toBe(4);

    const numberMap = new Map(numbers.map((n) => [n.cellId, n.value]));
    expect(numberMap.get('cell-0-0')).toBe('1');
    expect(numberMap.get('cell-0-1')).toBe('2');
    expect(numberMap.get('cell-1-0')).toBe('3');
    expect(numberMap.get('cell-1-1')).toBe('4');
  });
});

describe('Puzz.link Nanro import', () => {
  it('should parse nanro URL', () => {
    const testUrl = 'https://puzz.link/p?nanro/2/2/001234';
    const result = parsePuzzlinkUrl(testUrl);

    expect(result).not.toBeNull();
    expect(result?.puzzleType).toBe('nanro');
  });

  it('should parse nanro borders and numbers', () => {
    const testUrl = 'https://puzz.link/p?nanro/2/2/001234';
    const result = parsePuzzlinkUrl(testUrl);

    expect(result).not.toBeNull();
    expect(result?.state?.problem?.walls).toBeDefined();
    expect(result?.state?.problem?.roomMap).toBeDefined();

    const numbers = Object.values(result?.state?.problem?.numbers || {});
    expect(numbers.length).toBe(4);
  });
});

describe('Puzz.link LITS import', () => {
  it('should parse lits URL', () => {
    const testUrl = 'https://puzz.link/p?lits/10/10/gdifrsp0ia3c6kt9268q384lesv2bud20tgo';
    const result = parsePuzzlinkUrl(testUrl);

    expect(result).not.toBeNull();
    expect(result?.puzzleType).toBe('lits');
  });

  it('should parse lits borders into walls and room map', () => {
    const testUrl = 'https://puzz.link/p?lits/10/10/gdifrsp0ia3c6kt9268q384lesv2bud20tgo';
    const result = parsePuzzlinkUrl(testUrl);

    expect(result).not.toBeNull();
    expect(result?.state?.problem?.walls).toBeDefined();
    expect(result?.state?.problem?.roomMap).toBeDefined();
  });
});

describe('Puzz.link Norinori import', () => {
  it('should parse norinori URL', () => {
    const testUrl = 'https://puzz.link/p?norinori/5/5/9a9a9a9a9a';
    const result = parsePuzzlinkUrl(testUrl);

    expect(result).not.toBeNull();
    expect(result?.puzzleType).toBe('norinori');
  });
});

describe('Puzz.link Choco Banana import', () => {
  it('should parse cbanana URL', () => {
    const testUrl = 'https://puzz.link/p?cbanana/2/2/1234';
    const result = parsePuzzlinkUrl(testUrl);

    expect(result).not.toBeNull();
    expect(result?.puzzleType).toBe('cbanana');
  });
});

describe('Puzz.link Nurimisaki import', () => {
  it('should parse nurimisaki URL', () => {
    const testUrl = 'https://puzz.link/p?nurimisaki/2/2/1234';
    const result = parsePuzzlinkUrl(testUrl);

    expect(result).not.toBeNull();
    expect(result?.puzzleType).toBe('nurimisaki');
  });
});

describe('Puzz.link Ayeheya import', () => {
  it('should parse ayeheya URL', () => {
    const testUrl = 'https://puzz.link/p?ayeheya/6/6/99aa8c0vu0ufk2k';
    const result = parsePuzzlinkUrl(testUrl);

    expect(result).not.toBeNull();
    expect(result?.puzzleType).toBe('ayeheya');
  });
});

describe('Puzz.link Akichi import', () => {
  it('should parse akichi URL', () => {
    const testUrl = 'https://puzz.link/p?akichi/6/6/lll199007rs11434g1g0';
    const result = parsePuzzlinkUrl(testUrl);

    expect(result).not.toBeNull();
    expect(result?.puzzleType).toBe('akichi');
  });
});

describe('Puzz.link Numberlink import', () => {
  it('should parse numlin URL', () => {
    const testUrl = 'https://puzz.link/p?numlin/5/5/1j2h3m1h2j3';
    const result = parsePuzzlinkUrl(testUrl);

    expect(result).not.toBeNull();
    expect(result?.puzzleType).toBe('numlin');
  });
});

describe('Puzz.link Simple Loop import', () => {
  it('should parse simpleloop URL', () => {
    const testUrl = 'https://puzz.link/p?simpleloop/5/5/sg020';
    const result = parsePuzzlinkUrl(testUrl);

    expect(result).not.toBeNull();
    expect(result?.puzzleType).toBe('simpleloop');
  });
});

it.each([
  ['sudoku', 4, 4, '12342', '2'],
  ['edit', 5, 2, '1....3', '3'],
] as const)('wraps %s positions at the supplied width', (pid, cols, rows, data, value) => {
  const loaded = parsePuzzlinkUrl(`https://puzz.link/p?${pid}/${cols}/${rows}/${data}`)!;
  expect(loaded).not.toBeNull();
  const next = gridCellAt(loaded.grid, 1, 0);
  expect(Object.values(loaded.state.problem.numbers).find(n => n.cellId === next)?.value).toBe(value);
});

describe('puzz.link Sudoku', () => {
  it.each([
    ['4/4/g1t', 0, 1, 1],
    ['4/4/g1h', 1, 3, 1], // complete legacy alphabet
    ['4/4/1j2', 1, 1, 2], // abbreviated
    ['9/9/1a2b3', 0, 5, 3],
    ['9/9/zzz5z', 6, 6, 5],
    ['9/9/k8g1g7i2i99o2g3h75q19h5g4o83i4i6g4g5k', 8, 3, 5],
    ['6/6/12.06./', 0, 4, 6],
    ['16/16/af-10', 0, 2, 16],
    ['25/25/zv-19', 1, 11, 25],
  ] as const)('restores givens, including across rows in %s', (data, r, c, value) => {
    const parsed = parsePuzzlinkUrl('https://puzz.link/p?sudoku/' + data)!;
    expect(parsed).not.toBeNull();
    for (const { grid, state } of [parsed, parsePuzzlinkUrl(generatePuzzlinkUrl(parsed.grid, parsed.state, 'sudoku'))!]) {
      const clues = Object.values(state.problem.numbers);
      expect(clues.find(n => n.cellId === gridCellAt(grid, r, c))?.value).toBe(String(value));
      expect(clues).toHaveLength(Object.keys(parsed.state.problem.numbers).length);
    }
  });

  it.each(['0/0', '256/4', '2a/2/1', '2/3.5/', 'invalid/2/2/1', '4/4/1v', '4/4/v1',
    '9/9/9zzzzg', '4/4/13/4', '4/4/125', '16/16/-11', '25/25/-1', '9/9/3?'])(
    'refuses malformed dimensions or payload %s without returning partial clues', data => {
      expect(parsePuzzlinkUrl('https://puzz.link/p?sudoku/' + data)).toBeNull();
    });

  it('rejects ambiguous and unknown given positions on export', () => {
    const { grid, state } = parsePuzzlinkUrl('https://puzz.link/p?sudoku/4/4/1')!;
    const given = Object.values(state.problem.numbers)[0];
    for (const cellId of [given.cellId, given.id, 'cell-5-077', given.cellId + ' ']) {
      state.problem.numbers.extra = { ...given, cellId, id: 'extra' };
      expect(() => generatePuzzlinkUrl(grid, state, 'sudoku')).toThrow();
    }
    delete state.problem.numbers.extra;
    for (const value of ['0', '1.0', '2a', '?', '5', '-1', ' 1']) {
      given.value = value;
      expect(() => generatePuzzlinkUrl(grid, state, 'sudoku')).toThrow();
    }
  });
});
