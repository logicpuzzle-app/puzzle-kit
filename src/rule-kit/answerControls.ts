import type { ToolSettings } from '../types';
import type { ProgramBoardPlan } from './boardPlan';
import type { DrawingTool } from './manual';

interface Control {
  action: string;
  kind: DrawingTool;
  label: string;
  hint: string;
  settings: Partial<ToolSettings>;
}

interface AnswerControls {
  choices: [Control, ...Control[]];
  edges?: 'interior' | 'all';
}

function shading(region: boolean): AnswerControls['choices'] {
  // Lighter ink keeps black room dividers visible over filled cells.
  const settings: Partial<ToolSettings> = {
    surfaceTarget: 'cell', color: region ? '#444444' : '#000000', secondaryColor: '#CFCFCF',
  };
  const marks = { action: 'shade', hint: 'ruleDb.blankWhite', settings };
  return [
    { ...marks, kind: 'shade', label: 'ruleDb.ink' },
    { ...marks, kind: 'dot', label: 'ruleDb.whiteDot' },
  ];
}

/** The initial tool, the palette and the database description must all
 * refer to the same controls for the installed set. */
export function answerControls(plan: ProgramBoardPlan): AnswerControls {
  const blue = '#1155aa';
  switch (plan.answer) {
    case 'path': {
      const cells = plan.path === 'line';
      const path: Control = {
        action: cells ? 'cellLoop' : plan.path === 'border' ? 'rectangles' : 'vertexLoop',
        kind: cells ? 'line' : 'edge',
        label: cells ? 'ruleDb.draw.line' : 'ruleDb.layer.' + plan.path,
        hint: cells ? 'ruleDb.pickCellLine' : 'ruleDb.pickBorder',
        settings: {
          color: blue, secondaryColor: blue, lineGridPoints: [cells ? 'cell' : 'vertex'], lineDirections: ['orthogonal'],
          lineHalfMode: false, lineStyle: 'solid', lineThickness: 'normal', lineDirected: undefined, boundaryClue: undefined,
        },
      };
      return {
        choices: plan.shade ? [...shading(plan.region), path] : [path],
        edges: cells ? undefined : plan.path === 'border' ? 'interior' : 'all',
      };
    }
    case 'number':
      return {
        choices: [{ action: 'number', kind: 'number', label: 'ruleDb.draw.number', hint: 'ruleDb.fillNumbers',
          settings: { color: blue, numberPosition: 'center', numberInputMode: 'number' } }],
      };
    case 'star': {
      const common: Partial<ToolSettings> = { color: '#000000', symbolGridPoints: ['cell'], symbolRotation: 0 };
      const mark = { action: 'star', hint: 'ruleDb.blankStar' };
      return {
        choices: [
          { ...mark, kind: 'star', label: 'ruleDb.draw.star', settings: { ...common, overrideSymbolType: 'star-filled', symbolSize: 'large' } },
          { ...mark, kind: 'cross', label: 'ruleDb.noStar', settings: { ...common, overrideSymbolType: 'cross', symbolSize: 'medium' } },
        ],
      };
    }
    case 'shade':
      return { choices: shading(plan.region) };
  }
}

export function clueLabel(tool: string) {
  return tool === 'side-count' || tool === 'wall-number' ? 'ruleDb.sideNumber' : 'ruleDb.tool.' + tool;
}
