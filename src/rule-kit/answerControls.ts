import type { ToolSettings } from '../types';
import type { ProgramBoardPlan } from './boardPlan';
import type { DrawingTool } from './manual';

interface Control {
  kind: DrawingTool;
  label: string;
  settings: Partial<ToolSettings>;
}

interface AnswerControls {
  choices: [Control, ...Control[]];
  hint: string;
  edges?: 'interior' | 'all';
}

/** The initial tool, the palette and the database description must all
 * refer to the same controls for the installed set. */
export function answerControls(plan: ProgramBoardPlan): AnswerControls {
  const blue = '#1155aa';
  switch (plan.answer) {
    case 'path': {
      const cells = plan.path === 'line';
      return {
        choices: [{ kind: cells ? 'line' : 'edge', label: cells ? 'ruleDb.draw.line' : 'ruleDb.layer.' + plan.path, settings: {
          color: blue, secondaryColor: blue, lineGridPoints: [cells ? 'cell' : 'vertex'], lineDirections: ['orthogonal'],
          lineHalfMode: false, lineStyle: 'solid', lineThickness: 'normal', lineDirected: undefined, boundaryClue: undefined,
        } }],
        hint: cells ? 'ruleDb.pickCellLine' : 'ruleDb.pickBorder',
        edges: cells ? undefined : plan.path === 'border' ? 'interior' : 'all',
      };
    }
    case 'number':
      return {
        choices: [{ kind: 'number', label: 'ruleDb.draw.number',
          settings: { color: blue, numberPosition: 'center', numberInputMode: 'number' } }],
        hint: 'ruleDb.fillNumbers',
      };
    case 'star': {
      const common: Partial<ToolSettings> = { color: '#000000', symbolGridPoints: ['cell'], symbolRotation: 0 };
      return {
        choices: [
          { kind: 'star', label: 'ruleDb.draw.star', settings: { ...common, overrideSymbolType: 'star-filled', symbolSize: 'large' } },
          { kind: 'cross', label: 'ruleDb.noStar', settings: { ...common, overrideSymbolType: 'cross', symbolSize: 'medium' } },
        ],
        hint: 'ruleDb.blankStar',
      };
    }
    case 'shade': {
      // Lighter ink keeps black room dividers visible over filled cells.
      const settings: Partial<ToolSettings> = {
        surfaceTarget: 'cell', color: plan.region ? '#444444' : '#000000', secondaryColor: '#CFCFCF',
      };
      return {
        choices: [
          { kind: 'shade', label: 'ruleDb.ink', settings },
          { kind: 'dot', label: 'ruleDb.whiteDot', settings },
        ],
        hint: 'ruleDb.blankWhite',
      };
    }
  }
}

export function clueLabel(tool: string) {
  return tool === 'side-count' || tool === 'wall-number' ? 'ruleDb.sideNumber' : 'ruleDb.tool.' + tool;
}
