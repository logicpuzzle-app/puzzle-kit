import { expect, it } from 'vitest';
import { listIssue, readListInput, validList } from '../constraints/helpers/boardLists';

it('reports the position and length of the word that exceeds the new area', () => {
  const entries = ['UP', 'INTERDISCIPLINARY', 'UP'];
  expect(listIssue('words', entries, 16)).toEqual({ message: 'grid.wordLength', position: 2, actual: 17, max: 16 });
  expect(listIssue('words', entries, 25)).toBeUndefined();
  expect(validList('words', entries, 16)).toBe(false);
  expect(readListInput('words', 'UP,ABCDEFGHIJKLMNOP', 16)).toEqual(['UP', 'ABCDEFGHIJKLMNOP']);
  expect(entries).toEqual(['UP', 'INTERDISCIPLINARY', 'UP']);
});

it('counts all repeated entries and uses the same bound in validation and resizing', () => {
  for (const [key, entry] of [['words', 'UP'], ['dominoes', '1–2']] as const) {
    const entries = Array(17).fill(entry);
    expect(listIssue(key, entries, 16)).toEqual({ message: 'grid.listCount', actual: 17, max: 16 });
    expect(validList(key, entries, 16)).toBe(false);
    expect(validList(key, entries, 25)).toBe(true);
    expect(validList(key, entries.slice(1), 16)).toBe(true);
    for (const invalid of [null, [], [42], [''], [entry, undefined], Array(2)])
      expect(listIssue(key, invalid, 16)).toEqual({ message: 'grid.invalidList' });
  }
});
