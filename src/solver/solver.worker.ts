import type { PuzzleState, GridConfig } from '../types';
import type { SolveResult } from './types';
import { solveBuiltIn } from './kernel';

export interface SolverWorkerRequest {
  id: string;
  pid: string;
  grid: GridConfig;
  problem: PuzzleState['problem'];
}

export interface SolverWorkerResponse {
  id: string;
  result: SolveResult;
}

self.onmessage = (event: MessageEvent<SolverWorkerRequest>) => {
  const { id, pid, grid, problem } = event.data;
  const response: SolverWorkerResponse = { id, result: solveBuiltIn(pid, grid, problem) };
  self.postMessage(response);
};
