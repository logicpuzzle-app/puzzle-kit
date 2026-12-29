import { tiles, type Tile } from '../constraints/helpers/answerTiles.js';
import { arrowSymbol, cardinalArrows, isRelationReading } from '../constraints/helpers/relationMarks.js';
import { isPolygon } from '../constraints/helpers/polygonBoards.js';
import { usesWhiteDigits } from '../constraints/helpers/whiteDigits.js';
import { letterSide } from './valueReadings.js';
import { boardLists } from '../constraints/helpers/boardLists.js';
import { lineMarker, wallCircles, wallColors } from '../constraints/helpers/wallColors.js';
import { arrowTool, glyphTool, symbolSet } from '../constraints/helpers/cellHints.js';
import { perimeterReading } from '../constraints/helpers/perimeter.js';
import { directionFormats, isDirectionFormat } from '../constraints/helpers/runValues.js';
import { isWritten } from '../constraints/helpers/writtenClues.js';
import { circleTool } from '../constraints/helpers/circleHints.js';
import { backgroundTool } from './background.js';
import { sheetModes } from '../constraints/helpers/clueSheets.js';
import { labelTool, nodeTool, pairTool, perimeterTool, ringRoomTool, writtenTool } from './ringPlan.js';
import { pathActions } from './answerLayers.js';
import { answerInputs, starSymbols, type CellMarks } from './answerPlan';
import type { ToolSettings } from '../types';
import type { ProgramBoardPlan } from './boardPlan';
import { drawingTools } from './manual.js';

export const answerTools = { ...drawingTools, tile: ['symbol-circle', 'symbol'], direction: ['symbol-circle', 'symbol'], square: ['symbol-square', 'symbol'] } as const;

interface Control {
  action: string;
  kind: keyof typeof answerTools;
  label: string;
  hint: string;
  settings: Partial<ToolSettings>;
}

interface AnswerControls {
  choices: [Control, ...Control[]];
  edges?: 'interior' | 'all';
}

const blue = '#1155aa';

function cellControls(marks: CellMarks, region: boolean, points = false, hint?: string): AnswerControls['choices'] {
  if (marks === 'numbers') {
    return [{ action: 'number', kind: 'number', label: 'ruleDb.draw.number', hint: hint ?? 'ruleDb.fillNumbers',
      settings: { color: blue, numberPosition: 'center', numberInputMode: 'number' } }];
  }
  if (marks === 'symbols') {
    const common: Partial<ToolSettings> = { color: '#000000', symbolGridPoints: ['cell'], symbolRotation: 0 };
    const mark = { action: 'star', hint: 'ruleDb.blankStar' };
    return [
      { ...mark, kind: 'star', label: 'ruleDb.draw.star', settings: { ...common, overrideSymbolType: starSymbols.star, symbolSize: 'large' } },
      { ...mark, kind: 'cross', label: 'ruleDb.noStar', settings: { ...common, overrideSymbolType: starSymbols.cross, symbolSize: 'medium' } },
    ];
  }
  // Lighter ink keeps black room dividers visible over filled cells.
  const settings: Partial<ToolSettings> = {
    surfaceTarget: 'cell', color: region ? '#444444' : '#000000', secondaryColor: '#CFCFCF',
  };
  const mark = { action: 'shade', hint: points ? 'ruleDb.blankDot' : hint ?? 'ruleDb.blankWhite', settings };
  return [
    { ...mark, kind: 'shade', label: 'ruleDb.ink' },
    { ...mark, kind: 'dot', label: 'ruleDb.whiteDot' },
  ];
}

/** The initial tool, the palette and the database description must all
 * refer to the same controls for the installed set. */
export function answerControls(plan: ProgramBoardPlan): AnswerControls {
  const { cells, path: layer } = answerInputs(plan);
  if (!cells && !layer) {
    const common = { action: 'vertexMark', hint: 'ruleDb.markVertex' };
    const style: Partial<ToolSettings> = { color: blue, symbolGridPoints: ['vertex'], symbolRotation: 0 };
    return { choices: [
      { ...common, kind: 'circle', label: 'ruleDb.vertexMark', settings: { ...style, overrideSymbolType: 'rule-vertex' } },
      { ...common, kind: 'cross', label: 'ruleDb.noVertexMark', settings: { ...style, overrideSymbolType: 'cross' } },
    ] };
  }
  if (plan.answer === 'tiles') {
    const control = ({ symbol, label }: Tile): Control => ({
      action: 'shade', kind: 'tile', label, hint: plan.tile === 'diagonal' ? 'ruleDb.pickDiagonal' : 'ruleDb.pickTriangle',
      settings: { color: blue, symbolGridPoints: ['cell'], overrideSymbolType: symbol, symbolRotation: 0, symbolSize: 'large' },
    });
    const [first, ...others] = tiles[plan.tile];
    return { choices: [control(first), ...others.map(control)] };
  }
  if (plan.answer === 'arrows') {
    const common: Partial<ToolSettings> = { color: blue, symbolGridPoints: ['cell'], symbolSize: 'large' };
    const choices = cardinalArrows.map(({ token, rotation }): Control => ({
      action: 'cellValue', kind: 'direction', label: 'direction.' + token, hint: 'ruleDb.arrowAnswer',
      settings: { ...common, overrideSymbolType: arrowSymbol, symbolRotation: rotation },
    }));
    return { choices: [choices[0], ...choices.slice(1), {
      action: 'cellValue', kind: 'cross', label: 'ruleDb.noArrow', hint: 'ruleDb.arrowAnswer',
      settings: { ...common, overrideSymbolType: 'cross', symbolSize: 'medium', symbolRotation: 0 },
    }] };
  }
  const letters = letterSide(plan.valueReading);
  const white = usesWhiteDigits(plan.count);
  const poles = plan.valueReading === 'poles';
  if (plan.valueReading && cells === 'numbers') return { choices: [
    { action: 'cellValue', kind: 'number',
      label: poles ? 'ruleDb.poleEntry' : white ? 'ruleDb.numberedWhite' : letters ? letters === 'white' ? 'ruleDb.whiteLetters' : 'ruleDb.blackLetters' : 'ruleDb.numberedWall',
      hint: poles ? 'ruleDb.poleControls' : white ? 'ruleDb.whiteDigitHint' : plan.count === 'lineLetters' ? 'ruleDb.letterRunHint' : letters === 'white' ? 'ruleDb.whiteLetterHint' : plan.list ? boardLists[plan.list].hint : plan.count === 'lineDigits' ? 'ruleDb.lineDigitHint' : 'ruleDb.numberedWallHint',
      settings: { color: blue, numberPosition: 'center', numberInputMode: 'number' } },
  ] };
  if (plan.valueReading && cells === 'symbols') {
    const common: Partial<ToolSettings> = { color: '#000000', symbolGridPoints: ['cell'], symbolSize: 'large', symbolRotation: 0 };
    const marker = lineMarker(plan.count);
    const settings = (value: number) => ({ ...common, overrideSymbolType: (marker?.symbols ?? wallCircles)[value] });
    const hint = marker ? 'ruleDb.wallMarkerHint' : 'ruleDb.blankCircle';
    if (marker) return { choices: [
      { action: 'shade', kind: 'square', label: 'ruleDb.plainWall', hint, settings: settings(1) },
      { action: 'cellValue', kind: marker.kind === 'star' ? 'star' : 'circle',
        label: marker.kind === 'star' ? 'ruleDb.wallStar' : 'ruleDb.wallHole', hint, settings: settings(2) },
      { action: 'shade', kind: 'cross', label: 'ruleDb.whiteCross', hint, settings: { ...settings(0), symbolSize: 'medium' } },
    ] };
    return { choices: [
      { action: 'cellValue', kind: 'circle', label: 'ruleDb.darkCircle', hint, settings: settings(1) },
      { action: 'cellValue', kind: 'circle', label: 'ruleDb.lightCircle', hint, settings: settings(2) },
      { action: 'shade', kind: 'cross', label: 'ruleDb.noCircle', hint, settings: { ...settings(0), symbolSize: 'medium' } },
    ] };
  }
  if (plan.valueReading) {
    const [white, black, gray] = wallColors;
    const settings = { surfaceTarget: 'cell', secondaryColor: white } as const;
    const hint = 'ruleDb.blankWhite';
    return { choices: [
      { action: 'cellValue', kind: 'shade', label: 'ruleDb.ink', hint, settings: { ...settings, color: black } },
      { action: 'cellValue', kind: 'shade', label: 'ruleDb.grayInk', hint, settings: { ...settings, color: gray } },
      { action: 'shade', kind: 'dot', label: 'ruleDb.whiteDot', hint, settings: { ...settings, color: black } },
    ] };
  }
  if (!layer && typeof plan.pointCells === 'string') {
    const discs = plan.pointCells === 'disc';
    const [positive, negative] = cellControls(cells, plan.region, false, discs ? 'ruleDb.onlyCircles' : 'ruleDb.placePieceHint');
    return { choices: [
      { ...positive, label: 'ruleDb.piece.' + plan.pointCells },
      { ...negative, label: discs ? 'ruleDb.emptyCircle' : 'ruleDb.emptySite' },
    ] };
  }
  if (!layer && plan.sheets)
    return { choices: cellControls(cells, false, false, sheetModes[plan.sheets].hint) };
  if (!layer && plan.ring === 'assigned-runs')
    return { choices: cellControls(cells, false, false, plan.list ? 'ruleDb.assignedHints' : 'ruleDb.differentHints') };
  if (!layer && plan.grids?.list)
    return { choices: cellControls(cells, plan.region, false, boardLists[plan.grids.list].hint) };
  if (!layer && plan.background === 'allowed')
    return { choices: cellControls(cells, plan.region, false, 'ruleDb.shadeMaskHint') };
  if (!layer) {
    const hint = plan.answer !== 'number' ? undefined :
      plan.digits.sites === 'stones' ? 'ruleDb.placeStoneNumbers' :
      plan.digits.sites === 'squares' ? 'ruleDb.placeSquareNumbers' :
      plan.digits.sites === 'circles' ? 'ruleDb.fillCircles' :
      plan.digits.limit === 'sectionLength' ? 'ruleDb.fillSectionNumbers' :
      plan.numeric?.sharedClue === 'room' ? 'ruleDb.placeRoomDigit' :
      plan.numeric?.sharedClue === 'product' ? 'ruleDb.placeFactors' :
      plan.numeric?.sharedClue === 'question' ? 'ruleDb.placeQuestionDigits' :
      plan.digits.blank !== undefined ? 'ruleDb.placeOptionalDigits' : undefined;
    return { choices: cellControls(cells, plan.region || !!plan.outlines, false, hint) };
  }
  const { action, point, tool, edges } = pathActions[layer];
  const centers = point === 'cell';
  const path: Control = {
    action: plan.lineReading ? 'cellLine' : action, kind: tool,
    label: centers ? 'ruleDb.draw.line' : 'ruleDb.layer.' + layer,
    hint: centers ? 'ruleDb.pickCellLine' : 'ruleDb.pickBorder',
    settings: {
      color: blue, secondaryColor: blue, lineGridPoints: [point], lineDirections: ['orthogonal'],
      lineHalfMode: false, lineStyle: 'solid', lineThickness: 'normal', lineDirected: undefined, boundaryClue: undefined,
    },
  };
  if (plan.joinMarks) return { choices: [{ ...path, label: 'ruleDb.joinMarks', hint: 'ruleDb.joinMarksHint' }] };
  if (plan.edgeCrosses) return { choices: [path, {
    action, kind: 'cross', label: layer === 'border' ? 'ruleDb.noBorder' : 'ruleDb.noLine', hint: 'ruleDb.crossEdge',
    settings: { color: blue, symbolGridPoints: ['edge'], overrideSymbolType: 'cross',
      symbolRotation: 0, symbolSize: centers ? 'medium' : 'small' },
  }], edges };
  return { choices: cells ? [...cellControls(cells, plan.region, !!plan.pointCells), path] : [path], edges };
}

const namedReadings = new Set([
  'offset-one', 'inside-count-sides', 'white-runs', 'remove-digit',
  'wildcard', 'half-turn', 'hidden-runs', 'window-clues',
  'missing-digit', 'opposite-pairs', 'two-run-difference', 'all-false',
  'halve-or-split', 'opposite-color-runs', 'loop-contacts', 'wall-clues',
  'english-length', 'count-self', 'identical-gaps', 'brick-lengths',
  'one-or-many', 'diagonal-count', 'one-of-two-colors', 'circle-counts', 'paired-walls', 'weighted-shades', 'line-digits', 'weighted-holes', 'domino-values',
]);

// A tool describes an input shape. Its role can depend on a second
// constraint. Preserve the predicate so the catalog can show both.
export function clueMeaning(tool: string, plan?: ProgramBoardPlan) {
  if (plan?.grids?.sheets === 'overlay-perforations' && tool === labelTool)
    return { label: 'ruleDb.stackOrder', type: 'placement', operator: plan.grids.sheets };
  if (plan?.grids?.sheets === 'distribute-hints' && tool === backgroundTool)
    return { label: 'ruleDb.hintTarget', type: 'placement', operator: plan.grids.sheets };
  if (tool === 'ring-runs' && plan?.ring === 'hex-runs')
    return { label: 'ruleDb.sixRuns', type: 'ringRuns', operator: undefined };
  if (tool === 'tapa:cut' && plan?.ring === 'arched-strips')
    return { label: 'ruleDb.boardLinks', type: 'tapaBoard', operator: undefined };
  if (tool === 'ring-runs' && plan?.ring === 'stacked-cubes')
    return { label: 'ruleDb.cubeGroups', type: 'readClue', operator: 'face-components' };
  if (tool === 'ring-runs' && plan?.ring === 'rhombuses')
    return { label: 'ruleDb.rhombusGroups', type: 'readClue', operator: 'rhombus-contacts' };
  if (plan?.ring === 'irregular-tiling') {
    if (tool === nodeTool) return { label: 'ruleDb.gridDots', type: 'placement', operator: 'merged-cells' };
    if (tool === 'ring-runs') return { label: 'ruleDb.touchGroups', type: 'readClue', operator: 'touching-groups' };
  }
  if (plan?.ring === 'subdivided-squares') {
    if (tool === labelTool) return { label: 'ruleDb.areaKey', type: 'placement', operator: 'subdivided-cells' };
    if (tool === 'ring-runs' || tool === writtenTool)
      return { label: tool === writtenTool ? 'ruleDb.decimalAreas' : 'ruleDb.areaRuns', type: 'readClue', operator: 'subdivided-runs' };
  }
  if (tool === 'ring-runs' && isPolygon(plan?.ring))
    return { label: 'ruleDb.polygonRuns', type: 'ringRuns', operator: undefined };
  if (plan?.ring === 'inner-board-runs') {
    if (tool === backgroundTool) return { label: 'ruleDb.overlayGray', type: 'placement', operator: 'embed-boards' };
    if (tool === 'ring-runs') return { label: 'ruleDb.overlayDigits', type: 'readClue', operator: plan.ring };
  }
  if (plan?.ring === 'quadrant-hints') {
    if (tool === ringRoomTool) return { label: 'ruleDb.fourAreas', type: 'placement', operator: 'quadrant-regions' };
    if (tool === writtenTool || tool === 'ring-runs') return {
      label: tool === writtenTool ? 'ruleDb.symbolAreas' : 'ruleDb.digitAreas', type: 'readClue', operator: plan.clueOperator,
    };
  }
  if (plan?.ring === 'missing-segments' && (tool === 'tapa:panel' || tool === 'param:segments' || tool === 'ring-runs')) {
    const label = tool === 'tapa:panel' ? 'ruleDb.originalDigits' :
      tool === 'param:segments' ? 'ruleDb.remainingSegments' : 'ruleDb.restoreSegments';
    return { label, type: 'readClue', operator: plan.clueOperator };
  }
  if (plan?.sheets && tool === 'tapa:panel')
    return { label: sheetModes[plan.sheets].label, type: 'placement', operator: plan.sheets };
  if (plan?.ring === 'assigned-runs' && (tool === backgroundTool || tool === (plan.list ? labelTool : perimeterTool)))
    return { label: tool === backgroundTool ? 'ruleDb.hintSite' : plan.list ? 'ruleDb.hintFrequency' : 'ruleDb.rim.first-run',
      type: 'placement', operator: plan.list ? 'place-hint-sets' : 'place-combinations' };
  if (plan?.list === 'dotPatterns' && (tool === 'tapa:panel' || tool === ringRoomTool))
    return { label: tool === 'tapa:panel' ? 'ruleDb.dotLabel' : 'ruleDb.dotBlocks',
      type: 'placement', operator: 'raised-dots' };
  if (plan?.list === 'pairedPieces' && (tool === 'tapa:panel' || tool === backgroundTool))
    return { label: tool === 'tapa:panel' ? 'ruleDb.sharedPieceLabel' : 'ruleDb.pieceExempt',
      type: 'placement', operator: 'white-pentominoes' };
  if (plan?.list === 'fleet' && (tool === 'tapa:panel' || tool === backgroundTool))
    return { label: tool === 'tapa:panel' ? 'ruleDb.fleetLabel' : 'ruleDb.reservedCell',
      type: 'placement', operator: 'fleet-in-white' };
  if (plan?.list === 'pentominoes' && (tool === 'tapa:panel' || (plan.region && tool === ringRoomTool)))
    return { label: tool === 'tapa:panel' ? 'ruleDb.pieceLabel' : 'ruleDb.pieceRooms',
      type: 'placement', operator: plan.region ? 'region-pentominoes' : 'cover-pentominoes' };
  if (plan?.ring === 'listed-runs' && tool === 'tapa:panel')
    return { label: 'ruleDb.maskAndHints', type: 'placement', operator: 'subset-of-wall' };
  if (plan?.grids?.transfer && (tool === backgroundTool || tool === ringRoomTool))
    return { label: tool === backgroundTool ? 'ruleDb.transferSource' : 'ruleDb.transferTarget',
      type: 'placement', operator: plan.grids.transfer };
  if (plan?.grids?.countRows && tool === perimeterTool)
    return { label: 'ruleDb.rim.paired-rows', type: 'placement', operator: plan.grids.countRows };
  if (plan?.grids?.shared && tool === 'ring-runs')
    return { label: plan.grids.shared === 'paired-inversion' ? 'ruleDb.sharedOpposites' : 'ruleDb.sharedRuns',
      type: 'readClue', operator: plan.grids.shared };
  if (plan?.fold && tool === 'tapa:panel')
    return { label: 'ruleDb.foldedClues', type: 'placement', operator: 'fold-board' };
  if (plan?.ring === 'concentric-runs') {
    if (tool === 'tapa:panel') return { label: 'ruleDb.outerRuns', type: 'placement', operator: 'second-ring' };
    if (tool === 'ring-runs') return { label: 'ruleDb.innerRuns', type: 'ringRuns', operator: undefined };
  }
  if (plan?.ring === 'boundary-runs' && (tool === nodeTool || tool === pairTool))
    return { label: tool === pairTool ? 'ruleDb.edgeRuns' : 'ruleDb.vertexRuns', type: 'placement', operator: 'assign-side-hints' };
  if (tool === nodeTool && plan?.nodeMode === 'vertex-connections')
    return { label: 'ruleDb.pointGroups', type: 'annotation', operator: plan.nodeMode };
  if (plan?.valueReading === 'poles' && (tool === ringRoomTool || tool === perimeterTool))
    return { label: tool === ringRoomTool ? 'ruleDb.plateTool' : 'ruleDb.rim.pole-counts',
      type: 'placement', operator: 'dominoes-poles' };
  if (plan?.ring === 'circle-lengths' && plan.valueReading) {
    const label = tool === circleTool ? 'ruleDb.circleSites' : tool === 'tapa:panel' ? 'ruleDb.circleLengths' :
      tool === 'param:digits' ? 'ruleDb.whiteMax' : tool === perimeterTool ? 'ruleDb.rim.white-run-sums' : undefined;
    if (label) return { label, type: 'annotation', operator: plan.valueReading };
  }
  if (tool === 'ring-runs' && plan?.clueOperator && (plan.ring === 'digits' || plan.valueReading)) {
    const operator = plan.clueOperator;
    const label = namedReadings.has(operator) ? 'ruleDb.reading.' + operator : 'ruleDb.clueEntries';
    return { label, type: 'readClue', operator };
  }
  if (plan?.count === 'lineLetters' && (tool === labelTool || tool === 'param:letters' || tool === writtenTool)) {
    const label = tool === labelTool ? 'ruleDb.letterLabel' :
      tool === writtenTool ? 'ruleDb.written.latin-letters' : 'ruleDb.letterSet';
    return { label, type: 'annotation', operator: plan.valueReading };
  }
  if (plan?.symbolReading === 'station-network' && (tool === writtenTool || tool === labelTool))
    return { label: tool === writtenTool ? 'ruleDb.station' : boardLists.stationDistances.summary,
      type: 'placement', operator: plan.symbolReading };
  if (plan?.list === 'words' && (tool === labelTool || tool === backgroundTool || tool === glyphTool)) {
    const label = tool === labelTool ? boardLists.words.summary :
      tool === glyphTool ? 'ruleDb.givenLetter' : 'ruleDb.noLetter';
    return { label, type: 'annotation', operator: plan.valueReading };
  }
  if (plan?.list && (tool === labelTool || tool === 'param:' + plan.list)) {
    const spec = boardLists[plan.list];
    return { label: tool === labelTool ? spec.summary : spec.input, type: 'readClue', operator: plan.clueOperator };
  }
  if (tool === 'param:stars' && plan?.count === 'lineStars')
    return { label: 'ruleDb.starCount', type: 'annotation', operator: plan.valueReading };
  if ((tool === labelTool || tool === 'param:holes') && plan?.count === 'lineHoles')
    return { label: tool === labelTool ? 'ruleDb.holeLabel' : 'ruleDb.holeSettings',
      type: 'readClue', operator: plan.clueOperator };
  if ((tool === labelTool || tool === 'param:digits') && plan?.count === 'lineDigits')
    return { label: tool === labelTool ? 'ruleDb.lineLabel' : 'ruleDb.lineMax',
      type: 'readClue', operator: plan.clueOperator };
  if ((tool === backgroundTool || tool === ringRoomTool) && plan?.ring === 'paired-walls')
    return { label: tool === backgroundTool ? 'ruleDb.grayWall' : 'ruleDb.grayWallCaption',
      type: 'readClue', operator: plan.clueOperator };
  if (tool === backgroundTool && plan?.ring === 'circle-counts')
    return { label: 'ruleDb.countBlackCircles', type: 'readClue', operator: plan.clueOperator };
  if (plan?.symbolReading === 'fishing-paths' && (tool === glyphTool || tool === perimeterTool))
    return { label: tool === glyphTool ? 'ruleDb.fish' : 'ruleDb.rim.path-length', type: 'annotation', operator: plan.lineReading };
  if (plan?.symbolReading === 'toward-star' && (tool === arrowTool || tool === glyphTool))
    return { label: tool === arrowTool ? 'ruleDb.firstSteps' : 'ruleDb.draw.star', type: 'placement', operator: plan.symbolReading };
  if (tool === ringRoomTool && plan?.background === 'enclosed')
    return { label: 'ruleDb.grayNumber', type: 'placement', operator: 'inner-and-outer' };
  if (tool === perimeterTool && plan?.outsideSymbol === 'outside-hints')
    return { label: 'ruleDb.mixedSides', type: 'placement', operator: plan.outsideSymbol };
}

export function clueLabel(tool: string, plan?: ProgramBoardPlan) {
  if (plan?.numeric?.overlay === 'black') {
    if (tool === 'white') return 'ruleDb.whiteArea';
    if (tool === 'black') return 'ruleDb.blackArea';
    if (tool === 'number') return 'ruleDb.countArea';
  }
  if (tool === 'area-total' && plan?.relation && !plan.region) return 'ruleDb.areaCount';
  if (tool === 'vertex-question' && plan?.vertices.includes(0)) return 'ruleDb.cornerUnknown';
  if (plan?.circleShade === 'both') {
    if (tool === 'black') return 'ruleDb.snakeStart';
    if (tool === 'white') return 'ruleDb.snakeBody';
    if (tool === 'outside-number-zero') return 'ruleDb.rim.question-count';
  }
  if (tool === 'outside-sum' && plan?.runCount === 'position-sum') return 'ruleDb.rim.position-sum';
  if (plan?.symbolReading && cardinalArrows.some(a => a.token === tool)) return 'direction.' + tool;
  if (plan?.symbolReading && isRelationReading(plan.symbolReading) && tool === 'gray') return 'ruleDb.grayPearl';
  if (plan?.symbolReading && symbolSet(plan.symbolReading).tool === 'letter' && tool === 'letter') return 'ruleDb.letter';
  if (plan?.symbolReading === 'wall-arrows' && tool === 'wall') return 'ruleDb.blackCell';
  if (plan?.symbolReading === 'bend-arrows' && tool === 'number') return 'ruleDb.bendDigit';
  if (plan?.numeric?.overlay === 'gray' && tool === 'gray') return 'ruleDb.grayCell';
  if (tool === 'wall' && plan?.fixed.includes('wall')) return 'ruleDb.blackCell';
  if (plan?.numeric?.sharedClue === 'room' && tool === plan.number) return 'ruleDb.roomDigit';
  if (plan?.numeric?.clueFrame === 'black' && tool === plan.number) return 'ruleDb.blackCellNumber';
  if (plan?.numeric?.clueFrame === 'piece' && tool === 'circle') return 'ruleDb.pathPiece';
  if (plan?.numeric?.clueFrame === 'circle') {
    if (tool === 'question') return 'ruleDb.unnumberedCircle';
    if (tool === plan.number) return 'ruleDb.circledNumber';
  }
  const meaning = clueMeaning(tool, plan);
  if (meaning) return meaning.label;
  if (isDirectionFormat(plan?.ring) && tool === directionFormats[plan.ring].tool) return 'ruleDb.directionNumbers';
  if (tool === labelTool && plan?.count === 'wallEndpoints') return 'ruleDb.endCount';
  if (tool === 'tapa:thermo') return 'ruleDb.guide.thermo';
  if (tool === 'tapa:path') return 'ruleDb.guide.path';
  if (tool === nodeTool) return plan?.nodeMode === 'corner-count' ? 'ruleDb.turnCount' : 'ruleDb.tool.vertex-center';
  if (tool === pairTool) return 'ruleDb.pairClues';
  if (tool === glyphTool && plan?.ring === 'optional-runs') return 'ruleDb.coveredRuns';
  if (tool === glyphTool && plan?.symbolReading)
    return symbolSet(plan.symbolReading).tool === 'piece' ? 'ruleDb.chessPiece' : 'ruleDb.letter';
  if (tool === arrowTool) return 'ruleDb.arrowClue';
  if (tool === circleTool) return 'ruleDb.tool.circle';
  if (tool === backgroundTool) return 'ruleDb.background';
  if (tool === 'ring-runs' && plan?.ring === 'candidates') return 'ruleDb.candidateDigits';
  const rim = plan && perimeterReading(plan);
  if ((tool === 'outside-number' || tool === 'outside-number-zero') && rim) return 'ruleDb.rim.' + rim;
  if (tool === perimeterTool && rim) return 'ruleDb.rim.' + rim;
  if (tool === writtenTool && isWritten(plan?.ring)) return 'ruleDb.written.' + plan.ring;
  if (tool === ringRoomTool && plan?.outlines) return 'ruleDb.outline';
  if (tool === ringRoomTool) return plan?.partition ? 'ruleDb.fixedRegions' : 'ruleDb.tool.region';
  return tool === 'side-count' || tool === 'wall-number' ? 'ruleDb.sideNumber' : 'ruleDb.tool.' + tool;
}
