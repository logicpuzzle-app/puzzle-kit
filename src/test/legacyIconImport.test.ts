import { describe, expect, it, vi } from 'vitest';
import * as storage from '../modules/storage';
import { loadFromUrlOrAutoSave, loadPuzzleData } from '../components/toolbar/menu/importHandlers';
import { createPuzzleStore } from '../store/puzzleStore';
import { restorePuzzle } from '../store/restorePuzzle';
import type { PuzzleExport } from '../types';
import { resolveBoardPoint } from '../utils/lineReferences';
import hex from '../../e2e/fixtures/legacy-icon-hex.json';
import triangle from '../../e2e/fixtures/legacy-icon-triangle.json';
import trihexagonal from '../../e2e/fixtures/legacy-icon-trihexagonal.json';
import opaque from '../../e2e/fixtures/opaque-board-ids.json';

// These are unmodified files from the 1.0.0 Save icon. The old editor
// displayed and autosaved these same marks on a topology.
const documents = [hex, triangle, trihexagonal] as PuzzleExport[];

describe('v1.0.0 exports without a reference mode', () => {
  for (const data of documents) {
    it(`opens the old ${data.grid.gridType} tiling in both loaders and saves a complete graph`, () => {
      const ui = createPuzzleStore().useStore;
      const io = createPuzzleStore().useStore;
      // The mode cannot depend on the document that happened to be open.
      ui.getState().setUseTopology(false);
      expect(ui.getState().useTopology).toBe(false);
      loadPuzzleData(ui, data);
      expect(io.getState().importPuzzle(JSON.stringify(data))).toBe(true);
      for (const store of [ui, io]) {
        const state = store.getState();
        expect(state.useTopology).toBe(true);
        expect(state.grid.gridType).toBe(data.grid.gridType);
        expect(state.puzzle).toEqual(data.state);
        for (const layer of ['problem', 'answer'] as const) {
          const [surface] = Object.values(data.state[layer].surfaces);
          const cell = state.topology!.cells.get(surface.cellId);
          expect(cell?.boundaryVertices).toHaveLength(data.grid.gridType === 'hex' ? 6 : 3);
        }
      }
      const exported = JSON.parse(io.getState().exportPuzzle()) as PuzzleExport;
      expect(exported.topologySettings?.topology).toBeDefined();
      expect(exported.topologySettings?.useTopology).toBe(true);
      const next = restorePuzzle(exported);
      expect(next.puzzle).toEqual(data.state);
      expect(next.topology.cells).toEqual(ui.getState().topology!.cells);
    });
  }

  it('passes the version through autosave and storage adapter loading', async () => {
    const store = createPuzzleStore().useStore;
    const originalURL = window.location.href;
    const saved = localStorage.getItem('puzzlekit_autosave');
    const adapter = vi.spyOn(storage, 'getDefaultStorageAdapter').mockReturnValue({
      name: 'memory', isAvailable: () => true,
      load: async () => ({ data: documents[1], id: 'old' }),
      save: async () => { throw new Error('read only'); },
      generateUrl: () => '/?id=old', parseUrl: () => 'old',
    });
    try {
      localStorage.setItem('puzzlekit_autosave', JSON.stringify(documents[0]));
      window.history.replaceState({}, '', '/master');
      await loadFromUrlOrAutoSave(store);
      expect(store.getState().useTopology).toBe(true);
      expect(store.getState().grid.gridType).toBe('hex');
      window.history.replaceState({}, '', '/master?id=old');
      await loadFromUrlOrAutoSave(store);
      expect(store.getState().useTopology).toBe(true);
      expect(store.getState().grid.triangleColumnUnit).toBe('cell');
    } finally {
      adapter.mockRestore();
      if (saved === null) localStorage.removeItem('puzzlekit_autosave');
      else localStorage.setItem('puzzlekit_autosave', saved);
      window.history.replaceState({}, '', originalURL);
    }
  });

  it('respects explicit Grid and Topology declarations, including pre-snapshot settings', () => {
    const preset = { topologyPreset: 'square', topologyIntensity: 0.5 };
    const doc = documents[1];
    const explicit = restorePuzzle({ ...doc, topologySettings: { ...preset, useTopology: false } });
    expect(explicit.useTopology).toBe(false);
    expect(explicit.grid.triangleColumnUnit).toBe('pair');
    expect(restorePuzzle({ ...doc, useTopology: false }).useTopology).toBe(false);
    expect(restorePuzzle({ ...doc, useTopology: true }).useTopology).toBe(true);
    expect(restorePuzzle(doc).grid.triangleColumnUnit).toBe('cell');
  });

  it('leaves square, unversioned, and newer documents on the existing legacy path', () => {
    const { grid, state } = documents[0];
    expect(restorePuzzle({ grid, state }).useTopology).toBe(false);
    expect(restorePuzzle({ grid, state, version: '1.8.0' }).useTopology).toBe(false);
    expect(restorePuzzle({ grid: { ...grid, gridType: 'square' }, state, version: '1.0.0' }).useTopology).toBe(false);
  });

  it('keeps unknown marks unresolved without switching to Grid or matching another kind', () => {
    const doc = structuredClone(documents[0]);
    const [mark] = Object.values(doc.state.problem.surfaces);
    mark.cellId = 'cell-999-999';
    const restored = restorePuzzle(doc);
    expect(restored.useTopology).toBe(true);
    expect(resolveBoardPoint(mark.cellId, 'cell', restored)).toBeNull();
    expect(restored.puzzle.problem.surfaces[mark.id].cellId).toBe(mark.cellId);
    const vertex = [...restored.topology.vertices.values()].find(v => !restored.topology.cells.has(v.id))!;
    expect(resolveBoardPoint(vertex.id, 'cell', restored)).toBeNull();
    expect(resolveBoardPoint(vertex.id, 'vertex', restored)?.position).toEqual(vertex.position);
  });

  it('keeps explicit snapshots authoritative even when the version is old', () => {
    const doc = structuredClone(opaque) as PuzzleExport;
    doc.version = '1.0.0';
    const before = restorePuzzle(doc);
    expect(before.puzzle.problem.surfaces).toEqual(doc.state.problem.surfaces);
    expect(before.topology.cells.has('cell-with-no-coordinates')).toBe(true);
    doc.topologySettings!.topology!.cells.push(doc.topologySettings!.topology!.cells[0]);
    expect(() => restorePuzzle(doc)).toThrow();
  });
});
