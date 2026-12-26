/**
 * Puzzle Validators - Answer checking logic
 *
 * Data-driven validator system using schema-based checklist execution.
 */

// Core validation types and functions
export {
  type ValidationResult,
  type ValidationError,
  type ValidationContext,
  type CheckResult,
  type DataDrivenCheckFn,
  runDataDrivenValidation,
  registerCheckFunction,
  getCheckFunction,
  getRegisteredCheckFunctions,
} from './core';

// Import validators and preserve the public checklist order.
import { registerChecklist } from './core';
import * as shading from './shading';
import './mashu';
import './slitherlink';
registerChecklist([
  'check2x2ShadeCell', 'checkConnectShade',
  'checkNoNumberInUnshade', 'checkDoubleNumberInUnshade',
  'checkNumberAndUnshadeSize',
], shading.nurikabe);
import './yajilin';
registerChecklist(['checkShadeCellExist', 'checkAdjacentShadeCell', 'checkConnectUnshadeRB'], shading.shade);
registerChecklist(['checkShadeCellCount'], shading.roomClues);
registerChecklist(['checkCountinuousUnshadeCell'], shading.rooms);
registerChecklist(['checkRoomSymm', 'checkFractal'], shading.rooms);
registerChecklist(['checkAttainedSize', 'checkUnshadedSize'], shading.roomClues);
import './numlin';
import './simpleloop';
registerChecklist(['checkLightConflict', 'checkUnlit', 'checkWallNumberNe'], shading.akari);
import './sudoku';
import './fillomino';
import './shikaku';
registerChecklist([
  'checkAdjacentShadeCell_hitori', 'checkConnectUnshadeRB_hitori',
  'checkRowsColsSameQuesNumber_hitori',
], shading.hitori);
import './kakuro';
import './hashikake';
registerChecklist([
  'check2x2ShadeCell_lits', 'checkConnectShade_lits',
  'checkTetrominoInRoom_lits', 'checkAdjacentSameTetromino_lits',
], shading.lits);
registerChecklist(['checkShadeRect', 'checkUnshadeNotRect', 'checkNumberSize'], shading.cbanana);
registerChecklist([
  'checkOverShadeCell', 'checkSingleShadeCell',
  'checkOverShadeCellInArea', 'checkSingleShadeCellInArea',
  'checkNoShadeCellInArea',
], shading.rooms);
registerChecklist([
  'checkNurimisakiShadeCellExist', 'checkNurimisaki2x2ShadeCell',
  'checkConnectUnshade', 'check2x2UnshadeCell',
  'checkViewOfNumber', 'checkCirclePromontory',
  'checkNonCircleNotPromontory',
], shading.nurimisaki);
registerChecklist([
  'check2x2ShadeCell_tapa', 'checkConnectShade_tapa',
  'checkNumberAndShade_tapa',
], shading.tapa);
registerChecklist(['checkRowClue_nonogram', 'checkColClue_nonogram'], shading.nonogram);
import './simplegako';
import './nanro';
