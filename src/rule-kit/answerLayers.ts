import type { Layer } from './sets.js';

// A solver layer can represent several operations. Only these three actions
// have a direct path editor, each with its own scope on the current board.
export const pathActions = {
  line: { action: 'cellLoop', point: 'cell', target: 'cell', tool: 'line', edges: undefined },
  border: { action: 'rectangles', point: 'vertex', target: 'edge', tool: 'edge', edges: 'interior' },
  vertexLine: { action: 'vertexLoop', point: 'vertex', target: 'edge', tool: 'edge', edges: 'all' },
} as const;
export type PathLayer = keyof typeof pathActions;

const outputs = new Map<string, Layer>([
  ['shade', 'shade'], ['lamp', 'shade'], ['star', 'shade'], ['number', 'value'],
  ['cellLine', 'line'], ['cellValue', 'value'],
]);
for (const layer of Object.keys(pathActions) as PathLayer[]) outputs.set(pathActions[layer].action, layer);

export function outputFor(action: string) {
  return outputs.get(action);
}

/** A constraint set is unordered. Each supported operation consumes exactly
 * one declared output, even when the actions and outputs arrive separately. */
export function matchingOutputs(actions: string[], layers: Layer[]): boolean {
  const remaining = new Set(layers);
  return actions.length === layers.length && remaining.size === layers.length && actions.every(action => {
    const layer = outputFor(action);
    return layer !== undefined && remaining.delete(layer);
  });
}
