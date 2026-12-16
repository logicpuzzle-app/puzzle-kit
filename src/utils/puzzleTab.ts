import type { PuzzleStore } from '../store/slices/types';
import type { PuzzleExport } from '../types';
import { PUZZLE_EXPORT_VERSION } from '../constants/version';
import { captureConstraintSettings } from './constraintPersistence';
import { captureTopologySettings } from './topologyPersistence';
import { decodeStorageJson, encodeStorageJson } from './storageJson';

const pointer = 'puzzleKitDraft';
const storageKey = (token: string) => 'puzzlekit_tab_v1_' + token;

interface Draft {
  path: string;
  editor: boolean;
  file: PuzzleExport;
  showProblemLayer: boolean;
  showAnswerLayer: boolean;
}

/** A link starts a fresh document even if a previous entry has a draft.
 * Only the random lookup key goes into history. The document stays in this
 * tab's session storage, independently of the master editor and other URLs. */
export function puzzleTab(editor: boolean) {
  const url = new URL(window.location.href);
  const link = url.searchParams.has('p') || url.searchParams.has('id');
  let marker: unknown = history.state?.[pointer];
  let token = !link && typeof marker === 'string' && /^[0-9a-f]{32}$/.test(marker) ? marker : undefined;

  function current() {
    return location.pathname === url.pathname && location.search === url.search && history.state?.[pointer] === marker;
  }

  function read() {
    if (link || marker === undefined) return null;
    if (!token) throw new Error('Invalid draft reference');
    const data = sessionStorage.getItem(storageKey(token));
    if (!data) throw new Error('Missing draft');
    const draft = decodeStorageJson<Draft>(data);
    if (draft.path !== url.pathname || draft.editor !== editor || !draft.file?.grid || !draft.file.state ||
        !draft.file.topologySettings?.topology || typeof draft.file.topologySettings.useTopology !== 'boolean' ||
        typeof draft.showProblemLayer !== 'boolean' || typeof draft.showAnswerLayer !== 'boolean') throw new Error('Invalid draft');
    return draft;
  }

  function write(state: PuzzleStore) {
    if (!current()) throw new Error('Document changed');
    if (!state.topology) throw new Error('Incomplete draft');
    const snapshot = encodeStorageJson({
      path: url.pathname, editor, showProblemLayer: state.showProblemLayer, showAnswerLayer: state.showAnswerLayer,
      file: {
        version: PUZZLE_EXPORT_VERSION, grid: state.grid, state: state.puzzle,
        topologySettings: captureTopologySettings(state), constraintSettings: captureConstraintSettings(state),
      },
    } satisfies Draft);
    if (token) {
      sessionStorage.setItem(storageKey(token), snapshot);
      return;
    }
    const id = Array.from(crypto.getRandomValues(new Uint8Array(16)), b => b.toString(16).padStart(2, '0')).join('');
    const next = new URL(location.href);
    next.searchParams.delete('p');
    next.searchParams.delete('id');
    const key = storageKey(id);
    if (sessionStorage.getItem(key) !== null) throw new Error('Draft already exists');
    sessionStorage.setItem(key, snapshot);
    try {
      // A failed write or history update leaves the original link usable.
      history.replaceState({ ...history.state, [pointer]: id }, '', next);
    } catch (error) {
      sessionStorage.removeItem(key);
      throw error;
    }
    url.search = next.search;
    token = id;
    marker = id;
  }

  return { params: url.searchParams, link, current, read, write };
}
