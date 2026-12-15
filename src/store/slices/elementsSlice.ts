import { readRuns } from '../../constraints/helpers/runClues';
import { givenShading, locksGivens, outsideKind, validAnswerNumber } from '../../constraints/inputProfile';
import { isBlackSurface } from '../../constraints/helpers/lattice';
import { findLineByReferences, resolveLinePoints, resolveBoardPoint } from '../../utils/lineReferences';
import { applyActionToState } from './historySlice';
import { findKakuroClue, isKakuroSum } from '../../utils/kakuro';
import { kakuroCellCorners } from '../../utils/kakuroGeometry';
import type { PuzzleAction } from '../actions';
/**
 * Elements Slice - Puzzle element CRUD operations
 */

import {
  generateId,
  generateSurfaceId,
  generateLineId as generateLineIdCompact,
  generateNumberId,
  generateSymbolId,
  generateCageId,
  generateSpecialId,
  generateBoxLineId,
  resetIdCounters,
} from '../../utils/idGenerator';
import type {
  SurfaceElement,
  VertexSurfaceElement,
  LineElement,
  NumberElement,
  SymbolElement,
  CageElement,
  SpecialElement,
  BoxLineElement,
  LineGroup,
} from '../../types';
import { withLitsRoomHistory } from '../litsRoomSync';
import { getVertexSurfaceRegion } from '../../utils/vertexSurfaces';
import { isSymbolSize } from '../../utils/symbolSize';
import { toDataLayer, type DataLayerType } from '../../types';
import type { ElementsSlice, SliceCreator } from './types';
import {
  normalizeChain,
  splitChain,
} from '../../utils/lineMerge';
import {
  createAddSurfaceAction,
  createAddVertexSurfaceAction,
  createRemoveVertexSurfaceAction,
  createRemoveSurfaceAction,
  createAddLineAction,
  createRemoveLineAction,
  createUpdateLineAction,
  createAddNumberAction,
  createBatchAction,
  createRemoveNumberAction,
  createUpdateNumberAction,
  createAddSymbolAction,
  createRemoveSymbolAction,
  createAddCageAction,
  createRemoveCageAction,
  createAddSpecialAction,
  createRemoveSpecialAction,
  createAddBoxLineAction,
  createRemoveBoxLineAction,
} from '../actions';
import {
  normalizeSegmentEndpoints,
  generateLineId,
} from '../../utils/lineNormalization';
import { mergeLineOverlaps } from '../../utils/lineOverlap';
import { canEditDataLayer, getEditableDataLayer } from '../../utils/editPolicy';
import {
  getDirectionalClueDisplayValue,
  isDirectionalNumber,
} from '../../utils/numberEntries';

// Import from refactored modules
import { createEmptyElements, createEmptyState } from './elements/state';
import {
  buildLinesWithPosition,
  groupAndNormalizeByConnectivity,
  groupAndNormalizeByCollinearity,
  normalizeLineGroupWithExisting,
  createLineGroupRecords,
  applyArrowDirections,
  type GeometryContext,
} from './elements/helpers';

export const createElementsSlice: SliceCreator<ElementsSlice> = (set, get) => {
  const canEditLayer = (layer: DataLayerType) => canEditDataLayer(layer, get().isPlayerMode);
  const fixedCell = (id: string) => {
    const { currentSchemaId, puzzle } = get();
    return !!givenShading(currentSchemaId) &&
      Object.values(puzzle.problem.surfaces).some(s => s.cellId === id && isBlackSurface(s));
  };
  const fixedNumber = (id: string) => {
    const { currentSchemaId, puzzle } = get();
    return fixedCell(id) || (locksGivens(currentSchemaId) &&
      Object.values(puzzle.problem.numbers).some(n => n.cellId === id && n.position === 'center'));
  };

  return {
    puzzle: createEmptyState(),

  addVertexSurface: (element) => {
    if (!canEditLayer(element.layer)) return '';
    const state = get();
    const topology = state.topology;
    if (!topology || !getVertexSurfaceRegion(topology, element.vertexId)) return '';
    const fullElement: VertexSurfaceElement = { ...element, id: generateSurfaceId() };
    set(state => ({ puzzle: { ...state.puzzle, [element.layer]: {
      ...state.puzzle[element.layer],
      vertexSurfaces: { ...state.puzzle[element.layer].vertexSurfaces, [fullElement.id]: fullElement },
    } } }));
    get().historyManager.addAction(createAddVertexSurfaceAction(fullElement));
    return fullElement.id;
  },

  removeVertexSurface: (id) => {
    const state = get();
    const layer = getEditableDataLayer(state.activeLayer, state.isPlayerMode);
    if (!layer) return;
    const element = state.puzzle[layer].vertexSurfaces?.[id];
    if (!element) return;
    set(state => {
      const vertexSurfaces = { ...state.puzzle[layer].vertexSurfaces };
      delete vertexSurfaces[id];
      return { puzzle: { ...state.puzzle, [layer]: { ...state.puzzle[layer], vertexSurfaces } } };
    });
    get().historyManager.addAction(createRemoveVertexSurfaceAction(id, element));
  },

  // Surface operations
  addSurface: (element) => {
    if (element.layer === 'answer' && fixedCell(element.cellId)) return '';
    const id = generateSurfaceId();
    const fullElement: SurfaceElement = { ...element, id };
    if (!canEditLayer(fullElement.layer)) {
      return '';
    }

    set((state) => {
      const layer = fullElement.layer;
      return {
        puzzle: {
          ...state.puzzle,
          [layer]: {
            ...state.puzzle[layer],
            surfaces: {
              ...state.puzzle[layer].surfaces,
              [id]: fullElement,
            },
          },
        },
      };
    });

    get().historyManager.addAction(createAddSurfaceAction(fullElement));
    return id;
  },

  removeSurface: (id) => {
    const state = get();
    const layer = getEditableDataLayer(state.activeLayer, state.isPlayerMode);
    if (!layer) {
      return;
    }
    const element = state.puzzle[layer].surfaces[id];
    if (element) {
      set((state) => {
        const dataLayer = toDataLayer(state.activeLayer);
        const newSurfaces = { ...state.puzzle[dataLayer].surfaces };
        delete newSurfaces[id];
        return {
          puzzle: {
            ...state.puzzle,
            [dataLayer]: {
              ...state.puzzle[dataLayer],
              surfaces: newSurfaces,
            },
          },
        };
      });

      get().historyManager.addAction(createRemoveSurfaceAction(id, element));
    }
  },

  // Line operations
  addLine: (element) => {
    if (!canEditLayer(element.layer)) {
      return '';
    }
    let id: string;
    let normalizedElement: LineElement;

    if (element.isFree) {
      // Freehand lines: use compact ID
      id = generateLineIdCompact();
      normalizedElement = { ...element, id };
    } else if (element.fromType !== undefined || element.toType !== undefined) {
      const state = get();
      const context = { grid: state.grid, topology: state.topology, useTopology: state.useTopology };
      if (!resolveLinePoints({ ...element, id: '' }, context)) return '';
      const existing = findLineByReferences(state.puzzle[element.layer].lines, element, context);
      if (existing) return existing.id;
      do { id = generateLineIdCompact(); } while (state.puzzle[element.layer].lines[id]);
      normalizedElement = { ...element, id };
    } else if (element.edgeId && element.lineTarget) {
      // Edge-based lines (unified representation): use edgeId + lineTarget for ID
      id = `${element.lineTarget}-${element.edgeId}`;
      normalizedElement = { ...element, id };

      // Check if line with this ID already exists in this layer
      const state = get();
      if (state.puzzle[element.layer].lines[id]) {
        return id;
      }
    } else if (element.from && element.to) {
      // Legacy grid-snapped lines: normalize endpoints and generate deterministic ID
      const [normFrom, normTo] = normalizeSegmentEndpoints(element.from, element.to);
      id = generateLineId(normFrom, normTo);
      normalizedElement = { ...element, id, from: normFrom, to: normTo };

      // Check if line with this ID already exists in this layer
      const state = get();
      if (state.puzzle[element.layer].lines[id]) {
        return id;
      }
    } else {
      // Invalid line element - skip
      console.warn('addLine: Invalid line element (missing edgeId/lineTarget or from/to)');
      return '';
    }

    const state = get();
    if (element.layer === 'answer' && !element.isFree && givenShading(state.currentSchemaId)) {
      const points = resolveLinePoints(normalizedElement, state);
      if (!points || points.some(point => point.type === 'cell' && fixedCell(point.id))) return '';
    }
    const merged = mergeLineOverlaps(normalizedElement, state.puzzle[element.layer].lines, state.grid, state.topology, state.puzzle[element.layer].lineGroups, state.useTopology);
    if (merged.removed.length === 1 && merged.line === merged.removed[0]) return merged.line.id;
    normalizedElement = merged.line;
    id = normalizedElement.id;
    set((state) => {
      const layer = normalizedElement.layer;
      const lines = { ...state.puzzle[layer].lines };
      merged.removed.forEach(line => delete lines[line.id]);
      lines[id] = normalizedElement;
      return { puzzle: { ...state.puzzle, [layer]: { ...state.puzzle[layer], lines } } };
    });
    const addition = createAddLineAction(normalizedElement);
    get().historyManager.addAction(withLitsRoomHistory(merged.removed.length ? createBatchAction([
      ...merged.removed.map(line => createRemoveLineAction(line.id, line)), addition,
    ], 'Merge overlapping lines') : addition, state.puzzle, get().puzzle));
    return id;
  },

  removeLine: (id) => {
    const state = get();
    const layer = getEditableDataLayer(state.activeLayer, state.isPlayerMode);
    if (!layer) {
      return;
    }
    const lineElement = state.puzzle[layer].lines[id];

    if (lineElement) {
      set((state) => {
        const dataLayer = toDataLayer(state.activeLayer);
        const newLines = { ...state.puzzle[dataLayer].lines };
        delete newLines[id];
        return {
          puzzle: {
            ...state.puzzle,
            [dataLayer]: {
              ...state.puzzle[dataLayer],
              lines: newLines,
            },
          },
        };
      });
      get().historyManager.addAction(withLitsRoomHistory(createRemoveLineAction(id, lineElement), state.puzzle, get().puzzle));
    }
  },

  updateLine: (id, updates) => {
    const state = get();
    const layer = getEditableDataLayer(state.activeLayer, state.isPlayerMode);
    if (!layer) {
      return;
    }
    const element = state.puzzle[layer].lines[id];
    if (element) {
      const newElement: LineElement = { ...element, ...updates };
      set((state) => {
        const dataLayer = toDataLayer(state.activeLayer);
        return {
          puzzle: {
            ...state.puzzle,
            [dataLayer]: {
              ...state.puzzle[dataLayer],
              lines: {
                ...state.puzzle[dataLayer].lines,
                [id]: newElement,
              },
            },
          },
        };
      });
      get().historyManager.addAction(withLitsRoomHistory(createUpdateLineAction(id, element, newElement, layer), state.puzzle, get().puzzle));
    }
  },

  // Edge operations (deprecated - use addLine with lineTarget='edge')
  addEdge: (element) => {
    if (!canEditLayer(element.layer)) {
      return '';
    }
    return get().addLine({ ...element, lineTarget: 'edge' });
  },

  removeEdge: (id) => {
    get().removeLine(id);
  },

  // Wall operations (deprecated - use addLine with lineTarget='wall')
  addWall: (element) => {
    if (!canEditLayer(element.layer)) {
      return '';
    }
    return get().addLine({ ...element, lineTarget: 'wall' });
  },

  removeWall: (id) => {
    get().removeLine(id);
  },

  setOutsideClue: (axis, index, text) => {
    const state = get();
    const kind = outsideKind(state.currentSchemaId);
    const { rows, cols, gridType } = state.grid;
    if (!kind || gridType !== 'square' || getEditableDataLayer(state.activeLayer, state.isPlayerMode) !== 'problem' ||
        !Number.isInteger(index) || index < 0 || index >= (axis === 'row' ? rows : cols)) return false;
    const values = readRuns(text, kind, axis === 'row' ? cols : rows);
    if (!values && text.trim()) return false;
    const field = axis === 'row' ? 'rowClues' : 'colClues';
    const old = state.puzzle.problem[field];
    const entries = Object.entries(old ?? {}).filter(([, clue]) => clue[axis] === index);
    if (entries.length > 1) return false;
    if (!values && !entries.length) return true;
    const updated = { ...old };
    let key = entries[0]?.[0];
    if (key === undefined) {
      do { key = generateId(); } while (Object.hasOwn(updated, key));
    }
    if (values) updated[key] = { [axis]: index, values };
    else delete updated[key];
    const action: PuzzleAction = { type: 'SET_OUTSIDE_CLUES', before: { [field]: old }, after: { [field]: updated } };
    set(current => applyActionToState(current, action));
    get().historyManager.addAction(action);
    return true;
  },

  setKakuroClue: (cellId, values) => {
    const state = get();
    if (getEditableDataLayer(state.activeLayer, state.isPlayerMode) !== 'problem' ||
        !kakuroCellCorners(state, cellId)) return;
    if (values && (!isKakuroSum(values.horizontal) || !isKakuroSum(values.vertical))) return;
    const before = state.puzzle.problem.clueCells;
    const existing = findKakuroClue(before, cellId);
    if ((!values && !existing) || (values && existing &&
        existing.horizontal === values.horizontal && existing.vertical === values.vertical)) return;
    const after = { ...before };
    for (const [id, clue] of Object.entries(after)) if (clue.cellId === cellId) delete after[id];
    if (values) {
      let id = existing?.id;
      if (id === undefined) {
        do { id = generateId(); } while (Object.hasOwn(after, id));
      }
      after[id] = { id, cellId, ...values };
    }
    const actions: PuzzleAction[] = [];
    // A clue cell is a wall, so remove any old answer/problem digits atomically.
    if (values) for (const layer of ['problem', 'answer'] as const) {
      for (const number of Object.values(state.puzzle[layer].numbers)) {
        if (number.cellId === cellId) actions.push(createRemoveNumberAction(number.id, number));
      }
    }
    actions.push({ type: 'SET_KAKURO_CLUES', before, after });
    const action = createBatchAction(actions, 'Edit Kakuro clue');
    set(current => applyActionToState(current, action));
    get().historyManager.addAction(action);
  },

  // Number operations
  addNumber: (element) => {
    if (findKakuroClue(get().puzzle.problem.clueCells, element.cellId)) return '';
    if (element.layer === 'answer' &&
      (fixedNumber(element.cellId) || !validAnswerNumber(get().currentSchemaId, element.value))) return '';
    const id = generateNumberId();
    const fullElement: NumberElement = { ...element, id };
    if (!canEditLayer(fullElement.layer)) {
      return '';
    }
    const layer = fullElement.layer;
    const replaced = Object.values(get().puzzle[layer].numbers).filter(num =>
      fullElement.position === 'center' && num.position === 'center' &&
      num.cellId === fullElement.cellId &&
      (isDirectionalNumber(fullElement) || isDirectionalNumber(num)),
    );
    set((state) => {
      const newNumbers = { ...state.puzzle[layer].numbers, [id]: fullElement };
      for (const previous of replaced) delete newNumbers[previous.id];
      return {
        puzzle: {
          ...state.puzzle,
          [layer]: { ...state.puzzle[layer], numbers: newNumbers },
        },
      };
    });
    const addition = createAddNumberAction(fullElement);
    // A replacement must restore the previous center entry in the same undo step,
    // without starting/ending a group owned by the surrounding pointer gesture.
    get().historyManager.addAction(replaced.length ? createBatchAction([
      ...replaced.map(previous => createRemoveNumberAction(previous.id, previous)),
      addition,
    ], 'Replace number') : addition);
    return id;
  },

  removeNumber: (id) => {
    const state = get();
    const layer = getEditableDataLayer(state.activeLayer, state.isPlayerMode);
    if (!layer) {
      return;
    }
    const element = state.puzzle[layer].numbers[id];
    if (element) {
      set((state) => {
        const dataLayer = toDataLayer(state.activeLayer);
        const newNumbers = { ...state.puzzle[dataLayer].numbers };
        delete newNumbers[id];
        return {
          puzzle: {
            ...state.puzzle,
            [dataLayer]: {
              ...state.puzzle[dataLayer],
              numbers: newNumbers,
            },
          },
        };
      });
      get().historyManager.addAction(createRemoveNumberAction(id, element));
    }
  },

  updateNumber: (id, value, appearance) => {
    const state = get();
    if (state.activeLayer === 'answer' && !validAnswerNumber(state.currentSchemaId, value)) return;
    const layer = getEditableDataLayer(state.activeLayer, state.isPlayerMode);
    if (!layer) {
      return;
    }
    const element = state.puzzle[layer].numbers[id];
    if (element && layer === 'answer' && fixedNumber(element.cellId)) return;
    if (element) {
      const updatedElement = {
        ...element,
        value,
        color: appearance?.color ?? element.color,
        size: appearance?.size ?? element.size,
      };
      const appearanceChanged = updatedElement.color !== element.color || updatedElement.size !== element.size;
      if (element.value === value && !appearanceChanged) return;
      set((state) => {
        return {
          puzzle: {
            ...state.puzzle,
            [layer]: {
              ...state.puzzle[layer],
              numbers: {
                ...state.puzzle[layer].numbers,
                [id]: updatedElement,
              },
            },
          },
        };
      });
      // Paint may apply its selected brush along with the value. Restore both
      // in one undo step without ending a surrounding pointer history group.
      get().historyManager.addAction(appearanceChanged ? createBatchAction([
        createRemoveNumberAction(id, element),
        createAddNumberAction(updatedElement),
      ], 'Edit number') : createUpdateNumberAction(id, element.value, value, layer));
    }
  },

  // Symbol operations
  addSymbol: (element) => {
    if (!canEditLayer(element.layer)) return '';
    const pointType = element.pointType ?? resolveBoardPoint(element.cellId, undefined, get())?.type;
    if (element.layer === 'answer' && pointType === 'cell' && fixedCell(element.cellId)) return '';
    // A scoped point has one editable text entry; other symbol kinds may coexist.
    const previous = element.symbolType.startsWith('text-')
      ? Object.values(get().puzzle[element.layer].symbols).filter(s => s.cellId === element.cellId && pointType !== undefined && resolveBoardPoint(s.cellId, s.pointType, get())?.type === pointType && s.symbolType.startsWith('text-'))
      : [];
    const id = previous[0]?.id ?? generateSymbolId();
    const fullElement: SymbolElement = { ...element, ...(pointType && { pointType }), id };
    if (previous.length === 1 && JSON.stringify(previous[0]) === JSON.stringify(fullElement)) return id;
    set((state) => {
      const symbols = { ...state.puzzle[element.layer].symbols };
      previous.forEach(s => delete symbols[s.id]);
      symbols[id] = fullElement;
      return { puzzle: { ...state.puzzle, [element.layer]: { ...state.puzzle[element.layer], symbols } } };
    });
    const addition = createAddSymbolAction(fullElement);
    get().historyManager.addAction(previous.length ? createBatchAction([
      ...previous.map(s => createRemoveSymbolAction(s.id, s)), addition,
    ], 'Edit text') : addition);
    return id;
  },

  resizeSymbol: (id, size) => {
    const state = get();
    const layer = getEditableDataLayer(state.activeLayer, state.isPlayerMode);
    if (!layer || !isSymbolSize(size)) return;
    const before = state.puzzle[layer].symbols[id];
    if (!before || before.size === size) return;
    const after = { ...before, size };
    set({ puzzle: { ...state.puzzle, [layer]: { ...state.puzzle[layer],
      symbols: { ...state.puzzle[layer].symbols, [id]: after },
    } } });
    state.historyManager.addAction(createBatchAction([
      createRemoveSymbolAction(id, before), createAddSymbolAction(after),
    ], 'Resize symbol'));
  },

  removeSymbol: (id) => {
    const state = get();
    const layer = getEditableDataLayer(state.activeLayer, state.isPlayerMode);
    if (!layer) {
      return;
    }
    const element = state.puzzle[layer].symbols[id];
    if (element) {
      set((state) => {
        const dataLayer = toDataLayer(state.activeLayer);
        const newSymbols = { ...state.puzzle[dataLayer].symbols };
        delete newSymbols[id];
        return {
          puzzle: {
            ...state.puzzle,
            [dataLayer]: {
              ...state.puzzle[dataLayer],
              symbols: newSymbols,
            },
          },
        };
      });
      get().historyManager.addAction(createRemoveSymbolAction(id, element));
    }
  },

  // Cage operations
  addCage: (element) => {
    const id = generateCageId();
    const fullElement: CageElement = { ...element, id };
    if (!canEditLayer(fullElement.layer)) {
      return '';
    }
    set((state) => {
      const layer = fullElement.layer;
      return {
        puzzle: {
          ...state.puzzle,
          [layer]: {
            ...state.puzzle[layer],
            cages: {
              ...state.puzzle[layer].cages,
              [id]: fullElement,
            },
          },
        },
      };
    });
    get().historyManager.addAction(createAddCageAction(fullElement));
    return id;
  },

  removeCage: (id) => {
    const state = get();
    const layer = getEditableDataLayer(state.activeLayer, state.isPlayerMode);
    if (!layer) {
      return;
    }
    const element = state.puzzle[layer].cages[id];
    if (element) {
      set((state) => {
        const dataLayer = toDataLayer(state.activeLayer);
        const newCages = { ...state.puzzle[dataLayer].cages };
        delete newCages[id];
        return {
          puzzle: {
            ...state.puzzle,
            [dataLayer]: {
              ...state.puzzle[dataLayer],
              cages: newCages,
            },
          },
        };
      });
      get().historyManager.addAction(createRemoveCageAction(id, element));
    }
  },

  // Special operations
  addSpecial: (element) => {
    const id = generateSpecialId();
    const fullElement: SpecialElement = { ...element, id };
    if (!canEditLayer(fullElement.layer)) {
      return '';
    }
    set((state) => {
      const layer = fullElement.layer;
      return {
        puzzle: {
          ...state.puzzle,
          [layer]: {
            ...state.puzzle[layer],
            specials: {
              ...state.puzzle[layer].specials,
              [id]: fullElement,
            },
          },
        },
      };
    });
    get().historyManager.addAction(createAddSpecialAction(fullElement));
    return id;
  },

  shortenSpecial: (id) => {
    const state = get();
    const layer = getEditableDataLayer(state.activeLayer, state.isPlayerMode);
    if (!layer) return;
    const element = state.puzzle[layer].specials[id];
    if (!element || !['arrow', 'thermo'].includes(element.type) || element.points.length <= 2) return;
    const shortened = { ...element, points: element.points.slice(0, -1) };
    set(state => ({
      puzzle: { ...state.puzzle, [layer]: { ...state.puzzle[layer], specials: {
        ...state.puzzle[layer].specials, [id]: shortened,
      } } },
    }));
    get().historyManager.addAction(createBatchAction([
      createRemoveSpecialAction(id, element), createAddSpecialAction(shortened),
    ], 'Shorten special tip'));
  },

  removeSpecial: (id) => {
    const state = get();
    const layer = getEditableDataLayer(state.activeLayer, state.isPlayerMode);
    if (!layer) {
      return;
    }
    const element = state.puzzle[layer].specials[id];
    if (element) {
      set((state) => {
        const dataLayer = toDataLayer(state.activeLayer);
        const newSpecials = { ...state.puzzle[dataLayer].specials };
        delete newSpecials[id];
        return {
          puzzle: {
            ...state.puzzle,
            [dataLayer]: {
              ...state.puzzle[dataLayer],
              specials: newSpecials,
            },
          },
        };
      });
      get().historyManager.addAction(createRemoveSpecialAction(id, element));
    }
  },

  // BoxLine operations
  addBoxLine: (element) => {
    const id = generateBoxLineId();
    const fullElement: BoxLineElement = { ...element, id };
    if (!canEditLayer(fullElement.layer)) {
      return '';
    }
    set((state) => {
      const layer = fullElement.layer;
      return {
        puzzle: {
          ...state.puzzle,
          [layer]: {
            ...state.puzzle[layer],
            boxLines: {
              ...state.puzzle[layer].boxLines,
              [id]: fullElement,
            },
          },
        },
      };
    });
    get().historyManager.addAction(createAddBoxLineAction(fullElement));
    return id;
  },

  removeBoxLine: (id) => {
    const state = get();
    const layer = getEditableDataLayer(state.activeLayer, state.isPlayerMode);
    if (!layer) {
      return;
    }
    const boxLines = state.puzzle[layer].boxLines || {};
    if (boxLines[id]) {
      set((state) => {
        const dataLayer = toDataLayer(state.activeLayer);
        const newBoxLines = { ...state.puzzle[dataLayer].boxLines };
        delete newBoxLines[id];
        return {
          puzzle: {
            ...state.puzzle,
            [dataLayer]: {
              ...state.puzzle[dataLayer],
              boxLines: newBoxLines,
            },
          },
        };
      });
      get().historyManager.addAction(createRemoveBoxLineAction(id, boxLines[id]));
    }
  },

  updateBoxLine: (id, cells) => {
    const state = get();
    const layer = getEditableDataLayer(state.activeLayer, state.isPlayerMode);
    if (!layer) {
      return;
    }
    const boxLines = state.puzzle[layer].boxLines || {};
    const element = boxLines[id];
    if (element) {
      if (element.cells.length === cells.length && element.cells.every((cell, index) => cell === cells[index])) return;
      const updated = { ...element, cells: [...cells] };
      set((state) => {
        const dataLayer = toDataLayer(state.activeLayer);
        return {
          puzzle: {
            ...state.puzzle,
            [dataLayer]: {
              ...state.puzzle[dataLayer],
              boxLines: {
                ...state.puzzle[dataLayer].boxLines,
                [id]: updated,
              },
            },
          },
        };
      });
      get().historyManager.addAction(createBatchAction([
        createRemoveBoxLineAction(id, element), createAddBoxLineAction(updated),
      ], 'Edit boxline'));
    }
  },

  // DirectionalClue operations
  addDirectionalClue: (element) => get().addNumber({
    cellId: element.cellId,
    value: getDirectionalClueDisplayValue(element) ?? '',
    size: 'large',
    position: 'center',
    direction: element.direction,
    angle: element.angle ?? null,
    color: element.color || '#000',
    layer: element.layer,
    objectKey: element.objectKey,
  }),

  removeDirectionalClue: (id) => get().removeNumber(id),

  // Line group operations (for arrow chains, etc.)
  addLineGroup: (lineIds, groupType) => {
    const state = get();
    const layer = getEditableDataLayer(state.activeLayer, state.isPlayerMode);
    if (!layer) {
      return '';
    }
    const lines = state.puzzle[layer].lines || {};
    const context: GeometryContext = { grid: state.grid, topology: state.topology, useTopology: state.useTopology };

    // Build LineWithPosition array using helper
    const groupLines = buildLinesWithPosition(lineIds, lines, context);

    // Normalize and get arrow directions using helper
    const { id, lineIds: normalizedIds, arrowDirections } = normalizeLineGroupWithExisting(groupLines);
    const newGroup = { id, lineIds: normalizedIds, groupType, layer };

    set((state) => {
      const dataLayer = toDataLayer(state.activeLayer);
      const newLines = applyArrowDirections(state.puzzle[dataLayer].lines, arrowDirections);

      return {
        puzzle: {
          ...state.puzzle,
          [dataLayer]: {
            ...state.puzzle[dataLayer],
            lines: newLines,
            lineGroups: {
              ...(state.puzzle[dataLayer].lineGroups || {}),
              [id]: newGroup,
            },
          },
        },
      };
    });
    return id;
  },

  removeLineGroup: (groupId) => {
    const state = get();
    const layer = getEditableDataLayer(state.activeLayer, state.isPlayerMode);
    if (!layer) {
      return;
    }
    const groups = state.puzzle[layer].lineGroups || {};
    const group = groups[groupId];
    if (!group) return;

    const lines = state.puzzle[layer].lines || {};
    const context: GeometryContext = { grid: state.grid, topology: state.topology, useTopology: state.useTopology };

    // Build LineWithPosition array and normalize to get correct arrow directions
    const groupLines = buildLinesWithPosition(group.lineIds, lines, context);
    const { arrowDirections } = normalizeLineGroupWithExisting(groupLines);

    set((state) => {
      const dataLayer = toDataLayer(state.activeLayer);
      const newGroups = { ...(state.puzzle[dataLayer].lineGroups || {}) };
      delete newGroups[groupId];

      const newLines = applyArrowDirections(state.puzzle[dataLayer].lines, arrowDirections);

      return {
        puzzle: {
          ...state.puzzle,
          [dataLayer]: {
            ...state.puzzle[dataLayer],
            lines: newLines,
            lineGroups: newGroups,
          },
        },
      };
    });
  },

  addLinesToGroup: (groupId, lineIds) => {
    const state = get();
    const layer = getEditableDataLayer(state.activeLayer, state.isPlayerMode);
    if (!layer) {
      return;
    }
    const groups = state.puzzle[layer].lineGroups || {};
    const group = groups[groupId];
    if (group) {
      const newLineIds = [...new Set([...group.lineIds, ...lineIds])];
      set((state) => {
        const dataLayer = toDataLayer(state.activeLayer);
        return {
          puzzle: {
            ...state.puzzle,
            [dataLayer]: {
              ...state.puzzle[dataLayer],
              lineGroups: {
                ...(state.puzzle[dataLayer].lineGroups || {}),
                [groupId]: { ...group, lineIds: newLineIds },
              },
            },
          },
        };
      });
    }
  },

  removeLinesFromGroup: (groupId, lineIds) => {
    const state = get();
    const layer = getEditableDataLayer(state.activeLayer, state.isPlayerMode);
    if (!layer) {
      return;
    }
    const groups = state.puzzle[layer].lineGroups || {};
    const group = groups[groupId];
    if (group) {
      const lineIdSet = new Set(lineIds);
      const newLineIds = group.lineIds.filter(id => !lineIdSet.has(id));

      set((state) => {
        const dataLayer = toDataLayer(state.activeLayer);
        // If group becomes empty or has only 1 line, remove it entirely
        if (newLineIds.length <= 1) {
          const newGroups = { ...(state.puzzle[dataLayer].lineGroups || {}) };
          delete newGroups[groupId];
          return {
            puzzle: {
              ...state.puzzle,
              [dataLayer]: {
                ...state.puzzle[dataLayer],
                lineGroups: newGroups,
              },
            },
          };
        }
        return {
          puzzle: {
            ...state.puzzle,
            [dataLayer]: {
              ...state.puzzle[dataLayer],
              lineGroups: {
                ...(state.puzzle[dataLayer].lineGroups || {}),
                [groupId]: { ...group, lineIds: newLineIds },
              },
            },
          },
        };
      });
    }
  },

  getLineGroup: (lineId) => {
    const state = get();
    const layer = toDataLayer(state.activeLayer);
    const groups = state.puzzle[layer].lineGroups || {};
    return Object.values(groups).find(group => group.lineIds.includes(lineId));
  },

  splitLineGroup: (groupId, splitAtLineId) => {
    const state = get();
    const layer = getEditableDataLayer(state.activeLayer, state.isPlayerMode);
    if (!layer) {
      return { group1: null, group2: null };
    }
    const groups = state.puzzle[layer].lineGroups || {};
    const group = groups[groupId];

    if (!group) {
      return { group1: null, group2: null };
    }

    const lines = state.puzzle[layer].lines || {};
    const context: GeometryContext = { grid: state.grid, topology: state.topology, useTopology: state.useTopology };

    // Build LineWithPosition array using helper
    const groupLines = buildLinesWithPosition(group.lineIds, lines, context);

    // Normalize the chain first
    const normalizedChain = normalizeChain(groupLines);
    if (!normalizedChain) {
      return { group1: null, group2: null };
    }

    // Split the chain
    const splitResult = splitChain(normalizedChain, splitAtLineId, groupLines);

    let newGroup1: LineGroup | null = null;
    let newGroup2: LineGroup | null = null;

    set((state) => {
      const dataLayer = toDataLayer(state.activeLayer);
      const newGroups = { ...(state.puzzle[dataLayer].lineGroups || {}) };

      // Remove the original group
      delete newGroups[groupId];

      // Create new groups if they have 2+ lines
      if (splitResult.before && splitResult.before.lineIds.length >= 2) {
        const id1 = `lg-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
        newGroup1 = {
          id: id1,
          lineIds: splitResult.before.lineIds,
          groupType: group.groupType,
          layer: group.layer,
        };
        newGroups[id1] = newGroup1;
      }

      if (splitResult.after && splitResult.after.lineIds.length >= 2) {
        const id2 = `lg-${Date.now()}-${Math.random().toString(36).slice(2, 8)}-2`;
        newGroup2 = {
          id: id2,
          lineIds: splitResult.after.lineIds,
          groupType: group.groupType,
          layer: group.layer,
        };
        newGroups[id2] = newGroup2;
      }

      return {
        puzzle: {
          ...state.puzzle,
          [dataLayer]: {
            ...state.puzzle[dataLayer],
            lineGroups: newGroups,
          },
        },
      };
    });

    return { group1: newGroup1, group2: newGroup2 };
  },

  normalizeLineGroup: (groupId) => {
    const state = get();
    const layer = getEditableDataLayer(state.activeLayer, state.isPlayerMode);
    if (!layer) {
      return;
    }
    const groups = state.puzzle[layer].lineGroups || {};
    const group = groups[groupId];

    if (!group) return;

    const lines = state.puzzle[layer].lines || {};
    const context: GeometryContext = { grid: state.grid, topology: state.topology, useTopology: state.useTopology };

    // Build LineWithPosition array and normalize using helpers
    const groupLines = buildLinesWithPosition(group.lineIds, lines, context);
    const { lineIds: normalizedIds, arrowDirections } = normalizeLineGroupWithExisting(groupLines, groupId);

    set((state) => {
      const dataLayer = toDataLayer(state.activeLayer);
      const newLines = applyArrowDirections(state.puzzle[dataLayer].lines, arrowDirections);
      const currentGroups = { ...(state.puzzle[dataLayer].lineGroups || {}) };

      // Update group lineIds order
      currentGroups[groupId] = {
        ...group,
        lineIds: normalizedIds,
      };

      return {
        puzzle: {
          ...state.puzzle,
          [dataLayer]: {
            ...state.puzzle[dataLayer],
            lines: newLines,
            lineGroups: currentGroups,
          },
        },
      };
    });
  },

  groupSelectedLinesByConnectivity: (lineIds) => {
    const state = get();
    const layer = getEditableDataLayer(state.activeLayer, state.isPlayerMode);
    if (!layer) {
      return [];
    }
    const lines = state.puzzle[layer].lines || {};
    const context: GeometryContext = { grid: state.grid, topology: state.topology, useTopology: state.useTopology };

    // Build LineWithPosition array using helper
    const selectedLines = buildLinesWithPosition(lineIds, lines, context);
    if (selectedLines.length === 0) return [];

    // Group and normalize using helper
    const { groups, allArrowDirections } = groupAndNormalizeByConnectivity(selectedLines);
    const createdGroupIds = groups.map(g => g.id);

    if (groups.length === 0 && allArrowDirections.size === 0) {
      return createdGroupIds;
    }

    // Create LineGroup records
    const lineGroupRecords = createLineGroupRecords(groups, layer);

    set((state) => {
      const dataLayer = toDataLayer(state.activeLayer);
      const existingGroups = state.puzzle[dataLayer].lineGroups || {};
      const newLines = applyArrowDirections(state.puzzle[dataLayer].lines, allArrowDirections);

      return {
        puzzle: {
          ...state.puzzle,
          [dataLayer]: {
            ...state.puzzle[dataLayer],
            lines: newLines,
            lineGroups: { ...existingGroups, ...lineGroupRecords },
          },
        },
      };
    });

    return createdGroupIds;
  },

  groupSelectedLinesByCollinearity: (lineIds) => {
    const state = get();
    const layer = getEditableDataLayer(state.activeLayer, state.isPlayerMode);
    if (!layer) {
      return [];
    }
    const lines = state.puzzle[layer].lines || {};
    const context: GeometryContext = { grid: state.grid, topology: state.topology, useTopology: state.useTopology };

    // Build LineWithPosition array using helper
    const selectedLines = buildLinesWithPosition(lineIds, lines, context);
    if (selectedLines.length === 0) return [];

    // Group by collinearity and normalize using helper
    const { groups, allArrowDirections } = groupAndNormalizeByCollinearity(selectedLines);
    const createdGroupIds = groups.map(g => g.id);

    if (groups.length === 0 && allArrowDirections.size === 0) {
      return createdGroupIds;
    }

    // Create LineGroup records
    const lineGroupRecords = createLineGroupRecords(groups, layer);

    set((state) => {
      const dataLayer = toDataLayer(state.activeLayer);
      const existingGroups = state.puzzle[dataLayer].lineGroups || {};
      const newLines = applyArrowDirections(state.puzzle[dataLayer].lines, allArrowDirections);

      return {
        puzzle: {
          ...state.puzzle,
          [dataLayer]: {
            ...state.puzzle[dataLayer],
            lines: newLines,
            lineGroups: { ...existingGroups, ...lineGroupRecords },
          },
        },
      };
    });

    return createdGroupIds;
  },

  // Room map operations (for Heyawake, etc.)
  setRoomMap: (roomMap) => {
    if (!canEditLayer('problem')) {
      return;
    }
    set((state) => ({
      puzzle: {
        ...state.puzzle,
        problem: {
          ...state.puzzle.problem,
          roomMap,
        },
      },
    }));
  },

  clearRoomMap: () => {
    if (!canEditLayer('problem')) {
      return;
    }
    set((state) => {
      const { roomMap, ...rest } = state.puzzle.problem;
      return {
        puzzle: {
          ...state.puzzle,
          problem: rest as typeof state.puzzle.problem,
        },
      };
    });
  },

  // Clear operations
  clearLayer: (layer) => {
    if (!canEditLayer(layer)) {
      return;
    }
    const previousState = get().puzzle[layer];
    set((state) => ({
      puzzle: {
        ...state.puzzle,
        [layer]: createEmptyElements(),
      },
    }));
    get().historyManager.addAction({ type: 'CLEAR_LAYER', layer, previousState });
  },

    clearAll: () => {
      if (!canEditLayer('problem')) {
        return;
      }
      set({
        puzzle: createEmptyState(),
      });
      get().historyManager.clear();
      resetIdCounters();
    },
  };
};
