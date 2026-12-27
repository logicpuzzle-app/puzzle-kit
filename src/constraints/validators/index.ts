import { terrainChecks } from '../schemas/terrainLoops';
import { terrain } from './terrain';
import { roomLoopChecks } from '../schemas/roomLoops';
import { roomLoop } from './roomLoop';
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
import { divisionChecks } from '../schemas/divisions';
import { divisions } from './divisions';
import { arrowPuzzles } from '../schemas/arrowClues';
import { numberedLines } from '../schemas/numberedLines';
import { kouchokuChecks } from '../schemas/kouchoku';
import { submittedSegments } from './kouchoku';
import { tileChecks } from '../schemas/tilePuzzles';
import { submittedTiles } from './tiles';
import { entryChecks } from '../schemas/numberEntries';
import { entries } from './entries';
import { coloringChecks } from '../schemas/coloring';
import { coloring } from './coloring';
import { registerChecklist } from './core';
import * as shading from './shading';
import * as numberBoards from './numberBoards';
import * as lines from './lines';
registerChecklist([
  'checkLineExist', 'checkLineBranch',
  'checkLineCross', 'checkLineDeadend',
  'checkLineOneLoop', 'checkWhitePearlStraight',
  'checkBlackPearlTurn', 'checkBlackPearlExtend',
  'checkWhitePearlTurnNeighbor', 'checkNoLinePearl',
], lines.mashu);
registerChecklist([
  'checkEdgeExist', 'checkEdgeBranch',
  'checkEdgeCross', 'checkdir4BorderEdge',
  'checkEdgeDeadend', 'checkEdgeOneLoop',
], lines.slitherlink);
registerChecklist([
  'check2x2ShadeCell', 'checkConnectShade',
  'checkNoNumberInUnshade', 'checkDoubleNumberInUnshade',
  'checkNumberAndUnshadeSize',
], shading.nurikabe);
registerChecklist([
  'checkLineOnShadeCell', 'checkAdjacentShadeCell_yajilin',
  'checkArrowNumber', 'checkLineOneLoop_yajilin',
  'checkEmptyCell_yajilin',
], lines.yajilin);
registerChecklist(['checkShadeCellExist', 'checkAdjacentShadeCell', 'checkConnectUnshadeRB'], shading.shade);
registerChecklist(['checkShadeCellCount'], shading.roomClues);
registerChecklist(['checkCountinuousUnshadeCell'], shading.rooms);
registerChecklist(['checkRoomSymm', 'checkFractal'], shading.rooms);
registerChecklist(['checkAttainedSize', 'checkUnshadedSize'], shading.roomClues);
registerChecklist([
  'checkLineExist_numlin', 'checkLineBranch_numlin',
  'checkLineCross_numlin', 'checkTripleObject',
  'checkLinkSameNumber', 'checkLineOverLetter',
  'checkDeadendConnectLine', 'checkDisconnectLine',
  'checkNoLineObject',
], lines.numlin);
registerChecklist(['checkNoLine'], lines.simpleloop);
registerChecklist(['checkLightConflict', 'checkUnlit', 'checkWallNumberNe'], shading.akari);
registerChecklist(['checkRowNumber', 'checkColNumber', 'checkBlockNumber', 'checkEmptyCell'], numberBoards.sudoku);
registerChecklist(['checkRegionSize', 'checkAdjacentSameNumber', 'checkEmptyCell_fillomino'], numberBoards.fillomino);
registerChecklist([
  'checkRoomOneNumber', 'checkRoomRect',
  'checkRoomSize', 'checkDividedRoom',
], numberBoards.shikaku);
registerChecklist([
  'checkAdjacentShadeCell_hitori', 'checkConnectUnshadeRB_hitori',
  'checkRowsColsSameQuesNumber_hitori',
], shading.hitori);
registerChecklist([
  'checkSameNumberInLine_kakuro', 'checkSumOfNumberInLine_kakuro',
  'checkNoNumCell_kakuro',
], numberBoards.kakuro);
registerChecklist([
  'checkCrossLine_hashikake', 'checkNumberAndLine_hashikake',
  'checkConnectObject_hashikake',
], lines.hashikake);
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
registerChecklist([
  'checkRowsColsTooManyNumber', 'checkRowsColsNotEnoughNumber',
  'checkNoNumCell',
], numberBoards.simplegako);
registerChecklist([
  'check2x2NumberCell', 'checkSideAreaNumber',
  'checkConnectNumber', 'checkNotMultiNum',
  'checkNumCountOver', 'checkNumCountLack',
  'checkNoEmptyArea',
], numberBoards.nanro);
registerChecklist(coloringChecks, coloring);
registerChecklist(entryChecks, entries);
for (const { pid, checks } of [...numberedLines, ...arrowPuzzles]) registerChecklist([...checks], lines[pid]);
registerChecklist(tileChecks, submittedTiles);
registerChecklist(kouchokuChecks, submittedSegments);
registerChecklist(divisionChecks, divisions);
registerChecklist(roomLoopChecks, roomLoop);
registerChecklist(terrainChecks, terrain);
