import type { GridType, PuzzleExport } from '../types';
import type { TopologyPreset } from '../utils/gridTopology';
import { restoreBoard } from '../utils/topologyPersistence';
import { restoreConstraintSettings } from '../utils/constraintPersistence';
import { restorePuzzleStateFromExport } from '../utils/puzzleExport';
import { mergeDirectionalCluesIntoNumbers } from '../utils/legacyDirectionalClues';
import { remapLineEdgeIdsForTopology } from '../utils/lineTopology';
import { normalizeLineOverlaps } from '../utils/lineOverlap';

export type PuzzleDocument = Omit<PuzzleExport, 'version'> & Partial<Pick<PuzzleExport, 'version'>> &
  Partial<Omit<NonNullable<PuzzleExport['topologySettings']>, 'topology'>>;

// v1.0.0 used Topology for these tilings, but its Save and Share icons
// omitted the mode. Keep the format's original set closed to future tilings.
// Use only the version and board declaration, before looking at any marks.
const legacyIconTilings = new Set<GridType>([
  'triangle', 'hex', 'trihexagonal', 'snub-square', 'truncated-square',
  'rhombitrihexagonal', 'truncated-hexagonal', 'truncated-trihexagonal',
  'snub-trihexagonal', 'elongated-triangular', 'cairo', 'rhombille',
  'deltoidal-trihexagonal', 'tetrakis-square', 'triakis-triangular',
  'kisrhombille', 'floret-pentagonal', 'prismatic-pentagonal',
  'pyramid', 'iso', 'penrose_P3',
]);

/** Decode without access to the previous store. Native snapshots own their
 * references. Only older files use the one-time Grid conversion. */
export function restorePuzzle(data: PuzzleDocument) {
  const settings = data.topologySettings;
  const legacyIcon = data.version === '1.0.0' && settings === undefined &&
    data.useTopology === undefined && legacyIconTilings.has(data.grid.gridType);
  const useTopology = settings?.useTopology ?? data.useTopology ?? legacyIcon;
  const topologyPreset = (settings?.topologyPreset ?? data.topologyPreset ?? 'square') as TopologyPreset;
  const topologyIntensity = settings?.topologyIntensity ?? data.topologyIntensity ?? 0.5;
  const constraints = restoreConstraintSettings(data.constraintSettings);
  const { grid, topology } = restoreBoard(data.grid, {
    useTopology, topologyPreset, topologyIntensity, topology: settings?.topology,
  });
  const puzzle = mergeDirectionalCluesIntoNumbers(restorePuzzleStateFromExport(data.state));
  if (settings?.topology === undefined) {
    for (const layer of ['problem', 'answer'] as const) {
      const elements = puzzle[layer];
      const lines = useTopology && Object.keys(elements.lines).length
        ? remapLineEdgeIdsForTopology(elements.lines, topology, grid)
        : elements.lines;
      puzzle[layer] = { ...elements, lines: normalizeLineOverlaps(lines, grid, topology, elements.lineGroups, useTopology) };
    }
  }
  return { grid, puzzle, topology, useTopology, topologyPreset, topologyIntensity, ...constraints };
}
